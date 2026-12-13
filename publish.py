"""One-command build, safety check, commit, and publish script for aman-yadav.com.np.
Usage:
  python publish.py
  python publish.py "Short description of what changed"
"""
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE_HOST = "aman-yadav.com.np"
INDEXNOW_KEY = "8f4b2a9d1c6e4f3b9a027e5d4c18b6a3"


def find_git():
    exe = shutil.which("git")
    if exe:
        return exe
    candidates = [
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Microsoft", "WinGet", "Links", "git.exe"),
        os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "Git", "cmd", "git.exe"),
        r"C:\Program Files\Git\cmd\git.exe",
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    raise SystemExit("ERROR: Could not find git.exe. Ensure MinGit or Git for Windows is installed.")


def run(cmd, check=True, capture=False):
    return subprocess.run(
        cmd,
        cwd=ROOT,
        check=check,
        text=True,
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.STDOUT if capture else None,
    )


def verify_links_and_sizes(git):
    html_files = sorted(f for f in os.listdir(ROOT) if f.endswith(".html"))
    broken = []
    for f in html_files:
        txt = open(os.path.join(ROOT, f), encoding="utf-8").read()
        for ref in re.findall(r'(?:href|src|poster|data-video|data-image)="([^"]+)"', txt):
            if ref.startswith(("http://", "https://", "mailto:", "#", "tel:")):
                continue
            path_only = ref.split("#")[0].split("?")[0]
            if path_only and not os.path.exists(os.path.join(ROOT, path_only)):
                broken.append((f, ref))
    if broken:
        raise SystemExit(f"ERROR: Broken local links detected: {broken[:10]}")

    status_res = run([git, "status", "--porcelain", "-uall"], capture=True)
    oversize = []
    for line in status_res.stdout.splitlines():
        if not line.strip():
            continue
        p = line[3:].strip('"')
        if " -> " in p:
            p = p.split(" -> ", 1)[1].strip('"')
        full = os.path.join(ROOT, p)
        if os.path.isfile(full) and os.path.getsize(full) >= 100 * 1024 * 1024:
            oversize.append((p, os.path.getsize(full)))
    if oversize:
        raise SystemExit(f"ERROR: Files >= 100 MB exceed GitHub's single-file limit: {oversize}")


def notify_indexnow():
    sm = os.path.join(ROOT, "sitemap.xml")
    if not os.path.exists(sm):
        return
    tree = ET.parse(sm)
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    urls = [el.text for el in tree.findall("s:url/s:loc", ns) if el.text]
    if not urls:
        return
    payload = json.dumps({
        "host": SITE_HOST,
        "key": INDEXNOW_KEY,
        "keyLocation": f"https://{SITE_HOST}/{INDEXNOW_KEY}.txt",
        "urlList": urls,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.indexnow.org/indexnow",
        data=payload,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            print(f"IndexNow pinged ({resp.status}) for {len(urls)} URLs.")
    except Exception as ex:
        print(f"IndexNow ping skipped/deferred ({ex}).")


def main():
    os.chdir(ROOT)
    if sys.argv[1:] == ["--indexnow"]:
        notify_indexnow()
        return

    print("1/4 Rebuilding site pages, sitemap.xml, robots.txt, and deploy/...")
    run([sys.executable, "build.py"])

    git = find_git()
    print("2/4 Checking local links and file sizes...")
    verify_links_and_sizes(git)

    print("3/4 Staging updates...")
    run([git, "add", "-A"])
    diff = subprocess.run([git, "diff", "--cached", "--quiet"], cwd=ROOT)
    if diff.returncode == 0:
        print("Nothing new to publish — live site already matches your workspace.")
        return

    msg = " ".join(sys.argv[1:]).strip()
    if not msg:
        msg = f"Site update {datetime.datetime.now().strftime('%Y-%m-%d %H:%M')}"

    run([git, "commit", "-m", msg])
    print("4/4 Publishing to GitHub Pages (origin main)...")
    run([git, "push", "origin", "main"])
    notify_indexnow()
    print("\nPublished! Your update will go live in ~30-60 seconds at: https://aman-yadav.com.np/")


if __name__ == "__main__":
    main()

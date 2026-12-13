# How to Update & Publish Your Website (`aman-yadav.com.np`)

Whenever you change text, photos, videos, clients, or blog articles, you can publish everything to **https://aman-yadav.com.np/** in one click.

## 1. Double-Click to Publish
1. Make your edits in any of the files below.
2. Double-click **`publish.bat`** in this folder (or run `python publish.py "Your note"` in a terminal).
3. Press **Enter** (or type a short note like `Added 2 new photos`).
4. Wait ~30–60 seconds and refresh **https://aman-yadav.com.np/**.

`publish.bat` automatically:
- Rebuilds all HTML pages, `sitemap.xml`, `robots.txt`, and `deploy/` via `build.py`
- Checks that zero images/links are broken and no file exceeds GitHub's 100 MB limit
- Commits and pushes only changed files to GitHub Pages

---

## 2. Where Each Part Lives

| What you want to update | File to edit |
|---|---|
| **Blog articles** | `posts.json` (add a new entry under `"posts"`, put optional cover photo in `assets/`) |
| **Clients / Collaborators** | `clients.json` (put square logo/avatar `< 100 KB` in `assets/clients/`) |
| **Portfolio videos** | `videos.json` (paste YouTube links or place `.mp4` + `.jpg` files in `assets/v/`) |
| **Page copy, SEO titles, or services** | `build.py` |
| **Design, colors, or layout** | `style.css` |
| **Interactive features** | `script.js` |

---

## 3. Preview Locally Before Publishing (Optional)
Run this in a terminal inside this folder, then open **http://127.0.0.1:5510/** in your browser:

```powershell
python build.py
python -I ".claude\serve.py" "deploy" 5510
```

## 4. Strengthening Your Search Presence Over Time
- **Photos for Google Images:** Put clear, well-lit portraits in `assets/` with descriptive filenames (for example `aman-kumar-yadav-nepal-ai.jpg`) and descriptive `alt` text inside `about.html` or blog posts in `posts.json`.
- **Social profiles (`sameAs`):** Share your LinkedIn, YouTube, Instagram, and Facebook URLs so they can be added to the Schema.org `Person` data in `build.py`.
- **New articles:** Adding helpful, original guides in `posts.json` automatically adds them to `blog.html` and `sitemap.xml`.

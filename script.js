// A-man Creation site behaviour. Every section guards for its own elements because
// the same script runs on all pages. Rule for all motion: the message is readable at
// once, scrolling is never locked, and any touch, scroll or key ends the show.
const params = new URLSearchParams(location.search);
// "?static" renders finished pages instantly (used for layout checks)
const staticMode = params.has("static");
const reduceMotion = staticMode || matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const session = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
};

// ---------- Cursor crew: ten coloured mouse cursors that build the page like a live mock-up ----------
// One calm colour for the whole crew: a dark brushed silver (client's choice; many colours looked childish)
const CREW = Array(10).fill("#a9b1bd");
const crew = (() => {
  const layer = document.getElementById("build-layer");
  if (reduceMotion || !layer || !("IntersectionObserver" in window)) return null;
  // Solid rounded arrowhead (no tail), filled with the cursor's own colour
  const ARROW = '<svg viewBox="0 0 24 24"><path d="M4 3.2 20.6 10.3 12.9 12.9 10.3 20.6Z" stroke-width="2.6" stroke-linejoin="round"/></svg>';
  const EASE = "cubic-bezier(.65,0,.35,1)";
  const rect = el => {
    const r = el.getBoundingClientRect();
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height };
  };
  const add = (cls, color, html = "") => {
    const n = document.createElement("div");
    n.className = cls;
    n.innerHTML = html;
    n.style.setProperty("--c", color);
    layer.appendChild(n);
    return n;
  };
  const kf = (x, y) => ({ transform: `translate(${x}px,${y}px)` });
  // Jump without animating (cursor re-entering from the screen edge)
  const jump = (c, x, y) => {
    c.el.getAnimations().forEach(a => a.cancel());
    c.x = x; c.y = y;
    c.el.style.transform = `translate(${x}px,${y}px)`;
  };
  const spawn = (color, x, y) => {
    const c = { el: add("cur", color, ARROW), color, x, y };
    jump(c, x, y);
    return c;
  };
  // Glide along one or more points; resolves on arrival. Finished animations are committed and
  // dropped so a long scroll never piles thousands of them onto one cursor.
  const move = (c, pts, duration, easing = EASE) => {
    const frames = [kf(c.x, c.y), ...pts.map(p => kf(p[0], p[1]))];
    const last = pts[pts.length - 1];
    c.x = last[0]; c.y = last[1];
    const a = c.el.animate(frames, { duration, easing, fill: "forwards" });
    // Timed by the clock, not by the animation: if a browser pauses drawing (power saving),
    // the cursor jumps to where it should be and the build carries on.
    return sleep(duration).then(() => { c.el.style.transform = `translate(${last[0]}px,${last[1]}px)`; a.cancel(); });
  };
  const ring = (x, y, color) => {
    const r = add("ripple", color);
    Object.assign(r.style, { left: x + "px", top: y + "px" });
    setTimeout(() => r.remove(), 650);
  };
  const plus = (x, y) => {
    const p = add("plus", CREW[0], "+");
    Object.assign(p.style, { left: x + "px", top: y + "px" });
    return p;
  };
  const guide = (color, vertical, at, from, len, duration) => {
    const g = add(vertical ? "guide v" : "guide", color);
    Object.assign(g.style, vertical ? { left: at + "px", top: from + "px", height: len + "px" } : { top: at + "px" });
    g.animate([{ transform: vertical ? "scaleY(0)" : "scaleX(0)" }, { transform: "none" }], { duration, easing: EASE, fill: "forwards" });
    return g;
  };
  // Cursor c drags a selection box over el (labelled with its size), clicks, and el materialises
  async function frame(c, el, { reach = 170, drag = 300, hold = 70, onFill } = {}) {
    const r = rect(el);
    if (r.w < 2 || r.h < 2) { if (onFill) onFill(); return; }
    await move(c, [[r.x, r.y]], reach, "ease-out");
    const sel = add("sel", c.color, `<i></i><i></i><i></i><i></i><span class="dim">${Math.round(r.w)} × ${Math.round(r.h)}</span>`);
    Object.assign(sel.style, { left: r.x + "px", top: r.y + "px", width: r.w + "px", height: r.h + "px" });
    sel.animate([{ clipPath: "inset(-6px 100% 100% -6px)" }, { clipPath: "inset(-6px -6px -26px -6px)" }], { duration: drag, easing: EASE, fill: "forwards" });
    await move(c, [[r.x + r.w, r.y + r.h]], drag);
    ring(c.x, c.y, c.color);
    sel.classList.add("fill");
    await sleep(hold);
    if (onFill) onFill();
    sel.classList.add("done");
    setTimeout(() => sel.remove(), 400);
  }
  return { spawn, jump, move, guide, plus, frame, rect };
})();

// ---------- Scroll build, every page: everything is already downloaded, but each piece only
// appears when the visitor scrolls to it, built by a coloured cursor. Nothing waits more than
// ~1.1s: if the crew is busy (fast scrolling), the piece materialises on its own.
const builder = (() => {
  const root = document.documentElement;
  if (!crew || !root.classList.contains("crew-on")) {
    root.classList.remove("crew-on");
    countUp(document.body);            // plain pages: numbers simply count up once
    return { add() {} };
  }
  const SEL = "main .rv, main [data-cur], main .page-hero > *, main .svc-hero > div > *, main .pain-head, main .svc-switch, main .pager > *, main .faq-more, .footer .foot-top > *, .footer .foot-links, .footer .foot-row";
  let list = [...document.querySelectorAll(SEL)];
  list = list.filter(el => !list.some(o => o !== el && el.contains(o)));       // build the smallest pieces
  if (root.classList.contains("building")) list = list.filter(el => !el.matches("[data-cur]")); // the intro owns these
  const SIZE = innerWidth < 700 ? 6 : 10;
  const pool = [];
  const queue = [];
  const fromEdge = r => [r.x + r.w / 2 < scrollX + innerWidth / 2 ? scrollX - 30 : scrollX + innerWidth + 8, clamp(r.y + rand(-30, 90), scrollY + 60, scrollY + innerHeight - 60)];
  const free = r => {
    let p = pool.find(q => !q.busy);
    if (!p && pool.length < SIZE) {
      p = { c: crew.spawn(CREW[pool.length], ...fromEdge(r)), busy: false };
      pool.push(p);
    }
    if (!p) return null;
    clearTimeout(p.idle);
    if (p.c.el.classList.contains("gone")) {             // re-enter from the nearest screen edge
      crew.jump(p.c, ...fromEdge(r));
      p.c.el.classList.remove("gone");
    }
    p.busy = true;
    return p;
  };
  const pump = () => {
    queue.sort((a, b) => a.t - b.t || a.r.y - b.r.y || a.r.x - b.r.x);
    while (queue.length) {
      const p = free(queue[0].r);
      if (!p) return;
      const job = queue.shift();
      crew.frame(p.c, job.el, { reach: rand(220, 320), drag: dragFor(job.el), hold: 120, onFill: () => show(job.el) }).then(() => {
        p.busy = false;
        p.idle = setTimeout(() => p.c.el.classList.add("gone"), 1000);
        pump();
      });
    }
  };
  const dragFor = el => { const r = el.getBoundingClientRect(); return Math.min(520, 220 + Math.sqrt(r.width * r.height) / 3); };
  const show = el => {
    if (el.classList.contains("built")) return;
    el.classList.add("built");
    headline(el);
    countUp(el);
  };
  const pending = new Set();
  const enqueue = el => {
    if (!pending.delete(el)) return;                       // already queued or built
    io.unobserve(el);
    const job = { el, r: crew.rect(el), t: Math.round(performance.now() / 120) };
    queue.push(job);
    setTimeout(() => {                                     // never keep the visitor waiting
      const i = queue.indexOf(job);
      if (i >= 0) queue.splice(i, 1);
      show(job.el);                                        // even if its cursor is still on the way
    }, 1100);
  };
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) enqueue(e.target);
    pump();
  }, { threshold: .12 });
  // Backup for browsers that skip drawing frames to save power (the observer only runs on a
  // frame): whenever scrolling pauses, check directly what is on screen.
  let sweepTimer;
  const sweep = () => {
    for (const el of [...pending]) {
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.bottom > 0 && r.top < innerHeight) enqueue(el);
    }
    pump();
  };
  addEventListener("scroll", () => { clearTimeout(sweepTimer); sweepTimer = setTimeout(sweep, 180); }, { passive: true });
  addEventListener("resize", () => { clearTimeout(sweepTimer); sweepTimer = setTimeout(sweep, 180); });
  // During the home intro the scroll crew waits, so the two never compete for the stage
  let started = !root.classList.contains("building");
  const add = el => {
    el.classList.add("bt");
    pending.add(el);
    if (started) io.observe(el);
  };
  const start = () => {
    if (started) return;
    started = true;
    pending.forEach(el => io.observe(el));
    setTimeout(sweep, 100);
  };
  document.addEventListener("intro-done", start);
  list.forEach(add);
  if (started) setTimeout(sweep, 600);
  root.classList.add("crew-live");
  return { add, show };
})();

// First home visit: the intro. The head script hides the first screen before it paints; the crew
// swarms the logo in two clusters, draws a blueprint with guide lines, then boxes out and builds
// every piece, the portrait last. Any tap, scroll, key or "Skip" shows everything at once.
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("building")) return;
  const hero = document.querySelector(".hero");
  const monogram = document.querySelector(".monogram");
  const skip = document.querySelector(".boot-skip");
  const WANDERERS = finePointer ? 5 : 3; // these keep drifting around after the intro, as in the original
  // A few cursors keep drifting around the screen after the intro
  function wander(list) {
    list.forEach(async c => {
      while (document.contains(c.el)) {
        await crew.move(c, [[scrollX + rand(20, innerWidth - 40), scrollY + rand(80, innerHeight - 40)]], rand(1600, 3200), "cubic-bezier(.45,0,.55,1)");
        await sleep(rand(400, 1800));
      }
    });
  }
  if (!crew || !hero || !monogram || scrollY > 40 || location.hash) {
    // No intro (page reopened part-way down): hand the hero pieces to the scroll crew instead
    root.classList.remove("building");
    document.querySelectorAll("[data-cur]").forEach(el => { if (el.closest("main")) builder.add(el); else el.classList.add("built"); });
    document.dispatchEvent(new Event("intro-done"));
    if (crew) wander(CREW.slice(0, WANDERERS).map(color => crew.spawn(color, scrollX + rand(0, innerWidth), scrollY + rand(80, innerHeight))));
    return;
  }

  const all = [...document.querySelectorAll("[data-cur]")];
  const photo = document.querySelector(".hero-photo");
  const cursors = [];
  const guides = [];
  let done = false;

  root.style.overflow = "hidden"; // as in the original: the page waits while the crew builds it

  const finish = () => {
    if (done) return;
    done = true;
    root.style.overflow = "";
    all.forEach(p => { if (!p.classList.contains("built")) reveal(p); });
    hero.classList.remove("blueprint");
    monogram.classList.add("gone");
    guides.forEach(g => g.classList.add("out"));
    cursors.slice(WANDERERS).forEach(c => c.el.classList.add("gone"));
    skip.hidden = true;
    ["pointerdown", "wheel", "touchstart", "keydown"].forEach(ev => removeEventListener(ev, finish));
    setTimeout(() => {
      root.classList.remove("building");
      document.dispatchEvent(new Event("intro-done"));
      monogram.remove();
      cursors.slice(WANDERERS).forEach(c => c.el.remove());
      guides.forEach(g => g.remove());
      wander(cursors.slice(0, WANDERERS));
    }, 700);
  };
  const reveal = p => {
    p.classList.add("built");
    headline(p);
    countUp(p);
  };
  ["pointerdown", "wheel", "touchstart", "keydown"].forEach(ev => addEventListener(ev, finish, { passive: true }));
  skip.hidden = false;
  skip.addEventListener("click", finish);
  setTimeout(finish, 9000); // hard limit: the page is never held longer than this

  (async () => {
    const W = innerWidth, H = innerHeight;
    const m = monogram.getBoundingClientRect();
    const cx = m.left + m.width / 2 + scrollX, cy = m.top + m.height / 2 + scrollY;
    const spread = Math.min(W * .2, 80);
    // 1. Swarm: two clusters circling the logo
    CREW.forEach(color => cursors.push(crew.spawn(color, scrollX + rand(0, W), scrollY + rand(0, H))));
    const orbit = (i, turn) => {
      const side = i % 2 ? 1 : -1;
      const a = turn + (i / cursors.length) * Math.PI * 2;
      return [cx + side * spread + Math.cos(a) * 36, cy + Math.sin(a) * 48];
    };
    await Promise.all(cursors.map((c, i) => crew.move(c, [orbit(i, 0)], rand(500, 800))));
    for (let k = 1; k <= 3 && !done; k++) await Promise.all(cursors.map((c, i) => crew.move(c, [orbit(i, k * 1.6)], 380)));
    if (done) return;
    monogram.classList.add("gone");

    // 2. Blueprint: guide lines along the edges of the pieces, with + marks where they cross
    hero.classList.add("blueprint");
    const visible = all.filter(p => { const r = p.getBoundingClientRect(); return r.width > 2 && r.top < H - 20; });
    // Pieces below the first screen are left for the scroll crew to build when the visitor gets there
    all.filter(p => !visible.includes(p)).forEach(p => { all.splice(all.indexOf(p), 1); builder.add(p); });
    const H0 = crew.rect(hero);
    const ys = [...new Set(visible.map(p => Math.round(crew.rect(p).y)).filter(y => y > H0.y && y < scrollY + H))].sort((a, b) => a - b).slice(0, 7);
    const xs = [...new Set(visible.map(p => Math.round(crew.rect(p).x)).filter(x => x > 0 && x < W))].sort((a, b) => a - b).slice(0, 5);
    const lines = ys.map(async (y, i) => {
      const c = cursors[i % cursors.length];
      guides.push(crew.guide(CREW[0], false, y, 0, 0, 500));
      await crew.move(c, [[0, y]], 200);
      await crew.move(c, [[W - 30, y]], 500);
    });
    xs.forEach((x, i) => {
      const g = crew.guide(CREW[0], true, x, H0.y, Math.min(H0.h, H), 500);
      g.style.animationDelay = i * 60 + "ms";
      guides.push(g);
      ys.slice(0, 4).forEach(y => guides.push(crew.plus(x, y)));
    });
    await Promise.all(lines);
    if (done) return;

    // 3. Box out every piece, top to bottom; the portrait is built last
    const queue = visible.filter(p => p !== photo).sort((a, b) => crew.rect(a).y - crew.rect(b).y || crew.rect(a).x - crew.rect(b).x);
    const jobs = cursors.map(() => []);
    queue.forEach((p, i) => jobs[i % jobs.length].push(p));
    const size = p => { const r = p.getBoundingClientRect(); return Math.min(650, 260 + Math.sqrt(r.width * r.height) / 2.5); };
    await Promise.all(cursors.map(async (c, i) => {
      await sleep(i * 60);
      for (const p of jobs[i]) {
        if (done) return;
        await crew.frame(c, p, { reach: rand(320, 480), drag: size(p), hold: 180, onFill: () => reveal(p) });
      }
    }));
    if (done || !photo) { finish(); return; }
    await crew.frame(cursors[3], photo, { reach: rand(320, 480), drag: size(photo), hold: 280, onFill: () => reveal(photo) });
    await sleep(300);
    finish();
  })();
})();

// ---------- Headlines decode from glyph noise as they appear ----------
const GLYPHS = "▓▒░<>/\\[]{}=+*#_01ΔΣ";
function headline(el) {
  if (reduceMotion || el.dataset.scrambled || !el.matches("h1, h2, .ch-title")) return;
  el.dataset.scrambled = "1";
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) if (walker.currentNode.textContent.trim()) nodes.push({ n: walker.currentNode, text: walker.currentNode.textContent });
  const total = nodes.reduce((s, x) => s + x.text.length, 0);
  const t0 = performance.now(), dur = Math.min(1100, 380 + total * 22);
  const frame = now => {
    const p = Math.min(1, (now - t0) / dur);
    const shown = Math.floor(p * total);
    let i = 0;
    for (const x of nodes) {
      let out = "";
      for (const ch of x.text) {
        out += i < shown || ch === " " || ch === "\n" ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        i++;
      }
      x.n.textContent = out;
    }
    if (p < 1) requestAnimationFrame(frame);
    else nodes.forEach(x => { x.n.textContent = x.text; });
  };
  requestAnimationFrame(frame);
  setTimeout(() => nodes.forEach(x => { x.n.textContent = x.text; }), dur + 200); // always ends on the real words
}

// ---------- Count-up numbers (start once their piece is built) ----------
function countUp(el) {
  const nums = el.matches("[data-count]") ? [el] : [...el.querySelectorAll("[data-count]")];
  nums.forEach(n => {
    const end = +n.dataset.count, pad = +(n.dataset.pad || 0), suffix = n.dataset.suffix || "", t0 = performance.now();
    const fmt = v => String(v).padStart(pad, "0") + suffix;
    if (reduceMotion) { n.textContent = fmt(end); return; }
    const step = now => {
      const p = Math.min(1, (now - t0) / 1400);
      n.textContent = fmt(Math.round(end * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { n.textContent = fmt(end); }, 1600); // always lands on the real number
  });
}

// ---------- Hero: live "editor" timeline on the REC panel ----------
(() => {
  const tc = document.getElementById("tc");
  const fill = document.querySelector(".hud-rec .bar i");
  if (!tc || !fill || reduceMotion) return;
  const loop = now => {
    const t = (now / 1000) % 36;
    fill.style.width = (t / 36 * 100).toFixed(2) + "%";
    tc.textContent = "00:00:" + String(Math.floor(t)).padStart(2, "0");
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})();

// ---------- Hero: mouse parallax on the portrait, PORTFOLIO word and REC panel ----------
(() => {
  const hero = document.querySelector(".hero");
  if (!hero || reduceMotion || !finePointer) return;
  const layers = [...hero.querySelectorAll("[data-depth]")];
  let tx = 0, ty = 0, x = 0, y = 0;
  hero.addEventListener("pointermove", e => {
    const r = hero.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - .5;
    ty = (e.clientY - r.top) / r.height - .5;
  });
  hero.addEventListener("pointerleave", () => { tx = ty = 0; });
  const loop = () => {
    x += (tx - x) * .06; y += (ty - y) * .06;
    for (const el of layers) {
      const d = +el.dataset.depth;
      el.style.translate = `${(x * d).toFixed(2)}px ${(y * d).toFixed(2)}px`;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
})();

// ---------- Magnetic buttons, and your own cursor joins the crew with a "you" tag ----------
if (finePointer && !reduceMotion) {
  document.querySelectorAll(".magnetic").forEach(el => {
    el.style.transition = "translate .35s cubic-bezier(.2,.8,.2,1), box-shadow .25s, filter .25s";
    el.addEventListener("pointermove", e => {
      const r = el.getBoundingClientRect();
      el.style.translate = `${(e.clientX - r.left - r.width / 2) * .25}px ${(e.clientY - r.top - r.height / 2) * .35}px`;
    });
    el.addEventListener("pointerleave", () => { el.style.translate = ""; });
  });
  const tag = document.querySelector(".you-tag");
  if (tag) {
    addEventListener("pointermove", e => {
      tag.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 18}px)`;
      tag.classList.add("on");
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => tag.classList.remove("on"));
  }
}

// ---------- Navigation ----------
(() => {
  const toggle = document.querySelector(".menu-toggle");
  const menu = document.getElementById("mobile-menu");
  const setMenu = open => {
    toggle.setAttribute("aria-expanded", open);
    toggle.querySelector(".lbl").textContent = open ? "Close" : "Menu";
    menu.hidden = !open;
    document.documentElement.style.overflow = open ? "hidden" : "";
  };
  toggle.addEventListener("click", () => setMenu(menu.hidden));
  menu.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
  addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { setMenu(false); toggle.focus(); } });
  addEventListener("resize", () => { if (innerWidth > 980 && !menu.hidden) setMenu(false); });
})();

// ---------- Scroll: progress bar and process line ----------
(() => {
  const bar = document.querySelector(".progress span");
  const nav = document.querySelector(".nav");
  const steps = document.querySelector(".steps");
  const line = document.querySelector(".steps-line span");
  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    nav.classList.toggle("solid", scrollY > 40);
    if (steps && line) {
      const r = steps.getBoundingClientRect();
      line.style.transform = `scaleX(${clamp((innerHeight * .85 - r.top) / (r.height + innerHeight * .35))})`;
    }
  };
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  update();
})();

// ---------- Ad reels: only those on screen play, tap opens the full ad with sound ----------
(() => {
  const vids = [...document.querySelectorAll(".reel video")];
  const viewer = document.getElementById("viewer");
  const body = viewer.querySelector(".viewer-body");
  const cap = viewer.querySelector("p");
  const onScreen = new Set();
  // Phones and slow connections play fewer loops at once so scrolling stays smooth
  const limit = () => (innerWidth < 700 ? 2 : 6);
  const sync = () => {
    let n = 0;
    for (const v of vids) {
      if (onScreen.has(v) && !viewer.open && n < limit()) { n++; v.play().catch(() => { /* poster stays visible */ }); }
      else v.pause();
    }
  };
  if (vids.length && !reduceMotion) {
    const io = new IntersectionObserver(entries => {
      for (const e of entries) e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target);
      sync();
    }, { threshold: .5 });
    vids.forEach(v => io.observe(v));
    document.addEventListener("visibilitychange", () => { if (document.hidden) vids.forEach(v => v.pause()); else sync(); });
  }
  const open = (node, text) => {
    body.innerHTML = "";
    body.appendChild(node);
    cap.textContent = text;
    viewer.showModal();
    document.documentElement.classList.add("viewer-open");
    sync();
  };
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-video], [data-image], [data-youtube]");
    if (!t) return;
    if (t.dataset.youtube) {
      // Full videos live on YouTube (free, unlimited) and play here, in their own shape
      e.preventDefault();
      const id = encodeURIComponent(t.dataset.youtube);
      const f = document.createElement("iframe");
      f.className = "yt " + ({ "9:16": "tall", "4:5": "portrait", "3:4": "portrait" }[t.dataset.shape] || "wide");
      f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`;
      f.title = t.dataset.title || "Video";
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      open(f, t.dataset.title || "");
      const a = Object.assign(document.createElement("a"), { href: `https://www.youtube.com/watch?v=${id}`, target: "_blank", rel: "noopener", textContent: "Open on YouTube ↗" });
      cap.appendChild(a);
      return;
    }
    if (t.dataset.video) {
      const v = document.createElement("video");
      Object.assign(v, { src: t.dataset.video, controls: true, playsInline: true, poster: t.querySelector("video").poster, preload: "auto" });
      v.setAttribute("playsinline", "");
      v.addEventListener("error", () => { cap.textContent = "This ad couldn't load. Message Aman on WhatsApp and he'll send it to you."; });
      open(v, t.dataset.title + " · " + (t.dataset.note || "full ad"));
      v.play().catch(() => { /* the visitor can press play */ });
    } else {
      open(Object.assign(document.createElement("img"), { src: t.dataset.image, alt: t.dataset.title }), t.dataset.title);
    }
  });
  viewer.querySelector(".close").addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener("close", () => {
    body.innerHTML = "";
    document.documentElement.classList.remove("viewer-open");
    sync();
  });

  // 3D tilt with a light glare that follows the pointer (mouse users only)
  if (finePointer && !reduceMotion) document.querySelectorAll(".reel").forEach(c => {
    const f = c.querySelector(".reel-frame");
    const glare = document.createElement("span");
    glare.className = "glare";
    f.appendChild(glare);
    c.addEventListener("pointermove", e => {
      const r = f.getBoundingClientRect(), px = clamp((e.clientX - r.left) / r.width), py = clamp((e.clientY - r.top) / r.height);
      f.style.transform = `perspective(800px) rotateY(${(px - .5) * 12}deg) rotateX(${(.5 - py) * 10}deg) translateY(-8px) scale(1.02)`;
      f.style.setProperty("--gx", px * 100 + "%");
      f.style.setProperty("--gy", py * 100 + "%");
    });
    c.addEventListener("pointerleave", () => { f.style.transform = ""; });
  });
})();

// ---------- Work page: filters and deep links ----------
(() => {
  const groups = [...document.querySelectorAll("[data-group]")];
  if (!groups.length) return;
  const btns = [...document.querySelectorAll(".filters button")];
  const empty = document.getElementById("work-empty");
  const EMPTY = {
    audio: ["No public audio samples are listed yet. A player will appear only when a real, approved track is added.", "services-brand-songs-audio.html"],
    ai: ["AI-assisted work is shown under the output it produced. Tell us what you have in mind, or read about this service.", "services-ai-creative-agents.html"],
    business: ["Full management case studies will be added when approved examples are available.", "services-business-brand.html"],
  };
  const apply = cat => {
    let any = false;
    groups.forEach(g => {
      let n = 0;
      g.querySelectorAll("[data-cat]").forEach(t => {
        const show = cat === "all" || t.dataset.cat.split(" ").includes(cat);
        t.classList.toggle("hide", !show);
        if (show) n++;
      });
      g.hidden = !n;
      if (n) any = true; // newly shown pieces are built by the crew as they come into view
    });
    btns.forEach(b => b.classList.toggle("on", b.dataset.filter === cat));
    empty.hidden = any;
    if (!any) {
      const [msg, href] = EMPTY[cat];
      empty.querySelector("p").textContent = msg;
      empty.querySelector("#empty-svc").href = href;
    }
  };
  btns.forEach(b => b.addEventListener("click", () => {
    apply(b.dataset.filter);
    history.replaceState(null, "", b.dataset.filter === "all" ? location.pathname : `?cat=${b.dataset.filter}`);
  }));
  const fromUrl = params.get("cat");
  if (fromUrl && btns.some(b => b.dataset.filter === fromUrl)) apply(fromUrl);
})();

// ---------- Service finder search ----------
(() => {
  const input = document.getElementById("q");
  const data = document.getElementById("svc-index");
  if (!input || !data) return;
  const items = JSON.parse(data.textContent);
  const box = input.parentElement.querySelector(".search-results");
  const safe = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const render = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) { box.hidden = true; return; }
    const hits = items
      .map(it => {
        const title = it.t.toLowerCase(), hay = `${title} ${it.d} ${it.s} ${it.k}`.toLowerCase();
        return { it, ok: words.every(w => hay.includes(w)), score: words.filter(w => title.includes(w)).length };
      })
      .filter(x => x.ok).sort((a, b) => b.score - a.score).slice(0, 6);
    box.innerHTML = hits.length
      ? hits.map(({ it }) => `<li><a href="${it.u}"><b>${safe(it.t)}</b><small><em>${safe(it.s)}</em> · ${safe(it.d)}</small></a></li>`).join("")
      : `<li><a href="contact.html"><b>No exact match. Let's work it out together →</b><small>Tell us what you need and we'll point you to the right place.</small></a></li>`;
    box.hidden = false;
  };
  input.addEventListener("input", render);
  input.addEventListener("focus", render);
  document.addEventListener("click", e => { if (!input.parentElement.contains(e.target)) box.hidden = true; });
  input.addEventListener("keydown", e => {
    if (e.key === "Escape") box.hidden = true;
    if (e.key === "Enter") { const a = box.querySelector("a"); if (a) location.href = a.href; }
  });
})();

// ---------- Contact: prepare a message, the visitor sends it themselves ----------
(() => {
  const form = document.getElementById("brief-form");
  if (!form) return;
  const WA = "https://wa.me/9779768907220";
  const EMAIL = "a.man.creation.contact@gmail.com";
  const callFields = form.querySelector(".call-fields");
  const err = form.querySelector(".form-err");
  const draft = form.querySelector(".draft");
  const out = draft.querySelector("textarea");
  const f = form.elements;
  const service = params.get("service");
  if (service === "several") f.service.value = "not-sure";
  else if (service && [...f.service.options].some(o => o.value === service)) f.service.value = service;
  const syncCall = () => { callFields.hidden = f.method.value !== "call"; };
  if (params.get("method") === "call") f.method.value = "call";
  f.method.addEventListener("change", syncCall);
  syncCall();
  form.addEventListener("input", () => { draft.hidden = true; }); // an edited form never reuses an old draft
  form.addEventListener("submit", e => {
    e.preventDefault();
    const name = f.name.value.trim(), about = f.about.value.trim(), isCall = f.method.value === "call";
    const missing = !name ? "Please add your name." : !about ? "Please add a little about your project." : isCall && !f.contact.value.trim() ? "Please add a phone number or email so a call can be arranged." : "";
    err.hidden = !missing;
    err.textContent = missing;
    if (missing) return;
    const lines = [`Hi Aman, I'm ${name}.`, "", `I need help with: ${f.service.selectedOptions[0].textContent}`, "", about];
    if (isCall) lines.push("", `I'd like to arrange a call. Contact: ${f.contact.value.trim()}`);
    if (isCall && f.times.value.trim()) lines.push(`Suitable times: ${f.times.value.trim()}`);
    if (f.deadline.value.trim()) lines.push("", `Desired deadline: ${f.deadline.value.trim()}`);
    if (f.budget.value.trim()) lines.push(`Approximate budget: ${f.budget.value.trim()}`);
    const text = lines.join("\n");
    out.value = text;
    draft.querySelector("#send-wa").href = `${WA}?text=${encodeURIComponent(text)}`;
    draft.querySelector("#send-mail").href = `mailto:${EMAIL}?subject=${encodeURIComponent("Project enquiry from " + name)}&body=${encodeURIComponent(text)}`;
    draft.hidden = false;
    draft.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
  });
  draft.querySelector("#copy-msg").addEventListener("click", async e => {
    try { await navigator.clipboard.writeText(out.value); e.target.textContent = "Copied"; }
    catch { out.select(); e.target.textContent = "Press Ctrl+C to copy"; }
  });
})();

const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

// BetterCloud: pick any colour instead of SoundCloud's orange (the "Color" row in the "…" menu, under Theme).
// It only changes a few CSS variables on <html> (hue.css, classic.css and content.css use them), so nothing runs while
// you browse or scroll. Never do this with a CSS filter or by visiting elements: that is what made the old version lag.
// Waveforms are canvases; hue-page.js swaps their orange as SoundCloud draws them.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const KEY = "bcHue", root = document.documentElement;
  const ORANGE = { h: 20, s: 1, v: 1 };

  // ---------- colour maths: h 0-360, s and v 0-1, rgb 0-255 ----------
  const toRgb = ({ h, s, v }) => [5, 3, 1].map((n) => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); });
  function toHsv([r, g, b]) {
    const v = Math.max(r, g, b), d = v - Math.min(r, g, b);
    const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s: v ? d / v : 0, v: v / 255 };
  }
  const hex = (c) => "#" + c.map((x) => x.toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
  const lum = (c) => c.map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  // the same colour, moved just far enough to be seen as text or a thin line on that background
  function seen(c, bg, least, towards) { let out = c; for (let t = 0.05; contrast(out, bg) < least && t <= 1; t += 0.05) out = mix(c, towards, t); return out; }
  const inkOn = (c) => (contrast(c, WHITE) >= 2.2 ? "#fff" : "#222");

  function build(hsv) {
    const c = toRgb(hsv), deep = mix(c, BLACK, 0.14);
    const onDark = seen(c, [24, 24, 24], 3, WHITE), onLight = seen(c, WHITE, 2, BLACK);
    const wave = (x) => ({ "255,119,0": mix(x, WHITE, 0.14), "255,85,0": x, "255,101,0": x, "255,51,0": mix(x, BLACK, 0.1), "255,191,153": mix(x, WHITE, 0.6) });
    return {
      hsv, hex: hex(c),
      vars: {
        "--bc-acc": hex(c), "--bc-acc2": hex(deep), "--bc-acc-top": hex(mix(c, WHITE, 0.14)), "--bc-ink": inkOn(c),
        "--bc-vis-d": hex(onDark), "--bc-vis-l": hex(onLight), "--bc-vis-ink-d": inkOn(onDark), "--bc-vis-ink-l": inkOn(onLight)
      },
      wave: { dark: wave(onDark), light: wave(onLight) }
    };
  }

  // ---------- apply and save ----------
  let now = null, shown = [];                          // now: null = SoundCloud's own orange
  function paint(set) {
    now = set;
    root.classList.toggle("bc-hue", !!set);
    if (set) for (const k in set.vars) root.style.setProperty(k, set.vars[k]); else shown.forEach((k) => root.style.removeProperty(k));
    shown = set ? Object.keys(set.vars) : [];
  }
  const toPage = () => {                               // localStorage: the page script reads it, and it is there before the first paint
    try { if (now) localStorage.setItem(KEY, JSON.stringify(now)); else localStorage.removeItem(KEY); } catch (_) {}
    dispatchEvent(new Event("bc:hue"));
  };
  function save() { toPage(); if (now) chrome.storage.local.set({ [KEY]: now }); else chrome.storage.local.remove(KEY); }
  const valid = (x) => x && x.vars && x.hsv && x.wave;
  const same = (a, b) => (a ? a.hex : "") === (b ? b.hex : "");
  try { const x = JSON.parse(localStorage.getItem(KEY)); if (valid(x)) paint(x); } catch (_) {}
  const take = (x) => { x = valid(x) ? x : null; if (!same(x, now)) { paint(x); toPage(); } };
  chrome.storage.local.get(KEY, (r) => take(r[KEY]));
  chrome.storage.onChanged.addListener((c) => { if (c[KEY]) take(c[KEY].newValue); });   // other open tabs

  // While dragging, the page follows along once per finished frame. A page with a thousand songs needs too long for that
  // (about 170 ms), so there only the wheel moves and the page follows when you pause or let go.
  let waiting = null, busy = false, heavy = false, pause = 0;
  function preview(hsv) {
    waiting = hsv;
    if (busy) return;
    clearTimeout(pause);
    if (heavy) { pause = setTimeout(show, 150); return; }
    busy = true;
    requestAnimationFrame(() => { show(); setTimeout(() => { busy = false; if (waiting) preview(waiting); }, 0); });
  }
  function show() {
    if (!waiting) return;
    const t = performance.now();
    paint(build(waiting));
    waiting = null;
    if (document.body) getComputedStyle(document.body).color;    // makes the browser restyle now, so it can be timed
    heavy = performance.now() - t > 30;
  }
  const commit = (hsv) => { waiting = null; clearTimeout(pause); paint(hsv && build(hsv)); save(); };

  // ---------- the row in the menu ----------
  let open = false;
  (globalThis.__bcMenu = globalThis.__bcMenu || []).push((ul) => {
    let at = now ? { ...now.hsv } : { ...ORANGE };
    const box = document.createElement("li");
    box.className = "bc-x bc-hue-box";
    box.innerHTML = `
      <button type="button" class="bc-x-row bc-x-more" aria-expanded="${open}"><span>Color</span><em class="bc-hue-dot" aria-hidden="true"></em><b aria-hidden="true"></b></button>
      <div class="bc-hue-pane"${open ? "" : " hidden"}>
        <div class="bc-hue-wheel" role="slider" tabindex="0" aria-label="Color" aria-valuemin="0" aria-valuemax="360"><span></span></div>
        <input type="range" class="bc-hue-light" min="25" max="100" aria-label="Brightness">
        <div class="bc-hue-end"><input type="text" class="bc-x-custom bc-hue-hex" maxlength="7" spellcheck="false" aria-label="Color code"><button type="button" class="bc-hue-reset">Reset</button></div>
      </div>`;
    const $ = (s) => box.querySelector(s), wheel = $(".bc-hue-wheel"), light = $(".bc-hue-light"), code = $(".bc-hue-hex");
    function draw(typing) {
      const a = (at.h * Math.PI) / 180, c = hex(toRgb(at));
      box.style.setProperty("--pick", c);
      box.style.setProperty("--pick-full", hex(toRgb({ ...at, v: 1 })));
      box.style.setProperty("--x", 50 + Math.sin(a) * at.s * 50 + "%");
      box.style.setProperty("--y", 50 - Math.cos(a) * at.s * 50 + "%");
      box.style.setProperty("--dim", String(1 - at.v));
      light.value = Math.round(at.v * 100);
      if (!typing) code.value = c;
      wheel.setAttribute("aria-valuenow", Math.round(at.h));
      wheel.setAttribute("aria-valuetext", c);
    }
    function aim(e) {
      const r = wheel.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      at.h = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
      at.s = Math.min(1, Math.hypot(x, y) * 2);
      draw(); preview(at);
    }
    let held = false;
    wheel.addEventListener("pointerdown", (e) => { if (e.button) return; held = true; try { wheel.setPointerCapture(e.pointerId); } catch (_) {} aim(e); });
    wheel.addEventListener("pointermove", (e) => { if (held) aim(e); });
    ["pointerup", "pointercancel"].forEach((t) => wheel.addEventListener(t, () => { if (held) { held = false; commit(at); } }));
    wheel.addEventListener("keydown", (e) => {
      const d = { ArrowRight: [5, 0], ArrowLeft: [-5, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
      if (!d) return;
      e.preventDefault();
      at.h = (at.h + d[0] + 360) % 360; at.s = Math.max(0, Math.min(1, at.s + d[1]));
      draw(); commit(at);
    });
    light.addEventListener("input", () => { at.v = light.value / 100; draw(); preview(at); });
    light.addEventListener("change", () => commit(at));
    code.addEventListener("input", () => {
      const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(code.value.trim());
      if (!m) return;
      const t = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
      at = toHsv([0, 2, 4].map((i) => parseInt(t.slice(i, i + 2), 16)));
      at.v = Math.max(0.25, at.v);
      draw(true); commit(at);
    });
    code.addEventListener("change", () => draw());
    $(".bc-hue-reset").addEventListener("click", () => { at = { ...ORANGE }; draw(); commit(null); });
    ["keydown", "keyup", "keypress"].forEach((t) => box.addEventListener(t, (e) => e.stopPropagation()));   // no player shortcuts while in here
    const more = $(".bc-x-more");
    more.addEventListener("click", () => { open = !open; more.setAttribute("aria-expanded", String(open)); $(".bc-hue-pane").hidden = !open; });
    draw();
    ul.append(box);
  });
})();

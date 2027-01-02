// BetterCloud on soundcloud.com: Sound popover in the player bar (speed, effects, EQ),
// in-page shuffle, lite mode, classic look.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const PRESETS = [
    { label: "Normal", speed: 1 },
    { label: "Sped up", speed: 1.25 },
    { label: "Nightcore", speed: 1.35 },
    { label: "Slowed", speed: 0.8 }
  ];
  const EQ_BANDS = ["60", "150", "400", "1k", "2.4k", "6k", "15k"];
  const EQ_PRESETS = [
    { label: "Flat",   g: [0, 0, 0, 0, 0, 0, 0] },
    { label: "Bass",   g: [6, 4, 1, 0, 0, 0, 0] },
    { label: "Vocal",  g: [-2, -1, 1, 3, 3, 1, 0] },
    { label: "Treble", g: [0, 0, 0, 0, 2, 4, 5] },
    { label: "Loud",   g: [5, 3, 0, -1, 0, 3, 4] },
    { label: "Lo-fi",  g: [-6, -2, 1, 2, 0, -6, -12] }
  ];
  const FLAT = [0, 0, 0, 0, 0, 0, 0];
  const DEFAULTS = {
    speed: 1, preservePitch: false,
    bass: 0, reverb: 0, spatial: false, boost: 1, eq: FLAT.slice(),
    lite: true, classic: true, tab: "speed"
  };
  const SLEEP = [0, 15, 30, 45, 60, 90];

  const ICON_TUNE = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2 4h7M13 4h1M2 12h1M7 12h7M2 8h3M9 8h5"/><circle cx="11" cy="4" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="7" cy="8" r="1.6"/></g></svg>';

  // ================= Player-bar button =================
  const ctl = document.createElement("div");
  ctl.className = "playControls__control bc-ctl";
  ctl.innerHTML = `
    <button type="button" class="bc-ctl-btn sc-ir sc-button sc-button-secondary sc-button-small sc-button-icon"
      title="Sound settings (BetterCloud)" aria-haspopup="dialog" aria-expanded="false">
      <div>${ICON_TUNE}</div></button>
    <span class="bc-ctl-badge" hidden></span>`;
  const ctlBtn = ctl.querySelector("button"), badge = ctl.querySelector(".bc-ctl-badge");

  // ================= Popover =================
  const sw = (cls, title, sub) => `
    <label class="bc-switch"><span class="bc-switch-text">${title}${sub ? `<small>${sub}</small>` : ""}</span>
      <input type="checkbox" class="${cls}"><i aria-hidden="true"></i></label>`;
  const slider = (key, label, min, max, step) => `
    <div class="bc-field">
      <div class="bc-row"><label for="bc-${key}">${label}</label><output class="bc-o-${key}"></output></div>
      <input id="bc-${key}" class="bc-range bc-r-${key}" type="range" min="${min}" max="${max}" step="${step}">
    </div>`;

  const pop = document.createElement("div");
  pop.id = "bc-pop";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Sound settings");
  pop.hidden = true;
  pop.innerHTML = `
    <div class="bc-head">
      <h2>Sound</h2>
      <button type="button" class="bc-link bc-reset">Reset all</button>
    </div>
    <div class="bc-tabs" role="tablist">
      <button type="button" role="tab" data-tab="speed">Speed</button>
      <button type="button" role="tab" data-tab="fx">Effects</button>
      <button type="button" role="tab" data-tab="eq">EQ</button>
    </div>

    <section class="bc-panel" data-panel="speed" role="tabpanel">
      <div class="bc-readout"><b class="bc-o-speed"></b><span class="bc-o-pitch"></span></div>
      <input class="bc-range bc-r-speed" type="range" min="0.5" max="2" step="0.01" aria-label="Speed">
      <div class="bc-seg bc-presets"></div>
      ${sw("bc-keep", "Keep original pitch", "Change tempo only")}
      <div class="bc-grid3">
        <button type="button" class="bc-btn" data-seek="-10">−10s</button>
        <button type="button" class="bc-btn" data-seek="10">+10s</button>
        <button type="button" class="bc-btn bc-sleep">Sleep: off</button>
      </div>
    </section>

    <section class="bc-panel" data-panel="fx" role="tabpanel">
      ${slider("bass", "Bass boost", 0, 15, 0.5)}
      ${slider("reverb", "Reverb", 0, 1, 0.01)}
      ${slider("boost", "Volume boost", 1, 2, 0.05)}
      ${sw("bc-spatial", "8D audio", "Sound slowly circles around you")}
    </section>

    <section class="bc-panel" data-panel="eq" role="tabpanel">
      <div class="bc-seg bc-seg-3 bc-eq-presets"></div>
      <div class="bc-eq">
        ${EQ_BANDS.map((b, i) => `
          <div class="bc-eq-band">
            <output class="bc-eq-val"></output>
            <input class="bc-vrange" type="range" min="-12" max="12" step="1" data-band="${i}" aria-label="${b} Hz">
            <span class="bc-eq-hz">${b}</span>
          </div>`).join("")}
      </div>
    </section>

    <div class="bc-foot">
      ${sw("bc-lite", "Lite mode", "")}
      ${sw("bc-classic", "2018 look", "")}
    </div>
    <p class="bc-keys"><kbd>[</kbd> <kbd>]</kbd> speed · <kbd>\\</kbd> normal speed</p>`;
  (document.body || document.documentElement).appendChild(pop);

  const $ = (sel) => pop.querySelector(sel);
  const el = {
    speed: $(".bc-r-speed"), bass: $(".bc-r-bass"), reverb: $(".bc-r-reverb"), boost: $(".bc-r-boost"),
    keep: $(".bc-keep"), spatial: $(".bc-spatial"), lite: $(".bc-lite"), classic: $(".bc-classic"),
    oSpeed: $(".bc-o-speed"), oPitch: $(".bc-o-pitch"), oBass: $(".bc-o-bass"), oReverb: $(".bc-o-reverb"), oBoost: $(".bc-o-boost"),
    sleep: $(".bc-sleep")
  };
  const presetBtns = PRESETS.map((p) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "bc-seg-btn"; b.textContent = p.label;
    b.onclick = () => { s.speed = p.speed; push(); };
    $(".bc-presets").appendChild(b);
    return b;
  });
  const eqPresetBtns = EQ_PRESETS.map((p) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "bc-seg-btn"; b.textContent = p.label;
    b.onclick = () => { s.eq = p.g.slice(); push(); };
    $(".bc-eq-presets").appendChild(b);
    return b;
  });
  const eqInputs = [...pop.querySelectorAll(".bc-vrange")];
  const eqVals = [...pop.querySelectorAll(".bc-eq-val")];

  let s = { ...DEFAULTS };

  const fill = (r) => r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min)) * 100 + "%");
  const sameEq = (a, b) => a.every((v, i) => v === b[i]);

  function render() {
    if (!Array.isArray(s.eq) || s.eq.length !== 7) s.eq = FLAT.slice();
    el.speed.value = s.speed; el.bass.value = s.bass; el.reverb.value = s.reverb; el.boost.value = s.boost;
    [el.speed, el.bass, el.reverb, el.boost].forEach(fill);
    el.keep.checked = s.preservePitch; el.spatial.checked = s.spatial;
    el.lite.checked = s.lite; el.classic.checked = s.classic;

    el.oSpeed.textContent = s.speed.toFixed(2) + "×";
    const st = 12 * Math.log2(s.speed);
    el.oPitch.textContent = s.preservePitch || Math.abs(st) < 0.05 ? "Original pitch" : `${st > 0 ? "+" : ""}${st.toFixed(1)} semitones`;
    el.oBass.textContent = s.bass ? `+${s.bass} dB` : "Off";
    el.oReverb.textContent = s.reverb ? Math.round(s.reverb * 100) + "%" : "Off";
    el.oBoost.textContent = s.boost === 1 ? "Off" : Math.round(s.boost * 100) + "%";
    presetBtns.forEach((b, i) => b.classList.toggle("on", Math.abs(PRESETS[i].speed - s.speed) < 0.001));

    eqInputs.forEach((r, i) => {
      r.value = s.eq[i];
      const p = ((s.eq[i] + 12) / 24) * 100;
      r.style.setProperty("--lo", Math.min(p, 50) + "%"); r.style.setProperty("--hi", Math.max(p, 50) + "%");
      eqVals[i].textContent = s.eq[i] > 0 ? "+" + s.eq[i] : String(s.eq[i]);
    });
    eqPresetBtns.forEach((b, i) => b.classList.toggle("on", sameEq(EQ_PRESETS[i].g, s.eq)));

    // tabs
    pop.querySelectorAll(".bc-tabs [data-tab]").forEach((t) => {
      const on = t.dataset.tab === s.tab;
      t.classList.toggle("on", on); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1;
    });
    pop.querySelectorAll(".bc-panel").forEach((p) => { p.hidden = p.dataset.panel !== s.tab; });

    const eqOn = !sameEq(s.eq, FLAT);
    const fxOn = !!(s.bass || s.reverb || s.spatial || s.boost !== 1 || eqOn);
    pop.querySelector('[data-tab="fx"]').classList.toggle("dot", !!(s.bass || s.reverb || s.spatial || s.boost !== 1));
    pop.querySelector('[data-tab="eq"]').classList.toggle("dot", eqOn);
    ctl.classList.toggle("bc-active", s.speed !== 1 || fxOn);
    badge.hidden = s.speed === 1;
    badge.textContent = s.speed.toFixed(2).replace(/0$/, "") + "×";
    document.documentElement.classList.toggle("scfx-lite", s.lite);
    document.documentElement.classList.toggle("scfx-classic", s.classic);
  }

  function sendToPage() {
    const { speed, preservePitch, bass, reverb, spatial, boost, eq } = s;
    window.postMessage({ __scfx: "settings", speed, preservePitch, bass, reverb, spatial, boost, eq }, "*");
  }
  function push() { render(); chrome.storage.local.set({ scfx: s }); sendToPage(); }

  const num = (k, input) => input.addEventListener("input", () => { s[k] = Number(input.value); push(); });
  num("speed", el.speed); num("bass", el.bass); num("reverb", el.reverb); num("boost", el.boost);
  const chk = (k, input) => input.addEventListener("change", () => { s[k] = input.checked; push(); });
  chk("preservePitch", el.keep); chk("spatial", el.spatial); chk("lite", el.lite); chk("classic", el.classic);
  eqInputs.forEach((r, i) => r.addEventListener("input", () => { s.eq = s.eq.slice(); s.eq[i] = Number(r.value); push(); }));

  pop.querySelector(".bc-tabs").addEventListener("click", (e) => {
    const t = e.target.closest("[data-tab]"); if (!t) return;
    s.tab = t.dataset.tab; render(); chrome.storage.local.set({ scfx: s });
  });
  pop.querySelector(".bc-tabs").addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const tabs = ["speed", "fx", "eq"], i = tabs.indexOf(s.tab);
    s.tab = tabs[(i + (e.key === "ArrowRight" ? 1 : 2)) % 3]; render();
    pop.querySelector(`[data-tab="${s.tab}"]`).focus();
  });
  $(".bc-reset").addEventListener("click", () => { s = { ...DEFAULTS, eq: FLAT.slice(), lite: s.lite, classic: s.classic, tab: s.tab }; push(); });
  pop.querySelectorAll("[data-seek]").forEach((b) =>
    b.addEventListener("click", () => window.postMessage({ __scfx: "seek", by: Number(b.dataset.seek) }, "*")));

  // ---------- Open / close ----------
  function place() {
    const r = ctlBtn.getBoundingClientRect();
    const w = pop.offsetWidth || 320;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
    pop.style.left = left + "px";
    const bar = document.querySelector(".playControls__inner");
    const top = bar ? bar.getBoundingClientRect().top : r.top;
    pop.style.bottom = (innerHeight - top + 8) + "px";
  }
  function openPop(v) {
    pop.hidden = !v;
    ctlBtn.setAttribute("aria-expanded", String(v));
    ctlBtn.classList.toggle("sc-button-selected", v);
    if (v) place();
  }
  ctlBtn.addEventListener("click", (e) => { e.stopPropagation(); openPop(pop.hidden); });
  document.addEventListener("pointerdown", (e) => {
    if (!pop.hidden && !pop.contains(e.target) && !ctl.contains(e.target)) openPop(false);
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) { openPop(false); ctlBtn.focus(); } });
  addEventListener("resize", () => { if (!pop.hidden) place(); });

  function mountCtl() {
    if (ctl.isConnected) return;
    const after = document.querySelector(".playControls__repeat");
    if (after && after.parentNode) after.parentNode.insertBefore(ctl, after.nextSibling);
  }
  mountCtl();

  // ---------- Sleep timer ----------
  let sleepIdx = 0, sleepEnd = 0, sleepTick = null;
  function sleepRender() {
    if (!sleepEnd) { el.sleep.textContent = "Sleep: off"; el.sleep.classList.remove("on"); return; }
    const left = Math.max(0, sleepEnd - Date.now());
    const m = Math.floor(left / 60000), sec = Math.floor((left % 60000) / 1000);
    el.sleep.textContent = `Sleep ${m}:${String(sec).padStart(2, "0")}`;
    el.sleep.classList.add("on");
    if (left === 0) {
      window.postMessage({ __scfx: "pause" }, "*");
      sleepIdx = 0; sleepEnd = 0; clearInterval(sleepTick); sleepRender();
    }
  }
  el.sleep.addEventListener("click", () => {
    sleepIdx = (sleepIdx + 1) % SLEEP.length;
    clearInterval(sleepTick);
    sleepEnd = SLEEP[sleepIdx] ? Date.now() + SLEEP[sleepIdx] * 60000 : 0;
    if (sleepEnd) sleepTick = setInterval(sleepRender, 1000);
    sleepRender();
    if (sleepEnd) el.sleep.textContent = `Sleep ${SLEEP[sleepIdx]}m`;
  });

  // ---------- Keyboard shortcuts ----------
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (t && t.closest && t.closest("textarea, select, input:not([type=range]), [contenteditable=''], [contenteditable=true], [role=textbox]")) return;
    if (e.key === "[") s.speed = Math.max(0.5, +(s.speed - 0.05).toFixed(2));
    else if (e.key === "]") s.speed = Math.min(2, +(s.speed + 0.05).toFixed(2));
    else if (e.key === "\\") s.speed = 1;
    else return;
    e.preventDefault(); e.stopPropagation(); push();
  }, true);

  // A tiny gradient definition the header logo can use (white → slightly dimmer white).
  if (!document.getElementById("bc-defs")) {
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    defs.id = "bc-defs"; defs.setAttribute("aria-hidden", "true");
    defs.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
    defs.innerHTML = '<defs><linearGradient id="bc-logo-grad" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ffffff" stop-opacity="0.72"/></linearGradient></defs>';
    (document.body || document.documentElement).appendChild(defs);
  }

  // Centre the visible header logo inside its colour block (signed-in shows only the
  // cloud icon inside a wider link, which left a big empty gap on the right).
  function centreLogo() {
    const block = document.querySelector(".header__logo");
    if (!block) return;
    block.style.removeProperty("--bc-logo-shift");
    const art = [...block.querySelectorAll("svg, img")].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0);
    if (!art) return;
    const b = block.getBoundingClientRect();
    const shift = Math.round(((b.right - art.right) - (art.left - b.left)) / 2);
    if (Math.abs(shift) > 1) block.style.setProperty("--bc-logo-shift", shift + "px");
  }
  addEventListener("load", () => setTimeout(centreLogo, 300));
  addEventListener("resize", centreLogo);
  setTimeout(centreLogo, 1500);

  // Tag the page type on <html> so page-specific fixes can target it (e.g. Messages).
  let lastPath = "";
  function tagPage() {
    if (location.pathname === lastPath) return;
    lastPath = location.pathname;
    document.documentElement.dataset.bcPage = (location.pathname.split("/")[1] || "home").toLowerCase();
  }
  tagPage();
  let logoEl = null;
  new MutationObserver(() => {
    tagPage(); if (!ctl.isConnected) mountCtl();
    const l = document.querySelector(".header__logo");
    if (l && l !== logoEl) { logoEl = l; setTimeout(centreLogo, 200); }
  }).observe(document.documentElement, { childList: true, subtree: true });

  // Safety net for Messages: ask SoundCloud to re-measure its panels once the page and
  // the player bar have settled, so the reply box sits above the bar.
  let nudged = "";
  setInterval(() => {
    if (document.hidden || document.documentElement.dataset.bcPage !== "messages" || nudged === location.pathname) return;
    if (!document.querySelector(".playControls__inner") || !document.querySelector("textarea")) return;
    nudged = location.pathname;
    [200, 800, 2000].forEach((ms) => setTimeout(() => window.dispatchEvent(new Event("resize")), ms));
  }, 500);

  try { chrome.runtime.sendMessage({ type: "bc:fresh" }).catch(() => {}); } catch (_) {}   // background.js: newer version in the folder?
  chrome.storage.local.get("scfx", (r) => { s = { ...DEFAULTS, ...(r.scfx || {}) }; push(); });
  chrome.storage.onChanged.addListener((c) => {
    if (c.scfx && c.scfx.newValue) { s = { ...DEFAULTS, ...c.scfx.newValue }; render(); sendToPage(); }
  });

  // ================= True shuffle (built into the page) =================
  // List rows (list view, sets) and tiles (grid view) that SoundCloud uses.
  const ITEM_SEL = [
    ".trackList__item", ".soundList__item", ".systemPlaylistTrackList__item",
    ".chartTracks__item", ".badgeList__item", ".lazyLoadingList__list > li"
  ].join(",");
  // Only ever click real play buttons — never titles/artwork links (those navigate away).
  const PLAY_SEL = ".sc-button-play, .playButton, .trackItem__play, .compactTrackListItem__play";
  // The list containers we attach the button above.
  const LIST_SEL = ".lazyLoadingList, .trackList, .soundList, .badgeList, .systemPlaylistTrackList";

  let queue = [], pos = -1, shuffling = false, listEl = null;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // The in-page shuffle card.
  const ICON = {
    shuffle: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    prev: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
    again: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>'
  };
  const bar = document.createElement("div");
  bar.id = "scfx-shufbar";
  bar.innerHTML = `
    <button type="button" class="scfx-shuf sc-button sc-button-medium" title="Play this list in a real random order">
      ${ICON.shuffle.replace('width="18" height="18"', 'width="16" height="16"')}<span class="scfx-shuf-text"><b>Shuffle Play</b></span>
    </button>
    <select class="scfx-sort sc-button sc-button-secondary sc-button-medium" title="Play all your likes in this order">
      <option value="" selected disabled>Play in order…</option>
      <option value="liked-new">Recently liked</option>
      <option value="liked-old">First liked</option>
      <option value="most-liked">Most liked</option>
      <option value="most-played">Most played</option>
      <option value="least-played">Least played</option>
      <option value="newest">Newest uploads</option>
      <option value="oldest">Oldest uploads</option>
      <option value="title">Title A–Z</option>
      <option value="artist">Artist A–Z</option>
      <option value="shortest">Shortest</option>
      <option value="longest">Longest</option>
    </select>
    <button type="button" class="scfx-mix sc-button sc-button-secondary sc-button-medium" aria-haspopup="dialog" aria-expanded="false"
      title="Pick artists, genre, length and order">Customize</button>
    <div class="scfx-live">
      <div class="scfx-now"><small class="scfx-count"></small><span class="scfx-track"></span></div>
      <div class="scfx-ctrls">
        <button type="button" class="scfx-ic scfx-prev sc-button sc-button-secondary sc-button-medium sc-button-icon" title="Previous in shuffle">${ICON.prev}</button>
        <button type="button" class="scfx-ic scfx-next sc-button sc-button-secondary sc-button-medium sc-button-icon" title="Skip">${ICON.next}</button>
        <button type="button" class="scfx-ic scfx-again sc-button sc-button-secondary sc-button-medium sc-button-icon" title="Reshuffle">${ICON.again}</button>
        <button type="button" class="scfx-ic scfx-stop sc-button sc-button-secondary sc-button-medium sc-button-icon" title="Stop shuffle">${ICON.stop}</button>
      </div>
    </div>
    <span class="scfx-status" role="status"></span>`;
  const q = (s) => bar.querySelector(s);
  const shufBtn = q(".scfx-shuf"), status = q(".scfx-status");
  const countEl = q(".scfx-count"), trackEl = q(".scfx-track");
  const shufTitle = q(".scfx-shuf-text b");

  const visibleItems = (scope) =>
    [...(scope || document).querySelectorAll(ITEM_SEL)].filter((el) => el.offsetParent !== null && !el.classList.contains("bc-ai-row"));

  // Put the card directly above the main track list on the current page.
  // SoundCloud's own "Shuffle Play" button (Likes, some collections), if the page has one.
  function nativeShuffle() {
    for (const b of document.querySelectorAll("button, a.sc-button")) {
      if (bar.contains(b) || b.dataset.scfxHidden) continue;
      if (!/^\s*shuffle\s+play\s*$/i.test(b.textContent || "")) continue;
      if (b.offsetParent !== null) return b;
    }
    return null;
  }

  // Shuffle only where it makes sense: likes, playlists/albums, an artist's tracks, history.
  // Everything else (feed, discover, search, single tracks, messages, settings…) gets nothing.
  const RESERVED = /^(discover|feed|stream|search|messages|settings|notifications|upload|pages|people|charts|stations|tags|terms-of-use|imprint|jobs|pro|mobile)$/;
  function shufflePage() {
    const parts = location.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    if (!parts.length) return false;
    if (parts[0] === "you") return parts[1] === "likes" || parts[1] === "history" || parts[1] === "sets";
    if (parts[0] === "discover") return parts[1] === "sets" && parts.length === 3; // SoundCloud-made playlists
    if (RESERVED.test(parts[0])) return false;
    if (parts.length === 1) return true;                                            // artist page
    if (parts.length === 2) return /^(likes|tracks|popular-tracks|reposts|albums)$/.test(parts[1]);
    return parts.length === 3 && parts[1] === "sets";                               // playlist / album
  }

  function mountBar() {
    if (!shufflePage()) { bar.remove(); restoreNative(); return; }
    bar.classList.toggle("scfx-likes", !!likesOwner());
    shufBtn.title = likesOwner() ? "Shuffle ALL your likes, not just the ones loaded on the page" : "Shuffle this list";
    const lists = [...document.querySelectorAll(LIST_SEL)]
      .filter((l) => l.offsetParent !== null && visibleItems(l).length > 0 && !l.closest(".sidebarModule, .playControls")
        && l.querySelector(PLAY_SEL)); // only lists that actually contain playable tracks
    const target = lists.find((l) => !lists.some((o) => o !== l && o.contains(l)));
    if (!target) { bar.remove(); restoreNative(); return; }
    listEl = target;

    // Best spot: take the place of SoundCloud's own "Shuffle Play" button, styled like it.
    const native = nativeShuffle();
    if (native) {
      if (bar.previousElementSibling !== native && bar.nextElementSibling !== native) {
        native.parentNode.insertBefore(bar, native);
      }
      bar.classList.add("scfx-inline");
      shufBtn.className = "scfx-shuf " + [...native.classList].filter((k) => k !== "active").join(" ");
      native.dataset.scfxHidden = "1";
      native.style.display = "none";
      return;
    }
    // Profile pages: sit in the toolbar next to Station / Share / Edit, styled like them.
    const toolbar = document.querySelector(".userInfoBar__buttons .sc-button-group");
    if (toolbar) {
      if (bar.parentNode !== toolbar) toolbar.insertBefore(bar, toolbar.firstChild);
      bar.classList.add("scfx-inline", "scfx-toolbar");
      const like = toolbar.querySelector(".sc-button-startstation, .sc-button-share, .sc-button");
      shufBtn.className = "scfx-shuf sc-button sc-button-secondary " +
        (like && like.classList.contains("sc-button-small") ? "sc-button-small" : "sc-button-medium");
      bar.style.marginLeft = "";
      // use exactly the gap SoundCloud leaves between its own toolbar buttons
      const natives = [...toolbar.children].filter((e) => e !== bar && e.offsetWidth > 0);
      if (natives.length >= 2) {
        const a = natives[0].getBoundingClientRect(), b = natives[1].getBoundingClientRect();
        const gap = Math.round(b.left - a.right);
        if (gap >= 0 && gap < 40) bar.style.marginRight = gap + "px";
      }
      return;
    }
    bar.classList.remove("scfx-toolbar");
    // Otherwise sit above the list, lined up with the first track.
    bar.classList.remove("scfx-inline");
    shufBtn.className = "scfx-shuf sc-button sc-button-medium";
    if (bar.nextElementSibling !== target) target.parentNode.insertBefore(bar, target);
    const first = visibleItems(target)[0];
    const art = first && (first.querySelector(".sound__coverArt, .sc-artwork, .image") || first);   // line up with the artwork
    const indent = first ? Math.max(0, Math.round(art.getBoundingClientRect().left - target.getBoundingClientRect().left)) : 0;
    bar.style.marginLeft = indent + "px";
  }

  function nativeShuffleMissing() {
    return !bar.classList.contains("scfx-inline") && !!nativeShuffle();
  }

  function restoreNative() {
    document.querySelectorAll("[data-scfx-hidden]").forEach((b) => { b.style.display = ""; delete b.dataset.scfxHidden; });
  }

  // ---------- Shuffle Play: uses SoundCloud's own queue ----------
  // 1) start a random track from this list (so SoundCloud loads the list into its queue),
  // 2) switch on SoundCloud's own shuffle, which reorders that queue ("Next up").
  // Instant: no scrolling or pre-loading the whole list.
  const pickRandom = (arr) => arr[crypto.getRandomValues(new Uint32Array(1))[0] % arr.length];

  function findPlayButton(el) {
    let btn = el.querySelector(PLAY_SEL);
    if (!btn) {
      // Some rows/tiles only render their play button on hover.
      ["mouseover", "mouseenter", "mousemove"].forEach((t) => el.dispatchEvent(new MouseEvent(t, { bubbles: true })));
      btn = el.querySelector(PLAY_SEL);
    }
    return btn;
  }

  const shuffleControl = () => document.querySelector(".playControls__shuffle .shuffleControl, button.shuffleControl");
  const shuffleIsOn = () => { const b = shuffleControl(); return !!(b && b.classList.contains("m-shuffling")); };

  async function setShuffle(on, fresh) {
    const b = shuffleControl();
    if (!b) return false;
    if (fresh && shuffleIsOn()) { b.click(); await sleep(150); }   // off → on gives a brand-new order
    if (shuffleIsOn() !== on) b.click();
    await sleep(150);
    return shuffleIsOn() === on;
  }

  // SoundCloud ignores a bare scripted click on its play buttons, so send the full
  // press-and-release sequence a real mouse makes.
  function press(btn) {
    const r = btn.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: 1,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, pointerType: "mouse", isPrimary: true };
    btn.dispatchEvent(new PointerEvent("pointerover", o)); btn.dispatchEvent(new MouseEvent("mouseover", o));
    btn.dispatchEvent(new PointerEvent("pointerdown", o)); btn.dispatchEvent(new MouseEvent("mousedown", o));
    btn.dispatchEvent(new PointerEvent("pointerup", { ...o, buttons: 0 })); btn.dispatchEvent(new MouseEvent("mouseup", { ...o, buttons: 0 }));
    btn.dispatchEvent(new MouseEvent("click", { ...o, buttons: 0 }));
  }
  globalThis.__bcPress = press;   // extras.js uses it too
  const nowPlayingHref = () => {
    const a = document.querySelector(".playbackSoundBadge__titleLink");
    return a ? a.getAttribute("href") : "";
  };
  async function waitFor(test, ms) {
    for (let t = 0; t < ms; t += 100) { if (test()) return true; await sleep(100); }
    return !!test();
  }

  let busy = false;
  async function startShuffle() {
    if (busy) return;
    busy = true; status.textContent = "";
    try {
      const items = visibleItems(listEl).filter((el) => findPlayButton(el));
      if (!items.length) { status.textContent = "No playable tracks found here."; return; }
      status.textContent = "Shuffling…";
      // 1) start this list from a random track, so SoundCloud loads THIS list into its queue.
      //    (Never a track that is already playing: pressing that would pause it.)
      const notPlaying = items.filter((el) => !el.querySelector(".sc-button-pause, .sc-button-play.sc-button-pause"));
      const before = nowPlayingHref();
      const fresh = notPlaying.filter((el) => !before || !el.querySelector(`a[href="${CSS.escape(before)}"]`));
      const start = pickRandom(fresh.length ? fresh : notPlaying.length ? notPlaying : items);
      press(findPlayButton(start));
      // 2) wait until SoundCloud has actually switched to the new list (no blind play/pause toggling)
      const switched = await waitFor(() => nowPlayingHref() && nowPlayingHref() !== before, 6000);
      // 3) now shuffle SoundCloud's own queue: off → on reshuffles the list that was just loaded
      const shuffled = await setShuffle(true, true);
      if (!switched) status.textContent = "SoundCloud didn't start the track — press play once, then Shuffle Play.";
      else status.textContent = shuffled ? "Shuffled · see Next up" : "Playing — turn on shuffle in the player bar";
      setTimeout(() => { if (/^Shuffled|^Playing/.test(status.textContent)) status.textContent = ""; }, 4000);
    } finally { busy = false; }
  }

  function resetIdle() { shufTitle.textContent = "Shuffle Play"; }
  function stopShuffle(msg) { status.textContent = msg || ""; resetIdle(); }

  // ---------- Likes: shuffle / sort the WHOLE library, not just what's loaded ----------
  const sortSel = q(".scfx-sort");
  const likesOwner = () => {
    const parts = location.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    if (parts[0] === "you" && parts[1] === "likes") return "you";
    if (parts.length === 2 && parts[1] === "likes" && !RESERVED.test(parts[0])) return parts[0];
    return null;
  };
  let clientIdCache = null;
  const getClientId = () => clientIdCache ? Promise.resolve(clientIdCache) : new Promise((resolve) => {
    const on = (e) => {
      if (e.source !== window || !e.data || e.data.__scfx !== "clientid-reply") return;
      removeEventListener("message", on); clientIdCache = e.data.id; resolve(clientIdCache);
    };
    addEventListener("message", on);
    window.postMessage({ __scfx: "clientid" }, "*");
    setTimeout(() => { removeEventListener("message", on); resolve(clientIdCache); }, 800);
  });
  const AUTOPLAY = "bcAutoplay";

  // Ask page-hook.js (which has the site's own sign-in) to read likes or fill the playlist.
  async function askPage(type, extra, onCount) {
    let token = null;
    try { token = (await chrome.runtime.sendMessage({ type: "bc:token" })).token; } catch (_) {}
    const reqId = Math.random().toString(36).slice(2);
    return new Promise((resolve) => {
      const on = (e) => {
        if (e.source !== window || !e.data || e.data.reqId !== reqId) return;
        if (e.data.__scfx === "likes-progress") return onCount(e.data.count);
        if (e.data.__scfx !== "likes-play-reply") return;
        removeEventListener("message", on); resolve(e.data);
      };
      addEventListener("message", on);
      window.postMessage({ __scfx: type, reqId, owner: likesOwner(), token, ...extra }, "*");
      setTimeout(() => { removeEventListener("message", on); resolve({ ok: false, error: "timed out" }); }, 90000);
    });
  }
  const likesError = (r) => r.error === "empty" ? "No playable likes found."
    : r.status === 401 ? "SoundCloud said you're signed out (401). Refresh the page and try again."
    : "Didn't work: " + r.error;

  // mix (from likes.js): { only: [track ids], max, note }
  async function playLikes(sort, mix) {
    if (busy) return;
    busy = true; bar.classList.add("scfx-loading");
    status.textContent = mix ? "Building your mix…" : sort === "shuffle" ? "Shuffling all your likes…" : "Sorting all your likes…";
    try {
      const saved = (await chrome.storage.local.get("bcLikesPl")).bcLikesPl || {};
      const r = await askPage("likes-play", { sort, saved, mix }, (n) => { status.textContent = `Reading your likes… ${n}`; });
      if (!r.ok) { status.textContent = likesError(r); return; }
      saved[r.slot] = r.id;
      await chrome.storage.local.set({ bcLikesPl: saved });
      status.textContent = mix ? `${r.used} ${r.used === 1 ? "track" : "tracks"}, starting…` : r.used < r.total
        ? `${r.used} of ${r.total} likes (SoundCloud's 500 limit) — starting…` : `All ${r.total} likes — starting…`;
      await setShuffle(false);                     // the playlist is already in the order we want
      try { sessionStorage.setItem(AUTOPLAY, JSON.stringify({ path: new URL(r.url).pathname, at: Date.now() })); } catch (_) {}
      location.assign(r.url);                      // fresh load so SoundCloud sees the new order
    } catch (e) {
      status.textContent = "Didn't work: " + (e && e.message || e);
    } finally { busy = false; bar.classList.remove("scfx-loading"); }
  }

  // all-likes.js loads the rest of the page's list; say how far it is.
  addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__scfx !== "likes-all" || busy || !likesOwner()) return;
    const text = e.data.done ? e.data.n + " likes loaded" : "Loading all likes… " + e.data.n;
    status.textContent = text;
    if (e.data.done) setTimeout(() => { if (status.textContent === text) status.textContent = ""; }, 4000);
  });

  globalThis.__bcLikes = { button: q(".scfx-mix"), owner: likesOwner, play: playLikes, ask: askPage, error: likesError };   // for likes.js

  // After the jump: press play on the BetterCloud playlist (or the skipped track you asked for).
  (async () => {
    let job = null;
    try { job = JSON.parse(sessionStorage.getItem(AUTOPLAY) || "null"); sessionStorage.removeItem(AUTOPLAY); } catch (_) {}
    if (!job || Date.now() - job.at > 60000) return;
    if (location.pathname.replace(/\/+$/, "") !== job.path.replace(/\/+$/, "")) return;
    const hero = await new Promise((res) => {
      let n = 0;
      const t = setInterval(() => {
        const b = document.querySelector(".fullListenHero .sc-button-play, .fullHero .sc-button-play");
        if (b || ++n > 80) { clearInterval(t); res(b); }
      }, 100);
    });
    if (!hero) return;
    await setShuffle(false);
    const before = nowPlayingHref();
    press(hero);
    // The first track can be the one you had on last, so "it's playing" counts too.
    const ok = await waitFor(() => (nowPlayingHref() && nowPlayingHref() !== before) || document.querySelector(".playControls__play.playing"), 5000);
    if (!ok) {
      const tip = document.createElement("div");
      tip.className = "bc-toast"; tip.textContent = "Ready. Press play to start.";
      document.body.appendChild(tip); setTimeout(() => tip.remove(), 6000);
    }
  })();

  shufBtn.onclick = () => (likesOwner() ? playLikes("shuffle") : startShuffle());
  sortSel.onchange = () => { const v = sortSel.value; sortSel.selectedIndex = 0; if (v) playLikes(v); };

  // SoundCloud is a single-page app: re-check where the bar belongs as the page changes.
  // At most every 600 ms, and nothing at all on pages that don't get a shuffle button.
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      if (!shufflePage()) { if (bar.isConnected) { bar.remove(); restoreNative(); } return; }
      if (bar.isConnected && listEl && listEl.isConnected && !nativeShuffleMissing()) return; // already placed
      mountBar();
    }, 600);
  }).observe(document.body, { childList: true, subtree: true });
  mountBar();
})();

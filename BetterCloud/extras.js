// BetterCloud extras, both switched from SoundCloud's "…" menu (top right):
//  1. Hide AI music – hides tracks whose uploader says they're AI, plus artists you mark yourself.
//  2. Fake badges   – just for fun. Drawn in this browser only; nobody else ever sees them.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const KEY = "bcExtras";
  const DEFAULTS = { hideAi: true, aiArtists: {}, notAi: {}, badges: {}, custom: "", me: "" };
  let s = { ...DEFAULTS };
  let ready = false;
  const save = () => chrome.storage.local.set({ [KEY]: s });

  const pathOf = (href) => { try { return new URL(href, location.origin).pathname.replace(/\/+$/, "").toLowerCase(); } catch (_) { return ""; } };
  const here = () => location.pathname.replace(/\/+$/, "").toLowerCase();
  const artistOf = (path) => path.split("/")[1] || "";

  // ================= 1. Hide AI music =================
  const found = new Map();        // path -> why (from ai-page.js, which sees tags and descriptions)
  const shown = new Set();        // "Show" pressed: visible until the page is reloaded
  // Lists get a slim "hidden" line (so you can undo it, and so SoundCloud doesn't endlessly load
  // more to fill an empty page). Tiles and small sidebar rows just disappear.
  const ROWS = ".soundList__item, .searchList__item, .trackList__item, .systemPlaylistTrackList__item, .chartTracks__item";
  const TILES = ".tileGallery__sliderPanelSlide, .badgeList__item, .soundBadgeList__item, .compactTrackList__item";
  const TRACK_LINK = "a.soundTitle__title, a.trackItem__trackTitle, a.compactTrackListItem__trackTitle, a.playableTile__mainHeading, a.playableTile__artworkLink, a.sound__coverArt, a.audibleTile__artworkLink";
  // "/artist/track" or "/artist/sets/name", and never one of SoundCloud's own pages
  const isTrackPath = (p) => /^\/(?!discover\/|you\/|search\/|charts\/|tags\/|stations\/|pages\/)[^/]+\/(?:sets\/)?[^/]+$/.test(p);

  function whyAi(path, title, user) {
    if (s.notAi[path]) return "";
    if (s.aiArtists[artistOf(path)]) return "artist you marked";
    if (found.has(path)) return found.get(path);
    return title ? globalThis.__bcAiReason({ title, user }) : "";
  }

  // You opened a marked artist's own page on purpose: show (and play) their tracks there.
  const onOwnPage = (path) => !!s.aiArtists[artistOf(path)] && artistOf(here()) === artistOf(path);

  function restore(el) {
    el.classList.remove("bc-ai-row", "bc-ai-tile");
    const note = el.querySelector(":scope > .bc-ai-note");
    if (note) note.remove();
  }

  function hideRow(el, path, title, why) {
    if (el.classList.contains("bc-ai-row") && el.dataset.bcAi === path) return;
    restore(el);
    el.dataset.bcAi = path;
    const note = document.createElement("div");
    note.className = "bc-ai-note";
    note.title = `Hidden by BetterCloud (${why})`;
    const label = document.createElement("span");
    label.textContent = `AI track hidden · ${title || path.split("/").pop()}`;
    const btn = (text, tip, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = text; b.title = tip;
      b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
      return b;
    };
    note.append(label,
      btn("Show", "Show it for now", () => { shown.add(path); scan(); }),
      btn("Not AI", "Never hide this one again", () => { s.notAi[path] = 1; delete s.aiArtists[artistOf(path)]; save(); scan(); }));
    el.append(note);
    el.classList.add("bc-ai-row");
  }

  function scan() {
    if (!ready) return;
    for (const el of document.querySelectorAll(`:is(${ROWS}, ${TILES}):not(.bc-later)`)) {   // .bc-later: all-likes.js hasn't built it yet
      if (!s.hideAi) { if (el.classList.contains("bc-ai-row") || el.classList.contains("bc-ai-tile")) restore(el); continue; }
      const a = [...el.querySelectorAll(TRACK_LINK)].find((x) => isTrackPath(pathOf(x.getAttribute("href") || "")));
      if (!a) continue;
      const path = pathOf(a.getAttribute("href"));
      const titleEl = el.querySelector(".soundTitle__title, .trackItem__trackTitle, .playableTile__mainHeading, .playableTile__heading");
      const userEl = el.querySelector(".soundTitle__username, .trackItem__username, .playableTile__usernameHeading");
      const title = titleEl ? titleEl.textContent.trim() : "", user = userEl ? userEl.textContent.trim() : "";
      const why = shown.has(path) || onOwnPage(path) ? "" : whyAi(path, title, user);
      if (!why) { if (el.classList.contains("bc-ai-row") || el.classList.contains("bc-ai-tile")) restore(el); }
      else if (el.matches(ROWS)) hideRow(el, path, title, why);
      else el.classList.add("bc-ai-tile");
    }
    skipIfAi();
  }

  // Hidden tracks are still in SoundCloud's queue, so step over them when they come up.
  // Not when you opened that track's own page, pressed "Show", or paused; and never endlessly.
  // Going back? Step over them backwards, or you could never get past one.
  let lastPlayed = "", skips = [], wentBack = 0;
  document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".playControls__prev")) wentBack = Date.now(); }, true);
  document.addEventListener("keydown", (e) => { if (e.shiftKey && e.key === "ArrowLeft") wentBack = Date.now(); }, true);
  function skipIfAi() {
    const a = document.querySelector(".playbackSoundBadge__titleLink");
    const path = a ? pathOf(a.getAttribute("href")) : "";
    if (!s.hideAi || !path || path === lastPlayed || !document.querySelector(".playControls__play.playing")) return;
    lastPlayed = path;
    const by = document.querySelector(".playbackSoundBadge__lightLink");
    if (shown.has(path) || path === here() || onOwnPage(path) || !whyAi(path, a.title || a.textContent.trim(), by ? by.textContent.trim() : "")) return;
    skips = skips.filter((t) => Date.now() - t < 60000);
    const next = document.querySelector(Date.now() - wentBack < 4000 ? ".playControls__prev" : ".playControls__next");
    if (!next || next.disabled || next.classList.contains("disabled") || skips.length >= 10) return;
    skips.push(Date.now());
    if (globalThis.__bcPress) globalThis.__bcPress(next); else next.click();
    toast("Skipped an AI track", "Play it", () => {
      try { sessionStorage.setItem("bcAutoplay", JSON.stringify({ path, at: Date.now() })); } catch (_) {} // content.js presses play there
      location.assign(path);
    });
  }

  function toast(text, action, fn) {
    document.querySelectorAll(".bc-toast.bc-ai-toast").forEach((t) => t.remove());
    const t = document.createElement("div");
    t.className = "bc-toast bc-ai-toast"; t.setAttribute("role", "status"); t.textContent = text;
    if (action) { const b = document.createElement("button"); b.type = "button"; b.textContent = action; b.onclick = () => { t.remove(); fn(); }; t.append(b); }
    document.body.appendChild(t); setTimeout(() => t.remove(), 5000);
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__scfx !== "ai-found" || !Array.isArray(e.data.items)) return;
    for (const it of e.data.items) if (Array.isArray(it) && typeof it[0] === "string") found.set(it[0], String(it[1] || "tags"));
    scan();
  });
  const tellPage = () => window.postMessage({ __scfx: "ai-on", on: s.hideAi }, "*");

  // "Mark artist as AI" inside a track's or artist's own "…" (More) menu.
  let moreFor = "";
  document.addEventListener("pointerdown", (e) => {
    const b = e.target.closest && e.target.closest(".sc-button-more");
    if (!b) return;
    const box = b.closest(`${ROWS}, ${TILES}, .sound, .trackItem`);
    const a = box && [...box.querySelectorAll(TRACK_LINK)].find((x) => isTrackPath(pathOf(x.getAttribute("href") || "")));
    moreFor = artistOf(a ? pathOf(a.getAttribute("href")) : here());
  }, true);
  function addMarkButton() {
    const menu = document.querySelector(".moreActions");
    if (!menu || !moreFor || menu.querySelector(".bc-mark") || moreFor === s.me) return;
    const who = moreFor, marked = !!s.aiArtists[who];
    const b = document.createElement("button");
    b.type = "button"; b.className = "bc-mark sc-button moreActions__button sc-button-medium sc-button-tertiary";
    b.innerHTML = '<div><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M2 8s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4zM3 13 13 3"/></svg></div><span class="sc-button-label"></span>';
    b.lastChild.textContent = marked ? "Not an AI artist" : "Hide artist as AI";
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (marked) delete s.aiArtists[who]; else { s.aiArtists[who] = 1; s.hideAi = true; tellPage(); }
      save(); scan();
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); document.body.click(); // closes the menu
      toast(marked ? `Showing @${who} again` : `Hiding everything by @${who}`);
    });
    (menu.querySelector(".moreActions__group:last-child") || menu).append(b);
  }

  // ================= 2. Fake badges =================
  const TICK = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="#38d"/><path d="M11.97 4.7l1.06 1.06-6.53 6.53-3.53-3.53L4.03 7.7l2.47 2.47z" fill="#fff"/></svg>';
  const SHAPE = {
    star: "m8 3 1.5 3.3 3.6.4-2.7 2.4.8 3.5L8 10.8l-3.2 1.8.8-3.5L2.9 6.700l3.600-.4z",
    plus: "M7 3.800h2V7h3.200v2H9v3.200H7V9H3.800V7H7z",
    cloud: "M4.900 11.400a2.100 2.100 0 0 1-.2-4.200 3.300 3.300 0 0 1 6.300-.5 2.400 2.400 0 0 1 .3 4.700z",
    bolt: "M9 2.600 4.300 9h3l-.5 4.400 4.900-6.500H8.600z",
    one: "M7.200 3.900 5.200 5.300v1.800l1.900-1v6h1.900V3.900z",
    gem: "M5.300 4.200h5.400l2.200 2.700L8 12.600 3.100 6.900z",
    crown: "M3.400 5.300 5.900 7.300 8 3.900l2.100 3.400 2.500-2-.9 5.900H4.300z"
  };
  const icon = (color, d = SHAPE.star) => `<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="8" style="fill:${color}"/><path style="fill:${color.startsWith("var") ? "var(--bc-ink, #222)" : "#222"}" d="${d}"/></svg>`;
  const BADGES = [
    { id: "verified", name: "Verified" },
    { id: "pro", name: "Artist Pro", color: "#cfb25d", d: SHAPE.star },
    { id: "goplus", name: "Go+", color: "var(--bc-acc, #f50)", d: SHAPE.plus },
    { id: "staff", name: "SoundCloud Staff", color: "#f76", d: SHAPE.cloud },
    { id: "buzzing", name: "Buzzing", color: "#f7b500", d: SHAPE.bolt },
    { id: "og", name: "Day One", color: "#9ad", d: SHAPE.one },
    { id: "diamond", name: "Diamond", color: "#7fe3f0", d: SHAPE.gem },
    { id: "goat", name: "GOAT", color: "#b78cff", d: SHAPE.crown }
  ];

  // Who am I? The header links to your own profile when you're signed in.
  function findMe() {
    const a = document.querySelector("a.header__userNavUsernameButton, a.header__userNavButton[href^='/']:not([href^='/you']):not([href^='/messages']):not([href^='/notifications'])");
    const me = a ? artistOf(pathOf(a.getAttribute("href"))) : "";
    if (me && me !== s.me) { s.me = me; save(); paintTicks(); }
    return a ? me : "";
  }

  // The tick next to your name in lists and comments is pure CSS: no page elements touched.
  const css = document.createElement("style");
  function paintTicks() {
    const on = s.me && s.badges.verified;
    const me = CSS.escape(s.me);
    const url = `url("data:image/svg+xml,${encodeURIComponent(TICK.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" '))}")`;
    css.textContent = !on ? "" : `
      :is(.soundTitle__username, .commentItem__usernameLink, .commentItem__username a, .userBadge__usernameLink, .userBadge__title a,
        .userBadgeListItem__heading, .trackItem__username, .playbackSoundBadge__lightLink)[href="/${me}" i]:not(:has(.verifiedBadge))::after,
      a.header__userNavUsernameButton[href="/${me}" i]::after {
        content: ""; display: inline-block; flex: none; width: 13px; height: 13px; margin-left: 4px; vertical-align: -2px; background: ${url} center / contain no-repeat;
      }`;
    if (!css.isConnected) (document.head || document.documentElement).append(css);
  }

  function paintProfile() {
    const box = document.querySelector(".profileHeaderInfo__content");
    const mine = box && s.me && artistOf(here()) === s.me && here() !== "/you";
    const key = mine ? JSON.stringify([s.badges, s.custom]) : "";
    if (!box || box.dataset.bcBadges === key || (!key && !box.dataset.bcBadges)) return;
    box.dataset.bcBadges = key;
    box.querySelectorAll(".bc-badge, .bc-badges").forEach((e) => e.remove());
    if (!mine) return;
    const name = box.querySelector(".profileHeaderInfo__userName");
    if (name && s.badges.verified && !name.querySelector(".verifiedBadge")) {
      const t = document.createElement("span"); t.className = "bc-badge bc-badge-tick"; t.title = "Verified (only you can see this)"; t.innerHTML = TICK; name.append(t);
    }
    const row = document.createElement("div"); row.className = "bc-badges";
    const add = (text, color, d) => {
      const b = document.createElement("span"); b.className = "bc-badge"; b.title = "Only you can see this";
      b.innerHTML = icon(color, d); b.append(text); row.append(b);
    };
    BADGES.forEach((b) => { if (b.id !== "verified" && s.badges[b.id] && !(b.id === "pro" && box.querySelector(".creatorBadge__container"))) add(b.name, b.color, b.d); });
    if (s.custom) add(s.custom, "#fff");
    if (row.childElementCount) box.append(row);
  }

  // ================= "…" menu =================
  let badgesOpen = false;
  (globalThis.__bcMenu = globalThis.__bcMenu || []).push((ul) => {
    const check = (id, label, on, tip, pic = "") => `<li><label class="bc-x-row" title="${tip}">${pic}<span>${label}</span><input type="checkbox" data-x="${id}"${on ? " checked" : ""}><i aria-hidden="true"></i></label></li>`;
    const box = document.createElement("li");
    box.className = "bc-x";
    box.innerHTML = `<ul>
      ${check("hideAi", "Hide AI music", s.hideAi, "Hides tracks whose uploader says they are AI-made, and artists you mark as AI")}
      <li><button type="button" class="bc-x-row bc-x-more" aria-expanded="${badgesOpen}"><span>Fake badges</span><b aria-hidden="true"></b></button></li>
      <li class="bc-x-badges"${badgesOpen ? "" : " hidden"}><ul>
        ${BADGES.map((b) => check("b:" + b.id, b.name, s.badges[b.id], "Shown on your own profile, in this browser only", b.color ? icon(b.color, b.d) : TICK)).join("")}
        <li><input type="text" class="bc-x-custom" maxlength="24" placeholder="Your own badge…" aria-label="Your own badge"></li>
        <li class="bc-x-note"></li>
      </ul></li></ul>`;
    const custom = box.querySelector(".bc-x-custom");
    custom.value = s.custom;
    box.querySelector(".bc-x-note").textContent = s.me ? "Only you can see these." : "Sign in to see these on your profile.";
    box.addEventListener("change", (e) => {
      const id = e.target.dataset.x; if (!id) return;
      if (id === "hideAi") { s.hideAi = e.target.checked; tellPage(); }
      else s.badges = { ...s.badges, [id.slice(2)]: e.target.checked };
      save(); paintTicks(); paintProfile(); scan();
    });
    custom.addEventListener("input", () => { s.custom = custom.value.trim(); save(); paintProfile(); });
    ["keydown", "keyup", "keypress"].forEach((t) => custom.addEventListener(t, (e) => e.stopPropagation())); // no player shortcuts while typing
    const more = box.querySelector(".bc-x-more");
    more.addEventListener("click", () => { badgesOpen = !badgesOpen; more.setAttribute("aria-expanded", String(badgesOpen)); box.querySelector(".bc-x-badges").hidden = !badgesOpen; });
    ul.append(box);
  });

  // ================= Wiring =================
  chrome.storage.local.get(KEY, (r) => {
    s = { ...DEFAULTS, ...(r[KEY] || {}) }; ready = true;
    tellPage(); findMe(); paintTicks(); tick();
  });
  chrome.storage.onChanged.addListener((c) => {   // keep other open SoundCloud tabs in step
    if (!c[KEY] || !c[KEY].newValue || JSON.stringify(c[KEY].newValue) === JSON.stringify(s)) return;
    s = { ...DEFAULTS, ...c[KEY].newValue }; tellPage(); paintTicks(); paintProfile(); scan();
  });
  function tick() { if (!ready) return; findMe(); paintProfile(); addMarkButton(); scan(); }
  let pending = false;
  new MutationObserver((muts) => {
    if (pending || !muts.some((m) => m.addedNodes.length)) return;
    pending = true;
    setTimeout(() => { pending = false; tick(); }, document.querySelector(".moreActions:not(:has(.bc-mark))") ? 30 : 300);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();

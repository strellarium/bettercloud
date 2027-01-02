// BetterCloud download button — only for tracks whose artist allows downloads on SoundCloud.
// Shown on single-track pages and album/playlist pages. Never on likes, profiles or feeds.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const send = (msg) => new Promise((res) => {
    try { chrome.runtime.sendMessage(msg, (r) => res(r || {})); } catch (e) { res({ ok: false, error: String(e) }); }
  });
  const esc = (s) => String(s || "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  // SoundCloud's public web client id, supplied by page-hook.js.
  let clientId = null;
  const getClientId = () => clientId ? Promise.resolve(clientId) : new Promise((resolve) => {
    const on = (e) => {
      if (e.source !== window || !e.data || e.data.__scfx !== "clientid-reply") return;
      removeEventListener("message", on); clientId = e.data.id; resolve(clientId);
    };
    addEventListener("message", on);
    window.postMessage({ __scfx: "clientid" }, "*");
    setTimeout(() => { removeEventListener("message", on); resolve(clientId); }, 800);
  });

  // Which pages get a button.
  const RESERVED_TOP = new Set(["discover", "feed", "you", "search", "stream", "charts", "stations", "upload",
    "messages", "notifications", "settings", "pages", "pro", "people", "tags", "terms-of-use", "mobile", "jobs", "imprint"]);
  const RESERVED_SUB = new Set(["likes", "tracks", "albums", "sets", "reposts", "followers", "following",
    "popular-tracks", "comments", "spotlight", "recommended", "stats"]);
  function pageKind() {
    const parts = location.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    if (!parts.length || RESERVED_TOP.has(parts[0])) return null;
    if (parts.length === 2 && !RESERVED_SUB.has(parts[1])) return "track";
    if (parts.length === 3 && parts[1] === "sets") return "set";
    return null;
  }

  const ICON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13h10"/></svg>';

  const wrap = document.createElement("div");
  wrap.id = "bc-dl";
  wrap.innerHTML = `
    <button type="button" class="bc-dl-btn sc-button sc-button-secondary sc-button-medium" aria-haspopup="menu" aria-expanded="false">
      ${ICON}<span class="bc-dl-label">Download</span>
    </button>
    <div class="bc-dl-menu" role="menu" hidden></div>`;
  const btn = wrap.querySelector(".bc-dl-btn"), label = wrap.querySelector(".bc-dl-label"), menu = wrap.querySelector(".bc-dl-menu");

  let info = null, forUrl = null, loading = false;

  function setState() {
    const ok = info ? info.tracks.filter((t) => t.ok) : [];
    btn.disabled = !info || !ok.length;
    btn.classList.toggle("bc-dl-off", btn.disabled);
    if (!info) { label.textContent = loading ? "Download" : "Download"; btn.title = "Checking whether downloads are allowed…"; return; }
    if (info.kind === "track") {
      btn.title = ok.length ? "Download this track (the artist allows downloads)" : "The artist hasn't allowed downloads for this track";
      label.textContent = "Download";
    } else {
      label.textContent = ok.length ? `Download ${ok.length} of ${info.total}` : "Download";
      btn.title = ok.length
        ? `${ok.length} of ${info.total} tracks in this set are offered for download by their artists` + (info.capped ? " (first 100 only)" : "")
        : "None of the artists in this set allow downloads";
    }
  }

  function renderMenu(note) {
    const ok = info ? info.tracks.filter((t) => t.ok) : [];
    const skipped = info ? info.tracks.length - ok.length : 0;
    menu.innerHTML = `
      <div class="bc-dl-item" role="menuitem" tabindex="0" data-mode="orig">
        <b>Original file</b><small>Exactly as the artist uploaded it</small></div>
      <div class="bc-dl-item" role="menuitem" tabindex="0" data-mode="fx">
        <b>With my speed &amp; effects</b><small>Saved as WAV using your Sound settings</small></div>
      ${info && info.kind === "playlist" && skipped ? `<div class="bc-dl-note">${skipped} track${skipped > 1 ? "s" : ""} skipped: the artist hasn't allowed downloads.</div>` : ""}
      ${note ? `<div class="bc-dl-note bc-dl-warn">${esc(note)}</div>` : ""}`;
  }

  function open(v) {
    menu.hidden = !v; btn.setAttribute("aria-expanded", String(v));
    if (v) renderMenu();
  }
  btn.addEventListener("click", (e) => { e.stopPropagation(); if (!btn.disabled) open(menu.hidden); });
  document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !wrap.contains(e.target)) open(false); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { open(false); btn.focus(); } });
  menu.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset.mode) e.target.click(); });

  menu.addEventListener("click", async (e) => {
    const item = e.target.closest("[data-mode]");
    if (!item || !info) return;
    const tracks = info.tracks.filter((t) => t.ok);
    const folder = info.kind === "playlist" ? info.title : null;
    const cid = await getClientId();
    if (item.dataset.mode === "fx") {
      await send({ type: "bc:dlfx", tracks, folder, clientId: cid });
      open(false);
      return;
    }
    menu.innerHTML = `<div class="bc-dl-note">Starting ${tracks.length > 1 ? tracks.length + " downloads" : "download"}…</div>`;
    const r = await send({ type: "bc:dlorig", tracks, folder, clientId: cid });
    if (!r.ok && r.error === "signin") return renderMenu("Sign in to SoundCloud to download. Artists' downloads need an account.");
    if (!r.ok) return renderMenu("Couldn't start the download: " + (r.error || "unknown error"));
    if (r.failed && r.failed.length) return renderMenu(`${r.started} started. Couldn't get: ${r.failed.slice(0, 3).join(", ")}${r.failed.length > 3 ? "…" : ""}`);
    open(false);
  });

  // ---- Mount and refresh as SoundCloud navigates ----
  async function refresh() {
    const kind = pageKind();
    if (!kind) { wrap.remove(); info = null; forUrl = null; return; }
    mount();
    const url = location.origin + location.pathname;
    if (url === forUrl) return;
    forUrl = url; info = null; loading = true; setState(); open(false);
    const r = await send({ type: "bc:dlinfo", url, clientId: await getClientId() });
    if (forUrl !== url) return; // navigated away meanwhile
    loading = false;
    info = r.ok && r.info && (r.info.kind === "track" || r.info.kind === "playlist") ? r.info : { kind, total: 0, tracks: [] };
    setState();
  }

  function mount() {
    if (wrap.isConnected) return;
    const footer = document.querySelector(".listenEngagement__footer");
    const group = footer && (footer.querySelector(".sc-button-group") || footer.firstElementChild);
    if (group) group.appendChild(wrap);
  }

  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    if (wrap.isConnected && forUrl === location.origin + location.pathname) return; // nothing to do
    pending = true;
    setTimeout(() => { pending = false; if (pageKind()) mount(); refresh(); }, 400);
  }).observe(document.documentElement, { childList: true, subtree: true });
  refresh();
})();

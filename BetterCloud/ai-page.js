// BetterCloud (page world, document_start): spots AI-made tracks in the lists SoundCloud loads.
// Tags and descriptions aren't on the page itself, so this reads the replies SoundCloud's own
// requests get. It makes no requests, and does nothing at all while "Hide AI music" is off.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  let on = null;                 // null until the extension says whether hiding is on
  let waiting = [];              // replies that arrived before we knew
  const sent = new Set();
  const USEFUL = /^https:\/\/api-v2\.soundcloud\.com\/(?!me\/(?:connections|activities)|media|payments|announcements|smartnudges|.*\/comments)/;

  const pathOf = (url) => { try { return new URL(url).pathname.replace(/\/+$/, "").toLowerCase(); } catch (_) { return ""; } };

  function collect(node, found, depth) {
    if (!node || typeof node !== "object" || depth > 7) return;
    if (Array.isArray(node)) { for (const n of node) collect(n, found, depth + 1); return; }
    if ((node.kind === "track" || node.kind === "playlist") && node.permalink_url) {
      const path = pathOf(node.permalink_url);
      if (path && !sent.has(path)) {
        const why = globalThis.__bcAiReason({
          title: node.title, user: node.user && node.user.username, tags: node.tag_list, genre: node.genre, description: node.description
        });
        if (why) { sent.add(path); found.push([path, why]); }
      }
      if (node.tracks) collect(node.tracks, found, depth + 1);
      return;
    }
    for (const k in node) if (node[k] && typeof node[k] === "object") collect(node[k], found, depth + 1);
  }
  function read(data) {
    const found = [];
    try { collect(typeof data === "string" ? JSON.parse(data) : data, found, 0); } catch (_) {}
    if (found.length) window.postMessage({ __scfx: "ai-found", items: found }, "*");
  }
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 50);
  function take(get) {
    if (on === false) return;
    if (on === null) { if (waiting.length < 40) waiting.push(get); return; }
    idle(() => { const d = get(); if (d) read(d); });
  }

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (on !== false && USEFUL.test(String(url))) {
      this.addEventListener("load", () => {
        if (this.status !== 200) return;
        take(() => { try { return this.responseType === "json" ? this.response : this.responseType === "" || this.responseType === "text" ? this.responseText : null; } catch (_) { return null; } });
      }, { once: true });
    }
    return open.call(this, method, url, ...rest);
  };

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__scfx !== "ai-on") return;
    const was = on;
    on = !!e.data.on;
    if (on && was === null) {
      take(() => (window.__sc_hydration || []).map((h) => h && h.data)); // what the page was served with
      waiting.forEach(take);
    }
    waiting = [];
  });
})();

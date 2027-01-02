// BetterCloud: show detected key · Camelot · BPM · tuning (Hz) next to a track's upload date.
// Results come from page-hook.js (it listens while the track plays) and are remembered per track.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const STORE = "bcKeyBpm";
  const MAX = 3000;               // remember up to this many tracks
  let known = {};                 // path -> { key, camelot, bpm, tuningHz, at }
  let progress = {};              // path -> pct while analysing
  let pending = false;            // a render is scheduled

  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const cleanPath = (href) => {
    try { return new URL(href, location.origin).pathname.replace(/\/+$/, ""); } catch (_) { return null; }
  };

  chrome.storage.local.get(STORE, (r) => {
    known = r[STORE] || {};
    window.postMessage({ __scfx: "kd-known", paths: Object.keys(known) }, "*");
    renderSoon();
  });

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data) return;
    const d = e.data;
    if (d.__scfx === "kd-progress" && d.path) { progress[cleanPath(d.path)] = d.pct; renderSoon(); }
    if (d.__scfx === "kd-result" && d.path) {
      const p = cleanPath(d.path);
      delete progress[p];
      known[p] = { key: d.key, camelot: d.camelot, bpm: d.bpm, tuningHz: d.tuningHz, at: Date.now() };
      const keys = Object.keys(known);
      if (keys.length > MAX) keys.sort((a, b) => known[a].at - known[b].at).slice(0, keys.length - MAX).forEach((k) => delete known[k]);
      chrome.storage.local.set({ [STORE]: known });
      renderSoon();
    }
  });

  function chipHtml(path) {
    const k = known[path];
    if (k) {
      const hz = k.tuningHz ? `${Math.round(k.tuningHz)} Hz` : "";
      const parts = [k.key, k.camelot, k.bpm ? `${k.bpm} BPM` : "", hz].filter(Boolean);
      const title = `Detected by BetterCloud: ${k.key} (Camelot ${k.camelot})` +
        (k.bpm ? `, ${k.bpm} BPM` : "") + (k.tuningHz ? `, tuned to A = ${k.tuningHz} Hz` : "") + ". Estimate.";
      return { html: parts.map(esc).join(" · "), title };
    }
    if (progress[path] != null) return { html: `Listening… ${progress[path]}%`, title: "BetterCloud is working out the key, BPM and tuning while this plays (about 20 seconds).", busy: true };
    return null;
  }

  function place(container, path, before) {
    if (!container || !path) return;
    let chip = container.querySelector(":scope > .bc-kd");
    const info = chipHtml(path);
    if (!info) { if (chip) chip.remove(); return; }
    if (!chip) {
      chip = document.createElement("span");
      chip.className = "bc-kd";
      if (before && before.parentNode === container) container.insertBefore(chip, before); else container.prepend(chip);
    }
    if (chip.dataset.v !== info.html) { chip.innerHTML = info.html; chip.dataset.v = info.html; }
    chip.title = info.title;
    chip.classList.toggle("bc-kd-busy", !!info.busy);
  }

  // player bar: two short lines right after the queue button for whatever is playing — always visible.
  // Once added it stays (empty if nothing is known) so the progress bar keeps its length between songs.
  function renderBar() {
    const badge = document.querySelector(".playControls .playControls__soundBadge");
    const a = document.querySelector(".playbackSoundBadge__titleLink");
    if (!badge) return;
    let chip = badge.parentNode.querySelector(":scope > .bc-kd-bar");
    const path = a ? cleanPath(a.getAttribute("href")) : null;
    const info = path ? chipHtml(path) : null;
    if (!chip) {
      if (!info) return;
      chip = document.createElement("div");
      chip.className = "bc-kd-bar";
      badge.after(chip);
    }
    const k = path && known[path];
    const lines = !info ? [] : info.busy ? ["Finding key…", `${progress[path]}%`]
      : [[k.key, k.camelot], [k.bpm ? `${k.bpm} BPM` : "", k.tuningHz ? `${Math.round(k.tuningHz)} Hz` : ""]].map((l) => l.filter(Boolean).join(" · "));
    const html = lines.filter(Boolean).map((l) => `<span>${esc(l)}</span>`).join("");
    if (chip.dataset.v !== html) { chip.innerHTML = html; chip.dataset.v = html; }
    chip.title = info ? info.title : "";
  }

  function render() {
    renderBar();
    // track page: top-right of the banner, next to the upload date
    const hero = document.querySelector(".fullHero__info");
    if (hero) place(hero, cleanPath(location.pathname), hero.firstElementChild);
    // tracks in lists (profiles, feed, sets): next to their upload date
    document.querySelectorAll(".sound.streamContext, .sound.playlistStreamContext, .soundList__item .sound").forEach((s) => {
      const link = s.querySelector("a.soundTitle__title");
      const time = s.querySelector(".soundTitle__uploadTime, .soundTitle__additionalContainer");
      if (!link || !time) return;
      place(time, cleanPath(link.getAttribute("href")), time.firstElementChild);
    });
  }

  function renderSoon() {
    if (pending) return;
    pending = true;
    setTimeout(() => { pending = false; render(); }, 500);
  }
  // re-render only when content is added (throttled)
  new MutationObserver((muts) => {
    for (const m of muts) if (m.addedNodes.length || m.type === "characterData") return renderSoon();
  }).observe(document.documentElement, { childList: true, subtree: true });
})();

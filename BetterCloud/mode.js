// BetterCloud "Only load my likes" (switch in the toolbar popup). Runs first (mode-page.js does the same in the page world): when it's on, every other
// script stops at its first line and only all-likes.js and unstick.js work, so SoundCloud looks and behaves like normal.
// The choice lives in chrome.storage; a copy in the site's localStorage is what scripts can read before the page starts.
(() => {
  const KEY = "bcLikesOnly";
  const read = () => { try { return localStorage.getItem(KEY) === "1"; } catch (_) { return false; } };
  const on = globalThis.__bcLikesOnly = read();

  const want = (v) => {
    if (v === on) return;
    try { if (v) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch (_) {}
    if (read() === v) location.reload();                // only if it was really saved, or this would loop
  };
  chrome.storage.local.get(KEY, (r) => want(!!r[KEY]));
  chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c[KEY]) want(!!c[KEY].newValue); });
  if (!on) return;

  try { chrome.runtime.sendMessage({ type: "bc:fresh" }).catch(() => {}); } catch (_) {}   // content.js does this otherwise
  let box = null, timer = 0;                            // the Shuffle Play bar shows this count otherwise
  const hide = () => { clearTimeout(timer); if (box) { box.remove(); box = null; } };
  addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__scfx !== "likes-all" || !document.body) return;
    const n = Number(e.data.n) || 0;
    if (!box) { box = document.createElement("div"); box.id = "bc-likes-count"; box.setAttribute("role", "status"); document.body.append(box); }
    box.textContent = e.data.done ? n + " likes loaded" : "Loading all likes… " + n;
    clearTimeout(timer);
    timer = setTimeout(hide, e.data.done ? 4000 : 60000);
  });
})();
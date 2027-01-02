// BetterCloud theme: Dark / Light (SoundCloud's own setting), shown in the "…" menu. The colour wheel under it is hue.js.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const root = document.documentElement;

  // Clean up anything an older version left behind.
  try { chrome.storage.local.remove("bcTheme"); } catch (_) {}

  // Mirror SoundCloud's own theme on <html> so the 2018 look can follow it.
  function syncMode() {
    if (document.body) root.classList.toggle("bc-mode-light", !document.body.classList.contains("theme-dark"));
  }
  const watchBody = () => {
    syncMode();
    new MutationObserver(syncMode).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  };
  if (document.body) watchBody(); else addEventListener("DOMContentLoaded", watchBody, { once: true });

  function setMode(mode) {
    try { localStorage.setItem("V2::local::theme", JSON.stringify({ theme: mode })); } catch (_) {}
    // From the page, not chrome.cookies: SoundCloud's cookie isn't marked secure, so an extension with https access never sees it
    // and would only add a second one next to it. The first line removes such a second one (made before 1.19.0).
    document.cookie = "sc_theme=; path=/; max-age=0";
    document.cookie = `sc_theme=${mode}; path=/; domain=.soundcloud.com; max-age=31536000; samesite=lax`;
    location.reload();
  }

  // ---------- "Theme" section at the top of SoundCloud's "…" menu ----------
  function injectMenu() {
    const more = document.querySelector(".headerMenu.moreMenu");
    if (!more || more.querySelector(".bc-tm")) return;
    const dark = document.body.classList.contains("theme-dark");
    const ul = document.createElement("ul");
    ul.className = "headerMenu__list sc-list-nostyle bc-tm";
    ul.innerHTML = `
      <li class="bc-tm-head">Theme</li>
      <li class="bc-tm-seg" role="radiogroup" aria-label="Theme">
        <button type="button" role="radio" aria-checked="${dark}" class="bc-tm-mode${dark ? " on" : ""}" data-mode="dark">Dark</button>
        <button type="button" role="radio" aria-checked="${!dark}" class="bc-tm-mode${!dark ? " on" : ""}" data-mode="light">Light</button>
      </li>`;
    (globalThis.__bcMenu || []).forEach((add) => add(ul));   // extras.js: Hide AI music, fake badges
    more.insertBefore(ul, more.firstChild);
    ["click", "mousedown", "pointerdown"].forEach((ev) => ul.addEventListener(ev, (e) => e.stopPropagation()));
    ul.addEventListener("click", (e) => {
      const b = e.target.closest("[data-mode]");
      if (b && !b.classList.contains("on")) setMode(b.dataset.mode);
    });
  }
  // The menu is only added to the page when opened; react only to that.
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes)
      if (n.nodeType === 1 && (n.matches(".dropdownMenu, .headerMenu") || n.querySelector(".moreMenu"))) return injectMenu();
  }).observe(root, { childList: true, subtree: true });
})();

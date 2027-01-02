// Likes Only: a small counter while all-likes.js loads the list. The full BetterCloud has its own.
(() => {
  let box = null, timer = 0;
  const hide = () => { clearTimeout(timer); if (box) { box.remove(); box = null; } };
  addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__scfx !== "likes-all" || document.getElementById("scfx-shufbar")) return;
    const n = Number(e.data.n) || 0;
    if (!box) { box = document.createElement("div"); box.id = "bc-likes-count"; box.setAttribute("role", "status"); document.body.append(box); }
    box.textContent = e.data.done ? n + " likes loaded" : "Loading all likes… " + n;
    clearTimeout(timer);
    timer = setTimeout(hide, e.data.done ? 4000 : 60000);
  });
})();
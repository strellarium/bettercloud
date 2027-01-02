// BetterCloud (page world): a Likes page loads the whole list by itself, no scrolling needed.
// It drives SoundCloud's own list: fetch the remaining pages (200 at a time instead of 24), then
// draw the rows in short bites, shorter while you scroll or click. If SoundCloud changes its code, this quietly does
// nothing and the page scrolls like it always did.
(() => {
  if (window.__bcAllLikes) return;                 // the old separate LikesOnly extension is installed too
  window.__bcAllLikes = true;
  const PAGE = 200, MAX_NODES = 120000;            // about 1000 rows, or 2800 tiles; the rest draws as you scroll
  const onLikes = () => /^\/[^/]+\/likes\/?$/.test(location.pathname);
  let touched = 0;                                  // last time the page was scrolled, clicked or typed in
  for (const t of ["wheel", "pointerdown", "keydown", "touchmove"]) addEventListener(t, () => { touched = performance.now(); }, { passive: true, capture: true });
  const inUse = () => performance.now() - touched < 600;
  const breathe = () => new Promise((r) => {        // a hidden tab gets no frames, so a timer stands in
    if (inUse() && window.requestIdleCallback) requestIdleCallback(r, { timeout: 250 });
    else if (document.hidden) setTimeout(r, 50);
    else requestAnimationFrame(() => setTimeout(r, 0));
  });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const tell = (n, done) => window.postMessage({ __scfx: "likes-all", n, done }, "*");
  const running = new WeakSet(), finished = new WeakSet();

  const wanted = (v) => onLikes() && !v.disposed && v.collection && v.options && v.options.fullPageList && !v.options.maxDisplay
    && v.$el && v.$el[0] && v.$el[0].isConnected && !v.$el[0].closest(".header, .playControls, .sidebarModule, .modal");

  async function fetchRest(v) {
    const c = v.collection, source = (c.sources && c.sources[0]) || c, limit = c.options.limit;   // the grid filters another list
    let fails = 0;
    try {
      while (wanted(v) && !c.isFullyPopulated()) {
        if (typeof source.next_href === "string") source.next_href = source.next_href.replace(/([?&]limit=)\d+/, "$1" + PAGE);
        c.setLimit(PAGE);
        const n = c.length;
        try { await new Promise((ok, no) => c.fetchUntilResults({ remove: false }).then(ok, no)); }
        catch (_) { if (++fails > 2) return; await wait(4000 * fails); continue; }
        if (c.length === n && !c.isFullyPopulated() && ++fails > 2) return;
        tell(c.length, false);
      }
    } finally { if (c.options) c.setLimit(limit); }
  }

  async function drawRest(v, state) {
    let step = 2;
    while (wanted(v)) {
      const total = v.getModelsToRender().length, n = v.getLength();
      if (n >= total) { if (state.fetched) return true; await wait(100); continue; }
      const first = v.getListElement().children()[0];
      if (first && n * (first.getElementsByTagName("*").length + 1) > MAX_NODES) return false;
      await breathe();
      if (!wanted(v)) return false;
      const t = performance.now();
      v.setDisplayedItems(Math.min(total, n + step));
      const took = performance.now() - t;
      if (v.getLength() <= n) return false;
      const room = inUse() ? 20 : 90;               // ms per bite
      step = took < room * 0.6 ? Math.min(24, step + 2) : took > room ? Math.max(1, Math.floor(step * room / took)) : step;
    }
    return false;
  }

  async function run(v) {
    if (running.has(v) || finished.has(v.collection) && v.getLength() >= v.getModelsToRender().length) return;
    running.add(v);
    try {
      if (!v.collection.isPopulated()) return;      // the first page is still on its way; its scroll check brings us back
      const state = { fetched: false }, had = v.collection.isFullyPopulated();
      const fetching = fetchRest(v).finally(() => { state.fetched = true; });
      const all = await drawRest(v, state);
      await fetching;
      if (!wanted(v)) return;
      if (all && v.collection.isFullyPopulated()) { finished.add(v.collection); v.addPage(); }    // lets SoundCloud take its loading dots away
      else { v.options.preloadAt = 2500; v.options.pageSize = 30; }
      if (!had) tell(v.collection.length, true);
    } catch (_) { /* SoundCloud's own scrolling still works */ }
    finally { running.delete(v); }
  }

  // Every list asks for its scroll container when it checks whether it needs more, so that is where we meet it.
  let req = null;                                   // kept between tries: the page hands it over only once
  function install() {
    const id = "bettercloud-likes";
    if (!Array.isArray(window.webpackJsonp)) return false;
    if (!req) window.webpackJsonp.push([[id], { [id]: (m, e, r) => { req = r; } }, [[id]]]);
    if (!req || !req.c) return false;
    for (const k in req.c) {
      let p = null;
      try { p = req.c[k].exports.prototype; } catch (_) {}
      if (!p || !Object.prototype.hasOwnProperty.call(p, "addPagesUntilModelRendered") || !p.getScrollableContainer) continue;
      const own = p.getScrollableContainer;
      p.getScrollableContainer = function () {
        if (onLikes() && !running.has(this) && wanted(this)) setTimeout(run, 0, this);
        return own.apply(this, arguments);
      };
      window.dispatchEvent(new Event("scroll"));    // a list that is already on the page checks again
      return true;
    }
    return false;
  }
  let tries = 0;
  const start = () => { let ok = false; try { ok = install(); } catch (_) {} if (!ok && ++tries < 20) setTimeout(start, 500); };
  if (document.readyState === "complete") start(); else addEventListener("load", start);
})();

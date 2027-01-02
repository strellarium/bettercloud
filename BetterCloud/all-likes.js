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
  // Loading keeps the page so busy that a song took 4-7 s to start, which looked like play didn't work. So it stops
  // after a press and while a song is starting, until the sound really runs.
  let player = null, pressed = -1e4, song = null, since = 0, from = 0;
  for (const t of ["pointerdown", "keydown"]) addEventListener(t, () => { pressed = performance.now(); }, { passive: true, capture: true });
  function starting() {
    const now = performance.now();
    try {
      const s = player && player.getCurrentSound();
      if (s && s.isPlaying()) {
        const at = s.currentTime();
        if (s !== song) { song = s; since = now; from = at; }
        if (Math.abs(at - from) < 50 && now - since < 8000) return true;
      } else song = null;
    } catch (_) {}
    return now - pressed < 700;
  }
  const stepAside = async () => { while (starting()) await wait(80); };
  const breathe = () => new Promise((r) => {        // a hidden tab gets no frames, so a timer stands in
    if (inUse() && window.requestIdleCallback) requestIdleCallback(r, { timeout: 250 });
    else if (document.hidden) setTimeout(r, 50);
    else requestAnimationFrame(() => setTimeout(r, 0));
  });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const tell = (n, done) => window.postMessage({ __scfx: "likes-all", n, done }, "*");
  const running = new WeakSet(), finished = new WeakSet(), sizes = new WeakMap();

  // 1000 full rows made scrolling crawl (about 8 frames a second). So a row far off screen keeps its place and size, but
  // what's in it is taken out of the page and put back, the very same elements, before you get there.
  const asleep = new WeakMap(), missed = new WeakMap();    // missed: waveforms that slept through a window resize
  let list = null, finding = false;                 // Ctrl+F only finds what is on the page, so it wakes every row
  function wake(row) {
    const box = asleep.get(row);
    if (!box) return;
    asleep.delete(row);
    row.style.height = row.style.boxSizing = "";
    const inner = row.firstElementChild;            // drawn again meanwhile? then that one is newer
    if (inner && !inner.firstChild) inner.append(box);
    for (const c of row.getElementsByTagName("canvas")) {
      const v = missed.get(c);
      if (v) { missed.delete(c); try { if (!v.disposed) { v.initCanvasDimensions(); v.onCanvasResize(); } } catch (_) {} }
    }
  }
  const eye = new IntersectionObserver((seen) => {
    for (const e of seen) {
      const row = e.target, box = asleep.get(row);
      if (e.isIntersecting || !row.isConnected) wake(row);
      else if (!box && !finding && row.firstElementChild && e.boundingClientRect.height && !row.contains(document.activeElement) && !row.classList.contains("bc-ai-row")) {
        const keep = document.createDocumentFragment();
        row.style.boxSizing = "border-box";
        row.style.height = e.boundingClientRect.height + "px";
        keep.append(...row.firstElementChild.childNodes);   // not the child itself: SoundCloud looks rows up through its parent
        asleep.set(row, keep);
      }
    }
  }, { rootMargin: "1500px 0px" });
  addEventListener("keydown", (e) => {
    if (!list || finding || !((e.ctrlKey || e.metaKey) && e.code === "KeyF" || e.code === "F3")) return;
    finding = true;
    for (const row of list.children) wake(row);
  }, true);
  addEventListener("pointerdown", () => {
    if (!finding) return;
    finding = false;
    for (const row of list.children) { eye.unobserve(row); eye.observe(row); }
  }, true);
  // A waveform that is measured while its row is asleep would come out 0 wide and stay blank, so that waits until it wakes.
  let waves = false;
  function keepWaves() {
    for (const k in req.c) {
      let p = null;
      try { p = req.c[k].exports.prototype; } catch (_) {}
      if (!p || !Object.prototype.hasOwnProperty.call(p, "initCanvasDimensions")) continue;
      const size = p.initCanvasDimensions;
      p.initCanvasDimensions = function () { if (this.el && this.el.width && !this.el.isConnected) missed.set(this.el, this); else return size.apply(this, arguments); };
      waves = true;
      return;
    }
  }
  const watched = new WeakSet();
  function watch(v) {
    const rows = v.getListElement().children();
    list = v.getListElement()[0];
    if (rows.length < 100) return;                  // a short list is quick enough as it is
    if (!waves) keepWaves();
    for (let i = rows.length - 1; i >= 0 && !watched.has(rows[i]); i--) { watched.add(rows[i]); eye.observe(rows[i]); }
  }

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
        await stepAside();
        if (!wanted(v)) return;
        try { await new Promise((ok, no) => c.fetchUntilResults({ remove: false }).then(ok, no)); }
        catch (_) { if (++fails > 2) return; await wait(4000 * fails); continue; }
        if (c.length === n && !c.isFullyPopulated() && ++fails > 2) return;
        tell(c.length, false);
      }
    } finally { if (c.options) c.setLimit(limit); }
  }

  async function drawRest(v, state) {
    let step = 2, size = sizes.get(v) || 0;
    while (wanted(v)) {
      const total = v.getModelsToRender().length, n = v.getLength();
      if (n >= total) { if (state.fetched) return true; await wait(100); continue; }
      const first = v.getListElement().children()[0];
      if (first) sizes.set(v, size = Math.max(size, first.getElementsByTagName("*").length + 1));   // it may be asleep now
      if (n * size > MAX_NODES) return false;
      await stepAside();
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
    for (const k in req.c) {                        // the play manager, for starting()
      let x = null;
      try { x = req.c[k].exports; } catch (_) {}
      if (x && typeof x === "object" && typeof x.toggleShuffle === "function" && typeof x.getCurrentSound === "function") { player = x; break; }
    }
    for (const k in req.c) {
      let p = null;
      try { p = req.c[k].exports.prototype; } catch (_) {}
      if (!p || !Object.prototype.hasOwnProperty.call(p, "addPagesUntilModelRendered") || !p.getScrollableContainer) continue;
      const own = p.getScrollableContainer;
      p.getScrollableContainer = function () {
        if (onLikes() && !running.has(this) && wanted(this)) setTimeout(run, 0, this);
        return own.apply(this, arguments);
      };
      const show = p.setDisplayedItems;
      p.setDisplayedItems = function () {
        const r = show.apply(this, arguments);
        try { if (wanted(this)) watch(this); } catch (_) {}
        return r;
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

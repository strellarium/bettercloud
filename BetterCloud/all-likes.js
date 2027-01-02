// BetterCloud (page world): a Likes page loads the whole list by itself, no scrolling needed.
// It drives SoundCloud's own list: fetch the remaining pages (200 at a time instead of 24) and give every song its place,
// but only build the rows near the screen. If SoundCloud changes its code, this quietly does nothing and the page
// scrolls like it always did.
(() => {
  if (window.__bcAllLikes) return;                 // the old separate LikesOnly extension is installed too
  window.__bcAllLikes = true;
  const PAGE = 200;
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
  const running = new WeakSet(), finished = new WeakSet();

  // Every song has its place at once, but only the ones near the screen are really in the page; empty space stands in for the
  // rest, so the scrollbar is right. Building them all took SoundCloud minutes, and with a few thousand likes nothing else
  // worked meanwhile. Rows that were built are kept and put back when you return to them.
  const NEAR = 1500, KEEP = 3000;                   // px above and below the screen: built / in the page (by name only)
  const missed = new WeakMap();                     // waveforms that were measured while out of the page
  let finding = false, show = null;                 // Ctrl+F only finds what is in the page; show: the list being looked after
  // A waveform that is measured while its row is out of the page would come out 0 wide and stay blank, so that waits.
  let waves = false;
  function keepWaves() {
    waves = true;
    for (const k in req.c) {
      let p = null;
      try { p = req.c[k].exports.prototype; } catch (_) {}
      if (!p || !Object.prototype.hasOwnProperty.call(p, "initCanvasDimensions")) continue;
      const size = p.initCanvasDimensions;
      p.initCanvasDimensions = function () { if (this.el && this.el.width && !this.el.isConnected) missed.set(this.el, this); else return size.apply(this, arguments); };
      return;
    }
    waves = false;
  }
  function wake(row) {
    for (const c of row.getElementsByTagName("canvas")) {
      const v = missed.get(c);
      if (v) { missed.delete(c); try { if (!v.disposed) { v.initCanvasDimensions(); v.onCanvasResize(); } } catch (_) {} }
    }
  }
  // Hidden AI covers keep their spot here, or the covers after them would jump sideways.
  const STYLE = `.bc-later { height: var(--bc-row, 100px) !important; box-sizing: border-box; overflow: hidden; }
    .bc-later > div { height: 100%; opacity: .55; font-size: 12px; line-height: 20px; white-space: nowrap; }
    .bc-later > div::before { content: ""; display: block; height: calc(100% - 48px); margin-bottom: 4px; border-radius: 4px; background: rgba(128, 128, 128, .18); }
    .bc-later span { display: block; overflow: hidden; text-overflow: ellipsis; }
    .bc-long > .bc-ai-tile { display: inline-block !important; visibility: hidden; }`;

  function takeOver(v) {
    if (v.__bcList) return v.__bcList;
    if (!document.getElementById("bc-later-css")) {
      const st = document.createElement("style");
      st.id = "bc-later-css"; st.textContent = STYLE;
      document.head.append(st);
    }
    const grid = v.$el[0].classList.contains("badgeList");
    const rows = new Map(), views = new WeakMap(), tall = new Map();      // song -> its li; li -> SoundCloud's view; song -> height
    let ul = null, order = [], A = 0, B = 0, cols = 1, line = 0, width = 0, due = 0, looking = false, sums = null;
    const own = { onAdd: v.onAdd, onRemove: v.onRemove, addPage: v.addPage, until: v.addPagesUntilModelRendered };
    const key = (m) => { const a = v.getSubviewModel(m); return a && a.getEquivalencyKey ? a.getEquivalencyKey() : a; };

    function standIn(m) {
      const li = document.createElement(v.itemTagName), box = document.createElement("div");
      li.className = v.itemClassName + " bc-later";
      try {
        const a = v.getSubviewModel(m).attributes, u = a.user;
        for (const x of [a.title, u && (u.username || u.attributes && u.attributes.username)]) { const s = document.createElement("span"); s.textContent = x || ""; box.append(s); }
      } catch (_) {}
      li.append(box);
      return li;
    }
    const rowOf = (m) => { let li = rows.get(m); if (!li) rows.set(m, li = standIn(m)); return li; };
    function build(m) {
      const li = rowOf(m), view = v.addListItemSubview(m);
      view.render();
      for (const a of v.createSubviewWrapper(view)[0].attributes) li.setAttribute(a.name, a.value);    // drops .bc-later too
      li.replaceChildren(view.el);
      views.set(li, view);
      v.resetElementCache();
    }

    // Where song i starts, in px from the top of the list. Covers are all one size; rows are as tall as they turned out to be.
    const lines = () => Math.ceil(order.length / cols);
    function offset(i) {
      if (grid) return Math.min(Math.ceil(i / cols), lines()) * line;
      if (!sums) {
        sums = new Float64Array(order.length + 1);
        for (let k = 0; k < order.length; k++) sums[k + 1] = sums[k] + (tall.has(order[k]) ? tall.get(order[k]) : line);
      }
      return sums[Math.min(i, order.length)];
    }
    function songAt(y) {
      if (grid) return Math.max(0, Math.min(order.length, Math.floor(y / line) * cols));
      let lo = 0, hi = order.length;
      offset(0);
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sums[mid + 1] <= y) lo = mid + 1; else hi = mid; }
      return lo;
    }
    function measure() {
      if (!line || ul.clientWidth !== width) {
        const q = [...ul.children].filter((li) => !li.classList.contains("bc-later") && !li.classList.contains("bc-ai-row")).slice(0, 40).map((li) => li.getBoundingClientRect()).filter((x) => x.height > 20);
        if (!q.length) return;
        const next = q.findIndex((x) => x.top > q[0].top + 5);
        if (grid) {
          if (next < 1) return;                     // a single line of covers so far
          cols = next; line = q[next].top - q[0].top;
        } else {
          const steps = q.slice(1).map((x, i) => x.top - q[i].top).filter((x) => x > 20).sort((a, b) => a - b);
          line = steps.length ? steps[steps.length >> 1] : q[0].height;
          tall.clear(); sums = null;
        }
        width = ul.clientWidth;
        const hs = q.map((x) => x.height).sort((a, b) => a - b);
        ul.style.setProperty("--bc-row", hs[hs.length >> 1] + "px");
      }
      if (grid) return;
      for (let i = A, li = ul.firstElementChild, q = li && li.getBoundingClientRect(); i < B && li; i++) {
        const after = li.nextElementSibling, n = after && after.getBoundingClientRect(), h = n ? n.top - q.top : tall.get(order[i]) || line;
        if (h > 0 && tall.get(order[i]) !== h) { tall.set(order[i], h); sums = null; }
        li = after; q = n;
      }
    }
    let above = 0, below = 0;
    function pad() {                                // the empty space for the songs that aren't in the page
      const a = A ? offset(A) : 0, b = B < order.length ? offset(order.length) - offset(B) : 0;
      if (a !== above) ul.style.paddingTop = (above = a) ? a + "px" : "";
      if (b !== below) ul.style.paddingBottom = (below = b) ? b + "px" : "";
    }
    // What you are looking at stays where it is when rows above it come, go or change height (a hidden AI track is only 28px).
    // The browser does that too, but not when the empty space changes, and both together made the page jump. So it's off here.
    const top = () => ul.getBoundingClientRect().top;
    const nudge = (d) => { if (Math.abs(d) > 1) scrollBy({ top: d, behavior: "instant" }); };
    function eyeAt() {                              // the first song that starts in the page's upper part or below it
      const y = innerHeight / 4 - top(), i = songAt(y);
      return y <= 0 ? -1 : Math.min(order.length - 1, offset(i) < y - 1 ? i + cols : i);
    }
    function settle() {
      if (v.disposed || !ul || !ul.isConnected || due || !B) return;
      const i = line ? eyeAt() : -1, was = i < 0 ? 0 : offset(i);
      measure();
      pad();
      if (i >= 0 && line) nudge(offset(i) - was);
    }
    const sizes = new ResizeObserver(() => { if (!v.disposed) settle(); else sizes.disconnect(); });
    function hold() {
      let p = ul;
      while (p.parentElement && p.parentElement !== document.body && p.parentElement.id !== "content") p = p.parentElement;
      p.style.overflowAnchor = "none";
      ul.style.setProperty("transition", "none", "important");    // Lite mode puts 1 ms on everything; the empty space would be measured too early
      sizes.disconnect(); sizes.observe(ul);
    }
    // Put songs a..b in the page and take the others out.
    function put(a, b) {
      const i = line ? eyeAt() : -1, eye = i < 0 ? null : rowOf(order[i]), was = !eye ? 0 : eye.isConnected ? eye.getBoundingClientRect().top : offset(i) + top();
      const keep = new Set(order.slice(a, b).map(rowOf));
      for (const li of [...ul.children]) if (!keep.has(li)) li.remove();
      let at = ul.firstElementChild;
      const back = [];
      for (const li of keep) {
        if (li === at) { at = at.nextElementSibling; continue; }
        if (!li.isConnected && views.get(li)) back.push(li);
        ul.insertBefore(li, at);
      }
      A = a; B = b;
      ul.classList.toggle("bc-long", grid && order.length >= 100);
      pad();
      if (line) { measure(); pad(); }
      if (eye && eye.isConnected) nudge(eye.getBoundingClientRect().top - was);
      back.forEach(wake);
      v.resetElementCache();
    }
    function sync() {
      const el = v.getListElement()[0];
      if (v.disposed || !el) return;
      const models = v.getModelsToRender();
      if (el !== ul) {                              // first time, or SoundCloud started the list over
        ul = el; rows.clear(); tall.clear(); line = above = below = 0;
        const drawn = new Map();
        for (const view of v.getListItemViews()) if (view.model && view.$el.parent()[0]) drawn.set(view.model.getEquivalencyKey(), view);
        for (const m of models) {
          if (!drawn.size) break;
          const view = drawn.get(key(m));
          if (view) { const li = view.$el.parent()[0]; drawn.delete(key(m)); rows.set(m, li); views.set(li, view); }
        }
        A = 0; B = rows.size;
        hold();
      } else if (models.length < order.length || order.some((m, i) => models[i] !== m)) {
        const stay = new Set(models);
        for (const [m, li] of rows) if (!stay.has(m)) {
          const view = views.get(li);
          if (view) { v.removeSubview(view); view._dispose(); }
          rows.delete(m); tall.delete(m); li.remove();
        }
        A = B = 0;                                  // other songs in other places: lay them out again
      }
      order = models.slice(); sums = null;
      work();
    }
    function look() {
      if (looking || v.disposed) return;
      looking = true;
      if (document.hidden) setTimeout(work, 200); else requestAnimationFrame(work);
    }
    function work() {
      looking = false;
      if (v.disposed || !ul || !ul.isConnected || due || !onLikes()) return;
      if (!B && order.length) put(0, Math.min(order.length, 24));
      for (let i = 0; i < Math.min(B, 24) && !line; i++) if (!views.has(rowOf(order[i]))) build(order[i]);
      settle();
      if (!line) { if (B < order.length) put(0, order.length); }
      else if (order.length < 100 || finding) { if (A || B < order.length) put(0, order.length); }
      else {
        const y = -ul.getBoundingClientRect().top, up = (i) => i - i % cols, down = (i) => Math.min(order.length, up(i) + cols);
        if (A % cols || A > up(songAt(y - NEAR)) || B < down(songAt(y + innerHeight + NEAR)) || offset(B) - offset(A) > innerHeight + KEEP * 4) put(up(songAt(y - KEEP)), down(songAt(y + innerHeight + KEEP))); else pad();
      }
      const todo = [], t = performance.now(), moving = t - scrolled < 120;
      const check = (i) => { if (i >= A && i < B && !views.has(rowOf(order[i]))) todo.push(order[i]); };
      let from = A, to = B, seen = B - A;
      if (line) {
        const y = -ul.getBoundingClientRect().top;
        from = songAt(y); to = Math.min(order.length, songAt(y + innerHeight) + cols);
        for (let i = from; i < to; i++) check(i);
        seen = todo.length;
        for (let i = to, e = songAt(y + innerHeight + NEAR); i < e; i++) check(i);
        for (let i = from - 1, e = songAt(y - NEAR); i >= e; i--) check(i);
      } else for (let i = A; i < B; i++) check(i);
      let n = 0;                                    // what's on screen comes first; the rest waits while you scroll or a song starts
      while (n < todo.length && (n < seen || !moving && !starting()) && (!n || performance.now() - t < (n < seen ? (moving ? 14 : 40) : 7))) {
        const m = todo[n++];
        try { build(m); } catch (_) { views.set(rowOf(m), null); }
      }
      if (n < todo.length) { if (n >= seen && (moving || starting())) setTimeout(look, 130); else look(); }
      else if (n && !grid) look();                  // rows may have come out taller than expected
      if (!waves) keepWaves();
    }
    const later = () => { if (!due) due = setTimeout(() => { due = 0; sync(); }, 0); };
    const c = v.collection;
    c.off("add", own.onAdd, v).off("remove", own.onRemove, v);
    Object.assign(v, {
      onAdd: later, onRemove: later, syncItems: later,
      getLength: () => order.length,
      getDesiredNumItems: () => 1 / 0,
      // SoundCloud loads more when the last row in the page comes near. That only counts at the real end, and not while we load.
      addPage() { return !c.isFullyPopulated() && running.has(v) || B < order.length ? Promise.resolve() : own.addPage.apply(v, arguments); },
      addPagesUntilModelRendered(m) {               // back to the song you came from
        const k = m && key(m), i = k ? order.findIndex((x) => key(x) === k) : -1;
        if (i >= 0 && line) {
          scrollTo({ top: scrollY + ul.getBoundingClientRect().top + offset(i) - innerHeight / 3, behavior: "instant" });
          work();
          if (!views.has(rowOf(order[i]))) build(order[i]);
        }
        return own.until.apply(v, arguments);
      }
    });
    c.on("add", v.onAdd, v).on("remove", v.onRemove, v);
    // Pressing play makes a copy of the list with only its first songs. Fill it up, so the song you pressed is in it.
    if (c.getPlaySource && c.sources && c.sources.length === 1) c.getPlaySource = function () {
      const copy = Object.getPrototypeOf(c).getPlaySource.apply(c, arguments);
      try {
        if (copy !== c && copy.sources[0] === c.sources[0] && !Object.keys(c.filters).length && !Object.keys(copy.filters).length && copy.length < c.length && copy.models.every((m, i) => m === c.models[i])) {
          copy._sourceModels = c._sourceModels.slice();
          copy._dupes = c._dupes.map((d) => d.slice());
          copy._sourceModelCounts = c._sourceModelCounts.slice();
          copy._ignore = c._ignore.slice();
          for (let i = copy.length; i < c.length; i++) { const m = copy._prepareModel(c.models[i], {}); copy._addReference(m, {}); copy.models.push(m); copy.length++; }
        }
      } catch (_) {}
      return copy;
    };
    v.__bcList = { look, sync, done() { sync(); own.addPage.call(v); }, rowAt: (i) => rowOf(order[i]), top: (i) => scrollY + ul.getBoundingClientRect().top + offset(i) };
    sync();
    return v.__bcList;
  }
  let scrolled = -1e4;
  addEventListener("scroll", () => { scrolled = performance.now(); if (show) show.look(); }, { passive: true, capture: true });
  addEventListener("resize", () => { if (show) setTimeout(show.look, 200); });
  document.addEventListener("visibilitychange", () => { if (show) show.look(); });
  addEventListener("keydown", (e) => {              // the names of all songs go into the page, until you click something
    if (!show || finding || !((e.ctrlKey || e.metaKey) && e.code === "KeyF" || e.code === "F3")) return;
    finding = true;
    show.sync();
  }, true);
  addEventListener("pointerdown", () => { if (finding) { finding = false; if (show) show.look(); } }, true);
  // SoundCloud compares every new song with every song it has, and lines the whole list up again after each one. These two
  // give the same answers: a quick "not in the list" from a set of keys, and one line-up after a page of songs instead of 200.
  let holding = null;
  function speedUp() {
    for (const k in req.c) {
      let x = null;
      try { x = req.c[k].exports; } catch (_) {}
      if (!x) continue;
      if (typeof x.align === "function" && typeof x.getAlignInstructions === "function") {
        const align = x.align;
        x.align = function (o) { if (holding) holding.set(o.source, [this, o]); else return align.apply(this, arguments); };
        lineUp = align;
      }
      const p = x.prototype;
      if (!p || !Object.prototype.hasOwnProperty.call(p, "indexOfEquivalentModel") || !Object.prototype.hasOwnProperty.call(p, "indexesOfEquivalentModels")) continue;
      const { indexOfEquivalentModel: one, indexesOfEquivalentModels: many, compareModels, getKeyForModel } = p, keys = new WeakMap();
      const absent = (self, m, list) => {
        if (list.length < 200 || self.compareModels !== compareModels || self.getKeyForModel !== getKeyForModel) return false;
        let e = keys.get(list);
        if (!e || e.n > list.length || list[0] !== e.first || list[e.n - 1] !== e.last) keys.set(list, e = { n: 0, first: list[0], set: new Set() });
        for (; e.n < list.length; e.n++) e.set.add(self.getKeyForModel(list[e.n]));
        e.last = list[e.n - 1];
        return !e.set.has(self.getKeyForModel(m));
      };
      p.indexOfEquivalentModel = function (m, list) { return absent(this, m, list || this.models) ? -1 : one.apply(this, arguments); };
      p.indexesOfEquivalentModels = function (m, list) { return absent(this, m, list || this.models) ? [] : many.apply(this, arguments); };
    }
  }
  let lineUp = null;
  function inBatches(source) {
    if (!lineUp || source.__bcSet) return;
    const set = source.__bcSet = source.set;
    source.set = function (songs) {
      if (holding || !Array.isArray(songs) && !(songs && songs.collection)) return set.apply(this, arguments);
      holding = new Map();
      try { return set.apply(this, arguments); }
      finally { const held = holding; holding = null; for (const [self, o] of held.values()) lineUp.call(self, o); }
    };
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
        await breathe();
        await stepAside();
        if (!wanted(v)) return;
        try { await new Promise((ok, no) => c.fetchUntilResults({ remove: false }).then(ok, no)); }
        catch (_) { if (++fails > 2) return; await wait(4000 * fails); continue; }
        if (c.length === n && !c.isFullyPopulated() && ++fails > 2) return;
        tell(c.length, false);
      }
    } finally { if (c.options) c.setLimit(limit); }
  }

  async function run(v) {
    if (running.has(v)) return;
    if (finished.has(v.collection) && v.__bcList) { show = v.__bcList; show.look(); return; }
    running.add(v);
    try {
      if (!v.collection.isPopulated()) return;      // the first page is still on its way; its scroll check brings us back
      const had = v.collection.isFullyPopulated(), c = v.collection;
      show = takeOver(v);
      inBatches((c.sources && c.sources[0]) || c);
      await fetchRest(v);
      if (!wanted(v)) return;
      if (c.isFullyPopulated()) { finished.add(c); v.__bcList.done(); }    // lets SoundCloud take its loading dots away
      if (!had) tell(c.length, true);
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
      try { speedUp(); } catch (_) {}
      window.dispatchEvent(new Event("scroll"));    // a list that is already on the page checks again
      return true;
    }
    return false;
  }
  let tries = 0;
  const start = () => { let ok = false; try { ok = install(); } catch (_) {} if (!ok && ++tries < 20) setTimeout(start, 500); };
  if (document.readyState === "complete") start(); else addEventListener("load", start);
})();

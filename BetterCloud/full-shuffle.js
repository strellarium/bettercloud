// BetterCloud (page world): SoundCloud's own shuffle mixes the WHOLE list on Likes pages and playlists.
// By itself it only mixes the next 100 songs, and never plays the ones above the song you started on, so old likes
// don't come up. Every list it plays from is two streams: "next" (from the start song down) and "prev" (above it).
// With shuffle on, both are read to the end into one pool and songs are drawn from that.
// Runs in "only load my likes" mode too. If SoundCloud changes its code, its normal shuffle is simply left alone.
(() => {
  if (window.__bcFullShuffle) return;
  window.__bcFullShuffle = true;
  const onList = () => /^\/[^/]+\/(likes|sets\/[^/]+)(\/s-[^/]+)?\/?$/.test(location.pathname) || /^\/discover\/sets\//.test(location.pathname);
  const random = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  let player = null;                                // SoundCloud's play manager
  let Events = null, Item = null, canPlay = null;   // its event functions, queue item and "may this be played" filter

  // To play song 2500 of a list SoundCloud reads the list from song 1 until it finds it, opening every playlist on the
  // way, and plays nothing until then. This makes the same two streams, but starts at the song itself.
  function fromHere(source, start, context, first, options) {
    if (!Events || !Item || !start || options && options.excludeStartingSound) return null;
    const at = (i) => (source.audibleAt || source.at).call(source, i);
    const isList = (a) => /^(system-)?playlist$/.test(a.resource_type), closed = (a) => isList(a) && !a.attrExists("tracks");
    let here = -1, inside = [];
    for (let i = 0; i < source.length; i++) {
      const a = at(i);
      if (!a || a !== start && (!isList(a) || closed(a))) continue;
      const sounds = a === start ? [a] : a.getSounds(), k = sounds.indexOf(start);
      if (k >= 0) { here = i; inside = [sounds.slice(k), sounds.slice(0, k).reverse()]; break; }
    }
    if (here < 0) return null;
    const allowed = canPlay ? canPlay.createSoundFilter() : () => true;

    function stream(step, sounds) {
      let pos = here, n = step > 0 ? first || 0 : -1, buf = [], paused = true, busy = false, going = false, ended = false, gone = false, fails = 0, timer = 0;
      const fill = (list, i) => { const meta = source.getQueueMetadataAt(i); for (const sound of list) if (allowed(sound, meta)) buf.push({ sound, meta }); };
      fill(sounds, here);
      const again = () => { busy = false; go(); };
      const hold = (ms, done) => { busy = true; timer = setTimeout(done, ms); };
      function end() { ended = true; me.trigger("end"); }
      function go() {
        if (going || busy || gone || ended) return;
        going = true;
        const t = performance.now();
        try {
          while (!paused && !busy && !gone && !ended) {
            if (buf.length) {
              const { sound, meta } = buf.shift();
              const item = new Item({}, { contextSnapshot: context, originalModel: meta.originalModel, queryPosition: meta.queryPosition, sound, sourceInfo: meta.sourceInfo, index: n });
              n += step;
              item.release();
              me.trigger("data", item);
              if (performance.now() - t > 30) hold(0, again);       // reading thousands at once would freeze the page
              continue;
            }
            const i = pos + step;
            if (i < 0) { end(); break; }
            if (i >= source.length) {
              if (source.isFullyPopulated()) { end(); break; }
              busy = true;
              source.fetch({ reset: false, remove: false }).then(() => { fails = 0; again(); }, () => { if (++fails > 2) { busy = false; if (!gone) end(); } else hold(2000, again); });
              break;
            }
            const a = at(i);
            if (a && closed(a) && !a.__bcTried) {                    // one try, 6 s at most; a playlist that won't open is skipped
              busy = true;
              let over = false;
              const done = () => { if (over) return; over = true; clearTimeout(late); a.__bcTried = true; setTimeout(() => { a.__bcTried = false; }, 60000); again(); }, late = setTimeout(done, 6000);
              a.fetch().then(done, done);
              break;
            }
            pos = i;
            if (a && !closed(a)) fill(isList(a) ? (step > 0 ? a.getSounds() : a.getSounds().slice().reverse()) : [a], i);
          }
        } finally { going = false; }
      }
      const added = (m) => { if (source.indexOf(m) <= pos) pos++; }, removed = (m, c, o) => { if (o.index <= pos) pos--; };
      source.on("add", added).on("remove", removed);
      const me = Object.assign({}, Events, {
        pause() { paused = true; },
        resume() { paused = false; go(); },
        isEnded: () => ended,
        peek() { if (buf[0]) return { sound: buf[0].sound, metadata: buf[0].meta }; const a = pos + step >= 0 && pos + step < source.length && at(pos + step); return a && !isList(a) ? { sound: a, metadata: source.getQueueMetadataAt(pos + step) } : undefined; },
        shuffle() {}, unshuffle: () => []
      });
      return { stream: me, dispose() { if (gone) return; gone = true; clearTimeout(timer); source.off("add", added).off("remove", removed); me.off(); if (!--open) source.release(); } };
    }
    let open = 2;
    source.hold();
    const next = stream(1, inside[0]), prev = stream(-1, inside[1]);
    return { next, prev, dispose() { next.dispose(); prev.dispose(); } };
  }

  // A second press before the first song was found crashed the player, and from then on nothing played until a reload.
  function steady() {
    const own = player.playSource;
    player.playSource = function () {
      const current = player.getCurrentQueueItem;
      if (current.call(player)) return own.apply(this, arguments);
      const nobody = { explicit: false, enablePreloading() {}, disablePreloading() {} };
      player.getCurrentQueueItem = function () { return current.call(player) || nobody; };
      try { return own.apply(this, arguments); } finally { player.getCurrentQueueItem = current; }
    };
  }

  // With shuffle: both streams go into one pool.
  function widen(out, list) {
    const N = out.next.stream, P = out.prev.stream;
    const bare = (s) => { const c = Object.assign({}, s); delete c._events; delete c._listeners; delete c._listenTo; delete c._listenId; return c; };
    let shuffled = false, started = false, paused = true, draining = false, drained = false, over = false, gone = false;
    let pool = [], above = [];                      // above: unplayed songs over the one playing, when shuffle is off
    let abovePaused = true;
    const keep = (item) => { item.hold(); pool.push(item); };
    const give = (stream, item) => { stream.trigger("data", item); item.release(); };

    const next = Object.assign(bare(N), {
      shuffle() {
        shuffled = true;
        if (above.length) { pool.push(...above); above = []; }
        if (!started) return;
        if (drained) setTimeout(lineUp, 0); else drain();    // until it has read enough, Next plays the songs already lined up
      },
      unshuffle() {                                 // back to list order, on from the song that is playing
        shuffled = false;
        setTimeout(() => { if (!shuffled) lineUp(); }, 0);
        return [];
      },
      pause() { paused = true; if (!draining) N.pause(); },
      resume() {
        paused = false;
        if (!started || (!shuffled && !draining && !drained)) return N.resume();    // the start song always goes first
        drain();
      },
      isEnded: () => (draining ? false : drained ? !pool.length : N.isEnded() && !pool.length)
    });
    const prev = Object.assign(bare(P), {
      pause() { abovePaused = true; if (!draining) P.pause(); },
      resume() {
        abovePaused = false;
        if (shuffled || draining) return;
        while (!abovePaused && above.length) give(prev, above.shift());
        if (!abovePaused) { if (P.isEnded()) prev.trigger("end"); else P.resume(); }
      },
      isEnded: () => shuffled || (!above.length && P.isEnded())
    });

    // List order: the pool is kept last-first so the next song is pop(), and "above" nearest-first.
    function split() {
      const q = player.getQueue();
      let at = q.indexOf(player.getCurrentQueueItem());
      while (at > 0 && q.at(at).explicit) at--;     // a song added with "Add to Next up" has no place in the list
      const here = at < 0 || q.at(at).explicit ? 0 : q.at(at).index, all = pool.concat(above).sort((a, b) => b.index - a.index);
      above = all.filter((i) => i.index < here);
      pool = all.filter((i) => i.index >= here);
    }
    // Take back the songs that are lined up after this one and line up new ones, from the pool or in list order.
    function lineUp() {
      const q = player.getQueue(), at = q.indexOf(player.getCurrentQueueItem());
      if (at < 0 || !started || gone) return;
      const lined = q.slice(at + 1).filter((i) => !i.explicit);
      lined.forEach((i) => { i.order = null; keep(i); });
      if (lined.length) q.remove(lined);
      if (!shuffled) split();
      over = false;
      player.pullNext(20);
    }
    // Read 200 likes per request instead of 24.
    const source = (list.sources && list.sources[0]) || list;
    const bigPages = () => {
      if (typeof source.next_href === "string" && /\/likes|track_likes/.test(source.next_href)) source.next_href = source.next_href.replace(/([?&]limit=)\d+/, (_, a) => a + 200);
    };
    // SoundCloud opens liked playlists one after another, and that is most of the wait. Open five at a time ahead of it.
    let opening = 0, looked = 0;
    const closed = [];
    function openPlaylists() {
      for (; looked < list.length; looked++) {
        const m = (list.audibleAt || list.at).call(list, looked);
        if (m && /^(system-)?playlist$/.test(m.resource_type) && !m.attrExists("tracks")) closed.push(m);
      }
      while (draining && opening < 5 && closed.length) {
        const m = closed.shift();
        if (m.attrExists("tracks")) continue;
        opening++;
        const done = () => { opening--; openPlaylists(); };
        m.fetch().then(done, done);
      }
    }
    function drain() {
      if (drained) return pump();
      if (draining) { if (!shuffled || pool.length >= 100) pump(); return; }
      draining = true;
      bigPages();
      try { openPlaylists(); } catch (_) {}
      if (!P.isEnded()) P.resume();
      if (!N.isEnded()) N.resume();
      check();
    }
    function check() {
      if (!draining || !N.isEnded() || !P.isEnded()) return;
      draining = false; drained = true;
      if (shuffled) lineUp(); else split();
      if (!paused) pump();
    }
    let soon = 0, enough = 100;
    function early() {                              // don't wait for the end: line up from what is read so far, and again as it grows
      soon = 0;
      if (!draining) return;
      bigPages();
      try { openPlaylists(); } catch (_) {}
      if (shuffled) {
        if (pool.length < enough) return;
        enough = pool.length * 3;
        lineUp();
      }
      if (!paused) pump();
    }
    function pump() {
      if (!shuffled && draining) split();
      while (!paused && pool.length) {
        if (shuffled) { const i = random(pool.length), last = pool.length - 1; [pool[i], pool[last]] = [pool[last], pool[i]]; }
        give(next, pool.pop());
      }
      if (!pool.length && drained && !over) { over = true; next.trigger("end"); }
    }

    N.on("data", (item) => { if (draining) { keep(item); if (!soon) soon = setTimeout(early, 200); return; } started = true; next.trigger("data", item); });
    N.on("end", () => { if (draining) setTimeout(check, 0); else if (!drained) next.trigger("end"); });
    P.on("data", (item) => { if (draining) keep(item); else prev.trigger("data", item); });
    P.on("end", () => { if (draining) setTimeout(check, 0); else if (!drained) prev.trigger("end"); });

    return {
      dispose: out.dispose,
      next: { stream: next, dispose() {
        next.off(); [...pool, ...above].forEach((i) => i.release()); pool = []; above = []; paused = true; draining = false; drained = gone = true;
        out.next.dispose();
      } },
      prev: { stream: prev, dispose() { prev.off(); out.prev.dispose(); } }
    };
  }

  let req = null;
  function install() {
    const id = "bettercloud-shuffle";
    if (!Array.isArray(window.webpackJsonp)) return false;
    if (!req) window.webpackJsonp.push([[id], { [id]: (m, e, r) => { req = r; } }, [[id]]]);
    if (!req || !req.c) return false;
    let reader = null;
    for (const k in req.c) {
      let x = null;
      try { x = req.c[k].exports; } catch (_) {}
      if (!x) continue;
      if (typeof x === "function" && !reader && req.m[k]) {
        const src = Function.prototype.toString.call(req.m[k]);
        if (src.length < 3000 && src.includes("createSoundFilter()") && src.includes("queryPosition") && src.includes("contextSnapshot")) reader = req.c[k];
      } else if (typeof x === "object" && typeof x.toggleShuffle === "function" && typeof x.getQueue === "function" && typeof x.pullNext === "function") player = x;
      else if (typeof x === "object" && x.Events && x.Collection && x.Model) Events = x.Events;
    }
    if (!reader || !player) return false;
    try {
      const src = Function.prototype.toString.call(req.m[reader.i]), item = /new\(?\s*\w\((\d+)\)\)?\(\{\},/.exec(src), filter = /\w\((\d+)\)\.createSoundFilter/.exec(src);
      if (item) Item = req(+item[1]);
      if (filter) canPlay = req(+filter[1]);
    } catch (_) {}
    try { steady(); } catch (_) {}
    const own = reader.exports;
    reader.exports = function (source, start, context, size) {
      let out = null;
      try { if (onList() && size > 1 && source && typeof source.isFullyPopulated === "function" && typeof source.fetch === "function") out = fromHere(source, start, context, arguments[4], arguments[5]); } catch (_) { out = null; }
      if (!out) out = own.apply(this, arguments);
      try {                                         // size 1 is autoplay after the list; that one stays as it is
        if (onList() && size > 1 && source && (typeof source.isFullyPopulated === "function" || /playlist/.test(source.resource_type)) && out.next.stream.unshuffle && out.prev.stream.resume) return widen(out, source);
      } catch (_) {}
      return out;
    };
    return true;
  }
  let tries = 0;
  const start = () => { let ok = false; try { ok = install(); } catch (_) {} if (!ok && ++tries < 20) setTimeout(start, 500); };
  if (document.readyState === "complete") start(); else addEventListener("load", start);
})();

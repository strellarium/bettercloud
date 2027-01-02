// BetterCloud (page world): waveforms in your own colour. They are drawn on canvases, so CSS can't reach them.
// SoundCloud always asks for the same few oranges; those are swapped as it asks. See hue.js for the rest.
(() => {
  if (window.__bcLikesOnly || window.__bcHuePage) return;
  window.__bcHuePage = true;
  let sets = null;
  const read = () => { try { const x = JSON.parse(localStorage.getItem("bcHue")); sets = x && x.wave && x.wave.dark && x.wave.light ? x.wave : null; } catch (_) { sets = null; } };
  read();
  const ORANGE = /^(rgba?\()(255, ?(?:119|101|85|51|191), ?(?:0|153))(?=[,)])/;
  function swap(c) {
    if (!sets || typeof c !== "string" || !c.startsWith("rgb")) return c;
    return c.replace(ORANGE, (all, a, rgb) => {
      const to = sets[document.body && document.body.classList.contains("theme-dark") ? "dark" : "light"][rgb.replace(/ /g, "")];
      return to ? a + to.join(",") : all;
    });
  }
  const stop = CanvasGradient.prototype.addColorStop;
  CanvasGradient.prototype.addColorStop = function (at, color) { return stop.call(this, at, swap(color)); };
  const fill = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, "fillStyle");   // the time label on a waveform
  Object.defineProperty(CanvasRenderingContext2D.prototype, "fillStyle", { ...fill, set(v) { fill.set.call(this, swap(v)); } });

  // Waveforms already on the page keep their gradient. Every one of them listens for SoundCloud's resize signal, which is
  // how they are found here; only those with a played part are drawn again.
  let bus = null, req = null;
  function repaint() {
    if (!bus) {
      const id = "bettercloud-hue";
      if (!req) window.webpackJsonp.push([[id], { [id]: (m, e, r) => { req = r; } }, [[id]]]);
      for (const k in req.c) {
        let x = null;
        try { x = req.c[k].exports; } catch (_) {}
        if (x && x.TIMEOUT && typeof x.trigger === "function" && x._events && x._events["resize:x:debounced"]) { bus = x; break; }
      }
    }
    for (const { ctx, context } of (bus && bus._events["resize:x:debounced"]) || []) {
      const layer = ctx || context;
      if (!layer || layer.disposed || !layer.initCanvasDimensions) continue;
      let played = false;
      for (const part of layer.subviews || []) {
        if (part.gradientName === "progressGradient") part._fills = null;
        if (part.lastPosition > 0 || part._lastSecs > 0) played = true;
      }
      if (played) layer.setDirty(true);
    }
  }
  addEventListener("bc:hue", () => { read(); try { repaint(); } catch (_) { /* they take the colour when drawn next */ } });
})();
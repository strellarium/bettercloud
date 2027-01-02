// Runs in the page's own JS world (document_start) so it can reach SoundCloud's audio.
//
// SoundCloud plays through an <audio> element that it already routes into its OWN
// AudioContext. An element can only be captured once, so instead of capturing it
// again we splice our effect chain in front of every AudioContext's speakers:
// anything that connects to ctx.destination is redirected into our chain first.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const state = {
    speed: 1, preservePitch: false,
    bass: 0,        // dB, 0..15
    reverb: 0,      // wet amount 0..1
    spatial: false, // slow left-right "8D" pan
    boost: 1,       // master gain 1..2
    eq: [0, 0, 0, 0, 0, 0, 0]  // dB per band, -12..12
  };
  const EQ_FREQS = [60, 150, 400, 1000, 2400, 6000, 15000];
  const tracked = new Set();
  const rateDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "playbackRate");

  // ================= Effects =================
  const origConnect = AudioNode.prototype.connect;
  const origDisconnect = AudioNode.prototype.disconnect;
  const chains = new Map();          // BaseAudioContext -> chain
  const captured = new WeakSet();    // media elements that some context owns
  let ownCtx = null;                 // fallback context if the site doesn't use Web Audio

  function impulse(ctx, secs = 2.6, decay = 2.8) {
    const len = Math.floor(ctx.sampleRate * secs);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = rnd() * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function chainFor(ctx) {
    if (chains.has(ctx)) return chains.get(ctx);
    if (ctx instanceof OfflineAudioContext) return null; // never touch offline renders
    const c = {
      ctx,
      input: ctx.createGain(),
      bass: ctx.createBiquadFilter(),
      dry: ctx.createGain(),
      wet: ctx.createGain(),
      conv: ctx.createConvolver(),
      pan: ctx.createStereoPanner(),
      lfo: ctx.createOscillator(),
      depth: ctx.createGain(),
      master: ctx.createGain(),
      reverbLinked: false
    };
    c.bass.type = "lowshelf"; c.bass.frequency.value = 110; c.bass.gain.value = 0;
    // 7-band EQ: low shelf, five peaks, high shelf (transparent at 0 dB)
    c.eq = EQ_FREQS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? "lowshelf" : i === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
      // shelves turn over a bit inside their band so 60 Hz / 15 kHz get nearly the full boost
      b.frequency.value = i === 0 ? 140 : i === EQ_FREQS.length - 1 ? 8000 : f; b.Q.value = 1.0; b.gain.value = 0;
      return b;
    });
    c.conv.buffer = impulse(ctx);
    c.lfo.frequency.value = 0.12; c.depth.gain.value = 0;
    origConnect.call(c.input, c.eq[0]);
    for (let i = 0; i < c.eq.length - 1; i++) origConnect.call(c.eq[i], c.eq[i + 1]);
    origConnect.call(c.eq[c.eq.length - 1], c.bass);
    origConnect.call(c.bass, c.dry);
    origConnect.call(c.conv, c.wet);
    origConnect.call(c.dry, c.pan);
    origConnect.call(c.wet, c.pan);
    origConnect.call(c.lfo, c.depth);
    origConnect.call(c.depth, c.pan.pan);
    c.lfo.start();
    origConnect.call(c.pan, c.master);
    origConnect.call(c.master, ctx.destination);
    chains.set(ctx, c);
    tune(c);
    return c;
  }

  function tune(c) {
    const t = c.ctx.currentTime;
    // Only feed the (CPU-heavy) convolver while reverb is actually on.
    if (state.reverb > 0 && !c.reverbLinked) { origConnect.call(c.bass, c.conv); c.reverbLinked = true; }
    if (state.reverb === 0 && c.reverbLinked) { try { origDisconnect.call(c.bass, c.conv); } catch (_) {} c.reverbLinked = false; }
    c.bass.gain.setTargetAtTime(state.bass, t, 0.05);
    c.wet.gain.setTargetAtTime(state.reverb * 0.9, t, 0.05);
    c.dry.gain.setTargetAtTime(1 - state.reverb * 0.35, t, 0.05);
    c.depth.gain.setTargetAtTime(state.spatial ? 0.9 : 0, t, 0.1);
    c.master.gain.setTargetAtTime(state.boost, t, 0.05);
    c.eq.forEach((b, i) => b.gain.setTargetAtTime(Number(state.eq[i]) || 0, t, 0.05));
  }

  const isDest = (n) => n instanceof AudioDestinationNode;

  // Anything the site sends to the speakers goes through our chain instead.
  AudioNode.prototype.connect = function (dest, ...rest) {
    if (isDest(dest)) {
      const c = chainFor(dest.context);
      if (c && this !== c.master) { origConnect.call(this, c.input, ...rest); return dest; }
    }
    return origConnect.call(this, dest, ...rest);
  };
  AudioNode.prototype.disconnect = function (dest, ...rest) {
    if (isDest(dest)) {
      const c = chains.get(dest.context);
      if (c && this !== c.master) return origDisconnect.call(this, c.input, ...rest);
    }
    return origDisconnect.call(this, ...(dest === undefined ? [] : [dest, ...rest]));
  };
  // createMediaElementSource lives on AudioContext.prototype in Chromium (and may also
  // exist on BaseAudioContext), so hook every copy we can find.
  [window.BaseAudioContext, window.AudioContext, window.webkitAudioContext].forEach((C) => {
    if (!C || !Object.prototype.hasOwnProperty.call(C.prototype, "createMediaElementSource")) return;
    const orig = C.prototype.createMediaElementSource;
    C.prototype.createMediaElementSource = function (el) {
      const node = orig.call(this, el);
      captured.add(el);
      return node;
    };
  });

  const anyFx = () => state.bass > 0 || state.reverb > 0 || state.spatial || state.boost !== 1 || state.eq.some((g) => g !== 0);

  // Fallback for audio the site doesn't route through Web Audio itself.
  function ensureRouted(el) {
    if (captured.has(el) || !anyFx()) return;
    try {
      ownCtx = ownCtx || new AudioContext();
      const src = ownCtx.createMediaElementSource(el); // marks it captured via our hook
      src.connect(ownCtx.destination);                 // -> redirected into our chain
      if (ownCtx.state === "suspended") ownCtx.resume();
    } catch (_) { captured.add(el); }
  }

  function updateFx() {
    chains.forEach(tune);
    // Give the site a moment to wire up its own graph before we fall back.
    setTimeout(() => tracked.forEach((el) => !el.paused && ensureRouted(el)), 600);
    chains.forEach((c) => { if (c.ctx.state === "suspended" && [...tracked].some((el) => !el.paused)) c.ctx.resume(); });
  }

  // ================= Speed / pitch =================
  function apply(el) {
    try {
      el.preservesPitch = state.preservePitch;
      el.webkitPreservesPitch = state.preservePitch;
      rateDesc.set.call(el, state.speed);
    } catch (_) {}
  }

  function track(el) {
    if (!tracked.has(el)) {
      tracked.add(el);
      el.addEventListener("emptied", () => apply(el));
      el.addEventListener("loadedmetadata", () => apply(el));
      el.addEventListener("playing", () => setTimeout(() => ensureRouted(el), 600));
      el.addEventListener("ended", () => { kdStop(); window.postMessage({ __scfx: "ended" }, "*"); });
      el.addEventListener("playing", () => setTimeout(kdMaybeStart, 1500));
      el.addEventListener("pause", kdStop);
    }
    apply(el);
  }

  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    track(this);
    return origPlay.apply(this, args);
  };

  // Stop the site from quietly resetting the rate back to 1x.
  Object.defineProperty(HTMLMediaElement.prototype, "playbackRate", {
    configurable: true,
    enumerable: rateDesc.enumerable,
    get() { return rateDesc.get.call(this); },
    set(v) { tracked.has(this) ? rateDesc.set.call(this, state.speed) : rateDesc.set.call(this, v); }
  });

  const playing = () => [...tracked].find((el) => !el.paused) || [...tracked].pop();

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data) return;
    const d = e.data;
    if (d.__scfx === "settings") {
      Object.assign(state, {
        speed: Number(d.speed) || 1, preservePitch: !!d.preservePitch,
        bass: Number(d.bass) || 0, reverb: Number(d.reverb) || 0,
        spatial: !!d.spatial, boost: Number(d.boost) || 1,
        eq: Array.isArray(d.eq) && d.eq.length === 7 ? d.eq.map((g) => Math.max(-12, Math.min(12, Number(g) || 0))) : [0, 0, 0, 0, 0, 0, 0]
      });
      tracked.forEach(apply);
      updateFx();
    } else if (d.__scfx === "seek") {
      const el = playing();
      if (el) el.currentTime = Math.max(0, Math.min((el.duration || Infinity) - 0.5, el.currentTime + d.by));
    } else if (d.__scfx === "pause") {
      const btn = document.querySelector(".playControls__play.playing");
      if (btn) btn.click(); else tracked.forEach((el) => el.pause());
    }
  });

  // The account switcher needs SoundCloud's public web client id to ask "who am I?".
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || e.data.__scfx !== "clientid") return;
    let id = null;
    try {
      const h = (window.__sc_hydration || []).find((x) => x && x.hydratable === "apiClient");
      id = h && h.data && h.data.id ? String(h.data.id) : null;
    } catch (_) {}
    window.postMessage({ __scfx: "clientid-reply", id }, "*");
  });

  // ================= Key, BPM & tuning (Hz) detection =================
  // Listens to the track that's already playing (no downloading), only at 1x speed,
  // and stops as soon as it has an answer. Cheap: two small analysers, read ~50x/sec.
  const KD_SECONDS = 20;              // how long it listens before answering
  const KD = {
    timer: null, path: null, done: false, sentPct: -1,
    fine: new Float64Array(120),      // 10-cent pitch bins, for tuning + key
    frames: 0, seg: [], bestSeg: [], prevFlux: null, lastT: 0, heard: 0, tick: 0,
    fluxBuf: null, specBuf: null
  };
  const KEY_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const CAMELOT_MAJ = ["8B", "3B", "10B", "5B", "12B", "7B", "2B", "9B", "4B", "11B", "6B", "1B"];
  const CAMELOT_MIN = ["5A", "12A", "7A", "2A", "9A", "4A", "11A", "6A", "1A", "8A", "3A", "10A"];

  function kdAnalysers() {
    const c = [...chains.values()][0];
    if (!c) return null;
    if (!c.kdFlux) {
      c.kdFlux = c.ctx.createAnalyser(); c.kdFlux.fftSize = 1024; c.kdFlux.smoothingTimeConstant = 0;
      c.kdSpec = c.ctx.createAnalyser(); c.kdSpec.fftSize = 8192; c.kdSpec.smoothingTimeConstant = 0;
      origConnect.call(c.input, c.kdFlux); origConnect.call(c.input, c.kdSpec);
    }
    return c;
  }
  const nowPlayingPath = () => {
    const a = document.querySelector(".playbackSoundBadge__titleLink");
    return a ? (a.getAttribute("href") || "").split("?")[0] : null;
  };
  function kdReset(path) {
    Object.assign(KD, { path, done: false, sentPct: -1, frames: 0, seg: [], bestSeg: [], prevFlux: null, lastT: 0, heard: 0, tick: 0 });
    KD.fine.fill(0);
  }

  function kdStep() {
    const el = [...tracked].find((e) => !e.paused);
    if (!el) return;
    const path = nowPlayingPath();
    if (!path) return;
    // works at any speed: results are corrected back to the original track afterwards
    if (path !== KD.path || KD.speed !== state.speed || KD.pp !== state.preservePitch) {
      kdReset(path); KD.speed = state.speed; KD.pp = state.preservePitch;
    }
    if (KD.done) return;
    const c = kdAnalysers(); if (!c) return;
    const t = c.ctx.currentTime;
    if (KD.lastT && t - KD.lastT > 0.3) {             // paused/seeked: start a new tempo segment
      if (KD.seg.length > KD.bestSeg.length) KD.bestSeg = KD.seg;
      KD.seg = []; KD.prevFlux = null;
    } else if (KD.lastT) KD.heard += t - KD.lastT;
    KD.lastT = t;

    // onset strength (spectral flux, low/mid bands) for BPM
    const fb = KD.fluxBuf || (KD.fluxBuf = new Uint8Array(c.kdFlux.frequencyBinCount));
    c.kdFlux.getByteFrequencyData(fb);
    const top = Math.min(fb.length, Math.round(6000 / (c.ctx.sampleRate / 1024)));
    let flux = 0;
    if (KD.prevFlux) for (let i = 1; i < top; i++) { const d = fb[i] - KD.prevFlux[i]; if (d > 0) flux += d; }
    KD.prevFlux = Uint8Array.from(fb.subarray(0, top));
    KD.seg.push([t, flux]);

    // pitch content every ~200 ms: peaks → 10-cent bins (tuning + key)
    if (++KD.tick % 10 === 0) {
      const sb = KD.specBuf || (KD.specBuf = new Float32Array(c.kdSpec.frequencyBinCount));
      c.kdSpec.getFloatFrequencyData(sb);
      const hz = c.ctx.sampleRate / 8192;
      const lo = Math.ceil(110 / hz), hi = Math.min(sb.length - 2, Math.floor(2500 / hz));
      let frameMax = -Infinity;
      for (let i = lo; i <= hi; i++) if (sb[i] > frameMax) frameMax = sb[i];
      if (frameMax > -70) {
        for (let i = lo; i <= hi; i++) {
          const v = sb[i];
          if (v < frameMax - 30 || v <= sb[i - 1] || v < sb[i + 1]) continue;   // local peaks only
          const a = sb[i - 1], b = sb[i + 1];                                  // parabolic refine
          const off = 0.5 * (a - b) / (a - 2 * v + b || 1);
          const f = (i + off) * hz;
          const cents = 1200 * Math.log2(f / 440);                              // relative to A440
          const bin = ((Math.round(cents / 10) % 120) + 120) % 120;
          KD.fine[bin] += Math.pow(10, (v - frameMax) / 20);                    // weight by loudness
        }
        KD.frames++;
      }
    }

    const pct = Math.min(100, Math.round(KD.heard / KD_SECONDS * 100));
    if (pct !== KD.sentPct && pct % 10 === 0) {
      KD.sentPct = pct;
      window.postMessage({ __scfx: "kd-progress", path: KD.path, pct }, "*");
    }
    if (KD.heard >= KD_SECONDS) {
      const r = kdResult();
      if (r) window.postMessage({ __scfx: "kd-result", path: KD.path, ...r }, "*");
      KD.done = true; kdStop();
    }
  }

  function kdResult() {
    // tuning: circular mean of where notes sit inside the semitone (relative to A440)
    let sx = 0, sy = 0;
    for (let b = 0; b < 120; b++) {
      const ang = ((b % 10) / 10) * 2 * Math.PI;
      sx += KD.fine[b] * Math.cos(ang); sy += KD.fine[b] * Math.sin(ang);
    }
    let offCents = (Math.atan2(sy, sx) / (2 * Math.PI)) * 100;               // -50..50
    if (offCents > 50) offCents -= 100;
    // sped up / slowed without keeping pitch shifts every note: undo that
    const shift = KD.pp ? 0 : 1200 * Math.log2(KD.speed || 1);               // cents
    let origOff = offCents - shift;                                         // original tuning offset
    origOff -= Math.round(origOff / 100) * 100;                              // back into -50..50
    const tuningHz = 440 * Math.pow(2, origOff / 1200);

    // chroma, re-centred on the detected tuning, then Krumhansl key profiles
    const chroma = new Array(12).fill(0);
    for (let b = 0; b < 120; b++) {
      const cents = b * 10 - shift - origOff;                                  // as in the original track
      const semis = Math.round(cents / 100);                                   // semitones from A
      const pc = (((semis + 9) % 12) + 12) % 12;                               // C = 0
      chroma[pc] += KD.fine[b];
    }
    const corr = (x, y) => {
      const mx = x.reduce((s, v) => s + v, 0) / 12, my = y.reduce((s, v) => s + v, 0) / 12;
      let n = 0, dx = 0, dy = 0;
      for (let i = 0; i < 12; i++) { n += (x[i] - mx) * (y[i] - my); dx += (x[i] - mx) ** 2; dy += (y[i] - my) ** 2; }
      return n / Math.sqrt(dx * dy || 1);
    };
    let best = { s: -2 };
    for (let k = 0; k < 12; k++) {
      const rot = (p) => p.map((_, i) => p[(i - k + 12) % 12]);
      const sMaj = corr(chroma, rot(MAJ)), sMin = corr(chroma, rot(MIN));
      if (sMaj > best.s) best = { s: sMaj, k, minor: false };
      if (sMin > best.s) best = { s: sMin, k, minor: true };
    }
    const key = KEY_NAMES[best.k] + (best.minor ? " min" : " maj");
    const camelot = (best.minor ? CAMELOT_MIN : CAMELOT_MAJ)[best.k];

    // tempo: autocorrelation of the onset envelope on the longest unbroken stretch
    const seg = KD.seg.length > KD.bestSeg.length ? KD.seg : KD.bestSeg;
    let bpm = null;
    if (seg.length > 200) {
      const rate = 100, t0 = seg[0][0], n = Math.floor((seg[seg.length - 1][0] - t0) * rate);
      const env = new Float32Array(n);
      for (let i = 0, j = 0; i < n; i++) {
        const tt = t0 + i / rate;
        while (j < seg.length - 2 && seg[j + 1][0] < tt) j++;
        const [ta, va] = seg[j], [tb, vb] = seg[j + 1];
        env[i] = tb > ta ? va + (vb - va) * (tt - ta) / (tb - ta) : va;
      }
      const w = 50, pre = new Float64Array(n + 1);                             // remove 1 s moving average
      for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + env[i];
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - w), b = Math.min(n, i + w);
        env[i] = Math.max(0, env[i] - (pre[b] - pre[a]) / (b - a));
      }
      const score = (lag) => {
        let s = 0;
        for (let i = 0; i + 2 * lag < n; i++) s += env[i] * (env[i + lag] + 0.5 * env[i + 2 * lag]);
        return s;
      };
      let bl = 0, bs = -1;
      const scores = {};
      for (let lag = 25; lag <= 110; lag++) { scores[lag] = score(lag); if (scores[lag] > bs) { bs = scores[lag]; bl = lag; } }
      const a = scores[bl - 1] || bs, b = scores[bl + 1] || bs;
      const lag = bl + 0.5 * (a - b) / (a - 2 * bs + b || 1);
      bpm = (60 * rate) / lag / (KD.speed || 1);                              // original tempo
      while (bpm < 75) bpm *= 2;
      while (bpm >= 165) bpm /= 2;
      bpm = Math.round(bpm);
    }
    return { key, camelot, bpm, tuningHz: Math.round(tuningHz * 10) / 10, confidence: Math.round(best.s * 100) / 100 };
  }

  function kdStart() {
    if (KD.timer) return;
    const p = nowPlayingPath();
    if (p && p === KD.path && KD.done) return;
    KD.timer = setInterval(kdStep, 20);
  }
  function kdStop() { clearInterval(KD.timer); KD.timer = null; KD.lastT = 0; }
  // The content script tells us which tracks already have an answer, so we skip those.
  const kdKnown = new Set();
  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data) return;
    if (e.data.__scfx === "kd-known") (e.data.paths || []).forEach((p) => kdKnown.add(p));
  });
  const kdMaybeStart = () => { const p = nowPlayingPath(); if (!p || !kdKnown.has(p)) kdStart(); };


  // ================= Likes: whole-library shuffle / sort =================
  // Runs inside the SoundCloud page so the requests go out exactly like the site's own
  // (same sign-in cookies), instead of from the extension, which SoundCloud can refuse.
  const LIKES_MAX = 500;                      // SoundCloud's limit for one playlist
  const scClientId = () => {
    try { const h = (window.__sc_hydration || []).find((x) => x && x.hydratable === "apiClient"); return h && h.data && h.data.id; }
    catch (_) { return null; }
  };
  const cookieToken = () => { const m = document.cookie.match(/(?:^|;\s*)oauth_token=([^;]+)/); return m ? decodeURIComponent(m[1]) : null; };

  async function scApi(method, path, body, token) {
    const API = "https://api-v2.soundcloud.com";
    let url = path.startsWith("http") ? path : API + path;
    const cid = scClientId();
    if (cid && !/[?&]client_id=/.test(url)) url += (url.includes("?") ? "&" : "?") + "client_id=" + encodeURIComponent(cid);
    const headers = { Accept: "application/json, text/javascript, */*; q=0.1" };
    const tok = token || cookieToken();
    if (tok) headers.Authorization = "OAuth " + tok;
    if (body) headers["Content-Type"] = "application/json";
    const r = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined, credentials: "include" });
    if (!r.ok) { const e = new Error(method + " " + path.split("?")[0].replace(/\d{3,}/g, "#") + " → " + r.status); e.status = r.status; throw e; }
    return r.status === 204 ? null : r.json();
  }

  function orderLikes(list, sort) {
    const a = list.slice();
    const by = (f, dir = -1) => a.sort((x, y) => (f(x) < f(y) ? -dir : f(x) > f(y) ? dir : 0));
    switch (sort) {
      case "liked-new": return by((t) => t.likedAt);
      case "liked-old": return by((t) => t.likedAt, 1);
      case "most-liked": return by((t) => t.likes);
      case "most-played": return by((t) => t.plays);
      case "least-played": return by((t) => t.plays, 1);
      case "newest": return by((t) => t.created);
      case "oldest": return by((t) => t.created, 1);
      case "title": return by((t) => t.title, 1);
      case "artist": return by((t) => t.artist + "\u0000" + t.title, 1);
      case "least-liked": return by((t) => t.likes, 1);
      case "shortest": return by((t) => t.dur, 1);
      case "longest": return by((t) => t.dur);
      case "spread": {                          // shuffle, but keep each artist's tracks far apart
        const groups = new Map(), at = new Map();
        for (const t of orderLikes(list, "shuffle")) { if (!groups.has(t.uid)) groups.set(t.uid, []); groups.get(t.uid).push(t); }
        for (const g of groups.values()) { const from = Math.random() / g.length; g.forEach((t, i) => at.set(t, from + (i + Math.random() * 0.2) / g.length)); }
        return by((t) => at.get(t), 1);
      }
      default: {                                // true shuffle (Fisher–Yates, crypto-random)
        const r = new Uint32Array(a.length); crypto.getRandomValues(r);
        for (let i = a.length - 1; i > 0; i--) { const j = r[i] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
      }
    }
  }
  const SORT_LABEL = {
    shuffle: "shuffled", "liked-new": "recently liked first", "liked-old": "first liked first", "most-liked": "most liked first",
    "most-played": "most played first", "least-played": "least played first", newest: "newest uploads first",
    oldest: "oldest uploads first", title: "title A–Z", artist: "artist A–Z", "least-liked": "least liked first",
    shortest: "shortest first", longest: "longest first", spread: "shuffled with artists spread out"
  };

  let likesCache = null;                      // the customizer reads once, then plays from that
  async function readLikes(d, reuse) {
    const tok = d.token || null;
    if (reuse && likesCache && likesCache.owner === d.owner && Date.now() - likesCache.at < 600000) return likesCache;
    const me = await scApi("GET", "/me", null, tok);
    let uid = me.id;
    if (d.owner && d.owner !== "you") {
      const u = await scApi("GET", "/resolve?url=" + encodeURIComponent("https://soundcloud.com/" + d.owner), null, tok);
      uid = u.id;
    }
    const likes = [];
    let next = `/users/${uid}/track_likes?limit=200&linked_partitioning=1`;
    for (let page = 0; next && page < 60; page++) {
      const j = await scApi("GET", next, null, tok);
      for (const it of j.collection || []) {
        const t = it.track;
        if (!t || !t.id || t.policy === "BLOCK" || t.streamable === false) continue;
        likes.push({
          id: t.id, likedAt: Date.parse(it.created_at) || 0, created: Date.parse(t.created_at) || 0,
          likes: t.likes_count || 0, plays: t.playback_count || 0,
          title: (t.title || "").toLowerCase(), artist: ((t.user && t.user.username) || "").toLowerCase(),
          uid: (t.user && t.user.id) || 0, by: (t.user && t.user.username) || "Unknown",
          dur: t.full_duration || t.duration || 0, genre: (t.genre || "").trim()
        });
      }
      next = j.next_href || null;
      window.postMessage({ __scfx: "likes-progress", reqId: d.reqId, count: likes.length }, "*");
    }
    return (likesCache = { owner: d.owner, at: Date.now(), me, likes });
  }

  async function likesPlaylist(d) {
    const tok = d.token || null, mix = d.mix || null;
    const { me, likes: all } = await readLikes(d, !!mix);
    const only = mix && new Set(mix.only);
    const likes = only ? all.filter((t) => only.has(t.id)) : all;
    if (!likes.length) return { ok: false, error: "empty" };
    const ids = orderLikes(likes, d.sort).slice(0, Math.min(LIKES_MAX, (mix && mix.max) || LIKES_MAX)).map((t) => t.id);
    // Shuffle and "play in order" each get their OWN playlist, so they never mess with each other. So does the customizer.
    const title = mix ? "BetterCloud · Likes mix" : d.sort === "shuffle" ? "BetterCloud · Shuffled likes" : "BetterCloud · Sorted likes";
    const description = `Your likes${mix && mix.note ? " (" + mix.note + ")" : ""}, ${SORT_LABEL[d.sort] || "shuffled"}. BetterCloud refills this one playlist each time.`;
    let pl = null;
    const slot = String(me.id) + ":" + (mix ? "mix" : d.sort === "shuffle" ? "shuffle" : "sorted");
    const savedId = (d.saved || {})[slot];
    if (savedId) {
      try { pl = await scApi("PUT", `/playlists/${savedId}`, { playlist: { title, description, sharing: "private", tracks: ids } }, tok); }
      catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }
    }
    if (!pl) pl = await scApi("POST", "/playlists", { playlist: { title, description, sharing: "private", tracks: ids, _resource_type: "playlist" } }, tok);
    return { ok: true, total: likes.length, used: ids.length, slot, id: String(pl.id), url: pl.permalink_url };
  }

  window.addEventListener("message", (e) => {
    if (e.source !== window || !e.data || (e.data.__scfx !== "likes-play" && e.data.__scfx !== "likes-load")) return;
    const d = e.data;
    const load = async () => ({ ok: true, likes: (await readLikes(d, true)).likes.map(({ id, uid, by, dur, genre, likedAt }) => ({ id, uid, by, dur, genre, likedAt })) });
    (d.__scfx === "likes-load" ? load() : likesPlaylist(d)).then(
      (r) => window.postMessage({ __scfx: "likes-play-reply", reqId: d.reqId, ...r }, "*"),
      (err) => window.postMessage({ __scfx: "likes-play-reply", reqId: d.reqId, ok: false, status: err.status || 0, error: String(err.message || err) }, "*")
    );
  });

  window.__bcChains = () => chains.values(); // for testing in DevTools
  // Lets you check from DevTools: __scfxDebug()
  window.__scfxDebug = () => ({
    state: { ...state },
    contexts: [...chains.values()].map((c) => ({ state: c.ctx.state, bassDb: c.bass.gain.value, wet: c.wet.gain.value })),
    elements: [...tracked].map((el) => ({ paused: el.paused, captured: captured.has(el), rate: el.playbackRate })),
    keyDetect: { path: KD.path, heardSec: Math.round(KD.heard), done: KD.done, running: !!KD.timer }
  });
})();

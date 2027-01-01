// Offline exporter: decode a local audio file, apply speed/pitch, encode WAV.
const $ = (id) => document.getElementById(id);
const speedEl = $("speed"), keepEl = $("keep"), valEl = $("val"), semisEl = $("semis");
const filesEl = $("files"), runBtn = $("run"), prevBtn = $("preview"), player = $("player");
let files = [];

function settings() { return { speed: Number(speedEl.value), keep: keepEl.checked }; }
function render() {
  const { speed, keep } = settings();
  valEl.textContent = speed.toFixed(2) + "x";
  const st = 12 * Math.log2(speed);
  semisEl.textContent = keep ? "Pitch stays the same; only tempo changes."
    : `Pitch moves with speed: ${st >= 0 ? "+" : ""}${st.toFixed(1)} semitones.`;
  semisEl.textContent += " " + fxText();
  runBtn.disabled = prevBtn.disabled = files.length === 0;
}

// Start from whatever is set in the popup / on-page panel.
// Effects (bass, reverb, 8D, volume) come from the SoundCloud panel settings.
let fxs = { bass: 0, reverb: 0, spatial: false, boost: 1, eq: [0, 0, 0, 0, 0, 0, 0] };
const EQ_FREQS = [60, 150, 400, 1000, 2400, 6000, 15000];
const eqOf = (v) => Array.isArray(v) && v.length === 7 ? v.map((g) => Number(g) || 0) : [0, 0, 0, 0, 0, 0, 0];
function fxText() {
  const p = [];
  if (fxs.bass) p.push(`bass +${fxs.bass} dB`);
  if (fxs.reverb) p.push(`reverb ${Math.round(fxs.reverb * 100)}%`);
  if (fxs.spatial) p.push("8D");
  if (fxs.boost !== 1) p.push(`volume ${Math.round(fxs.boost * 100)}%`);
  if ((fxs.eq || []).some((g) => g !== 0)) p.push("EQ");
  return p.length ? "Effects from your panel: " + p.join(", ") + "." : "No extra effects on (set them in the SoundCloud panel).";
}
chrome.storage.local.get("scfx", (r) => {
  if (r.scfx) {
    speedEl.value = r.scfx.speed; keepEl.checked = !!r.scfx.preservePitch;
    fxs = { bass: +r.scfx.bass || 0, reverb: +r.scfx.reverb || 0, spatial: !!r.scfx.spatial, boost: +r.scfx.boost || 1, eq: eqOf(r.scfx.eq) };
  }
  render();
});
chrome.storage.onChanged.addListener((c) => {
  if (c.scfx && c.scfx.newValue) {
    const v = c.scfx.newValue;
    fxs = { bass: +v.bass || 0, reverb: +v.reverb || 0, spatial: !!v.spatial, boost: +v.boost || 1, eq: eqOf(v.eq) };
    render();
  }
});
speedEl.oninput = render; keepEl.onchange = render;
document.querySelectorAll(".presets button").forEach((b) => b.onclick = () => { speedEl.value = b.dataset.s; render(); });

// ---- file picking ----
const drop = $("drop"), picker = $("picker");
drop.onclick = () => picker.click();
picker.onchange = () => addFiles(picker.files);
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles(e.dataTransfer.files); };

function addFiles(list) {
  for (const f of list) {
    if (!f.type.startsWith("audio/") && !/\.(mp3|wav|flac|ogg|m4a|aac|opus)$/i.test(f.name)) continue;
    const row = document.createElement("div");
    row.className = "file";
    row.innerHTML = `<span></span><span class="st">ready</span>`;
    row.firstChild.textContent = f.name;
    filesEl.appendChild(row);
    files.push({ file: f, st: row.lastChild });
  }
  render();
}

// ---- DSP ----
async function decode(file) {
  const ctx = new AudioContext();
  try { return await ctx.decodeAudioData(await file.arrayBuffer()); } finally { ctx.close(); }
}

// Speed + pitch together (classic "sped up" / nightcore): resample via playbackRate.
async function resample(buf, speed) {
  const len = Math.ceil(buf.length / speed);
  const off = new OfflineAudioContext(buf.numberOfChannels, len, buf.sampleRate);
  const src = off.createBufferSource();
  src.buffer = buf; src.playbackRate.value = speed;
  src.connect(off.destination); src.start();
  return off.startRendering();
}

// Speed only, pitch kept: WSOLA time-stretch.
function timeStretch(buf, speed) {
  const ch = buf.numberOfChannels, sr = buf.sampleRate;
  const frame = Math.round(sr * 0.05) & ~1;          // 50 ms frames
  const hop = frame / 2;                             // 50% overlap on output
  const seek = Math.round(sr * 0.012);               // ±12 ms search
  const win = new Float32Array(frame);
  for (let i = 0; i < frame; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frame);

  const inLen = buf.length, outLen = Math.ceil(inLen / speed) + frame;
  const ins = [], outs = [];
  for (let c = 0; c < ch; c++) { ins.push(buf.getChannelData(c)); outs.push(new Float32Array(outLen)); }
  const norm = new Float32Array(outLen);
  // mono mix used for alignment search
  const mono = new Float32Array(inLen);
  for (let c = 0; c < ch; c++) for (let i = 0; i < inLen; i++) mono[i] += ins[c][i] / ch;

  let prevIn = 0;
  for (let outPos = 0, k = 0; outPos + frame < outLen; outPos += hop, k++) {
    const target = Math.round(k * hop * speed);
    if (target + frame + seek >= inLen) break;
    let best = target;
    if (k > 0) {
      // natural continuation of the previous frame is prevIn + hop
      const ref = prevIn + hop;
      let bestScore = -Infinity;
      for (let d = -seek; d <= seek; d += 2) {
        const cand = target + d;
        if (cand < 0) continue;
        let score = 0;
        for (let i = 0; i < hop; i += 4) score += mono[ref + i] * mono[cand + i];
        if (score > bestScore) { bestScore = score; best = cand; }
      }
    }
    for (let c = 0; c < ch; c++) {
      const src = ins[c], dst = outs[c];
      for (let i = 0; i < frame; i++) dst[outPos + i] += src[best + i] * win[i];
    }
    for (let i = 0; i < frame; i++) norm[outPos + i] += win[i];
    prevIn = best;
  }
  const finalLen = Math.ceil(inLen / speed);
  const out = new AudioBuffer({ numberOfChannels: ch, length: finalLen, sampleRate: sr });
  for (let c = 0; c < ch; c++) {
    const d = outs[c];
    for (let i = 0; i < finalLen; i++) d[i] = norm[i] > 1e-3 ? d[i] / norm[i] : 0;
    out.copyToChannel(d.subarray(0, finalLen), c);
  }
  return out;
}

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

// Same effect chain as the live player: bass -> reverb -> 8D pan -> volume.
async function applyFx(buf, f) {
  const eqOn = (f.eq || []).some((g) => g !== 0);
  if (!f.bass && !f.reverb && !f.spatial && f.boost === 1 && !eqOn) return buf;
  const tail = f.reverb ? Math.floor(buf.sampleRate * 2.6) : 0;
  const off = new OfflineAudioContext(2, buf.length + tail, buf.sampleRate);
  const src = off.createBufferSource(); src.buffer = buf;
  const bass = off.createBiquadFilter(); bass.type = "lowshelf"; bass.frequency.value = 110; bass.gain.value = f.bass;
  const dry = off.createGain(); dry.gain.value = 1 - f.reverb * 0.35;
  const wet = off.createGain(); wet.gain.value = f.reverb * 0.9;
  const conv = off.createConvolver(); conv.buffer = impulse(off);
  const pan = off.createStereoPanner();
  const master = off.createGain(); master.gain.value = f.boost;
  // same 7-band EQ as the live player, before the bass boost
  const eq = EQ_FREQS.map((fr, i) => {
    const b = off.createBiquadFilter();
    b.type = i === 0 ? "lowshelf" : i === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
    b.frequency.value = i === 0 ? 140 : i === EQ_FREQS.length - 1 ? 8000 : fr; b.Q.value = 1.0; b.gain.value = (f.eq || [])[i] || 0;
    return b;
  });
  src.connect(eq[0]); for (let i = 0; i < eq.length - 1; i++) eq[i].connect(eq[i + 1]); eq[eq.length - 1].connect(bass);
  bass.connect(dry); bass.connect(conv); conv.connect(wet);
  dry.connect(pan); wet.connect(pan); pan.connect(master); master.connect(off.destination);
  if (f.spatial) {
    const lfo = off.createOscillator(); lfo.frequency.value = 0.12;
    const depth = off.createGain(); depth.gain.value = 0.9;
    lfo.connect(depth); depth.connect(pan.pan); lfo.start();
  }
  src.start();
  return off.startRendering();
}

async function process(buf, { speed, keep }) {
  const sped = speed === 1 ? buf : keep ? timeStretch(buf, speed) : await resample(buf, speed);
  return applyFx(sped, fxs);
}

function toWav(buf) {
  const ch = buf.numberOfChannels, sr = buf.sampleRate, n = buf.length;
  const dataLen = n * ch * 2, ab = new ArrayBuffer(44 + dataLen), v = new DataView(ab);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + dataLen, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, dataLen, true);
  const chans = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    const s = Math.max(-1, Math.min(1, chans[c][i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2;
  }
  return new Blob([ab], { type: "audio/wav" });
}

function tag({ speed, keep }) {
  const p = [];
  if (speed !== 1) p.push(`${speed.toFixed(2)}x${keep ? "" : " pitched"}`);
  if (fxs.bass) p.push("bass");
  if (fxs.reverb) p.push("reverb");
  if (fxs.spatial) p.push("8D");
  if ((fxs.eq || []).some((g) => g !== 0)) p.push("EQ");
  return p.length ? ` (${p.join(", ")})` : "";
}

function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// ---- actions ----
prevBtn.onclick = async () => {
  prevBtn.disabled = true; prevBtn.textContent = "Rendering preview…";
  try {
    const full = await decode(files[0].file);
    const secs = Math.min(full.length, full.sampleRate * 20 * Math.max(1, settings().speed));
    const clip = new AudioBuffer({ numberOfChannels: full.numberOfChannels, length: secs, sampleRate: full.sampleRate });
    for (let c = 0; c < full.numberOfChannels; c++) clip.copyToChannel(full.getChannelData(c).subarray(0, secs), c);
    const out = await process(clip, settings());
    if (player.src) URL.revokeObjectURL(player.src);
    player.src = URL.createObjectURL(toWav(out)); player.hidden = false; player.play();
  } catch (e) { alert("Couldn't decode that file: " + e.message); }
  prevBtn.textContent = "Preview first file (20 s)"; prevBtn.disabled = false;
};

runBtn.onclick = async () => {
  runBtn.disabled = true;
  const s = settings();
  for (const f of files) {
    f.st.className = "st"; f.st.textContent = "processing…";
    try {
      const out = await process(await decode(f.file), s);
      const base = f.file.name.replace(/\.[^.]+$/, "");
      save(toWav(out), `${base}${tag(s)}.wav`);
      f.st.className = "st ok"; f.st.textContent = "saved";
    } catch (e) { f.st.className = "st err"; f.st.textContent = "failed"; console.error(e); }
  }
  runBtn.disabled = false;
};

// ---- Queue mode: artist-approved SoundCloud downloads with speed & effects ----
// Opened by the Download button (exporter.html?queue=1). Only tracks whose artist
// allows downloads are ever queued; each file comes from SoundCloud's official link.
const cleanName = (s) => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "SoundCloud";
const ask = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, (r) => res(r || {})));

function saveTo(blob, name, folder) {
  const url = URL.createObjectURL(blob);
  const filename = (folder ? cleanName(folder) + "/" : "") + name;
  chrome.downloads.download({ url, filename, conflictAction: "uniquify" }, () => {
    if (chrome.runtime.lastError) save(blob, name); // fall back to a plain browser download
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
}

async function runQueue() {
  const { bcQueue: q } = await chrome.storage.local.get("bcQueue");
  if (!q || !q.tracks || !q.tracks.length || Date.now() - (q.at || 0) > 10 * 60 * 1000) return;
  await chrome.storage.local.remove("bcQueue");

  document.querySelector(".sub").textContent = q.folder
    ? `Downloading “${q.folder}” with your speed & effects. Keep this tab open until every track says saved.`
    : "Downloading with your speed & effects. Keep this tab open until it says saved.";
  const rows = q.tracks.map((t) => {
    const row = document.createElement("div");
    row.className = "file";
    row.innerHTML = `<span></span><span class="st">waiting</span>`;
    row.firstChild.textContent = `${t.artist ? t.artist + " - " : ""}${t.title}`;
    filesEl.appendChild(row);
    return { t, st: row.lastChild };
  });
  runBtn.disabled = prevBtn.disabled = true;
  await new Promise((r) => setTimeout(r, 300)); // let saved settings load

  const s = settings();
  for (const { t, st } of rows) {
    st.className = "st"; st.textContent = "getting file…";
    const link = await ask({ type: "bc:dlurl", id: t.id, clientId: q.clientId });
    if (!link.ok) {
      st.className = "st err";
      st.textContent = link.error === "signin" ? "sign in to SoundCloud first" : "not available";
      continue;
    }
    const base = cleanName(`${t.artist ? t.artist + " - " : ""}${t.title}`);
    let data;
    try {
      const r = await fetch(link.url);
      if (!r.ok) throw new Error(r.status);
      data = await r.arrayBuffer();
    } catch (e) {
      // Couldn't read the file to process it — save the original instead.
      chrome.downloads.download({ url: link.url, conflictAction: "uniquify" });
      st.className = "st"; st.textContent = "saved original (couldn't apply effects)";
      continue;
    }
    try {
      st.textContent = "applying speed & effects…";
      const ctx = new AudioContext();
      let buf;
      try { buf = await ctx.decodeAudioData(data); } finally { ctx.close(); }
      const out = await process(buf, s);
      saveTo(toWav(out), `${base}${tag(s)}.wav`, q.folder);
      st.className = "st ok"; st.textContent = "saved";
    } catch (e) {
      console.error(e);
      st.className = "st err"; st.textContent = "couldn't decode this file";
    }
  }
  runBtn.disabled = files.length === 0; prevBtn.disabled = files.length === 0;
}
if (new URLSearchParams(location.search).get("queue")) runQueue();

const DEFAULTS = { speed: 1, preservePitch: false, bass: 0, reverb: 0, spatial: false, boost: 1, collapsed: false, lite: true };
const speed = document.getElementById("speed");
const keep = document.getElementById("keep");
const val = document.getElementById("val");
let s = { ...DEFAULTS };

function render() { speed.value = s.speed; keep.checked = s.preservePitch; val.textContent = s.speed.toFixed(2) + "x"; }
function save() { render(); chrome.storage.local.set({ scfx: s }); }

chrome.storage.local.get("scfx", (r) => { s = { ...DEFAULTS, ...(r.scfx || {}) }; render(); });
speed.addEventListener("input", () => { s.speed = Number(speed.value); save(); });
keep.addEventListener("change", () => { s.preservePitch = keep.checked; save(); });
document.getElementById("reset").onclick = () => { s.speed = 1; save(); };
document.getElementById("export").onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL("exporter.html") });

// Only load my likes: mode.js does the work and refreshes open SoundCloud tabs.
const only = document.getElementById("only"), rest = document.getElementById("rest");
const showOnly = (v) => { only.checked = v; rest.hidden = v; };
chrome.storage.local.get("bcLikesOnly", (r) => showOnly(!!r.bcLikesOnly));
only.addEventListener("change", () => { showOnly(only.checked); chrome.storage.local.set({ bcLikesOnly: only.checked }); });
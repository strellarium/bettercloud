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
// The menu stays the same either way; what doesn't work meanwhile is greyed out. The exporter is its own page, so it always works.
const only = document.getElementById("only"), about = document.getElementById("about");
const showOnly = (v) => {
  only.checked = v;
  for (const el of document.querySelectorAll(".sound")) el.classList.toggle("dim", v);
  for (const el of [speed, keep, document.getElementById("reset")]) el.disabled = v;
  about.textContent = v ? "Speed, themes and the rest are off. Untick this to get them back." : "Loads all your likes and turns off the rest of BetterCloud.";
};
chrome.storage.local.get("bcLikesOnly", (r) => showOnly(!!r.bcLikesOnly));
only.addEventListener("change", () => { showOnly(only.checked); chrome.storage.local.set({ bcLikesOnly: only.checked }); });
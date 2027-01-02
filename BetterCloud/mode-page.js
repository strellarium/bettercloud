// Page world half of mode.js: tells the scripts here whether "Only load my likes" is on.
// A separate file because Chromium loads one file only once per moment, even into two worlds.
try { globalThis.__bcLikesOnly = localStorage.getItem("bcLikesOnly") === "1"; } catch (_) {}

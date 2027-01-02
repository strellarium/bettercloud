// Toolbar popup and exporter: use the colour picked on SoundCloud (hue.js).
chrome.storage.local.get("bcHue", ({ bcHue }) => {
  const v = bcHue && bcHue.vars; if (!v) return;
  for (const [to, from] of [["--acc", "--bc-acc"], ["--acc2", "--bc-acc2"], ["--acc-top", "--bc-acc-top"], ["--acc-ink", "--bc-ink"]]) document.documentElement.style.setProperty(to, v[from]);
});

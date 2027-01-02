// BetterCloud (page world, document_start): no more empty pages.
// Before SoundCloud draws a page it waits for its subscription prices, the artist's tip jar and their shop. If one
// of those stalls you get the header, the player and a blank middle for 10 seconds each. Here they get 2.5 seconds
// while the page is still empty; SoundCloud then draws without them, like it does after its own 10.
// Backup: a page that is empty after 15 seconds is reloaded once. If music is playing, or the reload didn't help, it asks.
(() => {
  const EXTRAS = 2500;
  const KEY = "bcUnstuck", GIVE_UP = 15000;         // ms of nothing before reloading (SoundCloud's own limit is 10000 per request)
  const KEEP = 120000;                              // don't reload the same page by itself twice within this
  const bare = (c) => !c.querySelector("img, canvas, iframe, form, .loading") && !c.textContent.trim();
  // Your own tracks, Upload, Artist Studio and some others come in a frame laid over the page, with #content left empty on
  // purpose. Those used to count as stuck, so a page that was fine got reloaded after 15 seconds (fixed in 1.19.1).
  const frame = () => document.querySelector("body > iframe.webiIframe:not(.sc-hidden)");
  const empty = () => {
    const c = document.getElementById("content");
    return !!c && bare(c) && !frame();
  };
  const frameEmpty = (f) => { try { const b = f.contentDocument.body; return !b || (bare(b) && !b.querySelector("svg, video, [role=progressbar]")); } catch (_) { return false; } };

  const PRICES = /\/payments\/quotations\//, SHOP = /^\s*\{"query":"query (TippingConfig|UserShopVisibility|UserPaidDownloadsVisibility)\b/;
  const buying = () => /^\/(checkout|go|pro|plans|upgrade)\b/.test(location.pathname);
  const { open, send } = XMLHttpRequest.prototype;
  const urls = new WeakMap();
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    urls.set(this, String(url));
    return open.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (body) {
    const url = urls.get(this) || "";
    const extra = PRICES.test(url) ? !buying() : /\/graphql\b/.test(url) && typeof body === "string" && SHOP.test(body);
    if (extra && empty()) setTimeout(() => { if (this.readyState < 4 && empty()) this.abort(); }, EXTRAS);
    return send.apply(this, arguments);
  };
  const playing = () => !!document.querySelector(".playControls__play.playing");
  const typing = () => { const a = document.activeElement; return !!(a && a.matches("input, textarea") && a.value); };
  const triedAlready = () => {
    try { const t = JSON.parse(sessionStorage.getItem(KEY)); return !!t && t.path === location.pathname && Date.now() - t.at < KEEP; } catch (_) { return false; }
  };
  function again() {
    try { sessionStorage.setItem(KEY, JSON.stringify({ path: location.pathname, at: Date.now() })); } catch (_) { return ask(); }   // can't remember it: never risk a loop
    location.reload();
  }

  let note = null;
  function ask() {
    if (note) return;
    note = document.createElement("div");
    note.id = "bc-stuck";
    note.setAttribute("role", "status");
    note.innerHTML = '<span>SoundCloud didn\'t load this page.</span><button type="button">Reload</button>';
    note.querySelector("button").addEventListener("click", again);
    document.body.append(note);
  }
  const unask = () => { if (note) { note.remove(); note = null; } };

  let path = location.pathname, since = 0, done = false, seen = 0;
  setInterval(() => {
    if (location.pathname !== path) { path = location.pathname; since = performance.now(); done = false; seen = 0; unask(); }
    if (done || document.hidden) return;
    const f = frame();
    if (f && frameEmpty(f)) {                       // a heavy page of its own: give it 30 seconds, then only ask
      if (!note && performance.now() - since > GIVE_UP * 2 && navigator.onLine) ask();
      return;
    }
    if (!empty()) { done = true; unask(); return; }
    if (note) return;                               // asked already: it's up to them now
    if (++seen < 3 || performance.now() - since < GIVE_UP || !navigator.onLine) return;   // a tab you just opened gets a moment first
    if (playing() || typing() || triedAlready()) ask(); else again();
  }, 1000);
})();
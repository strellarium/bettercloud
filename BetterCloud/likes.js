// "Customize" on a Likes page: pick artists, genre, length and more, choose an order, press play.
// content.js owns the button and starts the playlist; page-hook.js reads the likes and builds it.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const L = globalThis.__bcLikes;
  if (!L) return;
  const KEY = "bcLikesMix";
  const DEFAULTS = { sort: "shuffle", genre: "", len: "", since: "", max: "500", artists: {} };  // artists: user id -> name
  let s = { ...DEFAULTS }, likes = null, likesOf = null, readAt = 0, find = "";

  const DAY = 86400000;
  const LEN = { short: (ms) => ms < 180000, mid: (ms) => ms >= 180000 && ms < 360000, long: (ms) => ms >= 360000 && ms < 1200000, mix: (ms) => ms >= 1200000 };
  const opts = (list) => list.map(([v, t]) => `<option value="${v}">${t}</option>`).join("");
  const pick = (id, label, list) => `<label class="bc-mix-field"><span>${label}</span><select data-k="${id}">${opts(list)}</select></label>`;

  const pop = document.createElement("div");
  pop.id = "bc-mix";
  pop.hidden = true;
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Customize likes");
  pop.innerHTML = `
    <div class="bc-mix-head"><h2>Customize likes</h2><button type="button" class="bc-mix-link" data-do="reset">Reset</button></div>
    <div class="bc-mix-body">
      <div class="bc-mix-field"><span class="bc-mix-line">Artists <em></em><button type="button" class="bc-mix-link" data-do="clear">Clear</button></span>
        <input type="text" class="bc-mix-find" placeholder="Find an artist" aria-label="Find an artist" autocomplete="off" spellcheck="false"></div>
      <div class="bc-mix-list" role="group" aria-label="Artists"></div>
      <div class="bc-mix-grid">
        ${pick("sort", "Order", [["shuffle", "Shuffle"], ["spread", "Shuffle, artists spread out"], ["liked-new", "Recently liked"], ["liked-old", "First liked"],
          ["most-played", "Most played"], ["least-played", "Least played"], ["most-liked", "Most liked"], ["least-liked", "Least liked"],
          ["newest", "Newest uploads"], ["oldest", "Oldest uploads"], ["shortest", "Shortest"], ["longest", "Longest"], ["title", "Title A–Z"], ["artist", "Artist A–Z"]])}
        ${pick("genre", "Genre", [["", "Any genre"]])}
        ${pick("len", "Length", [["", "Any length"], ["short", "Under 3 min"], ["mid", "3 to 6 min"], ["long", "6 to 20 min"], ["mix", "Over 20 min"]])}
        ${pick("since", "Liked", [["", "Any time"], ["30", "Last 30 days"], ["90", "Last 3 months"], ["365", "Last year"], ["old", "Over a year ago"]])}
        ${pick("max", "How many", [["25", "25 tracks"], ["50", "50 tracks"], ["100", "100 tracks"], ["200", "200 tracks"], ["500", "Up to 500"]])}
      </div>
    </div>
    <div class="bc-mix-foot"><span class="bc-mix-count" role="status"></span><button type="button" class="bc-mix-play" data-do="play">Play</button></div>`;
  document.body.appendChild(pop);
  const $ = (q) => pop.querySelector(q);
  const list = $(".bc-mix-list"), count = $(".bc-mix-count"), play = $(".bc-mix-play"), body = $(".bc-mix-body");
  const sel = (k) => $(`select[data-k="${k}"]`);
  const save = () => chrome.storage.local.set({ [KEY]: s });

  // Saved picks that don't exist in this library (e.g. someone else's likes) are ignored, not lost.
  const picked = () => { const here = new Set(likes.map((t) => String(t.uid))); return Object.keys(s.artists).filter((id) => here.has(id)); };
  const genreKey = (t) => t.genre.toLowerCase();

  function matches() {
    const a = new Set(picked()), genre = sel("genre").value, now = Date.now();
    return likes.filter((t) =>
      (!a.size || a.has(String(t.uid))) && (!genre || genreKey(t) === genre) && (!s.len || LEN[s.len](t.dur)) &&
      (!s.since || (s.since === "old" ? now - t.likedAt > 365 * DAY : now - t.likedAt <= Number(s.since) * DAY)));
  }

  function renderArtists() {
    const by = new Map();
    for (const t of likes) { const k = String(t.uid), a = by.get(k) || { id: k, name: t.by, n: 0 }; a.n++; by.set(k, a); }
    const q = find.trim().toLowerCase();
    const all = [...by.values()].filter((a) => !q || a.name.toLowerCase().includes(q))
      .sort((x, y) => (y.id in s.artists) - (x.id in s.artists) || y.n - x.n || x.name.localeCompare(y.name));
    list.textContent = "";
    for (const a of all.slice(0, 80)) {
      const row = document.createElement("label"), box = document.createElement("input"), name = document.createElement("span"), n = document.createElement("small");
      row.className = "bc-mix-artist"; box.type = "checkbox"; box.checked = a.id in s.artists; box.dataset.id = a.id; box.dataset.name = a.name;
      name.textContent = a.name; n.textContent = a.n;
      row.append(box, name, n); list.append(row);
    }
    if (all.length > 80 || !all.length) {
      const more = document.createElement("p");
      more.textContent = all.length ? `${all.length - 80} more. Type a name to find them.` : "No artist by that name in these likes.";
      list.append(more);
    }
    list.scrollTop = 0;
  }

  function renderGenres() {
    const by = new Map();
    for (const t of likes) if (t.genre) { const k = genreKey(t), g = by.get(k) || { name: t.genre, n: 0 }; g.n++; by.set(k, g); }
    const g = sel("genre"); g.length = 1;
    [...by].sort((a, b) => b[1].n - a[1].n).slice(0, 60).forEach(([k, v]) => g.add(new Option(`${v.name} (${v.n})`, k)));
  }

  function renderCount() {
    const n = matches().length, use = Math.min(n, Number(s.max)), a = picked().length;
    $(".bc-mix-line em").textContent = a ? `${a} picked` : "all";
    $('[data-do="clear"]').hidden = !a;
    count.textContent = n ? `${n} of ${likes.length} likes match` : "Nothing matches. Try fewer filters.";
    play.disabled = !use;
    play.textContent = !use ? "Play" : `${/^(shuffle|spread)$/.test(s.sort) ? "Shuffle" : "Play"} ${use} ${use === 1 ? "track" : "tracks"}`;
  }

  function render() {
    renderGenres();
    ["sort", "genre", "len", "since", "max"].forEach((k) => { sel(k).value = s[k]; if (sel(k).selectedIndex < 0) sel(k).selectedIndex = 0; });
    renderArtists(); renderCount();
  }

  function place() {
    const r = L.button.getBoundingClientRect();
    const w = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8)) + scrollX + "px";
    pop.style.top = r.bottom + 6 + scrollY + "px";
  }

  async function load() {
    const owner = L.owner();
    if (likes && likesOf === owner && Date.now() - readAt < 600000) return render();   // new likes show up within 10 min
    likes = null; body.inert = true; body.classList.add("bc-mix-wait"); play.disabled = true; list.textContent = ""; count.textContent = "Reading your likes…";
    const r = await L.ask("likes-load", {}, (n) => { count.textContent = `Reading your likes… ${n}`; });
    if (L.owner() !== owner) return;
    body.inert = false; body.classList.remove("bc-mix-wait");
    if (!r.ok || !r.likes.length) { count.textContent = L.error(r.ok ? { error: "empty" } : r); return; }
    likes = r.likes; likesOf = owner; readAt = Date.now();
    render(); place();
  }

  function open(v) {
    pop.hidden = !v;
    L.button.setAttribute("aria-expanded", String(v));
    if (v) { place(); load(); }
  }
  L.button.addEventListener("click", (e) => { e.stopPropagation(); open(pop.hidden); });
  document.addEventListener("pointerdown", (e) => { if (!pop.hidden && !pop.contains(e.target) && !L.button.contains(e.target)) open(false); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !pop.hidden) { open(false); L.button.focus(); } });
  addEventListener("popstate", () => open(false));
  addEventListener("resize", () => { if (!pop.hidden) place(); });
  ["keydown", "keyup", "keypress"].forEach((t) => pop.addEventListener(t, (e) => { if (e.key !== "Escape") e.stopPropagation(); })); // no player shortcuts while typing

  $(".bc-mix-find").addEventListener("input", (e) => { find = e.target.value; if (likes) renderArtists(); });
  pop.addEventListener("change", (e) => {
    if (!likes) return;
    const k = e.target.dataset.k, id = e.target.dataset.id;
    if (k) s[k] = e.target.value;
    else if (id) { s.artists = { ...s.artists }; if (e.target.checked) s.artists[id] = e.target.dataset.name; else delete s.artists[id]; }
    else return;
    save(); renderCount();
  });
  pop.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-do]");
    if (!b || !likes) return;
    if (b.dataset.do === "play") {
      const names = picked().map((id) => s.artists[id]);
      const note = [names.length > 3 ? `${names.length} artists` : names.join(", "), sel("genre").value && sel("genre").selectedOptions[0].text.replace(/ \(\d+\)$/, "")].filter(Boolean).join(" · ");
      const only = matches().map((t) => t.id);
      open(false);
      return L.play(s.sort, { only, max: Number(s.max), note });
    }
    if (b.dataset.do === "reset") s = { ...DEFAULTS, artists: {} };
    else s = { ...s, artists: {} };
    find = $(".bc-mix-find").value = ""; save(); render();
  });

  chrome.storage.local.get(KEY, (r) => { s = { ...DEFAULTS, ...(r[KEY] || {}) }; });
})();

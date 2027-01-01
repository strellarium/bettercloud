// BetterCloud account switcher.
// Each saved account is a snapshot of its SoundCloud *login* cookies. Switching swaps
// that set and the page reloads, so you end up signed in as that account.
// Ads/analytics/bot-check/consent cookies are never touched, so switching doesn't
// trip SoundCloud's bot protection or bring back the cookie banner.
// Snapshots live only in this extension's local storage on this computer.

const LEAVE_ALONE = new RegExp("^(" + [
  "datadome", "ddSession", "Optanon", "OTAdditional", "eupubconsent", "euconsent", "cookie_consent",
  "sc_theme", "_g", "__g", "_gcl", "_fbp", "_tt", "ttcsid", "_rdt", "__qca", "_scor", "_cc_id",
  "afUserId", "connectId", "cto_", "rubicon", "cw-test", "__eoi", "_pubcid", "panorama", "id5",
  "sc_tracking"
].join("|") + ")", "i");

const TOKEN_VALUE = /^\d-\d+-\d+-[A-Za-z0-9]+$/; // shape of a SoundCloud OAuth token

async function scCookies() {
  return chrome.cookies.getAll({ domain: "soundcloud.com" });
}
const sessionCookies = async () => (await scCookies()).filter((c) => !LEAVE_ALONE.test(c.name));
const cookieUrl = (c) => `https://${c.domain.replace(/^\./, "")}${c.path || "/"}`;

async function findToken() {
  const all = await scCookies();
  const named = all.find((c) => c.name === "oauth_token" && c.value);
  if (named) return named.value;
  const shaped = all.find((c) => TOKEN_VALUE.test(c.value));
  return shaped ? shaped.value : null;
}

const tokenOf = (cookies) => {
  const named = (cookies || []).find((c) => c.name === "oauth_token" && c.value);
  if (named) return named.value;
  const shaped = (cookies || []).find((c) => TOKEN_VALUE.test(c.value));
  return shaped ? shaped.value : null;
};

// Ask SoundCloud who the current login belongs to.
async function whoami(clientId, tokenOverride) {
  const token = tokenOverride || await findToken();
  if (!token) return { me: null, reason: "signed-out" };
  const qs = clientId ? `?client_id=${encodeURIComponent(clientId)}` : "";
  try {
    const r = await fetch(`https://api-v2.soundcloud.com/me${qs}`, {
      headers: { Authorization: `OAuth ${token}`, Accept: "application/json" },
      credentials: "omit"
    });
    if (!r.ok) return { me: null, reason: `api-${r.status}` };
    const u = await r.json();
    return {
      me: {
        id: String(u.id), username: u.username || u.permalink, permalink: u.permalink || "",
        avatar: (u.avatar_url || "").replace("-large.", "-t200x200.")
      }
    };
  } catch (e) {
    return { me: null, reason: "network" };
  }
}

async function clearSession() {
  const list = await sessionCookies();
  await Promise.all(list.map((c) =>
    chrome.cookies.remove({ url: cookieUrl(c), name: c.name, storeId: c.storeId }).catch(() => {})));
}

async function restore(cookies) {
  for (const c of cookies) {
    if (LEAVE_ALONE.test(c.name)) continue;
    const d = {
      url: cookieUrl(c), name: c.name, value: c.value, path: c.path,
      secure: c.secure, httpOnly: c.httpOnly, storeId: c.storeId
    };
    if (!c.hostOnly) d.domain = c.domain;
    if (c.sameSite && c.sameSite !== "unspecified") d.sameSite = c.sameSite;
    if (!c.session && c.expirationDate) d.expirationDate = c.expirationDate;
    try { await chrome.cookies.set(d); } catch (e) { console.warn("BetterCloud: cookie", c.name, e); }
  }
}

async function getState() {
  const r = await chrome.storage.local.get(["bcAccounts", "bcCurrent"]);
  return { accounts: r.bcAccounts || [], current: r.bcCurrent || null };
}
const publicList = (accounts) =>
  accounts.map(({ id, username, permalink, avatar, savedAt }) => ({ id, username, permalink, avatar, savedAt }));

// Save (or refresh) the signed-in account's login snapshot.
async function syncCurrent(clientId) {
  const { me, reason } = await whoami(clientId);
  if (!me) {
    if (reason === "signed-out") await chrome.storage.local.set({ bcCurrent: null });
    return { me: null, reason };
  }
  const cookies = (await sessionCookies())
    .map(({ name, value, domain, path, secure, httpOnly, sameSite, hostOnly, session, expirationDate, storeId }) =>
      ({ name, value, domain, path, secure, httpOnly, sameSite, hostOnly, session, expirationDate, storeId }));
  const token = tokenOf(cookies);
  let { accounts } = await getState();
  // Older versions saved accounts under a different id; drop any copy of this same login.
  accounts = accounts.filter((a) => a.id === me.id ||
    !((a.permalink && a.permalink === me.permalink) || (token && tokenOf(a.cookies) === token)));
  const entry = { ...me, cookies, savedAt: Date.now() };
  const i = accounts.findIndex((a) => a.id === me.id);
  if (i >= 0) accounts[i] = entry; else accounts.push(entry);
  await chrome.storage.local.set({ bcAccounts: accounts, bcCurrent: me.id });
  await repairNames(clientId);
  return { me };
}

// Fill in missing names/avatars (e.g. accounts saved by an older version)
// by asking SoundCloud about each saved login.
async function repairNames(clientId) {
  const { accounts } = await getState();
  let changed = false;
  for (const a of accounts) {
    if (a.username && !String(a.id).startsWith("p:")) continue;
    const token = tokenOf(a.cookies);
    if (!token) continue;
    const { me } = await whoami(clientId, token);
    if (!me) continue;
    Object.assign(a, { id: me.id, username: me.username, permalink: me.permalink, avatar: me.avatar || a.avatar });
    changed = true;
  }
  if (!changed) return;
  // Merge any duplicates the repair revealed (keep the most recently saved).
  const byId = new Map();
  for (const a of accounts.sort((x, y) => (x.savedAt || 0) - (y.savedAt || 0))) byId.set(a.id, a);
  await chrome.storage.local.set({ bcAccounts: [...byId.values()] });
}

const ACCOUNT_MSGS = new Set(["bc:sync", "bc:list", "bc:switch", "bc:add", "bc:remove"]);

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || !ACCOUNT_MSGS.has(msg.type)) return false; // handled by the download listener
  (async () => {
    switch (msg.type) {
      case "bc:sync": {
        const res = await syncCurrent(msg.clientId);
        const { accounts, current } = await getState();
        return { ...res, accounts: publicList(accounts), current };
      }
      case "bc:list": {
        const { accounts, current } = await getState();
        return { accounts: publicList(accounts), current };
      }
      case "bc:switch": {
        await syncCurrent(msg.clientId);                    // keep the account we're leaving fresh
        const { accounts } = await getState();
        const target = accounts.find((a) => a.id === msg.id);
        if (!target) return { ok: false, error: "That account isn't saved any more." };
        await clearSession();
        await restore(target.cookies);
        await chrome.storage.local.set({ bcCurrent: target.id });
        return { ok: true };
      }
      case "bc:add": {
        await syncCurrent(msg.clientId);
        await clearSession();                               // signed out, ready for another sign-in
        await chrome.storage.local.set({ bcCurrent: null });
        return { ok: true };
      }
      case "bc:remove": {
        const { accounts, current } = await getState();
        await chrome.storage.local.set({
          bcAccounts: accounts.filter((a) => a.id !== msg.id),
          bcCurrent: current === msg.id ? null : current
        });
        return { ok: true };
      }
      default:
        return { ok: false, error: "unknown message" };
    }
  })().then(reply, (e) => reply({ ok: false, error: String(e) }));
  return true; // async reply
});


// =====================================================================
// Downloads — ONLY tracks whose artist turned on SoundCloud's own Download
// option. Uses SoundCloud's official download link for the original upload.
// Tracks without that permission are never fetched.
// =====================================================================
const API = "https://api-v2.soundcloud.com";
const MAX_SET = 100; // albums/playlists only; likes and other big feeds are never offered

async function api(path, clientId) {
  const token = await findToken();
  const sep = path.includes("?") ? "&" : "?";
  const url = `${API}${path}${clientId ? `${sep}client_id=${encodeURIComponent(clientId)}` : ""}`;
  const r = await fetch(url, {
    headers: token ? { Authorization: `OAuth ${token}`, Accept: "application/json" } : { Accept: "application/json" },
    credentials: "omit"
  });
  if (!r.ok) { const e = new Error(`api-${r.status}`); e.status = r.status; throw e; }
  return r.json();
}

const allowed = (t) => !!(t && t.downloadable === true && t.has_downloads_left !== false);
const slim = (t) => ({
  id: t.id, title: t.title || "Untitled", artist: (t.user && t.user.username) || "",
  ok: allowed(t)
});

async function dlInfo(pageUrl, clientId) {
  const o = await api(`/resolve?url=${encodeURIComponent(pageUrl)}`, clientId);
  if (o.kind === "track") return { kind: "track", title: o.title, total: 1, tracks: [slim(o)] };
  if (o.kind === "playlist") {
    const stubs = (o.tracks || []).slice(0, MAX_SET);
    const full = new Map(stubs.filter((t) => t.title).map((t) => [t.id, t]));
    const missing = stubs.filter((t) => !full.has(t.id)).map((t) => t.id);
    for (let i = 0; i < missing.length; i += 50) {
      const got = await api(`/tracks?ids=${missing.slice(i, i + 50).join(",")}`, clientId);
      (Array.isArray(got) ? got : got.collection || []).forEach((t) => full.set(t.id, t));
    }
    const tracks = stubs.map((s) => full.get(s.id)).filter(Boolean).map(slim);
    return { kind: "playlist", title: o.title, total: (o.tracks || []).length, capped: (o.tracks || []).length > MAX_SET, tracks };
  }
  return { kind: o.kind || "other", tracks: [] };
}

async function officialUrl(id, clientId) {
  const j = await api(`/tracks/${id}/download`, clientId);
  if (!j || !j.redirectUri) throw new Error("no-link");
  return j.redirectUri;
}

const safeName = (s) => String(s || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "SoundCloud";

// Put album downloads in their own folder.
const folderFor = new Map(); // downloadId -> folder
chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  const folder = folderFor.get(item.id);
  if (!folder) return;
  folderFor.delete(item.id);
  suggest({ filename: `${folder}/${item.filename.split(/[\\/]/).pop()}`, conflictAction: "uniquify" });
});

function friendly(e) {
  if (e && (e.status === 401 || e.status === 403)) return "signin";
  if (e && e.status === 404) return "not-offered";
  return String(e && e.message || e);
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || !String(msg.type).startsWith("bc:dl")) return false;
  (async () => {
    if (msg.type === "bc:dlinfo") {
      try { return { ok: true, info: await dlInfo(msg.url, msg.clientId) }; }
      catch (e) { return { ok: false, error: friendly(e) }; }
    }
    if (msg.type === "bc:dlurl") {
      try { return { ok: true, url: await officialUrl(msg.id, msg.clientId) }; }
      catch (e) { return { ok: false, error: friendly(e) }; }
    }
    if (msg.type === "bc:dlorig") {
      const folder = msg.folder ? safeName(msg.folder) : null;
      let started = 0; const failed = [];
      for (const t of msg.tracks || []) {
        try {
          const url = await officialUrl(t.id, msg.clientId);
          const id = await chrome.downloads.download({ url, conflictAction: "uniquify" });
          if (folder) folderFor.set(id, folder);
          started++;
        } catch (e) {
          const why = friendly(e);
          if (why === "signin") return { ok: false, error: "signin", started };
          failed.push(t.title);
        }
        await new Promise((r) => setTimeout(r, 350));
      }
      return { ok: true, started, failed };
    }
    if (msg.type === "bc:dlfx") {
      await chrome.storage.local.set({
        bcQueue: { tracks: msg.tracks || [], folder: msg.folder || null, clientId: msg.clientId || null, at: Date.now() }
      });
      await chrome.tabs.create({ url: chrome.runtime.getURL("exporter.html?queue=1") });
      return { ok: true };
    }
    return { ok: false, error: "unknown" };
  })().then(reply, (e) => reply({ ok: false, error: String(e) }));
  return true;
});


// =====================================================================
// Theme: flip SoundCloud's own Dark/Light setting (cookie "sc_theme").
// =====================================================================
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || msg.type !== "bc:themeMode") return false;
  (async () => {
    const mode = msg.mode === "light" ? "light" : "dark";
    const existing = await chrome.cookies.getAll({ domain: "soundcloud.com", name: "sc_theme" });
    const base = existing[0];
    const d = { url: "https://soundcloud.com/", name: "sc_theme", value: mode, path: "/", secure: true,
                expirationDate: Math.floor(Date.now() / 1000) + 365 * 86400 };
    if (base && !base.hostOnly) d.domain = base.domain;
    for (const c of existing) {
      if (c.domain !== (base && base.domain)) {
        await chrome.cookies.remove({ url: `https://${c.domain.replace(/^\./, "")}${c.path}`, name: c.name }).catch(() => {});
      }
    }
    await chrome.cookies.set(d);
    return { ok: true };
  })().then(reply, (e) => reply({ ok: false, error: String(e) }));
  return true;
});


// The page does the Likes work itself (same sign-in as the site). If the sign-in
// cookie is hidden from page scripts, hand it the token so the requests still work.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (!msg || msg.type !== "bc:token") return false;
  findToken().then((t) => reply({ token: t || null }), () => reply({ token: null }));
  return true;
});

// ---------- Update itself ----------
// This is an unpacked extension, so Brave keeps running the old version until someone presses Reload.
// When a SoundCloud page opens, compare the version in the folder with the one running, and reload
// if it changed. Tried once per version, so a bad update can't loop.
const RELOAD = "bcReload";
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== "bc:fresh") return false;
  (async () => {
    const disk = (await (await fetch(chrome.runtime.getURL("manifest.json"), { cache: "no-store" })).json()).version;
    if (!disk || disk === chrome.runtime.getManifest().version) return;
    const last = (await chrome.storage.local.get(RELOAD))[RELOAD];
    if (last && last.version === disk) return;
    await chrome.storage.local.set({ [RELOAD]: { version: disk, tab: sender.tab && sender.tab.id } });
    chrome.runtime.reload();
  })().catch(() => {});
  return false;
});
// Back up on the new version: refresh the page that asked, so it shows straight away.
chrome.runtime.onInstalled.addListener(async () => {
  const last = (await chrome.storage.local.get(RELOAD))[RELOAD];
  if (!last || last.tab == null || last.version !== chrome.runtime.getManifest().version) return;
  await chrome.storage.local.set({ [RELOAD]: { version: last.version } });
  chrome.tabs.reload(last.tab).catch(() => {});
});

// BetterCloud account switcher: a header button with a menu, styled like SoundCloud's own.
(() => {
  if (globalThis.__bcLikesOnly) return;   // mode.js
  const send = (msg) => new Promise((res) => {
    try { chrome.runtime.sendMessage(msg, (r) => res(r || {})); } catch (e) { res({ ok: false, error: String(e) }); }
  });
  const esc = (s) => String(s || "").replace(/[&<>"']/g, (ch) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  // SoundCloud's public web client id, read from the page by page-hook.js.
  let clientId = null;
  function getClientId() {
    if (clientId) return Promise.resolve(clientId);
    return new Promise((resolve) => {
      const on = (e) => {
        if (e.source !== window || !e.data || e.data.__scfx !== "clientid-reply") return;
        removeEventListener("message", on); clientId = e.data.id; resolve(clientId);
      };
      addEventListener("message", on);
      window.postMessage({ __scfx: "clientid" }, "*");
      setTimeout(() => { removeEventListener("message", on); resolve(clientId); }, 800);
    });
  }

  let state = { accounts: [], current: null, me: null, reason: null };

  // ---------- Header button ----------
  const wrap = document.createElement("div");
  wrap.id = "bc-acct";
  wrap.className = "left";
  wrap.innerHTML = `
    <button type="button" class="bc-acct-btn header__link" aria-haspopup="menu" aria-expanded="false" title="Switch account">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M15.5 5.2a3.2 3.2 0 0 1 0 5.6M17.5 14.4c1.7.7 2.8 2.3 3 4.6"/></g></svg>
    </button>
    <div class="bc-acct-menu" role="menu" hidden></div>`;
  const btn = wrap.querySelector(".bc-acct-btn"), menu = wrap.querySelector(".bc-acct-menu");

  const avatar = (a, size) => a.avatar
    ? `<img class="bc-av" src="${esc(a.avatar)}" width="${size}" height="${size}" alt="">`
    : `<span class="bc-av bc-av-letter" style="width:${size}px;height:${size}px">${esc((a.username || "?").trim().charAt(0).toUpperCase())}</span>`;

  function render() {
    const { accounts, current, me, reason } = state;
    const cur = me || accounts.find((a) => a.id === current);
    const others = accounts.filter((a) => !cur || a.id !== cur.id);
    let top;
    if (cur) {
      top = `<div class="bc-cur">${avatar(cur, 32)}<div><b>${esc(cur.username || cur.permalink)}</b><small>${cur.permalink ? "@" + esc(cur.permalink) + " · " : ""}Signed in</small></div></div>`;
    } else if (reason && reason !== "signed-out") {
      top = `<div class="bc-msg">Couldn't check which account is signed in (${esc(reason)}). Reload the page and try again.</div>`;
    } else {
      top = `<div class="bc-msg">You're signed out. Sign in and the account is saved here automatically.</div>`;
    }
    menu.innerHTML = `
      ${top}
      ${others.length ? `<div class="bc-sep"></div>` + others.map((a) => {
        const name = a.username || a.permalink || "Saved account";
        return `
        <div class="bc-item" role="menuitem" tabindex="0" data-id="${esc(a.id)}" title="Switch to ${esc(name)}">
          ${avatar(a, 32)}
          <span class="bc-who"><span class="bc-name">${esc(name)}</span>${a.permalink ? `<span class="bc-handle">@${esc(a.permalink)}</span>` : ""}</span>
          <span class="bc-x" role="button" tabindex="0" data-remove="${esc(a.id)}" title="Forget this account" aria-label="Forget ${esc(name)}">
            <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          </span>
        </div>`;
      }).join("") : ""}
      <div class="bc-sep"></div>
      <div class="bc-item bc-add" role="menuitem" tabindex="0">Add another account</div>`;
  }

  async function refresh() {
    const r = await send({ type: "bc:sync", clientId: await getClientId() });
    state = { accounts: r.accounts || [], current: r.current || null, me: r.me || null, reason: r.reason || null };
    if (!menu.hidden) render();
  }

  function open(v) {
    menu.hidden = !v; btn.setAttribute("aria-expanded", String(v));
    btn.classList.toggle("bc-open", v);
    if (v) { render(); refresh(); }
  }
  btn.addEventListener("click", (e) => { e.stopPropagation(); open(menu.hidden); });
  document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !wrap.contains(e.target)) open(false); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { open(false); btn.focus(); } });

  menu.addEventListener("click", async (e) => {
    const rm = e.target.closest("[data-remove]");
    if (rm) {
      e.stopPropagation();
      await send({ type: "bc:remove", id: rm.dataset.remove });
      state.accounts = state.accounts.filter((a) => a.id !== rm.dataset.remove);
      return render();
    }
    const item = e.target.closest(".bc-item");
    if (!item) return;
    menu.innerHTML = `<div class="bc-msg">Switching…</div>`;
    const cid = await getClientId();
    if (item.classList.contains("bc-add")) {
      await send({ type: "bc:add", clientId: cid });
      sessionStorage.setItem("bc-open-signin", "1");
      location.href = "https://soundcloud.com/";
      return;
    }
    const r = await send({ type: "bc:switch", id: item.dataset.id, clientId: cid });
    if (r.ok) location.reload();
    else menu.innerHTML = `<div class="bc-msg">Couldn't switch: ${esc(r.error || "unknown error")}</div>`;
  });
  menu.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && (e.target.classList.contains("bc-item") || e.target.classList.contains("bc-x"))) {
      e.preventDefault(); e.target.click();
    }
  });

  // Put the button just before the header's "…" menu (present signed in and out).
  function mount() {
    if (wrap.isConnected) return;
    const right = document.querySelector(".header__right");
    if (!right) return;
    const more = [...right.children].reverse().find((c) => c.matches("ul.header__navMenu"));
    right.insertBefore(wrap, more || null);
  }
  new MutationObserver(() => { if (!wrap.isConnected) mount(); }).observe(document.documentElement, { childList: true, subtree: true });
  mount();

  // ---------- On load: remember whoever is signed in; finish an "Add account" flow ----------
  async function boot() {
    await refresh();
    if (!state.me && sessionStorage.getItem("bc-open-signin")) {
      sessionStorage.removeItem("bc-open-signin");
      for (let i = 0; i < 20; i++) {
        const b = document.querySelector(".header__loginMenu .loginButton");
        if (b) { b.click(); break; }
        await new Promise((r) => setTimeout(r, 300));
      }
    } else if (state.me) sessionStorage.removeItem("bc-open-signin");
  }
  if (document.readyState === "complete") boot(); else addEventListener("load", boot);
})();

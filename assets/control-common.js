/* ==========================================================================
   virtuoso-bridge-GL · Shared Control Plane Utilities (Gen 2)
   Account Menu, Crypto (Dual SHA-256 & 130-bit VBGL Token), Mandatory
   Security Modals, HTTP Client & Diff Helpers.
   ========================================================================== */
(function () {
  'use strict';

  const TOKEN_PREFIX = 'VBGL-';
  const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const TOKEN_BODY_LENGTH = 30;
  const TOKEN_HINT_EDGE = 2;
  const RESERVED_USERS = new Set([
    'shared', 'admin', 'con', 'prn', 'aux', 'nul',
    'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
    'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9',
  ]);
  const USER_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,14}$/;
  const IDENT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

  function byId(id) { return document.getElementById(id); }

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function clear(el) {
    if (el) el.innerHTML = '';
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isPlainObject(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  }

  function jsonClone(v) {
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }

  function deepEqual(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b || a === null || b === null) return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i += 1) {
        if (!deepEqual(a[i], b[i])) return false;
      }
      return true;
    }
    if (typeof a === 'object') {
      const ka = Object.keys(a);
      const kb = Object.keys(b);
      if (ka.length !== kb.length) return false;
      for (let i = 0; i < ka.length; i += 1) {
        const k = ka[i];
        if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
        if (!deepEqual(a[k], b[k])) return false;
      }
      return true;
    }
    return false;
  }

  function deepGet(obj, path) {
    const parts = String(path || '').split('.').filter(Boolean);
    let cur = obj;
    for (let i = 0; i < parts.length; i += 1) {
      if (!isPlainObject(cur)) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function deepSet(obj, path, value) {
    const parts = String(path || '').split('.').filter(Boolean);
    let cur = obj;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const k = parts[i];
      if (!isPlainObject(cur[k])) cur[k] = {};
      cur = cur[k];
    }
    if (parts.length) cur[parts[parts.length - 1]] = value;
  }

  /* ------------------------------------------------------------------------
     Unified Tab-Scoped User Session & Top-Right Account Control
     - Guest state: clean "登录 / 注册" button linking to /register (no admin!)
     - Logged-in state: avatar, account destinations and logout.
     - Never shown on /admin (operator console is completely separate).
     ------------------------------------------------------------------------ */
  const SESSION_KEY = 'vbgl.control.session';
  const ADMIN_SESSION_KEY = 'vbgl.control.adminSession';
  const USER_SESSION_SYNC_EVENT = 'vbgl:user-session-sync';
  const ADMIN_SESSION_SYNC_EVENT = 'vbgl:admin-session-sync';
  const USER_AUTH_CHANNEL = 'vbgl.control.auth';
  const ADMIN_AUTH_CHANNEL = 'vbgl.control.auth.admin';
  const accountMenuState = {
    loggedIn: false,
    user: '',
    onLogout: null,
  };
  let userAuthChannel = null;
  let adminAuthChannel = null;

  function normalizeUserSession(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (typeof raw.user !== 'string' || !raw.user
      || typeof raw.authHeader !== 'string' || !raw.authHeader) return null;
    return {
      user: raw.user,
      authHeader: raw.authHeader,
      authMode: typeof raw.authMode === 'string' && raw.authMode ? raw.authMode : 'basic',
    };
  }

  function writeUserSession(session) {
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (_) {}
  }

  function loadUserSession() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      return raw ? normalizeUserSession(JSON.parse(raw)) : null;
    } catch (_) {}
    return null;
  }

  function saveUserSession(sess, syncKind) {
    if (!sess || !sess.authHeader || !sess.user) return;
    const payload = {
      user: String(sess.user),
      authHeader: String(sess.authHeader),
      authMode: String(sess.authMode || 'basic'),
    };
    const previous = loadUserSession();
    writeUserSession(payload);
    setAccountMenuState({
      loggedIn: true,
      user: payload.user,
      onLogout: accountMenuState.onLogout,
    });
    if (previous && previous.user === payload.user
      && previous.authHeader === payload.authHeader
      && previous.authMode === payload.authMode) return;
    postUserAuth({
      type: syncKind === 'credentials' ? 'credentials' : 'login',
      session: payload,
    });
  }

  function clearUserSession() {
    const previous = loadUserSession();
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
    setAccountMenuState({ loggedIn: false, user: '', onLogout: null });
    if (previous) postUserAuth({ type: 'logout', user: previous.user });
  }

  function loadAdminSession() {
    try {
      const raw = window.sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (!raw) return '';
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed.token === 'string' ? parsed.token : '';
    } catch (_) {}
    return '';
  }

  function writeAdminSession(token) {
    try {
      window.sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ token }));
    } catch (_) {}
  }

  function saveAdminSession(token) {
    const value = typeof token === 'string' ? token.trim() : '';
    if (!value) return;
    const previous = loadAdminSession();
    writeAdminSession(value);
    if (previous === value) return;
    postAdminAuth({ type: 'login', token: value });
  }

  function clearAdminSession() {
    const previous = loadAdminSession();
    try {
      window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch (_) {}
    if (previous) postAdminAuth({ type: 'logout' });
  }

  function postUserAuth(message) {
    if (!userAuthChannel) return;
    try { userAuthChannel.postMessage(message); } catch (_) {}
  }

  function postAdminAuth(message) {
    if (!adminAuthChannel) return;
    try { adminAuthChannel.postMessage(message); } catch (_) {}
  }

  function handleUserAuthMessage(message) {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'hello') {
      const session = loadUserSession();
      if (session) postUserAuth({ type: 'session', session });
      return;
    }
    if (message.type === 'login' || message.type === 'session') {
      if (loadUserSession()) return;
      const session = normalizeUserSession(message.session);
      if (!session) return;
      writeUserSession(session);
      setAccountMenuState({
        loggedIn: true,
        user: session.user,
        onLogout: accountMenuState.onLogout,
      });
      window.dispatchEvent(new CustomEvent(USER_SESSION_SYNC_EVENT, {
        detail: { action: 'login', session },
      }));
      return;
    }
    if (message.type === 'credentials') {
      const current = loadUserSession();
      const next = normalizeUserSession(message.session);
      if (!current || !next || current.user !== next.user
        || current.authMode !== 'basic' || next.authMode !== 'basic'
        || current.authHeader === next.authHeader) return;
      const updated = { ...current, authHeader: next.authHeader };
      writeUserSession(updated);
      window.dispatchEvent(new CustomEvent(USER_SESSION_SYNC_EVENT, {
        detail: { action: 'credentials', session: updated },
      }));
      return;
    }
    if (message.type === 'logout') {
      const current = loadUserSession();
      if (!current || current.user !== message.user) return;
      try { window.sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
      setAccountMenuState({ loggedIn: false, user: '', onLogout: null });
      window.dispatchEvent(new CustomEvent(USER_SESSION_SYNC_EVENT, {
        detail: { action: 'logout', session: current },
      }));
    }
  }

  function handleAdminAuthMessage(message) {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'hello') {
      const token = loadAdminSession();
      if (token) postAdminAuth({ type: 'session', token });
      return;
    }
    if (message.type === 'login' || message.type === 'session') {
      if (loadAdminSession()) return;
      if (typeof message.token !== 'string' || !message.token) return;
      writeAdminSession(message.token);
      window.dispatchEvent(new CustomEvent(ADMIN_SESSION_SYNC_EVENT, {
        detail: { action: 'login' },
      }));
      return;
    }
    if (message.type === 'logout') {
      if (!loadAdminSession()) return;
      try { window.sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (_) {}
      window.dispatchEvent(new CustomEvent(ADMIN_SESSION_SYNC_EVENT, {
        detail: { action: 'logout' },
      }));
    }
  }

  function openAuthChannel(name, onMessage) {
    if (typeof BroadcastChannel !== 'function') return null;
    try {
      const channel = new BroadcastChannel(name);
      channel.addEventListener('message', event => onMessage(event.data));
      return channel;
    } catch (_) {
      return null;
    }
  }

  function initializeSessionSync() {
    if (/^\/admin(?:\/|$)/.test(window.location.pathname)) {
      if (adminAuthChannel) return;
      adminAuthChannel = openAuthChannel(ADMIN_AUTH_CHANNEL, handleAdminAuthMessage);
      if (adminAuthChannel && !loadAdminSession()) postAdminAuth({ type: 'hello' });
      return;
    }
    if (userAuthChannel) return;
    userAuthChannel = openAuthChannel(USER_AUTH_CHANNEL, handleUserAuthMessage);
    if (userAuthChannel && !loadUserSession()) postUserAuth({ type: 'hello' });
  }

  const ACCT_ICONS = {
    wiki: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v15"/></svg>',
    flow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/><path d="M6 9v9h8"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    caret: '<svg class="acct-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
  };

  function currentPageKey() {
    const p = document.body && document.body.dataset ? document.body.dataset.page : '';
    if (p) return p;
    const path = window.location.pathname;
    if (path.startsWith('/account')) return 'personal';
    if (path.startsWith('/mail')) return 'mail';
    if (path.startsWith('/wiki')) return 'wiki';
    if (path.startsWith('/flow')) return 'flow';
    if (path.startsWith('/register')) return 'register';
    if (path.startsWith('/admin')) return 'admin';
    if (path.startsWith('/virtuoso-bridge-GL-site/announcements')) return 'announcements';
    return '';
  }

  function renderTopbarAccountMenu() {
    const wrap = byId('acctMenuWrap');
    if (!wrap) return;

    const page = currentPageKey();
    const { loggedIn, user } = accountMenuState;
    const initial = (user || 'U').trim().slice(0, 1).toUpperCase();

    if (!loggedIn || !user) {
      wrap.hidden = false;
      wrap.innerHTML = `<a id="acctGuestLink" class="acct-trigger is-guest" href="/register"><span style="width:15px;height:15px;display:inline-flex">${ACCT_ICONS.user}</span><span>登录</span></a>`;
      return;
    }

    const linkItem = (key, href, icon, title) => {
      const current = page === key ? ' aria-current="page"' : '';
      return `<a class="acct-pop-item" href="${href}"${current}>${icon}<b>${title}</b></a>`;
    };

    wrap.innerHTML = `
      <button id="acctTrigger" class="acct-trigger" type="button" aria-haspopup="menu" aria-expanded="false">
        <span class="acct-avatar is-online">${escapeHtml(initial)}</span>
        <span>${escapeHtml(user)}</span>
        ${ACCT_ICONS.caret}
      </button>
      <div id="acctPopover" class="acct-popover" role="menu" hidden>
        <div class="acct-pop-head">
          <div class="acct-pop-avatar">${escapeHtml(initial)}</div>
          <strong>${escapeHtml(user)}</strong>
        </div>
        ${linkItem('personal', '/account', ACCT_ICONS.settings, '个人设置')}
        ${linkItem('mail', '/mail', ACCT_ICONS.mail, '个人邮箱')}
        ${linkItem('wiki', '/wiki', ACCT_ICONS.wiki, '知识库')}
        ${linkItem('flow', '/flow', ACCT_ICONS.flow, '流程卡')}
        <div class="acct-pop-sep"></div>
        <button id="acctMenuLogoutBtn" class="acct-pop-item is-danger" type="button">
          ${ACCT_ICONS.logout}
          <b>退出登录</b>
        </button>
      </div>
    `;

    const trigger = byId('acctTrigger');
    const pop = byId('acctPopover');
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      window.VBGLAppearance?.close();
      const nextOpen = pop.hidden;
      pop.hidden = !nextOpen;
      trigger.setAttribute('aria-expanded', String(nextOpen));
    });

    byId('acctMenuLogoutBtn').addEventListener('click', () => {
      pop.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      const cb = accountMenuState.onLogout;
      clearUserSession();
      if (typeof cb === 'function') {
        cb();
      } else {
        toast('已退出登录');
      }
    });
  }

  function closeAccountPopover() {
    const pop = byId('acctPopover');
    const trigger = byId('acctTrigger');
    if (!pop) return;
    pop.hidden = true;
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }

  function mountTopbarAccountMenu() {
    if (currentPageKey() === 'admin') return; // Admin console is separate from user account menu
    const actions = document.querySelector('.topbar-actions');
    if (!actions || byId('acctMenuWrap')) return;

    const wrap = make('div', 'acct-menu-wrap control-only');
    wrap.id = 'acctMenuWrap';

    document.addEventListener('click', (e) => {
      const pop = byId('acctPopover');
      if (pop && !wrap.contains(e.target) && !pop.hidden) closeAccountPopover();
    });

    document.addEventListener('keydown', (e) => {
      const pop = byId('acctPopover');
      if (e.key === 'Escape' && pop && !pop.hidden) {
        closeAccountPopover();
      }
    });

    actions.appendChild(wrap);

    // Hydrate unified login state from tab sessionStorage automatically
    const saved = loadUserSession();
    if (saved) {
      accountMenuState.loggedIn = true;
      accountMenuState.user = saved.user;
    }
    renderTopbarAccountMenu();
  }

  function setAccountMenuState(next) {
    Object.assign(accountMenuState, {
      loggedIn: Boolean(next && next.loggedIn),
      user: (next && next.user) || '',
      onLogout: (next && typeof next.onLogout === 'function') ? next.onLogout : null,
    });
    renderTopbarAccountMenu();
  }

  function triggerAccountLogout() {
    const cb = accountMenuState.onLogout;
    clearUserSession();
    if (typeof cb === 'function') {
      cb();
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------------------
     Toast & Clipboard
     ------------------------------------------------------------------------ */
  let toastTimer = null;
  function toast(message, tone) {
    let el = byId('toast');
    if (!el) {
      el = make('div', 'toast');
      el.id = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = String(message || '');
    el.className = 'toast is-show' + (tone ? ' is-' + tone : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 3200);
  }

  function notifyRegistrySave(reload, success, admin=false) {
    if (reload?.error || reload?.reloaded === false) {
      const next = admin ? '请在「进程与准入」重载配置。' : '请联系管理员重载配置。';
      toast('配置已保存，尚未生效。'+next, 'warn');
    } else {
      toast(success, 'success');
    }
  }

  function copyText(text, label) {
    const done = () => toast('已复制 ' + (label || '内容'), 'success');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, label));
    } else {
      fallbackCopy(text, label);
    }
  }
  function fallbackCopy(text, label) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      toast('已复制 ' + (label || '内容'), 'success');
    } catch {
      toast('复制失败，请手动选中复制', 'warn');
    }
    document.body.removeChild(ta);
  }

  function downloadBlob(filename, content, mime) {
    const blob = content instanceof Blob
      ? content
      : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ------------------------------------------------------------------------
     Crypto: SHA-256 (Web Crypto + Pure-JS fallback) & Gen-2 Token Generator
     ------------------------------------------------------------------------ */
  async function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle) {
      try {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
      } catch {}
    }
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    const bytes = Array.from(new TextEncoder().encode(str));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i -= 1) bytes.push((bitLen / Math.pow(2, i * 8)) & 0xff);
    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    for (let i = 0; i < bytes.length; i += 64) {
      const W = new Array(64);
      for (let t = 0; t < 16; t += 1) {
        W[t] = (bytes[i+t*4]<<24)|(bytes[i+t*4+1]<<16)|(bytes[i+t*4+2]<<8)|bytes[i+t*4+3];
      }
      for (let t = 16; t < 64; t += 1) {
        const s0 = rotr(7,W[t-15]) ^ rotr(18,W[t-15]) ^ (W[t-15]>>>3);
        const s1 = rotr(17,W[t-2]) ^ rotr(19,W[t-2]) ^ (W[t-2]>>>10);
        W[t] = (W[t-16] + s0 + W[t-7] + s1) >>> 0;
      }
      let [a,b,c,d,e,f,g,h] = H;
      for (let t = 0; t < 64; t += 1) {
        const S1 = rotr(6,e) ^ rotr(11,e) ^ rotr(25,e);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
        const S0 = rotr(2,a) ^ rotr(13,a) ^ rotr(22,a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
      }
      H = H.map((v, idx) => (v + [a,b,c,d,e,f,g,h][idx]) >>> 0);
    }
    return H.map(v => v.toString(16).padStart(8, '0')).join('');
  }

  async function computePwdHash(user, password) {
    return sha256Hex(String(user) + ':' + String(password));
  }

  async function computeStoredPasswordHash(user, password) {
    const l1 = await computePwdHash(user, password);
    const l2 = await sha256Hex(l1);
    return { pwdHash: l1, passwordHash: 'sha256:' + l2 };
  }

  function makeBasicAuth(user, pwdHash) {
    const utf8 = new TextEncoder().encode(user + ':' + pwdHash);
    let binary = '';
    for (let i = 0; i < utf8.length; i += 1) binary += String.fromCharCode(utf8[i]);
    return 'Basic ' + btoa(binary);
  }

  // 30 base-32 symbols. The hint leaves 26 symbols (130 bits) undisclosed.
  async function generateVbglToken(userContext) {
    const rand = new Uint8Array(TOKEN_BODY_LENGTH);
    window.crypto.getRandomValues(rand);
    const ctxHash = await sha256Hex('vbgl-gen2|' + String(userContext || '') + '|' + Date.now() + '|' + rand.join(','));
    let token = TOKEN_PREFIX;
    for (let i = 0; i < rand.length; i += 1) {
      const mix = rand[i] ^ parseInt(ctxHash.slice(i * 2, i * 2 + 2), 16);
      token += TOKEN_ALPHABET[mix & 31];
    }
    return token;
  }

  function vbglTokenHint(raw) {
    return raw.slice(0, TOKEN_PREFIX.length + TOKEN_HINT_EDGE) + '…' + raw.slice(-TOKEN_HINT_EDGE);
  }

  function validateUserName(raw) {
    const user = String(raw || '');
    if (!user || user.endsWith('.') || user.endsWith(' ')) {
      return '用户名不能以点或空格结尾';
    }
    if (!USER_RE.test(user)) {
      return '1–15 个字符，仅允许字母、数字、点、下划线与连字符，且以字母或数字开头';
    }
    if (RESERVED_USERS.has(user.toLowerCase())) {
      return '该名称为系统保留名，不可注册';
    }
    return '';
  }

  function words(value) {
    return [...new Set(String(value || '').split(/[\s,，]+/).filter(Boolean))];
  }

  function attachAgentShortcut(input, user, {multiple = false} = {}) {
    const owner = user.split('@').at(-1);
    if (validateUserName(owner)) return;
    const pattern = '*@' + owner;
    const button = make('button', 'btn btn-sm btn-ghost', '+ 我的全部 Agent');
    button.type = 'button';
    button.dataset.action = 'add-own-agents';
    button.addEventListener('click', () => {
      input.value = multiple ? words(input.value + ' ' + pattern).join(' ') : pattern;
      input.dispatchEvent(new Event('input', {bubbles:true}));
      input.focus();
    });
    (input.closest('label') || input).after(button);
  }

  function validDirectory(path) {
    return typeof path === 'string' && (path === '~' || path.startsWith('~/') || path.startsWith('/'))
      && !path.split('/').includes('..') && !path.includes('\0');
  }

  function virtuosoReloadErrorMessage(error) {
    const code = String(error?.data?.error || error?.message || '');
    const messages = {
      daemon_busy: '实例忙，本次重载被拒绝；请等待当前任务结束后重试。',
      reload_rejected: '重载被外部钩子拦截；请在 CIW 中手动执行 VBReload()。',
      self_path_unavailable: '无法定位实例的 vbgl.il 路径，本次重载被拒绝。',
      virtuoso_offline: '实例当前离线，无法重载。',
      control_failed: '重载失败：无法获取新的 vbgl.il。',
    };
    return messages[code] || '重载失败：' + (code || '未知错误');
  }

  function validateIdentifier(raw) {
    const val = String(raw || '');
    if (!IDENT_RE.test(val)) {
      return '1–64 个字符，仅允许字母、数字、点、下划线与连字符，且以字母或数字开头';
    }
    return '';
  }

  /* ------------------------------------------------------------------------
     Modal & Normative Security Dialogs (3-前端.md §2 & §3)
     ------------------------------------------------------------------------ */
  function ensureModalRoot() {
    let root = byId('vbglModalRoot');
    if (!root) {
      root = make('div', 'modal-backdrop');
      root.id = 'vbglModalRoot';
      root.hidden = true;
      const card = make('div', 'modal-card');
      card.id = 'vbglModalCard';
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');
      root.appendChild(card);
      root.addEventListener('mousedown', (e) => {
        modalPointerOnBackdrop = e.target === root;
      });
      root.addEventListener('click', (e) => {
        const close = e.target === root && modalPointerOnBackdrop;
        modalPointerOnBackdrop = false;
        if (close) requestModalClose();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !root.hidden) requestModalClose();
      });
      document.body.appendChild(root);
    }
    return root;
  }

  let pendingConfirm = null;
  let modalRequestClose = null;
  let modalOnClose = null;
  let modalCleanup = null;
  let modalPointerOnBackdrop = false;

  function settlePendingConfirm(result, restoreFocus = true) {
    const pending = pendingConfirm;
    if (!pending) return;
    pendingConfirm = null;
    if (restoreFocus && pending.opener && pending.opener.isConnected) {
      pending.opener.focus({ preventScroll: true });
    }
    pending.resolve(result);
  }

  function finishOpenModal() {
    const onClose = modalOnClose;
    const cleanup = modalCleanup;
    modalOnClose = null;
    modalRequestClose = null;
    modalCleanup = null;
    if (cleanup) cleanup();
    if (onClose) onClose();
  }

  function requestModalClose() {
    if (modalRequestClose) modalRequestClose();
    else closeModal();
  }

  function openModal(html, opts) {
    const options = Object.assign({}, opts || {});
    let modalBusy = false;
    const formSpec = html && typeof html === 'object' ? html : null;
    let opener = null;
    if (formSpec) {
      const submittable = typeof formSpec.onSave === 'function';
      const tag = submittable ? 'form' : 'div';
      const title = formSpec.title == null ? '' : String(formSpec.title);
      if (!options.label && title) options.label = title;
      opener = document.activeElement && typeof document.activeElement.focus === 'function'
        ? document.activeElement : null;
      const previousClose = options.onClose;
      options.onClose = () => {
        if (opener?.isConnected) opener.focus({ preventScroll: true });
        previousClose?.();
      };
      const eyebrow = formSpec.en ? '<p class="eyebrow" lang="en">' + escapeHtml(formSpec.en) + '</p>' : '';
      const saveButton = submittable
        ? '<button type="submit" class="btn btn-sm btn-' + (formSpec.danger ? 'danger' : 'primary') + '">' + escapeHtml(formSpec.save || '保存') + '</button>'
        : '';
      html = '<' + tag + ' class="modal-form"><header class="modal-head"><div>' + eyebrow + '<h3>' + escapeHtml(title) + '</h3></div></header>' +
        '<div class="modal-body">' + (formSpec.body || '') + (submittable ? '<p class="notice is-warn" role="alert" data-form-error hidden></p>' : '') + '</div>' +
        '<footer class="modal-foot"><button type="button" class="btn btn-sm btn-secondary" data-modal-cancel>' + (submittable ? '取消' : '关闭') + '</button>' + saveButton + '</footer></' + tag + '>';
    }
    // A new modal replaces any open confirmation; settle it as cancelled so no caller hangs.
    settlePendingConfirm(false, false);
    const root = ensureModalRoot();
    modalPointerOnBackdrop = false;
    const card = byId('vbglModalCard');
    if (!root.hidden) finishOpenModal();
    card.className = 'modal-card' + (options.wide ? ' is-wide' : '') + (options.className ? ' ' + options.className : '');
    if (options.label) card.setAttribute('aria-label', String(options.label));
    else card.removeAttribute('aria-label');
    card.removeAttribute('aria-labelledby');
    card.removeAttribute('aria-describedby');
    modalRequestClose = typeof options.onRequestClose === 'function' ? options.onRequestClose : null;
    modalOnClose = typeof options.onClose === 'function' ? options.onClose : null;
    card.innerHTML = html;
    root.hidden = false;
    if (formSpec) {
      const form = card.querySelector('form');
      const cancel = card.querySelector('[data-modal-cancel]');
      if (form) {
        const submit = form.querySelector('[type=submit]');
        const alert = form.querySelector('[data-form-error]');
        form.onsubmit = async event => {
          event.preventDefault();
          if (modalBusy) return;
          modalBusy = true;
          cancel.disabled = submit.disabled = true;
          alert.hidden = true;
          try {
            if (await formSpec.onSave(new FormData(form), form, card) !== false && form.isConnected) closeModal();
          } catch (error) {
            alert.textContent = String(error && error.message || error || '请求失败');
            alert.hidden = false;
          } finally {
            modalBusy = false;
            cancel.disabled = submit.disabled = false;
          }
        };
      }
      cancel.addEventListener('click', () => requestModalClose());
      const target = formSpec.danger ? cancel : (form?.querySelector('input:not([type="hidden"]),select,textarea,button') || cancel);
      target.focus({ preventScroll: true });
    }
    const baseClose = () => {
      if (modalBusy) return;
      (options.onRequestClose || closeModal)();
    };
    // Dirty-close guard for any editable modal form, excluding search boxes
    // and checkbox-only confirmation/picker dialogs. Explicit upload/removal
    // and redraw notifications use the bubbling vbgl:form-dirty / form-clean events.
    const transient = new AbortController();
    modalCleanup = () => transient.abort();
    const editableSelector = 'input:not([type="hidden"]):not([type="search"]):not([type="button"]):not([type="submit"]):not([type="reset"]), select, textarea:not([readonly]), [contenteditable="true"]';
    const persistedSelector = 'input:not([type="hidden"]):not([type="search"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), select, textarea:not([readonly]), [contenteditable="true"]';
    let formDirty = false;
    let discardBar = null;
    let lastField = null;
    let lastFocus = null;
    const markEdited = (event) => {
      if (!(event.target instanceof Element) || !event.target.matches(editableSelector)) return;
      if (!card.querySelector(persistedSelector)) return;
      formDirty = true;
    };
    card.addEventListener('input', markEdited, { signal: transient.signal });
    card.addEventListener('change', markEdited, { signal: transient.signal });
    card.addEventListener('vbgl:form-dirty', () => { formDirty = true; }, { signal: transient.signal });
    card.addEventListener('vbgl:form-clean', () => {
      formDirty = false;
      if (discardBar) {
        discardBar.remove();
        discardBar = null;
      }
    }, { signal: transient.signal });
    card.addEventListener('focusin', (event) => {
      if (event.target instanceof Element && event.target.matches('input, select, textarea, [contenteditable="true"]')) {
        lastField = event.target;
      }
    }, { signal: transient.signal });
    const showDiscard = () => {
      if (discardBar && !discardBar.isConnected) discardBar = null;
      if (!discardBar) {
        discardBar = make('div', 'modal-discard');
        discardBar.hidden = true;
        discardBar.setAttribute('role', 'group');
        discardBar.setAttribute('aria-label', '未保存更改确认');
        const message = make('span', '', '有未保存的更改，确认放弃？');
        const actions = make('div', 'modal-discard-actions');
        const keep = make('button', 'btn btn-sm btn-secondary', '继续编辑');
        keep.type = 'button';
        const discard = make('button', 'btn btn-sm btn-danger', '放弃更改');
        discard.type = 'button';
        keep.addEventListener('click', () => {
          discardBar.hidden = true;
          const target = lastField && lastField.isConnected ? lastField
            : (lastFocus && lastFocus.isConnected ? lastFocus : null);
          if (target) target.focus({ preventScroll: true });
        });
        discard.addEventListener('click', () => {
          discardBar.hidden = true;
          baseClose();
        });
        actions.append(keep, discard);
        discardBar.append(message, actions);
        const footer = card.querySelector('.modal-foot');
        if (footer && footer.parentNode) footer.parentNode.insertBefore(discardBar, footer);
        else card.appendChild(discardBar);
      }
      lastFocus = document.activeElement instanceof Element ? document.activeElement : null;
      discardBar.hidden = false;
      discardBar.querySelector('button')?.focus({ preventScroll: true });
    };
    modalRequestClose = () => {
      if (modalBusy) return;
      if (formDirty) {
        showDiscard();
        return;
      }
      baseClose();
    };
    return card;
  }

  function closeModal() {
    const root = byId('vbglModalRoot');
    const card = root ? byId('vbglModalCard') : null;
    modalPointerOnBackdrop = false;
    if (root) root.hidden = true;
    if (card) card.innerHTML = '';
    settlePendingConfirm(false);
    finishOpenModal();
  }

  function confirmAction(options) {
    const opts = options || {};
    const title = String(opts.title || '确认操作');
    const message = opts.message ? String(opts.message) : '';
    const confirmText = String(opts.confirmText || '确认');
    const cancelText = String(opts.cancelText || '取消');
    const danger = Boolean(opts.danger);
    const html = opts.html || '';
    const opener = document.activeElement && typeof document.activeElement.focus === 'function'
      ? document.activeElement : null;
    return new Promise(resolve => {
      const card = openModal(`
        <div class="modal-head"><h3>${escapeHtml(title)}</h3></div>
        <div class="modal-body">${message ? `<p>${escapeHtml(message)}</p>` : ''}${html}</div>
        <div class="modal-foot">
          <button class="btn btn-secondary" type="button" data-confirm-cancel>${escapeHtml(cancelText)}</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-confirm-ok>${escapeHtml(confirmText)}</button>
        </div>
      `, { label: title });
      pendingConfirm = { resolve, opener };
      const finish = (confirmed) => {
        if (!pendingConfirm || pendingConfirm.resolve !== resolve) return;
        pendingConfirm = null;
        closeModal();
        if (opener && opener.isConnected) opener.focus({ preventScroll: true });
        resolve(confirmed);
      };
      card.querySelector('[data-confirm-cancel]').addEventListener('click', () => finish(false));
      card.querySelector('[data-confirm-ok]').addEventListener('click', () => finish(true));
      card.querySelector('[data-confirm-cancel]').focus();
    });
  }

  function openSafetyDownloadModal({ title, filename, warningHtml, riskHtml = '', checkText, onConfirm, onCancel }) {
    openModal(`
      <div class="modal-head">
        <div>
          <p class="eyebrow" lang="en">Confirm Download</p>
          <h3>${escapeHtml(title)}</h3>
        </div>
        <button class="btn btn-sm btn-ghost" type="button" id="secDlgClose">✕</button>
      </div>
      <div class="modal-body">
        <div class="notice is-warn"><div>${warningHtml}</div></div>
        ${riskHtml}
        <div class="code-line"><span>下载文件</span><code>${escapeHtml(filename)}</code></div>
        <label class="check-row">
          <input type="checkbox" id="secDlgChk">
          <span>${escapeHtml(checkText)}</span>
        </label>
      </div>
      <div class="modal-foot">
        <button class="btn btn-secondary" type="button" id="secDlgCancel">取消</button>
        <button class="btn btn-primary" type="button" id="secDlgProceed" disabled>确认并下载</button>
      </div>
    `);
    const chk = byId('secDlgChk');
    const proceed = byId('secDlgProceed');
    chk.addEventListener('change', () => { proceed.disabled = !chk.checked; });
    const cancel = () => { closeModal(); if (onCancel) onCancel(); };
    byId('secDlgClose').addEventListener('click', cancel);
    byId('secDlgCancel').addEventListener('click', cancel);
    proceed.addEventListener('click', () => {
      closeModal();
      if (onConfirm) onConfirm();
    });
  }

  /* ------------------------------------------------------------------------
     HTTP Client
     ------------------------------------------------------------------------ */
  const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

  function writeResultUnknownError(error, timedOut) {
    const reason = timedOut ? '请求超时' : '连接中断';
    const failure = new Error(
      `结果未知（${reason}）：操作可能已生效，请先回读或刷新确认当前状态，再决定是否重试。`
    );
    failure.name = error?.name || 'Error';
    failure.cause = error;
    return failure;
  }

  async function requestJSON(url, options) {
    const opts = options || {};
    const write = !SAFE_HTTP_METHODS.has(String(opts.method || 'GET').toUpperCase());
    const headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
    let body = opts.body;
    if (body !== undefined && typeof body !== 'string' && !(body instanceof Blob) && !(body instanceof ArrayBuffer)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const controller = new AbortController();
    const signal = controller.signal;
    let canceled = false;
    const abort = () => { canceled = true; controller.abort(opts.signal.reason); };
    if (opts.signal?.aborted) abort();
    else opts.signal?.addEventListener('abort', abort, { once:true });
    const timeoutMs = opts.timeoutMs || 120000;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    try {
      const resp = await fetch(url, {
        method: opts.method || 'GET',
        headers,
        body,
        cache: 'no-store',
        signal,
      });
      const text = await resp.text();
      let data = {};
      if (text) {
        try { data = JSON.parse(text); } catch { data = { error: text }; }
      }
      if (!resp.ok) {
        const msg = (data && (data.error || data.detail)) || ('HTTP ' + resp.status);
        const error = new Error(String(msg));
        error.status = resp.status;
        error.data = data;
        throw error;
      }
      return { status: resp.status, data, headers: resp.headers };
    } catch (error) {
      // A non-safe method may already have reached the server when the
      // transport fails; surface that uncertainty without retrying automatically.
      if (write && !canceled && !error.status) {
        throw writeResultUnknownError(error, timedOut);
      }
      throw error;
    } finally {
      if (timer) clearTimeout(timer);
      opts.signal?.removeEventListener('abort', abort);
    }
  }

  async function requestBlob(url, options) {
    const opts = options || {};
    const headers = Object.assign({}, opts.headers || {});
    let body = opts.body;
    if (body !== undefined && typeof body !== 'string' && !(body instanceof Blob)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const resp = await fetch(url, {
      method: opts.method || 'GET',
      headers,
      body,
      cache: 'no-store',
    });
    if (!resp.ok) {
      const text = await resp.text();
      let msg = 'HTTP ' + resp.status;
      try {
        const parsed = JSON.parse(text);
        if (parsed && parsed.error) msg = parsed.error;
      } catch {
        if (text) msg = text;
      }
      const err = new Error(String(msg));
      err.status = resp.status;
      throw err;
    }
    return { blob: await resp.blob(), headers: resp.headers };
  }

  function formatTime(value) {
    if (!value && value !== 0) return '—';
    const d = typeof value === 'number'
      ? new Date(value > 1e12 ? value : value * 1000)
      : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d);
  }

  function formatBytes(n) {
    const num = Number(n);
    if (!Number.isFinite(num) || num < 0) return '—';
    if (num < 1024) return num + ' B';
    if (num < 1048576) return (num / 1024).toFixed(1) + ' KB';
    if (num < 1073741824) return (num / 1048576).toFixed(2) + ' MB';
    return (num / 1073741824).toFixed(2) + ' GB';
  }

  function bindListSearch(input, apply, {onInput} = {}) {
    let timer, composing = false;
    const cancel = () => { clearTimeout(timer); timer = null; };
    const flush = () => {
      cancel();
      if (!composing && input.isConnected) apply(input.value);
    };
    const schedule = event => {
      cancel();
      if (!composing && !event.isComposing) {
        if (onInput) onInput(input.value, event);
        timer = setTimeout(flush, 120);
      }
    };
    input.addEventListener('compositionstart', () => { composing = true; cancel(); });
    input.addEventListener('compositionend', () => { composing = false; flush(); });
    input.addEventListener('input', schedule);
    input.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.isComposing) flush(); });
    return { cancel };
  }

  function userPath(user, resource) {
    if(typeof user!=='string' || !user)throw Error('无法确定目标用户');
    if(typeof resource!=='string' || !resource.startsWith('/') || resource.startsWith('//'))throw Error('无效的用户资源路径');
    return '/users/'+encodeURIComponent(user)+resource;
  }
  function userClient(user, headers) {
    const options=opts=>({...opts,headers:{...(typeof headers==='function'?headers():headers),...opts?.headers}});
    return {path:resource=>userPath(user,resource),
      json:(resource,opts)=>requestJSON(userPath(user,resource),options(opts)),
      blob:(resource,opts)=>requestBlob(userPath(user,resource),options(opts))};
  }

  function setupColumnResizers() {
    const appearance = window.VBGLAppearance;
    if (!appearance || typeof appearance.columnView !== 'function') return;
    const sideOrder = ['left', 'center', 'right'];
    const layouts = appearance.columnLayouts();
    const handlesSpecs = [
      { side:'left', edge:'left', coefficient:-2 },
      { side:'center', edge:'left-center', coefficient:-2 },
      { side:'center', edge:'center-right', coefficient:2 },
      { side:'right', edge:'right', coefficient:2 },
    ];
    const seen = new WeakSet();
    const entries = [];

    function active(entry) {
      return window.matchMedia(entry.layout.media).matches;
    }

    function tracksOf(entry) {
      if (!active(entry) || !entry.container.getClientRects().length) return null;
      const style = getComputedStyle(entry.container);
      const tracks = style.gridTemplateColumns.split(/\s+/)
        .filter(token => token.endsWith('px')).map(parseFloat);
      if (style.display !== 'grid' || tracks.length !== 3 || !tracks.every(width => width > 0)) return null;
      const lanes = [...entry.container.children].filter(child => !child.classList.contains('rv-column-resizer'));
      if (lanes.length !== 3) return null;
      const paddings = lanes.map(lane => {
        const laneStyle = getComputedStyle(lane);
        return { left:parseFloat(laneStyle.paddingLeft) || 0, right:parseFloat(laneStyle.paddingRight) || 0 };
      });
      return { tracks, gap: parseFloat(style.columnGap) || 0, paddings };
    }

    function refresh(entry) {
      const measured = tracksOf(entry);
      if (!measured) {
        entry.handles.forEach(handle => { handle.hidden = true; });
        return;
      }
      const { tracks, gap, paddings } = measured;
      const starts = [0, tracks[0] + gap, tracks[0] + gap + tracks[1] + gap];
      const cardLeft = index => starts[index] + paddings[index].left;
      const cardRight = index => starts[index] + tracks[index] - paddings[index].right;
      const points = [
        cardLeft(0),
        (cardRight(0) + cardLeft(1)) / 2,
        (cardRight(1) + cardLeft(2)) / 2,
        cardRight(2),
      ];
      entry.handles.forEach((handle, index) => {
        handle.hidden = false;
        handle.style.left = 'min(' + points[index] + 'px, 100%)';
        const trackIndex = sideOrder.indexOf(handlesSpecs[index].side);
        const width = tracks[trackIndex] - paddings[trackIndex].left - paddings[trackIndex].right;
        handle.setAttribute('aria-valuenow', String(Math.round(width)));
      });
    }

    function schedule() {
      entries.forEach(entry => {
        if (entry.container.isConnected) refresh(entry);
        else {
          entry.observer.disconnect();
          entry.contentObserver.disconnect();
        }
      });
    }

    function setHandleWidth(entry, spec, target, persist) {
      const layout = entry.layout.name;
      const view = appearance.columnView(layout);
      if (!view) return false;
      const limits = appearance.columnLimits(layout, spec.side);
      const others = sideOrder.filter(side => side !== spec.side)
        .reduce((sum, side) => sum + view.widths[side], 0);
      const maxWidth = Math.max(limits.min, Math.min(limits.max,
        Math.floor(view.available - view.inset - others)));
      const value = Math.max(limits.min, Math.min(maxWidth, Math.round(target)));
      const current = Math.round(view.widths[spec.side]);
      if (value === current) return false;
      const desired = view.desired;
      const frozen = sideOrder.some(side => desired[side] !== Math.round(view.widths[side]));
      const widths = frozen
        ? {
          ...Object.fromEntries(sideOrder.map(side => [side, Math.round(view.widths[side])])),
          [spec.side]:value,
        }
        : { [spec.side]:value };
      if (persist) appearance.setColumnWidths(layout, widths);
      else appearance.previewColumnWidths(layout, widths);
      refresh(entry);
      return true;
    }

    function bind(entry, handle, spec) {
      handle.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !event.isPrimary) return;
        const view = appearance.columnView(entry.layout.name);
        if (!view) return;
        event.preventDefault();
        event.stopPropagation();
        const startX = event.clientX;
        const startWidth = view.widths[spec.side];
        let lastTarget = null, changed = false;
        const signal = new AbortController();
        handle.classList.add('is-dragging');
        document.documentElement.classList.add('rv-column-resizing');
        try { handle.setPointerCapture(event.pointerId); } catch {}
        const finish = () => {
          signal.abort();
          if (changed) appearance.commitColumnWidths();
          handle.classList.remove('is-dragging');
          document.documentElement.classList.remove('rv-column-resizing');
          schedule();
          refresh(entry);
        };
        window.addEventListener('pointermove', move => {
          const target = Math.round(startWidth + spec.coefficient * (move.clientX - startX));
          if (target === lastTarget) return;
          lastTarget = target;
          changed = setHandleWidth(entry, spec, target, false) || changed;
        }, { signal: signal.signal });
        window.addEventListener('pointerup', finish, { signal: signal.signal });
        window.addEventListener('pointercancel', finish, { signal: signal.signal });
      });

      handle.addEventListener('dblclick', event => {
        event.preventDefault();
        event.stopPropagation();
        appearance.resetColumnWidth(entry.layout.name, spec.side);
        refresh(entry);
      });

      handle.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Home') {
          appearance.resetColumnWidth(entry.layout.name, spec.side);
          refresh(entry);
          return;
        }
        const view = appearance.columnView(entry.layout.name);
        if (!view) return;
        const step = (event.shiftKey ? 40 : 16) * (event.key === 'ArrowRight' ? 1 : -1);
        setHandleWidth(entry, spec, Math.round(view.widths[spec.side] + spec.coefficient * step), true);
      });
    }

    function mount(container, layout) {
      if (seen.has(container)) return;
      seen.add(container);
      container.classList.add('rv-column-resizable');
      container.dataset.columnLayout = layout.name;
      const handles = handlesSpecs.map((spec, index) => {
        const handle = document.createElement('div');
        handle.className = 'rv-column-resizer';
        handle.hidden = true;
        handle.tabIndex = 0;
        handle.setAttribute('role', 'separator');
        handle.setAttribute('aria-orientation', 'vertical');
        handle.setAttribute('aria-label', '调整' + layout.labels[spec.side]);
        handle.title = '拖动调整' + layout.labels[spec.side] + '，双击恢复默认';
        handle.dataset.columnKey = spec.side;
        handle.dataset.columnEdge = spec.edge;
        handle.dataset.columnHandle = String(index + 1);
        const limits = appearance.columnLimits(layout.name, spec.side);
        handle.setAttribute('aria-valuemin', String(limits.min));
        handle.setAttribute('aria-valuemax', String(limits.max));
        return handle;
      });
      const entry = {
        container,
        layout,
        handles,
        observer: new ResizeObserver(schedule),
        contentObserver: null,
      };
      entry.contentObserver = new MutationObserver(() => {
        if (handles.every(handle => handle.parentNode === container)) return;
        handles.forEach(handle => container.append(handle));
        schedule();
      });
      handles.forEach((handle, index) => bind(entry, handle, handlesSpecs[index]));
      entries.push(entry);
      entry.observer.observe(container);
      entry.contentObserver.observe(container, { childList:true });
      handles.forEach(handle => container.append(handle));
      refresh(entry);
    }

    layouts.forEach(layout => {
      document.querySelectorAll(layout.selector).forEach(container => mount(container, layout));
    });
    window.addEventListener('resize', schedule, { passive:true });
    window.addEventListener('vbgl:column-widths', schedule);
  }
  window.VBGLCommon = {
    bindListSearch,
    userPath,
    userClient,
    byId,
    make,
    clear,
    escapeHtml,
    isPlainObject,
    jsonClone,
    deepEqual,
    deepGet,
    deepSet,
    closeAccountPopover,
    loadUserSession,
    saveUserSession,
    clearUserSession,
    loadAdminSession,
    saveAdminSession,
    clearAdminSession,
    setAccountMenuState,
    triggerAccountLogout,
    toast,
    notifyRegistrySave,
    copyText,
    downloadBlob,
    sha256Hex,
    computePwdHash,
    computeStoredPasswordHash,
    virtuosoReloadErrorMessage,
    makeBasicAuth,
    generateVbglToken,
    vbglTokenHint,
    validateUserName,
    attachAgentShortcut,
    words,
    validateIdentifier,
    validDirectory,
    openModal,
    requestModalClose,
    closeModal,
    confirmAction,
    openSafetyDownloadModal,
    requestJSON,
    requestBlob,
    formatTime,
    formatBytes,
  };

  function setupControlCommon() {
    mountTopbarAccountMenu();
    initializeSessionSync();
    setupColumnResizers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupControlCommon);
  } else {
    setupControlCommon();
  }
})();

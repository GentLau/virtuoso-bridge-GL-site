/* ==========================================================================
   virtuoso-bridge-GL · Shared Control Plane Utilities (Gen 2)
   Theme/Palette (8 schemes), Crypto (Dual SHA-256 & 130-bit VBGL Token),
   Mandatory Security Modals, HTTP Client & Diff Helpers.
   ========================================================================== */
(function () {
  'use strict';

  const ROLE_NAMES = ['gui', 'daemon', 'command', 'file', 'spectre', 'work'];
  const SSH_ROLES = ['gui', 'command', 'file', 'spectre', 'work'];
  const ROLE_LABELS = {
    gui: 'GUI',
    daemon: 'Daemon',
    command: 'Command',
    file: 'File',
    spectre: 'Spectre',
    work: 'Work',
  };
  const ROLE_META = {
    gui: { label: 'GUI', detail: 'Virtuoso X11 图形界面' },
    daemon: { label: 'Daemon', detail: 'SKILL 与 VBD 通道' },
    command: { label: 'Command', detail: '通用命令与 Calibre' },
    file: { label: 'File', detail: 'Virtuoso 侧文件端点' },
    spectre: { label: 'Spectre', detail: 'Spectre 仿真与波形' },
    work: { label: 'Work', detail: '用户工作目录' },
  };
  const PALETTES = [
    { id: 'legacy', name: '经典蓝紫' },
    { id: 'silicon', name: '晶圆暖石' },
    { id: 'edagreen', name: '示波翠磷' },
    { id: 'porcelain', name: '极简墨白' },
  ];
  const PALETTE_KEY = 'vbgl.control.palette';
  const THEME_KEY = 'vbgl.control.theme';
  const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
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

  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }
  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch {}
  }

  /* ------------------------------------------------------------------------
     Theme & Palette (4 Palettes × Light/Dark = 8 Schemes)
     ------------------------------------------------------------------------ */
  function withInstantThemeSwitch(fn) {
    const root = document.documentElement;
    root.classList.add('is-theme-switching');
    fn();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => root.classList.remove('is-theme-switching'));
    });
  }

  function syncThemeMeta() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
      if (bg) meta.setAttribute('content', bg);
    }
  }

  function applyTheme(theme, persist) {
    const root = document.documentElement;
    const next = theme === 'dark' ? 'dark' : 'light';
    root.dataset.theme = next;
    if (persist) storageSet(THEME_KEY, next);
    const btn = byId('themeToggle');
    if (btn) {
      btn.textContent = next === 'dark' ? '☀' : '☾';
      btn.setAttribute('aria-label', next === 'dark' ? '切换到亮色' : '切换到暗色');
      btn.title = next === 'dark' ? '切换到亮色' : '切换到暗色';
    }
    syncThemeMeta();
  }

  function applyPalette(palette, persist) {
    const root = document.documentElement;
    const valid = PALETTES.some(p => p.id === palette) ? palette : 'legacy';
    root.dataset.palette = valid;
    if (persist) storageSet(PALETTE_KEY, valid);
    document.querySelectorAll('[data-palette-choice]').forEach(btn => {
      const active = btn.dataset.paletteChoice === valid;
      btn.classList.toggle('is-active', active);
      const mark = btn.querySelector('.palette-check');
      if (mark) mark.textContent = active ? '✓' : '';
    });
    syncThemeMeta();
  }

  function setupThemeAndPalette() {
    const root = document.documentElement;
    const fallbackTheme = root.dataset.themeDefault === 'dark' ? 'dark' : 'light';
    const savedTheme = storageGet(THEME_KEY) || fallbackTheme;
    const savedPalette = storageGet(PALETTE_KEY) || root.dataset.paletteDefault || 'legacy';
    applyPalette(savedPalette, false);
    applyTheme(savedTheme, false);

    const themeBtn = byId('themeToggle');
    if (themeBtn && !themeBtn.dataset.vbglBound) {
      themeBtn.dataset.vbglBound = '1';
      themeBtn.addEventListener('click', () => {
        withInstantThemeSwitch(() => {
          applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
        });
      });
    }

    // Auto-mount compact palette popover next to themeToggle if not already present
    if (themeBtn && themeBtn.parentElement && !byId('paletteWrap')) {
      const wrap = make('div', 'palette-wrap');
      wrap.id = 'paletteWrap';
      const trigger = make('button', 'palette-trigger');
      trigger.type = 'button';
      trigger.id = 'paletteTrigger';
      trigger.title = '选择色彩风格';
      trigger.setAttribute('aria-label', '切换色彩风格');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.43-.18-.83-.44-1.12-.29-.29-.44-.65-.44-1.12a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2Z"/></svg>';

      const menu = make('div', 'palette-menu');
      menu.id = 'paletteMenu';
      menu.hidden = true;
      PALETTES.forEach(p => {
        const opt = make('button', 'palette-option');
        opt.type = 'button';
        opt.dataset.paletteChoice = p.id;
        const sw = make('span', 'palette-swatch');
        sw.dataset.paletteSwatch = p.id;
        const txt = make('span', '', p.name);
        const chk = make('span', 'palette-check', p.id === (root.dataset.palette || 'legacy') ? '✓' : '');
        if (p.id === (root.dataset.palette || 'legacy')) opt.classList.add('is-active');
        opt.append(sw, txt, chk);
        opt.addEventListener('click', () => {
          withInstantThemeSwitch(() => applyPalette(p.id, true));
          menu.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
        });
        menu.appendChild(opt);
      });

      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const acctPop = byId('acctPopover');
        const acctTrig = byId('acctTrigger');
        if (acctPop && !acctPop.hidden) {
          acctPop.hidden = true;
          if (acctTrig) acctTrig.setAttribute('aria-expanded', 'false');
        }
        const nextOpen = menu.hidden;
        menu.hidden = !nextOpen;
        trigger.setAttribute('aria-expanded', String(nextOpen));
      });
      document.addEventListener('click', (e) => {
        if (!wrap.contains(e.target) && !menu.hidden) {
          menu.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
        }
      });
      wrap.append(trigger, menu);
      themeBtn.parentElement.insertBefore(wrap, themeBtn);
    }

    mountTopbarAccountMenu();
  }

  /* ------------------------------------------------------------------------
     Unified Tab-Scoped User Session & Top-Right Account Control
     - Guest state: clean "登录 / 注册" button linking to /register (no admin!)
     - Logged-in state: avatar, account destinations and logout.
     - Never shown on /admin (operator console is completely separate).
     ------------------------------------------------------------------------ */
  const SESSION_KEY = 'vbgl.control.session';
  const accountMenuState = {
    loggedIn: false,
    user: '',
    onLogout: null,
  };

  function loadUserSession() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.authHeader && parsed.user) return parsed;
    } catch (_) {}
    return null;
  }

  function saveUserSession(sess) {
    if (!sess || !sess.authHeader || !sess.user) return;
    const payload = {
      user: String(sess.user),
      authHeader: String(sess.authHeader),
      authMode: String(sess.authMode || 'basic'),
    };
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch (_) {}
    setAccountMenuState({
      loggedIn: true,
      user: payload.user,
      onLogout: accountMenuState.onLogout,
    });
  }

  function clearUserSession() {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
    setAccountMenuState({ loggedIn: false, user: '', onLogout: null });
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
      const palMenu = byId('paletteMenu');
      const palTrig = byId('paletteTrigger');
      if (palMenu && !palMenu.hidden) {
        palMenu.hidden = true;
        if (palTrig) palTrig.setAttribute('aria-expanded', 'false');
      }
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

  function mountTopbarAccountMenu() {
    if (currentPageKey() === 'admin') return; // Admin console is separate from user account menu
    const actions = document.querySelector('.topbar-actions');
    if (!actions || byId('acctMenuWrap')) return;

    const wrap = make('div', 'acct-menu-wrap control-only');
    wrap.id = 'acctMenuWrap';

    document.addEventListener('click', (e) => {
      const pop = byId('acctPopover');
      const trigger = byId('acctTrigger');
      if (pop && !wrap.contains(e.target) && !pop.hidden) {
        pop.hidden = true;
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      }
    });

    document.addEventListener('keydown', (e) => {
      const pop = byId('acctPopover');
      const trigger = byId('acctTrigger');
      if (e.key === 'Escape' && pop && !pop.hidden) {
        pop.hidden = true;
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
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

  // 3-前端.md §2: VBGL- + 26 uppercase chars (A-Z minus I/O + 2-9), 130 bit CSPRNG entropy
  async function generateVbglToken(userContext) {
    const rand = new Uint8Array(26);
    window.crypto.getRandomValues(rand);
    const ctxHash = await sha256Hex('vbgl-gen2|' + String(userContext || '') + '|' + Date.now() + '|' + rand.join(','));
    let token = 'VBGL-';
    for (let i = 0; i < 26; i += 1) {
      const mix = rand[i] ^ parseInt(ctxHash.slice((i * 2) % 62, ((i * 2) % 62) + 2), 16);
      token += TOKEN_ALPHABET[mix & 31];
    }
    return token;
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

  function validateIdentifier(raw) {
    const val = String(raw || '');
    if (!IDENT_RE.test(val)) {
      return '1–64 个字符，仅允许字母、数字、点、下划线与连字符，且以字母或数字开头';
    }
    return '';
  }

  // 3-前端.md §2.2: a custom token is allowed, but only behind the leak-risk warning.
  function validateCustomToken(value) {
    const raw = String(value === undefined || value === null ? '' : value);
    if (!raw) return '请输入自定义 Token';
    if (raw.length < 8 || raw.length > 128) return '自定义 Token 需为 8–128 个字符';
    if (!/^[!-~]+$/.test(raw)) return '自定义 Token 仅允许可见 ASCII 字符（不含空格）';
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
      root.addEventListener('click', (e) => {
        if (e.target === root) closeModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !root.hidden) closeModal();
      });
      document.body.appendChild(root);
    }
    return root;
  }

  function openModal(html, opts) {
    const root = ensureModalRoot();
    const card = byId('vbglModalCard');
    card.className = 'modal-card' + (opts && opts.wide ? ' is-wide' : '');
    card.innerHTML = html;
    root.hidden = false;
    return card;
  }

  function closeModal() {
    const root = byId('vbglModalRoot');
    if (!root) return;
    root.hidden = true;
    const card = byId('vbglModalCard');
    if (card) card.innerHTML = '';
  }

  function openSafetyDownloadModal({ title, filename, warningHtml, checkText, onConfirm, onCancel }) {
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

  async function openTokenIssuerModal({
    kind,
    user,
    daemonId,
    rotating = false,
    endsSession = false,
    source = 'auto',
    onSubmitHash,
  }) {
    const isManage = kind === 'manage';
    const title = isManage
      ? (rotating ? '轮换用户管理 Token' : '生成用户管理 Token')
      : `${rotating ? '轮换' : '生成'}业务 Token · ${daemonId}`;
    const filename = isManage
      ? `VBGL-managetoken-${user || 'user'}.txt`
      : `VBGL-token-${user || 'user'}-${daemonId}.txt`;
    let sourceMode = source === 'custom' ? 'custom' : 'auto';
    let raw = sourceMode === 'custom'
      ? ''
      : await generateVbglToken((user || '') + ':' + (daemonId || 'manage'));

    openModal(`
      <div class="modal-head">
        <div>
          <p class="eyebrow" lang="en">${isManage ? 'Account Token' : 'Instance Token'}</p>
          <h3>${escapeHtml(title)}</h3>
        </div>
        <button class="btn btn-sm btn-ghost" type="button" id="tokDlgClose">✕</button>
      </div>
      <div class="modal-body">
        ${rotating ? `<div class="token-issuer-warning">保存后旧 Token 立即失效。${endsSession ? '当前会话使用这个 Token，保存后需要重新登录。' : ''}</div>` : ''}
        <div class="mode-switch" style="margin-bottom:0" role="group" aria-label="Token 来源">
          <button class="${sourceMode === 'auto' ? 'is-active' : ''}" type="button" id="tokSrcAutoBtn" aria-pressed="${sourceMode === 'auto'}">自动生成（推荐）</button>
          <button class="${sourceMode === 'custom' ? 'is-active' : ''}" type="button" id="tokSrcCustomBtn" aria-pressed="${sourceMode === 'custom'}">自定义</button>
        </div>
        <div class="token-secret" id="tokAutoBlock"${sourceMode === 'custom' ? ' hidden' : ''}>
          <div class="token-secret-head">
            <span>新 Token</span>
            <button class="btn btn-sm btn-ghost" type="button" id="tokRegenBtn">重新生成</button>
          </div>
          <code id="tokVal">${escapeHtml(raw)}</code>
        </div>
        <div class="token-issuer-warning" id="tokCustomWarn" role="alert"${sourceMode === 'custom' ? '' : ' hidden'}>自定义 token 有泄露风险，推荐自动生成</div>
        <div class="field" id="tokCustomField"${sourceMode === 'custom' ? '' : ' hidden'}>
          <label for="tokCustomInput">自定义 Token</label>
          <input id="tokCustomInput" class="mono" type="text" maxlength="128" autocomplete="off" spellcheck="false" placeholder="输入自定义 Token">
          <p class="field-help">8–128 位可见 ASCII 字符（不含空格），仅在本地计算哈希。</p>
        </div>
        <p class="token-secret-help">仅显示这一次，请复制或下载后保存。</p>
        <div class="token-secret-actions">
          <button class="btn btn-secondary" type="button" id="tokCopyBtn">复制</button>
          <button class="btn btn-secondary" type="button" id="tokDownloadBtn">下载</button>
        </div>
        <div id="tokErr" class="notice is-danger" hidden></div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-secondary" type="button" id="tokCancelBtn">取消</button>
        <button class="btn btn-primary" type="button" id="tokSubmitBtn">${rotating ? '轮换并保存' : '生成并保存'}</button>
      </div>
    `);

    const errBox = byId('tokErr');
    const customInput = byId('tokCustomInput');
    const customWarn = byId('tokCustomWarn');
    const customField = byId('tokCustomField');

    function setSource(next) {
      sourceMode = next === 'custom' ? 'custom' : 'auto';
      const custom = sourceMode === 'custom';
      byId('tokAutoBlock').hidden = custom;
      customWarn.hidden = !custom;
      customField.hidden = !custom;
      byId('tokSrcAutoBtn').classList.toggle('is-active', !custom);
      byId('tokSrcAutoBtn').setAttribute('aria-pressed', String(!custom));
      byId('tokSrcCustomBtn').classList.toggle('is-active', custom);
      byId('tokSrcCustomBtn').setAttribute('aria-pressed', String(custom));
      errBox.hidden = true;
      if (custom) customInput.focus();
    }

    function candidateRaw() {
      if (sourceMode === 'custom') {
        const error = validateCustomToken(customInput.value);
        if (error) {
          errBox.textContent = error;
          errBox.hidden = false;
          return '';
        }
        return customInput.value;
      }
      return raw;
    }

    byId('tokDlgClose').addEventListener('click', closeModal);
    byId('tokCancelBtn').addEventListener('click', closeModal);
    byId('tokSrcAutoBtn').addEventListener('click', async () => {
      if (!raw) {
        raw = await generateVbglToken((user || '') + ':' + (daemonId || 'manage'));
        byId('tokVal').textContent = raw;
      }
      setSource('auto');
    });
    byId('tokSrcCustomBtn').addEventListener('click', () => setSource('custom'));
    customInput.addEventListener('input', () => { errBox.hidden = true; });
    byId('tokRegenBtn').addEventListener('click', async () => {
      raw = await generateVbglToken((user || '') + ':' + (daemonId || 'manage'));
      byId('tokVal').textContent = raw;
    });
    byId('tokCopyBtn').addEventListener('click', () => {
      const value = candidateRaw();
      if (value) copyText(value, 'Token');
    });
    byId('tokDownloadBtn').addEventListener('click', () => {
      const value = candidateRaw();
      if (!value) return;
      downloadBlob(filename, value + '\n');
      toast('已下载 ' + filename, 'success');
    });
    byId('tokSubmitBtn').addEventListener('click', async () => {
      const value = candidateRaw();
      if (!value) return;
      const btn = byId('tokSubmitBtn');
      btn.disabled = true;
      errBox.hidden = true;
      try {
        await onSubmitHash('sha256:' + await sha256Hex(value), value);
        closeModal();
      } catch (err) {
        errBox.textContent = err.message || '保存失败';
        errBox.hidden = false;
        btn.disabled = false;
      }
    });
    setSource(sourceMode);
  }

  /* ------------------------------------------------------------------------
     HTTP Client
     ------------------------------------------------------------------------ */
  async function requestJSON(url, options) {
    const opts = options || {};
    const headers = Object.assign({ Accept: 'application/json' }, opts.headers || {});
    let body = opts.body;
    if (body !== undefined && typeof body !== 'string' && !(body instanceof Blob) && !(body instanceof ArrayBuffer)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const controller = new AbortController();
    const signal = controller.signal;
    const abort = () => controller.abort(opts.signal.reason);
    if (opts.signal?.aborted) abort();
    else opts.signal?.addEventListener('abort', abort, { once:true });
    const timeoutMs = opts.timeoutMs || 120000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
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

  const COMMAND_LIMITS = [
    {key:'late_result_hard_timeout_seconds',label:'超时后回收窗口（秒）',min:1,max:86400,readonly:false},
    {key:'late_result_max_slots',label:'迟到回收槽上限',min:1,max:64,readonly:true},
    {key:'late_result_max_output_bytes',label:'命令输出上限（字节）',min:4096,max:67108864,readonly:true},
  ];
  function commandLimitFields(values, {admin=false, inherited=null, idPrefix='command',pending=false}={}) {
    return COMMAND_LIMITS.map(field=>{
      const own=values?.[field.key],base=inherited?.[field.key],locked=field.readonly && !admin;
      const effective=own ?? base;
      const id=idPrefix+'-'+field.key;
      return '<label class="field" for="'+id+'"><span>'+field.label+(locked?' <span class="perm-tag">只读</span>':'')+'</span>'+
        '<input id="'+id+'" class="mono" type="number" step="1" min="'+field.min+'" max="'+field.max+'" data-command-limit="'+field.key+'"'+
        (locked?' disabled':'')+(pending && !locked?' data-edit="roles.command.'+field.key+'" data-type="strict-int"':'')+
        ' value="'+escapeHtml((locked?effective:own) ?? '')+'" placeholder="'+escapeHtml(inherited?'继承：'+(base ?? '未返回'):'未返回')+'">'+
        (inherited && locked?'<small class="field-help">'+(own==null?'继承用户默认':'实例覆盖')+'</small>':'')+'</label>';
    }).join('');
  }
  function commandLimitError(key,value) {
    const field=COMMAND_LIMITS.find(field=>field.key===key);
    if(!field || value===null || value===undefined || value==='')return '';
    const number=Number(value);
    return Number.isInteger(number) && number>=field.min && number<=field.max?'':field.label+'须为 '+field.min+'–'+field.max+' 的整数';
  }

  function transferLimitError(value, inherit=false) {
    if(inherit && (value===null || value===''))return '';
    const number=Number(value);
    if(!Number.isInteger(number) || number<=0)return '文件传输限额须为正整数（字节）';
    return Number.isSafeInteger(number)?'':'文件传输限额超出页面可精确保存的范围';
  }
  function formatTransferBytes(value) {
    if(value===null || value===undefined || value==='' || transferLimitError(value))return '未设置';
    const number=Number(value),units=['B','KiB','MiB','GiB','TiB','PiB'];
    const index=Math.min(Math.floor(Math.log2(number)/10),units.length-1),amount=number/1024**index;
    return (Number.isInteger(amount)?amount:amount.toFixed(2))+' '+units[index];
  }

  function bindListSearch(input, apply) {
    let timer, composing = false;
    const cancel = () => { clearTimeout(timer); timer = null; };
    const flush = () => {
      cancel();
      if (!composing && input.isConnected) apply(input.value);
    };
    const schedule = event => {
      cancel();
      if (!composing && !event.isComposing) timer = setTimeout(flush, 120);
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

  window.VBGLCommon = {
    bindListSearch,
    userPath,
    userClient,
    COMMAND_LIMITS,
    commandLimitFields,
    commandLimitError,
    transferLimitError,
    formatTransferBytes,
    ROLE_NAMES,
    SSH_ROLES,
    ROLE_LABELS,
    ROLE_META,
    PALETTES,
    byId,
    make,
    clear,
    escapeHtml,
    isPlainObject,
    jsonClone,
    deepEqual,
    deepGet,
    deepSet,
    storageGet,
    storageSet,
    applyTheme,
    applyPalette,
    setupThemeAndPalette,
    setupTheme: setupThemeAndPalette,
    loadUserSession,
    saveUserSession,
    clearUserSession,
    setAccountMenuState,
    triggerAccountLogout,
    toast,
    copyText,
    downloadBlob,
    sha256Hex,
    computePwdHash,
    computeStoredPasswordHash,
    makeBasicAuth,
    generateVbglToken,
    validateCustomToken,
    validateUserName,
    validateIdentifier,
    openModal,
    closeModal,
    openSafetyDownloadModal,
    openTokenIssuerModal,
    requestJSON,
    requestBlob,
    formatTime,
    formatBytes,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupThemeAndPalette);
  } else {
    setupThemeAndPalette();
  }
})();

/* ==========================================================================
   virtuoso-bridge-GL · Unified Front-End Appearance
   Single owner of the local appearance preference, first-paint application
   and the shared topbar panel. Home is intentionally not wired to this module.
   ========================================================================== */
(function () {
  'use strict';

  const APPEARANCE_KEY = 'vbgl.ui.appearance';
  const HEX_COLOR = /^#[0-9a-f]{6}$/i;
  const PALETTES = Object.freeze([
    { id: 'legacy', name: '经典蓝紫' },
    { id: 'silicon', name: '晶圆暖石' },
    { id: 'edagreen', name: '示波翠磷' },
    { id: 'porcelain', name: '极简墨白' },
  ]);
  const PALETTE_IDS = new Set(PALETTES.map(palette => palette.id));
  const MODES = Object.freeze(['light', 'dark']);
  const SEED_FIELDS = Object.freeze(['bg', 'card', 'ink', 'primary', 'secondary', 'button']);
  const SEED_LABELS = Object.freeze({
    bg: '页面底色',
    card: '卡片面',
    ink: '主文字',
    primary: '主强调色',
    secondary: '副强调色',
    button: '主按钮底色',
  });
  const COLUMN_SIDES = Object.freeze(['left', 'center', 'right']);
  const CLASSIC_COLUMN_PADDING = 10;
  const CLASSIC_COLUMN_DEFAULTS = Object.freeze({ left: 230, center: 908, right: 230 });
  const COLUMN_LAYOUTS = Object.freeze({
    workspace: Object.freeze({
      selector: '#adminWorkspace, #accountWorkspace',
      media: '(min-width: 1024px)',
      gap: 0,
      paddingInline: CLASSIC_COLUMN_PADDING,
      flex: 'center',
      defaults: CLASSIC_COLUMN_DEFAULTS,
      limits: Object.freeze({
        left: Object.freeze({ min: 160, max: 520 }),
        center: Object.freeze({ min: 480, max: 2200 }),
        right: Object.freeze({ min: 180, max: 480 }),
      }),
      labels: Object.freeze({ left: '左栏宽度', center: '中栏宽度', right: '右栏宽度' }),
    }),
    collab: Object.freeze({
      selector: '#collabDesk, .guide-shell',
      media: '(min-width: 1024px)',
      gap: 0,
      paddingInline: CLASSIC_COLUMN_PADDING,
      flex: 'center',
      defaults: CLASSIC_COLUMN_DEFAULTS,
      limits: Object.freeze({
        left: Object.freeze({ min: 180, max: 560 }),
        center: Object.freeze({ min: 480, max: 2200 }),
        right: Object.freeze({ min: 180, max: 480 }),
      }),
      labels: Object.freeze({ left: '左栏宽度', center: '中栏宽度', right: '右栏宽度' }),
    }),
    mail: Object.freeze({
      selector: '#mailWorkspace',
      media: '(min-width: 1121px)',
      gap: 0,
      paddingInline: CLASSIC_COLUMN_PADDING,
      flex: 'right',
      defaults: Object.freeze({ left: 310, center: 350, right: 792 }),
      limits: Object.freeze({
        left: Object.freeze({ min: 220, max: 480 }),
        center: Object.freeze({ min: 260, max: 640 }),
        right: Object.freeze({ min: 360, max: 2200 }),
      }),
      labels: Object.freeze({ left: '左栏宽度', center: '列表栏宽度', right: '阅读栏宽度' }),
    }),
  });
  const DEFAULT_APPEARANCE = Object.freeze({
    theme: 'light',
    palette: 'legacy',
    custom: null,
    maskOpacity: 56,
    maskBlur: 0,
    topbarBlur: 0,
    columns: null,
  });
  const INK_MIN_CONTRAST = 4.5;
  const PRIMARY_MIN_CONTRAST = 3;
  const PRIMARY_WARN_CONTRAST = 4.5;
  const LIGHT_SURFACE_MIN_LUMINANCE = 0.5;
  const DARK_SURFACE_MAX_LUMINANCE = 0.2;

  const root = document.documentElement;
  const storageSet = (key, value) => {
    try { window.localStorage.setItem(key, value); } catch {}
  };

  function normalizeHex(value) {
    return typeof value === 'string' && HEX_COLOR.test(value) ? value.toLowerCase() : null;
  }

  function modeLabel(mode) {
    return mode === 'light' ? '亮色' : '暗色';
  }

  function linearChannel(channel) {
    return channel <= 0.04045
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  }

  function relativeLuminance(hex) {
    const red = parseInt(hex.slice(1, 3), 16) / 255;
    const green = parseInt(hex.slice(3, 5), 16) / 255;
    const blue = parseInt(hex.slice(5, 7), 16) / 255;
    return 0.2126 * linearChannel(red)
      + 0.7152 * linearChannel(green)
      + 0.0722 * linearChannel(blue);
  }

  function contrastRatio(first, second) {
    const a = relativeLuminance(first);
    const b = relativeLuminance(second);
    const lighter = Math.max(a, b);
    const darker = Math.min(a, b);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function buttonColors(button) {
    const luminance = relativeLuminance(button);
    const whiteContrast = 1.05 / (luminance + 0.05);
    const blackContrast = (luminance + 0.05) / 0.05;
    return whiteContrast >= blackContrast
      ? { ink: 'var(--white)', shift: 'var(--black)' }
      : { ink: 'var(--black)', shift: 'var(--white)' };
  }

  function normalizeSeedSet(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (Object.keys(raw).length !== SEED_FIELDS.length) return null;
    const seeds = {};
    for (const field of SEED_FIELDS) {
      const value = normalizeHex(raw[field]);
      if (!value) return null;
      seeds[field] = value;
    }
    return seeds;
  }

  function normalizeCustom(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const custom = {};
    for (const mode of MODES) {
      const seeds = normalizeSeedSet(raw[mode]);
      if (!seeds) return null;
      custom[mode] = seeds;
    }
    return custom;
  }

  function validateCustom(custom) {
    const errors = [];
    const warnings = [];
    if (!custom || typeof custom !== 'object' || Array.isArray(custom)) {
      return { errors: ['自定义主题缺少亮/暗种子色。'], warnings };
    }
    for (const mode of MODES) {
      const label = modeLabel(mode);
      const seeds = custom[mode];
      if (!seeds || typeof seeds !== 'object' || Array.isArray(seeds)) {
        errors.push(`${label}模式缺少 6 个基础色。`);
        continue;
      }
      let complete = true;
      for (const field of SEED_FIELDS) {
        if (!normalizeHex(seeds[field])) {
          complete = false;
          errors.push(`${label}模式的${SEED_LABELS[field]}格式必须为 #rrggbb。`);
        }
      }
      if (!complete) continue;

      const bgLuminance = relativeLuminance(seeds.bg);
      const cardLuminance = relativeLuminance(seeds.card);
      const inkLuminance = relativeLuminance(seeds.ink);
      if (mode === 'light') {
        if (bgLuminance < LIGHT_SURFACE_MIN_LUMINANCE) {
          errors.push(`${label}模式：页面底色需保持浅表面区间（相对亮度需 ≥ ${LIGHT_SURFACE_MIN_LUMINANCE.toFixed(2)}）。`);
        }
        if (cardLuminance < LIGHT_SURFACE_MIN_LUMINANCE) {
          errors.push(`${label}模式：卡片面需保持浅表面区间（相对亮度需 ≥ ${LIGHT_SURFACE_MIN_LUMINANCE.toFixed(2)}）。`);
        }
        if (inkLuminance >= Math.min(bgLuminance, cardLuminance)) {
          errors.push(`${label}模式：主文字需明显暗于页面底色与卡片面（当前相对亮度 ${inkLuminance.toFixed(2)}）。`);
        }
      } else {
        if (bgLuminance > DARK_SURFACE_MAX_LUMINANCE) {
          errors.push(`${label}模式：页面底色需保持深表面区间（相对亮度需 ≤ ${DARK_SURFACE_MAX_LUMINANCE.toFixed(2)}）。`);
        }
        if (cardLuminance > DARK_SURFACE_MAX_LUMINANCE) {
          errors.push(`${label}模式：卡片面需保持深表面区间（相对亮度需 ≤ ${DARK_SURFACE_MAX_LUMINANCE.toFixed(2)}）。`);
        }
        if (inkLuminance <= Math.max(bgLuminance, cardLuminance)) {
          errors.push(`${label}模式：主文字需明显亮于页面底色与卡片面（当前相对亮度 ${inkLuminance.toFixed(2)}）。`);
        }
      }

      const inkPairs = [['页面底色', seeds.bg], ['卡片面', seeds.card]];
      for (const [surfaceLabel, surface] of inkPairs) {
        const ratio = contrastRatio(seeds.ink, surface);
        if (ratio < INK_MIN_CONTRAST) {
          errors.push(`${label}模式：主文字与${surfaceLabel}对比度不足（${ratio.toFixed(2)}:1，需 ≥ ${INK_MIN_CONTRAST.toFixed(1)}:1）。`);
        }
      }

      for (const [surfaceLabel, surface] of inkPairs) {
        const ratio = contrastRatio(seeds.primary, surface);
        if (ratio < PRIMARY_MIN_CONTRAST) {
          errors.push(`${label}模式：主强调色与${surfaceLabel}对比度不足（${ratio.toFixed(2)}:1，需 ≥ ${PRIMARY_MIN_CONTRAST.toFixed(1)}:1）。`);
        } else if (ratio < PRIMARY_WARN_CONTRAST) {
          warnings.push(`${label}模式：主强调色与${surfaceLabel}对比度偏低（${ratio.toFixed(2)}:1，建议 ≥ ${PRIMARY_WARN_CONTRAST.toFixed(1)}:1）。`);
        }
      }
    }
    return { errors, warnings };
  }

  function normalizeAppearance(raw) {
    const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const maskBlur = Number.isInteger(value.maskBlur)
      && value.maskBlur >= 0 && value.maskBlur <= 16
      ? value.maskBlur : DEFAULT_APPEARANCE.maskBlur;
    const topbarBlur = Number.isInteger(value.topbarBlur)
      && value.topbarBlur >= 0 && value.topbarBlur <= 16
      ? value.topbarBlur : DEFAULT_APPEARANCE.topbarBlur;

    const customShape = normalizeCustom(value.custom);
    const validCustom = customShape && validateCustom(customShape).errors.length === 0
      ? customShape : null;
    let palette = PALETTE_IDS.has(value.palette) || value.palette === 'custom'
      ? value.palette : DEFAULT_APPEARANCE.palette;
    if (palette === 'custom' && !validCustom) palette = DEFAULT_APPEARANCE.palette;

    const appearance = {
      theme: value.theme === 'light' || value.theme === 'dark'
        ? value.theme : DEFAULT_APPEARANCE.theme,
      palette,
      custom: validCustom,
      maskOpacity: Number.isInteger(value.maskOpacity)
        && value.maskOpacity >= 10 && value.maskOpacity <= 90
        ? value.maskOpacity : DEFAULT_APPEARANCE.maskOpacity,
      maskBlur,
      topbarBlur,
    };
    const columns = normalizeColumns(value.columns);
    if (columns) appearance.columns = columns;
    return appearance;
  }

  function normalizeColumns(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const columns = {};
    for (const [layout, spec] of Object.entries(COLUMN_LAYOUTS)) {
      const value = raw[layout];
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const widths = {};
      for (const side of COLUMN_SIDES) {
        const width = value[side];
        const limits = spec.limits[side];
        if (Number.isInteger(width) && width >= limits.min && width <= limits.max) {
          widths[side] = width;
        }
      }
      if (Object.keys(widths).length) columns[layout] = widths;
    }
    return Object.keys(columns).length ? columns : null;
  }

  function resolveColumnWidths(layout) {
    const spec = COLUMN_LAYOUTS[layout];
    const overrides = state.columns?.[layout] || {};
    return Object.fromEntries(COLUMN_SIDES.map(side => [
      side,
      Number.isInteger(overrides[side]) ? overrides[side] : spec.defaults[side],
    ]));
  }

  function fitColumnWidths(layout, desired, available) {
    const spec = COLUMN_LAYOUTS[layout];
    const viewport = Math.max(0, Math.floor(available));
    const inset = spec.gap * 2 + spec.paddingInline * 2 * COLUMN_SIDES.length;
    const budget = Math.max(0, viewport - inset);
    const widths = { ...desired };
    let sum = COLUMN_SIDES.reduce((total, side) => total + widths[side], 0);
    if (sum <= budget) return { widths, total: sum + inset, available: viewport, paddingInline: spec.paddingInline, inset };

    let remaining = sum - budget;
    const flex = spec.flex;
    const flexCut = Math.min(remaining, widths[flex] - spec.limits[flex].min);
    widths[flex] -= flexCut;
    remaining -= flexCut;

    if (remaining > 0) {
      const secondary = COLUMN_SIDES.filter(side => side !== flex);
      const slack = {};
      let slackTotal = 0;
      for (const side of secondary) {
        slack[side] = Math.max(0, widths[side] - spec.limits[side].min);
        slackTotal += slack[side];
      }
      const toCut = Math.min(remaining, slackTotal);
      let cut = 0;
      for (const side of secondary) {
        const share = Math.min(slack[side], Math.floor(toCut * slack[side] / slackTotal));
        widths[side] -= share;
        cut += share;
      }
      let left = toCut - cut;
      while (left > 0) {
        let progressed = false;
        for (const side of secondary) {
          if (left > 0 && widths[side] > spec.limits[side].min) {
            widths[side] -= 1;
            left -= 1;
            progressed = true;
          }
        }
        if (!progressed) break;
      }
      remaining -= toCut;
    }
    sum = COLUMN_SIDES.reduce((total, side) => total + widths[side], 0);
    return { widths, total: sum + inset, available: viewport, paddingInline: spec.paddingInline, inset };
  }

  function columnTracks(layout, widths) {
    const spec = COLUMN_LAYOUTS[layout];
    const track = side => 'minmax(0, ' + (widths[side] + spec.paddingInline * 2) + 'px)';
    if (layout === 'mail') return COLUMN_SIDES.map(track).join(' ');
    return '[nav] ' + track('left') + ' [main] ' + track('center')
      + ' [actions] ' + track('right');
  }

  function columnAvailableWidth(container) {
    const parent = container.parentElement;
    if (!parent) return null;
    const style = getComputedStyle(parent);
    const width = parent.clientWidth - (parseFloat(style.paddingLeft) || 0)
      - (parseFloat(style.paddingRight) || 0);
    return Math.max(0, Math.floor(width));
  }

  function topbarGutter(candidates) {
    const roots = candidates.filter(candidate =>
      window.matchMedia(candidate.media).matches
      && !candidates.some(other => other.container !== candidate.container
        && other.container.contains(candidate.container)));
    if (!roots.length) return null;
    const fitted = roots[0].fitted;
    const contentWidth = Math.max(0, Math.min(fitted.available, fitted.total) - fitted.paddingInline * 2);
    return Math.max(0, Math.floor((root.clientWidth - contentWidth) / 2));
  }

  function syncTopbarGutter(gutter) {
    const current = root.style.getPropertyValue('--rv-topbar-gutter');
    if (gutter === null) {
      if (current) root.style.removeProperty('--rv-topbar-gutter');
      return;
    }
    const value = gutter + 'px';
    if (current !== value) root.style.setProperty('--rv-topbar-gutter', value);
  }

  let columnGeometryReady = false;
  let columnViews = {};
  let lastColumnSignature = '';
  let columnResizeObserver = null;
  let columnResizeFrame = 0;

  function syncColumnLayouts() {
    if (!columnGeometryReady) return;
    const next = {};
    const topbarCandidates = [];
    for (const [layout, spec] of Object.entries(COLUMN_LAYOUTS)) {
      for (const container of document.querySelectorAll(spec.selector)) {
        const available = columnAvailableWidth(container);
        if (available === null) continue;
        const desired = resolveColumnWidths(layout);
        const fitted = fitColumnWidths(layout, desired, available);
        const tracks = columnTracks(layout, fitted.widths);
        if (container.style.getPropertyValue('--rv-column-tracks') !== tracks) {
          container.style.setProperty('--rv-column-tracks', tracks);
        }
        const total = fitted.total + 'px';
        if (container.style.getPropertyValue('--rv-column-total') !== total) {
          container.style.setProperty('--rv-column-total', total);
        }
        if (!next[layout]) next[layout] = { ...fitted, gap: spec.gap, desired };
        topbarCandidates.push({ media: spec.media, container, fitted });
      }
    }
    columnViews = next;
    syncTopbarGutter(topbarGutter(topbarCandidates));
    const signature = JSON.stringify(next);
    if (signature !== lastColumnSignature) {
      lastColumnSignature = signature;
      window.dispatchEvent(new Event('vbgl:column-widths'));
    }
    syncColumnControls();
  }

  function queueColumnLayouts() {
    if (columnResizeFrame) return;
    columnResizeFrame = requestAnimationFrame(() => {
      columnResizeFrame = 0;
      syncColumnLayouts();
    });
  }

  function observeColumnLayouts() {
    window.addEventListener('resize', syncColumnLayouts, { passive: true });
    if (typeof ResizeObserver !== 'function') return;
    columnResizeObserver = new ResizeObserver(queueColumnLayouts);
    const parents = new Set();
    for (const spec of Object.values(COLUMN_LAYOUTS)) {
      for (const container of document.querySelectorAll(spec.selector)) {
        if (container.parentElement) parents.add(container.parentElement);
      }
    }
    parents.forEach(parent => columnResizeObserver.observe(parent));
  }

  function readStoredAppearance() {
    let raw = null;
    try { raw = JSON.parse(window.localStorage.getItem(APPEARANCE_KEY)); } catch {}
    return normalizeAppearance(raw);
  }

  let state = readStoredAppearance();

  function syncThemeMeta() {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    if (bg) meta.setAttribute('content', bg);
  }

  function withInstantThemeSwitch(fn) {
    root.classList.add('is-theme-switching');
    fn();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => root.classList.remove('is-theme-switching'));
    });
  }

  function applyAppearance(persist) {
    root.dataset.theme = state.theme;
    root.dataset.palette = state.palette;

    const seeds = state.palette === 'custom' ? state.custom : readPresetSeeds(state.palette);
    for (const mode of MODES) {
      for (const field of SEED_FIELDS) {
        const property = '--seed-' + mode + '-' + field;
        if (seeds) root.style.setProperty(property, seeds[mode][field]);
        else root.style.removeProperty(property);
      }
      const colors = seeds ? buttonColors(seeds[mode].button) : null;
      for (const field of ['ink', 'shift']) {
        const property = '--seed-' + mode + '-button-' + field;
        if (colors) root.style.setProperty(property, colors[field]);
        else root.style.removeProperty(property);
      }
    }

    root.style.setProperty('--modal-backdrop-alpha', state.maskOpacity + '%');
    root.style.setProperty(
      '--modal-backdrop-filter',
      state.maskBlur > 0 ? 'blur(' + state.maskBlur + 'px)' : 'none',
    );
    root.dataset.topbarBlur = state.topbarBlur > 0 ? 'gaussian' : 'plain';
    root.style.setProperty(
      '--control-topbar-filter',
      state.topbarBlur > 0 ? 'blur(' + state.topbarBlur + 'px)' : 'none',
    );
    syncThemeMeta();
    if (persist) storageSet(APPEARANCE_KEY, JSON.stringify(state));
    syncColumnLayouts();
  }

  function updateAppearance(patch, instant) {
    state = normalizeAppearance({ ...state, ...patch });
    const apply = () => applyAppearance(true);
    if (instant) withInstantThemeSwitch(apply);
    else apply();
    syncPanel();
  }

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  let trigger = null;
  let panel = null;
  let customEntry = null;
  let opacityInput = null;
  let opacityOutput = null;
  let blurInput = null;
  let blurOutput = null;
  let topbarBlurInput = null;
  let topbarBlurOutput = null;
  let activeColumnLayout = null;
  let columnInputs = {};
  let columnOutputs = {};

  function syncColumnControls() {
    if (!panel || !activeColumnLayout) return;
    const widths = columnViews[activeColumnLayout]?.widths || resolveColumnWidths(activeColumnLayout);
    for (const side of COLUMN_SIDES) {
      const value = Math.round(widths[side]);
      if (columnInputs[side]) columnInputs[side].value = String(value);
      if (columnOutputs[side]) columnOutputs[side].textContent = value + ' px';
    }
  }

  function syncPanel() {
    if (!panel) return;
    panel.querySelectorAll('[data-appearance-theme]').forEach(button => {
      const active = button.dataset.appearanceTheme === state.theme;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    panel.querySelectorAll('[data-appearance-palette]').forEach(button => {
      const active = button.dataset.appearancePalette === state.palette;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      const check = button.querySelector('.appearance-check');
      if (check) check.textContent = active ? '✓' : '';
    });
    if (customEntry) {
      const active = state.palette === 'custom';
      customEntry.classList.toggle('is-active', active);
      customEntry.setAttribute('aria-pressed', String(active));
      const check = customEntry.querySelector('.appearance-check');
      if (check) check.textContent = active ? '✓' : '';
    }
    if (opacityInput) opacityInput.value = String(state.maskOpacity);
    if (opacityOutput) opacityOutput.textContent = state.maskOpacity + '%';
    if (blurInput) blurInput.value = String(state.maskBlur);
    if (blurOutput) blurOutput.textContent = state.maskBlur > 0 ? state.maskBlur + ' px' : '关闭';
    if (topbarBlurInput) topbarBlurInput.value = String(state.topbarBlur);
    if (topbarBlurOutput) topbarBlurOutput.textContent = state.topbarBlur > 0 ? state.topbarBlur + ' px' : '关闭';
    syncColumnControls();
  }

  function positionPanel() {
    if (!panel || panel.hidden || !trigger) return;
    const margin = 12, gap = 8;
    const anchor = trigger.getBoundingClientRect();
    const width = panel.offsetWidth;
    const left = Math.max(margin,
      Math.min(anchor.right - width, document.documentElement.clientWidth - width - margin));
    panel.style.left = Math.round(left) + 'px';
    panel.style.top = Math.round(anchor.bottom + gap) + 'px';
  }

  function setPanelOpen(open) {
    if (!panel || !trigger) return;
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) {
      positionPanel();
      if (window.VBGLCommon && typeof window.VBGLCommon.closeAccountPopover === 'function') {
        window.VBGLCommon.closeAccountPopover();
      }
      syncPanel();
    }
  }

  function bindPanel() {
    trigger.addEventListener('click', event => {
      event.stopPropagation();
      setPanelOpen(panel.hidden);
    });
    document.addEventListener('click', event => {
      if (!panel.hidden && !panel.contains(event.target) && !trigger.parentElement.contains(event.target)) {
        setPanelOpen(false);
      }
    });
    window.addEventListener('resize', positionPanel, { passive:true });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || panel.hidden) return;
      event.stopPropagation();
      setPanelOpen(false);
      trigger.focus();
    });
  }

  function mountPanel() {
    trigger = document.getElementById('appearanceTrigger');
    if (!trigger || trigger.dataset.appearanceBound) return;
    trigger.dataset.appearanceBound = '1';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', '外观配置');
    trigger.title = '外观配置';

    const wrap = make('div', 'appearance-wrap');
    wrap.id = 'appearanceWrap';
    trigger.parentElement.insertBefore(wrap, trigger);
    wrap.appendChild(trigger);

    panel = make('div', 'appearance-panel');
    panel.id = 'appearancePanel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '外观配置');

    const themeSection = make('div', 'appearance-section');
    themeSection.appendChild(make('span', 'appearance-section-title', '主题'));
    const themeSwitch = make('div', 'appearance-theme-switch');
    themeSwitch.setAttribute('role', 'group');
    themeSwitch.setAttribute('aria-label', '主题');
    [['light', '亮色'], ['dark', '暗色']].forEach(([id, label]) => {
      const button = make('button', '', label);
      button.type = 'button';
      button.dataset.appearanceTheme = id;
      button.addEventListener('click', () => updateAppearance({ theme: id }, true));
      themeSwitch.appendChild(button);
    });
    themeSection.appendChild(themeSwitch);
    panel.appendChild(themeSection);

    const paletteSection = make('div', 'appearance-section');
    paletteSection.appendChild(make('span', 'appearance-section-title', '色彩方案'));
    const paletteOptions = make('div', 'appearance-palettes');
    paletteOptions.setAttribute('role', 'group');
    paletteOptions.setAttribute('aria-label', '色彩方案');
    PALETTES.forEach(palette => {
      const button = make('button', 'appearance-palette');
      button.type = 'button';
      button.dataset.appearancePalette = palette.id;
      const swatch = make('span', 'appearance-swatch');
      swatch.dataset.paletteSwatch = palette.id;
      const check = make('span', 'appearance-check');
      button.append(swatch, make('span', '', palette.name), check);
      button.addEventListener('click', () => updateAppearance({ palette: palette.id }, true));
      paletteOptions.appendChild(button);
    });

    customEntry = make('button', 'appearance-palette appearance-custom-entry');
    customEntry.type = 'button';
    customEntry.id = 'appearanceCustomEntry';
    customEntry.dataset.appearanceCustomEntry = '1';
    customEntry.setAttribute('aria-haspopup', 'dialog');
    customEntry.append(
      make('span', 'appearance-swatch appearance-custom-swatch'),
      make('span', '', '自定义主题…'),
      make('span', 'appearance-check'),
    );
    customEntry.addEventListener('click', () => openCustomEditor());
    paletteOptions.appendChild(customEntry);
    paletteSection.appendChild(paletteOptions);
    panel.appendChild(paletteSection);

    const opacitySection = make('div', 'appearance-section');
    const opacityLabel = make('label', 'appearance-range-label');
    opacityLabel.htmlFor = 'appearanceMaskOpacity';
    opacityLabel.appendChild(make('span', '', '遮罩透明度'));
    opacityOutput = make('output', '', '');
    opacityOutput.id = 'appearanceMaskOpacityValue';
    opacityOutput.htmlFor = 'appearanceMaskOpacity';
    opacityLabel.appendChild(opacityOutput);
    opacityInput = make('input');
    opacityInput.type = 'range';
    opacityInput.id = 'appearanceMaskOpacity';
    opacityInput.min = '10';
    opacityInput.max = '90';
    opacityInput.step = '1';
    opacityInput.addEventListener('input', () => {
      updateAppearance({ maskOpacity: Number(opacityInput.value) }, false);
    });
    opacitySection.append(opacityLabel, opacityInput);
    panel.appendChild(opacitySection);

    const blurSection = make('div', 'appearance-section');
    const blurLabel = make('label', 'appearance-range-label');
    blurLabel.htmlFor = 'appearanceMaskBlur';
    blurLabel.appendChild(make('span', '', '遮罩模糊半径'));
    blurOutput = make('output', '', '');
    blurOutput.id = 'appearanceMaskBlurValue';
    blurOutput.htmlFor = 'appearanceMaskBlur';
    blurLabel.appendChild(blurOutput);
    blurInput = make('input');
    blurInput.type = 'range';
    blurInput.id = 'appearanceMaskBlur';
    blurInput.min = '0';
    blurInput.max = '16';
    blurInput.step = '1';
    blurInput.addEventListener('input', () => {
      updateAppearance({ maskBlur: Number(blurInput.value) }, false);
    });
    blurSection.append(blurLabel, blurInput);
    panel.appendChild(blurSection);

    const topbarBlurSection = make('div', 'appearance-section');
    const topbarBlurLabel = make('label', 'appearance-range-label');
    topbarBlurLabel.htmlFor = 'appearanceTopbarBlur';
    topbarBlurLabel.appendChild(make('span', '', '顶栏模糊半径'));
    topbarBlurOutput = make('output', '', '');
    topbarBlurOutput.id = 'appearanceTopbarBlurValue';
    topbarBlurOutput.htmlFor = 'appearanceTopbarBlur';
    topbarBlurLabel.appendChild(topbarBlurOutput);
    topbarBlurInput = make('input');
    topbarBlurInput.type = 'range';
    topbarBlurInput.id = 'appearanceTopbarBlur';
    topbarBlurInput.min = '0';
    topbarBlurInput.max = '16';
    topbarBlurInput.step = '1';
    topbarBlurInput.addEventListener('input', () => {
      updateAppearance({ topbarBlur: Number(topbarBlurInput.value) }, false);
    });
    topbarBlurSection.append(topbarBlurLabel, topbarBlurInput);
    panel.appendChild(topbarBlurSection);

    activeColumnLayout = Object.keys(COLUMN_LAYOUTS).find(layout =>
      document.querySelector(COLUMN_LAYOUTS[layout].selector)) || null;
    if (activeColumnLayout) {
      const spec = COLUMN_LAYOUTS[activeColumnLayout];
      const columnSection = make('div', 'appearance-section');
      columnSection.dataset.columnControls = activeColumnLayout;
      columnSection.appendChild(make('span', 'appearance-section-title', '三栏宽度'));
      for (const side of COLUMN_SIDES) {
        const limits = spec.limits[side];
        const field = make('div', 'appearance-column-range');
        const label = make('label', 'appearance-range-label');
        const inputId = 'appearanceColumn' + side.charAt(0).toUpperCase() + side.slice(1);
        label.htmlFor = inputId;
        label.appendChild(make('span', '', spec.labels[side]));
        const output = make('output', '', '');
        output.htmlFor = inputId;
        output.id = inputId + 'Value';
        label.appendChild(output);
        const input = make('input');
        input.type = 'range';
        input.id = inputId;
        input.dataset.appearanceColumn = side;
        input.dataset.columnLayout = activeColumnLayout;
        input.min = String(limits.min);
        input.max = String(limits.max);
        input.step = '1';
        input.addEventListener('input', () => previewColumnWidths(activeColumnLayout, { [side]: Number(input.value) }));
        input.addEventListener('change', commitColumnWidths);
        columnInputs[side] = input;
        columnOutputs[side] = output;
        field.append(label, input);
        columnSection.appendChild(field);
      }
      panel.appendChild(columnSection);
    }

    const reset = make('button', 'appearance-reset', '恢复默认');
    reset.type = 'button';
    reset.id = 'appearanceReset';
    reset.addEventListener('click', () => updateAppearance(DEFAULT_APPEARANCE, true));
    panel.appendChild(reset);

    wrap.appendChild(panel);
    bindPanel();
    syncPanel();
  }

  function cloneCustom(custom) {
    if (!custom) return null;
    return {
      light: { ...custom.light },
      dark: { ...custom.dark },
    };
  }

  function readPresetSeeds(palette) {
    if (!PALETTE_IDS.has(palette)) return null;
    const style = getComputedStyle(root);
    const seeds = {};
    for (const mode of MODES) {
      const set = {};
      for (const field of SEED_FIELDS) {
        const value = normalizeHex(
          style.getPropertyValue('--preset-' + palette + '-' + mode + '-' + field).trim(),
        );
        if (!value) return null;
        set[field] = value;
      }
      seeds[mode] = set;
    }
    return seeds;
  }

  function initialCustomDraft() {
    if (state.custom) return cloneCustom(state.custom);
    const palette = PALETTE_IDS.has(state.palette) ? state.palette : DEFAULT_APPEARANCE.palette;
    const seeds = readPresetSeeds(palette);
    return seeds ? cloneCustom(seeds) : null;
  }

  function openCustomEditor() {
    const common = window.VBGLCommon;
    if (!common || typeof common.openModal !== 'function') return;
    const initial = initialCustomDraft();
    if (!initial) return;

    setPanelOpen(false);
    let draft = cloneCustom(initial);
    let activeMode = state.theme === 'dark' ? 'dark' : 'light';
    const modeId = mode => mode === 'light' ? 'Light' : 'Dark';
    const fieldId = field => field.charAt(0).toUpperCase() + field.slice(1);

    const card = common.openModal('', {
      wide: true,
      className: 'appearance-editor',
      label: '自定义主题',
      onClose: () => {
        if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
      },
    });
    if (!card) return;

    const closeEditor = () => {
      if (window.VBGLCommon && typeof window.VBGLCommon.closeModal === 'function') {
        window.VBGLCommon.closeModal();
      }
    };

    const tabs = {};
    const tabPanels = {};
    const fieldInputs = { light: {}, dark: {} };
    const fieldOutputs = { light: {}, dark: {} };
    const previews = {};

    const header = make('div', 'modal-head appearance-editor-head');
    const title = make('div');
    title.append(make('p', 'appearance-editor-kicker', 'Appearance'), make('h3', '', '自定义主题'));
    const close = make('button', 'appearance-editor-close', '✕');
    close.type = 'button';
    close.setAttribute('aria-label', '关闭自定义主题');
    close.addEventListener('click', () => common.requestModalClose());
    header.append(title, close);

    const body = make('div', 'modal-body appearance-editor-body');

    const copySection = make('section', 'appearance-editor-section');
    copySection.append(make('span', 'appearance-section-title', '从预设复制起点'));
    const copyRow = make('div', 'appearance-copy-row');
    PALETTES.forEach(palette => {
      const button = make('button', 'appearance-copy-preset', palette.name);
      button.type = 'button';
      button.dataset.appearanceCopyPreset = palette.id;
      button.title = '复制' + palette.name + '的亮/暗 12 个基础色';
      button.addEventListener('click', () => {
        const seeds = readPresetSeeds(palette.id);
        if (!seeds) return;
        draft = seeds;
        syncEditor();
        card.dispatchEvent(new Event('vbgl:form-dirty', { bubbles: true }));
      });
      copyRow.append(button);
    });
    copySection.append(copyRow);
    body.append(copySection);

    const tabList = make('div', 'appearance-custom-tabs');
    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-label', '自定义主题模式');
    body.append(tabList);

    for (const mode of MODES) {
      const suffix = modeId(mode);
      const tab = make('button', 'appearance-custom-tab', modeLabel(mode));
      tab.type = 'button';
      tab.id = 'appearanceCustomTab' + suffix;
      tab.dataset.appearanceCustomMode = mode;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', 'appearanceCustomFields' + suffix);
      tab.setAttribute('aria-selected', String(mode === activeMode));
      tab.tabIndex = mode === activeMode ? 0 : -1;
      tab.addEventListener('click', () => {
        activeMode = mode;
        syncTabs();
      });
      tab.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const next = activeMode === 'light' ? 'dark' : 'light';
        activeMode = next;
        syncTabs();
        tabs[next].focus();
      });
      tabs[mode] = tab;
      tabList.append(tab);

      const fieldsPanel = make('div', 'appearance-seed-grid');
      fieldsPanel.id = 'appearanceCustomFields' + suffix;
      fieldsPanel.setAttribute('role', 'tabpanel');
      fieldsPanel.setAttribute('aria-labelledby', tab.id);
      fieldsPanel.dataset.appearanceCustomPanel = mode;
      fieldsPanel.hidden = mode !== activeMode;
      tabPanels[mode] = fieldsPanel;

      for (const field of SEED_FIELDS) {
        const inputId = 'appearanceSeed' + suffix + fieldId(field);
        const fieldRow = make('div', 'appearance-seed-field');
        const fieldLabel = make('label', 'appearance-seed-name', SEED_LABELS[field]);
        fieldLabel.htmlFor = inputId;
        const control = make('div', 'appearance-seed-control');
        const input = make('input', 'appearance-seed-color');
        input.type = 'color';
        input.id = inputId;
        input.value = draft[mode][field];
        input.setAttribute('aria-label', modeLabel(mode) + '模式 ' + SEED_LABELS[field]);
        const output = make('output', 'appearance-seed-value', draft[mode][field]);
        output.id = inputId + 'Value';
        output.htmlFor = inputId;
        input.addEventListener('input', () => {
          const value = normalizeHex(input.value);
          if (!value) return;
          draft[mode][field] = value;
          syncEditor();
        });
        fieldInputs[mode][field] = input;
        fieldOutputs[mode][field] = output;
        control.append(input, output);
        fieldRow.append(fieldLabel, control);
        fieldsPanel.append(fieldRow);
      }
      body.append(fieldsPanel);
    }

    const errorsBox = make('div', 'appearance-validation appearance-validation-error');
    errorsBox.id = 'appearanceCustomErrors';
    errorsBox.setAttribute('role', 'alert');
    errorsBox.hidden = true;
    const warningsBox = make('div', 'appearance-validation appearance-validation-warning');
    warningsBox.id = 'appearanceCustomWarnings';
    warningsBox.setAttribute('role', 'status');
    warningsBox.hidden = true;
    body.append(errorsBox, warningsBox);

    const previewSection = make('section', 'appearance-editor-section');
    previewSection.append(make('span', 'appearance-section-title', '隔离预览'));
    const previewPair = make('div', 'appearance-preview-pair');
    for (const mode of MODES) {
      const previewBlock = make('div', 'appearance-preview-block');
      previewBlock.append(make('span', 'appearance-preview-label', modeLabel(mode) + '预览'));
      const preview = make('div', 'appearance-preview');
      preview.dataset.appearancePreview = mode;
      preview.setAttribute('aria-hidden', 'true');
      const previewCard = make('div', 'appearance-preview-card');
      previewCard.append(
        make('strong', '', '卡片标题'),
        make('p', '', '正文与次级表面'),
        make('span', 'appearance-preview-button', '主按钮'),
      );
      preview.append(previewCard);
      previewBlock.append(preview);
      previewPair.append(previewBlock);
      previews[mode] = preview;
    }
    previewSection.append(previewPair);
    body.append(previewSection);

    const footer = make('div', 'modal-foot appearance-editor-foot');
    const cancel = make('button', 'appearance-button', '取消');
    cancel.type = 'button';
    cancel.id = 'appearanceCustomCancel';
    cancel.addEventListener('click', () => common.requestModalClose());
    const save = make('button', 'appearance-button appearance-button-primary', '保存并应用');
    save.type = 'button';
    save.id = 'appearanceCustomSave';
    save.addEventListener('click', () => {
      const issues = validateCustom(draft);
      if (issues.errors.length) {
        syncEditor();
        return;
      }
      updateAppearance({ palette: 'custom', custom: cloneCustom(draft) }, true);
      closeEditor();
    });
    footer.append(cancel, save);

    function renderIssues(box, items, heading) {
      box.replaceChildren();
      if (!items.length) {
        box.hidden = true;
        return;
      }
      box.hidden = false;
      box.append(make('strong', 'appearance-validation-title', heading));
      const list = make('ul', 'appearance-validation-list');
      for (const item of items) list.append(make('li', '', item));
      box.append(list);
    }

    function syncTabs() {
      for (const mode of MODES) {
        const active = mode === activeMode;
        tabs[mode].classList.toggle('is-active', active);
        tabs[mode].setAttribute('aria-selected', String(active));
        tabs[mode].tabIndex = active ? 0 : -1;
        tabPanels[mode].hidden = !active;
      }
    }

    function syncPreview() {
      for (const mode of MODES) {
        const seeds = draft[mode];
        const preview = previews[mode];
        preview.style.setProperty('--preview-bg', seeds.bg);
        preview.style.setProperty('--preview-card', seeds.card);
        preview.style.setProperty('--preview-ink', seeds.ink);
        preview.style.setProperty('--preview-primary', seeds.primary);
        preview.style.setProperty('--preview-secondary', seeds.secondary);
        preview.style.setProperty('--preview-button', seeds.button);
        const colors = buttonColors(seeds.button);
        preview.style.setProperty('--preview-btn-ink', colors.ink);
        preview.style.setProperty('--preview-btn-shift', colors.shift);
      }
    }

    function syncEditor() {
      for (const mode of MODES) {
        for (const field of SEED_FIELDS) {
          const value = draft[mode][field];
          const input = fieldInputs[mode][field];
          if (input.value !== value) input.value = value;
          fieldOutputs[mode][field].textContent = value;
        }
      }
      const issues = validateCustom(draft);
      renderIssues(errorsBox, issues.errors, '无法保存');
      renderIssues(warningsBox, issues.warnings, '可读性提示');
      save.disabled = issues.errors.length > 0;
      syncPreview();
    }

    card.append(header, body, footer);
    syncTabs();
    syncEditor();
    const firstInput = fieldInputs[activeMode][SEED_FIELDS[0]];
    if (firstInput) firstInput.focus({ preventScroll: true });
  }

  function cloneColumns() {
    if (!state.columns) return {};
    return Object.fromEntries(Object.entries(state.columns)
      .map(([layout, widths]) => [layout, { ...widths }]));
  }

  function storeColumnGroup(columns, layout, widths) {
    const spec = COLUMN_LAYOUTS[layout];
    const group = { ...(columns[layout] || {}) };
    for (const side of COLUMN_SIDES) {
      if (!Number.isFinite(widths[side])) continue;
      const value = Math.max(spec.limits[side].min,
        Math.min(spec.limits[side].max, Math.round(widths[side])));
      if (value === spec.defaults[side]) delete group[side];
      else group[side] = value;
    }
    if (Object.keys(group).length) columns[layout] = group;
    else delete columns[layout];
  }

  function commitColumnWidths() {
    storageSet(APPEARANCE_KEY, JSON.stringify(state));
  }

  function applyColumnState(columns, persist) {
    state = normalizeAppearance({ ...state, columns });
    syncColumnLayouts();
    if (persist) commitColumnWidths();
  }

  function previewColumnWidths(layout, widths) {
    const spec = COLUMN_LAYOUTS[layout];
    if (!spec || !widths || typeof widths !== 'object' || Array.isArray(widths)) return null;
    const columns = cloneColumns();
    storeColumnGroup(columns, layout, widths);
    applyColumnState(Object.keys(columns).length ? columns : null, false);
    return { ...resolveColumnWidths(layout) };
  }

  function setColumnWidths(layout, widths) {
    const result = previewColumnWidths(layout, widths);
    if (result) commitColumnWidths();
    return result;
  }

  function setColumnWidth(layout, side, width) {
    if (!Object.hasOwn(COLUMN_LAYOUTS, layout) || !COLUMN_SIDES.includes(side)
      || !Number.isFinite(width)) return null;
    const widths = setColumnWidths(layout, { [side]: width });
    return widths ? widths[side] : null;
  }

  function resetColumnWidth(layout, side) {
    if (!Object.hasOwn(COLUMN_LAYOUTS, layout) || !COLUMN_SIDES.includes(side)) return;
    if (!state.columns?.[layout] || !Object.hasOwn(state.columns[layout], side)) return;
    const columns = cloneColumns();
    const group = { ...columns[layout] };
    delete group[side];
    if (Object.keys(group).length) columns[layout] = group;
    else delete columns[layout];
    applyColumnState(Object.keys(columns).length ? columns : null, true);
  }

  function initialize() {
    applyAppearance(false);
    const ready = () => {
      mountPanel();
      columnGeometryReady = true;
      observeColumnLayouts();
      syncColumnLayouts();
      syncThemeMeta();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
    else ready();
  }

  window.VBGLAppearance = Object.freeze({
    close() { setPanelOpen(false); },
    columnLayouts() {
      return Object.freeze(Object.entries(COLUMN_LAYOUTS).map(([name, spec]) =>
        Object.freeze({
          name,
          selector: spec.selector,
          media: spec.media,
          gap: spec.gap,
          labels: spec.labels,
        })));
    },
    columnLimits(layout, side) {
      const limits = COLUMN_LAYOUTS[layout]?.limits[side];
      return limits ? Object.freeze({ min: limits.min, max: limits.max }) : null;
    },
    columnView(layout) {
      const view = columnViews[layout];
      return view ? {
        widths: { ...view.widths },
        desired: { ...view.desired },
        available: view.available,
        total: view.total,
        gap: view.gap,
        paddingInline: view.paddingInline,
        inset: view.inset,
      } : null;
    },
    setColumnWidth,
    setColumnWidths,
    previewColumnWidths,
    commitColumnWidths,
    resetColumnWidth,
  });

  initialize();
})();

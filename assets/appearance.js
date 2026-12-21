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
  const DEFAULT_APPEARANCE = Object.freeze({
    theme: 'light',
    palette: 'legacy',
    accent: null,
    maskOpacity: 56,
    maskBlur: 0,
  });

  const root = document.documentElement;
  const storageSet = (key, value) => {
    try { window.localStorage.setItem(key, value); } catch {}
  };

  function normalizeAppearance(raw) {
    const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    return {
      theme: value.theme === 'light' || value.theme === 'dark'
        ? value.theme : DEFAULT_APPEARANCE.theme,
      palette: PALETTE_IDS.has(value.palette) || value.palette === 'custom'
        ? value.palette : DEFAULT_APPEARANCE.palette,
      accent: typeof value.accent === 'string' && HEX_COLOR.test(value.accent)
        ? value.accent.toLowerCase() : DEFAULT_APPEARANCE.accent,
      maskOpacity: Number.isInteger(value.maskOpacity)
        && value.maskOpacity >= 10 && value.maskOpacity <= 90
        ? value.maskOpacity : DEFAULT_APPEARANCE.maskOpacity,
      maskBlur: Number.isInteger(value.maskBlur)
        && value.maskBlur >= 0 && value.maskBlur <= 16
        ? value.maskBlur : DEFAULT_APPEARANCE.maskBlur,
    };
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
    if (state.accent) root.style.setProperty('--custom-accent', state.accent);
    else root.style.removeProperty('--custom-accent');
    root.style.setProperty('--modal-backdrop-alpha', state.maskOpacity + '%');
    root.style.setProperty(
      '--modal-backdrop-filter',
      state.maskBlur > 0 ? 'blur(' + state.maskBlur + 'px)' : 'none',
    );
    syncThemeMeta();
    if (persist) storageSet(APPEARANCE_KEY, JSON.stringify(state));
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
  let customOption = null;
  let customAccent = null;
  let opacityInput = null;
  let opacityOutput = null;
  let blurInput = null;
  let blurOutput = null;

  function computedAccent() {
    const accent = getComputedStyle(root).getPropertyValue('--custom-accent').trim();
    if (HEX_COLOR.test(accent)) return accent.toLowerCase();
    return getComputedStyle(root).getPropertyValue('--palette-legacy-accent').trim().toLowerCase();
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
    if (customOption) {
      const active = state.palette === 'custom';
      customOption.classList.toggle('is-active', active);
      const check = customOption.querySelector('.appearance-check');
      if (check) check.textContent = active ? '✓' : '';
    }
    if (customAccent) customAccent.value = state.accent || computedAccent();
    if (opacityInput) opacityInput.value = String(state.maskOpacity);
    if (opacityOutput) opacityOutput.textContent = state.maskOpacity + '%';
    if (blurInput) blurInput.value = String(state.maskBlur);
    if (blurOutput) blurOutput.textContent = state.maskBlur > 0 ? state.maskBlur + ' px' : '关闭';
  }

  function setPanelOpen(open) {
    if (!panel || !trigger) return;
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (open) {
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
      if (!panel.hidden && !trigger.parentElement.contains(event.target)) {
        setPanelOpen(false);
      }
    });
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
    trigger.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.43-.18-.83-.44-1.12-.29-.29-.44-.65-.44-1.12a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2Z"/></svg><span class="appearance-trigger-label">外观配置</span>';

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

    customOption = make('label', 'appearance-custom-option');
    customOption.htmlFor = 'appearanceAccent';
    customAccent = make('input');
    customAccent.type = 'color';
    customAccent.id = 'appearanceAccent';
    customAccent.setAttribute('aria-label', '自定义主色');
    customAccent.addEventListener('click', () => {
      if (state.palette !== 'custom') updateAppearance({ palette: 'custom' }, true);
    });
    customAccent.addEventListener('input', () => {
      if (!HEX_COLOR.test(customAccent.value)) return;
      updateAppearance({ palette: 'custom', accent: customAccent.value }, true);
    });
    customOption.append(customAccent, make('span', '', '自定义主色'), make('span', 'appearance-check'));
    paletteOptions.appendChild(customOption);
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

    const reset = make('button', 'appearance-reset', '恢复默认');
    reset.type = 'button';
    reset.id = 'appearanceReset';
    reset.addEventListener('click', () => updateAppearance(DEFAULT_APPEARANCE, true));
    panel.appendChild(reset);

    wrap.appendChild(panel);
    bindPanel();
    syncPanel();
  }

  function initialize() {
    applyAppearance(false);
    const ready = () => {
      mountPanel();
      syncThemeMeta();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
    else ready();
  }

  window.VBGLAppearance = Object.freeze({
    close() { setPanelOpen(false); },
  });

  initialize();
})();

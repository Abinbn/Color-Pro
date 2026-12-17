/* ─────────────────────────────────────────────────────────────────────────────
 * Pixidrop — popup.js
 * Storage: chrome.storage.local | Offline-first MV3
 * Uses BeuiColorPicker (color-picker.js) for main picker and contrast popovers.
 * ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const STORE_URL = 'https://chromewebstore.google.com/detail/color-picker-pro/impebaenajlpnpclnbmkckdibikelgfk';
const REVIEW_THRESHOLD = 10;
const MODULE_KEYS = ['recent', 'palettes', 'pagePalette', 'contrast'];

const DEFAULT_MODULES = {
  recent: true,
  palettes: true,
  pagePalette: true,
  contrast: true,
};

const DEFAULT_SETTINGS = {
  defaultFormat: 'hex',
  historyLimit: 10,
  autoCopy: false,
  confirmCopy: true,
  allowAlpha: true,
  visibleModules: { ...DEFAULT_MODULES },
};

// ── State ──────────────────────────────────────────────────────────────────
let settings = structuredClone(DEFAULT_SETTINGS);
let currentHex = '#3478f6';
let currentFormat = 'hex';
let pageColors = [];
let mainPicker = null;
let contrastFgPicker = null;
let contrastBgPicker = null;

const C = window.BeuiColorPicker;

// ── DOM Refs ───────────────────────────────────────────────────────────────
const colorPickerMount = document.getElementById('colorPickerMount');
const colorCodeOutput = document.getElementById('colorCodeOutput');
const copyColorBtn = document.getElementById('copyColorBtn');

const modulesBtn = document.getElementById('modulesBtn');
const modulesPopover = document.getElementById('modulesPopover');
const moduleToggles = document.querySelectorAll('[data-module-toggle]');
const modePresetBtns = document.querySelectorAll('[data-mode-preset]');

const colorHistoryEl = document.getElementById('colorHistory');
const historyEmpty = document.getElementById('historyEmpty');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

const paletteNameInput = document.getElementById('paletteName');
const createPaletteBtn = document.getElementById('createPaletteBtn');
const customPalettesEl = document.getElementById('customPalettes');

const extractPageBtn = document.getElementById('extractPageBtn');
const pagePaletteGrid = document.getElementById('pagePaletteGrid');
const pagePaletteEmpty = document.getElementById('pagePaletteEmpty');
const pageExportRow = document.getElementById('pageExportRow');

const contrastFgMount = document.getElementById('contrastFgMount');
const contrastBgMount = document.getElementById('contrastBgMount');
const contrastFgInput = document.getElementById('contrastFg');
const contrastBgInput = document.getElementById('contrastBg');
const contrastSwapBtn = document.getElementById('contrastSwapBtn');
const contrastSample = document.getElementById('contrastSample');
const contrastResult = document.getElementById('contrastResult');

const floatBtn = document.getElementById('floatBtn');
const collapseBtn = document.getElementById('collapseBtn');
const collapseIcon = document.getElementById('collapseIcon');
const settingsBtn = document.getElementById('settingsBtn');
const mainView = document.getElementById('mainView');
const settingsView = document.getElementById('settingsView');
const backBtn = document.getElementById('backBtn');

const historyLimitSel = document.getElementById('historyLimitSel');
const alphaToggle = document.getElementById('alphaToggle');
const autoCopyToggle = document.getElementById('autoCopyToggle');
const confirmCopyToggle = document.getElementById('confirmCopyToggle');
const shortcutsList = document.getElementById('shortcutsList');
const editShortcutsBtn = document.getElementById('editShortcutsBtn');

const reviewPrompt = document.getElementById('reviewPrompt');
const reviewLink = document.getElementById('reviewLink');
const reviewDismiss = document.getElementById('reviewDismiss');

// ── Icons ──────────────────────────────────────────────────────────────────
const SVG_PLUS = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
const SVG_TRASH = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>`;
const SVG_COMPRESS = `<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="10" y1="14" x2="21" y2="3"/><line x1="3" y1="21" x2="14" y2="10"/>`;
const SVG_EXPAND = `<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>`;

// ── Helpers ────────────────────────────────────────────────────────────────
const stGet = (keys) => new Promise((r) => chrome.storage.local.get(keys, r));
const stSet = (data) => new Promise((r) => chrome.storage.local.set(data, r));

function normalizeHex(val) {
  const parsed = C.parseColor(val);
  return parsed ? C.formatHex(parsed) : null;
}

let toastTimer = null;
function showToast(msg, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = `toast ${type} show`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2200);
}

function updateOutputBar() {
  colorCodeOutput.textContent = C.formatColor(currentHex, currentFormat);
}

// ── Settings & Module Visibility ───────────────────────────────────────────
function applyModules() {
  const mods = { ...DEFAULT_MODULES, ...(settings.visibleModules || {}) };
  settings.visibleModules = mods;

  MODULE_KEYS.forEach((key) => {
    const section = document.querySelector(`[data-module="${key}"]`);
    if (section) section.hidden = !mods[key];
  });

  moduleToggles.forEach((input) => {
    const key = input.dataset.moduleToggle;
    input.checked = Boolean(mods[key]);
  });

  const allHidden = MODULE_KEYS.every((k) => !mods[k]);
  const allShown = MODULE_KEYS.every((k) => Boolean(mods[k]));
  modePresetBtns.forEach((btn) => {
    const mode = btn.dataset.modePreset;
    const active = mode === 'picker-only' ? allHidden : allShown;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

async function setModuleVisibility(key, visible) {
  settings.visibleModules = { ...DEFAULT_MODULES, ...settings.visibleModules, [key]: Boolean(visible) };
  applyModules();
  await saveSettings();
}

async function applyModulePreset(mode) {
  const show = mode === 'all';
  settings.visibleModules = {
    recent: show,
    palettes: show,
    pagePalette: show,
    contrast: show,
  };
  applyModules();
  await saveSettings();
}

async function loadSettings() {
  const { userSettings } = await stGet('userSettings');
  settings = {
    ...DEFAULT_SETTINGS,
    ...(userSettings || {}),
    visibleModules: {
      ...DEFAULT_MODULES,
      ...((userSettings && userSettings.visibleModules) || {}),
    },
  };
  applySettings();
}

function applySettings() {
  currentFormat = ['hex', 'rgb', 'hsl'].includes(settings.defaultFormat) ? settings.defaultFormat : 'hex';
  const radio = document.querySelector(`input[name="defFmt"][value="${currentFormat}"]`);
  if (radio) radio.checked = true;
  historyLimitSel.value = String(settings.historyLimit);
  alphaToggle.checked = settings.allowAlpha !== false;
  autoCopyToggle.checked = Boolean(settings.autoCopy);
  confirmCopyToggle.checked = settings.confirmCopy !== false;
  applyModules();
}

async function saveSettings() {
  await stSet({ userSettings: settings });
}

// ── Copy Action ────────────────────────────────────────────────────────────
let copyTimer = null;
function doCopy(value = C.formatColor(currentHex, currentFormat)) {
  navigator.clipboard.writeText(value).then(() => {
    copyColorBtn.textContent = 'Copied';
    copyColorBtn.classList.add('is-copied');
    if (settings.confirmCopy) showToast(`Copied ${value}`);
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      copyColorBtn.textContent = 'Copy';
      copyColorBtn.classList.remove('is-copied');
    }, 1500);
  }).catch(() => showToast('Copy failed', 'error'));
}

copyColorBtn.addEventListener('click', () => doCopy());

// ── History ────────────────────────────────────────────────────────────────
async function addToHistory(hex) {
  const clean = normalizeHex(hex);
  if (!clean) return;
  const limit = Number(settings.historyLimit) || 10;
  const { colorHistory = [] } = await stGet('colorHistory');
  const deduped = colorHistory.map(normalizeHex).filter((c) => c && c !== clean);
  const updated = [clean, ...deduped].slice(0, limit);
  await stSet({ colorHistory: updated });
  renderHistory(updated);
}

async function loadHistory() {
  const { colorHistory = [] } = await stGet('colorHistory');
  renderHistory(colorHistory.map(normalizeHex).filter(Boolean));
}

function renderHistory(history) {
  colorHistoryEl.innerHTML = '';
  historyEmpty.hidden = history.length > 0;
  history.forEach((color) => {
    const wrap = document.createElement('div');
    wrap.className = 'swatch-wrapper';

    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'swatch';
    swatch.style.backgroundColor = color;
    swatch.setAttribute('aria-label', `Select ${color.toUpperCase()}`);
    swatch.title = color.toUpperCase();
    swatch.addEventListener('click', () => {
      selectColor(color, { commitHistory: false });
      const formattedVal = C.formatColor(color, currentFormat);
      navigator.clipboard.writeText(formattedVal)
        .then(() => { if (settings.confirmCopy) showToast(`Copied ${formattedVal}`); })
        .catch(() => {});
    });

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'swatch-delete';
    del.textContent = '×';
    del.setAttribute('aria-label', `Remove ${color.toUpperCase()}`);
    del.title = 'Remove';
    del.addEventListener('click', async (e) => {
      e.stopPropagation();
      const { colorHistory = [] } = await stGet('colorHistory');
      const next = colorHistory.map(normalizeHex).filter((c) => c && c !== color);
      await stSet({ colorHistory: next });
      renderHistory(next);
    });

    wrap.append(swatch, del);
    colorHistoryEl.appendChild(wrap);
  });
}

clearHistoryBtn.addEventListener('click', async (e) => {
  e.stopPropagation();
  await stSet({ colorHistory: [] });
  renderHistory([]);
  showToast('History cleared', 'info');
});

// ── Custom Palettes ────────────────────────────────────────────────────────
createPaletteBtn.addEventListener('click', async () => {
  const name = paletteNameInput.value.trim();
  if (!name) {
    showToast('Enter a palette name', 'error');
    paletteNameInput.focus();
    return;
  }
  const { customPalettes = {}, colorHistory = [] } = await stGet(['customPalettes', 'colorHistory']);
  if (customPalettes[name]) {
    showToast(`"${name}" already exists`, 'error');
    return;
  }
  const seeded = colorHistory.length ? colorHistory.map(normalizeHex).filter(Boolean) : [currentHex];
  customPalettes[name] = seeded;
  await stSet({ customPalettes });
  paletteNameInput.value = '';
  renderPalettes(customPalettes);
  showToast(`Created "${name}"`);
});

paletteNameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') createPaletteBtn.click();
});

async function loadPalettes() {
  const { customPalettes = {} } = await stGet('customPalettes');
  renderPalettes(customPalettes);
}

function renderPalettes(palettes) {
  customPalettesEl.innerHTML = '';
  const entries = Object.entries(palettes);
  if (!entries.length) {
    const p = document.createElement('p');
    p.className = 'empty-state';
    p.textContent = 'No palettes yet. Create one above.';
    customPalettesEl.appendChild(p);
    return;
  }
  entries.forEach(([name, colors]) => customPalettesEl.appendChild(buildPaletteCard(name, colors)));
}

function buildPaletteCard(name, colors) {
  const card = document.createElement('div');
  card.className = 'palette';

  const header = document.createElement('div');
  header.className = 'palette-header';

  const title = document.createElement('span');
  title.className = 'palette-name';
  title.textContent = name;

  const actions = document.createElement('div');
  actions.className = 'palette-actions';

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'palette-action-btn add-btn';
  addBtn.title = 'Add current color';
  addBtn.setAttribute('aria-label', `Add current color to ${name}`);
  addBtn.innerHTML = SVG_PLUS;
  addBtn.addEventListener('click', async () => {
    const { customPalettes = {} } = await stGet('customPalettes');
    const list = (customPalettes[name] || []).map(normalizeHex).filter(Boolean);
    if (list.includes(currentHex)) {
      showToast('Already in palette', 'info');
      return;
    }
    customPalettes[name] = [currentHex, ...list];
    await stSet({ customPalettes });
    renderPalettes(customPalettes);
    showToast(`Added ${currentHex.toUpperCase()}`);
  });

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'palette-action-btn delete-btn';
  delBtn.title = 'Delete palette';
  delBtn.setAttribute('aria-label', `Delete palette ${name}`);
  delBtn.innerHTML = SVG_TRASH;
  delBtn.addEventListener('click', async () => {
    const { customPalettes = {} } = await stGet('customPalettes');
    delete customPalettes[name];
    await stSet({ customPalettes });
    renderPalettes(customPalettes);
    showToast(`Deleted "${name}"`, 'info');
  });

  actions.append(addBtn, delBtn);
  header.append(title, actions);

  const colorsDiv = document.createElement('div');
  colorsDiv.className = 'palette-colors';
  const validColors = (colors || []).map(normalizeHex).filter(Boolean);
  if (!validColors.length) {
    const hint = document.createElement('span');
    hint.className = 'palette-empty';
    hint.textContent = 'No colors yet';
    colorsDiv.appendChild(hint);
  } else {
    validColors.forEach((color) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'palette-swatch';
      sw.style.backgroundColor = color;
      sw.title = color.toUpperCase();
      sw.setAttribute('aria-label', `Select ${color.toUpperCase()}`);
      sw.addEventListener('click', () => {
        selectColor(color, { commitHistory: false });
        const val = C.formatColor(color, currentFormat);
        navigator.clipboard.writeText(val)
          .then(() => { if (settings.confirmCopy) showToast(`Copied ${val}`); })
          .catch(() => {});
      });
      colorsDiv.appendChild(sw);
    });
  }

  card.append(header, colorsDiv);
  return card;
}

// ── Page Palette Extractor ─────────────────────────────────────────────────
extractPageBtn.addEventListener('click', extractPagePalette);

async function extractPagePalette() {
  extractPageBtn.disabled = true;
  extractPageBtn.textContent = 'Extracting…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) throw new Error('no tab');
    if (
      tab.url &&
      (tab.url.startsWith('chrome://') ||
        tab.url.startsWith('edge://') ||
        tab.url.startsWith('https://chromewebstore.google.com'))
    ) {
      throw new Error('restricted url');
    }
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractColorsInPage,
    });
    const colors = (results && results[0] && results[0].result) || [];
    pageColors = colors;
    renderPagePalette(colors);
  } catch (err) {
    console.error('Page palette extraction failed:', err);
    pagePaletteEmpty.hidden = false;
    pagePaletteEmpty.textContent =
      err.message === 'restricted url'
        ? 'Chrome restricts color extraction on browser system pages.'
        : 'Could not read this page. Try a standard webpage.';
    pageExportRow.hidden = true;
    showToast('Extraction failed', 'error');
  } finally {
    extractPageBtn.disabled = false;
    extractPageBtn.textContent = 'Extract from this page';
  }
}

function renderPagePalette(colors) {
  pagePaletteGrid.innerHTML = '';
  if (!colors.length) {
    pagePaletteEmpty.hidden = false;
    pagePaletteEmpty.textContent = 'No colors found on this page.';
    pageExportRow.hidden = true;
    return;
  }
  pagePaletteEmpty.hidden = true;
  pageExportRow.hidden = false;
  colors.forEach((color) => {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'palette-swatch';
    sw.style.backgroundColor = color;
    sw.title = `Select and copy ${color}`;
    sw.setAttribute('aria-label', `Select ${color}`);
    sw.addEventListener('click', () => {
      selectColor(color, { commitHistory: true });
      navigator.clipboard.writeText(color)
        .then(() => { if (settings.confirmCopy) showToast(`Copied ${color}`); })
        .catch(() => {});
    });
    pagePaletteGrid.appendChild(sw);
  });
}

function buildExport(kind) {
  if (!pageColors.length) return '';
  if (kind === 'css') {
    const lines = pageColors.map((c, i) => `  --color-${i + 1}: ${c};`).join('\n');
    return `:root {\n${lines}\n}`;
  }
  if (kind === 'tailwind') {
    const lines = pageColors.map((c, i) => `        'color-${i + 1}': '${c}',`).join('\n');
    return `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n${lines}\n      }\n    }\n  }\n};`;
  }
  if (kind === 'json') return JSON.stringify(pageColors, null, 2);
  if (kind === 'copy') return pageColors.join(', ');
  return '';
}

pageExportRow.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-export]');
  if (!btn) return;
  const text = buildExport(btn.dataset.export);
  if (!text) {
    showToast('Extract a palette first', 'error');
    return;
  }
  const labels = { css: 'CSS variables', tailwind: 'Tailwind config', json: 'JSON', copy: 'all colors' };
  navigator.clipboard.writeText(text)
    .then(() => showToast(`Copied ${labels[btn.dataset.export] || 'palette'}`))
    .catch(() => showToast('Copy failed', 'error'));
});

function extractColorsInPage() {
  function toHex(c) {
    if (!c) return null;
    c = c.trim();
    if (c.startsWith('#')) {
      if (/^#([0-9a-f]{6})$/i.test(c)) return c.toUpperCase();
      if (/^#([0-9a-f]{3})$/i.test(c)) {
        return ('#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]).toUpperCase();
      }
      return null;
    }
    const m = c.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (m) {
      const h = (n) => parseInt(n, 10).toString(16).padStart(2, '0');
      return `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase();
    }
    return null;
  }
  const freq = {};
  const props = [
    'color', 'backgroundColor', 'borderTopColor', 'borderBottomColor',
    'borderLeftColor', 'borderRightColor', 'outlineColor', 'fill', 'stroke',
  ];
  const els = document.querySelectorAll('*');
  const cap = Math.min(els.length, 1500);
  for (let i = 0; i < cap; i++) {
    try {
      const cs = getComputedStyle(els[i]);
      if (!cs) continue;
      for (const p of props) {
        const v = cs.getPropertyValue(p);
        if (!v || v === 'rgba(0, 0, 0, 0)' || v === 'transparent') continue;
        const hex = toHex(v);
        if (hex) freq[hex] = (freq[hex] || 0) + 1;
      }
    } catch {
      // Skip restricted nodes
    }
  }
  try {
    const rootCs = getComputedStyle(document.documentElement);
    if (rootCs) {
      for (const name of rootCs) {
        if (name.startsWith('--')) {
          const hex = toHex(rootCs.getPropertyValue(name).trim());
          if (hex) freq[hex] = (freq[hex] || 0) + 1;
        }
      }
    }
  } catch {
    // Ignore stylesheet access errors
  }
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 32)
    .map((e) => e[0]);
}

// ── Contrast Checker (uses morphing popover ColorPicker triggers) ──────────
function compositeOver(fgHex, bgHex) {
  const fg = C.parseHex(fgHex) || { r: 255, g: 255, b: 255, a: 1 };
  const bg = C.parseHex(bgHex) || { r: 30, g: 30, b: 36, a: 1 };
  const a = fg.a;
  return C.formatHex({
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  });
}

function updateContrast() {
  const fg = contrastFgInput.value;
  const bg = contrastBgInput.value;
  const effectiveFg = compositeOver(fg, bg);
  const ratio = C.contrastRatio(effectiveFg, bg);
  const r = ratio.toFixed(2);
  const aa = ratio >= 4.5 ? 'AA' : 'AA fail';
  const aaa = ratio >= 7 ? 'AAA' : 'AAA fail';
  const largeAA = ratio >= 3 ? 'Large AA' : 'Large fail';

  contrastSample.style.color = fg;
  contrastSample.style.backgroundColor = bg;

  contrastResult.innerHTML =
    `<span class="ratio">${r}:1</span>` +
    `<span class="badges">` +
    `<b class="${ratio >= 4.5 ? 'pass' : 'fail'}">${aa}</b>` +
    `<b class="${ratio >= 7 ? 'pass' : 'fail'}">${aaa}</b>` +
    `<b class="${ratio >= 3 ? 'pass' : 'fail'}">${largeAA}</b>` +
    `</span>`;
}

contrastSwapBtn.addEventListener('click', () => {
  const prevFg = contrastFgInput.value;
  const prevBg = contrastBgInput.value;
  contrastFgInput.value = prevBg;
  contrastBgInput.value = prevFg;
  if (contrastFgPicker) contrastFgPicker.setColor(prevBg, { silent: true, snap: true });
  if (contrastBgPicker) contrastBgPicker.setColor(prevFg, { silent: true, snap: true });
  updateContrast();
});

// ── Review Prompt ──────────────────────────────────────────────────────────
async function countPick() {
  const { pickCount = 0, reviewPromptDismissed = false } = await stGet(['pickCount', 'reviewPromptDismissed']);
  const next = pickCount + 1;
  await stSet({ pickCount: next });
  if (next >= REVIEW_THRESHOLD && !reviewPromptDismissed) reviewPrompt.hidden = false;
}

function dismissReview() {
  reviewPrompt.hidden = true;
  stSet({ reviewPromptDismissed: true });
}

reviewDismiss.addEventListener('click', dismissReview);
reviewLink.addEventListener('click', dismissReview);
reviewLink.href = STORE_URL;

// ── Select Color Bridge ────────────────────────────────────────────────────
function selectColor(hex, { commitHistory = false } = {}) {
  const clean = normalizeHex(hex);
  if (!clean) return;
  currentHex = clean;
  if (mainPicker) mainPicker.setColor(clean, { silent: true });
  updateOutputBar();
  stSet({ lastColor: clean });
  if (commitHistory) addToHistory(clean);
}

// ── Header Module Visibility Popover ───────────────────────────────────────
modulesBtn.addEventListener('click', () => {
  const open = modulesPopover.hidden;
  modulesPopover.hidden = !open;
  modulesBtn.setAttribute('aria-expanded', String(open));
});

moduleToggles.forEach((input) => {
  input.addEventListener('change', () => {
    setModuleVisibility(input.dataset.moduleToggle, input.checked);
  });
});

modePresetBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    applyModulePreset(btn.dataset.modePreset);
  });
});

// ── Collapsible Sections ───────────────────────────────────────────────────
document.querySelectorAll('.cp-section-header').forEach((header) => {
  const activate = (e) => {
    if (e.target.closest('#clearHistoryBtn')) return;
    const section = header.closest('.cp-section');
    const body = document.getElementById(header.getAttribute('aria-controls'));
    const expanded = section.classList.toggle('expanded');
    header.setAttribute('aria-expanded', String(expanded));
    if (body) body.hidden = !expanded;
  };
  header.addEventListener('click', activate);
  header.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      activate(e);
    }
  });
});

// ── Minimize ───────────────────────────────────────────────────────────────
let isMinimized = false;
collapseBtn.addEventListener('click', () => {
  isMinimized = !isMinimized;
  document.body.classList.toggle('minimized', isMinimized);
  collapseIcon.innerHTML = isMinimized ? SVG_EXPAND : SVG_COMPRESS;
  collapseBtn.title = isMinimized ? 'Expand popup' : 'Minimize popup';
  collapseBtn.setAttribute('aria-label', isMinimized ? 'Expand popup' : 'Minimize popup');
});

// ── Settings Navigation & Controls ─────────────────────────────────────────
settingsBtn.addEventListener('click', () => {
  modulesPopover.hidden = true;
  modulesBtn.setAttribute('aria-expanded', 'false');
  mainView.hidden = true;
  settingsView.hidden = false;
});

backBtn.addEventListener('click', () => {
  settingsView.hidden = true;
  mainView.hidden = false;
  if (mainPicker) mainPicker.refreshLayout();
});

document.querySelectorAll('input[name="defFmt"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    settings.defaultFormat = radio.value;
    currentFormat = radio.value;
    if (mainPicker) mainPicker.setFormat(currentFormat);
    updateOutputBar();
    saveSettings();
  });
});

historyLimitSel.addEventListener('change', () => {
  settings.historyLimit = parseInt(historyLimitSel.value, 10);
  saveSettings();
});

alphaToggle.addEventListener('change', () => {
  settings.allowAlpha = alphaToggle.checked;
  if (mainPicker) mainPicker.setAlpha(settings.allowAlpha);
  saveSettings();
});

autoCopyToggle.addEventListener('change', () => {
  settings.autoCopy = autoCopyToggle.checked;
  saveSettings();
});

confirmCopyToggle.addEventListener('change', () => {
  settings.confirmCopy = confirmCopyToggle.checked;
  saveSettings();
});

// ── Keyboard Shortcuts Display ─────────────────────────────────────────────
async function loadShortcuts() {
  try {
    const commands = await chrome.commands.getAll();
    shortcutsList.innerHTML = '';
    const friendlyNames = {
      _execute_action: 'Open Pixidrop',
      'copy-last-color': 'Copy last color',
      'activate-eyedropper': 'Pick and copy color',
    };
    commands.forEach((cmd) => {
      const row = document.createElement('div');
      row.className = 'shortcut-row';
      const desc = document.createElement('span');
      desc.className = 'shortcut-desc';
      desc.textContent = friendlyNames[cmd.name] || cmd.description || cmd.name;
      const keyWrap = document.createElement('span');
      keyWrap.className = 'shortcut-key';
      if (cmd.shortcut) {
        cmd.shortcut.split('+').forEach((key) => {
          const badge = document.createElement('span');
          badge.className = 'key-badge';
          badge.textContent = key;
          keyWrap.appendChild(badge);
        });
      } else {
        const none = document.createElement('span');
        none.className = 'key-badge';
        none.textContent = 'Not set';
        keyWrap.appendChild(none);
      }
      row.append(desc, keyWrap);
      shortcutsList.appendChild(row);
    });
  } catch {
    // Commands API unavailable
  }
}

editShortcutsBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});

document.querySelectorAll('.ext-link').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    chrome.tabs.create({ url: link.href });
  });
});

// ── Float Widget on Page ───────────────────────────────────────────────────
floatBtn.addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) {
      showToast("Can't find the active tab", 'error');
      return;
    }
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: floatWidgetFn,
      args: [currentHex, C.formatColor(currentHex, currentFormat)],
    });
    showToast('Swatch pinned to page');
  } catch (err) {
    console.error('Float widget error:', err);
    showToast('Try pinning on a standard webpage', 'error');
  }
});

function floatWidgetFn(hex, displayValue) {
  const WIDGET_ID = 'cp-float-root-v2';
  const existing = document.getElementById(WIDGET_ID);
  if (existing && existing.shadowRoot) {
    const strip = existing.shadowRoot.getElementById('cp-strip');
    const code = existing.shadowRoot.getElementById('cp-code');
    if (strip) strip.style.background = hex;
    if (code) code.textContent = displayValue;
    return;
  }
  const host = document.createElement('div');
  host.id = WIDGET_ID;
  Object.assign(host.style, { position: 'fixed', top: '20px', right: '20px', zIndex: '2147483647' });
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      *{box-sizing:border-box;margin:0;padding:0;}
      .w{background:#181a1f;border:1px solid #353942;border-radius:10px;width:204px;box-shadow:0 8px 28px rgba(0,0,0,.55);overflow:hidden;user-select:none;font-family:ui-sans-serif,system-ui,sans-serif;}
      .drag{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#20232a;cursor:grab;border-bottom:1px solid #353942;}
      .drag:active{cursor:grabbing;}
      .dtitle{color:#eef0f4;font-size:12px;font-weight:500;}
      .close{width:22px;height:22px;background:transparent;border:1px solid #353942;border-radius:6px;color:#aeb4c0;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;}
      .close:hover{background:#ef6a5b;color:#14161a;border-color:#ef6a5b;}
      .strip{width:100%;height:52px;background:${hex};}
      .bottom{display:flex;align-items:center;gap:6px;padding:8px 10px;}
      .code{flex:1;font-family:ui-monospace,Consolas,monospace;font-weight:500;font-size:12px;color:#8cc0f0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
      .action{width:28px;height:28px;background:#e5b84b;border:none;border-radius:6px;color:#1f190d;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;}
      .action.alt{background:#14161a;border:1px solid #474c58;color:#eef0f4;}
      .action.ok{background:#52c780;color:#102216;}
    </style>
    <div class="w">
      <div class="drag" id="drag">
        <span class="dtitle">Pixidrop</span>
        <button class="close" id="cls" aria-label="Close">×</button>
      </div>
      <div class="strip" id="cp-strip"></div>
      <div class="bottom">
        <div class="code" id="cp-code">${displayValue}</div>
        <button class="action alt" id="pick" title="Pick color" aria-label="Pick color">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>
          </svg>
        </button>
        <button class="action" id="cpy" title="Copy" aria-label="Copy color">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
          </svg>
        </button>
      </div>
    </div>`;

  shadow.getElementById('cls').addEventListener('click', () => host.remove());

  const pickBtn = shadow.getElementById('pick');
  if (!window.EyeDropper) pickBtn.style.display = 'none';
  pickBtn.addEventListener('click', async () => {
    try {
      const res = await new window.EyeDropper().open();
      const picked = res.sRGBHex.toLowerCase();
      shadow.getElementById('cp-strip').style.background = picked;
      shadow.getElementById('cp-code').textContent = picked.toUpperCase();
      if (chrome && chrome.runtime) {
        chrome.runtime.sendMessage({ type: 'float-picked', hex: picked }).catch(() => {});
      }
    } catch {
      // Cancelled
    }
  });

  shadow.getElementById('cpy').addEventListener('click', function () {
    navigator.clipboard.writeText(shadow.getElementById('cp-code').textContent).then(() => {
      this.classList.add('ok');
      this.textContent = '✓';
      setTimeout(() => {
        this.classList.remove('ok');
        this.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
      }, 1400);
    });
  });

  const dragEl = shadow.getElementById('drag');
  let dragging = false;
  let sx = 0;
  let sy = 0;
  let ol = 0;
  let ot = 0;
  dragEl.addEventListener('pointerdown', (e) => {
    if (e.target.id === 'cls') return;
    dragging = true;
    const r = host.getBoundingClientRect();
    sx = e.clientX;
    sy = e.clientY;
    ol = r.left;
    ot = r.top;
    host.style.right = 'auto';
    host.style.left = `${ol}px`;
    host.style.top = `${ot}px`;
    dragEl.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  dragEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    host.style.left = `${ol + e.clientX - sx}px`;
    host.style.top = `${ot + e.clientY - sy}px`;
  });
  dragEl.addEventListener('pointerup', () => { dragging = false; });
}

// ── Command-driven EyeDropper ──────────────────────────────────────────────
async function activateEyeDropper(forceCopy = false) {
  if (!window.EyeDropper) return;
  try {
    const result = await new window.EyeDropper().open();
    const hex = normalizeHex(result.sRGBHex);
    if (!hex) return;
    selectColor(hex, { commitHistory: true });
    const val = C.formatColor(hex, currentFormat);
    if (forceCopy || settings.autoCopy) {
      await navigator.clipboard.writeText(val).catch(() => {});
    }
    countPick();
    showToast(forceCopy ? `Picked and copied ${val}` : `Picked ${val}`);
  } catch {
    // Cancelled
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'activate-eyedropper') {
    stSet({ autoEyedropper: false });
    activateEyeDropper(true);
  }
});

// ── Init ───────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();

  const { lastColor } = await stGet('lastColor');
  currentHex = normalizeHex(lastColor) || '#3478f6';

  mainPicker = C.createColorPicker(colorPickerMount, {
    value: currentHex,
    format: currentFormat,
    alpha: settings.allowAlpha !== false,
    label: 'Primary color picker',
    onValueChange: (hex) => {
      currentHex = hex;
      updateOutputBar();
      stSet({ lastColor: hex });
    },
    onValueCommit: async (hex) => {
      currentHex = hex;
      updateOutputBar();
      if (settings.autoCopy) {
        const val = C.formatColor(hex, currentFormat);
        navigator.clipboard.writeText(val).catch(() => {});
      }
      await addToHistory(hex);
      countPick();
    },
    onFormatChange: (fmt) => {
      currentFormat = fmt;
      settings.defaultFormat = fmt;
      const radio = document.querySelector(`input[name="defFmt"][value="${fmt}"]`);
      if (radio) radio.checked = true;
      updateOutputBar();
      saveSettings();
    },
  });
  updateOutputBar();

  contrastFgPicker = C.createColorPickerPopover(contrastFgMount, {
    value: contrastFgInput.value,
    align: 'start',
    ariaLabel: 'Text color',
    alpha: true,
    onValueChange: (hex) => {
      contrastFgInput.value = hex;
      updateContrast();
    },
    onValueCommit: (hex) => {
      contrastFgInput.value = hex;
      updateContrast();
    },
  });

  contrastBgPicker = C.createColorPickerPopover(contrastBgMount, {
    value: contrastBgInput.value,
    align: 'end',
    ariaLabel: 'Background color',
    alpha: false,
    onValueChange: (hex) => {
      contrastBgInput.value = hex;
      updateContrast();
    },
    onValueCommit: (hex) => {
      contrastBgInput.value = hex;
      updateContrast();
    },
  });

  updateContrast();
  await Promise.all([loadHistory(), loadPalettes(), loadShortcuts()]);

  const { autoEyedropper = false } = await stGet('autoEyedropper');
  if (autoEyedropper && window.EyeDropper) {
    await stSet({ autoEyedropper: false });
    activateEyeDropper(true);
  }
});

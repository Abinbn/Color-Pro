/* ─────────────────────────────────────────────────────
   Pixidrop — popup.js
   Storage: chrome.storage.local  |  No localStorage
───────────────────────────────────────────────────── */
'use strict';

const STORE_URL = 'https://chromewebstore.google.com/detail/color-picker-pro/impebaenajlpnpclnbmkckdibikelgfk';

// ══════════════════════════════════════════════════
//  STATE
// ══════════════════════════════════════════════════
let currentHex    = '#FFFFFF';
let currentFormat = 'hex';
let MAX_HISTORY   = 10;
let codeDirty     = false;   // true when the user edited the text box
let pageColors    = [];      // last extracted page palette (for export)

const DEFAULT_SETTINGS = {
    defaultFormat: 'hex',
    historyLimit:  10,
    autoCopy:      false,
    confirmCopy:   true
};
let settings = { ...DEFAULT_SETTINGS };

// ══════════════════════════════════════════════════
//  DOM REFS
// ══════════════════════════════════════════════════
const colorInput        = document.getElementById('defaultColorPicker');
const colorCodeInput    = document.getElementById('colorCodeInput');
const copyColorBtn      = document.getElementById('copyColorBtn');
const colorHistoryEl    = document.getElementById('colorHistory');
const historyEmpty      = document.getElementById('historyEmpty');
const paletteNameInput  = document.getElementById('paletteName');
const createPaletteBtn  = document.getElementById('createPaletteBtn');
const customPalettesEl  = document.getElementById('customPalettes');
const colorPreview      = document.getElementById('colorPreview');
const eyedropperBtn     = document.getElementById('eyedropperBtn');
const clearHistoryBtn   = document.getElementById('clearHistoryBtn');
const floatBtn          = document.getElementById('floatBtn');
const collapseBtn        = document.getElementById('collapseBtn');
const collapseIcon       = document.getElementById('collapseIcon');
const settingsBtn        = document.getElementById('settingsBtn');
const mainView           = document.getElementById('mainView');
const settingsView       = document.getElementById('settingsView');
const backBtn            = document.getElementById('backBtn');
const historyLimitSel    = document.getElementById('historyLimitSel');
const autoCopyToggle     = document.getElementById('autoCopyToggle');
const confirmCopyToggle  = document.getElementById('confirmCopyToggle');
const shortcutsList      = document.getElementById('shortcutsList');
const editShortcutsBtn   = document.getElementById('editShortcutsBtn');
const formatBtns         = document.querySelectorAll('.format-btn');

// New: page palette + contrast + review prompt
const extractPageBtn     = document.getElementById('extractPageBtn');
const pagePaletteGrid    = document.getElementById('pagePaletteGrid');
const pagePaletteEmpty   = document.getElementById('pagePaletteEmpty');
const pageExportRow      = document.getElementById('pageExportRow');
const contrastFg         = document.getElementById('contrastFg');
const contrastBg         = document.getElementById('contrastBg');
const contrastResult     = document.getElementById('contrastResult');
const reviewPrompt       = document.getElementById('reviewPrompt');
const reviewLink         = document.getElementById('reviewLink');
const reviewDismiss      = document.getElementById('reviewDismiss');

// ══════════════════════════════════════════════════
//  INLINE SVG ICONS
// ══════════════════════════════════════════════════
const SVG_COPY = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <rect x="9" y="9" width="13" height="13" rx="2"/>
  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
</svg>`;

const SVG_CHECK = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="20 6 9 17 4 12"/>
</svg>`;

const SVG_PLUS = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
  <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
</svg>`;

const SVG_TRASH = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
  <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
</svg>`;

const SVG_COMPRESS = `<polyline points="4 14 10 14 10 20"/>
  <polyline points="20 10 14 10 14 4"/>
  <line x1="10" y1="14" x2="21" y2="3"/>
  <line x1="3" y1="21" x2="14" y2="10"/>`;

const SVG_EXPAND = `<polyline points="15 3 21 3 21 9"/>
  <polyline points="9 21 3 21 3 15"/>
  <line x1="21" y1="3" x2="14" y2="10"/>
  <line x1="3" y1="21" x2="10" y2="14"/>`;

// ══════════════════════════════════════════════════
//  TOAST
// ══════════════════════════════════════════════════
let _toastTimer = null;
function showToast(msg, type = 'success') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className   = `toast ${type} show`;
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => { el.className = 'toast'; }, 2300);
}

// ══════════════════════════════════════════════════
//  STORAGE
// ══════════════════════════════════════════════════
const stGet = keys => new Promise(r => chrome.storage.local.get(keys, r));
const stSet = data => new Promise(r => chrome.storage.local.set(data, r));

// ══════════════════════════════════════════════════
//  COLOR CONVERSION
// ══════════════════════════════════════════════════
function hexToRgb(hex) {
    const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
    return `rgb(${r}, ${g}, ${b})`;
}
function hexToHsl(hex) {
    let r = parseInt(hex.slice(1,3),16)/255, g = parseInt(hex.slice(3,5),16)/255, b = parseInt(hex.slice(5,7),16)/255;
    const max = Math.max(r,g,b), min = Math.min(r,g,b);
    let h=0, s=0, l=(max+min)/2;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d/(2-max-min) : d/(max+min);
        switch(max) {
            case r: h=((g-b)/d+(g<b?6:0))/6; break;
            case g: h=((b-r)/d+2)/6; break;
            case b: h=((r-g)/d+4)/6; break;
        }
    }
    return `hsl(${Math.round(h*360)}, ${Math.round(s*100)}%, ${Math.round(l*100)}%)`;
}
function rgbToHex(rgb) {
    const m = rgb.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (!m) return null;
    const h = n => parseInt(n).toString(16).padStart(2,'0');
    return `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase();
}
function hslToHex(hsl) {
    const m = hsl.match(/hsl\(\s*(\d+),?\s*(\d+)%,?\s*(\d+)%/i);
    if (!m) return null;
    let h=parseInt(m[1])/360, s=parseInt(m[2])/100, l=parseInt(m[3])/100, r, g, b;
    if (s === 0) { r=g=b=l; }
    else {
        const q2 = (p,q,t) => { if(t<0)t+=1;if(t>1)t-=1;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p; };
        const q = l<0.5?l*(1+s):l+s-l*s, p=2*l-q;
        r=q2(p,q,h+1/3); g=q2(p,q,h); b=q2(p,q,h-1/3);
    }
    const toH = n => Math.round(n*255).toString(16).padStart(2,'0');
    return `#${toH(r)}${toH(g)}${toH(b)}`.toUpperCase();
}
function formatted(hex, fmt) {
    switch(fmt) { case 'rgb': return hexToRgb(hex); case 'hsl': return hexToHsl(hex); default: return hex.toUpperCase(); }
}
function parseToHex(v) {
    v = (v || '').trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(v)) return v.toUpperCase();
    if (/^#[0-9A-Fa-f]{3}$/.test(v)) { const [,a,b,c]=v; return `#${a}${a}${b}${b}${c}${c}`.toUpperCase(); }
    if (/^rgb/i.test(v))  return rgbToHex(v);
    if (/^hsl/i.test(v))  return hslToHex(v);
    return null;
}

// ══════════════════════════════════════════════════
//  SETTINGS
// ══════════════════════════════════════════════════
async function loadSettings() {
    const { userSettings } = await stGet('userSettings');
    settings = { ...DEFAULT_SETTINGS, ...(userSettings || {}) };
    applySettings();
}
function applySettings() {
    currentFormat = settings.defaultFormat;
    MAX_HISTORY   = Number(settings.historyLimit);
    formatBtns.forEach(b => b.classList.toggle('active', b.dataset.format === settings.defaultFormat));
    const radio = document.querySelector(`input[name="defFmt"][value="${settings.defaultFormat}"]`);
    if (radio) radio.checked = true;
    historyLimitSel.value     = settings.historyLimit;
    autoCopyToggle.checked    = settings.autoCopy;
    confirmCopyToggle.checked = settings.confirmCopy;
}
async function saveSettings() { await stSet({ userSettings: settings }); }

// ══════════════════════════════════════════════════
//  DISPLAY
// ══════════════════════════════════════════════════
function updateDisplay(hex, { save = true } = {}) {
    currentHex = hex.toUpperCase();
    colorInput.value = currentHex;
    colorPreview.style.backgroundColor = currentHex;
    colorCodeInput.value = formatted(currentHex, currentFormat);
    codeDirty = false;                       // programmatic value is canonical
    if (save) saveLastColor(currentHex);
}
async function saveLastColor(hex) { await stSet({ lastColor: hex }); }

// ══════════════════════════════════════════════════
//  FORMAT SWITCHER
// ══════════════════════════════════════════════════
formatBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        formatBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFormat = btn.dataset.format;
        colorCodeInput.value = formatted(currentHex, currentFormat);
        codeDirty = false;
        settings.defaultFormat = currentFormat;
        saveSettings();
    });
});

// ══════════════════════════════════════════════════
//  COPY BUTTON
// ══════════════════════════════════════════════════
copyColorBtn.innerHTML = SVG_COPY;
let _copyTimer = null;

function doCopy() {
    const value = colorCodeInput.value;
    navigator.clipboard.writeText(value).then(() => {
        copyColorBtn.innerHTML = SVG_CHECK;
        copyColorBtn.classList.add('copied');
        if (settings.confirmCopy) showToast(`Copied: ${value}`);
        clearTimeout(_copyTimer);
        _copyTimer = setTimeout(() => {
            copyColorBtn.innerHTML = SVG_COPY;
            copyColorBtn.classList.remove('copied');
        }, 1600);
    }).catch(() => showToast('Copy failed', 'error'));
}

copyColorBtn.addEventListener('click', doCopy);

// ══════════════════════════════════════════════════
//  NATIVE COLOR PICKER
//  - 'input'  → live preview only (no history spam)
//  - 'change' → commit: save to history + optional auto-copy
// ══════════════════════════════════════════════════
colorInput.addEventListener('input', e => {
    updateDisplay(e.target.value.toUpperCase());
});
colorInput.addEventListener('change', async e => {
    const hex = e.target.value.toUpperCase();
    updateDisplay(hex);
    if (settings.autoCopy) navigator.clipboard.writeText(formatted(hex, currentFormat));
    await addToHistory(hex);
    countPick();
});

// ══════════════════════════════════════════════════
//  TEXT INPUT
//  Only re-parse if the user actually edited the text.
//  This prevents the HSL rounding round-trip from mutating
//  the color when you simply Tab/click out of the box.
// ══════════════════════════════════════════════════
colorCodeInput.addEventListener('input', () => { codeDirty = true; });

colorCodeInput.addEventListener('keydown', async e => {
    if (e.key !== 'Enter') return;
    const hex = parseToHex(colorCodeInput.value);
    if (hex) { updateDisplay(hex); await addToHistory(hex); countPick(); }
    else      { showToast('Invalid color format', 'error'); }
    codeDirty = false;
});

colorCodeInput.addEventListener('blur', () => {
    if (codeDirty) {
        const hex = parseToHex(colorCodeInput.value);
        if (hex) { updateDisplay(hex); addToHistory(hex); countPick(); }
        else      colorCodeInput.value = formatted(currentHex, currentFormat);
    } else {
        // Not edited — just restore the canonical formatted value
        colorCodeInput.value = formatted(currentHex, currentFormat);
    }
    codeDirty = false;
});

// ══════════════════════════════════════════════════
//  EYEDROPPER
// ══════════════════════════════════════════════════
if (window.EyeDropper) {
    eyedropperBtn.style.display = 'flex';
    eyedropperBtn.addEventListener('click', () => activateEyeDropper(false));
}
async function activateEyeDropper(forceCopy = false) {
    try {
        const result = await new EyeDropper().open();
        const hex = result.sRGBHex.toUpperCase();
        updateDisplay(hex);
        if (forceCopy || settings.autoCopy) navigator.clipboard.writeText(formatted(hex, currentFormat));
        await addToHistory(hex);
        countPick();
        showToast(forceCopy ? `Picked & copied: ${hex}` : `Picked: ${hex}`);
    } catch(_) { /* cancelled */ }
}

// ══════════════════════════════════════════════════
//  HISTORY
// ══════════════════════════════════════════════════
async function addToHistory(hex) {
    const { colorHistory = [] } = await stGet('colorHistory');
    const updated = [hex, ...colorHistory.filter(c => c !== hex)].slice(0, MAX_HISTORY);
    await stSet({ colorHistory: updated });
    renderHistory(updated);
}
async function loadHistory() {
    const { colorHistory = [] } = await stGet('colorHistory');
    renderHistory(colorHistory);
}
function renderHistory(history) {
    colorHistoryEl.innerHTML = '';
    historyEmpty.hidden = history.length > 0;
    history.forEach(color => {
        const wrap = document.createElement('div');
        wrap.className = 'swatch-wrapper';
        const swatch = document.createElement('div');
        swatch.className = 'swatch';
        swatch.style.backgroundColor = color;
        swatch.title = color;
        swatch.addEventListener('click', () => {
            updateDisplay(color);
            navigator.clipboard.writeText(formatted(color, currentFormat))
                .then(() => { if (settings.confirmCopy) showToast(`Picked: ${color}`); });
        });
        const del = document.createElement('button');
        del.className = 'swatch-delete';
        del.innerHTML = '×'; del.title = 'Remove';
        del.addEventListener('click', async e => {
            e.stopPropagation();
            const { colorHistory = [] } = await stGet('colorHistory');
            await stSet({ colorHistory: colorHistory.filter(c => c !== color) });
            await loadHistory();
        });
        wrap.append(swatch, del);
        colorHistoryEl.appendChild(wrap);
    });
}
clearHistoryBtn.addEventListener('click', async e => {
    e.stopPropagation();
    await stSet({ colorHistory: [] });
    renderHistory([]);
    showToast('History cleared');
});

// ══════════════════════════════════════════════════
//  PALETTES
// ══════════════════════════════════════════════════
createPaletteBtn.addEventListener('click', async () => {
    const name = paletteNameInput.value.trim();
    if (!name) { showToast('Enter a palette name', 'error'); return; }
    const { customPalettes = {}, colorHistory = [] } = await stGet(['customPalettes','colorHistory']);
    if (customPalettes[name]) { showToast(`"${name}" already exists`, 'error'); return; }
    customPalettes[name] = [...colorHistory];
    await stSet({ customPalettes });
    paletteNameInput.value = '';
    renderPalettes(customPalettes);
    showToast(`Palette "${name}" created`);
});
paletteNameInput.addEventListener('keydown', e => { if (e.key === 'Enter') createPaletteBtn.click(); });

async function loadPalettes() {
    const { customPalettes = {} } = await stGet('customPalettes');
    renderPalettes(customPalettes);
}
function renderPalettes(palettes) {
    customPalettesEl.innerHTML = '';
    const entries = Object.entries(palettes);
    if (entries.length === 0) {
        const p = document.createElement('p');
        p.className = 'empty-state';
        p.textContent = 'No palettes yet — create one above.';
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
    title.className = 'palette-name'; title.textContent = name;
    const actions = document.createElement('div');
    actions.className = 'palette-actions';
    const addBtn = document.createElement('button');
    addBtn.className = 'palette-action-btn add-btn';
    addBtn.title = 'Add current color'; addBtn.innerHTML = SVG_PLUS;
    addBtn.addEventListener('click', async () => {
        const { customPalettes = {} } = await stGet('customPalettes');
        const list = customPalettes[name] || [];
        if (list.includes(currentHex)) { showToast('Already in palette','info'); return; }
        customPalettes[name] = [currentHex, ...list];
        await stSet({ customPalettes });
        renderPalettes(customPalettes);
        showToast(`Added ${currentHex} → "${name}"`);
    });
    const delBtn = document.createElement('button');
    delBtn.className = 'palette-action-btn delete-btn';
    delBtn.title = 'Delete palette'; delBtn.innerHTML = SVG_TRASH;
    delBtn.addEventListener('click', async () => {
        const { customPalettes = {} } = await stGet('customPalettes');
        delete customPalettes[name];
        await stSet({ customPalettes });
        renderPalettes(customPalettes);
        showToast(`Deleted "${name}"`);
    });
    actions.append(addBtn, delBtn);
    header.append(title, actions);
    const colorsDiv = document.createElement('div');
    colorsDiv.className = 'palette-colors';
    if (colors.length === 0) {
        const hint = document.createElement('span');
        hint.className = 'palette-empty'; hint.textContent = 'No colors yet';
        colorsDiv.appendChild(hint);
    } else {
        colors.forEach(color => {
            const sw = document.createElement('div');
            sw.className = 'palette-swatch';
            sw.style.backgroundColor = color; sw.title = color;
            sw.addEventListener('click', () => {
                updateDisplay(color);
                navigator.clipboard.writeText(formatted(color, currentFormat))
                    .then(() => { if (settings.confirmCopy) showToast(`Picked: ${color}`); });
            });
            colorsDiv.appendChild(sw);
        });
    }
    card.append(header, colorsDiv);
    return card;
}

// ══════════════════════════════════════════════════
//  PAGE PALETTE — extract + export
// ══════════════════════════════════════════════════
extractPageBtn.addEventListener('click', extractPagePalette);

async function extractPagePalette() {
    extractPageBtn.disabled = true;
    extractPageBtn.textContent = 'Extracting…';
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab) throw new Error('no tab');
        if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('https://chromewebstore.google.com'))) {
            throw new Error('restricted url');
        }
        const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: extractColorsInPage
        });
        const colors = (results && results[0] && results[0].result) || [];
        pageColors = colors;
        renderPagePalette(colors);
    } catch (err) {
        console.error('Page palette extraction failed:', err);
        pagePaletteEmpty.hidden = false;
        if (err.message === 'restricted url') {
            pagePaletteEmpty.textContent = 'Browser security restricts extraction on this specific page.';
        } else {
            pagePaletteEmpty.textContent = 'Could not read this page (try a normal web page).';
        }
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
    colors.forEach(color => {
        const sw = document.createElement('div');
        sw.className = 'palette-swatch';
        sw.style.backgroundColor = color;
        sw.title = `Click to copy ${color}`;
        sw.addEventListener('click', () => {
            navigator.clipboard.writeText(color).then(() => showToast(`Copied ${color}`));
        });
        pagePaletteGrid.appendChild(sw);
    });
}

// Builds an export string for the given format from pageColors.
function buildExport(kind) {
    const cols = pageColors;
    if (!cols.length) return '';
    if (kind === 'css') {
        const lines = cols.map((c, i) => `  --color-${i + 1}: ${c};`).join('\n');
        return `:root {\n${lines}\n}`;
    }
    if (kind === 'tailwind') {
        const lines = cols.map((c, i) => `        'color-${i + 1}': '${c}',`).join('\n');
        return `// tailwind.config.js\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n${lines}\n      }\n    }\n  }\n};`;
    }
    if (kind === 'json') {
        return JSON.stringify(cols, null, 2);
    }
    if (kind === 'copy') {
        return cols.join(', ');
    }
    return '';
}

pageExportRow.addEventListener('click', e => {
    const btn = e.target.closest('[data-export]');
    if (!btn) return;
    const kind = btn.dataset.export;
    const text = buildExport(kind);
    if (!text) { showToast('Extract a palette first', 'error'); return; }
    navigator.clipboard.writeText(text).then(() => {
        const labels = { css: 'CSS variables', tailwind: 'Tailwind config', json: 'JSON', copy: 'all colors' };
        showToast(`Copied ${labels[kind] || 'palette'}`);
    });
});

// Runs INSIDE the page (no closure over popup scope).
function extractColorsInPage() {
    function toHex(c) {
        if (!c) return null;
        c = c.trim();
        if (c.startsWith('#')) {
            if (/^#([0-9a-f]{6})$/i.test(c)) return c.toUpperCase();
            if (/^#([0-9a-f]{3})$/i.test(c)) {
                return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3].toUpperCase();
            }
            return null;
        }
        const m = c.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
        if (m) {
            const h = n => parseInt(n).toString(16).padStart(2, '0');
            return `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase();
        }
        return null;
    }
    const freq = {};
    const props = ['color', 'backgroundColor', 'borderTopColor', 'borderBottomColor',
                   'borderLeftColor', 'borderRightColor', 'outlineColor', 'fill', 'stroke'];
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
        } catch (e) {
            // Ignore nodes that cause getComputedStyle to throw
        }
    }
    // CSS custom properties on :root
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
    } catch (e) {}
    return Object.entries(freq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 30)
        .map(e => e[0]);
}

// ══════════════════════════════════════════════════
//  CONTRAST CHECKER (WCAG)
// ══════════════════════════════════════════════════
function relativeLuminance(hex) {
    const r = parseInt(hex.slice(1,3),16) / 255;
    const g = parseInt(hex.slice(3,5),16) / 255;
    const b = parseInt(hex.slice(5,7),16) / 255;
    const lin = c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contrastRatio(a, b) {
    const la = relativeLuminance(a), lb = relativeLuminance(b);
    const hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
}
function updateContrast() {
    const ratio = contrastRatio(contrastFg.value, contrastBg.value);
    const r = ratio.toFixed(2);
    const aa  = ratio >= 4.5 ? '✓ AA' : '✗ AA';
    const aaa = ratio >= 7   ? '✓ AAA' : '✗ AAA';
    const largeAA = ratio >= 3 ? '✓ Large AA' : '✗ Large AA';
    contrastResult.innerHTML =
        `<span class="ratio">${r}:1</span>` +
        `<span class="badges"><b class="${ratio>=4.5?'pass':'fail'}">${aa}</b>` +
        `<b class="${ratio>=7?'pass':'fail'}">${aaa}</b>` +
        `<b class="${ratio>=3?'pass':'fail'}">${largeAA}</b></span>`;
}
contrastFg.addEventListener('input', updateContrast);
contrastBg.addEventListener('input', updateContrast);

// ══════════════════════════════════════════════════
//  REVIEW PROMPT
//  After ~10 successful picks, ask (once) for a review.
// ══════════════════════════════════════════════════
const REVIEW_THRESHOLD = 10;
async function countPick() {
    const { pickCount = 0, reviewPromptDismissed = false } = await stGet(['pickCount', 'reviewPromptDismissed']);
    const next = pickCount + 1;
    await stSet({ pickCount: next });
    if (next >= REVIEW_THRESHOLD && !reviewPromptDismissed) {
        reviewPrompt.hidden = false;
    }
}
function dismissReview() {
    reviewPrompt.hidden = true;
    stSet({ reviewPromptDismissed: true });
}
reviewDismiss.addEventListener('click', dismissReview);
reviewLink.addEventListener('click', () => { dismissReview(); });
reviewLink.href = STORE_URL;

// ══════════════════════════════════════════════════
//  COLLAPSIBLE SECTIONS
// ══════════════════════════════════════════════════
document.querySelectorAll('.cp-section-header').forEach(header => {
    const activate = e => {
        if (e.target.closest('#clearHistoryBtn')) return;
        const section = header.closest('.cp-section');
        const isExpanded = section.classList.toggle('expanded');
        header.setAttribute('aria-expanded', isExpanded);
        const body = document.getElementById(header.getAttribute('aria-controls'));
        if (body) body.setAttribute('aria-hidden', !isExpanded);
    };
    header.addEventListener('click', activate);
    header.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(e); } });
});

// ══════════════════════════════════════════════════
//  MINIMIZE
// ══════════════════════════════════════════════════
let isMinimized = false;
collapseBtn.addEventListener('click', () => {
    isMinimized = !isMinimized;
    document.body.classList.toggle('minimized', isMinimized);
    collapseIcon.innerHTML  = isMinimized ? SVG_EXPAND : SVG_COMPRESS;
    collapseBtn.title       = isMinimized ? 'Expand popup' : 'Minimize popup';
});

// ══════════════════════════════════════════════════
//  SETTINGS VIEW  (replaces main view)
// ══════════════════════════════════════════════════
settingsBtn.addEventListener('click', () => {
    mainView.hidden    = true;
    settingsView.hidden = false;
});
backBtn.addEventListener('click', () => {
    settingsView.hidden = true;
    mainView.hidden    = false;
});

// ── Preference handlers ─────────────────────────
document.querySelectorAll('input[name="defFmt"]').forEach(radio => {
    radio.addEventListener('change', () => {
        settings.defaultFormat = radio.value;
        currentFormat          = radio.value;
        formatBtns.forEach(b => b.classList.toggle('active', b.dataset.format === radio.value));
        colorCodeInput.value   = formatted(currentHex, currentFormat);
        codeDirty = false;
        saveSettings();
    });
});
historyLimitSel.addEventListener('change', () => {
    settings.historyLimit = parseInt(historyLimitSel.value);
    MAX_HISTORY           = settings.historyLimit;
    saveSettings();
});
autoCopyToggle.addEventListener('change',    () => { settings.autoCopy    = autoCopyToggle.checked;    saveSettings(); });
confirmCopyToggle.addEventListener('change', () => { settings.confirmCopy = confirmCopyToggle.checked; saveSettings(); });

// ── Keyboard shortcuts display ──────────────────
async function loadShortcuts() {
    try {
        const commands = await chrome.commands.getAll();
        shortcutsList.innerHTML = '';

        const friendlyNames = {
            '_execute_action': 'Open Pixidrop',
            'copy-last-color': 'Copy last color',
            'activate-eyedropper': 'Pick & copy color'
        };

        commands.forEach(cmd => {
            const row = document.createElement('div');
            row.className = 'shortcut-row';

            const desc = document.createElement('span');
            desc.className   = 'shortcut-desc';
            desc.textContent = friendlyNames[cmd.name] || cmd.description || cmd.name;

            const keyWrap = document.createElement('span');
            keyWrap.className = 'shortcut-key';

            if (cmd.shortcut) {
                cmd.shortcut.split('+').forEach(key => {
                    const badge = document.createElement('span');
                    badge.className   = 'key-badge';
                    badge.textContent = key;
                    keyWrap.appendChild(badge);
                });
            } else {
                const none = document.createElement('span');
                none.className   = 'key-badge';
                none.textContent = 'Not set';
                none.style.opacity = '.5';
                keyWrap.appendChild(none);
            }

            row.append(desc, keyWrap);
            shortcutsList.appendChild(row);
        });
    } catch(_) { /* commands API unavailable */ }
}

editShortcutsBtn.addEventListener('click', () => {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});

// ── External links ──────────────────────────────
document.querySelectorAll('.ext-link').forEach(link => {
    link.addEventListener('click', e => {
        e.preventDefault();
        chrome.tabs.create({ url: link.href });
    });
});

// ══════════════════════════════════════════════════
//  FLOAT WIDGET ON PAGE
//  activeTab (granted by the toolbar click that opened
//  this popup) lets us inject without the `tabs` perm.
// ══════════════════════════════════════════════════
floatBtn.addEventListener('click', async () => {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab) { showToast("Can't find the active tab", 'error'); return; }
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func:   _floatWidgetFn,
            args:   [currentHex, formatted(currentHex, currentFormat)]
        });
        showToast('Swatch pinned to page ✓');
    } catch (err) {
        console.error('Float widget error:', err);
        showToast('Could not inject — try a normal web page', 'error');
    }
});

/** Runs inside the target page (no closure over popup scope). */
function _floatWidgetFn(hex, displayValue) {
    const WIDGET_ID = 'cp-float-root-v2';
    const existing = document.getElementById(WIDGET_ID);
    if (existing) {
        const s = existing.shadowRoot;
        if (s) {
            const strip = s.getElementById('cp-strip');
            const code  = s.getElementById('cp-code');
            if (strip) strip.style.background = hex;
            if (code)  code.textContent        = displayValue;
        }
        return;
    }
    const host = document.createElement('div');
    host.id = WIDGET_ID;
    Object.assign(host.style, { position:'fixed', top:'20px', right:'20px', zIndex:'2147483647' });
    document.body.appendChild(host);

    const shadow = host.attachShadow({ mode:'open' });
    shadow.innerHTML = `
      <style>
        *{box-sizing:border-box;margin:0;padding:0;}
        .w{background:#14142a;border:1px solid #2a2a48;border-radius:12px;width:190px;box-shadow:0 8px 32px rgba(0,0,0,.65);overflow:hidden;user-select:none;}
        .drag{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;background:#1e1e38;cursor:grab;border-bottom:1px solid #2a2a48;}
        .drag:active{cursor:grabbing;}
        .dtitle{color:#6c63ff;font-size:10.5px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;font-family:system-ui,sans-serif;}
        .close{width:20px;height:20px;background:transparent;border:1px solid #2a2a48;border-radius:4px;color:#4e5a70;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;}
        .close:hover{background:#ef4444;color:#fff;border-color:#ef4444;}
        .strip{width:100%;height:50px;background:${hex};transition:background .3s;}
        .bottom{display:flex;align-items:center;gap:7px;padding:9px 10px;}
        .code{flex:1;font-family:monospace;font-weight:700;font-size:13px;color:#f1f5f9;background:none;border:none;outline:none;cursor:default;letter-spacing:.5px;}
        .action{width:28px;height:28px;background:#6c63ff;border:none;border-radius:6px;color:#fff;cursor:pointer;font-size:13px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .15s;}
        .action:hover{background:#5b53e8;}
        .action.ok{background:#22c55e;}
      </style>
      <div class="w">
        <div class="drag" id="drag">
          <span class="dtitle">Pixidrop</span>
          <button class="close" id="cls">×</button>
        </div>
        <div class="strip" id="cp-strip"></div>
        <div class="bottom">
          <div class="code" id="cp-code">${displayValue}</div>
          <button class="action" id="pick" title="Pick color">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>
            </svg>
          </button>
          <button class="action" id="cpy" title="Copy">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
            </svg>
          </button>
        </div>
      </div>`;

    shadow.getElementById('cls').addEventListener('click', () => host.remove());
    
    // Eyedropper API
    const pickBtn = shadow.getElementById('pick');
    if (!window.EyeDropper) { pickBtn.style.display = 'none'; }
    pickBtn.addEventListener('click', async () => {
        try {
            const ed = new window.EyeDropper();
            const res = await ed.open();
            const pickedHex = res.sRGBHex.toUpperCase();
            
            // Update widget visually
            shadow.getElementById('cp-strip').style.background = pickedHex;
            shadow.getElementById('cp-code').textContent = pickedHex;
            
            // Send back to background/extension to update history
            if (chrome && chrome.runtime) {
                chrome.runtime.sendMessage({ type: 'float-picked', hex: pickedHex }).catch(()=>{});
            }
        } catch(e) { /* user cancelled or error */ }
    });

    shadow.getElementById('cpy').addEventListener('click', function() {
        navigator.clipboard.writeText(shadow.getElementById('cp-code').textContent).then(() => {
            this.classList.add('ok'); this.textContent = '✓';
            setTimeout(() => { this.classList.remove('ok'); this.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`; }, 1500);
        });
    });

    // Drag
    const dragEl = shadow.getElementById('drag');
    let dragging=false, sx, sy, ol, ot;
    dragEl.addEventListener('pointerdown', e => {
        if (e.target.id==='cls') return;
        dragging=true; const r=host.getBoundingClientRect();
        sx=e.clientX; sy=e.clientY; ol=r.left; ot=r.top;
        host.style.right='auto'; host.style.left=ol+'px'; host.style.top=ot+'px';
        dragEl.setPointerCapture(e.pointerId); e.preventDefault();
    });
    dragEl.addEventListener('pointermove', e => { if(!dragging) return; host.style.left=(ol+e.clientX-sx)+'px'; host.style.top=(ot+e.clientY-sy)+'px'; });
    dragEl.addEventListener('pointerup', () => { dragging=false; });
}

// ══════════════════════════════════════════════════
//  COMMAND-DRIVEN EYEDROPPER ("pick in one step")
//  The background sets autoEyedropper and opens this popup,
//  which gives us a real user gesture for the EyeDropper.
// ══════════════════════════════════════════════════
chrome.runtime.onMessage.addListener(msg => {
    if (msg && msg.type === 'activate-eyedropper') {
        stSet({ autoEyedropper: false });
        activateEyeDropper(true);
    }
});

// ══════════════════════════════════════════════════
//  INIT
// ══════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async () => {
    copyColorBtn.innerHTML = SVG_COPY;
    collapseIcon.innerHTML = SVG_COMPRESS;

    await loadSettings();

    // Restore last color so the popup never opens on white again.
    const { lastColor } = await stGet('lastColor');
    updateDisplay(lastColor || currentHex, { save: false });

    await Promise.all([loadHistory(), loadPalettes(), loadShortcuts()]);
    updateContrast();

    // If opened by the "pick in one step" shortcut, auto-start the eyedropper.
    const { autoEyedropper = false } = await stGet('autoEyedropper');
    if (autoEyedropper && window.EyeDropper) {
        await stSet({ autoEyedropper: false });
        activateEyeDropper(true);
    }
});

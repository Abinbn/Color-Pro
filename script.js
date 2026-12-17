/* ─────────────────────────────────────────────────────────────────────────────
 * Pixidrop — script.js
 * Client-side image palette extractor + live BeuiColorPicker workbench.
 * Zero uploads, zero external requests.
 * ───────────────────────────────────────────────────────────────────────────── */
'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const C = window.BeuiColorPicker;

  const STORAGE_KEYS = {
    modules: 'pixidrop.visibleModules',
    recent: 'pixidrop.recentColors',
    palettes: 'pixidrop.customPalettes',
    lastColor: 'pixidrop.lastColor',
  };

  const DEFAULT_MODULES = {
    recent: true,
    palettes: true,
    extractor: true,
    contrast: true,
  };

  const MODULE_KEYS = Object.keys(DEFAULT_MODULES);

  // ── Safe Local Storage Helpers ───────────────────────────────────────────
  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / privacy mode errors
    }
  }

  // ── Toast ────────────────────────────────────────────────────────────────
  const toastEl = document.getElementById('toast');
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  // ── App State ────────────────────────────────────────────────────────────
  let visibleModules = { ...DEFAULT_MODULES, ...readJson(STORAGE_KEYS.modules, {}) };
  let recentColors = readJson(STORAGE_KEYS.recent, []).filter((h) => C.parseHex(h));
  let customPalettes = readJson(STORAGE_KEYS.palettes, {});
  let activeHex = C.parseHex(readJson(STORAGE_KEYS.lastColor, '#3478f6'))
    ? C.formatHex(C.parseHex(readJson(STORAGE_KEYS.lastColor, '#3478f6')))
    : '#3478f6';
  let activeFormat = 'hex';

  let loadedImage = null;
  let sampleCanvas = null; // used for direct click-to-sample pixel picking
  let quantizeStep = 16;
  let maxColors = 24;
  let sortMode = 'frequency';
  let displayFormat = 'hex';
  let exportTab = 'css';
  let lastExtracted = [];
  let lastTotalPixels = 0;

  // ── DOM Refs ─────────────────────────────────────────────────────────────
  const webPickerMount = document.getElementById('webPickerMount');
  const webColorOutput = document.getElementById('webColorOutput');
  const webSaveColorBtn = document.getElementById('webSaveColorBtn');
  const webCopyColorBtn = document.getElementById('webCopyColorBtn');

  const webModuleChecks = document.querySelectorAll('[data-web-module]');
  const webPresetBtns = document.querySelectorAll('[data-web-preset]');
  const panelsHiddenNote = document.getElementById('panelsHiddenNote');
  const restorePanelsBtn = document.getElementById('restorePanelsBtn');
  const navExtractorLink = document.getElementById('navExtractorLink');

  const heroBrowseBtn = document.getElementById('heroBrowseBtn');
  const uploadArea = document.getElementById('uploadArea');
  const uploadContent = document.getElementById('uploadContent');
  const imageInput = document.getElementById('imageInput');
  const browseImageBtn = document.getElementById('browseImageBtn');
  const previewStage = document.getElementById('previewStage');
  const clearImageBtn = document.getElementById('clearImageBtn');
  const colorCountEl = document.getElementById('colorCount');
  const paletteBarWrap = document.getElementById('paletteBarWrap');
  const paletteBar = document.getElementById('paletteBar');
  const resultsSection = document.getElementById('resultsSection');
  const paletteGrid = document.getElementById('paletteGrid');
  const exportPanel = document.getElementById('exportPanel');
  const exportCode = document.getElementById('exportCode');
  const copyExportBtn = document.getElementById('copyExportBtn');
  const downloadExportBtn = document.getElementById('downloadExportBtn');

  const webRecentGrid = document.getElementById('webRecentGrid');
  const webRecentEmpty = document.getElementById('webRecentEmpty');
  const webClearRecentBtn = document.getElementById('webClearRecentBtn');

  const webPaletteName = document.getElementById('webPaletteName');
  const webCreatePaletteBtn = document.getElementById('webCreatePaletteBtn');
  const webPalettesList = document.getElementById('webPalettesList');

  const webContrastFgMount = document.getElementById('webContrastFgMount');
  const webContrastBgMount = document.getElementById('webContrastBgMount');
  const webContrastSwapBtn = document.getElementById('webContrastSwapBtn');
  const webContrastPreview = document.getElementById('webContrastPreview');
  const webContrastRatio = document.getElementById('webContrastRatio');
  const webContrastBadges = document.getElementById('webContrastBadges');

  let contrastFgHex = '#f1f5f9';
  let contrastBgHex = '#24272e';

  // ── Mount Primary Color Picker (inline) ──────────────────────────────────
  const mainPicker = C.createColorPicker(webPickerMount, {
    value: activeHex,
    format: activeFormat,
    alpha: true,
    label: 'Primary color picker',
    onValueChange: (hex) => {
      activeHex = hex;
      updateColorReadout();
      writeJson(STORAGE_KEYS.lastColor, hex);
    },
    onValueCommit: (hex) => {
      activeHex = hex;
      updateColorReadout();
      addRecentColor(hex);
    },
    onFormatChange: (fmt) => {
      activeFormat = fmt;
      updateColorReadout();
    },
  });

  function updateColorReadout() {
    webColorOutput.textContent = C.formatColor(activeHex, activeFormat);
  }
  updateColorReadout();

  function selectActiveColor(hex, { save = false } = {}) {
    const parsed = C.parseColor(hex);
    if (!parsed) return;
    activeHex = C.formatHex(parsed);
    mainPicker.setColor(activeHex, { silent: true });
    updateColorReadout();
    writeJson(STORAGE_KEYS.lastColor, activeHex);
    if (save) addRecentColor(activeHex);
  }

  webCopyColorBtn.addEventListener('click', () => {
    const val = C.formatColor(activeHex, activeFormat);
    navigator.clipboard.writeText(val).then(() => showToast(`Copied ${val}`)).catch(() => showToast('Copy failed'));
  });

  webSaveColorBtn.addEventListener('click', () => {
    addRecentColor(activeHex);
    showToast(`Saved ${activeHex.toUpperCase()} to Recent`);
  });

  // ── Visibility Toggles (Picker only vs custom selection) ─────────────────
  function applyModuleVisibility() {
    MODULE_KEYS.forEach((key) => {
      document.querySelectorAll(`[data-web-section="${key}"]`).forEach((el) => {
        el.hidden = !visibleModules[key];
      });
    });

    webModuleChecks.forEach((input) => {
      input.checked = Boolean(visibleModules[input.dataset.webModule]);
    });

    const allHidden = MODULE_KEYS.every((k) => !visibleModules[k]);
    const allShown = MODULE_KEYS.every((k) => Boolean(visibleModules[k]));
    webPresetBtns.forEach((btn) => {
      const mode = btn.dataset.webPreset;
      const active = mode === 'picker-only' ? allHidden : allShown;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const optionalPanelsHidden = !visibleModules.recent && !visibleModules.palettes && !visibleModules.contrast;
    panelsHiddenNote.hidden = !optionalPanelsHidden;
    writeJson(STORAGE_KEYS.modules, visibleModules);
  }

  webModuleChecks.forEach((input) => {
    input.addEventListener('change', () => {
      visibleModules[input.dataset.webModule] = input.checked;
      applyModuleVisibility();
    });
  });

  webPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const show = btn.dataset.webPreset === 'all';
      MODULE_KEYS.forEach((k) => { visibleModules[k] = show; });
      applyModuleVisibility();
    });
  });

  restorePanelsBtn.addEventListener('click', () => {
    MODULE_KEYS.forEach((k) => { visibleModules[k] = true; });
    applyModuleVisibility();
  });

  function ensureExtractorVisible() {
    if (!visibleModules.extractor) {
      visibleModules.extractor = true;
      applyModuleVisibility();
    }
    const sec = document.getElementById('extractor');
    if (sec) sec.scrollIntoView({ behavior: 'smooth' });
  }

  heroBrowseBtn.addEventListener('click', () => {
    ensureExtractorVisible();
    imageInput.click();
  });

  navExtractorLink.addEventListener('click', () => {
    if (!visibleModules.extractor) {
      visibleModules.extractor = true;
      applyModuleVisibility();
    }
  });

  // ── Recent Colors ────────────────────────────────────────────────────────
  function addRecentColor(hex) {
    const clean = C.formatHex(C.parseHex(hex) || C.BLACK);
    recentColors = [clean, ...recentColors.filter((c) => c !== clean)].slice(0, 15);
    writeJson(STORAGE_KEYS.recent, recentColors);
    renderRecent();
  }

  function renderRecent() {
    webRecentGrid.innerHTML = '';
    webRecentEmpty.hidden = recentColors.length > 0;
    recentColors.forEach((hex) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'recent-swatch';
      btn.style.backgroundColor = hex;
      btn.title = `Select ${hex.toUpperCase()}`;
      btn.setAttribute('aria-label', `Select ${hex.toUpperCase()}`);
      btn.addEventListener('click', () => {
        selectActiveColor(hex);
        const val = C.formatColor(hex, activeFormat);
        navigator.clipboard.writeText(val).then(() => showToast(`Copied ${val}`)).catch(() => {});
      });
      webRecentGrid.appendChild(btn);
    });
  }

  webClearRecentBtn.addEventListener('click', () => {
    recentColors = [];
    writeJson(STORAGE_KEYS.recent, recentColors);
    renderRecent();
  });

  // ── Custom Palettes ──────────────────────────────────────────────────────
  webCreatePaletteBtn.addEventListener('click', () => {
    const name = webPaletteName.value.trim();
    if (!name) {
      showToast('Enter a palette name');
      webPaletteName.focus();
      return;
    }
    if (customPalettes[name]) {
      showToast(`"${name}" already exists`);
      return;
    }
    const seed = lastExtracted.length
      ? lastExtracted.slice(0, 8).map((item) => item.hex)
      : recentColors.length
        ? recentColors.slice(0, 8)
        : [activeHex];
    customPalettes[name] = seed;
    writeJson(STORAGE_KEYS.palettes, customPalettes);
    webPaletteName.value = '';
    renderPalettes();
    showToast(`Created "${name}"`);
  });

  webPaletteName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') webCreatePaletteBtn.click();
  });

  function renderPalettes() {
    webPalettesList.innerHTML = '';
    const entries = Object.entries(customPalettes);
    if (!entries.length) {
      const p = document.createElement('p');
      p.className = 'panel-empty';
      p.textContent = 'Save extracted swatches or your recent picks into named sets.';
      webPalettesList.appendChild(p);
      return;
    }
    entries.forEach(([name, colors]) => {
      const row = document.createElement('div');
      row.className = 'saved-palette-row';

      const top = document.createElement('div');
      top.className = 'saved-palette-top';
      const title = document.createElement('span');
      title.className = 'saved-palette-name';
      title.textContent = name;

      const actions = document.createElement('div');
      actions.className = 'picker-readout-actions';
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn-quiet';
      addBtn.textContent = 'Add';
      addBtn.addEventListener('click', () => {
        if (colors.includes(activeHex)) {
          showToast('Already in palette');
          return;
        }
        customPalettes[name] = [activeHex, ...colors];
        writeJson(STORAGE_KEYS.palettes, customPalettes);
        renderPalettes();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-quiet';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => {
        delete customPalettes[name];
        writeJson(STORAGE_KEYS.palettes, customPalettes);
        renderPalettes();
      });

      actions.append(addBtn, delBtn);
      top.append(title, actions);

      const swRow = document.createElement('div');
      swRow.className = 'saved-palette-swatches';
      colors.forEach((hex) => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = 'mini-swatch';
        sw.style.backgroundColor = hex;
        sw.title = hex.toUpperCase();
        sw.setAttribute('aria-label', `Select ${hex.toUpperCase()}`);
        sw.addEventListener('click', () => {
          selectActiveColor(hex);
          navigator.clipboard.writeText(hex.toUpperCase()).then(() => showToast(`Copied ${hex.toUpperCase()}`)).catch(() => {});
        });
        swRow.appendChild(sw);
      });

      row.append(top, swRow);
      webPalettesList.appendChild(row);
    });
  }

  // ── Contrast Checker (morphing popovers) ─────────────────────────────────
  function compositeOver(fgHex, bgHex) {
    const fg = C.parseHex(fgHex) || { r: 241, g: 245, b: 249, a: 1 };
    const bg = C.parseHex(bgHex) || { r: 36, g: 39, b: 46, a: 1 };
    const a = fg.a;
    return C.formatHex({
      r: Math.round(fg.r * a + bg.r * (1 - a)),
      g: Math.round(fg.g * a + bg.g * (1 - a)),
      b: Math.round(fg.b * a + bg.b * (1 - a)),
      a: 1,
    });
  }

  function updateContrast() {
    const eff = compositeOver(contrastFgHex, contrastBgHex);
    const ratio = C.contrastRatio(eff, contrastBgHex);
    webContrastPreview.style.color = contrastFgHex;
    webContrastPreview.style.backgroundColor = contrastBgHex;
    webContrastRatio.textContent = `${ratio.toFixed(2)}:1`;
    webContrastBadges.innerHTML =
      `<span class="wcag-badge ${ratio >= 4.5 ? 'pass' : 'fail'}">${ratio >= 4.5 ? 'AA' : 'AA fail'}</span>` +
      `<span class="wcag-badge ${ratio >= 7 ? 'pass' : 'fail'}">${ratio >= 7 ? 'AAA' : 'AAA fail'}</span>` +
      `<span class="wcag-badge ${ratio >= 3 ? 'pass' : 'fail'}">${ratio >= 3 ? 'Large AA' : 'Large fail'}</span>`;
  }

  const webFgPicker = C.createColorPickerPopover(webContrastFgMount, {
    value: contrastFgHex,
    align: 'start',
    ariaLabel: 'Text color',
    alpha: true,
    onValueChange: (hex) => { contrastFgHex = hex; updateContrast(); },
    onValueCommit: (hex) => { contrastFgHex = hex; updateContrast(); },
  });

  const webBgPicker = C.createColorPickerPopover(webContrastBgMount, {
    value: contrastBgHex,
    align: 'end',
    ariaLabel: 'Background color',
    alpha: false,
    onValueChange: (hex) => { contrastBgHex = hex; updateContrast(); },
    onValueCommit: (hex) => { contrastBgHex = hex; updateContrast(); },
  });

  webContrastSwapBtn.addEventListener('click', () => {
    const prevFg = contrastFgHex;
    contrastFgHex = contrastBgHex;
    contrastBgHex = prevFg;
    webFgPicker.setColor(contrastFgHex, { silent: true, snap: true });
    webBgPicker.setColor(contrastBgHex, { silent: true, snap: true });
    updateContrast();
  });

  // ── Image Upload / Drag & Drop / Paste ───────────────────────────────────
  browseImageBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    imageInput.click();
  });

  uploadArea.addEventListener('click', (e) => {
    if (loadedImage) return;
    if (e.target.closest('button')) return;
    imageInput.click();
  });

  uploadArea.addEventListener('keydown', (e) => {
    if (loadedImage) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      imageInput.click();
    }
  });

  uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.classList.add('dragover');
  });

  uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('dragover'));

  uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleImageFile(e.dataTransfer.files[0]);
    }
  });

  imageInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleImageFile(e.target.files[0]);
    }
  });

  document.addEventListener('paste', (e) => {
    if (!e.clipboardData || !e.clipboardData.items) return;
    for (const item of e.clipboardData.items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          ensureExtractorVisible();
          handleImageFile(file);
        }
        break;
      }
    }
  });

  function handleImageFile(file) {
    if (!file.type.match(/^image\/(png|jpeg|webp)$/)) {
      showToast('Select a PNG, JPEG, or WebP image');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => loadImageFromSrc(ev.target.result, file.name);
    reader.readAsDataURL(file);
  }

  function loadImageFromSrc(src, label) {
    const img = new Image();
    img.onload = () => {
      loadedImage = img;
      // Draw full-res backing canvas for direct click-to-sample pixel picking
      sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = img.naturalWidth || img.width;
      sampleCanvas.height = img.naturalHeight || img.height;
      const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(img, 0, 0, sampleCanvas.width, sampleCanvas.height);

      uploadContent.hidden = true;
      uploadArea.classList.add('has-image');
      clearImageBtn.hidden = false;

      previewStage.innerHTML = '';
      const previewImg = document.createElement('img');
      previewImg.src = src;
      previewImg.alt = label || 'Uploaded image preview';
      previewImg.className = 'image-preview';
      previewImg.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!sampleCanvas) return;
        const rect = previewImg.getBoundingClientRect();
        const x = Math.min(sampleCanvas.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * sampleCanvas.width)));
        const y = Math.min(sampleCanvas.height - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * sampleCanvas.height)));
        const px = sampleCanvas.getContext('2d').getImageData(x, y, 1, 1).data;
        const picked = C.formatHex({ r: px[0], g: px[1], b: px[2], a: 1 });
        selectActiveColor(picked, { save: true });
        showToast(`Sampled ${picked.toUpperCase()} from image`);
      });

      const caption = document.createElement('p');
      caption.className = 'preview-caption';
      caption.textContent = 'Click anywhere on the image to sample a pixel into the color picker.';

      previewStage.append(previewImg, caption);
      previewStage.hidden = false;

      colorCountEl.textContent = 'Analyzing pixels…';
      setTimeout(() => runExtraction(), 20);
    };
    img.src = src;
  }

  clearImageBtn.addEventListener('click', () => {
    loadedImage = null;
    sampleCanvas = null;
    lastExtracted = [];
    lastTotalPixels = 0;
    imageInput.value = '';
    previewStage.innerHTML = '';
    previewStage.hidden = true;
    uploadContent.hidden = false;
    uploadArea.classList.remove('has-image');
    paletteBarWrap.hidden = true;
    resultsSection.hidden = true;
    exportPanel.hidden = true;
    clearImageBtn.hidden = true;
    colorCountEl.textContent = 'Waiting for image';
  });

  // ── Built-in Procedural Sample Images (offline, zero external URLs) ─────
  function generateSampleDataUrl(name) {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');

    if (name === 'coastal') {
      const sky = ctx.createLinearGradient(0, 0, 0, 260);
      sky.addColorStop(0, '#1e3552');
      sky.addColorStop(0.55, '#557996');
      sky.addColorStop(1, '#e6a06e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 640, 260);
      ctx.fillStyle = '#f2cc8f';
      ctx.beginPath();
      ctx.arc(440, 178, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d4659';
      ctx.fillRect(0, 250, 640, 70);
      ctx.fillStyle = '#c47b59';
      ctx.fillRect(0, 315, 640, 85);
      ctx.fillStyle = '#8b4e3b';
      ctx.beginPath();
      ctx.moveTo(0, 250);
      ctx.lineTo(140, 200);
      ctx.lineTo(290, 250);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f4f1de';
      ctx.fillRect(390, 262, 100, 6);
    } else if (name === 'moss') {
      ctx.fillStyle = '#233329';
      ctx.fillRect(0, 0, 640, 400);
      ctx.fillStyle = '#426149';
      ctx.fillRect(0, 220, 640, 180);
      ctx.fillStyle = '#7ea16b';
      ctx.beginPath();
      ctx.arc(170, 210, 110, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9d9b8';
      ctx.beginPath();
      ctx.arc(470, 130, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6c4932';
      ctx.fillRect(310, 80, 44, 320);
      ctx.fillStyle = '#9c6644';
      ctx.fillRect(100, 300, 180, 100);
    } else {
      ctx.fillStyle = '#e7dfd3';
      ctx.fillRect(0, 0, 640, 400);
      ctx.fillStyle = '#335c67';
      ctx.fillRect(60, 120, 160, 220);
      ctx.fillStyle = '#9e2a2b';
      ctx.beginPath();
      ctx.arc(340, 210, 92, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e09f3e';
      ctx.fillRect(430, 90, 145, 250);
      ctx.fillStyle = '#540b0e';
      ctx.fillRect(0, 340, 640, 60);
      ctx.fillStyle = '#2f343b';
      ctx.fillRect(245, 60, 110, 48);
    }
    return canvas.toDataURL('image/png');
  }

  document.querySelectorAll('[data-sample]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.sample;
      loadImageFromSrc(generateSampleDataUrl(key), `${btn.textContent} sample`);
    });
  });

  // ── Extraction Controls ──────────────────────────────────────────────────
  function bindSegGroup(selector, attr, handler) {
    const btns = document.querySelectorAll(selector);
    btns.forEach((btn) => {
      btn.addEventListener('click', () => {
        btns.forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        handler(btn.dataset[attr]);
      });
    });
  }

  bindSegGroup('[data-quantize]', 'quantize', (val) => {
    quantizeStep = Number(val);
    if (loadedImage) runExtraction();
  });

  bindSegGroup('[data-limit]', 'limit', (val) => {
    maxColors = Number(val);
    if (loadedImage) runExtraction();
  });

  bindSegGroup('[data-sort]', 'sort', (val) => {
    sortMode = val;
    if (lastExtracted.length) renderExtracted();
  });

  bindSegGroup('[data-fmt]', 'fmt', (val) => {
    displayFormat = val;
    if (lastExtracted.length) renderExtracted();
  });

  bindSegGroup('[data-export-tab]', 'exportTab', (val) => {
    exportTab = val;
    renderExport();
  });

  // ── Pixel Quantization Engine ────────────────────────────────────────────
  function runExtraction() {
    if (!loadedImage) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const MAX_DIM = 160;
    let width = loadedImage.naturalWidth || loadedImage.width;
    let height = loadedImage.naturalHeight || loadedImage.height;

    if (width > MAX_DIM || height > MAX_DIM) {
      if (width > height) {
        height = Math.round((height * MAX_DIM) / width);
        width = MAX_DIM;
      } else {
        width = Math.round((width * MAX_DIM) / height);
        height = MAX_DIM;
      }
    }

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(loadedImage, 0, 0, width, height);

    const data = ctx.getImageData(0, 0, width, height).data;
    const counts = new Map();
    let total = 0;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const r = Math.min(255, Math.round(data[i] / quantizeStep) * quantizeStep);
      const g = Math.min(255, Math.round(data[i + 1] / quantizeStep) * quantizeStep);
      const b = Math.min(255, Math.round(data[i + 2] / quantizeStep) * quantizeStep);
      const hex = C.formatHex({ r, g, b, a: 1 });
      counts.set(hex, (counts.get(hex) || 0) + 1);
      total++;
    }

    lastTotalPixels = total;
    lastExtracted = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxColors)
      .map(([hex, count]) => ({
        hex,
        count,
        pct: total ? (count / total) * 100 : 0,
        lum: C.relativeLuminance(hex),
        hue: C.rgbaToHsva(C.parseHex(hex)).h,
      }));

    renderExtracted();
  }

  function sortedItems() {
    const items = [...lastExtracted];
    if (sortMode === 'luminance') items.sort((a, b) => b.lum - a.lum);
    else if (sortMode === 'hue') items.sort((a, b) => a.hue - b.hue);
    else items.sort((a, b) => b.count - a.count);
    return items;
  }

  function renderExtracted() {
    const items = sortedItems();
    if (!items.length) {
      colorCountEl.textContent = 'No visible pixels found';
      paletteBarWrap.hidden = true;
      resultsSection.hidden = true;
      exportPanel.hidden = true;
      return;
    }

    colorCountEl.textContent = `${items.length} colors from ${lastTotalPixels.toLocaleString()} px`;
    paletteBarWrap.hidden = false;
    resultsSection.hidden = false;
    exportPanel.hidden = false;

    // Proportional ribbon
    paletteBar.innerHTML = '';
    items.slice(0, 16).forEach((item) => {
      const seg = document.createElement('button');
      seg.type = 'button';
      seg.className = 'palette-bar-seg';
      seg.style.flexGrow = String(Math.max(item.pct, 0.5));
      seg.style.backgroundColor = item.hex;
      const formatted = C.formatColor(item.hex, displayFormat);
      seg.title = `${formatted} (${item.pct.toFixed(1)}%)`;
      seg.setAttribute('aria-label', `Select ${formatted}`);
      seg.addEventListener('click', () => {
        selectActiveColor(item.hex, { save: true });
        navigator.clipboard.writeText(formatted).then(() => showToast(`Copied ${formatted}`)).catch(() => {});
      });
      paletteBar.appendChild(seg);
    });

    // Swatch cards
    paletteGrid.innerHTML = '';
    items.forEach((item) => {
      const formatted = C.formatColor(item.hex, displayFormat);
      const card = document.createElement('div');
      card.className = 'color-card';

      const swatchBtn = document.createElement('button');
      swatchBtn.type = 'button';
      swatchBtn.className = 'color-swatch';
      swatchBtn.style.backgroundColor = item.hex;
      swatchBtn.title = `Copy ${formatted}`;
      swatchBtn.setAttribute('aria-label', `Copy ${formatted}`);
      swatchBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(formatted).then(() => showToast(`Copied ${formatted}`)).catch(() => {});
      });

      const details = document.createElement('div');
      details.className = 'color-details';

      const codeEl = document.createElement('div');
      codeEl.className = 'color-hex';
      codeEl.textContent = formatted;

      const metaRow = document.createElement('div');
      metaRow.className = 'color-meta-row';

      const freqEl = document.createElement('span');
      freqEl.className = 'color-freq';
      freqEl.textContent = `${item.pct.toFixed(1)}%`;

      const useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = 'color-use-btn';
      useBtn.textContent = 'Use';
      useBtn.setAttribute('aria-label', `Load ${formatted} into color picker`);
      useBtn.addEventListener('click', () => {
        selectActiveColor(item.hex, { save: true });
        showToast(`Loaded ${item.hex.toUpperCase()} into picker`);
      });

      metaRow.append(freqEl, useBtn);
      details.append(codeEl, metaRow);
      card.append(swatchBtn, details);
      paletteGrid.appendChild(card);
    });

    renderExport();
  }

  function buildExportString() {
    const items = sortedItems();
    if (!items.length) return '';
    if (exportTab === 'css') {
      const lines = items.map((c, i) => `  --palette-${i + 1}: ${c.hex.toUpperCase()};`).join('\n');
      return `:root {\n${lines}\n}`;
    }
    if (exportTab === 'tailwind') {
      const lines = items.map((c, i) => `        'palette-${i + 1}': '${c.hex.toUpperCase()}',`).join('\n');
      return `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n${lines}\n      }\n    }\n  }\n};`;
    }
    if (exportTab === 'json') {
      return JSON.stringify(
        items.map((c) => ({
          hex: c.hex.toUpperCase(),
          rgb: C.formatColor(c.hex, 'rgb'),
          hsl: C.formatColor(c.hex, 'hsl'),
          share: Number(c.pct.toFixed(2)),
        })),
        null,
        2
      );
    }
    // SVG swatches
    const swW = 80;
    const totalW = items.length * swW;
    const rects = items
      .map((c, i) => `  <rect x="${i * swW}" y="0" width="${swW}" height="120" fill="${c.hex.toUpperCase()}" />`)
      .join('\n');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} 120" width="${totalW}" height="120">\n${rects}\n</svg>`;
  }

  function renderExport() {
    exportCode.textContent = buildExportString();
  }

  copyExportBtn.addEventListener('click', () => {
    const text = buildExportString();
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => showToast(`Copied ${exportTab.toUpperCase()} export`)).catch(() => showToast('Copy failed'));
  });

  downloadExportBtn.addEventListener('click', () => {
    const text = buildExportString();
    if (!text) return;
    const extMap = { css: 'css', tailwind: 'js', json: 'json', svg: 'svg' };
    const mimeMap = { css: 'text/css', tailwind: 'text/javascript', json: 'application/json', svg: 'image/svg+xml' };
    const blob = new Blob([text], { type: mimeMap[exportTab] });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pixidrop-palette.${extMap[exportTab]}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // ── Boot ─────────────────────────────────────────────────────────────────
  applyModuleVisibility();
  renderRecent();
  renderPalettes();
  updateContrast();
});

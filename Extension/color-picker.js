/* ─────────────────────────────────────────────────────────────────────────────
 * Pixidrop — color-picker.js
 * Vanilla JS port of beUI Color Picker (starc007/ui-components, MIT)
 * Zero dependencies, MV3 CSP safe, offline-first.
 *
 * Includes:
 * - HSV / RGB / HSL / Hex (#rgb, #rgba, #rrggbb, #rrggbbaa) color math
 * - Critically-damped glide springs & velocity-tilting teardrop loupe
 * - Arcing preset selection ring (quadratic bezier hop)
 * - Invalid hex horizontal shake feedback
 * - Animated HEX / RGB / HSL format switcher & arrow-key numeric channels
 * - EyeDropper support detection (renders only where supported)
 * - Trigger chip -> area FLIP morph popover mode with focus restoration
 * - Full keyboard navigation & prefers-reduced-motion compliance
 * ───────────────────────────────────────────────────────────────────────────── */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BeuiColorPicker = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ── Color math (mirrors beUI lib/color.ts) ───────────────────────────────
  const BLACK = { r: 0, g: 0, b: 0, a: 1 };
  const HEX_PATTERN = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

  const DEFAULT_PRESETS = [
    { value: '#3478f6', label: 'Blue' },
    { value: '#3fb1d8', label: 'Cyan' },
    { value: '#e66aa4', label: 'Pink' },
    { value: '#e55656', label: 'Red' },
    { value: '#ed9141', label: 'Orange' },
    { value: '#e5b63c', label: 'Amber' },
    { value: '#65a65a', label: 'Green' },
    { value: '#169d83', label: 'Teal' },
  ];

  const DEFAULT_LABELS = {
    dialog: 'Color picker',
    area: 'Saturation and brightness',
    areaRole: '2D slider',
    areaValue: 'Saturation {saturation}%, brightness {brightness}%',
    hue: 'Hue',
    hueValue: '{value} degrees',
    opacity: 'Opacity',
    opacityValue: '{value}%',
    hex: 'Hex color',
    saturation: 'Saturation',
    lightness: 'Lightness',
    red: 'Red',
    green: 'Green',
    blue: 'Blue',
    opacityPercent: 'Opacity percent',
    eyeDropper: 'Pick a color from the screen',
  };

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const round = (n, places = 0) => {
    const f = 10 ** places;
    return Math.round(n * f) / f;
  };

  function hsvaToRgba({ h, s, v, a }) {
    const sat = s / 100;
    const val = v / 100;
    const f = (n) => {
      const k = (n + h / 60) % 6;
      return val - val * sat * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return {
      r: Math.round(f(5) * 255),
      g: Math.round(f(3) * 255),
      b: Math.round(f(1) * 255),
      a: clamp(a, 0, 1),
    };
  }

  function rgbaToHsva({ r, g, b, a = 1 }, previous) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const d = max - Math.min(rn, gn, bn);
    let h = previous ? previous.h : 0;
    if (d) {
      if (max === rn) h = ((gn - bn) / d) % 6;
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    const v = max * 100;
    const s = max ? (d / max) * 100 : (previous ? previous.s : 0);
    return { h, s, v, a: clamp(a, 0, 1) };
  }

  function parseHex(input) {
    if (typeof input !== 'string') return null;
    const match = HEX_PATTERN.exec(input.trim());
    if (!match) return null;
    let hex = match[1];
    if (hex.length <= 4) {
      hex = [...hex].map((c) => c + c).join('');
    }
    const n = (i) => Number.parseInt(hex.slice(i, i + 2), 16);
    return {
      r: n(0),
      g: n(2),
      b: n(4),
      a: hex.length === 8 ? round(n(6) / 255, 2) : 1,
    };
  }

  function formatHex({ r, g, b, a = 1 }) {
    const pair = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    const alphaByte = a < 1 ? pair(a * 255) : '';
    return `#${pair(r)}${pair(g)}${pair(b)}${alphaByte}`;
  }

  function hsvToHsl({ h, s, v }) {
    const sv = s / 100;
    const vv = v / 100;
    const l = vv * (1 - sv / 2);
    const sl = l === 0 || l === 1 ? 0 : (vv - l) / Math.min(l, 1 - l);
    return { h, s: sl * 100, l: l * 100 };
  }

  function hslToHsv(h, s, l, previous, a = 1) {
    const sl = s / 100;
    const ll = l / 100;
    const v = ll + sl * Math.min(ll, 1 - ll);
    return {
      h,
      s: v ? 2 * (1 - ll / v) * 100 : (previous ? previous.s : 0),
      v: v * 100,
      a: clamp(a, 0, 1),
    };
  }

  function parseColor(input) {
    if (typeof input !== 'string') return null;
    const v = input.trim();
    const hex = parseHex(v);
    if (hex) return hex;
    const rgbMatch = v.match(
      /^rgba?\(\s*(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)(?:[,/\s]+(\d*(?:\.\d+)?%?))?\s*\)$/i
    );
    if (rgbMatch) {
      let a = 1;
      if (rgbMatch[4] !== undefined && rgbMatch[4] !== '') {
        a = rgbMatch[4].endsWith('%')
          ? Number(rgbMatch[4].slice(0, -1)) / 100
          : Number(rgbMatch[4]);
      }
      return {
        r: clamp(Math.round(Number(rgbMatch[1])), 0, 255),
        g: clamp(Math.round(Number(rgbMatch[2])), 0, 255),
        b: clamp(Math.round(Number(rgbMatch[3])), 0, 255),
        a: clamp(Number.isFinite(a) ? a : 1, 0, 1),
      };
    }
    const hslMatch = v.match(
      /^hsla?\(\s*(\d+(?:\.\d+)?)(?:deg)?[,\s]+(\d+(?:\.\d+)?)%[,\s]+(\d+(?:\.\d+)?)%(?:[,/\s]+(\d*(?:\.\d+)?%?))?\s*\)$/i
    );
    if (hslMatch) {
      let a = 1;
      if (hslMatch[4] !== undefined && hslMatch[4] !== '') {
        a = hslMatch[4].endsWith('%')
          ? Number(hslMatch[4].slice(0, -1)) / 100
          : Number(hslMatch[4]);
      }
      const hsv = hslToHsv(
        clamp(Number(hslMatch[1]), 0, 360),
        clamp(Number(hslMatch[2]), 0, 100),
        clamp(Number(hslMatch[3]), 0, 100),
        { h: 0, s: 0, v: 0, a: 1 },
        clamp(Number.isFinite(a) ? a : 1, 0, 1)
      );
      return hsvaToRgba(hsv);
    }
    return null;
  }

  function formatColor(hexOrRgba, format) {
    const rgba = typeof hexOrRgba === 'string' ? (parseColor(hexOrRgba) || BLACK) : hexOrRgba;
    const opaque = rgba.a >= 0.999;
    if (format === 'rgb') {
      return opaque
        ? `rgb(${rgba.r}, ${rgba.g}, ${rgba.b})`
        : `rgba(${rgba.r}, ${rgba.g}, ${rgba.b}, ${round(rgba.a, 2)})`;
    }
    if (format === 'hsl') {
      const hsv = rgbaToHsva(rgba);
      const hsl = hsvToHsl(hsv);
      const h = Math.round(hsl.h);
      const s = Math.round(hsl.s);
      const l = Math.round(hsl.l);
      return opaque
        ? `hsl(${h}, ${s}%, ${l}%)`
        : `hsla(${h}, ${s}%, ${l}%, ${round(rgba.a, 2)})`;
    }
    return formatHex(rgba).toUpperCase();
  }

  function relativeLuminance(color) {
    const rgba = typeof color === 'string' ? (parseColor(color) || BLACK) : color;
    const lin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(rgba.r) + 0.7152 * lin(rgba.g) + 0.0722 * lin(rgba.b);
  }

  function contrastRatio(hexA, hexB) {
    const la = relativeLuminance(hexA);
    const lb = relativeLuminance(hexB);
    const hi = Math.max(la, lb);
    const lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  function formatTemplate(str, vars) {
    return str.replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match));
  }

  function prefersReducedMotion() {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // ── Spring loop helper (shared physics matching beUI ease.ts) ────────────
  function createSpringValue(initial, { stiffness, damping, mass }) {
    return {
      value: initial,
      target: initial,
      velocity: 0,
      stiffness,
      damping,
      mass,
    };
  }

  function stepSpring(s, dt) {
    const force = -s.stiffness * (s.value - s.target);
    const damp = -s.damping * s.velocity;
    const accel = (force + damp) / s.mass;
    s.velocity += accel * dt;
    s.value += s.velocity * dt;
    if (Math.abs(s.velocity) < 0.05 && Math.abs(s.target - s.value) < 0.05) {
      s.value = s.target;
      s.velocity = 0;
      return true;
    }
    return false;
  }

  // ── Keyboard stepping (mirrors beUI keyStep) ─────────────────────────────
  function keyStep(event, big) {
    const step = event.shiftKey ? big : 1;
    switch (event.key) {
      case 'ArrowRight': return { axis: 'x', delta: step };
      case 'ArrowLeft': return { axis: 'x', delta: -step };
      case 'ArrowUp': return { axis: 'y', delta: step };
      case 'ArrowDown': return { axis: 'y', delta: -step };
      case 'PageUp': return { axis: 'y', delta: big };
      case 'PageDown': return { axis: 'y', delta: -big };
      case 'Home': return 'min';
      case 'End': return 'max';
      default: return null;
    }
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
    return el;
  }

  function createPipetteIcon() {
    const svg = svgEl('svg', {
      width: 16,
      height: 16,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    });
    svg.appendChild(svgEl('path', { d: 'm2 22 1-1h3l9-9' }));
    svg.appendChild(svgEl('path', { d: 'M3 21v-3l9-9' }));
    svg.appendChild(svgEl('path', { d: 'm15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z' }));
    return svg;
  }

  // ── Overlay layer stack (mirrors beUI lib/layers.ts) ─────────────────────
  const layerStack = [];
  const escapeOwners = new WeakMap();
  let listeningEscape = false;

  function innermostEscapeLayer() {
    for (let i = layerStack.length - 1; i >= 0; i--) {
      if (layerStack[i].escape !== false) return layerStack[i];
    }
    return undefined;
  }

  function openLayer(layer) {
    if (!listeningEscape && typeof document !== 'undefined') {
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') escapeOwners.set(event, innermostEscapeLayer());
      }, true);
      listeningEscape = true;
    }
    layerStack.push(layer);
    return () => {
      const idx = layerStack.indexOf(layer);
      if (idx !== -1) layerStack.splice(idx, 1);
    };
  }

  function ownsEscape(layer, event) {
    if (event.defaultPrevented) return false;
    const owner = escapeOwners.has(event) ? escapeOwners.get(event) : innermostEscapeLayer();
    return owner === layer;
  }

  let pickerIdCounter = 0;

  // ── Core Color Picker Factory ────────────────────────────────────────────
  function createColorPicker(container, options = {}) {
    if (!container) throw new Error('BeuiColorPicker: container element is required');

    const opts = {
      value: '#3478f6',
      format: 'hex',
      alpha: true,
      presets: DEFAULT_PRESETS,
      showPresets: true,
      showFormatSwitch: true,
      showEyeDropper: true,
      showSwatch: true,
      compact: false,
      disabled: false,
      label: 'Color picker',
      labels: {},
      onValueChange: null,
      onValueCommit: null,
      onFormatChange: null,
      ...options,
    };

    const t = (key, vars) => {
      const tpl = opts.labels[key] !== undefined ? opts.labels[key] : DEFAULT_LABELS[key];
      return vars ? formatTemplate(tpl, vars) : tpl;
    };

    const id = `cpk-${++pickerIdCounter}`;
    const FORMATS = ['hex', 'rgb', 'hsl'];
    const FORMAT_LABELS = { hex: 'Hex', rgb: 'RGB', hsl: 'HSL' };

    let alphaEnabled = Boolean(opts.alpha);
    let disabled = Boolean(opts.disabled);
    let format = FORMATS.includes(opts.format) ? opts.format : 'hex';
    let hsva = rgbaToHsva(parseHex(opts.value) || BLACK);
    if (!alphaEnabled) hsva.a = 1;
    let lastHex = formatHex(hsvaToRgba(hsva));

    // DOM scaffold
    const root = document.createElement('fieldset');
    root.className = 'cpk-root';
    root.setAttribute('aria-label', opts.label);
    root.disabled = disabled;

    // 1. Saturation / brightness area
    const area = document.createElement('div');
    area.className = opts.compact ? 'cpk-area is-compact' : 'cpk-area';
    const areaRing = document.createElement('div');
    areaRing.className = 'cpk-area-ring';
    areaRing.setAttribute('aria-hidden', 'true');
    const areaThumbBundle = buildThumb({
      label: t('area'),
      roleDescription: t('areaRole'),
      is2D: true,
    });
    area.append(areaRing, areaThumbBundle.pos);

    // 2. Sliders row (eyedropper + hue + alpha)
    const slidersRow = document.createElement('div');
    slidersRow.className = 'cpk-sliders-row';

    let eyeDropperBtn = null;
    if (opts.showEyeDropper && typeof window !== 'undefined' && window.EyeDropper) {
      eyeDropperBtn = document.createElement('button');
      eyeDropperBtn.type = 'button';
      eyeDropperBtn.className = 'cpk-eyedropper';
      eyeDropperBtn.setAttribute('aria-label', t('eyeDropper'));
      eyeDropperBtn.title = t('eyeDropper');
      eyeDropperBtn.appendChild(createPipetteIcon());
      eyeDropperBtn.addEventListener('click', async () => {
        if (disabled) return;
        try {
          const res = await new window.EyeDropper().open();
          const parsed = parseHex(res.sRGBHex);
          if (!parsed) return;
          update(rgbaToHsva({ ...parsed, a: hsva.a }, hsva));
          commit();
        } catch {
          // Dismissed with Escape
        }
      });
      slidersRow.appendChild(eyeDropperBtn);
    }

    const slidersStack = document.createElement('div');
    slidersStack.className = 'cpk-sliders-stack';

    const hueSlider = buildSlider({
      className: 'cpk-slider cpk-slider-hue',
      label: t('hue'),
      max: 360,
      onInput: (val) => update({ ...hsva, h: val }),
      onCommit: commit,
      getValue: () => hsva.h,
      getValueText: () => t('hueValue', { value: Math.round(hsva.h) }),
    });
    hueSlider.el.style.background =
      'linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)';
    slidersStack.appendChild(hueSlider.el);

    const alphaFill = document.createElement('div');
    alphaFill.className = 'cpk-slider-alpha-fill';
    const alphaTrack = document.createElement('div');
    alphaTrack.className = 'cpk-slider-alpha-track cpk-checker';
    alphaTrack.setAttribute('aria-hidden', 'true');
    alphaTrack.appendChild(alphaFill);

    const alphaSlider = buildSlider({
      className: 'cpk-slider cpk-slider-alpha',
      label: t('opacity'),
      max: 100,
      onInput: (val) => update({ ...hsva, a: Math.round(val) / 100 }),
      onCommit: commit,
      getValue: () => hsva.a * 100,
      getValueText: () => t('opacityValue', { value: Math.round(hsva.a * 100) }),
    });
    alphaSlider.el.insertBefore(alphaTrack, alphaSlider.el.firstChild);
    alphaSlider.el.hidden = !alphaEnabled;
    slidersStack.appendChild(alphaSlider.el);

    slidersRow.appendChild(slidersStack);

    // 3. Fields row (format cycle + hex/channels + swatch)
    const fieldsRow = document.createElement('div');
    fieldsRow.className = 'cpk-fields-row';

    let formatBtn = null;
    let formatLabel = null;
    if (opts.showFormatSwitch) {
      formatBtn = document.createElement('button');
      formatBtn.type = 'button';
      formatBtn.className = 'cpk-format-btn';
      formatLabel = document.createElement('span');
      formatLabel.className = 'cpk-format-label';
      formatLabel.textContent = FORMAT_LABELS[format];
      formatBtn.appendChild(formatLabel);
      formatBtn.addEventListener('click', () => {
        if (disabled) return;
        const next = FORMATS[(FORMATS.indexOf(format) + 1) % FORMATS.length];
        setFormat(next, true);
      });
      fieldsRow.appendChild(formatBtn);
    }

    const hexWrap = document.createElement('div');
    hexWrap.className = 'cpk-hex-wrap';
    const hashPrefix = document.createElement('span');
    hashPrefix.className = 'cpk-hex-hash';
    hashPrefix.setAttribute('aria-hidden', 'true');
    hashPrefix.textContent = '#';
    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.inputMode = 'text';
    hexInput.autocomplete = 'off';
    hexInput.spellcheck = false;
    hexInput.maxLength = 9;
    hexInput.className = 'cpk-field cpk-field-hex';
    hexInput.setAttribute('aria-label', t('hex'));
    hexWrap.append(hashPrefix, hexInput);

    let hexDraft = null;
    const settleHex = () => {
      if (hexDraft === null) return;
      const parsed = parseHex(hexDraft);
      if (parsed) {
        update(rgbaToHsva(parsed, hsva));
        commit();
      } else {
        shakeHex();
      }
      hexDraft = null;
      syncFields();
    };

    hexInput.addEventListener('input', () => {
      const next = hexInput.value.replace(/^#/, '');
      hexDraft = next;
      if (next.length === 6 || next.length === 8) {
        const parsed = parseHex(next);
        if (parsed) update(rgbaToHsva(parsed, hsva));
      }
    });
    hexInput.addEventListener('blur', settleHex);
    hexInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        settleHex();
      } else if (e.key === 'Escape' && hexDraft !== null) {
        e.preventDefault();
        e.stopPropagation();
        hexDraft = null;
        syncFields();
      }
    });

    const channelsWrap = document.createElement('div');
    channelsWrap.className = 'cpk-channels';
    let channelInputs = [];

    const swatch = document.createElement('span');
    swatch.className = 'cpk-swatch cpk-checker';
    swatch.setAttribute('aria-hidden', 'true');
    const swatchFill = document.createElement('span');
    swatchFill.className = 'cpk-swatch-fill';
    swatch.appendChild(swatchFill);

    fieldsRow.append(hexWrap, channelsWrap);
    if (opts.showSwatch) fieldsRow.appendChild(swatch);

    // 4. Presets row with arcing selection ring
    let presetsWrap = null;
    let presetRing = null;
    let presetButtons = [];
    let activePresetIdx = -1;

    if (opts.showPresets && Array.isArray(opts.presets) && opts.presets.length) {
      presetsWrap = document.createElement('div');
      presetsWrap.className = 'cpk-presets';
      presetsWrap.setAttribute('role', 'group');
      presetsWrap.setAttribute('aria-label', 'Presets');

      presetRing = document.createElement('span');
      presetRing.className = 'cpk-preset-ring';
      presetRing.setAttribute('aria-hidden', 'true');
      presetsWrap.appendChild(presetRing);

      presetButtons = opts.presets.map((preset) => {
        const parsed = parseHex(preset.value);
        const normalized = parsed ? formatHex(parsed) : preset.value.toLowerCase();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cpk-preset';
        btn.dataset.value = normalized;
        btn.setAttribute('aria-label', preset.label || normalized);
        btn.setAttribute('aria-pressed', 'false');
        const outer = document.createElement('span');
        outer.className = 'cpk-preset-outer cpk-checker';
        outer.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('span');
        fill.className = 'cpk-preset-fill';
        fill.style.backgroundColor = normalized;
        outer.appendChild(fill);
        btn.appendChild(outer);
        btn.addEventListener('click', () => {
          if (disabled || !parsed) return;
          update(rgbaToHsva(parsed, hsva));
          commit();
        });
        presetsWrap.appendChild(btn);
        return { btn, value: normalized };
      });
    }

    root.append(area, slidersRow, fieldsRow);
    if (presetsWrap) root.appendChild(presetsWrap);
    container.appendChild(root);

    // ── Spring Animation State ─────────────────────────────────────────────
    const areaX = createSpringValue(hsva.s, { stiffness: 700, damping: 50, mass: 0.5 });
    const areaY = createSpringValue(100 - hsva.v, { stiffness: 700, damping: 50, mass: 0.5 });
    const hueX = createSpringValue((hsva.h / 360) * 100, { stiffness: 700, damping: 50, mass: 0.5 });
    const alphaX = createSpringValue(hsva.a * 100, { stiffness: 700, damping: 50, mass: 0.5 });

    const loupes = [
      { bundle: areaThumbBundle, spring: areaX, lift: createSpringValue(0, { stiffness: 520, damping: 24, mass: 0.6 }), tilt: createSpringValue(0, { stiffness: 500, damping: 30, mass: 0.6 }), dragging: false },
      { bundle: hueSlider.thumbBundle, spring: hueX, lift: createSpringValue(0, { stiffness: 520, damping: 24, mass: 0.6 }), tilt: createSpringValue(0, { stiffness: 500, damping: 30, mass: 0.6 }), dragging: false },
      { bundle: alphaSlider.thumbBundle, spring: alphaX, lift: createSpringValue(0, { stiffness: 520, damping: 24, mass: 0.6 }), tilt: createSpringValue(0, { stiffness: 500, damping: 30, mass: 0.6 }), dragging: false },
    ];

    let rafId = null;
    let lastFrameTime = 0;

    function ensureLoop() {
      if (rafId !== null) return;
      lastFrameTime = performance.now();
      rafId = requestAnimationFrame(tick);
    }

    function applyThumbPositions() {
      areaThumbBundle.pos.style.transform = `translate3d(${areaX.value}%, ${areaY.value}%, 0)`;
      hueSlider.thumbBundle.pos.style.transform = `translate3d(${hueX.value}%, 0, 0)`;
      alphaSlider.thumbBundle.pos.style.transform = `translate3d(${alphaX.value}%, 0, 0)`;
    }

    function tick(now) {
      const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
      lastFrameTime = now;
      const reduced = prefersReducedMotion();
      let settled = true;

      for (const s of [areaX, areaY, hueX, alphaX]) {
        if (reduced) {
          s.value = s.target;
          s.velocity = 0;
        } else if (!stepSpring(s, dt)) {
          settled = false;
        }
      }

      applyThumbPositions();

      for (const l of loupes) {
        if (reduced) {
          l.lift.value = 0;
          l.tilt.value = 0;
          l.bundle.loupe.style.opacity = '0';
          continue;
        }
        l.lift.target = l.dragging ? 1 : 0;
        const deg = clamp((-l.spring.velocity / 400) * 16, -16, 16);
        l.tilt.target = l.dragging ? deg : 0;
        const liftDone = stepSpring(l.lift, dt);
        const tiltDone = stepSpring(l.tilt, dt);
        if (!liftDone || !tiltDone || l.dragging) settled = false;

        const p = l.lift.value;
        const clampedOpacity = clamp(p * 1.25, 0, 1);
        const scale = 0.3 + 0.7 * p;
        const yOff = (1 - p) * 16;
        l.bundle.loupe.style.opacity = String(clampedOpacity);
        l.bundle.loupe.style.transform = `translateY(${yOff}px) scale(${scale}) rotate(${l.tilt.value}deg)`;
      }

      if (!settled) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    // ── Drag plumbing ──────────────────────────────────────────────────────
    function attachDrag(el, measureEl, onPoint, onDragState, onEnd) {
      let dragging = false;
      const point = (event) => {
        const rect = measureEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        onPoint(
          clamp((event.clientX - rect.left) / rect.width, 0, 1),
          clamp((event.clientY - rect.top) / rect.height, 0, 1)
        );
      };
      const end = (event) => {
        if (!dragging) return;
        dragging = false;
        try {
          if (el.hasPointerCapture && el.hasPointerCapture(event.pointerId)) {
            el.releasePointerCapture(event.pointerId);
          }
        } catch {
          // Ignore stale capture
        }
        onDragState(false);
        onEnd();
      };
      el.addEventListener('pointerdown', (event) => {
        if (disabled || event.button !== 0) return;
        dragging = true;
        try {
          el.setPointerCapture(event.pointerId);
        } catch {
          // Implicit capture on touch
        }
        const thumb = el.querySelector('.cpk-thumb');
        if (thumb) thumb.focus({ preventScroll: true });
        onDragState(true);
        point(event);
      });
      el.addEventListener('pointermove', (event) => {
        if (dragging) point(event);
      });
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    }

    function setLoupeDragging(idx, active) {
      const l = loupes[idx];
      l.dragging = active;
      l.bundle.thumb.classList.toggle('is-dragging', active);
      ensureLoop();
    }

    attachDrag(
      area,
      area,
      (x, y) => update({ ...hsva, s: x * 100, v: (1 - y) * 100 }),
      (d) => setLoupeDragging(0, d),
      commit
    );

    areaThumbBundle.thumb.addEventListener('keydown', (event) => {
      if (disabled) return;
      const step = keyStep(event, 10);
      if (!step) return;
      event.preventDefault();
      if (step === 'min') update({ ...hsva, s: 0 });
      else if (step === 'max') update({ ...hsva, s: 100 });
      else if (step.axis === 'x') update({ ...hsva, s: hsva.s + step.delta });
      else update({ ...hsva, v: hsva.v + step.delta });
      commit();
    });

    attachDrag(
      hueSlider.el,
      hueSlider.rail,
      (x) => update({ ...hsva, h: x * 360 }),
      (d) => setLoupeDragging(1, d),
      commit
    );

    attachDrag(
      alphaSlider.el,
      alphaSlider.rail,
      (x) => update({ ...hsva, a: Math.round(x * 100) / 100 }),
      (d) => setLoupeDragging(2, d),
      commit
    );

    function buildThumb({ label, roleDescription, is2D }) {
      const pos = document.createElement('div');
      pos.className = 'cpk-thumb-pos';

      const thumb = document.createElement('div');
      thumb.className = 'cpk-thumb';
      thumb.setAttribute('role', 'slider');
      thumb.tabIndex = disabled ? -1 : 0;
      thumb.setAttribute('aria-label', label);
      if (is2D) thumb.setAttribute('aria-roledescription', roleDescription);
      else thumb.setAttribute('aria-orientation', 'horizontal');

      const dot = document.createElement('span');
      dot.className = 'cpk-thumb-dot';
      dot.setAttribute('aria-hidden', 'true');

      const loupe = document.createElement('span');
      loupe.className = 'cpk-loupe';
      loupe.setAttribute('aria-hidden', 'true');
      const loupeDrop = document.createElement('span');
      loupeDrop.className = 'cpk-loupe-drop cpk-checker';
      const loupeColor = document.createElement('span');
      loupeColor.className = 'cpk-loupe-color';
      loupeDrop.appendChild(loupeColor);
      loupe.appendChild(loupeDrop);

      thumb.append(dot, loupe);
      pos.appendChild(thumb);
      return { pos, thumb, dot, loupe, loupeColor };
    }

    function buildSlider({ className, label, max, onInput, onCommit, getValue, getValueText }) {
      const el = document.createElement('div');
      el.className = className;
      const rail = document.createElement('div');
      rail.className = 'cpk-slider-rail';
      const thumbBundle = buildThumb({ label, is2D: false });
      thumbBundle.thumb.setAttribute('aria-valuemin', '0');
      thumbBundle.thumb.setAttribute('aria-valuemax', String(max));
      thumbBundle.thumb.addEventListener('keydown', (event) => {
        if (disabled) return;
        const step = keyStep(event, 10);
        if (!step) return;
        event.preventDefault();
        if (step === 'min') onInput(0);
        else if (step === 'max') onInput(max);
        else onInput(Math.round(getValue()) + step.delta);
        onCommit();
      });
      rail.appendChild(thumbBundle.pos);
      el.appendChild(rail);
      return { el, rail, thumbBundle, getValueText };
    }

    function shakeHex() {
      if (prefersReducedMotion() || !hexWrap.animate) return;
      hexWrap.animate(
        [
          { transform: 'translateX(0)' },
          { transform: 'translateX(-5px)' },
          { transform: 'translateX(5px)' },
          { transform: 'translateX(-3px)' },
          { transform: 'translateX(3px)' },
          { transform: 'translateX(0)' },
        ],
        { duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    }

    // ── Channel fields builder ─────────────────────────────────────────────
    function buildChannelFields() {
      channelsWrap.innerHTML = '';
      channelInputs = [];
      if (format === 'hex') return;

      const specs = format === 'hsl'
        ? [
            { key: 'h', short: 'H', name: t('hue'), max: 360, read: () => Math.round(hsvToHsl(hsva).h), write: (n) => { const hsl = hsvToHsl(hsva); return hslToHsv(n, hsl.s, hsl.l, hsva, hsva.a); } },
            { key: 's', short: 'S', name: t('saturation'), max: 100, read: () => Math.round(hsvToHsl(hsva).s), write: (n) => { const hsl = hsvToHsl(hsva); return hslToHsv(hsl.h, n, hsl.l, hsva, hsva.a); } },
            { key: 'l', short: 'L', name: t('lightness'), max: 100, read: () => Math.round(hsvToHsl(hsva).l), write: (n) => { const hsl = hsvToHsl(hsva); return hslToHsv(hsl.h, hsl.s, n, hsva, hsva.a); } },
          ]
        : [
            { key: 'r', short: 'R', name: t('red'), max: 255, read: () => hsvaToRgba(hsva).r, write: (n) => rgbaToHsva({ ...hsvaToRgba(hsva), r: n }, hsva) },
            { key: 'g', short: 'G', name: t('green'), max: 255, read: () => hsvaToRgba(hsva).g, write: (n) => rgbaToHsva({ ...hsvaToRgba(hsva), g: n }, hsva) },
            { key: 'b', short: 'B', name: t('blue'), max: 255, read: () => hsvaToRgba(hsva).b, write: (n) => rgbaToHsva({ ...hsvaToRgba(hsva), b: n }, hsva) },
          ];

      if (alphaEnabled) {
        specs.push({
          key: 'a',
          short: 'A',
          name: t('opacityPercent'),
          max: 100,
          read: () => Math.round(hsva.a * 100),
          write: (n) => ({ ...hsva, a: n / 100 }),
        });
      }

      for (const spec of specs) {
        const label = document.createElement('label');
        label.className = 'cpk-channel';
        const input = document.createElement('input');
        input.type = 'text';
        input.inputMode = 'numeric';
        input.autocomplete = 'off';
        input.disabled = disabled;
        input.className = 'cpk-field cpk-channel-input';
        input.setAttribute('aria-label', spec.name);
        let draft = null;
        input.addEventListener('input', () => {
          const next = input.value.replace(/[^\d]/g, '').slice(0, 3);
          draft = next;
          input.value = next;
          if (next !== '') update(spec.write(clamp(Number(next), 0, spec.max)));
        });
        input.addEventListener('blur', () => {
          if (draft !== null) commit();
          draft = null;
          input.value = String(spec.read());
        });
        input.addEventListener('keydown', (event) => {
          const delta = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
          if (delta) {
            event.preventDefault();
            draft = null;
            update(spec.write(clamp(spec.read() + delta * (event.shiftKey ? 10 : 1), 0, spec.max)));
            commit();
          } else if (event.key === 'Enter') {
            event.preventDefault();
            draft = null;
            commit();
            input.value = String(spec.read());
          }
        });
        const caption = document.createElement('span');
        caption.className = 'cpk-channel-label';
        caption.setAttribute('aria-hidden', 'true');
        caption.textContent = spec.short;
        label.append(input, caption);
        channelsWrap.appendChild(label);
        channelInputs.push({ input, read: spec.read, getDraft: () => draft });
      }
    }

    function syncFields() {
      const isHex = format === 'hex';
      hexWrap.hidden = !isHex;
      channelsWrap.hidden = isHex;
      if (opts.showSwatch) swatch.hidden = !isHex;

      if (formatBtn && formatLabel) {
        const nextIdx = (FORMATS.indexOf(format) + 1) % FORMATS.length;
        const nextName = FORMATS[nextIdx];
        formatBtn.setAttribute('aria-label', `Format ${FORMAT_LABELS[format]}, switch to ${FORMAT_LABELS[nextName]}`);
      }

      if (isHex) {
        if (hexDraft === null) hexInput.value = lastHex.slice(1).toUpperCase();
      } else {
        for (const c of channelInputs) {
          if (c.getDraft() === null) c.input.value = String(c.read());
        }
      }
    }

    // ── Preset ring hop along quadratic bezier arc (mirrors arc({ strength: -0.3 })) ─
    function updatePresetRing(animateHop) {
      if (!presetsWrap || !presetRing) return;
      const idx = presetButtons.findIndex((p) => p.value === lastHex);
      presetButtons.forEach((p, i) => {
        p.btn.setAttribute('aria-pressed', i === idx ? 'true' : 'false');
      });

      if (idx === -1) {
        presetRing.classList.remove('is-visible');
        activePresetIdx = -1;
        return;
      }

      const targetBtn = presetButtons[idx].btn;
      const tx = targetBtn.offsetLeft - 3;
      const ty = targetBtn.offsetTop - 3;

      if (!targetBtn.offsetParent || (targetBtn.offsetLeft === 0 && targetBtn.offsetTop === 0 && presetsWrap.offsetWidth === 0)) {
        activePresetIdx = idx;
        return;
      }

      const prevIdx = activePresetIdx;
      activePresetIdx = idx;
      const wasVisible = presetRing.classList.contains('is-visible');
      presetRing.classList.add('is-visible');

      if (!animateHop || !wasVisible || prevIdx === -1 || prevIdx === idx || prefersReducedMotion() || !presetRing.animate) {
        presetRing.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
        return;
      }

      const prevBtn = presetButtons[prevIdx].btn;
      const sx = prevBtn.offsetLeft - 3;
      const sy = prevBtn.offsetTop - 3;
      const dx = tx - sx;
      const dy = ty - sy;
      const dist = Math.hypot(dx, dy);
      const lift = Math.max(5, Math.min(28, dist * 0.15));
      const frames = [];
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const arcY = -4 * lift * u * (1 - u);
        frames.push({
          transform: `translate3d(${sx + dx * u}px, ${sy + dy * u + arcY}px, 0)`,
        });
      }
      presetRing.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      presetRing.animate(frames, {
        duration: 320,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      });
    }

    function syncVisuals(animatePreset = true) {
      const rgba = hsvaToRgba(hsva);
      const rgbStr = `rgb(${rgba.r} ${rgba.g} ${rgba.b})`;
      const alphaStr = `rgb(${rgba.r} ${rgba.g} ${rgba.b} / ${hsva.a})`;
      const hueStr = `hsl(${hsva.h} 100% 50%)`;

      area.style.background = `linear-gradient(to top, rgb(0 0 0), transparent), linear-gradient(to right, rgb(255 255 255), ${hueStr})`;
      areaThumbBundle.dot.style.backgroundColor = rgbStr;
      areaThumbBundle.loupeColor.style.backgroundColor = rgbStr;

      const s = Math.round(hsva.s);
      const v = Math.round(hsva.v);
      areaThumbBundle.thumb.setAttribute('aria-valuemin', '0');
      areaThumbBundle.thumb.setAttribute('aria-valuemax', '100');
      areaThumbBundle.thumb.setAttribute('aria-valuenow', String(s));
      areaThumbBundle.thumb.setAttribute('aria-valuetext', t('areaValue', { saturation: s, brightness: v }));

      hueSlider.thumbBundle.dot.style.backgroundColor = hueStr;
      hueSlider.thumbBundle.loupeColor.style.backgroundColor = hueStr;
      hueSlider.thumbBundle.thumb.setAttribute('aria-valuenow', String(Math.round(hsva.h)));
      hueSlider.thumbBundle.thumb.setAttribute('aria-valuetext', hueSlider.getValueText());

      alphaFill.style.background = `linear-gradient(to right, rgb(${rgba.r} ${rgba.g} ${rgba.b} / 0), ${rgbStr})`;
      alphaSlider.thumbBundle.dot.style.backgroundColor = alphaStr;
      alphaSlider.thumbBundle.loupeColor.style.backgroundColor = alphaStr;
      alphaSlider.thumbBundle.thumb.setAttribute('aria-valuenow', String(Math.round(hsva.a * 100)));
      alphaSlider.thumbBundle.thumb.setAttribute('aria-valuetext', alphaSlider.getValueText());

      swatchFill.style.backgroundColor = lastHex;

      areaX.target = hsva.s;
      areaY.target = 100 - hsva.v;
      hueX.target = (hsva.h / 360) * 100;
      alphaX.target = hsva.a * 100;

      syncFields();
      updatePresetRing(animatePreset);
      ensureLoop();
    }

    function update(next, { silent = false, snap = false } = {}) {
      hsva = {
        h: clamp(next.h, 0, 360),
        s: clamp(next.s, 0, 100),
        v: clamp(next.v, 0, 100),
        a: alphaEnabled ? clamp(next.a, 0, 1) : 1,
      };
      const nextHex = formatHex(hsvaToRgba(hsva));
      const changed = nextHex !== lastHex;
      lastHex = nextHex;
      if (snap) {
        areaX.value = areaX.target = hsva.s;
        areaY.value = areaY.target = 100 - hsva.v;
        hueX.value = hueX.target = (hsva.h / 360) * 100;
        alphaX.value = alphaX.target = hsva.a * 100;
      }
      syncVisuals(!snap);
      if (snap) applyThumbPositions();
      if (changed && !silent && typeof opts.onValueChange === 'function') {
        opts.onValueChange(lastHex, { hsva: { ...hsva }, rgba: hsvaToRgba(hsva) });
      }
    }

    function commit() {
      if (typeof opts.onValueCommit === 'function') {
        opts.onValueCommit(lastHex, { hsva: { ...hsva }, rgba: hsvaToRgba(hsva) });
      }
    }

    function setColor(value, { silent = true, snap = false } = {}) {
      const parsed = parseColor(value);
      if (!parsed) return false;
      update(rgbaToHsva(parsed, hsva), { silent, snap });
      return true;
    }

    function setFormat(nextFormat, notify = false) {
      if (!FORMATS.includes(nextFormat)) return;
      format = nextFormat;
      buildChannelFields();
      syncFields();
      if (formatLabel) {
        formatLabel.textContent = FORMAT_LABELS[format];
        if (notify && !prefersReducedMotion()) {
          formatLabel.classList.remove('is-entering');
          void formatLabel.offsetWidth;
          formatLabel.classList.add('is-entering');
        }
      }
      if (notify && typeof opts.onFormatChange === 'function') {
        opts.onFormatChange(format);
      }
    }

    function setAlpha(enabled) {
      alphaEnabled = Boolean(enabled);
      alphaSlider.el.hidden = !alphaEnabled;
      if (!alphaEnabled && hsva.a !== 1) {
        update({ ...hsva, a: 1 }, { silent: false });
      }
      buildChannelFields();
      syncVisuals(false);
    }

    function setDisabled(next) {
      disabled = Boolean(next);
      root.disabled = disabled;
      [areaThumbBundle.thumb, hueSlider.thumbBundle.thumb, alphaSlider.thumbBundle.thumb].forEach((th) => {
        th.tabIndex = disabled ? -1 : 0;
        if (disabled) th.setAttribute('aria-disabled', 'true');
        else th.removeAttribute('aria-disabled');
      });
      if (eyeDropperBtn) eyeDropperBtn.disabled = disabled;
      if (formatBtn) formatBtn.disabled = disabled;
      hexInput.disabled = disabled;
      channelInputs.forEach((c) => { c.input.disabled = disabled; });
      presetButtons.forEach((p) => { p.btn.disabled = disabled; });
    }

    // Initialize
    buildChannelFields();
    areaX.value = areaX.target = hsva.s;
    areaY.value = areaY.target = 100 - hsva.v;
    hueX.value = hueX.target = (hsva.h / 360) * 100;
    alphaX.value = alphaX.target = hsva.a * 100;
    syncVisuals(false);
    applyThumbPositions();
    requestAnimationFrame(() => updatePresetRing(false));

    const handleResize = () => updatePresetRing(false);
    if (typeof window !== 'undefined') window.addEventListener('resize', handleResize);

    return {
      id,
      element: root,
      areaElement: area,
      getHex: () => lastHex,
      getRgba: () => hsvaToRgba(hsva),
      getHsva: () => ({ ...hsva }),
      getFormat: () => format,
      getFormatted: (fmt = format) => formatColor(lastHex, fmt),
      setColor,
      setFormat: (f) => setFormat(f, false),
      setAlpha,
      setDisabled,
      refreshLayout: () => updatePresetRing(false),
      destroy: () => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (typeof window !== 'undefined') window.removeEventListener('resize', handleResize);
        root.remove();
      },
    };
  }

  // ── Popover Mode (Trigger chip morphs into ColorPickerArea) ──────────────
  function createColorPickerPopover(container, options = {}) {
    if (!container) throw new Error('BeuiColorPicker: container element is required');

    const {
      align = 'start',
      triggerLabel = null,
      ariaLabel = 'Choose color',
      ...pickerOpts
    } = options;

    const id = `cpk-pop-${++pickerIdCounter}`;
    let open = false;
    let currentHex = formatHex(parseHex(pickerOpts.value) || BLACK);

    const root = document.createElement('div');
    root.className = 'cpk-root';
    root.dataset.popover = 'true';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'cpk-trigger';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', `${id}-content`);
    trigger.setAttribute('aria-label', ariaLabel);

    const socket = document.createElement('span');
    socket.className = 'cpk-trigger-socket';
    socket.setAttribute('aria-hidden', 'true');

    const chip = document.createElement('span');
    chip.className = 'cpk-trigger-chip cpk-checker';
    const chipFill = document.createElement('span');
    chipFill.className = 'cpk-trigger-chip-fill';
    chipFill.style.backgroundColor = currentHex;
    chip.appendChild(chipFill);
    socket.appendChild(chip);

    const labelEl = document.createElement('span');
    labelEl.className = 'cpk-trigger-label';
    const renderTriggerText = (hex) => {
      if (triggerLabel) {
        labelEl.textContent = triggerLabel;
        return;
      }
      labelEl.innerHTML = '';
      const base = document.createElement('span');
      base.textContent = hex.slice(0, 7).toUpperCase();
      labelEl.appendChild(base);
      const a = hex.slice(7).toUpperCase();
      if (a) {
        const alphaSpan = document.createElement('span');
        alphaSpan.className = 'cpk-trigger-alpha';
        alphaSpan.textContent = a;
        labelEl.appendChild(alphaSpan);
      }
    };
    renderTriggerText(currentHex);

    trigger.append(socket, labelEl);
    root.appendChild(trigger);
    container.appendChild(root);

    // Popover panel attached to body to escape overflow clipping inside extension cards
    const panel = document.createElement('div');
    panel.id = `${id}-content`;
    panel.className = 'cpk-popover-content';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', ariaLabel);
    panel.hidden = true;

    const backdrop = document.createElement('div');
    backdrop.className = 'cpk-popover-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    panel.appendChild(backdrop);

    const picker = createColorPicker(panel, {
      ...pickerOpts,
      compact: true,
      onValueChange: (hex, meta) => {
        currentHex = hex;
        chipFill.style.backgroundColor = hex;
        renderTriggerText(hex);
        if (typeof pickerOpts.onValueChange === 'function') pickerOpts.onValueChange(hex, meta);
      },
      onValueCommit: (hex, meta) => {
        currentHex = hex;
        chipFill.style.backgroundColor = hex;
        renderTriggerText(hex);
        if (typeof pickerOpts.onValueCommit === 'function') pickerOpts.onValueCommit(hex, meta);
      },
    });

    // Stagger children other than area
    Array.from(picker.element.children).forEach((child, idx) => {
      if (child !== picker.areaElement) {
        child.classList.add('cpk-popover-item');
        child.style.transitionDelay = `${80 + idx * 35}ms`;
      }
    });

    document.body.appendChild(panel);

    let closeLayer = null;

    function positionPanel() {
      const tr = trigger.getBoundingClientRect();
      const pw = Math.min(288, document.documentElement.clientWidth - 16);
      panel.style.width = `${pw}px`;
      let left = align === 'end' ? tr.right - pw : tr.left;
      left = clamp(left, 8, Math.max(8, document.documentElement.clientWidth - pw - 8));
      let top = tr.bottom + 8;
      const estimatedH = panel.offsetHeight || 310;
      if (top + estimatedH > window.innerHeight - 8 && tr.top - estimatedH - 8 > 8) {
        top = tr.top - estimatedH - 8;
      }
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
    }

    function morphChip(fromRect, toRect, color, onDone) {
      if (prefersReducedMotion() || !document.body.animate) {
        onDone();
        return;
      }
      const ghost = document.createElement('div');
      ghost.className = 'cpk-morph-ghost';
      ghost.style.backgroundColor = color;
      ghost.style.left = `${fromRect.left}px`;
      ghost.style.top = `${fromRect.top}px`;
      ghost.style.width = `${fromRect.width}px`;
      ghost.style.height = `${fromRect.height}px`;
      document.body.appendChild(ghost);

      const dx = toRect.left - fromRect.left;
      const dy = toRect.top - fromRect.top;
      const sx = toRect.width / Math.max(1, fromRect.width);
      const sy = toRect.height / Math.max(1, fromRect.height);

      const anim = ghost.animate(
        [
          { transform: 'translate3d(0, 0, 0) scale(1, 1)', opacity: 1 },
          { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`, opacity: 0 },
        ],
        { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
      anim.onfinish = () => {
        ghost.remove();
        onDone();
      };
      anim.oncancel = () => {
        ghost.remove();
        onDone();
      };
    }

    const onOutsidePointer = (event) => {
      if (!open) return;
      const target = event.target;
      if (panel.contains(target) || trigger.contains(target)) return;
      setOpen(false);
    };

    const onKeyDown = (event) => {
      if (!open || event.key !== 'Escape') return;
      if (layerRef && !ownsEscape(layerRef, event)) return;
      event.preventDefault();
      setOpen(false);
    };

    const layerRef = {
      contains: (node) => panel.contains(node) || trigger.contains(node),
      escape: true,
    };

    function setOpen(next) {
      if (next === open) return;
      open = next;
      trigger.setAttribute('aria-expanded', String(open));

      if (open) {
        const fromRect = chip.getBoundingClientRect();
        panel.hidden = false;
        positionPanel();
        picker.refreshLayout();
        const toRect = picker.areaElement.getBoundingClientRect();
        picker.areaElement.style.opacity = prefersReducedMotion() ? '1' : '0';

        closeLayer = openLayer(layerRef);
        document.addEventListener('pointerdown', onOutsidePointer, true);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('resize', positionPanel);
        window.addEventListener('scroll', positionPanel, true);

        requestAnimationFrame(() => panel.classList.add('is-open'));
        morphChip(fromRect, toRect, currentHex, () => {
          picker.areaElement.style.opacity = '1';
        });

        const focusTarget = panel.querySelector('[role="slider"], input:not(:disabled), button:not(:disabled)');
        if (focusTarget) focusTarget.focus({ preventScroll: true });
      } else {
        const fromRect = picker.areaElement.getBoundingClientRect();
        const toRect = socket.getBoundingClientRect();
        panel.classList.remove('is-open');
        panel.hidden = true;
        if (closeLayer) {
          closeLayer();
          closeLayer = null;
        }
        document.removeEventListener('pointerdown', onOutsidePointer, true);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', positionPanel);
        window.removeEventListener('scroll', positionPanel, true);

        morphChip(fromRect, toRect, currentHex, () => {});
        const active = document.activeElement;
        if (!active || active === document.body || panel.contains(active)) {
          trigger.focus({ preventScroll: true });
        }
      }
    }

    trigger.addEventListener('click', () => setOpen(!open));

    return {
      picker,
      trigger,
      panel,
      isOpen: () => open,
      setOpen,
      getHex: () => currentHex,
      setColor: (val, cfg) => {
        const ok = picker.setColor(val, cfg);
        if (ok) {
          currentHex = picker.getHex();
          chipFill.style.backgroundColor = currentHex;
          renderTriggerText(currentHex);
        }
        return ok;
      },
      destroy: () => {
        setOpen(false);
        picker.destroy();
        panel.remove();
        root.remove();
      },
    };
  }

  return {
    DEFAULT_PRESETS,
    BLACK,
    clamp,
    hsvaToRgba,
    rgbaToHsva,
    parseHex,
    formatHex,
    hsvToHsl,
    hslToHsv,
    parseColor,
    formatColor,
    relativeLuminance,
    contrastRatio,
    createColorPicker,
    createColorPickerPopover,
  };
});

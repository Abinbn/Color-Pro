# Pixidrop

An offline-first Chrome extension and client-side image palette extractor for designers and developers. Pick any color on screen, customize which panels appear in the popup, extract site or image palettes, export CSS/Tailwind/JSON/SVG tokens, and check WCAG 2.1 contrast.

[![Chrome Web Store](https://img.shields.io/chrome-web-store/users/impebaenajlpnpclnbmkckdibikelgfk?label=Chrome%20Web%20Store&logo=google-chrome&logoColor=white)](https://chromewebstore.google.com/detail/color-picker-pro/impebaenajlpnpclnbmkckdibikelgfk)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-2.1.0-blue.svg)](Extension/manifest.json)
![Website](https://img.shields.io/website?url=https%3A%2F%2Fabinbn.github.io%2FColor-Pro)

---

## Features

| Feature | Description |
|---|---|
| Composable Color Picker | Spring-driven 2D saturation and brightness area with a velocity-tilting teardrop loupe, hue and opacity sliders, EyeDropper support, animated Hex/RGB/HSL switcher, numeric channel nudging, invalid hex shake feedback, and preset swatches with an arcing selection ring. |
| Custom Main-View Panels | Switch immediately between **Picker only** and **All panels**, or toggle **Recent**, **Palettes**, **Page palette**, and **Contrast checker** individually from the popup toolbar or Settings. |
| Contrast Checker | Real-time WCAG 2.1 ratio with AA, AAA, and Large AA results, alpha compositing, swap button, live text preview, and morphing popover color triggers. |
| Page Palette Export | Reads computed colors and `:root` custom properties from the active tab and exports them as CSS variables, Tailwind config, JSON, or a comma-separated list. |
| Web Image Palette Extractor | Client-side pixel analyzer with drag-and-drop, clipboard paste, three built-in local sample images, click-to-sample pixel picking on the preview, quantization and sorting controls, proportional color ribbon, and CSS/Tailwind/JSON/SVG export and download. |
| Color History | Stores the last 5, 10, 15, or 20 picked colors in `chrome.storage.local` with one-click select/copy and per-swatch delete. |
| Custom Palettes | Snapshot history or extracted swatches into named collections and add or remove colors at any time. |
| Floating Swatch Widget | Pin a draggable Shadow DOM swatch card onto any standard webpage with copy and EyeDropper controls. |
| Minimize Mode | Collapse the popup down to its header bar without losing your selected color. |
| Offline and Private | Zero analytics, zero tracking, and zero external requests inside the Chrome extension. |

---

## Installation

### Chrome Web Store (recommended)

1. Open [Pixidrop on the Chrome Web Store](https://chromewebstore.google.com/detail/color-picker-pro/impebaenajlpnpclnbmkckdibikelgfk).
2. Click **Add to Chrome**.
3. Pin **Pixidrop** from the toolbar extensions menu.

### Load Unpacked (from source)

No build step is required. The extension is self-contained inside `Extension/` using plain HTML, CSS, and JavaScript.

1. Clone this repository:
   ```bash
   git clone https://github.com/Abinbn/Color-Pro.git
   cd Color-Pro
   ```
2. Navigate to `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `Extension` folder.

---

## Using the Extension

### Color Picker Controls

- **Area and sliders**: Drag the 2D saturation/brightness square, hue track, or opacity track. A teardrop loupe lifts while dragging and tilts with movement speed.
- **Keyboard support**: Focus any thumb and use Arrow keys (step 1), `Shift` + Arrow (step 10), `PageUp` / `PageDown` (step 10), or `Home` / `End` (bounds).
- **Format fields**: Click the `Hex` / `RGB` / `HSL` button to cycle inputs. Type `#rgb`, `#rgba`, `#rrggbb`, or `#rrggbbaa` in Hex mode (`Enter` commits, `Escape` reverts, invalid strings shake). Use `ArrowUp` / `ArrowDown` (with `Shift` for ±10) inside numeric RGB/HSL/A channels.
- **EyeDropper**: Appears beside the sliders on browsers supporting `window.EyeDropper`.
- **Presets**: Click any preset circle to snap to it; the selection ring arcs between positions.
- **Copy**: Click **Copy** beneath the picker to copy the active value in the selected format.

### Choosing Visible Panels (Picker Only vs. Full Toolkit)

You can keep the main popup minimal or show any combination of tools:

- Click the **sliders icon** in the popup header to open **Main view panels**, or open **Settings**.
- Pick **Picker only** to hide Recent, Palettes, Page palette, and Contrast checker, leaving just the Color Picker.
- Pick **Show all** (or **All panels**) to reveal all four sections.
- Toggle **Recent**, **Palettes**, **Page palette**, or **Contrast** individually. Choices persist in `chrome.storage.local`.

The same toggles appear in the web extractor workbench (`index.html`), persisted in `localStorage`.

### Contrast Checker

Expand **Contrast checker** to compare text and background colors using morphing popover color triggers. Use the swap button to invert foreground and background, preview live text legibility, and check WCAG 2.1 AA (4.5:1), AAA (7:1), and Large AA (3:1) status.

### Page Palette and Export

Expand **Page palette**, click **Extract from this page**, and copy the detected palette as CSS custom properties, Tailwind config, JSON, or a comma-separated list. Chrome blocks script injection on restricted pages such as `chrome://` URLs and the Chrome Web Store.

### Floating Widget and Minimize

- Click the **pin icon** to attach a draggable color swatch to the active page. Clicking it again updates the existing widget with your current color.
- Click the **collapse icon** to minimize the popup to its header bar.

---

## Using the Web Image Palette Extractor

Open `index.html` locally or visit the deployed GitHub Pages site:

1. **Load an image**: Drag and drop, click **Select file**, press `Ctrl+V` / `Cmd+V` to paste from the clipboard, or click one of the three built-in local sample images (**Coastal dusk**, **Cedar and moss**, **Studio glaze**).
2. **Sample exact pixels**: Click anywhere on the full-color preview to load that pixel into the color picker.
3. **Tune extraction**: Adjust color grouping (`Fine`, `Balanced`, `Broad`), swatch count (`12`, `24`, `48`), sort order (`Frequency`, `Luminance`, `Hue`), and readout format (`Hex`, `RGB`, `HSL`).
4. **Inspect and export**: Review the proportional palette bar, copy individual swatches or click **Use** to load one into the picker, and copy or download the palette as **CSS variables**, **Tailwind**, **JSON**, or **SVG swatches**.

All image decoding and quantization run locally on an HTML `<canvas>`.

---

## Keyboard Shortcuts

| Windows and Linux | macOS | Action |
|---|---|---|
| `Alt+Shift+C` | `Command+Shift+C` | Open Pixidrop popup |
| `Ctrl+Shift+K` | `Command+Shift+K` | Copy last picked color |
| `Ctrl+Shift+E` | `Command+Shift+E` | Open popup and activate EyeDropper |

Shortcuts can be customized at `chrome://extensions/shortcuts`.

---

## Settings Reference

| Setting | Options | Default |
|---|---|---|
| Main view panels | Picker only, Show all, or individual toggles for Recent, Palettes, Page palette, Contrast | All shown |
| Default color format | Hex, RGB, HSL | Hex |
| History limit | 5, 10, 15, 20 colors | 10 |
| Opacity slider (alpha) | On / Off | On |
| Auto-copy on pick | On / Off | Off |
| Show copy toast | On / Off | On |

---

## Project Structure

```text
Color-Pro/
├── Extension/
│   ├── manifest.json       Chrome Extension manifest (MV3)
│   ├── tokens.css          Offline graphite OKLCH design tokens
│   ├── color-picker.css    Composable color picker styles
│   ├── color-picker.js     Zero-dependency color picker module (vanilla JS)
│   ├── popup.html          Extension popup markup
│   ├── popup.css           Extension popup styles
│   ├── popup.js            Popup state, module toggles, extraction, contrast
│   ├── background.js       MV3 service worker and keyboard commands
│   └── icon.png            Extension icon
├── index.html              Web image palette extractor and workbench
├── tokens.css              Web OKLCH design tokens (Console graphite theme)
├── base.css                Shared base rules, focus rings, reduced motion
├── styles.css              Web page layout and extractor styles
├── script.js               Image quantization, pixel sampling, export logic
├── privacy/
│   └── index.html          Privacy Policy
├── terms/
│   └── index.html          Terms of Service
└── LICENSE                 MIT License
```

---

## Color Picker Component Credits

The composable color picker (`Extension/color-picker.js` and `Extension/color-picker.css`) is a zero-dependency, MV3-compatible port of the [beUI Color Picker](https://beui.dev/components/motion/color-picker) (`starc007/ui-components`, MIT License). It preserves HSV/RGB/HSL conversion math, spring-damped thumb gliding, velocity-tilted teardrop loupes, arcing preset ring transitions, invalid-hex shake feedback, and chip-to-area popover morphing without requiring a bundler or network requests.

The UI follows neutral dark-graphite surfaces, hairline panel separation, tabular monospace measurements, and accessibility-first contrast and reduced-motion rules inspired by [Hallmark](https://github.com/Nutlope/hallmark).

---

## Contributing

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/my-feature`.
3. Make your changes and test the unpacked extension in `chrome://extensions` and `index.html` in a browser.
4. Open a pull request.

Please [open an issue](https://github.com/Abinbn/Color-Pro/issues) with your Chrome version, extension version, steps to reproduce, and expected vs. actual behavior.

---

## License

Licensed under the [MIT License](LICENSE).

## Author

**Abinbn** at [VAW Technologies](https://vawtech.in/)

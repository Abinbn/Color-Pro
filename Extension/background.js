// background.js — Pixidrop service worker (Manifest V3)
// No dependencies, no tracking, no offscreen document required.
//
// Both keyboard commands use chrome.scripting.executeScript, which is allowed
// by the `activeTab` permission that Chrome grants for commands API shortcuts.
// This means we can copy to the page's clipboard and run the native EyeDropper
// without the scary `tabs` or `clipboardWrite` permissions.

// ── Badge helper ───────────────────────────────────────────────
function flashBadge(text, color) {
    chrome.action.setBadgeText({ text });
    chrome.action.setBadgeBackgroundColor({ color });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1600);
}

// ── Active tab resolver ────────────────────────────────────────
async function getActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
}

// ── copy-last-color ────────────────────────────────────────────
// Copies the most recent color from history straight into the page
// clipboard via an injected function. Shows real success/failure.
async function copyLastColor() {
    const { colorHistory = [] } = await chrome.storage.local.get('colorHistory');
    if (!colorHistory.length) {
        flashBadge('!', '#ef4444');
        return;
    }
    const color = colorHistory[0];
    const tab = await getActiveTab();
    if (!tab) {
        flashBadge('!', '#ef4444');
        return;
    }
    try {
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: async (c) => { await navigator.clipboard.writeText(c); },
            args: [color]
        });
        flashBadge('✓', '#22c55e');
    } catch (_) {
        // Restricted page (chrome://, the Web Store, etc.)
        flashBadge('!', '#ef4444');
    }
}

// ── activate-eyedropper ────────────────────────────────────────
// Opens the popup (which receives a real user gesture from the
// keyboard shortcut) and flags it to auto-start the EyeDropper and
// copy the result — i.e. "pick in one step".
async function pickFromPage() {
    await chrome.storage.local.set({ autoEyedropper: true });
    try { await chrome.action.openPopup(); } catch (_) { /* already open */ }
    // If the popup is already open, tell it directly.
    try { await chrome.runtime.sendMessage({ type: 'activate-eyedropper' }); } catch (_) {}
}

// ── Message listener for Float Widget ──────────────────────
chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'float-picked' && typeof msg.hex === 'string') {
        const picked = msg.hex.toLowerCase();
        chrome.storage.local.get(['colorHistory']).then(res => {
            const history = (res.colorHistory || []).map(c => String(c).toLowerCase());
            const updated = [picked, ...history.filter(c => c !== picked)].slice(0, 20);
            chrome.storage.local.set({ colorHistory: updated, lastColor: picked });
        });
    }
});
chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'copy-last-color') {
        await copyLastColor();
    } else if (command === 'activate-eyedropper') {
        await pickFromPage();
    }
});

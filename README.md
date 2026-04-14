# Colonist Auto-Joiner

A Chrome extension that automatically scans the [colonist.io](https://colonist.io) lobby and joins rooms matching your configured filters.

---

## Features

- Filter by **game type** (Cities & Knights, Seafarers + C&K, etc.)
- Filter by **map** — presets are dynamically shown based on selected game types
- Filter by **room capacity** and **current player count**
- Automatically **disables after joining** a room so you don't get re-joined when you leave
- Skips full rooms

---

## Installation

1. Clone or download this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select the project folder
5. The 🏰 icon will appear in your toolbar

---

## Usage

1. Open [colonist.io](https://colonist.io) and navigate to the **Rooms** lobby
2. Click the extension icon to open the popup
3. Add one or more **game types** using the preset dropdown or custom input
4. Optionally select **maps** — the dropdown shows only maps relevant to your selected game types. Leave empty to match any map
5. Optionally set **player filters** — leave blank for any
6. Click **Save & Apply** and toggle the switch on
7. The scanner will check for matching rooms every 1.5 seconds and click join automatically
8. Once a room is joined, the scanner **turns itself off** — re-enable it manually when you're ready to search again

---

## Architecture

```
colonist-joiner/
├── manifest.json       # Chrome extension config (Manifest V3)
├── background.js       # Service worker — minimal, handles extension lifecycle
├── content.js          # Injected into colonist.io — runs the room scanner
├── popup.js            # Logic for the extension popup UI
├── popup.html          # Popup UI (self-contained with inline styles)
├── icons/              # Extension icons (16, 48, 128px)
├── watch.js            # Dev tool: auto-reloads extension on file changes
└── package.json        # Dev dependencies (chokidar, chrome-remote-interface)
```

### How the scanner works (`content.js`)

- Runs on a configurable interval (default 1500ms)
- Queries the DOM for room rows using a broad set of selectors
- For each row, applies filters in order:
  1. **Game type** — substring match with alias expansion (e.g. `"Seafarers + C&K"` also matches `"Seafarers + Cities & Knights"`) and a lookahead to prevent shorter names matching 5-6P variants
  2. **Map name** — substring match; skipped if no maps are configured
  3. **Player count** — tries to extract count from text, data attributes, DOM slot elements, or aria-labels; if count can't be determined and a filter is set, the room is allowed through rather than silently blocked
  4. **Full room** — skips rooms marked as full
- On match: clicks the join button, then disables the scanner and persists the disabled state to storage so it stays off if the page reloads

### Popup ↔ content script communication

- **Popup → content**: `chrome.tabs.sendMessage` with `UPDATE_CONFIG` when Save is clicked
- **Content → popup**: `chrome.runtime.sendMessage` with `STATUS_UPDATE` for live log updates
- Config is also persisted to `chrome.storage.sync` so it survives page reloads

---

## Dev Workflow (auto-reload)

Requires Chrome to be running with the remote debugging port open:

```bash
npm install
npm run chrome   # launches Chrome with --remote-debugging-port=9222
npm run watch    # watches for file changes and auto-reloads the extension
```

Any `git pull` or file save will trigger an automatic extension reload — no need to visit `chrome://extensions` manually.

> **Note:** Load the extension as unpacked in the debug Chrome window once. The watcher handles all subsequent reloads.

---

## Game Types & Maps

| Game Type | Maps |
|---|---|
| Cities & Knights | Base, Base Random, Black Forest, Gold Rush, Volcano |
| Seafarers + C&K | New Shores, Four Islands, Fog Islands, Through the Desert |

Additional game types (Base Game, Seafarers, C&K 5-6P, Seafarers + C&K 5-6P, Traders & Barbarians) can be added via the preset dropdown. Custom game type keywords and map names can also be entered manually.

// popup.js — Colonist Auto-Joiner

// ─── Known maps per game type ─────────────────────────────────────────────────
const GAME_MAP_PRESETS = {
  "Cities & Knights": [
    "Base", "Base Random", "Black Forest", "Gold Rush", "Volcano",
  ],
  "Seafarers + C&K": [
    "New Shores", "Four Islands", "Fog Islands", "Through the Desert",
  ],
};

let gameTypes = [];
let mapNames = [];
let contentTabId = null;

const enabledToggle = document.getElementById("enabledToggle");
const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const gameTypeChips = document.getElementById("gameTypeChips");
const mapChips = document.getElementById("mapChips");
const presetSelect = document.getElementById("presetSelect");
const addPresetBtn = document.getElementById("addPresetBtn");
const customTypeInput = document.getElementById("customTypeInput");
const addCustomTypeBtn = document.getElementById("addCustomTypeBtn");
const mapPresetSelect = document.getElementById("mapPresetSelect");
const addMapPresetBtn = document.getElementById("addMapPresetBtn");
const addAllMapsBtn = document.getElementById("addAllMapsBtn");
const customMapInput = document.getElementById("customMapInput");
const addCustomMapBtn = document.getElementById("addCustomMapBtn");
const minPlayersInput = document.getElementById("minPlayersInput");
const maxPlayersInput = document.getElementById("maxPlayersInput");
const currentMinInput = document.getElementById("currentMinInput");
const currentMaxInput = document.getElementById("currentMaxInput");
const onlyOpenCheck = document.getElementById("onlyOpenCheck");
const intervalInput = document.getElementById("intervalInput");
const delayInput = document.getElementById("delayInput");
const saveBtn = document.getElementById("saveBtn");
const logText = document.getElementById("logText");
const noPageNotice = document.getElementById("no-page-notice");

// ─── Chip rendering ──────────────────────────────────────────────────────────
function renderChips(container, items, highlightClass, onRemove) {
  container.innerHTML = "";
  items.forEach((item, i) => {
    const chip = document.createElement("div");
    chip.className = "chip" + (i === 0 ? ` ${highlightClass}` : "");
    chip.innerHTML = `
      <span>${item}</span>
      <button class="chip-remove" data-i="${i}" title="Remove">✕</button>
    `;
    container.appendChild(chip);
  });

  container.querySelectorAll(".chip-remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      onRemove(parseInt(btn.dataset.i));
    });
  });
}

function renderGameTypeChips() {
  renderChips(gameTypeChips, gameTypes, "highlight", (i) => {
    gameTypes.splice(i, 1);
    renderGameTypeChips();
  });
  updateMapPresets();
}

// Returns the ordered union of maps available for the currently-selected game types.
function getMapsForSelectedTypes() {
  const seen = new Set();
  const result = [];
  gameTypes.forEach((gt) => {
    const maps = GAME_MAP_PRESETS[gt] || [];
    maps.forEach((m) => {
      if (!seen.has(m)) { seen.add(m); result.push(m); }
    });
  });
  return result;
}

// Repopulate the map preset <select> based on selected game types.
function updateMapPresets() {
  const available = getMapsForSelectedTypes();
  mapPresetSelect.innerHTML = "";

  if (available.length === 0) {
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "— add a game type first —";
    placeholder.disabled = true;
    mapPresetSelect.appendChild(placeholder);
    addAllMapsBtn.disabled = true;
    return;
  }

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "— select map —";
  mapPresetSelect.appendChild(placeholder);

  available.forEach((map) => {
    const opt = document.createElement("option");
    opt.value = map;
    opt.textContent = map;
    mapPresetSelect.appendChild(opt);
  });

  addAllMapsBtn.disabled = false;
}

function renderMapChips() {
  renderChips(mapChips, mapNames, "highlight-blue", (i) => {
    mapNames.splice(i, 1);
    renderMapChips();
  });
}

// ─── Add helpers ──────────────────────────────────────────────────────────────
function addGameType(val) {
  val = val.trim();
  if (!val || gameTypes.includes(val)) return;
  gameTypes.push(val);
  renderGameTypeChips();
}

function addMapName(val) {
  val = val.trim();
  if (!val || mapNames.includes(val)) return;
  mapNames.push(val);
  renderMapChips();
}

// ─── Game type events ─────────────────────────────────────────────────────────
addPresetBtn.addEventListener("click", () => {
  if (presetSelect.value) {
    addGameType(presetSelect.value);
    presetSelect.value = "";
  }
});

addCustomTypeBtn.addEventListener("click", () => {
  addGameType(customTypeInput.value);
  customTypeInput.value = "";
});

customTypeInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    addGameType(customTypeInput.value);
    customTypeInput.value = "";
  }
});

// ─── Map events ───────────────────────────────────────────────────────────────
addMapPresetBtn.addEventListener("click", () => {
  if (mapPresetSelect.value) {
    addMapName(mapPresetSelect.value);
    mapPresetSelect.value = "";
  }
});

addAllMapsBtn.addEventListener("click", () => {
  getMapsForSelectedTypes().forEach((m) => addMapName(m));
});

addCustomMapBtn.addEventListener("click", () => {
  addMapName(customMapInput.value);
  customMapInput.value = "";
});

customMapInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    addMapName(customMapInput.value);
    customMapInput.value = "";
  }
});

// ─── Status display ───────────────────────────────────────────────────────────
function setStatus(enabled, scanning) {
  if (!enabled) {
    statusDot.className = "status-dot off";
    statusText.textContent = "Inactive";
  } else if (scanning) {
    statusDot.className = "status-dot on";
    statusText.textContent = "Scanning…";
  } else {
    statusDot.className = "status-dot";
    statusText.textContent = "Enabled";
  }
}

// ─── Load config from storage ─────────────────────────────────────────────────
function loadConfig() {
  chrome.storage.sync.get("autoJoinerConfig", (result) => {
    const cfg = result.autoJoinerConfig || {};
    gameTypes = cfg.gameTypes || ["Cities & Knights"];
    mapNames = cfg.mapNames || [];
    enabledToggle.checked = cfg.enabled || false;
    onlyOpenCheck.checked = cfg.onlyOpen !== false;
    intervalInput.value = cfg.checkInterval || 1500;
    delayInput.value = cfg.clickDelay || 300;
    minPlayersInput.value = cfg.minPlayers || "";
    maxPlayersInput.value = cfg.maxPlayers || "";
    currentMinInput.value = cfg.currentPlayersMin || "";
    currentMaxInput.value = cfg.currentPlayersMax || "";
    renderGameTypeChips();
    renderMapChips();
    setStatus(cfg.enabled, false);
  });
}

// ─── Build config object ──────────────────────────────────────────────────────
function buildConfig() {
  return {
    enabled: enabledToggle.checked,
    gameTypes,
    mapNames,
    minPlayers: parseInt(minPlayersInput.value) || 0,
    maxPlayers: parseInt(maxPlayersInput.value) || 0,
    currentPlayersMin: parseInt(currentMinInput.value) || 0,
    currentPlayersMax: parseInt(currentMaxInput.value) || 0,
    onlyOpen: onlyOpenCheck.checked,
    checkInterval: parseInt(intervalInput.value) || 1500,
    clickDelay: parseInt(delayInput.value) || 300,
  };
}

// ─── Save & push to content script ───────────────────────────────────────────
saveBtn.addEventListener("click", () => {
  const cfg = buildConfig();
  chrome.storage.sync.set({ autoJoinerConfig: cfg }, () => {
    if (contentTabId) {
      chrome.tabs.sendMessage(contentTabId, { type: "UPDATE_CONFIG", config: cfg }, (resp) => {
        if (chrome.runtime.lastError) {
          logText.textContent = "⚠️ Could not reach content script — reload colonist.io";
        } else {
          const mapPart = mapNames.length > 0 ? ` | maps: ${mapNames.join(", ")}` : "";
          logText.textContent = cfg.enabled
            ? `✅ Scanning: ${gameTypes.join(", ")}${mapPart}`
            : "⏸ Disabled";
        }
      });
    } else {
      logText.textContent = cfg.enabled
        ? "Saved. Open colonist.io to start scanning."
        : "⏸ Disabled";
    }
    setStatus(cfg.enabled, cfg.enabled);
  });
});

enabledToggle.addEventListener("change", () => {
  setStatus(enabledToggle.checked, enabledToggle.checked);
});

// ─── Check for active colonist.io tab ────────────────────────────────────────
function findColonistTab() {
  chrome.tabs.query({ url: "https://colonist.io/*" }, (tabs) => {
    if (tabs && tabs.length > 0) {
      contentTabId = tabs[0].id;
      noPageNotice.style.display = "none";

      chrome.tabs.sendMessage(contentTabId, { type: "GET_STATUS" }, (resp) => {
        if (chrome.runtime.lastError || !resp) return;
        setStatus(resp.enabled, resp.scanning);
        if (resp.lastLog) logText.textContent = resp.lastLog;
      });
    } else {
      contentTabId = null;
      noPageNotice.style.display = "block";
    }
  });
}

// ─── Listen for status updates from content script ───────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "STATUS_UPDATE") {
    logText.textContent = msg.message;
  }
});

// ─── Init ────────────────────────────────────────────────────────────────────
loadConfig();
findColonistTab();

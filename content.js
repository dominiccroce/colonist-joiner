// Colonist.io Auto-Joiner - Content Script

// Aliases let a single chip value match multiple label formats that colonist.io
// uses across different screens (e.g. lobby list vs room creation dialog).
const GAME_TYPE_ALIASES = {
  "C&K 5-6P":              ["C&K 5-6P", "Cities & Knights 5-6P"],
  "Seafarers + C&K":       ["Seafarers + C&K", "Seafarers + Cities & Knights"],
  "Seafarers + C&K 5-6P":  ["Seafarers + C&K 5-6P", "Seafarers + Cities & Knights 5-6P"],
};

(function () {
  let config = {
    enabled: false,
    gameTypes: [],        // e.g. ["Cities & Knights", "Base Game"]
    mapNames: [],         // e.g. ["Standard", "Seafarers"] — empty = any
    minPlayers: 0,        // minimum room capacity (0 = any)
    maxPlayers: 0,        // maximum room capacity (0 = any)
    currentPlayersMin: 0, // min players already joined (0 = any)
    currentPlayersMax: 0, // max players already joined (0 = any)
    onlyOpen: true,
    checkInterval: 1500,
    clickDelay: 300,
  };

  let intervalId = null;
  let lastLog = "";

  // ─── Load config from storage ───────────────────────────────────────────────
  function loadConfig(cb) {
    chrome.storage.sync.get("autoJoinerConfig", (result) => {
      if (result.autoJoinerConfig) {
        config = { ...config, ...result.autoJoinerConfig };
      }
      if (cb) cb();
    });
  }

  // ─── Logging ─────────────────────────────────────────────────────────────────
  function log(msg) {
    if (msg !== lastLog) {
      console.log(`[Colonist Auto-Joiner] ${msg}`);
      lastLog = msg;
      chrome.runtime.sendMessage({ type: "STATUS_UPDATE", message: msg })?.catch(() => {});
    }
  }

  // ─── Player count extraction ──────────────────────────────────────────────────
  // Tries multiple strategies to determine current/total players for a room row.
  // Returns { current, total } or null if count cannot be determined.
  function extractPlayerCount(row, rowText) {
    // Strategy 1: plain text pattern like "2/4" or "3 / 6"
    const textMatch = rowText.match(/(\d+)\s*[\/\-]\s*(\d+)/);
    if (textMatch) {
      return { current: parseInt(textMatch[1]), total: parseInt(textMatch[2]) };
    }

    // Strategy 2: data attributes on the row element
    const cap = row.dataset.capacity || row.dataset.maxPlayers || row.dataset.totalPlayers;
    const cur = row.dataset.currentPlayers || row.dataset.players;
    if (cap) {
      return { current: parseInt(cur) || 0, total: parseInt(cap) };
    }

    // Strategy 3: count player slot elements (filled vs total)
    const slotSelectors = [
      '[class*="player-slot"]', '[class*="player-spot"]',
      '[class*="player-icon"]', '[class*="player-avatar"]',
      '[class*="seat"]', '[class*="PlayerSlot"]',
    ];
    for (const sel of slotSelectors) {
      const slots = row.querySelectorAll(sel);
      if (slots.length > 0) {
        const filled = [...slots].filter(s =>
          !s.classList.toString().match(/empty|open|available/i)
        ).length;
        return { current: filled, total: slots.length };
      }
    }

    // Strategy 4: aria-label on the row (e.g. "3 of 4 players")
    const aria = row.getAttribute("aria-label") || "";
    const ariaMatch = aria.match(/(\d+)\s*of\s*(\d+)/i);
    if (ariaMatch) {
      return { current: parseInt(ariaMatch[1]), total: parseInt(ariaMatch[2]) };
    }

    return null;
  }

  // ─── Main scan logic ─────────────────────────────────────────────────────────
  function scanRooms() {
    if (!config.enabled || config.gameTypes.length === 0) return;

    const roomRows = document.querySelectorAll(
      [
        ".room-row",
        "[class*='room-row']",
        "[class*='lobby-row']",
        "tr.room",
        ".rooms-table tr",
        "[data-room-id]",
        ".game-row",
        "table tbody tr",
      ].join(", ")
    );

    if (roomRows.length === 0) {
      log("No room rows found — waiting for lobby to load...");
      return;
    }

    const filterDesc = buildFilterDesc();
    log(`Scanning ${roomRows.length} room(s) — ${filterDesc}`);

    for (const row of roomRows) {
      const rowText = row.innerText || row.textContent || "";

      // ── Game type filter ────────────────────────────────────────────────────
      // Each chip value may have aliases (e.g. "C&K 5-6P" also matches
      // "Cities & Knights 5-6P"). A negative lookahead prevents shorter strings
      // from matching longer variants (e.g. "Seafarers + C&K" won't match
      // "Seafarers + C&K 5-6P").
      const typeMatched = config.gameTypes.some((type) => {
        const candidates = GAME_TYPE_ALIASES[type] || [type];
        return candidates.some((candidate) => {
          const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          // Only block if followed by the "5-6P" suffix — this prevents
          // "Seafarers + C&K" from matching "Seafarers + C&K 5-6P" without
          // blocking map names that start with digits like "4P: New Shores".
          const re = new RegExp(escaped + "(?!\\s+5-6)", "i");
          return re.test(rowText);
        });
      });
      if (!typeMatched) continue;

      // ── Map name filter ─────────────────────────────────────────────────────
      if (config.mapNames && config.mapNames.length > 0) {
        const mapMatched = config.mapNames.some((map) =>
          rowText.toLowerCase().includes(map.toLowerCase())
        );
        if (!mapMatched) {
          continue;
        }
      }

      // ── Player count filter ─────────────────────────────────────────────────
      const hasCapacityFilter = config.minPlayers > 0 || config.maxPlayers > 0;
      const hasCurrentFilter = config.currentPlayersMin > 0 || config.currentPlayersMax > 0;

      if (hasCapacityFilter || hasCurrentFilter) {
        const counts = extractPlayerCount(row, rowText);
        if (counts) {
          const { current, total } = counts;
          if (config.minPlayers > 0 && total < config.minPlayers) continue;
          if (config.maxPlayers > 0 && total > config.maxPlayers) continue;
          if (config.currentPlayersMin > 0 && current < config.currentPlayersMin) continue;
          if (config.currentPlayersMax > 0 && current > config.currentPlayersMax) continue;
        } else {
          // Could not determine player count — allow the room through rather
          // than silently blocking it. The join attempt itself will fail if
          // the room is actually full or incompatible.
          log(`⚠️ Could not parse player count — allowing room through`);
        }
      }

      // ── Open/full filter ────────────────────────────────────────────────────
      if (config.onlyOpen) {
        const isFull =
          rowText.toLowerCase().includes("full") ||
          row.classList.contains("full") ||
          row.querySelector("[class*='full']");
        if (isFull) {
          log(`Found matching room but it's full — skipping`);
          continue;
        }
      }

      log(`✅ Match found! Attempting to join...`);

      setTimeout(() => {
        const joinBtn = findJoinButton(row);
        if (joinBtn) {
          log(`Clicking join button...`);
          joinBtn.click();
          disableAfterJoin();
        } else {
          log(`⚠️ Couldn't find join button — trying row click`);
          row.click();
          disableAfterJoin();
        }
      }, config.clickDelay);

      return;
    }
  }

  function buildFilterDesc() {
    const parts = [`types: ${config.gameTypes.join(", ")}`];
    if (config.mapNames && config.mapNames.length > 0) {
      parts.push(`maps: ${config.mapNames.join(", ")}`);
    }
    if (config.minPlayers > 0 || config.maxPlayers > 0) {
      const min = config.minPlayers || "any";
      const max = config.maxPlayers || "any";
      parts.push(`capacity: ${min}–${max}`);
    }
    if (config.currentPlayersMin > 0 || config.currentPlayersMax > 0) {
      const min = config.currentPlayersMin || "any";
      const max = config.currentPlayersMax || "any";
      parts.push(`joined: ${min}–${max}`);
    }
    return parts.join(" | ");
  }

  function findJoinButton(container) {
    const selectors = [
      "button",
      "a",
      "[class*='join']",
      "[class*='watch']",
      "[class*='enter']",
      "[class*='play']",
    ];
    for (const sel of selectors) {
      const els = container.querySelectorAll(sel);
      for (const el of els) {
        const t = (el.innerText || el.textContent || el.getAttribute("aria-label") || "").toLowerCase();
        if (
          t.includes("join") ||
          t.includes("watch") ||
          t.includes("enter") ||
          t.includes("play") ||
          t.includes("spectate")
        ) {
          return el;
        }
      }
    }
    return container.querySelector("button, a[href]");
  }

  // ─── Disable after a successful join ─────────────────────────────────────────
  // Turns off scanning in memory, persists it to storage, and notifies the
  // popup so the toggle reflects the new state. This prevents the scanner from
  // restarting when the user leaves a room and the lobby reloads.
  function disableAfterJoin() {
    config.enabled = false;
    stopScanning();
    chrome.storage.sync.set({ autoJoinerConfig: { ...config, enabled: false } });
    chrome.runtime.sendMessage({ type: "STATUS_UPDATE", message: "⏸ Disabled after joining a room — re-enable to scan again" })?.catch(() => {});
    log("⏸ Scanner disabled after join — re-enable in the popup to scan again");
  }

  // ─── Start / stop ────────────────────────────────────────────────────────────
  function startScanning() {
    if (intervalId) return;
    log("🔍 Auto-joiner started");
    intervalId = setInterval(scanRooms, config.checkInterval);
    scanRooms();
  }

  function stopScanning() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
      log("⏸ Auto-joiner paused");
    }
  }

  // ─── Message listener (from popup) ───────────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === "UPDATE_CONFIG") {
      config = { ...config, ...msg.config };
      if (config.enabled) {
        stopScanning();
        startScanning();
      } else {
        stopScanning();
      }
      sendResponse({ ok: true });
    }

    if (msg.type === "GET_STATUS") {
      sendResponse({
        enabled: config.enabled,
        scanning: !!intervalId,
        lastLog,
      });
    }

    if (msg.type === "PING") {
      sendResponse({ ok: true });
    }

    return true;
  });

  // ─── Init ────────────────────────────────────────────────────────────────────
  loadConfig(() => {
    if (config.enabled) startScanning();
    log("Content script loaded on colonist.io");
  });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.autoJoinerConfig) {
      config = { ...config, ...changes.autoJoinerConfig.newValue };
      if (config.enabled && !intervalId) startScanning();
      else if (!config.enabled) stopScanning();
    }
  });
})();

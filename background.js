// Background service worker

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get("autoJoinerConfig", (result) => {
    if (!result.autoJoinerConfig) {
      chrome.storage.sync.set({
        autoJoinerConfig: {
          enabled: false,
          gameTypes: ["Cities & Knights"],
          onlyOpen: true,
          checkInterval: 1500,
          clickDelay: 300,
        },
      });
    }
  });
  updateBadge(false);
});

// ─── Badge indicator ──────────────────────────────────────────────────────────
function updateBadge(enabled) {
  if (enabled) {
    chrome.action.setBadgeText({ text: "ON" });
    chrome.action.setBadgeBackgroundColor({ color: "#3fb950" }); // green
  } else {
    chrome.action.setBadgeText({ text: "" });
  }
}

// Sync badge whenever config is saved
chrome.storage.onChanged.addListener((changes) => {
  if (changes.autoJoinerConfig?.newValue) {
    updateBadge(changes.autoJoinerConfig.newValue.enabled);
  }
});

// Restore badge on browser/extension restart
chrome.storage.sync.get("autoJoinerConfig", (result) => {
  updateBadge(result.autoJoinerConfig?.enabled ?? false);
});

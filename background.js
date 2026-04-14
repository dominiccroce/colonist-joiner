// Background service worker
chrome.runtime.onInstalled.addListener(() => {
  // Set default config on install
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
});

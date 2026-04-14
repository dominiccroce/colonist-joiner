// watch.js — Auto-reloads the Chrome extension when source files change.
// Requires Chrome to be running with --remote-debugging-port=9222
// (run `npm run chrome` first, or `npm run dev` to do both at once)

const chokidar = require("chokidar");
const CDP = require("chrome-remote-interface");

let reloadTimeout;

async function reloadExtension() {
  try {
    const targets = await CDP.List({ port: 9222 });

    // Find our extension's service worker by its background script URL
    const sw = targets.find(
      (t) => t.type === "service_worker" && t.url.includes("background.js")
    );

    if (!sw) {
      console.log(
        "⚠️  Extension service worker not found — is the extension loaded in chrome://extensions?"
      );
      return;
    }

    const client = await CDP({ target: sw.id, port: 9222 });
    await client.Runtime.evaluate({ expression: "chrome.runtime.reload()" });
    await client.close();
    console.log("✅ Extension reloaded!");
  } catch (err) {
    if (err.code === "ECONNREFUSED") {
      console.error(
        "❌  Cannot connect to Chrome.\n" +
          "    Run `npm run chrome` to relaunch Chrome with the debug port enabled."
      );
    } else {
      console.error("❌  Reload error:", err.message);
    }
  }
}

function scheduleReload(filePath) {
  clearTimeout(reloadTimeout);
  reloadTimeout = setTimeout(() => {
    console.log(`📝 Changed: ${filePath}`);
    reloadExtension();
  }, 300); // debounce — wait for all saves to settle
}

const watcher = chokidar.watch(["**/*.js", "**/*.html", "**/*.json"], {
  ignored: ["node_modules/**", "watch.js", "package*.json"],
  ignoreInitial: true,
  persistent: true,
});

watcher.on("change", scheduleReload);
watcher.on("add", scheduleReload);

console.log("👀 Watching for file changes — extension will auto-reload...");

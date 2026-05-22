let state = {
  running: true,
  status: "idle",
  lastAction: "",
};

function setStatus(status, lastAction = "") {
  state.status = status;
  if (lastAction) state.lastAction = lastAction;
  chrome.storage.local.set({ state });
}

async function loadState() {
  const res = await chrome.storage.local.get(["state"]);
  if (res.state) state = res.state;
}

async function anyDownloadInProgress() {
  const items = await chrome.downloads.search({ state: "in_progress" });
  return items.length > 0;
}

async function findAnnaTabs() {
  const tabs = await chrome.tabs.query({});
  return tabs.filter(
    (t) => t.id && t.url && t.url.includes("annas-archive.")
  );
}

async function tryClick(tabId) {
  try {
    const res = await chrome.tabs.sendMessage(tabId, {
      type: "TRY_CLICK_DOWNLOAD",
    });
    return res?.clicked === true;
  } catch {
    return false;
  }
}

async function mainLoop() {
  await loadState();

  if (!state.running) {
    setStatus("paused");
    return;
  }

  if (await anyDownloadInProgress()) {
    setStatus("waiting_download", "download in progress...");
    return;
  }

  const tabs = await findAnnaTabs();
  if (tabs.length === 0) {
    setStatus("idle", "no annas-archive tabs");
    return;
  }

  for (const tab of tabs) {
    const clicked = await tryClick(tab.id);
    if (clicked) {
      setStatus("clicked", `clicked download on tab ${tab.id}`);
      return;
      // Notice tab closing was removed from here so we don't interrupt DDoS challenges
    }
  }

  setStatus("idle", "nothing clickable");
}

setInterval(mainLoop, 4000);
mainLoop();

// Safely clean up /slow_download/ tabs ONLY AFTER a file download has safely initiated.
chrome.downloads.onCreated.addListener((downloadItem) => {
  // Ignore image downloads (in case user manually downloads a picture in another tab)
  if (downloadItem.mime && downloadItem.mime.includes("image")) return;

  chrome.tabs.query({}, (tabs) => {
    for (const t of tabs) {
      // Close tabs that are specifically waiting on the slow_download completion
      if (t.url && t.url.includes("annas-archive.") && t.url.includes("/slow_download/")) {
        chrome.tabs.remove(t.id).catch(() => { });
      }
    }
  });
});

// Handle popup & content script communications
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "SET_RUNNING") {
    state.running = msg.running;
    chrome.storage.local.set({ state });
    sendResponse({ ok: true });
    return;
  }

  if (msg.type === "GET_STATE") {
    sendResponse({ state });
    return;
  }

  if (msg.type === "CONTENT_CLICKED") {
    setStatus("clicked", `content clicked ${msg.what}`);
    sendResponse({ ok: true });
    return;
  }

  if (msg.type === "LINK_EXPIRED_FALLBACK") {
    chrome.tabs.query({}, (tabs) => {
      const annaTabs = tabs.filter(t => t.url && t.url.includes("annas-archive."));
      const md5Tab = annaTabs.find(t => t.url.includes("/md5/")) || annaTabs[0];
      if (md5Tab) {
        chrome.tabs.reload(md5Tab.id); // Reload closest book page
      }
      if (sender.tab?.id) {
        chrome.tabs.remove(sender.tab.id).catch(() => { }); // Close the broken CDN tab
      }
    });
    sendResponse({ ok: true });
    return;
  }
});

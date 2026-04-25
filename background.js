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
    (t) => t.id && t.url && t.url.startsWith("https://annas-archive.gl/"),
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

async function closeTab(tabId) {
  try {
    await chrome.tabs.remove(tabId);
  } catch { }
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

      // allow download to begin, then close tab
      setTimeout(() => closeTab(tab.id), 1500);
      return;
    }
  }

  setStatus("idle", "nothing clickable");
}

setInterval(mainLoop, 4000);
mainLoop();

// popup controls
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

    // close tab soon after content-script click
    if (sender.tab?.id) {
      setTimeout(() => closeTab(sender.tab.id), 1500);
    }

    sendResponse({ ok: true });
    return;
  }
});

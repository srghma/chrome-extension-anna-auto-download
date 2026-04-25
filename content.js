async function isRunning() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["state"], (res) => {
      resolve(res.state?.running !== false);
    });
  });
}

function findLinkByText(textNeedle) {
  const needle = textNeedle.trim().toLowerCase();
  const candidates = [...document.querySelectorAll("a, button")];

  for (const el of candidates) {
    const text = (el.innerText || "").trim().toLowerCase();
    if (text === needle || text.includes(needle)) {
      return el;
    }
  }

  return null;
}

let clickedSlow = false;

async function tryAutoClickSlowPartner() {
  if (clickedSlow) return;
  if (!(await isRunning())) return;

  const el = findLinkByText("Slow Partner Server #1");
  if (!el) return;

  clickedSlow = true;
  el.click();

  chrome.runtime.sendMessage({
    type: "CONTENT_CLICKED",
    what: "slow_partner_1",
    url: location.href,
  });
}

// MutationObserver: reacts instantly when DOM changes
const obs = new MutationObserver(() => {
  tryAutoClickSlowPartner();
});

obs.observe(document.documentElement, {
  childList: true,
  subtree: true,
});

// Also run once immediately
tryAutoClickSlowPartner();

// still allow background polling clicks (Download now etc)
function clickIfExists(text) {
  const el = findLinkByText(text);
  if (!el) return false;
  el.click();
  return true;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "TRY_CLICK_DOWNLOAD") {
    const clicked =
      clickIfExists("Slow Partner Server #1") || clickIfExists("Download now");

    sendResponse({ clicked });
    return;
  }
});

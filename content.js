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
let clickedDl = false;
let cdnChecked = false;

async function tryAutoClick() {
  if (!(await isRunning())) return;

  const isAnna = location.hostname.includes("annas-archive.");
  const text = (document.body?.innerText || "").toLowerCase();

  // ----- LOGIC FOR ANNA'S ARCHIVE PAGES -----
  if (isAnna) {
    // 1. Handle "429 Too Many Requests"
    if (text.includes("429 too many requests")) {
      setTimeout(() => location.reload(), 120000); // Wait 2 mins, then reload
      return;
    }

    // 2. Handle "Too many downloads at the same time"
    if (text.includes("too many downloads at the same time from the same ip address")) {
      setTimeout(() => location.reload(), 120000); // Wait 2 mins, then reload
      return;
    }

    // 3. Click Slow Partner / Slow Download
    if (!clickedSlow) {
      const slowBtn = findLinkByText("slow partner server #1") ||
        findLinkByText("slow download #1") ||
        findLinkByText("slow partner server #2");
      if (slowBtn) {
        clickedSlow = true;
        slowBtn.click();
        chrome.runtime.sendMessage({ type: "CONTENT_CLICKED", what: "slow_partner" });
        return;
      }
    }

    // 4. Click Download Now
    if (!clickedDl) {
      const dlBtn = findLinkByText("download now");
      if (dlBtn) {
        clickedDl = true;
        dlBtn.click();
        chrome.runtime.sendMessage({ type: "CONTENT_CLICKED", what: "download_now" });
        return;
      }
    }
  }

  // ----- LOGIC FOR CDN PAGES (External Domains) -----
  else {
    // Fast exit so we don't bog down random sites user visits
    if (cdnChecked) return;
    cdnChecked = true;

    // Detect "link expired"
    if (text.includes("link expired") || text.includes("expired link")) {
      const ref = document.referrer || "";
      // If we know we came from an Anna slow_download page, extract UUID & go back to md5 page
      if (ref.includes("/slow_download/")) {
        try {
          const refUrl = new URL(ref);
          const uuid = refUrl.pathname.split("/slow_download/")[1];
          if (uuid) {
            // Re-navigates the expired tab to the original book page, restarting the flow
            location.replace(`${refUrl.origin}/md5/${uuid}`);
            return;
          }
        } catch (e) { }
      }
      // Fallback if referrer doesn't exist
      chrome.runtime.sendMessage({ type: "LINK_EXPIRED_FALLBACK" });
    }
  }
}

// Debounce MutationObserver so it doesn't freeze the page
let clickDebounce;
const obs = new MutationObserver(() => {
  clearTimeout(clickDebounce);
  clickDebounce = setTimeout(tryAutoClick, 500);
});

obs.observe(document.documentElement, {
  childList: true,
  subtree: true,
});

// Also run once immediately
tryAutoClick();

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "TRY_CLICK_DOWNLOAD") {
    tryAutoClick();
    sendResponse({ clicked: clickedSlow || clickedDl });
  }
});

async function getState() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "GET_STATE" }, (res) => {
      resolve(res.state);
    });
  });
}

async function setRunning(running) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "SET_RUNNING", running }, () => {
      resolve();
    });
  });
}

function render(state) {
  const btn = document.getElementById("toggleBtn");
  const status = document.getElementById("status");
  const lastAction = document.getElementById("lastAction");

  if (state.running) {
    btn.textContent = "Pause";
  } else {
    btn.textContent = "Start";
  }

  status.textContent = state.status || "unknown";
  lastAction.textContent = state.lastAction || "";
}

async function refresh() {
  const state = await getState();
  render(state);
}

document.getElementById("toggleBtn").addEventListener("click", async () => {
  const state = await getState();
  await setRunning(!state.running);
  await refresh();
});

// refresh periodically while popup open
setInterval(refresh, 500);
refresh();

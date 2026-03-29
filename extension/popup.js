const DEFAULTS = {
  enabled: true,
  observeMutations: true,
  processPreCode: false,
  unmappedBehavior: "keep",
  devLogUnmapped: false
};

async function loadSettings() {
  const r = await chrome.storage.sync.get("settings");
  return { ...DEFAULTS, ...(r.settings || {}) };
}

async function saveSettings(partial) {
  const cur = await loadSettings();
  await chrome.storage.sync.set({ settings: { ...cur, ...partial } });
}

function setStatus(text) {
  const el = document.getElementById("status");
  if (el) el.textContent = text;
}

document.getElementById("toggle")?.addEventListener("click", async () => {
  const s = await loadSettings();
  await saveSettings({ enabled: !s.enabled });
  const next = await loadSettings();
  setStatus(next.enabled ? "已启用（页面将自动刷新）" : "已关闭（页面将自动刷新）");
});

document.getElementById("opts")?.addEventListener("click", (e) => {
  e.preventDefault();
  if (chrome.runtime.openOptionsPage) chrome.runtime.openOptionsPage();
});

(async () => {
  const s = await loadSettings();
  setStatus(s.enabled ? "当前：启用" : "当前：关闭");
})();

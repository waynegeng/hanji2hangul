const DEFAULTS = {
  enabled: true,
  observeMutations: true,
  processPreCode: false,
  unmappedBehavior: "keep",
  devLogUnmapped: false
};

chrome.runtime.onInstalled.addListener(async () => {
  const { settings } = await chrome.storage.sync.get("settings");
  if (!settings) {
    await chrome.storage.sync.set({ settings: { ...DEFAULTS } });
  }
});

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

function bind() {
  const unmapped = document.getElementById("unmapped");
  const processPreCode = document.getElementById("processPreCode");
  const observeMutations = document.getElementById("observeMutations");
  const devLogUnmapped = document.getElementById("devLogUnmapped");
  const saved = document.getElementById("saved");

  loadSettings().then((s) => {
    if (unmapped) unmapped.value = s.unmappedBehavior;
    if (processPreCode) processPreCode.checked = s.processPreCode;
    if (observeMutations) observeMutations.checked = s.observeMutations;
    if (devLogUnmapped) devLogUnmapped.checked = s.devLogUnmapped;
  });

  async function persist() {
    const cur = await loadSettings();
    const next = {
      ...cur,
      unmappedBehavior: /** @type {'keep'|'replacement'|'skip'} */ (
        unmapped?.value || "keep"
      ),
      processPreCode: !!processPreCode?.checked,
      observeMutations: !!observeMutations?.checked,
      devLogUnmapped: !!devLogUnmapped?.checked
    };
    await chrome.storage.sync.set({ settings: next });
    if (saved) {
      saved.textContent = "已保存。部分选项需刷新页面后生效。";
      setTimeout(() => {
        saved.textContent = "";
      }, 2500);
    }
  }

  [unmapped, processPreCode, observeMutations, devLogUnmapped].forEach((el) => {
    el?.addEventListener("change", persist);
  });
}

bind();

/**
 * 转写逻辑（与 transcribe.js 保持一致；此处为经典脚本以便兼容所有 Chrome 版本）
 * @param {number} cp
 */
function isHanCodePoint(cp) {
  return (
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x20000 && cp <= 0x2a6df) ||
    (cp >= 0x2a700 && cp <= 0x2b73f) ||
    (cp >= 0x2b740 && cp <= 0x2b81f) ||
    (cp >= 0x2b820 && cp <= 0x2ceaf) ||
    (cp >= 0x2ceb0 && cp <= 0x2ebef) ||
    (cp >= 0x30000 && cp <= 0x3134f) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x2f800 && cp <= 0x2fa1f)
  );
}

function textContainsHan(text) {
  for (const ch of text) {
    if (isHanCodePoint(ch.codePointAt(0))) return true;
  }
  return false;
}

/**
 * @param {string} text
 * @param {Map<number, string>} codePointToHangul
 * @param {*} [opts]
 */
function transcribeText(text, codePointToHangul, opts = {}) {
  const behavior = opts.unmappedBehavior ?? "keep";
  const replacement = opts.replacementChar ?? "\uFFFD";
  const onUnmapped = opts.onUnmapped;
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (!isHanCodePoint(cp)) {
      out += ch;
      continue;
    }
    const h = codePointToHangul.get(cp);
    if (h !== undefined) {
      out += h;
      continue;
    }
    onUnmapped?.(cp);
    if (behavior === "keep") out += ch;
    else if (behavior === "replacement") out += replacement;
  }
  return out;
}

/**
 * @param {Record<string, string>} obj
 * @returns {Map<number, string>}
 */
function mapFromJsonObject(obj) {
  const m = new Map();
  for (const [hex, hangul] of Object.entries(obj)) {
    if (typeof hangul !== "string" || hangul.length === 0) continue;
    m.set(parseInt(hex, 16), hangul);
  }
  return m;
}

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TEXTAREA",
  "SVG",
  "MATH"
]);

const DEFAULT_SETTINGS = {
  enabled: true,
  observeMutations: true,
  processPreCode: false,
  unmappedBehavior: "keep",
  devLogUnmapped: false
};

/** @type {Map<number, string> | null} */
let hangulMap = null;
let mappingVersion = "";
let loadPromise = null;

/** 保存已处理文本节点的原始内容，用于关闭时原地还原 */
const originalTextMap = new Map();

function loadHangulMap() {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const url = chrome.runtime.getURL("data/hangul-map.json");
    const res = await fetch(url);
    if (!res.ok) throw new Error(`hangul-map load failed: ${res.status}`);
    const data = await res.json();
    mappingVersion = data.mappingVersion ?? "?";
    const raw = data.entries ?? data;
    const entries =
      typeof raw === "object" && raw !== null && !Array.isArray(raw) ? raw : {};
    hangulMap = mapFromJsonObject(entries);
  })();
  return loadPromise;
}

function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get("settings", (r) => {
      resolve({ ...DEFAULT_SETTINGS, ...(r.settings || {}) });
    });
  });
}

function shouldRejectTextNode(node, processPreCode) {
  const parent = node.parentElement;
  if (!parent) return true;
  if (SKIP_TAGS.has(parent.tagName)) return true;
  if (parent.closest("[contenteditable='true']")) return true;
  if (parent.closest("svg, math")) return true;
  if (!processPreCode && parent.closest("pre, code")) return true;
  let el = parent;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    el = el.parentElement;
  }
  return false;
}

function collectTextNodes(root, processPreCode, out = []) {
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        return shouldRejectTextNode(node, processPreCode)
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT;
      }
    }
  );
  let n;
  while ((n = walker.nextNode())) out.push(/** @type {Text} */ (n));
  return out;
}

/**
 * @param {Text} textNode
 * @param {Map<number, string>} map
 * @param {*} settings
 */
function processTextNode(textNode, map, settings) {
  const raw = textNode.nodeValue;
  if (!raw || !textContainsHan(raw)) return;
  if (!originalTextMap.has(textNode)) originalTextMap.set(textNode, raw);
  const opts = {
    unmappedBehavior: settings.unmappedBehavior,
    replacementChar: "\uFFFD",
    onUnmapped: settings.devLogUnmapped
      ? (cp) => {
          console.warn(
            "[hanji2hangul] 无 kHangul 映射: U+" +
              cp.toString(16).toUpperCase()
          );
        }
      : undefined
  };
  const next = transcribeText(raw, map, opts);
  if (next !== raw) textNode.nodeValue = next;
}

function runBatched(nodes, map, settings, done) {
  const batchSize = 80;
  let i = 0;
  const step = () => {
    const end = Math.min(i + batchSize, nodes.length);
    for (; i < end; i++) {
      processTextNode(nodes[i], map, settings);
    }
    if (i < nodes.length) {
      const ric = globalThis.requestIdleCallback || ((cb) => setTimeout(cb, 1));
      ric(() => step());
    } else {
      done?.();
    }
  };
  const ric = globalThis.requestIdleCallback || ((cb) => setTimeout(cb, 1));
  ric(() => step());
}

let observer = null;
let debounceTimer = 0;

function disconnectObserver() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
}

function revertPage() {
  disconnectObserver();
  for (const [node, original] of originalTextMap) {
    if (node.isConnected) node.nodeValue = original;
  }
  originalTextMap.clear();
}

function setupObserver(map, settings) {
  disconnectObserver();
  if (!settings.observeMutations) return;
  const root = document.documentElement;
  if (!root) return;
  observer = new MutationObserver(() => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      const s = await getSettings();
      if (!s.enabled) return;
      disconnectObserver();
      const nodes = collectTextNodes(document.body, s.processPreCode);
      runBatched(nodes, map, s, () => {
        if (s.observeMutations) setupObserver(map, s);
      });
    }, 300);
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true
  });
}

async function applyPage() {
  await loadHangulMap();
  const map = hangulMap;
  if (!map) return;
  const settings = await getSettings();
  if (!settings.enabled) return;
  disconnectObserver();
  const body = document.body;
  if (!body) return;
  const nodes = collectTextNodes(body, settings.processPreCode);
  runBatched(nodes, map, settings, () => {
    if (settings.observeMutations) setupObserver(map, settings);
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync" || !changes.settings) return;
  const oldS = changes.settings.oldValue;
  const newS = changes.settings.newValue;
  if (oldS?.enabled === newS?.enabled) return;
  if (newS?.enabled) {
    applyPage();
  } else {
    revertPage();
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "hanji2hangul-apply") {
    applyPage()
      .then(() => sendResponse({ ok: true }))
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  if (msg?.type === "hanji2hangul-get-meta") {
    loadHangulMap().then(() => {
      sendResponse({ mappingVersion, size: hangulMap?.size ?? 0 });
    });
    return true;
  }
});

(async () => {
  try {
    await loadHangulMap();
  } catch (e) {
    console.error("[hanji2hangul] 映射加载失败", e);
    return;
  }
  await applyPage();
})();

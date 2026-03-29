/** @param {number} cp */
export function isHanCodePoint(cp) {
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

export function textContainsHan(text) {
  for (const ch of text) {
    if (isHanCodePoint(ch.codePointAt(0))) return true;
  }
  return false;
}

/**
 * @param {string} text
 * @param {Map<number, string>} codePointToHangul
 * @param {{
 *   unmappedBehavior?: 'keep' | 'replacement' | 'skip',
 *   replacementChar?: string,
 *   onUnmapped?: (codePoint: number) => void
 * }} [opts]
 * @returns {string}
 */
export function transcribeText(text, codePointToHangul, opts = {}) {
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
    // skip: omit character
  }
  return out;
}

/**
 * Build Map from JSON object { hexKey: hangul } (hex without U+, variable length)
 * @param {Record<string, string>} obj
 * @returns {Map<number, string>}
 */
export function mapFromJsonObject(obj) {
  const m = new Map();
  for (const [hex, hangul] of Object.entries(obj)) {
    if (typeof hangul !== "string" || hangul.length === 0) continue;
    m.set(parseInt(hex, 16), hangul);
  }
  return m;
}

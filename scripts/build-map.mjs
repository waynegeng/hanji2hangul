/**
 * 从 Unicode UCD Unihan.zip 中的 Unihan_Readings.txt 提取 kHangul，
 * 并利用 Unihan_Variants.txt 中的简繁变体关系填充简体字映射，
 * 生成 extension/data/hangul-map.json
 * 数据源: https://www.unicode.org/Public/16.0.0/ucd/Unihan.zip
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const CACHE_DIR = path.join(ROOT, ".cache");
const ZIP_PATH = path.join(CACHE_DIR, "Unihan.zip");
const READINGS_NAME = "Unihan_Readings.txt";
const VARIANTS_NAME = "Unihan_Variants.txt";
const OUT = path.join(ROOT, "extension", "data", "hangul-map.json");
const UNIHAN_ZIP_URL =
  "https://www.unicode.org/Public/16.0.0/ucd/Unihan.zip";

function parseUnihanLine(line) {
  if (line.startsWith("#") || !line.trim()) return null;
  const parts = line.split("\t");
  if (parts.length < 3) return null;
  const u = parts[0].trim();
  const field = parts[1].trim();
  const value = parts.slice(2).join("\t").trim();
  if (!u.startsWith("U+")) return null;
  const hex = u.slice(2).toUpperCase();
  return { hex, field, value };
}

/**
 * 取第一个候选读音；去掉 Unihan 中常见的 :N / :M 等来源后缀
 * 例: "온:N 은:N" -> "온", "결:N" -> "결"
 */
function normalizeHangul(value) {
  const first = value.split(/\s+/)[0] || value;
  const base = first.includes(":") ? first.split(":")[0] : first;
  return base.trim();
}

/**
 * 解析变体值字段，提取所有目标码位的十六进制字符串
 * 例: "U+7231 U+611B" -> ["7231", "611B"]
 *     "U+611B<kTraditionalVariant>" -> ["611B"]
 */
function parseVariantTargets(value) {
  const results = [];
  for (const token of value.split(/\s+/)) {
    const m = token.match(/^U\+([0-9A-Fa-f]+)/);
    if (m) results.push(m[1].toUpperCase());
  }
  return results;
}

function extractZip() {
  const outDir = CACHE_DIR;
  const tar = spawnSync("tar", ["-xf", ZIP_PATH, "-C", outDir], {
    encoding: "utf8"
  });
  if (tar.status !== 0) {
    throw new Error(
      `tar extract failed: ${tar.stderr || tar.stdout || tar.error}`
    );
  }
  const extracted = path.join(CACHE_DIR, READINGS_NAME);
  if (!fs.existsSync(extracted)) {
    throw new Error(`Expected ${READINGS_NAME} after extracting Unihan.zip`);
  }
}

async function main() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });

  const readingsPath = await (async () => {
    const extracted = path.join(CACHE_DIR, READINGS_NAME);
    if (fs.existsSync(extracted)) return extracted;
    if (!fs.existsSync(ZIP_PATH)) {
      console.log("Downloading Unihan.zip …");
      const r = await fetch(UNIHAN_ZIP_URL);
      if (!r.ok) throw new Error(`Fetch Unihan.zip failed: ${r.status}`);
      fs.writeFileSync(ZIP_PATH, Buffer.from(await r.arrayBuffer()));
    }
    console.log("Extracting Unihan.zip …");
    extractZip();
    return extracted;
  })();

  const variantsPath = path.join(CACHE_DIR, VARIANTS_NAME);
  if (!fs.existsSync(variantsPath)) {
    if (!fs.existsSync(ZIP_PATH)) {
      console.log("Downloading Unihan.zip …");
      const r = await fetch(UNIHAN_ZIP_URL);
      if (!r.ok) throw new Error(`Fetch Unihan.zip failed: ${r.status}`);
      fs.writeFileSync(ZIP_PATH, Buffer.from(await r.arrayBuffer()));
    }
    console.log("Extracting Unihan.zip for variants …");
    extractZip();
  }

  // 第一遍：从 Unihan_Readings.txt 收集 kHangul 映射
  const entries = Object.create(null);
  let lines = 0;
  let kHangulLines = 0;

  for (const line of fs.readFileSync(readingsPath, "utf8").split(/\r?\n/)) {
    lines++;
    const parsed = parseUnihanLine(line);
    if (!parsed || parsed.field !== "kHangul") continue;
    kHangulLines++;
    const hangul = normalizeHangul(parsed.value);
    if (!hangul) continue;
    entries[parsed.hex] = hangul;
  }

  // 第二遍：从 Unihan_Variants.txt 收集简繁变体关系，补充无直接 kHangul 的简体字
  // kSimplifiedVariant: 繁体字 -> 简体字（繁体有 kHangul 时，给对应简体字补充）
  // kTraditionalVariant: 简体字 -> 繁体字（简体无 kHangul 时，从繁体借用）
  let variantLines = 0;
  let filledSimp = 0;
  let filledTrad = 0;

  if (fs.existsSync(variantsPath)) {
    // 收集 kTraditionalVariant: simpHex -> [tradHex...]
    const simp2trad = Object.create(null);
    // 收集 kSimplifiedVariant: tradHex -> [simpHex...]
    const trad2simp = Object.create(null);

    for (const line of fs.readFileSync(variantsPath, "utf8").split(/\r?\n/)) {
      variantLines++;
      const parsed = parseUnihanLine(line);
      if (!parsed) continue;
      if (parsed.field === "kTraditionalVariant") {
        const targets = parseVariantTargets(parsed.value);
        if (targets.length) simp2trad[parsed.hex] = targets;
      } else if (parsed.field === "kSimplifiedVariant") {
        const targets = parseVariantTargets(parsed.value);
        if (targets.length) trad2simp[parsed.hex] = targets;
      }
    }

    // 简体字无 kHangul → 从繁体字借用（kTraditionalVariant 方向）
    for (const [simpHex, tradHexes] of Object.entries(simp2trad)) {
      if (entries[simpHex]) continue;
      for (const tradHex of tradHexes) {
        if (entries[tradHex]) {
          entries[simpHex] = entries[tradHex];
          filledSimp++;
          break;
        }
      }
    }

    // 繁体字无 kHangul → 从简体字借用（kSimplifiedVariant 反向，较少见）
    for (const [tradHex, simpHexes] of Object.entries(trad2simp)) {
      if (entries[tradHex]) continue;
      for (const simpHex of simpHexes) {
        if (entries[simpHex]) {
          entries[tradHex] = entries[simpHex];
          filledTrad++;
          break;
        }
      }
    }
  }

  const mappingVersion = new Date().toISOString().slice(0, 10);
  const payload = {
    mappingVersion,
    source: "Unicode Unihan kHangul + Variants (UCD Unihan.zip)",
    entryCount: Object.keys(entries).length,
    entries
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload), "utf8");

  console.log(
    `Wrote ${OUT}` +
    `\n  lines scanned (readings): ${lines}` +
    `\n  kHangul rows: ${kHangulLines}` +
    `\n  variant lines scanned: ${variantLines}` +
    `\n  filled simplified (from trad): ${filledSimp}` +
    `\n  filled traditional (from simp): ${filledTrad}` +
    `\n  unique entries: ${payload.entryCount}`
  );

  const sample = ["4E00", "4E01", "570B", "56FD", "97D3", "7231", "611B", "4E2A", "500B"];
  for (const h of sample) {
    console.log(`  U+${h} -> ${entries[h] ?? "(none)"}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * 从 Unicode UCD Unihan.zip 中的 Unihan_Readings.txt 提取 kHangul，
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
  if (field !== "kHangul") return null;
  if (!u.startsWith("U+")) return null;
  const hex = u.slice(2);
  return { hex, value };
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
  const readingsPath = await (async () => {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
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
    return path.join(CACHE_DIR, READINGS_NAME);
  })();

  const body = fs.readFileSync(readingsPath, "utf8");
  const entries = Object.create(null);
  let lines = 0;
  let kHangulLines = 0;

  for (const line of body.split(/\r?\n/)) {
    lines++;
    const parsed = parseUnihanLine(line);
    if (!parsed) continue;
    kHangulLines++;
    const hangul = normalizeHangul(parsed.value);
    if (!hangul) continue;
    entries[parsed.hex] = hangul;
  }

  const mappingVersion = new Date().toISOString().slice(0, 10);
  const payload = {
    mappingVersion,
    source: "Unicode Unihan kHangul (UCD Unihan.zip)",
    entryCount: Object.keys(entries).length,
    entries
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload), "utf8");

  console.log(
    `Wrote ${OUT}\n  lines scanned: ${lines}\n  kHangul rows: ${kHangulLines}\n  unique entries: ${payload.entryCount}`
  );

  const sample = ["4E00", "4E01", "570B", "56FD", "97D3"];
  for (const h of sample) {
    console.log(`  U+${h} -> ${entries[h] ?? "(none)"}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

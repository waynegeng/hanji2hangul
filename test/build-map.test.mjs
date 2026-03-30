import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const MAP_PATH = path.join(ROOT, "extension", "data", "hangul-map.json");

test("hangul-map.json exists and has entries", () => {
  assert.ok(fs.existsSync(MAP_PATH), "run npm run build:map first");
  const raw = JSON.parse(fs.readFileSync(MAP_PATH, "utf8"));
  assert.ok(raw.entries && typeof raw.entries === "object");
  assert.ok(raw.entryCount > 8000);
  assert.equal(raw.entries["4E00"], "일");
});

test("simplified Chinese characters are mapped via variant fallback", () => {
  assert.ok(fs.existsSync(MAP_PATH), "run npm run build:map first");
  const raw = JSON.parse(fs.readFileSync(MAP_PATH, "utf8"));
  const e = raw.entries;
  // 爱 (U+7231 简体) 应借用 愛 (U+611B 繁体) 的读音 "애"
  assert.equal(e["7231"], "애", "爱 (U+7231) should map to 애 via 愛 (U+611B)");
  // 国 (U+56FD 简体) 应有直接映射或借用 國 (U+570B 繁体) 的读音 "국"
  assert.equal(e["56FD"], "국", "国 (U+56FD) should map to 국");
  // 个 (U+4E2A 简体) 应借用 個 (U+500B 繁体) 的读音
  assert.ok(e["4E2A"], "个 (U+4E2A) should have a hangul mapping via 個 (U+500B)");
});

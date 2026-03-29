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

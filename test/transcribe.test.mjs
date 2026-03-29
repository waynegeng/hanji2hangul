import test from "node:test";
import assert from "node:assert/strict";
import {
  transcribeText,
  mapFromJsonObject,
  isHanCodePoint,
  textContainsHan
} from "../extension/transcribe.js";

test("isHanCodePoint BMP and extension", () => {
  assert.equal(isHanCodePoint(0x4e00), true);
  assert.equal(isHanCodePoint(0x61), false);
});

test("textContainsHan", () => {
  assert.equal(textContainsHan("abc"), false);
  assert.equal(textContainsHan("한"), false);
  assert.equal(textContainsHan("字"), true);
});

test("transcribeText with small map", () => {
  const m = new Map([
    [0x4e00, "일"],
    [0x56fd, "국"]
  ]);
  assert.equal(transcribeText("一国", m), "일국");
  const m2 = new Map([[0x4e00, "일"]]);
  assert.equal(
    transcribeText("一乙", m2, { unmappedBehavior: "replacement" }),
    "일\uFFFD"
  );
  assert.equal(transcribeText("一乙", m2, { unmappedBehavior: "skip" }), "일");
});

test("mapFromJsonObject", () => {
  const m = mapFromJsonObject({ "4E00": "일", "56FD": "국" });
  assert.equal(transcribeText("国", m), "국");
});

test("onUnmapped callback", () => {
  const seen = [];
  const m = new Map([[0x4e00, "일"]]);
  transcribeText("一乙", m, {
    onUnmapped: (cp) => seen.push(cp)
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0], 0x4e59);
});

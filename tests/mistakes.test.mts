// Run with `npm test`. The error log's counts: src/components/mistakes/kinds.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { kindCounts, toRedo, madeAgain, kindLabel, KINDS } from "../src/components/mistakes/kinds.ts";

test("kind counts include repeats, most first, and skip kinds never made", () => {
  const rows = kindCounts([
    { kind: "careless", times: 1, fixed_on: null },
    { kind: "unknown", times: 3, fixed_on: "2026-12-20" },
    { kind: "careless", times: 1, fixed_on: null },
  ]);
  assert.deepEqual(rows.map((r) => [r.kind.id, r.count]), [["unknown", 3], ["careless", 2]]);
});

test("a tie keeps the form's order", () => {
  const rows = kindCounts([{ kind: "rushed", times: 1, fixed_on: null }, { kind: "misread", times: 1, fixed_on: null }]);
  assert.deepEqual(rows.map((r) => r.kind.id), ["misread", "rushed"]);
});

test("to redo is the unfixed ones, oldest first", () => {
  const list = toRedo([
    { id: "a", happened_on: "2026-12-20", fixed_on: null },
    { id: "b", happened_on: "2026-12-01", fixed_on: "2026-12-05" },
    { id: "c", happened_on: "2026-12-10", fixed_on: null },
  ]);
  assert.deepEqual(list.map((m) => m.id), ["c", "a"]);
});

test("making it again counts once more, reopens it and dates it today", () => {
  assert.deepEqual(madeAgain({ times: 2 }, "2026-12-22"), { times: 3, fixed_on: null, happened_on: "2026-12-22" });
});

test("every kind has a label", () => {
  for (const k of KINDS) assert.equal(kindLabel(k.id), k.label);
});

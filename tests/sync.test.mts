// Run with `npm test`. Plain node:test; Node strips the TypeScript itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyPending, applyRemoteRow, mergeSnapshot, pendingKeys, rowKey,
  type OutboxOp, type Row,
} from "../src/lib/sync/merge.ts";
import { Outbox, isNetworkFailure, type OutboxStorage, type WriteResult } from "../src/lib/sync/outbox.ts";

const T = "tasks";
const row = (id: string, extra: Record<string, unknown> = {}): Row => ({ id, title: id, ...extra });

// ---------------------------------------------------------------- merge

test("applyPending replays upsert, update and delete in order", () => {
  const ops: OutboxOp[] = [
    { seq: 1, kind: "upsert", table: T, rowId: "c", row: row("c"), onConflict: "id" },
    { seq: 2, kind: "update", table: T, rowId: "a", changes: { title: "A!" } },
    { seq: 3, kind: "delete", table: T, rowId: "b", soft: true, at: "now" },
    { seq: 4, kind: "update", table: "books", rowId: "a", changes: { title: "other table" } },
  ];
  const out = applyPending(T, [row("a"), row("b")], ops);
  assert.deepEqual(out.map((r) => [r.id, r.title]), [["a", "A!"], ["c", "c"]]);
});

test("applyPending: an update to a row that is not there is a no-op", () => {
  const out = applyPending(T, [row("a")], [{ seq: 1, kind: "update", table: T, rowId: "zz", changes: { title: "x" } }]);
  assert.deepEqual(out, [row("a")]);
});

test("applyPending: writes queued for a table the app no longer has never touch this one", () => {
  // Same row id, other table: a retired feature's delete must not delete a task.
  const out = applyPending(T, [row("a")], [
    { seq: 1, kind: "upsert", table: "retired_logs", rowId: "r", row: row("r"), onConflict: "id" },
    { seq: 2, kind: "delete", table: "retired_logs", rowId: "a", soft: false, at: "" },
  ]);
  assert.deepEqual(out, [row("a")]);
});

test("applyPending: a queued edit carrying a field the app no longer reads still applies", () => {
  const out = applyPending(T, [row("a")], [
    { seq: 1, kind: "update", table: T, rowId: "a", changes: { title: "A!", retired_field: "kept as sent" } },
  ]);
  assert.deepEqual(out, [{ id: "a", title: "A!", retired_field: "kept as sent" }]);
});

test("mergeSnapshot: server wins unless the row was touched locally", () => {
  const local = [row("a", { title: "local-a" }), row("b", { title: "local-b" }), row("new")];
  const server = [row("a", { title: "server-a" }), row("b", { title: "server-b" }), row("s")];
  const keep = new Set([rowKey(T, "b"), rowKey(T, "new")]);
  const out = mergeSnapshot(T, local, server, keep);
  const byId = Object.fromEntries(out.map((r) => [r.id, r.title]));
  assert.deepEqual(byId, { a: "server-a", b: "local-b", s: "s", new: "new" });
});

test("mergeSnapshot: a row deleted locally mid-fetch does not come back", () => {
  const out = mergeSnapshot(T, [], [row("gone")], new Set([rowKey(T, "gone")]));
  assert.deepEqual(out, []);
});

test("mergeSnapshot: a row deleted on the server disappears locally", () => {
  const out = mergeSnapshot(T, [row("a"), row("b")], [row("a")], new Set());
  assert.deepEqual(out.map((r) => r.id), ["a"]);
});

test("applyRemoteRow inserts, updates, deletes and soft-deletes", () => {
  const none = new Set<string>();
  assert.deepEqual(applyRemoteRow(T, [], "a", row("a"), none), [row("a")]);
  assert.deepEqual(applyRemoteRow(T, [row("a")], "a", row("a", { title: "x" }), none), [row("a", { title: "x" })]);
  assert.deepEqual(applyRemoteRow(T, [row("a")], "a", null, none), []);
  assert.deepEqual(applyRemoteRow(T, [row("a")], "a", row("a", { deleted_at: "2026-01-01" }), none), []);
});

test("applyRemoteRow returns null when nothing changes or a local write is pending", () => {
  assert.equal(applyRemoteRow(T, [row("a")], "a", row("a"), new Set()), null);
  assert.equal(applyRemoteRow(T, [], "zz", null, new Set()), null);
  assert.equal(applyRemoteRow(T, [row("a")], "a", row("a", { title: "old echo" }), new Set([rowKey(T, "a")])), null);
});

test("pendingKeys names every table:id with a queued write", () => {
  const keys = pendingKeys([
    { seq: 1, kind: "update", table: T, rowId: "a", changes: {} },
    { seq: 2, kind: "delete", table: "books", rowId: "b", soft: false, at: "" },
  ]);
  assert.deepEqual([...keys].sort(), ["books:b", "tasks:a"]);
});

// ---------------------------------------------------------------- outbox

function memory(initial: string | null = null): OutboxStorage & { value: string | null } {
  const s = { value: initial, read: () => s.value, write: (v: string) => { s.value = v; } };
  return s;
}
const noWait = { wait: async () => {} };

test("isNetworkFailure recognises browser fetch errors only", () => {
  assert.ok(isNetworkFailure("TypeError: Failed to fetch"));
  assert.ok(isNetworkFailure("Load failed"));
  assert.ok(isNetworkFailure("NetworkError when attempting to fetch resource."));
  assert.ok(!isNetworkFailure("duplicate key value violates unique constraint"));
  assert.ok(!isNetworkFailure(undefined));
});

test("outbox sends writes in order and empties storage when done", async () => {
  const sent: number[] = [];
  const store = memory();
  const box = new Outbox(store, async (op) => { sent.push(op.seq); return { error: null }; }, noWait);
  const a = box.push({ kind: "update", table: T, rowId: "a", changes: {} });
  const b = box.push({ kind: "update", table: T, rowId: "b", changes: {} });
  await Promise.all([a, b]);
  assert.deepEqual(sent, [1, 2]);
  assert.equal(box.pending().length, 0);
  assert.equal(store.value, "[]");
});

test("outbox retries network failures and never reports them", async () => {
  let calls = 0;
  const box = new Outbox(memory(), async (): Promise<WriteResult> => {
    calls++;
    return calls < 4 ? { error: { message: "Failed to fetch" } } : { error: null };
  }, noWait);
  const res = await box.push({ kind: "update", table: T, rowId: "a", changes: {} });
  assert.equal(res.error, null);
  assert.equal(calls, 4);
});

test("outbox drops a rejected write, reports it, and keeps going", async () => {
  const rejected: string[] = [];
  const box = new Outbox(memory(), async (op) =>
    op.rowId === "bad" ? { error: { message: "violates check constraint" } } : { error: null },
  { ...noWait, onRejected: (op) => rejected.push(op.rowId) });
  const bad = box.push({ kind: "update", table: T, rowId: "bad", changes: {} });
  const good = box.push({ kind: "update", table: T, rowId: "good", changes: {} });
  assert.match((await bad).error?.message ?? "", /check constraint/);
  assert.equal((await good).error, null);
  assert.deepEqual(rejected, ["bad"]);
});

test("outbox survives a reload: writes persisted by one instance are sent by the next", async () => {
  const store = memory();
  // First "tab": the network is down, then the tab is closed.
  const dead = new Outbox(store, async () => ({ error: { message: "Failed to fetch" } }), {
    wait: () => new Promise(() => {}), // never retries: the tab is gone
  });
  void dead.push({ kind: "update", table: T, rowId: "a", changes: { title: "offline edit" } });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(JSON.parse(store.value ?? "[]").length, 1);

  // Next boot: a new instance reads the same storage and sends it.
  const sent: string[] = [];
  const next = new Outbox(store, async (op) => { sent.push(op.rowId); return { error: null }; }, noWait);
  assert.equal(next.pending().length, 1);
  await next.drain();
  assert.deepEqual(sent, ["a"]);
  assert.equal(next.pending().length, 0);
  // New writes continue the sequence rather than reusing a number.
  await next.push({ kind: "update", table: T, rowId: "b", changes: {} });
  assert.deepEqual(sent, ["a", "b"]);
});

test("outbox ignores corrupt storage instead of crashing the app", () => {
  const box = new Outbox(memory("{not json"), async () => ({ error: null }), noWait);
  assert.equal(box.pending().length, 0);
});

test("outbox drops saved writes the app no longer sends and sends the rest in order", async () => {
  const saved: OutboxOp[] = [
    { seq: 1, kind: "update", table: T, rowId: "a", changes: { title: "A" } },
    { seq: 2, kind: "upsert", table: "retired_logs", rowId: "r", row: row("r"), onConflict: "id" },
    // A live table still gets its write, whatever fields it carries.
    { seq: 3, kind: "update", table: T, rowId: "b", changes: { retired_field: "x" } },
    { seq: 4, kind: "delete", table: "retired_logs", rowId: "r", soft: false, at: "" },
  ];
  const store = memory(JSON.stringify(saved));
  const sent: number[] = [];
  const box = new Outbox(store, async (op) => { sent.push(op.seq); return { error: null }; }, {
    ...noWait, keep: (op) => op.table !== "retired_logs",
  });
  assert.deepEqual(box.pending().map((op) => op.seq), [1, 3]);
  // Off the device at once, not only once some later write rewrites the queue.
  assert.deepEqual((JSON.parse(store.value ?? "[]") as OutboxOp[]).map((op) => op.seq), [1, 3]);
  await box.drain();
  assert.deepEqual(sent, [1, 3]);
  assert.equal(box.pending().length, 0);
});

test("outbox skips saved entries that are not writes instead of failing to open", async () => {
  const good: OutboxOp = { seq: 5, kind: "update", table: T, rowId: "a", changes: {} };
  const store = memory(JSON.stringify([
    null, 7, "text", [],
    { seq: 1, kind: "update", table: T },                     // no row id, no changes
    { seq: 2, kind: "rename", table: T, rowId: "x" },          // not a kind this queue makes
    { seq: 3, kind: "upsert", table: T, rowId: "y", row: null, onConflict: "id" },
    good,
  ]));
  const sent: string[] = [];
  const box = new Outbox(store, async (op) => { sent.push(op.rowId); return { error: null }; }, noWait);
  assert.deepEqual(box.pending(), [good]);
  await box.drain();
  assert.deepEqual(sent, ["a"]);
  // Numbering carries on from the write that survived.
  await box.push({ kind: "update", table: T, rowId: "b", changes: {} });
  assert.deepEqual(sent, ["a", "b"]);
});

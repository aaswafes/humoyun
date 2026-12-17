// =========================================================
// Pure merge rules for sync. No Supabase, no React, no browser: everything
// here is a function of its arguments, which is what lets it be tested.
//
// Three sources of truth meet in the store:
//   - what the server last told us (a fetch, or a realtime event),
//   - writes still waiting in the outbox (made locally, not yet confirmed),
//   - writes made locally while a fetch was in flight.
// The server wins everywhere except where one of the other two has spoken.
// =========================================================

export type Row = { id: string } & Record<string, unknown>;

export type OutboxOp =
  | { seq: number; kind: "upsert"; table: string; rowId: string; row: Row; onConflict: string }
  | { seq: number; kind: "update"; table: string; rowId: string; changes: Record<string, unknown> }
  | { seq: number; kind: "delete"; table: string; rowId: string; soft: boolean; at: string };

export const rowKey = (table: string, id: string) => `${table}:${id}`;

/** Every row an unconfirmed write is still about. */
export function pendingKeys(ops: readonly OutboxOp[]): Set<string> {
  return new Set(ops.map((op) => rowKey(op.table, op.rowId)));
}

/**
 * Replay unconfirmed writes over a list of rows from one table, oldest first.
 *
 * This is what makes a write survive a reload while offline: the server copy
 * arrives without it, and the outbox puts it back until the server has it.
 */
export function applyPending(table: string, rows: readonly Row[], ops: readonly OutboxOp[]): Row[] {
  let out = rows.slice();
  for (const op of ops) {
    if (op.table !== table) continue;
    if (op.kind === "upsert") {
      const i = out.findIndex((r) => r.id === op.rowId);
      if (i >= 0) out[i] = { ...out[i], ...op.row };
      else out.push(op.row);
    } else if (op.kind === "update") {
      out = out.map((r) => (r.id === op.rowId ? { ...r, ...op.changes } : r));
    } else {
      out = out.filter((r) => r.id !== op.rowId);
    }
  }
  return out;
}

/**
 * Fold a fresh server copy of one table into the local one.
 *
 * `keepLocal` names rows whose local state must win: rows with a write still
 * in the outbox, and rows touched locally after the fetch began (the fetch
 * may have read them before the write landed). For those, the local row is
 * kept if it exists and stays absent if it does not — a row deleted locally
 * must not come back from a fetch that predates the delete.
 */
export function mergeSnapshot(
  table: string,
  local: readonly Row[],
  server: readonly Row[],
  keepLocal: ReadonlySet<string>,
): Row[] {
  const localById = new Map(local.map((r) => [r.id, r]));
  const out: Row[] = [];
  const seen = new Set<string>();
  for (const row of server) {
    seen.add(row.id);
    if (keepLocal.has(rowKey(table, row.id))) {
      const mine = localById.get(row.id);
      if (mine) out.push(mine);
      continue;
    }
    out.push(row);
  }
  for (const row of local) {
    if (seen.has(row.id)) continue;
    if (keepLocal.has(rowKey(table, row.id))) out.push(row);
  }
  return out;
}

/**
 * One row as a realtime event or a re-read describes it.
 *
 * `row: null` means it is gone. A soft-deleted row (`deleted_at` set) is gone
 * too as far as the app is concerned. A row with a pending local write is
 * left alone: the echo of our own write, or an older state, must not undo
 * what the person just did.
 */
export function applyRemoteRow(
  table: string,
  local: readonly Row[],
  id: string,
  row: Row | null,
  pending: ReadonlySet<string>,
): Row[] | null {
  if (pending.has(rowKey(table, id))) return null;
  const gone = row == null || (row.deleted_at != null && row.deleted_at !== undefined);
  const i = local.findIndex((r) => r.id === id);
  if (gone) {
    if (i < 0) return null;
    return local.filter((r) => r.id !== id);
  }
  if (i < 0) return [...local, row];
  if (sameRow(local[i], row)) return null;
  const out = local.slice();
  out[i] = row;
  return out;
}

function sameRow(a: Row, b: Row): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) return false;
  }
  return true;
}

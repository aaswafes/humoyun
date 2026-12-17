// =========================================================
// The outbox: every write to Supabase, in order, saved on the device until
// the server confirms it.
//
// Before this, writes lived in an in-memory promise chain. Closing the tab,
// or iOS killing the home-screen app while offline, threw away everything
// not yet sent. Now each write is persisted before it is attempted and
// removed only once it is confirmed, so it survives a reload and is sent on
// the next boot.
//
// Order is kept for the reason the old chain existed: a book and the reading
// blocks that reference it must reach Postgres in the order they were made,
// or the foreign key rejects the blocks.
//
// A write that fails because the network is down stays and is retried. A
// write the server rejects (a constraint, a policy) is dropped and reported,
// because sending it again would fail the same way forever and block every
// write behind it.
//
// The saved queue also outlives the code that filled it. When it is read
// back, anything that is not a well-formed write, or that the app says it no
// longer sends (`keep`), is dropped before a single write goes out.
// =========================================================

import type { OutboxOp } from "./merge";

export type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type NewOp = DistributiveOmit<OutboxOp, "seq">;

export interface OutboxStorage {
  read(): string | null;
  write(value: string): void;
}

export interface WriteResult { error: { message: string } | null }

export type Executor = (op: OutboxOp) => Promise<WriteResult>;

export interface OutboxHooks {
  /** A write the server refused. `waiter` is false for writes from an earlier session. */
  onRejected?: (op: OutboxOp, message: string, hadWaiter: boolean) => void;
  /** The queue length changed, for a "saving…/offline" indicator. */
  onChange?: (pending: number) => void;
  /** Wait before the next retry of a write that hit a network failure. */
  wait?: (attempt: number) => Promise<void>;
  /**
   * Whether a write saved by an earlier session should still be sent. A write
   * queued offline for a feature that has since been removed is still on the
   * device after the update; one that fails this is dropped as the queue is
   * read back, so it reaches neither the server nor `applyPending`.
   */
  keep?: (op: OutboxOp) => boolean;
}

export function isNetworkFailure(message: string | undefined | null): boolean {
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed|network error/i
    .test(message ?? "");
}

const BACKOFF_MS = [1000, 2000, 4000, 8000, 15000, 30000];

export class Outbox {
  private ops: OutboxOp[] = [];
  private seq = 0;
  private draining = false;
  private waiters = new Map<number, (r: WriteResult) => void>();
  private storage: OutboxStorage;
  private exec: Executor;
  private hooks: OutboxHooks;

  constructor(storage: OutboxStorage, exec: Executor, hooks: OutboxHooks = {}) {
    this.storage = storage;
    this.exec = exec;
    this.hooks = hooks;
    let parsed: unknown = null;
    try {
      const raw = storage.read();
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      parsed = null;
    }
    // Only entries shaped like a write are kept. Taking the list as it came
    // meant a single null in it threw here, inside `hydrate`, and the app
    // never finished opening.
    const keep = hooks.keep ?? (() => true);
    const saved = Array.isArray(parsed) ? parsed.filter(isOp) : [];
    this.ops = saved.filter((op) => keep(op));
    this.seq = this.ops.reduce((m, op) => Math.max(m, op.seq), 0);
    // What was dropped leaves the device now, not at the next write.
    if (Array.isArray(parsed) && this.ops.length < parsed.length) this.save();
  }

  /** Unconfirmed writes, oldest first. */
  pending(): readonly OutboxOp[] {
    return this.ops;
  }

  /**
   * Queue a write. Resolves once it is confirmed or refused — never with a
   * network failure, which is retried for as long as it takes.
   */
  push(op: NewOp): Promise<WriteResult> {
    const full = { ...op, seq: ++this.seq } as OutboxOp;
    this.ops.push(full);
    this.persist();
    const done = new Promise<WriteResult>((resolve) => this.waiters.set(full.seq, resolve));
    void this.drain();
    return done;
  }

  /** Send whatever is waiting. Safe to call any time; only one drain runs. */
  async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      let attempt = 0;
      while (this.ops.length) {
        const op = this.ops[0];
        let result: WriteResult;
        try {
          result = await this.exec(op);
        } catch (err) {
          result = { error: { message: err instanceof Error ? err.message : String(err) } };
        }

        if (result.error && isNetworkFailure(result.error.message)) {
          await (this.hooks.wait ?? defaultWait)(attempt++);
          continue;
        }
        attempt = 0;

        this.ops.shift();
        this.persist();
        const waiter = this.waiters.get(op.seq);
        this.waiters.delete(op.seq);
        if (result.error) this.hooks.onRejected?.(op, result.error.message, Boolean(waiter));
        waiter?.(result);
      }
    } finally {
      this.draining = false;
    }
  }

  private persist() {
    this.save();
    this.hooks.onChange?.(this.ops.length);
  }

  private save() {
    try {
      this.storage.write(JSON.stringify(this.ops));
    } catch {
      /* storage full or private mode: the in-memory queue still works */
    }
  }
}

/** Is a value read back from storage a write this queue could have saved? */
function isOp(value: unknown): value is OutboxOp {
  if (!value || typeof value !== "object") return false;
  const op = value as Record<string, unknown>;
  if (typeof op.seq !== "number" || typeof op.table !== "string" || typeof op.rowId !== "string") return false;
  switch (op.kind) {
    case "upsert": return !!op.row && typeof op.row === "object" && typeof op.onConflict === "string";
    case "update": return !!op.changes && typeof op.changes === "object";
    case "delete": return typeof op.soft === "boolean" && typeof op.at === "string";
    default: return false;
  }
}

function defaultWait(attempt: number): Promise<void> {
  const ms = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && typeof navigator !== "undefined" && navigator.onLine === false) {
      // Offline: wait for the connection, not the clock.
      const onOnline = () => { window.removeEventListener("online", onOnline); setTimeout(resolve, 500); };
      window.addEventListener("online", onOnline);
      return;
    }
    setTimeout(resolve, ms);
  });
}

"use client";

import { create } from "zustand";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase/client";
import {
  TABLE_OF,
  type Accent,
  type Book,
  type Media,
  type Collections,
  type CollectionKey,
  type DayLog,
  type Goal,
  type Habit,
  type HabitLog,
  type Prayer,
  type PrayerName,
  type PrayerStatus,
  type Profile,
  type Recurrence,
  type Review,
  type Tag,
  type Task,
  type Tint,
  type UmrCategory,
  type UmrLog,
} from "./types";
import { addDays, todayISO, startOfWeek, weekday } from "./date";
import { horizonForDate } from "./timeframe";
import { MINUTES_IN_DAY } from "./umr";
import { SOLO, SOLO_PROFILE, loadLocal, saveLocal } from "./local-db";
import { recordOpen } from "./recents";
import { Outbox, type OutboxStorage, type WriteResult } from "./sync/outbox";
import { loadSnapshot, saveSnapshot, clearSnapshot } from "./sync/cache";
import {
  applyPending, applyRemoteRow, mergeSnapshot, pendingKeys, rowKey,
  type OutboxOp, type Row,
} from "./sync/merge";
import {
  ACCENT_PRESETS, applyAppearance, cacheForBoot, readAppearance,
  type Appearance,
} from "./customize";

// =========================================================
// Helpers
// =========================================================
export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const nowIso = () => new Date().toISOString();

/**
 * Turn a Postgres complaint into something a person can act on.
 *
 * The one that actually happens: a kind of living the app knows about but the
 * database has not been told about yet. A CHECK constraint cannot be widened
 * from here, so the message has to say where the fix lives instead of printing
 * "violates check constraint" and leaving it there.
 */
function writeFailure(message: string | undefined): string {
  const text = message ?? "";
  if (/umr/i.test(text) && /check constraint/i.test(text)) {
    return "This kind of living is not in the database yet. Run docs/sql/umr-isrof.sql in the Supabase SQL editor once, and it will save from then on.";
  }
  if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(text)) {
    return "No internet connection, so the change was undone. Try again once you're back online.";
  }
  return text;
}

/** Fractional ordering so a drag between two rows never rewrites the list. */
export function orderBetween(before?: number, after?: number): number {
  if (before == null && after == null) return Date.now();
  if (before == null) return (after as number) - 1;
  if (after == null) return before + 1;
  return (before + after) / 2;
}

function nextOrder(items: { order_index: number }[]): number {
  return items.length ? Math.max(...items.map((i) => i.order_index)) + 1 : 0;
}

export interface Toast {
  id: string;
  title: string;
  description?: string;
  tone?: "default" | "success" | "danger";
  action?: { label: string; run: () => void };
}

export type CalendarView = "day" | "week" | "month" | "agenda";


// =========================================================
// Sync runtime
//
// Writes go through a persistent outbox (see ./sync/outbox), the last copy of
// the data lives in IndexedDB (./sync/cache), and the merge rules that keep
// those two and the server in step are pure functions (./sync/merge).
// This block is the glue: one outbox per signed-in account, the realtime
// channel, and a record of which rows were touched locally and when.
// =========================================================
let outbox: Outbox | null = null;
let realtime: RealtimeChannel | null = null;
let refreshing: Promise<void> | null = null;
let lastRefreshAt = 0;
let snapshotTimer: ReturnType<typeof setTimeout> | null = null;
let unsubscribeSnapshot: (() => void) | null = null;
let detachLifecycle: (() => void) | null = null;

/** rowKey → when this device last wrote that row. */
const touchedAt = new Map<string, number>();

function markTouched(table: string, id: string) {
  touchedAt.set(rowKey(table, id), Date.now());
}

function touchedSince(since: number): Set<string> {
  const out = new Set<string>();
  for (const [k, t] of touchedAt) if (t >= since) out.add(k);
  return out;
}

const outboxKey = (userId: string) => `qalamchi.outbox.${userId}`;

function localStorageSlot(key: string): OutboxStorage {
  return {
    read: () => { try { return localStorage.getItem(key); } catch { return null; } },
    write: (v) => { localStorage.setItem(key, v); },
  };
}

/** Send one queued write to Supabase. */
async function execOp(op: OutboxOp): Promise<WriteResult> {
  const t = supabase.from(op.table);
  if (op.kind === "upsert") {
    const { error } = await t.upsert(op.row as object, { onConflict: op.onConflict });
    return { error };
  }
  if (op.kind === "update") {
    const { error } = await t.update(op.changes as object).eq("id", op.rowId);
    return { error };
  }
  const { error } = op.soft
    ? await t.update({ deleted_at: op.at }).eq("id", op.rowId)
    : await t.delete().eq("id", op.rowId);
  return { error };
}

// =========================================================
// Store
// =========================================================
type CollectionState = { [K in CollectionKey]: Collections[K][] };

interface StoreState extends CollectionState {
  ready: boolean;
  loading: boolean;
  userId: string | null;
  email: string | null;
  profile: Profile | null;

  // ---- ui ----
  selectedDate: string;
  calendarView: CalendarView;
  sidebarOpen: boolean;
  commandOpen: boolean;
  inspectorTaskId: string | null;
  hour12: boolean;
  toasts: Toast[];
  /** Solo mode booted with an empty database and wants the sample week. */
  soloNeedsSeed: boolean;
  undoStack: UndoEntry[];
  redoStack: UndoEntry[];

  // ---- sync ----
  /** Writes saved on this device that the server has not confirmed yet. */
  pendingWrites: number;
  /** The last attempt to reach the server failed. */
  offline: boolean;

  // ---- lifecycle ----
  hydrate: (userId: string, email?: string | null) => Promise<void>;
  /** Re-read everything from the server and fold it in. Safe to call any time. */
  refresh: () => Promise<void>;
  reset: () => void;

  // ---- undo ----
  undo: () => void;
  redo: () => void;
  /** Group everything `fn` changes into a single undo step. */
  batchUndo: <T>(label: string, fn: () => T) => T;
  canUndo: () => boolean;

  // ---- generic crud ----
  insert: <K extends CollectionKey>(key: K, row: Partial<Collections[K]>) => Collections[K];
  patch: <K extends CollectionKey>(key: K, id: string, changes: Partial<Collections[K]>) => void;
  remove: <K extends CollectionKey>(key: K, id: string) => void;
  removeWhere: <K extends CollectionKey>(key: K, pred: (row: Collections[K]) => boolean) => void;

  // Trash. Deleted rows are not held in the store — they are fetched only
  // when the Trash pane is opened, so nothing pays for them at rest.
  loadTrash: () => Promise<TrashEntry[]>;
  restoreItem: (key: CollectionKey, id: string) => Promise<boolean>;
  purgeItem: (key: CollectionKey, id: string) => Promise<boolean>;
  emptyTrash: () => Promise<number>;

  // ---- ui actions ----
  setSelectedDate: (iso: string) => void;
  setCalendarView: (v: CalendarView) => void;
  toggleSidebar: () => void;
  setCommandOpen: (open: boolean) => void;
  openInspector: (taskId: string | null) => void;
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: string) => void;
  setAccent: (accent: Accent) => void;
  setTheme: (theme: "light" | "dark" | "system") => void;
  /** The one way appearance changes. Everything else routes through it. */
  setAppearance: (changes: Partial<Appearance>) => void;
  appearance: () => Appearance;
  updateProfile: (changes: Partial<Profile>) => void;

  // ---- task semantics ----
  addTask: (partial?: Partial<Task>) => Task;
  toggleTask: (id: string) => void;
  moveTask: (id: string, date: string | null, startMin?: number | null) => void;
  duplicateTask: (id: string) => Task | null;
  addSubtask: (parentId: string, title: string) => Task | null;
  createSeries: (base: Partial<Task>, recurrence: Recurrence) => Task[];
  deleteSeries: (seriesId: string, fromDate?: string) => void;

  // ---- habits ----
  logHabit: (habitId: string, date: string, count?: number) => void;
  toggleHabit: (habitId: string, date: string) => void;

  // ---- salah ----
  setPrayer: (date: string, name: PrayerName, status: PrayerStatus) => void;
  cyclePrayer: (date: string, name: PrayerName) => void;

  // ---- day log ----
  setDayLog: (date: string, changes: Partial<DayLog>) => DayLog;

  // ---- umr ----
  logUmr: (input: {
    date?: string;
    category: UmrCategory;
    minutes: number;
    label?: string | null;
    startMin?: number | null;
  }) => void;
  setTaskUmr: (taskId: string, category: UmrCategory | null) => void;
  setHabitUmr: (habitId: string, category: UmrCategory | null) => void;

  // ---- reviews ----
  setReview: (weekStart: string, changes: Partial<Review>) => Review;

  // ---- books ----
  scheduleBook: (bookId: string, opts?: {
    startDate?: string;
    pagesPerDay?: number;
    endDate?: string;
    skipWeekdays?: number[];
    replace?: boolean;
  }) => number;
  unscheduleBook: (bookId: string, fromDate?: string) => void;
  scheduleMedia: (mediaId: string, opts?: {
    startDate?: string;
    episodesPerDay?: number;
    endDate?: string;
    skipWeekdays?: number[];
    replace?: boolean;
  }) => number;
  unscheduleMedia: (mediaId: string, fromDate?: string) => void;
  logWatch: (mediaId: string, episode: number) => void;
  logReading: (bookId: string, page: number) => void;

}

/**
 * Every PostgREST response is capped at the project's "Max rows" setting, and
 * it truncates in silence — `.limit(5000)` simply comes back short, with no
 * error and nothing to say rows are missing. Once `tasks` passed a thousand
 * live rows the tail stopped loading, so days added to the database were
 * invisible in the app; a hard refresh could not help, because the data had
 * never arrived.
 *
 * Paging is the fix. `id` gives a stable sort, so no row is skipped or repeated
 * between pages, and a short page marks the end. On error we keep what we have
 * rather than throwing: `hydrate` runs inside a `Promise.all`, and a rejection
 * there would strand the app with `loading` stuck true.
 */
const PAGE_SIZE = 1000;

async function fetchAll(table: string, liveOnly: boolean) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const base = supabase.from(table).select("*");
    const scoped = liveOnly ? base.is("deleted_at", null) : base;
    const { data, error } = await scoped.order("id").range(from, from + PAGE_SIZE - 1);
    if (error) {
      // A partial table is worse than a stale one: the caller keeps what it
      // already had for this table instead of replacing it with half of it.
      console.error(`fetchAll(${table}) stopped at offset ${from}:`, error.message);
      return { data: rows as Row[], ok: false };
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return { data: rows as Row[], ok: true };
}

const COLLECTION_KEYS: CollectionKey[] = [
  "tasks", "books", "media", "habits", "habitLogs", "goals",
  "projects", "prayers", "dayLogs",
  "umrLogs", "reviews", "tags",
];

/**
 * Which collections actually carry an `updated_at` column. Five of them do not
 * — they timestamp with `logged_at`, `started_at` or `created_at` instead — and
 * stamping one anyway made Postgres reject the write with "could not find the
 * 'updated_at' column ... in the schema cache".
 *
 * This has to be a stated fact rather than something inferred from the cached
 * row: the old code checked `"updated_at" in prev`, but it had already written
 * that key into local state, so the first edit succeeded and every edit after
 * it failed.
 */
const HAS_UPDATED_AT: Record<CollectionKey, boolean> = {
  tasks: true, books: true, media: true, habits: true,
  goals: true, projects: true, dayLogs: true, reviews: true, umrLogs: true,
  habitLogs: false, prayers: false, tags: false,
};

/**
 * Collections whose rows are identified by something real as well as by id.
 *
 * A habit log is one row per habit per day — Postgres enforces that, and it is
 * right to. But the local store is optimistic and can be behind: a second tab,
 * a write that landed after this one rolled back, a device that was asleep.
 * Then "is there already a log for today" is answered from a stale list, the
 * answer is no, and the insert hits the constraint.
 *
 * Naming the conflict here turns that from an error into what the user
 * actually meant: the row for that habit and that day now says this.
 */
const UPSERT_ON: Partial<Record<CollectionKey, string>> = {
  habitLogs: "habit_id,date",
};

/**
 * Collections whose rows a person authored and could regret deleting. These
 * soft-delete: the row stays, `deleted_at` is stamped, and hydrate stops
 * asking for it. Everything absent from this set is a log or a derived
 * record — a habit tick, a prayer, a focus session — where "delete" means
 * the entry was wrong and keeping it around would be the bug.
 */
export const TRASHABLE = new Set<CollectionKey>([
  "tasks", "books", "media", "goals",
  "projects", "habits",
]);


export interface TrashEntry {
  key: CollectionKey;
  id: string;
  label: string;
  deleted_at: string;
}

const emptyCollections = () =>
  Object.fromEntries(COLLECTION_KEYS.map((k) => [k, []])) as unknown as CollectionState;

// Defaults applied on insert so callers can pass only what they care about.
/** What a trashed row is called in the Trash list, per collection. */
function trashLabel(key: CollectionKey, row: Record<string, unknown>): string {
  const pick = (...fields: string[]) => {
    for (const f of fields) {
      const v = row[f];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
  };
  return pick("title", "name") || `Untitled ${singular(key)}`;
}

function defaultsFor(key: CollectionKey, userId: string): Record<string, unknown> {
  const base = { id: uid(), user_id: userId, created_at: nowIso(), updated_at: nowIso() };
  switch (key) {
    case "tasks":
      return {
        ...base, title: "", notes: null, status: "todo", priority: 0, kind: "task",
        date: null, start_min: null, end_min: null, all_day: true, duration_min: null,
        actual_min: 0, completed_at: null, color: null, icon: null, tags: [], checklist: [],
        order_index: 0, parent_id: null, book_id: null, habit_id: null, goal_id: null,
        project_id: null, template_id: null, page_from: null, page_to: null,
        media_id: null, episode_from: null, episode_to: null,
        recurrence: null, series_id: null, someday: false, umr: null, deleted_at: null,
      };
    case "books":
      return {
        ...base, title: "Untitled", author: null, genre: null, topic: null, series: null,
        cover_url: null, source_url: null, color: "amber",
        total_pages: 100, current_page: 0, pages_per_day: null, start_date: null,
        end_date: null, status: "reading", rating: null, notes: null, order_index: 0,
        deleted_at: null,
      };
    case "media":
      return {
        ...base, title: "Untitled", creator: null, kind: "film", genre: null, topic: null,
        series: null, color: "violet", cover_url: null, total_episodes: 1, current_episode: 0,
        episodes_per_day: null, runtime_min: null, start_date: null, end_date: null,
        status: "planned", rating: null, notes: null, order_index: 0,
        url: null, channel: null, deleted_at: null,
      };
    case "habits":
      return {
        ...base, name: "New habit", icon: "check", color: "emerald", cadence: "daily",
        weekdays: [0, 1, 2, 3, 4, 5, 6], times_per_week: 3, target_count: 1,
        unit: null, umr: null, archived: false, order_index: 0, deleted_at: null,
      };
    case "habitLogs":
      return { id: base.id, user_id: userId, habit_id: "", date: todayISO(), count: 1, note: null, logged_at: nowIso() };
    case "goals":
      return {
        ...base, parent_id: null, title: "New goal", description: null, horizon: "month",
        start_date: null, end_date: null, target: null, current: 0, unit: null,
        color: "blue", icon: null, status: "active", order_index: 0, deleted_at: null,
      };
    case "projects":
      return {
        ...base, name: "New project", description: null, status: "active", color: "blue",
        icon: null, start_date: null, due_date: null, goal_id: null, order_index: 0,
        cover_url: null, deleted_at: null,
      };
    case "prayers":
      return { id: base.id, user_id: userId, date: todayISO(), name: "fajr", status: "none", logged_at: nowIso() };
    case "dayLogs":
      return {
        ...base, date: todayISO(), mood: null, energy: null, focus_score: null, gratitude: null,
        highlight: null, note: null, quran_pages: 0, water: 0, sleep_hours: null, steps: null, data: {},
      };
    case "umrLogs":
      return {
        ...base, date: todayISO(), category: "xordiq", minutes: 0, label: null,
        start_min: null,
      };
    case "reviews":
      return { ...base, week_start: startOfWeek(todayISO()), went_well: null, went_bad: null, learned: null, next_week: null, rating: null, data: {} };
    case "tags":
      return { id: base.id, user_id: userId, created_at: nowIso(), name: "tag", color: "slate" };
    default:
      return base;
  }
}

/**
 * The log for one habit on one day.
 *
 * There should only ever be one, and the database guarantees it — but a stale
 * tab can briefly hold two locally. The newest is the one the user just made,
 * so it is the one every path should act on.
 */
function logFor(state: StoreState, habitId: string, date: string): HabitLog | undefined {
  let best: HabitLog | undefined;
  for (const log of state.habitLogs) {
    if (log.habit_id !== habitId || log.date !== date) continue;
    if (!best || log.logged_at > best.logged_at) best = log;
  }
  return best;
}

// =========================================================
// Undo
//
// Every mutation records how to reverse itself. Actions that touch many rows —
// scheduling a book, clearing a plan — wrap themselves in
// a batch so one ⌘Z takes back the whole thing rather than one task of twenty.
//
// Undoing replays inverses through the same insert/patch/remove the UI uses, so
// Supabase and localStorage stay correct without a second write path. The
// `recording` latch stops those replays from recording inverses of their own.
// =========================================================
type UndoOp =
  | { op: "insert"; key: CollectionKey; row: unknown }
  | { op: "remove"; key: CollectionKey; row: unknown }
  | { op: "patch"; key: CollectionKey; id: string; before: Record<string, unknown> };

interface UndoEntry { label: string; ops: UndoOp[] }

const UNDO_LIMIT = 60;

let recording = true;
let batch: UndoOp[] | null = null;
let batchLabel = "";

const SINGULAR: Partial<Record<CollectionKey, string>> = {
  tasks: "task", books: "book", media: "title", habits: "habit",
  habitLogs: "habit log", goals: "goal", projects: "project",
  prayers: "prayer", dayLogs: "day",
  umrLogs: "Umr entry", reviews: "review", tags: "tag",
};

function singular(key: CollectionKey): string {
  return SINGULAR[key] ?? "item";
}

type Getter = () => StoreState;
type Setter = (partial: Partial<StoreState> | ((s: StoreState) => Partial<StoreState>)) => void;

function pushUndo(get: Getter, set: Setter, op: UndoOp, label: string) {
  if (!recording) return;
  if (batch) { batch.push(op); return; }
  void get;
  set((s) => ({
    undoStack: [...s.undoStack, { label, ops: [op] }].slice(-UNDO_LIMIT),
    // A fresh edit forks the timeline, so anything redone from here is gone.
    redoStack: [],
  }));
}

/**
 * Replay an entry backwards and hand back the entry that would replay it
 * forwards again — which is what makes redo a second undo rather than a
 * separate code path.
 */
function applyInverse(get: Getter, entry: UndoEntry): UndoEntry {
  const store = get();
  const forward: UndoOp[] = [];

  recording = false;
  try {
    // Reverse order: the last thing done is the first thing taken back.
    for (let i = entry.ops.length - 1; i >= 0; i--) {
      const op = entry.ops[i];
      if (op.op === "insert") {
        forward.push({ op: "remove", key: op.key, row: op.row });
        store.remove(op.key, (op.row as { id: string }).id);
      } else if (op.op === "remove") {
        forward.push({ op: "insert", key: op.key, row: op.row });
        store.insert(op.key, op.row as never);
      } else {
        const current = (store[op.key] as { id: string }[]).find((r) => r.id === op.id);
        if (!current) continue;                    // the row is gone; nothing to restore
        const after: Record<string, unknown> = {};
        for (const field of Object.keys(op.before)) {
          after[field] = (current as Record<string, unknown>)[field];
        }
        forward.push({ op: "patch", key: op.key, id: op.id, before: after });
        store.patch(op.key, op.id, op.before as never);
      }
    }
  } finally {
    recording = true;
  }

  return { label: entry.label, ops: forward.reverse() };
}

/** In solo mode every mutation mirrors the whole store into localStorage. */
function persistSolo(state: StoreState) {
  saveLocal({
    profile: state.profile,
    collections: Object.fromEntries(
      COLLECTION_KEYS.map((k) => [k, state[k]]),
    ) as Record<string, unknown[]>,
    seeded: true,
  });
}


// ---------------------------------------------------------
// Sync lifecycle helpers. They reach the store through useStore, which is
// defined below; none of them runs before it exists.
// ---------------------------------------------------------
function applyProfileOps(profile: Profile | null, ops: readonly OutboxOp[]): Profile | null {
  if (!profile) return profile;
  let out = profile;
  for (const op of ops) {
    if (op.table === "profiles" && op.kind === "update" && op.rowId === profile.id) {
      out = { ...out, ...(op.changes as Partial<Profile>) };
    }
  }
  return out;
}

function teardownSync() {
  if (realtime) { void supabase.removeChannel(realtime); realtime = null; }
  detachLifecycle?.(); detachLifecycle = null;
  unsubscribeSnapshot?.(); unsubscribeSnapshot = null;
  if (snapshotTimer) { clearTimeout(snapshotTimer); snapshotTimer = null; }
  outbox = null;
  touchedAt.clear();
  lastRefreshAt = 0;
}

function writeSnapshotNow(userId: string) {
  const state = useStore.getState();
  if (state.userId !== userId || !state.ready) return;
  void saveSnapshot(userId, {
    savedAt: nowIso(),
    profile: state.profile,
    collections: Object.fromEntries(COLLECTION_KEYS.map((k) => [k, state[k]])) as Record<string, unknown[]>,
  });
}

/** Keep the device copy current: a quiet second after the data last changed. */
function startSnapshots(userId: string) {
  unsubscribeSnapshot?.();
  writeSnapshotNow(userId);
  unsubscribeSnapshot = useStore.subscribe((state, prev) => {
    const changed = state.profile !== prev.profile || COLLECTION_KEYS.some((k) => state[k] !== prev[k]);
    if (!changed) return;
    if (snapshotTimer) clearTimeout(snapshotTimer);
    snapshotTimer = setTimeout(() => { snapshotTimer = null; writeSnapshotNow(userId); }, 1000);
  });
}

/** Coming back to the app, or back online, catches up with other devices. */
function attachLifecycle() {
  if (typeof window === "undefined") return;
  detachLifecycle?.();
  const catchUp = () => {
    void outbox?.drain();
    if (Date.now() - lastRefreshAt > 15_000) void useStore.getState().refresh();
  };
  const onVisible = () => { if (document.visibilityState === "visible") catchUp(); };
  const onOnline = () => { useStore.setState({ offline: false }); void outbox?.drain(); void useStore.getState().refresh(); };
  const onOffline = () => useStore.setState({ offline: true });
  const onHide = () => {
    const id = useStore.getState().userId;
    if (id && snapshotTimer) { clearTimeout(snapshotTimer); snapshotTimer = null; writeSnapshotNow(id); }
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", catchUp);
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  window.addEventListener("pagehide", onHide);
  detachLifecycle = () => {
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", catchUp);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    window.removeEventListener("pagehide", onHide);
  };
}

/**
 * Live changes from other devices. Row-level security decides what arrives,
 * so no filter is needed; a delete carries only the id, which matches
 * nothing here unless the row is ours.
 */
function subscribeRealtime() {
  if (realtime) void supabase.removeChannel(realtime);
  const channel = supabase.channel("qalamchi-sync");
  for (const key of COLLECTION_KEYS) {
    const table = TABLE_OF[key];
    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table },
      (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => {
        const state = useStore.getState();
        const isDelete = payload.eventType === "DELETE";
        const id = String((isDelete ? payload.old?.id : payload.new?.id) ?? "");
        if (!id) return;
        const row = isDelete ? null : (payload.new as Row);
        if (row && row.user_id && row.user_id !== state.userId) return;
        // Rows with an unconfirmed local write are skipped inside
        // applyRemoteRow. Echoes of confirmed writes arrive in commit order,
        // so the last one always matches what this device sent.
        const next = applyRemoteRow(table, state[key] as unknown as Row[], id, row, pendingKeys(outbox?.pending() ?? []));
        if (next) useStore.setState({ [key]: next } as unknown as Partial<StoreState>);
      },
    );
  }
  channel.on(
    "postgres_changes",
    { event: "UPDATE", schema: "public", table: "profiles" },
    (payload: { new: Record<string, unknown> }) => {
      const state = useStore.getState();
      if (!state.profile || payload.new?.id !== state.profile.id) return;
      if (pendingKeys(outbox?.pending() ?? []).has(rowKey("profiles", state.profile.id))) return;
      useStore.setState({ profile: payload.new as unknown as Profile });
    },
  );
  channel.subscribe((status: string) => {
    // A dropped socket misses events; the reconnect catches up by re-reading.
    if (status === "SUBSCRIBED" && lastRefreshAt && Date.now() - lastRefreshAt > 5000) {
      void useStore.getState().refresh();
    }
  });
  realtime = channel;
}

export const useStore = create<StoreState>((set, get) => ({
  ...emptyCollections(),
  ready: false,
  loading: false,
  userId: null,
  email: null,
  profile: null,

  selectedDate: todayISO(),
  calendarView: "month",
  sidebarOpen: true,
  commandOpen: false,
  inspectorTaskId: null,
  hour12: true,
  toasts: [],
  soloNeedsSeed: false,
  pendingWrites: 0,
  offline: false,
  undoStack: [],
  redoStack: [],

  // -------------------------------------------------------
  async hydrate(userId, email) {
    if (get().loading) return;
    set({ loading: true, userId, email: email ?? null });

    if (SOLO) {
      const saved = loadLocal();
      const collections = emptyCollections();
      if (saved?.collections) {
        for (const key of COLLECTION_KEYS) {
          const rows = saved.collections[key];
          if (Array.isArray(rows)) {
            (collections as Record<string, unknown[]>)[key] = rows;
          }
        }
      }
      const profile = saved?.profile ?? SOLO_PROFILE;
      set({
        ...collections,
        profile,
        hour12: (profile.prefs as Record<string, unknown>)?.hour12 !== false,
        soloNeedsSeed: !saved?.seeded,
        ready: true,
        loading: false,
      });
      return;
    }

    // ---- account mode: device copy first, server second ----
    teardownSync();
    outbox = new Outbox(localStorageSlot(outboxKey(userId)), execOp, {
      // A write from an earlier session has nobody waiting to roll it back,
      // so it is reported here; a fresh one is reported by its caller.
      onRejected: (_op, message, hadWaiter) => {
        if (!hadWaiter) get().toast({ title: "A change couldn't be saved", description: writeFailure(message), tone: "danger" });
      },
      onChange: (n) => set({ pendingWrites: n }),
    });
    set({ pendingWrites: outbox.pending().length });

    const snap = await loadSnapshot(userId);
    if (snap && get().userId === userId) {
      const ops = outbox.pending();
      const cols = emptyCollections() as unknown as Record<string, unknown[]>;
      for (const key of COLLECTION_KEYS) {
        const rows = Array.isArray(snap.collections[key]) ? (snap.collections[key] as Row[]) : [];
        cols[key] = applyPending(TABLE_OF[key], rows, ops);
      }
      const profile = applyProfileOps(snap.profile as Profile | null, ops);
      set({
        ...(cols as unknown as CollectionState),
        profile,
        hour12: (profile?.prefs as Record<string, unknown> | undefined)?.hour12 !== false,
        ready: true,
      });
    }

    void outbox.drain();
    await get().refresh();
    if (get().userId !== userId) return;

    if (!get().ready) {
      // Offline on a device that has never loaded this account: there is
      // nothing to show, but an empty app that says why beats a spinner.
      set({ ready: true });
      get().toast({
        title: "You're offline",
        description: "This device has no saved copy yet. Your data will appear once you're back online.",
        tone: "danger",
      });
    }
    set({ loading: false });

    startSnapshots(userId);
    attachLifecycle();
    subscribeRealtime();
  },

  async refresh() {
    if (SOLO || !outbox) return;
    if (refreshing) return refreshing;
    const userId = get().userId;
    if (!userId) return;

    refreshing = (async () => {
      const startedAt = Date.now();
      const tables = COLLECTION_KEYS.map((k) => [k, TABLE_OF[k]] as const);
      const [profileRes, ...results] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        // A trashed row is still in Postgres; it just stops existing as far as
        // the app is concerned, which is what keeps every surface unchanged.
        ...tables.map(([key, table]) => fetchAll(table, TRASHABLE.has(key))),
      ]);
      if (get().userId !== userId || !outbox) return;

      const ops = outbox.pending();
      const keep = touchedSince(startedAt);
      const next: Record<string, unknown> = {};
      let anyOk = false;
      results.forEach((res, i) => {
        const [key, table] = tables[i];
        if (!res.ok) return;
        anyOk = true;
        const server = applyPending(table, res.data, ops);
        next[key] = mergeSnapshot(table, get()[key] as unknown as Row[], server, keep);
      });

      let profile = get().profile;
      if (!profileRes.error) {
        if (profileRes.data) {
          profile = applyProfileOps(profileRes.data as Profile, ops);
        } else {
          // Only a definite "no row" creates one. An error used to land here
          // too, and replaced a real profile with the defaults.
          const row = {
            id: userId,
            display_name: get().email?.split("@")[0] ?? "You",
            city: "Tashkent", latitude: 41.2995, longitude: 69.2401,
            timezone: "Asia/Tashkent", calc_method: "MuslimWorldLeague", madhab: "hanafi",
            week_start: 1, theme: "system", accent: "blue", prefs: {},
          };
          const { data } = await supabase.from("profiles").upsert(row).select().maybeSingle();
          profile = (data as Profile) ?? (row as unknown as Profile);
        }
      }

      if (!anyOk && profileRes.error) {
        set({ offline: true });
        return;
      }
      lastRefreshAt = Date.now();
      set({
        ...(next as Partial<StoreState>),
        profile,
        hour12: (profile?.prefs as Record<string, unknown> | undefined)?.hour12 !== false,
        ready: true,
        offline: false,
      });
    })().finally(() => { refreshing = null; });
    return refreshing;
  },

  reset() {
    const userId = get().userId;
    teardownSync();
    // Signing out takes this account's copy off the device. Unsent writes
    // stay queued under the account and go out at its next sign-in.
    if (userId && !SOLO) void clearSnapshot(userId);
    set({ ...emptyCollections(), ready: false, loading: false, userId: null, email: null, profile: null, pendingWrites: 0 });
  },


  // -------------------------------------------------------
  // Generic optimistic CRUD
  // -------------------------------------------------------
  insert(key, row) {
    const userId = get().userId;
    if (!userId) throw new Error("Not signed in");
    if (key === "goals") {
      const seed = row as Partial<Goal>;
      if (seed.end_date && seed.horizon === undefined) {
        (row as Partial<Goal>).horizon = horizonForDate(seed.end_date);
      }
    }
    const full = { ...defaultsFor(key, userId), ...row } as unknown as Collections[typeof key];
    set((s) => ({ [key]: [...(s[key] as unknown[]), full] } as unknown as Partial<StoreState>));
    pushUndo(get, set, { op: "insert", key, row: full }, `Add ${singular(key)}`);

    if (SOLO) { persistSolo(get()); return full; }

    // Upsert rather than insert: undoing a delete re-inserts a row whose id
    // is still present in Postgres (soft-deleted), and this restores it —
    // carrying `deleted_at: null` from the row — instead of colliding.
    const conflict = UPSERT_ON[key] ?? "id";
    const fullId = (full as { id: string }).id;
    markTouched(TABLE_OF[key], fullId);
    outbox?.push({
      kind: "upsert", table: TABLE_OF[key], rowId: fullId, row: full as unknown as Row, onConflict: conflict,
    }).then(({ error }) => {
      if (error) {
        set((s) => ({
          [key]: (s[key] as { id: string }[]).filter((r) => r.id !== (full as { id: string }).id),
        } as unknown as Partial<StoreState>));
        get().toast({ title: "Couldn't save", description: writeFailure(error.message), tone: "danger" });
      }
    });
    return full;
  },

  patch(key, id, changes) {
    const list = get()[key] as { id: string }[];
    const prev = list.find((r) => r.id === id);
    if (!prev) return;

    // A goal's due date decides which shelf it sits on, so the two never
    // disagree. Setting the horizon explicitly still works — it just does not
    // survive the next change of date.
    if (key === "goals") {
      const next = changes as Partial<Goal>;
      if ("end_date" in next && next.horizon === undefined) {
        (changes as Partial<Goal>).horizon = horizonForDate(next.end_date);
      }
    }
    const stamped = HAS_UPDATED_AT[key];
    const merged = stamped
      ? { ...prev, ...changes, updated_at: nowIso() }
      : { ...prev, ...changes };

    // Only the fields this call touches are remembered, so two edits to
    // different fields undo independently rather than clobbering each other.
    const before: Record<string, unknown> = {};
    for (const field of Object.keys(changes)) {
      before[field] = (prev as Record<string, unknown>)[field];
    }
    pushUndo(get, set, { op: "patch", key, id, before }, `Edit ${singular(key)}`);
    set((s) => ({
      [key]: (s[key] as { id: string }[]).map((r) => (r.id === id ? merged : r)),
    } as unknown as Partial<StoreState>));

    if (SOLO) { persistSolo(get()); return; }

    const payload = { ...changes } as Record<string, unknown>;
    if (stamped) payload.updated_at = (merged as { updated_at: string }).updated_at;
    markTouched(TABLE_OF[key], id);
    outbox?.push({ kind: "update", table: TABLE_OF[key], rowId: id, changes: payload }).then(({ error }) => {
      if (error) {
        set((s) => ({
          [key]: (s[key] as { id: string }[]).map((r) => (r.id === id ? prev : r)),
        } as unknown as Partial<StoreState>));
        get().toast({ title: "Couldn't update", description: writeFailure(error.message), tone: "danger" });
      }
    });
  },

  remove(key, id) {
    const list = get()[key] as { id: string }[];
    const prev = list.find((r) => r.id === id);
    if (!prev) return;
    set((s) => ({
      [key]: (s[key] as { id: string }[]).filter((r) => r.id !== id),
    } as unknown as Partial<StoreState>));
    pushUndo(get, set, { op: "remove", key, row: prev }, `Delete ${singular(key)}`);

    if (SOLO) { persistSolo(get()); return; }

    markTouched(TABLE_OF[key], id);
    outbox?.push({
      kind: "delete", table: TABLE_OF[key], rowId: id, soft: TRASHABLE.has(key), at: nowIso(),
    }).then(({ error }) => {
      if (error) {
        set((s) => ({ [key]: [...(s[key] as unknown[]), prev] } as unknown as Partial<StoreState>));
        get().toast({ title: "Couldn't delete", description: writeFailure(error.message), tone: "danger" });
      }
    });
  },

  removeWhere(key, pred) {
    const victims = (get()[key] as Collections[typeof key][]).filter(pred);
    if (!victims.length) return;
    get().batchUndo(
      victims.length === 1 ? `Delete ${singular(key)}` : `Delete ${victims.length} ${singular(key)}s`,
      () => { victims.forEach((v) => get().remove(key, (v as { id: string }).id)); },
    );
  },

  async loadTrash() {
    // Local preview mode has no server to keep a deleted row on, so there is
    // nothing to show rather than something silently missing.
    if (SOLO) return [];
    const keys = COLLECTION_KEYS.filter((k) => TRASHABLE.has(k));
    const results = await Promise.all(keys.map((k) =>
      supabase.from(TABLE_OF[k]).select("*").not("deleted_at", "is", null)
        .order("deleted_at", { ascending: false }).limit(200)
    ));
    const out: TrashEntry[] = [];
    results.forEach((res, i) => {
      const key = keys[i];
      for (const row of (res.data ?? []) as Record<string, unknown>[]) {
        out.push({
          key,
          id: String(row.id),
          label: trashLabel(key, row),
          deleted_at: String(row.deleted_at),
        });
      }
    });
    return out.sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
  },

  async restoreItem(key, id) {
    if (SOLO) return false;
    const { data, error } = await supabase.from(TABLE_OF[key])
      .update({ deleted_at: null }).eq("id", id).select().maybeSingle();
    if (error || !data) {
      get().toast({ title: "Couldn't restore", description: writeFailure(error?.message), tone: "danger" });
      return false;
    }
    // Put it back in the store directly; a full re-hydrate would throw away
    // unsaved UI state everywhere else on the page.
    set((st) => {
      const list = st[key] as { id: string }[];
      if (list.some((r) => r.id === id)) return {} as Partial<StoreState>;
      return { [key]: [...list, data] } as unknown as Partial<StoreState>;
    });
    get().toast({ title: `Restored ${singular(key)}`, tone: "success" });
    return true;
  },

  async purgeItem(key, id) {
    if (SOLO) return false;
    const { error } = await supabase.from(TABLE_OF[key]).delete().eq("id", id);
    if (error) {
      get().toast({ title: "Couldn't delete", description: writeFailure(error.message), tone: "danger" });
      return false;
    }
    return true;
  },

  async emptyTrash() {
    if (SOLO) return 0;
    const keys = COLLECTION_KEYS.filter((k) => TRASHABLE.has(k));
    let n = 0;
    for (const key of keys) {
      const { data, error } = await supabase.from(TABLE_OF[key])
        .delete().not("deleted_at", "is", null).select("id");
      if (error) {
        get().toast({ title: "Couldn't empty the trash", description: writeFailure(error.message), tone: "danger" });
        return n;
      }
      n += (data ?? []).length;
    }
    return n;
  },

  batchUndo(label, fn) {
    if (batch) return fn();          // already inside one; keep the outer step
    batch = [];
    batchLabel = label;
    try {
      return fn();
    } finally {
      const ops = batch;
      batch = null;
      if (recording && ops && ops.length) {
        set((s) => ({
          undoStack: [...s.undoStack, { label: batchLabel, ops }].slice(-UNDO_LIMIT),
          redoStack: [],
        }));
      }
    }
  },

  canUndo: () => get().undoStack.length > 0,

  undo() {
    const stack = get().undoStack;
    const entry = stack[stack.length - 1];
    if (!entry) { get().toast({ title: "Nothing to undo" }); return; }

    set({ undoStack: stack.slice(0, -1) });
    const inverse = applyInverse(get, entry);
    set((s) => ({ redoStack: [...s.redoStack, inverse].slice(-UNDO_LIMIT) }));
    get().toast({ title: `Undone · ${entry.label.toLowerCase()}` });
  },

  redo() {
    const stack = get().redoStack;
    const entry = stack[stack.length - 1];
    if (!entry) { get().toast({ title: "Nothing to redo" }); return; }

    set({ redoStack: stack.slice(0, -1) });
    const inverse = applyInverse(get, entry);
    set((s) => ({ undoStack: [...s.undoStack, inverse].slice(-UNDO_LIMIT) }));
    get().toast({ title: `Redone · ${entry.label.toLowerCase()}` });
  },

  // -------------------------------------------------------
  // UI
  // -------------------------------------------------------
  setSelectedDate: (iso) => set({ selectedDate: iso }),
  setCalendarView: (v) => set({ calendarView: v }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setCommandOpen: (open) => set({ commandOpen: open }),
  openInspector: (taskId) => {
    // Every surface opens the inspector through here, so this is the one
    // place "recently opened" can be recorded without touching all of them.
    if (taskId) recordOpen("task", taskId);
    set({ inspectorTaskId: taskId });
  },

  toast(t) {
    const id = uid();
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
    setTimeout(() => get().dismissToast(id), t.tone === "danger" ? 6000 : 3600);
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  // Both predate the appearance system and are called from a dozen places,
  // so they stay — as thin wrappers, not as a second path.
  setAccent(accent) { get().setAppearance({ accent }); },
  setTheme(theme) { get().setAppearance({ theme }); },

  appearance() {
    const p = get().profile;
    return readAppearance(p?.prefs, { theme: p?.theme, accent: p?.accent });
  },

  setAppearance(changes) {
    const profile = get().profile;
    if (!profile) return;

    const next = { ...get().appearance(), ...changes };
    // Paint first. The document should never wait on a round trip to change
    // a colour, and updateProfile already rolls back and toasts on failure.
    applyAppearance(next);
    cacheForBoot(next);

    const prevUi = (profile.prefs?.ui ?? {}) as Record<string, unknown>;
    const patch: Partial<Profile> = {
      prefs: { ...(profile.prefs ?? {}), ui: { ...prevUi, ...changes } },
    };

    // `theme` and `accent` still have real columns; keep them in step so
    // anything reading the profile directly is never stale. Only an accent
    // the column's type can hold gets mirrored — a custom hex lives in
    // prefs alone.
    if (changes.theme) patch.theme = changes.theme;
    if (typeof changes.accent === "string"
      && (ACCENT_PRESETS as readonly string[]).includes(changes.accent)) {
      patch.accent = changes.accent as Accent;
    }

    get().updateProfile(patch);
  },

  updateProfile(changes) {
    const profile = get().profile;
    if (!profile) return;
    const merged = { ...profile, ...changes };
    set({ profile: merged });
    if (SOLO) { persistSolo(get()); return; }
    markTouched("profiles", profile.id);
    outbox?.push({ kind: "update", table: "profiles", rowId: profile.id, changes: changes as Record<string, unknown> }).then(({ error }) => {
      if (error) set({ profile });
    });
  },

  // -------------------------------------------------------
  // Tasks
  // -------------------------------------------------------
  addTask(partial = {}) {
    const siblings = get().tasks.filter(
      (t) => t.date === (partial.date ?? null) && t.parent_id === (partial.parent_id ?? null),
    );
    return get().insert("tasks", { order_index: nextOrder(siblings), ...partial });
  },

  toggleTask(id) {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;
    const done = task.status === "done";
    get().patch("tasks", id, {
      status: done ? "todo" : "done",
      completed_at: done ? null : nowIso(),
    });

    // A reading block completing moves the bookmark forward.
    if (!done && task.book_id && task.page_to) {
      const book = get().books.find((b) => b.id === task.book_id);
      if (book && task.page_to > book.current_page) {
        get().patch("books", book.id, {
          current_page: Math.min(task.page_to, book.total_pages),
          status: task.page_to >= book.total_pages ? "finished" : book.status,
        });
      }
    }
    if (!done && task.media_id && task.episode_to) {
      const item = get().media.find((m) => m.id === task.media_id);
      if (item && task.episode_to > item.current_episode) {
        get().patch("media", item.id, {
          current_episode: Math.min(task.episode_to, item.total_episodes),
          status: task.episode_to >= item.total_episodes ? "finished" : item.status,
        });
      }
    }
    // A habit block completing writes the habit log.
    if (!done && task.habit_id && task.date) get().logHabit(task.habit_id, task.date);
  },

  moveTask(id, date, startMin) {
    const changes: Partial<Task> = { date };
    if (startMin !== undefined) {
      changes.start_min = startMin;
      changes.all_day = startMin == null;
      const task = get().tasks.find((t) => t.id === id);
      if (startMin != null && task) {
        const span = task.end_min != null && task.start_min != null
          ? task.end_min - task.start_min
          : (task.duration_min ?? 60);
        changes.end_min = Math.min(1439, startMin + span);
      }
    }
    get().patch("tasks", id, changes);
  },

  duplicateTask(id) {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return null;
    const { id: _id, created_at: _c, updated_at: _u, ...rest } = task;
    void _id; void _c; void _u;
    return get().addTask({ ...rest, status: "todo", completed_at: null, actual_min: 0 });
  },

  addSubtask(parentId, title) {
    const parent = get().tasks.find((t) => t.id === parentId);
    if (!parent) return null;
    // A subtask belongs to whatever its parent belongs to — the project counts
    // only top-level rows, so this labels the child without inflating anything.
    return get().addTask({
      title, parent_id: parentId, date: parent.date, kind: "task",
      project_id: parent.project_id,
    });
  },

  createSeries(base, recurrence) {
    return get().batchUndo("Create repeating task", () => {
    const seriesId = uid();
    const start = base.date ?? todayISO();
    const limit = recurrence.count ?? 60;
    const until = recurrence.until ?? addDays(start, 365);
    const created: Task[] = [];
    let cursor = start;
    let made = 0;
    let guard = 0;

    while (made < limit && cursor <= until && guard++ < 800) {
      const dow = weekday(cursor);
      const matches =
        recurrence.freq === "daily" ||
        (recurrence.freq === "weekly" && (recurrence.weekdays?.length ? recurrence.weekdays.includes(dow) : true)) ||
        (recurrence.freq === "monthly" && Number(cursor.slice(8)) === Number(start.slice(8)));

      if (matches) {
        created.push(get().addTask({ ...base, date: cursor, series_id: seriesId, recurrence }));
        made++;
      }
      cursor = recurrence.freq === "monthly" && matches ? addDays(cursor, 28) : addDays(cursor, 1);
    }
    return created;
    });
  },

  deleteSeries(seriesId, fromDate) {
    get().removeWhere("tasks", (t) =>
      (t as Task).series_id === seriesId && (!fromDate || ((t as Task).date ?? "") >= fromDate));
  },

  // -------------------------------------------------------
  // Habits
  // -------------------------------------------------------
  logHabit(habitId, date, count = 1) {
    const existing = logFor(get(), habitId, date);
    if (existing) get().patch("habitLogs", existing.id, { count, logged_at: nowIso() });
    else get().insert("habitLogs", { habit_id: habitId, date, count });
  },

  toggleHabit(habitId, date) {
    const existing = logFor(get(), habitId, date);
    const habit = get().habits.find((h) => h.id === habitId);
    const target = habit?.target_count ?? 1;
    if (!existing) { get().insert("habitLogs", { habit_id: habitId, date, count: 1 }); return; }
    if (existing.count < target) { get().patch("habitLogs", existing.id, { count: existing.count + 1 }); return; }
    get().remove("habitLogs", existing.id);
  },

  // -------------------------------------------------------
  // Salah
  // -------------------------------------------------------
  setPrayer(date, name, status) {
    const existing = get().prayers.find((p) => p.date === date && p.name === name);
    if (existing) get().patch("prayers", existing.id, { status, logged_at: nowIso() });
    else get().insert("prayers", { date, name, status });
  },

  cyclePrayer(date, name) {
    const cycle: PrayerStatus[] = ["none", "prayed", "jamaah", "qadha"];
    const existing = get().prayers.find((p) => p.date === date && p.name === name);
    const idx = cycle.indexOf(existing?.status ?? "none");
    get().setPrayer(date, name, cycle[(idx + 1) % cycle.length]);
  },

  // -------------------------------------------------------
  // Day log / reviews
  // -------------------------------------------------------
  setDayLog(date, changes) {
    const existing = get().dayLogs.find((d) => d.date === date);
    if (existing) { get().patch("dayLogs", existing.id, changes); return { ...existing, ...changes }; }
    return get().insert("dayLogs", { date, ...changes });
  },

  // -------------------------------------------------------
  // Umr
  //
  // Only the minutes nothing else records go through here; everything Umr can
  // derive from a session, a task, a prayer or a habit stays derived, so there
  // is never a second copy of the same minute to keep in step.
  // -------------------------------------------------------
  logUmr({ date, category, minutes, label, startMin }) {
    const rounded = Math.round(minutes);
    if (!(rounded > 0)) return;
    get().insert("umrLogs", {
      date: date ?? todayISO(),
      category,
      minutes: Math.min(MINUTES_IN_DAY, rounded),
      label: label?.trim() || null,
      start_min: startMin ?? null,
    });
  },

  setTaskUmr(taskId, category) {
    get().patch("tasks", taskId, { umr: category });
  },

  setHabitUmr(habitId, category) {
    get().patch("habits", habitId, { umr: category });
  },

  setReview(weekStart, changes) {
    const existing = get().reviews.find((r) => r.week_start === weekStart);
    if (existing) { get().patch("reviews", existing.id, changes); return { ...existing, ...changes }; }
    return get().insert("reviews", { week_start: weekStart, ...changes });
  },

  // -------------------------------------------------------
  // Books — the drag-onto-calendar auto-scheduler
  // -------------------------------------------------------
  scheduleBook(bookId, opts = {}) {
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return 0;
    return get().batchUndo(`Schedule ${book.title}`, () => {

    const start = opts.startDate ?? book.start_date ?? todayISO();
    const skip = opts.skipWeekdays ?? [];
    const remaining = Math.max(0, book.total_pages - book.current_page);
    if (!remaining) return 0;

    // Working days available between start and an explicit end date decide the rate.
    let perDay = opts.pagesPerDay ?? book.pages_per_day ?? 0;
    const endDate = opts.endDate ?? null;
    if (!perDay && endDate) {
      let days = 0;
      let cur = start;
      let guard = 0;
      while (cur <= endDate && guard++ < 2000) {
        if (!skip.includes(weekday(cur))) days++;
        cur = addDays(cur, 1);
      }
      perDay = Math.max(1, Math.ceil(remaining / Math.max(1, days)));
    }
    if (!perDay) perDay = 30;

    if (opts.replace !== false) get().unscheduleBook(bookId, start);

    let page = book.current_page;
    let cursor = start;
    let created = 0;
    let guard = 0;

    while (page < book.total_pages && guard++ < 1200) {
      if (skip.includes(weekday(cursor))) { cursor = addDays(cursor, 1); continue; }
      const from = page + 1;
      const to = Math.min(book.total_pages, page + perDay);
      get().addTask({
        title: `${book.title} — p.${from}–${to}`,
        kind: "reading",
        date: cursor,
        book_id: book.id,
        page_from: from,
        page_to: to,
        color: book.color,
        duration_min: Math.max(10, Math.round((to - from + 1) * 1.4)),
        tags: ["reading"],
      });
      page = to;
      cursor = addDays(cursor, 1);
      created++;
    }

    get().patch("books", bookId, {
      pages_per_day: perDay,
      start_date: start,
      end_date: addDays(cursor, -1),
      status: "reading",
    });
    return created;
    });
  },

  scheduleMedia(mediaId, opts = {}) {
    const item = get().media.find((m) => m.id === mediaId);
    if (!item) return 0;
    return get().batchUndo(`Schedule ${item.title}`, () => {

    const start = opts.startDate ?? item.start_date ?? todayISO();
    const skip = opts.skipWeekdays ?? [];
    const remaining = Math.max(0, item.total_episodes - item.current_episode);
    if (!remaining) return 0;

    // A film is one sitting: one block, no rate, whatever the caller passed.
    const single = item.total_episodes <= 1;
    let perDay = single ? 1 : (opts.episodesPerDay ?? item.episodes_per_day ?? 0);

    const endDate = opts.endDate ?? null;
    if (!single && !perDay && endDate) {
      let days = 0;
      let cur = start;
      let guard = 0;
      while (cur <= endDate && guard++ < 2000) {
        if (!skip.includes(weekday(cur))) days++;
        cur = addDays(cur, 1);
      }
      perDay = Math.max(1, Math.ceil(remaining / Math.max(1, days)));
    }
    if (!perDay) perDay = 1;

    if (opts.replace !== false) get().unscheduleMedia(mediaId, start);

    let episode = item.current_episode;
    let cursor = start;
    let created = 0;
    let guard = 0;

    while (episode < item.total_episodes && guard++ < 1200) {
      if (skip.includes(weekday(cursor))) { cursor = addDays(cursor, 1); continue; }
      const from = episode + 1;
      const to = Math.min(item.total_episodes, episode + perDay);
      const count = to - from + 1;
      get().addTask({
        title: single
          ? item.title
          : `${item.title} — ${count > 1 ? `ep. ${from}–${to}` : `ep. ${from}`}`,
        kind: "watching",
        date: cursor,
        media_id: item.id,
        episode_from: from,
        episode_to: to,
        color: item.color,
        duration_min: item.runtime_min ? item.runtime_min * count : null,
        tags: [item.kind],
      });
      episode = to;
      cursor = addDays(cursor, 1);
      created++;
    }

    get().patch("media", mediaId, {
      episodes_per_day: single ? null : perDay,
      start_date: start,
      end_date: addDays(cursor, -1),
      status: "watching",
    });
    return created;
    });
  },

  unscheduleMedia(mediaId, fromDate) {
    const cut = fromDate ?? todayISO();
    get().removeWhere("tasks", (t) => {
      const task = t as Task;
      return task.media_id === mediaId && task.status !== "done" && (task.date ?? "") >= cut;
    });
  },

  logWatch(mediaId, episode) {
    const item = get().media.find((m) => m.id === mediaId);
    if (!item) return;
    const next = Math.max(0, Math.min(episode, item.total_episodes));
    get().patch("media", mediaId, {
      current_episode: next,
      status: next >= item.total_episodes
        ? "finished"
        : item.status === "finished" ? "watching" : item.status,
    });
  },

  unscheduleBook(bookId, fromDate) {
    const cut = fromDate ?? todayISO();
    get().removeWhere("tasks", (t) => {
      const task = t as Task;
      return task.book_id === bookId && task.status !== "done" && (task.date ?? "") >= cut;
    });
  },

  logReading(bookId, page) {
    const book = get().books.find((b) => b.id === bookId);
    if (!book) return;
    get().patch("books", bookId, {
      current_page: Math.max(0, Math.min(page, book.total_pages)),
      status: page >= book.total_pages ? "finished" : book.status === "finished" ? "reading" : book.status,
    });
  },

}));

// =========================================================
// Derived selectors — plain functions so components stay lean.
// =========================================================
export function tasksOn(tasks: Task[], date: string): Task[] {
  return tasks
    .filter((t) => t.date === date && !t.parent_id)
    .sort((a, b) => {
      if (a.all_day !== b.all_day) return a.all_day ? 1 : -1;
      if (!a.all_day && !b.all_day) return (a.start_min ?? 0) - (b.start_min ?? 0);
      return a.order_index - b.order_index;
    });
}

export function subtasksOf(tasks: Task[], parentId: string): Task[] {
  return tasks.filter((t) => t.parent_id === parentId).sort((a, b) => a.order_index - b.order_index);
}

export function inboxTasks(tasks: Task[]): Task[] {
  // Someday is deliberately not here. An inbox you cannot empty is an inbox
  // you stop opening, and "maybe one day" is exactly what used to make it
  // un-emptiable.
  return tasks.filter((t) => !t.date && !t.parent_id && !t.someday && t.status !== "done")
    .sort((a, b) => a.order_index - b.order_index);
}

/** Held back on purpose: no date, and not waiting to be triaged either. */
export function somedayTasks(tasks: Task[]): Task[] {
  return tasks.filter((t) => t.someday && !t.parent_id && t.status !== "done")
    .sort((a, b) => a.order_index - b.order_index);
}

/**
 * Deliberately empty.
 *
 * A task's date is when you meant to do it, not a debt you owe. If the day
 * passes and it did not happen, it stays on that day and the app says nothing
 * — it does not follow you into tomorrow, count itself in red, or ask to be
 * rescheduled. Chasing yesterday is what makes a planner feel like a creditor.
 *
 * The export stays so every surface that asked for overdue work simply gets
 * nothing, and the sections built around it disappear on their own. Past days
 * still show their own tasks; All and Done still list everything.
 */
export function overdueTasks(_tasks: Task[], _today = todayISO()): Task[] {
  void _tasks; void _today;
  return [];
}

export function completionOn(tasks: Task[], date: string): { done: number; total: number } {
  const list = tasks.filter((t) => t.date === date && !t.parent_id && t.status !== "dropped");
  return { done: list.filter((t) => t.status === "done").length, total: list.length };
}

export function habitStreak(logs: HabitLog[], habitId: string, upTo = todayISO()): number {
  const set = new Set(logs.filter((l) => l.habit_id === habitId).map((l) => l.date));
  let streak = 0;
  let cursor = upTo;
  if (!set.has(cursor)) cursor = addDays(cursor, -1); // today still open
  while (set.has(cursor) && streak < 3650) { streak++; cursor = addDays(cursor, -1); }
  return streak;
}

export function prayerStreak(prayers: Prayer[], upTo = todayISO()): number {
  const byDate = new Map<string, number>();
  prayers.forEach((p) => {
    if (p.status === "prayed" || p.status === "jamaah" || p.status === "late") {
      byDate.set(p.date, (byDate.get(p.date) ?? 0) + 1);
    }
  });
  let streak = 0;
  let cursor = upTo;
  if ((byDate.get(cursor) ?? 0) < 5) cursor = addDays(cursor, -1);
  while ((byDate.get(cursor) ?? 0) >= 5 && streak < 3650) { streak++; cursor = addDays(cursor, -1); }
  return streak;
}

export type {
  Task, Book, Media, Habit, HabitLog, Goal,
  Prayer, DayLog, UmrLog, Review, Tag, Profile, Tint,
};

// A handle for end-to-end tests and console debugging. It exposes nothing the
// signed-in page could not already read.
if (typeof window !== "undefined") {
  (window as unknown as { __qalamchiStore?: typeof useStore }).__qalamchiStore = useStore;
}

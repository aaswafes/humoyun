import type { Task, PrayerName, PrayerStatus, MistakeKind } from "@/lib/types";
import { isPrayerSlot } from "@/lib/prayer-slots";
import { PRAYER_NAMES } from "@/lib/types";
import { QURAN_TAG, pagesOf } from "@/components/salah/quran";
import {
  PLAN_IDS, applyReview, currentStep, firstDue, type LadderLesson, type LessonPlan, type Recall,
} from "@/components/revision/ladder";
import { KIND_IDS, madeAgain } from "@/components/mistakes/kinds";
import {
  type UserCtx, daySnapshot, hhmm, localNow, parseHHMM, quranProgress, shiftDate,
} from "./day";
import { hifzView, loadHifz, syncHifzGoal, writeHifzDay } from "./hifz";
import { lessonLabel, lessonPages, pagesRange, type HifzDay, type Range } from "@/components/salah/hifz";
import { SURAHS, ayahNo, ayahOf, pageOf, surah } from "@/components/salah/surahs";

/** "Al-Balad", "balad", "90" → 90. Exact name first, then a part of one. */
const bare = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^(al|an|ash|as|at|ad|adh|az|ar)(?=[a-z]{3})/, "");
function findSurah(q: string): number | undefined {
  const n = Number(q);
  if (Number.isInteger(n) && n >= 1 && n <= 114) return n;
  const b = bare(q);
  if (!b) return undefined;
  return (SURAHS.find((x) => bare(x.name) === b) ?? SURAHS.find((x) => bare(x.name).startsWith(b)))?.n;
}

// =========================================================
// What Claude can do in Qalamchi, through the connector.
//
// Each tool mirrors a store action the app itself performs (see
// `@/lib/store`), with the same side effects: ticking a reading block moves
// the book's bookmark, ticking a habit block writes the habit log, deleting
// is a soft delete into Trash. The app's own rules decide the shape of the
// data — the connector never invents a field the UI doesn't understand.
//
// Every query filters by ctx.userId: this runs with the service-role key.
// =========================================================

type Args = Record<string, unknown>;

export interface ToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: Record<string, unknown>;
  run: (ctx: UserCtx, args: Args) => Promise<unknown>;
}

class ToolError extends Error {}

const nowIso = () => new Date().toISOString();
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function today(ctx: UserCtx) { return localNow(ctx.tz).date; }
function dateArg(ctx: UserCtx, v: unknown): string {
  if (v == null || v === "") return today(ctx);
  if (!isDate(v)) throw new ToolError(`date must be yyyy-MM-dd, got ${JSON.stringify(v)}`);
  return v;
}

/** A compact, readable view of a task for Claude. */
function view(t: Task) {
  return {
    id: t.id,
    title: t.title,
    kind: t.kind,
    status: t.status,
    date: t.date,
    start: t.start_min != null ? hhmm(t.start_min) : null,
    end: t.end_min != null ? hhmm(t.end_min) : null,
    all_day: t.all_day,
    priority: t.priority,
    tags: t.tags,
    notes: t.notes,
    someday: t.someday,
    slot: t.prayer_slot ?? null,
  };
}

async function getTask(ctx: UserCtx, id: unknown): Promise<Task> {
  if (typeof id !== "string") throw new ToolError("id is required");
  const { data } = await ctx.db.from("tasks").select("*")
    .eq("user_id", ctx.userId).eq("id", id).is("deleted_at", null).maybeSingle();
  if (!data) throw new ToolError(`No item with id ${id}. Use search_items to find it.`);
  return data as Task;
}

async function nextOrder(ctx: UserCtx, date: string | null): Promise<number> {
  let q = ctx.db.from("tasks").select("order_index").eq("user_id", ctx.userId)
    .is("parent_id", null).order("order_index", { ascending: false }).limit(1);
  q = date ? q.eq("date", date) : q.is("date", null);
  const { data } = await q;
  return ((data?.[0]?.order_index as number | undefined) ?? -1) + 1;
}

/** Same side effects as the store's toggleTask when an item becomes done. */
async function completeEffects(ctx: UserCtx, t: Task) {
  const { db, userId } = ctx;
  if (t.book_id && t.page_to) {
    const { data: b } = await db.from("books").select("id, current_page, total_pages, status")
      .eq("user_id", userId).eq("id", t.book_id).maybeSingle();
    if (b && t.page_to > b.current_page) {
      await db.from("books").update({
        current_page: Math.min(t.page_to, b.total_pages),
        status: t.page_to >= b.total_pages ? "finished" : b.status,
        updated_at: nowIso(),
      }).eq("id", b.id).eq("user_id", userId);
    }
  }
  if (t.media_id && t.episode_to) {
    const { data: m } = await db.from("media").select("id, current_episode, total_episodes, status")
      .eq("user_id", userId).eq("id", t.media_id).maybeSingle();
    if (m && t.episode_to > m.current_episode) {
      await db.from("media").update({
        current_episode: Math.min(t.episode_to, m.total_episodes),
        status: t.episode_to >= m.total_episodes ? "finished" : m.status,
        updated_at: nowIso(),
      }).eq("id", m.id).eq("user_id", userId);
    }
  }
  if (t.habit_id && t.date) await setHabitCount(ctx, t.habit_id, t.date, 1);
}

async function setHabitCount(ctx: UserCtx, habitId: string, date: string, count: number) {
  const { db, userId } = ctx;
  const { data: existing } = await db.from("habit_logs").select("id")
    .eq("user_id", userId).eq("habit_id", habitId).eq("date", date).maybeSingle();
  if (count <= 0) {
    if (existing) await db.from("habit_logs").delete().eq("id", existing.id).eq("user_id", userId);
    return;
  }
  const { error } = existing
    ? await db.from("habit_logs").update({ count, logged_at: nowIso() }).eq("id", existing.id).eq("user_id", userId)
    : await db.from("habit_logs").insert({ user_id: userId, habit_id: habitId, date, count });
  if (error) throw new ToolError(error.message);
}

async function upsertDayLog(ctx: UserCtx, date: string, changes: Record<string, unknown>) {
  const { db, userId } = ctx;
  const { data: existing } = await db.from("day_logs").select("id")
    .eq("user_id", userId).eq("date", date).maybeSingle();
  const { data, error } = existing
    ? await db.from("day_logs").update({ ...changes, updated_at: nowIso() })
        .eq("id", existing.id).eq("user_id", userId).select("*").single()
    : await db.from("day_logs").insert({ user_id: userId, date, ...changes }).select("*").single();
  if (error) throw new ToolError(error.message);
  return data;
}

/** Find one row by id or by a case-insensitive name match. */
async function findByName<T extends { id: string }>(
  ctx: UserCtx, table: string, field: string, needle: unknown, extra = "",
): Promise<T> {
  const q = str(needle);
  if (!q) throw new ToolError(`which ${table.replace(/s$/, "")}? pass its id or name`);
  const { data } = await ctx.db.from(table).select(`id, ${field}${extra}`)
    .eq("user_id", ctx.userId).is("deleted_at", null);
  const rows = (data ?? []) as unknown as (T & Record<string, string>)[];
  const lower = q.toLowerCase();
  const hit = rows.find((r) => r.id === q)
    ?? rows.find((r) => r[field]?.toLowerCase() === lower)
    ?? rows.filter((r) => r[field]?.toLowerCase().includes(lower));
  if (Array.isArray(hit)) {
    if (hit.length === 1) return hit[0];
    const names = (hit.length ? hit : rows).map((r) => r[field]).slice(0, 30);
    throw new ToolError(
      `${hit.length ? "Several" : "No"} ${table} match "${q}". Options: ${names.join(", ") || "(none)"}`,
    );
  }
  return hit;
}

const TIME = { type: "string", description: "24h local time, \"HH:MM\"" };
const DATE = { type: "string", description: "yyyy-MM-dd in the user's timezone. Omit for today." };

export const TOOLS: ToolDef[] = [
  {
    name: "get_today",
    description:
      "START HERE. Returns the current local date/time and timezone, today's full plan (tasks, events, " +
      "prayers, habits with ticks, day log), items left over from recent days, the habit list, books being " +
      "read, Quran khatm progress and hifz (memorisation) for today. Call this before resolving words like 'today', 'tomorrow', " +
      "'the meeting', or before logging anything.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    async run(ctx) {
      const now = localNow(ctx.tz);
      const [snap, quran, books, lessons, hifz] = await Promise.all([
        daySnapshot(ctx, now.date),
        quranProgress(ctx, now.date),
        ctx.db.from("books").select("id, title, author, current_page, total_pages")
          .eq("user_id", ctx.userId).eq("status", "reading").is("deleted_at", null),
        ctx.db.from("lessons").select("id, title, subject, plan, rung, due_on, learned_on, reviews")
          .eq("user_id", ctx.userId).lte("due_on", now.date).is("deleted_at", null).order("due_on"),
        loadHifz(ctx, now.date),
      ]);
      return {
        now: { date: now.date, time: hhmm(now.minutes), weekday: now.weekday, timezone: ctx.tz },
        today: {
          items: snap.items.map(view),
          prayers: Object.fromEntries(PRAYER_NAMES.map((n) => [n, snap.prayers.find((p) => p.name === n)?.status ?? "none"])),
          habits: snap.habits.map(({ habit, count }) => ({
            id: habit.id, name: habit.name, done_count: count, target: habit.target_count, unit: habit.unit,
          })),
          day_log: snap.dayLog && {
            water: snap.dayLog.water, sleep_hours: snap.dayLog.sleep_hours, mood: snap.dayLog.mood,
            energy: snap.dayLog.energy, steps: snap.dayLog.steps, note: snap.dayLog.note,
            highlight: snap.dayLog.highlight,
          },
        },
        left_over_from_recent_days: snap.overdue.map(view),
        books_reading: books.data ?? [],
        quran,
        hifz: hifz ? hifzView(hifz) : "not set up",
        revision_due: ((lessons.data ?? []) as (LadderLesson & { id: string; title: string; subject: string | null })[])
          .map((l) => {
            const step = currentStep(l);
            return { id: l.id, title: l.title, subject: l.subject, step: step.label, times: step.reps, due_on: l.due_on };
          }),
      };
    },
  },
  {
    name: "get_days",
    description: "Tasks and events between two dates (inclusive, max 62 days). Use for 'this week', 'next Monday', etc.",
    inputSchema: {
      type: "object",
      properties: { from: DATE, to: DATE, include_done: { type: "boolean" } },
      required: ["from", "to"],
    },
    annotations: { readOnlyHint: true },
    async run(ctx, a) {
      const from = dateArg(ctx, a.from);
      const to = dateArg(ctx, a.to);
      if (to < from || shiftDate(from, 62) < to) throw new ToolError("range must be 0–62 days");
      let q = ctx.db.from("tasks").select("*").eq("user_id", ctx.userId)
        .gte("date", from).lte("date", to).is("deleted_at", null).is("parent_id", null)
        .neq("status", "dropped")
        .order("date").order("start_min", { ascending: true, nullsFirst: false }).limit(300);
      if (!a.include_done) q = q.neq("status", "done");
      const { data } = await q;
      return ((data ?? []) as Task[]).map(view);
    },
  },
  {
    name: "search_items",
    description:
      "Find tasks/events by words in the title (any date, also Inbox). Use to resolve 'the Stanford meeting', " +
      "'my gym task', before updating or deleting. Try short keywords; try other spellings/languages if nothing matches.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, include_done: { type: "boolean" } },
      required: ["query"],
    },
    annotations: { readOnlyHint: true },
    async run(ctx, a) {
      const query = str(a.query);
      if (!query) throw new ToolError("query is required");
      let q = ctx.db.from("tasks").select("*").eq("user_id", ctx.userId)
        .ilike("title", `%${query.replace(/[%_]/g, "")}%`).is("deleted_at", null)
        .order("date", { ascending: false, nullsFirst: true }).limit(25);
      if (!a.include_done) q = q.not("status", "in", "(done,dropped)");
      const { data } = await q;
      return ((data ?? []) as Task[]).map(view);
    },
  },
  {
    name: "add_item",
    description:
      "Add a task or calendar event. kind 'event' for meetings/appointments/anything at a fixed time with others; " +
      "'task' for things to do. Without a date it goes to the Inbox. With start but no end, events get 60 minutes. " +
      "Write the title in the language the user used, short and clean (e.g. 'Stanford meeting', not 'I have a Stanford meeting').",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        kind: { type: "string", enum: ["task", "event", "milestone"] },
        date: { type: "string", description: "yyyy-MM-dd. Omit for Inbox." },
        start: TIME,
        end: TIME,
        duration_min: { type: "number" },
        priority: { type: "number", description: "0 none, 1 low, 2 medium, 3 high" },
        tags: { type: "array", items: { type: "string" } },
        notes: { type: "string" },
        someday: { type: "boolean", description: "Park it deliberately for later (no date)." },
        slot: {
          type: ["string", "null"],
          enum: ["fajr", "dhuhr", "asr", "maghrib", "isha", null],
          description: "Which stretch between prayers it's for, named by the prayer the stretch starts at: fajr = Fajr→Dhuhr, dhuhr = Dhuhr→Asr, asr = Asr→Maghrib, maghrib = Maghrib→Isha, isha = Isha→Fajr. Use when the user says e.g. 'after asr', 'asrdan keyin', 'before maghrib' (= asr), 'between dhuhr and asr'. The Telegram bot sends each stretch's list at its prayer time.",
        },
      },
      required: ["title"],
    },
    async run(ctx, a) {
      const title = str(a.title);
      if (!title) throw new ToolError("title is required");
      const date = a.date == null || a.date === "" ? null : dateArg(ctx, a.date);
      const kind = a.kind === "event" || a.kind === "milestone" ? a.kind : "task";
      const start = parseHHMM(a.start);
      let end = parseHHMM(a.end);
      const duration = num(a.duration_min) ?? null;
      if (start != null && end == null) {
        if (duration) end = Math.min(1439, start + duration);
        else if (kind === "event") end = Math.min(1439, start + 60);
      }
      const row = {
        user_id: ctx.userId,
        title,
        kind,
        date,
        start_min: date ? start : null,
        end_min: date ? end : null,
        all_day: !date || start == null,
        duration_min: duration ?? (start != null && end != null ? end - start : null),
        priority: Math.max(0, Math.min(3, Math.round(num(a.priority) ?? 0))),
        tags: Array.isArray(a.tags) ? a.tags.filter((t): t is string => typeof t === "string").map((t) => t.replace(/^#/, "")) : [],
        notes: str(a.notes) ?? null,
        someday: !date && a.someday === true,
        prayer_slot: isPrayerSlot(a.slot) ? a.slot : null,
        order_index: await nextOrder(ctx, date),
      };
      const { data, error } = await ctx.db.from("tasks").insert(row).select("*").single();
      if (error) throw new ToolError(error.message);
      return { added: view(data as Task) };
    },
  },
  {
    name: "update_item",
    description:
      "Change a task/event: mark done (status 'done'), undo done ('todo'), drop it ('dropped'), move it " +
      "(date, start, end — date null sends it to Inbox), set the stretch between prayers (slot), rename, set priority/notes/tags. Pass only what changes. " +
      "Marking done also advances linked books/habits exactly like the app does.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        status: { type: "string", enum: ["todo", "doing", "done", "dropped"] },
        date: { type: ["string", "null"], description: "yyyy-MM-dd, or null for Inbox" },
        start: { type: ["string", "null"], description: "\"HH:MM\", or null to make it all-day" },
        end: { type: ["string", "null"] },
        priority: { type: "number" },
        notes: { type: ["string", "null"] },
        tags: { type: "array", items: { type: "string" } },
        slot: {
          type: ["string", "null"],
          enum: ["fajr", "dhuhr", "asr", "maghrib", "isha", null],
          description: "Which stretch between prayers it's for, named by the prayer the stretch starts at: fajr = Fajr→Dhuhr, dhuhr = Dhuhr→Asr, asr = Asr→Maghrib, maghrib = Maghrib→Isha, isha = Isha→Fajr. Use when the user says e.g. 'after asr', 'asrdan keyin', 'before maghrib' (= asr), 'between dhuhr and asr'. The Telegram bot sends each stretch's list at its prayer time.",
        },
      },
      required: ["id"],
    },
    async run(ctx, a) {
      const t = await getTask(ctx, a.id);
      const ch: Record<string, unknown> = {};
      if (str(a.title)) ch.title = str(a.title);
      if (a.priority !== undefined) ch.priority = Math.max(0, Math.min(3, Math.round(num(a.priority) ?? 0)));
      if (a.notes !== undefined) ch.notes = str(a.notes) ?? null;
      if (Array.isArray(a.tags)) ch.tags = a.tags.filter((x): x is string => typeof x === "string").map((x) => x.replace(/^#/, ""));
      if (a.slot !== undefined) {
        if (a.slot !== null && !isPrayerSlot(a.slot)) throw new ToolError("slot must be fajr, dhuhr, asr, maghrib, isha or null");
        ch.prayer_slot = a.slot;
      }
      if (a.date !== undefined) {
        ch.date = a.date === null ? null : dateArg(ctx, a.date);
        if (ch.date === null) Object.assign(ch, { start_min: null, end_min: null, all_day: true });
      }
      if (a.start !== undefined && ch.date !== null) {
        const start = a.start === null ? null : parseHHMM(a.start);
        if (a.start !== null && start == null) throw new ToolError("start must be HH:MM");
        ch.start_min = start;
        ch.all_day = start == null;
        if (start == null) ch.end_min = null;
        else if (a.end === undefined) {
          const span = t.start_min != null && t.end_min != null ? t.end_min - t.start_min : (t.duration_min ?? 60);
          ch.end_min = Math.min(1439, start + span);
        }
      }
      if (a.end !== undefined && ch.date !== null && a.end !== null) {
        const end = parseHHMM(a.end);
        if (end == null) throw new ToolError("end must be HH:MM");
        ch.end_min = end;
      }
      const becameDone = a.status === "done" && t.status !== "done";
      if (typeof a.status === "string") {
        ch.status = a.status;
        ch.completed_at = a.status === "done" ? (t.completed_at ?? nowIso()) : null;
      }
      if (!Object.keys(ch).length) throw new ToolError("nothing to change");
      ch.updated_at = nowIso();
      const { data, error } = await ctx.db.from("tasks").update(ch)
        .eq("id", t.id).eq("user_id", ctx.userId).select("*").single();
      if (error) throw new ToolError(error.message);
      if (becameDone) await completeEffects(ctx, data as Task);
      return { updated: view(data as Task), before: view(t) };
    },
  },
  {
    name: "delete_item",
    description:
      "Move a task/event to Trash (recoverable in Settings → Data). ALWAYS confirm with the user first, naming the item, " +
      "unless they explicitly asked to delete that exact item.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    annotations: { destructiveHint: true },
    async run(ctx, a) {
      const t = await getTask(ctx, a.id);
      const { error } = await ctx.db.from("tasks").update({ deleted_at: nowIso(), updated_at: nowIso() })
        .eq("id", t.id).eq("user_id", ctx.userId);
      if (error) throw new ToolError(error.message);
      return { deleted: view(t), how_to_undo: "call restore_item with this id" };
    },
  },
  {
    name: "restore_item",
    description: "Bring a deleted task/event back from Trash (undo of delete_item).",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    async run(ctx, a) {
      if (typeof a.id !== "string") throw new ToolError("id is required");
      const { data, error } = await ctx.db.from("tasks").update({ deleted_at: null, updated_at: nowIso() })
        .eq("id", a.id).eq("user_id", ctx.userId).select("*").maybeSingle();
      if (error || !data) throw new ToolError(error?.message ?? "not found");
      return { restored: view(data as Task) };
    },
  },
  {
    name: "log_quran",
    description:
      "Log Quran pages read into Salah → Quran (the khatm tracker). 'pages' is ADDED to that day's count " +
      "(negative to correct a mistake). A juz is ~20 pages (juz 1 is 21). If today's planned Quran reading is " +
      "now covered, it is ticked automatically. Returns updated khatm progress.",
    inputSchema: {
      type: "object",
      properties: { pages: { type: "number" }, date: DATE },
      required: ["pages"],
    },
    async run(ctx, a) {
      const pages = Math.round(num(a.pages) ?? NaN);
      if (!Number.isFinite(pages) || pages === 0) throw new ToolError("pages must be a non-zero number");
      const date = dateArg(ctx, a.date);
      const { data: existing } = await ctx.db.from("day_logs").select("quran_pages")
        .eq("user_id", ctx.userId).eq("date", date).maybeSingle();
      const next = Math.max(0, ((existing?.quran_pages as number) ?? 0) + pages);
      await upsertDayLog(ctx, date, { quran_pages: next });

      let ticked: string | null = null;
      if (pages > 0) {
        const { data: planned } = await ctx.db.from("tasks").select("*").eq("user_id", ctx.userId)
          .eq("date", date).eq("kind", "reading").contains("tags", [QURAN_TAG])
          .is("deleted_at", null).neq("status", "done").limit(1);
        const p = (planned?.[0] as Task | undefined);
        if (p && next >= pagesOf(p)) {
          await ctx.db.from("tasks").update({ status: "done", completed_at: nowIso(), updated_at: nowIso() })
            .eq("id", p.id).eq("user_id", ctx.userId);
          ticked = p.title;
        }
      }
      return { date, pages_that_day: next, ticked_planned_reading: ticked, progress: await quranProgress(ctx, date) };
    },
  },
  {
    name: "log_hifz",
    description:
      "Log Quran memorisation (Salah → Quran → Hifz). The method: a new lesson (sabaq) learned at night; each of " +
      "the last 3 lessons recited from memory every morning (33 times for last night's, 30 for the two before); " +
      "and murojaa, a daily portion of everything older. Any combination in one call: " +
      "'page_from' (+ optional 'page_to') logs pages they memorised, by Madinah mushaf page — the usual way: " +
      "\"594-595 yodladim\" → page_from 594, page_to 595; progress and the hifz goal follow. " +
      "'learned: true' logs tonight's planned lesson and ticks its calendar task (or give surah + from/to ayahs if " +
      "they learned something else); 'learned: false' undoes today's lesson; 'reps' ADDS recitations to one lesson — " +
      "'lesson' names it (a surah, a page number like '594', or 'last night'), default last night's; 'reps_all: true' marks every morning lesson fully recited; " +
      "'murojaa: true/false' ticks or unticks today's revision portion. Returns the updated hifz day.",
    inputSchema: {
      type: "object",
      properties: {
        page_from: { type: "number", description: "First mushaf page memorised (1–604)" },
        page_to: { type: "number", description: "Last mushaf page memorised; defaults to page_from" },
        learned: { type: "boolean" },
        surah: { type: "string", description: "Surah name or number, only when the lesson differs from the planned one" },
        from: { type: "number" },
        to: { type: "number" },
        reps: { type: "number", description: "Recitations to add (negative to correct)" },
        lesson: { type: "string", description: "Which morning lesson the reps are for; default last night's" },
        reps_all: { type: "boolean" },
        murojaa: { type: "boolean" },
        date: DATE,
      },
    },
    async run(ctx, a) {
      const date = dateArg(ctx, a.date);
      const h = await loadHifz(ctx, date);
      if (!h) throw new ToolError("Hifz isn't set up yet. Ask the user to open Salah → Quran → Hifz and set it up once.");
      const s = h.summary;
      const changed: string[] = [];

      const label = (r: Range) => `${lessonPages(r)} · ${lessonLabel(r)}`;
      let custom: Range | null = null;
      const name = str(a.surah);
      if (a.learned === true && name) {
        const n = findSurah(name);
        if (!n) throw new ToolError(`No surah matches "${name}"`);
        const max = surah(n).ayahs;
        const from = Math.max(1, Math.min(max, Math.round(num(a.from) ?? 1)));
        const to = Math.max(from, Math.min(max, Math.round(num(a.to) ?? max)));
        custom = { a: ayahNo(n, from), b: ayahNo(n, to) };
      }

      // Tonight's lesson is a calendar task when a plan is on: tick that.
      if (a.learned === true && !custom && s.todayTaskId) {
        await ctx.db.from("tasks").update({ status: "done", completed_at: nowIso(), updated_at: nowIso() })
          .eq("id", s.todayTaskId).eq("user_id", ctx.userId);
        if (s.tonight) changed.push(`learned ${label(s.tonight)} (calendar task ticked)`);
      } else if (a.learned === false && s.todayTaskId && s.tonightDone) {
        await ctx.db.from("tasks").update({ status: "todo", completed_at: null, updated_at: nowIso() })
          .eq("id", s.todayTaskId).eq("user_id", ctx.userId);
        changed.push("unticked today's lesson");
      }

      const pf = num(a.page_from);
      const pt = num(a.page_to) ?? pf;
      if (pf != null && (pf < 1 || pf > 604 || pt! < 1 || pt! > 604)) throw new ToolError("Mushaf pages run from 1 to 604.");

      await writeHifzDay(ctx, date, (d) => {
        const next: HifzDay = { ...d, reps: { ...(d.reps ?? {}) }, logs: [...(d.logs ?? [])] };
        if (pf != null) {
          const r = pagesRange(pf, pt!);
          next.logs!.push({ ...r, at: nowIso() });
          changed.push(`logged ${label(r)}`);
        }
        if (a.learned === true && (custom || !s.todayTaskId)) {
          const lesson = custom ?? s.tonight;
          if (!lesson) throw new ToolError("Nothing left to learn: the whole Quran is memorised.");
          next.logs!.push({ a: lesson.a, b: lesson.b, at: nowIso() });
          changed.push(`learned ${label(lesson)}`);
        } else if (a.learned === false && (d.lesson || d.logs?.length)) {
          next.lesson = undefined;
          next.logs = next.logs!.slice(0, -1);
          changed.push("removed today's last logged lesson");
        }
        if (a.reps_all === true) {
          for (const x of s.sabqi) next.reps![x.date] = x.target;
          changed.push("all morning lessons recited");
        } else if (num(a.reps)) {
          const want = str(a.lesson);
          const lastNight = !want || /last ?night|kecha|вчера/i.test(want);
          const asNum = want ? Number(want.replace(/^p\.?\s*/i, "")) : NaN;
          const target = lastNight
            ? s.sabqi[0]
            : Number.isInteger(asNum) && asNum > 114
              ? s.sabqi.find((x) => pageOf(x.a) <= asNum && asNum <= pageOf(x.b))
              : (() => {
                  const n = findSurah(want!);
                  return n == null ? undefined : s.sabqi.find((x) => ayahOf(x.a).s <= n && n <= ayahOf(x.b).s);
                })();
          if (!target) throw new ToolError(s.sabqi.length ? `No morning lesson matches "${a.lesson}". Due: ${s.sabqi.map(label).join("; ")}` : "No lessons are due for recitation yet.");
          next.reps![target.date] = Math.max(0, (next.reps![target.date] ?? 0) + Math.round(num(a.reps)!));
          changed.push(`${label(target)}: ${next.reps![target.date]}/${target.target}`);
        }
        if (a.murojaa === true && s.murojaa) {
          next.murojaa = { i: s.murojaa.index, n: s.murojaa.count };
          changed.push("murojaa done");
        } else if (a.murojaa === false) {
          next.murojaa = undefined;
          changed.push("murojaa unticked");
        }
        return next;
      });

      const after = await loadHifz(ctx, date);
      if (after) await syncHifzGoal(ctx, after);
      return { date, changed, hifz: after ? hifzView(after) : null };
    },
  },
  {
    name: "log_prayer",
    description: "Mark a salah for a day. status: prayed, jamaah (in congregation), late, qadha (made up), missed, none (clear).",
    inputSchema: {
      type: "object",
      properties: {
        prayer: { type: "string", enum: PRAYER_NAMES },
        status: { type: "string", enum: ["prayed", "jamaah", "late", "qadha", "missed", "none"] },
        date: DATE,
      },
      required: ["prayer", "status"],
    },
    async run(ctx, a) {
      const name = a.prayer as PrayerName;
      const status = a.status as PrayerStatus;
      if (!PRAYER_NAMES.includes(name)) throw new ToolError("unknown prayer");
      const date = dateArg(ctx, a.date);
      const { data: existing } = await ctx.db.from("prayers").select("id, status")
        .eq("user_id", ctx.userId).eq("date", date).eq("name", name).maybeSingle();
      const { error } = existing
        ? await ctx.db.from("prayers").update({ status, logged_at: nowIso() }).eq("id", existing.id).eq("user_id", ctx.userId)
        : await ctx.db.from("prayers").insert({ user_id: ctx.userId, date, name, status });
      if (error) throw new ToolError(error.message);
      return { date, prayer: name, status, before: existing?.status ?? "none" };
    },
  },
  {
    name: "log_habit",
    description:
      "Tick a habit for a day. 'habit' is its name or id (see get_today). count sets that day's count; omit to " +
      "mark it fully done (its target). count 0 clears it.",
    inputSchema: {
      type: "object",
      properties: { habit: { type: "string" }, count: { type: "number" }, date: DATE },
      required: ["habit"],
    },
    async run(ctx, a) {
      const h = await findByName<{ id: string; name: string; target_count: number }>(
        ctx, "habits", "name", a.habit, ", target_count",
      );
      const date = dateArg(ctx, a.date);
      const count = Math.max(0, Math.round(num(a.count) ?? h.target_count ?? 1));
      await setHabitCount(ctx, h.id, date, count);
      return { habit: h.name, date, count, target: h.target_count };
    },
  },
  {
    name: "log_day",
    description:
      "Record day-level stats: water (glasses), sleep_hours, mood 1-5, energy 1-5, steps, and text fields note, " +
      "highlight, gratitude. Only the fields passed change.",
    inputSchema: {
      type: "object",
      properties: {
        date: DATE,
        water: { type: "number" }, sleep_hours: { type: "number" },
        mood: { type: "number" }, energy: { type: "number" }, steps: { type: "number" },
        note: { type: "string" }, highlight: { type: "string" }, gratitude: { type: "string" },
      },
    },
    async run(ctx, a) {
      const date = dateArg(ctx, a.date);
      const ch: Record<string, unknown> = {};
      for (const k of ["water", "sleep_hours", "steps"]) if (num(a[k]) !== undefined) ch[k] = num(a[k]);
      for (const k of ["mood", "energy"]) if (num(a[k]) !== undefined) ch[k] = Math.max(1, Math.min(5, Math.round(num(a[k])!)));
      for (const k of ["note", "highlight", "gratitude"]) if (str(a[k])) ch[k] = str(a[k]);
      if (!Object.keys(ch).length) throw new ToolError("nothing to log");
      const row = await upsertDayLog(ctx, date, ch);
      return { date, saved: ch, day_log: row };
    },
  },
  {
    name: "log_lesson",
    description:
      "Put something the user learned on the Revision page's ladder, e.g. 'I learned moles today'. title is " +
      "what was learned, subject its folder (Chemistry, Fiqh, Arabic...). plan: 'zarnuji' (default: " +
      "az-Zarnuji's 5-4-3-2-1 repetitions over five days, then spaced gaps), 'curve' (forgetting curve: " +
      "day 1, 3, 7, 2 weeks, 1/2/4 months) or 'hifz' (sabaq/sabqi/manzil: daily for a week, weekly, then " +
      "manzil). The first revision is the next day.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        subject: { type: "string" },
        date: { ...DATE, description: "The day it was learned, yyyy-MM-dd. Omit for today." },
        plan: { type: "string", enum: PLAN_IDS },
        notes: { type: "string" },
      },
      required: ["title"],
    },
    async run(ctx, a) {
      const title = str(a.title);
      if (!title) throw new ToolError("what was learned? pass a title");
      const learned = dateArg(ctx, a.date);
      const plan: LessonPlan = PLAN_IDS.includes(a.plan as LessonPlan) ? (a.plan as LessonPlan) : "zarnuji";
      const row = {
        user_id: ctx.userId, title, subject: str(a.subject) ?? null, notes: str(a.notes) ?? null,
        learned_on: learned, plan, rung: 0, due_on: firstDue(learned, plan), reviews: [],
      };
      const { data, error } = await ctx.db.from("lessons").insert(row).select("id").single();
      if (error) throw new ToolError(error.message);
      return { id: data.id, title, subject: row.subject, plan, learned_on: learned, first_revision: row.due_on };
    },
  },
  {
    name: "revise_lesson",
    description:
      "Record that the user revised a lesson today and how it went: 'solid' (move up the ladder), 'shaky' " +
      "(repeat this step sooner) or 'forgot' (start the ladder again). 'lesson' is its title or id; " +
      "get_today lists what is due under revision_due. Returns the next revision date.",
    inputSchema: {
      type: "object",
      properties: {
        lesson: { type: "string" },
        recall: { type: "string", enum: ["solid", "shaky", "forgot"] },
      },
      required: ["lesson", "recall"],
    },
    async run(ctx, a) {
      const recall = a.recall as Recall;
      if (!["solid", "shaky", "forgot"].includes(recall)) throw new ToolError("recall must be solid, shaky or forgot");
      const l = await findByName<LadderLesson & { id: string; title: string }>(
        ctx, "lessons", "title", a.lesson, ", plan, rung, due_on, learned_on, reviews",
      );
      const before = { rung: l.rung, due_on: l.due_on, reviews: l.reviews ?? [] };
      const next = applyReview({ ...l, reviews: before.reviews }, today(ctx), recall);
      const { error } = await ctx.db.from("lessons").update({ ...next, updated_at: nowIso() })
        .eq("id", l.id).eq("user_id", ctx.userId);
      if (error) throw new ToolError(error.message);
      return { lesson: l.title, recall, step_now: currentStep({ ...l, ...next }).label, next_revision: next.due_on };
    },
  },
  {
    name: "log_mistake",
    description:
      "Put a mistake in the user's Error log, e.g. 'I keep mixing up isomers' or 'xato qildim'. title is what " +
      "went wrong in a line, subject its folder (Chemistry, Work...), kind one of 'unknown' (didn't know it, " +
      "the default), 'careless', 'misread', 'forgot', 'method' (wrong method) or 'rushed'. source is where it " +
      "happened (a past paper question...), fix the right way or what to do next time. If the same mistake is " +
      "already in the log, pass again: true with its title to count it once more instead of adding a copy.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string" },
        subject: { type: "string" },
        kind: { type: "string", enum: KIND_IDS },
        source: { type: "string" },
        fix: { type: "string" },
        date: { ...DATE, description: "The day it happened, yyyy-MM-dd. Omit for today." },
        again: { type: "boolean", description: "An existing mistake made once more; title names it." },
      },
      required: ["title"],
    },
    async run(ctx, a) {
      const title = str(a.title);
      if (!title) throw new ToolError("what went wrong? pass a title");
      const on = dateArg(ctx, a.date);
      if (a.again === true) {
        const m = await findByName<{ id: string; title: string; times: number }>(ctx, "mistakes", "title", title, ", times");
        const next = madeAgain(m, on);
        const { error } = await ctx.db.from("mistakes").update({ ...next, updated_at: nowIso() })
          .eq("id", m.id).eq("user_id", ctx.userId);
        if (error) throw new ToolError(error.message);
        return { id: m.id, title: m.title, times: next.times, status: "back on To redo" };
      }
      const kind: MistakeKind = KIND_IDS.includes(a.kind as MistakeKind) ? (a.kind as MistakeKind) : "unknown";
      const row = {
        user_id: ctx.userId, title, subject: str(a.subject) ?? null, kind, source: str(a.source) ?? null,
        fix: str(a.fix) ?? null, happened_on: on, times: 1, fixed_on: null,
      };
      const { data, error } = await ctx.db.from("mistakes").insert(row).select("id").single();
      if (error) throw new ToolError(error.message);
      return { id: data.id, title, subject: row.subject, kind, happened_on: on };
    },
  },
  {
    name: "fix_mistake",
    description:
      "Mark a mistake in the Error log as fixed: the user redid it without help. 'mistake' is its title or id.",
    inputSchema: {
      type: "object",
      properties: { mistake: { type: "string" } },
      required: ["mistake"],
    },
    async run(ctx, a) {
      const m = await findByName<{ id: string; title: string }>(ctx, "mistakes", "title", a.mistake);
      const on = today(ctx);
      const { error } = await ctx.db.from("mistakes").update({ fixed_on: on, updated_at: nowIso() })
        .eq("id", m.id).eq("user_id", ctx.userId);
      if (error) throw new ToolError(error.message);
      return { mistake: m.title, fixed_on: on };
    },
  },
  {
    name: "update_book",
    description:
      "Move a book's bookmark on the Consumption shelf. Pass pages_read (added) or current_page (absolute), " +
      "and/or status. 'book' is its title or id.",
    inputSchema: {
      type: "object",
      properties: {
        book: { type: "string" },
        pages_read: { type: "number" },
        current_page: { type: "number" },
        status: { type: "string", enum: ["planned", "reading", "finished", "paused", "dropped"] },
      },
      required: ["book"],
    },
    async run(ctx, a) {
      const b = await findByName<{ id: string; title: string; current_page: number; total_pages: number; status: string }>(
        ctx, "books", "title", a.book, ", current_page, total_pages, status",
      );
      const ch: Record<string, unknown> = {};
      let page = b.current_page;
      if (num(a.current_page) !== undefined) page = Math.round(num(a.current_page)!);
      else if (num(a.pages_read) !== undefined) page = b.current_page + Math.round(num(a.pages_read)!);
      if (page !== b.current_page) {
        page = Math.max(0, b.total_pages ? Math.min(page, b.total_pages) : page);
        ch.current_page = page;
        if (b.total_pages && page >= b.total_pages) ch.status = "finished";
        else if (b.status === "planned") ch.status = "reading";
      }
      if (typeof a.status === "string") ch.status = a.status;
      if (!Object.keys(ch).length) throw new ToolError("nothing to change");
      const { error } = await ctx.db.from("books").update({ ...ch, updated_at: nowIso() })
        .eq("id", b.id).eq("user_id", ctx.userId);
      if (error) throw new ToolError(error.message);
      return { book: b.title, before: { current_page: b.current_page, status: b.status }, now: { ...b, ...ch } };
    },
  },
];

export const INSTRUCTIONS = `This connector is Qalamchi, the user's personal planner (calendar, tasks, salah, Quran khatm tracker and hifz, habits, books, revision of what they learn, an error log of mistakes).
The user talks in a mix of Uzbek, Russian and English, often by voice, so expect transcription slips and loose phrasing. Work out what they mean.

How to behave:
- Call get_today first in a conversation: it gives the real local date/time and timezone. Resolve "bugun/сегодня/today", "ertaga/завтра/tomorrow", weekdays and times from it. Never guess the date.
- Simple additions and logs (add an event/task, tick something done, log Quran pages, a prayer, a habit, water/sleep, a book's pages): just do it, then confirm in ONE short line exactly what changed, with the date and time, e.g. "Added: Stanford meeting — Thu 18 Dec, 15:00–16:00". Offer to undo only in that same line if anything was a guess.
- Ask first only when it would be risky or a real guess: deleting, moving or changing several items at once, or when two items could match. Use search_items to find existing items instead of creating duplicates.
- Meetings/appointments with no time given: ask "what time?" once; if the user doesn't care, add it all-day.
- One message often carries several things ("read 5 pages of Quran, prayed asr, gym done, tomorrow 3pm Stanford call"): do all of them, then summarize in a short list.
- "Undo" means reverse your last change: update_item back to "before", restore_item after a delete, log_quran with negative pages, log_prayer with the previous status.
- "I learned X today" / "bugun X ni o'rgandim": log_lesson. "I revised X" / "takrorladim": revise_lesson; if they don't say how it went, use solid.
- Hifz (memorising): "594–595 betlarni yodladim / memorised pages 594 to 595" → log_hifz page_from 594, page_to 595. "yodladim / I memorised tonight's lesson" with no pages → log_hifz learned: true. "33 marta takrorladim / recited it 33 times" → log_hifz reps (lesson = which one, default last night's). "murojaa qildim / did my revision" → log_hifz murojaa: true. get_today's hifz block says what is due.
- "I made a mistake / xato qildim / ошибся" on something: log_mistake (again: true if it is already in the log). "I can do it now" on a logged one: fix_mistake.
- Reply in the language the user wrote in.`;

export async function callTool(ctx: UserCtx, name: string, args: Args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { isError: true, text: `Unknown tool ${name}` };
  try {
    const out = await tool.run(ctx, args ?? {});
    return { isError: false, text: JSON.stringify(out, null, 1) };
  } catch (e) {
    const msg = e instanceof ToolError ? e.message : `Something went wrong: ${(e as Error).message}`;
    return { isError: true, text: msg };
  }
}

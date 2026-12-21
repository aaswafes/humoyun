import type { SupabaseClient } from "@supabase/supabase-js";
import type { DayLog, Habit, Prayer, Task } from "@/lib/types";
import { habitScheduledOn } from "@/lib/habits";
import { KHATM_PAGES, juzOfPage } from "@/components/salah/quran";

// =========================================================
// Server-side reading of one person's day.
//
// Shared by the Claude connector (`/api/mcp/[token]`) and the Telegram
// briefs (`/api/telegram/brief`). Both run with the service-role client, so
// EVERY query here filters by user_id itself — RLS is not standing behind
// them (see `@/lib/supabase/admin`).
// =========================================================

export interface UserCtx {
  db: SupabaseClient;
  userId: string;
  tz: string;
  hour12: boolean;
  weekStart: number;
  prefs: Record<string, unknown>;
}

export async function loadUser(db: SupabaseClient, userId: string): Promise<UserCtx> {
  const { data } = await db
    .from("profiles")
    .select("timezone, week_start, prefs")
    .eq("id", userId)
    .maybeSingle();
  const prefs = (data?.prefs as Record<string, unknown> | null) ?? {};
  return {
    db,
    userId,
    tz: (data?.timezone as string) || "Asia/Tashkent",
    hour12: prefs.hour12 === true,
    weekStart: typeof data?.week_start === "number" ? data.week_start : 1,
    prefs,
  };
}

/** Local wall-clock date, minute-of-day and weekday in an IANA zone. */
export function localNow(timeZone: string, at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "long",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hour = Number(get("hour")) % 24;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    hour,
    minutes: hour * 60 + Number(get("minute")),
    weekday: get("weekday"),
  };
}

export function hhmm(min: number | null | undefined): string {
  if (min == null) return "";
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** "14:30" / "9:05" / "2:30pm" -> minutes from midnight, or null. */
export function parseHHMM(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*$/i.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** Kinds that count towards "done today" in the evening recap. */
export const SCORED_KINDS = new Set(["task", "reading", "watching", "milestone", "habit"]);

export const PRAYED = new Set(["prayed", "jamaah", "late", "qadha"]);

export interface DaySnapshot {
  date: string;
  items: Task[];
  prayers: Prayer[];
  habits: { habit: Habit; count: number }[];
  dayLog: DayLog | null;
  overdue: Task[];
}

// The one scheduling rule (@/lib/habits). A "times a week" habit stays listed
// every day here: the brief has no logs to settle the week's quota with.
function habitDue(h: Habit, date: string): boolean {
  if (h.cadence === "custom") return true;
  return habitScheduledOn({ ...h, weekdays: h.weekdays ?? [], archived: false }, date);
}

export async function daySnapshot(ctx: UserCtx, date: string): Promise<DaySnapshot> {
  const { db, userId } = ctx;
  const [items, prayers, habits, logs, dayLog, overdue] = await Promise.all([
    db.from("tasks").select("*").eq("user_id", userId).eq("date", date)
      .is("deleted_at", null).is("parent_id", null).neq("status", "dropped")
      .order("start_min", { ascending: true, nullsFirst: false }).order("order_index"),
    db.from("prayers").select("*").eq("user_id", userId).eq("date", date),
    db.from("habits").select("*").eq("user_id", userId).eq("archived", false)
      .is("deleted_at", null).order("order_index"),
    db.from("habit_logs").select("habit_id, count").eq("user_id", userId).eq("date", date),
    db.from("day_logs").select("*").eq("user_id", userId).eq("date", date).maybeSingle(),
    db.from("tasks").select("*").eq("user_id", userId).lt("date", date)
      .gte("date", shiftDate(date, -14)).is("deleted_at", null).is("parent_id", null)
      .in("status", ["todo", "doing"]).neq("kind", "event").neq("kind", "prayer")
      .order("date").limit(20),
  ]);
  const counts = new Map((logs.data ?? []).map((l) => [l.habit_id as string, l.count as number]));
  return {
    date,
    items: (items.data ?? []) as Task[],
    prayers: (prayers.data ?? []) as Prayer[],
    habits: ((habits.data ?? []) as Habit[])
      .filter((h) => habitDue(h, date))
      .map((habit) => ({ habit, count: counts.get(habit.id) ?? 0 })),
    dayLog: (dayLog.data as DayLog | null) ?? null,
    overdue: (overdue.data ?? []) as Task[],
  };
}

export async function quranProgress(ctx: UserCtx, date: string) {
  const { data } = await ctx.db.from("day_logs").select("date, quran_pages")
    .eq("user_id", ctx.userId).gt("quran_pages", 0);
  const rows = (data ?? []) as { date: string; quran_pages: number }[];
  const total = rows.reduce((s, r) => s + (r.quran_pages || 0), 0);
  const into = total % KHATM_PAGES;
  return {
    pages_today: rows.find((r) => r.date === date)?.quran_pages ?? 0,
    total_pages_logged: total,
    khatms_completed: Math.floor(total / KHATM_PAGES),
    pages_into_current_khatm: into,
    current_juz: into > 0 ? juzOfPage(into) : 0,
    khatm_percent: Math.round((into / KHATM_PAGES) * 1000) / 10,
  };
}

/** Plain yyyy-MM-dd arithmetic, timezone-free. */
export function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

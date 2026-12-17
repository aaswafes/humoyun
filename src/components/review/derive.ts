// =========================================================
// Evidence. The recap says how much; this module says what of.
//
// Everything here is pure and takes the same `days` list the metrics take, so
// the weekly, monthly and yearly review all read from one implementation.
// =========================================================

import { startOfWeek } from "@/lib/date";
import {
  habitScheduledOn, isHabitComplete, weeklyTarget, type HabitCounts,
} from "@/lib/habits";
import { PRAYER_NAMES } from "@/lib/types";
import type {
  Goal, Habit, HabitLog, Prayer, PrayerName, PrayerStatus, Task, Tint,
} from "@/lib/types";
import { COMPLETED_PRAYER, tasksIn } from "./metrics";
import {
  buildReadingHistory, type BookReading, type ReadingSource,
} from "@/components/books/reading-history";

// ---------------------------------------------------------
// Goals advanced
// ---------------------------------------------------------
export interface GoalEvidence {
  goal: Goal;
  closed: number;
  /** Titles of the tasks that moved it, newest first, capped for display. */
  titles: string[];
  progress: number | null;
}

export function goalEvidence(days: string[], tasks: Task[], goals: Goal[]): GoalEvidence[] {
  const inRange = new Set(days);
  const byGoal = new Map<string, Task[]>();

  for (const t of tasks) {
    if (!t.goal_id || t.status !== "done" || !t.date || !inRange.has(t.date)) continue;
    const list = byGoal.get(t.goal_id);
    if (list) list.push(t); else byGoal.set(t.goal_id, [t]);
  }

  const out: GoalEvidence[] = [];
  for (const [goalId, list] of byGoal) {
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) continue;
    list.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
    out.push({
      goal,
      closed: list.length,
      titles: list.slice(0, 4).map((t) => t.title || "Untitled"),
      progress: goal.target ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : null,
    });
  }
  return out.sort((a, b) => b.closed - a.closed);
}

/** Active goals that got nothing at all — the quiet half of the story. */
export function goalsUntouched(days: string[], tasks: Task[], goals: Goal[]): Goal[] {
  const moved = new Set(goalEvidence(days, tasks, goals).map((g) => g.goal.id));
  return goals.filter((g) => g.status === "active" && !moved.has(g.id));
}

// ---------------------------------------------------------
// Books progressed
// ---------------------------------------------------------
/**
 * A book's week. Re-exported from the shelf's own reading model rather than
 * recounted here — the review used to total ticked blocks by hand, which is
 * exactly how it came to report nought pages for a week that finished two books.
 */
export type BookEvidence = BookReading;

export function bookEvidence(days: string[], src: ReadingSource): BookEvidence[] {
  return buildReadingHistory(days, src).books;
}

// ---------------------------------------------------------
// Habits, day by day
// ---------------------------------------------------------
export type HabitCellState = "hit" | "missed" | "partial" | "off";

export interface HabitRow {
  habit: Habit;
  cells: { date: string; state: HabitCellState; count: number }[];
  hit: number;
  due: number;
}

export function habitRows(
  days: string[], habits: Habit[], logs: HabitLog[], weekStartDay = 1,
): HabitRow[] {
  if (!days.length) return [];
  const inRange = new Set(days);

  return habits
    .filter((h) => !h.archived)
    .map((habit) => {
      const counts: HabitCounts = new Map(
        logs.filter((l) => l.habit_id === habit.id && inRange.has(l.date)).map((l) => [l.date, l.count]),
      );

      // For a quota habit the week decides which days were owed, so the row is
      // built week by week: the earliest unlogged days carry the remaining debt.
      const owed = new Set<string>();
      if (habit.cadence === "custom") {
        const weeks = new Map<string, string[]>();
        for (const day of days) {
          const key = startOfWeek(day, weekStartDay);
          const list = weeks.get(key);
          if (list) list.push(day); else weeks.set(key, [day]);
        }
        for (const slice of weeks.values()) {
          const target = Math.min(weeklyTarget(habit), slice.length);
          const doneDays = slice.filter((d) => isHabitComplete(habit, counts.get(d)));
          // Only the quota counts as owed — a fifth run of a 4x habit is a
          // bonus, not a sixth obligation, and the tally must agree with the
          // recap's number down to the digit.
          doneDays.slice(0, target).forEach((d) => owed.add(d));
          let debt = target - Math.min(target, doneDays.length);
          for (const d of slice) {
            if (debt <= 0) break;
            if (owed.has(d) || isHabitComplete(habit, counts.get(d))) continue;
            owed.add(d);
            debt--;
          }
        }
      }

      let hit = 0;
      let due = 0;
      const cells = days.map((date) => {
        const count = counts.get(date) ?? 0;
        const scheduled = habit.cadence === "custom"
          ? owed.has(date)
          : habitScheduledOn(habit, date, counts, weekStartDay);
        const complete = isHabitComplete(habit, count);
        if (scheduled) {
          due += 1;
          if (complete) hit += 1;
        }
        const state: HabitCellState = complete ? "hit"
          : count > 0 ? "partial"
            : scheduled ? "missed" : "off";
        return { date, state, count };
      });

      return { habit, cells, hit, due };
    })
    .filter((row) => row.due > 0 || row.hit > 0)
    .sort((a, b) => (b.due ? b.hit / b.due : 0) - (a.due ? a.hit / a.due : 0));
}

// ---------------------------------------------------------
// Salah, day by day
// ---------------------------------------------------------
export interface SalahDay {
  date: string;
  statuses: Record<PrayerName, PrayerStatus>;
  done: number;
}

export function salahDays(days: string[], prayers: Prayer[]): SalahDay[] {
  const byDate = new Map<string, Partial<Record<PrayerName, PrayerStatus>>>();
  const inRange = new Set(days);
  for (const p of prayers) {
    if (!inRange.has(p.date)) continue;
    const day = byDate.get(p.date) ?? {};
    day[p.name] = p.status;
    byDate.set(p.date, day);
  }

  return days.map((date) => {
    const raw = byDate.get(date) ?? {};
    const statuses = Object.fromEntries(
      PRAYER_NAMES.map((n) => [n, raw[n] ?? "none"]),
    ) as Record<PrayerName, PrayerStatus>;
    return {
      date,
      statuses,
      done: PRAYER_NAMES.filter((n) => COMPLETED_PRAYER.has(statuses[n])).length,
    };
  });
}

export function salahByPrayer(rows: SalahDay[]): { name: PrayerName; done: number; jamaah: number }[] {
  return PRAYER_NAMES.map((name) => ({
    name,
    done: rows.filter((r) => COMPLETED_PRAYER.has(r.statuses[name])).length,
    jamaah: rows.filter((r) => r.statuses[name] === "jamaah").length,
  }));
}

// ---------------------------------------------------------
// Where the time went
// ---------------------------------------------------------
export interface TimeSlice {
  key: string;
  label: string;
  minutes: number;
  share: number;
  tint: Tint | null;
}

export interface TimeSinks {
  total: number;
  slices: TimeSlice[];
}

/** Planned minutes: an explicit duration, else the length of the booked slot. */
export function plannedMinutes(t: Task): number {
  if (t.duration_min != null) return Math.max(0, t.duration_min);
  if (t.start_min != null && t.end_min != null && t.end_min > t.start_min) return t.end_min - t.start_min;
  return 0;
}

/** The biggest consumers of the period, by the time the calendar booked for them. */
export function timeSinks(days: string[], tasks: Task[]): TimeSinks {
  const inRange = new Set(days);
  const totals = new Map<string, { label: string; minutes: number; tint: Tint | null }>();
  let total = 0;

  for (const t of tasksIn(tasks, inRange)) {
    const minutes = plannedMinutes(t);
    if (!minutes) continue;
    total += minutes;
    totals.set(`task:${t.id}`, { label: t.title || "Untitled", minutes, tint: t.color });
  }

  const slices = [...totals.entries()]
    .map(([key, v]) => ({
      key,
      label: v.label,
      minutes: Math.round(v.minutes),
      share: total > 0 ? v.minutes / total : 0,
      tint: v.tint,
    }))
    .filter((s) => s.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);

  return { total: Math.round(total), slices };
}

// ---------------------------------------------------------
// The day-by-day spine of "what actually happened"
// ---------------------------------------------------------
export interface DayEntry {
  date: string;
  done: Task[];
  open: Task[];
}

export function dayEntries(days: string[], tasks: Task[]): DayEntry[] {
  const inRange = new Set(days);
  const scoped = tasksIn(tasks, inRange);

  const byDay = new Map<string, { done: Task[]; open: Task[] }>();
  for (const t of scoped) {
    const bucket = byDay.get(t.date as string) ?? { done: [], open: [] };
    (t.status === "done" ? bucket.done : bucket.open).push(t);
    byDay.set(t.date as string, bucket);
  }

  const order = (a: Task, b: Task) =>
    (a.start_min ?? 1e4) - (b.start_min ?? 1e4) || a.order_index - b.order_index;

  return days.map((date) => {
    const bucket = byDay.get(date) ?? { done: [], open: [] };
    return {
      date,
      done: [...bucket.done].sort(order),
      open: [...bucket.open].sort(order),
    };
  });
}

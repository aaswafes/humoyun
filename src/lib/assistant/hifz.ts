import {
  HIFZ_TAG, isHifzTask, lessonLabel, lessonPages, minutesFor, readDay, readPrefs, summarize, withDay,
  type DayEntry, type HifzDay, type HifzPrefs, type HifzSummary, type HifzTaskLike,
} from "@/components/salah/hifz";
import type { UserCtx } from "./day";

// =========================================================
// Hifz on the server: the Claude connector and the Telegram briefs read the
// same `profile.prefs.hifz`, `day_logs.data.hifz` and `hifz` tasks the app
// does, and work the day out with the same `summarize`, so all three agree.
// =========================================================

export interface HifzLoaded {
  prefs: HifzPrefs;
  days: DayEntry[];
  tasks: HifzTaskLike[];
  summary: HifzSummary;
}

/** Null when hifz has not been set up. */
export async function loadHifz(ctx: UserCtx, date: string): Promise<HifzLoaded | null> {
  const prefs = readPrefs(ctx.prefs.hifz, date);
  if (!prefs.on) return null;
  const [logs, tasks] = await Promise.all([
    ctx.db.from("day_logs").select("date, data").eq("user_id", ctx.userId).not("data->hifz", "is", null),
    ctx.db.from("tasks")
      .select("id, date, status, tags, episode_from, episode_to, completed_at, updated_at, deleted_at")
      .eq("user_id", ctx.userId).contains("tags", [HIFZ_TAG]).is("deleted_at", null),
  ]);
  const days: DayEntry[] = (logs.data ?? [])
    .map((r) => ({ date: r.date as string, day: readDay(r.data) }))
    .filter((d) => Object.keys(d.day).length > 0);
  const hifzTasks = ((tasks.data ?? []) as HifzTaskLike[]).filter(isHifzTask);
  return { prefs, days, tasks: hifzTasks, summary: summarize(prefs, days, hifzTasks, date) };
}

/** Rewrites one day's hifz block, leaving the rest of `data` alone. */
export async function writeHifzDay(ctx: UserCtx, date: string, change: (d: HifzDay) => HifzDay): Promise<HifzDay> {
  const { data: row } = await ctx.db.from("day_logs").select("id, data")
    .eq("user_id", ctx.userId).eq("date", date).maybeSingle();
  const next = change(readDay(row?.data));
  const data = withDay((row?.data as Record<string, unknown> | null) ?? {}, next);
  const now = new Date().toISOString();
  const { error } = row
    ? await ctx.db.from("day_logs").update({ data, updated_at: now }).eq("id", row.id).eq("user_id", ctx.userId)
    : await ctx.db.from("day_logs").insert({ user_id: ctx.userId, date, data });
  if (error) throw new Error(error.message);
  return next;
}

/**
 * Keeps the hifz goal's target/current (pages) in step with what is logged,
 * the same way the app does when it is open.
 */
export async function syncHifzGoal(ctx: UserCtx, h: HifzLoaded): Promise<void> {
  const g = h.summary.goalPages;
  if (!h.prefs.goalId || !g) return;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const done = r1(g.done);
  const total = r1(g.total);
  const changes: Record<string, unknown> = { current: done, target: total, unit: "pages", updated_at: new Date().toISOString() };
  if (done >= total) changes.status = "done";
  await ctx.db.from("goals").update(changes).eq("id", h.prefs.goalId).eq("user_id", ctx.userId).eq("status", "active");
}

/** The shape get_today and log_hifz hand to Claude. */
export function hifzView(h: HifzLoaded) {
  const s = h.summary;
  return {
    pages_memorised: Math.round(s.pages * 10) / 10,
    goal_pages: s.goalPages && {
      done: Math.round(s.goalPages.done * 10) / 10,
      total: Math.round(s.goalPages.total * 10) / 10,
    },
    logged_today: s.logsToday.map((l) => `${lessonPages(l)} · ${lessonLabel(l)}`),
    juz_complete: s.juz.filter((j) => j.fill >= 0.999).length,
    tonight_new_lesson: s.tonight && {
      pages: lessonPages(s.tonight),
      ayahs: lessonLabel(s.tonight),
      learned: s.tonightDone,
      calendar_task_id: s.todayTaskId,
      rest_day: s.isRestDay && !s.tonightDone && !s.todayTaskId,
    },
    morning_recitation: s.sabqi.map((x) => ({
      pages: lessonPages(x), ayahs: lessonLabel(x), learned_on: x.date, recited: x.done, target: x.target,
    })),
    murojaa: s.murojaa && {
      portion: `${lessonPages(s.murojaa.portion)} · ${lessonLabel(s.murojaa.portion)}`,
      pages: Math.round(s.murojaa.portion.pages * 10) / 10,
      minutes: minutesFor(s.murojaa.portion.pages),
      done: s.murojaa.done,
    },
    plan_ends: s.planEnd,
    lessons_behind: s.overdue.length,
    streak_days: s.consistency.streak,
    missed_days: s.consistency.missed.length,
    sadaqa_owed_som: h.prefs.pledge > 0 ? s.consistency.owed : undefined,
  };
}

/**
 * Lines for a prayer's Telegram message: the morning work at Fajr; at Isha,
 * tonight's lesson — unless it is a calendar task, which the Isha list
 * already shows.
 */
export function hifzBriefLines(h: HifzLoaded, prayer: "fajr" | "isha", esc: (s: string) => string): string[] {
  const s = h.summary;
  const lines: string[] = [];
  if (prayer === "fajr") {
    const due = s.sabqi.filter((x) => x.done < x.target);
    if (due.length) {
      lines.push("<b>Hifz: recite from memory</b>");
      for (const x of due) lines.push(`▫️ ${esc(lessonPages(x))} · ${esc(lessonLabel(x))} ×${x.target - x.done}`);
    }
    if (s.murojaa && !s.murojaa.done) {
      lines.push(`🔁 Murojaa: ${esc(lessonLabel(s.murojaa.portion))} (~${minutesFor(s.murojaa.portion.pages)} min)`);
    }
  } else if (s.tonight && !s.tonightDone && !s.todayTaskId) {
    if (s.isRestDay) {
      lines.push("<b>Hifz</b>: rest day, no new lesson tonight.");
    } else {
      lines.push(`<b>Tonight's lesson</b>: ${esc(lessonPages(s.tonight))} · ${esc(lessonLabel(s.tonight))}`);
      lines.push("<i>Learn it last thing before sleep. No phone after.</i>");
    }
  }
  return lines;
}

"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import type { DayLog, Goal, Horizon } from "@/lib/types";
import {
  HIFZ_TAG, buildPlan, isHifzTask, readDay, readPrefs, summarize, taskTitle, withDay,
  type DayEntry, type GoalOption, type HifzDay, type HifzPrefs, type PlanDay, type Range,
} from "./hifz";
import { pageOf } from "./surahs";

// =========================================================
// The one door hifz reads and writes through.
//
// Settings follow the account in `profile.prefs.hifz`; each day's record
// sits in `day_logs.data.hifz` beside salah, zikr and tahajjud, merged so it
// never drops them. The daily lessons are calendar tasks tagged `hifz`
// (reading blocks after Isha, linked to a goal), and ticking one is the same
// as "Learned it" here. Rows are re-read at write time rather than closed
// over: another surface or the Claude connector may have written meanwhile.
// =========================================================

function writeDay(date: string, change: (day: HifzDay) => HifzDay) {
  const state = useStore.getState();
  const row = state.dayLogs.find((d) => d.date === date) as DayLog | undefined;
  const next = change(readDay(row?.data));
  state.setDayLog(date, { data: withDay(row?.data as Record<string, unknown> | undefined, next) });
}

function horizonFor(days: number): Horizon {
  if (days <= 10) return "week";
  if (days <= 45) return "month";
  if (days <= 120) return "quarter";
  if (days <= 400) return "year";
  return "life";
}

/** How many daily tasks go on the calendar at once; the rest follow on re-plan. */
export const PLAN_HORIZON = 120;

export function useHifz(today: string) {
  const profile = useStore((s) => s.profile);
  const updateProfile = useStore((s) => s.updateProfile);
  const dayLogs = useStore((s) => s.dayLogs);
  const tasks = useStore((s) => s.tasks);
  const goals = useStore((s) => s.goals);

  const prefs = React.useMemo(
    () => readPrefs((profile?.prefs as Record<string, unknown> | undefined)?.hifz, today),
    [profile?.prefs, today],
  );

  const setPrefs = React.useCallback(
    (changes: Partial<HifzPrefs>) => {
      const root = (useStore.getState().profile?.prefs ?? {}) as Record<string, unknown>;
      const current = readPrefs(root.hifz, today);
      // `base`/`baseAt` were the first build's names for edge/edgeAt.
      const rest = { ...(root.hifz as Record<string, unknown> | undefined) };
      delete rest.base;
      delete rest.baseAt;
      updateProfile({ prefs: { ...root, hifz: { ...rest, ...current, ...changes } } });
    },
    [updateProfile, today],
  );

  const days = React.useMemo<DayEntry[]>(
    () => dayLogs.map((d) => ({ date: d.date, day: readDay(d.data) })).filter((d) => Object.keys(d.day).length > 0),
    [dayLogs],
  );

  const hifzTasks = React.useMemo(() => tasks.filter(isHifzTask), [tasks]);
  const goal: Goal | null = React.useMemo(
    () => (prefs.goalId ? goals.find((g) => g.id === prefs.goalId && !g.deleted_at) ?? null : null),
    [goals, prefs.goalId],
  );

  const derived = React.useMemo(() => summarize(prefs, days, hifzTasks, today), [prefs, days, hifzTasks, today]);

  /** "Learned it": ticks today's task when there is one, else logs it in the day. */
  const logLesson = React.useCallback((range: Range) => {
    const state = useStore.getState();
    const t = state.tasks.find((x) => isHifzTask(x) && x.date === today);
    if (t) {
      if (t.status !== "done") state.toggleTask(t.id);
      return;
    }
    writeDay(today, (d) => ({ ...d, lesson: { ...range, at: new Date().toISOString() } }));
  }, [today]);

  const undoLesson = React.useCallback(() => {
    const state = useStore.getState();
    const t = state.tasks.find((x) => isHifzTask(x) && x.date === today);
    if (t && t.status === "done") state.toggleTask(t.id);
    const row = state.dayLogs.find((d) => d.date === today);
    if (readDay(row?.data).lesson) writeDay(today, (d) => ({ ...d, lesson: undefined }));
  }, [today]);

  const addReps = React.useCallback((lessonDate: string, by: number) => {
    writeDay(today, (d) => {
      const reps = { ...(d.reps ?? {}) };
      reps[lessonDate] = Math.max(0, (reps[lessonDate] ?? 0) + by);
      return { ...d, reps };
    });
  }, [today]);

  const setReps = React.useCallback((lessonDate: string, value: number) => {
    writeDay(today, (d) => ({ ...d, reps: { ...(d.reps ?? {}), [lessonDate]: Math.max(0, Math.floor(value)) } }));
  }, [today]);

  const toggleMurojaa = React.useCallback((index: number, count: number) => {
    writeDay(today, (d) => ({ ...d, murojaa: d.murojaa ? undefined : { i: index, n: count } }));
  }, [today]);

  const pay = React.useCallback((amount: number) => {
    if (amount <= 0) return;
    setPrefs({ paid: [...prefs.paid, { on: today, amount }] });
  }, [prefs.paid, setPrefs, today]);

  /** The lessons a plan from `start` to the goal would put on the calendar. */
  const previewPlan = React.useCallback(
    (target: GoalOption, start: string, size: number, restDay: number | null): PlanDay[] =>
      buildPlan(prefs.direction, derived.edge, size, start, restDay, target.edge),
    [prefs.direction, derived.edge],
  );

  /**
   * Puts one lesson a day on the calendar up to the goal, and makes (or
   * updates) the goal on the Goals page they count towards. Unticked hifz
   * tasks from an earlier plan are replaced; ticked ones are history.
   */
  const schedulePlan = React.useCallback((target: GoalOption, start: string, size: number, restDay: number | null) => {
    const state = useStore.getState();
    const plan = buildPlan(prefs.direction, derived.edge, size, start, restDay, target.edge);
    if (!plan.length) return 0;
    const end = plan[plan.length - 1].date;
    const pages = plan.flatMap((d) => [pageOf(d.a), pageOf(d.b)]);
    const description =
      `Hifz, ${size === 1 ? "one page" : `${size} pages`} a day, p. ${Math.max(...pages)} to p. ${Math.min(...pages)}` +
      `${restDay != null ? ", one rest day a week" : ""}. Each lesson is a task on the calendar; ticking it moves this goal.`;
    const span = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;

    return state.batchUndo("Plan hifz", () => {
      let goalId = goal?.id ?? null;
      if (goal) {
        state.patch("goals", goal.id, {
          title: target.title, description, start_date: goal.start_date ?? start, end_date: end,
          status: "active", horizon: horizonFor(span),
        });
      } else {
        goalId = state.insert("goals", {
          title: target.title,
          description,
          horizon: horizonFor(span),
          start_date: start,
          end_date: end,
          color: "emerald",
          status: "active",
        }).id;
      }

      state.removeWhere("tasks", (t) => isHifzTask(t) && t.status !== "done");
      for (const d of plan.slice(0, PLAN_HORIZON)) {
        state.addTask({
          title: taskTitle(d),
          kind: "reading",
          date: d.date,
          tags: [HIFZ_TAG],
          color: "emerald",
          page_from: Math.min(pageOf(d.a), pageOf(d.b)),
          page_to: Math.max(pageOf(d.a), pageOf(d.b)),
          // The exact ayahs; see HifzTaskLike.
          episode_from: d.a,
          episode_to: d.b,
          duration_min: 60,
          prayer_slot: "isha",
          goal_id: goalId,
          notes: "Learn it last thing before sleep, then nothing else: no phone. Recite it from memory at dawn, 33 times.",
        });
      }
      setPrefs({ size, restDay, goalId });
      return Math.min(plan.length, PLAN_HORIZON);
    });
  }, [prefs.direction, derived.edge, goal, setPrefs]);

  /** Takes the unticked daily tasks off the calendar; the goal stays. */
  const clearPlan = React.useCallback(() => {
    useStore.getState().removeWhere("tasks", (t) => isHifzTask(t) && t.status !== "done");
  }, []);

  return {
    prefs, setPrefs, days, goal, ...derived,
    logLesson, undoLesson, addReps, setReps, toggleMurojaa, pay, previewPlan, schedulePlan, clearPlan,
  };
}

export type HifzState = ReturnType<typeof useHifz>;

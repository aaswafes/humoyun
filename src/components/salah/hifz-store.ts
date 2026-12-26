"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import type { DayLog, Goal } from "@/lib/types";
import {
  isHifzTask, pagesRange, readDay, readPrefs, summarize, withDay,
  type DayEntry, type GoalOption, type HifzDay, type HifzPrefs, type Range,
} from "./hifz";

// =========================================================
// The one door hifz reads and writes through.
//
// Settings follow the account in `profile.prefs.hifz`; each day's record
// sits in `day_logs.data.hifz` beside salah, zikr and tahajjud, merged so it
// never drops them. Pages memorised are logged by hand (`logs`, any range,
// any order) and move the goal on the Goals page, whose target/current are
// kept in step with them. Older calendar tasks tagged `hifz` still count
// when ticked. Rows are re-read at write time rather than closed
// over: another surface or the Claude connector may have written meanwhile.
// =========================================================

function writeDay(date: string, change: (day: HifzDay) => HifzDay) {
  const state = useStore.getState();
  const row = state.dayLogs.find((d) => d.date === date) as DayLog | undefined;
  const next = change(readDay(row?.data));
  state.setDayLog(date, { data: withDay(row?.data as Record<string, unknown> | undefined, next) });
}

/** Goal numbers are whole pages to one decimal: 9.1 of 23 pages. */
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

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

  /** Logs pages memorised on `date` (today by default). */
  const logRange = React.useCallback((range: Range, date: string = today) => {
    writeDay(date, (d) => ({ ...d, logs: [...(d.logs ?? []), { ...range, at: new Date().toISOString() }] }));
  }, [today]);

  const logPages = React.useCallback(
    (from: number, to: number, date: string = today) => logRange(pagesRange(from, to), date),
    [logRange, today],
  );

  /** Takes one logged entry off a day. */
  const removeLog = React.useCallback((date: string, index: number) => {
    writeDay(date, (d) => ({ ...d, logs: (d.logs ?? []).filter((_, i) => i !== index) }));
  }, []);

  /** "Learned it" on tonight's suggested lesson: ticks an old task for today, else logs it. */
  const logLesson = React.useCallback((range: Range) => {
    const state = useStore.getState();
    const t = state.tasks.find((x) => isHifzTask(x) && x.date === today);
    if (t) {
      if (t.status !== "done") state.toggleTask(t.id);
      return;
    }
    logRange(range);
  }, [today, logRange]);

  const undoLesson = React.useCallback((range: Range | null) => {
    const state = useStore.getState();
    const t = state.tasks.find((x) => isHifzTask(x) && x.date === today);
    if (t && t.status === "done") state.toggleTask(t.id);
    writeDay(today, (d) => ({
      ...d,
      lesson: undefined,
      logs: range ? (d.logs ?? []).filter((l) => l.a !== range.a || l.b !== range.b) : d.logs,
    }));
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

  /** Makes (or retargets) the goal on the Goals page that logged pages move. */
  const setGoal = React.useCallback((target: GoalOption) => {
    const state = useStore.getState();
    const span = target.edge;
    return state.batchUndo("Hifz goal", () => {
      const next = { ...prefs, goalEdge: span };
      const s2 = summarize(next, days, hifzTasks, today);
      const fields = {
        title: target.title,
        description: "Hifz: log the pages you memorise in Salah → Quran → Hifz (or tell Claude); this goal moves with them.",
        target: round1(s2.goalPages?.total ?? 0),
        current: round1(s2.goalPages?.done ?? 0),
        unit: "pages",
        status: "active" as const,
      };
      let goalId = goal?.id ?? null;
      if (goal) state.patch("goals", goal.id, fields);
      else goalId = state.insert("goals", { ...fields, horizon: "month", start_date: today, color: "emerald" }).id;
      setPrefs({ goalId, goalEdge: span });
    });
  }, [prefs, days, hifzTasks, today, goal, setPrefs]);

  // The goal's numbers follow the pages logged, wherever they were logged
  // (here, a ticked task, or the Claude connector).
  const done = derived.goalPages ? round1(derived.goalPages.done) : null;
  const total = derived.goalPages ? round1(derived.goalPages.total) : null;
  React.useEffect(() => {
    if (!goal || done == null || total == null) return;
    if (goal.current === done && goal.target === total) return;
    const changes: Partial<Goal> = { current: done, target: total, unit: "pages" };
    if (done >= total && goal.status === "active") changes.status = "done";
    useStore.getState().patch("goals", goal.id, changes);
  }, [goal, done, total]);

  return {
    prefs, setPrefs, days, goal, ...derived,
    logPages, logRange, removeLog, logLesson, undoLesson, addReps, setReps, toggleMurojaa, pay, setGoal,
  };
}

export type HifzState = ReturnType<typeof useHifz>;

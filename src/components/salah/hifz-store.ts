"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import type { DayLog } from "@/lib/types";
import {
  readDay, readPrefs, summarize, withDay,
  type DayEntry, type HifzDay, type HifzPrefs, type Span,
} from "./hifz";

// =========================================================
// The one door hifz reads and writes through.
//
// Settings follow the account in `profile.prefs.hifz`; each day's record
// sits in `day_logs.data.hifz` beside salah, zikr and tahajjud, merged so it
// never drops them. Rows are re-read at write time rather than closed over:
// another surface (or the Claude connector) may have written the same day
// while this screen sat open.
// =========================================================

function writeDay(date: string, change: (day: HifzDay) => HifzDay) {
  const state = useStore.getState();
  const row = state.dayLogs.find((d) => d.date === date) as DayLog | undefined;
  const next = change(readDay(row?.data));
  state.setDayLog(date, { data: withDay(row?.data as Record<string, unknown> | undefined, next) });
}

export function useHifz(today: string) {
  const profile = useStore((s) => s.profile);
  const updateProfile = useStore((s) => s.updateProfile);
  const dayLogs = useStore((s) => s.dayLogs);

  const prefs = React.useMemo(
    () => readPrefs((profile?.prefs as Record<string, unknown> | undefined)?.hifz, today),
    [profile?.prefs, today],
  );

  const setPrefs = React.useCallback(
    (changes: Partial<HifzPrefs>) => {
      const root = (useStore.getState().profile?.prefs ?? {}) as Record<string, unknown>;
      const current = readPrefs(root.hifz, today);
      updateProfile({ prefs: { ...root, hifz: { ...current, ...changes } } });
    },
    [updateProfile, today],
  );

  const days = React.useMemo<DayEntry[]>(
    () => dayLogs.map((d) => ({ date: d.date, day: readDay(d.data) })).filter((d) => Object.keys(d.day).length > 0),
    [dayLogs],
  );

  const derived = React.useMemo(() => summarize(prefs, days, today), [prefs, days, today]);

  const logLesson = React.useCallback((span: Span) => {
    writeDay(today, (d) => ({ ...d, lesson: { ...span, at: new Date().toISOString() } }));
  }, [today]);

  const undoLesson = React.useCallback(() => {
    writeDay(today, (d) => ({ ...d, lesson: undefined }));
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

  return { prefs, setPrefs, days, ...derived, logLesson, undoLesson, addReps, setReps, toggleMurojaa, pay };
}

export type HifzState = ReturnType<typeof useHifz>;

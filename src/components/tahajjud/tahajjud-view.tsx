"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { PageTour } from "@/components/tour/tour";
import { SALAH_TAHAJJUD_TOUR } from "@/components/tour/tours/salah";
import type { TimesTriple } from "@/components/salah/windows";
import { NightBoard, NightRecord } from "./night-card";
import { FULL, GRID, MAIN, SIDE } from "@/components/salah/card";
import { NightMonth } from "./night-month";
import { TahajjudStats } from "./tahajjud-stats";
import { buildNightIndex, freshNight, nightClock, withTahajjud } from "./night-data";


/**
 * The Tahajjud tab on Salah. It borrows Salah's clock and nothing else: its
 * record, its month and its numbers are its own, and none of them are added
 * into the five — a voluntary night prayer is not a sixth fard.
 */
export function TahajjudView({ today, t, nowMin }: { today: string; t: TimesTriple; nowMin: number }) {
  const dayLogs = useStore((s) => s.dayLogs);
  const setDayLog = useStore((s) => s.setDayLog);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const [picked, setPicked] = React.useState<string | null>(null);

  const clock = nightClock(today, t, nowMin);
  // In the day the night that can be recorded has ended; the one worth
  // planning for starts at Maghrib.
  const ahead = clock.phase === "over" ? nightClock(today, t, t.today.maghrib) : clock;
  const index = React.useMemo(() => buildNightIndex(dayLogs), [dayLogs]);
  const current = clock.key;
  const pickedNight = picked ?? current;

  // A square is the obvious place to say "I rose that night", so a tap on one
  // not yet kept marks it. A kept one only opens: it carries a count and a
  // time, and a stray tap should never erase them — the card's tick does that.
  function pick(date: string) {
    if (!index.has(date)) {
      const log = dayLogs.find((d) => d.date === date);
      setDayLog(date, { data: withTahajjud(log, freshNight(index, clock, date, nowMin)) });
    }
    setPicked(date === current ? null : date);
  }

  // The same grid as the Today tab beside it: the night's board across the
  // top, the record and the month under it, then the night's own numbers.
  return (
    <div className={GRID}>
      <PageTour id="salah.tahajjud" steps={SALAH_TAHAJJUD_TOUR} />
      <NightBoard className={FULL} clock={clock} ahead={ahead} nowMin={nowMin} />
      <NightRecord
        className={MAIN}
        clock={clock}
        nowMin={nowMin}
        picked={pickedNight}
        index={index}
        onBack={() => setPicked(null)}
      />
      <NightMonth
        className={SIDE}
        current={current}
        picked={pickedNight}
        index={index}
        weekStart={weekStart}
        onPick={pick}
      />
      <div data-tour="salah.tahajjud.stats" className={FULL}>
        <TahajjudStats current={current} index={index} weekStart={weekStart} />
      </div>
    </div>
  );
}

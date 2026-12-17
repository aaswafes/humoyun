"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { addDays } from "@/lib/date";
import { prayerTimesFor } from "@/lib/prayer";
import { anchorIsha, type TimesTriple } from "@/components/salah/windows";

/**
 * Yesterday's, today's and tomorrow's prayer times, as the Salah page reads
 * them: Isha runs past midnight, so the windows need all three, and an Isha
 * that starts after midnight is anchored to its own day (`anchorIsha`).
 * Before the profile loads the old rail's fallback (Tashkent) holds the
 * board, so the page never opens on an empty timetable.
 */
export function useTodayTimes(date: string): TimesTriple {
  const profile = useStore((s) => s.profile);
  const latitude = profile?.latitude ?? 41.2995;
  const longitude = profile?.longitude ?? 69.2401;
  const method = profile?.calc_method ?? "MuslimWorldLeague";
  const madhab = profile?.madhab ?? "hanafi";

  return React.useMemo(() => {
    const config = { latitude, longitude, method, madhab };
    return {
      prev: anchorIsha(prayerTimesFor(addDays(date, -1), config)),
      today: anchorIsha(prayerTimesFor(date, config)),
      next: anchorIsha(prayerTimesFor(addDays(date, 1), config)),
    };
  }, [date, latitude, longitude, method, madhab]);
}

/** "49 min" under the hour, "1h 35m" past it: the ledger's way of saying a span. */
export function spanWords(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

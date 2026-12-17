"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatTime } from "@/lib/date";
import { prayerLabel } from "@/lib/prayer";
import { PRAYER_NAMES, type PrayerName, type PrayerStatus } from "@/lib/types";
import { Timetable, inMinutes, type TimetableSlot } from "@/components/salah/timetable";
import { PRAYER_STATE, SLOT_WORD } from "@/components/salah/prayer-state";
import { nextPrayer, type TimesTriple } from "@/components/salah/windows";

/**
 * Today's hero: the Salah page's own timetable, six slots in display
 * numerals with the next prayer ruled in accent. Tapping a prayer cycles its
 * status (not marked, prayed, jamaah, qadha) exactly as the old Salah rail
 * did; late and missed stay a tap away on the Salah page.
 */
export function TodayBoard({
  date, nowMin, times, className,
}: {
  date: string;
  nowMin: number;
  times: TimesTriple;
  className?: string;
}) {
  const prayers = useStore((s) => s.prayers);
  const cyclePrayer = useStore((s) => s.cyclePrayer);
  const hour12 = useStore((s) => s.hour12);

  const statuses = React.useMemo(() => {
    const map = new Map<PrayerName, PrayerStatus>();
    prayers.forEach((p) => { if (p.date === date) map.set(p.name, p.status); });
    return map;
  }, [prayers, date]);

  const next = nextPrayer(times, nowMin);

  // Only today's next prayer is ruled. After Isha the next one is tomorrow's
  // Fajr, which this board (today's record) does not show; the ledger's
  // prayer row and the Tomorrow card carry it then.
  const slots: TimetableSlot[] = [
    ...PRAYER_NAMES.map((name): TimetableSlot => {
      const status = statuses.get(name) ?? "none";
      const isNext = !next.tomorrow && next.name === name;
      const Icon = PRAYER_STATE[status].icon;
      const label = prayerLabel(name, date);
      const at = times.today[name];
      return {
        key: name,
        name: label,
        min: at,
        next: isNext,
        onPress: () => cyclePrayer(date, name),
        label: `${label} at ${formatTime(at, hour12)}, ${PRAYER_STATE[status].label}. Activate to cycle the status.`,
        note: isNext ? (
          inMinutes(next.minutesUntil)
        ) : status === "none" ? (
          at > nowMin ? "Not yet" : "Not marked"
        ) : (
          <span className={cn("flex items-center gap-1.5", status === "missed" ? "text-danger" : "text-ink-2")}>
            {Icon && <Icon aria-hidden className="size-3.5 shrink-0 stroke-[2.5]" />}
            {SLOT_WORD[status]}
          </span>
        ),
      };
    }),
    { key: "sunrise", name: "Sunrise", min: times.today.sunrise, quiet: true, note: "Fajr time ends" },
  ].sort((a, b) => a.min - b.min);

  return (
    <Timetable
      data-tour="today.salah"
      aria-label="Prayer times today"
      role="group"
      className={className}
      slots={slots}
      hour12={hour12}
    />
  );
}

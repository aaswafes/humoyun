"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatTime } from "@/lib/date";
import { prayerLabel } from "@/lib/prayer";
import { PRAYER_NAMES, type PrayerName, type PrayerStatus } from "@/lib/types";
import { Timetable, type TimetableSlot } from "@/components/salah/timetable";
import { PRAYER_STATE, SLOT_WORD } from "@/components/salah/prayer-state";
import { beforeItsTime } from "@/components/salah/before-its-time";
import { nextPrayer, type TimesTriple } from "@/components/salah/windows";

/**
 * Today's hero: the Salah page's own timetable, six slots in display
 * numerals with the next prayer ruled in accent. Tapping a prayer whose time
 * has come cycles its status (not marked, prayed, jamaah, qadha) exactly as
 * the old Salah rail did; late and missed stay a tap away on the Salah page.
 * A prayer still to come is not pressable (see below).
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
  const setPrayer = useStore((s) => s.setPrayer);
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
      const time = formatTime(at, hour12);
      const stateWord = (
        <span className={cn("flex items-center gap-1.5", status === "missed" ? "text-danger" : "text-ink-2")}>
          {Icon && <Icon aria-hidden className="size-3.5 shrink-0 stroke-[2.5]" />}
          {SLOT_WORD[status]}
        </span>
      );

      // A prayer whose time has not come cannot be prayed yet, so a tap must
      // not log it (and "qadha" means nothing before the time). Unmarked, it
      // is a locked slot. Marked early (by mistake, or sample data), the tap
      // clears it, and the slot says so beside the countdown, so no tap
      // changes the record without the slot showing it. The board is always
      // today's, so its own date is the day the clock is held against.
      const early = beforeItsTime({
        date, today: date, nowMin, at, status, name: `${label} at ${time}`, next: isNext,
      });
      if (early) {
        return {
          key: name, name: label, min: at, next: isNext,
          onPress: early.clears ? () => setPrayer(date, name, "none") : undefined,
          locked: !early.clears,
          label: early.label,
          // Two short lines, so a narrow slot never breaks a phrase.
          note: early.clears ? (
            <span className="flex flex-col gap-1">
              <span>{early.note}</span>
              {stateWord}
            </span>
          ) : early.note,
        };
      }

      return {
        key: name,
        name: label,
        min: at,
        next: isNext,
        onPress: () => cyclePrayer(date, name),
        // The slot's own word, as Salah's board says it: "In jamaah".
        label: `${label} at ${time}, ${SLOT_WORD[status]}. Activate to cycle the status.`,
        note: status === "none" ? "Not marked" : stateWord,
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

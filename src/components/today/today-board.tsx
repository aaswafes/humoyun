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
      // is a plain slot. Marked early (by mistake, or sample data), the tap
      // clears it, and the slot says so beside the countdown, so no tap
      // changes the record without the slot showing it.
      if (at > nowMin) {
        const countdown = isNext ? inMinutes(next.minutesUntil) : "Not yet";
        if (status === "none") {
          return {
            key: name, name: label, min: at, next: isNext,
            label: `${label} at ${time}, ${isNext ? countdown.toLowerCase() : "not yet"}.`,
            note: countdown,
          };
        }
        return {
          key: name, name: label, min: at, next: isNext,
          onPress: () => setPrayer(date, name, "none"),
          label: `${label} at ${time}, marked ${PRAYER_STATE[status].label} before its time. Activate to clear it.`,
          // Two short lines, so a narrow slot never breaks a phrase.
          note: (
            <span className="flex flex-col gap-1">
              <span>{countdown}</span>
              {stateWord}
            </span>
          ),
        };
      }

      return {
        key: name,
        name: label,
        min: at,
        next: isNext,
        onPress: () => cyclePrayer(date, name),
        label: `${label} at ${time}, ${PRAYER_STATE[status].label}. Activate to cycle the status.`,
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

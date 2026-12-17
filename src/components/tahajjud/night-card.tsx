"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { dayName, dayNumber, formatDate, formatTime, monthName } from "@/lib/date";
import { Button, IconButton, Input } from "@/components/ui/primitives";
import { Field } from "@/components/ui/form";
import { LocationLine } from "@/components/salah/location-line";
import { Card, CardFooter, CardHeader } from "@/components/salah/card";
import { TickBox } from "@/components/salah/prayer-panel";
import { Timetable, inMinutes, type TimetableSlot } from "@/components/salah/timetable";
import {
  MAX_RAKAT, freshNight, tahajjudOf, withTahajjud,
  type NightClock, type TahajjudNight,
} from "./night-data";

const pad = (n: number) => String(n).padStart(2, "0");
const toClockValue = (min: number | null) => (min == null ? "" : `${pad(Math.floor(min / 60))}:${pad(min % 60)}`);

function fromClockValue(value: string): number | null {
  const m = value.match(/^(\d{2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * The night as a timetable: Isha, midnight, the last third and Fajr, each a
 * slot in display numerals, the way Salah's day is. The slot worth rising
 * for — the last third, or Fajr once the third is open — carries the accent
 * and its countdown. It is the tab's one hero; the record sits under it.
 */
export function NightBoard({
  clock, ahead, nowMin, className,
}: {
  /** The night that can be recorded now: in the day, the one that just ended. */
  clock: NightClock;
  /** The night the board plans for: in the day, the one still to come. */
  ahead: NightClock;
  nowMin: number;
  className?: string;
}) {
  const hour12 = useStore((s) => s.hour12);
  const over = clock.phase === "over";
  const inThird = ahead.phase === "lastThird";
  const heroKey = inThird ? "fajr" : "lastThird";

  const nightLength = Math.max(1, ahead.fajr - ahead.maghrib);
  const pctOf = (min: number) => Math.max(0, Math.min(100, ((min - ahead.maghrib) / nightLength) * 100));

  const rows = [
    { key: "isha", label: "Isha", note: "The night opens", min: ahead.isha, until: ahead.midnight },
    { key: "midnight", label: "Midnight", note: "Half the night gone", min: ahead.midnight, until: ahead.lastThird },
    { key: "lastThird", label: "Last third", note: "The best of it", min: ahead.lastThird, until: ahead.fajr },
    { key: "fajr", label: "Fajr", note: "Tahajjud closes", min: ahead.fajr, until: ahead.fajr },
  ];

  const slots: TimetableSlot[] = rows.map((row) => {
    const isNow = !over && nowMin >= row.min && nowMin < row.until;
    const isHero = row.key === heroKey;
    return {
      key: row.key,
      name: row.label,
      min: row.min,
      next: isHero,
      quiet: row.key === "fajr" && !isHero,
      note: isHero ? (
        inMinutes(row.min - nowMin)
      ) : isNow ? (
        <span className="font-medium text-ink">Now</span>
      ) : (
        row.note
      ),
    };
  });

  return (
    <Card data-tour="salah.tahajjud.now" className={cn("overflow-hidden", className)}>
      <CardHeader
        title="Tonight"
        meta={
          <>
            into {dayName(ahead.key)} <span className="tnum">{dayNumber(ahead.key)}</span> {monthName(ahead.key)}
          </>
        }
      />
      <p className="mt-1 px-4 text-[14px] leading-relaxed text-ink-3 md:px-5">
        {inThird
          ? "The last third is open. This is the hour."
          : over
            ? "Last night is behind you — mark it below if you rose."
            : "Sleep first if you can, and rise for the last third."}
      </p>

      <Timetable data-tour="salah.tahajjud.night" framed={false} className="mt-4" slots={slots} hour12={hour12} />

      {/* The whole night from Maghrib to Fajr, with its last third set apart
          in a darker grey; what has passed is ink. */}
      {!over && (
        <div className="px-4 py-3.5 md:px-5">
          <div
            role="img"
            aria-label={`${Math.round(pctOf(nowMin))}% of the night has passed. The last third runs from ${formatTime(ahead.lastThird, hour12)} to ${formatTime(ahead.fajr, hour12)}.`}
            className="relative h-0.5 overflow-hidden bg-active"
          >
            <div className="absolute inset-y-0 right-0 bg-line-strong" style={{ left: `${pctOf(ahead.lastThird)}%` }} />
            <div
              className="absolute inset-y-0 left-0 bg-ink transition-[width] duration-500 ease-[var(--ease-out-apple)]"
              style={{ width: `${pctOf(nowMin)}%` }}
            />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2 text-[13px] text-ink-3">
            <span>
              Maghrib <span className="font-mono tnum">{formatTime(ahead.maghrib, hour12)}</span>
            </span>
            <span>
              Fajr <span className="font-mono tnum">{formatTime(ahead.fajr, hour12)}</span>
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}

/**
 * The one question the night asks: did you rise? The record is whichever
 * night is picked — the one in play by default, or one tapped on the month
 * beside it — with its rakat and the time you rose.
 */
export function NightRecord({
  clock, nowMin, picked, index, onBack, className,
}: {
  /** The night that can be recorded now: in the day, the one that just ended. */
  clock: NightClock;
  nowMin: number;
  /** The night being recorded — the clock's own night unless one was tapped. */
  picked: string;
  index: Map<string, TahajjudNight>;
  onBack: () => void;
  className?: string;
}) {
  const dayLogs = useStore((s) => s.dayLogs);
  const setDayLog = useStore((s) => s.setDayLog);
  const hour12 = useStore((s) => s.hour12);
  const rakatId = React.useId();
  const recordRef = React.useRef<HTMLDivElement>(null);

  const over = clock.phase === "over";
  const isCurrent = picked === clock.key;
  const log = React.useMemo(() => dayLogs.find((d) => d.date === picked), [dayLogs, picked]);
  const night = React.useMemo(() => tahajjudOf(log), [log]);

  // On a phone the month sits under this card, so a night tapped there would
  // open out of sight. "nearest" is a no-op wherever the record is on screen.
  React.useEffect(() => {
    if (!isCurrent) recordRef.current?.scrollIntoView({ block: "nearest" });
  }, [picked, isCurrent]);

  function write(next: TahajjudNight | null) {
    setDayLog(picked, { data: withTahajjud(log, next) });
  }

  function toggle() {
    write(night ? null : freshNight(index, clock, picked, nowMin));
  }

  const recordTitle = isCurrent
    ? over ? "Last night" : "Tonight"
    : `The night into ${formatDate(picked)}`;

  return (
    <Card className={className}>
      <div ref={recordRef} data-tour="salah.tahajjud.record" className="scroll-mt-4">
        <CardHeader
          title={recordTitle}
          meta={isCurrent ? "your record" : undefined}
          end={
            !isCurrent && (
              <Button size="sm" variant="ghost" onClick={onBack}>
                Back to {over ? "last night" : "tonight"}
              </Button>
            )
          }
        />

        <button
          type="button"
          role="checkbox"
          aria-checked={!!night}
          onClick={toggle}
          className={cn(
            "mt-3 flex min-h-14 w-full cursor-pointer items-center gap-3 border-t border-line-soft px-4 py-2.5 text-left md:px-5",
            "transition-[background-color] duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
          )}
        >
          <TickBox checked={!!night} />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-medium text-ink">
              {night ? "Prayed tahajjud" : "Mark tahajjud prayed"}
            </span>
            <span className="block truncate text-[13px] text-ink-3 max-md:whitespace-normal">
              {night
                ? [
                    night.rakat != null ? `${night.rakat} rakat` : "count not written down",
                    night.at != null ? `at ${formatTime(night.at, hour12)}` : null,
                  ].filter(Boolean).join(" · ")
                : "Two rakat at a time, in the last third if you can"}
            </span>
          </span>
        </button>

        {night && (
          <div className="grid grid-cols-2 gap-4 border-t border-line-soft px-4 py-4 md:px-5">
            <div role="group" aria-labelledby={rakatId} className="min-w-0">
              <p id={rakatId} className="mb-1.5 text-[13px] font-medium text-ink-2">Rakat</p>
              <div className="flex h-9 items-center gap-1 touch:h-10">
                <IconButton
                  label="Two fewer rakat"
                  disabled={(night.rakat ?? 0) <= 2}
                  onClick={() => write({ ...night, rakat: Math.max(2, (night.rakat ?? 2) - 2) })}
                >
                  <Minus />
                </IconButton>
                <span aria-live="polite" className="tnum w-9 text-center text-[16px] font-medium text-ink">
                  {night.rakat ?? "—"}
                </span>
                <IconButton
                  label="Two more rakat"
                  disabled={(night.rakat ?? 0) >= MAX_RAKAT}
                  onClick={() => write({ ...night, rakat: Math.min(MAX_RAKAT, (night.rakat ?? 0) + 2) })}
                >
                  <Plus />
                </IconButton>
              </div>
            </div>

            <Field label="Rose at" hint="optional">
              <Input
                type="time"
                className="font-mono tnum"
                value={toClockValue(night.at)}
                onChange={(e) => write({ ...night, at: fromClockValue(e.target.value) })}
              />
            </Field>
          </div>
        )}
      </div>

      <CardFooter>
        <LocationLine />
      </CardFooter>
    </Card>
  );
}

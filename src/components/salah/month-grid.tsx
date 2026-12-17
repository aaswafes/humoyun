"use client";

import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { prayerStreak, useStore } from "@/lib/store";
import {
  addDays, addMonths, dayNumber, daysBetween, endOfMonth, formatDate,
  monthName, startOfMonth, weekday, yearOf,
} from "@/lib/date";
import { PRAYER_LABELS, PRAYER_NAMES, type PrayerStatus } from "@/lib/types";
import { Button, IconButton } from "@/components/ui/primitives";
import { ALL_STATUSES, HANDLED_STATUSES, PRAYER_STATE, StateDot, StateLegend } from "./prayer-state";
import { Card, CardFooter, CardHeader } from "@/components/ui/card";
import { useFold } from "@/components/ui/fold";
import { beforeItsTime } from "./before-its-time";
import type { TimesTriple } from "./windows";

const COLUMNS = "grid-cols-[32px_repeat(5,minmax(0,1fr))]";

/**
 * The month as a grid of marks, each one a button that cycles that prayer —
 * the way to fill in a day that went unrecorded. A card of its own in the
 * page's side column; on a phone it stacks under the day.
 *
 * `t` and `nowMin` are the page's own clock: today's row keeps to the board's
 * rule, so a prayer still to come there cannot be marked from here either.
 */
export function MonthGrid({
  today, t, nowMin, className,
}: {
  today: string;
  t: TimesTriple;
  nowMin: number;
  className?: string;
}) {
  const prayers = useStore((s) => s.prayers);
  const cyclePrayer = useStore((s) => s.cyclePrayer);
  const setPrayer = useStore((s) => s.setPrayer);
  const [month, setMonth] = React.useState(() => startOfMonth(today));

  const days = React.useMemo(() => daysBetween(month, endOfMonth(month)), [month]);
  const yesterday = addDays(today, -1);

  const statuses = React.useMemo(() => {
    const map = new Map<string, PrayerStatus>();
    prayers.forEach((p) => map.set(`${p.date}|${p.name}`, p.status));
    return map;
  }, [prayers]);

  const elapsed = days.filter((d) => d <= today);
  const handled = elapsed.reduce(
    (sum, d) => sum + PRAYER_NAMES.filter((n) => HANDLED_STATUSES.includes(statuses.get(`${d}|${n}`) ?? "none")).length,
    0,
  );
  const jamaah = elapsed.reduce(
    (sum, d) => sum + PRAYER_NAMES.filter((n) => statuses.get(`${d}|${n}`) === "jamaah").length,
    0,
  );
  const rate = elapsed.length ? Math.round((handled / (elapsed.length * 5)) * 100) : null;
  const streak = React.useMemo(() => prayerStreak(prayers, today), [prayers, today]);
  const isCurrentMonth = month === startOfMonth(today);
  const isFuture = month > startOfMonth(today);

  // The days still to come are only faint dots: they cannot be marked yet.
  // In the current month they fold under one row, so the grid ends near the
  // day beside it instead of running 31 rows down the page. Remembered.
  const { open: showRest, setOpen: setShowRest } = useFold("humoyun.salah.salah.month.rest");
  const rest = isCurrentMonth ? days.filter((d) => d > today).length : 0;
  const shown = rest && !showRest ? days.filter((d) => d <= today) : days;
  const restId = React.useId();

  return (
    <Card data-tour="salah.month" className={className}>
      <CardHeader
        title={monthName(month)}
        meta={<span className="tnum">{yearOf(month)}</span>}
        end={
          <>
            {!isCurrentMonth && (
              <Button size="sm" variant="ghost" onClick={() => setMonth(startOfMonth(today))}>
                This month
              </Button>
            )}
            <IconButton label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft />
            </IconButton>
            <IconButton label="Next month" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight />
            </IconButton>
          </>
        }
      />

      {/* One number, then the same month in words. Never both twice over. */}
      <div className="px-4 pt-3 md:px-5">
        <p className="flex items-baseline gap-2">
          <span className="display-serif tnum text-[22px] leading-none text-ink">
            {rate === null ? "—" : `${rate}%`}
          </span>
          <span className="text-[14px] text-ink-3">recorded</span>
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
          {elapsed.length ? (
            <>
              <span className="tnum font-medium text-ink">{handled}</span> of{" "}
              <span className="tnum">{elapsed.length * 5}</span> prayers,{" "}
              <span className="tnum">{jamaah}</span> in jamaah · a{" "}
              <span className="tnum font-medium text-ink">{streak}</span>-day streak, counting days where all five
              were prayed.
            </>
          ) : isFuture ? (
            <>This month has not started yet. The grid fills itself in as the days arrive.</>
          ) : (
            <>Nothing recorded this month yet — tap any mark and it starts filling in.</>
          )}
        </p>
      </div>

      <div className="mt-3 px-2 md:px-3">
        <div className={cn("grid h-9 items-center border-b border-line", COLUMNS)}>
          <span />
          {PRAYER_NAMES.map((name) => (
            <span key={name} title={PRAYER_LABELS[name]} className="text-center text-[12px] text-ink-3">
              {PRAYER_LABELS[name].charAt(0)}
              <span className="sr-only">{PRAYER_LABELS[name].slice(1)}</span>
            </span>
          ))}
        </div>

        <div id={restId} className="py-1.5">
          {shown.map((day) => {
            const isToday = day === today;
            const future = day > today;
            const friday = weekday(day) === 5;

            return (
              <div key={day} className={cn("grid items-center rounded-md", COLUMNS, isToday && "bg-active")}>
                <span
                  title={friday ? "Jumu'ah" : undefined}
                  className={cn(
                    "tnum text-center text-[12px]",
                    isToday ? "font-semibold text-ink" : friday ? "font-medium text-ink-2" : "text-ink-3",
                  )}
                >
                  {dayNumber(day)}
                </span>

                {PRAYER_NAMES.map((name) => {
                  const status = statuses.get(`${day}|${name}`) ?? "none";
                  const named = `${PRAYER_LABELS[name]} on ${formatDate(day)}`;
                  // Each day is held against its own times. Today's and
                  // yesterday's are the page's (an Isha after midnight is
                  // still to come in the small hours); any other day is
                  // wholly past or wholly to come, whatever start it is given.
                  const at = (day === yesterday ? t.prev : t.today)[name];
                  const early = beforeItsTime({ date: day, today, nowMin, at, status, name: named });
                  const locked = !!early && !early.clears;
                  return (
                    <button
                      key={name}
                      // Disabled by aria, not `disabled`: a mark cleared from
                      // the keyboard keeps focus instead of dropping it to
                      // the page, and is out of the tab order like one.
                      aria-disabled={locked || undefined}
                      tabIndex={locked ? -1 : undefined}
                      onClick={locked ? undefined : () => (early ? setPrayer(day, name, "none") : cyclePrayer(day, name))}
                      title={
                        `${PRAYER_LABELS[name]} · ${formatDate(day)} · ${PRAYER_STATE[status].label}` +
                        (early?.clears ? ", marked before its time" : "")
                      }
                      aria-label={early?.label ?? `${named}, ${PRAYER_STATE[status].label}`}
                      className={cn(
                        // Rows sit flush, so a borrowed touch-hit would land
                        // on the next day — the mark itself grows instead.
                        "grid h-7 place-items-center rounded-md touch:h-10",
                        "transition-[background-color,transform] duration-150 ease-[var(--ease-out-apple)]",
                        locked ? "pointer-events-none" : "cursor-pointer hover:bg-hover active:scale-90",
                      )}
                    >
                      <StateDot status={status} dim={future || locked} />
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {rest > 0 && (
          <button
            type="button"
            aria-expanded={showRest}
            aria-controls={restId}
            onClick={() => setShowRest(!showRest)}
            className={cn(
              "mb-1.5 flex h-9 w-full cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-[13px] text-ink-3",
              "transition-colors duration-150 hover:bg-hover hover:text-ink touch:h-11",
            )}
          >
            <ChevronDown
              aria-hidden
              className={cn("size-3.5 transition-transform duration-200", showRest && "rotate-180")}
            />
            {/* One box for the words: loose in the flex row, the count would
                be its own item and the gap would replace the spaces round it. */}
            <span>
              {showRest ? (
                <>Hide the rest of {monthName(month)}</>
              ) : (
                <>
                  Rest of {monthName(month)} · <span className="tnum">{rest}</span> {rest === 1 ? "day" : "days"}
                </>
              )}
            </span>
          </button>
        )}
      </div>

      <CardFooter>
        <StateLegend statuses={ALL_STATUSES} />
        <p className="mt-2">Tap any mark to record a past prayer. Qadha counts as handled.</p>
      </CardFooter>
    </Card>
  );
}

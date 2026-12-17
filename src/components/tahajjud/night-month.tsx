"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  addMonths, daysBetween, dayNumber, endOfMonth, formatDate, monthName,
  startOfMonth, startOfWeek, weekdayHeaders, yearOf, diffDays,
} from "@/lib/date";
import { Button, IconButton } from "@/components/ui/primitives";
import { currentStreak, longestStreak, type TahajjudNight } from "./night-data";
import { Card, CardFooter, CardHeader } from "@/components/salah/card";

/**
 * The month of nights, one square each, named by the morning it ends in.
 * A tap marks a night not yet kept and opens it in the card; a kept night only
 * opens, since it also carries a count and a time that a stray tap should
 * never erase. Un-marking is the card's tick.
 */
export function NightMonth({
  current, picked, index, weekStart, onPick, className,
}: {
  className?: string;
  /** The night in play — nothing after it can have happened yet. */
  current: string;
  picked: string;
  index: Map<string, TahajjudNight>;
  weekStart: number;
  onPick: (date: string) => void;
}) {
  const [month, setMonth] = React.useState(() => startOfMonth(current));

  const days = React.useMemo(() => daysBetween(month, endOfMonth(month)), [month]);
  const lead = diffDays(month, startOfWeek(month, weekStart));
  const headers = React.useMemo(() => weekdayHeaders(weekStart, "min"), [weekStart]);

  const kept = days.filter((d) => index.has(d)).length;
  const streak = React.useMemo(() => currentStreak(index, current), [index, current]);
  const best = React.useMemo(() => longestStreak([...index.keys()]), [index]);
  const isCurrentMonth = month === startOfMonth(current);
  const isFuture = month > startOfMonth(current);

  return (
    <Card data-tour="salah.tahajjud.month" className={className}>
      <CardHeader
        title={monthName(month)}
        meta={<span className="tnum">{yearOf(month)}</span>}
        end={
          <>
            {!isCurrentMonth && (
              <Button size="sm" variant="ghost" onClick={() => setMonth(startOfMonth(current))}>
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

      <div className="px-4 pt-3 md:px-5">
        <p className="flex items-baseline gap-2">
          <span className="display-serif tnum text-[22px] leading-none text-ink">{kept}</span>
          <span className="text-[14px] text-ink-3">
            {kept === 1 ? "night" : "nights"} kept in {monthName(month)}
          </span>
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
          {isFuture ? (
            <>This month has not started yet.</>
          ) : (
            <>
              <span className="tnum font-medium text-ink">{streak}</span> in a row now · longest run{" "}
              <span className="tnum font-medium text-ink">{best}</span>
            </>
          )}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-y-0.5 px-2 pb-3 md:px-3">
        {headers.map((h, i) => (
          <span key={i} aria-hidden className="flex h-8 items-center justify-center text-[12px] text-ink-3">
            {h}
          </span>
        ))}

        {Array.from({ length: lead }, (_, i) => <span key={`lead-${i}`} />)}

        {days.map((day) => {
          const night = index.get(day);
          const future = day > current;
          const isPicked = day === picked;
          return (
            <button
              key={day}
              type="button"
              disabled={future}
              aria-pressed={isPicked}
              onClick={() => onPick(day)}
              aria-label={`The night into ${formatDate(day)}, ${night ? `kept${night.rakat ? `, ${night.rakat} rakat` : ""}` : "not kept"}`}
              title={night?.rakat ? `${night.rakat} rakat` : undefined}
              className={cn(
                // Rows sit flush, so the square itself grows on touch instead
                // of borrowing a hit area that would land on the next week.
                "grid h-9 cursor-pointer place-items-center rounded-md touch:h-11",
                "transition-[background-color,transform] duration-150 ease-[var(--ease-out-apple)]",
                "hover:bg-hover active:scale-90 disabled:pointer-events-none",
                isPicked && "bg-active",
              )}
            >
              {/* A kept night is an ink square, as done is everywhere in B. */}
              <span
                className={cn(
                  "tnum grid size-7 place-items-center rounded-sm text-[13px]",
                  night
                    ? "bg-ink font-medium text-canvas"
                    : future ? "text-ink-4" : "text-ink-2",
                  day === current && !night && "ring-1 ring-ink-3",
                )}
              >
                {dayNumber(day)}
              </span>
            </button>
          );
        })}
      </div>

      <CardFooter>
        Each square is the night that ends that morning. Tap one to mark it kept; the record holds its rakat
        and time.
      </CardFooter>
    </Card>
  );
}

"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { addMonths, monthName, todayISO, yearOf } from "@/lib/date";
import { Card } from "@/components/ui/card";
import { Fold } from "@/components/ui/fold";
import { VisuallyHidden } from "@/components/ui/form";
import { monthWatched, watchStreak, type WatchDay } from "./media-table";

export function Stat({
  label, display, positive, unit, footnote,
}: {
  label: string;
  display: string;
  /** greys the numeral out when there is nothing to show */
  positive: boolean;
  unit: string;
  footnote: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-ink-3">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1.5">
        <span className={cn("display-serif text-[22px] leading-none tnum", positive ? "text-ink" : "text-ink-4")}>
          {display}
        </span>
        <span className="text-[13px] text-ink-3">{unit}</span>
      </p>
      <p className="mt-1 truncate text-[12px] text-ink-3 tnum">{footnote}</p>
    </div>
  );
}

/**
 * The folded insights card both watch shelves open with. It is the same card
 * the Books shelf opens with: one 44px fold row (chevron, "Insights", and a
 * summary that already answers the question) running edge to edge, the stats
 * behind it. Folded by default and remembered per shelf — the shelf is what
 * the page is for, this supports it.
 */
export function InsightsCard({
  storageKey, summary, children, className,
}: {
  storageKey: string;
  summary: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <Fold storageKey={storageKey} label="Insights" summary={summary} inset bodyClassName="pb-6 pt-2">
        {children}
      </Fold>
    </Card>
  );
}

/**
 * The analysis layer of the shelf — the year, the month, the streak, the hours
 * — behind one line that already answers "how much am I watching?". The shelf
 * is what the page is for; this supports it.
 */
export function WatchInsights({
  days, finished, className,
}: {
  /** merged watch history across every title */
  days: WatchDay[];
  /** titles finished this calendar year */
  finished: number;
  className?: string;
}) {
  const today = todayISO();
  const month = today.slice(0, 7);
  const prevMonth = addMonths(today, -1).slice(0, 7);

  const thisMonth = React.useMemo(() => monthWatched(days, month), [days, month]);
  const lastMonth = React.useMemo(() => monthWatched(days, prevMonth), [days, prevMonth]);
  const streak = React.useMemo(() => watchStreak(days, today), [days, today]);

  // Runtime is optional, so hours only exist once a title carries one.
  const hours = Math.round((thisMonth.minutes / 60) * 10) / 10;

  const bits: string[] = [
    `${finished} ${finished === 1 ? "title" : "titles"} this year`,
  ];
  if (thisMonth.episodes > 0) bits.push(`${thisMonth.episodes} ep this month`);
  if (hours > 0) bits.push(`${hours}h watched`);
  if (streak.current > 0) bits.push(`${streak.current}-day streak`);

  const summary = finished > 0 || thisMonth.episodes > 0 || streak.current > 0
    ? bits.join(" · ")
    : "Finished titles, episodes and streak — nothing watched yet";

  return (
    <InsightsCard storageKey="humoyun.watch.insightsOpen" summary={summary} className={className}>
      <div className={cn("grid grid-cols-2 gap-x-6 gap-y-5", hours > 0 ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
        <VisuallyHidden>
          {`${finished} titles finished in ${yearOf(today)}. `}
          {`${thisMonth.episodes} episodes in ${monthName(today)}`}
          {hours > 0 ? `, ${hours} hours watched. ` : ". "}
          {`Current watch streak ${streak.current} days, best ${streak.best}.`}
        </VisuallyHidden>

        <Stat
          label="Finished"
          display={finished.toLocaleString()}
          positive={finished > 0}
          unit={finished === 1 ? "title" : "titles"}
          footnote={`In ${yearOf(today)}`}
        />
        <Stat
          label="Episodes"
          display={thisMonth.episodes.toLocaleString()}
          positive={thisMonth.episodes > 0}
          unit="watched"
          footnote={
            lastMonth.episodes > 0
              ? `${monthName(today)} · ${lastMonth.episodes} last month`
              : monthName(today)
          }
        />
        <Stat
          label="Streak"
          display={streak.current.toLocaleString()}
          positive={streak.current > 0}
          unit={streak.current === 1 ? "day" : "days"}
          footnote={streak.best > 0 ? `Best run ${streak.best} days` : "Days watched in a row"}
        />
        {hours > 0 && (
          <Stat
            label="Hours"
            display={String(hours)}
            positive
            unit="hours"
            footnote={`${monthName(today)} · ${thisMonth.activeDays} ${thisMonth.activeDays === 1 ? "day" : "days"}`}
          />
        )}
      </div>
    </InsightsCard>
  );
}

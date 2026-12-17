"use client";

import * as React from "react";
import { addMonths, monthName, todayISO } from "@/lib/date";
import { VisuallyHidden } from "@/components/ui/form";
import { Stat } from "@/components/books/reading-stats";
import { monthWatched, watchStreak, type WatchDay } from "@/components/watch/media-table";
import { InsightsCard } from "@/components/watch/watch-insights";

/**
 * The analysis layer of the shelf — videos finished this month, hours spent,
 * the streak — behind one line that already answers "how much am I watching?".
 * The queue is what the page is for; this supports it.
 */
export function YoutubeInsights({
  days, className,
}: {
  /** merged watch history across every video and playlist */
  days: WatchDay[];
  className?: string;
}) {
  const today = todayISO();
  const month = today.slice(0, 7);
  const prevMonth = addMonths(today, -1).slice(0, 7);

  const thisMonth = React.useMemo(() => monthWatched(days, month), [days, month]);
  const lastMonth = React.useMemo(() => monthWatched(days, prevMonth), [days, prevMonth]);
  const streak = React.useMemo(() => watchStreak(days, today), [days, today]);

  // Runtime is optional, so hours only exist once a video carries one.
  const hours = Math.round((thisMonth.minutes / 60) * 10) / 10;

  const bits: string[] = [];
  if (thisMonth.episodes > 0) {
    bits.push(`${thisMonth.episodes} ${thisMonth.episodes === 1 ? "video" : "videos"} this month`);
  }
  if (hours > 0) bits.push(`${hours}h watched`);
  if (streak.current > 0) bits.push(`${streak.current}-day streak`);

  const summary = bits.length
    ? bits.join(" · ")
    : "Videos, hours and streak — nothing ticked off yet";

  return (
    <InsightsCard storageKey="humoyun.youtube.insightsOpen" summary={summary} className={className}>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
        <VisuallyHidden>
          {`${thisMonth.episodes} videos finished in ${monthName(today)}`}
          {hours > 0 ? `, ${hours} hours watched. ` : ". "}
          {`Current watch streak ${streak.current} days, best ${streak.best}.`}
        </VisuallyHidden>

        <Stat
          label="Videos"
          display={thisMonth.episodes.toLocaleString()}
          positive={thisMonth.episodes > 0}
          unit="finished"
          footnote={
            lastMonth.episodes > 0
              ? `${monthName(today)} · ${lastMonth.episodes} last month`
              : monthName(today)
          }
        />
        <Stat
          label="Hours"
          display={hours > 0 ? String(hours) : "0"}
          positive={hours > 0}
          unit="watched"
          footnote={
            hours > 0
              ? `${monthName(today)} · ${thisMonth.activeDays} ${thisMonth.activeDays === 1 ? "day" : "days"}`
              : "Set a length to count hours"
          }
        />
        <Stat
          label="Streak"
          display={streak.current.toLocaleString()}
          positive={streak.current > 0}
          unit={streak.current === 1 ? "day" : "days"}
          footnote={streak.best > 0 ? `Best run ${streak.best} days` : "Days watched in a row"}
        />
      </div>
    </InsightsCard>
  );
}

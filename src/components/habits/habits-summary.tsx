"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { addDays, monthName, todayISO } from "@/lib/date";
import type { Habit, Tint } from "@/lib/types";
import { VisuallyHidden } from "@/components/ui/form";
import { FoldCard, useFold } from "@/components/ui/fold";
import {
  currentStreak, isComplete, perfectDaysThisMonth, scheduledOn, weekHabitDays,
  type Counts, type Skips, NO_COUNTS,
} from "./habit-utils";

/**
 * How it is going, folded.
 *
 * Today is the page; this is the month behind it, so it rests as one card
 * header and opens into the four numbers and the fortnight underneath them.
 */
export function HabitsSummary({
  habits, index, skipsOf, weekStart, className,
}: {
  habits: Habit[];
  index: Map<string, Counts>;
  skipsOf: (habitId: string) => Skips;
  weekStart: number;
  className?: string;
}) {
  const today = todayISO();
  const { open, setOpen } = useFold("humoyun.habits.summaryOpen");

  const month = React.useMemo(
    () => perfectDaysThisMonth(habits, index, weekStart, today, skipsOf),
    [habits, index, weekStart, today, skipsOf],
  );

  const week = React.useMemo(
    () => weekHabitDays(habits, index, today, weekStart),
    [habits, index, today, weekStart],
  );

  // Both of these walk every habit's whole history, so neither runs while the
  // section is closed.
  const longest = React.useMemo(() => {
    if (!open) return null;
    let best: { habit: Habit; streak: number } | null = null;
    for (const habit of habits) {
      const streak = currentStreak(habit, index.get(habit.id) ?? NO_COUNTS, skipsOf(habit.id), today, weekStart);
      if (!best || streak > best.streak) best = { habit, streak };
    }
    return best;
  }, [open, habits, index, skipsOf, today, weekStart]);

  const trail = React.useMemo(
    () => (open ? lastDays(habits, index, skipsOf, today, weekStart, 14) : []),
    [open, habits, index, skipsOf, today, weekStart],
  );

  return (
    <FoldCard
      title="Progress"
      meta={
        // The same figure and words as Today's Habits card footer, and short
        // enough to sit on one line beside the label.
        `${week.hit}/${week.target} this week · ` +
        `${month.perfect} perfect ${month.perfect === 1 ? "day" : "days"}`
      }
      open={open}
      onOpenChange={setOpen}
      className={className}
      data-tour="habits.progress"
      bodyClassName="px-4 pb-4 md:px-5 md:pb-5"
    >
      {/* Four across while the card spans a tablet-wide page; two by two on a
          phone and once it sits in the side column from 1180px. */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 pt-1 md:max-[1179px]:grid-cols-4">
        <Stat
          label="Active habits"
          value={habits.length}
          caption="Everything you're tracking"
        />
        <Stat
          label="This week"
          value={week.hit}
          suffix={`/ ${week.target}`}
          caption={week.target ? `${Math.round((week.hit / week.target) * 100)}% of the week's target` : "Nothing due this week"}
        />
        <Stat
          label="Perfect days"
          value={month.perfect}
          caption={`of ${month.tracked} tracked in ${monthName(today)}`}
        />
        <Stat
          label="Longest streak"
          value={longest?.streak ?? 0}
          suffix={longest?.streak === 1 ? "day" : "days"}
          caption={longest && longest.streak > 0 ? longest.habit.name : "Log a habit to start one"}
          tint={longest && longest.streak > 0 ? longest.habit.color : undefined}
        />
      </div>

      {/* `relative` anchors the VisuallyHidden summary; loose, it escapes the
          page's scroller and makes the whole document scrollable on iOS. */}
      <div className="relative mt-6 flex items-center gap-3">
        <span className="shrink-0 text-[12px] text-ink-3">Last 14 days</span>
        <div
          role="img"
          aria-describedby="habits-trail-summary"
          className="flex flex-1 items-end gap-[3px]"
        >
          {trail.map((day) => {
            const ratio = day.scheduled ? day.done / day.scheduled : 0;
            return (
              <span
                key={day.date}
                title={`${day.date} · ${day.done} of ${day.scheduled} done`}
                className="flex min-w-0 flex-1 items-end rounded-[2px] bg-active"
                style={{ height: 20 }}
              >
                <span
                  className="block w-full rounded-[2px] bg-ink transition-[height] duration-500 ease-[var(--ease-out-apple)]"
                  style={{
                    height: day.scheduled ? Math.max(3, ratio * 20) : 2,
                    opacity: day.scheduled ? 0.25 + 0.75 * ratio : 0.15,
                  }}
                />
              </span>
            );
          })}
        </div>
        <VisuallyHidden id="habits-trail-summary">
          {trail.map((d) => `${d.date}: ${d.done} of ${d.scheduled} done`).join(". ")}
        </VisuallyHidden>
      </div>
    </FoldCard>
  );
}

/** Scheduled-vs-done for each of the last `n` days, oldest first. */
function lastDays(
  habits: Habit[],
  index: Map<string, Counts>,
  skipsOf: (habitId: string) => Skips,
  today: string,
  weekStart: number,
  n: number,
) {
  const out: { date: string; done: number; scheduled: number }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(today, -i);
    const due = scheduledOn(habits, index, date, weekStart).filter((h) => !skipsOf(h.id).has(date));
    const done = due.filter((h) => isComplete(h, (index.get(h.id) ?? NO_COUNTS).get(date))).length;
    out.push({ date, done, scheduled: due.length });
  }
  return out;
}

function Stat({
  label, value, suffix, caption, tint,
}: {
  label: string;
  value: number;
  suffix?: string;
  caption: string;
  /** The habit the caption names — shown as its dot, the only colour here. */
  tint?: Tint;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] text-ink-3">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1.5">
        <span className="display-serif text-[22px] leading-none text-ink tnum">{value}</span>
        {suffix && <span className="text-[13px] text-ink-3 tnum">{suffix}</span>}
      </p>
      <p className="mt-1.5 flex items-baseline gap-1.5 text-[13px] leading-snug text-ink-3">
        {tint && (
          <span aria-hidden className={cn(`tint-${tint}`, "size-2 shrink-0 translate-y-[-1px] rounded-full")} style={{ background: "var(--tint)" }} />
        )}
        <span className="min-w-0 line-clamp-2">{caption}</span>
      </p>
    </div>
  );
}

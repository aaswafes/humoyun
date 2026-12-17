"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { dayName, weekDates } from "@/lib/date";
import {
  buildLogIndex, habitScheduledOn, habitStreakOn, isHabitComplete, weeklyTarget, NO_COUNTS,
} from "@/lib/habits";
import { Card, CardFooter, CardHeader, CARD_ROW_PX, EndLink } from "@/components/ui/card";
import { DayMark } from "@/components/habits/day-control";
import { weekHabitDays } from "@/components/habits/habit-utils";
import { RailEmpty, RailLink } from "./rail-card";

/**
 * Today's habits as a key–value card: the Habits page's own mark (an ink
 * square with a canvas tick when done, filling as a count climbs, an empty
 * box when not yet), the habit, and its value on the right: the streak once
 * it is kept ("21 days"), the count for a counted habit ("10/20"), or "Not
 * yet". A done habit's name steps back to ink-3, as on the Habits page. The
 * whole row logs one, as the old rail's checkbox did; on a done habit it
 * clears the day, and says so. The week's dots stepped down to a number:
 * each row's tooltip and label carry its week, and the footer the total.
 */
export function HabitsCard({ date, className }: { date: string; className?: string }) {
  const habits = useStore((s) => s.habits);
  const habitLogs = useStore((s) => s.habitLogs);
  const toggleHabit = useStore((s) => s.toggleHabit);
  const logHabit = useStore((s) => s.logHabit);
  const toast = useStore((s) => s.toast);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);

  const logIndex = React.useMemo(() => buildLogIndex(habitLogs), [habitLogs]);
  const week = React.useMemo(() => weekDates(date, weekStart), [date, weekStart]);

  const live = habits.filter((h) => !h.archived);
  const due = live
    .filter((h) => habitScheduledOn(h, date, logIndex.get(h.id) ?? NO_COUNTS, weekStart))
    .sort((a, b) => a.order_index - b.order_index);

  const countOf = (habitId: string) => logIndex.get(habitId)?.get(date) ?? 0;
  const completed = due.filter((h) => isHabitComplete(h, countOf(h.id))).length;

  // The week behind the day: how many scheduled days have actually landed.
  // The Habits page counts its week through the same helper, so the two agree.
  const weekTotals = weekHabitDays(live, logIndex, date, weekStart);

  return (
    <Card className={className} data-tour="today.habits">
      <CardHeader
        title="Habits"
        meta={due.length ? `${completed} of ${due.length}` : undefined}
        end={<EndLink href="/habits" aria-label="All habits">All</EndLink>}
      />

      <div className={cn("pb-2 pt-1.5", CARD_ROW_PX)}>
        {due.length === 0 ? (
          <RailEmpty action={<RailLink href="/habits">{habits.length ? "Open habits" : "Create a habit"}</RailLink>}>
            {habits.length
              ? `None of your habits fall on ${dayName(date)}.`
              : "Habits you keep here appear every morning they are due, with the streak you have going."}
          </RailEmpty>
        ) : (
          <ul>
            {due.map((habit, i) => {
              const counts = logIndex.get(habit.id) ?? NO_COUNTS;
              const count = countOf(habit.id);
              const complete = isHabitComplete(habit, count);
              const streak = habitStreakOn(habit, counts, date, weekStart);
              const hitThisWeek = week.filter((iso) => isHabitComplete(habit, counts.get(iso))).length;
              const target = weeklyTarget(habit);
              const counted = habit.target_count > 1;

              const value = counted
                ? `${count}/${habit.target_count}`
                : complete
                  ? streak > 0 ? `${streak} day${streak === 1 ? "" : "s"}` : "Done"
                  : "Not yet";

              return (
                <li key={habit.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={complete ? true : count > 0 ? "mixed" : false}
                    onClick={() => {
                      toggleHabit(habit.id, date);
                      // Clearing a finished count (8/8 to nothing) is one
                      // stray tap away, so it can be taken back.
                      if (complete && counted) {
                        toast({
                          title: `Cleared ${habit.name}`,
                          description: `${count}/${habit.target_count} today`,
                          action: { label: "Undo", run: () => logHabit(habit.id, date, count) },
                        });
                      }
                    }}
                    title={`${hitThisWeek} of ${target} this week${streak > 0 ? ` · ${streak} day streak` : ""}`}
                    aria-label={
                      (complete
                        ? `${habit.name}, done`
                        : `${habit.name}, ${count} of ${habit.target_count} today`) +
                      `, ${hitThisWeek} of ${target} this week` +
                      (streak > 0 ? `, ${streak} day streak` : "") +
                      (complete ? ". Clear today." : ". Log one.")
                    }
                    className={cn(
                      // The rules sit inside the row's inset, as in the
                      // reference: the hover runs edge to edge, the rule does not.
                      "group flex min-h-11 w-full cursor-pointer items-center px-[var(--row-px,8px)] text-left",
                      "transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover active:bg-active",
                      "touch:select-none",
                    )}
                  >
                    <span
                      className={cn(
                        "flex min-h-11 min-w-0 flex-1 items-center gap-3",
                        i > 0 && "border-t border-line-soft",
                      )}
                    >
                      <DayMark
                        state={complete ? "done" : count > 0 ? "partial" : "due"}
                        ratio={count / Math.max(1, habit.target_count)}
                        size={18}
                      />
                      <span className={cn("min-w-0 flex-1 truncate text-[14px]", complete ? "text-ink-3" : "text-ink")}>
                        {habit.name}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 text-[14px] tnum",
                          counted && "font-mono tracking-[-0.01em]",
                          complete || count > 0 ? "text-ink" : "text-ink-3",
                        )}
                      >
                        {value}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {live.length > 0 && weekTotals.target > 0 && (
        <CardFooter>
          <span className="font-medium text-ink">{weekTotals.hit}/{weekTotals.target}</span> this week
        </CardFooter>
      )}
    </Card>
  );
}

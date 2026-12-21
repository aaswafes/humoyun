"use client";

import * as React from "react";
import { Check, Minus, Moon, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, dayNameOf, formatDate, isToday } from "@/lib/date";
import { nextDueOn } from "@/lib/habits";
import type { Habit } from "@/lib/types";
import { countLabel, DAY_STATE_LABEL, type DayState, type WeekDay } from "./habit-utils";

/**
 * Logging one day of one habit.
 *
 * A habit with a target of 1 is a tick. A habit with a target above 1 is a
 * stepper, because "2 of 3 glasses" is a real state that a toggle throws away.
 * A rested day is neither — it says so, and one press takes it back.
 *
 * Done is ink, as everywhere in B: the habit's own colour is its dot, never
 * the fill of the control.
 */
export function DayControl({
  habit, date, count, skipped, onCount, onUnskip, size = "md", className,
}: {
  habit: Habit;
  date: string;
  count: number;
  skipped: boolean;
  onCount: (next: number) => void;
  onUnskip: () => void;
  size?: "sm" | "md";
  className?: string;
}) {
  const target = Math.max(1, habit.target_count);
  const complete = count >= target;
  const when = isToday(date) ? "today" : formatDate(date, { weekday: false });
  const box = size === "sm" ? "h-8" : "h-9";
  // Wide enough already; on touch it only needs height, and growing it
  // sideways would reach into its neighbours.
  const reach = "touch:relative touch-hit [--touch-hit:-8px_0px]";

  if (skipped) {
    return (
      <button
        type="button"
        onClick={onUnskip}
        aria-label={`${habit.name} is a rest day ${when}. Undo the rest day.`}
        className={cn(
          box,
          reach,
          "inline-flex items-center gap-1.5 rounded-md border border-dashed border-line-strong px-3",
          "text-[13px] font-medium text-ink-3 cursor-pointer transition-colors duration-150",
          "hover:border-ink-4 hover:text-ink active:translate-y-px",
          className,
        )}
      >
        <Moon className="size-3.5" />
        Rested
      </button>
    );
  }

  if (target === 1) {
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={complete}
        aria-label={`${habit.name} ${when}: ${complete ? "done" : "not logged"}`}
        onClick={() => onCount(complete ? 0 : 1)}
        className={cn(
          box,
          reach,
          "inline-flex items-center gap-2 rounded-md bg-control px-3 cursor-pointer",
          "text-[13px] font-medium text-ink transition-[background-color,transform] duration-150",
          "hover:bg-control-hover active:translate-y-px",
          className,
        )}
      >
        <DayMark state={complete ? "done" : "due"} size={16} />
        {complete ? "Done" : "Log"}
      </button>
    );
  }

  return (
    <div
      className={cn(
        box,
        "inline-flex items-center rounded-md border border-line-strong bg-raised",
        className,
      )}
    >
      <StepButton
        label={`Remove one from ${habit.name} ${when}`}
        disabled={count <= 0}
        onClick={() => onCount(count - 1)}
        side="left"
      >
        <Minus className="size-3.5" />
      </StepButton>
      <span
        aria-live="polite"
        aria-label={`${habit.name} ${when}: ${countLabel(habit, count)}`}
        className={cn(
          "min-w-[44px] text-center text-[13px] font-medium leading-none tnum",
          complete ? "text-ink" : "text-ink-2",
        )}
      >
        {count}<span className="text-ink-3">/{target}</span>
      </span>
      <StepButton
        label={`Add one to ${habit.name} ${when}`}
        disabled={count >= target * 3}
        onClick={() => onCount(count + 1)}
        side="right"
      >
        {complete ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
      </StepButton>
    </div>
  );
}

function StepButton({
  label, onClick, disabled, side, children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  side: "left" | "right";
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "grid h-full w-8 shrink-0 place-items-center text-ink-3 cursor-pointer touch:relative",
        "transition-colors duration-150 hover:bg-hover hover:text-ink",
        "disabled:pointer-events-none disabled:opacity-30",
        // 32px wide is a mouse size. On touch each end answers 6px further
        // out — into the count between them and past the control's own edge.
        "touch-hit [--touch-hit:-8px_-6px]",
        side === "left" ? "rounded-l-[5px]" : "rounded-r-[5px]",
      )}
    >
      {children}
    </button>
  );
}

/**
 * One day, drawn as a small square — the same mark as the prayer squares on
 * Today, so a week of habits and a week of prayers read alike. Shape carries
 * the state as much as tone does:
 *
 *   done     an ink square (with a tick when it is large enough to hold one)
 *   partial  an outline filling with ink from the bottom
 *   due      an ink-3 outline: today, still open
 *   missed   a fainter outline: it was due and passed
 *   future   a grey square, nothing to do yet
 *   skipped  a short dash: rested on purpose
 *   rest     a dot: not scheduled that day
 */
export function DayMark({
  state, ratio = 0, size = 12,
}: {
  state: DayState;
  /** How far a partial day got, 0–1. */
  ratio?: number;
  size?: number;
}) {
  const box = { width: size, height: size };
  const radius = size >= 16 ? "rounded-sm" : "rounded-[3px]";

  switch (state) {
    case "done":
      return (
        <span aria-hidden className={cn("grid shrink-0 place-items-center bg-ink text-canvas", radius)} style={box}>
          {size >= 16 && <Check className="size-3 stroke-[3.5]" />}
        </span>
      );
    case "partial":
      return (
        <span
          aria-hidden
          className={cn("relative shrink-0 overflow-hidden border-[1.5px] border-ink-3", radius)}
          style={box}
        >
          <span
            className="absolute inset-x-0 bottom-0 bg-ink transition-[height] duration-200 ease-[var(--ease-out-apple)]"
            style={{ height: `${Math.round(Math.max(0.2, Math.min(1, ratio)) * 100)}%` }}
          />
        </span>
      );
    case "due":
      return <span aria-hidden className={cn("shrink-0 border-[1.5px] border-ink-3", radius)} style={box} />;
    case "missed":
      return <span aria-hidden className={cn("shrink-0 border border-ink-4", radius)} style={box} />;
    case "future":
      return <span aria-hidden className={cn("shrink-0 bg-active", radius)} style={box} />;
    case "skipped":
      return (
        <span aria-hidden className="grid shrink-0 place-items-center" style={box}>
          <span className="h-[2px] w-2/3 rounded-full bg-ink-3" />
        </span>
      );
    default:
      return (
        <span aria-hidden className="grid shrink-0 place-items-center" style={box}>
          <span className="size-[3px] rounded-full bg-line-strong" />
        </span>
      );
  }
}

/**
 * Width of one day in the week strip, shared with the ledger's column header.
 * 32px on a phone, so seven days stay at least the 28px hit floor apart.
 */
export const WEEK_CELL = "w-8 md:w-7";

/**
 * The week at a glance: seven squares, one per day.
 *
 * With `onToggle`, each square is a button that logs or clears that day (a
 * future day is locked). Without it the strip is one image with a spoken
 * summary rather than seven unlabelled shapes.
 */
export function WeekSquares({
  habit, days, today, weekStart = 1, onToggle, labels, className,
}: {
  habit: Habit;
  days: WeekDay[];
  today: string;
  weekStart?: number;
  onToggle?: (day: WeekDay) => void;
  /** Day initials above the squares, for a strip with no column header over it. */
  labels?: boolean;
  className?: string;
}) {
  const ratioOf = (day: WeekDay) => Math.min(1, day.count / Math.max(1, habit.target_count));

  // On a day the habit is not due, the hover says when it next is, so a
  // Sunday-only habit reads "Not scheduled · next due Sun, 27 Dec" on a Tuesday.
  // Counted from the later of the hovered day and today, so a past rest day
  // points forward rather than at a day already gone.
  const doneToday = days.some((d) => d.date === today && d.state === "done");
  const firstOpen = doneToday ? addDays(today, 1) : today;
  const titleOf = (day: WeekDay) => {
    const base = `${formatDate(day.date, { weekday: true })} · ${DAY_STATE_LABEL[day.state]}`;
    if (day.state !== "rest") return base;
    const from = day.date > firstOpen ? day.date : firstOpen;
    const next = nextDueOn({ ...habit, archived: false }, from, weekStart);
    return next ? `${base} · next due ${formatDate(next, { weekday: true })}` : base;
  };

  if (!onToggle) {
    const spoken = days
      .map((day, i) => `${dayNameOf((weekStart + i) % 7, "short")} ${DAY_STATE_LABEL[day.state].toLowerCase()}`)
      .join(", ");
    return (
      <span role="img" aria-label={`This week: ${spoken}.`} className={cn("inline-flex", className)}>
        {days.map((day, i) => (
          <span
            key={day.date}
            title={titleOf(day)}
            className={cn(WEEK_CELL, "flex flex-col items-center gap-1")}
          >
            {labels && <DayInitial weekday={(weekStart + i) % 7} today={day.date === today} />}
            <span className="grid h-7 place-items-center">
              <DayMark state={day.state} ratio={ratioOf(day)} />
            </span>
          </span>
        ))}
      </span>
    );
  }

  return (
    <span role="group" aria-label={`${habit.name}, this week`} className={cn("inline-flex", className)}>
      {days.map((day, i) => {
        const locked = day.date > today;
        const done = day.state === "done";
        return (
          <span key={day.date} className={cn(WEEK_CELL, "flex flex-col items-center gap-1")}>
            {labels && <DayInitial weekday={(weekStart + i) % 7} today={day.date === today} />}
            <button
              type="button"
              disabled={locked}
              onClick={() => onToggle(day)}
              aria-label={`${formatDate(day.date)} · ${DAY_STATE_LABEL[day.state]}. ${locked ? "Not yet." : done ? "Clear." : "Mark done."}`}
              title={titleOf(day)}
              className={cn(
                "grid h-7 w-full place-items-center rounded-md transition-colors duration-150",
                // Seven across leave a phone ~24px a day: each answers a full
                // fingertip tall, and no wider than its own column.
                "touch:relative touch-hit [--touch-hit:-8px_0px]",
                locked ? "cursor-default" : "cursor-pointer hover:bg-hover active:translate-y-px",
              )}
            >
              <DayMark state={day.state} ratio={ratioOf(day)} />
            </button>
          </span>
        );
      })}
    </span>
  );
}

/** "M", "T"… — today's in ink, so the eye finds where the week is. */
export function DayInitial({ weekday, today }: { weekday: number; today: boolean }) {
  return (
    <span aria-hidden className={cn("text-[11px] leading-none", today ? "font-medium text-ink" : "text-ink-3")}>
      {dayNameOf(weekday, "min").slice(0, 1)}
    </span>
  );
}

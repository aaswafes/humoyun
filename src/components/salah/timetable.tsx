"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/date";
import { Card } from "@/components/ui/card";
import { durationWords } from "./countdown";

// =========================================================
// The timetable — the board of times by the mihrab, and the face of B.
//
// One card of slots: each a name, a clock time in display numerals and one
// line under it. The next one carries the accent twice (a 2px rule along its
// top and its "In 58 min") and nothing else on the board is blue. In a narrow
// box (a phone, a tablet's column, the Settings pane) six slots become a 3 × 2
// board and the numerals drop to 22px.
// =========================================================

export interface TimetableSlot {
  key: string;
  name: string;
  /** Minute of the day; it wraps, so tomorrow's 06:04 reads as 06:04. */
  min: number;
  /** The line under the time: a state, a note, or the countdown when next. */
  note: React.ReactNode;
  next?: boolean;
  /** A marker rather than a prayer (Sunrise): its time is set in grey. */
  quiet?: boolean;
  /** Makes the slot a button. */
  onPress?: () => void;
  /**
   * A prayer that cannot be logged yet: still a button, so focus stays put
   * when an early mark is cleared from it, but disabled, out of the tab
   * order and with nothing that looks pressable (see `beforeItsTime`).
   */
  locked?: boolean;
  label?: string;
}

/** "In 58 min", or "In 2h 14m" past the hour: the same words as every countdown. */
export function inMinutes(minutes: number): string {
  return `In ${durationWords(Math.max(0, Math.round(minutes)))}`;
}

/**
 * How the board sizes itself, by the width of its own box rather than the
 * viewport's: Today's board, Salah's and the narrow Settings pane each get
 * the layout their slots can hold. Below `big` the numerals drop to 22px and
 * the padding tightens, so "06:04" and "In jamaah" never clip in a 110px slot.
 * Whole class strings, so Tailwind can see every one of them.
 */
const SIZING = {
  6: {
    grid: "grid-cols-3 @min-[600px]:grid-cols-6",
    num: "text-[22px] leading-7 @min-[900px]:text-[30px] @min-[900px]:leading-9",
    pad: "px-3 pb-3.5 pt-3 @min-[900px]:px-5 @min-[900px]:pb-5 @min-[900px]:pt-4",
    gap: "mt-1.5 @min-[900px]:mt-2",
    note: "text-[13px] @min-[900px]:text-[14px]",
  },
  4: {
    grid: "grid-cols-2 @min-[440px]:grid-cols-4",
    num: "text-[22px] leading-7 @min-[600px]:text-[30px] @min-[600px]:leading-9",
    pad: "px-3 pb-3.5 pt-3 @min-[600px]:px-5 @min-[600px]:pb-5 @min-[600px]:pt-4",
    gap: "mt-1.5 @min-[600px]:mt-2",
    note: "text-[13px] @min-[600px]:text-[14px]",
  },
  3: {
    grid: "grid-cols-3",
    num: "text-[22px] leading-7 @min-[450px]:text-[30px] @min-[450px]:leading-9",
    pad: "px-3 pb-3.5 pt-3 @min-[450px]:px-5 @min-[450px]:pb-5 @min-[450px]:pt-4",
    gap: "mt-1.5 @min-[450px]:mt-2",
    note: "text-[13px] @min-[450px]:text-[14px]",
  },
} as const;

/**
 * A clock time at display size. With a 12-hour clock the AM/PM drops to the
 * meta size beside the numerals, so "12:20 PM" still fits a narrow slot. The
 * board passes the numeral size; on its own it is 30px.
 */
export function BoardTime({
  min, hour12, className, size = "text-[30px] leading-9",
}: { min: number; hour12: boolean; className?: string; size?: string }) {
  const text = formatTime(min, hour12);
  const [clock, suffix] = hour12 ? text.split(" ") : [text, undefined];
  return (
    <span className={cn("display-serif tnum whitespace-nowrap", size, className)}>
      <span>{clock}</span>
      {suffix && <span className="ml-1 font-sans text-[13px] tracking-normal text-ink-3">{suffix}</span>}
    </span>
  );
}

export function Timetable({
  slots, hour12, framed = true, className, ...rest
}: {
  slots: TimetableSlot[];
  hour12: boolean;
  /** A card of its own; unframed it is a band inside a card that has a header. */
  framed?: boolean;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLDivElement>, "className" | "children">) {
  const size = SIZING[slots.length === 6 ? 6 : slots.length === 4 ? 4 : 3];
  // The inner rules are the card's own border colour showing through a 1px
  // gap, so they stay right whether the board is 6 × 1 or 3 × 2.
  const board = (
    <div className={cn("grid gap-px bg-line", size.grid)}>
      {slots.map((slot) => {
        const body = (
          <>
            <span className={cn("block truncate text-[14px]", slot.next ? "font-medium text-ink" : "text-ink-2")}>
              {slot.name}
            </span>
            <BoardTime
              min={slot.min}
              hour12={hour12}
              size={size.num}
              className={cn("block", size.gap, slot.quiet ? "text-ink-3" : "text-ink")}
            />
            <span
              className={cn(
                "flex min-h-5 items-center gap-1.5",
                size.gap,
                size.note,
                slot.next ? "font-medium text-accent" : "text-ink-3",
              )}
            >
              {slot.note}
            </span>
          </>
        );
        const pad = cn("relative block w-full text-left", size.pad);
        return (
          <div key={slot.key} className="relative min-w-0 bg-raised">
            {slot.next && (
              <span aria-hidden className="absolute inset-x-0 top-0 z-[1] h-0.5 bg-accent" />
            )}
            {slot.locked ? (
              <button type="button" aria-label={slot.label} aria-disabled tabIndex={-1} className={pad}>
                {body}
              </button>
            ) : slot.onPress ? (
              <button
                type="button"
                onClick={slot.onPress}
                aria-label={slot.label}
                className={cn(
                  pad,
                  "cursor-pointer transition-[background-color] duration-150 ease-[var(--ease-out-apple)]",
                  "hover:bg-hover active:bg-active",
                  // Pressed over and over by a thumb; a press held a beat too
                  // long must not raise the iOS callout over the board.
                  "touch:select-none touch:[-webkit-touch-callout:none]",
                )}
              >
                {body}
              </button>
            ) : (
              <div className={pad}>{body}</div>
            )}
          </div>
        );
      })}
    </div>
  );

  // The outer box is the container the slots size themselves by; the grid
  // inside it is what draws the rules. Framed, the box is the kit's card: on
  // its raised ground the border and rules are the same shade as every other
  // card's, where over the bare canvas they came out a step darker.
  const box = cn("@container min-w-0", framed ? "overflow-hidden" : "border-y border-line", className);
  return framed ? (
    <Card as="div" {...rest} className={box}>{board}</Card>
  ) : (
    <div {...rest} className={box}>{board}</div>
  );
}

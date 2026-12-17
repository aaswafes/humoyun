"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/date";

// =========================================================
// The timetable — the board of times by the mihrab, and the face of B.
//
// One card of slots: each a name, a clock time in display numerals and one
// line under it. The next one carries the accent twice (a 2px rule along its
// top and its "In 58 min") and nothing else on the board is blue. On a phone
// six slots become a 3 × 2 board and the numerals drop to 22px.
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
  label?: string;
}

/** "In 58 min", or "In 2h 14m" past the hour. */
export function inMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `In ${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `In ${h}h ${r}m` : `In ${h}h`;
}

/**
 * A clock time at display size. With a 12-hour clock the AM/PM drops to the
 * meta size beside the numerals, so "12:20 PM" still fits a phone's slot.
 */
export function BoardTime({ min, hour12, className }: { min: number; hour12: boolean; className?: string }) {
  const text = formatTime(min, hour12);
  const [clock, suffix] = hour12 ? text.split(" ") : [text, undefined];
  return (
    <span className={cn("display-serif tnum whitespace-nowrap leading-9 max-md:leading-7", className)}>
      <span className="text-[30px] max-md:text-[22px]">{clock}</span>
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
  const cols = slots.length;
  return (
    <div
      {...rest}
      // The inner rules are the card's own border colour showing through a
      // 1px gap, so they stay right whether the board is 6 × 1 or 3 × 2.
      className={cn(
        "grid gap-px bg-line",
        framed ? "overflow-hidden rounded-lg border border-line" : "border-y border-line",
        cols === 6 ? "grid-cols-3 md:grid-cols-6" : cols === 4 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-3",
        className,
      )}
    >
      {slots.map((slot) => {
        const body = (
          <>
            <span className={cn("block text-[14px]", slot.next ? "font-medium text-ink" : "text-ink-2")}>
              {slot.name}
            </span>
            <BoardTime
              min={slot.min}
              hour12={hour12}
              className={cn("mt-2 block max-md:mt-1.5", slot.quiet ? "text-ink-3" : "text-ink")}
            />
            <span
              className={cn(
                "mt-2 flex min-h-5 items-center gap-1.5 text-[14px] max-md:mt-1.5 max-md:text-[13px]",
                slot.next ? "font-medium text-accent" : "text-ink-3",
              )}
            >
              {slot.note}
            </span>
          </>
        );
        const pad = "relative block w-full px-5 pb-5 pt-4 text-left max-md:px-3 max-md:pb-3.5 max-md:pt-3";
        return (
          <div key={slot.key} className="relative min-w-0 bg-raised">
            {slot.next && (
              <span aria-hidden className="absolute inset-x-0 top-0 z-[1] h-0.5 bg-accent" />
            )}
            {slot.onPress ? (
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
}

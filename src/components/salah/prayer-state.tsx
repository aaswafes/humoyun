"use client";

import * as React from "react";
import { Check, Clock, Minus, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import type { PrayerStatus } from "@/lib/types";
import { HANDLED } from "./salah-stats";

/** The states `cyclePrayer` walks through, in the order it walks them. */
export const PRAYER_CYCLE: PrayerStatus[] = ["none", "prayed", "jamaah", "qadha"];

/** Everything that can be set by hand, including the two the cycle skips. */
export const ALL_STATUSES: PrayerStatus[] = ["none", "jamaah", "prayed", "late", "qadha", "missed"];

/** Statuses that count as dealt with. Qadha is handled, not a failure. */
export const HANDLED_STATUSES: PrayerStatus[] = HANDLED;

interface StateStyle {
  label: string;
  meaning: string;
  icon: React.ComponentType<{ className?: string }> | null;
  /** the round marker beside a prayer's name */
  chip: string;
  /** the word beneath the prayer name */
  text: string;
  /** the fill in a stacked composition bar */
  bar: string;
}

// Design B: done is ink. A prayer prayed is an ink check in a ring, jamaah
// the same check on a grey disc, and the states in between step down through
// the greys. The one colour left is danger, on Missed alone: it is the only state
// still owed, so the only one that asks for something. The shapes and words
// carry every state on their own; nothing is told by colour alone.
export const PRAYER_STATE: Record<PrayerStatus, StateStyle> = {
  none: {
    label: "Not marked",
    meaning: "Nothing recorded yet",
    icon: null,
    chip: "border border-dashed border-line-strong text-ink-4",
    text: "text-ink-3",
    bar: "bg-hover",
  },
  prayed: {
    label: "Prayed",
    meaning: "Prayed on time, alone",
    icon: Check,
    chip: "border border-line-strong text-ink",
    text: "text-ink",
    bar: "bg-ink-3",
  },
  jamaah: {
    label: "Jamaah",
    meaning: "Prayed in congregation",
    icon: Check,
    chip: "bg-active text-ink",
    text: "text-ink",
    bar: "bg-ink",
  },
  qadha: {
    // Made up afterwards is handled, not a failure — so it is grey, never
    // amber, anywhere the user reads their own day.
    label: "Qadha",
    meaning: "Made up afterwards",
    icon: RotateCcw,
    chip: "bg-hover text-ink-3",
    text: "text-ink-3",
    bar: "bg-line-strong",
  },
  late: {
    label: "Late",
    meaning: "Prayed near the end of its window",
    icon: Clock,
    chip: "bg-hover text-ink-3",
    text: "text-ink-3",
    bar: "bg-ink-4",
  },
  missed: {
    label: "Missed",
    meaning: "Not prayed and not yet made up",
    icon: Minus,
    chip: "bg-danger-soft text-danger",
    text: "text-danger",
    bar: "bg-danger",
  },
};

/** The word a timetable slot shows under its time: jamaah reads "In jamaah". */
export const SLOT_WORD: Record<PrayerStatus, string> = {
  none: "Not marked",
  prayed: "Prayed",
  jamaah: "In jamaah",
  qadha: "Qadha",
  late: "Late",
  missed: "Missed",
};

/** Round marker — the icon carries the state, the fill only reinforces it. */
export function StateMark({
  status, className, size = 22,
}: {
  status: PrayerStatus;
  className?: string;
  size?: number;
}) {
  const state = PRAYER_STATE[status];
  const Icon = state.icon;
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className={cn(
        "grid shrink-0 place-items-center rounded-full",
        "transition-[background-color,color,border-color] duration-200 ease-[var(--ease-out-apple)]",
        state.chip,
        className,
      )}
    >
      {Icon && <Icon className={cn(size >= 22 ? "size-3" : "size-2.5", "stroke-[2.75]")} />}
    </span>
  );
}

/**
 * Month-grid mark. Each state has its own silhouette — a check, a disc, a
 * ring, a diamond, a dashed ring, a speck — so the grid reads without colour.
 */
export function StateDot({ status, dim }: { status: PrayerStatus; dim?: boolean }) {
  const base = cn("block shrink-0", dim && "opacity-35");

  switch (status) {
    case "jamaah":
      return <Check aria-hidden className={cn(base, "size-3 stroke-[3] text-ink")} />;
    case "prayed":
      return <span aria-hidden className={cn(base, "size-[7px] rounded-full bg-ink")} />;
    case "late":
      return <span aria-hidden className={cn(base, "size-[8px] rounded-full border-[1.5px] border-ink-2")} />;
    case "qadha":
      return <span aria-hidden className={cn(base, "size-[7px] rotate-45 rounded-[1.5px] bg-ink-3")} />;
    case "missed":
      return <span aria-hidden className={cn(base, "size-[8px] rounded-full border-[1.5px] border-dashed border-danger")} />;
    default:
      return <span aria-hidden className={cn(base, "size-[4px] rounded-full bg-line-strong")} />;
  }
}

export function StateLegend({
  className, statuses = PRAYER_CYCLE,
}: {
  className?: string;
  statuses?: PrayerStatus[];
}) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-3.5 gap-y-1.5", className)}>
      {statuses.map((status) => (
        <li key={status} className="flex items-center gap-1.5 text-[12px] text-ink-3">
          <StateDot status={status} />
          <span title={PRAYER_STATE[status].meaning}>{PRAYER_STATE[status].label}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Every state, set directly. The tap-to-cycle shortcut only walks four of
 * them; Late and Missed need somewhere honest to live. A row of plain
 * buttons, the chosen one grey: selection is never blue in B.
 */
export function StatusPicker({
  status, onPick, label, className,
}: {
  status: PrayerStatus;
  onPick: (next: PrayerStatus) => void;
  /** Prayer name, so each button reads as a full sentence to a screen reader. */
  label: string;
  className?: string;
}) {
  return (
    // Six buttons wrapped 2-3-1 on a phone; two even columns read as one control.
    <div
      role="group"
      aria-label={`${label} status`}
      className={cn("flex flex-wrap gap-1 touch:gap-2 max-sm:grid max-sm:grid-cols-2", className)}
    >
      {ALL_STATUSES.map((option) => {
        const state = PRAYER_STATE[option];
        const active = option === status;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(option)}
            title={state.meaning}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium",
              // Wrapped buttons sit 4px apart, too close to borrow a touch-hit
              // without it landing on the neighbour, so on touch they grow.
              "touch:h-10 touch:px-3 touch:text-[14px] max-sm:justify-start max-sm:whitespace-nowrap",
              "transition-[background-color,border-color,color,transform] duration-150 ease-[var(--ease-out-apple)]",
              "active:translate-y-px",
              active
                ? "border-transparent bg-active text-ink"
                : "border-line text-ink-2 hover:bg-hover hover:text-ink",
            )}
          >
            <StateMark status={option} size={16} />
            {state.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A 100% stacked bar of statuses. The bar is decoration — the numbers it
 * stands for are always spelled out beside it by `CompositionLegend`.
 */
export function CompositionBar({
  counts, order, className, height = 8,
}: {
  counts: Record<PrayerStatus, number>;
  order: PrayerStatus[];
  className?: string;
  height?: number;
}) {
  const total = order.reduce((sum, key) => sum + counts[key], 0);
  if (!total) {
    return <div className={cn("w-full rounded-xs bg-hover", className)} style={{ height }} aria-hidden />;
  }
  return (
    <div
      aria-hidden
      // A 1px gap of the card's own white keeps neighbouring greys apart.
      className={cn("flex w-full gap-px overflow-hidden rounded-xs bg-raised", className)}
      style={{ height }}
    >
      {order.map((key) => {
        const value = counts[key];
        if (!value) return null;
        return (
          <div
            key={key}
            title={`${PRAYER_STATE[key].label}: ${value}`}
            className={PRAYER_STATE[key].bar}
            style={{ width: `${(value / total) * 100}%` }}
          />
        );
      })}
    </div>
  );
}

/** The bar in words: its swatch, the name and the count. Never colour on its own. */
export function CompositionLegend({
  counts, order, className,
}: {
  counts: Record<PrayerStatus, number>;
  order: PrayerStatus[];
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", className)}>
      {order.map((key) => (
        <li key={key} className="flex items-center gap-1.5 text-[13px] text-ink-3">
          <span aria-hidden className={cn("size-2 shrink-0 rounded-xs", PRAYER_STATE[key].bar)} />
          <span>{PRAYER_STATE[key].label}</span>
          <span className="tnum font-medium text-ink">{counts[key]}</span>
        </li>
      ))}
    </ul>
  );
}

"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { dayName, dayNumber, isToday, monthName } from "@/lib/date";

/**
 * A group header inside the list card: a ledger header row, the card's inset,
 * a `line` rule under it. It sticks to the top of the page while its rows
 * scroll under it, on the card's own white so nothing shows through. Inside a
 * virtualised list the sticky trick cannot work — the rows are absolutely
 * positioned — so it can be turned off.
 */
export function StickyHeader({
  children, className, sticky = true,
}: {
  children: React.ReactNode;
  className?: string;
  sticky?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex min-h-9 items-center gap-2.5 border-b border-line bg-raised px-[var(--row-px,6px)]",
        sticky && "sticky top-0 z-10",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * A day in Upcoming: the day number in mono, then the weekday and month.
 * Today's number takes the accent — today's date is one of its few jobs.
 */
export function DayHeader({
  iso, done, total, action, collapsed, onToggle, dropActive,
}: {
  iso: string;
  done: number;
  total: number;
  action?: React.ReactNode;
  collapsed?: boolean;
  onToggle?: () => void;
  dropActive?: boolean;
}) {
  const today = isToday(iso);
  const label = today ? "Today" : dayName(iso, "long");

  return (
    // Under a dragged task the whole header greys, as a tray target does.
    <StickyHeader className={cn("min-h-10", dropActive && "bg-active")}>
      {onToggle ? (
        <button
          onClick={onToggle}
          aria-expanded={!collapsed}
          // 40px of header; a fingertip reaches a little past it, up and down.
          className="relative -ml-1 flex min-w-0 items-center gap-2 rounded-md py-1 pl-1 pr-1.5 text-left cursor-pointer hover:bg-hover transition-colors touch-hit [--touch-hit:-4px_0px]"
        >
          <ChevronRight
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-ink-3 transition-transform duration-200",
              !collapsed && "rotate-90",
            )}
          />
          <DayLabel iso={iso} label={label} today={today} />
        </button>
      ) : (
        <div className="flex min-w-0 items-center gap-2">
          <DayLabel iso={iso} label={label} today={today} />
        </div>
      )}

      <div className="flex-1" />
      {total > 0 && (
        <span className="shrink-0 text-[13px] text-ink-3 tnum">
          {done}/{total}
        </span>
      )}
      {action}
    </StickyHeader>
  );
}

function DayLabel({ iso, label, today }: { iso: string; label: string; today: boolean }) {
  return (
    <span className="flex min-w-0 items-baseline gap-2">
      <span
        className={cn(
          "w-[18px] shrink-0 text-right font-mono text-[14px] font-medium tnum",
          today ? "text-accent" : "text-ink",
        )}
      >
        {dayNumber(iso)}
      </span>
      <span className="text-[14px] font-medium text-ink">{label}</span>
      <span className="truncate text-[13px] text-ink-3">{monthName(iso, true)}</span>
    </span>
  );
}

/**
 * Plain label header — the overdue pin and the grouped lists. A ledger
 * column header's voice: 12px, sentence case, ink-3. A list grouped by date
 * can carry ten of these at once; they read as structure, not as content.
 * The danger tone colours the count only.
 */
export function LabelHeader({
  title, count, tone = "default", action, sticky = true, meta,
}: {
  title: string;
  count?: number;
  tone?: "default" | "danger";
  action?: React.ReactNode;
  sticky?: boolean;
  meta?: React.ReactNode;
}) {
  return (
    <StickyHeader sticky={sticky}>
      <span className="truncate text-[12px] text-ink-3">{title}</span>
      {count !== undefined && (
        <span className={cn("shrink-0 text-[12px] tnum", tone === "danger" ? "text-danger" : "text-ink-3")}>
          {count}
        </span>
      )}
      {meta}
      <div className="flex-1" />
      {action}
    </StickyHeader>
  );
}

/** Collapsible section header — the archive's weeks. */
export function CollapsibleHeader({
  title, count, open, onToggle, meta, action, tone = "default", sticky = true,
}: {
  title: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  meta?: React.ReactNode;
  action?: React.ReactNode;
  tone?: "default" | "danger";
  sticky?: boolean;
}) {
  return (
    <StickyHeader sticky={sticky} className="min-h-10">
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="relative -ml-1 flex min-w-0 items-center gap-2 rounded-md py-1 pl-1 pr-1.5 text-left cursor-pointer hover:bg-hover transition-colors touch-hit [--touch-hit:-4px_0px]"
      >
        <ChevronRight
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-ink-3 transition-transform duration-200",
            open && "rotate-90",
          )}
        />
        <span className="truncate text-[14px] font-medium text-ink">{title}</span>
        {count !== undefined && (
          <span className={cn("shrink-0 text-[13px] tnum", tone === "danger" ? "text-danger" : "text-ink-3")}>
            {count}
          </span>
        )}
      </button>
      {meta}
      <div className="flex-1" />
      {action}
    </StickyHeader>
  );
}

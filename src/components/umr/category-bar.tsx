"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import {
  MINUTES_IN_DAY, UMR_CATEGORIES, UMR_META, sumTotals, type UmrCategory, type UmrTotals,
} from "@/lib/umr";
import { fmtMin, pct } from "./derive";

// =========================================================
// The one picture the section is about: a length of time, cut into the six
// kinds of living. The stacked bar is the compact form (Today's rail); the
// ledger is the full one, on the Umr page.
//
// The category's tint is the data here, so it is the one place on these
// surfaces a bar is coloured. Everything around it stays grey.
// =========================================================

/** The 8px mark that stands for a kind everywhere: a dot in its tint. */
export function KindDot({ category, className }: { category: UmrCategory; className?: string }) {
  return (
    <span
      className={cn(`tint-${UMR_META[category].tint}`, "size-2 shrink-0 rounded-full", className)}
      style={{ background: "var(--tint)" }}
      aria-hidden
    />
  );
}

/** Recorded but uncategorised: hatched, so it reads as unknown rather than as a seventh kind. */
const HATCH = "repeating-linear-gradient(45deg, var(--ink-4) 0 2px, transparent 2px 5px)";

export interface BarProps {
  totals: UmrTotals;
  /** recorded but uncategorised — drawn hatched, never silently dropped */
  unassigned?: number;
  /**
   * Draw against the whole window rather than against what was recorded, so
   * the hours nothing knows about stay visible as empty space. That honesty
   * is the point: a bar that always fills would say the day was fully known.
   */
  capacity?: number;
  height?: number;
  className?: string;
  onSelect?: (category: UmrCategory) => void;
}

export function CategoryBar({
  totals, unassigned = 0, capacity, height = 10, className, onSelect,
}: BarProps) {
  const accounted = sumTotals(totals) + unassigned;
  const span = Math.max(accounted, capacity ?? 0, 1);

  const parts = UMR_CATEGORIES
    .filter((c) => totals[c] > 0)
    .map((c) => ({ key: c as string, category: c, minutes: totals[c] }));

  return (
    <div
      className={cn("flex w-full overflow-hidden rounded-full bg-active", className)}
      style={{ height }}
      role="img"
      aria-label={
        accounted > 0
          ? `${fmtMin(accounted)} recorded: ${parts.map((p) => `${UMR_META[p.category].label} ${fmtMin(p.minutes)}`).join(", ")}`
          : "Nothing recorded"
      }
    >
      {parts.map((p) => {
        const width = `${(p.minutes / span) * 100}%`;
        const title = `${UMR_META[p.category].label} · ${fmtMin(p.minutes)} · ${pct(p.minutes / Math.max(1, accounted))} of what was recorded`;
        return onSelect ? (
          <button
            key={p.key}
            type="button"
            title={title}
            aria-label={title}
            onClick={() => onSelect(p.category)}
            style={{ width, background: "var(--tint)" }}
            className={cn(`tint-${UMR_META[p.category].tint}`, "h-full cursor-pointer transition-opacity hover:opacity-80")}
          />
        ) : (
          <span
            key={p.key}
            title={title}
            style={{ width, background: "var(--tint)" }}
            className={cn(`tint-${UMR_META[p.category].tint}`, "h-full")}
          />
        );
      })}

      {unassigned > 0 && (
        <span
          title={`Uncategorised · ${fmtMin(unassigned)}`}
          style={{ width: `${(unassigned / span) * 100}%`, backgroundImage: HATCH }}
          className="h-full opacity-50"
        />
      )}
    </div>
  );
}

/** One kind's share of the day, as a bar on an `active` track. */
function RowBar({
  minutes, capacity, category, label,
}: {
  minutes: number;
  capacity: number;
  category: UmrCategory | null;
  label: string;
}) {
  // A sliver stays visible for a few minutes, so "a little" never reads as none.
  const width = minutes > 0 ? Math.max((minutes / capacity) * 100, 0.8) : 0;
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-active"
      role="img"
      aria-label={`${label}: ${fmtMin(minutes)} of ${fmtMin(capacity)}`}
    >
      <div
        className={cn(category && `tint-${UMR_META[category].tint}`, "h-full rounded-full", !category && "opacity-60")}
        style={{
          width: `${width}%`,
          ...(category ? { background: "var(--tint)" } : { backgroundImage: HATCH }),
        }}
      />
    </div>
  );
}

/**
 * The day as a ledger: one row per kind, always in the same order, with its
 * minutes in mono on the right. This is the only place on the Umr page the six
 * kinds are listed — the bar, the key and the figures that used to say the
 * same thing three times are this one table now.
 *
 * Each bar is drawn against the whole 24 hours, not against what was
 * recorded, so the hours nothing knows about read as empty track instead of
 * being normalised away.
 */
export function CategoryLedger({
  totals, unassigned = 0, capacity = MINUTES_IN_DAY, className,
}: {
  totals: UmrTotals;
  unassigned?: number;
  capacity?: number;
  className?: string;
}) {
  const accounted = sumTotals(totals) + unassigned;

  const head = "text-[12px] font-normal text-ink-3";
  // Kind · bar · share · time. On a phone the share goes (it is derived; the
  // minutes are the fact) and the bar narrows to a gauge.
  const grid =
    "grid grid-cols-[minmax(0,1fr)_56px_64px] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_minmax(0,28%)_48px_72px] xl:grid-cols-[minmax(0,1fr)_minmax(0,34%)_48px_72px]";
  const row = cn(grid, "min-h-11 px-5 py-2 max-md:min-h-14 max-md:px-4");

  return (
    <div className={className}>
      <div className={cn(grid, "h-9 border-b border-line px-5 max-md:px-4")} aria-hidden>
        <span className={head}>Kind</span>
        <span className={head}>
          <span className="max-md:hidden">Of 24 hours</span>
          <span className="md:hidden">Of 24h</span>
        </span>
        <span className={cn(head, "text-right max-md:hidden")}>Share</span>
        <span className={cn(head, "text-right")}>Time</span>
      </div>

      <ul className="divide-y divide-line-soft">
        {UMR_CATEGORIES.map((c) => {
          const meta = UMR_META[c];
          const minutes = totals[c];
          return (
            <li key={c} title={`${meta.label} — ${meta.gloss}: ${meta.examples}`} className={row}>
              <span className="flex min-w-0 items-center gap-2.5">
                <KindDot category={c} />
                <span className="flex min-w-0 items-baseline gap-2 max-md:flex-col max-md:gap-0">
                  <span className="shrink-0 text-[14px] font-medium text-ink">{meta.label}</span>
                  <span className="truncate text-[13px] text-ink-3">{meta.gloss}</span>
                </span>
              </span>
              <RowBar minutes={minutes} capacity={capacity} category={c} label={meta.label} />
              <span className="text-right text-[13px] text-ink-3 tnum max-md:hidden">
                {accounted > 0 ? pct(minutes / accounted) : "—"}
              </span>
              <span
                className={cn(
                  "text-right font-mono text-[14px] tnum",
                  minutes > 0 ? "text-ink" : "text-ink-3",
                )}
              >
                {fmtMin(minutes)}
              </span>
            </li>
          );
        })}

        {unassigned > 0 && (
          <li className={row}>
            <span className="flex min-w-0 items-center gap-2.5">
              {/* Hollow: a kind not yet said, the same mark the entry list uses. */}
              <span className="size-2 shrink-0 rounded-full border-[1.5px] border-ink-3" aria-hidden />
              <span className="flex min-w-0 items-baseline gap-2 max-md:flex-col max-md:gap-0">
                <span className="shrink-0 text-[14px] font-medium text-ink-2">Uncategorised</span>
                <span className="truncate text-[13px] text-ink-3">recorded, kind not said</span>
              </span>
            </span>
            <RowBar minutes={unassigned} capacity={capacity} category={null} label="Uncategorised" />
            <span className="text-right text-[13px] text-ink-3 tnum max-md:hidden">
              {pct(unassigned / Math.max(1, accounted))}
            </span>
            <span className="text-right font-mono text-[14px] text-ink tnum">{fmtMin(unassigned)}</span>
          </li>
        )}
      </ul>
    </div>
  );
}

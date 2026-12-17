"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, formatDate } from "@/lib/date";
import { Button, IconButton, Progress, Segmented } from "@/components/ui/primitives";
import { MiniEmpty, VisuallyHidden } from "@/components/ui/form";
import { groupNumber, shortNumber, type ZikrItem } from "./zikr-data";
import { Card, CardHeader } from "@/components/ui/card";
import {
  heatGrid, historyRows, PERIOD_LABELS, perZikrBetween, rangeFor,
  type Period, type ZikrStats,
} from "./zikr-stats";

const PERIODS: Period[] = ["week", "month", "year", "all"];
const HISTORY_PAGE = 14;

/**
 * The record.
 *
 * Four questions in the order people ask them: how much this week, how much
 * this month, how the year looks, and what it all comes to. Nothing here is a
 * grade — a quiet week is a fact about a week, not a failure, so none of it is
 * coloured like a warning.
 */
export function ZikrReport({
  stats, today, items, weekStart,
}: {
  stats: ZikrStats;
  today: string;
  items: ZikrItem[];
  weekStart: number;
}) {
  const [period, setPeriod] = React.useState<Period>("week");
  const [offset, setOffset] = React.useState(0);
  const [shown, setShown] = React.useState(HISTORY_PAGE);

  const byId = React.useMemo(
    () => Object.fromEntries(items.map((i) => [i.id, i])) as Record<string, ZikrItem>,
    [items],
  );
  // A count outlives the button that made it, on purpose: deleting a zikr
  // must never quietly subtract from a total that was true.
  const labelOf = (id: string) => byId[id]?.label ?? "Deleted zikr";
  const tintOf = (id: string) => byId[id]?.tint ?? "slate";

  const range = React.useMemo(
    () => rangeFor(stats, period, offset, today, weekStart),
    [stats, period, offset, today, weekStart],
  );

  const scoped = React.useMemo(
    () => perZikrBetween(stats, range.from, range.to),
    [stats, range.from, range.to],
  );

  const ranked = React.useMemo(
    () => Object.entries(scoped.perZikr)
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count),
    [scoped.perZikr],
  );

  const history = React.useMemo(
    () => historyRows(stats, range.from, range.to),
    [stats, range.from, range.to],
  );

  if (stats.total === 0) {
    return (
      <MiniEmpty className="px-4 py-10 md:px-5">
        Press a button and the record starts here — the week, the month, the year, and what it all comes to.
      </MiniEmpty>
    );
  }

  const top = ranked[0]?.count ?? 0;
  const perDay = scoped.days ? Math.round(scoped.total / scoped.days) : 0;

  return (
    <div className="px-4 pb-5 pt-4 md:px-5">
      <header className="flex flex-wrap items-center gap-2">
        <Segmented
          value={period}
          onChange={(next) => { setPeriod(next); setOffset(0); setShown(HISTORY_PAGE); }}
          options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))}
        />
        {/* Beside four segments and two arrows a phone has ~60px left for the
            range, so there it takes its own line under the controls. */}
        <p className="min-w-0 flex-1 truncate text-[14px] text-ink-3 max-sm:order-last max-sm:basis-full">
          {range.label}
        </p>
        {period !== "all" && (
          <div className="flex items-center gap-0.5 max-sm:ml-auto">
            <IconButton label="Previous" onClick={() => setOffset(offset - 1)}>
              <ChevronLeft />
            </IconButton>
            <IconButton label="Next" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}>
              <ChevronRight />
            </IconButton>
          </div>
        )}
        {offset !== 0 && (
          <Button size="sm" variant="ghost" onClick={() => setOffset(0)}>Now</Button>
        )}
      </header>

      <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-1">
        <p className="flex items-baseline gap-2">
          <span className="display-serif tnum text-[32px] leading-none text-ink">
            {groupNumber(scoped.total)}
          </span>
          <span className="text-[14px] text-ink-3">recorded</span>
        </p>
        <p className="flex-1 pb-0.5 text-[13px] leading-relaxed text-ink-3">
          across <span className="tnum font-medium text-ink">{groupNumber(scoped.days)}</span>{" "}
          {scoped.days === 1 ? "day" : "days"}
          {perDay > 0 && (
            <> · <span className="tnum">{groupNumber(perDay)}</span> on a day you counted</>
          )}
        </p>
      </div>

      <Bars buckets={range.buckets} period={period} />

      {/* Which ones: a ledger, the bar in ink and the zikr's own colour kept
          to the dot by its name — the dot is how the board names it too. */}
      <section className="mt-6 border-t border-line-soft pt-4">
        <p className="text-[13px] font-medium text-ink-2">Which ones</p>
        {ranked.length === 0 ? (
          <MiniEmpty className="py-6">Nothing recorded in this stretch.</MiniEmpty>
        ) : (
          <>
            <div
              aria-hidden
              className="mt-2 grid h-9 grid-cols-[minmax(0,1fr)_72px_48px] items-center gap-x-3 border-b border-line text-[12px] text-ink-3 sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)_88px_56px]"
            >
              <span>Zikr</span>
              <span className="max-sm:hidden">Share</span>
              <span className="text-right">Count</span>
              <span className="text-right">%</span>
            </div>
            <ul className="divide-y divide-line-soft">
              {ranked.map((row) => (
                <li
                  key={row.id}
                  className="grid min-h-11 grid-cols-[minmax(0,1fr)_72px_48px] items-center gap-x-3 py-2 sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)_88px_56px]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span aria-hidden className={`tint-${tintOf(row.id)} size-2 shrink-0 rounded-full bg-[var(--tint)]`} />
                    <span className="truncate text-[14px] text-ink">{labelOf(row.id)}</span>
                  </span>
                  <span className="max-sm:hidden">
                    <Progress value={row.count} max={top || 1} height={4} />
                  </span>
                  <span className="tnum text-right text-[14px] text-ink">{groupNumber(row.count)}</span>
                  <span className="tnum text-right text-[13px] text-ink-3">
                    {Math.round((row.count / (scoped.total || 1)) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <Heatmap perDay={stats.perDay} today={today} weekStart={weekStart} />

      <section className="mt-6 border-t border-line-soft pt-4">
        <p className="text-[13px] font-medium text-ink-2">History</p>
        {history.length === 0 ? (
          <MiniEmpty className="py-6">No day in this stretch holds anything.</MiniEmpty>
        ) : (
          <>
            <div
              aria-hidden
              className="mt-2 flex h-9 items-center gap-3 border-b border-line text-[12px] text-ink-3"
            >
              <span className="flex-1">Day</span>
              <span>Total</span>
            </div>
            <ul className="divide-y divide-line-soft">
              {history.slice(0, shown).map((row) => (
                <li key={row.date} className="flex min-h-14 items-center gap-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium text-ink">
                      {formatDate(row.date, { year: true })}
                    </span>
                    <span className="block text-[13px] leading-relaxed text-ink-3">
                      {Object.entries(row.counts)
                        .sort((a, b) => b[1] - a[1])
                        .map(([id, n]) => `${labelOf(id)} ${groupNumber(n)}`)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="tnum shrink-0 text-[14px] font-medium text-ink">{groupNumber(row.total)}</span>
                </li>
              ))}
            </ul>
            {history.length > shown && (
              <Button size="sm" variant="ghost" className="mt-2" onClick={() => setShown(shown + HISTORY_PAGE)}>
                Show {Math.min(HISTORY_PAGE, history.length - shown)} more
              </Button>
            )}
          </>
        )}
      </section>
    </div>
  );
}

// ---------------------------------------------------------
// Bars — days, months or years, depending on the period
// ---------------------------------------------------------

function Bars({
  buckets, period,
}: {
  buckets: { key: string; label: string; count: number }[];
  period: Period;
}) {
  const peak = Math.max(1, ...buckets.map((b) => b.count));
  const summaryId = `zikr-bars-${period}`;
  // A month draws thirty-one bars; labelling every one turns the axis to mush.
  const crowded = buckets.length > 16;

  return (
    <section className="mt-4">
      <div className="flex items-end gap-[3px]" role="img" aria-describedby={summaryId}>
        {buckets.map((bucket, i) => (
          <div key={bucket.key} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            {!crowded && (
              <span className="tnum text-[12px] text-ink-3">
                {bucket.count > 0 ? shortNumber(bucket.count) : ""}
              </span>
            )}
            <span
              title={`${bucket.label} — ${groupNumber(bucket.count)}`}
              className="flex h-20 w-full items-end overflow-hidden rounded-xs bg-hover"
            >
              <span
                className="w-full bg-ink transition-[height] duration-300 ease-[var(--ease-out-apple)]"
                style={{ height: `${(bucket.count / peak) * 100}%` }}
              />
            </span>
            <span className="tnum truncate text-[12px] text-ink-3">
              {crowded && i % 2 === 1 ? "" : bucket.label}
            </span>
          </div>
        ))}
      </div>
      <VisuallyHidden id={summaryId}>
        {buckets.map((b) => `${b.label}: ${b.count}`).join(", ")}.
      </VisuallyHidden>
    </section>
  );
}

// ---------------------------------------------------------
// The year, one square per day
// ---------------------------------------------------------

const WEEKS = 53;

/** Four steps, because five is more than an eye reads off a legend. */
function levelOf(count: number, busy: number): number {
  if (count <= 0) return 0;
  if (count >= busy) return 4;
  const ratio = count / busy;
  if (ratio > 0.6) return 3;
  if (ratio > 0.3) return 2;
  return 1;
}

// One painted token at four opacities, so both themes are handled by the
// token rather than by a second palette. Ink, not accent: a year of counts is
// history, and the accent is kept for now and next.
const LEVEL_OPACITY = [0, 0.22, 0.45, 0.72, 1] as const;

function Swatch({ level, className }: { level: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("block size-[11px] rounded-[2px]", level === 0 && "bg-hover", className)}
      style={level ? { background: "var(--ink)", opacity: LEVEL_OPACITY[level] } : undefined}
    />
  );
}

function Heatmap({
  perDay, today, weekStart,
}: {
  perDay: Map<string, number>;
  today: string;
  weekStart: number;
}) {
  const grid = React.useMemo(() => heatGrid(perDay, today, WEEKS, weekStart), [perDay, today, weekStart]);

  // The scale is set by a busy day rather than the best day ever: one
  // extraordinary sitting would otherwise flatten a year to the palest step.
  const busy = React.useMemo(() => {
    const counts = [...perDay.values()].filter((n) => n > 0).sort((a, b) => a - b);
    if (!counts.length) return 1;
    return Math.max(1, counts[Math.floor(counts.length * 0.75)]);
  }, [perDay]);

  const summaryId = "zikr-heat-summary";

  return (
    <section className="mt-6 border-t border-line-soft pt-4">
      <p className="text-[13px] font-medium text-ink-2">The last year</p>
      {/* A year is wider than a phone or an iPad's column, so it scrolls
          inside its own box. RTL on that box makes the scroll start at the
          right-hand end — this week, not last November — with the weeks inside
          still left to right. The strip is exactly as wide as its weeks there
          (w-max): anything past its right edge would sit on RTL's unscrollable
          side. The page body's 1120px cap keeps the column narrower than the
          year, so the strip never ends up right-aligned instead. */}
      <div className="mt-3 overflow-x-auto overscroll-x-contain pb-1 max-md:[direction:rtl] touch:[direction:rtl]">
        <div
          className="flex min-w-[560px] gap-[3px] max-md:w-max max-md:[direction:ltr] touch:w-max touch:[direction:ltr]"
          role="img"
          aria-describedby={summaryId}
        >
          {grid.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-[3px]">
              {week.days.map((day, di) => (
                <span
                  key={di}
                  title={day ? `${formatDate(day.date, { year: true })} — ${groupNumber(day.count)}` : undefined}
                  className={cn("block size-[11px]", !day && "opacity-0")}
                >
                  <Swatch
                    level={day ? levelOf(day.count, busy) : 0}
                    className={day?.date === today ? "ring-1 ring-ink ring-offset-1 ring-offset-raised" : undefined}
                  />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1.5 text-[12px] text-ink-3">
        <span>Less</span>
        {LEVEL_OPACITY.map((_, level) => (
          <Swatch key={level} level={level} />
        ))}
        <span>More</span>
      </div>

      <VisuallyHidden id={summaryId}>
        A year of daily totals, ending today. The darkest squares are days above {groupNumber(busy)}.
      </VisuallyHidden>
    </section>
  );
}

// ---------------------------------------------------------
// The rail
// ---------------------------------------------------------

/**
 * The long view, as a key–value card: the one big figure, then each fact a
 * row with its value on the right.
 */
export function ZikrLifetime({ stats, today }: { stats: ZikrStats; today: string }) {
  const last30 = React.useMemo(
    () => perZikrBetween(stats, addDays(today, -29), today).total,
    [stats, today],
  );
  const perDay = stats.activeDays ? Math.round(stats.total / stats.activeDays) : 0;
  const days = (n: number) => `${groupNumber(n)} ${n === 1 ? "day" : "days"}`;

  return (
    <Card>
      <CardHeader title="Lifetime" />
      <div className="px-4 pt-3 md:px-5">
        <p className="display-serif tnum text-[32px] leading-none text-ink">{groupNumber(stats.total)}</p>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
          recorded in all
          {stats.firstDate && <> since {formatDate(stats.firstDate, { year: true })}</>}
        </p>
      </div>

      <dl className="mt-3 divide-y divide-line-soft border-t border-line-soft">
        <Row label="Streak" value={days(stats.streak)} />
        <Row label="Longest" value={days(stats.longestStreak)} />
        <Row label="Days counted" value={groupNumber(stats.activeDays)} />
        <Row label="Usual day" value={groupNumber(perDay)} />
        <Row label="Last 30 days" value={groupNumber(last30)} />
        <Row
          label="Best day"
          value={stats.bestDay ? groupNumber(stats.bestDay.count) : "—"}
          note={stats.bestDay ? formatDate(stats.bestDay.date) : undefined}
        />
      </dl>
    </Card>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-4 py-2 md:px-5">
      <dt className="min-w-0 flex-1 text-[14px] text-ink-2">{label}</dt>
      <dd className="text-right">
        <span className="tnum block text-[14px] font-medium text-ink">{value}</span>
        {note && <span className="block text-[12px] text-ink-3">{note}</span>}
      </dd>
    </div>
  );
}

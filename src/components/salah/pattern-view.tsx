"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import {
  addDays, addMonths, daysBetween, dayNameOf, dayNumber, endOfMonth, formatDate,
  monthName, startOfMonth, weekday, weekDates, yearOf,
} from "@/lib/date";
import { PRAYER_LABELS, PRAYER_NAMES, type PrayerStatus } from "@/lib/types";
import { Button, IconButton, Segmented } from "@/components/ui/primitives";
import { MiniEmpty, VisuallyHidden } from "@/components/ui/form";
import {
  CompositionBar, CompositionLegend, PRAYER_STATE, StateMark,
} from "./prayer-state";
import { Card, CardHeader } from "@/components/ui/card";
import {
  COMPOSITION, countsFor, countsTotal, dailyHandled, handledOf,
  perPrayerCounts, statusAt, statusIndex,
} from "./salah-stats";
import { beforeItsTime } from "./before-its-time";
import type { TimesTriple } from "./windows";

type Range = "week" | "month";

/**
 * The shape of a stretch of days: how much was jamaah, how much was alone,
 * how much was made up afterwards. No target, no grade — just the pattern,
 * drawn in ink and greys.
 */
export function PatternView({
  today, t, nowMin, className,
}: {
  today: string;
  /** The page's clock, so a day picked out of the strip keeps to the board's rule. */
  t: TimesTriple;
  nowMin: number;
  className?: string;
}) {
  const prayers = useStore((s) => s.prayers);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);

  const [range, setRange] = React.useState<Range>("week");
  const [offset, setOffset] = React.useState(0);
  const [picked, setPicked] = React.useState<string | null>(null);

  const dates = React.useMemo(() => {
    if (range === "week") return weekDates(addDays(today, offset * 7), weekStart);
    const month = startOfMonth(addMonths(today, offset));
    return daysBetween(month, endOfMonth(month));
  }, [range, offset, today, weekStart]);

  const label = React.useMemo(() => {
    if (range === "week") {
      const start = dates[0];
      const end = dates[dates.length - 1];
      return `${formatDate(start, { weekday: false })} – ${formatDate(end, { weekday: false })}`;
    }
    return `${monthName(dates[0])} ${yearOf(dates[0])}`;
  }, [range, dates]);

  const index = React.useMemo(() => statusIndex(prayers), [prayers]);
  const elapsed = React.useMemo(() => dates.filter((d) => d <= today), [dates, today]);
  const counts = React.useMemo(() => countsFor(index, elapsed), [index, elapsed]);
  const per = React.useMemo(() => perPrayerCounts(index, elapsed), [index, elapsed]);
  const daily = React.useMemo(() => dailyHandled(index, dates), [index, dates]);

  // Selection is derived, so moving the range never leaves a stale day behind.
  const selected = picked && dates.includes(picked) ? picked : null;

  const total = countsTotal(counts);
  const handled = handledOf(counts);
  const rate = total ? Math.round((handled / total) * 100) : 0;
  const summaryId = "salah-pattern-summary";

  return (
    <Card className={className}>
      <CardHeader
        title="Pattern"
        meta={label}
        end={
          <>
            {offset !== 0 && (
              <Button size="sm" variant="ghost" onClick={() => setOffset(0)}>
                {range === "week" ? "This week" : "This month"}
              </Button>
            )}
            <Segmented
              value={range}
              onChange={(v) => { setRange(v); setOffset(0); }}
              options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]}
            />
            <IconButton label={range === "week" ? "Previous week" : "Previous month"} onClick={() => setOffset(offset - 1)}>
              <ChevronLeft />
            </IconButton>
            <IconButton
              label={range === "week" ? "Next week" : "Next month"}
              disabled={offset >= 0}
              onClick={() => setOffset(offset + 1)}
            >
              <ChevronRight />
            </IconButton>
          </>
        }
      />

      {elapsed.length === 0 ? (
        <MiniEmpty className="px-4 py-8 md:px-5">Nothing has happened in this stretch yet.</MiniEmpty>
      ) : (
        <div className="px-4 pb-5 pt-4 md:px-5">
          {/* The tab's headline: one 32px figure, then the same stretch in words. */}
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <p className="flex items-baseline gap-2">
              <span className="display-serif tnum text-[32px] leading-none text-ink">{rate}%</span>
              <span className="text-[14px] text-ink-3">recorded</span>
            </p>
            <p className="pb-0.5 text-[13px] text-ink-3">
              <span className="tnum font-medium text-ink">{handled}</span> of <span className="tnum">{total}</span>{" "}
              prayers across <span className="tnum">{elapsed.length}</span> {elapsed.length === 1 ? "day" : "days"}
            </p>
          </div>

          <CompositionBar className="mt-4" counts={counts} order={COMPOSITION} height={8} />
          <CompositionLegend className="mt-2.5" counts={counts} order={COMPOSITION} />

          <VisuallyHidden id={summaryId}>
            {label}: {COMPOSITION.map((k) => `${counts[k]} ${PRAYER_STATE[k].label}`).join(", ")}.
          </VisuallyHidden>

          {/* Day by day — the height is what was recorded, the ink foot is jamaah. */}
          <div className="mt-6 border-t border-line-soft pt-4">
            <p className="text-[13px] font-medium text-ink-2">
              Day by day <span className="font-normal text-ink-3">· ink is jamaah, grey the rest</span>
            </p>
            <div
              role="group"
              aria-label="Prayers recorded each day"
              aria-describedby={summaryId}
              className="mt-3 flex items-end gap-[3px]"
            >
              {daily.map((day) => {
                const future = day.date > today;
                const other = day.handled - day.jamaah;
                const isSelected = day.date === selected;
                return (
                  <button
                    key={day.date}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${formatDate(day.date)} — ${day.handled} of 5 recorded, ${day.jamaah} in jamaah`}
                    onClick={() => setPicked(isSelected ? null : day.date)}
                    // The whole column is the target; the bar inside stays a
                    // slim column, so a week of seven is not seven slabs.
                    className={cn(
                      "group flex h-14 flex-1 cursor-pointer justify-center rounded-xs",
                      "transition-opacity duration-150 ease-[var(--ease-out-apple)]",
                      future && "opacity-40",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-full w-full max-w-7 flex-col justify-end overflow-hidden rounded-xs bg-hover",
                        "transition-[box-shadow] duration-150 group-hover:bg-active",
                        isSelected && "ring-2 ring-ink ring-offset-1 ring-offset-raised",
                      )}
                    >
                      <span className="w-full bg-ink-4" style={{ height: `${(other / 5) * 100}%` }} />
                      <span className="w-full bg-ink" style={{ height: `${(day.jamaah / 5) * 100}%` }} />
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 flex gap-[3px]">
              {daily.map((day, i) => (
                <span
                  key={day.date}
                  className={cn(
                    "tnum flex-1 text-center text-[12px]",
                    day.date === today ? "font-semibold text-ink" : "text-ink-3",
                  )}
                >
                  {range === "week"
                    ? dayNameOf(weekday(day.date), "min")
                    : i % 5 === 0 || day.date === today
                      ? dayNumber(day.date)
                      : ""}
                </span>
              ))}
            </div>
          </div>

          {selected && <DayDetail date={selected} today={today} t={t} nowMin={nowMin} index={index} />}

          {/* Per prayer — the ledger that shows which one carries the qadha. */}
          <div className="mt-6 border-t border-line-soft pt-4">
            <p className="text-[13px] font-medium text-ink-2">By prayer</p>
            <div className="mt-2">
              <div
                aria-hidden
                className="grid h-9 grid-cols-[72px_minmax(0,1fr)] items-center gap-x-3 border-b border-line text-[12px] text-ink-3 md:grid-cols-[88px_minmax(0,1fr)_repeat(3,72px)_104px]"
              >
                <span>Prayer</span>
                <span>Share</span>
                <span className="text-right max-md:hidden">Jamaah</span>
                <span className="text-right max-md:hidden">Alone</span>
                <span className="text-right max-md:hidden">Qadha</span>
                <span className="text-right max-md:hidden">Not recorded</span>
              </div>
              <ul className="divide-y divide-line-soft">
                {PRAYER_NAMES.map((name) => {
                  const c = per[name];
                  const t = countsTotal(c);
                  const words = `${c.jamaah} jamaah, ${c.prayed + c.late} alone, ${c.qadha} qadha, ${t - handledOf(c)} not recorded`;
                  return (
                    <li
                      key={name}
                      className="grid min-h-11 grid-cols-[72px_minmax(0,1fr)] items-center gap-x-3 py-2 md:grid-cols-[88px_minmax(0,1fr)_repeat(3,72px)_104px]"
                    >
                      <span className="text-[14px] font-medium text-ink">
                        {PRAYER_LABELS[name]}
                        <span className="sr-only">: {words}</span>
                      </span>
                      <span aria-hidden className="min-w-0">
                        <CompositionBar counts={c} order={COMPOSITION} height={6} />
                        <span className="mt-1.5 block text-[13px] text-ink-3 md:hidden">
                          <span className="tnum text-ink">{c.jamaah}</span> jamaah ·{" "}
                          <span className="tnum text-ink">{c.prayed + c.late}</span> alone ·{" "}
                          <span className="tnum text-ink">{c.qadha}</span> qadha ·{" "}
                          <span className="tnum text-ink">{t - handledOf(c)}</span> not recorded
                        </span>
                      </span>
                      <span aria-hidden className="tnum text-right text-[14px] text-ink max-md:hidden">{c.jamaah}</span>
                      <span aria-hidden className="tnum text-right text-[14px] text-ink max-md:hidden">{c.prayed + c.late}</span>
                      <span aria-hidden className="tnum text-right text-[14px] text-ink max-md:hidden">{c.qadha}</span>
                      <span aria-hidden className="tnum text-right text-[14px] text-ink-3 max-md:hidden">{t - handledOf(c)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

/**
 * A day pulled out of the strip, still editable — backfilling is the point.
 * Only what has happened can be backfilled, though: a prayer whose time has
 * not come, on a later day or later today, keeps to the board's rule.
 */
function DayDetail({
  date, today, t, nowMin, index,
}: {
  date: string;
  today: string;
  t: TimesTriple;
  nowMin: number;
  index: Map<string, PrayerStatus>;
}) {
  const cyclePrayer = useStore((s) => s.cyclePrayer);
  const setPrayer = useStore((s) => s.setPrayer);
  // Each day is held against its own times. Today's and yesterday's are the
  // page's (an Isha after midnight is still to come in the small hours); any
  // other day is wholly past or wholly to come, whatever start it is given.
  const own = date === addDays(today, -1) ? t.prev : t.today;

  return (
    // Set apart by a rule, not a box: a card holds rows, never another surface.
    <div className="anim-fade mt-4 border-t border-line-soft pt-3">
      <p className="text-[14px] font-medium text-ink">{formatDate(date, { year: true })}</p>
      <div className="mt-2 flex flex-wrap gap-1.5 touch:gap-2">
        {PRAYER_NAMES.map((name) => {
          const status = statusAt(index, date, name);
          const named = `${PRAYER_LABELS[name]} on ${formatDate(date)}`;
          const early = beforeItsTime({ date, today, nowMin, at: own[name], status, name: named });
          const locked = !!early && !early.clears;
          const chip = cn(
            "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px]",
            "touch:h-10 touch:px-3 touch:text-[14px]",
          );
          const face = (
            <>
              <StateMark status={status} size={16} />
              <span className="font-medium text-ink">{PRAYER_LABELS[name]}</span>
              <span className={status === "missed" ? "text-danger" : "text-ink-3"}>
                {locked ? (
                  early.note
                ) : (
                  <>
                    {PRAYER_STATE[status].label}
                    {early && <> · {early.note}</>}
                  </>
                )}
              </span>
            </>
          );

          // Nothing to press until its time comes: the same chip, with no
          // border to read as a button and nothing behind it. Still the same
          // button, disabled, so clearing an early mark from the keyboard
          // leaves focus on it (see `beforeItsTime`).
          return (
            <button
              key={name}
              type="button"
              onClick={locked ? undefined : () => (early ? setPrayer(date, name, "none") : cyclePrayer(date, name))}
              aria-label={early?.label ?? `${named}, ${PRAYER_STATE[status].label}. Activate to cycle.`}
              aria-disabled={locked || undefined}
              tabIndex={locked ? -1 : undefined}
              className={cn(
                chip,
                locked
                  ? "border-transparent"
                  : cn(
                      "cursor-pointer border-line",
                      "transition-[background-color,transform] duration-150 ease-[var(--ease-out-apple)]",
                      "hover:bg-hover active:translate-y-px",
                    ),
              )}
            >
              {face}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[13px] text-ink-3">Tap to cycle once its time has come. Qadha counts as handled.</p>
    </div>
  );
}

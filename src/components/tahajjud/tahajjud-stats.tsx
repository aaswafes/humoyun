"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import {
  addDays, dayNameOf, daysBetween, formatDate, formatTime, monthName, startOfWeek, weekday,
} from "@/lib/date";
import { Button } from "@/components/ui/primitives";
import { MiniEmpty, VisuallyHidden } from "@/components/ui/form";
import { Fold, useFold } from "@/components/ui/fold";
import { currentStreak, summarize, type TahajjudNight } from "./night-data";
import { Card, CardHeader } from "@/components/ui/card";

const WEEKS = 53;
const HISTORY_PAGE = 30;

/**
 * Tahajjud's own numbers, kept apart from the five on purpose: a night prayer
 * is voluntary, so nothing here is a score or a debt — only what was kept,
 * how often, and when.
 */
export function TahajjudStats({
  current, index, weekStart,
}: {
  current: string;
  index: Map<string, TahajjudNight>;
  weekStart: number;
}) {
  const hour12 = useStore((s) => s.hour12);
  const { open: historyOpen, setOpen: setHistoryOpen } = useFold("humoyun.salah.tahajjud.history", false);
  const [shown, setShown] = React.useState(HISTORY_PAGE);
  const summaryId = React.useId();
  const yearRef = React.useRef<HTMLDivElement>(null);

  // The night in play may simply not be logged yet; it only counts once it is.
  const settled = index.has(current) ? current : addDays(current, -1);
  const keys = React.useMemo(() => [...index.keys()].sort(), [index]);
  const first = keys[0] ?? null;

  const month = React.useMemo(() => summarize(index, daysBetween(addDays(settled, -29), settled)), [index, settled]);
  const lifetime = React.useMemo(
    () => (first && first <= settled ? summarize(index, daysBetween(first, settled)) : null),
    [index, first, settled],
  );
  const streak = React.useMemo(() => currentStreak(index, current), [index, current]);

  // Every weekday's share is out of how many of that weekday there have been
  // since the first kept night — not since the account was made.
  const weekdayRows = React.useMemo(() => {
    if (!lifetime || !first) return [];
    const seen = Array.from({ length: 7 }, () => 0);
    daysBetween(first, settled).forEach((d) => { seen[weekday(d)] += 1; });
    return Array.from({ length: 7 }, (_, i) => {
      const wd = (i + weekStart) % 7;
      return { wd, kept: lifetime.byWeekday[wd], of: seen[wd] };
    });
  }, [lifetime, first, settled, weekStart]);

  const weeks = React.useMemo(() => {
    const start = startOfWeek(addDays(current, -(WEEKS - 1) * 7), weekStart);
    return Array.from({ length: WEEKS }, (_, w) =>
      Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)),
    );
  }, [current, weekStart]);
  const yearKept = weeks.flat().filter((d) => index.has(d)).length;

  // When the year is wider than the screen, open on the recent weeks rather
  // than on a year ago. Where it fits, there is nothing to scroll.
  const hasNights = !!lifetime;
  React.useLayoutEffect(() => {
    const el = yearRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [hasNights]);

  // The toggle that fills this in sits right above it, so a short line is
  // enough — a full empty state would only repeat that button.
  if (!lifetime) {
    return (
      <Card>
        <CardHeader title="Your nights" />
        <MiniEmpty className="px-4 pb-5 pt-2 text-left md:px-5">
          No nights recorded yet. Mark one above and the count starts here — how often, how many
          rakat, and which nights you tend to wake.
        </MiniEmpty>
      </Card>
    );
  }

  const strongest = [...weekdayRows].sort((a, b) => b.kept / Math.max(1, b.of) - a.kept / Math.max(1, a.of))[0];
  const tiles = [
    {
      label: "Last 30 nights",
      value: String(month.nights),
      sub: `of 30 · ${Math.round((month.nights / 30) * 100)}%`,
    },
    {
      label: "In a row",
      value: String(streak),
      sub: `longest run ${lifetime.longest}`,
    },
    {
      label: "Rakat a night",
      value: lifetime.avgRakat == null ? "—" : (Math.round(lifetime.avgRakat * 10) / 10).toString(),
      sub: lifetime.counted ? `${lifetime.rakat} in all` : "no counts written down",
    },
    {
      label: "Usually rise at",
      value: lifetime.typical == null ? "—" : formatTime(lifetime.typical, hour12),
      sub: lifetime.timed ? `middle of ${lifetime.timed} timed ${lifetime.timed === 1 ? "night" : "nights"}` : "add a time to a night",
    },
  ];

  const history = [...keys].reverse();

  return (
    <Card>
      <CardHeader
        title="Your nights"
        meta={<>since {formatDate(first as string, { year: true })} · never counted into the five</>}
      />

      {/* Four figures on one band, split by rules like the timetable above.
          Card stats, 22px: the board is the tab's one hero. */}
      <section
        aria-label="Tahajjud at a glance"
        className="mt-4 grid grid-cols-2 gap-px border-y border-line bg-line md:grid-cols-4"
      >
        {tiles.map((tile) => (
          <div key={tile.label} className="min-w-0 bg-raised px-4 pb-4 pt-3.5 md:px-5">
            <p className="text-[14px] text-ink-2">{tile.label}</p>
            <p className="display-serif tnum mt-2 text-[22px] leading-none text-ink">{tile.value}</p>
            <p className="tnum mt-2 truncate text-[13px] text-ink-3">{tile.sub}</p>
          </div>
        ))}
      </section>

      <section className="px-4 pt-5 md:px-5">
        <h3 className="text-[14px] font-medium text-ink">The last year</h3>
        <p className="mt-1 text-[13px] text-ink-3">
          <span className="tnum font-medium text-ink">{yearKept}</span> {yearKept === 1 ? "night" : "nights"} kept
          across <span className="tnum">{WEEKS}</span> weeks.
        </p>
        <VisuallyHidden id={summaryId}>
          {yearKept} nights kept in the last {WEEKS} weeks, {lifetime.nights} since the first one on {formatDate(first as string)}.
        </VisuallyHidden>

        {/* Wide on purpose: on a phone it scrolls inside its own box and the page stays put. */}
        <div ref={yearRef} className="mt-4 overflow-x-auto overscroll-x-contain pb-1">
          <div role="img" aria-describedby={summaryId} className="flex w-max gap-[3px]">
            <div className="mr-1.5 flex flex-col gap-[3px] pt-[18px]">
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} className="h-[11px] text-[11px] leading-[11px] text-ink-3">
                  {i % 2 ? dayNameOf((i + weekStart) % 7, "short") : ""}
                </span>
              ))}
            </div>
            {weeks.map((week) => {
              const opensMonth = week.find((d) => d.endsWith("-01"));
              return (
                <div key={week[0]} className="flex flex-col gap-[3px]">
                  <span className="h-[15px] w-[11px] overflow-visible whitespace-nowrap text-[11px] leading-[15px] text-ink-3">
                    {opensMonth ? monthName(opensMonth, true) : ""}
                  </span>
                  {week.map((day) => {
                    const kept = index.get(day);
                    const future = day > current;
                    return (
                      <span
                        key={day}
                        title={future ? undefined : `${formatDate(day)} · ${kept ? `kept${kept.rakat ? `, ${kept.rakat} rakat` : ""}` : "not kept"}`}
                        className={cn(
                          "size-[11px] rounded-xs",
                          kept ? "bg-ink" : future ? "bg-transparent" : "bg-hover",
                          day === current && "ring-1 ring-ink-3",
                        )}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mt-5 border-t border-line-soft px-4 pt-5 md:px-5">
        <h3 className="text-[14px] font-medium text-ink">Which nights you rise</h3>
        <p className="mt-1 text-[13px] text-ink-3">
          {strongest && strongest.kept > 0 ? (
            <>
              Most often the night into {dayNameOf(strongest.wd, "long")}, counting since{" "}
              {formatDate(first as string)}.
            </>
          ) : (
            <>Counting since {formatDate(first as string)}.</>
          )}
        </p>
        <ul className="mt-3 max-w-[560px] divide-y divide-line-soft">
          {weekdayRows.map((row) => {
            const pct = row.of ? Math.round((row.kept / row.of) * 100) : 0;
            return (
              <li key={row.wd} className="grid min-h-10 grid-cols-[48px_minmax(0,1fr)_104px] items-center gap-3">
                <span className="text-[14px] text-ink">{dayNameOf(row.wd, "short")}</span>
                <span className="h-1 overflow-hidden rounded-full bg-active" aria-hidden>
                  <span className="block h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
                </span>
                <span className="tnum text-right text-[14px] text-ink">
                  {row.kept} of {row.of} <span className="text-[13px] text-ink-3">· {pct}%</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-5 px-4 pb-2 md:px-5">
        <Fold
          heading="h2"
          label="Every night recorded"
          summary={
            <>
              <span className="tnum">{lifetime.nights}</span> since {formatDate(first as string, { year: true })}
            </>
          }
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          className="border-t border-line-soft"
          bodyClassName="pb-5 pt-1"
        >
          <ul className="max-w-[560px] divide-y divide-line-soft">
            {history.slice(0, shown).map((date) => {
              const night = index.get(date) as TahajjudNight;
              return (
                <li key={date} className="flex min-h-11 items-center justify-between gap-3 text-[14px]">
                  <span className="text-ink">{formatDate(date, { year: date.slice(0, 4) !== current.slice(0, 4) })}</span>
                  <span className="tnum text-ink-3">
                    {night.rakat != null ? `${night.rakat} rakat` : "—"}
                    {night.at != null && (
                      <> · <span className="font-mono">{formatTime(night.at, hour12)}</span></>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {history.length > shown && (
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setShown(shown + HISTORY_PAGE)}>
              Show <span className="tnum">{Math.min(HISTORY_PAGE, history.length - shown)}</span> more
            </Button>
          )}
        </Fold>
      </div>
    </Card>
  );
}

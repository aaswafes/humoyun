"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, daysBetween, formatDuration, formatRange, formatTime } from "@/lib/date";
import { PRAYER_LABELS, type PrayerName } from "@/lib/types";
import { Segmented } from "@/components/ui/primitives";
import { MiniEmpty } from "@/components/ui/form";
import { CompositionBar } from "./prayer-state";
import { COMPOSITION, buildInsights, extremes, lagStats, statusIndex, type Counts } from "./salah-stats";
import { partOfDay, prayerWindows, windowLength, type TimesTriple } from "./windows";
import { Card, CardFooter, CardHeader } from "@/components/ui/card";

const SPANS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;

/**
 * Which prayer slips, and when in the day it happens. Written to be read
 * once and acted on — never to hand out a score, and never in a warning
 * colour: this is information, not an emergency.
 */
export function PrayerInsights({ today, t, className }: { today: string; t: TimesTriple; className?: string }) {
  const prayers = useStore((s) => s.prayers);
  const hour12 = useStore((s) => s.hour12);
  const profile = useStore((s) => s.profile);
  const [span, setSpan] = React.useState<"30" | "90">("30");

  const days = Number(span);
  const dates = React.useMemo(() => daysBetween(addDays(today, -(days - 1)), today), [today, days]);
  const index = React.useMemo(() => statusIndex(prayers), [prayers]);

  const config = React.useMemo(
    () => ({
      latitude: profile?.latitude ?? 0,
      longitude: profile?.longitude ?? 0,
      method: profile?.calc_method ?? "MuslimWorldLeague",
      madhab: profile?.madhab ?? "hanafi",
    }),
    [profile?.latitude, profile?.longitude, profile?.calc_method, profile?.madhab],
  );

  const lag = React.useMemo(
    () => lagStats(prayers, new Set(dates), config),
    [prayers, dates, config],
  );

  const insights = React.useMemo(() => buildInsights(index, dates, lag), [index, dates, lag]);
  const windows = prayerWindows(t);
  const anyRecords = insights.some((i) => i.handled > 0);
  const { weakest, strongest } = extremes(insights);

  return (
    <Card className={className}>
      <CardHeader
        title="What slips"
        meta={<>the last <span className="tnum">{days}</span> days</>}
        end={
          <Segmented
            value={span}
            onChange={setSpan}
            options={SPANS.map((s) => ({ value: s.value, label: s.label }))}
          />
        }
      />

      {!anyRecords ? (
        <MiniEmpty className="px-4 py-8 md:px-5">
          Mark a few prayers and the pattern shows up here — which one slips, and when in the day it happens.
        </MiniEmpty>
      ) : (
        <>
          <div className="px-4 pt-3 md:px-5">
            <p className="max-w-[720px] text-[14px] leading-relaxed text-ink-2">
              <span className="font-medium text-ink">{PRAYER_LABELS[weakest.name]}</span> is the one that most
              often gets handled later —{" "}
              <span className="tnum">{weakest.counts.qadha}</span> made up afterwards and{" "}
              <span className="tnum">{weakest.counts.none + weakest.counts.missed}</span> left unrecorded. Its
              window falls in {partOfDay(windows[weakest.name].start)},{" "}
              <span className="font-mono tnum">{formatTime(windows[weakest.name].start, hour12)}</span> to{" "}
              <span className="font-mono tnum">{formatTime(windows[weakest.name].end, hour12)}</span>.
            </p>
            {strongest.name !== weakest.name && strongest.counts.jamaah > 0 && (
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink-3">
                <span className="font-medium text-ink-2">{PRAYER_LABELS[strongest.name]}</span> is the steadiest:{" "}
                <span className="tnum">{strongest.counts.jamaah}</span> of{" "}
                <span className="tnum">{strongest.total}</span> in jamaah.
              </p>
            )}
          </div>

          {/* A ledger, one prayer a row: the window in mono, the shape of the
              stretch, and the numbers right-aligned. Two lines on a phone. */}
          <div
            aria-hidden
            className={cn(INSIGHT_COLS, "mt-4 h-9 items-center border-b border-line text-[12px] text-ink-3 max-md:hidden")}
          >
            <span>Window</span>
            <span>Prayer</span>
            <span>Share</span>
            <span className="text-right">Recorded</span>
            <span className="text-right">Jamaah</span>
            <span className="text-right">Qadha</span>
            <span className="text-right">Usually marked</span>
          </div>
          <ul className="divide-y divide-line-soft max-md:mt-3 max-md:border-t max-md:border-line-soft">
            {insights.map((insight) => (
              <InsightRow
                key={insight.name}
                name={insight.name}
                start={windows[insight.name].start}
                end={windows[insight.name].end}
                length={windowLength(windows[insight.name])}
                counts={insight.counts}
                handledRate={insight.handledRate}
                lagMedian={insight.lag.median}
                lagSamples={insight.lag.samples}
                lateInWindow={insight.lag.lateInWindow}
                hour12={hour12}
              />
            ))}
          </ul>

          <CardFooter className="leading-relaxed">
            &ldquo;Usually marked&rdquo; is the median gap between the adhan and the moment you tapped it, counting
            only marks made on the day itself and inside the window. Anything filled in later is left out
            rather than guessed at.
          </CardFooter>
        </>
      )}
    </Card>
  );
}

const INSIGHT_COLS =
  "grid gap-x-3 px-4 md:px-5 md:grid-cols-[112px_80px_minmax(0,1fr)_76px_64px_56px_132px]";

function InsightRow({
  name, start, end, length, counts, handledRate, lagMedian, lagSamples, lateInWindow, hour12,
}: {
  name: PrayerName;
  start: number;
  end: number;
  length: number;
  counts: Counts;
  handledRate: number;
  lagMedian: number | null;
  lagSamples: number;
  lateInWindow: number;
  hour12: boolean;
}) {
  const pct = Math.round(handledRate * 100);
  const habit =
    lagMedian == null || lagSamples < 3 ? (
      <>Window runs {formatDuration(length)} — not enough marks yet to see a habit.</>
    ) : (
      <>
        Usually marked <span className="tnum">{formatDuration(lagMedian)}</span> after the adhan
        {lateInWindow > 0 && (
          <>
            , with <span className="tnum">{lateInWindow}</span> in the last quarter of the window
          </>
        )}
        .
      </>
    );

  return (
    <li className={cn(INSIGHT_COLS, "min-h-14 items-center py-2.5")}>
      <span className="font-mono tnum text-[14px] text-ink max-md:hidden">{formatRange(start, end, hour12, { pad: true })}</span>
      <span className="min-w-0">
        <span className="block text-[14px] font-medium text-ink">{PRAYER_LABELS[name]}</span>
        <span className="block font-mono tnum text-[13px] text-ink-3 md:hidden">{formatRange(start, end, hour12, { pad: true })}</span>
      </span>
      <span className="min-w-0 max-md:mt-2">
        <CompositionBar counts={counts} order={COMPOSITION} height={6} />
        <span className="mt-1.5 block text-[13px] text-ink-3 md:hidden">
          <span className="tnum font-medium text-ink">{pct}%</span> recorded ·{" "}
          <span className="tnum">{counts.jamaah}</span> jamaah · <span className="tnum">{counts.qadha}</span> qadha
        </span>
        <span className="mt-0.5 block text-[13px] leading-relaxed text-ink-3 md:hidden">{habit}</span>
      </span>
      <span className="tnum text-right text-[14px] text-ink max-md:hidden">{pct}%</span>
      <span className="tnum text-right text-[14px] text-ink max-md:hidden">{counts.jamaah}</span>
      <span className="tnum text-right text-[14px] text-ink max-md:hidden">{counts.qadha}</span>
      <span
        title={lagMedian == null || lagSamples < 3 ? undefined : `${lateInWindow} in the last quarter of the window`}
        className="tnum text-right text-[13px] text-ink-3 max-md:hidden"
      >
        {lagMedian == null || lagSamples < 3 ? (
          <span className="sr-only">Not enough marks yet</span>
        ) : (
          <>
            <span className="text-ink">{formatDuration(lagMedian)}</span> after
            {lateInWindow > 0 && <span className="block text-[12px]">{lateInWindow} late in window</span>}
          </>
        )}
        {(lagMedian == null || lagSamples < 3) && <span aria-hidden>—</span>}
      </span>
    </li>
  );
}

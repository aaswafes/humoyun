"use client";

import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/date";
import { useStore } from "@/lib/store";
import { FoldCard, useFold } from "@/components/ui/fold";
import { HijriCard } from "./hijri-card";
import { LocationLine } from "./location-line";
import { PatternView } from "./pattern-view";
import { PrayerInsights } from "./insights";
import { QiblaCompass } from "./qibla-compass";
import { qiblaBearing } from "./qibla";
import { TimesCalendar } from "./times-calendar";
import type { TimesTriple } from "./windows";
import { FULL, GRID } from "@/components/ui/card";

// Inside the fold the month of times takes the room and the reference rail
// sits beside it from 1180px. minmax(0,1fr) so the table scrolls inside its
// own box instead of widening the page to fit it.
const SPLIT = "grid grid-cols-[minmax(0,1fr)] min-[1180px]:grid-cols-[minmax(0,1fr)_320px]";

/**
 * Rhythm — the shape of a week or a month, then what slips and when.
 *
 * The month of times, the Hijri date and the qibla live here too, folded:
 * they are reference rather than practice, looked up a few times a year and
 * in the way every other day. Folding keeps every one of them one tap from
 * the page that already owns the clock.
 */
export function RhythmView({
  today, t, nowMin, hijriOffset, onHijriOffset,
}: {
  today: string;
  t: TimesTriple;
  nowMin: number;
  hijriOffset: number;
  onHijriOffset: (next: number) => void;
}) {
  const hour12 = useStore((s) => s.hour12);
  const profile = useStore((s) => s.profile);
  const { open: timesOpen, setOpen: setTimesOpen } = useFold("humoyun.salah.rhythm.times", false);

  const bearing = profile ? Math.round(qiblaBearing(profile.latitude, profile.longitude)) : null;

  return (
    <div className={GRID}>
      <PatternView className={FULL} today={today} t={t} nowMin={nowMin} />
      <PrayerInsights className={FULL} today={today} t={t} />

      <FoldCard
        className={cn(FULL, "overflow-hidden")}
        title="Times, Hijri date and qibla"
        meta={
          <>
            Fajr <span className="font-mono tnum">{formatTime(t.today.fajr, hour12)}</span> · Maghrib{" "}
            <span className="font-mono tnum">{formatTime(t.today.maghrib, hour12)}</span>
            {bearing !== null && (
              <>
                {" "}· qibla <span className="tnum">{bearing}°</span>
              </>
            )}
          </>
        }
        open={timesOpen}
        onOpenChange={setTimesOpen}
        bodyClassName="border-t border-line-soft"
      >
        <div className={SPLIT}>
          <TimesCalendar today={today} hijriOffset={hijriOffset} />
          {/* The reference rail: rules between its parts, no card of its own. */}
          <div className="flex flex-col divide-y divide-line-soft border-line-soft max-[1179px]:border-t min-[1180px]:border-l">
            <HijriCard
              date={today}
              afterMaghrib={nowMin >= t.today.maghrib}
              offset={hijriOffset}
              onOffset={onHijriOffset}
            />
            <QiblaCompass />
            <div className="px-4 py-4 md:px-5">
              <LocationLine />
            </div>
          </div>
        </div>
      </FoldCard>
    </div>
  );
}

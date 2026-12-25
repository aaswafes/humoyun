"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Segmented, Skeleton } from "@/components/ui/primitives";
import { useNow } from "@/hooks/use-hotkeys";
import { addDays, toISO } from "@/lib/date";
import { prayerTimesFor } from "@/lib/prayer";
import { useStore } from "@/lib/store";
import { HeaderStatus } from "@/components/salah/countdown";
import { MonthGrid } from "@/components/salah/month-grid";
import { QuranTracker } from "@/components/salah/quran-tracker";
import { RhythmView } from "@/components/salah/rhythm-view";
import { TodayCard } from "@/components/salah/today-card";
import { ZikrView } from "@/components/salah/zikr-view";
import { UpcomingReadings } from "@/components/salah/upcoming-readings";
import { HifzView } from "@/components/salah/hifz-view";
import { TahajjudView } from "@/components/tahajjud/tahajjud-view";
import { QazoView } from "@/components/qazo/qazo-view";
import { useSalahPrefs } from "@/components/salah/prefs";
import { anchorIsha, nextPrayer, openWindow, type TimesTriple } from "@/components/salah/windows";
import { Card, GRID, MAIN, SIDE } from "@/components/ui/card";

type View = "today" | "tahajjud" | "qazo" | "rhythm" | "quran" | "zikr";

const VIEWS: { value: View; label: string; title: string }[] = [
  { value: "today", label: "Today", title: "The five, their windows and what follows them" },
  { value: "tahajjud", label: "Tahajjud", title: "The night prayer — its own record and its own numbers" },
  { value: "qazo", label: "Qazo", title: "The prayers missed before you prayed regularly, and paying them back" },
  { value: "rhythm", label: "Rhythm", title: "Jamaah, alone and qadha — with the month of times, the Hijri date and the qibla" },
  { value: "quran", label: "Quran", title: "Khatm reading and its plan, and hifz: memorising with daily revision" },
  { value: "zikr", label: "Zikr", title: "The buttons you made, what they have recorded, and a lifetime of counts" },
];


const isView = (v: string | null): v is View => VIEWS.some((x) => x.value === v);

// Reading the tab from the URL means the tree under it can only render on the
// client; the boundary keeps the rest of the route prerenderable and shows
// the same skeleton the page shows while the store loads.
export default function SalahPage() {
  return (
    <React.Suspense
      fallback={
        <>
          <PageHeader title="Salah" />
          <PageBody wide>
            <LoadingSalah />
          </PageBody>
        </>
      }
    >
      <SalahScreen />
    </React.Suspense>
  );
}

function SalahScreen() {
  const ready = useStore((s) => s.ready);
  const profile = useStore((s) => s.profile);
  const [prefs, setPrefs] = useSalahPrefs();

  // The tab lives in the URL, so /salah?view=tahajjud can be linked to and
  // survives a reload. replaceState, not the router: Next keeps
  // useSearchParams in step with it, and switching a tab needs no server trip.
  const params = useSearchParams();
  const requested = params.get("view");
  const view: View = isView(requested) ? requested : "today";
  const setView = (next: View) => {
    window.history.replaceState(null, "", next === "today" ? "/salah" : `/salah?view=${next}`);
  };
  const [planning, setPlanning] = React.useState(false);

  // One slow tick drives the current-window highlight and the day rollover;
  // the per-second countdowns keep their own faster clocks.
  const nowTs = useNow(20_000);
  const today = React.useMemo(() => toISO(new Date(nowTs)), [nowTs]);
  const nowMin = React.useMemo(() => {
    const d = new Date(nowTs);
    return d.getHours() * 60 + d.getMinutes();
  }, [nowTs]);

  // Three days, because Isha's window runs past midnight into tomorrow's Fajr
  // and this morning still belongs to last night's. An Isha that itself
  // starts after midnight stays on its own day (`anchorIsha`).
  const times = React.useMemo<TimesTriple | null>(() => {
    if (!profile) return null;
    const config = {
      latitude: profile.latitude,
      longitude: profile.longitude,
      method: profile.calc_method,
      madhab: profile.madhab,
    };
    return {
      prev: anchorIsha(prayerTimesFor(addDays(today, -1), config)),
      today: anchorIsha(prayerTimesFor(today, config)),
      next: anchorIsha(prayerTimesFor(addDays(today, 1), config)),
    };
  }, [today, profile]);

  const open = times ? openWindow(times, nowMin) : null;
  const next = times ? nextPrayer(times, nowMin) : null;

  return (
    <>
      <PageHeader
        title="Salah"
        subtitle={next ? <HeaderStatus open={open} next={next} /> : undefined}
      >
        {/* The six views are this section's navigation, so on a phone they
            span the row like an iOS segmented control: thumb-sized, and
            "Zikr" no longer a 38px sliver at the end. */}
        {/* The wrapper only carries the tour's anchor; Segmented takes no
            extra attributes. flex keeps it from adding a line box. */}
        <div data-tour="salah.tabs" className="flex max-md:w-full">
          <Segmented
            value={view}
            onChange={setView}
            options={VIEWS.map((v) => ({ value: v.value, label: v.label, title: v.title }))}
            className="max-md:flex max-md:w-full max-md:[&>button]:h-7 max-md:[&>button]:flex-1 max-md:[&>button]:px-1 max-md:[&>button]:text-[13.5px] touch:[&>button]:min-w-10"
          />
        </div>
      </PageHeader>

      <PageBody wide>
        {!ready || !times ? (
          <LoadingSalah />
        ) : view === "today" ? (
          <div className={GRID}>
            <TodayCard
              date={today}
              t={times}
              nowMin={nowMin}
              showSunnah={prefs.sunnah}
              onToggleSunnah={() => setPrefs({ sunnah: !prefs.sunnah })}
              hijriOffset={prefs.hijriOffset}
            />
            <MonthGrid today={today} t={times} nowMin={nowMin} className={SIDE} />
          </div>
        ) : view === "tahajjud" ? (
          <TahajjudView today={today} t={times} nowMin={nowMin} />
        ) : view === "qazo" ? (
          <QazoView today={today} />
        ) : view === "rhythm" ? (
          <RhythmView
            today={today}
            t={times}
            nowMin={nowMin}
            hijriOffset={prefs.hijriOffset}
            onHijriOffset={(hijriOffset) => setPrefs({ hijriOffset })}
          />
        ) : view === "quran" ? (
          <div className="flex flex-col gap-3">
            <Segmented
              size="sm"
              value={prefs.quran}
              onChange={(quran) => setPrefs({ quran })}
              options={[
                { value: "reading", label: "Reading", title: "Khatm progress, juz by juz, and the reading plan" },
                { value: "hifz", label: "Hifz", title: "Memorising: tonight's lesson, the morning recitation and murojaa" },
              ]}
              className="self-start"
            />
            {prefs.quran === "hifz" ? (
              <HifzView today={today} />
            ) : (
              <div className={GRID}>
                <QuranTracker className={MAIN} today={today} planning={planning} onPlanning={setPlanning} />
                <UpcomingReadings className={SIDE} today={today} onPlan={() => setPlanning(true)} />
              </div>
            )}
          </div>
        ) : (
          <ZikrView today={today} />
        )}
      </PageBody>
    </>
  );
}

function LoadingSalah() {
  // The Today tab's shape — the board, the day and the month — so the page
  // does not jump when the store arrives.
  return (
    <div className={GRID} aria-hidden>
      {/* The rules between the six are the line showing through a 1px gap. */}
      <Card as="div" className="col-span-12 grid grid-cols-3 gap-px overflow-hidden bg-line md:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="bg-raised px-5 pb-5 pt-4 max-md:px-3">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="mt-3 h-8 w-20 max-md:h-6 max-md:w-16" />
            <Skeleton className="mt-3 h-4 w-16" />
          </div>
        ))}
      </Card>
      <Card as="div" className={`${MAIN} p-5`}>
        <Skeleton className="h-5 w-40" />
        <div className="mt-5 space-y-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      </Card>
      <Card as="div" className={`${SIDE} p-5`}>
        <Skeleton className="h-5 w-28" />
        <Skeleton className="mt-4 h-6 w-20" />
        <div className="mt-4 space-y-1.5">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="h-5 w-full" />
          ))}
        </div>
      </Card>
    </div>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Settings2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, formatDate, friendlyDate, startOfWeek, todayISO } from "@/lib/date";
import {
  MINUTES_IN_DAY, damBalance, ratioPhrase, sumTotals, totalsOf,
} from "@/lib/umr";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { IconButton, Skeleton } from "@/components/ui/primitives";
import { Card, CardFooter, CardHeader, GRID, MAIN as KIT_MAIN, SIDE } from "@/components/ui/card";
import { PeriodStepper } from "@/components/review/period-nav";
import { CategoryLedger } from "@/components/umr/category-bar";
import { DamMeter } from "@/components/umr/dam-meter";
import { QuickLog } from "@/components/umr/quick-log";
import { UmrTriage } from "@/components/umr/triage";
import { UmrEntryList } from "@/components/umr/entry-list";
import { useUmrLedger } from "@/components/umr/use-umr";
import { fmtMin, pct } from "@/components/umr/derive";
import { PageTour } from "@/components/tour/tour";
import { UMR_TOUR } from "@/components/tour/tours/umr";

// =========================================================
// Umr — where the life is going, one day at a time.
//
// The day is the unit because the rule is: ten minutes of Taʼlim buys one
// minute of Dam, and a rule you cannot check today is a rule you will not
// keep.
//
// The page names the six kinds once, in the day's ledger. The Dam budget and
// the log sit beside it; what is waiting for a kind, and every entry behind
// the totals, follow underneath.
// =========================================================

/**
 * The kit's columns. The main cards are pinned to the first track because the
 * side column spans their rows from the top.
 */
const MAIN = cn(KIT_MAIN, "min-[1180px]:col-start-1");

export default function UmrPage() {
  const router = useRouter();
  const ready = useStore((s) => s.ready);
  const hour12 = useStore((s) => s.hour12);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);

  const today = todayISO();
  const [date, setDate] = React.useState(today);

  // The window the Dam budget settles over — one day, or the week so far.
  const { prefs } = useUmrLedger(React.useMemo(() => [date], [date]));

  const budgetDays = React.useMemo(() => {
    if (prefs.damWindow === "day") return [date];
    const from = startOfWeek(date, weekStart);
    const out: string[] = [];
    for (let d = from; d <= date; d = addDays(d, 1)) out.push(d);
    return out;
  }, [prefs.damWindow, date, weekStart]);

  // One ledger covering both the day being read and the budget window, so the
  // page never builds two and never has to reconcile them.
  const span = React.useMemo(
    () => (budgetDays.includes(date) ? budgetDays : [...budgetDays, date]),
    [budgetDays, date],
  );
  const { entries } = useUmrLedger(span);

  const dayEntries = React.useMemo(() => entries.filter((e) => e.date === date), [entries, date]);
  const day = React.useMemo(() => totalsOf(dayEntries), [dayEntries]);

  const budgetTotals = React.useMemo(() => {
    const set = new Set(budgetDays);
    return totalsOf(entries.filter((e) => set.has(e.date))).totals;
  }, [entries, budgetDays]);

  const balance = damBalance(budgetTotals.talim, budgetTotals.dam, prefs);

  const accounted = sumTotals(day.totals) + day.unassigned;
  const unaccounted = Math.max(0, MINUTES_IN_DAY - accounted);
  const isToday = date === today;

  const subtitle = accounted > 0 ? (
    <>
      <span className="font-medium text-ink tnum">{fmtMin(accounted)}</span> of the day accounted for
      · <span className="tnum">{pct(accounted / MINUTES_IN_DAY)}</span>
    </>
  ) : "Nothing recorded for this day yet";

  return (
    <>
      <PageHeader
        title="Umr"
        subtitle={subtitle}
        actions={
          <div className="flex items-center gap-1.5" data-tour="umr.links">
            <IconButton label="Umr settings" onClick={() => router.push("/settings?tab=umr")}>
              <Settings2 />
            </IconButton>
          </div>
        }
      >
        {/* The same stepper as Review's: label, ‹ ›, then Today once you have left it. */}
        <div className="flex" data-tour="umr.day">
          <PeriodStepper
            label={friendlyDate(date)}
            jumpLabel={`${formatDate(date, { weekday: true })} — jump to another day`}
            value={date}
            weekStart={weekStart}
            // Nothing is recorded ahead of today, so a later pick lands on today.
            onJump={(iso) => setDate(iso > today ? today : iso)}
            prevLabel="Previous day"
            nextLabel={date >= today ? "Nothing is recorded after today" : "Next day"}
            onPrev={() => setDate(addDays(date, -1))}
            onNext={() => setDate(addDays(date, 1))}
            canGoForward={date < today}
            currentLabel="Today"
            atCurrent={isToday}
            onCurrent={() => setDate(today)}
          />
        </div>
      </PageHeader>

      <PageBody wide>
        {!ready ? (
          <div className={GRID}>
            <Skeleton className={cn(MAIN, "h-[420px] rounded-lg")} />
            <Skeleton className={cn(SIDE, "h-[420px] rounded-lg")} />
          </div>
        ) : (
          <div className={cn(GRID, "content-start")}>
            {/* ---- the day, by kind: the one place the six are listed ---- */}
            <Card className={MAIN} aria-labelledby="umr-day-title" data-tour="umr.split">
              <CardHeader
                titleId="umr-day-title"
                title={formatDate(date, { weekday: true })}
                meta="by kind of living"
                className="pb-3"
              />

              <CategoryLedger totals={day.totals} unassigned={day.unassigned} />

              {/* The gap, said out loud: the hours no row records stay a number
                  on the page rather than being spread across the kinds. */}
              <CardFooter>
                {/* A duration, not a clock time: Geist with tnum, as on Today. */}
                <span className="font-medium text-ink">{fmtMin(unaccounted)}</span>{" "}
                unaccounted · nothing records it
              </CardFooter>
            </Card>

            {/* ---- the rule, and the way to feed it ---- */}
            {/* min-w-0 and a minmax track: the Log form's select must not
                widen the column past its gutter on a phone. */}
            <div
              className={cn(
                SIDE,
                "grid grid-cols-[minmax(0,1fr)] content-start gap-3",
                "min-[1180px]:col-start-9 min-[1180px]:row-span-4 min-[1180px]:row-start-1",
              )}
            >
              <DamMeter balance={balance} prefs={prefs} />
              <QuickLog date={date} totals={budgetTotals} prefs={prefs} />
            </div>

            <UmrTriage entries={dayEntries} className={MAIN} />

            {/* ---- what the day was made of ---- */}
            <Card className={MAIN} aria-labelledby="umr-entries-title" data-tour="umr.entries">
              <CardHeader
                titleId="umr-entries-title"
                title="Where it went"
                meta="prayers, habits, sleep and what you logged"
                className="pb-3"
              />
              <UmrEntryList
                entries={dayEntries}
                hour12={hour12}
                emptyLabel="Nothing recorded on this day. Add it with Log time."
              />
            </Card>

            <p className={cn(MAIN, "px-1 pb-2 text-[13px] leading-relaxed text-ink-3")}>
              {ratioPhrase(prefs)}, settled {prefs.damWindow === "day" ? "each day" : "across the week"}.
              Nothing here is estimated — a minute appears only because a row
              records it or you said so. Prayers are the one declared figure, at{" "}
              <span className="tnum">{prefs.prayerMinutes}</span> minutes each, which you can change
              in Settings.
            </p>
          </div>
        )}
      </PageBody>

      <PageTour id="umr" steps={UMR_TOUR} />
    </>
  );
}

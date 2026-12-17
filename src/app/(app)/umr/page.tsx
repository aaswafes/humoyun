"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Settings2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, formatDate, friendlyDate, startOfWeek, todayISO } from "@/lib/date";
import {
  MINUTES_IN_DAY, damBalance, ratioPhrase, sumTotals, totalsOf,
} from "@/lib/umr";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { IconButton, Skeleton } from "@/components/ui/primitives";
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

const CARD = "rounded-lg border border-line bg-raised";
/** At ≥1180px the side column takes 4 of 12; below that everything stacks. */
const MAIN = "col-span-12 min-[1180px]:col-span-8 min-[1180px]:col-start-1";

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
        <div className="flex items-center gap-0.5" data-tour="umr.day">
          <IconButton label="Previous day" onClick={() => setDate(addDays(date, -1))}>
            <ChevronLeft />
          </IconButton>
          <button
            type="button"
            onClick={() => setDate(today)}
            title="Jump to today"
            className={cn(
              "relative h-7 rounded-md px-2 text-[14px] font-medium cursor-pointer transition-colors touch-hit",
              isToday ? "text-ink-3" : "text-ink hover:bg-hover",
            )}
          >
            {friendlyDate(date)}
          </button>
          <IconButton
            label="Next day"
            disabled={date >= today}
            onClick={() => setDate(addDays(date, 1))}
          >
            <ChevronRight />
          </IconButton>
        </div>
      </PageHeader>

      <PageBody wide>
        {!ready ? (
          <div className="grid grid-cols-12 gap-3">
            <Skeleton className={cn(MAIN, "h-[420px] rounded-lg")} />
            <Skeleton className="col-span-12 h-[420px] rounded-lg min-[1180px]:col-span-4" />
          </div>
        ) : (
          <div className="grid grid-cols-12 content-start gap-3">
            {/* ---- the day, by kind: the one place the six are listed ---- */}
            <section className={cn(CARD, MAIN)} aria-labelledby="umr-day-title" data-tour="umr.split">
              <header className="flex items-baseline gap-2 px-5 pb-3 pt-4 max-md:px-4">
                <h2 id="umr-day-title" className="text-[16px] font-medium tracking-[-0.01em] text-ink">
                  {formatDate(date, { weekday: true })}
                </h2>
                <span className="text-[14px] text-ink-3">by kind of living</span>
              </header>

              <CategoryLedger totals={day.totals} unassigned={day.unassigned} />

              {/* The gap, said out loud: the hours no row records stay a number
                  on the page rather than being spread across the kinds. */}
              <p className="border-t border-line-soft px-5 py-3.5 text-[14px] text-ink-3 max-md:px-4">
                <span className="font-mono font-medium text-ink tnum">{fmtMin(unaccounted)}</span>{" "}
                unaccounted · nothing records it
              </p>
            </section>

            {/* ---- the rule, and the way to feed it ---- */}
            <div
              className={cn(
                "col-span-12 grid content-start gap-3",
                "min-[1180px]:col-span-4 min-[1180px]:col-start-9 min-[1180px]:row-span-4 min-[1180px]:row-start-1",
              )}
            >
              <DamMeter balance={balance} prefs={prefs} />
              <QuickLog date={date} totals={budgetTotals} prefs={prefs} />
            </div>

            <UmrTriage entries={dayEntries} className={MAIN} />

            {/* ---- what the day was made of ---- */}
            <section className={cn(CARD, MAIN)} aria-labelledby="umr-entries-title" data-tour="umr.entries">
              <header className="flex items-baseline gap-2 px-5 pb-3 pt-4 max-md:px-4">
                <h2 id="umr-entries-title" className="shrink-0 text-[16px] font-medium tracking-[-0.01em] text-ink">
                  Where it went
                </h2>
                <span className="min-w-0 flex-1 truncate text-[14px] text-ink-3">
                  prayers, habits, sleep and what you logged
                </span>
              </header>
              <UmrEntryList
                entries={dayEntries}
                hour12={hour12}
                emptyLabel="Nothing recorded on this day. Add it with Log time."
              />
            </section>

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

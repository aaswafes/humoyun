"use client";

import { Plus } from "lucide-react";
import { useStore, completionOn } from "@/lib/store";
import { dayName, dayNumber, monthName, toISO } from "@/lib/date";
import { useNow } from "@/hooks/use-hotkeys";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { openQuickAdd } from "@/components/shell/quick-add";
import { Button } from "@/components/ui/primitives";
import { FULL, GRID, MAIN, SIDE } from "@/components/ui/card";
import { formatHijri, hijriFor, hijriNote } from "@/components/salah/hijri";
import { useSalahPrefs } from "@/components/salah/prefs";
import { CloseDay } from "@/components/today/close-day";
import { TodayBoard } from "@/components/today/today-board";
import { RestOfToday } from "@/components/today/rest-of-today";
import { HabitsCard } from "@/components/today/habits-card";
import { RevisionTodayCard } from "@/components/revision/today-card";
import { TomorrowCard } from "@/components/today/tomorrow-card";
import { ReadingCard } from "@/components/today/reading-card";
import { WeekCard } from "@/components/today/week-card";
import { useTodayTimes } from "@/components/today/prayer-times";
import { PageTour } from "@/components/tour/tour";
import { TODAY_TOUR } from "@/components/tour/tours/today";

/**
 * Today, as design B lays it out (docs/design/b/today.html): the prayer
 * timetable is the one hero; under it the Rest of today ledger takes 8 of 12
 * columns, with habits, tomorrow and reading beside it; This week runs the
 * full width at the foot. Below 1180px the side column stacks under the
 * ledger, so on a phone the order is timetable, tasks, then the rest: the
 * tasks still come straight after the board.
 */
export default function TodayPage() {
  const now = useNow(30000);
  const tasks = useStore((s) => s.tasks);
  const [salahPrefs] = useSalahPrefs();

  // Derived from the ticking clock so the page rolls over at midnight on its own.
  const clock = new Date(now);
  const today = toISO(clock);
  const nowMin = clock.getHours() * 60 + clock.getMinutes();
  const times = useTodayTimes(today);

  const { done, total } = completionOn(tasks, today);
  const open = total - done;

  // The Hijri day turns at Maghrib, as the Salah page counts it.
  const hijri = hijriFor(today, salahPrefs.hijriOffset, nowMin >= times.today.maghrib);
  const note = hijriNote(hijri);

  return (
    <>
      <PageTour id="today" steps={TODAY_TOUR} />
      <PageHeader
        title="Today"
        subtitle={
          // On a phone the header gives the subtitle two lines; the short day
          // and month ("Thu 17 Dec") keep the open count from being the part cut.
          <span data-tour="today.masthead" className="block whitespace-normal">
            <span className="max-md:hidden">{dayName(today)}</span>
            <span className="md:hidden">{dayName(today, "short")}</span>{" "}
            <span className="tnum">{dayNumber(today)}</span>{" "}
            <span className="max-md:hidden">{monthName(today)}</span>
            <span className="md:hidden">{monthName(today, true)}</span>
            {" · "}
            <span className="tnum">{formatHijri(hijri)}</span>
            {note && <> · {note}</>}
            {" · "}
            {total === 0 ? (
              "Nothing planned"
            ) : (
              <>
                <span className="font-medium text-ink tnum">{open} open</span>, <span className="tnum">{done}</span> done
              </>
            )}
          </span>
        }
        actions={
          <>
            <CloseDay date={today} now={now} />
            {/* Below lg the tab bar's + is New task, so this one hides there. */}
            <Button variant="secondary" onClick={openQuickAdd} className="max-lg:hidden">
              <Plus className="size-4" />
              New task
            </Button>
          </>
        }
      />

      <PageBody wide>
        <div className={GRID}>
          <TodayBoard className={FULL} date={today} nowMin={nowMin} times={times} />

          <RestOfToday className={MAIN} date={today} nowMin={nowMin} times={times} />

          <div data-tour="today.rail" className={`${SIDE} flex flex-col gap-3`}>
            <HabitsCard date={today} />
            <RevisionTodayCard date={today} />
            <TomorrowCard date={today} times={times} />
            <ReadingCard date={today} />
          </div>

          <WeekCard className={FULL} date={today} />
        </div>
      </PageBody>
    </>
  );
}

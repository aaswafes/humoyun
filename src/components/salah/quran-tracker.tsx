"use client";

import * as React from "react";
import { BookOpen, CalendarPlus, Minus } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, formatDate } from "@/lib/date";
import { Button, IconButton, Progress } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/overlays";
import type { Task } from "@/lib/types";
import {
  KHATM_PAGES, buildPlan, isQuranReading, juzOfPage, pagesOf, quranCatchUp,
} from "./quran";
import { JuzGrid } from "./juz-grid";
import { KhatmPlanner } from "./khatm-planner";
import { useQuranPlan } from "./plan-actions";
import { Card, CardFooter, CardHeader } from "@/components/ui/card";
import { TickBox } from "./prayer-panel";

const WINDOW_DAYS = 30;

export function QuranTracker({
  today, planning, onPlanning, className,
}: {
  today: string;
  className?: string;
  /** The planner is controlled from the page so the rail can open it too. */
  planning: boolean;
  onPlanning: (open: boolean) => void;
}) {
  const dayLogs = useStore((s) => s.dayLogs);
  const tasks = useStore((s) => s.tasks);
  const setDayLog = useStore((s) => s.setDayLog);
  const toggleTask = useStore((s) => s.toggleTask);
  const toast = useStore((s) => s.toast);
  const { clearFrom, schedule } = useQuranPlan();

  const [confirming, setConfirming] = React.useState(false);

  const todayPages = dayLogs.find((d) => d.date === today)?.quran_pages ?? 0;
  const total = dayLogs.reduce((sum, d) => sum + (d.quran_pages || 0), 0);
  const khatms = Math.floor(total / KHATM_PAGES);
  const intoKhatm = total % KHATM_PAGES;
  const juz = intoKhatm > 0 ? juzOfPage(intoKhatm) : 0;

  const since = addDays(today, -(WINDOW_DAYS - 1));
  const pace =
    dayLogs
      .filter((d) => d.date >= since && d.date <= today)
      .reduce((sum, d) => sum + (d.quran_pages || 0), 0) / WINDOW_DAYS;

  const plannedToday = tasks.find((t) => t.date === today && isQuranReading(t));
  const upcoming = tasks.filter((t) => isQuranReading(t) && t.status !== "done" && !!t.date && t.date >= today).length;
  const catchUp = React.useMemo(() => quranCatchUp(tasks, today), [tasks, today]);

  function step(delta: number) {
    setDayLog(today, { quran_pages: Math.max(0, todayPages + delta) });
  }

  /** One tap closes the loop: the planned range is logged and the task ticked. */
  function logPlanned(task: Task) {
    setDayLog(today, { quran_pages: todayPages + pagesOf(task) });
    if (task.status !== "done") toggleTask(task.id);
  }

  /** Same finish date, redrawn from today at whatever rate that now needs. */
  function rescheduleRemaining() {
    if (!catchUp) return;
    clearFrom(null);
    const entries = buildPlan({
      mode: "pages",
      days: catchUp.daysLeft,
      juzPerDay: 1,
      pagesPerDay: catchUp.neededPerDay,
      startDate: today,
      startPage: catchUp.nextPage,
      endPage: catchUp.lastPage,
      skipWeekdays: [],
    });
    schedule(entries);
    toast({
      title: "Plan redrawn",
      description: `${entries.length} readings from today at ${catchUp.neededPerDay} pages a day.`,
      tone: "success",
    });
  }

  const note =
    total === 0
      ? `A khatm is ${KHATM_PAGES} pages. Log what you read today and the bar fills; plan one and every day lands on your calendar.`
      : pace >= 0.5
        ? `Averaging ${pace.toFixed(1)} pages a day over the last ${WINDOW_DAYS} days — a khatm every ${Math.round(KHATM_PAGES / pace)} days at this pace.`
        : `Fewer than half a page a day over the last ${WINDOW_DAYS} days. The plan below can carry it for you.`;

  return (
    <Card className={className}>
      <CardHeader
        title="Quran"
        meta={
          juz > 0 || khatms > 0 ? (
            <>
              {juz > 0 && <>in juz <span className="tnum">{juz}</span></>}
              {juz > 0 && khatms > 0 && " · "}
              {khatms > 0 && (
                <><span className="tnum">{khatms}</span> khatm{khatms > 1 ? "s" : ""} completed</>
              )}
            </>
          ) : undefined
        }
      />

      {/* Today's pages are the hero of the tab: the one 32px figure. */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-4 md:px-5">
        <p className="flex items-baseline gap-2">
          <span className="display-serif tnum text-[32px] leading-none text-ink">{todayPages}</span>
          <span className="text-[14px] text-ink-3">{todayPages === 1 ? "page today" : "pages today"}</span>
        </p>
        <div className="flex items-center gap-1">
          <IconButton label="Remove a page" onClick={() => step(-1)} disabled={todayPages === 0}>
            <Minus />
          </IconButton>
          <Button size="sm" variant="secondary" className="tnum w-10" onClick={() => step(1)}>+1</Button>
          <Button size="sm" variant="secondary" className="tnum w-10" onClick={() => step(5)}>+5</Button>
        </div>
      </div>

      <div className="px-4 pt-5 md:px-5">
        <div className="flex items-baseline justify-between gap-3 text-[13px]">
          <span className="text-ink-3">Khatm progress</span>
          <span className="tnum text-ink-3">
            p.<span className="font-medium text-ink">{intoKhatm}</span> of {KHATM_PAGES}
            <span className="max-sm:hidden"> · {KHATM_PAGES - intoKhatm} to go</span>
          </span>
        </div>
        <Progress value={intoKhatm} max={KHATM_PAGES} height={4} className="mt-2" />
      </div>

      <JuzGrid className="mt-5 border-t border-line-soft px-4 pt-4 md:px-5" pagesRead={intoKhatm} onLog={(pages) => step(pages)} />

      <p className="px-4 pb-4 pt-4 text-[13px] leading-relaxed text-ink-3 md:px-5">{note}</p>

      {plannedToday && (
        <div className="flex min-h-14 items-center gap-3 border-t border-line-soft px-4 py-2 md:px-5">
          <BookOpen className="size-4 shrink-0 text-ink-3" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] text-ink-3">Planned for today</span>
            <span
              className={cn(
                "block truncate text-[14px] font-medium",
                plannedToday.status === "done" ? "text-ink-3" : "text-ink",
              )}
            >
              {plannedToday.title}
            </span>
          </span>
          {plannedToday.status === "done" ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-ink-3">
              <TickBox checked />
              Logged
            </span>
          ) : (
            <Button size="sm" variant="primary" onClick={() => logPlanned(plannedToday)}>
              Log {pagesOf(plannedToday)} pages
            </Button>
          )}
        </div>
      )}

      {catchUp && (
        <div className="border-t border-line-soft px-4 py-4 md:px-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="text-[14px] font-medium text-ink">
              {catchUp.behindDays > 0 ? "Behind the plan" : "On the plan"}
            </p>
            <p className="text-[13px] text-ink-3">
              finishes {formatDate(catchUp.endDate, { year: true })}
            </p>
          </div>

          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-3">
            {catchUp.behindDays > 0 ? (
              <>
                <span className="tnum">{catchUp.behindDays}</span> reading{catchUp.behindDays > 1 ? "s" : ""} from
                past days {catchUp.behindDays > 1 ? "are" : "is"} still open —{" "}
                <span className="tnum">{catchUp.behindPages}</span> pages.{" "}
                {catchUp.daysLeft > 1 ? (
                  <>
                    Read <span className="tnum font-medium text-ink">{catchUp.neededPerDay}</span> a day from today
                    and it still lands on the same date
                    {catchUp.plannedPerDay > 0 && (
                      <> — the plan was drawn at <span className="tnum">{catchUp.plannedPerDay}</span>.</>
                    )}
                  </>
                ) : (
                  <>
                    The plan has run out of days, so catching up puts all{" "}
                    <span className="tnum font-medium text-ink">{catchUp.remainingPages}</span> pages on today.
                    Moving the finish date is the kinder option.
                  </>
                )}
              </>
            ) : (
              <>
                <span className="tnum">{catchUp.remainingPages}</span> pages left over{" "}
                <span className="tnum">{catchUp.daysLeft}</span> days, about{" "}
                <span className="tnum font-medium text-ink">{catchUp.neededPerDay}</span> a day.
              </>
            )}
          </p>

          {catchUp.behindDays > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button size="sm" variant="primary" onClick={() => setConfirming(true)}>
                Catch up at {catchUp.neededPerDay} a day
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onPlanning(true)}>
                Move the finish date instead
              </Button>
            </div>
          )}
        </div>
      )}

      <CardFooter className="flex flex-wrap items-center justify-between gap-3 py-3">
        <p>
          {upcoming > 0 ? (
            <><span className="tnum font-medium text-ink">{upcoming}</span> reading days scheduled ahead</>
          ) : (
            "No khatm planned yet"
          )}
        </p>
        <Button size="sm" variant="secondary" onClick={() => onPlanning(true)}>
          <CalendarPlus className="size-3.5" />
          {upcoming > 0 ? "Re-plan" : "Plan a khatm"}
        </Button>
      </CardFooter>

      {planning && (
        <KhatmPlanner
          today={today}
          currentPage={intoKhatm}
          onClose={() => onPlanning(false)}
        />
      )}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={rescheduleRemaining}
        tone="primary"
        confirmLabel="Redraw the plan"
        title="Reschedule the remaining readings?"
        description={
          catchUp
            ? `The unfinished Quran readings are removed and rebuilt from today at ${catchUp.neededPerDay} pages a day, still finishing ${formatDate(catchUp.endDate)}. Readings you have already ticked are left alone.`
            : undefined
        }
      />
    </Card>
  );
}

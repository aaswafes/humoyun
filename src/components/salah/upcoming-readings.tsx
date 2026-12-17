"use client";

import * as React from "react";
import { CalendarPlus } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { friendlyDate } from "@/lib/date";
import type { Task } from "@/lib/types";
import { Button } from "@/components/ui/primitives";
import { MiniEmpty } from "@/components/ui/form";
import { isQuranReading, juzOfPage, pagesOf } from "./quran";
import { Card, CardFooter, CardHeader } from "@/components/ui/card";
import { TickBox } from "./prayer-panel";

const SHOWN = 8;

/**
 * The plan as a short queue rather than a calendar. Ticking here logs the
 * pages against today, which is the only place they can honestly go.
 */
export function UpcomingReadings({
  today, onPlan, className,
}: {
  today: string;
  onPlan: () => void;
  className?: string;
}) {
  const tasks = useStore((s) => s.tasks);
  const dayLogs = useStore((s) => s.dayLogs);
  const setDayLog = useStore((s) => s.setDayLog);
  const toggleTask = useStore((s) => s.toggleTask);

  const pending = React.useMemo(
    () =>
      tasks
        .filter((t) => isQuranReading(t) && t.status !== "done" && !!t.date)
        .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")),
    [tasks],
  );

  const overdue = pending.filter((t) => (t.date as string) < today);
  const ahead = pending.filter((t) => (t.date as string) >= today);
  const shown = [...overdue, ...ahead].slice(0, SHOWN);

  function log(task: Task) {
    const pages = dayLogs.find((d) => d.date === today)?.quran_pages ?? 0;
    setDayLog(today, { quran_pages: pages + pagesOf(task) });
    toggleTask(task.id);
  }

  return (
    <Card className={className}>
      <CardHeader
        title="Reading queue"
        meta={pending.length > 0 ? <><span className="tnum">{pending.length}</span> left</> : undefined}
      />

      {pending.length === 0 ? (
        <MiniEmpty
          className="px-4 py-6 md:px-5"
          action={
            <Button size="sm" variant="secondary" onClick={onPlan}>
              <CalendarPlus className="size-3.5" />
              Plan a khatm
            </Button>
          }
        >
          Nothing scheduled. A plan puts one reading a day on the calendar.
        </MiniEmpty>
      ) : (
        <>
          {/* Held, not lost: information rather than an alarm, so it is set
              in ink-3 with the count in ink, not in amber. */}
          {overdue.length > 0 && (
            <p className="px-4 pt-2 text-[13px] leading-snug text-ink-3 md:px-5">
              <span className="tnum font-medium text-ink">{overdue.length}</span> reading
              {overdue.length > 1 ? "s" : ""} from earlier days still open. They are held here, not lost.
            </p>
          )}

          <ul className="mt-2 divide-y divide-line-soft border-t border-line-soft">
            {shown.map((task) => {
              const late = (task.date as string) < today;
              const pages = pagesOf(task);
              return (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => log(task)}
                    aria-label={`Log ${pages} pages for ${task.title} and tick it off`}
                    className={cn(
                      "flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left md:px-5",
                      "transition-[background-color] duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
                    )}
                  >
                    <TickBox checked={false} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-ink">
                        p.<span className="tnum">{task.page_from}</span>–<span className="tnum">{task.page_to}</span>
                        <span className="font-normal text-ink-3">
                          {" · juz "}
                          <span className="tnum">{juzOfPage(task.page_from ?? 1)}</span>
                        </span>
                      </span>
                      <span className="block text-[13px] text-ink-3">
                        {late && <span className="font-medium text-ink-2">Overdue · </span>}
                        {friendlyDate(task.date as string)} · <span className="tnum">{pages}</span> pages
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <CardFooter>
            {pending.length > shown.length && (
              <p className="mb-1">
                <span className="tnum font-medium text-ink">{pending.length - shown.length}</span> more further out.
              </p>
            )}
            Ticking one logs its pages against today, wherever it was scheduled.
          </CardFooter>
        </>
      )}
    </Card>
  );
}

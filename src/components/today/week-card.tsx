"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore, completionOn } from "@/lib/store";
import { dayName, dayNumber, weekDates } from "@/lib/date";
import { PRAYER_NAMES, PRAYER_LABELS } from "@/lib/types";
import { Card, CardHeader, CARD_PX, EndLink } from "@/components/ui/card";
import { HANDLED_STATUSES } from "@/components/salah/prayer-state";

/**
 * This week, one column a day from the profile's week start: the day, done
 * over planned ("6/9"), and five small squares, one per prayer, filled ink
 * once it is recorded (prayed, in jamaah, late or made up). Days still to
 * come step back to ink-3. On a phone the seven columns scroll sideways
 * inside the card; the page never widens.
 */
export function WeekCard({ date, className }: { date: string; className?: string }) {
  const tasks = useStore((s) => s.tasks);
  const prayers = useStore((s) => s.prayers);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);

  const days = React.useMemo(() => {
    const week = weekDates(date, weekStart);
    return week.map((iso) => {
      const { done, total } = completionOn(tasks, iso);
      const logged = new Set(
        prayers.filter((p) => p.date === iso && HANDLED_STATUSES.includes(p.status)).map((p) => p.name),
      );
      return { iso, done, total, prayed: PRAYER_NAMES.map((n) => logged.has(n)) };
    });
  }, [tasks, prayers, date, weekStart]);

  const scroller = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const box = scroller.current;
    const cell = box?.querySelector<HTMLElement>('[aria-current="date"]');
    if (!box || !cell || box.scrollWidth <= box.clientWidth) return;
    // Scroll the box only (scrollIntoView would move the page too).
    const right = cell.offsetLeft + cell.offsetWidth - box.clientWidth;
    if (right > box.scrollLeft) box.scrollLeft = right + 16;
  }, [date]);

  const sum = days.reduce((acc, d) => ({ done: acc.done + d.done, total: acc.total + d.total }), { done: 0, total: 0 });

  return (
    <Card className={className} data-tour="today.week">
      <CardHeader
        title="This week"
        meta={`${sum.done} of ${sum.total} tasks done`}
        end={<EndLink href="/review">Weekly review</EndLink>}
      />

      {/* Seven columns of about 64px on a phone, as in the reference, so Mon
          to Fri fit in view; the rest scroll inside the card, and the box is
          scrolled on mount to keep today in view. From md up the seven share
          the card, which is never narrower than about 700px there, so nothing
          scrolls. Five squares at the full gap need a column of about 105px;
          in a card narrower than 776px (a tablet, or a laptop window with the
          sidebar open) their gap tightens to the phone's, so they still fit. */}
      <div ref={scroller} className="@container relative mt-3 overflow-x-auto pb-5 [scrollbar-width:thin]">
        <ol className={cn("grid min-w-[490px] grid-cols-7", CARD_PX)}>
          {days.map((day, i) => {
            const future = day.iso > date;
            const today = day.iso === date;
            const prayedCount = day.prayed.filter(Boolean).length;
            return (
              <li
                key={day.iso}
                aria-current={today ? "date" : undefined}
                className={cn("min-w-0 pr-3 max-md:pr-1.5", i > 0 && "border-l border-line-soft pl-4 max-md:pl-2")}
              >
                <p className={cn("text-[14px]", today ? "font-medium text-ink" : "text-ink-3")}>
                  {dayName(day.iso, "short")} <span className="tnum">{dayNumber(day.iso)}</span>
                </p>
                <p className="mt-1.5 tnum" aria-label={`${day.done} of ${day.total} tasks done`}>
                  <span className={cn("text-[20px] leading-7 max-md:text-[18px]", future ? "text-ink-3" : "text-ink")}>{day.done}</span>
                  <span className="text-[13px] text-ink-3">/{day.total}</span>
                </p>
                <div
                  role="img"
                  aria-label={`${prayedCount} of 5 prayers recorded`}
                  className="mt-2.5 flex gap-1 @max-[776px]:gap-0.5"
                >
                  {day.prayed.map((on, k) => (
                    <span
                      key={PRAYER_NAMES[k]}
                      title={PRAYER_LABELS[PRAYER_NAMES[k]]}
                      className={cn(
                        "block size-3 shrink-0 rounded-[3px] max-md:size-2 max-md:rounded-[2px]",
                        on ? "bg-ink" : "border-[1.5px] border-line-strong",
                      )}
                    />
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </Card>
  );
}

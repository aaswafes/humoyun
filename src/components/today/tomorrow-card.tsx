"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore, tasksOn } from "@/lib/store";
import { addDays, dayName, dayNumber, formatDuration, formatTime, weekday } from "@/lib/date";
import { isJumuah } from "@/lib/prayer";
import { Card, CardFooter, CardHeader, CARD_ROW_PX, EndLink } from "@/components/ui/card";
import { columnTime } from "@/components/tasks/task-row";
import type { TimesTriple } from "@/components/salah/windows";
import { useFold } from "./fold";

const DAYS_AHEAD = 3;
const LINES = 3;

interface Line { key: string; at: number | null; what: string; value: string }

/**
 * Tomorrow, as the evening reads it: its first few items with their times
 * (Jumu'ah among them on a Friday), and "Plan ›", which opens tomorrow in the
 * calendar's day view. The old Coming up card is its footer now: the next
 * three days' count, and "Show" unfolds a row per day that opens that day.
 */
export function TomorrowCard({
  date, times, className,
}: {
  date: string;
  times: TimesTriple;
  className?: string;
}) {
  const router = useRouter();
  const tasks = useStore((s) => s.tasks);
  const hour12 = useStore((s) => s.hour12);
  const setSelectedDate = useStore((s) => s.setSelectedDate);
  const setCalendarView = useStore((s) => s.setCalendarView);
  const comingUp = useFold("rail.comingUp", false);

  const tomorrow = addDays(date, 1);
  const list = tasksOn(tasks, tomorrow).filter((t) => t.status !== "dropped");

  const lines: Line[] = [
    ...list.map((t): Line => ({
      key: t.id,
      at: t.start_min,
      what: t.title || "Untitled",
      value: t.start_min != null && t.end_min != null && t.end_min > t.start_min
        ? formatDuration(t.end_min - t.start_min)
        : t.duration_min ? formatDuration(t.duration_min) : "",
    })),
    ...(isJumuah(tomorrow, "dhuhr")
      ? [{ key: "jumuah", at: times.next.dhuhr, what: "Jumu'ah", value: "Prayer" }]
      : []),
  ]
    // Timed first, in clock order; anytime after, in the list's own order.
    .sort((a, b) => (a.at ?? 1e9) - (b.at ?? 1e9))
    .slice(0, LINES);

  const days = React.useMemo(
    () => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(date, i + 1)).map((iso) => {
      const day = tasksOn(tasks, iso).filter((t) => t.status !== "dropped");
      const timed = day.filter((t) => t.start_min != null);
      return {
        iso,
        count: day.length,
        first: timed[0] ?? day[0] ?? null,
        firstTimed: timed[0] ?? null,
        weekend: weekday(iso) === 0 || weekday(iso) === 6,
      };
    }),
    [tasks, date],
  );
  const ahead = days.reduce((sum, d) => sum + d.count, 0);

  function openDay(iso: string) {
    setSelectedDate(iso);
    setCalendarView("day");
    router.push("/calendar");
  }

  const timeCol = hour12 ? "w-[76px]" : "w-[48px]";

  return (
    <Card className={className} data-tour="today.tomorrow">
      <CardHeader
        title="Tomorrow"
        meta={
          <>
            {dayName(tomorrow)} {dayNumber(tomorrow)} · {list.length} task{list.length === 1 ? "" : "s"}
          </>
        }
        end={
          <EndLink
            href="/calendar"
            onClick={() => { setSelectedDate(tomorrow); setCalendarView("day"); }}
            aria-label="Plan tomorrow in the calendar"
          >
            Plan
          </EndLink>
        }
      />

      <div className={cn("pb-2 pt-1.5", CARD_ROW_PX)}>
        {lines.length === 0 ? (
          <p className="px-[var(--row-px)] py-2.5 text-[14px] text-ink-3">
            Nothing on it yet. Plan opens it in the calendar.
          </p>
        ) : (
          <ul className="px-[var(--row-px)]">
            {lines.map((line, i) => (
              <li
                key={line.key}
                className={cn("flex min-h-11 items-center gap-3 py-2", i > 0 && "border-t border-line-soft")}
              >
                <span
                  className={cn(
                    timeCol,
                    "shrink-0 text-[14px] tnum",
                    line.at != null ? "font-mono tracking-[-0.01em] text-ink" : "text-ink-3",
                  )}
                >
                  {line.at != null ? columnTime(line.at, hour12) : "Anytime"}
                </span>
                <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{line.what}</span>
                {line.value && <span className="shrink-0 text-[13px] text-ink-3 tnum">{line.value}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Coming up, folded into one line. */}
      <CardFooter className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          Next three days · <span className="font-medium text-ink">{ahead}</span> task{ahead === 1 ? "" : "s"}
        </span>
        <EndLink
          onClick={comingUp.toggle}
          aria-expanded={comingUp.open}
          aria-controls="today-coming-up"
          className="-mr-1.5"
        >
          {comingUp.open ? "Hide" : "Show"}
        </EndLink>
      </CardFooter>

      {comingUp.open && (
        <ul id="today-coming-up" className={cn("border-t border-line-soft pb-2", CARD_ROW_PX)}>
          {days.map((day) => (
            <li key={day.iso}>
              <button
                type="button"
                onClick={() => openDay(day.iso)}
                aria-label={
                  `Open ${dayName(day.iso)} ${dayNumber(day.iso)} — ` +
                  (day.count ? `${day.count} task${day.count === 1 ? "" : "s"}` : "nothing planned")
                }
                className="flex min-h-12 w-full cursor-pointer items-center gap-3 px-[var(--row-px)] py-2 text-left transition-colors duration-150 hover:bg-hover active:bg-active"
              >
                <span className="w-[52px] shrink-0 text-[13px] text-ink-3 tnum">
                  {dayName(day.iso, "short")} {dayNumber(day.iso)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[14px]", day.count ? "text-ink" : "text-ink-3")}>
                    {day.first?.title || (day.weekend ? "Clear weekend day" : "Nothing planned")}
                  </span>
                  <span className="block truncate text-[13px] text-ink-3 tnum">
                    {day.count
                      ? `${day.count} task${day.count === 1 ? "" : "s"}${
                          day.firstTimed ? ` · first at ${formatTime(day.firstTimed.start_min, hour12)}` : " · none timed"
                        }`
                      : "Tap to plan it"}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-3.5 shrink-0 text-ink-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

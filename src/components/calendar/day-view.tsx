"use client";

import * as React from "react";
import { useDroppable } from "@dnd-kit/core";
import { ArrowDownToLine, ChevronRight, Clock, Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  addDays, dayName, dayNumber, formatDuration, formatTime, friendlyDate,
  monthName, todayISO, yearOf,
} from "@/lib/date";
import { completionOn, useStore } from "@/lib/store";
import type { Task } from "@/lib/types";
import { Button, Progress, SectionLabel } from "@/components/ui/primitives";
import { TaskList } from "@/components/tasks/task-list";
import { Fold, ON_OFF, useFold } from "@/components/ui/fold";
import { TimeGrid } from "./time-grid";
import { DAY_MIN, isTimed, spanOf, workHoursOf, type DropPreview } from "./calendar-utils";

/** Minutes of the working window that already have a block on them. */
function busyInWindow(timed: Task[], from: number, to: number): number {
  const spans = timed
    .map(spanOf)
    .map((s) => ({ start: Math.max(s.start, from), end: Math.min(s.end, to) }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);

  let total = 0;
  let cursor = -1;
  for (const s of spans) {
    const start = Math.max(s.start, cursor);
    if (s.end > start) total += s.end - start;
    cursor = Math.max(cursor, s.end);
  }
  return total;
}

function Stat({
  icon: Icon, label, value, hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    // A key–value row, as in B's habits card: the label in ink-3, the value
    // right-aligned in ink.
    <div className="flex h-8 items-center gap-2 border-b border-line-soft last:border-b-0">
      <Icon className="size-3.5 shrink-0 text-ink-3" aria-hidden />
      <span className="text-[13px] text-ink-3">{label}</span>
      <span className="ml-auto text-[13px] font-medium text-ink tnum">{value}</span>
      {hint && <span className="text-[12px] text-ink-3 tnum">{hint}</span>}
    </div>
  );
}

export function DayView({
  date, hour12, preview,
}: {
  date: string;
  hour12: boolean;
  preview: DropPreview | null;
}) {
  const tasks = useStore((s) => s.tasks);
  const profile = useStore((s) => s.profile);
  const moveTask = useStore((s) => s.moveTask);
  const patch = useStore((s) => s.patch);
  const toast = useStore((s) => s.toast);

  // The four load figures are what you check while planning, not what you came
  // to the day for — so they rest folded behind the two that matter.
  const { open: loadOpen, setOpen: setLoadOpen } = useFold("humoyun.calendar.dayLoadOpen", false, ON_OFF);
  // A phone has the timeline to show first. The untimed list waits behind a
  // line that counts it; a laptop's column has the room and never folds it.
  const { open: listOpen, setOpen: setListOpen } = useFold("humoyun.calendar.dayUnscheduledOpen", false, ON_OFF);

  const { setNodeRef, isOver } = useDroppable({
    id: `dayside:${date}`,
    data: { type: "day", date },
  });

  const onDay = React.useMemo(
    () => tasks.filter((t) => t.date === date && !t.parent_id),
    [tasks, date],
  );
  const untimed = React.useMemo(
    () => onDay.filter((t) => !isTimed(t)).sort((a, b) => a.order_index - b.order_index),
    [onDay],
  );
  const timed = React.useMemo(() => onDay.filter(isTimed), [onDay]);

  const { done, total } = React.useMemo(() => completionOn(tasks, date), [tasks, date]);
  const work = React.useMemo(() => workHoursOf(profile), [profile]);

  const load = React.useMemo(() => {
    const spans = timed.map(spanOf);
    const scheduled = spans.reduce((n, s) => n + (s.end - s.start), 0);
    const busy = busyInWindow(timed, work.start, work.end);
    return {
      scheduled,
      free: Math.max(0, work.end - work.start - busy),
      first: spans.length ? Math.min(...spans.map((s) => s.start)) : null,
      last: spans.length ? Math.max(...spans.map((s) => s.end)) : null,
    };
  }, [timed, work]);


  // Yesterday's loose ends are the most common thing a day starts with.
  const carryOver = React.useMemo(() => {
    const prev = addDays(date, -1);
    return tasks.filter(
      (t) => t.date === prev && !t.parent_id && t.status !== "done" && t.status !== "dropped",
    );
  }, [tasks, date]);

  function pullCarryOver() {
    const snapshot = carryOver.map((t) => ({
      id: t.id, date: t.date, start_min: t.start_min, end_min: t.end_min, all_day: t.all_day,
    }));
    carryOver.forEach((t) => moveTask(t.id, date, isTimed(t) ? t.start_min : undefined));
    toast({
      title: `${snapshot.length} ${snapshot.length === 1 ? "task" : "tasks"} carried over`,
      description: `Moved to ${friendlyDate(date).toLowerCase()}.`,
      tone: "success",
      action: {
        label: "Undo",
        run: () => snapshot.forEach((prev) => patch("tasks", prev.id, prev)),
      },
    });
  }

  const previewed = preview?.dates.includes(date) ?? false;
  const isToday = date === todayISO();

  return (
    <div className="flex min-h-0 flex-1 gap-3 max-md:flex-col">
      {/* The day's side card. Its sections inset by --row-px, the same inset
          the task rows use, so the list runs edge to edge under them. */}
      <aside
        ref={setNodeRef}
        className={cn(
          "flex w-[300px] shrink-0 flex-col overflow-y-auto rounded-lg border border-line bg-raised py-4",
          "transition-colors duration-150 [--row-px:16px]",
          // Above the grid on a phone, and never more than part of the screen:
          // an open list scrolls inside it rather than squeezing the timeline.
          "max-md:max-h-[calc(42dvh/var(--ui-scale,1))] max-md:w-full max-md:py-1 max-md:overscroll-contain",
          (previewed || isOver) && "bg-selected",
          isOver && "ring-1 ring-inset ring-line-strong",
        )}
      >
        {/* The page header already says which day and how much of it is
            done; on a phone the hero and the bar would say it twice. */}
        <div className="px-4 max-md:hidden">
          <p
            className={cn(
              "text-[13px] font-medium",
              isToday ? "text-accent" : "text-ink-3",
            )}
          >
            {dayName(date)}
          </p>
          {/* The screen's one hero: the day number at 44px. */}
          <div className="flex items-baseline gap-2">
            <span className="display-serif text-[44px] leading-[1.05] text-ink tnum">
              {dayNumber(date)}
            </span>
            <span className="text-[14px] text-ink-3">
              {monthName(date)} <span className="tnum">{yearOf(date)}</span>
            </span>
          </div>
        </div>

        {/* The bar and the count say it once between them — the label above
            them said nothing the numbers did not. */}
        <div className="mt-4 flex items-center gap-2 px-4 max-md:hidden">
          <Progress value={done} max={Math.max(1, total)} height={4} className="flex-1" />
          <span className="shrink-0 text-[13px] text-ink-3 tnum">
            {done}/{total}
          </span>
        </div>

        <Fold
          className="mt-4 px-4 max-md:mt-0"
          label="Load"
          summary={`${formatDuration(load.scheduled)} · ${formatDuration(load.free)} free`}
          open={loadOpen}
          onOpenChange={setLoadOpen}
          keepMounted
          bodyClassName="pt-0.5"
        >
          <Stat
            icon={Clock}
            label="Scheduled"
            value={formatDuration(load.scheduled)}
            hint={timed.length ? `${timed.length} ${timed.length === 1 ? "block" : "blocks"}` : undefined}
          />
          <Stat
            icon={Sun}
            label="Free in work hours"
            value={formatDuration(load.free)}
            hint={`of ${formatDuration(work.end - work.start)}`}
          />
          {load.first != null && load.last != null && (
            <Stat
              icon={Clock}
              label="First to last"
              value={`${formatTime(load.first, hour12)} – ${formatTime(Math.min(load.last, DAY_MIN), hour12)}`}
            />
          )}
        </Fold>

        {carryOver.length > 0 && (
          // Loose ends are information, not an alert: a line of quiet text and
          // the one button that clears them, on spacing rather than a card.
          <div className="mt-4 px-4 max-md:mt-1 max-md:flex max-md:items-center max-md:gap-3">
            <p className="text-[13px] leading-snug text-ink-3 max-md:min-w-0 max-md:flex-1">
              {carryOver.length} unfinished {carryOver.length === 1 ? "task" : "tasks"} on{" "}
              {friendlyDate(addDays(date, -1)).toLowerCase()}.
            </p>
            <Button size="sm" className="mt-1.5 w-full max-md:mt-0 max-md:w-auto max-md:shrink-0" onClick={pullCarryOver}>
              <ArrowDownToLine className="size-3.5" />
              Bring {carryOver.length === 1 ? "it" : "them"} across
            </Button>
          </div>
        )}

        <div className="mt-6 min-h-0 flex-1 border-t border-line-soft pt-3 max-md:mt-1 max-md:border-t-0 max-md:pt-0">
          <div className="mb-1 flex items-baseline justify-between px-4 max-md:hidden">
            <SectionLabel>Unscheduled</SectionLabel>
            {untimed.length > 0 && (
              <span className="text-[12px] text-ink-3 tnum">{untimed.length}</span>
            )}
          </div>

          <button
            type="button"
            aria-expanded={listOpen}
            onClick={() => setListOpen(!listOpen)}
            className={cn(
              "flex h-9 w-full cursor-pointer items-center gap-1.5 px-4 text-left md:hidden",
              "transition-colors duration-150 hover:bg-hover touch:h-11",
            )}
          >
            <ChevronRight
              aria-hidden
              className={cn(
                "size-3.5 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)]",
                listOpen && "rotate-90",
              )}
            />
            <span className="shrink-0 text-[14px] font-medium text-ink">Unscheduled</span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink-3 tnum">
              {untimed.length ? `${untimed.length} without a time` : "nothing yet"}
            </span>
          </button>

          <div className={cn(!listOpen && "max-md:hidden")}>
            <TaskList
              tasks={untimed}
              sortable={false}
              composer
              composerDate={date}
              emptyDescription="Nothing without a time yet."
            />
          </div>
        </div>
      </aside>

      {/* min-h-0: stacked on a phone, the grid scrolls inside the screen
          rather than growing the page by its full twenty-four hours. */}
      <div className="flex min-w-0 flex-1 flex-col max-md:min-h-0">
        <TimeGrid dates={[date]} hour12={hour12} allDay="none" header={false} salah preview={preview} />
      </div>
    </div>
  );
}

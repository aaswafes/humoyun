"use client";

import * as React from "react";
import { Sun } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore, overdueTasks, prayerStreak, tasksOn } from "@/lib/store";
import { formatTime } from "@/lib/date";
import { prayerLabel } from "@/lib/prayer";
import type { Task } from "@/lib/types";
import { Button, EmptyState } from "@/components/ui/primitives";
import { Card, CardFooter, CardHeader, CARD_ROW_PX, EndLink, GroupLabel } from "@/components/ui/card";
import { PRAYER_SLOTS, slotAt, slotLabel } from "@/lib/prayer-slots";
import { InlineComposer, TaskList, type ListRowProps } from "@/components/tasks/task-list";
import { ledgerTimeCol } from "@/components/tasks/task-row";
import { openQuickAdd } from "@/components/shell/quick-add";
import { nextPrayer, openWindow, type TimesTriple } from "@/components/salah/windows";
import { HANDLED_STATUSES, SLOT_WORD } from "@/components/salah/prayer-state";
import { PlanStrip } from "./plan-strip";
import { DayLogPanel } from "./day-log-panel";
import { Leftovers } from "./leftovers";
import { useFold } from "@/components/ui/fold";
import { spanWords } from "./prayer-times";

const isClosed = (t: Task) => t.status === "done" || t.status === "dropped";

/** When a timed task stops: its end, or its start plus the estimate. */
function endOf(t: Task): number | null {
  if (t.start_min == null) return null;
  if (t.end_min != null && t.end_min > t.start_min) return t.end_min;
  if (t.duration_min) return t.start_min + t.duration_min;
  return null;
}

/**
 * "Rest of today": the day as one ledger, in the order it will be lived.
 *
 *   1. what is running now, in accent, with a Done button and its progress
 *   2. timed tasks before the coming prayer
 *   3. the coming prayer, as a quiet row
 *   4. timed tasks after it, then anytime tasks
 *   5. overdue and left-from-yesterday, as quiet groups
 *   6. the composer, then the time budget and the day log as folded rows
 *
 * Everything done or dropped folds into the footer ("5 done … Show ›"). The
 * rows are TaskList's own, in their ledger layout, so every row interaction
 * (menus, rename, drag, inspector, multi-select) works here as on any list.
 */
export function RestOfToday({
  date, nowMin, times, className,
}: {
  date: string;
  nowMin: number;
  times: TimesTriple;
  className?: string;
}) {
  const tasks = useStore((s) => s.tasks);
  const prayers = useStore((s) => s.prayers);
  const hour12 = useStore((s) => s.hour12);
  const moveTask = useStore((s) => s.moveTask);
  const toast = useStore((s) => s.toast);
  const setSelectedDate = useStore((s) => s.setSelectedDate);
  const setCalendarView = useStore((s) => s.setCalendarView);
  const doneFold = useFold("humoyun.today.doneOpen", false);

  const list = tasksOn(tasks, date);
  const overdue = overdueTasks(tasks, date);
  const open = list.filter((t) => !isClosed(t));
  const closed = list.filter(isClosed);
  const doneCount = closed.filter((t) => t.status === "done").length;
  const dropped = closed.length - doneCount;

  const timed = open.filter((t) => t.start_min != null);
  const untimed = open.filter((t) => t.start_min == null);
  // Untimed tasks given a stretch between prayers sit in that stretch's
  // group, in prayer order, from the stretch running now onwards; the
  // rest stay "anytime".
  const anytime = untimed.filter((t) => !t.prayer_slot);
  const nowSlot = slotAt(times.today, nowMin);
  const slotGroups = PRAYER_SLOTS
    .map((slot) => ({ slot, tasks: untimed.filter((t) => t.prayer_slot === slot) }))
    .filter((g) => g.tasks.length > 0)
    .sort((a, b) => {
      const rank = (x: typeof a.slot) => (PRAYER_SLOTS.indexOf(x) - PRAYER_SLOTS.indexOf(nowSlot) + 5) % 5;
      return rank(a.slot) - rank(b.slot);
    });

  // What is running now: started, not yet over. Two that overlap: the one
  // that started last is the one in hand.
  const current = timed
    .filter((t) => t.start_min! <= nowMin && (endOf(t) ?? -1) > nowMin)
    .sort((a, b) => b.start_min! - a.start_min!)[0] ?? null;

  const next = nextPrayer(times, nowMin);
  const openWin = openWindow(times, nowMin);
  const prayerAt = next.tomorrow ? null : next.at;
  const nextLabel = prayerLabel(next.name, date);
  // The old Salah rail's streak (days with all five prayed), from the same
  // helper as the Salah page's month card, so both pages show one number.
  const streak = React.useMemo(() => prayerStreak(prayers, date), [prayers, date]);
  const streakNote = streak > 0 ? ` · ${streak}-day streak` : "";

  function nowNote(t: Task): string {
    const end = endOf(t)!;
    const left = `${spanWords(end - nowMin)} left`;
    if (prayerAt == null) return `${left} · ends ${formatTime(end, hour12)}`;
    const gap = prayerAt - end;
    if (gap === 0) return `${left} · ends at ${nextLabel}`;
    if (gap > 0 && gap <= 120) return `${left} · ends ${spanWords(gap)} before ${nextLabel}`;
    if (gap < 0) return `${left} · runs into ${nextLabel}`;
    return `${left} · ends ${formatTime(end, hour12)}`;
  }

  const rowProps = (t: Task): ListRowProps => {
    if (!current || t.id !== current.id) return { ledger: true };
    const end = endOf(t)!;
    return {
      ledger: true,
      now: { note: nowNote(t), progress: (nowMin - t.start_min!) / (end - t.start_min!) },
    };
  };

  // The quiet prayer row: the next prayer today, or after Isha the window
  // still open. Its sub-line keeps what the old Salah rail said about the
  // open window: how long is left of it.
  const prayerRow = (() => {
    if (prayerAt != null) {
      const sub = openWin && openWin.name !== next.name
        ? `Prayer · ${prayerLabel(openWin.name, date)} open, ${spanWords(openWin.remaining)} left`
        : "Prayer";
      return { at: prayerAt, name: nextLabel, sub: sub + streakNote };
    }
    if (openWin) {
      const status = prayers.find((p) => p.date === date && p.name === openWin.name)?.status ?? "none";
      const logged = HANDLED_STATUSES.includes(status) ? ` · ${SLOT_WORD[status]}` : "";
      return {
        at: openWin.window.start,
        name: prayerLabel(openWin.name, date),
        sub: `Prayer · open until ${formatTime(((openWin.window.end % 1440) + 1440) % 1440, hour12)}${logged}${streakNote}`,
      };
    }
    return null;
  })();

  // The prayer row takes its place in clock order among the timed tasks;
  // only the running one goes ahead of it.
  const rest = timed.filter((t) => t !== current);
  const splitAt = prayerRow?.at ?? Number.POSITIVE_INFINITY;
  const before = rest.filter((t) => t.start_min! < splitAt);
  const after = rest.filter((t) => t.start_min! >= splitAt);
  const head = current ? [current, ...before] : before;

  function rescheduleOverdue() {
    const snapshot = overdue.map((t) => ({ id: t.id, date: t.date }));
    snapshot.forEach((s) => moveTask(s.id, date));
    toast({
      title: `Moved ${snapshot.length} task${snapshot.length === 1 ? "" : "s"} to today`,
      tone: "success",
      action: { label: "Undo", run: () => snapshot.forEach((s) => moveTask(s.id, s.date)) },
    });
  }

  const lists = (tasks: Task[], extra?: Partial<React.ComponentProps<typeof TaskList>>) => (
    <TaskList
      tasks={tasks}
      sortable={false}
      controls={false}
      composerDate={date}
      rowProps={rowProps}
      {...extra}
    />
  );

  const metaText = open.length
    ? `${open.length} to go`
    : list.length ? "All done" : "Nothing planned";

  return (
    <Card className={className} data-tour="today.tasks" aria-labelledby="rest-of-today">
      <CardHeader
        titleId="rest-of-today"
        title="Rest of today"
        meta={metaText}
        end={
          <EndLink
            href="/calendar"
            onClick={() => { setSelectedDate(date); setCalendarView("day"); }}
          >
            Calendar
          </EndLink>
        }
      />

      <div className={cn("mt-2", CARD_ROW_PX)}>
        {/* Column heads only where there are columns: on a phone the time
            moves under each title and the rows are two lines. The two blank
            heads hold the row menu's place and the done column's. */}
        {open.length > 0 && (
          <div aria-hidden className="flex h-9 items-center gap-3 border-b border-line px-[var(--row-px)] text-[12px] text-ink-3 max-md:hidden">
            <span className={cn(ledgerTimeCol(hour12), "shrink-0")}>Time</span>
            <span className="min-w-0 flex-1">Task</span>
            <span className="shrink-0 pr-1">Length</span>
            <span className="w-9 shrink-0" />
            <span className="w-[76px] shrink-0" />
          </div>
        )}

        <div className="divide-y divide-line-soft max-md:border-t max-md:border-line-soft">
          {list.length === 0 && (
            <EmptyState
              icon={Sun}
              title="Nothing planned for today"
              description="Write down the one thing that would make today count, then build the rest around it."
              action={
                <Button variant="primary" size="sm" onClick={openQuickAdd}>
                  Add a task
                </Button>
              }
              className="py-10"
            />
          )}

          {head.length > 0 && lists(head)}

          {prayerRow && (
            <div className="flex min-h-14 items-center gap-3 px-[var(--row-px)] py-2">
              <span className={cn(ledgerTimeCol(hour12), "shrink-0 font-mono text-[14px] tracking-[-0.01em] text-ink-3 tnum max-md:hidden")}>
                {formatTime(prayerRow.at, hour12, { pad: true })}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium text-ink">{prayerRow.name}</span>
                <span className="block text-[13px] text-ink-3">
                  <span className="md:hidden">
                    <span className="font-mono tnum">{formatTime(prayerRow.at, hour12, { pad: true })}</span> ·{" "}
                  </span>
                  {prayerRow.sub}
                </span>
              </span>
              <span aria-hidden className="shrink-0 pr-1 text-[13px] text-ink-3 max-md:hidden">—</span>
              <span aria-hidden className="w-9 shrink-0 max-md:hidden" />
              <span aria-hidden className="w-[76px] shrink-0 max-md:hidden" />
            </div>
          )}

          {after.length > 0 && lists(after)}

          {slotGroups.map((g) => (
            <section key={g.slot} aria-label={slotLabel(g.slot)}>
              <GroupLabel
                className="min-h-9 px-[var(--row-px)] pt-3 pb-1.5"
                count={g.tasks.length}
                end={g.slot === nowSlot ? <span className="text-accent">Now</span> : undefined}
              >
                {slotLabel(g.slot)}
              </GroupLabel>
              {lists(g.tasks)}
            </section>
          ))}

          {anytime.length > 0 && slotGroups.length > 0 && (
            <GroupLabel className="min-h-9 px-[var(--row-px)] pt-3 pb-1.5" count={anytime.length}>
              Anytime
            </GroupLabel>
          )}
          {anytime.length > 0 && lists(anytime, { sortable: true, controls: undefined, insertBetween: true })}

          {overdue.length > 0 && (
            <section aria-label={`${overdue.length} overdue`}>
              <div className="flex min-h-11 items-center gap-2 px-[var(--row-px)] py-1.5">
                <h3 className="text-[14px] font-medium text-ink">Overdue</h3>
                <span className="text-[14px] tnum text-danger">{overdue.length}</span>
                <Button size="xs" variant="ghost" onClick={rescheduleOverdue} className="ml-auto [--touch-hit:-10px_-4px]">
                  Reschedule all to today
                </Button>
              </div>
              <div className="border-t border-line-soft">{lists(overdue, { showDate: true })}</div>
            </section>
          )}

          <Leftovers today={date} />

          <InlineComposer date={date} />

          {list.length > 0 && <PlanStrip date={date} minutesNow={nowMin} />}

          <DayLogPanel key={date} date={date} />

          {doneFold.open && closed.length > 0 && (
            <div id="today-done-rows">{lists(closed)}</div>
          )}
        </div>
      </div>

      {closed.length > 0 && (
        // One truncating line on a desktop. On a phone it stacks, as in the
        // reference: the count, the titles clamped to two lines, then Show on
        // a line of its own, so the footer never runs to four lines.
        <CardFooter className="flex items-center gap-3 max-md:block">
          <span className="min-w-0 flex-1 truncate max-md:block max-md:whitespace-normal">
            <span className="mr-2 font-medium text-ink">{doneCount} done</span>
            {dropped > 0 && <span className="mr-2">{dropped} dropped</span>}
            {!doneFold.open && (
              <span className="max-md:mt-0.5 max-md:line-clamp-2">
                {closed.map((t) => t.title || "Untitled").join(" · ")}
              </span>
            )}
          </span>
          <EndLink
            onClick={doneFold.toggle}
            aria-expanded={doneFold.open}
            aria-controls="today-done-rows"
            className="-mr-1.5 max-md:-ml-1.5 max-md:mt-1.5"
          >
            {doneFold.open ? "Hide" : "Show"}
          </EndLink>
        </CardFooter>
      )}
    </Card>
  );
}

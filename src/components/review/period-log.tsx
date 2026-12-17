"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, Ban, Calendar, Check, ChevronRight, Flag,
  Inbox, MoreHorizontal, Sun,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, formatDate, dayName, dayNumber, todayISO } from "@/lib/date";
import type { Horizon, Task } from "@/lib/types";
import { Button, EmptyState, IconButton, Segmented } from "@/components/ui/primitives";
import { ConfirmDialog, MenuItem, MenuLabel, MenuSeparator, Popover } from "@/components/ui/overlays";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import { TaskRow } from "@/components/tasks/task-row";
import { CardFooter, CARD_PX, CARD_ROW_PX, CARD_ROWS } from "@/components/ui/card";
import { MoreRow, Section, SectionFoldCard } from "./section";
import { plural } from "./metrics";
import { dayEntries, type DayEntry } from "./derive";
import { SCOPE_NOUN, shiftDateByScope, shiftPeriod, type Period } from "./period";

const DAY_PAGE = 10;
const SLIPPED_PAGE = 25;

type SlipSort = "date" | "priority";

/** A goal made out of a slipped task inherits the review's own horizon. */
const HORIZON_OF: Record<Period["scope"], Horizon> = { week: "week", month: "month", year: "year" };

export function PeriodLog({ period, weekStartDay }: { period: Period; weekStartDay: number }) {
  const router = useRouter();
  const tasks = useStore((s) => s.tasks);
  const moveTask = useStore((s) => s.moveTask);
  const patch = useStore((s) => s.patch);
  const insert = useStore((s) => s.insert);
  const remove = useStore((s) => s.remove);
  const toast = useStore((s) => s.toast);

  const [dayLimit, setDayLimit] = React.useState(DAY_PAGE);
  const [slipLimit, setSlipLimit] = React.useState(SLIPPED_PAGE);
  const [sort, setSort] = React.useState<SlipSort>("date");
  const [confirmDrop, setConfirmDrop] = React.useState(false);

  const noun = SCOPE_NOUN[period.scope];
  const nextStart = shiftPeriod(period.scope, period.start, 1);
  const over = period.phase === "past";

  const { entries, done, slipped, busiest, quietest } = React.useMemo(() => {
    const list = dayEntries(period.days, tasks);
    const withWork = list.filter((d) => d.done.length > 0);
    const open = list.flatMap((d) => d.open);
    return {
      entries: withWork,
      done: withWork.reduce((sum, d) => sum + d.done.length, 0),
      slipped: open,
      busiest: [...withWork].sort((a, b) => b.done.length - a.done.length)[0],
      quietest: [...list].filter((d) => d.date <= todayISO()).sort((a, b) => a.done.length - b.done.length)[0],
    };
  }, [period.days, tasks]);

  const sortedSlipped = React.useMemo(() => {
    const copy = [...slipped];
    if (sort === "priority") {
      copy.sort((a, b) => b.priority - a.priority || (a.date ?? "").localeCompare(b.date ?? ""));
    } else {
      copy.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || a.order_index - b.order_index);
    }
    return copy;
  }, [slipped, sort]);

  // ---- actions -------------------------------------------------
  function moveMany(list: Task[], resolve: (t: Task) => string | null, label: string) {
    if (!list.length) return;
    const before = list.map((t) => ({ id: t.id, date: t.date }));
    list.forEach((t) => moveTask(t.id, resolve(t)));
    toast({
      title: `Moved ${list.length} ${plural(list.length, "task")} ${label}`,
      tone: "success",
      action: { label: "Undo", run: () => before.forEach((b) => moveTask(b.id, b.date)) },
    });
  }

  function dropMany(list: Task[]) {
    if (!list.length) return;
    const before = list.map((t) => ({ id: t.id, status: t.status }));
    list.forEach((t) => patch("tasks", t.id, { status: "dropped" }));
    toast({
      title: `Dropped ${list.length} ${plural(list.length, "task")}`,
      description: "They stay on their date but stop counting.",
      action: { label: "Undo", run: () => before.forEach((b) => patch("tasks", b.id, { status: b.status })) },
    });
  }

  function promote(task: Task) {
    const goal = insert("goals", {
      title: task.title || "Untitled",
      horizon: HORIZON_OF[period.scope],
      start_date: nextStart,
      end_date: shiftDateByScope(period.scope, period.end, 1),
      color: task.color ?? "blue",
      status: "active",
      description: `Promoted from a task that slipped in ${period.title}.`,
    });
    const previous = { date: task.date, goal_id: task.goal_id };
    patch("tasks", task.id, { goal_id: goal.id, date: shiftDateByScope(period.scope, task.date ?? nextStart, 1) });
    toast({
      title: `“${goal.title}” is now a ${HORIZON_OF[period.scope]} goal`,
      description: "The task moved forward and points at it.",
      tone: "success",
      action: {
        label: "Undo",
        run: () => { patch("tasks", task.id, previous); remove("goals", goal.id); },
      },
    });
  }

  const visibleDays = entries.slice(0, dayLimit);
  const visibleSlipped = sortedSlipped.slice(0, slipLimit);

  return (
    <Section id="review-log" label="The log" note="What closed, and what did not" className="space-y-3">
      <SectionFoldCard
        id="review-happened"
        storageKey="humoyun.review.log"
        title="What happened"
        meta={
          done
            ? `${done} ${plural(done, "task")} closed across ${entries.length} ${plural(entries.length, "day")}`
            : `nothing closed this ${noun} yet`
        }
      >
        {done === 0 ? (
          <EmptyState
            icon={Sun}
            title={`Nothing was ticked off this ${noun}`}
            description="Completed tasks gather here day by day, so the review starts from what you actually did rather than what you meant to do."
            action={
              <Button size="sm" variant="secondary" onClick={() => router.push("/")}>
                Go to Today
              </Button>
            }
          />
        ) : (
          <>
            <div className={cn(CARD_ROWS, "border-t border-line-soft")}>
              {visibleDays.map((entry) => (
                <DayGroup key={entry.date} entry={entry} defaultOpen={entries.length <= 3} />
              ))}
            </div>
            {entries.length > visibleDays.length && (
              <MoreRow onClick={() => setDayLimit((n) => n + DAY_PAGE * 2)}>
                Show {entries.length - visibleDays.length} more {plural(entries.length - visibleDays.length, "day")}
              </MoreRow>
            )}
            {((entries.length > 1 && busiest) || (quietest && quietest.done.length === 0 && period.phase !== "future")) && (
              <CardFooter className="flex flex-wrap gap-x-4 gap-y-1">
                {entries.length > 1 && busiest && (
                  <span>
                    Best day: <span className="font-medium text-ink">{formatDate(busiest.date, { weekday: true })}</span>
                    {" · "}{busiest.done.length} closed
                  </span>
                )}
                {quietest && quietest.done.length === 0 && period.phase !== "future" && (
                  <span>{formatDate(quietest.date)} closed nothing at all.</span>
                )}
              </CardFooter>
            )}
          </>
        )}
      </SectionFoldCard>

      {/* Planning the next stretch starts here: every row can be carried, moved or dropped. */}
      <SectionFoldCard
        id="review-slipped"
        storageKey="humoyun.review.slipped"
        title={over ? "What slipped" : period.phase === "future" ? "Booked ahead" : "Still open"}
        meta={
          slipped.length
            ? `${slipped.length} ${plural(slipped.length, "task")} dated this ${noun}, ${period.phase === "future" ? "not started" : "unfinished"}`
            : over
              ? "nothing slipped"
              : "nothing outstanding"
        }
      >
        {slipped.length === 0 ? (
          <div className={cn("flex min-h-11 items-center gap-2 border-t border-line-soft py-3 text-[14px] text-ink-2", CARD_PX)}>
            <Check className="size-4 shrink-0 text-ink-3" strokeWidth={2.5} />
            {over
              ? `Nothing slipped. Every task dated this ${noun} was closed.`
              : period.phase === "future"
                ? `Nothing is booked for this ${noun} yet.`
                : `Nothing outstanding so far this ${noun}.`}
          </div>
        ) : (
          <>
            {/* The bulk tools live with the list they act on, not in the page chrome. */}
            <div className={cn("flex flex-wrap items-center gap-2 pb-3", CARD_PX)}>
              <Segmented
                size="sm"
                value={sort}
                onChange={setSort}
                options={[
                  { value: "date", label: "By date", title: "Oldest first" },
                  { value: "priority", label: "By priority", title: "Highest flag first" },
                ]}
              />
              <div className="ml-auto flex items-center gap-1">
                <Button
                  size="sm"
                  variant="secondary"
                  title={`Every task keeps its weekday and moves one ${noun} forward`}
                  onClick={() => moveMany(sortedSlipped, (t) => shiftDateByScope(period.scope, t.date as string, 1), `to next ${noun}`)}
                >
                  <ArrowRight className="size-3.5" />
                  Carry over
                </Button>
                <Popover
                  align="end"
                  className="w-[230px]"
                  trigger={<IconButton label="More actions for everything that slipped" size="md"><MoreHorizontal /></IconButton>}
                >
                  {(close) => (
                    <>
                      <MenuLabel>All {slipped.length} tasks</MenuLabel>
                      <MenuItem
                        icon={Calendar}
                        onClick={() => { moveMany(sortedSlipped, () => nextStart, `to ${formatDate(nextStart)}`); close(); }}
                      >
                        Stack on {formatDate(nextStart, { weekday: false })}
                      </MenuItem>
                      <MenuItem
                        icon={ArrowRight}
                        onClick={() => { moveMany(sortedSlipped, () => todayISO(), "to today"); close(); }}
                      >
                        Move to today
                      </MenuItem>
                      <MenuItem
                        icon={Inbox}
                        onClick={() => { moveMany(sortedSlipped, () => null, "to the Inbox"); close(); }}
                      >
                        Send to Inbox
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem icon={Ban} danger onClick={() => { setConfirmDrop(true); close(); }}>
                        Drop all
                      </MenuItem>
                    </>
                  )}
                </Popover>
              </div>
            </div>

            <div className={cn(CARD_ROWS, CARD_ROW_PX, "border-t border-line-soft")}>
              {visibleSlipped.map((task) => (
                <SlippedRow
                  key={task.id}
                  task={task}
                  scope={period.scope}
                  weekStartDay={weekStartDay}
                  onPush={() => moveMany([task], (t) => shiftDateByScope(period.scope, t.date as string, 1), `to next ${noun}`)}
                  onMoveTo={(iso) => moveMany([task], () => iso, `to ${formatDate(iso)}`)}
                  onInbox={() => moveMany([task], () => null, "to the Inbox")}
                  onDrop={() => dropMany([task])}
                  onPromote={() => promote(task)}
                />
              ))}
            </div>
            {sortedSlipped.length > visibleSlipped.length && (
              <MoreRow onClick={() => setSlipLimit((n) => n + SLIPPED_PAGE * 2)}>
                Show {sortedSlipped.length - visibleSlipped.length} more
              </MoreRow>
            )}
          </>
        )}
      </SectionFoldCard>

      <ConfirmDialog
        open={confirmDrop}
        onClose={() => setConfirmDrop(false)}
        onConfirm={() => dropMany(sortedSlipped)}
        title={`Drop ${slipped.length} ${plural(slipped.length, "task")}?`}
        description="They keep their date but stop counting towards anything. You can undo this straight after."
        confirmLabel="Drop them"
      />
    </Section>
  );
}

// ---------------------------------------------------------
// One day of the log: a 44px row that opens onto the tasks it closed.
// ---------------------------------------------------------
function DayGroup({ entry, defaultOpen }: { entry: DayEntry; defaultOpen: boolean }) {
  const [open, setOpen] = React.useState(defaultOpen);
  const panelId = React.useId();

  return (
    <div>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn(
          "flex min-h-11 w-full items-center gap-3 py-2.5 text-left cursor-pointer",
          "transition-colors duration-150 hover:bg-hover",
          CARD_PX,
        )}
      >
        <span className="w-6 shrink-0 text-[14px] text-ink-3 tnum">{dayNumber(entry.date)}</span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">{dayName(entry.date, "long")}</span>
        <span className="shrink-0 text-[13px] text-ink-3 tnum">
          <span className="font-medium text-ink">{entry.done.length}</span> {plural(entry.done.length, "task")}
          {entry.open.length > 0 && ` · ${entry.open.length} left`}
        </span>
        <ChevronRight
          aria-hidden
          className={cn(
            "size-3.5 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)]",
            open && "rotate-90",
          )}
        />
      </button>

      {open && (
        <div
          id={panelId}
          // Indented to the day's name, so the rules show which day a task belongs to.
          className="anim-fade divide-y divide-line-soft border-t border-line-soft pl-[52px] pr-4 [--row-px:0px] md:pl-14 md:pr-5"
        >
          {entry.done.map((task) => (
            <TaskRow key={task.id} task={task} compact showSubtasks={false} dragHandle={<span />} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------
// A ledger row of the slipped list: the task as it is, then the one move that
// is nearly always right (forward one period), then everything else.
// ---------------------------------------------------------
function SlippedRow({
  task, scope, weekStartDay, onPush, onMoveTo, onInbox, onDrop, onPromote,
}: {
  task: Task;
  scope: Period["scope"];
  weekStartDay: number;
  onPush: () => void;
  onMoveTo: (iso: string) => void;
  onInbox: () => void;
  onDrop: () => void;
  onPromote: () => void;
}) {
  const target = shiftDateByScope(scope, task.date as string, 1);
  const noun = SCOPE_NOUN[scope];

  return (
    // On the phone the task takes the full width and its moves drop to a short
    // second line; beside it, three controls left the title two letters wide.
    <div className="flex items-center gap-1 pr-2 max-sm:flex-wrap max-sm:gap-0 max-sm:pr-0 md:pr-3">
      <div className="min-w-0 flex-1 max-sm:basis-full">
        <TaskRow task={task} showDate compact showSubtasks={false} dragHandle={<span />} />
      </div>

      <div className="flex shrink-0 items-center gap-1 max-sm:-mt-1.5 max-sm:w-full max-sm:justify-end max-sm:pb-1.5 max-sm:pr-2">
        <Button
          size="xs"
          variant="ghost"
          onClick={onPush}
          aria-label={`Move ${task.title || "task"} to ${formatDate(target)}`}
          title={`Move to ${formatDate(target)}`}
          className="shrink-0 text-ink-3"
        >
          Next {noun}
          <ArrowRight className="size-3.5" />
        </Button>

        <Popover
          align="end"
          className="w-[236px]"
          trigger={
            <IconButton label={`More options for ${task.title || "this task"}`} size="md">
              <MoreHorizontal />
            </IconButton>
          }
        >
          {(close) => (
            <>
              <MenuItem icon={ArrowRight} onClick={() => { onMoveTo(todayISO()); close(); }}>
                Move to today
              </MenuItem>
              <MenuItem icon={ArrowRight} onClick={() => { onMoveTo(addDays(todayISO(), 1)); close(); }}>
                Move to tomorrow
              </MenuItem>
              <MenuItem icon={Inbox} onClick={() => { onInbox(); close(); }}>
                Send to Inbox
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={Flag} onClick={() => { onPromote(); close(); }}>
                Make it a {HORIZON_OF[scope]} goal
              </MenuItem>
              <MenuItem icon={Ban} danger onClick={() => { onDrop(); close(); }}>
                Drop it
              </MenuItem>
              <MenuSeparator />
              <MenuLabel>Move to date</MenuLabel>
              <div className="px-1 pb-1">
                <MiniCalendar
                  value={task.date ?? todayISO()}
                  weekStart={weekStartDay}
                  onChange={(iso) => { onMoveTo(iso); close(); }}
                />
              </div>
            </>
          )}
        </Popover>
      </div>
    </div>
  );
}

/** The same two lists, as text, for the copyable summary. */
export function logLines(period: Period, tasks: Task[], limit = 12): string[] {
  const inRange = new Set(period.days);
  const scoped = tasks.filter((t) => !!t.date && inRange.has(t.date) && !t.parent_id && t.status !== "dropped");
  const done = scoped.filter((t) => t.status === "done");
  const open = scoped.filter((t) => t.status !== "done");
  const lines: string[] = [];

  lines.push(`Closed (${done.length}):`);
  done.slice(0, limit).forEach((t) => lines.push(`  - ${t.title || "Untitled"} (${formatDate(t.date as string)})`));
  if (done.length > limit) lines.push(`  …and ${done.length - limit} more`);

  lines.push(`Still open (${open.length}):`);
  open.slice(0, limit).forEach((t) => lines.push(`  - ${t.title || "Untitled"} (${formatDate(t.date as string)})`));
  if (open.length > limit) lines.push(`  …and ${open.length - limit} more`);

  return lines;
}

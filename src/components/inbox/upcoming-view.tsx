"use client";

import * as React from "react";
import { CalendarDays, ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore, overdueTasks, tasksOn } from "@/lib/store";
import { addDays, formatDate, friendlyDate, todayISO } from "@/lib/date";
import type { Task } from "@/lib/types";
import { Button, EmptyState, IconButton } from "@/components/ui/primitives";
import { openQuickAdd } from "@/components/shell/quick-add";
import { InlineComposer } from "@/components/tasks/task-list";
import { useTriage, useRegisterRows, useRegisterRowDrop, useRegisterSummary } from "./triage-context";
import { useTriageActions } from "./actions";
import { TriageRow, DateDropZone } from "./triage-dnd";
import { QuickSchedule } from "./quick-schedule";
import { DayHeader, LabelHeader } from "./group-header";

const STEP = 14;

export function UpcomingView({ onSeeAll }: { onSeeAll: () => void }) {
  const tasks = useStore((s) => s.tasks);
  const moveTask = useStore((s) => s.moveTask);
  const toast = useStore((s) => s.toast);
  const { selecting, announce } = useTriage();
  const actions = useTriageActions();

  const [horizon, setHorizon] = React.useState(STEP);
  const [collapsed, setCollapsed] = React.useState<ReadonlySet<string>>(() => new Set<string>());
  const [overdueOpen, setOverdueOpen] = React.useState(true);

  const today = todayISO();
  const overdue = React.useMemo(() => overdueTasks(tasks, today), [tasks, today]);

  const days = React.useMemo(() => {
    const out: { iso: string; items: Task[] }[] = [];
    for (let i = 0; i < horizon; i++) {
      const iso = addDays(today, i);
      const items = tasksOn(tasks, iso);
      if (items.length) out.push({ iso, items });
    }
    return out;
  }, [tasks, today, horizon]);

  const horizonEnd = addDays(today, horizon - 1);
  const beyond = React.useMemo(
    () => tasks.filter((t) => t.date && t.date > horizonEnd && t.status !== "done" && !t.parent_id),
    [tasks, horizonEnd],
  );

  const scheduled = React.useMemo(
    () => days.reduce((n, d) => n + d.items.filter((t) => t.status !== "done").length, 0),
    [days],
  );

  // One line, in the surface's one slot. The overdue count is not repeated
  // here — the tab badge carries that alarm, and the section below names it.
  useRegisterSummary(
    days.length
      ? `${scheduled} open across ${days.length} ${days.length === 1 ? "day" : "days"}`
      : "",
  );

  // A collapsed day's rows are not on screen, so the keyboard must not walk into them.
  const order = React.useMemo(
    () => [
      ...(overdueOpen ? overdue.map((t) => t.id) : []),
      ...days.filter((d) => !collapsed.has(d.iso)).flatMap((d) => d.items.map((t) => t.id)),
    ],
    [overdue, days, collapsed, overdueOpen],
  );
  useRegisterRows(order);

  // Dropping a row on another row in a dated list means "join that day".
  const onRowDrop = React.useCallback(
    (overId: string, ids: string[]) => {
      const target = tasks.find((t) => t.id === overId);
      if (!target?.date) return;
      const movers = ids.filter((id) => tasks.find((t) => t.id === id)?.date !== target.date);
      if (!movers.length) return;
      actions.moveToDate(movers, target.date);
    },
    [tasks, actions],
  );
  useRegisterRowDrop(onRowDrop);

  function toggleDay(iso: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(iso)) next.delete(iso);
      else next.add(iso);
      return next;
    });
  }

  function pullOverdueForward() {
    const before = overdue.map((t) => [t.id, t.date] as const);
    overdue.forEach((t) => moveTask(t.id, today));
    toast({
      title: `${before.length} moved to today`,
      action: { label: "Undo", run: () => before.forEach(([id, date]) => moveTask(id, date)) },
    });
    announce(`${before.length} overdue tasks moved to today`);
  }

  if (!overdue.length && !days.length) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="The next two weeks are clear"
        description="Everything you schedule between today and the end of the fortnight collects here, grouped by day with the overdue pinned on top."
        action={<Button variant="primary" size="sm" onClick={openQuickAdd}>Plan something</Button>}
      />
    );
  }

  // Sections are ledger groups: each header carries a `line` rule, its rows
  // `line-soft` ones, and a `line` rule closes a day before the next begins.
  return (
    <div>
      <div className="divide-y divide-line">
        {overdue.length > 0 && (
          <section aria-label="Overdue">
            <LabelHeader
              title="Overdue"
              count={overdue.length}
              tone="danger"
              action={
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="xs" onClick={pullOverdueForward}>
                    Move all to today
                  </Button>
                  <IconButton
                    onClick={() => setOverdueOpen((v) => !v)}
                    aria-expanded={overdueOpen}
                    label={overdueOpen ? "Collapse overdue" : "Expand overdue"}
                  >
                    <ChevronDown
                      aria-hidden
                      className={cn("transition-transform duration-200", !overdueOpen && "-rotate-90")}
                    />
                  </IconButton>
                </div>
              }
            />
            {overdueOpen && (
              <div className="divide-y divide-line-soft">
                {overdue.map((task) => (
                  <TriageRow
                    key={task.id}
                    task={task}
                    order={order}
                    showDate
                    trailing={<QuickSchedule task={task} presets={false} />}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {days.map(({ iso, items }) => {
          const isOpen = !collapsed.has(iso);
          const done = items.filter((t) => t.status === "done").length;
          return (
            <section key={iso} aria-label={`${friendlyDate(iso)}, ${items.length} tasks`}>
              <DateDropZone iso={iso} slot="day">
                {({ isOver }) => (
                  <DayHeader
                    iso={iso}
                    done={done}
                    total={items.length}
                    collapsed={!isOpen}
                    onToggle={() => toggleDay(iso)}
                    dropActive={isOver}
                  />
                )}
              </DateDropZone>

              {isOpen && (
                <div className="divide-y divide-line-soft">
                  {items.map((task) => (
                    <TriageRow
                      key={task.id}
                      task={task}
                      order={order}
                      trailing={<QuickSchedule task={task} presets={false} />}
                    />
                  ))}
                  {!selecting && (
                    // Half-faded until hovered — and a finger never hovers, so on
                    // touch it is simply there, still quiet in its placeholder grey.
                    <InlineComposer
                      date={iso}
                      placeholder={`Add to ${friendlyDate(iso)}`}
                      className="opacity-60 transition-opacity hover:opacity-100 focus-within:opacity-100 touch:py-3 touch:opacity-100"
                    />
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* The card's footer: how far the list reaches, and what lies past it. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-[var(--row-px,6px)] py-3">
        <Button variant="secondary" size="sm" onClick={() => setHorizon((h) => h + STEP)}>
          Show {STEP} more days
        </Button>
        <span className="text-[13px] text-ink-3">
          through {formatDate(addDays(today, horizon + STEP - 1), { weekday: false })}
        </span>
        {beyond.length > 0 && (
          <button
            onClick={onSeeAll}
            className="group/beyond relative ml-auto flex items-center gap-1 rounded-md px-2 py-1.5 text-left text-[14px] font-medium text-ink hover:bg-hover cursor-pointer transition-colors duration-150 touch-hit [--touch-hit:-8px_0px]"
          >
            <span className="tnum">{beyond.length}</span>
            <span>scheduled after {formatDate(horizonEnd, { weekday: false })}</span>
            <ChevronRight
              aria-hidden
              className="size-3.5 transition-transform duration-200 ease-[var(--ease-out-apple)] group-hover/beyond:translate-x-0.5"
            />
          </button>
        )}
      </div>
    </div>
  );
}

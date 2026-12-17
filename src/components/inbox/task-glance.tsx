"use client";

import * as React from "react";
import { Check, Flag, Repeat } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore, subtasksOf } from "@/lib/store";
import { formatDuration, formatRange, friendlyDate, todayISO } from "@/lib/date";
import type { Task } from "@/lib/types";

/** As on TaskRow: low an outline in ink-3, medium filled ink-2, only urgent is red. */
const PRIORITY_CLASS = ["", "text-ink-3", "text-ink-2", "text-danger"];

/**
 * A read-only portrait of a task. It exists because select mode needs a row
 * whose entire subtree is inert: TaskRow carries seven controls, and a row
 * that is itself a selection control cannot contain any of them — neither for
 * the mouse nor, more importantly, for the Tab key. Also drawn inside the drag
 * overlay, where a live control would be meaningless.
 */
export function TaskGlance({
  task, showDate, dense,
}: {
  task: Task;
  showDate?: boolean;
  dense?: boolean;
}) {
  const tasks = useStore((s) => s.tasks);
  const books = useStore((s) => s.books);
  const hour12 = useStore((s) => s.hour12);

  const done = task.status === "done";
  const dropped = task.status === "dropped";
  const subtasks = React.useMemo(() => subtasksOf(tasks, task.id), [tasks, task.id]);
  const doneSubs = subtasks.filter((s) => s.status === "done").length;
  const checklistDone = task.checklist.filter((c) => c.done).length;
  const book = task.book_id ? books.find((b) => b.id === task.book_id) : null;
  const overdue = !done && !!task.date && task.date < todayISO();

  const hasMeta =
    (showDate && !!task.date) ||
    task.start_min != null ||
    task.duration_min != null ||
    task.actual_min > 0 ||
    !!book ||
    subtasks.length > 0 ||
    task.checklist.length > 0 ||
    task.tags.length > 0;

  // The facts under the title, as TaskRow writes them: plain 13px words in
  // ink-3, split by quiet dots, clock times in mono.
  const facts: React.ReactNode[] = [];
  if (showDate && task.date) {
    facts.push(<span key="date" className={overdue ? "text-danger" : undefined}>{friendlyDate(task.date)}</span>);
  }
  if (task.start_min != null) {
    facts.push(<span key="time" className="font-mono tnum">{formatRange(task.start_min, task.end_min, hour12)}</span>);
  } else if (task.duration_min != null) {
    facts.push(<span key="len" className="tnum">{formatDuration(task.duration_min)}</span>);
  }
  if (task.actual_min > 0) facts.push(<span key="spent" className="tnum">{formatDuration(task.actual_min)} spent</span>);
  if (book) facts.push(<span key="book" className="truncate">{book.title}</span>);
  if (subtasks.length > 0) facts.push(<span key="subs" className="tnum">{doneSubs}/{subtasks.length} subtasks</span>);
  if (task.checklist.length > 0) {
    facts.push(<span key="check" className="tnum">{checklistDone}/{task.checklist.length} checked</span>);
  }

  return (
    <div className={cn("min-w-0 flex-1", dense && "py-1")}>
      <div className="flex h-5 min-w-0 items-center gap-1.5">
        <span
          className={cn(
            "min-w-0 truncate text-[14px] font-medium leading-5",
            done || dropped ? "text-ink-3" : "text-ink",
            dropped && "line-through decoration-ink-4",
          )}
        >
          {task.title || <span className="text-ink-4">Untitled</span>}
        </span>

        {/* The task's own colour stays small: an 8px dot after the title. */}
        {task.color && (
          <span aria-hidden className={cn(`tint-${task.color}`, "size-2 shrink-0 rounded-full bg-[var(--tint)]")} />
        )}
        {task.priority > 0 && !done && (
          <Flag
            aria-hidden
            className={cn("size-3 shrink-0", PRIORITY_CLASS[task.priority])}
            fill={task.priority >= 2 ? "currentColor" : "none"}
          />
        )}
        {task.recurrence && <Repeat aria-hidden className="size-3 shrink-0 text-ink-3" />}
        {/* Done is said with a mark as well as the grey, never by colour
            alone. No box: in select mode the row's own tick box sits just
            before the title, and two boxes side by side read as two choices. */}
        {done && <Check role="img" aria-label="Done" className="size-3.5 shrink-0 text-ink-3" />}
      </div>

      {hasMeta && !dense && (
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-[18px] text-ink-3">
          {facts.map((fact, i) => (
            <span key={i} className="inline-flex min-w-0 items-center gap-1.5">
              {i > 0 && <span aria-hidden className="text-ink-4">·</span>}
              {fact}
            </span>
          ))}
          {task.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex h-[18px] max-w-[160px] items-center truncate rounded-sm bg-hover px-1.5 text-[12px] text-ink-2"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** One-line description of a task for aria-live announcements and tooltips. */
export function describeTask(task: Task, index?: number, total?: number): string {
  const bits: string[] = [];
  if (index != null && total != null) bits.push(`Row ${index + 1} of ${total}`);
  bits.push(task.title || "Untitled");
  bits.push(task.date ? friendlyDate(task.date) : "no date");
  if (task.priority > 0) bits.push(["", "low", "medium", "high"][task.priority] + " priority");
  if (task.status === "done") bits.push("done");
  return bits.join(", ");
}

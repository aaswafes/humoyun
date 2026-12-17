"use client";

import * as React from "react";
import { CalendarPlus, Flag, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate, friendlyDate, todayISO } from "@/lib/date";
import type { Project, Task } from "@/lib/types";
import { Button, Checkbox, IconButton, InlineInput } from "@/components/ui/primitives";
import { MiniEmpty } from "@/components/ui/form";
import { Popover } from "@/components/ui/overlays";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import { useProjectActions } from "./use-project-actions";

/** Undated milestones sink to the bottom — a checkpoint without a date is a wish. */
const byDate = (a: Task, b: Task) =>
  (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.created_at.localeCompare(b.created_at);

function DateChip({
  date, onChange, label, reached = false,
}: {
  date: string | null;
  onChange: (iso: string | null) => void;
  label: string;
  /** A reached milestone's date is history, so it never reads as late. */
  reached?: boolean;
}) {
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const today = todayISO();
  const late = !reached && !!date && date < today;

  return (
    <Popover
      align="end"
      // Left to size itself the calendar is ~180px, seven 23px days; a finger
      // gets one wide enough for 40px days.
      className="w-auto p-2 touch:w-[300px]"
      trigger={
        <button
          type="button"
          aria-label={date ? `${label}: ${formatDate(date)}. Change the date` : `${label}: pick a date`}
          className={cn(
            "relative inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5",
            "text-[13px] tnum transition-colors hover:bg-hover touch-hit",
            date ? (late ? "font-medium text-danger" : "text-ink-3") : "text-ink-3",
          )}
        >
          {date ? friendlyDate(date) : <CalendarPlus className="size-3.5" />}
        </button>
      }
    >
      {(close) => (
        <>
          <MiniCalendar
            value={date ?? today}
            onChange={(iso) => { onChange(iso); close(); }}
            weekStart={weekStart}
          />
          {date && (
            <div className="mt-1 flex justify-end">
              <Button size="xs" variant="ghost" onClick={() => { onChange(null); close(); }}>
                Clear
              </Button>
            </div>
          )}
        </>
      )}
    </Popover>
  );
}

/**
 * The dated checkpoints of a project. A milestone is a task with
 * `kind: "milestone"` — so it already shows on the calendar and in search, and
 * this panel is a view of them rather than a second store.
 */
export function ProjectMilestones({
  project, milestones,
}: {
  project: Project;
  milestones: Task[];
}) {
  const patch = useStore((s) => s.patch);
  const remove = useStore((s) => s.remove);
  const toggleTask = useStore((s) => s.toggleTask);
  const openInspector = useStore((s) => s.openInspector);
  const { addMilestone } = useProjectActions();

  const [draft, setDraft] = React.useState("");
  const [draftDate, setDraftDate] = React.useState<string | null>(null);

  const ordered = React.useMemo(() => milestones.slice().sort(byDate), [milestones]);

  function commit() {
    const title = draft.trim();
    if (!title) return;
    addMilestone(project, title, draftDate);
    setDraft("");
    setDraftDate(null);
  }

  return (
    <div>
      {ordered.length === 0 ? (
        <MiniEmpty>
          A milestone is the date something has to be true by — “design signed off”,
          “first paying user”. They show on the calendar and on the timeline.
        </MiniEmpty>
      ) : (
        <ul className="divide-y divide-line-soft">
          {ordered.map((task) => (
            <li
              key={task.id}
              // On touch the row is fingertip-tall and the title fills it, so
              // the line itself is the way into the milestone.
              className="group/ms flex min-h-11 items-center gap-2.5 px-1.5 hover:bg-hover"
            >
              {/* Done is ink: the box no longer takes the project's tint. */}
              <Checkbox
                size="sm"
                checked={task.status === "done"}
                label={task.status === "done" ? `Undo ${task.title}` : `Mark ${task.title} reached`}
                onChange={() => toggleTask(task.id)}
              />
              <button
                onClick={() => openInspector(task.id)}
                className={cn(
                  "min-w-0 flex-1 self-stretch truncate text-left text-[14px] font-medium cursor-pointer",
                  // Reached reads as ink-3, like a done task row: no strike.
                  task.status === "done" ? "text-ink-3" : "text-ink",
                )}
              >
                {task.title || "Milestone"}
              </button>
              <DateChip
                date={task.date}
                reached={task.status === "done"}
                label={task.title || "Milestone"}
                onChange={(iso) => patch("tasks", task.id, { date: iso })}
              />
              <span className="opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/ms:opacity-100 touch:opacity-100">
                <IconButton
                  tone="danger"
                  label={`Delete ${task.title || "milestone"}`}
                  onClick={() => remove("tasks", task.id)}
                >
                  <Trash2 />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-1 flex min-h-11 items-center gap-2.5 border-t border-line-soft px-1.5">
        <Flag className="size-4 shrink-0 text-ink-3" aria-hidden />
        <InlineInput
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); commit(); }
            if (e.key === "Escape") { setDraft(""); setDraftDate(null); }
          }}
          aria-label="New milestone"
          placeholder="Add a milestone"
          // 16px type on touch (globals.css) needs the taller box.
          className="h-7 flex-1 text-[14px] text-ink placeholder:text-ink-4 touch:h-10"
        />
        <DateChip date={draftDate} label="New milestone" onChange={setDraftDate} />
        <IconButton label="Add milestone" disabled={!draft.trim()} onClick={commit}>
          <Plus />
        </IconButton>
      </div>
    </div>
  );
}

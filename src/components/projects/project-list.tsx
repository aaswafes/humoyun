"use client";

import * as React from "react";
import { Target } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate } from "@/lib/date";
import type { Project } from "@/lib/types";
import { Progress } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { ProjectDot, ProjectMenu } from "./project-card";
import {
  dueLabel, projectAttention, sortProjects, STATUS_LABEL, type ProjectIndex,
} from "./project-model";

/** Rows past this stay behind one click — the contract's windowing floor. */
const PAGE = 60;

// =========================================================
// A ledger: one white card, a 36px header row of 12px column names, 44px rows
// split by soft rules, numbers right-aligned in tnum.
//
// Below md the table is not a table. Five columns in 360px leave the due date
// and the goal off the right-hand edge, so each row folds into lines: the
// name, then "status · progress · due", then the goal. The header row goes —
// the values say what they are — and a cell with nothing to say ("—") is
// dropped instead of drawn. One DOM for both, so every row still has exactly
// one menu.
//
// Each cell carries `md:touch:py-2.5` too: on an iPad the table stays, and its
// rows grow to a fingertip instead.
//
// Below xl the card is narrower than the five columns' natural widths (an
// iPad, or a laptop beside the sidebar), and the table used to make room by
// wrapping the due date onto two or three lines, which grew those rows past
// 44px. There the goal column gives way instead: it takes what is left and
// truncates, the bar narrows, and the short cells never wrap.
// =========================================================

/** A phone row's second-line cells, after the first: a quiet "·" before each. */
const PHONE_FOLLOWER =
  "max-md:flex max-md:items-center max-md:before:px-1.5 max-md:before:text-ink-4 max-md:before:content-['·']";

const CELL = "h-11 px-3 md:touch:h-14";

function Row({
  project, index, onOpen,
}: {
  project: Project;
  index: ProjectIndex;
  onOpen: (id: string) => void;
}) {
  const goals = useStore((s) => s.goals);
  const stats = index.stats(project.id);
  const goal = project.goal_id ? goals.find((g) => g.id === project.goal_id) : null;
  const flags = projectAttention(project, stats);
  const late = flags.some((f) => f.key === "late");
  const due = dueLabel(project);
  const dueText = due ?? (project.due_date ? formatDate(project.due_date, { weekday: false }) : null);

  return (
    <tr
      className={cn(
        "group/row border-b border-line-soft last:border-0 hover:bg-hover",
        "max-md:relative max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-y-1 max-md:py-3 max-md:pl-4 max-md:pr-12",
        "touch:active:bg-hover",
      )}
    >
      <td className={cn(CELL, "pl-5 max-md:h-auto max-md:basis-full max-md:p-0 md:touch:relative")}>
        <span className="flex min-w-0 items-center gap-2.5 max-md:items-start">
          {/* On a phone the mark sits on the name's first line, which may not
              be its only one. `contents` leaves the desktop's box tree as it was. */}
          <span className="contents max-md:flex max-md:h-5 max-md:shrink-0 max-md:items-center">
            <ProjectDot project={project} />
          </span>
          <button
            onClick={() => onOpen(project.id)}
            className={cn(
              "min-w-0 flex-1 truncate text-left text-[14px] font-medium cursor-pointer",
              // A phone row is the name's alone: a long one wraps, like the
              // board's cards, instead of losing its end to an ellipsis.
              "max-md:whitespace-normal",
              // On touch the name answers for its whole row — for its cell
              // on an iPad, whose table rows cannot anchor it. The menu sits
              // above it (z-[1]).
              "touch:after:absolute touch:after:inset-0",
              project.name ? "text-ink" : "text-ink-3",
              project.status === "done" && "text-ink-3",
            )}
          >
            {project.name || "Untitled project"}
          </button>
        </span>
      </td>

      <td className={cn(CELL, "whitespace-nowrap text-[13px] text-ink-3 max-md:h-auto max-md:p-0 max-md:pl-[22px]")}>
        {STATUS_LABEL[project.status]}
      </td>

      <td
        className={cn(
          CELL,
          "max-w-[200px] truncate text-[13px] text-ink-3",
          // The cell that gives way below xl: max-width 0 with the rest of
          // the width is how a table cell is made to truncate.
          "md:max-xl:w-full md:max-xl:max-w-0",
          "max-md:order-last max-md:h-auto max-md:max-w-none max-md:basis-full max-md:p-0 max-md:pl-[22px]",
          !goal && "max-md:hidden",
        )}
      >
        {/* Without its column header the goal needs its own mark. */}
        <Target aria-hidden className="mr-1 hidden size-3 align-[-1.5px] max-md:inline-block" />
        {goal?.title ?? "—"}
      </td>

      <td className={cn(CELL, "max-md:h-auto max-md:p-0", PHONE_FOLLOWER, stats.total === 0 && "max-md:hidden")}>
        {stats.total > 0 ? (
          <span className="flex items-center justify-end gap-3 max-md:justify-start max-md:gap-2">
            <Progress value={stats.done} max={stats.total} className="w-20 max-xl:w-12" />
            <span className="w-10 text-right text-[13px] text-ink-2 tnum max-md:w-auto">
              {stats.done}/{stats.total}
            </span>
          </span>
        ) : (
          <span className="block text-right text-[13px] text-ink-3">—</span>
        )}
      </td>

      <td
        className={cn(
          CELL,
          "whitespace-nowrap text-right text-[13px] tnum max-md:h-auto max-md:p-0",
          PHONE_FOLLOWER,
          late ? "font-medium text-danger" : "text-ink-3",
          !dueText && "max-md:hidden",
        )}
      >
        {dueText ?? "—"}
      </td>

      <td className="w-12 pl-1 pr-3 max-md:absolute max-md:right-2.5 max-md:top-2 max-md:w-auto max-md:p-0">
        <span className="flex justify-end opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/row:opacity-100 touch:opacity-100">
          <ProjectMenu project={project} onOpen={onOpen} />
        </span>
      </td>
    </tr>
  );
}

const HEADS: { label: string; className?: string }[] = [
  { label: "Project", className: "pl-5 pr-3" },
  { label: "Status", className: "px-3" },
  { label: "Goal", className: "px-3" },
  { label: "Progress", className: "px-3 text-right" },
  { label: "Due", className: "px-3 text-right" },
];

/**
 * Every project on one screen, in the order you would triage them: what is
 * running, then what is due soonest. The board answers "what stage is this
 * at"; this answers "what is the state of everything".
 */
export function ProjectList({
  projects, index, onOpen,
}: {
  projects: Project[];
  index: ProjectIndex;
  onOpen: (id: string) => void;
}) {
  const [limit, setLimit] = React.useState(PAGE);
  const ordered = React.useMemo(() => sortProjects(projects), [projects]);
  const shown = ordered.slice(0, limit);

  return (
    <div>
      <Card as="div" className="overflow-x-auto overscroll-x-contain">
        <table className="w-full border-collapse max-md:block">
          <thead className="max-md:hidden">
            <tr className="border-b border-line text-left">
              {HEADS.map((head) => (
                <th
                  key={head.label}
                  scope="col"
                  className={cn("h-9 text-[12px] font-normal text-ink-3", head.className)}
                >
                  {head.label}
                </th>
              ))}
              <th scope="col" className="w-12">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="max-md:block">
            {shown.map((project) => (
              <Row key={project.id} project={project} index={index} onOpen={onOpen} />
            ))}
          </tbody>
        </table>
      </Card>

      {ordered.length > limit && (
        <button
          onClick={() => setLimit((n) => n + PAGE)}
          className="relative mt-2 h-7 rounded-md px-2 text-[14px] text-ink-3 hover:bg-hover hover:text-ink cursor-pointer transition-colors touch-hit"
        >
          Show {Math.min(PAGE, ordered.length - limit)} more
        </button>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import {
  Ban, CircleCheck, Copy, Ellipsis, Lightbulb, Pause, Play, Trash2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import type { Project, ProjectStatus } from "@/lib/types";
import { IconButton, Progress } from "@/components/ui/primitives";
import { Card } from "@/components/ui/card";
import { DRAG_OK, DRAG_BODY_CLASS } from "@/components/ui/drag";
import {
  ConfirmDialog, MenuItem, MenuLabel, MenuSeparator, Popover, TintPicker,
} from "@/components/ui/overlays";
import { ProjectIcon, ProjectIconPicker } from "./project-icons";
import { useProjectActions } from "./use-project-actions";
import {
  dueLabel, formatRange, pct, projectAttention, STATUS_LABEL,
  type Flag, type ProjectStats,
} from "./project-model";

const STATUS_ICON: Record<ProjectStatus, React.ComponentType<{ className?: string }>> = {
  idea: Lightbulb, active: Play, paused: Pause, done: CircleCheck, dropped: Ban,
};

/**
 * The mark that stands in for a project everywhere on this surface: its tint
 * as an 8px dot. A chosen icon is drawn in grey with the tint as a small dot
 * on its corner — a whole glyph in the tint would read as the accent, which
 * means "now". A finished, paused or dropped project trades the colour for a
 * grey glyph that says so: done is ink, not green.
 */
export function ProjectDot({ project, className }: { project: Project; className?: string }) {
  if (project.status === "done") {
    return <CircleCheck className={cn("size-3.5 shrink-0 text-ink-3", className)} />;
  }
  if (project.status === "paused") {
    return <Pause className={cn("size-3.5 shrink-0 text-ink-3", className)} />;
  }
  if (project.status === "dropped") {
    return <Ban className={cn("size-3.5 shrink-0 text-ink-4", className)} />;
  }
  if (project.icon) {
    return (
      <span className={cn(`tint-${project.color}`, "relative shrink-0", className)}>
        <ProjectIcon name={project.icon} className="size-3.5 text-ink-2" />
        <span
          className="absolute -bottom-[3px] -right-[3px] size-[7px] rounded-full ring-[1.5px] ring-raised"
          style={{ background: "var(--tint)" }}
          aria-hidden
        />
      </span>
    );
  }
  return (
    <span
      className={cn(`tint-${project.color}`, "m-[3px] size-2 shrink-0 rounded-full", className)}
      style={{ background: "var(--tint)" }}
      aria-hidden
    />
  );
}

/**
 * The identity of a thing is edited from the thing itself, not from a form
 * somewhere else.
 */
export function IdentityPicker({ project }: { project: Project }) {
  const patch = useStore((s) => s.patch);
  return (
    <Popover
      align="start"
      // Wider on touch so the icon grid can grow to fingertip squares.
      className="w-[236px] touch:w-[280px]"
      trigger={
        <button
          type="button"
          aria-label={`Icon and colour for ${project.name || "project"}`}
          title="Icon and colour"
          className="relative z-[1] -m-1.5 grid size-7 place-items-center rounded-md cursor-pointer transition-colors hover:bg-hover touch-hit"
        >
          <ProjectDot project={project} />
        </button>
      }
    >
      <>
        <MenuLabel>Icon</MenuLabel>
        <ProjectIconPicker
          value={project.icon}
          onChange={(icon) => patch("projects", project.id, { icon })}
        />
        <MenuSeparator />
        <MenuLabel>Colour</MenuLabel>
        <TintPicker
          value={project.color}
          onChange={(t) => { if (t) patch("projects", project.id, { color: t }); }}
        />
      </>
    </Popover>
  );
}

/**
 * State as a line of text rather than a wall of pills. Only a date that has
 * already passed spends colour — everything else is information, and
 * information is grey (ink-3: it is read, so it is never ink-4).
 */
export function FlagLine({ flags, className }: { flags: Flag[]; className?: string }) {
  if (!flags.length) return null;
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]", className)}>
      {flags.map((flag) => (
        <span
          key={flag.key}
          className={cn(
            "tnum",
            flag.tone === "danger" ? "font-medium text-danger"
              : "text-ink-3",
          )}
        >
          {flag.label}
        </span>
      ))}
    </p>
  );
}

/** Status moves, duplicate and delete — the same menu on every surface. */
export function ProjectMenu({
  project, onOpen, onDeleted, extra,
}: {
  project: Project;
  onOpen?: (id: string) => void;
  onDeleted?: () => void;
  extra?: (close: () => void) => React.ReactNode;
}) {
  const { setStatus, deleteProject, duplicateProject } = useProjectActions();
  const [confirming, setConfirming] = React.useState(false);
  const taskCount = useStore(
    (s) => s.tasks.filter((t) => t.project_id === project.id && !t.parent_id).length,
  );

  return (
    <>
      <Popover
        align="end"
        className="w-[212px]"
        trigger={
          <IconButton label={`Actions for ${project.name || "project"}`} className="z-[1]">
            <Ellipsis />
          </IconButton>
        }
      >
        {(close) => (
          <>
            <MenuLabel>Move to</MenuLabel>
            {(["idea", "active", "paused", "done", "dropped"] as ProjectStatus[]).map((status) => {
              const Icon = STATUS_ICON[status];
              return (
                <MenuItem
                  key={status}
                  icon={Icon}
                  checked={project.status === status}
                  onClick={() => { setStatus(project, status); close(); }}
                >
                  {STATUS_LABEL[status]}
                </MenuItem>
              );
            })}
            <MenuSeparator />
            {extra?.(close)}
            <MenuItem
              icon={Copy}
              onClick={() => {
                const copy = duplicateProject(project);
                close();
                onOpen?.(copy.id);
              }}
            >
              Duplicate
            </MenuItem>
            {/* Destructive actions sit last, behind a rule, in every ⋯ menu. */}
            <MenuSeparator />
            <MenuItem icon={Trash2} danger onClick={() => { setConfirming(true); close(); }}>
              Delete
            </MenuItem>
          </>
        )}
      </Popover>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => { deleteProject(project); onDeleted?.(); }}
        title={`Delete ${project.name || "this project"}?`}
        description={
          taskCount
            ? `Its ${taskCount} task${taskCount === 1 ? "" : "s"} stay where they are — only the project goes.`
            : "Nothing else is affected."
        }
      />
    </>
  );
}

export interface ProjectCardProps {
  project: Project;
  stats: ProjectStats;
  onOpen: (id: string) => void;
  dragHandle?: React.ReactNode;
  /**
   * Body drag activation from useDragBody, so the card can be grabbed by the
   * card — onMouseDown + onTouchStart under useAppSensors, onPointerDown
   * under a PointerSensor.
   */
  dragProps?: {
    onPointerDown?: React.PointerEventHandler<HTMLElement>;
    onMouseDown?: React.MouseEventHandler<HTMLElement>;
    onTouchStart?: React.TouchEventHandler<HTMLElement>;
  };
  dragging?: boolean;
  className?: string;
}

/**
 * What a column of projects is scanned for: the name, how far along, and
 * whether it is in trouble. The bar is the gauge and the count is the fact —
 * the percentage that would state it a third time lives in the tooltip.
 */
export function ProjectCard({
  project, stats, onOpen, dragHandle, dragProps, dragging, className,
}: ProjectCardProps) {
  const patch = useStore((s) => s.patch);
  const [renaming, setRenaming] = React.useState(false);
  const [draft, setDraft] = React.useState(project.name);
  const renameRef = React.useRef<HTMLInputElement>(null);

  // The name can be edited from the sheet while this card is mounted. Adjusting
  // during render is React's own answer to derived state — an effect here would
  // paint the stale name first, then correct it.
  const [seen, setSeen] = React.useState(project.name);
  if (seen !== project.name) {
    setSeen(project.name);
    setDraft(project.name);
  }

  React.useEffect(() => {
    if (renaming) { renameRef.current?.focus(); renameRef.current?.select(); }
  }, [renaming]);

  const commitRename = React.useCallback(() => {
    setRenaming(false);
    const next = draft.trim();
    if (next !== project.name) patch("projects", project.id, { name: next });
  }, [draft, patch, project.id, project.name]);

  const flags = React.useMemo(() => projectAttention(project, stats), [project, stats]);
  const due = dueLabel(project);
  // The line below the bar already carries the date and the task count (or
  // "No tasks yet") — so neither is repeated as a flag.
  const rest = flags.filter((f) => f.key !== "late" && f.key !== "soon" && f.key !== "empty");
  // Only a date already passed spends colour; "3d left" is information.
  const dueTone = flags.some((f) => f.key === "late") ? "font-medium text-danger" : "";
  const range = formatRange(stats.start, stats.end);

  const summary = [
    STATUS_LABEL[project.status],
    stats.total ? `${stats.done} of ${stats.total} tasks · ${pct(stats.progress)}` : "no tasks yet",
    range,
    stats.nextMilestone ? `next: ${stats.nextMilestone.title}` : null,
  ].filter(Boolean).join(" · ");

  const draggable = !!(dragProps?.onPointerDown || dragProps?.onMouseDown || dragProps?.onTouchStart);

  return (
    <Card
      as="div"
      data-project-card={project.id}
      title={summary}
      {...dragProps}
      className={cn(
        // The kit's white card on the grey ground, edged and never lifted: B
        // has no shadow at rest, so hover only firms the border.
        "group/project relative px-4 pb-3.5 pt-3",
        "transition-[border-color,opacity] duration-200 ease-[var(--ease-out-apple)]",
        "hover:border-line-strong focus-within:border-line-strong",
        // Touch has no hover, so the press itself is the feedback.
        "touch:active:bg-hover",
        draggable && DRAG_BODY_CLASS,
        project.status === "dropped" && "opacity-60",
        dragging && "opacity-40",
        className,
      )}
    >
      <div className="flex min-h-7 items-center gap-2">
        <IdentityPicker project={project} />

        {renaming ? (
          <input
            ref={renameRef}
            value={draft}
            aria-label="Project name"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") { e.preventDefault(); commitRename(); }
              if (e.key === "Escape") { setDraft(project.name); setRenaming(false); }
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="relative z-[1] -mx-1 min-w-0 flex-1 rounded-sm bg-hover px-1 text-[14px] font-medium leading-5 text-ink outline-none"
          />
        ) : (
          <button
            {...DRAG_OK}
            onClick={() => onOpen(project.id)}
            // Touch never gets this far — the first tap opens the sheet, and
            // the name is renamed there, in the field at its top.
            onDoubleClick={(e) => { e.preventDefault(); setRenaming(true); }}
            className={cn(
              "min-w-0 flex-1 py-1 text-left text-[14px] font-medium leading-5 cursor-pointer",
              // A finger aims at the card, not at one line of text: on touch
              // the title answers for the whole card. The picker, grip and
              // menu sit above it (z-[1]); a long press still lifts the card,
              // because the title is DRAG_OK.
              "touch:after:absolute touch:after:inset-0",
              project.name ? "text-ink" : "text-ink-3",
              project.status === "done" && "text-ink-3",
            )}
          >
            {project.name || "Untitled project"}
          </button>
        )}

        {/* The grip and the menu wait for the pointer, floating over the end
            of the title so that at rest the name has the card's whole width.
            On touch, and when a keyboard reaches them, they are simply there,
            in the row. */}
        <span
          className={cn(
            "absolute right-2.5 top-3 z-[1] flex items-center rounded-md bg-raised",
            "opacity-0 transition-opacity duration-150 focus-within:opacity-100 group-hover/project:opacity-100",
            "touch:static touch:-mr-1.5 touch:bg-transparent touch:opacity-100",
          )}
        >
          {dragHandle}
          <ProjectMenu project={project} onOpen={onOpen} />
        </span>
      </div>

      <div className="mt-2.5">
        {stats.total > 0 && (
          <Progress value={stats.done} max={stats.total} className="mb-2" />
        )}
        <p className="flex items-baseline justify-between gap-3 text-[13px] text-ink-3">
          {stats.total > 0 ? (
            <span className="tnum">
              <span className="font-medium text-ink">{stats.done}</span> of {stats.total} tasks
            </span>
          ) : (
            <span>No tasks yet</span>
          )}
          {due && <span className={cn("shrink-0 tnum", dueTone)}>{due}</span>}
        </p>

        <FlagLine flags={rest} className="mt-1" />
      </div>
    </Card>
  );
}

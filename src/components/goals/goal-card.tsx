"use client";

import * as React from "react";
import {
  Ban, BellDot, CalendarPlus, CircleCheck, CornerLeftUp, Ellipsis, Flag, Hourglass,
  Link2Off, Pause, PencilLine, Play, Trash2, TrendingDown, Undo2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate } from "@/lib/date";
import type { Goal } from "@/lib/types";
import { IconButton, Progress } from "@/components/ui/primitives";
import { DRAG_OK, DRAG_BODY_CLASS } from "@/components/ui/drag";
import {
  ConfirmDialog, MenuItem, MenuLabel, MenuSeparator, Popover, TintPicker,
} from "@/components/ui/overlays";
import { GoalIcon, GoalIconPicker } from "./goal-icons";
import {
  formatGoalRange, formatTarget, HORIZON_LABEL, pct,
  type AttentionFlag, type AttentionKind, type GoalStats,
} from "./goal-model";
import { nextMilestone } from "./goal-meta";

/** One icon per kind of trouble, shared by the card, the sheet and the review. */
export const ATTENTION_ICON: Record<AttentionKind, React.ComponentType<{ className?: string }>> = {
  overdue: Flag,
  checkin: BellDot,
  stalled: Hourglass,
  behind: TrendingDown,
  undated: CalendarPlus,
  undefined: PencilLine,
  unlinked: Link2Off,
};

/** The tint dot that stands in for a goal everywhere in this surface. */
export function GoalDot({ goal, className }: { goal: Goal; className?: string }) {
  if (goal.status === "done") {
    return <CircleCheck className={cn("size-3.5 shrink-0 text-success", className)} />;
  }
  if (goal.status === "paused") {
    return <Pause className={cn("size-3.5 shrink-0 text-ink-3", className)} />;
  }
  if (goal.status === "dropped") {
    return <Ban className={cn("size-3.5 shrink-0 text-ink-4", className)} />;
  }
  if (goal.icon) {
    return (
      <span className={cn(`tint-${goal.color}`, "shrink-0", className)}>
        <GoalIcon name={goal.icon} className="size-3.5 text-[var(--tint)]" />
      </span>
    );
  }
  return (
    <span
      className={cn(`tint-${goal.color}`, "size-2.5 shrink-0 rounded-full", className)}
      style={{ background: "var(--tint)" }}
    />
  );
}

/**
 * Click the mark to change what the goal looks like. Notion's trick: the
 * identity of a thing is edited from the thing itself, not from a form
 * somewhere else.
 */
function IdentityPicker({ goal }: { goal: Goal }) {
  const patch = useStore((s) => s.patch);
  return (
    <Popover
      align="start"
      // Wide enough for the fingertip-sized icon grid on touch.
      className="w-[236px] touch:w-[272px]"
      trigger={
        <button
          type="button"
          aria-label={`Icon and colour for ${goal.title || "goal"}`}
          title="Icon and colour"
          className="relative z-[1] -m-1 grid size-6 place-items-center rounded-md p-1 cursor-pointer transition-colors hover:bg-hover touch-hit [--touch-hit:-10px]"
        >
          <GoalDot goal={goal} />
        </button>
      }
    >
      <>
        <MenuLabel>Icon</MenuLabel>
        <GoalIconPicker
          value={goal.icon}
          onChange={(icon) => patch("goals", goal.id, { icon })}
        />
        <MenuSeparator />
        <MenuLabel>Colour</MenuLabel>
        <TintPicker
          value={goal.color}
          onChange={(t) => { if (t) patch("goals", goal.id, { color: t }); }}
        />
      </>
    </Popover>
  );
}

/**
 * State flags as a line of text rather than a wall of outlined pills. Only a
 * genuine failure — a date that has already passed — spends colour; everything
 * else is information, and information is grey.
 */
export function AttentionLine({
  flags, detail = true, className,
}: {
  flags: AttentionFlag[];
  /** false on dense rows, where the label alone carries the state */
  detail?: boolean;
  className?: string;
}) {
  if (!flags.length) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px]", className)}>
      {flags.map((flag) => {
        const Icon = ATTENTION_ICON[flag.kind];
        return (
          <span
            key={flag.kind}
            title={flag.detail}
            className={cn(
              "inline-flex items-center gap-1",
              flag.tone === "danger" ? "text-danger" : "text-ink-3",
            )}
          >
            <Icon className="size-3 shrink-0" />
            <span className="font-medium">{flag.label}</span>
            {detail && <span className="text-ink-4 tnum">{flag.detail}</span>}
          </span>
        );
      })}
    </span>
  );
}

/** The card's own state line: at most two words, and only one of them coloured. */
export function GoalFlags({ stats, className }: { stats: GoalStats; className?: string }) {
  const flags: { icon: React.ComponentType<{ className?: string }>; text: string; danger?: boolean }[] = [];
  if (stats.overdue) flags.push({ icon: Flag, text: "Overdue", danger: true });
  if (stats.needsCheckIn) flags.push({ icon: BellDot, text: "Check in" });
  if (stats.stalled) flags.push({ icon: Hourglass, text: `${stats.daysQuiet}d quiet` });
  if (!flags.length) return null;

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {flags.map((f) => (
        <span
          key={f.text}
          className={cn("inline-flex items-center gap-1 text-[11px]", f.danger ? "text-danger" : "text-ink-3")}
        >
          <f.icon className="size-3" />
          {f.text}
        </span>
      ))}
    </span>
  );
}

export interface GoalCardProps {
  goal: Goal;
  stats: GoalStats;
  onOpen: (id: string) => void;
  onHover?: (id: string | null) => void;
  dimmed?: boolean;
  active?: boolean;
  className?: string;
  /** the ladder's drag grip, parked in the gutter to the card's left */
  dragHandle?: React.ReactNode;
  /** pointer-only drag activation, so the card can be grabbed by the card */
  dragProps?: {
    onPointerDown?: React.PointerEventHandler<HTMLElement>;
    onMouseDown?: React.MouseEventHandler<HTMLElement>;
    onTouchStart?: React.TouchEventHandler<HTMLElement>;
  };
  /** where a drop would land this card's neighbour */
  dropHint?: "before" | "after" | "nest" | null;
  dragging?: boolean;
  /** move commands, injected by whoever owns the layout */
  menuExtra?: (close: () => void) => React.ReactNode;
  /**
   * The title of the goal this one rolls up to. Shown on a phone only, where
   * the ladder stacks and its connector lines have nowhere to run.
   */
  rollsUpTo?: string | null;
}

/**
 * One rung of the ladder. The data attribute is how the ladder finds this
 * card's laid-out box when it draws the line down from the parent.
 *
 * The card is a plain container: the title button is stretched across it so the
 * whole surface stays clickable while staying a single, focusable target — a
 * clickable div would leave the card unreachable by keyboard.
 *
 * It shows what a column of cards is scanned for: the name, how far along, and
 * whether it is in trouble. Its horizon is the column it sits in, and its
 * counts, dates and formula are one click away in the sheet — the whole line is
 * still here as the card's tooltip, so nothing needs opening to be read.
 */
export function GoalCard({
  goal, stats, onOpen, onHover, dimmed, active, className,
  dragHandle, dragProps, dropHint, dragging, menuExtra, rollsUpTo,
}: GoalCardProps) {
  const patch = useStore((s) => s.patch);
  const remove = useStore((s) => s.remove);

  const [renaming, setRenaming] = React.useState(false);
  const [draft, setDraft] = React.useState(goal.title);
  const renameRef = React.useRef<HTMLInputElement>(null);

  // A title changed elsewhere resets the draft (adjusted during render).
  const [prevTitle, setPrevTitle] = React.useState(goal.title);
  if (prevTitle !== goal.title) {
    setPrevTitle(goal.title);
    setDraft(goal.title);
  }
  React.useEffect(() => {
    if (renaming) { renameRef.current?.focus(); renameRef.current?.select(); }
  }, [renaming]);

  const startRename = React.useCallback(() => {
    setDraft(goal.title);
    setRenaming(true);
  }, [goal.title]);

  const commitRename = React.useCallback(() => {
    setRenaming(false);
    const next = draft.trim();
    if (next && next !== goal.title) patch("goals", goal.id, { title: next });
    else setDraft(goal.title);
  }, [draft, goal.id, goal.title, patch]);
  const toast = useStore((s) => s.toast);
  const [confirming, setConfirming] = React.useState(false);

  const done = goal.status === "done";
  const target = formatTarget(goal);
  const progress = done ? 1 : stats.overall;
  const upcoming = React.useMemo(() => nextMilestone(stats.meta), [stats.meta]);
  const driver = stats.signals.find((s) => s.key === stats.mode);

  const summary = [
    HORIZON_LABEL[goal.horizon],
    formatGoalRange(goal),
    `${pct(progress)} done`,
    target ? `target ${target}` : null,
    stats.subtreeTotal ? `${stats.subtreeDone}/${stats.subtreeTotal} tasks` : null,
    stats.childCount ? `${stats.childDone}/${stats.childCount} child goals` : null,
    stats.milestoneTotal ? `${stats.milestoneDone}/${stats.milestoneTotal} milestones` : null,
    driver ? `driven by ${driver.label.toLowerCase()}` : null,
    stats.pace && !done ? stats.pace : null,
    upcoming?.date
      ? `next: ${upcoming.title || "milestone"} ${formatDate(upcoming.date, { weekday: false })}`
      : null,
  ].filter(Boolean).join(" · ");

  function setStatus(status: Goal["status"], note: string) {
    patch("goals", goal.id, { status });
    toast({ title: note, description: goal.title, tone: status === "done" ? "success" : "default" });
  }

  // useAppSensors hands out mouse + touch activators rather than a pointer one.
  const draggable = !!(dragProps?.onPointerDown || dragProps?.onMouseDown || dragProps?.onTouchStart);

  return (
    <>
      <div
        data-goal-card={goal.id}
        title={summary}
        // A finger has no hover. iOS replays a tap as mouseenter and never
        // sends the leave, which left the lineage lit and the rest of the
        // ladder dimmed after every tap; pointer events say who is pointing.
        onPointerEnter={(e) => { if (e.pointerType !== "touch") onHover?.(goal.id); }}
        onPointerLeave={(e) => { if (e.pointerType !== "touch") onHover?.(null); }}
        {...dragProps}
        className={cn(
          "group/goal relative rounded-lg border bg-raised p-3",
          draggable && DRAG_BODY_CLASS,
          "transition-[background-color,border-color,opacity,box-shadow] duration-200 ease-[var(--ease-out-apple)]",
          "hover:bg-hover focus-within:border-line-strong",
          active ? "border-accent-line" : "border-line hover:border-line-strong",
          dimmed && "opacity-40",
          goal.status === "dropped" && "opacity-60",
          dragging && "opacity-40",
          dropHint === "nest" && "border-accent bg-accent-soft ring-1 ring-accent",
          className,
        )}
      >
        {dragHandle && (
          <div className="absolute -left-[26px] top-2 z-[2]">{dragHandle}</div>
        )}

        {(dropHint === "before" || dropHint === "after") && (
          <span
            aria-hidden
            className={cn(
              "absolute inset-x-0 h-[2px] rounded-full bg-accent",
              dropHint === "before" ? "-top-[5px]" : "-bottom-[5px]",
            )}
          >
            <span className="absolute -left-[2px] -top-[2px] size-1.5 rounded-full bg-accent" />
          </span>
        )}

        <div className="flex items-start gap-2">
          <span className="mt-[2px]"><IdentityPicker goal={goal} /></span>

          {renaming ? (
            <input
              ref={renameRef}
              value={draft}
              aria-label="Goal name"
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") { e.preventDefault(); commitRename(); }
                if (e.key === "Escape") { setDraft(goal.title); setRenaming(false); }
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="relative z-[1] min-w-0 flex-1 rounded-sm bg-hover px-1 -mx-1 text-[13.5px] font-medium leading-[1.35] text-ink outline-none"
            />
          ) : (
            <button
              {...DRAG_OK}
              onClick={() => onOpen(goal.id)}
              onDoubleClick={(e) => { e.stopPropagation(); startRename(); }}
              onFocus={() => onHover?.(goal.id)}
              onBlur={() => onHover?.(null)}
              className={cn(
                "min-w-0 flex-1 cursor-pointer truncate text-left text-[13.5px] font-medium leading-[1.35]",
                "after:absolute after:inset-0 after:rounded-lg after:content-['']",
                done ? "text-ink-3 line-through decoration-ink-4/60" : "text-ink",
              )}
            >
              {goal.title || <span className="text-ink-4">Untitled goal</span>}
            </button>
          )}

          <Popover
            align="end"
            className="w-[218px]"
            trigger={
              <IconButton
                label={`Options for ${goal.title || "goal"}`}
                size="sm"
                className="relative z-[1] -mr-1 -mt-1 shrink-0 opacity-0 transition-opacity duration-150 focus-visible:opacity-100 group-hover/goal:opacity-100 touch:opacity-100"
              >
                <Ellipsis />
              </IconButton>
            }
          >
            {(close) => (
              <>
                <MenuItem icon={PencilLine} onClick={() => { close(); startRename(); }}>
                  Rename
                </MenuItem>
                <MenuSeparator />
                {done ? (
                  <MenuItem icon={Undo2} onClick={() => { setStatus("active", "Reopened"); close(); }}>
                    Reopen goal
                  </MenuItem>
                ) : (
                  <MenuItem icon={CircleCheck} onClick={() => { setStatus("done", "Goal completed"); close(); }}>
                    Mark complete
                  </MenuItem>
                )}
                {goal.status === "paused" ? (
                  <MenuItem icon={Play} onClick={() => { setStatus("active", "Resumed"); close(); }}>
                    Resume
                  </MenuItem>
                ) : goal.status === "active" ? (
                  <MenuItem icon={Pause} onClick={() => { setStatus("paused", "Paused"); close(); }}>
                    Pause
                  </MenuItem>
                ) : null}
                {goal.status !== "dropped" && (
                  <MenuItem icon={Ban} onClick={() => { setStatus("dropped", "Dropped"); close(); }}>
                    Drop
                  </MenuItem>
                )}
                {menuExtra?.(close)}
                <MenuSeparator />
                <MenuItem icon={Trash2} danger onClick={() => { close(); setConfirming(true); }}>
                  Delete
                </MenuItem>
              </>
            )}
          </Popover>
        </div>

        <div className="mt-2.5 flex items-center gap-2 pl-[18px]">
          <Progress value={progress * 100} tint={goal.color} height={3} className="min-w-0 flex-1" />
          <span className="shrink-0 text-[11px] text-ink-3 tnum">{pct(progress)}</span>
        </div>

        {!done && (
          <GoalFlags stats={stats} className="mt-2 pl-[18px]" />
        )}

        {rollsUpTo != null && (
          <p className="mt-2 flex min-w-0 items-center gap-1 pl-[18px] text-[11px] text-ink-4 md:hidden">
            <CornerLeftUp className="size-3 shrink-0" aria-hidden />
            <span className="sr-only">Rolls up to</span>
            <span className="truncate">{rollsUpTo || "Untitled goal"}</span>
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          remove("goals", goal.id);
          toast({ title: "Goal deleted", description: goal.title, tone: "danger" });
        }}
        title="Delete this goal?"
        description={
          stats.childCount > 0
            ? `${goal.title || "This goal"} has ${stats.childCount} child ${stats.childCount === 1 ? "goal" : "goals"}. They stay, but lose their parent.`
            : `${goal.title || "This goal"} will be removed. Linked tasks are kept.`
        }
      />
    </>
  );
}

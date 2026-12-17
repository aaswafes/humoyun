"use client";

import * as React from "react";
import {
  Ban, BellDot, CalendarPlus, CircleCheck, CornerLeftUp, Ellipsis, Flag, Hourglass,
  Link2Off, Pause, PencilLine, Play, Trash2, TrendingDown, Undo2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate, todayISO, yearOf } from "@/lib/date";
import type { Goal } from "@/lib/types";
import { IconButton, Progress } from "@/components/ui/primitives";
import { Card, CARD_PX } from "@/components/ui/card";
import { DRAG_OK, DRAG_BODY_CLASS } from "@/components/ui/drag";
import {
  ConfirmDialog, MenuItem, MenuLabel, MenuSeparator, Popover, TintPicker,
} from "@/components/ui/overlays";
import { GOAL_ICONS, GoalIcon, GoalIconPicker } from "./goal-icons";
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

/**
 * The tint dot that stands in for a goal everywhere in this surface. It is the
 * one place a goal's colour shows (B keeps tints to a dot); done is ink.
 */
export function GoalDot({ goal, className }: { goal: Goal; className?: string }) {
  if (goal.status === "done") {
    return <CircleCheck className={cn("size-3.5 shrink-0 text-ink-3", className)} />;
  }
  if (goal.status === "paused") {
    return <Pause className={cn("size-3.5 shrink-0 text-ink-3", className)} />;
  }
  if (goal.status === "dropped") {
    return <Ban className={cn("size-3.5 shrink-0 text-ink-4", className)} />;
  }
  // An icon name from outside the curated set (an import, an older build)
  // would render nothing at all, so it falls back to the dot.
  if (goal.icon && GOAL_ICONS[goal.icon]) {
    return (
      <span className={cn(`tint-${goal.color}`, "shrink-0", className)}>
        <GoalIcon name={goal.icon} className="size-3.5 text-[var(--tint)]" />
      </span>
    );
  }
  return (
    <span
      className={cn(`tint-${goal.color}`, "inline-block size-2 shrink-0 rounded-full", className)}
      style={{ background: "var(--tint)" }}
    />
  );
}

/**
 * Click the mark to change what the goal looks like. Notion's trick: the
 * identity of a thing is edited from the thing itself, not from a form
 * somewhere else.
 */
export function IdentityPicker({ goal }: { goal: Goal }) {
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
    <span className={cn("inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px]", className)}>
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
            {detail && <span className="text-ink-3 tnum">{flag.detail}</span>}
          </span>
        );
      })}
    </span>
  );
}

/**
 * The card's own state line: at most two words, and only one of them coloured.
 * The size comes from the caller — 12px under a ladder card, 13px as a ledger
 * row's second line.
 */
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
          className={cn("inline-flex items-center gap-1", f.danger ? "text-danger" : "text-ink-3")}
        >
          <f.icon className="size-3" />
          {f.text}
        </span>
      ))}
    </span>
  );
}

/** Inline rename, shared by the ladder card and the board row. */
function useGoalRename(goal: Goal) {
  const patch = useStore((s) => s.patch);
  const [renaming, setRenaming] = React.useState(false);
  const [draft, setDraft] = React.useState(goal.title);

  // A title changed elsewhere resets the draft (adjusted during render).
  const [prevTitle, setPrevTitle] = React.useState(goal.title);
  if (prevTitle !== goal.title) {
    setPrevTitle(goal.title);
    setDraft(goal.title);
  }

  const start = React.useCallback(() => {
    setDraft(goal.title);
    setRenaming(true);
  }, [goal.title]);

  const commit = React.useCallback(() => {
    setRenaming(false);
    const next = draft.trim();
    if (next && next !== goal.title) patch("goals", goal.id, { title: next });
    else setDraft(goal.title);
  }, [draft, goal.id, goal.title, patch]);

  const cancel = React.useCallback(() => {
    setDraft(goal.title);
    setRenaming(false);
  }, [goal.title]);

  return { renaming, draft, setDraft, start, commit, cancel };
}

type Rename = ReturnType<typeof useGoalRename>;

/** Mounted only while renaming, so it takes focus and selects on arrival. */
function RenameInput({ rename, className }: { rename: Rename; className?: string }) {
  const { draft, setDraft, commit, cancel } = rename;
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);

  return (
    <input
      ref={ref}
      value={draft}
      aria-label="Goal name"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); commit(); }
        if (e.key === "Escape") cancel();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(
        "relative z-[1] min-w-0 flex-1 rounded-sm bg-hover px-1 -mx-1 text-[14px] font-medium text-ink outline-none",
        className,
      )}
    />
  );
}

/**
 * The goal's name as the card's one real control: stretched over the whole
 * card or row so the surface is clickable while staying a single focusable
 * target. A double-click renames in place.
 */
function TitleButton({
  goal, onOpen, onHover, onRename, className,
}: {
  goal: Goal;
  onOpen: (id: string) => void;
  onHover?: (id: string | null) => void;
  onRename: () => void;
  className?: string;
}) {
  const done = goal.status === "done";
  return (
    <button
      {...DRAG_OK}
      onClick={() => onOpen(goal.id)}
      onDoubleClick={(e) => { e.stopPropagation(); onRename(); }}
      onFocus={() => onHover?.(goal.id)}
      onBlur={() => onHover?.(null)}
      className={cn(
        "min-w-0 cursor-pointer truncate text-left text-[14px] font-medium",
        "after:absolute after:inset-0 after:content-['']",
        // Done is ink-3, not a strike: B keeps the strike for dropped.
        done ? "text-ink-3" : goal.status === "dropped" ? "text-ink-3 line-through decoration-ink-4" : "text-ink",
        className,
      )}
    >
      {goal.title || <span className="text-ink-3">Untitled goal</span>}
    </button>
  );
}

/**
 * Everything a goal can have done to it from its card: rename, change state,
 * the layout's own move commands, delete. Delete only asks — the confirm lives
 * outside the draggable card (DeleteGoalConfirm), because events inside a
 * portal still bubble to the card's drag activators.
 */
function GoalMenu({
  goal, onRename, onDelete, menuExtra, className,
}: {
  goal: Goal;
  onRename: () => void;
  onDelete: () => void;
  menuExtra?: (close: () => void) => React.ReactNode;
  className?: string;
}) {
  const patch = useStore((s) => s.patch);
  const toast = useStore((s) => s.toast);
  const done = goal.status === "done";

  function setStatus(status: Goal["status"], note: string) {
    patch("goals", goal.id, { status });
    toast({ title: note, description: goal.title, tone: status === "done" ? "success" : "default" });
  }

  return (
    <Popover
      align="end"
      className="w-[218px]"
      trigger={
        <IconButton
          label={`Options for ${goal.title || "goal"}`}
          size="sm"
          className={cn(
            "relative z-[1] shrink-0 opacity-0 transition-opacity duration-150",
            "focus-visible:opacity-100 group-hover/goal:opacity-100 touch:opacity-100",
            className,
          )}
        >
          <Ellipsis />
        </IconButton>
      }
    >
      {(close) => (
        <>
          <MenuItem icon={PencilLine} onClick={() => { close(); onRename(); }}>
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
          <MenuItem icon={Trash2} danger onClick={() => { close(); onDelete(); }}>
            Delete
          </MenuItem>
        </>
      )}
    </Popover>
  );
}

function DeleteGoalConfirm({
  goal, stats, open, onClose,
}: {
  goal: Goal;
  stats: GoalStats;
  open: boolean;
  onClose: () => void;
}) {
  const remove = useStore((s) => s.remove);
  const toast = useStore((s) => s.toast);
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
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
  );
}

/** The whole story of a goal in one line, for the card's tooltip. */
function useSummary(goal: Goal, stats: GoalStats): string {
  const upcoming = React.useMemo(() => nextMilestone(stats.meta), [stats.meta]);
  const done = goal.status === "done";
  const target = formatTarget(goal);
  const progress = done ? 1 : stats.overall;
  const driver = stats.signals.find((s) => s.key === stats.mode);
  return [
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
}

type DragProps = {
  onPointerDown?: React.PointerEventHandler<HTMLElement>;
  onMouseDown?: React.MouseEventHandler<HTMLElement>;
  onTouchStart?: React.TouchEventHandler<HTMLElement>;
};

// useAppSensors hands out mouse + touch activators rather than a pointer one.
const isDraggable = (p?: DragProps) => !!(p?.onPointerDown || p?.onMouseDown || p?.onTouchStart);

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
  dragProps?: DragProps;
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
 * It shows what a column of cards is scanned for: the name, how far along, and
 * whether it is in trouble. Its horizon is the column it sits in, and its
 * counts, dates and formula are one click away in the sheet — the whole line is
 * still here as the card's tooltip, so nothing needs opening to be read.
 */
export function GoalCard({
  goal, stats, onOpen, onHover, dimmed, active, className,
  dragHandle, dragProps, dropHint, dragging, menuExtra, rollsUpTo,
}: GoalCardProps) {
  const rename = useGoalRename(goal);
  const summary = useSummary(goal, stats);
  const [confirming, setConfirming] = React.useState(false);
  const done = goal.status === "done";
  const progress = done ? 1 : stats.overall;

  return (
    <>
    <Card
      as="div"
      data-goal-card={goal.id}
      title={summary}
      // A finger has no hover. iOS replays a tap as mouseenter and never
      // sends the leave, which left the lineage lit and the rest of the
      // ladder dimmed after every tap; pointer events say who is pointing.
      onPointerEnter={(e) => { if (e.pointerType !== "touch") onHover?.(goal.id); }}
      onPointerLeave={(e) => { if (e.pointerType !== "touch") onHover?.(null); }}
      {...dragProps}
      className={cn(
        // The kit's white card on the grey ground, no shadow (B). Hover and
        // the open goal firm the border up rather than tinting the card.
        "group/goal relative p-3",
        isDraggable(dragProps) && DRAG_BODY_CLASS,
        "transition-[border-color,opacity] duration-200 ease-[var(--ease-out-apple)]",
        "focus-within:border-line-strong",
        active ? "border-line-strong" : "hover:border-line-strong",
        dimmed && "opacity-40",
        goal.status === "dropped" && "opacity-60",
        dragging && "opacity-40",
        // A drop target is a drag-time state, not "now": it is drawn in ink.
        dropHint === "nest" && "border-ink-3 bg-hover",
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
            "absolute inset-x-0 h-[2px] rounded-full bg-ink",
            dropHint === "before" ? "-top-[5px]" : "-bottom-[5px]",
          )}
        >
          <span className="absolute -left-[2px] -top-[2px] size-1.5 rounded-full bg-ink" />
        </span>
      )}

      <div className="flex items-start gap-2">
        <span className="mt-[2px]"><IdentityPicker goal={goal} /></span>

        {rename.renaming ? (
          <RenameInput rename={rename} className="leading-[1.35]" />
        ) : (
          <TitleButton
            goal={goal}
            onOpen={onOpen}
            onHover={onHover}
            onRename={rename.start}
            className="flex-1 leading-[1.35] after:rounded-lg"
          />
        )}

        <GoalMenu
          goal={goal}
          onRename={rename.start}
          onDelete={() => setConfirming(true)}
          menuExtra={menuExtra}
          className="-mr-1 -mt-1"
        />
      </div>

      <div className="mt-2.5 flex items-center gap-2 pl-[18px]">
        <Progress value={progress * 100} height={3} className="min-w-0 flex-1" />
        <span className="shrink-0 text-[12px] text-ink-2 tnum">{pct(progress)}</span>
      </div>

      {!done && (
        <GoalFlags stats={stats} className="mt-2 pl-[18px] text-[12px]" />
      )}

      {rollsUpTo != null && (
        <p className="mt-2 flex min-w-0 items-center gap-1 pl-[18px] text-[12px] text-ink-3 md:hidden">
          <CornerLeftUp className="size-3 shrink-0" aria-hidden />
          <span className="sr-only">Rolls up to</span>
          <span className="truncate">{rollsUpTo || "Untitled goal"}</span>
        </p>
      )}
    </Card>
    <DeleteGoalConfirm goal={goal} stats={stats} open={confirming} onClose={() => setConfirming(false)} />
    </>
  );
}

/** "31 Dec", or "31 Dec 2027" once the year is not this one. */
export function dueLabel(goal: Goal, today = todayISO()): string | null {
  if (!goal.end_date) return null;
  return formatDate(goal.end_date, { weekday: false, year: yearOf(goal.end_date) !== yearOf(today) });
}

/**
 * The board's ledger row: the same goal as GoalCard, laid out as a line of a
 * table — name and state on the left, then the due date and the progress in
 * fixed columns so they read straight down the card. The columns are shared
 * with the board's header row through BOARD_COLS.
 */
export function GoalRow({
  goal, stats, onOpen, dragHandle, dragProps, dragging, className,
}: {
  goal: Goal;
  stats: GoalStats;
  onOpen: (id: string) => void;
  /** keyboard grip, parked in the row's left padding */
  dragHandle?: React.ReactNode;
  dragProps?: DragProps;
  dragging?: boolean;
  className?: string;
}) {
  const rename = useGoalRename(goal);
  const summary = useSummary(goal, stats);
  const [confirming, setConfirming] = React.useState(false);
  const done = goal.status === "done";
  const progress = done ? 1 : stats.overall;
  const due = dueLabel(goal);
  const flagged = !done && (stats.overdue || stats.needsCheckIn || stats.stalled);

  return (
    <>
    <div
      data-goal-card={goal.id}
      title={summary}
      {...dragProps}
      className={cn(
        "group/goal relative flex min-h-11 items-center gap-3 py-[7px] transition-colors duration-150",
        CARD_PX,
        "hover:bg-hover focus-within:bg-hover",
        isDraggable(dragProps) && DRAG_BODY_CLASS,
        goal.status === "dropped" && "opacity-60",
        dragging && "opacity-40",
        className,
      )}
    >
      {dragHandle && (
        <div className="absolute left-0.5 top-1/2 z-[2] -translate-y-1/2">{dragHandle}</div>
      )}

      <IdentityPicker goal={goal} />

      <div className="flex min-w-0 flex-1 flex-col">
        {rename.renaming ? (
          <RenameInput rename={rename} className="leading-5" />
        ) : (
          <TitleButton goal={goal} onOpen={onOpen} onRename={rename.start} className="leading-5" />
        )}
        {/* The second line: what is wrong, and below lg (a phone, or an iPad
            beside the sidebar) the due date that has no column of its own
            there. On a phone the progress moves here too, so the title gets
            the row's whole width. A quiet goal on a wide screen stays one line. */}
        <span
          className={cn(
            "mt-0.5 flex min-w-0 items-center gap-2.5 text-[13px] leading-[18px] text-ink-3",
            !flagged && (due ? "lg:hidden" : "md:hidden"),
          )}
        >
          {due && <span className="shrink-0 tnum lg:hidden">{due}</span>}
          <span className="flex shrink-0 items-center gap-1.5 md:hidden">
            <Progress value={progress * 100} height={3} className="w-10" />
            <span className="text-[12px] text-ink-2 tnum">{pct(progress)}</span>
          </span>
          {flagged && <GoalFlags stats={stats} />}
        </span>
      </div>

      <span className={cn(BOARD_COLS.due, "text-[13px] tnum", due ? "text-ink-3" : "text-ink-4")}>
        {due ?? "No date"}
      </span>

      <span className={cn(BOARD_COLS.progress, "flex items-center gap-2.5")}>
        <Progress value={progress * 100} height={4} className="min-w-0 flex-1" />
        <span className="w-9 shrink-0 text-right text-[13px] text-ink-2 tnum">{pct(progress)}</span>
      </span>

      <GoalMenu
        goal={goal}
        onRename={rename.start}
        onDelete={() => setConfirming(true)}
        className={BOARD_COLS.menu}
      />
    </div>
    <DeleteGoalConfirm goal={goal} stats={stats} open={confirming} onClose={() => setConfirming(false)} />
    </>
  );
}

/**
 * Column widths for the board ledger, so the header row and every goal row
 * agree. Below lg the date folds into the row's second line and the bar
 * narrows: beside an iPad's sidebar the full columns left titles 5 letters.
 * Below md the bar folds into the second line as well.
 */
export const BOARD_COLS = {
  due: "w-24 shrink-0 text-right max-lg:hidden",
  progress: "w-44 shrink-0 max-lg:w-[92px] max-md:hidden",
  menu: "-mr-1.5",
} as const;

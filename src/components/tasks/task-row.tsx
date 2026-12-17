"use client";

import * as React from "react";
import { useDraggable } from "@dnd-kit/core";
import {
  Flag, GripVertical, MoreHorizontal, Copy, Trash2, Calendar,
  ChevronLeft, ChevronRight, Repeat, ArrowRight,
  Sun, Sunrise, X, Ban, CircleDot, Inbox, CornerDownRight,
  Milestone, CalendarDays, Check, Pencil, Hash, ListChecks,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore, subtasksOf } from "@/lib/store";
import {
  addDays, formatDuration, formatRange, formatTime, friendlyDate, parseTime, todayISO,
} from "@/lib/date";
import { PRIORITY_LABELS, type Profile, type Task } from "@/lib/types";
import { Checkbox, IconButton, Button } from "@/components/ui/primitives";
import { Popover, MenuItem, MenuSeparator, MenuLabel, TintPicker } from "@/components/ui/overlays";
import { Field } from "@/components/ui/form";
import { DRAG_OK, DRAG_BODY_CLASS, useDragBody } from "@/components/ui/drag";
import { MiniCalendar } from "@/components/ui/mini-calendar";

// =========================================================
// Drag payload — the one shape every surface agrees on.
// Calendar and agenda already emit exactly this, so a row dragged
// out of a list can land on any day cell that is already listening.
// =========================================================
export const TASK_DRAG_TYPE = "task" as const;

export function taskDragId(taskId: string) {
  return `task:${taskId}`;
}

export function taskDragData(task: Task) {
  return { type: TASK_DRAG_TYPE, taskId: task.id, task } as const;
}

// =========================================================
// Dependencies live in `profile.prefs`, not in a task column.
//
// There is no `links` column on tasks, and both alternatives the brief
// floated — smuggling ids into `checklist` or into `tags` — corrupt a
// column that means something else. `Profile.prefs` is already typed
// `Record<string, unknown>` and already carries UI state (`hour12`), so
// it is the one place designed to hold this.
//
// Shape: { [blockedTaskId]: string[] /* ids that must finish first */ }
// =========================================================
export type TaskLinks = Record<string, string[]>;

export function readTaskLinks(prefs: Profile["prefs"] | undefined): TaskLinks {
  const raw = (prefs as Record<string, unknown> | undefined)?.taskLinks;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: TaskLinks = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(value)) {
      const ids = value.filter((v): v is string => typeof v === "string");
      if (ids.length) out[key] = ids;
    }
  }
  return out;
}

export function useTaskLinks(): TaskLinks {
  const prefs = useStore((s) => s.profile?.prefs);
  return React.useMemo(() => readTaskLinks(prefs), [prefs]);
}

/** Mutate the link map transactionally so a stale render can never drop a key. */
export function useUpdateTaskLinks() {
  const updateProfile = useStore((s) => s.updateProfile);
  return React.useCallback(
    (mutate: (links: TaskLinks) => TaskLinks) => {
      const profile = useStore.getState().profile;
      if (!profile) return;
      const next = mutate(readTaskLinks(profile.prefs));
      const clean: TaskLinks = {};
      for (const [key, ids] of Object.entries(next)) {
        const unique = [...new Set(ids)];
        if (unique.length) clean[key] = unique;
      }
      updateProfile({ prefs: { ...profile.prefs, taskLinks: clean } });
    },
    [updateProfile],
  );
}

export function blockersOf(links: TaskLinks, taskId: string): string[] {
  return links[taskId] ?? [];
}

export function blockedByThis(links: TaskLinks, taskId: string): string[] {
  return Object.keys(links).filter((id) => links[id].includes(taskId));
}

// =========================================================
// Shared bits
// =========================================================
// Priority is the one fact on a row allowed a colour, and only at its top
// step: urgent is a state that wants action. Low is an outline, so the three
// steps differ by shape as well as by shade.
const PRIORITY_CLASS = ["", "text-ink-3", "text-ink-2", "text-danger"];

/**
 * A meta item under a fingertip. On touch the title's press area is stretched
 * over the whole row (see TaskRowBase), so an item has to sit above it
 * (`relative z-[1]`) to keep its own job. Its extra reach goes almost all
 * downward, into the row's own padding: reaching up would cover the title the
 * item sits under. 28px box + 2 + 10 = a 40px press, and never narrower than
 * that either, which is what the "+1" and "…" items needed.
 */
const CHIP_TOUCH =
  "touch:relative touch:z-[1] touch:min-h-7 touch:min-w-10 touch:justify-center " +
  "touch-hit [--touch-hit:-2px_0px_-10px_0px]";

/** The same reach for a tag chip, which is already 28px tall and word-wide. */
const TAG_TOUCH = "touch:relative touch:z-[1] touch-hit [--touch-hit:-2px_0px_-10px_0px]";

/**
 * The secondary line is plain 13px text, not a row of pills: each fact is a
 * quiet button that only shows its box on hover. The vertical padding is
 * negative-margined, so a 28px hit box costs the 18px line no height.
 */
const CHIP =
  "inline-flex max-w-full items-center gap-1 rounded-sm px-1 py-[5px] -my-[5px] " +
  "text-[13px] leading-[18px] cursor-pointer transition-colors duration-120 " +
  "text-ink-3 hover:bg-hover hover:text-ink " +
  CHIP_TOUCH;

const CHIP_STATIC =
  "inline-flex max-w-full items-center gap-1 px-1 text-[13px] leading-[18px] text-ink-3";

/**
 * The right-hand column of the ledger: length and date, right-aligned in
 * tabular figures so they line up down the list. Same reach as a meta item.
 */
const ASIDE =
  "relative inline-flex h-7 items-center justify-end rounded-sm px-1 text-[13px] text-ink-3 tnum " +
  "cursor-pointer transition-colors duration-120 hover:bg-hover hover:text-ink " +
  "touch-hit [--touch-hit:-8px_-2px]";

/**
 * The quiet dot before a fact on the secondary line. Every fact carries one in
 * a fixed 10px slot; the line is shifted left by that slot and clipped, so the
 * dot of whichever fact starts a line (the first, or one that wrapped) falls
 * outside and no line ever starts with a lone "·".
 */
function MetaDot({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("w-2.5 shrink-0 select-none text-center text-[13px] leading-[18px] text-ink-4", className)}>
      ·
    </span>
  );
}

/**
 * The calm pass: a row states at most three facts about itself. Everything else
 * keeps working — it just lives one click away, under the "…" at the end of the
 * meta line, rendered by exactly the same controls.
 */
const META_VISIBLE = 3;

interface MetaChip {
  key: string;
  /** plain-text name of the fact, used for the overflow button's label */
  label: string;
  node: React.ReactNode;
  /** used inside the overflow popover, where there is room to show everything */
  expandedNode?: React.ReactNode;
  /**
   * Drawn on a phone only. A ledger row's time has its own column from md
   * up, and says it again under the title where that column does not fit.
   */
  phoneOnly?: boolean;
  /** Drawn only in a narrow row, where the right-hand column steps aside. */
  narrowOnly?: boolean;
}

/**
 * The ledger's time column, shared by the rows and the header above them so
 * the two line up. A 12-hour range ("10:15 AM–10:30 AM") needs the wider one.
 */
export function ledgerTimeCol(hour12: boolean) {
  return hour12 ? "w-[156px]" : "w-[112px]";
}

/**
 * A clock time for a timetable column: on the 12-hour clock "8 AM" becomes
 * "8:00 AM", so it reads as the same kind of value as "10:15 AM" above it.
 * Running prose keeps formatTime's short form.
 */
export function columnTime(min: number, hour12: boolean): string {
  const t = formatTime(min, hour12);
  return hour12 ? t.replace(/^(\d{1,2}) (AM|PM)$/, "$1:00 $2") : t;
}

/** A range for a timetable column, each end in columnTime's fixed form. */
export function columnRange(start: number, end: number | null, hour12: boolean): string {
  if (end == null) return columnTime(start, hour12);
  return hour12
    ? `${columnTime(start, hour12)} – ${columnTime(end, hour12)}`
    : `${columnTime(start, hour12)}–${columnTime(end, hour12)}`;
}

// Narrow rows: below 420px of row width (the `@max-[420px]/row` classes) the
// right-hand column (length, estimate, date) moves onto the secondary line:
// a phone, the calendar's 300px side card, the 344px day peek. The title gets
// the width; the facts stay one tap away.

const TIME_PRESETS: { label: string; min: number }[] = [
  { label: "7:00", min: 420 },
  { label: "9:00", min: 540 },
  { label: "12:00", min: 720 },
  { label: "14:00", min: 840 },
  { label: "18:00", min: 1080 },
  { label: "20:00", min: 1200 },
];

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];

export function timeOfDayOf(task: Task): "morning" | "afternoon" | "evening" | "anytime" {
  if (task.start_min == null) return "anytime";
  if (task.start_min < 12 * 60) return "morning";
  if (task.start_min < 17 * 60) return "afternoon";
  return "evening";
}

/** Day counts so every date picker in the app shows how loaded a day already is. */
export function useDayLoad(): Map<string, number> {
  const tasks = useStore((s) => s.tasks);
  return React.useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      if (!t.date || t.parent_id || t.status === "done" || t.status === "dropped") continue;
      map.set(t.date, (map.get(t.date) ?? 0) + 1);
    }
    return map;
  }, [tasks]);
}

// =========================================================
// Date picker body — reused by the row chip, the row menu and the
// selection bar in task-list.
// =========================================================
export function TaskDatePicker({
  value, onPick, onClear, clearLabel = "Inbox",
}: {
  value: string | null;
  onPick: (iso: string) => void;
  onClear?: () => void;
  clearLabel?: string;
}) {
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const load = useDayLoad();
  const today = todayISO();

  return (
    <div className="p-1">
      <div className="mb-1 grid grid-cols-2 gap-1">
        <Button size="xs" variant="ghost" className="justify-start" onClick={() => onPick(today)}>
          <Sun className="size-3" /> Today
        </Button>
        <Button size="xs" variant="ghost" className="justify-start" onClick={() => onPick(addDays(today, 1))}>
          <Sunrise className="size-3" /> Tomorrow
        </Button>
        <Button size="xs" variant="ghost" className="justify-start" onClick={() => onPick(addDays(today, 7))}>
          <CalendarDays className="size-3" /> Next week
        </Button>
        {onClear && (
          <Button size="xs" variant="ghost" className="justify-start" onClick={onClear}>
            <Inbox className="size-3" /> {clearLabel}
          </Button>
        )}
      </div>
      <MiniCalendar
        value={value ?? today}
        weekStart={weekStart}
        markers={load}
        onChange={onPick}
      />
    </div>
  );
}

// =========================================================
// Time editor body
// =========================================================
function TimeEditor({ task, onDone }: { task: Task; onDone: () => void }) {
  const patch = useStore((s) => s.patch);
  const hour12 = useStore((s) => s.hour12);
  const [start, setStart] = React.useState(task.start_min != null ? formatTime(task.start_min, false) : "");
  const [end, setEnd] = React.useState(task.end_min != null ? formatTime(task.end_min, false) : "");
  // A mouse lands in the Start field ready to type. A finger would get the iOS
  // keyboard over the presets it most likely came for, so it starts unfocused.
  // Read once on mount — this only ever renders inside an opened popover, on
  // the client, so there is no server render for it to disagree with.
  const [focusStart] = React.useState(
    () => typeof window === "undefined" || !window.matchMedia?.("(pointer: coarse)").matches,
  );

  function commit(nextStart = start, nextEnd = end) {
    const s = parseTime(nextStart);
    const e = parseTime(nextEnd);
    patch("tasks", task.id, {
      start_min: s,
      end_min: s == null ? null : e != null && e > s ? e : null,
      all_day: s == null,
      duration_min: s != null && e != null && e > s ? e - s : task.duration_min,
    });
  }

  function setSpan(startMin: number, minutes?: number) {
    const span = minutes ?? (task.end_min != null && task.start_min != null
      ? task.end_min - task.start_min
      : task.duration_min ?? 60);
    const endMin = Math.min(1439, startMin + span);
    setStart(formatTime(startMin, false));
    setEnd(formatTime(endMin, false));
    patch("tasks", task.id, {
      start_min: startMin,
      end_min: endMin,
      all_day: false,
      duration_min: span,
    });
  }

  // Clock times, so mono, as everywhere else a time is written.
  const inputCls =
    "h-8 w-full rounded-md border border-line-strong bg-raised px-2 text-center font-mono text-[14px] text-ink tnum touch:h-10 " +
    "transition-[border-color] duration-150 placeholder:text-ink-4 " +
    "focus:border-accent focus:outline-none";

  return (
    <div className="p-1.5">
      <div className="flex items-end gap-1.5">
        <Field label="Start" className="w-[76px]">
          {(wiring) => (
            <input
              {...wiring}
              value={start}
              autoFocus={focusStart}
              placeholder="—"
              enterKeyHint="done"
              onChange={(e) => setStart(e.target.value)}
              onBlur={() => commit()}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); onDone(); } }}
              className={inputCls}
            />
          )}
        </Field>
        <span aria-hidden className="pb-2 text-ink-4 touch:pb-3">–</span>
        <Field label="End" className="w-[76px]">
          {(wiring) => (
            <input
              {...wiring}
              value={end}
              placeholder="—"
              enterKeyHint="done"
              onChange={(e) => setEnd(e.target.value)}
              onBlur={() => commit()}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); onDone(); } }}
              className={inputCls}
            />
          )}
        </Field>
      </div>

      <MenuLabel>Start at</MenuLabel>
      <div className="grid grid-cols-3 gap-1">
        {TIME_PRESETS.map((p) => (
          <Button
            key={p.min}
            size="xs"
            variant={task.start_min === p.min ? "subtle" : "ghost"}
            className="font-mono tnum"
            onClick={() => setSpan(p.min)}
          >
            {formatTime(p.min, hour12)}
          </Button>
        ))}
      </div>

      <MenuLabel>Lasts</MenuLabel>
      <div className="grid grid-cols-3 gap-1">
        {DURATION_PRESETS.map((m) => (
          <Button
            key={m}
            size="xs"
            variant={
              task.start_min != null && task.end_min != null && task.end_min - task.start_min === m
                ? "subtle"
                : "ghost"
            }
            className="tnum"
            onClick={() => setSpan(task.start_min ?? 540, m)}
          >
            {formatDuration(m)}
          </Button>
        ))}
      </div>

      <MenuSeparator />
      <MenuItem
        icon={X}
        onClick={() => {
          patch("tasks", task.id, { start_min: null, end_min: null, all_day: true });
          onDone();
        }}
      >
        Clear time
      </MenuItem>
    </div>
  );
}

// =========================================================
// Hover quick-bar — one tab stop, arrow keys inside (toolbar pattern)
// =========================================================
function QuickBar({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const active = React.useRef(0);

  const buttons = () =>
    Array.from(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);

  /**
   * A toolbar is one tab stop, not seven. React never sets tabIndex on these
   * buttons, so writing it straight to the DOM cannot fight reconciliation —
   * and it survives the conditionally-rendered actions.
   */
  React.useEffect(() => {
    const list = buttons();
    if (!list.length) return;
    if (active.current >= list.length) active.current = 0;
    list.forEach((b, i) => { b.tabIndex = i === active.current ? 0 : -1; });
  });

  function move(delta: number) {
    const list = buttons();
    if (!list.length) return;
    const current = list.findIndex((b) => b === document.activeElement);
    const next = ((current < 0 ? 0 : current) + delta + list.length) % list.length;
    active.current = next;
    list.forEach((b, i) => { b.tabIndex = i === next ? 0 : -1; });
    list[next].focus();
  }

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Task actions"
      onFocus={(e) => {
        const target = e.target as HTMLElement;
        const i = buttons().findIndex((b) => b === target);
        if (i >= 0) active.current = i;
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); move(1); }
        if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); move(-1); }
        if (e.key === "Home") { e.preventDefault(); e.stopPropagation(); move(-active.current); }
      }}
      // In the flow, at the end of the row, rather than floating over it: the
      // ledger's right column holds the length and date, and a bar laid over
      // them would hide exactly what the pointer came to read.
      className={cn(
        "flex shrink-0 items-center gap-0.5 self-center",
        "pointer-events-none opacity-0 transition-opacity duration-150 ease-[var(--ease-out-apple)]",
        "group-hover/task:pointer-events-auto group-hover/task:opacity-100",
        "focus-within:pointer-events-auto focus-within:opacity-100",
        className,
      )}
    >
      {children}
    </div>
  );
}

// =========================================================
// TaskRow
// =========================================================
export interface TaskRowProps {
  task: Task;
  /** show the date chip — useful in Inbox / Upcoming, noise inside a single day */
  showDate?: boolean;
  showSubtasks?: boolean;
  dragHandle?: React.ReactNode;
  /**
   * pointer-only drag activation, so the row can be grabbed by the row —
   * whatever `useDragBody` produced: onPointerDown from a PointerSensor, or
   * onMouseDown + onTouchStart from useAppSensors
   */
  dragProps?: {
    onPointerDown?: React.PointerEventHandler<HTMLElement>;
    onMouseDown?: React.MouseEventHandler<HTMLElement>;
    onTouchStart?: React.TouchEventHandler<HTMLElement>;
  };
  compact?: boolean;
  className?: string;
  onOpen?: (task: Task) => void;

  // ---- additions (all optional; the row behaves exactly as before without them)
  /**
   * Register the row with the nearest DndContext as a draggable carrying
   * `{ type: 'task', taskId }`, so any surface — a day cell, another list, a
   * calendar grid — can accept the drop. Ignored when `dragHandle` is supplied.
   */
  draggable?: boolean;
  /** hover action bar. "auto" = full on normal rows, minimal on compact ones. */
  quickBar?: "auto" | "full" | "minimal" | "none";
  /** row-scoped shortcuts while focus sits inside the row. Default on. */
  hotkeys?: boolean;
  /** multi-select chrome, driven by TaskList */
  selected?: boolean;
  selectionActive?: boolean;
  onSelectToggle?: (opts: { shift: boolean; mod: boolean }) => void;
  /** "add a task under this one" — the keyboard twin of the between-rows affordance */
  onInsertBelow?: (task: Task) => void;
  /**
   * The ledger layout (Today's "Rest of today"): from md up the time stands
   * in a fixed first column in mono, and the done box moves to the row's end.
   * On a phone the time drops under the title and the box stays at the end.
   */
  ledger?: boolean;
  /**
   * The row that is running now. Its time and its note go accent, its done
   * box becomes a primary Done button, and a 2px accent line under it fills
   * with the time spent. Only meaningful with `ledger`.
   */
  now?: { note: React.ReactNode; progress: number };
}

export function TaskRow(props: TaskRowProps) {
  // A conditional hook is illegal, a conditional component is not.
  if (props.draggable && !props.dragHandle) return <DraggableTaskRow {...props} />;
  return <TaskRowBase {...props} />;
}

function DraggableTaskRow(props: TaskRowProps) {
  const { task } = props;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: taskDragId(task.id),
    data: taskDragData(task),
  });
  const body = useDragBody(listeners);

  return (
    <div
      ref={setNodeRef}
      className={cn("transition-opacity duration-150", isDragging && "opacity-30")}
    >
      <TaskRowBase
        {...props}
        dragProps={body}
        dragHandle={
          <button
            {...attributes}
            {...listeners}
            data-no-drag
            aria-label={`Drag ${task.title || "task"} to another day or list`}
            className="flex h-7 w-4 cursor-grab items-center justify-center rounded-xs text-ink-4 transition-colors hover:text-ink-2 active:cursor-grabbing"
          >
            <GripVertical className="size-3.5" />
          </button>
        }
      />
    </div>
  );
}

function TaskRowBase({
  task, showDate, showSubtasks = true, dragHandle, dragProps, compact, className, onOpen,
  quickBar = "auto", hotkeys = true, selected, selectionActive, onSelectToggle, onInsertBelow,
  ledger = false, now,
}: TaskRowProps) {
  const tasks = useStore((s) => s.tasks);
  const books = useStore((s) => s.books);
  const hour12 = useStore((s) => s.hour12);
  const toggleTask = useStore((s) => s.toggleTask);
  const patch = useStore((s) => s.patch);
  const remove = useStore((s) => s.remove);
  const insert = useStore((s) => s.insert);
  const duplicateTask = useStore((s) => s.duplicateTask);
  const openInspector = useStore((s) => s.openInspector);
  const toast = useStore((s) => s.toast);
  const links = useTaskLinks();

  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(task.title);
  const [expanded, setExpanded] = React.useState(false);
  /** the touch menu's second page — the calendar it folds away */
  const [menuDate, setMenuDate] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const titleRef = React.useRef<HTMLButtonElement>(null);
  const returnFocus = React.useRef(false);
  /** set by the touch Cancel, so a blur on the way out can never save the draft */
  const cancelled = React.useRef(false);

  const subtasks = showSubtasks ? subtasksOf(tasks, task.id) : [];
  const doneSubs = subtasks.filter((s) => s.status === "done").length;
  const checklistDone = task.checklist.filter((c) => c.done).length;
  const done = task.status === "done";
  const doing = task.status === "doing";
  const dropped = task.status === "dropped";
  const book = task.book_id ? books.find((b) => b.id === task.book_id) : null;
  const today = todayISO();
  // No "3d late". The date says when you meant to do it; counting how long ago
  // that was only turns the list into a ledger of failures.

  const blockerIds = blockersOf(links, task.id);
  const openBlockers = blockerIds
    .map((id) => tasks.find((t) => t.id === id))
    .filter((t): t is Task => !!t && t.status !== "done" && t.status !== "dropped");
  const blocked = !done && openBlockers.length > 0;

  // A title changed elsewhere resets the draft (adjusted during render).
  const [prevTitle, setPrevTitle] = React.useState(task.title);
  if (prevTitle !== task.title) {
    setPrevTitle(task.title);
    setDraft(task.title);
  }

  React.useEffect(() => {
    if (editing) {
      cancelled.current = false;
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      titleRef.current?.focus();
    }
  }, [editing]);

  // Focus only goes back to the title when the user left the field with a key —
  // clicking away means they wanted to be somewhere else.
  function commit() {
    setEditing(false);
    if (cancelled.current) { setDraft(task.title); return; }
    const next = draft.trim();
    if (next && next !== task.title) patch("tasks", task.id, { title: next });
    else setDraft(task.title);
  }

  /** Escape's twin for a finger, which has no Escape key. */
  function cancelRename() {
    cancelled.current = true;
    setDraft(task.title);
    setEditing(false);
  }

  function open() {
    if (onOpen) onOpen(task);
    else openInspector(task.id);
  }

  function moveTo(date: string | null) {
    const previous = task.date;
    patch("tasks", task.id, { date });
    subtasksOf(tasks, task.id).forEach((s) => patch("tasks", s.id, { date }));
    toast({
      title: date ? `Moved to ${friendlyDate(date)}` : "Moved to Inbox",
      description: task.title || "Untitled",
      action: {
        label: "Undo",
        run: () => {
          patch("tasks", task.id, { date: previous });
          subtasksOf(useStore.getState().tasks, task.id).forEach((s) => patch("tasks", s.id, { date: previous }));
        },
      },
    });
  }

  function duplicate() {
    const copy = duplicateTask(task.id);
    if (!copy) return;
    subtasksOf(tasks, task.id).forEach((s) => {
      const { id: _id, created_at: _c, updated_at: _u, ...rest } = s;
      void _id; void _c; void _u;
      insert("tasks", { ...rest, parent_id: copy.id, status: "todo", completed_at: null, actual_min: 0 });
    });
    toast({
      title: "Duplicated",
      description: copy.title || "Untitled",
      action: { label: "Undo", run: () => remove("tasks", copy.id) },
    });
  }

  function deleteWithUndo() {
    const victims = [task, ...subtasksOf(tasks, task.id)];
    victims.forEach((v) => remove("tasks", v.id));
    toast({
      title: victims.length > 1 ? `Deleted ${victims.length} tasks` : "Task deleted",
      description: task.title || "Untitled",
      action: { label: "Undo", run: () => victims.forEach((v) => insert("tasks", v)) },
    });
  }

  function setStatus(status: Task["status"]) {
    patch("tasks", task.id, {
      status,
      completed_at: status === "done" ? new Date().toISOString() : null,
    });
  }

  // ---- row-scoped keyboard -------------------------------------------------
  function onKeyDown(e: React.KeyboardEvent) {
    if (!hotkeys || editing) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement;
    if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return;

    const handled = () => { e.preventDefault(); e.stopPropagation(); };

    switch (e.key) {
      case " ":
        // Space belongs to whatever button has focus — except the title, whose
        // own activation (open details) already has Enter and a click.
        if (target !== titleRef.current && (target.tagName === "BUTTON" || target.tagName === "A")) return;
        handled(); toggleTask(task.id); break;
      case "Enter":
        if (target.tagName === "BUTTON" || target.tagName === "A") return;
        handled(); open(); break;
      case "e": case "E":
        handled(); setEditing(true); break;
      case "d": case "D":
        handled(); duplicate(); break;
      case "Backspace": case "Delete":
        handled(); deleteWithUndo(); break;
      case "0": case "1": case "2": case "3":
        handled(); patch("tasks", task.id, { priority: Number(e.key) }); break;
      case "t": case "T":
        handled(); moveTo(today); break;
      case "y": case "Y":
        handled(); moveTo(addDays(task.date ?? today, 1)); break;
      case "i": case "I":
        handled(); moveTo(null); break;
      case "o": case "O":
        if (!onInsertBelow) return;
        handled(); onInsertBelow(task); break;
      case "x": case "X":
        if (!onSelectToggle) return;
        handled(); onSelectToggle({ shift: false, mod: true }); break;
      default:
        break;
    }
  }

  const showQuickBar = quickBar !== "none" && !selectionActive;

  function removeTag(tag: string) {
    const previous = task.tags;
    patch("tasks", task.id, { tags: task.tags.filter((t) => t !== tag) });
    toast({
      title: `Removed #${tag}`,
      action: { label: "Undo", run: () => patch("tasks", task.id, { tags: previous }) },
    });
  }

  // A tag is a small soft chip, grey on any ground: the hover layer reads on
  // the page and inside a white card alike. The × takes no room until the
  // pointer is on the chip, so a row of tags does not carry blank gaps. On
  // touch there is no hover to reveal it, and an × on every chip crowded the
  // row, so a tag there is just a label: a tap passes through to the row and
  // opens the task, where its tags are edited.
  // `inMenu`: drawn in a popover, where there is no row to fall through to
  // and room for the ×, so it stays removable on touch.
  const tagChip = (tag: string, inMenu = false) => (
    <button
      key={tag}
      onClick={() => removeTag(tag)}
      aria-label={`Remove tag ${tag}`}
      className={cn(
        "group/tag -my-[5px] flex h-7 max-w-[150px] items-center px-0.5 cursor-pointer",
        !inMenu && "touch:pointer-events-none",
        TAG_TOUCH,
      )}
    >
      <span className="inline-flex h-5 min-w-0 items-center gap-0.5 rounded-sm bg-hover px-1.5 text-[12px] leading-none text-ink-3 transition-colors duration-120 group-hover/tag:bg-active group-hover/tag:text-ink">
        <Hash className="size-2.5 shrink-0 text-ink-4" />
        <span className="truncate">{tag}</span>
        <X
          className={cn(
            "hidden size-2.5 shrink-0 group-hover/tag:inline group-focus-visible/tag:inline",
            inMenu ? "touch:inline" : "touch:hidden",
          )}
        />
      </span>
    </button>
  );

  // ---- the right-hand column ----------------------------------------------
  // How long and when, right-aligned like the ledger's last columns. Each is
  // still the button it was as a chip: the length opens the time editor, the
  // date opens the date picker.
  const asides: React.ReactNode[] = [];
  // The same facts for a narrow row's secondary line (see Narrow rows, above).
  const narrowMetas: MetaChip[] = [];
  const dateISO = task.date;
  const span =
    task.start_min != null && task.end_min != null && task.end_min > task.start_min
      ? task.end_min - task.start_min
      : null;

  // The length is the time range said another way, and the range on the
  // secondary line opens the same editor — so a phone, which needs the width
  // for the title, drops this column and loses nothing.
  if (span != null) {
    asides.push(
      <Popover
        key="length"
        className="w-[236px]"
        align="end"
        trigger={
          <button className={cn(ASIDE, "min-w-[52px] max-md:hidden")} aria-label={`Change the time — lasts ${formatDuration(span)}`}>
            {formatDuration(span)}
          </button>
        }
      >
        {(close) => <TimeEditor task={task} onDone={close} />}
      </Popover>,
    );
  } else if (task.start_min == null && task.duration_min != null) {
    const estimate = task.duration_min;
    narrowMetas.push({
      key: "estimate",
      label: `estimated ${formatDuration(estimate)}`,
      node: (
        <Popover
          className="w-[236px]"
          trigger={
            <button className={cn(CHIP, "tnum")} aria-label={`Give this a start time — estimated ${formatDuration(estimate)}`}>
              {formatDuration(estimate)}
            </button>
          }
        >
          {(close) => <TimeEditor task={task} onDone={close} />}
        </Popover>
      ),
    });
    asides.push(
      <Popover
        key="estimate"
        className="w-[236px]"
        align="end"
        trigger={
          <button
            className={cn(ASIDE, "min-w-[52px]")}
            aria-label={`Give this a start time — estimated ${formatDuration(task.duration_min)}`}
          >
            {formatDuration(task.duration_min)}
          </button>
        }
      >
        {(close) => <TimeEditor task={task} onDone={close} />}
      </Popover>,
    );
  }

  if (showDate) {
    const dateBody = (close: () => void) =>
      dateISO ? (
        <TaskDatePicker
          value={dateISO}
          onPick={(iso) => { moveTo(iso); close(); }}
          onClear={() => { moveTo(null); close(); }}
        />
      ) : (
        <TaskDatePicker value={null} onPick={(iso) => { moveTo(iso); close(); }} />
      );
    const dateLabel = dateISO ? `Reschedule — currently ${friendlyDate(dateISO)}` : "Schedule this task";
    narrowMetas.unshift({
      key: "date",
      label: dateISO ? friendlyDate(dateISO) : "no date",
      node: (
        <Popover
          className="w-[256px]"
          trigger={<button className={cn(CHIP, "tnum")} aria-label={dateLabel}>{dateISO ? friendlyDate(dateISO) : "No date"}</button>}
        >
          {dateBody}
        </Popover>
      ),
    });
    asides.push(
      <Popover
        key="date"
        className="w-[256px]"
        align="end"
        trigger={
          <button className={cn(ASIDE, "min-w-[64px]")} aria-label={dateLabel}>
            {dateISO ? friendlyDate(dateISO) : "No date"}
          </button>
        }
      >
        {dateBody}
      </Popover>,
    );
  }

  // ---- meta line ----------------------------------------------------------
  // Built in order of relevance. The first three are shown; the rest keep every
  // control they had, one click away under the "…". Words, not icons: the
  // line reads as one sentence of facts, split by quiet dots.
  const metas: MetaChip[] = [];

  if (blocked) {
    metas.push({
      key: "blocked",
      label: `blocked by ${openBlockers.length === 1 ? openBlockers[0].title || "Untitled" : `${openBlockers.length} tasks`}`,
      node: (
        <button
          onClick={() => openInspector(openBlockers[0].id)}
          className={cn(CHIP, "text-ink-2")}
          aria-label={`Blocked by ${openBlockers.map((b) => b.title || "Untitled").join(", ")} — open the blocker`}
        >
          <Ban className="size-3 shrink-0" />
          <span className="truncate">
            Blocked by {openBlockers.length > 1 ? `${openBlockers.length} tasks` : openBlockers[0].title || "Untitled"}
          </span>
        </button>
      ),
    });
  }

  if (task.start_min != null) {
    // In the ledger the time leads the phone's secondary line, ahead of the
    // facts it would otherwise follow, as the reference sets it.
    metas[ledger ? "unshift" : "push"]({
      key: "time",
      label: formatRange(task.start_min, task.end_min, hour12),
      phoneOnly: ledger,
      node: (
        <Popover
          className="w-[236px]"
          trigger={
            <button
              className={cn(CHIP, "font-mono tnum", now && "text-accent")}
              aria-label={`Edit time — currently ${formatRange(task.start_min, task.end_min, hour12)}`}
            >
              {formatRange(task.start_min, task.end_min, hour12)}
            </button>
          }
        >
          {(close) => <TimeEditor task={task} onDone={close} />}
        </Popover>
      ),
    });
  }

  // Time actually spent, against what it was estimated at. Both columns have
  // always existed and only the Stats page ever read them — which is the one
  // place the number cannot change how you plan the next one. Running over is
  // information, not an alarm, so it is said in words and stays grey.
  if (task.actual_min > 0) {
    const spent = formatDuration(task.actual_min);
    const est = task.duration_min;
    metas.push({
      key: "actual",
      label: est != null && est > 0
        ? `${spent} spent, ${formatDuration(est)} estimated`
        : `${spent} spent`,
      node: (
        <span
          className={cn(CHIP_STATIC, "tnum")}
          title={est != null && est > 0 ? `Estimated ${formatDuration(est)}` : "Time logged against this task"}
        >
          {spent} spent
          {est != null && est > 0 && <span>of {formatDuration(est)}</span>}
        </span>
      ),
    });
  }

  if (subtasks.length > 0) {
    metas.push({
      key: "subtasks",
      label: `${doneSubs}/${subtasks.length} subtasks`,
      node: (
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className={cn(CHIP, "tnum")}
          aria-label={`${doneSubs} of ${subtasks.length} subtasks done — ${expanded ? "collapse" : "expand"}`}
        >
          {doneSubs}/{subtasks.length} subtasks
        </button>
      ),
    });
  }

  if (task.checklist.length > 0) {
    metas.push({
      key: "checklist",
      label: `${checklistDone}/${task.checklist.length} checklist`,
      node: (
        <button
          onClick={open}
          className={cn(CHIP, "tnum")}
          aria-label={`Checklist ${checklistDone} of ${task.checklist.length} — open task`}
        >
          {checklistDone}/{task.checklist.length} checked
        </button>
      ),
    });
  }

  if (book) {
    metas.push({
      key: "book",
      label: book.title,
      node: (
        <span className={cn(CHIP_STATIC, "min-w-0")}>
          <span className="truncate">{book.title}</span>
        </span>
      ),
    });
  }

  if (task.tags.length > 0) {
    const [firstTag, ...restTags] = task.tags;
    metas.push({
      key: "tags",
      label: task.tags.map((t) => `#${t}`).join(", "),
      node: (
        <span className="inline-flex items-center gap-0.5">
          {tagChip(firstTag)}
          {restTags.length > 0 && (
            <Popover
              className="w-[210px]"
              trigger={
                <button
                  className={cn(CHIP, "tnum")}
                  aria-label={`${restTags.length} more tags: ${restTags.map((t) => `#${t}`).join(", ")}`}
                >
                  +{restTags.length}
                </button>
              }
            >
              <div className="flex flex-wrap items-center gap-1 p-1">{restTags.map((t) => tagChip(t, true))}</div>
            </Popover>
          )}
        </span>
      ),
      expandedNode: (
        <span className="inline-flex flex-wrap items-center gap-0.5">{task.tags.map((t) => tagChip(t, true))}</span>
      ),
    });
  }

  if (dropped) {
    metas.push({
      key: "dropped",
      label: "dropped",
      node: <span className={CHIP_STATIC}>Dropped</span>,
    });
  }

  if (task.notes) {
    metas.push({
      key: "notes",
      label: "has notes",
      node: <span className={CHIP_STATIC}>Notes</span>,
    });
  }

  // What is left of the running row, right after its time: the one line on
  // the page that says "now" in words.
  if (ledger && now) {
    const at = metas[0]?.phoneOnly ? 1 : 0;
    metas.splice(at, 0, {
      key: "now",
      label: typeof now.note === "string" ? now.note : "running now",
      node: <span className={cn(CHIP_STATIC, "font-medium text-accent")}>{now.note}</span>,
    });
  }

  // A ledger row spends one of its facts on the phone-only time, so it may
  // show one more: the desktop still gets three.
  const visible = META_VISIBLE + (ledger && metas[0]?.phoneOnly ? 1 : 0);
  const metaShown = metas.slice(0, visible);
  const metaRest = metas.slice(visible);
  // The line as drawn: a narrow row's date and estimate lead it (a ledger
  // row hides its right-hand column on a phone, so there they are phone-only).
  const lineItems: MetaChip[] = [
    ...narrowMetas.map((m) => (ledger ? { ...m, phoneOnly: true } : { ...m, narrowOnly: true })),
    ...metaShown,
  ];
  // A line holding only facts some widths skip is not drawn at those widths.
  const lineAlways = metaRest.length > 0 || lineItems.some((m) => !m.phoneOnly && !m.narrowOnly);
  const lineOnPhone = lineItems.some((m) => m.phoneOnly);
  const lineWhenNarrow = lineItems.some((m) => m.narrowOnly);
  const lineHide = lineAlways
    ? undefined
    : lineOnPhone && lineWhenNarrow
      ? "md:@min-[420px]/row:hidden"
      : lineOnPhone ? "md:hidden" : lineWhenNarrow ? "@min-[420px]/row:hidden" : undefined;
  // Any activator useDragBody produced — with useAppSensors that is
  // onMouseDown + onTouchStart, and no onPointerDown at all.
  const grabbable = !!(dragProps?.onPointerDown || dragProps?.onMouseDown || dragProps?.onTouchStart);

  /**
   * The row's actions, drawn twice: the hover bar's menu for a mouse, and the
   * "…" a finger can actually see. The touch copy also carries a way into
   * selection, which a mouse starts with ⌘- or shift-click, and leaves out the
   * keyboard letters. Its calendar folds behind one item: at a
   * fingertip's row height it would make the menu three screens long.
   */
  function menuBody(close: () => void, touch: boolean) {
    if (touch && menuDate) {
      return (
        <>
          <MenuItem icon={ChevronLeft} onClick={() => setMenuDate(false)}>
            Back
          </MenuItem>
          <MenuSeparator />
          <TaskDatePicker
            value={task.date}
            onPick={(iso) => { moveTo(iso); close(); }}
            onClear={() => { moveTo(null); close(); }}
          />
        </>
      );
    }
    const key = (k: string) => (touch ? undefined : k);
    return (
      <>
        <MenuItem icon={Pencil} shortcut={key("E")} onClick={() => { setEditing(true); close(); }}>
          Rename
        </MenuItem>
        <MenuItem icon={ArrowRight} shortcut={key("↵")} onClick={() => { open(); close(); }}>
          Open details
        </MenuItem>
        {onInsertBelow && (
          <MenuItem icon={CornerDownRight} shortcut={key("O")} onClick={() => { onInsertBelow(task); close(); }}>
            Add task below
          </MenuItem>
        )}
        {touch && onSelectToggle && (
          <MenuItem icon={ListChecks} onClick={() => { onSelectToggle({ shift: false, mod: true }); close(); }}>
            Select
          </MenuItem>
        )}
        <MenuSeparator />

        <MenuLabel>Schedule</MenuLabel>
        <MenuItem icon={Sun} shortcut={key("T")} onClick={() => { moveTo(today); close(); }}>
          Today
        </MenuItem>
        <MenuItem icon={Sunrise} shortcut={key("Y")} onClick={() => { moveTo(addDays(task.date ?? today, 1)); close(); }}>
          Tomorrow
        </MenuItem>
        <MenuItem icon={CalendarDays} onClick={() => { moveTo(addDays(today, 7)); close(); }}>
          Next week
        </MenuItem>
        <MenuItem icon={Inbox} shortcut={key("I")} onClick={() => { moveTo(null); close(); }}>
          Move to Inbox
        </MenuItem>
        {touch ? (
          <MenuItem icon={Calendar} onClick={() => setMenuDate(true)}>
            Pick a date…
          </MenuItem>
        ) : (
          <div className="px-1 pb-1">
            <TaskDatePicker value={task.date} onPick={(iso) => { moveTo(iso); close(); }} />
          </div>
        )}

        <MenuSeparator />
        <MenuLabel>Priority</MenuLabel>
        <div className="grid grid-cols-4 gap-1 px-1 pb-1">
          {PRIORITY_LABELS.map((label, i) => (
            <Button
              key={label}
              size="xs"
              variant={task.priority === i ? "subtle" : "ghost"}
              className={cn("justify-center", task.priority === i && PRIORITY_CLASS[i])}
              onClick={() => patch("tasks", task.id, { priority: i })}
            >
              {label === "None" ? "—" : label[0]}
            </Button>
          ))}
        </div>

        <MenuSeparator />
        <MenuLabel>Status</MenuLabel>
        <MenuItem icon={Check} checked={done} onClick={() => { setStatus(done ? "todo" : "done"); close(); }}>
          {done ? "Mark not done" : "Mark done"}
        </MenuItem>
        <MenuItem icon={CircleDot} checked={doing} onClick={() => { setStatus(doing ? "todo" : "doing"); close(); }}>
          In progress
        </MenuItem>
        <MenuItem icon={Ban} checked={dropped} onClick={() => { setStatus(dropped ? "todo" : "dropped"); close(); }}>
          {dropped ? "Un-drop" : "Drop"}
        </MenuItem>

        <MenuSeparator />
        <MenuLabel>Colour</MenuLabel>
        <TintPicker
          value={task.color}
          allowNone
          onChange={(t) => patch("tasks", task.id, { color: t })}
        />

        <MenuSeparator />
        <MenuItem icon={Copy} shortcut={key("D")} onClick={() => { duplicate(); close(); }}>
          Duplicate
        </MenuItem>
        <MenuItem icon={Trash2} danger shortcut={key("⌫")} onClick={() => { deleteWithUndo(); close(); }}>
          Delete
        </MenuItem>
      </>
    );
  }

  const twoLine = metas.length > 0;
  // Only a narrow row draws a secondary line: two-line padding there alone.
  const narrowTwoLine = !twoLine && narrowMetas.length > 0;
  const span0 =
    task.start_min != null && task.end_min != null && task.end_min > task.start_min
      ? columnRange(task.start_min, task.end_min, hour12)
      : task.start_min != null ? columnTime(task.start_min, hour12) : null;

  return (
    <div
      // A size container, so the row can lay itself out by its own width
      // (see Narrow rows) wherever it is placed, not by the screen's.
      className={cn("group/task @container/row", className)}
      data-task-row={task.id}
      onKeyDown={onKeyDown}
    >
      {/* The ledger row: 44px for one line, 56px for two (compact: 36 and
          52). It draws no ground and no rule of its own — the list it sits in
          draws the rules — so it reads the same on the page and inside a
          white card. `--row-px` is the row's inset: a card that wants its
          rows' hover and rules to run edge to edge sets it to its own
          padding (20px) and the content still lines up with the card title. */}
      <div
        {...dragProps}
        className={cn(
          "relative flex gap-3 px-[var(--row-px,6px)] transition-colors duration-120",
          // A ledger row centres its columns on the row, and from md up is
          // always the 56px of a two-line row, so a one-line title sits level
          // with the times beside and above it.
          ledger ? "items-center md:min-h-14" : "items-start",
          compact
            ? twoLine ? "py-1.5" : narrowTwoLine ? "py-2 @max-[420px]/row:py-1.5" : "py-2"
            : twoLine ? "py-2 touch:pb-2.5"
              : narrowTwoLine ? "py-3 @max-[420px]/row:py-2 @max-[420px]/row:touch:pb-2.5" : "py-3",
          grabbable && DRAG_BODY_CLASS,
          selected ? "bg-selected" : "hover:bg-hover",
        )}
      >
        {/* gutter: drag handle on hover, or the selection tick while selecting.
            It sits in the row's left inset, just before the content. A finger
            has no hover to find the handle with — it lifts the row by the
            row, a 220ms hold — so on touch the handle is not laid out at all.
            A phone has no room in its 16px margin for the tick either, so
            while selecting it steps into the row, where the done box was. */}
        <div
          className={cn(
            "absolute left-[calc(var(--row-px,6px)-18px)] top-1/2 -translate-y-1/2 transition-opacity duration-150",
            selectionActive
              ? "opacity-100 max-md:static max-md:flex max-md:h-5 max-md:translate-y-0 max-md:items-center"
              : "opacity-0 group-hover/task:opacity-100 focus-within:opacity-100 touch:hidden",
          )}
        >
          {selectionActive && onSelectToggle ? (
            <Checkbox
              size="sm"
              checked={!!selected}
              onChange={() => onSelectToggle({ shift: false, mod: true })}
              label={`${selected ? "Deselect" : "Select"} ${task.title || "Untitled"}`}
            />
          ) : (
            dragHandle ?? <GripVertical className="size-3.5 cursor-grab text-ink-4" />
          )}
        </div>

        {/* While selecting, every press in the row selects (TaskList captures
            it), so on a phone the inert done box steps aside for the tick.
            The box is the kit's plain square: done is ink, never the task's
            colour, which has its own dot after the title. */}
        {/* The ledger's first column. It opens the same time editor as the
            time on the secondary line; "Anytime" opens it to give one. */}
        {ledger && (
          <div className={cn(ledgerTimeCol(hour12), "shrink-0 max-md:hidden")}>
            <Popover
              className="w-[236px]"
              trigger={
                <button
                  className={cn(
                    "-mx-1 inline-flex h-7 max-w-full items-center rounded-sm px-1 text-[14px] cursor-pointer",
                    "transition-colors duration-120 hover:bg-hover",
                    span0 ? "font-mono tnum tracking-[-0.01em]" : "",
                    now ? "text-accent" : done || dropped ? "text-ink-3" : span0 ? "text-ink" : "text-ink-2",
                  )}
                  aria-label={span0 ? `Edit time — currently ${span0}` : "Anytime — give it a start time"}
                >
                  {span0 ?? "Anytime"}
                </button>
              }
            >
              {(close) => <TimeEditor task={task} onDone={close} />}
            </Popover>
          </div>
        )}

        <div
          className={cn(
            "flex h-5 shrink-0 items-center",
            selectionActive && onSelectToggle && "max-md:hidden",
            // The ledger keeps the box at the row's end, after the menu, where
            // the reference puts it: the first column is the time.
            // A fixed width from md up, so the length column lines up down
            // the ledger whether the row ends in a box or in Done.
            ledger && "order-last md:w-[76px] md:justify-end",
            ledger && now && "h-auto",
          )}
        >
          {ledger && now && !done ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => toggleTask(task.id)}
              aria-label={`Mark ${task.title || "Untitled"} as done`}
            >
              <Check className="size-3.5" aria-hidden />
              Done
            </Button>
          ) : (
            <Checkbox
              checked={done}
              indeterminate={doing}
              onChange={() => toggleTask(task.id)}
              size={compact ? "sm" : "md"}
              label={done ? `Mark ${task.title} as not done` : `Mark ${task.title} as done`}
            />
          )}
        </div>

        {/* relative on touch: it is what the title's stretched ::after measures */}
        <div className="min-w-0 flex-1 touch:relative">
          <div className="flex h-5 min-w-0 items-center gap-1.5">
            {subtasks.length > 0 && (
              <button
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? "Collapse subtasks" : "Expand subtasks"}
                aria-expanded={expanded}
                className={cn(
                  "-ml-1 flex h-5 w-4 shrink-0 items-center justify-center rounded-xs text-ink-3 hover:bg-hover hover:text-ink cursor-pointer transition-colors",
                  // above the stretched title, reaching up and down but never
                  // left, where the done box is
                  "touch:relative touch:z-[1] touch-hit [--touch-hit:-10px_-4px_-10px_0px]",
                )}
              >
                <ChevronRight className={cn("size-3 transition-transform duration-200", expanded && "rotate-90")} />
              </button>
            )}

            {editing ? (
              <>
                <input
                  ref={inputRef}
                  value={draft}
                  aria-label="Task title"
                  enterKeyHint="done"
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={commit}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      returnFocus.current = true;
                      commit();
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      e.stopPropagation();
                      setDraft(task.title);
                      returnFocus.current = true;
                      setEditing(false);
                    }
                  }}
                  className="min-w-0 flex-1 rounded-xs bg-transparent text-[14px] font-medium leading-5 text-ink outline-none"
                />
                {/* Escape cancels a rename; a finger gets the word. It is pressed
                    without taking focus, so the field never blurs — which would
                    save it — on the way out. */}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={cancelRename}
                  className="relative hidden shrink-0 self-center rounded-md px-1 text-[16px] text-ink-3 cursor-pointer touch:inline-flex touch-hit [--touch-hit:-12px_-4px]"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                ref={titleRef}
                {...DRAG_OK}
                onClick={open}
                onDoubleClick={(e) => { e.stopPropagation(); setEditing(true); }}
                className={cn(
                  // shrinks to its text, so the colour dot and the flags sit
                  // right after the words rather than at the far edge
                  "min-w-0 shrink truncate text-left text-[14px] font-medium leading-5 cursor-pointer transition-colors",
                  // On touch the press area is the whole text column, title and
                  // meta line both, out to the row's edges: a finger opens the
                  // task wherever it lands on it, the way a phone list works.
                  // Deliberately not `relative` — the column is the box this
                  // ::after measures. The chips sit above it and keep their jobs.
                  // 12px each way fills a one-line row's own padding.
                  "touch-hit [--touch-hit:-12px_0px]",
                  // Done steps back to grey and keeps its words whole; dropped
                  // is struck through, so the two never read the same.
                  done ? "text-ink-3"
                    : dropped ? "text-ink-3 line-through decoration-ink-4"
                      : blocked ? "text-ink-2" : "text-ink",
                )}
              >
                {task.title || <span className="text-ink-4">Untitled</span>}
              </button>
            )}

            {task.color && (
              <span
                aria-hidden
                title={`Colour: ${task.color}`}
                className={cn("size-2 shrink-0 rounded-full bg-[var(--tint)]", `tint-${task.color}`)}
              />
            )}
            {task.priority > 0 && !done && (
              <Flag
                className={cn("size-3 shrink-0", PRIORITY_CLASS[task.priority])}
                fill={task.priority > 1 ? "currentColor" : "none"}
                aria-label={`${PRIORITY_LABELS[task.priority]} priority`}
              />
            )}
            {task.recurrence && <Repeat className="size-3 shrink-0 text-ink-3" aria-label="Repeats" />}
            {task.kind === "milestone" && <Milestone className="size-3 shrink-0 text-ink-3" aria-label="Milestone" />}
          </div>

          {/* meta line — three facts, the rest one click away. The outer box
              clips sideways only (touch reach still extends below), which is
              what hides the dot of a fact that starts a line; see MetaDot. */}
          {(twoLine || narrowTwoLine) && (
            <div className={cn("mt-0.5 -ml-1.5 overflow-x-clip pl-0.5 touch:mt-1", lineHide)}>
              <div className="-ml-2.5 flex min-h-[18px] flex-wrap items-center gap-y-1.5">
                {lineItems.map((m) => (
                  <span
                    key={m.key}
                    className={cn(
                      "inline-flex min-w-0 max-w-full items-center",
                      m.phoneOnly && "md:hidden",
                      m.narrowOnly && "@min-[420px]/row:hidden",
                    )}
                  >
                    <MetaDot />
                    {m.node}
                  </span>
                ))}

                {metaRest.length > 0 && (
                  <span className="inline-flex items-center">
                    <MetaDot />
                    <Popover
                      className="w-[232px]"
                      trigger={
                        <button
                          className={CHIP}
                          aria-label={`${metaRest.length} more details — ${metaRest.map((m) => m.label).join(", ")}`}
                        >
                          <MoreHorizontal className="size-3.5 shrink-0" />
                        </button>
                      }
                    >
                      <div className="flex flex-col items-start gap-0.5 p-1 touch:gap-1">
                        {metaRest.map((m) => (
                          <div key={m.key} className="flex min-h-7 max-w-full items-center px-0.5 touch:min-h-10">
                            {m.expandedNode ?? m.node}
                          </div>
                        ))}
                      </div>
                    </Popover>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* the ledger's right-hand columns: length, then date */}
        {asides.length > 0 && (
          <div
            className={cn(
              "flex shrink-0 items-center gap-2 self-center touch:relative touch:z-[1]",
              // only the length, which a phone does not draw: no empty column
              asides.length === 1 && span != null && "max-md:hidden",
              // A narrow row moves these onto its secondary line instead.
              "@max-[420px]/row:hidden",
              // A phone's ledger row is two lines and the title gets the
              // width; the length and date stay a tap away in the inspector.
              ledger && "max-md:hidden",
            )}
          >
            {asides}
          </div>
        )}

        {/* The menu. Everything the old hover bar carried — today, tomorrow,
            priority, duplicate, delete — is in it. A finger never hovers, so
            on touch the hover copy is not drawn and the row ends in a plain
            "…" instead — the same menu. One quiet button per row. */}
        {showQuickBar && (
          <QuickBar className="touch:hidden">
            <Popover
              align="end"
              className="w-[228px]"
              trigger={<IconButton label="Task options" size="md"><MoreHorizontal /></IconButton>}
            >
              {(close) => menuBody(close, false)}
            </Popover>
          </QuickBar>
        )}
        {showQuickBar && (
          <div className="hidden shrink-0 items-center self-center touch:flex">
            <Popover
              align="end"
              className="w-[228px]"
              onOpenChange={(next) => { if (!next) setMenuDate(false); }}
              trigger={
                // reaches 6px right, the row's own padding — no further, so a
                // row flush with a scroller's edge never widens it
                <IconButton label="Task options" size="md" className="text-ink-3 [--touch-hit:-8px_-6px_-8px_-8px]">
                  <MoreHorizontal />
                </IconButton>
              }
            >
              {(close) => menuBody(close, true)}
            </Popover>
          </div>
        )}
      </div>

      {/* The running row's 2px accent line, filling with the time spent. */}
      {ledger && now && (
        <div aria-hidden className="relative -mt-0.5 h-0.5">
          <span
            className="block h-full bg-accent transition-[width] duration-500 ease-[var(--ease-out-apple)]"
            style={{ width: `${Math.max(0, Math.min(1, now.progress)) * 100}%` }}
          />
        </div>
      )}

      {/* Subtasks hang under their parent, indented to its title and ruled
          like any other rows. */}
      {expanded && subtasks.length > 0 && (
        <div className="ml-[calc(var(--row-px,6px)+30px)] divide-y divide-line-soft border-l border-line-soft [--row-px:10px]">
          {subtasks.map((sub) => (
            <TaskRow key={sub.id} task={sub} compact showSubtasks={false} quickBar="minimal" />
          ))}
        </div>
      )}
    </div>
  );
}

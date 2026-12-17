"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Task } from "@/lib/types";
import type { useDragBody } from "@/components/ui/drag";
import { TaskRow } from "@/components/tasks/task-row";
import { useTriage } from "./triage-context";
import { TaskGlance } from "./task-glance";
import { EditorRow } from "./editor-row";

/**
 * The keyboard cursor: a 2px bar on the card's left edge. It is the
 * keyboard's focus, so it takes the focus colour — the one accent a list
 * of tasks is allowed.
 */
function CursorMark() {
  return <span aria-hidden className="absolute inset-y-0 left-0 z-[1] w-[2px] bg-accent" />;
}

/**
 * One row, in whichever of the three states triage puts it in.
 *
 *  - renaming  → an inline editor owns the row
 *  - selecting → the row IS the selection control: a real `<button>` with
 *                `aria-pressed`, whose entire subtree is inert. Nothing
 *                interactive is nested inside it, and nothing invisible to the
 *                mouse is still reachable by Tab — the two failures of the old
 *                `<div onClick>` wrapper around a live TaskRow.
 *  - otherwise → the shared TaskRow with all of its own controls
 *
 * Only the cursor row is tabbable, so a thousand-row list is one Tab stop; the
 * keyboard layer moves the cursor and the focus follows it.
 */
export function SelectableRow({
  task, order, showDate, trailing, dragHandle, dense, dragProps,
}: {
  task: Task;
  /** flat visible order of the current view, for shift-range selection */
  order: string[];
  showDate?: boolean;
  trailing?: React.ReactNode;
  dragHandle?: React.ReactNode;
  dense?: boolean;
  /**
   * Pointer-only drag activation, so the row body can be grabbed in select
   * mode: `onMouseDown` + `onTouchStart` from useAppSensors (a finger lifts
   * the row by holding it), `onPointerDown` from a plain PointerSensor.
   */
  dragProps?: ReturnType<typeof useDragBody>;
}) {
  const { selecting, isSelected, toggle, cursorId, setCursor, editingId, announce } = useTriage();
  const selected = isSelected(task.id);
  const isCursor = cursorId === task.id;
  const ref = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);

  // Keep the cursor on screen when the keyboard moves it.
  React.useEffect(() => {
    if (isCursor) ref.current?.scrollIntoView({ block: "nearest" });
  }, [isCursor]);

  // In select mode the cursor is real focus, not a highlight — but it must
  // never yank the caret out of a field or a dialog the user is working in.
  React.useEffect(() => {
    if (!isCursor || !selecting) return;
    const active = document.activeElement as HTMLElement | null;
    const busy =
      !!active &&
      (active.tagName === "INPUT" || active.tagName === "TEXTAREA" ||
        active.isContentEditable || !!active.closest?.('[role="dialog"]'));
    if (!busy) buttonRef.current?.focus({ preventScroll: true });
  }, [isCursor, selecting]);

  if (editingId === task.id) {
    return (
      <div ref={ref} className="px-[calc(var(--row-px,6px)-6px)] py-1.5">
        <EditorRow task={task} showDate={showDate} />
      </div>
    );
  }

  // TaskRow falls back to a decorative grip when no handle is given; in views
  // without drag-to-reorder that would promise something the list cannot do.
  const handle = dragHandle ?? <span aria-hidden className="block size-4" />;

  if (!selecting) {
    return (
      <div
        ref={ref}
        data-triage-row={task.id}
        aria-current={isCursor ? "true" : undefined}
        className={cn(
          // TaskRow gives the ledger height (44 or 56px); the list draws the
          // rules. The trailing controls sit inside the card's right inset.
          "group/inbox relative flex items-center transition-colors duration-120",
          trailing && "pr-[calc(var(--row-px,6px)-8px)]",
          // The hover is the whole row's, trailing actions included, so the
          // grey band runs to the card's edge rather than stopping short of
          // the date buttons. TaskRow's own hover ground is switched off
          // below so the two never stack.
          isCursor ? "bg-hover" : "hover:bg-hover",
        )}
      >
        {isCursor && <CursorMark />}
        <div className="min-w-0 flex-1">
          <TaskRow
            task={task}
            showDate={showDate}
            dragHandle={handle}
            dragProps={dragProps}
            className="[&>div:first-child]:bg-transparent"
          />
        </div>
        {trailing && (
          <div
            className={cn(
              "shrink-0 opacity-0 transition-opacity duration-150 ease-[var(--ease-out-apple)] focus-within:opacity-100 group-hover/inbox:opacity-100",
              // Revealed by hover, so a touch screen — which has none — shows it
              // always, centred on the row like the row's own "…" beside it.
              "touch:flex touch:items-center touch:opacity-100",
              // Except on a phone, where a second button cut every title to
              // about 20 characters. Each of these actions is already in the
              // row's own "…" (Today, Tomorrow, Next week, Pick a date…, Move
              // to Inbox) or its done box (reopen), so nothing is lost.
              "max-md:hidden max-md:touch:hidden",
            )}
          >
            {trailing}
          </div>
        )}
      </div>
    );
  }

  // No cursor yet? The first row of the view holds the single tab stop.
  const tabbable = cursorId ? isCursor : order[0] === task.id;

  return (
    <div ref={ref} className="group/row relative flex items-center">
      {isCursor && <CursorMark />}

      {dragHandle && (
        // In the row's left inset, where TaskRow keeps its grip too.
        <div className="absolute left-[calc(var(--row-px,6px)-18px)] top-1/2 z-[1] -translate-y-1/2 opacity-0 transition-opacity focus-within:opacity-100 group-hover/row:opacity-100">
          {dragHandle}
        </div>
      )}

      <button
        ref={buttonRef}
        type="button"
        aria-pressed={selected}
        tabIndex={tabbable ? 0 : -1}
        data-triage-row={task.id}
        onPointerDown={dragProps?.onPointerDown}
        onTouchStart={dragProps?.onTouchStart}
        onMouseDown={(e) => {
          dragProps?.onMouseDown?.(e);
          // shift-click would otherwise paint a text selection across the list
          if (e.shiftKey) e.preventDefault();
        }}
        onClick={(e) => {
          toggle(task.id, { shift: e.shiftKey, order });
          setCursor(task.id);
          announce(
            e.shiftKey
              ? "Range selected"
              : `${selected ? "Deselected" : "Selected"} ${task.title || "Untitled"}`,
          );
        }}
        className={cn(
          // A ledger row like TaskRow's: 44px on one line, 56 on two, the
          // card's inset on both sides. The whole row is the target, and
          // holding it lifts it, so no iOS callout.
          "flex min-h-11 min-w-0 flex-1 select-none items-start gap-3 px-[var(--row-px,6px)] py-2 text-left cursor-pointer",
          "transition-colors duration-150 ease-[var(--ease-out-apple)]",
          "touch:[-webkit-touch-callout:none]",
          selected ? "bg-selected" : isCursor ? "bg-hover" : "hover:bg-hover",
        )}
      >
        {/* The kit Checkbox's look, drawn: the row itself is the button, and
            a button cannot hold another. Ticked is ink, as everywhere. */}
        <span
          aria-hidden
          className={cn(
            "mt-0.5 grid size-4 shrink-0 place-items-center rounded-sm border-[1.5px]",
            selected ? "border-ink bg-ink text-canvas" : "border-ink-3",
          )}
        >
          {selected && <Check className="size-2.5 stroke-[3.5]" />}
        </span>
        <TaskGlance task={task} showDate={showDate} dense={dense} />
      </button>
    </div>
  );
}

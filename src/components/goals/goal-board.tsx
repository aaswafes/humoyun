"use client";

import * as React from "react";
import {
  DndContext, DragOverlay, closestCorners, useDraggable, useDroppable,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { CalendarOff, GripVertical, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { endOfMonth, formatDate, todayISO, yearOf } from "@/lib/date";
import type { Goal } from "@/lib/types";
import {
  TIMEFRAMES, TIMEFRAME_BLURB, TIMEFRAME_LABELS, timeframeOf, timeframeRange,
  type Timeframe,
} from "@/lib/timeframe";
import { IconButton } from "@/components/ui/primitives";
import { Card, CardHeader, CARD_PX, GroupLabel } from "@/components/ui/card";
import { useAppSensors, useDragBody } from "@/components/ui/drag";
import { BOARD_COLS, GoalDot, GoalRow } from "./goal-card";
import type { GoalIndex } from "./goal-model";

const COL = "frame:";

/**
 * The last day a goal dropped on this shelf should be due. Dropping is a
 * statement about *when*, so it has to write a date — the shelf is derived
 * from the date, never the other way round.
 */
function dueDateFor(frame: Timeframe, today = todayISO()): string | null {
  const year = yearOf(today);
  switch (frame) {
    case "month": return endOfMonth(today);
    case "quarter": {
      // last day of the current quarter
      const q = Math.floor(new Date(`${today}T12:00:00`).getMonth() / 3);
      const lastMonth = q * 3 + 2;
      return endOfMonth(`${year}-${String(lastMonth + 1).padStart(2, "0")}-01`);
    }
    case "year": return `${year}-12-31`;
    case "nextYear": return `${year + 1}-12-31`;
    case "near": return `${year + 3}-12-31`;
    case "far": return `${year + 7}-12-31`;
    case "someday": return null;
  }
}

function BoardRow({
  goal, index, onOpen, activeId, tour,
}: {
  goal: Goal;
  index: GoalIndex;
  onOpen: (id: string) => void;
  activeId: string | null;
  /** `data-tour` anchor — the board's first row only. */
  tour?: string;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: goal.id,
    data: { goalId: goal.id },
  });
  const body = useDragBody(listeners);

  return (
    <div ref={setNodeRef} data-tour={tour} className={cn("relative", isDragging && "opacity-40")}>
      <GoalRow
        goal={goal}
        stats={index.stats(goal.id)}
        onOpen={onOpen}
        dragging={activeId === goal.id}
        dragProps={body}
        dragHandle={
          <button
            {...attributes}
            {...listeners}
            data-no-drag
            aria-label={`Move ${goal.title || "goal"} to another timeframe`}
            // The keyboard's way in; a mouse grabs the row itself. A finger
            // lifts the row by holding it, so a phone has no grip at all.
            className={cn(
              "grid h-7 w-4 cursor-grab place-items-center rounded-sm text-ink-4 opacity-0 transition-opacity",
              "hover:text-ink-2 focus-visible:opacity-100 group-hover/goal:opacity-100 active:cursor-grabbing",
              "max-md:hidden touch:hidden",
            )}
          >
            <GripVertical className="size-3.5" />
          </button>
        }
      />
    </div>
  );
}

/**
 * One timeframe of the ledger. With goals in it, it is a group: a header line
 * and its rows. Empty, it folds to a single quiet line — seven tall empty
 * columns were most of what the old board showed. Either way the whole group
 * is a drop target, so an empty shelf can still be filled by dragging.
 */
function BoardGroup({
  frame, goals, index, onOpen, onCreate, activeId, firstId,
}: {
  frame: Timeframe;
  goals: Goal[];
  index: GoalIndex;
  onOpen: (id: string) => void;
  onCreate: (frame: Timeframe) => void;
  activeId: string | null;
  /** The board's first row, which the page tour points at. */
  firstId: string | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${COL}${frame}` });
  const range = timeframeRange(frame);
  const label = TIMEFRAME_LABELS[frame];
  const target = isOver && !!activeId;
  const tour = frame === TIMEFRAMES[0] ? "goals.column" : undefined;

  // Said while something is held over the group: dropping writes a date.
  const due = dueDateFor(frame);
  const dropLine = due
    ? `Drop to make it due ${formatDate(due, { weekday: false, year: true })}`
    : "Drop to clear its date";

  return (
    <section
      ref={setNodeRef}
      aria-label={label}
      className={cn(
        "group/col border-line transition-colors duration-150 [&:not(:first-of-type)]:border-t",
        target && "bg-hover",
      )}
    >
      {goals.length === 0 ? (
        <button
          type="button"
          data-tour={tour}
          onClick={() => onCreate(frame)}
          aria-label={`New goal due ${label.toLowerCase()}`}
          className={cn(
            "flex h-10 w-full cursor-pointer items-center gap-2 text-left transition-colors duration-150",
            "hover:bg-hover touch:h-11",
            CARD_PX,
          )}
        >
          {/* A button can't hold GroupLabel's heading, so it borrows its type.
              The name, the range and the blurb are one run of text, so the
              separator is the same even " · " as every row's meta. As two
              flex items, the 8px gap fell before the dot and left it glued
              to the blurb. The end of the run is what truncates. */}
          <span className="min-w-0 flex-1 truncate text-[12px] leading-4 text-ink-3">
            {label}
            {range && <span className="ml-1.5 tnum">{range}</span>}
            <span className="max-md:hidden">{" · "}{target ? dropLine : TIMEFRAME_BLURB[frame]}</span>
          </span>
          <Plus
            aria-hidden
            className="size-3.5 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover/col:opacity-100 touch:opacity-100"
          />
        </button>
      ) : (
        <>
          <div data-tour={tour} className={cn("flex h-10 items-center", CARD_PX)}>
            <GroupLabel className="shrink-0" count={goals.length}>
              {label}
              {range && <span className="ml-1.5 tnum">{range}</span>}
            </GroupLabel>
            {/* Straight after the count with no gap, the same " · " as above:
                the leading space is a no-break one, or the line would drop it. */}
            {target && (
              <span className="min-w-0 truncate text-[12px] leading-4 text-ink-3 max-md:hidden">
                {"\u00a0· "}{dropLine}
              </span>
            )}
            <div className="flex-1" />
            <IconButton
              label={`New goal due ${label.toLowerCase()}`}
              size="sm"
              className="-mr-1.5 ml-2 opacity-0 transition-opacity duration-150 focus-visible:opacity-100 group-hover/col:opacity-100 touch:opacity-100"
              onClick={() => onCreate(frame)}
            >
              <Plus />
            </IconButton>
          </div>

          <div className="divide-y divide-line-soft border-t border-line-soft">
            {goals.map((goal) => (
              <BoardRow
                key={goal.id}
                goal={goal}
                index={index}
                onOpen={onOpen}
                activeId={activeId}
                tour={goal.id === firstId ? "goals.card" : undefined}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Goals filed by when they are due rather than by a horizon picked from a menu,
 * as one ledger: this month at the top, someday at the bottom. Dragging a row
 * to another timeframe re-dates it, which is the only thing that actually
 * decides where it belongs.
 */
export function GoalBoard({
  goals, index, onOpen, onCreate,
}: {
  goals: Goal[];
  index: GoalIndex;
  onOpen: (id: string) => void;
  onCreate: (seed: Partial<Goal>) => void;
}) {
  const patch = useStore((s) => s.patch);
  const toast = useStore((s) => s.toast);
  const [activeId, setActiveId] = React.useState<string | null>(null);

  const sensors = useAppSensors({ distance: 5, coordinateGetter: sortableKeyboardCoordinates });

  const columns = React.useMemo(() => {
    const map = new Map<Timeframe, Goal[]>(TIMEFRAMES.map((f) => [f, []]));
    for (const goal of goals) map.get(timeframeOf(goal.end_date))?.push(goal);
    for (const list of map.values()) {
      list.sort((a, b) =>
        (a.end_date ?? "9999").localeCompare(b.end_date ?? "9999")
        || a.order_index - b.order_index);
    }
    return map;
  }, [goals]);

  const dragged = activeId ? goals.find((g) => g.id === activeId) ?? null : null;
  const firstId = TIMEFRAMES.map((f) => columns.get(f)?.[0]?.id).find(Boolean) ?? null;
  const titleId = React.useId();

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const overId = event.over ? String(event.over.id) : "";
    if (!overId.startsWith(COL)) return;

    const frame = overId.slice(COL.length) as Timeframe;
    const goal = goals.find((g) => g.id === String(event.active.id));
    if (!goal || timeframeOf(goal.end_date) === frame) return;

    const due = dueDateFor(frame);
    patch("goals", goal.id, { end_date: due });
    toast({
      title: due
        ? `Due ${formatDate(due, { weekday: false, year: true })}`
        : "Back to someday",
      description: `${goal.title || "Goal"} · ${TIMEFRAME_LABELS[frame]}`,
    });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      {/* One card, read top to bottom from this month outwards. It needs no
          sideways scroll at any width; on a phone the due date folds into
          each row's second line. The header names the view, as every other
          card does, and counts what is on it. */}
      <Card data-tour="goals.board" aria-labelledby={titleId} className="overflow-hidden">
        <CardHeader
          titleId={titleId}
          title="By date"
          meta={`${goals.length} ${goals.length === 1 ? "goal" : "goals"}`}
        />

        <div className="mt-2">
          <div
            aria-hidden
            className={cn("flex h-9 items-center gap-3 border-b border-line text-[12px] text-ink-3 max-md:hidden", CARD_PX)}
          >
            <span className="w-4 shrink-0" />
            <span className="flex-1">Goal</span>
            <span className={BOARD_COLS.due}>Due</span>
            <span className={BOARD_COLS.progress}>Progress</span>
            <span className={cn(BOARD_COLS.menu, "w-6 shrink-0")} />
          </div>

          {/* A phone has no column heads, so a rule takes their place under
              the card's header, as on Today. */}
          <div className="max-md:border-t max-md:border-line">
            {TIMEFRAMES.map((frame) => (
              <BoardGroup
                key={frame}
                frame={frame}
                goals={columns.get(frame) ?? []}
                index={index}
                onOpen={onOpen}
                activeId={activeId}
                firstId={firstId}
                onCreate={(f) => onCreate({ end_date: dueDateFor(f) })}
              />
            ))}
          </div>
        </div>
      </Card>

      <DragOverlay dropAnimation={null}>
        {dragged && (
          // The row lifted off the ledger: the one time a card has a shadow.
          <Card as="div" className="flex w-[300px] cursor-grabbing items-center gap-3 px-4 py-2.5 shadow-pop">
            <GoalDot goal={dragged} />
            <p className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink">
              {dragged.title || "Untitled goal"}
            </p>
            <p className="flex shrink-0 items-center gap-1 text-[13px] text-ink-3 tnum">
              {dragged.end_date
                ? formatDate(dragged.end_date, { weekday: false, year: true })
                : <><CalendarOff className="size-3" /> No date</>}
            </p>
          </Card>
        )}
      </DragOverlay>
    </DndContext>
  );
}

export { dueDateFor };

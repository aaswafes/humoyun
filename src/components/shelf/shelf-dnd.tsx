"use client";

import * as React from "react";
import {
  DndContext, DragOverlay,
  closestCorners, pointerWithin, useDraggable, useDroppable,
  type CollisionDetection, type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/cn";
import { DRAG_BODY_CLASS, useAppSensors, useDragBody } from "@/components/ui/drag";

// =========================================================
// Dragging a card from one shelf to another.
//
// The three shelves — Books, Films & Anime, YouTube — are the same surface:
// cards in a grid, grouped by whatever the toolbar is grouping by. Dropping a
// card on another group heading files it there, which is the only thing a drop
// on a shelf can honestly mean.
//
// It is deliberately not a reorder. The shelves sort by title, pace, progress —
// never by hand — so a card dropped between two others would spring back, and a
// drag that looks like it did something and didn't is the bug this whole pass
// was about. Cross-group only, and the grip is hidden entirely when the current
// grouping is one a drop cannot change.
// =========================================================

const GROUP = "shelf:";

/**
 * The tiles of one shelf card, shared by all three shelves. They are drawn as
 * a board rather than a pile of little cards: one full-width rule under the
 * card's header, then rules only between tiles. Each tile (SHELF_TILE) draws
 * its top and left rule; the first row drops its top one (the header rule is
 * there instead) at every column count, and the grid is pulled 1px left so
 * the outer column's left rule falls outside the card, which clips it.
 */
export const SHELF_GRID = [
  "-ml-px grid w-[calc(100%+1px)] grid-cols-1 border-t border-line-soft",
  "sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4",
  "[&>*:first-child]:border-t-0 sm:[&>*:nth-child(-n+2)]:border-t-0",
  "xl:[&>*:nth-child(-n+3)]:border-t-0 2xl:[&>*:nth-child(-n+4)]:border-t-0",
].join(" ");
export const SHELF_TILE = "min-w-0 border-l border-t border-line-soft";

const ShelfContext = React.createContext<{ activeId: string | null; enabled: boolean }>({
  activeId: null,
  enabled: false,
});

/**
 * The pointer decides which shelf you are over; the corner test only steps in
 * when the cursor is in the gap between two of them.
 */
const collide: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : closestCorners(args);
};

export function ShelfDnd({
  enabled, onRefile, overlay, children,
}: {
  /** false when the current grouping is not something a drop could change */
  enabled: boolean;
  /** the card, and the group it was dropped on — never its own */
  onRefile: (itemId: string, groupKey: string) => void;
  /** what follows the cursor */
  overlay: (itemId: string) => React.ReactNode;
  /**
   * Rendered with whether a card is currently in the air. A shelf hides its
   * empty groups at rest — but an empty shelf you cannot see is an empty shelf
   * you cannot drop on, so they come back for the length of the drag.
   */
  children: (dragging: boolean) => React.ReactNode;
}) {
  const [activeId, setActiveId] = React.useState<string | null>(null);

  // Mouse by distance, finger by a short hold (a swipe still scrolls the shelf).
  const sensors = useAppSensors({ distance: 5, coordinateGetter: sortableKeyboardCoordinates });

  const ctx = React.useMemo(() => ({ activeId, enabled }), [activeId, enabled]);

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const overId = event.over ? String(event.over.id) : "";
    if (!overId.startsWith(GROUP)) return;

    const target = overId.slice(GROUP.length);
    const from = event.active.data.current?.groupKey as string | undefined;
    if (target === from) return;
    onRefile(String(event.active.id), target);
  }

  if (!enabled) {
    return <ShelfContext.Provider value={ctx}>{children(false)}</ShelfContext.Provider>;
  }

  return (
    <ShelfContext.Provider value={ctx}>
      <DndContext
        sensors={sensors}
        collisionDetection={collide}
        onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        {children(activeId !== null)}

        <DragOverlay dropAnimation={null}>
          {activeId && (
            <div className="max-w-[220px] rounded-md bg-raised px-2.5 py-1.5 shadow-pop">
              {overlay(activeId)}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </ShelfContext.Provider>
  );
}

/**
 * One shelf. The whole section is the target — heading included — so a card
 * dropped on an empty shelf still lands, and the darker edge says which one
 * it will land on. Grey, not accent: blue is kept for now and next.
 *
 * Given a `title`, the shelf is a B card — white, a 1px border, the title and
 * its count in the card's header row — and its children are the card body.
 * Without one it stays a bare section, for shelves that draw their own
 * heading.
 */
export function ShelfGroup({
  groupKey, empty, children, className, title, count,
}: {
  groupKey: string;
  /** a destination with nothing on it yet, only visible mid-drag */
  empty?: boolean;
  children: React.ReactNode;
  className?: string;
  /** draws the shelf as a card with this heading */
  title?: React.ReactNode;
  /** shown beside the title */
  count?: number;
}) {
  const { activeId, enabled } = React.useContext(ShelfContext);
  const { setNodeRef, isOver } = useDroppable({ id: `${GROUP}${groupKey}`, disabled: !enabled });
  const over = isOver && !!activeId;

  const dropZone = empty && (
    <div
      className={cn(
        "rounded-md border border-dashed py-6 text-center text-[13px] transition-colors duration-150",
        over ? "border-ink-3 text-ink" : "border-line-strong text-ink-3",
      )}
    >
      Drop here
    </div>
  );

  if (title != null) {
    return (
      <section
        ref={setNodeRef}
        className={cn(
          "overflow-hidden rounded-lg border bg-raised transition-colors duration-150",
          over ? "border-ink-3" : "border-line",
          empty && !over && "opacity-70",
          className,
        )}
      >
        <header className="flex min-w-0 items-baseline gap-2 px-5 pb-3 pt-4 max-md:px-4">
          <h2 className="min-w-0 truncate text-[16px] font-medium tracking-[-0.01em] text-ink">{title}</h2>
          {count != null && <span className="shrink-0 text-[14px] text-ink-3 tnum">{count}</span>}
        </header>
        {children}
        {dropZone && <div className="px-5 pb-4 pt-2 max-md:px-4">{dropZone}</div>}
      </section>
    );
  }

  return (
    <section
      ref={setNodeRef}
      className={cn(
        "-mx-2 rounded-lg px-2 py-1 transition-colors duration-150",
        over && "bg-hover ring-1 ring-line-strong",
        empty && "opacity-70",
        className,
      )}
    >
      {children}
      {dropZone && <div className="mt-1">{dropZone}</div>}
    </section>
  );
}

/**
 * One card. The cover is the grab surface — the card is a button, so it carries
 * `data-drag-ok` and opts back in — and the grip that appears on hover is the
 * affordance plus the keyboard path.
 */
export function ShelfItem({
  id, groupKey, label, children,
}: {
  id: string;
  groupKey: string;
  /** for the grip's accessible name */
  label: string;
  children: React.ReactNode;
}) {
  const { activeId, enabled } = React.useContext(ShelfContext);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id,
    data: { groupKey },
    disabled: !enabled,
  });
  const body = useDragBody(listeners, enabled);

  if (!enabled) return <>{children}</>;

  return (
    <div
      ref={setNodeRef}
      {...body}
      className={cn(
        "group/shelf relative", DRAG_BODY_CLASS,
        (isDragging || activeId === id) && "opacity-40",
      )}
    >
      <button
        {...attributes}
        {...listeners}
        data-no-drag
        aria-label={`Move ${label} to another shelf`}
        title="Drag to another shelf"
        className={cn(
          // above the full-bleed overlay button the YouTube card lays over itself
          "absolute left-1 top-1 z-20 grid size-6 place-items-center rounded-md",
          // It floats over a cover, so it keeps the 1px ring that gives it an edge.
          "bg-raised text-ink-3 shadow-sm cursor-grab active:cursor-grabbing",
          "opacity-0 transition-opacity duration-150",
          "hover:text-ink focus-visible:opacity-100 group-hover/shelf:opacity-100",
          // On touch a hold on the card lifts it and the sheet's status menu
          // re-shelves it; an invisible grip would only swallow taps on the cover.
          "touch:hidden",
        )}
      >
        <GripVertical className="size-3.5" />
      </button>

      {children}
    </div>
  );
}

"use client";

import * as React from "react";
import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext, sortableKeyboardCoordinates, useSortable,
  verticalListSortingStrategy, arrayMove,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis, restrictToParentElement } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { Flame, GripVertical, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { DRAG_BODY_CLASS, useAppSensors, useDragBody } from "@/components/ui/drag";
import { useStore } from "@/lib/store";
import { formatDate, todayISO } from "@/lib/date";
import type { Habit, HabitLog } from "@/lib/types";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button, EmptyState, Skeleton } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/overlays";
import { buildLogIndex, isComplete, NO_COUNTS, scheduledOn } from "@/components/habits/habit-utils";
import {
  normaliseOrder, slotOf, SLOT_HINT, SLOT_LABEL, stackOrder,
  useHabitMeta, type HabitMeta, type Slot,
} from "@/components/habits/habit-meta";
import { FoldCard, useFold } from "@/components/ui/fold";
import { HabitsSummary } from "@/components/habits/habits-summary";
import { TodayStrip } from "@/components/habits/today-strip";
import { HabitCard, LedgerHeader } from "@/components/habits/habit-card";
import { HabitModal } from "@/components/habits/habit-modal";
import { HabitSheet } from "@/components/habits/habit-sheet";
import { ArchivedList } from "@/components/habits/archived-list";
import { ArchiveDialog } from "@/components/habits/archive-dialog";
import { PageTour } from "@/components/tour/tour";
import { HABITS_TOUR } from "@/components/tour/tours/habits";

export default function HabitsPage() {
  const ready = useStore((s) => s.ready);
  const habits = useStore((s) => s.habits);
  const habitLogs = useStore((s) => s.habitLogs);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const patch = useStore((s) => s.patch);
  const remove = useStore((s) => s.remove);
  const removeWhere = useStore((s) => s.removeWhere);
  const toast = useStore((s) => s.toast);
  const { meta, metaOf, skipsOf, setMeta, setSkip, clearMeta } = useHabitMeta();

  const [editor, setEditor] = React.useState<{ habit: Habit | null } | null>(null);
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = React.useState<Habit | null>(null);
  const [pendingArchive, setPendingArchive] = React.useState<Habit | null>(null);
  const archive = useFold("humoyun.habits.archivedOpen");

  const today = todayISO();
  const index = React.useMemo(() => buildLogIndex(habitLogs), [habitLogs]);

  const logsByHabit = React.useMemo(() => {
    const map = new Map<string, HabitLog[]>();
    for (const log of habitLogs) {
      const list = map.get(log.habit_id);
      if (list) list.push(log);
      else map.set(log.habit_id, [log]);
    }
    for (const list of map.values()) list.sort((a, b) => b.date.localeCompare(a.date));
    return map;
  }, [habitLogs]);

  // The displayed order is the stored order: slots, then chains.
  const active = React.useMemo(
    () => stackOrder(habits.filter((h) => !h.archived), meta),
    [habits, meta],
  );
  const archived = React.useMemo(
    () => habits.filter((h) => h.archived).sort((a, b) => a.order_index - b.order_index),
    [habits],
  );

  // Slot headers only earn their space once the day has more than one part.
  // A stacked habit takes its heading from the chain it belongs to.
  const present = new Set(active.map((h) => h.id));
  const slotFor = (habit: Habit) => slotOf(habit.id, meta, present);
  const usedSlots = new Set<Slot>();
  for (const habit of active) usedSlots.add(slotFor(habit));
  const grouped = usedSlots.size > 1;

  const sensors = useAppSensors({ distance: 4, coordinateGetter: sortableKeyboardCoordinates });

  /**
   * One path for every reorder — drag, or the Move up / Move down items that
   * give the same result from the keyboard. Landing inside another part of the
   * day adopts that part; leaving a stack breaks the link, reversibly.
   */
  function moveTo(id: string, toIndex: number) {
    const from = active.findIndex((h) => h.id === id);
    const to = Math.max(0, Math.min(active.length - 1, toIndex));
    if (from < 0 || from === to) return;

    const habit = active[from];
    const before = metaOf(id);
    const next = arrayMove(active, from, to);
    const above = next[to - 1] ?? null;
    const neighbour = above ?? next[to + 1] ?? null;
    const landed = neighbour ? slotFor(neighbour) : before.slot;
    // Dropping it straight back under its own anchor is not leaving the stack.
    const detaches = !!before.after && above?.id !== before.after;

    const changes: Partial<HabitMeta> = {};
    if (landed !== before.slot) changes.slot = landed;
    if (detaches) changes.after = null;
    if (Object.keys(changes).length) setMeta(id, changes);

    next.forEach((h, i) => { if (h.order_index !== i) patch("habits", h.id, { order_index: i }); });
    normaliseOrder();

    if (detaches) {
      const anchor = habits.find((h) => h.id === before.after);
      toast({
        title: `${habit.name} moved out of the stack`,
        description: anchor ? `It no longer follows ${anchor.name}.` : undefined,
        action: {
          label: "Undo",
          run: () => { setMeta(id, { after: before.after, slot: before.slot }); normaliseOrder(); },
        },
      });
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const { active: dragged, over } = event;
    if (!over || dragged.id === over.id) return;
    moveTo(String(dragged.id), active.findIndex((h) => h.id === over.id));
  }

  function unstack(habit: Habit) {
    const before = metaOf(habit.id).after;
    setMeta(habit.id, { after: null });
    normaliseOrder();
    toast({
      title: `${habit.name} stands alone`,
      action: { label: "Undo", run: () => { setMeta(habit.id, { after: before }); normaliseOrder(); } },
    });
  }

  function archiveHabit(habit: Habit, reason: string | null) {
    const orphans = habits.filter((h) => metaOf(h.id).after === habit.id);
    const anchored = metaOf(habit.id).after;
    patch("habits", habit.id, { archived: true });
    setMeta(habit.id, { archivedReason: reason, archivedAt: today, after: null });
    // Anything stacked onto it has lost its anchor.
    orphans.forEach((h) => setMeta(h.id, { after: null }));
    normaliseOrder();
    if (expandedId === habit.id) setExpandedId(null);
    if (detailId === habit.id) setDetailId(null);

    toast({
      title: `${habit.name} archived`,
      description: reason ?? "Its history is kept — restore it any time.",
      action: {
        label: "Undo",
        run: () => {
          patch("habits", habit.id, { archived: false });
          setMeta(habit.id, { archivedReason: null, archivedAt: null, after: anchored });
          orphans.forEach((h) => setMeta(h.id, { after: habit.id }));
          normaliseOrder();
        },
      },
    });
  }

  function confirmDelete() {
    const habit = pendingDelete;
    if (!habit) return;
    removeWhere("habitLogs", (log) => log.habit_id === habit.id);
    habits.filter((h) => metaOf(h.id).after === habit.id).forEach((h) => setMeta(h.id, { after: null }));
    remove("habits", habit.id);
    clearMeta(habit.id);
    normaliseOrder();
    if (expandedId === habit.id) setExpandedId(null);
    if (detailId === habit.id) setDetailId(null);
    toast({ title: `${habit.name} deleted`, description: "Its history went with it.", tone: "danger" });
  }

  // Today's progress, stated once, in the subtitle. Rested habits leave the
  // count: a rest day is not a miss waiting to happen.
  const dueToday = scheduledOn(active, index, today, weekStart).filter((h) => !skipsOf(h.id).has(today));
  const doneToday = dueToday.filter((h) => isComplete(h, (index.get(h.id) ?? NO_COUNTS).get(today))).length;

  // The archive used to be a second tab in the header; it is a fold now, so it
  // sits at the foot of whichever state the page is in.
  const archivedFold = archived.length > 0 && (
    <FoldCard
      title="Archived"
      meta={`${archived.length} kept, with every log`}
      open={archive.open}
      onOpenChange={archive.setOpen}
      data-tour="habits.archived"
      bodyClassName="px-4 pb-4 md:px-5 md:pb-5"
    >
      <p className="mb-1 max-w-[64ch] text-[14px] leading-relaxed text-ink-3">
        Archived habits stop appearing on your day but keep every log, every note and the reason you
        put them down. Restore one and the streak picks up exactly where it left off.
      </p>
      <ArchivedList
        habits={archived}
        index={index}
        skipsOf={skipsOf}
        weekStart={weekStart}
        onOpenDetail={setDetailId}
        onDelete={setPendingDelete}
      />
    </FoldCard>
  );

  return (
    <>
      <PageTour id="habits" steps={HABITS_TOUR} />
      <PageHeader
        title="Habits"
        subtitle={
          <>
            {formatDate(today, { weekday: true })}
            {dueToday.length > 0 && (
              <>
                {" · "}
                <span className="font-medium text-ink tnum">{doneToday} of {dueToday.length}</span> done today
              </>
            )}
          </>
        }
        actions={
          // Beside a 20px title on a phone there is room for the + alone.
          <Button
            data-tour="habits.new"
            variant="secondary"
            aria-label="New habit"
            onClick={() => setEditor({ habit: null })}
            className="max-md:w-9 max-md:px-0"
          >
            <Plus className="size-4" />
            <span className="max-md:hidden">New habit</span>
          </Button>
        }
      />

      <PageBody wide>
        {!ready ? (
          <div className={GRID}>
            <Skeleton className={cn(SIDE_TOP, "h-[240px] rounded-lg")} />
            <Skeleton className={cn(LEDGER, "h-[420px] rounded-lg")} />
          </div>
        ) : !active.length ? (
          <div className="space-y-3">
            <section className="rounded-lg border border-line bg-raised">
              <EmptyState
                icon={Flame}
                title="No habits yet"
                description="Habits are the things you want to do on a rhythm — every day, on set weekdays, or a few times a week. Add one and the streak starts tonight."
                action={
                  <Button variant="primary" onClick={() => setEditor({ habit: null })}>
                    <Plus className="size-4" />
                    New habit
                  </Button>
                }
                className="py-16"
              />
            </section>
            {archivedFold}
          </div>
        ) : (
          <div className={GRID}>
            {/* Today first in the source: stacked, on a phone or a narrow
                window, it is what the page opens on. From 1180px it moves to
                the side column, beside the ledger. */}
            <TodayStrip
              habits={active}
              index={index}
              meta={meta}
              skipsOf={skipsOf}
              date={today}
              weekStart={weekStart}
              onCreate={() => setEditor({ habit: null })}
              onOpenDetail={setDetailId}
              onSkip={(habitId, date, reason) => setSkip(habitId, date, reason)}
              className={SIDE_TOP}
            />

            <section data-tour="habits.list" className={cn(LEDGER, "overflow-hidden rounded-lg border border-line bg-raised")}>
              <header className="flex items-baseline gap-2 px-4 pb-3 pt-4 md:px-5">
                <h2 className="text-[16px] font-medium tracking-[-0.01em] text-ink">All habits</h2>
                <span className="text-[14px] text-ink-3 tnum">{active.length}</span>
                <div className="flex-1" />
                <span className="hidden text-[12px] text-ink-3 lg:block">
                  Drag to reorder · click a square to log that day
                </span>
              </header>

              <LedgerHeader weekStart={weekStart} today={today} />

              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                onDragEnd={onDragEnd}
              >
                <SortableContext items={active.map((h) => h.id)} strategy={verticalListSortingStrategy}>
                  {/* The card clips: the last row's hover stays inside its rounded foot. */}
                  <div>
                    {active.map((habit, i) => {
                      const row = metaOf(habit.id);
                      const slot = slotFor(habit);
                      const prev = i > 0 ? slotFor(active[i - 1]) : null;
                      const header = grouped && slot !== prev;
                      const anchor = row.after ? active.find((h) => h.id === row.after) ?? null : null;

                      return (
                        <React.Fragment key={habit.id}>
                          {header && <SlotHeader slot={slot} first={i === 0} />}
                          <SortableHabit id={habit.id} divided={i > 0 && !header} tour={i === 0 ? "habits.row" : undefined}>
                            {(handle) => (
                              <HabitCard
                                habit={habit}
                                counts={index.get(habit.id) ?? NO_COUNTS}
                                logs={logsByHabit.get(habit.id) ?? EMPTY_LOGS}
                                skips={skipsOf(habit.id)}
                                meta={row}
                                stackedAfter={anchor}
                                showSlot={!grouped}
                                weekStart={weekStart}
                                today={today}
                                expanded={expandedId === habit.id}
                                onExpand={setExpandedId}
                                onEdit={(h) => setEditor({ habit: h })}
                                onOpenDetail={setDetailId}
                                onArchive={setPendingArchive}
                                onDelete={setPendingDelete}
                                onSkip={(date, reason) => setSkip(habit.id, date, reason)}
                                onUnstack={unstack}
                                onMove={(h, dir) => moveTo(h.id, i + dir)}
                                canMoveUp={i > 0}
                                canMoveDown={i < active.length - 1}
                                dragHandle={handle}
                              />
                            )}
                          </SortableHabit>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </SortableContext>
              </DndContext>
            </section>

            <HabitsSummary
              habits={active}
              index={index}
              skipsOf={skipsOf}
              weekStart={weekStart}
              className={SIDE_BOTTOM}
            />

            {archived.length > 0 && <div className={FOOT}>{archivedFold}</div>}
          </div>
        )}
      </PageBody>

      {editor && (
        <HabitModal
          key={editor.habit?.id ?? "new"}
          habit={editor.habit}
          weekStart={weekStart}
          onClose={() => setEditor(null)}
          onArchive={setPendingArchive}
        />
      )}

      <HabitSheet
        habitId={detailId}
        onClose={() => setDetailId(null)}
        onEdit={(habit) => setEditor({ habit })}
        onArchive={setPendingArchive}
        onDelete={setPendingDelete}
      />

      <ArchiveDialog
        key={pendingArchive?.id ?? "none"}
        habit={pendingArchive}
        daysLogged={pendingArchive ? index.get(pendingArchive.id)?.size ?? 0 : 0}
        onClose={() => setPendingArchive(null)}
        onArchive={archiveHabit}
      />

      <ConfirmDialog
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title={`Delete ${pendingDelete?.name ?? "habit"}?`}
        description="Every log and note for this habit goes too, and the streak can't be recovered. Archiving keeps the history instead."
        confirmLabel="Delete forever"
      />
    </>
  );
}

const EMPTY_LOGS: HabitLog[] = [];

/**
 * B's 12-column grid with a 12px gap. From 1180px the ledger takes 8 columns
 * and Today with the month's progress the other 4; below that everything
 * stacks at full width, Today first.
 *
 * The ledger spans three rows and the last is `1fr`, so the side cards size
 * to themselves: without that slack row, a tall ledger would stretch the
 * first row and open a gap under Today.
 */
const GRID = "grid grid-cols-12 items-start gap-3 min-[1180px]:grid-rows-[auto_auto_1fr]";
const LEDGER = "col-span-12 min-[1180px]:col-span-8 min-[1180px]:col-start-1 min-[1180px]:row-span-3 min-[1180px]:row-start-1";
const SIDE_TOP = "col-span-12 min-[1180px]:col-span-4 min-[1180px]:col-start-9 min-[1180px]:row-start-1";
const SIDE_BOTTOM = "col-span-12 min-[1180px]:col-span-4 min-[1180px]:col-start-9 min-[1180px]:row-start-2";
const FOOT = "col-span-12 min-[1180px]:col-span-8 min-[1180px]:col-start-1 min-[1180px]:row-start-4";

/**
 * Which part of the day the rows below belong to: a ledger group label, 12px
 * ink-3 in sentence case. Quiet by design — the rows are the content, this is
 * only where one part of the day ends and the next begins.
 */
function SlotHeader({ slot, first }: { slot: Slot; first: boolean }) {
  return (
    <div
      title={SLOT_HINT[slot]}
      className={cn(
        "px-4 pb-1.5 text-[12px] text-ink-3 md:px-5",
        first ? "pt-3" : "border-t border-line-soft pt-4",
      )}
    >
      {SLOT_LABEL[slot]}
    </div>
  );
}

function SortableHabit({
  id, divided, tour, children,
}: {
  id: string;
  divided: boolean;
  /** `data-tour` anchor — the first row only. */
  tour?: string;
  children: (handle: React.ReactNode) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const body = useDragBody(listeners);

  return (
    <div
      ref={setNodeRef}
      data-tour={tour}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...body}
      className={cn(
        DRAG_BODY_CLASS,
        // The rule belongs to the row, so it travels with it while dragging.
        divided && "border-t border-line-soft",
        isDragging && "relative z-10 bg-raised opacity-90",
      )}
    >
      {children(
        <button
          {...attributes}
          {...listeners}
          data-no-drag
          aria-label="Reorder habit — hold space, then use the arrow keys"
          title="Drag to reorder"
          className="grid size-7 cursor-grab place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink active:cursor-grabbing touch:relative touch-hit"
        >
          <GripVertical className="size-3.5" />
        </button>,
      )}
    </div>
  );
}

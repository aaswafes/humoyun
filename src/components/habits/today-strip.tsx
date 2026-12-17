"use client";

import { CornerDownRight, Minus, Moon, MoreHorizontal, PanelRight, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Habit } from "@/lib/types";
import { IconButton } from "@/components/ui/primitives";
import { MenuItem, Popover } from "@/components/ui/overlays";
import { DayMark } from "./day-control";
import { useHabitLogging } from "./habit-logging";
import { metaFor, slotOf, SLOT_HINT, SLOT_LABEL, SLOTS, type HabitMetaMap, type Slot } from "./habit-meta";
import { currentStreak, isComplete, scheduledOn, type Counts, type Skips, NO_COUNTS } from "./habit-utils";

/**
 * Everything due today, in the order the day actually happens — morning first,
 * and a stacked habit directly under the one it follows. The card the page
 * opens on: one press on a row logs it.
 *
 * Each row is a key and a value, as on Today: the mark and the name log the
 * next unit, the value says where it stands, and the trailing button holds the
 * rest of the actions — an interactive row may not swallow buttons.
 */
export function TodayStrip({
  habits, index, meta, skipsOf, date, weekStart, onCreate, onOpenDetail, onSkip, className,
}: {
  /** Already in stack order. */
  habits: Habit[];
  index: Map<string, Counts>;
  meta: HabitMetaMap;
  skipsOf: (habitId: string) => Skips;
  date: string;
  weekStart: number;
  onCreate: () => void;
  onOpenDetail: (id: string) => void;
  onSkip: (habitId: string, date: string, reason: string | null) => void;
  className?: string;
}) {
  const scheduled = scheduledOn(habits, index, date, weekStart);
  // A rested habit is not a miss waiting to happen, so it leaves the queue.
  const rested = scheduled.filter((h) => skipsOf(h.id).has(date));
  const due = scheduled.filter((h) => !skipsOf(h.id).has(date));
  const done = due.filter((h) => isComplete(h, (index.get(h.id) ?? NO_COUNTS).get(date))).length;

  // Only worth splitting into slots once the day genuinely has more than one.
  const present = new Set(habits.map((h) => h.id));
  const slotFor = (habit: Habit) => slotOf(habit.id, meta, present);
  const seen = new Set<Slot>();
  for (const habit of due) seen.add(slotFor(habit));
  const usedSlots = SLOTS.filter((s) => seen.has(s));
  const grouped = usedSlots.length > 1;

  const row = (habit: Habit) => {
    const after = metaFor(meta, habit.id).after;
    return (
    <HabitLine
      key={habit.id}
      habit={habit}
      counts={index.get(habit.id) ?? NO_COUNTS}
      skips={skipsOf(habit.id)}
      date={date}
      weekStart={weekStart}
      stacked={!!after && present.has(after)}
      onOpenDetail={() => onOpenDetail(habit.id)}
      onSkip={(reason) => onSkip(habit.id, date, reason)}
    />
    );
  };

  return (
    <section data-tour="habits.today" className={cn("rounded-lg border border-line bg-raised", className)}>
      <header className="flex items-baseline gap-2 px-4 pt-4 md:px-5">
        <h2 className="text-[16px] font-medium tracking-[-0.01em] text-ink">Today</h2>
        {due.length > 0 && (
          <span className="text-[14px] text-ink-3 tnum">
            {done === due.length ? "All done" : `${due.length - done} to go`}
          </span>
        )}
      </header>

      {due.length === 0 ? (
        <div className="px-4 pb-3 pt-2 md:px-5">
          <button
            onClick={onCreate}
            className="-mx-2 flex items-center gap-2 rounded-md px-2 py-2 text-left text-[14px] text-ink-3 hover:bg-hover hover:text-ink cursor-pointer transition-colors touch:min-h-11"
          >
            <Plus className="size-4 shrink-0" />
            {habits.length
              ? "Nothing is scheduled today — add a habit that runs daily."
              : "Add your first habit."}
          </button>
        </div>
      ) : (
        <div className="pb-1.5 pt-2">
          {grouped
            ? usedSlots.map((slot) => (
              <div key={slot}>
                <p title={SLOT_HINT[slot]} className="px-4 pb-1 pt-3 text-[12px] text-ink-3 md:px-5">
                  {SLOT_LABEL[slot]}
                </p>
                <div className="divide-y divide-line-soft">{due.filter((h) => slotFor(h) === slot).map(row)}</div>
              </div>
            ))
            : <div className="divide-y divide-line-soft">{due.map(row)}</div>}
        </div>
      )}

      {rested.length > 0 && (
        <footer className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t border-line-soft px-4 py-3 text-[13px] text-ink-3 md:px-5">
          <Moon className="size-3.5" aria-hidden />
          Resting today
          {rested.map((habit) => (
            <button
              key={habit.id}
              onClick={() => onSkip(habit.id, date, null)}
              aria-label={`${habit.name} is resting today. Undo.`}
              className="inline-flex h-6 items-center gap-1 rounded-sm bg-hover px-1.5 text-[12px] text-ink-2 hover:bg-active hover:text-ink cursor-pointer transition-colors touch:relative touch-hit [--touch-hit:-10px_-2px]"
            >
              {habit.name}
              <span className="text-ink-3">· Undo</span>
            </button>
          ))}
        </footer>
      )}
    </section>
  );
}

function HabitLine({
  habit, counts, skips, date, weekStart, stacked, onOpenDetail, onSkip,
}: {
  habit: Habit;
  counts: Counts;
  skips: Skips;
  date: string;
  weekStart: number;
  stacked: boolean;
  onOpenDetail: () => void;
  onSkip: (reason: string | null) => void;
}) {
  const { setCount } = useHabitLogging();
  const count = counts.get(date) ?? 0;
  const target = Math.max(1, habit.target_count);
  const complete = count >= target;
  const skipped = skips.has(date);
  // A tick shows the run it just extended; a count shows how far it has got.
  const streak = complete && target === 1 ? currentStreak(habit, counts, skips, date, weekStart) : 0;
  const value = target > 1
    ? `${count}/${target}`
    : complete
      ? streak === 1 ? "1 day" : `${streak} days`
      : "Not yet";

  return (
    <div className="flex min-h-11 items-center gap-1 px-4 md:px-5 md:pr-3">
      {/* Body: one press logs the next unit, and the last press clears the day. */}
      <button
        onClick={() => setCount(habit.id, date, complete ? 0 : count + 1)}
        aria-label={
          complete
            ? `${habit.name}, done. Clear today.`
            : `${habit.name}, ${count} of ${target} today. Log one.`
        }
        className={cn(
          "-ml-2 flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md pl-2 pr-2 text-left cursor-pointer",
          "transition-colors duration-150 hover:bg-hover active:translate-y-px",
        )}
      >
        {/* Today's Habits card's mark: an ink square with a canvas tick when
            done, filling as a count climbs, an empty box while not yet. */}
        <DayMark state={complete ? "done" : count > 0 ? "partial" : "due"} ratio={count / target} size={18} />
        {stacked && <CornerDownRight className="-mx-1 size-3.5 shrink-0 text-ink-4" aria-hidden />}
        <span className={cn("min-w-0 flex-1 truncate text-[14px]", complete ? "text-ink-3" : "text-ink")}>
          {habit.name}
        </span>
        <span className={cn("shrink-0 text-[14px] tnum", complete || count > 0 ? "text-ink" : "text-ink-3")}>
          {value}
        </span>
      </button>

      <Popover
        align="end"
        className="w-[190px]"
        trigger={<IconButton label={`${habit.name} options`}><MoreHorizontal /></IconButton>}
      >
        {(close) => (
          <>
            <MenuItem icon={PanelRight} onClick={() => { onOpenDetail(); close(); }}>Open details</MenuItem>
            {target > 1 && (
              <MenuItem icon={Minus} disabled={count <= 0} onClick={() => { setCount(habit.id, date, count - 1); close(); }}>
                Take one off
              </MenuItem>
            )}
            <MenuItem
              icon={Moon}
              checked={skipped}
              onClick={() => { onSkip(skipped ? null : ""); close(); }}
            >
              {skipped ? "Undo rest day" : "Skip today"}
            </MenuItem>
          </>
        )}
      </Popover>
    </div>
  );
}

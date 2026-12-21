"use client";

import * as React from "react";
import {
  Archive, ArrowDown, ArrowUp, ChevronDown, ChevronUp, CornerDownRight, Link2Off,
  MessageSquarePlus, Moon, MoreHorizontal, Pencil, PanelRight, Trash2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { DRAG_OK } from "@/components/ui/drag";
import { addDays, formatDate, friendlyDate, weekday } from "@/lib/date";
import { habitScheduledOn, nextDueOn } from "@/lib/habits";
import type { Habit, HabitLog } from "@/lib/types";
import { AutoTextarea, Button, FIELD_FOCUS, IconButton, Tooltip } from "@/components/ui/primitives";
import { VisuallyHidden } from "@/components/ui/form";
import { Popover, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/overlays";
import { useStore } from "@/lib/store";
import { Heatmap } from "./heatmap";
import { DayInitial, WEEK_CELL, WeekSquares } from "./day-control";
import { useHabitLogging } from "./habit-logging";
import { SLOT_LABEL, type HabitMeta } from "./habit-meta";
import {
  cadenceLabel, currentStreak, targetLabel, weekDays, weekQuota, weekWindow,
  orderedWeekdays, type Counts, type Skips,
} from "./habit-utils";

const HISTORY_WEEKS = 20;

/**
 * The ledger's columns, shared by the header row and every habit row so they
 * line up without a table. Each row is its own grid; the fixed widths are
 * what keep them in step.
 *
 * Desktop: name over summary | this week | streak. The row's actions are
 * laid over its end on hover or focus rather than holding a column of their
 * own, so the streak, the last number, ends on the card's 20px padding as a
 * ledger's last column should. On a touch screen there is no hover to reveal
 * them, so there they keep a fourth column.
 * Phone, two lines: name … streak, menu / this week, summary.
 */
export const LEDGER_GRID =
  "grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 " +
  "md:grid-cols-[minmax(0,1fr)_auto_auto] md:gap-x-4 md:touch:grid-cols-[minmax(0,1fr)_auto_auto_auto]";
const CELL = {
  name: "col-span-2 col-start-1 row-start-1 md:col-span-1",
  sub: "col-span-3 col-start-2 row-start-2 md:col-span-1 md:col-start-1",
  week: "col-start-1 row-start-2 md:col-start-2 md:row-span-2 md:row-start-1",
  streak: "col-start-3 row-start-1 w-10 text-right md:row-span-2 md:w-14",
  actions:
    "col-start-4 row-start-1 flex justify-end " +
    "md:absolute md:inset-y-0 md:right-0 md:bg-raised " +
    "md:touch:static md:touch:row-span-2 md:touch:w-[88px] md:touch:bg-transparent",
} as const;

/** The ledger's column header: 12px ink-3 over a `line` rule, the week as initials. */
export function LedgerHeader({ weekStart, today }: { weekStart: number; today: string }) {
  const todayWeekday = weekday(today);
  return (
    <div
      aria-hidden
      className={cn(LEDGER_GRID, "h-9 border-b border-line px-4 text-[12px] text-ink-3 md:px-5")}
    >
      {/* One row, so none of the body's row spans: the cells only share its columns. */}
      <span className="max-md:hidden">Habit</span>
      <span className="col-start-1 row-start-1 flex md:col-start-2">
        {orderedWeekdays(weekStart).map((d) => (
          <span key={d} className={cn(WEEK_CELL, "flex justify-center")}>
            <DayInitial weekday={d} today={d === todayWeekday} />
          </span>
        ))}
      </span>
      <span className="col-start-3 row-start-1 w-10 text-right md:w-14">Streak</span>
      <span className="col-start-4 row-start-1 w-7 md:hidden md:touch:block md:touch:w-[88px]" />
    </div>
  );
}

/**
 * One habit, one ledger row: its name and tint dot, what it asks of you, this
 * week as squares you can tick, and the run you are on. The row opens in place
 * to the last twenty weeks and today's note; the best streak, the rates and
 * the full year live in the detail sheet.
 */
export function HabitCard({
  habit, counts, logs, skips, meta, stackedAfter, showSlot, weekStart, today,
  expanded, onExpand, onEdit, onOpenDetail, onArchive, onDelete,
  onSkip, onUnstack, onMove, canMoveUp, canMoveDown, dragHandle,
}: {
  habit: Habit;
  counts: Counts;
  /** This habit's logs only, newest first. */
  logs: HabitLog[];
  skips: Skips;
  meta: HabitMeta;
  stackedAfter: Habit | null;
  /** Name the part of the day in the summary — when the list is not grouped by it. */
  showSlot: boolean;
  weekStart: number;
  today: string;
  expanded: boolean;
  onExpand: (id: string | null) => void;
  onEdit: (habit: Habit) => void;
  onOpenDetail: (id: string) => void;
  onArchive: (habit: Habit) => void;
  onDelete: (habit: Habit) => void;
  onSkip: (date: string, reason: string | null) => void;
  onUnstack: (habit: Habit) => void;
  onMove: (habit: Habit, direction: -1 | 1) => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  dragHandle?: React.ReactNode;
}) {
  const { setCount } = useHabitLogging();
  const panelId = React.useId();

  const skippedToday = skips.has(today);
  const streak = currentStreak(habit, counts, skips, today, weekStart);
  const days = weekDays(habit, counts, skips, today, today, weekStart);

  // A weekly quota already says "3× a week", so it is stated as progress
  // instead of twice — once as the rule and once as the count.
  const quota = habit.cadence === "custom" ? weekQuota(habit, counts, today, weekStart) : null;
  const summary = [
    stackedAfter ? `After ${stackedAfter.name}` : showSlot && meta.slot !== "anytime" ? SLOT_LABEL[meta.slot] : null,
    quota ? `${quota.done} of ${quota.target} this week` : cadenceLabel(habit, weekStart),
    nextDueLabel(habit, today, weekStart),
    targetLabel(habit),
  ].filter(Boolean).join(" · ");

  return (
    <div className="group/habit">
      <div
        className={cn(
          LEDGER_GRID,
          "group/row relative gap-y-0.5 px-4 py-2 transition-colors duration-150 hover:bg-hover md:min-h-14 md:px-5",
        )}
      >
        <div className={cn(CELL.name, "flex min-w-0 items-center gap-2")}>
          {stackedAfter && (
            <CornerDownRight className="size-3.5 shrink-0 text-ink-4" aria-hidden />
          )}
          <button
            {...DRAG_OK}
            onClick={() => onOpenDetail(habit.id)}
            className={cn(
              "min-w-0 text-left text-[14px] font-medium text-ink cursor-pointer",
              "decoration-line-strong underline-offset-[3px] hover:underline",
              // The clipping lives on the span: an overflow-hidden button
              // would clip the ::after that gives it a fingertip's height.
              "touch:relative touch-hit [--touch-hit:-10px_-4px]",
            )}
          >
            <span className="block truncate">{habit.name}</span>
          </button>
          <span
            aria-hidden
            className={cn(`tint-${habit.color}`, "size-2 shrink-0 rounded-full")}
            style={{ background: "var(--tint)" }}
          />
        </div>

        <p className={cn(CELL.sub, "min-w-0 truncate text-[13px] text-ink-3")}>{summary}</p>

        <div className={CELL.week}>
          <WeekSquares
            habit={habit}
            days={days}
            today={today}
            weekStart={weekStart}
            onToggle={(day) => setCount(habit.id, day.date, day.state === "done" ? 0 : Math.max(1, habit.target_count))}
          />
        </div>

        <Tooltip
          content={streak === 1 ? "1 scheduled day in a row" : `${streak} scheduled days in a row`}
          className={cn(CELL.streak, "justify-end")}
        >
          <span className={cn("text-[14px] tnum", streak > 0 ? "text-ink" : "text-ink-3")}>
            {streak}
            <VisuallyHidden>{streak === 1 ? " scheduled day in a row" : " scheduled days in a row"}</VisuallyHidden>
          </span>
        </Tooltip>

        {/* Hover-revealed on a pointer, always there on touch, where there is
            no hover to reveal them with. A phone keeps the menu alone: the
            week opens from it, and the row's body is what a finger drags.
            On a pointer they cover the streak while shown: the outer layer is
            the card's white, the inner one the row's hover grey over it, so
            the overlay reads as part of the row. */}
        <div
          className={cn(
            CELL.actions,
            "transition-opacity duration-150",
            "md:opacity-0 md:focus-within:opacity-100 md:group-hover/habit:opacity-100 touch:opacity-100",
            expanded && "md:opacity-100",
          )}
        >
          <div className="flex items-center gap-0.5 md:h-full md:pr-2 md:group-hover/row:bg-hover md:touch:p-0 md:touch:group-hover/row:bg-transparent">
            <IconButton
              label={expanded ? "Hide history and note" : "Show history and note"}
              aria-expanded={expanded}
              aria-controls={panelId}
              active={expanded}
              onClick={() => onExpand(expanded ? null : habit.id)}
              className="max-md:hidden"
            >
              <ChevronDown className={cn("transition-transform duration-200", expanded && "rotate-180")} />
            </IconButton>
            <Popover
              align="end"
              className="w-[220px]"
              trigger={<IconButton label={`${habit.name} options`}><MoreHorizontal /></IconButton>}
            >
              {(close) => (
                <>
                  <MenuItem icon={PanelRight} onClick={() => { onOpenDetail(habit.id); close(); }}>
                    Open details
                  </MenuItem>
                  <MenuItem
                    icon={expanded ? ChevronUp : ChevronDown}
                    className="md:hidden"
                    onClick={() => { onExpand(expanded ? null : habit.id); close(); }}
                  >
                    {expanded ? "Hide history and note" : "Show history and note"}
                  </MenuItem>
                  <MenuItem icon={Pencil} onClick={() => { onEdit(habit); close(); }}>Edit habit</MenuItem>
                  <MenuItem
                    icon={Moon}
                    checked={skippedToday}
                    onClick={() => { onSkip(today, skippedToday ? null : ""); close(); }}
                  >
                    {skippedToday ? "Undo rest day" : "Skip today"}
                  </MenuItem>

                  <MenuSeparator />
                  <MenuLabel>Order</MenuLabel>
                  <MenuItem icon={ArrowUp} disabled={!canMoveUp} onClick={() => { onMove(habit, -1); close(); }}>
                    Move up
                  </MenuItem>
                  <MenuItem icon={ArrowDown} disabled={!canMoveDown} onClick={() => { onMove(habit, 1); close(); }}>
                    Move down
                  </MenuItem>
                  {stackedAfter && (
                    <MenuItem icon={Link2Off} onClick={() => { onUnstack(habit); close(); }}>
                      Unstack from {stackedAfter.name}
                    </MenuItem>
                  )}

                  <MenuSeparator />
                  <MenuItem icon={Archive} onClick={() => { onArchive(habit); close(); }}>Archive…</MenuItem>
                  <MenuItem icon={Trash2} danger onClick={() => { onDelete(habit); close(); }}>
                    Delete forever
                  </MenuItem>
                </>
              )}
            </Popover>
            <span className="max-md:hidden">{dragHandle}</span>
          </div>
        </div>
      </div>

      <div id={panelId} hidden={!expanded}>
        {expanded && (
          <HistoryPanel
            habit={habit}
            counts={counts}
            logs={logs}
            skips={skips}
            weekStart={weekStart}
            today={today}
            onSkip={onSkip}
            onOpenDetail={onOpenDetail}
          />
        )}
      </div>
    </div>
  );
}

/**
 * The in-place panel: the last twenty weeks, today's note, and the rest-day
 * switch. It sits on the row's own ground rather than in a second card — a
 * card inside a card is banned. The full year is in the sheet.
 */
function HistoryPanel({
  habit, counts, logs, skips, weekStart, today, onSkip, onOpenDetail,
}: {
  habit: Habit;
  counts: Counts;
  logs: HabitLog[];
  skips: Skips;
  weekStart: number;
  today: string;
  onSkip: (date: string, reason: string | null) => void;
  onOpenDetail: (id: string) => void;
}) {
  const toggleHabit = useStore((s) => s.toggleHabit);
  const { setNote } = useHabitLogging();
  const todayLog = logs.find((l) => l.date === today);
  const [note, setNoteDraft] = React.useState(todayLog?.note ?? "");

  const recentNotes = React.useMemo(() => {
    const from = addDays(today, -27);
    return logs.filter((l) => l.note && l.date >= from).slice(0, 4);
  }, [logs, today]);

  return (
    <div
      className="flex flex-wrap items-start gap-x-10 gap-y-5 px-4 pb-5 pt-2 md:px-5"
      style={{ animation: "hm-slide-up 200ms var(--ease-out-apple) both" }}
    >
      <div className="min-w-0 max-md:w-full">
        <p className="mb-2 text-[12px] text-ink-3">Last {HISTORY_WEEKS} weeks</p>
        {/* Twenty weeks fit a phone, just; if they ever don't, they scroll
            here rather than widening the page. */}
        <div className="overflow-x-auto overscroll-x-contain pb-1">
          <Heatmap
            habit={habit}
            counts={counts}
            skips={skips}
            startWeek={weekWindow(today, HISTORY_WEEKS, weekStart)}
            weeks={HISTORY_WEEKS}
            weekStart={weekStart}
            cellSize={10}
            gap={3}
            onToggle={(date) => toggleHabit(habit.id, date)}
          />
        </div>
      </div>

      <div className="min-w-[240px] flex-1 max-md:min-w-0 max-md:basis-full">
        <div className="mb-2 flex items-center gap-2">
          <p className="text-[12px] text-ink-3">Note for {formatDate(today, { weekday: false })}</p>
          <div className="flex-1" />
          <Button
            size="xs"
            variant={skips.has(today) ? "subtle" : "ghost"}
            onClick={() => onSkip(today, skips.has(today) ? null : "")}
          >
            <Moon className="size-3" />
            {skips.has(today) ? "Rested" : "Rest day"}
          </Button>
        </div>

        <AutoTextarea
          value={note}
          onChange={setNoteDraft}
          aria-label={`Note for ${habit.name} today`}
          onBlur={() => {
            const next = note.trim();
            if (next !== (todayLog?.note ?? "")) setNote(habit.id, today, next || null);
          }}
          placeholder="What made it easy or hard today?"
          className={cn(
            "rounded-md border border-line-strong bg-raised px-3 py-2 text-[14px] text-ink placeholder:text-ink-4",
            FIELD_FOCUS,
          )}
        />

        {recentNotes.length > 0 && (
          <ul className="mt-2.5 space-y-1">
            {recentNotes.map((log) => (
              <li key={log.id} className="flex gap-3 text-[13px] leading-snug">
                <span className="w-[52px] shrink-0 text-ink-3 tnum">{formatDate(log.date, { weekday: false })}</span>
                <span className="min-w-0 flex-1 truncate text-ink-2">{log.note}</span>
              </li>
            ))}
          </ul>
        )}
        <button
          onClick={() => onOpenDetail(habit.id)}
          className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink cursor-pointer transition-colors touch:relative touch-hit [--touch-hit:-12px_-6px]"
        >
          <MessageSquarePlus className="size-3.5" />
          All notes and history
        </button>
      </div>
    </div>
  );
}

/**
 * "Next Sun, 27 Dec" for a weekly or monthly habit on a day it is not due, so
 * a once-a-week habit says when it comes round instead of looking idle.
 */
function nextDueLabel(habit: Habit, today: string, weekStart: number): string | null {
  if (habit.archived || (habit.cadence !== "weekly" && habit.cadence !== "monthly")) return null;
  if (habitScheduledOn(habit, today, undefined, weekStart)) return null;
  const next = nextDueOn(habit, addDays(today, 1), weekStart);
  if (!next) return null;
  const when = friendlyDate(next);
  return `Next ${when === "Tomorrow" ? "tomorrow" : when}`;
}

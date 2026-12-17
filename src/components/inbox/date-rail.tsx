"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate, todayISO } from "@/lib/date";
import { Kbd } from "@/components/ui/primitives";
import { useTriage } from "./triage-context";
import { useTriageActions } from "./actions";
import { DateDropZone } from "./triage-dnd";
import { RailCalendar } from "./rail-calendar";
import { schedulePresets } from "./quick-schedule";
import { targetLabel } from "./triage-keys";
import { Fold, useFold } from "@/components/ui/fold";

/**
 * The date rail. Drop a row on a door and it goes through it; click the same
 * door and whatever the keyboard is pointing at goes through instead. Both
 * paths run the same action, so both undo the same way.
 *
 * It used to be three bordered cards — targets, a month, and a permanent
 * keyboard cheatsheet. Now it is one card: the five doors as its rows, the
 * month folded behind a last row that says what it is, and the cheatsheet
 * moved to the keyboard button in the header where a reference belongs.
 */
export function DateRail() {
  const tasks = useStore((s) => s.tasks);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const toast = useStore((s) => s.toast);
  const { targetIds, count, dragIds } = useTriage();
  const actions = useTriageActions();

  const today = todayISO();
  const presets = React.useMemo(() => schedulePresets(weekStart, today), [weekStart, today]);

  // Open, top-level tasks per day — the same number the calendar dots use.
  const counts = React.useMemo(() => {
    const map = new Map<string, number>();
    tasks.forEach((t) => {
      if (!t.date || t.parent_id || t.status === "done" || t.status === "dropped") return;
      map.set(t.date, (map.get(t.date) ?? 0) + 1);
    });
    return map;
  }, [tasks]);

  const inboxCount = React.useMemo(
    () => tasks.filter((t) => !t.date && !t.parent_id && t.status !== "done").length,
    [tasks],
  );

  const dragging = dragIds.length > 0;
  const calendar = useFold("humoyun.inbox.railCalendarOpen");
  const armed = targetIds.length > 0;
  const label = targetLabel(tasks, targetIds, count);

  function send(iso: string | null) {
    if (!armed) {
      // A finger has no J key and no cursor row; select mode is its way in.
      const touch = window.matchMedia?.("(pointer: coarse)").matches;
      toast({
        title: "Pick a task first",
        description: touch
          ? "Tap the select button at the top, then tap the tasks to send."
          : "Click a row, or press J to step into the list.",
      });
      return;
    }
    actions.moveToDate(targetIds, iso);
  }

  return (
    <section
      aria-labelledby="send-to-title"
      className="rounded-lg border border-line bg-raised [--row-px:16px] md:[--row-px:20px]"
    >
      <header className="flex min-w-0 items-baseline gap-2 px-[var(--row-px)] pb-2 pt-4">
        <h2 id="send-to-title" className="shrink-0 text-[16px] font-medium tracking-[-0.01em] text-ink">
          {dragging ? "Drop to schedule" : "Send to"}
        </h2>
        <p className="min-w-0 truncate text-[14px] text-ink-3">
          {dragging
            ? `Moving ${dragIds.length} ${dragIds.length === 1 ? "task" : "tasks"}`
            : label}
        </p>
      </header>

      {/* Five doors as ledger rows: the day, its date, how many are already
          on it, and its key. A door under a dragged task fills with ink —
          the one unmistakable "here" a drop needs, and still not the accent. */}
      <div className="divide-y divide-line-soft">
        {presets.map((p) => {
          const n = p.iso ? counts.get(p.iso) ?? 0 : inboxCount;
          return (
            <DateDropZone key={p.key} iso={p.iso} slot={p.key}>
              {({ isOver, active }) => (
                <button
                  type="button"
                  onClick={() => send(p.iso)}
                  title={
                    armed
                      ? `Move ${label} to ${p.label}`
                      : "Pick a task first — click a row or press J"
                  }
                  className={cn(
                    "flex h-11 w-full items-center gap-3 px-[var(--row-px)] text-left text-[14px] cursor-pointer",
                    "transition-[background-color,color] duration-150 ease-[var(--ease-out-apple)]",
                    isOver
                      ? "bg-ink text-canvas"
                      : active
                        ? "bg-hover text-ink"
                        : armed
                          ? "text-ink hover:bg-hover"
                          : "text-ink-2 hover:bg-hover hover:text-ink",
                  )}
                >
                  <p.icon className={cn("size-4 shrink-0", isOver ? "" : "text-ink-3")} />
                  <span className="min-w-0 flex-1 truncate">{p.label}</span>
                  <span className={cn("shrink-0 text-[13px] tnum", isOver ? "" : "text-ink-3")}>
                    {p.iso ? formatDate(p.iso, { weekday: false }) : "Inbox"}
                  </span>
                  <span
                    className={cn("w-5 shrink-0 text-right text-[13px] tnum", isOver ? "" : "text-ink-3")}
                    title={n > 0 ? `${n} open` : undefined}
                  >
                    {n > 0 ? n : ""}
                  </span>
                  {/* A fixed column, so "T" and "⇧W" line up down the doors
                      and never crowd the count beside them. */}
                  <span className="w-6 shrink-0 text-right touch:hidden">
                    <Kbd className={isOver ? "text-canvas" : undefined}>{p.hint}</Kbd>
                  </span>
                </button>
              )}
            </DateDropZone>
          );
        })}
      </div>

      {/* A drag needs every drop target on screen, so it opens the month itself. */}
      <Fold
        // Held open while dragging; what the reader chose is still what is remembered.
        open={calendar.open || dragging}
        onOpenChange={calendar.setOpen}
        label="Any day"
        summary="pick from the month"
        inset
        className="border-t border-line-soft"
        bodyClassName="pb-4 pt-1"
      >
        <RailCalendar
          value={today}
          weekStart={weekStart}
          counts={counts}
          onPick={(iso) => send(iso)}
        />
      </Fold>
    </section>
  );
}

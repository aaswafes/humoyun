"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  BookOpen, Check, ChevronRight, ChevronsRight, Clock, X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import {
  addDays, dayName, dayNumber, formatDuration, formatRange, formatTime,
  monthName, nowMinutes, toISO, todayISO, yearOf,
} from "@/lib/date";
import { useNow } from "@/hooks/use-hotkeys";
import { completionOn, tasksOn, useStore } from "@/lib/store";
import { buildLogIndex, habitScheduledOn, habitStreakOn, isHabitComplete } from "@/lib/habits";
import { prayerTimesFor } from "@/lib/prayer";
import { PRAYER_LABELS, PRAYER_NAMES, type Task } from "@/lib/types";
import { IconButton, Progress } from "@/components/ui/primitives";
import { GroupLabel } from "@/components/ui/card";
import { useMounted } from "@/components/ui/overlays";
import { MiniEmpty } from "@/components/ui/form";
import { TaskList } from "@/components/tasks/task-list";
import { PRAYER_STATE, StateMark } from "@/components/salah/prayer-state";
import { beforeItsTime } from "@/components/salah/before-its-time";
import { anchorIsha } from "@/components/salah/windows";
import { Fold, ON_OFF, useFold } from "@/components/ui/fold";
import { isTimed, spanOf } from "./calendar-utils";

const WIDTH = 344;

const FOCUSABLE = [
  "a[href]", "button:not([disabled])", "input:not([disabled])",
  "textarea:not([disabled])", "select:not([disabled])", '[tabindex]:not([tabindex="-1"])',
].join(",");

// ---------------------------------------------------------
// Mini timeline — where the day's timed work actually sits
// ---------------------------------------------------------
function MiniTimeline({
  date, tasks, hour12,
}: {
  date: string;
  tasks: Task[];
  hour12: boolean;
}) {
  const profile = useStore((s) => s.profile);
  const now = nowMinutes();
  const isToday = date === todayISO();

  const prayerTimes = React.useMemo(() => {
    if (!profile) return null;
    return prayerTimesFor(date, {
      latitude: profile.latitude,
      longitude: profile.longitude,
      method: profile.calc_method,
      madhab: profile.madhab,
    });
  }, [date, profile]);

  const spans = React.useMemo(
    () => tasks.map((task) => ({ task, ...spanOf(task) })).sort((a, b) => a.start - b.start),
    [tasks],
  );

  // The window always shows the working day, and stretches to hold anything
  // scheduled outside it rather than clipping the block off the edge.
  const earliest = spans.length ? Math.min(...spans.map((s) => s.start)) : 480;
  const latest = spans.length ? Math.max(...spans.map((s) => s.end)) : 1260;
  const from = Math.max(0, Math.min(360, Math.floor(earliest / 60) * 60));
  const to = Math.min(1440, Math.max(1320, Math.ceil(latest / 60) * 60));
  const width = Math.max(60, to - from);
  const pct = (min: number) => ((Math.max(from, Math.min(to, min)) - from) / width) * 100;

  const ticks = React.useMemo(() => {
    const out: number[] = [];
    for (let m = Math.ceil(from / 180) * 180; m < to; m += 180) out.push(m);
    return out;
  }, [from, to]);

  const summary = spans.length
    ? `Timeline from ${formatTime(from, hour12)} to ${formatTime(to, hour12)}. ${spans
      .map((s) => `${s.task.title || "Untitled"} ${formatRange(s.start, s.end, hour12)}`)
      .join(". ")}.`
    : `No timed work between ${formatTime(from, hour12)} and ${formatTime(to, hour12)}.`;

  return (
    <div className="mt-1.5">
      <div
        role="img"
        aria-label={summary}
        className="relative h-8 overflow-hidden rounded-md border border-line-soft bg-canvas"
      >
        {ticks.map((m) => (
          <span
            key={m}
            aria-hidden
            className="absolute inset-y-0 w-px bg-line-soft"
            style={{ left: `${pct(m)}%` }}
          />
        ))}

        {prayerTimes && PRAYER_NAMES.map((name) => (
          <span
            key={name}
            aria-hidden
            title={`${PRAYER_LABELS[name]} ${formatTime(prayerTimes[name], hour12)}`}
            // Grey ticks: a prayer time is a time, not a category, and the
            // colours on this strip belong to the tasks.
            className="absolute bottom-0 h-1.5 w-px bg-ink-3"
            style={{ left: `${pct(prayerTimes[name])}%` }}
          />
        ))}

        {spans.map(({ task, start, end }) => (
          <span
            key={task.id}
            aria-hidden
            title={`${task.title || "Untitled"} · ${formatRange(start, end, hour12)}`}
            className={cn(
              `tint-${task.color ?? "slate"}`,
              "absolute top-1.5 h-4 rounded-[3px]",
            )}
            style={{
              left: `${pct(start)}%`,
              width: `${Math.max(1.2, pct(end) - pct(start))}%`,
              background: "var(--tint)",
              opacity: task.status === "done" ? 0.35 : 0.85,
            }}
          />
        ))}

        {isToday && now >= from && now <= to && (
          <span
            aria-hidden
            className="absolute inset-y-0 w-[1.5px] bg-accent"
            style={{ left: `${pct(now)}%` }}
          />
        )}
      </div>

      <div className="mt-1 flex items-baseline justify-between font-mono text-[11px] text-ink-3 tnum">
        <span>{formatTime(from, hour12)}</span>
        <span>{formatTime(Math.round((from + to) / 2), hour12)}</span>
        <span>{formatTime(to === 1440 ? 1439 : to, hour12)}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------
// Salah row
// ---------------------------------------------------------
function SalahRow({ date, hour12 }: { date: string; hour12: boolean }) {
  const profile = useStore((s) => s.profile);
  const prayers = useStore((s) => s.prayers);
  const cyclePrayer = useStore((s) => s.cyclePrayer);
  const setPrayer = useStore((s) => s.setPrayer);

  // A slow clock of its own, so a prayer whose time comes while the day is
  // open turns markable without the day having to be opened again.
  const now = useNow(30_000);
  const clock = new Date(now);
  const today = toISO(clock);
  const nowMin = clock.getHours() * 60 + clock.getMinutes();

  const times = React.useMemo(() => {
    if (!profile) return null;
    // An Isha after midnight stays on this day (`anchorIsha`): its time
    // comes in the next day's small hours, never on this day's clock.
    return anchorIsha(prayerTimesFor(date, {
      latitude: profile.latitude,
      longitude: profile.longitude,
      method: profile.calc_method,
      madhab: profile.madhab,
    }));
  }, [date, profile]);

  if (!times) return null;

  return (
    <div className="mt-1.5 grid grid-cols-5 gap-1">
      {PRAYER_NAMES.map((name) => {
        const status = prayers.find((p) => p.date === date && p.name === name)?.status ?? "none";
        const state = PRAYER_STATE[status];
        const named = `${PRAYER_LABELS[name]} at ${formatTime(times[name], hour12)}`;
        // Salah's rule, here too: a prayer whose time has not come, later
        // today or on a later day, cannot be logged, and one logged early
        // can only be cleared.
        const early = beforeItsTime({ date, today, nowMin, at: times[name], status, name: named });
        const locked = !!early && !early.clears;

        // Nothing to press until its time comes, so nothing that looks
        // pressable; still the same button, disabled, so clearing an early
        // mark from the keyboard leaves focus on it (see `beforeItsTime`).
        return (
          <button
            key={name}
            type="button"
            onClick={locked ? undefined : () => (early ? setPrayer(date, name, "none") : cyclePrayer(date, name))}
            aria-label={early?.label ?? `${named} — ${state.label}. Activate to change.`}
            aria-disabled={locked || undefined}
            tabIndex={locked ? -1 : undefined}
            title={locked ? undefined : `${PRAYER_LABELS[name]} — ${early ? "marked before its time" : state.meaning}`}
            className={cn(
              "flex flex-col items-center gap-1 rounded-md py-1.5",
              !locked &&
                "cursor-pointer transition-[background-color,transform] duration-150 hover:bg-hover active:translate-y-px",
            )}
          >
            <StateMark status={status} />
            <span className="text-[11px] font-medium text-ink-2">{PRAYER_LABELS[name]}</span>
            <span className={cn("font-mono text-[11px] tnum", state.text)}>
              {formatTime(times[name], hour12)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------
// Habits due on this day
// ---------------------------------------------------------
/** The habits this day expects, and the log index they are counted against. */
function useHabitsDue(date: string) {
  const habits = useStore((s) => s.habits);
  const habitLogs = useStore((s) => s.habitLogs);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);

  const index = React.useMemo(() => buildLogIndex(habitLogs), [habitLogs]);
  const due = React.useMemo(
    () => habits
      .filter((h) => !h.archived && habitScheduledOn(h, date, index.get(h.id), weekStart))
      .sort((a, b) => a.order_index - b.order_index),
    [habits, date, index, weekStart],
  );

  return { due, index, weekStart };
}

function HabitsDue({
  date, due, index, weekStart,
}: {
  date: string;
  due: ReturnType<typeof useHabitsDue>["due"];
  index: ReturnType<typeof useHabitsDue>["index"];
  weekStart: number;
}) {
  const toggleHabit = useStore((s) => s.toggleHabit);

  if (!due.length) return null;

  return (
    <section className="mt-4">
      <GroupLabel
        className="mb-1"
        count={`${due.filter((h) => isHabitComplete(h, index.get(h.id)?.get(date))).length}/${due.length}`}
      >
        Habits due
      </GroupLabel>

      {due.map((habit) => {
        const counts = index.get(habit.id);
        const count = counts?.get(date) ?? 0;
        const complete = isHabitComplete(habit, count);
        const streak = counts ? habitStreakOn(habit, counts, date, weekStart) : 0;
        return (
          <button
            key={habit.id}
            type="button"
            onClick={() => toggleHabit(habit.id, date)}
            aria-label={
              `${habit.name} — ${complete ? "done" : `${count} of ${Math.max(1, habit.target_count)}`}` +
              `${streak ? `, ${streak} day streak` : ""}. Activate to log.`
            }
            className={cn(
              "flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-1 text-left touch:h-11",
              "transition-colors duration-150 hover:bg-hover",
            )}
          >
            {/* The kit's checkbox, drawn: done is an ink square in B, never the
                habit's colour. The habit keeps its colour as a dot. */}
            <span
              aria-hidden
              className={cn(
                "grid size-4 shrink-0 place-items-center rounded-sm",
                complete ? "bg-ink text-canvas" : "border-[1.5px] border-ink-3",
              )}
            >
              {complete && <Check className="size-3 stroke-[3]" />}
            </span>

            <span
              className={cn(
                "min-w-0 flex-1 truncate text-[14px]",
                complete ? "text-ink-3" : "text-ink",
              )}
            >
              {habit.name}
            </span>
            <span
              aria-hidden
              className={cn(`tint-${habit.color}`, "size-2 shrink-0 rounded-full")}
              style={{ background: "var(--tint)" }}
            />

            {habit.target_count > 1 && (
              <span className="shrink-0 text-[13px] text-ink-3 tnum">
                {count}/{habit.target_count}
              </span>
            )}
            {streak > 0 && (
              <span className="shrink-0 text-[13px] text-ink-3 tnum">{streak}d</span>
            )}
          </button>
        );
      })}
    </section>
  );
}

// ---------------------------------------------------------
// Reading blocks — the book behind the chip, not another copy of the task
// ---------------------------------------------------------
function ReadingBlocks({ tasks }: { tasks: Task[] }) {
  const books = useStore((s) => s.books);

  const blocks = React.useMemo(() => {
    const map = new Map<string, { from: number; to: number; done: boolean }>();
    for (const task of tasks) {
      if (!task.book_id) continue;
      const prev = map.get(task.book_id);
      const from = task.page_from ?? prev?.from ?? 0;
      const to = task.page_to ?? prev?.to ?? 0;
      map.set(task.book_id, {
        from: prev ? Math.min(prev.from, from) : from,
        to: prev ? Math.max(prev.to, to) : to,
        done: (prev?.done ?? true) && task.status === "done",
      });
    }
    return [...map.entries()].flatMap(([id, span]) => {
      const book = books.find((b) => b.id === id);
      return book ? [{ book, span }] : [];
    });
  }, [tasks, books]);

  if (!blocks.length) return null;

  return (
    <section className="mt-4">
      <GroupLabel className="mb-1">Reading</GroupLabel>
      {blocks.map(({ book, span }) => (
        <div key={book.id} className={`tint-${book.color} px-1 py-1`}>
          <div className="flex items-baseline gap-2">
            <BookOpen className="size-3 shrink-0 translate-y-[1px] text-[var(--tint-ink)]" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{book.title}</span>
            {/* Read is a tick, not a green: done is ink in B. */}
            {span.done && <Check className="size-3 shrink-0 translate-y-[1px] text-ink-3" aria-label="Read" />}
            <span className="shrink-0 text-[13px] text-ink-3 tnum">
              p.{span.from}–{span.to}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <Progress value={book.current_page} max={Math.max(1, book.total_pages)} tint={book.color} height={3} />
            <span className="shrink-0 text-[12px] text-ink-3 tnum">
              {Math.round((book.current_page / Math.max(1, book.total_pages)) * 100)}%
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}

// =========================================================
// DayDetail — the day's list and its extras
//
// The floating peek wears it on a laptop; the phone's month view, which has no
// room to float anything, shows it inline under the grid. One body, so the two
// can never disagree about what a day holds.
// =========================================================
export function DayDetail({ date }: { date: string }) {
  const tasks = useStore((s) => s.tasks);
  const hour12 = useStore((s) => s.hour12);

  const dayTasks = React.useMemo(() => tasksOn(tasks, date), [tasks, date]);
  const timed = React.useMemo(() => dayTasks.filter(isTimed), [dayTasks]);
  const { done, total } = React.useMemo(() => completionOn(tasks, date), [tasks, date]);
  const planned = React.useMemo(
    () => timed.reduce((sum, t) => { const s = spanOf(t); return sum + (s.end - s.start); }, 0),
    [timed],
  );

  // The peek used to repeat most of the Day view. What is left open is the
  // day's list; the timeline, salah, habits and reading sit one line below it.
  const { open: moreOpen, setOpen: setMoreOpen } = useFold("humoyun.calendar.peekMoreOpen", false, ON_OFF);
  const { due: habitsDue, index: habitIndex, weekStart } = useHabitsDue(date);
  const prayers = useStore((s) => s.prayers);
  const prayedCount = React.useMemo(
    () => prayers.filter((p) => p.date === date && p.status !== "none").length,
    [prayers, date],
  );
  const readingCount = React.useMemo(
    () => new Set(dayTasks.filter((t) => t.book_id).map((t) => t.book_id)).size,
    [dayTasks],
  );
  const moreSummary = [
    "Timeline",
    `salah ${prayedCount}/5`,
    habitsDue.length ? `${habitsDue.length} ${habitsDue.length === 1 ? "habit" : "habits"}` : null,
    readingCount ? `${readingCount} reading` : null,
  ].filter(Boolean).join(" · ");

  // Whatever holds this sets `--row-px` (the task rows' inset), and the parts
  // that are not rows line up on the same edge, so the list can run edge to
  // edge inside a card while its text sits on the card's title.
  const inset = "px-[var(--row-px,6px)]";

  return (
    <>
      <div className={cn("flex items-center gap-2", inset)}>
        <Progress value={done} max={Math.max(1, total)} height={3} className="flex-1" />
        <span className="shrink-0 text-[13px] text-ink-3 tnum">
          {done}/{total}
        </span>
        {planned > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 text-[13px] text-ink-3 tnum">
            <Clock className="size-3" aria-hidden />
            {formatDuration(planned)}
          </span>
        )}
      </div>

      {/* Timed and untimed used to be two labelled lists; they are one
          list that already prints the times, so the labels went. */}
      <div className="mt-2.5">
        <TaskList
          tasks={dayTasks}
          sortable={false}
          composer
          composerDate={date}
          emptyDescription="Nothing on this day yet."
        />
      </div>

      {!dayTasks.length && (
        <MiniEmpty className={cn("mt-1", inset)}>
          Type above to add the first thing.
        </MiniEmpty>
      )}

      <Fold
        className={cn("mt-2 border-t border-line-soft pt-1", inset)}
        keepMounted
        label="More"
        summary={moreSummary}
        open={moreOpen}
        onOpenChange={setMoreOpen}
      >
        <MiniTimeline date={date} tasks={timed} hour12={hour12} />

        {/* Salah, habits and reading each label the rows under them, so
            each is the kit's group label. */}
        <section className="mt-4">
          <GroupLabel>Salah</GroupLabel>
          <SalahRow date={date} hour12={hour12} />
        </section>

        <HabitsDue date={date} due={habitsDue} index={habitIndex} weekStart={weekStart} />
        <ReadingBlocks tasks={dayTasks} />
      </Fold>
    </>
  );
}

/** What is still open on a day, and the one verb that moves all of it on. */
export function usePushUnfinished(date: string) {
  const tasks = useStore((s) => s.tasks);
  const patch = useStore((s) => s.patch);
  const toast = useStore((s) => s.toast);

  const unfinished = React.useMemo(
    () => tasksOn(tasks, date).filter((t) => t.status !== "done" && t.status !== "dropped"),
    [tasks, date],
  );

  const push = React.useCallback(() => {
    const moving = unfinished.map((t) => ({ id: t.id, date: t.date as string }));
    if (!moving.length) return;
    moving.forEach(({ id }) => patch("tasks", id, { date: addDays(date, 1) }));
    toast({
      title: `${moving.length} moved to tomorrow`,
      description: `From ${dayName(date)} ${dayNumber(date)}.`,
      tone: "success",
      action: {
        label: "Undo",
        run: () => {
          const store = useStore.getState();
          moving.forEach((m) => store.patch("tasks", m.id, { date: m.date }));
        },
      },
    });
  }, [unfinished, date, patch, toast]);

  return { unfinished, push };
}

// =========================================================
// DayPeek
//
// A modal panel, not a floating div with a dialog role. It takes focus when it
// opens, keeps Tab inside itself, and hands focus back to the day cell it came
// from — the click-catcher behind it is what makes `aria-modal` true rather
// than a claim.
// =========================================================
export function DayPeek({ date, onClose }: { date: string; onClose: () => void }) {
  const setCalendarView = useStore((s) => s.setCalendarView);
  const setSelectedDate = useStore((s) => s.setSelectedDate);

  const mounted = useMounted();
  const panelRef = React.useRef<HTMLDivElement>(null);
  const restoreRef = React.useRef<HTMLElement | null>(null);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);

  const { unfinished, push: pushUnfinished } = usePushUnfinished(date);
  const isToday = date === todayISO();

  // ---- placement ----
  const place = React.useCallback(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const p = panel.getBoundingClientRect();
    const anchor = document
      .querySelector<HTMLElement>(`[data-day-cell="${date}"]`)
      ?.getBoundingClientRect();
    // The visual viewport, not the window: on a phone the keyboard covers the
    // bottom of the layout viewport without shrinking it, and a panel placed
    // against window.innerHeight would sit underneath it. On a desktop the two
    // are the same rectangle.
    const vv = window.visualViewport;
    const vx = vv?.offsetLeft ?? 0;
    const vy = vv?.offsetTop ?? 0;
    const vw = vv?.width ?? window.innerWidth;
    const vh = vv?.height ?? window.innerHeight;

    let left = anchor ? anchor.left + anchor.width / 2 - p.width / 2 : vx + vw - p.width - 24;
    let top = anchor ? anchor.bottom + 8 : vy + 96;
    if (anchor && top + p.height > vy + vh - 12) top = anchor.top - p.height - 8;
    left = Math.max(vx + 12, Math.min(left, vx + vw - p.width - 12));
    top = Math.max(vy + 12, Math.min(top, vy + vh - p.height - 12));
    setPos({ top, left });
  }, [date]);

  React.useLayoutEffect(() => {
    place();
    const onScroll = () => place();
    const vv = window.visualViewport;
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    vv?.addEventListener("resize", onScroll);
    vv?.addEventListener("scroll", onScroll);
    // The panel grows and shrinks as tasks are added, checked or expanded.
    const panel = panelRef.current;
    const observer = panel ? new ResizeObserver(() => place()) : null;
    if (panel && observer) observer.observe(panel);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      vv?.removeEventListener("resize", onScroll);
      vv?.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, [place]);

  // ---- focus: take it on open, give it back on close ----
  React.useEffect(() => {
    restoreRef.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => {
      const previous = restoreRef.current;
      const cell = document.querySelector<HTMLElement>(
        `[data-day-cell="${date}"] [data-day-cell-button]`,
      );
      const target = previous?.isConnected ? previous : cell;
      target?.focus();
    };
  }, [date]);

  function onPanelKeyDown(e: React.KeyboardEvent) {
    const panel = panelRef.current;
    // Menus opened from inside the panel portal out of it but still bubble
    // through this React tree — their keys are theirs, not ours.
    if (!panel || !panel.contains(e.target as Node)) return;

    if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
    if (e.key !== "Tab") return;

    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((el) => el.getClientRects().length > 0);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (e.shiftKey && (active === first || active === panel)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  // ---- actions ----
  function openDayView() {
    setSelectedDate(date);
    setCalendarView("day");
    onClose();
  }

  if (!mounted) return null;

  return createPortal(
    <>
      {/* Light dismiss, and the thing that makes the panel genuinely modal. */}
      <div
        aria-hidden
        onPointerDown={onClose}
        className="fixed inset-0 z-[68]"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${dayName(date)} ${dayNumber(date)} ${monthName(date)} ${yearOf(date)} — day detail`}
        tabIndex={-1}
        onKeyDown={onPanelKeyDown}
        style={{
          width: WIDTH,
          top: pos?.top ?? -9999,
          left: pos?.left ?? -9999,
          visibility: pos ? "visible" : "hidden",
        }}
        className={cn(
          // dvh, not vh: Safari's vh is the viewport with its toolbars hidden,
          // taller than what is on screen while they show. A desktop window has
          // no such toolbars, so there the two are the same length.
          "fixed z-[70] flex max-h-[78dvh] flex-col rounded-xl border border-line bg-raised shadow-lg anim-pop",
          "max-w-[calc((100vw-24px)/var(--ui-scale,1))]",
          "max-md:max-h-[calc(var(--vvh-app)-24px)]",
        )}
      >
        {/* ---- header ---- */}
        <header className="flex items-start gap-2 border-b border-line-soft px-4 py-3">
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "text-[13px] font-medium",
                isToday ? "text-accent" : "text-ink-3",
              )}
            >
              {dayName(date)}{isToday && " · Today"}
            </p>
            <div className="flex items-baseline gap-1.5">
              <span className="display-serif text-[22px] leading-none text-ink tnum">
                {dayNumber(date)}
              </span>
              <span className="truncate text-[14px] text-ink-2">
                {monthName(date)} <span className="text-ink-3 tnum">{yearOf(date)}</span>
              </span>
            </div>
          </div>

          <IconButton label="Close day detail" onClick={onClose}>
            <X />
          </IconButton>
        </header>

        {/* ---- body ---- */}
        {/* No side padding: the rows run edge to edge and every other part of
            the detail insets itself by --row-px to line up with them. */}
        <div className="min-h-0 flex-1 overflow-y-auto py-3 [--row-px:16px] touch:overscroll-contain">
          <DayDetail date={date} />
        </div>

        {/* ---- quick actions ---- */}
        <footer className="flex items-center gap-1 border-t border-line-soft px-2.5 py-2">
          {unfinished.length > 0 && (
            <button
              type="button"
              onClick={pushUnfinished}
              title={`Move every unfinished task to ${dayName(addDays(date, 1))}`}
              className={cn(
                "relative flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[14px] font-medium text-ink-2",
                "transition-[background-color,color,transform] duration-150 hover:bg-hover hover:text-ink active:translate-y-px",
                "touch-hit [--touch-hit:-8px_-2px]",
              )}
            >
              <ChevronsRight className="size-3.5" aria-hidden />
              Push <span className="tnum">{unfinished.length}</span>
            </button>
          )}

          <button
            type="button"
            onClick={openDayView}
            // B's end link: ink words and a chevron. The accent is spent on
            // today's name above, not on a way out of the panel.
            className={cn(
              "relative ml-auto flex h-8 cursor-pointer items-center gap-0.5 rounded-md px-2 text-[14px] font-medium",
              "text-ink transition-[background-color,transform] duration-150 hover:bg-hover active:translate-y-px",
              "touch-hit [--touch-hit:-8px_-2px]",
            )}
          >
            Open full day
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        </footer>
      </div>
    </>,
    document.body,
  );
}

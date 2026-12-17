"use client";

import * as React from "react";
import {
  DndContext, DragOverlay, pointerWithin,
  closestCenter, rectIntersection, type CollisionDetection,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import {
  ChevronLeft, ChevronRight, Hash, PanelRight, Plus, Rows2, Rows3, Rows4, SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/cn";
import {
  addDays, addMonths, dayName, dayNumber, endOfMonth, endOfWeek, formatDate, friendlyDate,
  monthName, startOfMonth, startOfWeek, todayISO, yearOf,
} from "@/lib/date";
import { useStore } from "@/lib/store";
import { useHotkeys } from "@/hooks/use-hotkeys";
import type { CalendarView } from "@/lib/store";
import { Button, IconButton, Segmented } from "@/components/ui/primitives";
import { MenuItem, MenuLabel, MenuSeparator, Popover } from "@/components/ui/overlays";
import { useAppSensors } from "@/components/ui/drag";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { DndBoundary } from "@/components/tasks/task-list";
import { openQuickAdd } from "@/components/shell/quick-add";
import { MonthView } from "@/components/calendar/month-view";
import { WeekView } from "@/components/calendar/week-view";
import { DayView } from "@/components/calendar/day-view";
import { AgendaView } from "@/components/calendar/agenda-view";
import { YearView } from "@/components/calendar/year-view";
import { DayPeek } from "@/components/calendar/day-peek";
import { RailSheet, RightRail } from "@/components/calendar/right-rail";
import { PageTour } from "@/components/tour/tour";
import { CALENDAR_TOUR } from "@/components/tour/tours/calendar";
import { ChipBody, DENSITIES, type ChipDensity } from "@/components/calendar/task-chip";
import { useStoredChoice } from "@/lib/use-stored";
import { ON_OFF, useFold } from "@/components/ui/fold";
import {
  bookPreview, mediaPreview, readDropDate, readPayload,
  scheduleBookOnDay, scheduleMediaOnDay,
  type DragPayload, type DropPreview,
} from "@/components/calendar/calendar-utils";

/**
 * Year is a calendar-page concept, not a store one: `store.calendarView` is
 * persisted and typed without it, so it lives in local state and any write to
 * the store view (command palette, day peek, another surface) drops us out of
 * it cleanly instead of leaving an invalid value behind.
 */
type PageView = CalendarView | "year";

const VIEW_OPTIONS: { value: PageView; label: string; title: string }[] = [
  { value: "day", label: "Day", title: "Day view — 1" },
  { value: "week", label: "Week", title: "Week view — 2" },
  { value: "month", label: "Month", title: "Month view — 3" },
  { value: "agenda", label: "Agenda", title: "Agenda — 4" },
  { value: "year", label: "Year", title: "Year view — 5" },
];

const STEP_UNIT: Record<PageView, string> = {
  day: "day", week: "week", month: "month", agenda: "week", year: "year",
};

const DENSITY_ROWS: { value: ChipDensity; label: string; hint: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: "compact", label: "Compact", hint: "3 a day", icon: Rows4 },
  { value: "comfortable", label: "Comfortable", hint: "5 a day", icon: Rows3 },
  { value: "spacious", label: "Spacious", hint: "7 a day", icon: Rows2 },
];

const DENSITY_KEY = "humoyun.calendar.monthDensity";
const WEEKNUM_KEY = "humoyun.calendar.weekNumbers";
const RAIL_KEY = "humoyun.calendar.railOpen";

/**
 * pointerWithin alone returns nothing during a keyboard drag — it needs pointer
 * coordinates that a keyboard sensor never produces — so every keyboard drop
 * silently failed. Fall back to geometry when there is no pointer.
 */
const calendarCollision: CollisionDetection = (args) => {
  const byPointer = pointerWithin(args);
  if (byPointer.length) return byPointer;
  const byRect = rectIntersection(args);
  return byRect.length ? byRect : closestCenter(args);
};

export default function CalendarPage() {
  const storeView = useStore((s) => s.calendarView);
  const setCalendarView = useStore((s) => s.setCalendarView);
  const anchor = useStore((s) => s.selectedDate);
  const setSelectedDate = useStore((s) => s.setSelectedDate);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const hour12 = useStore((s) => s.hour12);
  const tasks = useStore((s) => s.tasks);
  const books = useStore((s) => s.books);
  const media = useStore((s) => s.media);
  const moveTask = useStore((s) => s.moveTask);
  const inspectorOpen = useStore((s) => s.inspectorTaskId !== null);

  // Display options live on the page, not inside a view, so one popover can
  // hold all of them and the grid below can start unobstructed.
  // Every preference here is remembered, so the calendar opens the way it was
  // left. The two switches have always been stored as "on"/"off".
  const [density, setDensity] = useStoredChoice<ChipDensity>(DENSITY_KEY, "comfortable", DENSITIES);
  const [weekNumbers, setWeekNumbers] = useStoredChoice(WEEKNUM_KEY, "off", ON_OFF);
  const weekNums = weekNumbers === "on";
  const setWeekNums = (next: boolean) => setWeekNumbers(next ? "on" : "off");
  const { open: railOpen, setOpen: setRailOpen } = useFold(RAIL_KEY, false, ON_OFF);
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  // The phone's rail is a sheet over the calendar, so it is never remembered
  // open: a sheet that reappeared on every visit would hide the calendar.
  const [shelvesOpen, setShelvesOpen] = React.useState(false);

  const [peekDate, setPeekDate] = React.useState<string | null>(null);
  const [active, setActive] = React.useState<DragPayload | null>(null);
  const [overDate, setOverDate] = React.useState<string | null>(null);

  // Remembers which store view Year was entered from. The moment anything else
  // changes the store view, this no longer matches and Year steps aside — so
  // the fallback is derived, never chased by an effect.
  const [yearFrom, setYearFrom] = React.useState<CalendarView | null>(null);
  const view: PageView = yearFrom !== null && yearFrom === storeView ? "year" : storeView;

  // Mouse by distance, a finger by a short hold, the keyboard as before. The
  // keyboard half is why every drag here — chips, rows, rail cards — is not
  // mouse-only; the hold is why a swipe across the month is always a scroll.
  const sensors = useAppSensors({ distance: 6, coordinateGetter: sortableKeyboardCoordinates });

  // ---- navigation ----
  const step = React.useCallback((dir: 1 | -1) => {
    setPeekDate(null);
    setSelectedDate(
      view === "year" ? addMonths(anchor, dir * 12)
        : view === "month" ? addMonths(anchor, dir)
          : view === "day" ? addDays(anchor, dir)
            : addDays(anchor, dir * 7),
    );
  }, [view, anchor, setSelectedDate]);

  const nudge = React.useCallback((delta: number) => {
    setPeekDate(null);
    setSelectedDate(addDays(anchor, delta));
  }, [anchor, setSelectedDate]);

  const goToday = React.useCallback(() => {
    setPeekDate(null);
    setSelectedDate(todayISO());
  }, [setSelectedDate]);

  // Every view change closes the peek at the source, so no effect has to chase it.
  const changeView = React.useCallback((next: PageView) => {
    setPeekDate(null);
    if (next === "year") {
      // Remember the view underneath so leaving Year lands back on something real.
      setYearFrom(useStore.getState().calendarView);
      return;
    }
    setYearFrom(null);
    setCalendarView(next);
  }, [setCalendarView]);

  const openDay = React.useCallback((date: string) => {
    setSelectedDate(date);
    changeView("day");
  }, [setSelectedDate, changeView]);

  const openMonth = React.useCallback((date: string) => {
    setSelectedDate(date);
    changeView("month");
  }, [setSelectedDate, changeView]);

  useHotkeys(
    {
      arrowleft: () => nudge(-1),
      arrowright: () => nudge(1),
      arrowup: () => nudge(view === "month" || view === "week" || view === "year" ? -7 : -1),
      arrowdown: () => nudge(view === "month" || view === "week" || view === "year" ? 7 : 1),
      t: goToday,
      "1": () => changeView("day"),
      "2": () => changeView("week"),
      "3": () => changeView("month"),
      "4": () => changeView("agenda"),
      "5": () => changeView("year"),
    },
    { enabled: !inspectorOpen },
  );

  // ---- header copy ----
  const range = React.useMemo(() => {
    if (view === "year") return { from: `${yearOf(anchor)}-01-01`, to: `${yearOf(anchor)}-12-31` };
    if (view === "month") return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
    if (view === "week") return { from: startOfWeek(anchor, weekStart), to: endOfWeek(anchor, weekStart) };
    if (view === "day") return { from: anchor, to: anchor };
    return { from: anchor, to: addDays(anchor, 30) };
  }, [view, anchor, weekStart]);

  const stats = React.useMemo(() => {
    let total = 0;
    let done = 0;
    for (const t of tasks) {
      if (!t.date || t.parent_id || t.status === "dropped") continue;
      if (t.date < range.from || t.date > range.to) continue;
      total++;
      if (t.status === "done") done++;
    }
    return { total, done };
  }, [tasks, range]);

  // The range is the toolbar's title, beside the arrows that move it; the
  // page title says where you are. A phone has no room for a second title, so
  // there the range takes the page title's place (see the header below).
  const rangeTitle = React.useMemo(() => {
    if (view === "year") return String(yearOf(anchor));
    if (view === "month") return `${monthName(anchor)} ${yearOf(anchor)}`;
    if (view === "day") return `${dayName(anchor)} ${dayNumber(anchor)} ${monthName(anchor)} ${yearOf(anchor)}`;
    if (view === "agenda") return `From ${formatDate(anchor, { weekday: false })}`;
    const from = startOfWeek(anchor, weekStart);
    const to = endOfWeek(anchor, weekStart);
    return `${formatDate(from, { weekday: false })} – ${formatDate(to, { weekday: false })}`;
  }, [view, anchor, weekStart]);

  /** The same range, short enough to sit beside the phone's actions. */
  const phoneTitle = view === "day" ? formatDate(anchor, { year: true }) : rangeTitle;

  const subtitle = React.useMemo(() => {
    const scope = view === "agenda" ? "in the next 30 days" : view === "year" ? "this year" : "scheduled";
    // "Today" or "Tomorrow" is the one thing the day's full date does not say.
    const relative = view === "day" && friendlyDate(anchor) !== formatDate(anchor) ? friendlyDate(anchor) : null;
    if (!stats.total) {
      const empty = view === "year" ? "Nothing scheduled this year" : `Nothing ${scope}`;
      return relative ? `${relative} · ${empty.toLowerCase()}` : empty;
    }
    // B's subtitle: the key number in ink, its context in ink-3.
    return (
      <span className="tnum">
        {relative && `${relative} · `}
        <span className="font-medium text-ink">{stats.done}</span> of {stats.total} done
        {view === "agenda" && " · next 30 days"}
      </span>
    );
  }, [stats, view, anchor]);

  // ---- drag & drop ----
  const preview: DropPreview | null = React.useMemo(() => {
    if (!active || !overDate) return null;
    if (active.type === "book") {
      const book = books.find((b) => b.id === active.id);
      return book ? bookPreview(book, overDate) : null;
    }
    if (active.type === "media") {
      const item = media.find((m) => m.id === active.id);
      return item ? mediaPreview(item, overDate) : null;
    }
    return null;
  }, [active, overDate, books, media]);

  const activeTask = active?.type === "task"
    ? tasks.find((t) => t.id === active.taskId) ?? null
    : null;
  const activeBook = active?.type === "book" ? books.find((b) => b.id === active.id) ?? null : null;
  const activeMedia = active?.type === "media" ? media.find((m) => m.id === active.id) ?? null : null;

  function onDragStart(event: DragStartEvent) {
    setActive(readPayload(event.active.data.current));
    setPeekDate(null);
  }

  function onDragOver(event: DragOverEvent) {
    setOverDate(readDropDate(event.over?.data.current));
  }

  function onDragEnd(event: DragEndEvent) {
    const payload = readPayload(event.active.data.current);
    const date = readDropDate(event.over?.data.current);
    setActive(null);
    setOverDate(null);
    if (!payload || !date) return;

    if (payload.type === "book") { scheduleBookOnDay(payload.id, date); return; }
    if (payload.type === "media") { scheduleMediaOnDay(payload.id, date); return; }

    const task = tasks.find((t) => t.id === payload.taskId);
    if (task && task.date !== date) moveTask(payload.taskId, date);
  }

  function onDragCancel() {
    setActive(null);
    setOverDate(null);
  }

  const onToday = anchor === todayISO();

  return (
    <>
      <PageHeader
        title={
          <>
            <span className="max-md:hidden">Calendar</span>
            <span className="tnum md:hidden">{phoneTitle}</span>
          </>
        }
        subtitle={subtitle}
        actions={
          <div className="flex items-center gap-1 pl-2">
            {/* A phone's second row only has room for the arrows and the
                views, so Today moves up beside the date it resets. */}
            <Button
              size="sm"
              onClick={goToday}
              className={cn("md:hidden", onToday && "text-ink-3")}
            >
              Today
            </Button>

            <Popover
              align="end"
              className="w-[236px]"
              open={optionsOpen}
              onOpenChange={setOptionsOpen}
              trigger={
                <IconButton
                  label="View options"
                  data-tour="calendar.options"
                  active={optionsOpen}
                  aria-haspopup="dialog"
                  aria-expanded={optionsOpen}
                >
                  <SlidersHorizontal />
                </IconButton>
              }
            >
              {view === "month" && (
                // The phone's month draws dots, not chips, so how many chips
                // fit a day is a question only the laptop's grid asks.
                <div className="max-md:hidden">
                  <MenuLabel>Chips per day</MenuLabel>
                  {DENSITY_ROWS.map((row) => (
                    <MenuItem
                      key={row.value}
                      icon={row.icon}
                      checked={density === row.value}
                      shortcut={row.hint}
                      onClick={() => setDensity(row.value)}
                    >
                      {row.label}
                    </MenuItem>
                  ))}
                  <MenuSeparator />
                </div>
              )}

              <MenuLabel>Show</MenuLabel>
              {view === "month" && (
                <MenuItem
                  icon={Hash}
                  checked={weekNums}
                  onClick={() => setWeekNums(!weekNums)}
                >
                  Week numbers
                </MenuItem>
              )}
              {view !== "year" && (
                <>
                  <MenuItem
                    icon={PanelRight}
                    checked={railOpen}
                    onClick={() => setRailOpen(!railOpen)}
                    className="max-md:hidden"
                  >
                    Books &amp; shelves
                  </MenuItem>
                  {/* The phone's rail is a sheet, so this opens it rather than
                      pinning a column beside a grid that has no room for one. */}
                  <MenuItem
                    icon={PanelRight}
                    onClick={() => { setOptionsOpen(false); setShelvesOpen(true); }}
                    className="md:hidden"
                  >
                    Books &amp; shelves
                  </MenuItem>
                </>
              )}

              {view === "month" && (
                <p className="mt-1 border-t border-line-soft px-2 pb-1 pt-2 text-[12px] leading-snug text-ink-3 touch:hidden">
                  Click a day to peek, double-click to open it, drag across days
                  to select a span.
                </p>
              )}
            </Popover>

            {/* The tab bar's + is the phone's New. Secondary, as on every
                other page header: the ink fill is kept for a screen's one
                committing action, and a calendar's is not "new". */}
            <Button size="sm" onClick={openQuickAdd} className="max-lg:hidden" data-tour="calendar.new">
              <Plus className="size-3.5" />
              New
            </Button>
          </div>
        }
      >
        {/* Where you are on the left — Today, the arrows and the range they
            move — and what you are looking at on the right. */}
        <div className="flex min-w-0 flex-1 items-center gap-3 max-md:gap-2" data-tour="calendar.nav">
          <div className="flex min-w-0 items-center gap-1">
            <Button
              size="sm"
              onClick={goToday}
              className={cn("mr-1 max-md:hidden", onToday && "text-ink-3")}
            >
              Today
            </Button>
            <IconButton label={`Previous ${STEP_UNIT[view]}`} onClick={() => step(-1)}>
              <ChevronLeft />
            </IconButton>
            <IconButton label={`Next ${STEP_UNIT[view]}`} onClick={() => step(1)}>
              <ChevronRight />
            </IconButton>
            {/* Live, so stepping with the arrows (or the keyboard) says where
                it landed; the phone's page title already shows the range. */}
            <h2
              aria-live="polite"
              className="ml-2 min-w-0 truncate text-[18px] font-medium leading-6 tracking-[-0.01em] text-ink tnum max-md:hidden"
            >
              {rangeTitle}
            </h2>
          </div>

          {/* A little narrower on a phone, so all five views fit an SE. */}
          <Segmented
            value={view}
            options={VIEW_OPTIONS}
            onChange={changeView}
            className="ml-auto shrink-0 max-md:ml-0 max-md:[&>button]:px-2"
          />
        </div>
      </PageHeader>

      <PageBody
        wide
        className={
          view === "year"
            ? undefined
            : cn(
              // gap-3: B's 12px between cards — the grid card and the rail.
              "flex h-full min-h-[540px] gap-3",
              // A phone has no 540px to promise; a grid that fills the screen
              // fills what there is. The month instead becomes one page — a
              // short grid with the chosen day's list under it.
              "max-md:min-h-0 max-md:py-3",
              view === "month" && "max-md:block max-md:h-auto",
            )
        }
      >
        {view === "year" ? (
          <YearView
            anchor={anchor}
            weekStart={weekStart}
            hour12={hour12}
            onStepYear={step}
            onToday={goToday}
            onSelectDay={setSelectedDate}
            onOpenDay={openDay}
            onOpenMonth={openMonth}
          />
        ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={calendarCollision}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
        >
          <DndBoundary>
          <div className="flex min-w-0 flex-1 flex-col" data-tour="calendar.grid">
            {view === "month" && (
              <MonthView
                anchor={anchor}
                weekStart={weekStart}
                hour12={hour12}
                density={density}
                weekNums={weekNums}
                preview={preview}
                onPeek={setPeekDate}
                onOpenDay={openDay}
                onOpenShelves={() => setShelvesOpen(true)}
              />
            )}
            {view === "week" && (
              <WeekView anchor={anchor} weekStart={weekStart} hour12={hour12} preview={preview} />
            )}
            {view === "day" && <DayView date={anchor} hour12={hour12} preview={preview} />}
            {view === "agenda" && <AgendaView anchor={anchor} preview={preview} />}
          </div>

          {/* Collapsed, the rail is a thin edge that still shows what is in it. */}
          <RightRail
            date={anchor}
            open={railOpen}
            onOpenChange={setRailOpen}
          />

          <DragOverlay dropAnimation={null}>
            {activeTask && (
              <div className="w-[190px] cursor-grabbing">
                <ChipBody task={activeTask} hour12={hour12} floating />
              </div>
            )}
            {(activeBook || activeMedia) && (
              <div className="w-[248px] cursor-grabbing rounded-lg border border-line bg-raised p-2.5 shadow-lg">
                <p className="truncate text-[14px] font-medium text-ink">
                  {activeBook?.title ?? activeMedia?.title}
                </p>
                {preview ? (
                  <>
                    <p className="mt-1 text-[13px] font-medium text-ink tnum">{preview.headline}</p>
                    <p className="text-[12px] text-ink-3 tnum">{preview.detail}</p>
                  </>
                ) : (
                  <p className="mt-1 text-[13px] text-ink-3">Drop on a day to schedule it</p>
                )}
              </div>
            )}
          </DragOverlay>
          </DndBoundary>
        </DndContext>
        )}
      </PageBody>

      {view === "month" && peekDate && (
        <DayPeek date={peekDate} onClose={() => setPeekDate(null)} />
      )}

      <RailSheet date={anchor} open={shelvesOpen} onClose={() => setShelvesOpen(false)} />

      <PageTour id="calendar" steps={CALENDAR_TOUR} />
    </>
  );
}

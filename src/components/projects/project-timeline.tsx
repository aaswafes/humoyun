"use client";

import * as React from "react";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import {
  addDays, addMonths, diffDays, endOfMonth, formatDate, monthName, startOfMonth,
  startOfWeek, todayISO, weekNumber, yearOf,
} from "@/lib/date";
import type { Project, Task } from "@/lib/types";
import { Button, EmptyState, IconButton, Segmented } from "@/components/ui/primitives";
import { Fold, useFold } from "./fold";
import { ProjectDot } from "./project-card";
import {
  formatRange, pct, STATUS_LABEL, type ProjectIndex,
} from "./project-model";

const ROW_CAP = 60;

type Zoom = "year" | "quarter";

const ZOOM_OPTIONS = [
  { value: "year" as const, label: "Year", title: "Twelve months at a glance" },
  { value: "quarter" as const, label: "Quarter", title: "Thirteen weeks, week by week" },
];

function quarterStart(iso: string): string {
  const month = new Date(`${iso}T12:00:00`).getMonth();
  return `${yearOf(iso)}-${String(Math.floor(month / 3) * 3 + 1).padStart(2, "0")}-01`;
}

function quarterEnd(iso: string): string {
  return endOfMonth(addMonths(quarterStart(iso), 2));
}

interface Bar {
  project: Project;
  left: number;
  width: number;
  clippedStart: boolean;
  clippedEnd: boolean;
  progress: number;
  milestones: { task: Task; left: number }[];
}

interface Column { key: string; label: string; width: number }

/**
 * Every dated project as a bar, with its milestones marked on it. Where the
 * bars stack up in one month, that month is overcommitted — which is the only
 * question this view exists to answer.
 */
export function ProjectTimeline({
  projects, index, openId, onOpen,
}: {
  projects: Project[];
  index: ProjectIndex;
  openId: string | null;
  onOpen: (id: string) => void;
}) {
  const today = todayISO();
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const [zoom, setZoom] = React.useState<Zoom>("year");
  const [anchor, setAnchor] = React.useState(today);
  const [showAll, setShowAll] = React.useState(false);
  const loose = useFold("timeline.undated", false);

  const range = React.useMemo(() => {
    if (zoom === "quarter") return { start: quarterStart(anchor), end: quarterEnd(anchor) };
    return { start: `${yearOf(anchor)}-01-01`, end: `${yearOf(anchor)}-12-31` };
  }, [zoom, anchor]);

  const totalDays = diffDays(range.end, range.start) + 1;
  const offset = React.useCallback(
    (iso: string) => (diffDays(iso, range.start) / totalDays) * 100,
    [range.start, totalDays],
  );

  const heading = zoom === "quarter"
    ? `Q${Math.floor(new Date(`${range.start}T12:00:00`).getMonth() / 3) + 1} ${yearOf(range.start)}`
    : String(yearOf(range.start));

  const columns = React.useMemo<Column[]>(() => {
    const out: Column[] = [];
    let cursor = startOfMonth(range.start);
    let guard = 0;
    while (cursor <= range.end && guard++ < 24) {
      const monthEnd = endOfMonth(cursor);
      const from = cursor < range.start ? range.start : cursor;
      const to = monthEnd > range.end ? range.end : monthEnd;
      out.push({
        key: cursor,
        label: zoom === "quarter" ? monthName(cursor) : monthName(cursor, true),
        width: ((diffDays(to, from) + 1) / totalDays) * 100,
      });
      cursor = addMonths(startOfMonth(cursor), 1);
    }
    return out;
  }, [range.start, range.end, totalDays, zoom]);

  const gridlines = React.useMemo(() => {
    const out: { key: string; left: number; label?: string }[] = [];
    if (zoom === "year") {
      let cursor = addMonths(startOfMonth(range.start), 1);
      while (cursor <= range.end) {
        out.push({ key: cursor, left: offset(cursor) });
        cursor = addMonths(cursor, 1);
      }
      return out;
    }
    let cursor = startOfWeek(range.start, weekStart);
    if (cursor < range.start) cursor = addDays(cursor, 7);
    let guard = 0;
    while (cursor <= range.end && guard++ < 30) {
      out.push({ key: cursor, left: offset(cursor), label: `W${weekNumber(cursor)}` });
      cursor = addDays(cursor, 7);
    }
    return out;
  }, [zoom, range.start, range.end, offset, weekStart]);

  const { bars, undated } = React.useMemo(() => {
    const rows: Bar[] = [];
    const noDates: Project[] = [];

    for (const project of projects) {
      const stats = index.stats(project.id);
      const start = stats.start ?? stats.end;
      const end = stats.end ?? stats.start;
      if (!start || !end) { noDates.push(project); continue; }
      if (end < range.start || start > range.end) continue;

      const from = start < range.start ? range.start : start;
      const to = end > range.end ? range.end : end;
      rows.push({
        project,
        left: offset(from),
        width: Math.max(((diffDays(to, from) + 1) / totalDays) * 100, 0.7),
        clippedStart: start < range.start,
        clippedEnd: end > range.end,
        progress: project.status === "done" ? 1 : stats.progress,
        milestones: stats.milestones
          .filter((m) => m.date && m.date >= range.start && m.date <= range.end)
          .map((task) => ({ task, left: offset(task.date as string) })),
      });
    }

    rows.sort((a, b) =>
      a.left - b.left || a.project.name.localeCompare(b.project.name));

    return { bars: rows, undated: noDates };
  }, [projects, index, range.start, range.end, offset, totalDays]);

  const visible = showAll ? bars : bars.slice(0, ROW_CAP);
  const todayLeft = today >= range.start && today <= range.end ? offset(today) : null;
  const milestoneCount = bars.reduce((sum, b) => sum + b.milestones.length, 0);

  function stepBy(direction: 1 | -1) {
    setAnchor((current) => addMonths(current, (zoom === "quarter" ? 3 : 12) * direction));
  }

  return (
    <div>
      {/* One card: a header like every card's (the period as its title, the
          counts as its meta, the steppers pushed right), then the chart, which
          scrolls sideways inside the card rather than widening the page. */}
      <section className="overflow-hidden rounded-lg border border-line bg-raised" aria-label={`Timeline, ${heading}`}>
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 pb-3 pt-4 max-md:px-4">
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <h2 className="text-[16px] font-medium tracking-[-0.01em] text-ink tnum">{heading}</h2>
            <span className="truncate text-[14px] text-ink-3 tnum">
              {bars.length} {bars.length === 1 ? "project" : "projects"}
              {milestoneCount > 0 && ` · ${milestoneCount} ${milestoneCount === 1 ? "milestone" : "milestones"}`}
            </span>
          </div>
          <div className="flex items-center gap-2 max-md:w-full max-md:justify-between">
            <Segmented value={zoom} options={ZOOM_OPTIONS} onChange={setZoom} />
            <div className="flex items-center gap-0.5">
              <IconButton
                label={zoom === "quarter" ? "Previous quarter" : "Previous year"}
                onClick={() => stepBy(-1)}
              >
                <ChevronLeft />
              </IconButton>
              <Button size="sm" variant="ghost" onClick={() => setAnchor(today)}>
                Today
              </Button>
              <IconButton
                label={zoom === "quarter" ? "Next quarter" : "Next year"}
                onClick={() => stepBy(1)}
              >
                <ChevronRight />
              </IconButton>
            </div>
          </div>
        </header>

      {/* Below md the name column goes: each project's name sits above its
          own bar, so the whole period spans the screen and nothing scrolls
          sideways. A 240px name column beside 760px of months left a phone
          showing names and January, with every bar off the right edge. */}
      <div className="overflow-x-auto overscroll-x-contain">
        <div className="min-w-[760px] max-md:min-w-0">
          <div className="flex border-b border-line">
            <div className="flex w-[240px] shrink-0 items-center pl-5 pr-3 max-md:hidden">
              <span className="text-[12px] text-ink-3">Project</span>
            </div>
            <div className="relative flex flex-1">
              {columns.map((column, i) => (
                <div
                  key={column.key}
                  style={{ width: `${column.width}%` }}
                  className={cn(
                    "text-center text-[12px] text-ink-3",
                    zoom === "quarter" ? "pb-4 pt-2.5" : "py-2.5",
                    i > 0 && "border-l border-line-soft",
                  )}
                >
                  {column.label}
                </div>
              ))}
              {zoom === "quarter" && gridlines.map((line, i) => (
                <span
                  key={line.key}
                  className={cn(
                    "pointer-events-none absolute bottom-[3px] -translate-x-1/2 text-[11px] text-ink-3 tnum",
                    // Thirteen labels in a phone's width run together into one
                    // word; every other week reads, and every gridline stays.
                    i % 2 === 1 && "max-md:hidden",
                  )}
                  style={{ left: `${line.left}%` }}
                >
                  {line.label}
                </span>
              ))}
              {todayLeft != null && (
                <>
                  {/* Today is "now", so it is one of the two things on this
                      screen allowed the accent: a label and the line under it.
                      Not below md: a phone's month is 30px and the label would
                      blot out its own month and half the next. There a dot
                      above the labels marks today. */}
                  <span
                    className="absolute top-1.5 z-[2] -translate-x-1/2 rounded-sm bg-raised px-1 text-[11px] font-medium text-accent max-md:hidden"
                    style={{ left: `${todayLeft}%` }}
                  >
                    Today
                  </span>
                  <span
                    aria-hidden
                    className="absolute top-0.5 hidden size-1.5 -translate-x-1/2 rounded-full bg-accent max-md:block"
                    style={{ left: `${todayLeft}%` }}
                  />
                </>
              )}
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={CalendarRange}
              title={`Nothing scheduled in ${heading}`}
              description="A project lands here once it has dates — its own, or the first and last task inside it. Open one to give it a range, or step to another period."
            />
          ) : (
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-[240px] right-0 max-md:left-0">
                {gridlines.map((line) => (
                  <div
                    key={line.key}
                    className="absolute inset-y-0 w-px bg-line-soft"
                    style={{ left: `${line.left}%` }}
                  />
                ))}
                {todayLeft != null && (
                  <div className="absolute inset-y-0 w-px bg-accent" style={{ left: `${todayLeft}%` }}>
                    <span className="absolute left-1/2 top-0 size-1.5 -translate-x-1/2 rounded-full bg-accent" />
                  </div>
                )}
              </div>

              {visible.map((bar) => {
                const stats = index.stats(bar.project.id);
                const summary = [
                  STATUS_LABEL[bar.project.status],
                  formatRange(stats.start, stats.end),
                  stats.total ? `${stats.done} of ${stats.total} tasks` : "no tasks",
                  pct(bar.progress),
                ].filter(Boolean).join(" · ");

                return (
                  <div
                    key={bar.project.id}
                    className={cn(
                      "relative flex items-stretch border-b border-line-soft transition-colors duration-150 last:border-0 hover:bg-hover max-md:flex-col",
                      bar.project.id === openId && "bg-selected",
                    )}
                  >
                    <button
                      onClick={() => onOpen(bar.project.id)}
                      className={cn(
                        "flex min-h-11 w-[240px] shrink-0 cursor-pointer items-center gap-2.5 pl-5 pr-3 text-left",
                        // Phone: a full-width line over the bar. Opaque, so the
                        // month lines run through the bars and not the names.
                        "max-md:min-h-0 max-md:w-full max-md:bg-raised max-md:px-4 max-md:pb-1 max-md:pt-2.5",
                        // On touch the name answers for its whole row, track
                        // and all; the bar itself sits above and opens the same.
                        // An iPad keeps the side-by-side rows, grown to a fingertip.
                        "touch:after:absolute touch:after:inset-0 md:touch:py-[11px]",
                      )}
                    >
                      <ProjectDot project={bar.project} />
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate text-[14px] font-medium",
                          bar.project.status === "done" ? "text-ink-3" : "text-ink",
                        )}
                      >
                        {bar.project.name || "Untitled project"}
                      </span>
                      <span className="shrink-0 text-[13px] text-ink-3 tnum">{pct(bar.progress)}</span>
                    </button>

                    {/* The track is positioned, so it would sit over the name's
                        stretched press area: on touch a tap on empty track
                        falls through to it, and only the bar answers itself. */}
                    <div className="relative flex-1 max-md:mx-4 max-md:mb-2 max-md:h-6 max-md:flex-none touch:pointer-events-none">
                      <button
                        onClick={() => onOpen(bar.project.id)}
                        title={`${bar.project.name || "Untitled project"} — ${summary}`}
                        style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
                        // Achromatic, like the kit's Progress: a grey span for the
                        // dates, ink for the part that is done. The project's
                        // tint is its dot, beside the name.
                        className={cn(
                          "absolute top-1/2 h-3.5 -translate-y-1/2 cursor-pointer overflow-hidden rounded-sm touch:pointer-events-auto",
                          "bg-active shadow-[inset_0_0_0_1px_var(--line)] transition-colors duration-150 hover:bg-control-hover",
                          bar.clippedStart && "rounded-l-none",
                          bar.clippedEnd && "rounded-r-none",
                          bar.project.status === "dropped" && "opacity-50",
                        )}
                      >
                        <span
                          className="absolute inset-y-0 left-0 bg-ink-3 transition-[width] duration-500 ease-[var(--ease-out-apple)]"
                          style={{ width: `${Math.max(bar.progress * 100, 0)}%` }}
                        />
                      </button>

                      {bar.milestones.map(({ task, left }) => (
                        <span
                          key={task.id}
                          title={`${task.title || "Milestone"} — ${formatDate(task.date as string, { weekday: false })}${task.status === "done" ? " · reached" : ""}`}
                          style={{ left: `${left}%` }}
                          className={cn(
                            "pointer-events-none absolute top-1/2 z-[1] size-[9px] -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border-[1.5px] border-ink",
                            task.status === "done" ? "bg-ink" : "bg-raised",
                          )}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </section>

      {bars.length > ROW_CAP && (
        <div className="mt-2 flex justify-center">
          <Button size="sm" variant="ghost" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show fewer" : `Show ${bars.length - ROW_CAP} more`}
          </Button>
        </div>
      )}

      {undated.length > 0 && (
        <Fold
          id="project-timeline-undated"
          className="mt-6"
          label="Not on the calendar"
          summary={`${undated.length} ${undated.length === 1 ? "project has" : "projects have"} no dates`}
          open={loose.open}
          onToggle={loose.toggle}
        >
          <p className="mb-3 max-w-[640px] text-[14px] leading-relaxed text-ink-3">
            These have neither their own dates nor a dated task inside them, so they cannot
            overlap with anything. Open one to give it a range.
          </p>
          <div className="flex flex-wrap gap-1.5 touch:gap-2">
            {undated.map((project) => (
              <button
                key={project.id}
                onClick={() => onOpen(project.id)}
                className={cn(
                  "inline-flex h-8 max-w-[260px] cursor-pointer items-center gap-2 rounded-md border border-line",
                  "bg-raised px-2.5 text-[14px] text-ink transition-colors duration-150 hover:bg-hover",
                  // A 36px pill that answers to 42px — 3px past each edge,
                  // which stays clear of the next row across the 8px gap.
                  "relative touch:h-9 touch:px-3 touch-hit [--touch-hit:-3px_0px] touch:active:bg-hover",
                )}
              >
                <ProjectDot project={project} />
                <span className="truncate">{project.name || "Untitled project"}</span>
                <span className="shrink-0 text-[12px] text-ink-3">{STATUS_LABEL[project.status]}</span>
              </button>
            ))}
          </div>
        </Fold>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import { CalendarRange, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import {
  addDays, addMonths, diffDays, endOfMonth, formatDate, monthName, startOfMonth,
  startOfWeek, todayISO, weekNumber, yearOf,
} from "@/lib/date";
import type { Goal } from "@/lib/types";
import { Button, EmptyState, IconButton, Segmented } from "@/components/ui/primitives";
import { Card, CardHeader, CARD_PX } from "@/components/ui/card";
import { ATTENTION_ICON, GoalDot } from "./goal-card";
import { Fold, useFold } from "@/components/ui/fold";
import { MilestoneMark } from "./goal-milestones";
import { sortMilestones, type Milestone } from "./goal-meta";
import { TodayMarker } from "@/components/projects/today-marker";
import {
  formatGoalRange, HORIZON_LABEL, horizonIndex, pct, periodLabel, quarterEnd,
  quarterStart, type GoalIndex,
} from "./goal-model";

const ROW_CAP = 60;

type Zoom = "year" | "quarter";

const ZOOM_OPTIONS = [
  { value: "year" as const, label: "Year", title: "Twelve months at a glance" },
  { value: "quarter" as const, label: "Quarter", title: "Thirteen weeks, week by week" },
];

interface Bar {
  goal: Goal;
  left: number;
  width: number;
  clippedStart: boolean;
  clippedEnd: boolean;
  progress: number;
  milestones: { milestone: Milestone; left: number }[];
}

interface Column { key: string; label: string; width: number }

export function GoalTimeline({
  goals, index, openId, onOpen,
}: {
  goals: Goal[];
  index: GoalIndex;
  openId: string | null;
  onOpen: (id: string) => void;
}) {
  const today = todayISO();
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const [zoom, setZoom] = React.useState<Zoom>("year");
  const [anchor, setAnchor] = React.useState(today);
  const [showAll, setShowAll] = React.useState(false);
  const loose = useFold("humoyun.goals.timeline.undated", false);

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
    ? periodLabel("quarter", range.start)
    : String(yearOf(range.start));

  // Column headers: months either way — twelve of them across a year, three
  // across a quarter, where the gridlines fall on weeks instead.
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
    const loose: Goal[] = [];

    for (const goal of goals) {
      const start = goal.start_date ?? goal.end_date;
      const end = goal.end_date ?? goal.start_date;
      if (!start || !end) { loose.push(goal); continue; }
      if (end < range.start || start > range.end) continue;

      const from = start < range.start ? range.start : start;
      const to = end > range.end ? range.end : end;
      const stats = index.stats(goal.id);
      rows.push({
        goal,
        left: offset(from),
        width: Math.max(((diffDays(to, from) + 1) / totalDays) * 100, 0.7),
        clippedStart: start < range.start,
        clippedEnd: end > range.end,
        progress: goal.status === "done" ? 1 : stats.overall,
        milestones: sortMilestones(stats.meta.milestones)
          .filter((m) => m.date && m.date >= range.start && m.date <= range.end)
          .map((milestone) => ({ milestone, left: offset(milestone.date as string) })),
      });
    }

    rows.sort((a, b) => {
      const h = horizonIndex(a.goal.horizon) - horizonIndex(b.goal.horizon);
      if (h !== 0) return h;
      if (a.left !== b.left) return a.left - b.left;
      return a.goal.title.localeCompare(b.goal.title);
    });

    return { bars: rows, undated: loose };
  }, [goals, index, range.start, range.end, offset, totalDays]);

  const visible = showAll ? bars : bars.slice(0, ROW_CAP);
  const todayLeft = today >= range.start && today <= range.end ? offset(today) : null;
  const milestoneCount = bars.reduce((sum, b) => sum + b.milestones.length, 0);

  function stepBy(direction: 1 | -1) {
    setAnchor((current) => (zoom === "quarter" ? addMonths(current, 3 * direction) : addMonths(current, 12 * direction)));
  }

  return (
    <div>
      {/* One card: the kit's header with the period as its title, the counts
          as its meta and the steppers at its end (on a phone they wrap under
          the title), then the chart as a ledger: the month scale is its
          column header row, ruled underneath only, as B draws a ledger. */}
      <Card aria-label={`Timeline, ${heading}`} className="overflow-hidden">
        <CardHeader
          // Below md the title and its counts take the whole first line and
          // the controls wrap under them. Beside the controls, the counts had
          // 72px and broke into four lines.
          endBelow="md"
          title={<span className="tnum">{heading}</span>}
          meta={
            <>
              {bars.length} {bars.length === 1 ? "goal" : "goals"}
              {milestoneCount > 0 && ` · ${milestoneCount} ${milestoneCount === 1 ? "milestone" : "milestones"}`}
            </>
          }
          end={
            <>
              <Segmented value={zoom} options={ZOOM_OPTIONS} onChange={setZoom} />
              <div className="ml-1 flex items-center gap-0.5">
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
            </>
          }
        />

        {/* 12px under the header, not a ledger's 8: beside the title the
            steppers hang 4px below it, and the month rules would start right
            under them. On a phone they sit on a line of their own and hang
            nowhere, so the ledger's 8 is right there. */}
        <div className="mt-2 overflow-x-auto overscroll-x-contain md:mt-3">
          {/* Below md the name column folds into each row — the name on one
              line, its bar across the full width under it — so the whole
              year fits the screen instead of three months beside a gutter. */}
          <div className="min-w-[760px] max-md:min-w-0">
            {/* month scale: the ledger's header row */}
            <div className="flex border-b border-line">
              <div className={cn("flex w-[240px] shrink-0 items-center hairline-r max-md:hidden", CARD_PX)}>
                <span className="text-[12px] text-ink-3">Goal</span>
              </div>
              {/* mx-4 on a phone keeps the bars off the card's edge; the rows'
                  bands and gridlines carry the same inset, so dates line up. */}
              <div className="relative flex flex-1 max-md:mx-4">
                {columns.map((column, i) => (
                  <div
                    key={column.key}
                    style={{ width: `${column.width}%` }}
                    className={cn(
                      "text-center text-[12px] text-ink-3",
                      zoom === "quarter" ? "pb-4 pt-2.5" : "py-2.5",
                      i > 0 && "hairline-l",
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
                      // Thirteen labels in a phone's width run into each other;
                      // every other one still names the week under each line.
                      i % 2 === 1 && "max-md:hidden",
                    )}
                    style={{ left: `${line.left}%` }}
                  >
                    {line.label}
                  </span>
                ))}
                {/* Today is "now": one of the screen's two accents (the
                    line under it is the other), drawn as Projects draws it. */}
                {todayLeft != null && <TodayMarker left={todayLeft} />}
              </div>
            </div>

            {visible.length === 0 ? (
              <EmptyState
                icon={CalendarRange}
                title={`Nothing scheduled in ${heading}`}
                description="Goals appear here once they have a start and an end date. Open a goal to give it a range, or step to another period."
              />
            ) : (
              <div className="relative">
                {/* gridlines sit under the bars (and, on a phone, under the
                    name lines too, which cover them with the card colour) */}
                <div className="pointer-events-none absolute inset-y-0 left-[240px] right-0 max-md:left-4 max-md:right-4">
                  {gridlines.map((line) => (
                    <div
                      key={line.key}
                      className="absolute inset-y-0 w-px bg-line-soft"
                      style={{ left: `${line.left}%` }}
                    />
                  ))}
                  {todayLeft != null && (
                    <div className="absolute inset-y-0 w-px bg-accent" style={{ left: `${todayLeft}%` }} />
                  )}
                </div>

                <div className="divide-y divide-line-soft">
                  {visible.map((bar) => {
                    const stats = index.stats(bar.goal.id);
                    const summary = [
                      HORIZON_LABEL[bar.goal.horizon],
                      formatGoalRange(bar.goal),
                      pct(bar.progress),
                      stats.subtreeTotal ? `${stats.subtreeDone}/${stats.subtreeTotal} tasks` : null,
                      stats.milestoneTotal ? `${stats.milestoneDone}/${stats.milestoneTotal} milestones` : null,
                    ].filter(Boolean).join(" · ");
                    const done = bar.goal.status === "done";

                    return (
                      <div
                        key={bar.goal.id}
                        className={cn(
                          "relative flex min-h-11 items-stretch transition-colors duration-150 hover:bg-hover max-md:flex-col",
                          bar.goal.id === openId && "bg-selected",
                        )}
                      >
                        <button
                          onClick={() => onOpen(bar.goal.id)}
                          className={cn(
                            "flex w-[240px] shrink-0 cursor-pointer items-center gap-2 text-left md:hairline-r",
                            CARD_PX,
                            // Phone: the name line spans the row.
                            "max-md:w-full max-md:bg-raised max-md:pb-0.5 max-md:pt-2.5",
                            // Phone or finger: the whole row, bar band included,
                            // is the press area — a thin bar is no target.
                            "max-md:after:absolute max-md:after:inset-0 max-md:after:content-['']",
                            "touch:after:absolute touch:after:inset-0 touch:after:content-['']",
                          )}
                        >
                          {/* A fixed slot keeps icon and dot titles on one edge. */}
                          <span className="flex w-3.5 shrink-0 justify-center"><GoalDot goal={bar.goal} /></span>
                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate text-[14px]",
                              done ? "text-ink-3" : "text-ink",
                            )}
                          >
                            {bar.goal.title || "Untitled goal"}
                          </span>
                          {(() => {
                            const kind = stats.overdue ? "overdue" : stats.needsCheckIn ? "checkin" : stats.stalled ? "stalled" : null;
                            if (!kind) return null;
                            const Icon = ATTENTION_ICON[kind];
                            return (
                              <>
                                <Icon className={cn("size-3 shrink-0", kind === "overdue" ? "text-danger" : "text-ink-3")} />
                                <span className="sr-only">
                                  {kind === "overdue" ? "Overdue" : kind === "checkin" ? "Check-in due" : "Stalled"}
                                </span>
                              </>
                            );
                          })()}
                          <span className="shrink-0 text-[13px] text-ink-2 tnum">{pct(bar.progress)}</span>
                        </button>

                        {/* A phone row's band has no in-flow content, so it needs a
                            height of its own; taps fall through to the name's
                            stretched press area, which opens the same goal. */}
                        <div className="relative flex-1 max-md:pointer-events-none max-md:mx-4 max-md:h-6 max-md:flex-none touch:pointer-events-none">
                          {/* The button is a 28px band; the bar drawn inside it
                              is 8px. Ink for what is done, a grey track for the
                              rest — the goal's colour stays on its dot. */}
                          <button
                            onClick={() => onOpen(bar.goal.id)}
                            title={`${bar.goal.title || "Untitled goal"} — ${summary}`}
                            aria-label={`${bar.goal.title || "Untitled goal"}: ${summary}`}
                            style={{ left: `${bar.left}%`, width: `${bar.width}%` }}
                            className="group/bar absolute top-1/2 flex h-7 -translate-y-1/2 cursor-pointer items-center"
                          >
                            <span
                              className={cn(
                                "relative h-2 w-full overflow-hidden rounded-full bg-active transition-colors duration-150",
                                "group-hover/bar:bg-control-hover",
                                bar.clippedStart && "rounded-l-[2px]",
                                bar.clippedEnd && "rounded-r-[2px]",
                                bar.goal.status === "dropped" && "opacity-50",
                              )}
                            >
                              <span
                                className={cn(
                                  "absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-[var(--ease-out-apple)]",
                                  done ? "bg-ink-3" : "bg-ink",
                                )}
                                style={{ width: `${Math.max(bar.progress * 100, 0)}%` }}
                              />
                            </span>
                          </button>

                          {bar.milestones.map(({ milestone, left }) => (
                            <MilestoneMark
                              key={milestone.id}
                              milestone={milestone}
                              left={left}
                              title={`${milestone.title || "Milestone"} — ${formatDate(milestone.date as string, { weekday: false })}${milestone.done ? " · reached" : ""}`}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      {bars.length > ROW_CAP && (
        <div className="mt-2 flex justify-center">
          <Button size="sm" variant="ghost" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show fewer" : `Show ${bars.length - ROW_CAP} more`}
          </Button>
        </div>
      )}

      {undated.length > 0 && (
        <Fold
          id="goal-timeline-undated"
          className="mt-6"
          label="Not on the calendar"
          summary={`${undated.length} ${undated.length === 1 ? "goal has" : "goals have"} no dates`}
          open={loose.open}
          onOpenChange={loose.setOpen}
          bodyClassName="pt-1"
        >
          <p className="mb-2 text-[13px] leading-relaxed text-ink-3">
            These have no start or end date, so they cannot overlap with anything. Open one to give it a range.
          </p>
          <div className="flex flex-wrap gap-1.5 touch:gap-2">
            {undated.map((goal) => (
              <button
                key={goal.id}
                onClick={() => onOpen(goal.id)}
                className={cn(
                  "inline-flex h-8 max-w-[280px] cursor-pointer items-center gap-2 rounded-md border border-line",
                  "bg-raised px-2.5 text-[13px] text-ink transition-colors duration-150 hover:bg-hover",
                  "touch:h-10 touch:px-3",
                )}
              >
                <GoalDot goal={goal} />
                <span className="truncate">{goal.title || "Untitled goal"}</span>
                <span className="shrink-0 text-[12px] text-ink-3">{HORIZON_LABEL[goal.horizon]}</span>
              </button>
            ))}
          </div>
        </Fold>
      )}
    </div>
  );
}

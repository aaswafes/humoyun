"use client";

import * as React from "react";
import { Check, Plus, Target } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import type { Goal, Horizon } from "@/lib/types";
import { todayISO } from "@/lib/date";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { HiddenColumns } from "@/components/goals/column-header";
import { useColumnPrefs } from "@/components/goals/column-prefs";
import { Button, EmptyState, Segmented, Skeleton } from "@/components/ui/primitives";
import { Card, CARD_PX } from "@/components/ui/card";
import { GoalFinished } from "@/components/goals/goal-finished";
import { Fold, useFold } from "@/components/ui/fold";
import { GoalBoard } from "@/components/goals/goal-board";
import { GoalLadder } from "@/components/goals/goal-ladder";
import { GoalReview } from "@/components/goals/goal-review";
import { GoalSheet } from "@/components/goals/goal-sheet";
import { GoalTimeline } from "@/components/goals/goal-timeline";
import { NewGoalDialog } from "@/components/goals/new-goal-dialog";
import { PageTour } from "@/components/tour/tour";
import { GOALS_TOUR } from "@/components/tour/tours/goals";
import {
  buildGoalIndex, goalAttention, pct, periodRange,
} from "@/components/goals/goal-model";

type View = "board" | "ladder" | "timeline" | "review" | "finished";

const HINT: Record<View, string> = {
  board: "Give a goal a date and it files itself — this month, this quarter, this year, next year, or further out. Drag a goal to another timeframe to re-date it.",
  ladder: "Life sets the direction, week does the work. Drag a card onto another to nest it, or between two to reorder — the ⋯ menu does the same from the keyboard.",
  timeline: "Every dated goal as a bar, with its milestones. Where the bars stack up, you are overcommitted.",
  review: "",
  finished: "",
};

const HINT_LABEL: Record<View, string> = {
  board: "How the date board works",
  ladder: "How the ladder works",
  timeline: "How to read the timeline",
  review: "",
  finished: "",
};

export default function GoalsPage() {
  const goals = useStore((s) => s.goals);
  const tasks = useStore((s) => s.tasks);
  const habitLogs = useStore((s) => s.habitLogs);
  const books = useStore((s) => s.books);
  const ready = useStore((s) => s.ready);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);

  // Dates are how the owner thinks about goals, so the board leads.
  const [view, setView] = React.useState<View>("board");
  const [includeDone, setIncludeDone] = React.useState(false);
  const columnPrefs = useColumnPrefs();
  const [openId, setOpenId] = React.useState<string | null>(null);

  // How the surface works is worth reading once, not on every visit.
  const hint = useFold(`humoyun.goals.hint.${view}`, false);

  // Habit logs and books feed the "has anything actually moved" signal, so a
  // goal held up by a reading plan does not read as stalled.
  const index = React.useMemo(
    () => buildGoalIndex(goals, tasks, { habitLogs, books }),
    [goals, tasks, habitLogs, books],
  );

  const visible = React.useMemo(
    () => (includeDone ? goals : goals.filter((g) => g.status !== "done" && g.status !== "dropped")),
    [goals, includeDone],
  );

  const active = React.useMemo(() => goals.filter((g) => g.status === "active"), [goals]);
  const average = active.length
    ? active.reduce((sum, g) => sum + index.stats(g.id).overall, 0) / active.length
    : 0;

  const needing = React.useMemo(
    () => active.filter((g) => goalAttention(g, index.stats(g.id)).length > 0).length,
    [active, index],
  );

  // Words only: five bare glyphs explained by a tooltip were five guesses on a
  // phone, and beside the words they were decoration (B keeps the switcher
  // plain). The title says what each view is for.
  const viewOptions = React.useMemo(() => [
    { value: "board" as const, label: "By date", title: "Goals filed by when they are due" },
    { value: "ladder" as const, label: "Ladder", title: "Goals by horizon" },
    { value: "timeline" as const, label: "Timeline", title: "Goals across the year" },
    {
      value: "review" as const,
      label: (
        <>
          Review
          {/* How many goals want something is a fact, not an alarm. */}
          {needing > 0 && (
            <span className="ml-1.5 rounded-full bg-hover px-1.5 text-[11px] font-medium text-ink-3 tnum">
              {needing}
            </span>
          )}
        </>
      ),
      title: `Goals that need attention${needing > 0 ? ` — ${needing} right now` : ""}`,
    },
    { value: "finished" as const, label: "Finished", title: "What you actually finished" },
  ], [needing]);

  /**
   * Every route to a new goal opens the same dialog. Nothing is written until
   * it is submitted — the old buttons created the row first and asked what it
   * was afterwards, which is how you ended up owning an untitled ten-year Life
   * goal for pressing a button once.
   *
   * The board's "+" already knows which shelf you clicked, so it seeds the
   * date; the ladder's still knows the horizon, which the dialog turns back
   * into a date it can show you.
   */
  const [creating, setCreating] = React.useState<{ date: string | null } | null>(null);

  const create = React.useCallback((horizon: Horizon) => {
    // A horizon is a period; the dialog speaks in dates, so hand it the day
    // that period ends. "Life" has no honest end date — it starts as Someday.
    setCreating({
      date: horizon === "life" ? null : periodRange(horizon, todayISO(), weekStart).end,
    });
  }, [weekStart]);

  const createDated = React.useCallback((seed: Partial<Goal>) => {
    setCreating({ date: seed.end_date ?? null });
  }, []);

  // Two facts, not four — how many are running, and how they are doing. What
  // needs attention is already counted on the Review tab.
  // The lead count goes in ink, as B asks of every subtitle's key number.
  const subtitle = goals.length
    ? <><b className="font-medium text-ink">{active.length} active</b> · {pct(average)} average</>
    : "Give it a date and it files itself";

  return (
    <>
      <PageTour id="goals" steps={GOALS_TOUR} />
      <PageHeader
        title="Goals"
        // The view tabs have their own row under the title now, so the
        // summary never has to share the title line with them.
        subtitle={ready ? subtitle : undefined}
        actions={
          // The header's create action is the same quiet secondary button on
          // every page; on a phone it shrinks to the bare + square, as Habits.
          <Button
            data-tour="goals.new"
            variant="secondary"
            aria-label="New goal"
            onClick={() => setCreating({ date: null })}
            className="max-md:w-9 max-md:px-0"
          >
            <Plus className="size-4" />
            <span className="max-md:hidden">New goal</span>
          </Button>
        }
      >
        <div data-tour="goals.views" className="flex">
          <Segmented value={view} options={viewOptions} onChange={setView} className="mr-1" />
        </div>
      </PageHeader>

      <PageBody wide>
        {!ready ? (
          <BoardSkeleton />
        ) : goals.length === 0 && view !== "board" ? (
          <EmptyState
            icon={Target}
            title="Nothing to aim at yet"
            description="Give a goal a date and it files itself — this month, this quarter, this year, or further out. The ladder is for nesting one goal inside another once you have a few."
            className="py-20"
            action={
              <Button variant="primary" onClick={() => setCreating({ date: null })}>
                <Plus className="size-4" />
                New goal
              </Button>
            }
          />
        ) : (
          <>
            {(view === "ladder" || view === "timeline") && (
              <Fold
                id="goals-hint-panel"
                className="mb-5"
                label={HINT_LABEL[view]}
                open={hint.open}
                onOpenChange={hint.setOpen}
                bodyClassName="pt-1"
                end={
                  <div className="flex items-center gap-1">
                    {view === "ladder" && <HiddenColumns prefs={columnPrefs} />}
                    <Button
                      size="xs"
                      variant={includeDone ? "subtle" : "ghost"}
                      onClick={() => setIncludeDone((v) => !v)}
                      aria-pressed={includeDone}
                    >
                      <Check className={cn("size-3.5", !includeDone && "opacity-0")} />
                      Show finished
                    </Button>
                  </div>
                }
              >
                <p className="max-w-[640px] pb-1 text-[13px] leading-relaxed text-ink-3">
                  {HINT[view]}
                </p>
              </Fold>
            )}

            {view === "board" && (
              <GoalBoard
                goals={visible}
                index={index}
                onOpen={setOpenId}
                onCreate={createDated}
              />
            )}

            {view === "ladder" && (
              <GoalLadder
                goals={visible}
                index={index}
                openId={openId}
                onOpen={setOpenId}
                onCreate={create}
              />
            )}

            {view === "timeline" && (
              <GoalTimeline goals={visible} index={index} openId={openId} onOpen={setOpenId} />
            )}

            {view === "review" && (
              <div className="max-w-[880px]">
                <GoalReview goals={goals} index={index} onOpen={setOpenId} />
              </div>
            )}

            {view === "finished" && (
              <div className="max-w-[820px]">
                <GoalFinished
                  goals={goals}
                  index={index}
                  onOpen={setOpenId}
                  onBrowse={() => setView("ladder")}
                />
              </div>
            )}
          </>
        )}
      </PageBody>

      <NewGoalDialog
        open={!!creating}
        initialDate={creating?.date ?? null}
        onClose={() => setCreating(null)}
        onCreated={setOpenId}
      />

      <GoalSheet
        goalId={openId}
        index={index}
        onClose={() => setOpenId(null)}
        onOpen={setOpenId}
      />
    </>
  );
}

/**
 * The By date ledger's shape, since that is the view the page opens on: the
 * card's header line, the column heads (on a phone, the rule in their place),
 * then the groups.
 */
function BoardSkeleton() {
  return (
    <Card as="div" className="overflow-hidden">
      <div className={cn("flex h-6 items-center gap-2.5 box-content pt-4", CARD_PX)}>
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-3 w-12" />
      </div>
      <div className="mt-2 border-b border-line md:h-9" />
      <div>
        {[4, 0, 3].map((rows, group) => (
          <div key={group} className="border-line [&:not(:first-child)]:border-t">
            <div className={cn("flex h-10 items-center", CARD_PX)}>
              <Skeleton className="h-3 w-24" />
            </div>
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className={cn("flex h-11 items-center gap-3 border-t border-line-soft", CARD_PX)}>
                <Skeleton className="size-2 rounded-full" />
                <Skeleton className="h-3 w-48 max-md:w-32" />
                <div className="flex-1" />
                <Skeleton className="h-1 w-32 max-md:w-16" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  );
}

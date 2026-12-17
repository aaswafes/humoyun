"use client";

import * as React from "react";
import { CalendarDays, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate, isPast, todayISO } from "@/lib/date";
import type { Goal } from "@/lib/types";
import {
  Button, Checkbox, IconButton, InlineInput, SectionLabel,
} from "@/components/ui/primitives";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import { Popover } from "@/components/ui/overlays";
import { MiniEmpty } from "@/components/ui/form";
import { sortMilestones, type Milestone } from "./goal-meta";
import type { GoalStats } from "./goal-model";
import { useGoalMeta } from "./use-goal-actions";

/**
 * The dated checkpoints inside a goal. They score into progress, they show up
 * as diamonds on the timeline, and a missed one is the earliest honest signal
 * that a goal is in trouble.
 */
export function GoalMilestones({ goal, stats }: { goal: Goal; stats: GoalStats }) {
  const { addMilestone, updateMilestone, toggleMilestone, removeMilestone } = useGoalMeta();
  const list = React.useMemo(() => sortMilestones(stats.meta.milestones), [stats.meta.milestones]);
  const [draft, setDraft] = React.useState("");
  const [composing, setComposing] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => { if (composing) inputRef.current?.focus(); }, [composing]);

  function submit() {
    const title = draft.trim();
    if (title) addMilestone(goal, title, goal.end_date ?? todayISO());
    setDraft("");
  }

  return (
    <section>
      <div className="flex items-center gap-2">
        <SectionLabel>Milestones</SectionLabel>
        <span className="text-[12px] text-ink-3 tnum">
          {stats.milestoneTotal ? `${stats.milestoneDone} of ${stats.milestoneTotal}` : "0"}
        </span>
      </div>

      {list.length === 0 && !composing ? (
        <MiniEmpty
          className="mt-1.5"
          action={
            <Button size="xs" onClick={() => setComposing(true)}>
              <Plus className="size-3.5" />
              Add the first one
            </Button>
          }
        >
          Checkpoints with dates. They plot on the timeline and can drive the bar.
        </MiniEmpty>
      ) : (
        // A small ledger: one rule-separated row per milestone, earliest
        // first (sortMilestones, which also orders "Week 2" before
        // "Week 10"), and the composer as its last row. Rows on rules, no
        // box: the sheet is already the surface.
        <div className="mt-1.5 divide-y divide-line-soft">
          {list.map((milestone) => (
            <MilestoneRow
              key={milestone.id}
              goal={goal}
              milestone={milestone}
              onToggle={() => toggleMilestone(goal, milestone.id)}
              onRename={(title) => updateMilestone(goal, milestone.id, { title })}
              onDate={(date) => updateMilestone(goal, milestone.id, { date })}
              onDelete={() => removeMilestone(goal, milestone.id)}
            />
          ))}

          <div className="flex min-h-11 items-center gap-3 px-1.5 transition-colors duration-150 focus-within:bg-hover">
            <Plus className="size-4 shrink-0 text-ink-3" />
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => { submit(); setComposing(false); }}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); submit(); }
                if (e.key === "Escape") { setDraft(""); setComposing(false); e.currentTarget.blur(); }
              }}
              aria-label="New milestone"
              placeholder="What has to be true along the way?"
              className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-4"
            />
          </div>
        </div>
      )}
    </section>
  );
}

function MilestoneRow({
  goal, milestone, onToggle, onRename, onDate, onDelete,
}: {
  goal: Goal;
  milestone: Milestone;
  onToggle: () => void;
  onRename: (title: string) => void;
  onDate: (date: string | null) => void;
  onDelete: () => void;
}) {
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const [title, setTitle] = React.useState(milestone.title);
  // A date that has passed unreached is a real failure, so it alone is red.
  const missed = !milestone.done && !!milestone.date && isPast(milestone.date);

  // The row is a container, not a control: everything in it is its own button.
  return (
    <div className="group/ms flex min-h-11 items-center gap-3 px-1.5 transition-colors duration-150 hover:bg-hover">
      <Checkbox
        checked={milestone.done}
        onChange={onToggle}
        size="sm"
        label={milestone.done
          ? `Mark “${milestone.title || "milestone"}” as not reached`
          : `Mark “${milestone.title || "milestone"}” as reached`}
      />

      <InlineInput
        value={title}
        aria-label="Milestone name"
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => {
          const next = title.trim();
          if (next && next !== milestone.title) onRename(next);
          else setTitle(milestone.title);
        }}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className={cn("min-w-0 flex-1 text-[14px]", milestone.done && "text-ink-3")}
      />

      <Popover
        align="end"
        className="w-auto p-2"
        trigger={
          <Button
            size="xs"
            variant="ghost"
            className={cn(
              "-mr-1 shrink-0 gap-1 text-[13px] font-normal tnum",
              missed ? "text-danger" : "text-ink-3",
            )}
          >
            {!milestone.date && <CalendarDays className="size-3" />}
            {milestone.date ? formatDate(milestone.date, { weekday: false }) : "No date"}
          </Button>
        }
      >
        {(close) => (
          <div className="w-[248px]">
            <MiniCalendar
              value={milestone.date ?? goal.end_date ?? todayISO()}
              weekStart={weekStart}
              onChange={(iso) => { onDate(iso); close(); }}
              footer={
                milestone.date ? (
                  <Button size="xs" variant="ghost" className="w-full" onClick={() => { onDate(null); close(); }}>
                    Clear date
                  </Button>
                ) : undefined
              }
            />
          </div>
        )}
      </Popover>

      <IconButton
        label={`Delete milestone ${milestone.title || ""}`.trim()}
        size="sm"
        tone="danger"
        className="-mr-1 shrink-0 opacity-0 transition-opacity focus-visible:opacity-100 group-hover/ms:opacity-100 touch:opacity-100"
        onClick={onDelete}
      >
        <Trash2 />
      </IconButton>
    </div>
  );
}

/**
 * A milestone on the timeline: a small diamond that reads on the ink fill and
 * on the grey track alike. Open is an outline, reached is filled.
 */
export function MilestoneMark({
  milestone, left, title,
}: {
  milestone: Milestone;
  left: number;
  title: string;
}) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-1/2 z-[1] -translate-x-1/2 -translate-y-1/2"
      style={{ left: `${left}%` }}
      title={title}
    >
      <span
        className={cn(
          "block size-2 rotate-45 rounded-[1px] border-[1.5px]",
          milestone.done ? "border-raised bg-ink-3" : "border-ink bg-raised",
        )}
      />
    </span>
  );
}

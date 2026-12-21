"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { diffDays, formatDate, todayISO, friendlyDate } from "@/lib/date";
import type { Lesson } from "@/lib/types";
import { Segmented } from "@/components/ui/primitives";
import { Card, CardHeader, GroupLabel, CARD_PX } from "@/components/ui/card";
import { inManzil, ladderOf, planOf, rungName, rungShort, type RungView } from "./ladder";

type Filter = "climbing" | "manzil" | "all";

/**
 * Every lesson as a row of its ladder: a square per step, filled once it is
 * done, outlined while it is due, faint while it is ahead. Grouped by
 * subject, so a subject's lessons read as one column of ladders.
 */
export function LadderTable({
  lessons, onOpen, className,
}: {
  lessons: Lesson[];
  onOpen: (lesson: Lesson) => void;
  className?: string;
}) {
  const today = todayISO();
  const [filter, setFilter] = React.useState<Filter>("climbing");
  const climbing = lessons.filter((l) => !inManzil(l));
  const manzil = lessons.filter((l) => inManzil(l));
  const shown = filter === "climbing" ? climbing : filter === "manzil" ? manzil : lessons;

  const groups = React.useMemo(() => {
    const map = new Map<string, Lesson[]>();
    for (const l of [...shown].sort((a, b) => a.due_on.localeCompare(b.due_on))) {
      const key = l.subject?.trim() || "";
      const list = map.get(key);
      if (list) list.push(l);
      else map.set(key, [l]);
    }
    // Named subjects A–Z, the unfiled ones last.
    return [...map.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  }, [shown]);

  if (lessons.length === 0) return null;

  return (
    <Card className={className} data-tour="revision.ladder">
      <CardHeader
        title="The ladder"
        meta={`${climbing.length} climbing, ${manzil.length} in manzil`}
        endBelow="md"
        end={
          <Segmented<Filter>
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "climbing", label: "Climbing" },
              { value: "manzil", label: "Manzil" },
              { value: "all", label: "All" },
            ]}
          />
        }
      />
      {shown.length === 0 ? (
        <p className={cn("pb-5 pt-3 text-[14px] text-ink-3", CARD_PX)}>
          {filter === "manzil"
            ? "A lesson joins manzil after the last step of its ladder, and then comes back every three months."
            : "Every lesson has finished its ladder and is in manzil."}
        </p>
      ) : (
        <div className="mt-3">
          {/* Column headers, desktop only: the phone stacks each row. */}
          <div className={cn("grid h-9 grid-cols-[minmax(0,1fr)_88px_368px_104px] items-center gap-4 border-b border-line text-[12px] text-ink-3 max-md:hidden", CARD_PX)}>
            <span>Lesson</span>
            <span>Learned</span>
            <span>Steps</span>
            <span className="text-right">Next</span>
          </div>
          {groups.map(([subject, rows]) => (
            <div key={subject || "none"}>
              {groups.length > 1 && (
                <div className={cn("flex h-9 items-center border-b border-line-soft", CARD_PX)}>
                  <GroupLabel count={rows.length}>{subject || "No subject"}</GroupLabel>
                </div>
              )}
              <ul>
                {rows.map((lesson) => (
                  <LadderRow key={lesson.id} lesson={lesson} today={today} onOpen={() => onOpen(lesson)} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function LadderRow({ lesson, today, onOpen }: { lesson: Lesson; today: string; onOpen: () => void }) {
  const rungs = ladderOf(lesson, today);
  const manzil = inManzil(lesson);
  const late = diffDays(today, lesson.due_on);
  const next = manzil ? "Manzil" : rungName(planOf(lesson.plan).rungs[lesson.rung].day);

  return (
    <li className="border-b border-line-soft last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "grid w-full cursor-pointer items-center gap-x-4 gap-y-1.5 py-2.5 text-left transition-colors duration-150 hover:bg-hover",
          "grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_88px_368px_104px]",
          CARD_PX,
        )}
      >
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-medium leading-5 text-ink">{lesson.title}</span>
          <span className="block truncate text-[13px] leading-5 text-ink-3">{planOf(lesson.plan).name}</span>
        </span>
        <span className="text-[13px] text-ink-3 tnum max-md:hidden">{formatDate(lesson.learned_on, { weekday: false })}</span>
        <span className="max-md:order-last max-md:col-span-2">
          <Steps rungs={rungs} manzil={manzil} />
        </span>
        <span className="text-right text-[13px] leading-5 tnum">
          <span className="block text-ink">{next}</span>
          <span className={cn("block", late > 0 ? "text-warn" : "text-ink-3")}>
            {late > 0 ? `${late} day${late === 1 ? "" : "s"} late` : friendlyDate(lesson.due_on)}
          </span>
        </span>
      </button>
    </li>
  );
}

/** The ladder as squares, each labelled with its step under it. */
export function Steps({ rungs, manzil, labels = true }: { rungs: RungView[]; manzil: boolean; labels?: boolean }) {
  const done = rungs.filter((r) => r.state === "done").length;
  return (
    <span
      className="flex items-start gap-1"
      role="img"
      aria-label={`${done} of ${rungs.length} steps done${manzil ? ", in manzil" : ""}`}
    >
      {rungs.map((r) => (
        <span key={r.index} className="flex w-6 flex-col items-center gap-0.5" title={rungTitle(r)}>
          <span
            className={cn(
              "size-3.5 rounded-xs",
              r.state === "done" && "bg-ink",
              r.state === "due" && "border-2 border-ink",
              r.state === "late" && "border-2 border-warn",
              r.state === "ahead" && "border border-line-strong",
            )}
          />
          {labels && <span className="text-[11px] leading-3 text-ink-3 tnum">{rungShort(r.rung.day)}</span>}
        </span>
      ))}
      <span className="flex w-6 flex-col items-center gap-0.5" title="Manzil: every three months, for good">
        <span className={cn("size-3.5 rounded-full", manzil ? "bg-ink" : "border border-line-strong")} />
        {labels && <span className="text-[11px] leading-3 text-ink-3">Mz</span>}
      </span>
    </span>
  );
}

function rungTitle(r: RungView): string {
  const name = rungName(r.rung.day);
  const reps = r.rung.reps > 1 ? `, ${r.rung.reps} times` : "";
  if (r.state === "done") return `${name}${reps}: done ${formatDate(r.date)}`;
  if (r.state === "ahead") return `${name}${reps}: around ${formatDate(r.date)}`;
  return `${name}${reps}: due ${formatDate(r.date)}`;
}

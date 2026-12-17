"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import type { Task } from "@/lib/types";
import { cn } from "@/lib/cn";
import { todayISO, addDays } from "@/lib/date";
import { GroupLabel } from "@/components/ui/card";
import { MiniEmpty } from "@/components/ui/form";
import { useT, type MsgKey } from "@/lib/i18n";
import { TriageRow } from "./triage-dnd";
import { useFold } from "@/components/ui/fold";

// =========================================================
// The Eisenhower matrix.
//
// No new columns: `priority` has always been 0–3 and `date` has always been
// there. Crossing the two is what makes a long list legible — a hundred rows
// sorted by date still reads as a hundred rows, where four quadrants read as
// a decision.
//
// Urgent means the clock is already on it: overdue, today, or tomorrow. A
// task with no date is never urgent, which is the honest reading — nothing
// about it is due.
//
// Important means priority Medium or High. That is the line the priority
// control already draws, so the matrix cannot disagree with the badge on
// the row.
// =========================================================

export type Quadrant = "do" | "plan" | "quick" | "let-go";

export interface QuadrantSpec {
  key: Quadrant;
  /** Looked up at render, so the grid follows the chosen language. */
  titleKey: MsgKey;
  hintKey: MsgKey;
  /**
   * The mark beside the title. Only "do first" is red — it is the one that
   * needs acting on now; the rest step down through the greys, and none of
   * them is the accent, which means now and next.
   */
  tone: "danger" | "ink" | "grey" | "muted";
}

export const QUADRANTS: QuadrantSpec[] = [
  { key: "do", titleKey: "matrix.do", hintKey: "matrix.do.hint", tone: "danger" },
  { key: "plan", titleKey: "matrix.plan", hintKey: "matrix.plan.hint", tone: "ink" },
  { key: "quick", titleKey: "matrix.quick", hintKey: "matrix.quick.hint", tone: "grey" },
  { key: "let-go", titleKey: "matrix.letGo", hintKey: "matrix.letGo.hint", tone: "muted" },
];

export function quadrantOf(task: Task, today: string): Quadrant {
  const soon = addDays(today, 1);
  const urgent = task.date != null && task.date <= soon;
  const important = task.priority >= 2;
  if (urgent && important) return "do";
  if (important) return "plan";
  if (urgent) return "quick";
  return "let-go";
}

export function splitByQuadrant(tasks: Task[], today: string): Record<Quadrant, Task[]> {
  const out: Record<Quadrant, Task[]> = { do: [], plan: [], quick: [], "let-go": [] };
  for (const task of tasks) out[quadrantOf(task, today)].push(task);
  return out;
}

const STRIPE: Record<QuadrantSpec["tone"], string> = {
  danger: "bg-danger",
  ink: "bg-ink-2",
  grey: "bg-ink-3",
  muted: "bg-ink-4",
};

export function MatrixView({ tasks, order }: { tasks: Task[]; order: string[] }) {
  const today = todayISO();
  const { t } = useT();
  const groups = React.useMemo(() => splitByQuadrant(tasks, today), [tasks, today]);

  return (
    // Four quadrants inside the list card, split by rules rather than drawn
    // as cards of their own: a card inside a card is banned.
    <div className="grid border-t border-line sm:grid-cols-2 sm:[&>section:nth-child(odd)]:border-r sm:[&>section:nth-child(n+3)]:border-t max-sm:divide-y max-sm:divide-line">
      {QUADRANTS.map((q) => (
        <QuadrantCard
          key={q.key}
          spec={q}
          title={t(q.titleKey)}
          hint={t(q.hintKey)}
          empty={t("matrix.nothing")}
          items={groups[q.key]}
          order={order}
        />
      ))}
    </div>
  );
}

/**
 * One quadrant. It is a group of rows in the list card, not a card, so its
 * header is the Inbox's group header: a 36px ledger header row holding the
 * kit's GroupLabel, with the count in it and the hint after the count, as a
 * goal column's blurb follows its own.
 *
 * On a phone the four stack into one column, and the first can hold a
 * hundred rows — the other three were a long scroll away. So below md each
 * folds behind its header (title, count, hint: the summary a fold owes), "Do
 * first" open by default, and remembers. The desktop grid shows all four in
 * full, always: the toggle and the chevron do not exist there.
 */
function QuadrantCard({
  spec, title, hint, empty, items, order,
}: {
  spec: QuadrantSpec;
  title: string;
  hint: string;
  empty: string;
  items: Task[];
  order: string[];
}) {
  const { open, setOpen } = useFold(`humoyun.inbox.matrix.${spec.key}`, spec.key === "do");

  return (
    <section
      aria-label={`${title} — ${hint}, ${items.length}`}
      className="min-w-0 border-line"
    >
      {/* On a phone the whole row is the fold's button, so it is 44px there. */}
      <header
        className={cn(
          "relative flex min-h-9 items-center gap-2 border-b border-line px-[var(--row-px,6px)] max-md:min-h-11",
          !open && "max-md:border-b-0",
        )}
      >
        <span className={cn("size-2 shrink-0 rounded-sm", STRIPE[spec.tone])} aria-hidden />
        {/* No gap between the label and the hint: the hint opens with its own
            no-break space and dot, so the separator reads " · " as a row's meta does. */}
        <div className="flex min-w-0 flex-1 items-center">
          <GroupLabel className="shrink-0" count={items.length}>{title}</GroupLabel>
          <span className="min-w-0 truncate text-[12px] leading-4 text-ink-3">{"\u00a0· "}{hint}</span>
        </div>
        {/* A trailing fold chevron turns over, as a folding card's does; a
            trailing › belongs to end links. */}
        <ChevronDown
          aria-hidden
          className={cn(
            "hidden size-3.5 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)] max-md:block",
            open && "rotate-180",
          )}
        />
        {/* The whole header is the fold's button on a phone; it carries no
            other control, so nothing interactive ends up nested in it. */}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={`${title}, ${items.length} ${items.length === 1 ? "task" : "tasks"}`}
          className="absolute inset-0 hidden cursor-pointer transition-colors duration-150 active:bg-hover max-md:block"
        />
      </header>

      <div className={cn("divide-y divide-line-soft", !open && "max-md:hidden")}>
        {items.length === 0
          ? <MiniEmpty className="px-[var(--row-px,6px)]">{empty}</MiniEmpty>
          : items.map((task) => <TriageRow key={task.id} task={task} order={order} />)}
      </div>
    </section>
  );
}

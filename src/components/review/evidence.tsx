"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { dayName, dayNameOf, dayNumber, formatDate, startOfWeek, weekNumber } from "@/lib/date";
import { cadenceLabel } from "@/lib/habits";
import { PRAYER_LABELS, PRAYER_NAMES, type PrayerStatus } from "@/lib/types";
import { Badge, Button, Progress } from "@/components/ui/primitives";
import { MiniEmpty, VisuallyHidden } from "@/components/ui/form";
import { CardFooter, CARD_PX, CARD_ROWS, EndLink } from "@/components/ui/card";
import { Card, Section, TintDot } from "./section";
import { ShareBar } from "./sparkline";
import { formatHours, pct, plural, type MetricSource } from "./metrics";
import {
  bookEvidence, goalEvidence, goalsUntouched, habitRows,
  salahByPrayer, salahDays, timeSinks,
  type BookEvidence, type GoalEvidence, type HabitRow, type SalahDay,
} from "./derive";
import { useMetricSource } from "./recap";
import { measuredDays, SCOPE_NOUN, type Period } from "./period";

// =========================================================
// Columns — a week gets one cell per day; a month or a year would be
// unreadable that way, so the cells collapse into weeks.
// =========================================================
interface Column { key: string; label: string; title: string; days: string[] }

function buildColumns(days: string[], weekStartDay: number): Column[] {
  if (days.length <= 31) {
    return days.map((d) => ({
      key: d,
      label: String(dayNumber(d)),
      title: formatDate(d),
      days: [d],
    }));
  }
  const weeks = new Map<string, string[]>();
  for (const d of days) {
    const key = startOfWeek(d, weekStartDay);
    const list = weeks.get(key);
    if (list) list.push(d); else weeks.set(key, [d]);
  }
  return [...weeks.entries()].map(([key, group]) => ({
    key,
    label: String(weekNumber(key)),
    title: `Week ${weekNumber(key)} · ${formatDate(group[0], { weekday: false })}`,
    days: group,
  }));
}

/** Cell size for the day grids: roomy for a week, tighter once a month fills it. */
function gridSize(count: number) {
  return count <= 10
    ? { cell: "size-4", gap: "gap-1", mark: "size-3.5", pip: "size-1.5" }
    : { cell: "size-[13px]", gap: "gap-[3px]", mark: "size-[11px]", pip: "size-[4px]" };
}

// The name column takes whatever the card has left, so a week's short grid
// does not cut "Fajr in jamaah" to "Fajr in ja…" beside empty space.
const NAME_COL = "min-w-[148px] flex-1 pr-3";

/** Header row that only labels every nth column, so the numbers stay legible. */
function ColumnHeader({ columns }: { columns: Column[] }) {
  const step = columns.length <= 10 ? 1 : columns.length <= 31 ? 2 : 4;
  const size = gridSize(columns.length);
  return (
    <div className={cn("flex h-7 items-end pb-1.5", size.gap)} aria-hidden>
      <span className={NAME_COL} />
      {columns.map((col, i) => (
        <span
          key={col.key}
          className={cn(size.cell, "h-auto text-center text-[11px] leading-none text-ink-3 tnum")}
        >
          {i % step === 0 ? col.label : ""}
        </span>
      ))}
    </div>
  );
}

/** The row label of a day grid: the name, then its count, ledger-style. */
function GridName({ name, count, tint }: { name: string; count: string; tint?: string }) {
  return (
    <span className={cn(NAME_COL, "flex items-center gap-2")}>
      {tint && <TintDot />}
      <span className="min-w-0 flex-1 truncate text-[14px] text-ink" title={name}>{name}</span>
      <span className="shrink-0 text-[13px] text-ink-3 tnum">{count}</span>
    </span>
  );
}

// =========================================================
// Habits, day by day
//
// The marks are ink, as on Today's week strip. A habit's colour names the
// habit, not its state, so it rides on the dot beside the name instead of
// filling every square.
// =========================================================
function HabitCell({ row, column, count }: { row: HabitRow; column: Column; count: number }) {
  const size = gridSize(count);
  const cells = row.cells.filter((c) => column.days.includes(c.date));
  const hit = cells.filter((c) => c.state === "hit").length;
  const scheduled = cells.filter((c) => c.state !== "off").length;

  if (column.days.length === 1) {
    const state = cells[0]?.state ?? "off";
    const title = `${row.habit.name} · ${column.title} · ${
      state === "hit" ? "done" : state === "partial" ? "part done" : state === "missed" ? "missed" : "not due"
    }`;
    return (
      <span title={title} className={cn(size.cell, "grid shrink-0 place-items-center")}>
        {state === "off" ? (
          <span className="size-[3px] rounded-full bg-line-strong" />
        ) : state === "hit" ? (
          <span className={cn(size.mark, "rounded-[3px] bg-ink")} />
        ) : state === "partial" ? (
          // Part done is a different shape, not a lighter ink.
          <span className={cn(size.mark, "grid place-items-center rounded-[3px] border border-ink-3")}>
            <span className={cn(size.pip, "rounded-[1px] bg-ink")} />
          </span>
        ) : (
          <span className={cn(size.mark, "rounded-[3px] border border-line-strong")} />
        )}
      </span>
    );
  }

  const ratio = scheduled ? hit / scheduled : 0;
  return (
    <span
      title={`${row.habit.name} · ${column.title} · ${hit} of ${scheduled} done`}
      className={cn(size.cell, "grid shrink-0 place-items-center")}
    >
      {scheduled === 0 ? (
        <span className="size-[3px] rounded-full bg-line-strong" />
      ) : (
        <span
          className={cn(size.mark, "rounded-[3px] border", ratio > 0 ? "border-transparent bg-ink" : "border-line-strong")}
          style={ratio > 0 ? { opacity: 0.25 + ratio * 0.75 } : undefined}
        />
      )}
    </span>
  );
}

function HabitMatrix({ rows, columns }: { rows: HabitRow[]; columns: Column[] }) {
  const summaryId = React.useId();
  const size = gridSize(columns.length);
  const summary = rows
    .map((r) => `${r.habit.name}: ${r.hit} of ${r.due} due`)
    .join(". ");

  return (
    // A month is wider than a phone: the grid scrolls in its own box, the page never does.
    <div className={cn("overflow-x-auto overscroll-x-contain pb-3", CARD_PX)}>
      <div className="w-full min-w-max" aria-describedby={summaryId}>
        <ColumnHeader columns={columns} />
        <VisuallyHidden id={summaryId}>{summary || "No habits were due."}</VisuallyHidden>
        {rows.map((row) => (
          <div key={row.habit.id} className={cn(`tint-${row.habit.color}`, "flex h-8 items-center", size.gap)}>
            <GridName name={row.habit.name} count={`${row.hit}/${row.due}`} tint={row.habit.color} />
            {columns.map((col) => (
              <HabitCell key={col.key} row={row} column={col} count={columns.length} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// =========================================================
// Salah, day by day
//
// Achromatic, told apart by shape: in jamaah is a solid square, alone a
// hollow one with a solid centre, late a half-filled one, made up a hollow
// one with a small mark. Missed keeps the danger edge — it is the one state
// that still asks for something (a qadha).
// =========================================================
const PRAYER_LABEL: Record<PrayerStatus, string> = {
  none: "not logged",
  prayed: "prayed",
  jamaah: "in jamaah",
  late: "late",
  qadha: "made up",
  missed: "missed",
};

function PrayerMark({ status, className }: { status: PrayerStatus; className: string }) {
  switch (status) {
    case "jamaah":
      return <span className={cn(className, "rounded-[3px] bg-ink")} />;
    case "prayed":
      return (
        <span className={cn(className, "grid place-items-center rounded-[3px] border-[1.5px] border-ink")}>
          <span className="size-[3px] rounded-[1px] bg-ink" />
        </span>
      );
    case "late":
      return (
        <span className={cn(className, "flex flex-col justify-end overflow-hidden rounded-[3px] border border-ink-3")}>
          <span className="h-1/2 w-full bg-ink-3" />
        </span>
      );
    case "qadha":
      return (
        <span className={cn(className, "grid place-items-center rounded-[3px] border border-ink-3")}>
          <span className="h-px w-1/2 bg-ink-3" />
        </span>
      );
    case "missed":
      return <span className={cn(className, "rounded-[3px] border-[1.5px] border-danger")} />;
    default:
      return <span className={cn(className, "rounded-[3px] border border-line-strong")} />;
  }
}

function SalahGrid({ rows, columns }: { rows: SalahDay[]; columns: Column[] }) {
  const summaryId = React.useId();
  const size = gridSize(columns.length);
  const byPrayer = salahByPrayer(rows);
  const summary = byPrayer
    .map((p) => `${PRAYER_LABELS[p.name]}: ${p.done} of ${rows.length}${p.jamaah ? `, ${p.jamaah} in jamaah` : ""}`)
    .join(". ");
  const byDate = new Map(rows.map((r) => [r.date, r]));

  return (
    <div className={cn("overflow-x-auto overscroll-x-contain pb-3", CARD_PX)}>
      <div className="w-full min-w-max" aria-describedby={summaryId}>
        <ColumnHeader columns={columns} />
        <VisuallyHidden id={summaryId}>{summary}</VisuallyHidden>
        {PRAYER_NAMES.map((name) => {
          const stat = byPrayer.find((p) => p.name === name);
          return (
            <div key={name} className={cn("flex h-8 items-center", size.gap)}>
              <GridName name={PRAYER_LABELS[name]} count={`${stat?.done ?? 0}/${rows.length}`} />
              {columns.map((col) => {
                if (col.days.length === 1) {
                  const status = byDate.get(col.days[0])?.statuses[name] ?? "none";
                  return (
                    <span
                      key={col.key}
                      title={`${PRAYER_LABELS[name]} · ${col.title} · ${PRAYER_LABEL[status]}`}
                      className={cn(size.cell, "grid shrink-0 place-items-center")}
                    >
                      <PrayerMark status={status} className={size.mark} />
                    </span>
                  );
                }
                const done = col.days.filter((d) => {
                  const s = byDate.get(d)?.statuses[name];
                  return s === "prayed" || s === "jamaah" || s === "late";
                }).length;
                const ratio = col.days.length ? done / col.days.length : 0;
                return (
                  <span
                    key={col.key}
                    title={`${PRAYER_LABELS[name]} · ${col.title} · ${done} of ${col.days.length}`}
                    className={cn(size.cell, "grid shrink-0 place-items-center")}
                  >
                    <span
                      className={cn(size.mark, "rounded-[3px] border", ratio > 0 ? "border-transparent bg-ink" : "border-line-strong")}
                      style={ratio > 0 ? { opacity: 0.25 + ratio * 0.75 } : undefined}
                    />
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SalahLegend() {
  const items: PrayerStatus[] = ["jamaah", "prayed", "late", "qadha", "missed", "none"];
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
      {items.map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5 text-[12px] text-ink-3">
          <PrayerMark status={s} className="size-[11px]" />
          {PRAYER_LABEL[s]}
        </span>
      ))}
    </div>
  );
}

// =========================================================
// Goals + books
// =========================================================
/** A two-line ledger row: dot, title over its detail, then a meter and its figure. */
function ProgressRow({
  tint, title, badge, detail, progress,
}: {
  tint: string;
  title: string;
  badge?: React.ReactNode;
  detail: React.ReactNode;
  progress: number | null;
}) {
  return (
    <div className={cn(`tint-${tint}`, "flex min-h-14 items-center gap-3 py-2", CARD_PX)}>
      <TintDot />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate text-[14px] font-medium leading-5 text-ink">{title}</span>
          {badge}
        </div>
        <div className="truncate text-[13px] leading-[18px] text-ink-3 tnum">{detail}</div>
      </div>
      {progress != null && (
        <>
          <Progress value={progress} height={3} className="w-16 shrink-0 max-sm:hidden" />
          <span className="w-10 shrink-0 text-right text-[13px] text-ink-2 tnum">{progress}%</span>
        </>
      )}
    </div>
  );
}

function GoalsCard({ advanced, untouched, className }: { advanced: GoalEvidence[]; untouched: number; className?: string }) {
  const router = useRouter();
  return (
    <Card
      className={className}
      title="Goals advanced"
      meta={advanced.length ? `${advanced.length} of ${advanced.length + untouched} active` : undefined}
      action={<EndLink href="/goals">Goals</EndLink>}
      footer={
        advanced.length > 0 && untouched > 0 ? (
          <CardFooter>
            <span className="font-medium text-ink">{untouched}</span> active {plural(untouched, "goal")} got nothing this period.
          </CardFooter>
        ) : undefined
      }
    >
      {advanced.length === 0 ? (
        <MiniEmpty
          className="pb-5"
          action={<Button size="xs" variant="secondary" onClick={() => router.push("/goals")}>Open goals</Button>}
        >
          No completed task pointed at a goal. Link a task to a goal and it shows up here.
        </MiniEmpty>
      ) : (
        <div className={cn(CARD_ROWS, "border-t border-line-soft")}>
          {advanced.slice(0, 5).map(({ goal, closed, titles, progress }) => (
            <ProgressRow
              key={goal.id}
              tint={goal.color}
              title={goal.title}
              detail={`${closed} ${plural(closed, "task")} · ${titles.join(" · ")}`}
              progress={progress}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

function BooksCard({ books, className }: { books: BookEvidence[]; className?: string }) {
  const router = useRouter();
  return (
    <Card
      className={className}
      title="Books progressed"
      meta={books.length ? `${books.length} ${plural(books.length, "book")}` : undefined}
      action={<EndLink href="/consumption/books">Books</EndLink>}
    >
      {books.length === 0 ? (
        <MiniEmpty
          className="pb-5"
          action={<Button size="xs" variant="secondary" onClick={() => router.push("/consumption/books")}>Open books</Button>}
        >
          Nothing was read, logged or finished. Move a bookmark or log a sitting and it lands here.
        </MiniEmpty>
      ) : (
        <div className={cn(CARD_ROWS, "border-t border-line-soft")}>
          {books.slice(0, 5).map(({ book, pages, minutes, progress, finishedOn, settled }) => (
            <ProgressRow
              key={book.id}
              tint={book.color}
              title={book.title}
              badge={finishedOn ? <Badge tint={book.color}>Finished</Badge> : undefined}
              detail={[
                `${pages} pp`,
                minutes > 0 ? formatHours(minutes) : null,
                settled > 0 ? `${settled} pp carried` : null,
              ].filter(Boolean).join(" · ")}
              progress={progress}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

// =========================================================
// Time
// =========================================================
function SinksCard({ sinks, className }: { sinks: ReturnType<typeof timeSinks>; className?: string }) {
  const top = sinks.slices.slice(0, 3);
  const rest = sinks.slices.slice(3, 8);
  const restMinutes = sinks.slices.slice(3).reduce((sum, s) => sum + s.minutes, 0);

  return (
    <Card
      className={className}
      title="Biggest time sinks"
      meta={sinks.total ? `${formatHours(sinks.total)} booked` : undefined}
      footer={
        sinks.slices.length ? (
          <CardFooter className="space-y-1">
            {rest.length > 0 && (
              <p>
                Then {rest.map((s) => s.label).join(", ")} —{" "}
                <span className="font-medium text-ink">{formatHours(restMinutes)}</span> between them.
              </p>
            )}
            <p>What the calendar booked — durations and time slots, not tracked time.</p>
          </CardFooter>
        ) : undefined
      }
    >
      {!sinks.slices.length ? (
        <MiniEmpty className="pb-5">Nothing had a duration or a time slot, so there is no time to account for.</MiniEmpty>
      ) : (
        <div className={cn(CARD_ROWS, "border-t border-line-soft")}>
          {top.map((s, i) => (
            <div key={s.key} className={cn(s.tint ? `tint-${s.tint}` : "", "flex min-h-11 items-center gap-3 py-2", CARD_PX)}>
              <span className="w-4 shrink-0 text-[13px] text-ink-3 tnum">{i + 1}</span>
              {s.tint && <TintDot />}
              <span className="min-w-0 flex-1 truncate text-[14px] text-ink" title={s.label}>{s.label}</span>
              {/* On the phone the label needs the room; the percentage says the same thing. */}
              <ShareBar share={s.share} className="w-24 shrink-0 max-sm:hidden" />
              <span className="w-14 shrink-0 text-right text-[14px] font-medium text-ink tnum">{formatHours(s.minutes)}</span>
              <span className="w-10 shrink-0 text-right text-[13px] text-ink-3 tnum">
                {Math.round(s.share * 100)}%
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// =========================================================
// The section
// =========================================================
/** Two cards to a row on the 12-column grid; one each on the phone. */
const HALF = "md:col-span-6";

export function Evidence({
  period, weekStartDay,
}: {
  period: Period;
  weekStartDay: number;
}) {
  const src = useMetricSource();
  // A fresh array every render would defeat every memo below it.
  const days = React.useMemo(() => measuredDays(period), [period]);

  const data = React.useMemo(() => {
    const columns = buildColumns(days, weekStartDay);
    return {
      columns,
      perDay: columns.length > 0 && columns[0].days.length === 1,
      goals: goalEvidence(days, src.tasks, src.goals),
      untouched: goalsUntouched(days, src.tasks, src.goals).length,
      books: bookEvidence(days, src),
      habits: habitRows(days, src.habits, src.habitLogs, weekStartDay),
      salah: salahDays(days, src.prayers),
      sinks: timeSinks(days, src.tasks),
    };
  }, [days, src, weekStartDay]);

  const note = `What the ${SCOPE_NOUN[period.scope]} actually contained`;

  if (!days.length) {
    return (
      <Section id="review-evidence" label="Evidence" note={note}>
        <Card title="Nothing to show yet">
          <MiniEmpty className="pb-5">
            Nothing has happened in this {SCOPE_NOUN[period.scope]} yet, so there is no evidence to show.
            Come back once it has started.
          </MiniEmpty>
        </Card>
      </Section>
    );
  }

  return (
    <Section id="review-evidence" label="Evidence" note={note}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <GoalsCard advanced={data.goals} untouched={data.untouched} className={HALF} />
        <BooksCard books={data.books} className={HALF} />

        <Card
          className={HALF}
          title="Habits by day"
          meta={
            data.habits.length
              ? `${data.habits.reduce((s, r) => s + r.hit, 0)} of ${data.habits.reduce((s, r) => s + r.due, 0)} due`
              : undefined
          }
          action={<EndLink href="/habits">Habits</EndLink>}
          footer={
            data.habits.length ? (
              <CardFooter>
                {data.perDay
                  // Weekday names stop meaning anything once the grid runs past a week.
                  ? days.length <= 7
                    ? `Columns are days, ${dayName(days[0], "short")} to ${dayName(days[days.length - 1], "short")}.`
                    : `Columns are days, ${formatDate(days[0], { weekday: false })} to ${formatDate(days[days.length - 1], { weekday: false })}.`
                  : "Columns are weeks — shade shows how much of each week landed."}
              </CardFooter>
            ) : undefined
          }
        >
          {data.habits.length === 0 ? (
            <MiniEmpty className="pb-5">No habit was due in this stretch.</MiniEmpty>
          ) : (
            <HabitMatrix rows={data.habits} columns={data.columns} />
          )}
        </Card>

        <Card
          className={HALF}
          title="Salah by day"
          meta={`${data.salah.reduce((s, d) => s + d.done, 0)} of ${days.length * 5}`}
          action={<EndLink href="/salah">Salah</EndLink>}
          footer={<CardFooter><SalahLegend /></CardFooter>}
        >
          <SalahGrid rows={data.salah} columns={data.columns} />
        </Card>

        <SinksCard sinks={data.sinks} className="md:col-span-12" />
      </div>
    </Section>
  );
}

/** Reused by the plain-text summary so the page and the paste never diverge. */
export function evidenceLines(
  days: string[], src: MetricSource, weekStartDay: number,
): string[] {
  const lines: string[] = [];
  const goals = goalEvidence(days, src.tasks, src.goals);
  if (goals.length) {
    lines.push("Goals advanced:");
    goals.slice(0, 5).forEach((g) => lines.push(`  - ${g.goal.title} — ${g.closed} ${plural(g.closed, "task")}`));
  }
  const books = bookEvidence(days, src);
  if (books.length) {
    lines.push("Books:");
    books.slice(0, 5).forEach((b) =>
      lines.push(`  - ${b.book.title} — ${b.pages} pages, now ${b.progress}%${b.finishedOn ? " (finished)" : ""}`));
  }
  const habits = habitRows(days, src.habits, src.habitLogs, weekStartDay);
  if (habits.length) {
    lines.push("Habits:");
    habits.forEach((h) =>
      lines.push(`  - ${h.habit.name} — ${h.hit}/${h.due} (${pct(h.hit, h.due)}%) · ${cadenceLabel(h.habit, (i) => dayNameOf(i))}`));
  }
  const sinks = timeSinks(days, src.tasks);
  if (sinks.slices.length) {
    lines.push("Biggest time sinks (booked):");
    sinks.slices.slice(0, 3).forEach((s, i) =>
      lines.push(`  ${i + 1}. ${s.label} — ${formatHours(s.minutes)} (${Math.round(s.share * 100)}%)`));
  }
  return lines;
}

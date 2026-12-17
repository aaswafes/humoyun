"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate } from "@/lib/date";
import { Button } from "@/components/ui/primitives";
import { useLibraryPrefs } from "@/components/books/library-prefs";
import { CardFooter, CARD_PX, CARD_ROWS } from "@/components/ui/card";
import { useFold } from "@/components/ui/fold";
import { Card, FooterToggle, Section } from "./section";
import { Delta, Sparkline } from "./sparkline";
import { habitTally, formatHours, metricsFor, pct, plural, type MetricSource, type Metrics } from "./metrics";
import { plannedMinutes } from "./derive";
import { historySeries, measurementNote, SCOPE_NOUN, type Period } from "./period";

/** How far back the sparkline looks. A year of years is expensive and dull. */
const HISTORY: Record<Period["scope"], number> = { week: 8, month: 6, year: 4 };

/** The four the review opens on. The rest are one click away, not gone. */
const LEAD_COUNT = 4;

interface StatDef {
  key: string;
  label: string;
  /** The comparable number — drives the value, the sparkline and the delta. */
  read: (m: Metrics) => number;
  format: (n: number) => string;
  detail: (m: Metrics) => string;
}

const STATS: StatDef[] = [
  {
    key: "tasks",
    label: "Tasks done",
    read: (m) => m.tasksDone,
    format: (n) => String(n),
    detail: (m) => (m.tasksPlanned ? `of ${m.tasksPlanned} planned · ${pct(m.tasksDone, m.tasksPlanned)}%` : "nothing was planned"),
  },
  {
    key: "habits",
    label: "Habits hit",
    read: (m) => m.habitsHit,
    format: (n) => String(n),
    detail: (m) => (m.habitsDue ? `of ${m.habitsDue} due · ${pct(m.habitsHit, m.habitsDue)}%` : "no habits tracked"),
  },
  {
    key: "salah",
    label: "Salah",
    read: (m) => m.salahDone,
    format: (n) => String(n),
    detail: (m) =>
      m.salahJamaah
        ? `of ${m.salahDue} · ${m.salahJamaah} in jamaah`
        : `of ${m.salahDue} prayers · ${pct(m.salahDone, m.salahDue)}%`,
  },
  {
    key: "pages",
    label: "Pages read",
    read: (m) => m.pagesRead,
    format: (n) => String(n),
    detail: (m) => {
      if (!m.pagesRead) return "nothing logged";
      const across = m.reading.books.length
        ? `across ${m.reading.books.length} ${plural(m.reading.books.length, "book")}`
        : "from reading blocks";
      // Settled pages are the ones no dated record carried. Saying so is the
      // difference between a number you can trust and one that merely looks right.
      return m.pagesSettled
        ? `${across} · ${m.pagesSettled} carried from a finish`
        : across;
    },
  },
  {
    key: "books",
    label: "Books finished",
    read: (m) => m.booksFinished,
    format: (n) => String(n),
    detail: (m) => {
      const titles = m.reading.books.filter((b) => b.finishedOn).map((b) => b.book.title);
      if (!titles.length) return "none closed out";
      return titles.length <= 2 ? titles.join(", ") : `${titles[0]} and ${titles.length - 1} more`;
    },
  },
  {
    key: "quran",
    label: "Qur'an",
    read: (m) => m.quranPages,
    format: (n) => String(n),
    detail: (m) => (m.quranPages ? `pages · ${Math.round(m.quranPages / 20 * 10) / 10} juz` : "no pages logged"),
  },
  {
    key: "reading-time",
    label: "Reading time",
    read: (m) => m.readingMinutes,
    format: formatHours,
    detail: (m) =>
      m.reading.daysRead
        ? `on ${m.reading.daysRead} ${plural(m.reading.daysRead, "day")}`
        : "no sitting timed",
  },
  {
    key: "goals",
    label: "Goals advanced",
    read: (m) => m.goalsAdvanced,
    format: (n) => String(n),
    detail: (m) => (m.goalsActive ? `of ${m.goalsActive} active` : "no active goals"),
  },
  {
    key: "mood",
    label: "Mood",
    read: (m) => m.mood ?? 0,
    format: (n) => (n ? n.toFixed(1) : "—"),
    detail: (m) =>
      m.mood == null
        ? "no day logged"
        : `out of 5 · ${m.daysLogged} ${plural(m.daysLogged, "day")} logged`,
  },
  {
    key: "energy",
    label: "Energy",
    read: (m) => m.energy ?? 0,
    format: (n) => (n ? n.toFixed(1) : "—"),
    detail: (m) =>
      m.energy == null
        ? "no day logged"
        : m.sleepHours != null
          ? `out of 5 · ${m.sleepHours}h sleep`
          : "out of 5",
  },
];

export function useMetricSource(): MetricSource {
  const tasks = useStore((s) => s.tasks);
  const habits = useStore((s) => s.habits);
  const habitLogs = useStore((s) => s.habitLogs);
  const prayers = useStore((s) => s.prayers);
  const goals = useStore((s) => s.goals);
  const books = useStore((s) => s.books);
  const dayLogs = useStore((s) => s.dayLogs);
  // Sittings are not a table — they ride along in the profile's prefs bag.
  const { sessions } = useLibraryPrefs();
  return React.useMemo(
    () => ({ tasks, habits, habitLogs, prayers, goals, books, sessions, dayLogs }),
    [tasks, habits, habitLogs, prayers, goals, books, sessions, dayLogs],
  );
}

export function useRecap(period: Period, weekStartDay: number) {
  const src = useMetricSource();
  return React.useMemo(() => {
    const series = historySeries(period, HISTORY[period.scope]);
    const history = series.map((s) => metricsFor(s.days, src, weekStartDay));
    return {
      current: history[history.length - 1],
      previous: history[history.length - 2],
      history,
      labels: series.map((s) => s.label),
    };
  }, [period, src, weekStartDay]);
}

// ---------------------------------------------------------
// One measure per ledger row: what it is and the sentence that puts it in
// context, its trend, the change, then the number itself at the right edge,
// where a timetable keeps its figures. The ratio is stated in words rather
// than drawn as a meter as well — the same fact twice is what made this page
// loud.
// ---------------------------------------------------------
const CELL_X = "first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5";

function StatRow({
  stat, current, previous, history, labels,
}: {
  stat: StatDef;
  current: Metrics;
  previous: Metrics;
  history: Metrics[];
  labels: string[];
}) {
  const value = stat.read(current);
  const before = stat.read(previous);

  return (
    <tr className="border-t border-line-soft first:border-t-0">
      <th scope="row" className={cn("py-2.5 pr-3 text-left align-middle font-normal", CELL_X)}>
        <div className="text-[14px] font-medium leading-5 text-ink">{stat.label}</div>
        <div className="text-[13px] leading-[18px] text-ink-3 tnum">{stat.detail(current)}</div>
      </th>
      <td className={cn("px-2 py-2.5 align-middle", CELL_X)}>
        <Sparkline
          values={history.map(stat.read)}
          labels={labels}
          format={stat.format}
          width={72}
          className="ml-auto max-sm:w-12"
        />
      </td>
      <td className={cn("whitespace-nowrap px-2 py-2.5 text-right align-middle", CELL_X)}>
        <Delta value={value - before} previous={before} format={stat.format} />
      </td>
      <td className={cn("whitespace-nowrap py-2.5 pl-2 text-right align-middle", CELL_X)}>
        <span className={cn("display-serif text-[22px] leading-none tnum", value ? "text-ink" : "text-ink-3")}>
          {stat.format(value)}
        </span>
      </td>
    </tr>
  );
}

export function Recap({
  period, weekStartDay, onGoToCurrent,
}: {
  period: Period;
  weekStartDay: number;
  onGoToCurrent: () => void;
}) {
  const src = useMetricSource();
  const { current, previous, history, labels } = useRecap(period, weekStartDay);
  const { open: more, setOpen: setMore } = useFold("humoyun.review.recapMore");
  const moreId = React.useId();

  if (period.phase === "future") {
    return <BookedPreview period={period} src={src} weekStartDay={weekStartDay} onGoToCurrent={onGoToCurrent} />;
  }

  const lead = STATS.slice(0, LEAD_COUNT);
  const rest = STATS.slice(LEAD_COUNT);
  const row = (stat: StatDef) => (
    <StatRow
      key={stat.key}
      stat={stat}
      current={current}
      previous={previous}
      history={history}
      labels={labels}
    />
  );
  const head = "h-9 border-b border-line text-[12px] font-normal text-ink-3";

  return (
    <Section id="review-recap">
      <Card title="Recap" meta={measurementNote(period)}>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th scope="col" className={cn(head, "pr-3 text-left", CELL_X)}>Measure</th>
              <th scope="col" className={cn(head, "px-2 text-right", CELL_X)}>
                <span className="max-sm:hidden">Last {history.length} {SCOPE_NOUN[period.scope]}s</span>
                <span className="sm:hidden">Trend</span>
              </th>
              <th scope="col" className={cn(head, "whitespace-nowrap px-2 text-right", CELL_X)}>
                <span className="max-sm:hidden">vs {labels[labels.length - 2] ?? "before"}</span>
                <span className="sm:hidden">Change</span>
              </th>
              <th scope="col" className={cn(head, "whitespace-nowrap pl-2 text-right", CELL_X)}>
                {period.title}
              </th>
            </tr>
          </thead>
          <tbody>{lead.map(row)}</tbody>
          {/* The rest are one click away, not gone. */}
          <tbody id={moreId} hidden={!more} className="border-t border-line-soft">
            {more && rest.map(row)}
          </tbody>
        </table>
        <FooterToggle open={more} onToggle={() => setMore(!more)} controls={moreId}>
          {more ? (
            "Fewer numbers"
          ) : (
            <>
              <span className="font-medium text-ink">{rest.length} more</span>
              {/* Naming all of them would run past the row it has to fit on. */}
              {" "}· {rest.slice(0, 3).map((s) => s.label.toLowerCase()).join(", ")} and others
            </>
          )}
        </FooterToggle>
      </Card>
    </Section>
  );
}

// ---------------------------------------------------------
// A period that has not started has nothing to measure — so it shows what is
// already on the calendar instead of pretending the numbers mean something.
// ---------------------------------------------------------
function BookedPreview({
  period, src, weekStartDay, onGoToCurrent,
}: {
  period: Period;
  src: MetricSource;
  weekStartDay: number;
  onGoToCurrent: () => void;
}) {
  const booked = React.useMemo(() => {
    const inRange = new Set(period.days);
    const scoped = src.tasks.filter(
      (t) => !!t.date && inRange.has(t.date) && !t.parent_id && t.status !== "dropped",
    );
    const minutes = scoped.reduce((sum, t) => sum + plannedMinutes(t), 0);
    const habits = habitTally(period.days, src.habits, src.habitLogs, weekStartDay);
    return {
      tasks: scoped.length,
      timed: scoped.filter((t) => t.start_min != null).length,
      minutes,
      reading: scoped.filter((t) => t.book_id).length,
      habitsDue: habits.due,
      busiest: period.days
        .map((d) => ({ date: d, n: scoped.filter((t) => t.date === d).length }))
        .sort((a, b) => b.n - a.n)[0],
    };
  }, [period.days, src, weekStartDay]);

  return (
    <Section id="review-recap">
      <Card
        title="Not started yet"
        meta={measurementNote(period)}
        action={
          <Button size="sm" variant="secondary" onClick={onGoToCurrent}>
            Back to this {SCOPE_NOUN[period.scope]}
          </Button>
        }
        footer={
          booked.busiest && booked.busiest.n > 0 ? (
            <CardFooter>
              Heaviest day so far:{" "}
              <span className="font-medium text-ink">{formatDate(booked.busiest.date)}</span>, with{" "}
              <span className="font-medium text-ink">{booked.busiest.n}</span> {plural(booked.busiest.n, "task")}.
            </CardFooter>
          ) : undefined
        }
      >
        <p className={cn("max-w-[62ch] pb-3 text-[14px] leading-relaxed text-ink-2", CARD_PX)}>
          {period.title} {period.relative.toLowerCase().startsWith("starts") ? period.relative.toLowerCase() : "has not started"}.
          {" "}
          {booked.tasks
            ? `${booked.tasks} ${plural(booked.tasks, "task")} already booked.`
            : "Nothing is booked yet."}
          {" "}
          A review measures what happened — until then this is a plan, not a record.
        </p>

        <dl className={cn(CARD_ROWS, "border-t border-line-soft")}>
          {[
            { label: "Booked", value: String(booked.tasks), sub: `${booked.timed} timed` },
            { label: "Planned time", value: formatHours(booked.minutes), sub: "from durations" },
            { label: "Habits due", value: String(booked.habitsDue), sub: `across ${period.days.length} days` },
            { label: "Reading blocks", value: String(booked.reading), sub: booked.reading ? "scheduled" : "none yet" },
          ].map((cell) => (
            <div key={cell.label} className={cn("flex min-h-14 items-center gap-3 py-2", CARD_PX)}>
              <dt className="min-w-0 flex-1">
                <div className="text-[14px] font-medium leading-5 text-ink">{cell.label}</div>
                <div className="text-[13px] leading-[18px] text-ink-3 tnum">{cell.sub}</div>
              </dt>
              <dd className="display-serif shrink-0 text-[22px] leading-none text-ink tnum">{cell.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </Section>
  );
}

/** Shared by the summary builder so the text and the tiles never disagree. */
export function statLines(m: Metrics, previous?: Metrics): string[] {
  return STATS.map((s) => {
    const value = s.format(s.read(m));
    const delta = previous ? s.read(m) - s.read(previous) : 0;
    const chip = !previous || delta === 0 ? "even" : `${delta > 0 ? "+" : "-"}${s.format(Math.abs(delta))}`;
    return `- ${s.label}: ${value} (${chip}) — ${s.detail(m)}`;
  });
}

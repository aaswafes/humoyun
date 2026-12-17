"use client";

import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { addDays, diffDays, formatDate, formatDuration, toISO, todayISO, yearOf } from "@/lib/date";
import { MEDIA_KIND_LABELS, type Media, type Task } from "@/lib/types";
import { Progress } from "@/components/ui/primitives";
import { MediaCover } from "./media-cover";

// =========================================================
// What a ticked watch block is worth.
//
// The shelf, this table and the insights strip all answer questions about the
// same history — "how many episodes did I actually get through" — so it is
// measured once here and passed down, rather than each surface re-scanning the
// task list.
//
// Everything below counts what happened. `episodes_per_day` is the plan; it
// never feeds a projection.
// =========================================================

/** How many days of history a pace is averaged over. */
export const WATCH_WINDOW = 28;

export interface WatchDay {
  date: string;
  episodes: number;
  minutes: number;
}

export const episodesOf = (t: Task): number =>
  t.episode_from != null && t.episode_to != null
    ? Math.max(0, t.episode_to - t.episode_from + 1)
    : 0;

export const isDoneWatching = (t: Task): boolean =>
  t.kind === "watching" && t.status === "done" && !!t.media_id;

/** The day a block counts for: the day it was planned, falling back to the tick. */
export function watchedDay(t: Task): string | null {
  if (t.date) return t.date;
  if (t.completed_at) return toISO(new Date(t.completed_at));
  return null;
}

/**
 * Watch history for every title, bucketed by day in one pass.
 *
 * Minutes come from the block when it carries a duration, and from the title's
 * runtime otherwise — a film watched outside the scheduler still counts its
 * hour and a half.
 */
export function watchDaysIndex(tasks: Task[], items: Media[]): Map<string, WatchDay[]> {
  const runtime = new Map(items.map((m) => [m.id, m.runtime_min ?? 0]));
  const out = new Map<string, Map<string, WatchDay>>();

  for (const t of tasks) {
    if (!isDoneWatching(t)) continue;
    const day = watchedDay(t);
    if (!day) continue;
    const id = t.media_id as string;
    const episodes = episodesOf(t);
    const minutes = t.duration_min ?? (runtime.get(id) ?? 0) * episodes;

    let byDay = out.get(id);
    if (!byDay) { byDay = new Map(); out.set(id, byDay); }
    const row = byDay.get(day);
    if (row) {
      row.episodes += episodes;
      row.minutes += minutes;
    } else {
      byDay.set(day, { date: day, episodes, minutes });
    }
  }

  const sorted = new Map<string, WatchDay[]>();
  for (const [id, byDay] of out) {
    sorted.set(id, [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)));
  }
  return sorted;
}

/** Every day anything was watched, episodes and minutes pooled across titles. */
export function mergeWatchDays(index: Map<string, WatchDay[]>): WatchDay[] {
  const byDate = new Map<string, WatchDay>();
  for (const days of index.values()) {
    for (const d of days) {
      const row = byDate.get(d.date);
      if (row) {
        row.episodes += d.episodes;
        row.minutes += d.minutes;
      } else {
        byDate.set(d.date, { ...d });
      }
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Days in a row ending today — or yesterday, while today is still open. */
export function watchStreak(days: WatchDay[], upTo = todayISO()): { current: number; best: number } {
  const set = new Set(days.map((d) => d.date));
  if (!set.size) return { current: 0, best: 0 };

  let cursor = set.has(upTo) ? upTo : addDays(upTo, -1);
  let current = 0;
  while (set.has(cursor) && current < 3650) { current++; cursor = addDays(cursor, -1); }

  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d.date ? run + 1 : 1;
    if (run > best) best = run;
    prev = d.date;
  }
  return { current, best };
}

/** Episodes and minutes inside a 'yyyy-MM' month. */
export function monthWatched(days: WatchDay[], month: string): {
  episodes: number; minutes: number; activeDays: number;
} {
  let episodes = 0;
  let minutes = 0;
  let activeDays = 0;
  for (const d of days) {
    if (d.date.slice(0, 7) !== month) continue;
    episodes += d.episodes;
    minutes += d.minutes;
    activeDays++;
  }
  return { episodes, minutes, activeDays };
}

export interface WatchPace {
  /** episodes per calendar day across the window — the number projections use */
  perDay: number;
  /** days with anything watched at all */
  activeDays: number;
  /** first..today inclusive, the denominator behind the honest rate */
  spanDays: number;
  episodes: number;
  minutes: number;
  lastWatched: string | null;
}

export const EMPTY_WATCH_PACE: WatchPace = {
  perDay: 0, activeDays: 0, spanDays: 0, episodes: 0, minutes: 0, lastWatched: null,
};

/**
 * Averages over the last `window` days, or over the whole history if it is
 * shorter — a series started three days ago should not be judged against 28.
 */
export function watchPace(days: WatchDay[], window = WATCH_WINDOW, today = todayISO()): WatchPace {
  if (!days.length) return EMPTY_WATCH_PACE;

  const first = days[0].date;
  const from = diffDays(today, first) + 1 > window ? addDays(today, -(window - 1)) : first;
  const recent = days.filter((d) => d.date >= from && d.date <= today);
  const last = days[days.length - 1].date;
  if (!recent.length) return { ...EMPTY_WATCH_PACE, lastWatched: last };

  const episodes = recent.reduce((s, d) => s + d.episodes, 0);
  const minutes = recent.reduce((s, d) => s + d.minutes, 0);
  const spanDays = Math.max(1, diffDays(today, from) + 1);

  return {
    perDay: episodes / spanDays,
    activeDays: recent.length,
    spanDays,
    episodes,
    minutes,
    lastWatched: last,
  };
}

/**
 * The media table carries no finished_at, so the last ticked watch block dates
 * the finish; a title watched outside the scheduler falls back to updated_at.
 */
export function finishedOn(item: Media, tasks: Task[]): string {
  let last: string | null = null;
  for (const t of tasks) {
    if (t.media_id !== item.id || !isDoneWatching(t)) continue;
    const day = watchedDay(t);
    if (day && (!last || day > last)) last = day;
  }
  return last ?? toISO(new Date(item.updated_at));
}

export function finishedInYear(
  items: Media[], tasks: Task[], year = yearOf(todayISO()),
): Media[] {
  return items.filter((m) => m.status === "finished" && yearOf(finishedOn(m, tasks)) === year);
}

/** "6 Sep", or "6 Sep 2027" once it leaves this year. */
export function shortDate(iso: string): string {
  return formatDate(iso, { weekday: false, year: yearOf(iso) !== yearOf(todayISO()) });
}

/** "1.4" / "3" — never a bare "1.42857". */
export const round1 = (n: number): number => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

// =========================================================
// Rows
// =========================================================

export type MediaSortKey =
  | "title" | "creator" | "kind" | "genre" | "topic"
  | "episodes" | "progress" | "pace" | "finish";
export type SortDir = "asc" | "desc";

export interface MediaRow {
  item: Media;
  /** A film is a one-episode title: every pacing number below is meaningless. */
  isFilm: boolean;
  watched: number;
  total: number;
  progress: number;   // 0..1
  /** measured episodes a day, 0 when there is no history — always 0 for a film */
  perDay: number;
  /** projected finish for a series, the day it is booked for a film */
  finish: string | null;
}

export function buildMediaRows(items: Media[], history: Map<string, WatchDay[]>): MediaRow[] {
  const today = todayISO();
  return items.map((item) => {
    const total = Math.max(1, item.total_episodes);
    const watched = Math.max(0, Math.min(item.current_episode, total));
    const isFilm = item.total_episodes <= 1;
    const planned = item.end_date && item.end_date >= today ? item.end_date : null;

    if (isFilm) {
      // A film has no pace and no projection — only the evening it is booked for.
      const booked = item.start_date && item.start_date >= today ? item.start_date : planned;
      return {
        item, isFilm, watched, total,
        progress: watched >= total ? 1 : 0,
        perDay: 0,
        finish: item.status === "finished" ? null : booked,
      };
    }

    const pace = watchPace(history.get(item.id) ?? [], WATCH_WINDOW, today);
    const remaining = Math.max(0, total - watched);
    const projected = remaining === 0
      ? null
      : pace.perDay > 0
        ? addDays(today, Math.max(1, Math.ceil(remaining / pace.perDay)))
        : null;

    return {
      item, isFilm, watched, total,
      progress: watched / total,
      perDay: pace.perDay,
      // A finished series has no future; the plan stands in until history exists.
      finish: item.status === "finished" ? null : projected ?? planned,
    };
  });
}

/** Nulls always sink, whichever way the column is pointing. */
function compare(a: MediaRow, b: MediaRow, key: MediaSortKey): number {
  switch (key) {
    case "title": return (a.item.title || "").localeCompare(b.item.title || "");
    // "~" sorts after every letter, so unfiled titles settle at the bottom
    // rather than heading the list under a blank heading.
    case "creator": return (a.item.creator || "~").localeCompare(b.item.creator || "~");
    case "kind": return MEDIA_KIND_LABELS[a.item.kind].localeCompare(MEDIA_KIND_LABELS[b.item.kind]);
    case "genre": return (a.item.genre || "~").localeCompare(b.item.genre || "~");
    case "topic": return (a.item.topic || "~").localeCompare(b.item.topic || "~");
    case "episodes": return a.total - b.total;
    case "progress": return a.progress - b.progress;
    case "pace": return a.perDay - b.perDay;
    case "finish":
      if (!a.finish && !b.finish) return 0;
      if (!a.finish) return 1;
      if (!b.finish) return -1;
      return a.finish.localeCompare(b.finish);
  }
}

export function sortMediaRows(rows: MediaRow[], key: MediaSortKey, dir: SortDir): MediaRow[] {
  const out = [...rows].sort((a, b) => compare(a, b, key));
  // Nulls were pushed to the end by compare; flipping would drag them to the top.
  if (dir === "desc") {
    const missing = (r: MediaRow) => (key === "finish" ? !r.finish : false);
    const present = out.filter((r) => !missing(r)).reverse();
    return [...present, ...out.filter(missing)];
  }
  return out;
}

// =========================================================
// Table
// =========================================================

// The ledger. Column headers are 12px sentence case; numbers sit right in
// tnum. A runtime is a length, not a time of day, so it is a sans figure in
// tnum like the other numbers: B keeps mono for clock times. Status is a word
// in ink-3, never a coloured dot: on this shelf nothing but "now" earns a
// colour.
const COLUMNS: {
  key: MediaSortKey | null; label: string; numeric?: boolean; hideBelow?: string;
  /** the breakpoints at which this column is the last one showing */
  end?: string;
}[] = [
  { key: "title", label: "Title" },
  { key: "creator", label: "Creator", hideBelow: "sm:table-cell" },
  { key: "kind", label: "Kind", hideBelow: "lg:table-cell" },
  { key: "genre", label: "Genre", hideBelow: "xl:table-cell" },
  // There is no status sort: the filter above the table already splits by it.
  { key: null, label: "Status", hideBelow: "md:table-cell" },
  { key: "episodes", label: "Episodes", numeric: true, hideBelow: "sm:table-cell" },
  { key: "progress", label: "Progress", numeric: true, end: "max-md:pr-5" },
  { key: "pace", label: "Pace", numeric: true, hideBelow: "md:table-cell", end: "md:max-lg:pr-5" },
  { key: "finish", label: "Finish", numeric: true, hideBelow: "lg:table-cell", end: "pr-5" },
];

export const MEDIA_STATUS_LABEL: Record<Media["status"], string> = {
  watching: "Watching", planned: "Planned", finished: "Finished",
  paused: "Paused", dropped: "Dropped",
};

/** A film says "Watched", a series says "Finished" — same status, different word. */
export const statusWord = (item: Media): string =>
  item.status === "finished" && item.total_episodes <= 1 ? "Watched" : MEDIA_STATUS_LABEL[item.status];

const Dash = () => <span className="text-ink-4">—</span>;

/**
 * The first cell carries the card's 20px edge; the rest share 12px gutters.
 * The trailing edge is set per column (`end` below), because which column is
 * last changes as narrower screens drop columns.
 */
export const LEDGER_CELL = "px-3 first:pl-5";

/** One sortable column header. Shared with the YouTube ledger. */
export function LedgerHeader<K extends string>({
  label, sortKey, numeric, hideBelow, end, sort, dir, onSort,
}: {
  label: React.ReactNode;
  sortKey: K | null;
  numeric?: boolean;
  hideBelow?: string;
  end?: string;
  sort: K;
  dir: SortDir;
  onSort: (key: K) => void;
}) {
  const active = sortKey !== null && sort === sortKey;
  return (
    <th
      scope="col"
      aria-sort={sortKey === null ? undefined : active ? (dir === "asc" ? "ascending" : "descending") : "none"}
      className={cn(
        LEDGER_CELL, "h-9 whitespace-nowrap text-[12px] font-normal text-ink-3",
        numeric && "text-right",
        hideBelow && `hidden ${hideBelow}`,
        end,
      )}
    >
      {sortKey === null ? label : (
        <button
          type="button"
          onClick={() => onSort(sortKey)}
          className={cn(
            "relative -mx-1 inline-flex h-7 cursor-pointer items-center gap-1 rounded-sm px-1 touch-hit [--touch-hit:-8px_-2px]",
            "transition-colors duration-150",
            active ? "text-ink" : "hover:text-ink",
            numeric && "flex-row-reverse",
          )}
        >
          {label}
          {active
            ? (dir === "asc" ? <ChevronUp className="size-3" aria-hidden /> : <ChevronDown className="size-3" aria-hidden />)
            : <ChevronDown className="size-3 opacity-0" aria-hidden />}
        </button>
      )}
    </th>
  );
}

/** The small poster at the head of a ledger row. */
export function LedgerThumb({ item }: { item: Media }) {
  return (
    <div className="w-6 shrink-0 [&:has(.aspect-video)]:w-10">
      <MediaCover item={item} className="shadow-sm" />
    </div>
  );
}

export function MediaTable({
  rows, sort, dir, onSort, onOpen, className,
}: {
  rows: MediaRow[];
  sort: MediaSortKey;
  dir: SortDir;
  onSort: (key: MediaSortKey) => void;
  onOpen: (item: Media) => void;
  className?: string;
}) {
  return (
    // A wide ledger scrolls inside its own card; the page never widens.
    <div className={cn("overflow-x-auto overscroll-x-contain rounded-lg border border-line bg-raised", className)}>
      <table className="w-full border-collapse text-left sm:min-w-[640px]">
        {/* A caption may not be wrapped, so it carries the hiding styles itself. */}
        <caption
          className="absolute size-px overflow-hidden whitespace-nowrap [clip-path:inset(50%)]"
          style={{ clip: "rect(0 0 0 0)", margin: -1, padding: 0, border: 0 }}
        >
          Every title on the shelf, with progress, measured pace and projected finish date.
          Films are a single sitting, so their episode, progress and pace cells read as a dash.
        </caption>
        <thead>
          <tr className="border-b border-line">
            {COLUMNS.map((col) => (
              <LedgerHeader<MediaSortKey>
                key={col.label}
                label={col.label}
                sortKey={col.key}
                numeric={col.numeric}
                hideBelow={col.hideBelow}
                end={col.end}
                sort={sort}
                dir={dir}
                onSort={onSort}
              />
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map(({ item, isFilm, watched, total, progress, perDay, finish }) => (
            <tr
              key={item.id}
              className="border-t border-line-soft transition-colors duration-150 first:border-t-0 hover:bg-hover"
            >
              {/* The title takes what the other columns leave, and truncates
                  inside it (`max-w-0`), so a long title never pushes the
                  numbers out of the card on a phone. A ledger row is 56px or
                  44px; a poster stands as tall as two lines, so every row
                  here is 56, like the books ledger, and the 20px title line
                  keeps a row with a second line from growing past it. */}
              <td className={cn(LEDGER_CELL, "h-14 w-full max-w-0 py-2")}>
                <div className="flex min-w-0 items-center gap-3">
                  <LedgerThumb item={item} />
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpen(item)}
                      className="relative block max-w-full cursor-pointer truncate text-left text-[14px] leading-5 font-medium text-ink underline-offset-2 hover:underline touch-hit [--touch-hit:-6px_-4px]"
                    >
                      {item.title || "Untitled"}
                    </button>
                    {/* What the hidden columns would say, so a phone loses nothing. */}
                    <p className="flex min-w-0 items-baseline gap-1 truncate text-[13px] text-ink-3">
                      <span className="truncate sm:hidden">{item.creator || "Unknown creator"}</span>
                      {item.series && (
                        <span className="truncate"><span aria-hidden className="sm:hidden">· </span>{item.series}</span>
                      )}
                      {isFilm && item.runtime_min ? (
                        <span className="shrink-0">
                          <span aria-hidden className={item.series ? "" : "sm:hidden"}>· </span>
                          <span className="tnum">{formatDuration(item.runtime_min)}</span>
                        </span>
                      ) : null}
                      <span className="shrink-0 md:hidden">
                        <span aria-hidden className={item.series || (isFilm && item.runtime_min) ? "" : "sm:hidden"}>· </span>
                        {statusWord(item)}
                      </span>
                    </p>
                  </div>
                </div>
              </td>

              <td className={cn(LEDGER_CELL, "hidden max-w-[200px] truncate text-[14px] text-ink-2 sm:table-cell")}>
                {item.creator || <Dash />}
              </td>

              <td className={cn(LEDGER_CELL, "hidden text-[14px] text-ink-2 lg:table-cell")}>
                {MEDIA_KIND_LABELS[item.kind]}
              </td>

              {/* Genre carries the topic under it: two facets, one column, so
                  the table does not grow a column per facet. */}
              <td className={cn(LEDGER_CELL, "hidden max-w-[200px] xl:table-cell")}>
                <p className="truncate text-[14px] text-ink-2">{item.genre || <Dash />}</p>
                {item.topic && <p className="truncate text-[13px] text-ink-3">{item.topic}</p>}
              </td>

              <td className={cn(LEDGER_CELL, "hidden whitespace-nowrap text-[14px] text-ink-3 md:table-cell")}>
                {statusWord(item)}
              </td>

              {/* A film is one sitting. "1" would read as a count worth tracking. */}
              <td className={cn(LEDGER_CELL, "hidden text-right text-[14px] text-ink-2 tnum sm:table-cell")}>
                {isFilm ? <Dash /> : total.toLocaleString()}
              </td>

              <td className={cn(LEDGER_CELL, "max-md:pr-5")}>
                {isFilm ? (
                  <div className="text-right text-[14px]"><Dash /></div>
                ) : (
                  <div className="flex items-center justify-end gap-2.5">
                    <Progress value={progress * 100} height={2} className="hidden w-14 sm:block" />
                    <span className="whitespace-nowrap text-right text-[14px] text-ink-2 tnum">
                      {watched}<span className="text-ink-3">/{total}</span>
                    </span>
                  </div>
                )}
              </td>

              <td className={cn(LEDGER_CELL, "hidden whitespace-nowrap text-right text-[14px] tnum md:table-cell md:max-lg:pr-5")}>
                {isFilm || perDay <= 0
                  ? <Dash />
                  : <span className="text-ink-2">{round1(perDay)} ep/d</span>}
              </td>

              <td className={cn(LEDGER_CELL, "hidden whitespace-nowrap pr-5 text-right text-[14px] tnum lg:table-cell")}>
                {finish ? <span className="text-ink-2">{shortDate(finish)}</span> : <Dash />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

"use client";

import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { diffDays, todayISO } from "@/lib/date";
import type { Book } from "@/lib/types";
import { Progress } from "@/components/ui/primitives";
import { paceStats, projectFinish, type ReadDay } from "./pace";
import { shortDate } from "./plan";

export type SortKey =
  | "title" | "author" | "genre" | "topic" | "series"
  | "pages" | "progress" | "pace" | "daysLeft" | "finish";
export type SortDir = "asc" | "desc";

export interface TableRow {
  book: Book;
  progress: number;      // 0..1
  perDay: number;
  finish: string | null;
  daysLeft: number | null;
  series: string | undefined;
}

// Pages and progress used to be two columns that said one thing twice; the
// progress cell now reads "84 of 296", which is both. Sorting by length is
// still in the toolbar's sort menu.
const COLUMNS: { key: SortKey; label: string; numeric?: boolean; hideBelow?: string }[] = [
  { key: "title", label: "Title" },
  { key: "author", label: "Author", hideBelow: "sm:table-cell" },
  { key: "genre", label: "Genre", hideBelow: "lg:table-cell" },
  { key: "progress", label: "Progress", numeric: true },
  { key: "pace", label: "Pace", numeric: true, hideBelow: "md:table-cell" },
  { key: "daysLeft", label: "Days left", numeric: true, hideBelow: "md:table-cell" },
  { key: "finish", label: "Finish", numeric: true, hideBelow: "lg:table-cell" },
];

// The first and last cells carry the card's 20px edge (16px on the phone).
const EDGE_L = "pl-5 max-md:pl-4";
const EDGE_R = "pr-5 max-md:pr-4";

const STATUS_LABEL: Record<Book["status"], string> = {
  reading: "Reading", planned: "Planned", finished: "Finished",
  paused: "Paused", dropped: "Dropped",
};

export function buildRows(
  books: Book[], history: Map<string, ReadDay[]>, series: Record<string, string>,
): TableRow[] {
  const today = todayISO();
  return books.map((book) => {
    const total = Math.max(1, book.total_pages);
    const read = Math.max(0, Math.min(book.current_page, total));
    const pace = paceStats(history.get(book.id) ?? []);
    const projection = projectFinish(book, pace, today);
    // A finished book has no future; fall back to the plan when there is no history.
    const finish = book.status === "finished"
      ? null
      : projection.finish ?? (book.end_date && book.end_date >= today ? book.end_date : null);
    return {
      book,
      progress: read / total,
      perDay: pace.perDay,
      finish,
      daysLeft: finish ? diffDays(finish, today) : null,
      series: series[book.id],
    };
  });
}

/** Nulls always sink, whichever way the column is pointing. */
function compare(a: TableRow, b: TableRow, key: SortKey): number {
  switch (key) {
    case "title": return (a.book.title || "").localeCompare(b.book.title || "");
    case "author": return (a.book.author || "~").localeCompare(b.book.author || "~");
    // "~" sorts after every letter, so unfiled books settle at the bottom
    // rather than heading the list under a blank heading.
    case "genre": return (a.book.genre || "~").localeCompare(b.book.genre || "~");
    case "topic": return (a.book.topic || "~").localeCompare(b.book.topic || "~");
    case "series":
      return (a.book.series || a.series || "~").localeCompare(b.book.series || b.series || "~");
    case "pages": return a.book.total_pages - b.book.total_pages;
    case "progress": return a.progress - b.progress;
    case "pace": return a.perDay - b.perDay;
    case "daysLeft":
      if (a.daysLeft == null && b.daysLeft == null) return 0;
      if (a.daysLeft == null) return 1;
      if (b.daysLeft == null) return -1;
      return a.daysLeft - b.daysLeft;
    case "finish":
      if (!a.finish && !b.finish) return 0;
      if (!a.finish) return 1;
      if (!b.finish) return -1;
      return a.finish.localeCompare(b.finish);
  }
}

export function sortRows(rows: TableRow[], key: SortKey, dir: SortDir): TableRow[] {
  const out = [...rows].sort((a, b) => compare(a, b, key));
  // Nulls were pushed to the end by compare; flipping would drag them to the top.
  if (dir === "desc") {
    const missing = (r: TableRow) => (key === "finish" ? !r.finish : key === "daysLeft" ? r.daysLeft == null : false);
    const present = out.filter((r) => !missing(r)).reverse();
    return [...present, ...out.filter(missing)];
  }
  return out;
}

/**
 * Every book as a ledger: a white card, 12px column headers that sort, 56px
 * rows on line-soft rules, numbers right-aligned in tabular figures. The
 * book's tint is an 8px dot; its status is a word, not a colour.
 */
export function BooksTable({
  rows, sort, dir, onSort, onOpen, className,
}: {
  rows: TableRow[];
  sort: SortKey;
  dir: SortDir;
  onSort: (key: SortKey) => void;
  onOpen: (book: Book) => void;
  className?: string;
}) {
  return (
    // A wide table scrolls inside its own box; the page never widens.
    <div className={cn("overflow-x-auto overscroll-x-contain rounded-lg border border-line bg-raised", className)}>
      <table className="w-full border-collapse text-left sm:min-w-[600px]">
        {/* A caption may not be wrapped, so it carries the hiding styles itself. */}
        <caption
          className="absolute size-px overflow-hidden whitespace-nowrap [clip-path:inset(50%)]"
          style={{ clip: "rect(0 0 0 0)", margin: -1, padding: 0, border: 0 }}
        >
          Every book on the shelf, with progress, measured pace and projected finish date.
        </caption>
        <thead>
          <tr className="border-b border-line">
            {COLUMNS.map((col, i) => {
              const active = sort === col.key;
              return (
                <th
                  key={col.key}
                  scope="col"
                  aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : "none"}
                  className={cn(
                    "h-9 px-3 font-normal",
                    i === 0 && EDGE_L,
                    i === COLUMNS.length - 1 && EDGE_R,
                    // the last column visible on a phone is Progress
                    col.key === "progress" && "max-md:pr-4",
                    // and Days left between md and lg
                    col.key === "daysLeft" && "max-lg:pr-5",
                    col.hideBelow && `hidden ${col.hideBelow}`,
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSort(col.key)}
                    className={cn(
                      "-mx-1 inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-sm px-1 text-[12px] cursor-pointer transition-colors",
                      active ? "text-ink" : "text-ink-3 hover:text-ink",
                      col.numeric && "w-full justify-end",
                    )}
                  >
                    {col.label}
                    {active
                      ? (dir === "asc" ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />)
                      : <ChevronDown className="size-3 opacity-0" aria-hidden />}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody>
          {rows.map(({ book, progress, perDay, finish, daysLeft, series }) => {
            const total = Math.max(1, book.total_pages);
            const read = Math.max(0, Math.min(book.current_page, total));
            return (
              // The title's button stretches over the whole row, so a click
              // anywhere opens the book while the row itself stays a row.
              <tr key={book.id} className="relative border-t border-line-soft transition-colors first:border-t-0 hover:bg-hover">
                <td className={cn("h-14 max-w-0 py-2 pr-3 max-sm:w-full sm:w-[34%]", EDGE_L)}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden
                      className={cn(`tint-${book.color}`, "size-2 shrink-0 rounded-full")}
                      style={{ background: "var(--tint)" }}
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpen(book)}
                        // On a phone the title shares the row with Progress
                        // alone, so it may take two lines rather than "The Prag…".
                        className="block max-w-full truncate text-left text-[14px] font-medium leading-5 text-ink cursor-pointer after:absolute after:inset-0 max-sm:line-clamp-2 max-sm:whitespace-normal"
                      >
                        {book.title || "Untitled"}
                      </button>
                      <span className="block truncate text-[13px] text-ink-3">
                        {STATUS_LABEL[book.status]}
                        {/* Author has its own column from sm up. */}
                        {book.author && <span className="sm:hidden"> · {book.author}</span>}
                        {series && ` · ${series}`}
                      </span>
                    </div>
                  </div>
                </td>

                <td className="hidden max-w-[220px] truncate px-3 py-2 text-[14px] text-ink-2 sm:table-cell">
                  {book.author || <span className="text-ink-3">—</span>}
                </td>

                {/* Genre carries the topic beneath it — two facets, one column,
                    so the table does not grow a column per facet. */}
                <td className="hidden max-w-[200px] px-3 py-2 lg:table-cell">
                  <span className={cn("block truncate text-[14px]", book.genre ? "text-ink-2" : "text-ink-3")}>
                    {book.genre || "—"}
                  </span>
                  {book.topic && <span className="block truncate text-[13px] text-ink-3">{book.topic}</span>}
                </td>

                <td className="px-3 py-2 max-md:pr-4">
                  <div className="ml-auto flex w-[128px] flex-col items-end gap-1.5 max-sm:w-[92px]">
                    <span className="text-[13px] text-ink-2 tnum">
                      {read.toLocaleString()} <span className="text-ink-3">of {total.toLocaleString()}</span>
                    </span>
                    <Progress
                      value={progress * 100}
                      height={2}
                      className="w-full"
                    />
                  </div>
                </td>

                <td className="hidden px-3 py-2 text-right text-[14px] tnum md:table-cell">
                  {perDay > 0
                    ? <span className="text-ink-2">{perDay >= 10 ? Math.round(perDay) : Math.round(perDay * 10) / 10} pp/d</span>
                    : <span className="text-ink-3">—</span>}
                </td>

                <td className="hidden px-3 py-2 text-right text-[14px] tnum md:table-cell max-lg:pr-5">
                  {daysLeft == null
                    ? <span className="text-ink-3">—</span>
                    : <span className={cn(daysLeft < 0 ? "text-warn" : "text-ink-2")}>{daysLeft}</span>}
                </td>

                <td className={cn("hidden py-2 pl-3 text-right text-[14px] tnum lg:table-cell", EDGE_R)}>
                  {finish
                    ? <span className="text-ink-2">{shortDate(finish)}</span>
                    : <span className="text-ink-3">—</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

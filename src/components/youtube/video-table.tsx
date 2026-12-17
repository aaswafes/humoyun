"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { MEDIA_KIND_LABELS, type Media } from "@/lib/types";
import { Progress } from "@/components/ui/primitives";
import { VisuallyHidden } from "@/components/ui/form";
import { formatDuration } from "@/lib/date";
import {
  LEDGER_CELL, LedgerHeader, LedgerThumb, round1, shortDate, statusWord,
  type MediaRow, type SortDir,
} from "@/components/watch/media-table";
import { OpenOnYoutube } from "./youtube-link";

// =========================================================
// Rows are built by the watch surface (buildMediaRows) — the history maths is
// identical for a playlist and a series, and two copies of it would drift.
// Sorting is not shared: this shelf sorts by channel, which the films shelf
// has no column for.
// =========================================================

export type VideoSortKey =
  | "title" | "channel" | "kind" | "genre" | "topic"
  | "videos" | "progress" | "pace" | "finish" | "added";

/** Nulls always sink, whichever way the column is pointing. */
function compare(a: MediaRow, b: MediaRow, key: VideoSortKey): number {
  switch (key) {
    case "title": return (a.item.title || "").localeCompare(b.item.title || "");
    // "~" sorts after every letter, so unfiled titles settle at the bottom
    // rather than heading the list under a blank heading.
    case "channel": return (a.item.channel || "~").localeCompare(b.item.channel || "~");
    case "kind": return MEDIA_KIND_LABELS[a.item.kind].localeCompare(MEDIA_KIND_LABELS[b.item.kind]);
    case "genre": return (a.item.genre || "~").localeCompare(b.item.genre || "~");
    case "topic": return (a.item.topic || "~").localeCompare(b.item.topic || "~");
    case "videos": return a.total - b.total;
    case "progress": return a.progress - b.progress;
    case "pace": return a.perDay - b.perDay;
    // Oldest first, like every other ascending column. The shelf opens on this
    // key pointing down, which is what makes it a watch-later list.
    case "added": return (a.item.created_at || "").localeCompare(b.item.created_at || "");
    case "finish":
      if (!a.finish && !b.finish) return 0;
      if (!a.finish) return 1;
      if (!b.finish) return -1;
      return a.finish.localeCompare(b.finish);
  }
}

export function sortVideoRows(rows: MediaRow[], key: VideoSortKey, dir: SortDir): MediaRow[] {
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
// Table — the films ledger's twin: the same header, cells and thumbnail, with
// a channel column and a link out at the end of each row.
// =========================================================

const COLUMNS: {
  key: VideoSortKey | null; label: string; numeric?: boolean; hideBelow?: string; end?: string;
}[] = [
  { key: "title", label: "Title" },
  { key: "channel", label: "Channel", hideBelow: "sm:table-cell" },
  { key: "kind", label: "Kind", hideBelow: "lg:table-cell" },
  { key: "genre", label: "Genre", hideBelow: "xl:table-cell" },
  // There is no status sort: the filter above the table already splits by it.
  { key: null, label: "Status", hideBelow: "md:table-cell" },
  { key: "videos", label: "Videos", numeric: true, hideBelow: "sm:table-cell" },
  { key: "progress", label: "Progress", numeric: true },
  { key: "pace", label: "Pace", numeric: true, hideBelow: "md:table-cell" },
  { key: "finish", label: "Finish", numeric: true, hideBelow: "lg:table-cell" },
];

const Dash = () => <span className="text-ink-4">—</span>;

export function VideoTable({
  rows, sort, dir, onSort, onOpen, className,
}: {
  rows: MediaRow[];
  sort: VideoSortKey;
  dir: SortDir;
  onSort: (key: VideoSortKey) => void;
  onOpen: (item: Media) => void;
  className?: string;
}) {
  return (
    // A wide ledger scrolls inside its own card; the page never widens.
    <div className={cn("overflow-x-auto overscroll-x-contain rounded-lg border border-line bg-raised", className)}>
      <table className="w-full border-collapse text-left sm:min-w-[680px]">
        {/* A caption may not be wrapped, so it carries the hiding styles itself. */}
        <caption
          className="absolute size-px overflow-hidden whitespace-nowrap [clip-path:inset(50%)]"
          style={{ clip: "rect(0 0 0 0)", margin: -1, padding: 0, border: 0 }}
        >
          Every video and playlist on the shelf, with progress, measured pace and projected finish
          date. A single video is one sitting, so its count, progress and pace cells read as a dash.
        </caption>
        <thead>
          <tr className="border-b border-line">
            {COLUMNS.map((col) => (
              <LedgerHeader<VideoSortKey>
                key={col.label}
                label={col.label}
                sortKey={col.key}
                numeric={col.numeric}
                hideBelow={col.hideBelow}
                sort={sort}
                dir={dir}
                onSort={onSort}
              />
            ))}
            {/* The link column has nothing to sort by, so it carries no button.
                It is always the last column, so it alone holds the card's edge. */}
            <th scope="col" className="w-12 pr-3">
              <VisuallyHidden>Link</VisuallyHidden>
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.map(({ item, isFilm: single, watched, total, progress, perDay, finish }) => (
            <tr
              key={item.id}
              className="border-t border-line-soft transition-colors duration-150 first:border-t-0 hover:bg-hover"
            >
              {/* The title takes what the other columns leave, and truncates
                  inside it (`max-w-0`), so a long title never pushes the
                  numbers out of the card on a phone. A ledger row is 56px or
                  44px. A 16:9 thumbnail is shorter than two lines, so a row
                  with a one-line title is 44, until the Genre column (xl)
                  stacks the topic under the genre and makes every row two
                  lines: 56. The 20px title line keeps a two-line title from
                  growing past it. */}
              <td className={cn(LEDGER_CELL, "h-11 w-full max-w-0 py-2 xl:h-14")}>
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
                      <span className="truncate sm:hidden">{item.channel || "No channel"}</span>
                      {item.series && (
                        <span className="truncate"><span aria-hidden className="sm:hidden">· </span>{item.series}</span>
                      )}
                      {single && item.runtime_min ? (
                        <span className="shrink-0">
                          <span aria-hidden className={item.series ? "" : "sm:hidden"}>· </span>
                          <span className="tnum">{formatDuration(item.runtime_min)}</span>
                        </span>
                      ) : null}
                      <span className="shrink-0 md:hidden">
                        <span aria-hidden className={item.series || (single && item.runtime_min) ? "" : "sm:hidden"}>· </span>
                        {statusWord(item)}
                      </span>
                    </p>
                  </div>
                </div>
              </td>

              <td className={cn(LEDGER_CELL, "hidden max-w-[200px] truncate text-[14px] text-ink-2 sm:table-cell")}>
                {item.channel || <Dash />}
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

              {/* One video is one sitting. "1" would read as a count worth tracking. */}
              <td className={cn(LEDGER_CELL, "hidden text-right text-[14px] text-ink-2 tnum sm:table-cell")}>
                {single ? <Dash /> : total.toLocaleString()}
              </td>

              <td className={LEDGER_CELL}>
                {single ? (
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

              <td className={cn(LEDGER_CELL, "hidden whitespace-nowrap text-right text-[14px] tnum md:table-cell")}>
                {single || perDay <= 0
                  ? <Dash />
                  : <span className="text-ink-2">{round1(perDay)} vid/d</span>}
              </td>

              <td className={cn(LEDGER_CELL, "hidden whitespace-nowrap text-right text-[14px] tnum lg:table-cell")}>
                {finish ? <span className="text-ink-2">{shortDate(finish)}</span> : <Dash />}
              </td>

              <td className="pl-1 pr-3 text-right">
                {item.url
                  ? <OpenOnYoutube url={item.url} title={item.title} />
                  : <VisuallyHidden>No link saved</VisuallyHidden>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

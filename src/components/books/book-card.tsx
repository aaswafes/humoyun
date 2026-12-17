"use client";

import * as React from "react";
import { Pause } from "lucide-react";
import { cn } from "@/lib/cn";
import { DRAG_OK } from "@/components/ui/drag";
import type { Book } from "@/lib/types";
import { Progress } from "@/components/ui/primitives";
import { BookCover } from "./book-cover";
import { RatingStars } from "@/components/shelf/fields";
import { shortDate } from "./plan";

export interface BookCardMeta {
  /** measured pages a day, 0 when there is no history yet */
  perDay: number;
  /** honest projected finish, or the plan's end date as a fallback */
  finish: string | null;
  /** the day a paused book comes back */
  resumeDate?: string;
  series?: string;
  /** an unfinished reading block sits on today */
  dueToday?: boolean;
}

function rate(perDay: number): string {
  return `${perDay >= 10 ? Math.round(perDay) : Math.round(perDay * 10) / 10} pp/d`;
}

/**
 * The quiet half of the progress line: what the book is doing besides being
 * on page X. A paused book says when it is back, a reading one how fast it is
 * going and when that lands it on the last page.
 */
function sideNote(book: Book, meta: BookCardMeta | undefined, read: number, total: number): string {
  if (book.status === "paused") {
    return meta?.resumeDate ? `Back ${shortDate(meta.resumeDate)}` : "Paused";
  }
  if (book.status === "dropped") return "Dropped";
  if (book.status === "finished") return `${total.toLocaleString()} pages`;
  if (read === 0) return "Not started";

  const bits: string[] = [];
  if (meta && meta.perDay > 0) bits.push(rate(meta.perDay));
  if (meta?.finish) bits.push(shortDate(meta.finish));
  return bits.join(" · ");
}

/**
 * One book on the shelf: a 56px cover beside its title, author and where the
 * bookmark is. The cover used to be the whole card, a full column wide; it is
 * a thumbnail now, so the words do the work and a shelf of forty books fits
 * on a screen. Progress is ink, because the cover already carries the tint.
 */
export function BookCard({
  book, meta, onOpen,
}: {
  book: Book;
  meta?: BookCardMeta;
  onOpen: (book: Book) => void;
}) {
  const total = Math.max(1, book.total_pages);
  const read = Math.max(0, Math.min(book.current_page, total));
  const finished = book.status === "finished";
  const resting = book.status === "paused" || book.status === "dropped";
  const unstarted = read === 0 && !finished;

  // Author and series are one identity line rather than two stacked greys.
  const identity = [book.author || "Unknown author", meta?.series].filter(Boolean).join(" · ");
  const note = sideNote(book, meta, read, total);

  return (
    <button
      type="button"
      {...DRAG_OK}
      onClick={() => onOpen(book)}
      className={cn(
        "group/book flex h-full w-full items-start gap-3.5 px-5 py-4 text-left cursor-pointer max-md:px-4",
        "transition-colors duration-150 hover:bg-hover",
      )}
    >
      <div className="w-14 shrink-0">
        <BookCover title={book.title} tint={book.color} coverUrl={book.cover_url} dim={resting} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col self-stretch">
        <div className="flex min-w-0 items-start gap-2">
          <p className="min-w-0 flex-1 truncate text-[14px] font-medium leading-5 text-ink">
            {book.title || "Untitled"}
          </p>
          {meta?.dueToday && !resting && !finished && (
            <span
              className="inline-flex h-5 shrink-0 items-center rounded-sm bg-hover px-1.5 text-[12px] font-medium text-ink-2"
              title="A reading block is due today"
            >
              Today
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-[13px] text-ink-3" title={identity}>{identity}</p>

        <div className="mt-auto pt-2">
          <div className="flex min-w-0 items-center justify-between gap-3 text-[12.5px] leading-4 tnum">
            {finished ? (
              book.rating
                ? <RatingStars value={book.rating} size={11} className="-ml-0.5" />
                : <span className="text-ink-3">Not rated</span>
            ) : unstarted ? (
              <span className="text-ink-3">{total.toLocaleString()} pages</span>
            ) : (
              <span className="shrink-0 text-ink-2">
                Page {read.toLocaleString()} of {total.toLocaleString()}
              </span>
            )}
            {note && (
              <span className="inline-flex min-w-0 items-center gap-1 text-ink-3">
                {book.status === "paused" && <Pause className="size-3 shrink-0" aria-hidden />}
                <span className="truncate">{note}</span>
              </span>
            )}
          </div>
          {!finished && !unstarted && (
            <Progress value={read} max={total} height={2} className="mt-2" />
          )}
        </div>
      </div>
    </button>
  );
}

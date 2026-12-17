"use client";

import * as React from "react";
import { Pause } from "lucide-react";
import { cn } from "@/lib/cn";
import { DRAG_OK } from "@/components/ui/drag";
import { formatDuration } from "@/lib/date";
import type { Media } from "@/lib/types";
import { Progress } from "@/components/ui/primitives";
import { MediaCover } from "./media-cover";
import { round1, shortDate, statusWord } from "./media-table";
import { RatingStars } from "@/components/shelf/fields";

export interface MediaCardMeta {
  /** measured episodes a day, 0 when there is no history yet */
  perDay: number;
  /** projected finish for a series, the evening a film is booked for */
  finish: string | null;
  /** an unfinished watch block sits on today */
  dueToday?: boolean;
}

/**
 * The quiet half of the progress line: what the title is doing besides being
 * on episode X. A series in progress says how fast it is going and when that
 * lands it on the finale; a film says the evening it is booked for.
 */
function sideNote(item: Media, meta: MediaCardMeta | undefined, isFilm: boolean): string {
  if (item.status === "paused" || item.status === "dropped") return statusWord(item);
  if (item.status === "finished") return "";
  if (isFilm) return meta?.finish ? shortDate(meta.finish) : "";

  const bits: string[] = [];
  if (meta && meta.perDay > 0) bits.push(`${round1(meta.perDay)} ep/d`);
  if (meta?.finish) bits.push(shortDate(meta.finish));
  return bits.join(" · ");
}

/**
 * One title on the shelf: a 56px poster beside its title, creator and where
 * the bookmark is. It is built like a book on the Books shelf — same tile,
 * same rules between tiles, same progress line — so the three Consumption
 * shelves read as one family. The poster used to be the whole card, a full
 * column wide; now the words do the work. Progress is ink, because the poster
 * already carries the tint.
 *
 * The tile draws no box of its own: the shelf card around it does, and rules
 * between tiles are the shelf's to draw.
 */
export function MediaCard({
  item, meta, onOpen,
}: {
  item: Media;
  meta?: MediaCardMeta;
  onOpen: (item: Media) => void;
}) {
  const total = Math.max(1, item.total_episodes);
  const watched = Math.max(0, Math.min(item.current_episode, total));
  const isFilm = item.total_episodes <= 1;
  const finished = item.status === "finished";
  const resting = item.status === "paused" || item.status === "dropped";
  const unstarted = watched === 0 && !finished;

  // Creator and series are one identity line rather than two stacked greys.
  const identity = [item.creator || "Unknown creator", item.series].filter(Boolean).join(" · ");
  const note = sideNote(item, meta, isFilm);

  return (
    <button
      type="button"
      {...DRAG_OK}
      onClick={() => onOpen(item)}
      className={cn(
        "group/media flex h-full w-full cursor-pointer items-start gap-3.5 px-5 py-4 text-left max-md:px-4",
        "transition-colors duration-150 hover:bg-hover",
      )}
    >
      <div className="w-14 shrink-0">
        <MediaCover item={item} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col self-stretch">
        <div className="flex min-w-0 items-start gap-2">
          <p className="min-w-0 flex-1 truncate text-[14px] font-medium leading-5 text-ink">
            {item.title || "Untitled"}
          </p>
          {meta?.dueToday && !resting && !finished && (
            <span
              className="inline-flex h-5 shrink-0 items-center rounded-sm bg-hover px-1.5 text-[12px] font-medium text-ink-2"
              title="A watch block is due today"
            >
              Today
            </span>
          )}
        </div>
        <p className="mt-0.5 truncate text-[13px] text-ink-3" title={identity}>{identity}</p>

        <div className="mt-auto pt-2">
          <div className="flex min-w-0 items-center justify-between gap-3 text-[12.5px] leading-4 tnum">
            {finished ? (
              item.rating
                ? <RatingStars value={item.rating} size={11} className="-ml-0.5" />
                : <span className="text-ink-3">{isFilm ? "Watched" : `${total} episodes`}</span>
            ) : isFilm ? (
              // A film has no episode maths at all: its state is a word and
              // its length is the number that means something. A length is
              // not a clock time, so it keeps the row's sans figures.
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="text-ink-2">{statusWord(item)}</span>
                {item.runtime_min ? (
                  <span className="text-ink-3">{formatDuration(item.runtime_min)}</span>
                ) : null}
              </span>
            ) : unstarted ? (
              <span className="text-ink-3">{total} episodes</span>
            ) : (
              <span className="shrink-0 text-ink-2">Episode {watched} of {total}</span>
            )}
            {note && (
              <span className="inline-flex min-w-0 items-center gap-1 text-ink-3">
                {item.status === "paused" && <Pause className="size-3 shrink-0" aria-hidden />}
                <span className="truncate">{note}</span>
              </span>
            )}
          </div>
          {/* Never a bar for a one-episode title: it would only ever read
              empty or full, and "1 of 1" says nothing. */}
          {!isFilm && !finished && !unstarted && (
            <Progress value={watched} max={total} height={2} className="mt-2" />
          )}
        </div>
      </div>
    </button>
  );
}

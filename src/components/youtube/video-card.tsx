"use client";

import * as React from "react";
import { Pause } from "lucide-react";
import { cn } from "@/lib/cn";
import { DRAG_OK } from "@/components/ui/drag";
import { formatDuration } from "@/lib/date";
import type { Media } from "@/lib/types";
import { Progress } from "@/components/ui/primitives";
import { VisuallyHidden } from "@/components/ui/form";
import { MediaCover } from "@/components/watch/media-cover";
import { round1, shortDate, statusWord } from "@/components/watch/media-table";
import { RatingStars } from "@/components/watch/watch-fields";
import { OpenOnYoutube } from "./youtube-link";

export interface VideoCardMeta {
  /** measured videos a day, 0 when there is no history yet */
  perDay: number;
  /** projected finish for a playlist, the evening a single video is booked for */
  finish: string | null;
  /** an unfinished watch block sits on today */
  dueToday?: boolean;
}

/**
 * The quiet half of the progress line: what the video is doing besides being
 * on number X. A playlist in progress says how fast it is going and when that
 * lands it on the last video; a single video says the evening it is booked for.
 */
function sideNote(item: Media, meta: VideoCardMeta | undefined, single: boolean): string {
  if (item.status === "paused" || item.status === "dropped") return statusWord(item);
  if (item.status === "finished") return "";
  if (single) return meta?.finish ? shortDate(meta.finish) : "";

  const bits: string[] = [];
  if (meta && meta.perDay > 0) bits.push(`${round1(meta.perDay)} vid/d`);
  if (meta?.finish) bits.push(shortDate(meta.finish));
  return bits.join(" · ");
}

/**
 * The shelf tile: the films tile's twin (and so the book's), with a 16:9
 * thumbnail in place of a poster and a link out to YouTube.
 *
 * It differs from the films tile in one structural way: a video carries a
 * link, and a link inside a button is a nesting bug. So the tile is a plain
 * container, its hit area is a labelled overlay button that comes first in the
 * tab order, and the link sits above that overlay.
 */
export function VideoCard({
  item, meta, onOpen,
}: {
  item: Media;
  meta?: VideoCardMeta;
  onOpen: (item: Media) => void;
}) {
  const total = Math.max(1, item.total_episodes);
  const watched = Math.max(0, Math.min(item.current_episode, total));
  const single = item.total_episodes <= 1;
  const finished = item.status === "finished";
  const resting = item.status === "paused" || item.status === "dropped";
  const unstarted = watched === 0 && !finished;

  // Channel and series are one identity line rather than two stacked greys.
  const identity = [item.channel || "No channel", item.series].filter(Boolean).join(" · ");
  const note = sideNote(item, meta, single);

  return (
    <div
      className={cn(
        "group relative flex h-full w-full items-start gap-3.5 px-5 py-4 text-left max-md:px-4",
        "transition-colors duration-150 hover:bg-hover has-[>button:focus-visible]:bg-hover",
      )}
    >
      {/* First in the DOM so the tile is reached before the link it contains. */}
      <button
        type="button"
        {...DRAG_OK}
        onClick={() => onOpen(item)}
        className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-offset-[-2px]!"
      >
        <VisuallyHidden>{`Open ${item.title || "Untitled"}`}</VisuallyHidden>
      </button>

      <div className="w-20 shrink-0 pt-0.5">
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
          {/* Above the tile's own hit area: a sibling of the overlay button,
              never inside it. Quiet until wanted, but never hidden from the
              keyboard, and never hidden at all where there is no hover. */}
          {item.url && (
            <OpenOnYoutube
              url={item.url}
              title={item.title}
              className={cn(
                "z-20 -my-1 -mr-1.5 shrink-0",
                "opacity-0 transition-opacity duration-200 ease-[var(--ease-out-apple)]",
                "group-hover:opacity-100 focus-visible:opacity-100 touch:opacity-100",
              )}
            />
          )}
        </div>
        <p className="mt-0.5 truncate text-[13px] text-ink-3" title={identity}>{identity}</p>

        <div className="mt-auto pt-2">
          <div className="flex min-w-0 items-center justify-between gap-3 text-[12.5px] leading-4 tnum">
            {finished ? (
              item.rating
                ? <RatingStars value={item.rating} size={11} className="-ml-0.5" />
                : <span className="text-ink-3">{single ? "Watched" : `${total} videos`}</span>
            ) : single ? (
              // A single video has no counting to do: its state is a word and
              // its length is the number that means something. A length is
              // not a clock time, so it keeps the row's sans figures.
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="text-ink-2">{statusWord(item)}</span>
                {item.runtime_min ? (
                  <span className="text-ink-3">{formatDuration(item.runtime_min)}</span>
                ) : null}
              </span>
            ) : unstarted ? (
              <span className="text-ink-3">{total} videos</span>
            ) : (
              <span className="shrink-0 text-ink-2">Video {watched} of {total}</span>
            )}
            {note && (
              <span className="inline-flex min-w-0 items-center gap-1 text-ink-3">
                {item.status === "paused" && <Pause className="size-3 shrink-0" aria-hidden />}
                <span className="truncate">{note}</span>
              </span>
            )}
          </div>
          {/* Never a bar for a one-video title: it would only ever read empty
              or full, and "1 of 1" says nothing. */}
          {!single && !finished && !unstarted && (
            <Progress value={watched} max={total} height={2} className="mt-2" />
          )}
        </div>
      </div>
    </div>
  );
}

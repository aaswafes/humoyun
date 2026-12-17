"use client";

import * as React from "react";
import { Clapperboard, ListVideo, MonitorPlay, Sparkles, Tv } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Media, MediaKind } from "@/lib/types";

const GLYPH: Record<MediaKind, React.ComponentType<{ className?: string }>> = {
  film: Clapperboard,
  youtube: MonitorPlay,
  playlist: ListVideo,
  anime: Sparkles,
  series: Tv,
};

/** YouTube artwork is a 16:9 frame; a film or a show is a 2:3 poster. */
export const isVideoKind = (kind: MediaKind): boolean => kind === "youtube" || kind === "playlist";

/**
 * A title needs a face. With no artwork we draw one: the soft tint fills it, a
 * thin bar in the tint runs along the top, and the kind glyph says film, anime
 * or video at a glance. `cover_url` wins whenever the user has supplied real
 * artwork.
 *
 * The face is drawn small almost everywhere (a 44px poster on the shelf, 24px
 * in the ledger, 34px in the calendar rail), so what it shows is decided by
 * its own width, not by the caller: below 88px only the glyph, centred; from
 * 88px up, as in the sheet, the title in plain Geist with the glyph in the
 * corner. Words are never set in the display face, which is for numbers.
 */
export function MediaCover({ item, className }: { item: Media; className?: string }) {
  // Remember which URL failed rather than a bare boolean, so a new URL retries itself.
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  const url = item.cover_url;
  const showArt = !!url && brokenUrl !== url;
  const Glyph = GLYPH[item.kind] ?? Clapperboard;
  // Titles the user has set aside recede rather than shouting from the shelf.
  const dim = item.status === "paused" || item.status === "dropped";

  return (
    <div
      className={cn(
        `tint-${item.color}`,
        "@container relative isolate w-full overflow-hidden rounded-sm shadow-sm",
        isVideoKind(item.kind) ? "aspect-video" : "aspect-[2/3]",
        "transition-opacity duration-200 ease-[var(--ease-out-apple)]",
        dim && "opacity-60",
        className,
      )}
      style={{ background: showArt ? "var(--hover)" : "var(--tint-soft)" }}
    >
      {showArt ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote posters, no image loader configured
        <img
          src={url as string}
          alt=""
          onError={() => setBrokenUrl(url as string)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <>
          <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: "var(--tint)" }} />
          {/* The glyph is texture on the poster, not a status, so it stays in the tint. */}
          <span
            aria-hidden
            className="absolute inset-0 grid place-items-center opacity-60 @min-[88px]:hidden"
            style={{ color: "var(--tint-ink)" }}
          >
            <Glyph className="size-3.5" />
          </span>
          <span
            aria-hidden
            className="absolute right-2 top-2.5 hidden opacity-50 @min-[88px]:block"
            style={{ color: "var(--tint-ink)" }}
          >
            <Glyph className="size-3.5" />
          </span>
          <div className="absolute inset-0 hidden items-end p-2.5 @min-[88px]:flex">
            <span
              className={cn(
                "text-[13px] font-medium leading-[1.25] tracking-[-0.01em]",
                isVideoKind(item.kind) ? "line-clamp-2" : "line-clamp-3",
              )}
              style={{ color: "var(--tint-ink)" }}
            >
              {item.title || "Untitled"}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import { Clapperboard, ListVideo, MonitorPlay, Sparkles, Tv } from "lucide-react";
import { cn } from "@/lib/cn";
import { CoverFace } from "@/components/shelf/cover-face";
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
 * A title's face, drawn with the shelf-wide recipe (CoverFace) so films,
 * YouTube and books read as one set: a grey face, the tint as a thin top bar,
 * and the kind glyph (film, anime, video…) in ink-4. `cover_url` wins whenever
 * the user has supplied artwork.
 *
 * The face is drawn small almost everywhere (a 56px poster on the shelf, 24px
 * in the ledger, 34px in the calendar rail), so CoverFace decides by its own
 * width: below 88px only the glyph, from 88px up (the sheet) the title too.
 */
export function MediaCover({ item, className }: { item: Media; className?: string }) {
  const video = isVideoKind(item.kind);
  return (
    <CoverFace
      tint={item.color}
      title={item.title}
      coverUrl={item.cover_url}
      glyph={GLYPH[item.kind] ?? Clapperboard}
      // Titles the user has set aside recede rather than shouting from the shelf.
      dim={item.status === "paused" || item.status === "dropped"}
      titleLines={video ? 2 : 3}
      className={cn(video ? "aspect-video" : "aspect-[2/3]", className)}
    />
  );
}

"use client";

import { Book } from "lucide-react";
import { cn } from "@/lib/cn";
import { CoverFace } from "@/components/shelf/cover-face";
import type { Tint } from "@/lib/types";

/**
 * A book's face, drawn with the shelf-wide recipe (CoverFace) so books, films
 * and YouTube read as one set: a grey face, the tint as a thin top bar, a book
 * glyph in ink-4. `cover_url` wins whenever the user has supplied artwork.
 *
 * Covers are thumbnails (56px on the shelf, 64px in the sheet), so the title
 * is only printed when asked (`showTitle`, as in the add dialog's preview) or
 * once the cover is wide enough to read it.
 */
export function BookCover({
  title, tint, coverUrl, className, titleClassName, dim, showTitle = false,
}: {
  title: string;
  tint: Tint;
  coverUrl?: string | null;
  className?: string;
  titleClassName?: string;
  /** paused / dropped books recede a little */
  dim?: boolean;
  /** print the title on a drawn cover at any width */
  showTitle?: boolean;
}) {
  return (
    <CoverFace
      tint={tint}
      title={title}
      coverUrl={coverUrl}
      glyph={Book}
      dim={dim}
      showTitle={showTitle}
      titleLines={4}
      className={cn("aspect-[2/3]", className)}
      titleClassName={titleClassName}
    />
  );
}

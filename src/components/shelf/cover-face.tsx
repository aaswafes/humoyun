"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import type { Tint } from "@/lib/types";

/**
 * The one cover recipe every shelf shares (books, films, YouTube), so the
 * three read as one set.
 *
 * With no artwork the face is the grey hover layer, not the tint: B keeps
 * tints small ("never a large tinted fill"), and a row of pastel blocks was
 * the loudest thing on the page, worse still as murky slabs in dark. The tint
 * survives as a 3px bar along the top, the same edge on every kind, and the
 * kind glyph sits on the face in ink-4 because it is decoration, not text.
 * Real artwork, when the user has supplied it, replaces the face entirely.
 *
 * What the drawn face prints is decided by its own width (a container query),
 * not by the caller: below 88px only the centred glyph, since nothing across
 * a 40px board is readable and the title sits beside the cover anyway; from
 * 88px up, as in a sheet, the title in plain Geist with the glyph in the
 * corner. `showTitle` forces the title at any width, for previews whose whole
 * point is to show the typed title on the cover.
 */
export function CoverFace({
  tint, title, coverUrl, glyph: Glyph, dim, showTitle = false, titleLines = 3, className, titleClassName,
}: {
  tint: Tint;
  title: string;
  coverUrl?: string | null;
  glyph: React.ComponentType<{ className?: string }>;
  /** paused / dropped items recede a little */
  dim?: boolean;
  showTitle?: boolean;
  /** how many lines the printed title may take before it clamps */
  titleLines?: 2 | 3 | 4;
  /** the aspect ratio and size come from here */
  className?: string;
  titleClassName?: string;
}) {
  // Remember which URL failed rather than a bare boolean, so a new URL retries itself.
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  const showArt = !!coverUrl && brokenUrl !== coverUrl;
  const clamp = titleLines === 2 ? "line-clamp-2" : titleLines === 4 ? "line-clamp-4" : "line-clamp-3";

  return (
    <div
      className={cn(
        `tint-${tint}`,
        // shadow-sm is a 1px ring, not a drop: it gives the faint grey face an
        // edge on a white card without lifting it off the page.
        "@container relative isolate w-full overflow-hidden rounded-sm bg-hover shadow-sm",
        "transition-opacity duration-200 ease-[var(--ease-out-apple)]",
        dim && "opacity-60",
        className,
      )}
    >
      {showArt ? (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote covers, no image loader configured
        <img
          src={coverUrl as string}
          alt=""
          onError={() => setBrokenUrl(coverUrl as string)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <>
          <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: "var(--tint)" }} />
          <span
            aria-hidden
            className={cn(
              "absolute inset-0 place-items-center text-ink-4",
              showTitle ? "hidden" : "grid @min-[88px]:hidden",
            )}
          >
            <Glyph className="size-3.5" />
          </span>
          <span
            aria-hidden
            className={cn("absolute right-2 top-2.5 text-ink-4", showTitle ? "block" : "hidden @min-[88px]:block")}
          >
            <Glyph className="size-3.5" />
          </span>
          <div className={cn("absolute inset-0 items-end p-2", showTitle ? "flex" : "hidden @min-[88px]:flex @min-[88px]:p-2.5")}>
            <span
              className={cn(
                "text-[12px] font-medium leading-[1.25] text-ink-2 [overflow-wrap:anywhere] @min-[88px]:text-[13px] @min-[88px]:tracking-[-0.01em]",
                clamp,
                titleClassName,
              )}
            >
              {title || "Untitled"}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

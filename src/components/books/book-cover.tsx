"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import type { Tint } from "@/lib/types";

/**
 * A book needs a face. With no artwork we draw one: the tint's soft fill for
 * the board and its full colour for the spine. `cover_url` wins whenever the
 * user has supplied real artwork.
 *
 * Covers are thumbnails now — 56px on the shelf, 64px in the sheet — so the
 * drawn face only prints the title when asked (`showTitle`): at shelf size the
 * title sits beside the cover anyway, and anything that would fit across 40px
 * of board is too small to read. The title is set in the interface face; the
 * display face is Geist Mono now, and that is for numbers, not words.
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
  /** print the title on a drawn cover — only at sizes where it can be read */
  showTitle?: boolean;
}) {
  // Remember which URL failed rather than a bare boolean, so a new URL retries itself.
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  const showArt = !!coverUrl && brokenUrl !== coverUrl;

  return (
    <div
      className={cn(
        `tint-${tint}`,
        // shadow-sm is a 1px ring, not a drop: it gives a pale cover an edge
        // on a white card without lifting it off the page.
        "relative isolate aspect-[2/3] w-full overflow-hidden rounded-sm shadow-sm",
        "transition-opacity duration-200 ease-[var(--ease-out-apple)]",
        dim && "opacity-60",
        className,
      )}
      style={{ background: showArt ? "var(--hover)" : "var(--tint-soft)" }}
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
          <span aria-hidden className="absolute inset-y-0 left-0 w-[4px]" style={{ background: "var(--tint)" }} />
          {showTitle && (
            <div className="absolute inset-0 flex items-end p-2 pl-3">
              <span
                className={cn("line-clamp-4 text-[12px] font-medium leading-[1.25] [overflow-wrap:anywhere]", titleClassName)}
                style={{ color: "var(--tint-ink)" }}
              >
                {title || "Untitled"}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/cn";
import { VisuallyHidden } from "@/components/ui/form";
import { normalizeUrl, urlLabel } from "./youtube-url";

/**
 * The link out to the video itself.
 *
 * It is an anchor, not a button, because it navigates — and it is never nested
 * inside another control: on the shelf card the card's own hit area is a
 * sibling overlay, so this link sits above it rather than inside it.
 */
export function OpenOnYoutube({
  url, title, tone = "icon", className,
}: {
  url: string;
  /** what the link is for, so the label says more than "open" */
  title: string;
  tone?: "icon" | "pill";
  className?: string;
}) {
  const href = normalizeUrl(url);
  if (!href) return null;

  const label = `Open ${title || "this video"} on YouTube`;

  if (tone === "pill") {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer noopener"
        className={cn(
          // The kit's secondary button, as a link: it navigates, so it is an <a>.
          "relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md bg-control px-2.5 touch-hit",
          "text-[13px] font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-control-hover active:translate-y-px",
          className,
        )}
        title={urlLabel(url)}
      >
        <ExternalLink className="size-3.5 text-ink-3" aria-hidden />
        Open on YouTube
        <VisuallyHidden>{` — ${label}`}</VisuallyHidden>
      </a>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      aria-label={label}
      title="Open on YouTube"
      className={cn(
        // An IconButton in all but element: ink-3 glyph, ink on hover, and a
        // 44px fingertip area on touch without the glyph growing.
        "relative grid size-7 cursor-pointer place-items-center rounded-md text-ink-3 touch-hit",
        "transition-[background-color,color,transform] duration-150 hover:bg-hover hover:text-ink active:translate-y-px",
        className,
      )}
    >
      <ExternalLink className="size-3.5" aria-hidden />
    </a>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

// =========================================================
// The B card: white on the grey ground, a 1px line, no shadow at rest.
//
// Its header sits on one baseline: a 16px title, a 14px meta line in ink-3,
// and whatever belongs at the end (a stepper, a switch, an "All ›" link)
// pushed right. The body is rows and rules, never a second card inside the
// first. On a phone the padding drops from 20px to 16px; the meta stays on
// the title's baseline (the approved phone reference reads "Rest of today
// 4 to go"), and only a meta too long for the rest of the line wraps under
// the title, where it truncates if it is longer still.
//
// docs/design/B.md is the spec; docs/design/b/today.html is the reference.
// =========================================================

/** The card's side padding: 16px on a phone, 20px from md up. */
export const CARD_PX = "px-4 md:px-5";

/**
 * For rows that read --row-px, TaskRow among them: their hover and rules run
 * edge to edge while their text lines up with the card's title.
 */
export const CARD_ROW_PX = "[--row-px:16px] md:[--row-px:20px]";

/** Rows inside a card: a soft rule between two rows, none after the last. */
export const CARD_ROWS = "divide-y divide-line-soft";

/** The page grid: 12 columns with 12px between cards. */
export const GRID = "grid grid-cols-12 items-start gap-3";
/** The main column: 8 of 12 from 1180px, the whole row below that. */
export const MAIN = "col-span-12 min-w-0 min-[1180px]:col-span-8";
/** The side column: 4 of 12 from 1180px, under the main one below that. */
export const SIDE = "col-span-12 min-w-0 min-[1180px]:col-span-4";
/** A card that takes the whole row. */
export const FULL = "col-span-12 min-w-0";

export function Card({
  children, className, as: Tag = "section", ...rest
}: {
  children: React.ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
} & Omit<React.HTMLAttributes<HTMLElement>, "className" | "children">) {
  return (
    <Tag {...rest} className={cn("min-w-0 rounded-lg border border-line bg-raised", className)}>
      {children}
    </Tag>
  );
}

export function CardHeader({
  title, meta, end, endBelow, description, tone, className, titleId, as: Heading = "h2",
}: {
  title: React.ReactNode;
  /** One short fact beside the title: "8 left", "3 of 5". Counts in it go in ink. */
  meta?: React.ReactNode;
  /** Controls or an end link, pushed right. */
  end?: React.ReactNode;
  /**
   * "md": below md, `end` takes a line of its own under the title and meta,
   * from the left. For controls too wide to share a phone's line (a Segmented
   * and a stepper) without squeezing the meta into a column of words.
   */
  endBelow?: "md";
  /** A sentence under the title row, for cards that need to say what they are for. */
  description?: React.ReactNode;
  /** "danger" sets the title in the danger colour, for a destructive zone. */
  tone?: "danger";
  className?: string;
  titleId?: string;
  as?: "h2" | "h3";
}) {
  return (
    <header className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 pt-4", CARD_PX, className)}>
      <div className={cn("flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5", endBelow && "max-md:basis-full")}>
        {/* The meta gives way first, by dropping to the next line; a title
            longer than the whole line then wraps, as a folding card's does,
            rather than running out past the card's edge. */}
        <Heading
          id={titleId}
          className={cn(
            "text-[16px] font-medium tracking-[-0.01em]",
            tone === "danger" ? "text-danger" : "text-ink",
          )}
        >
          {title}
        </Heading>
        {meta != null && meta !== false && (
          // Beside the title when it fits. On a phone a long one wraps onto its
          // own line rather than losing its last fact to an ellipsis.
          <span className="min-w-0 max-w-full truncate text-[14px] text-ink-3 tnum max-md:whitespace-normal">{meta}</span>
        )}
      </div>
      {end && (
        // Beside the title, the controls are taller than its line and hang
        // 4px over and under it rather than pushing the row apart. On a line
        // of their own there is nothing to hang beside, so they sit in full.
        <div className={cn("flex shrink-0 items-center gap-1", endBelow ? "md:-my-1" : "-my-1")}>{end}</div>
      )}
      {description && (
        // Always its own line under the title row. The full basis sits on a
        // wrapper because a basis is clamped by max-width: on the <p> itself,
        // the 62ch measure let a sentence slip up beside a short title.
        <div className="-mt-1 basis-full">
          <p className="max-w-[62ch] text-[14px] leading-relaxed text-ink-3">{description}</p>
        </div>
      )}
    </header>
  );
}

/**
 * The label over a group of rows or a board column: "Overdue", "This
 * month 3". B gives every group label one style: 12px regular ink-3, sentence
 * case, with its count in tnum. The style is fixed and the level is not: a
 * board's columns are the page's sections, so they are h2s under its h1.
 */
export function GroupLabel({
  children, count, end, className, as: Tag = "h3", id, title,
}: {
  children: React.ReactNode;
  count?: React.ReactNode;
  /**
   * Something small pushed right: a "Reschedule all", a fold chevron. A group
   * that folds ends with an IconButton size="sm", labelled "Show …"/"Hide …"
   * with aria-expanded, holding a ChevronDown that turns over (rotate-180)
   * while open.
   */
  end?: React.ReactNode;
  className?: string;
  as?: "h2" | "h3" | "h4" | "div";
  id?: string;
  /** A hover hint for the whole label, such as the hours a part of the day covers. */
  title?: string;
}) {
  return (
    <div title={title} className={cn("flex min-w-0 items-center gap-2 text-[12px] leading-4 text-ink-3", className)}>
      <Tag id={id} className="min-w-0 truncate font-normal">
        {children}
        {count != null && count !== false && <span className="ml-1.5 tnum">{count}</span>}
      </Tag>
      {end && <div className="ml-auto flex shrink-0 items-center gap-1">{end}</div>}
    </div>
  );
}

/** The quiet last line of a card: words in ink-3, the counts in ink. */
export function CardFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("border-t border-line-soft pb-4 pt-3.5 text-[13px] leading-5 text-ink-3 tnum", CARD_PX, className)}>
      {children}
    </div>
  );
}

const END_LINK =
  "relative inline-flex h-7 shrink-0 items-center gap-0.5 rounded-md px-1.5 text-[14px] font-medium text-ink " +
  "cursor-pointer transition-colors duration-150 hover:bg-hover touch-hit";

/**
 * The end of a card's header or footer: "All ›", "Plan ›", "Show ›". A link
 * when it goes somewhere, a button when it acts in place.
 */
export function EndLink({
  href, onClick, children, className, ...aria
}: {
  href?: string;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
  "aria-expanded"?: boolean;
  "aria-controls"?: string;
  "aria-label"?: string;
}) {
  const inner = (
    <>
      {children}
      <ChevronRight className="size-3.5 text-ink-3" aria-hidden />
    </>
  );
  if (href) {
    return (
      <Link href={href} onClick={onClick} className={cn(END_LINK, className)} {...aria}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cn(END_LINK, className)} {...aria}>
      {inner}
    </button>
  );
}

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
// first. On a phone the padding drops from 20px to 16px and the meta wraps
// under the title instead of losing its last fact to an ellipsis.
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
  title, meta, end, className, titleId, as: Heading = "h2",
}: {
  title: React.ReactNode;
  /** One short fact beside the title: "8 left", "3 of 5". Counts in it go in ink. */
  meta?: React.ReactNode;
  /** Controls or an end link, pushed right. */
  end?: React.ReactNode;
  className?: string;
  titleId?: string;
  as?: "h2" | "h3";
}) {
  return (
    <header className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 pt-4", CARD_PX, className)}>
      <div className="flex min-w-0 flex-1 items-baseline gap-x-2.5 max-md:flex-col max-md:gap-y-0.5">
        <Heading id={titleId} className="shrink-0 text-[16px] font-medium tracking-[-0.01em] text-ink">
          {title}
        </Heading>
        {meta != null && meta !== false && (
          <span className="min-w-0 truncate text-[14px] text-ink-3 tnum max-md:whitespace-normal">{meta}</span>
        )}
      </div>
      {end && <div className="-my-1 flex shrink-0 items-center gap-1">{end}</div>}
    </header>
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

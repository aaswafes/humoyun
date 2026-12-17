"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

// =========================================================
// The B card, as Salah, Tahajjud and Qazo use it.
//
// A white card on the grey ground, a 1px border and no shadow. Its header
// sits on one baseline: a 16px title, a 14px meta line, and anything that
// belongs at the end (a stepper, a switch, an end link) pushed right. The
// body is rows and rules — never a second card inside the first.
// =========================================================

/** The grid every Salah tab lays its cards on: 12 columns, a 12px gap. */
export const GRID = "grid grid-cols-12 items-start gap-3";
/** The main column: 8 of 12 from 1180px, the whole row below that. */
export const MAIN = "col-span-12 min-w-0 min-[1180px]:col-span-8";
/** The secondary column: 4 of 12 from 1180px, stacked under the main one below. */
export const SIDE = "col-span-12 min-w-0 min-[1180px]:col-span-4";
/** A card that takes the whole row. */
export const FULL = "col-span-12 min-w-0";

export function Card({
  children, className, as: Tag = "section", ...rest
}: {
  children: React.ReactNode;
  className?: string;
  as?: "section" | "div";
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
  meta?: React.ReactNode;
  /** Controls or an end link, pushed right. They wrap under the title on a phone. */
  end?: React.ReactNode;
  className?: string;
  titleId?: string;
  as?: "h2" | "h3";
}) {
  return (
    <header className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-4 md:px-5", className)}>
      <div className="flex min-w-0 flex-1 items-baseline gap-x-2 max-md:flex-col max-md:gap-y-0.5">
        <Heading id={titleId} className="shrink-0 text-[16px] font-medium tracking-[-0.01em] text-ink">
          {title}
        </Heading>
        {/* On a phone the meta drops to its own line under the title and
            wraps there, rather than losing its last fact to an ellipsis or
            squeezing into the gap beside the end control. */}
        {meta != null && (
          <span className="min-w-0 truncate text-[14px] text-ink-3 max-md:whitespace-normal">{meta}</span>
        )}
      </div>
      {end && <div className="flex shrink-0 items-center gap-1">{end}</div>}
    </header>
  );
}

/** The quiet last line of a card: counts in ink, the rest in ink-3. */
export function CardFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("border-t border-line-soft px-4 py-3.5 text-[13px] text-ink-3 md:px-5", className)}>
      {children}
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { CARD_PX, CARD_ROW_PX, EndLink } from "@/components/ui/card";
import { FoldCard } from "@/components/ui/fold";

/**
 * A side card that folds, as Today's Reading does: the kit's folding card,
 * whose meta always states the section's value, so a folded card still
 * answers its question. Open, it shows its rows and an end link to the full
 * page. The folded state is remembered per card under `humoyun.today.`, so
 * the page opens the way you left it.
 */
export function RailCard({
  title, summary, foldKey, defaultOpen = false,
  accessory, href, hrefLabel, children, footer, className, tour,
}: {
  title: string;
  /** The card's meta. Always states its own value. */
  summary?: React.ReactNode;
  /** localStorage key, namespaced under `humoyun.today.` */
  foldKey: string;
  defaultOpen?: boolean;
  accessory?: React.ReactNode;
  href?: string;
  hrefLabel?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  tour?: string;
}) {
  return (
    <FoldCard
      title={title}
      meta={summary}
      storageKey={`humoyun.today.${foldKey}`}
      defaultOpen={defaultOpen}
      end={
        (accessory || href) && (
          <>
            {accessory}
            {href && (
              <EndLink href={href} aria-label={hrefLabel ?? `Open ${title}`}>
                Open
              </EndLink>
            )}
          </>
        )
      }
      keepMounted
      bodyClassName={CARD_ROW_PX}
      className={className}
      data-tour={tour}
    >
      <div className="pb-2">{children}</div>
      {footer && <div className={cn("border-t border-line-soft pb-4 pt-3", CARD_PX)}>{footer}</div>}
    </FoldCard>
  );
}

/** Compact empty state: the page-level EmptyState is far too tall for a side card. */
export function RailEmpty({
  children, action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-[var(--row-px,8px)] pb-2 pt-0.5">
      <p className="text-[14px] leading-relaxed text-ink-3">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** The action a side card's empty state offers: a secondary button. */
export function RailLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "relative inline-flex h-8 items-center gap-1.5 rounded-md bg-control px-3 text-[13px] font-medium text-ink",
        "cursor-pointer transition-[background-color,transform] duration-150 ease-[var(--ease-out-apple)]",
        "hover:bg-control-hover active:translate-y-px touch-hit [--touch-hit:-6px_-4px]",
      )}
    >
      {children}
      <ArrowRight className="size-3.5" aria-hidden />
    </Link>
  );
}

const ROW =
  "flex w-full items-center gap-3 px-[var(--row-px,8px)] py-2 text-left " +
  "transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover " +
  // The row is the target: a fingertip tall on touch.
  "min-h-11";

/**
 * A row that holds more than one control. Interactive elements never nest, so
 * a row with a checkbox *and* a button cannot itself be a button.
 */
export function RailItem({
  children, className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn(ROW, "group/item", className)}>{children}</div>;
}

/** The small print a card leaves behind: label on the left, number on the right. */
export function RailMeta({
  children, value, className,
}: {
  children: React.ReactNode;
  value?: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("flex items-baseline justify-between gap-2 text-[13px] text-ink-3 tnum", className)}>
      <span className="min-w-0 truncate">{children}</span>
      {value != null && <span className="shrink-0 font-medium text-ink">{value}</span>}
    </p>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { Card, CARD_PX, CARD_ROW_PX, EndLink } from "@/components/ui/card";
import { useFold } from "./fold";

/**
 * A side card that folds, as Today's Reading does. It is a B card whose
 * header is the toggle: the title, a meta line that always states the
 * section's value (so a folded card still answers its question), and a
 * chevron. Open, it shows its rows and an end link to the full page. The
 * folded state is remembered per card, so the page opens the way you left it.
 */
export function RailCard({
  title, summary, foldKey, defaultOpen = false,
  accessory, href, hrefLabel, children, footer, className, tour,
}: {
  /** Kept for callers; B draws no icon beside a card title. */
  icon?: React.ComponentType<{ className?: string }>;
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
  const { open, toggle } = useFold(foldKey, defaultOpen);
  const bodyId = React.useId();

  return (
    <Card className={className} data-tour={tour}>
      {/* B's folding card: the whole header is the toggle, the chevron sits
          at the far right and points down when open. The end link and any
          accessory sit outside the toggle, since buttons never nest. */}
      <header className={cn("flex items-center gap-2", CARD_PX, open ? "pt-4" : "py-4")}>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className="group relative flex min-h-8 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left touch-hit [--touch-hit:-6px_0px]"
        >
          <span className="flex min-w-0 flex-1 items-baseline gap-x-2.5 max-md:flex-col max-md:gap-y-0.5">
            <h2 className="shrink-0 text-[16px] font-medium tracking-[-0.01em] text-ink">{title}</h2>
            {summary && (
              <span className="min-w-0 truncate text-[14px] text-ink-3 tnum max-md:whitespace-normal">{summary}</span>
            )}
          </span>
          {!(open && (accessory || href)) && <FoldChevron open={open} />}
        </button>
        {open && (accessory || href) && (
          <div className="-my-1 flex shrink-0 items-center gap-1">
            {accessory}
            {href && (
              <EndLink href={href} aria-label={hrefLabel ?? `Open ${title}`}>
                Open
              </EndLink>
            )}
            <button
              type="button"
              onClick={toggle}
              aria-expanded={open}
              aria-controls={bodyId}
              aria-label={`Fold ${title}`}
              className="group relative grid size-7 cursor-pointer place-items-center rounded-md transition-colors duration-150 hover:bg-hover touch-hit"
            >
              <FoldChevron open={open} />
            </button>
          </div>
        )}
      </header>

      <div
        id={bodyId}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-[var(--ease-out-apple)] motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className={cn("min-h-0 overflow-hidden", CARD_ROW_PX)}>
          <div className="pb-2 pt-1.5">{children}</div>
          {footer && <div className={cn("border-t border-line-soft pb-4 pt-3", CARD_PX)}>{footer}</div>}
        </div>
      </div>
    </Card>
  );
}

/** The folding card's chevron: 16px ink-3, turning over when open, as on Stats and Settings. */
function FoldChevron({ open }: { open: boolean }) {
  return (
    <ChevronDown
      aria-hidden
      className={cn(
        "size-4 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)] group-hover:text-ink",
        open && "rotate-180",
      )}
    />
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

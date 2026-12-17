"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStoredBool, useStoredChoice } from "@/lib/use-stored";

// =========================================================
// Folded sections.
//
// Each Salah tab opens on what it is for. Everything else rests closed
// behind a single row that says what is inside, so the feature is one tap
// away rather than one glance away. Nothing is removed by folding — only its
// resting state changes.
// =========================================================

const NS = "humoyun.salah.";

/** Open/closed, remembered as "1"/"0". Read hydration-safely via lib/use-stored. */
export function useFold(key: string, defaultOpen = false): [boolean, (next: boolean) => void] {
  return useStoredBool(NS + key, defaultOpen);
}

/** The same memory for a choice inside a section — pass a stable `allowed`. */
export function useRemembered<T extends string>(
  key: string,
  fallback: T,
  allowed: readonly T[],
): [T, (next: T) => void] {
  return useStoredChoice(NS + key, fallback, allowed);
}

/**
 * One row: a title, the summary of what is inside, a chevron.
 *
 * As a `card` it is a B card whose header is the fold: a 16px title, its
 * summary in ink-3, and the body under a rule when open. Otherwise it is a
 * row on a rule inside a card that already exists — never a card in a card.
 */
export function Fold({
  id, title, summary, open, onOpenChange, children, level = "section", card = false, className, tour,
}: {
  id: string;
  title: string;
  /** Says what is inside, so a closed section is never a dead end. */
  summary: React.ReactNode;
  open: boolean;
  onOpenChange: (next: boolean) => void;
  children: React.ReactNode;
  level?: "section" | "sub";
  /** Draw it as a card of its own on the page's grid. */
  card?: boolean;
  className?: string;
  /** `data-tour` anchor for the header row, so a page tour can point at a closed fold. */
  tour?: string;
}) {
  const panelId = `salah-${id}-panel`;
  const sub = level === "sub";
  const Heading = (sub ? "h3" : "h2") as "h2" | "h3";

  return (
    <section
      className={cn(
        card ? "min-w-0 overflow-hidden rounded-lg border border-line bg-raised" : "border-t border-line-soft",
        className,
      )}
    >
      <Heading data-tour={tour}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => onOpenChange(!open)}
          className={cn(
            "flex w-full cursor-pointer items-center gap-3 text-left",
            "transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
            card ? "min-h-14 px-4 py-3 md:px-5" : sub ? "min-h-11 py-2.5" : "min-h-12 py-3",
            !card && "-mx-2 w-[calc(100%+1rem)] rounded-md px-2",
          )}
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span
              className={cn(
                "font-medium",
                card ? "text-[16px] tracking-[-0.01em] text-ink" : sub ? "text-[14px] text-ink-2" : "text-[14px] text-ink",
              )}
            >
              {title}
            </span>
            {/* The summary is what makes a closed fold worth opening; on a
                phone it wraps rather than losing its last fact to an ellipsis. */}
            <span
              className={cn(
                "min-w-0 truncate text-ink-3 max-md:whitespace-normal",
                card ? "text-[14px]" : "text-[13px]",
              )}
            >
              {summary}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-ink-3",
              "transition-transform duration-200 ease-[var(--ease-out-apple)]",
              open && "rotate-180",
            )}
          />
        </button>
      </Heading>

      {open && (
        <div
          id={panelId}
          // 200ms, transform and opacity only — the global reduced-motion rule
          // still wins over this because it is declared !important.
          style={{ animation: "hm-slide-up 200ms var(--ease-out-apple) both" }}
          className={card ? "border-t border-line-soft" : sub ? "pb-4 pt-1" : "pb-5 pt-1"}
        >
          {children}
        </div>
      )}
    </section>
  );
}

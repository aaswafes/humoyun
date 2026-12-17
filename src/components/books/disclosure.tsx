"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStoredBool } from "@/lib/use-stored";

/**
 * One remembered open/closed answer, keyed per surface
 * ("humoyun.books.insightsOpen", "humoyun.books.sheet.plan", …).
 */
export function useSticky(key: string, fallback: boolean): [boolean, (next: boolean) => void] {
  // Stored as "1"/"0"; read hydration-safely (the server renders the fallback).
  return useStoredBool(key, fallback);
}

/**
 * A folded section: a chevron, a label, a summary that says what is inside.
 * Never a dead end — the summary carries the value of the panel so the user
 * knows whether opening it is worth it.
 *
 * The row is 44px with a 14px medium label and the summary in ink-3, the
 * fold row B uses everywhere. `inset` is for a fold that is a row of a card
 * or a sheet: it runs edge to edge with the card's 20px padding (16px on the
 * phone), so its hover fills the row and the label lines up with the card's
 * title. Without it the fold sits in someone else's padding.
 */
export function Disclosure({
  storageKey, label, summary, defaultOpen = false, inset = false,
  action, children, className, bodyClassName,
}: {
  /** localStorage key, namespaced to this surface */
  storageKey: string;
  label: string;
  /** one line stating what the panel holds — shown open or closed */
  summary?: React.ReactNode;
  defaultOpen?: boolean;
  /** a full-width row of a card or sheet, with the card's side padding */
  inset?: boolean;
  /** sits outside the toggle, so a control here never nests in a button */
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const [open, setOpen] = useSticky(storageKey, defaultOpen);

  return (
    <section className={className}>
      <div className={cn("flex items-center gap-2", inset && action && "pr-5 max-md:pr-4")}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className={cn(
            "flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left",
            "transition-colors duration-150 hover:bg-hover",
            inset ? "px-5 max-md:px-4" : "-mx-1.5 rounded-md px-1.5",
          )}
        >
          <ChevronRight
            aria-hidden
            className={cn(
              "size-3.5 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)]",
              open && "rotate-90",
            )}
          />
          <span className="shrink-0 text-[14px] font-medium text-ink">{label}</span>
          {summary != null && (
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink-3 tnum">{summary}</span>
          )}
        </button>
        {action}
      </div>

      {open && (
        <div
          className={cn("pb-1", inset && "px-5 max-md:px-4", bodyClassName)}
          style={{ animation: "hm-slide-up 200ms var(--ease-out-apple) both" }}
        >
          {children}
        </div>
      )}
    </section>
  );
}

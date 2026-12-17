"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStoredBool } from "@/lib/use-stored";

/**
 * Today's resting state. Every panel on this page keeps its own open/closed
 * memory so the page opens the way you left it — the feature never moves, only
 * whether it is unfolded when you arrive.
 */
const PREFIX = "humoyun.today.";

/**
 * Stored as "1"/"0" under PREFIX + key, read hydration-safely through
 * useStoredBool (the server render and first client render use the default).
 */
export function useFold(key: string, defaultOpen = false) {
  const [open, set] = useStoredBool(PREFIX + key, defaultOpen);

  const toggle = React.useCallback(() => set(!open), [open, set]);

  /** Anything that targets folded content unfolds it first — never a dead end. */
  const reveal = React.useCallback(() => {
    if (!open) set(true);
  }, [open, set]);

  return { open, toggle, reveal };
}

/**
 * A folded section is one ledger row: an icon, a 14px title, a summary in
 * ink-3 that states what is inside, and a chevron. It sits among a card's
 * rows and reads `--row-px` for its inset like they do, so its hover runs
 * edge to edge and its words line up with the card's title. Open is 200ms.
 * Nothing here is a card: a card inside a card is banned.
 */
export function Fold({
  title, summary, open, onToggle, icon: Icon, accessory, children, className, bodyClassName, tour,
}: {
  title: string;
  /** Reads in place of the content while folded. Keep it factual: "5h 20m planned · 1 unscheduled". */
  summary?: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  icon?: React.ComponentType<{ className?: string }>;
  /** Controls that belong to the header. Rendered beside the toggle, never inside it. */
  accessory?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  /** `data-tour` anchor for the page tour. */
  tour?: string;
}) {
  const bodyId = React.useId();

  return (
    <section data-tour={tour} className={cn("min-w-0", className)}>
      <div
        className={cn(
          "flex min-h-11 min-w-0 items-center gap-2 px-[var(--row-px,0px)]",
          "transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
        )}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={bodyId}
          className={cn(
            "flex min-h-11 min-w-0 flex-1 items-center gap-2.5 py-2 text-left cursor-pointer",
          )}
        >
          <ChevronRight
            aria-hidden
            className={cn(
              "size-3.5 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)]",
              open && "rotate-90",
            )}
          />
          {Icon && <Icon className="size-4 shrink-0 text-ink-3" />}
          {/* On a phone a summary that does not fit beside the title drops
              under it rather than losing its end — "over by 3h" is the part of
              Plan the day's line that matters, and it is the part cut first. */}
          <span className="flex min-w-0 items-baseline gap-2 max-md:flex-wrap max-md:gap-y-0">
            <span className="shrink-0 text-[14px] font-medium text-ink">{title}</span>
            {!open && summary && (
              <span className="min-w-0 truncate text-[13px] text-ink-3 tnum max-md:whitespace-normal">{summary}</span>
            )}
          </span>
        </button>
        {accessory && <div className="flex shrink-0 items-center gap-1">{accessory}</div>}
      </div>

      <div
        id={bodyId}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-[var(--ease-out-apple)] motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className={cn("min-h-0 overflow-hidden px-[var(--row-px,0px)]", bodyClassName)}>{children}</div>
      </div>
    </section>
  );
}

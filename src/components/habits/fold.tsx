"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStoredBool } from "@/lib/use-stored";

/**
 * Disclosure state that survives a reload.
 *
 * Stored as "1"/"0" under `key`, read through useStoredBool so the server
 * render (default) and the first client render agree.
 */
export function useFold(key: string, defaultOpen = false) {
  const [open, set] = useStoredBool(key, defaultOpen);

  const toggle = React.useCallback(() => set(!open), [open, set]);

  return { open, toggle, set };
}

/**
 * A folded section: one quiet row that says what is inside, a chevron, and a
 * 200ms open. Nothing here is ever a dead end — the summary line carries the
 * value of the panel so it can be judged without opening it.
 *
 * `card` is the page's form: a white card whose header row is the toggle —
 * the 16px title, its summary as the meta, the chevron pushed right. `plain`
 * is the form inside a sheet, which is already the surface.
 */
export function Fold({
  label, summary, open, onToggle, children, className, panelClassName, tour, variant = "plain",
}: {
  label: string;
  /** States what is inside — a number, a ratio, a name. Never "details". */
  summary?: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  className?: string;
  panelClassName?: string;
  /** `data-tour` anchor for the page tour. */
  tour?: string;
  variant?: "plain" | "card";
}) {
  const panelId = React.useId();
  const card = variant === "card";

  return (
    <section
      data-tour={tour}
      className={cn("min-w-0", card && "rounded-lg border border-line bg-raised", className)}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className={cn(
          "group/fold flex items-center text-left cursor-pointer transition-colors duration-150",
          card
            ? // The card's header row: a full-width target, rounded with the card.
              "w-full items-start gap-2 rounded-lg px-4 py-3.5 hover:bg-hover md:px-5 md:py-4"
            : // A fingertip-tall row on touch. On a phone the summary may take a
              // second line rather than lose the number at its end, so the row
              // aligns to its first line instead of centring on both.
              "-mx-1.5 w-[calc(100%+12px)] gap-2 rounded-md px-1.5 py-1.5 hover:bg-hover touch:py-3 max-md:items-start",
          card && open && "rounded-b-none",
        )}
      >
        {!card && <Chevron open={open} />}
        <span
          className={cn(
            "shrink-0 font-medium text-ink",
            card ? "text-[16px] tracking-[-0.01em]" : "text-[14px]",
          )}
        >
          {label}
        </span>
        {summary != null && (
          <span
            className={cn(
              "min-w-0 text-ink-3 tnum",
              // In a card the summary may take a second line anywhere: in the
              // narrow side column it would otherwise lose the number at its end.
              card
                ? "mt-0.5 line-clamp-2 text-[14px]"
                : "truncate text-[13px] max-md:mt-px max-md:line-clamp-2 max-md:whitespace-normal",
            )}
          >
            {summary}
          </span>
        )}
        {card && (
          <>
            <span className="flex-1" />
            <Chevron open={open} card />
          </>
        )}
      </button>

      <div id={panelId} hidden={!open}>
        {open && (
          <div
            className={cn(card ? "px-4 pb-4 md:px-5 md:pb-5" : "pt-2", panelClassName)}
            style={{ animation: "hm-slide-up 200ms var(--ease-out-apple) both" }}
          >
            {children}
          </div>
        )}
      </div>
    </section>
  );
}

function Chevron({ open, card }: { open: boolean; card?: boolean }) {
  return (
    <ChevronRight
      aria-hidden
      className={cn(
        "size-4 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)]",
        card ? "mt-1" : "max-md:mt-[3px]",
        "group-hover/fold:text-ink",
        open && "rotate-90",
      )}
    />
  );
}

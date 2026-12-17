"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { GroupLabel } from "@/components/ui/card";
import { IconButton } from "@/components/ui/primitives";

/** A group that folds: whether it is open, the toggle, and what it holds. */
export interface GroupFold {
  open: boolean;
  onToggle: () => void;
  /** Ends "Show …" and "Hide …", the chevron's label: "overdue tasks". */
  name: string;
}

/**
 * A group's header inside the list card: a day in Upcoming, a week in Done,
 * the overdue pin, a group in All. It is a ledger header row (36px, a `line`
 * rule under it) holding the kit's GroupLabel, the same label as Projects'
 * and Goals' columns: 12px ink-3 with the count in tnum. A list grouped ten
 * ways then reads as structure, and its tasks stay the loudest thing in the
 * card. What acts on the whole group sits at the end, and a group that folds
 * ends with its chevron.
 *
 * It sticks to the top of the page while its rows scroll under it, on the
 * card's own white so nothing shows through. Inside a virtualised list the
 * sticky trick cannot work (the rows are absolutely positioned), and a header
 * that is a drop target should stay put, so it can be turned off.
 */
export function GroupHeader({
  label, count, end, fold, sticky = true, dropActive = false,
}: {
  label: React.ReactNode;
  count?: React.ReactNode;
  /** Something that acts on the whole group: "Move all to today". */
  end?: React.ReactNode;
  fold?: GroupFold;
  sticky?: boolean;
  /** A dragged task is over the header, which greys as a tray target does. */
  dropActive?: boolean;
}) {
  const tail = end || fold ? (
    <>
      {end}
      {fold && (
        <IconButton
          size="sm"
          label={`${fold.open ? "Hide" : "Show"} ${fold.name}`}
          aria-expanded={fold.open}
          onClick={fold.onToggle}
        >
          {/* Down while folded, turned over while open, as a folding card's.
              A trailing › belongs to end links. */}
          <ChevronDown
            aria-hidden
            className={cn("transition-transform duration-200 ease-[var(--ease-out-apple)]", fold.open && "rotate-180")}
          />
        </IconButton>
      )}
    </>
  ) : null;

  return (
    <div
      className={cn(
        "flex min-h-9 items-center bg-raised px-[var(--row-px,6px)]",
        // Folded, the group is this row alone and the next group's rule
        // closes it; a rule here as well would draw two.
        (!fold || fold.open) && "border-b border-line",
        // A row with something to press grows to a fingertip's 44px.
        tail && "touch:min-h-11",
        sticky && "sticky top-0 z-10",
        dropActive && "bg-active",
      )}
    >
      <GroupLabel className="flex-1" count={count} end={tail}>
        {label}
      </GroupLabel>
    </div>
  );
}

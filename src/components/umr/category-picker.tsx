"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { UMR_CATEGORIES, UMR_META, type UmrCategory } from "@/lib/umr";
import { KindDot } from "./category-bar";

// =========================================================
// Six buttons. Used where a category is chosen inline — the task inspector,
// the habit sheet, settings — so the six words are learned once and always
// look the same: a dot in the kind's tint and its name. The chosen one is a
// soft chip in that tint; the rest are grey. (The Umr page itself lists the
// kinds once, in its ledger, and picks with a menu instead.)
// =========================================================

const CHIP =
  "inline-flex items-center gap-1.5 rounded-md border cursor-pointer transition-colors duration-150 active:translate-y-px";

/** A chip is the whole target; a thumb needs more than its 28px. */
const CHIP_TOUCH = "relative touch-hit touch:h-9 touch:px-3 touch:text-[14px] [--touch-hit:-4px_-3px]";

export function CategoryPicker({
  value, onChange, allowNone, size = "md", className, label = "Kind of living",
}: {
  value: UmrCategory | null;
  onChange: (value: UmrCategory | null) => void;
  /** Adds a "Not set" button, for rows that are allowed to stay undecided. */
  allowNone?: boolean;
  size?: "sm" | "md";
  className?: string;
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-1 touch:gap-2", className)}>
      {UMR_CATEGORIES.map((c) => {
        const meta = UMR_META[c];
        const active = value === c;
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={active}
            title={`${meta.label} — ${meta.gloss}: ${meta.examples}`}
            onClick={() => onChange(active && allowNone ? null : c)}
            className={cn(
              `tint-${meta.tint}`,
              CHIP,
              size === "sm" ? "h-6 px-1.5 text-[12px]" : "h-7 px-2 text-[13px]",
              CHIP_TOUCH,
              active
                ? "border-transparent bg-[var(--tint-soft)] font-medium text-[var(--tint-ink)]"
                : "border-line text-ink-2 hover:bg-hover hover:text-ink",
            )}
          >
            <span className="size-2 shrink-0 rounded-full" style={{ background: "var(--tint)" }} aria-hidden />
            {meta.label}
          </button>
        );
      })}

      {allowNone && (
        <button
          type="button"
          role="radio"
          aria-checked={value === null}
          title="Leave it undecided — it stays on the triage list"
          onClick={() => onChange(null)}
          className={cn(
            CHIP,
            size === "sm" ? "h-6 px-1.5 text-[12px]" : "h-7 px-2 text-[13px]",
            CHIP_TOUCH,
            value === null
              ? "border-transparent bg-active font-medium text-ink"
              : "border-line text-ink-3 hover:bg-hover hover:text-ink-2",
          )}
        >
          Not set
        </button>
      )}
    </div>
  );
}

/** A small read-only soft chip, for a row that already has a kind. */
export function CategoryTag({
  category, className, size = "md",
}: {
  category: UmrCategory;
  className?: string;
  size?: "sm" | "md";
}) {
  const meta = UMR_META[category];
  return (
    <span
      title={`${meta.label} — ${meta.gloss}`}
      className={cn(
        `tint-${meta.tint}`,
        "inline-flex items-center gap-1 rounded-sm bg-[var(--tint-soft)] text-[var(--tint-ink)]",
        size === "sm" ? "h-[18px] px-1 text-[11px]" : "h-5 px-1.5 text-[12px]",
        className,
      )}
    >
      <KindDot category={category} className="size-1.5" />
      {meta.label}
    </span>
  );
}

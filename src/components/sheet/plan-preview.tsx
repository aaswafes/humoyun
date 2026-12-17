"use client";

import * as React from "react";
import { ArrowRight, Dot, Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/date";
import { Button } from "@/components/ui/primitives";
import { VisuallyHidden } from "@/components/ui/form";

// =========================================================
// The live before/after for a reschedule, under a sheet's plan controls, so
// the calendar damage is visible while the pace is still being dialled in.
// Books, films and videos plan the same way and preview the same way: only
// what a block holds (pages, episodes, videos) differs, and that is passed in.
//
// It is the one boxed thing in a sheet, on purpose: it is not the thing's own
// rows but a proposal, and the box keeps it apart from the blocks already on
// the calendar under it.
// =========================================================

const PREVIEW_ROWS = 7;

type Kind = "added" | "removed" | "changed" | "same";

export interface PreviewRow<R> {
  date: string;
  before: R | null;
  after: R | null;
  kind: Kind;
}

export interface PreviewDiff<R> {
  rows: PreviewRow<R>[];
  added: number;
  removed: number;
  changed: number;
  kept: number;
}

// A preview of a reschedule is information, not an alarm, so the kinds are
// told apart by their mark (+, −, →) and by weight, not by green, red and
// amber. Removed days are struck through; added ones are ink.
const KIND_META: Record<Kind, { icon: React.ComponentType<{ className?: string }>; tone: string }> = {
  added:   { icon: Plus,       tone: "text-ink" },
  removed: { icon: Minus,      tone: "text-ink-3" },
  changed: { icon: ArrowRight, tone: "text-ink-2" },
  same:    { icon: Dot,        tone: "text-ink-4" },
};

function Chip({ n, mark, word, tone }: { n: number; mark: string; word: string; tone: string }) {
  if (!n) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[13px] font-medium tnum", tone)} title={`${n} ${word}`}>
      <span aria-hidden>{mark}</span>
      <span aria-hidden>{n}</span>
      <VisuallyHidden>{`${n} ${word}`}</VisuallyHidden>
    </span>
  );
}

export function PlanPreview<R>({
  diff, summary, label, words, className,
}: {
  diff: PreviewDiff<R>;
  /** The one-line account of the whole change, read out as it updates. */
  summary: string;
  /** What a block holds, as the row shows it: "p.12–40", "ep. 3–4". */
  label: (range: R | null) => string;
  words: {
    /** Said for a changed day: "Pages change". */
    changed: string;
    /** The changed days, counted: "days re-paged". */
    recut: string;
    /** What a kept block is: "finished", "watched". */
    kept: string;
  };
  className?: string;
}) {
  const [expanded, setExpanded] = React.useState(false);

  // Unchanged days are noise while scanning a diff — show them only on request.
  const interesting = diff.rows.filter((r) => r.kind !== "same");
  const source = interesting.length ? interesting : diff.rows;
  const visible = expanded ? source : source.slice(0, PREVIEW_ROWS);

  const verb: Record<Kind, string> = {
    added: "New block", removed: "Block removed", changed: words.changed, same: "Unchanged",
  };

  return (
    <div className={cn("rounded-md border border-line", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line-soft px-3 py-2.5">
        <p className="text-[13px] text-ink-2 tnum" aria-live="polite">{summary}</p>
        <span className="flex items-center gap-2.5">
          <Chip n={diff.added} mark="+" word="days added" tone="text-ink" />
          <Chip n={diff.changed} mark="~" word={words.recut} tone="text-ink-2" />
          <Chip n={diff.removed} mark="−" word="days dropped" tone="text-ink-3" />
        </span>
      </div>

      {/* No inner scroll: the sheet already scrolls, and a second scroll region
          inside it traps the wheel. The show-more button governs the length. */}
      {visible.length > 0 && (
        <div>
          {visible.map((row, i) => {
            const { icon: Icon, tone } = KIND_META[row.kind];
            return (
              <div
                key={row.date}
                className={cn("flex min-h-9 items-center gap-2 px-3", i > 0 && "border-t border-line-soft")}
              >
                <Icon className={cn("size-3 shrink-0", tone)} aria-hidden />
                <VisuallyHidden>{`${verb[row.kind]}. `}</VisuallyHidden>
                <span className={cn("w-[78px] shrink-0 text-[13px] tnum", row.kind === "same" ? "text-ink-3" : "text-ink-2")}>
                  {formatDate(row.date)}
                </span>
                {row.kind === "changed" ? (
                  <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] tnum">
                    <span className="truncate text-ink-3 line-through">{label(row.before)}</span>
                    <ArrowRight className="size-3 shrink-0 text-ink-4" aria-hidden />
                    <span className="truncate text-ink">{label(row.after)}</span>
                  </span>
                ) : (
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate text-[13px] tnum",
                      row.kind === "removed" ? "text-ink-3 line-through" : row.kind === "added" ? "text-ink" : "text-ink-3",
                    )}
                  >
                    {label(row.after ?? row.before)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {source.length > PREVIEW_ROWS && (
        <div className="border-t border-line-soft p-1">
          <Button size="sm" variant="ghost" className="w-full" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Show fewer days" : `Show all ${source.length} days`}
          </Button>
        </div>
      )}

      {diff.kept > 0 && (
        <p className="border-t border-line-soft px-3 py-2 text-[13px] text-ink-3 tnum">
          {diff.kept} {words.kept} {diff.kept === 1 ? "block stays" : "blocks stay"} where {diff.kept === 1 ? "it is" : "they are"}.
        </p>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/primitives";
import { VisuallyHidden } from "@/components/ui/form";
import { JUZ_COUNT, juzBreakdown } from "./quran";

/**
 * The mushaf as thirty cells. A khatm stops being an abstract page count the
 * moment you can see which third of it you are standing in.
 */
export function JuzGrid({
  pagesRead, onLog, className,
}: {
  pagesRead: number;
  /** Offered on the juz you are inside, to close it out in one tap. */
  onLog?: (pages: number) => void;
  className?: string;
}) {
  const cells = React.useMemo(() => juzBreakdown(pagesRead), [pagesRead]);
  const current = cells.find((c) => c.state === "current")?.juz ?? null;
  const [picked, setPicked] = React.useState<number | null>(null);

  const selected = cells[(picked ?? current ?? 1) - 1];
  const doneCount = cells.filter((c) => c.state === "done").length;
  const summaryId = "salah-juz-summary";

  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13px] font-medium text-ink-2">By juz</p>
        <p className="text-[13px] text-ink-3">
          <span className="tnum font-medium text-ink">{doneCount}</span> of <span className="tnum">{JUZ_COUNT}</span> complete
        </p>
      </div>

      <div
        role="group"
        aria-label="Progress by juz"
        aria-describedby={summaryId}
        // Ten across is a third of the mushaf per row. A phone has room for
        // five thumb-sized cells, so a third becomes two rows, and the rows
        // that open a new third stand a little apart to keep that reading.
        className="mt-2 grid grid-cols-10 gap-1 max-md:grid-cols-5"
      >
        {cells.map((cell) => {
          const isSelected = cell.juz === selected.juz;
          const opensThird = cell.juz > 10 && (cell.juz - 1) % 10 < 5;
          return (
            <button
              key={cell.juz}
              type="button"
              aria-pressed={isSelected}
              aria-label={`Juz ${cell.juz}, pages ${cell.from} to ${cell.to}, ${cell.pagesDone} of ${cell.pages} pages read`}
              onClick={() => setPicked(cell.juz)}
              // Done is ink, in progress fills from the foot in grey, the rest
              // wait on the track. The chosen cell is ringed in ink: in B a
              // selection is never blue.
              className={cn(
                "relative grid h-8 cursor-pointer place-items-center overflow-hidden rounded-sm touch:h-10",
                "transition-[box-shadow,transform] duration-150 ease-[var(--ease-out-apple)] active:translate-y-px",
                cell.state === "done" ? "bg-ink" : "bg-hover",
                opensThird && "max-md:mt-1.5",
                isSelected && "ring-2 ring-ink ring-offset-1 ring-offset-raised",
              )}
            >
              {cell.state === "current" && (
                <span
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 bg-line-strong transition-[height] duration-500 ease-[var(--ease-out-apple)]"
                  style={{ height: `${Math.round(cell.fill * 100)}%` }}
                />
              )}
              <span
                className={cn(
                  "tnum relative text-[13px]",
                  cell.state === "done" ? "font-medium text-canvas"
                    : cell.state === "current" ? "font-semibold text-ink"
                      : "text-ink-3",
                )}
              >
                {cell.juz}
              </span>
            </button>
          );
        })}
      </div>

      <VisuallyHidden id={summaryId}>
        {doneCount} of {JUZ_COUNT} juz complete.
        {current ? ` Juz ${current} is in progress.` : " No juz is part-way through."}
      </VisuallyHidden>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="text-[13px] text-ink-3">
          <span className="font-medium text-ink">Juz {selected.juz}</span>
          <span className="text-ink-3">
            {" · pages "}
            <span className="tnum">{selected.from}</span>–<span className="tnum">{selected.to}</span>
            {" · "}
            {selected.state === "done"
              ? "complete"
              : selected.state === "todo"
                ? "not started"
                : `${selected.pagesDone} of ${selected.pages} pages`}
          </span>
        </p>
        {onLog && selected.state === "current" && selected.pages > selected.pagesDone && (
          <Button size="sm" variant="secondary" onClick={() => onLog(selected.pages - selected.pagesDone)}>
            Log the remaining {selected.pages - selected.pagesDone}
          </Button>
        )}
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import { ChevronDown, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { MiniEmpty } from "@/components/ui/form";
import type { Insight } from "./derive";

const TONE_ICON = {
  up: TrendingUp,
  down: TrendingDown,
  flat: Minus,
} as const;

const SHOW = 4;

/**
 * The page in sentences. This is what the screen is for — the charts below are
 * the evidence. A finding is only printed once its own sample clears the bar it
 * declares; everything else is listed by name with the reason, because a silent
 * omission reads as "there is nothing here".
 *
 * One card, a row per finding: the sentence, and under it the sample it rests
 * on. The held-back readings fold into the card's footer.
 */
export function InsightLines({ insights }: { insights: Insight[] }) {
  const [showHeld, setShowHeld] = React.useState(false);
  const heldId = React.useId();

  const solid = insights.filter((i) => i.ok).slice(0, SHOW);
  const held = insights.filter((i) => !i.ok);

  return (
    <section
      aria-label="What the numbers say"
      data-tour="stats.insights"
      className="min-w-0 rounded-lg border border-line bg-raised"
    >
      <header className="flex flex-wrap items-baseline gap-x-2.5 px-4 pt-4 md:px-5">
        <h2 className="text-[16px] font-medium leading-6 tracking-[-0.01em] text-ink">Findings</h2>
      </header>

      {solid.length === 0 ? (
        <MiniEmpty className="px-4 py-4 text-left md:px-5">
          Nothing here clears its own sample size yet. Keep logging and the first honest reading
          appears on its own.
        </MiniEmpty>
      ) : (
        <ul className="mt-2 divide-y divide-line-soft">
          {solid.map((insight) => {
            const Icon = TONE_ICON[insight.tone];
            return (
              <li key={insight.key} className="flex items-start gap-3 px-4 py-3 md:px-5">
                <Icon className="mt-[3px] size-3.5 shrink-0 text-ink-3" aria-hidden />
                <div className="min-w-0">
                  <p className="text-[14px] leading-5 text-ink">{insight.text}</p>
                  <p className="mt-0.5 text-[13px] leading-[18px] text-ink-3 tnum">{insight.evidence}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {held.length > 0 && (
        <div className="border-t border-line-soft">
          <button
            type="button"
            onClick={() => setShowHeld((v) => !v)}
            aria-expanded={showHeld}
            aria-controls={heldId}
            className={cn(
              "flex w-full cursor-pointer items-center gap-1.5 rounded-b-[7px] px-4 py-3.5 text-left md:px-5",
              "text-[13px] text-ink-3 transition-colors duration-150 hover:bg-hover hover:text-ink",
              showHeld && "rounded-b-none",
            )}
          >
            <span>
              <span className="font-medium text-ink tnum">{held.length}</span> reading
              {held.length === 1 ? "" : "s"} held back for a thin sample
            </span>
            <ChevronDown
              className={cn("ml-auto size-4 shrink-0 transition-transform duration-200", showHeld && "rotate-180")}
              aria-hidden
            />
          </button>

          {showHeld && (
            <ul
              id={heldId}
              className="flex flex-col gap-1.5 px-4 pb-4 md:px-5"
              style={{ animation: "hm-pop-in 200ms var(--ease-out-apple) both" }}
            >
              {held.map((insight) => (
                <li key={insight.key} className="text-[13px] leading-[18px] text-ink-3">
                  {insight.shortfall}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import type { Mistake } from "@/lib/types";
import { Card, CardHeader, CARD_PX } from "@/components/ui/card";
import { kindCounts } from "./kinds";

/**
 * Which kind of mistake keeps coming back, repeats included. The top one is
 * the habit worth working on, so it gets a line of its own.
 */
export function PatternsCard({ mistakes, className }: { mistakes: Mistake[]; className?: string }) {
  const rows = kindCounts(mistakes);
  if (rows.length === 0) return null;
  const max = rows[0].count;
  const total = rows.reduce((n, r) => n + r.count, 0);

  return (
    <Card className={className} data-tour="mistakes.patterns">
      <CardHeader title="Patterns" meta={`${total} in all`} />
      <ul className="mt-2 border-t border-line pb-1">
        {rows.map(({ kind, count }) => (
          <li key={kind.id} className={cn("flex min-h-10 items-center gap-3 border-b border-line-soft py-2 last:border-b-0", CARD_PX)}>
            <span className="w-28 shrink-0 truncate text-[13px] text-ink-2" title={kind.hint}>{kind.label}</span>
            <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-hover" aria-hidden>
              <span className="block h-full rounded-full bg-ink" style={{ width: `${(count / max) * 100}%` }} />
            </span>
            <span className="w-6 shrink-0 text-right text-[13px] text-ink tnum">{count}</span>
          </li>
        ))}
      </ul>
      {rows.length > 1 && total >= 3 && (
        <p className={cn("pb-4 pt-2 text-[13px] leading-5 text-ink-3", CARD_PX)}>
          Most of yours are <b className="font-medium text-ink">{rows[0].kind.label.toLowerCase()}</b>. {ADVICE[rows[0].kind.id]}
        </p>
      )}
    </Card>
  );
}

const ADVICE: Record<Mistake["kind"], string> = {
  unknown: "Go back to the topic itself before doing more questions.",
  careless: "Slow down at the last step and check it once before moving on.",
  misread: "Underline what is asked before you start answering.",
  forgot: "Put these topics on the Revision page so they come back in time.",
  method: "Write out the right method once from start to end, then redo a similar one.",
  rushed: "Plan the time first and leave a few minutes at the end to check.",
};

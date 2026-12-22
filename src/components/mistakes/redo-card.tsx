"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { diffDays, todayISO } from "@/lib/date";
import type { Mistake } from "@/lib/types";
import { Button } from "@/components/ui/primitives";
import { Card, CardFooter, CardHeader, CARD_PX } from "@/components/ui/card";
import { kindLabel, toRedo } from "./kinds";
import { useMistakeActions } from "./use-mistake";

/**
 * Every mistake not fixed yet, the oldest first. Redo it without looking;
 * once it comes out right, mark it fixed.
 */
export function RedoCard({
  mistakes, onOpen, onAdd, className,
}: {
  mistakes: Mistake[];
  onOpen: (m: Mistake) => void;
  onAdd: () => void;
  className?: string;
}) {
  const today = todayISO();
  const { fixed, again } = useMistakeActions();
  const open = toRedo(mistakes);
  const fixedToday = mistakes.filter((m) => m.fixed_on === today).length;

  return (
    <Card className={className} data-tour="mistakes.redo">
      <CardHeader
        title="To redo"
        meta={open.length ? `${open.length} open${fixedToday ? `, ${fixedToday} fixed today` : ""}` : fixedToday ? `${fixedToday} fixed today` : undefined}
      />
      {open.length === 0 ? (
        <div className={cn("pb-5 pt-2 text-[14px] text-ink-3", CARD_PX)}>
          {mistakes.length === 0 ? (
            <>
              <p>Log a mistake when you make it: what went wrong and the right way. It waits here until you can get it right without help.</p>
              <Button variant="primary" size="sm" className="mt-3" onClick={onAdd}>Log a mistake</Button>
            </>
          ) : (
            <p>Nothing left to redo. Every mistake in the log is fixed.</p>
          )}
        </div>
      ) : (
        <ul className="mt-2 border-t border-line">
          {open.map((m) => {
            const age = diffDays(today, m.happened_on);
            return (
              <li
                key={m.id}
                className={cn("flex items-center gap-3 border-b border-line-soft py-2.5 last:border-b-0 max-md:flex-wrap", CARD_PX)}
              >
                <button type="button" onClick={() => onOpen(m)} className="min-w-0 flex-1 cursor-pointer text-left">
                  <span className="block truncate text-[14px] font-medium leading-5 text-ink hover:underline">{m.title}</span>
                  <span className="block truncate text-[13px] leading-5 text-ink-3">
                    {[
                      m.subject,
                      kindLabel(m.kind),
                      m.source,
                      m.times > 1 ? `${m.times} times` : null,
                      age > 0 ? `${age} day${age === 1 ? "" : "s"} ago` : "today",
                    ].filter(Boolean).join(" · ")}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-1 max-md:w-full max-md:justify-end" role="group" aria-label={`${m.title}: what happened when you redid it`}>
                  <Button size="xs" variant="ghost" title="Got it wrong again: counts one more time" onClick={() => again(m)}>
                    Wrong again
                  </Button>
                  <Button size="xs" variant="primary" title="Redid it without help" onClick={() => fixed(m)}>
                    Fixed
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {open.length > 0 && (
        <CardFooter>Redo each one without looking at the fix, then check it.</CardFooter>
      )}
    </Card>
  );
}

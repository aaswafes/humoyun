"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { diffDays } from "@/lib/date";
import { Card, CardHeader, CARD_ROW_PX, EndLink } from "@/components/ui/card";
import { currentStep, reviewedOn } from "./ladder";

/**
 * Today's side card for revision: what is due, with its step and how many
 * times to go over it. Revising happens on the Revision page, where the
 * three answers have room; this card only says what is waiting. It stays
 * out of the way entirely until the first lesson is logged.
 */
export function RevisionTodayCard({ date, className }: { date: string; className?: string }) {
  const lessons = useStore((s) => s.lessons);
  if (lessons.length === 0) return null;

  const due = lessons.filter((l) => l.due_on <= date).sort((a, b) => a.due_on.localeCompare(b.due_on));
  const done = lessons.filter((l) => l.due_on > date && reviewedOn(l, date)).length;
  const shown = due.slice(0, 5);

  return (
    <Card className={className}>
      <CardHeader
        title="Revision"
        meta={due.length ? `${due.length} due${done ? `, ${done} done` : ""}` : done ? `${done} done` : undefined}
        end={<EndLink href="/revision" aria-label="Open revision">{due.length ? "Revise" : "All"}</EndLink>}
      />
      <div className={cn("pb-2 pt-1.5", CARD_ROW_PX)}>
        {due.length === 0 ? (
          <p className="px-[var(--row-px,8px)] pb-2 text-[14px] leading-relaxed text-ink-3">
            {done ? "All revised for today." : "Nothing due today."}
          </p>
        ) : (
          <ul>
            {shown.map((l, i) => {
              const step = currentStep(l);
              const late = diffDays(date, l.due_on);
              return (
                <li key={l.id}>
                  <Link
                    href="/revision"
                    className="flex min-h-11 w-full cursor-pointer items-center px-[var(--row-px,8px)] transition-colors duration-150 hover:bg-hover"
                  >
                    <span className={cn("flex min-h-11 min-w-0 flex-1 items-center gap-3", i > 0 && "border-t border-line-soft")}>
                      <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{l.title}</span>
                      <span className={cn("shrink-0 text-[13px] tnum", late > 0 ? "text-warn" : "text-ink-3")}>
                        {late > 0 ? `${late}d late` : step.reps > 1 ? `${step.label}, ${step.reps}×` : step.label}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
            {due.length > shown.length && (
              <li className="px-[var(--row-px,8px)] pt-1 text-[13px] text-ink-3 tnum">and {due.length - shown.length} more</li>
            )}
          </ul>
        )}
      </div>
    </Card>
  );
}

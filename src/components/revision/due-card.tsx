"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { diffDays, todayISO } from "@/lib/date";
import type { Lesson } from "@/lib/types";
import { Button } from "@/components/ui/primitives";
import { Card, CardFooter, CardHeader, CARD_PX } from "@/components/ui/card";
import { currentStep, planOf, reviewedOn } from "./ladder";
import { RECALLS, useReview } from "./use-review";

/**
 * Today's revision: every lesson due today or earlier, the most overdue
 * first. Each row says which step of its ladder it is on and how many times
 * to go over it, and takes one of three answers: forgot, shaky, solid.
 */
export function DueCard({
  lessons, onOpen, onAdd, className,
}: {
  lessons: Lesson[];
  onOpen: (lesson: Lesson) => void;
  onAdd: () => void;
  className?: string;
}) {
  const today = todayISO();
  const review = useReview();
  const due = lessons.filter((l) => l.due_on <= today).sort((a, b) => a.due_on.localeCompare(b.due_on));
  const doneToday = lessons.filter((l) => reviewedOn(l, today) && l.due_on > today);
  const totalReps = due.reduce((n, l) => n + currentStep(l).reps, 0);

  return (
    <Card className={className} data-tour="revision.due">
      <CardHeader
        title="Revise today"
        meta={due.length ? `${due.length} to go${doneToday.length ? `, ${doneToday.length} done` : ""}` : doneToday.length ? `${doneToday.length} done` : undefined}
      />
      {due.length === 0 ? (
        <div className={cn("pb-5 pt-2 text-[14px] text-ink-3", CARD_PX)}>
          {lessons.length === 0 ? (
            <>
              <p>Log what you learn and it comes back here on the day it is due, the next day first.</p>
              <Button variant="primary" size="sm" className="mt-3" onClick={onAdd}>Log a lesson</Button>
            </>
          ) : doneToday.length ? (
            <p>All revised for today. Well kept.</p>
          ) : (
            <p>Nothing is due today. The next lessons come back on the days shown below.</p>
          )}
        </div>
      ) : (
        <ul className="mt-2 border-t border-line">
          {due.map((lesson) => {
            const step = currentStep(lesson);
            const late = diffDays(today, lesson.due_on);
            return (
              <li
                key={lesson.id}
                className={cn("flex items-center gap-3 border-b border-line-soft py-2.5 last:border-b-0 max-md:flex-wrap", CARD_PX)}
              >
                <button
                  type="button"
                  onClick={() => onOpen(lesson)}
                  className="min-w-0 flex-1 cursor-pointer text-left"
                >
                  <span className="block truncate text-[14px] font-medium leading-5 text-ink hover:underline">{lesson.title}</span>
                  <span className="block truncate text-[13px] leading-5 text-ink-3">
                    {[
                      lesson.subject,
                      step.phase === "Spaced" || step.phase === step.label ? step.label : `${step.label} · ${step.phase.toLowerCase()}`,
                      step.reps > 1 ? `go over it ${step.reps} times` : null,
                      late > 0 ? `${late} day${late === 1 ? "" : "s"} late` : null,
                    ].filter(Boolean).join(" · ")}
                  </span>
                </button>
                <div className="flex shrink-0 items-center gap-1 max-md:w-full max-md:justify-end" role="group" aria-label={`How did ${lesson.title} go?`}>
                  {RECALLS.map((r) => (
                    <Button
                      key={r.value}
                      size="xs"
                      variant={r.value === "solid" ? "primary" : r.value === "shaky" ? "secondary" : "ghost"}
                      title={r.hint}
                      onClick={() => review(lesson, r.value)}
                    >
                      {r.label}
                    </Button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {due.length > 0 && (
        <CardFooter>
          <span className="text-ink font-medium">{totalReps}</span> repetitions in all.
          {" "}Say each one from memory before you look.
        </CardFooter>
      )}
    </Card>
  );
}

/** The plan's name for a lesson, short enough for a meta line. */
export function planName(lesson: Lesson): string {
  return planOf(lesson.plan).name;
}

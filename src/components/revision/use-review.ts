"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { todayISO, dayInSentence } from "@/lib/date";
import type { Lesson, Recall } from "@/lib/types";
import { applyReview, undoReview } from "./ladder";

const SAID: Record<Recall, string> = {
  solid: "Up a rung",
  shaky: "Coming back sooner",
  forgot: "Back to the first rung",
};

/** Records one revision and says where the lesson goes next, with an undo. */
export function useReview() {
  const patch = useStore((s) => s.patch);
  const toast = useStore((s) => s.toast);

  return React.useCallback((lesson: Lesson, recall: Recall) => {
    const next = applyReview(lesson, todayISO(), recall);
    patch("lessons", lesson.id, next);
    toast({
      title: `${lesson.title}: ${SAID[recall].toLowerCase()}`,
      description: `Next revision ${dayInSentence(next.due_on, "on")}.`,
      action: {
        label: "Undo",
        run: () => {
          const back = undoReview({ ...lesson, ...next });
          if (back) patch("lessons", lesson.id, back);
        },
      },
    });
  }, [patch, toast]);
}

export const RECALLS: { value: Recall; label: string; hint: string }[] = [
  { value: "forgot", label: "Forgot", hint: "Start the ladder again from tomorrow" },
  { value: "shaky", label: "Shaky", hint: "Repeat this step, sooner" },
  { value: "solid", label: "Solid", hint: "Up to the next step" },
];

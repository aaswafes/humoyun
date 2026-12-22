"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { todayISO } from "@/lib/date";
import type { Mistake } from "@/lib/types";
import { madeAgain } from "./kinds";

/** The two things done to a mistake from a list: fixed, or made again. Both undo. */
export function useMistakeActions() {
  const patch = useStore((s) => s.patch);
  const toast = useStore((s) => s.toast);

  const fixed = React.useCallback((m: Mistake) => {
    patch("mistakes", m.id, { fixed_on: todayISO() });
    toast({
      title: `${m.title}: fixed`,
      description: "Moved off To redo. Made it again? Open it and say so.",
      action: { label: "Undo", run: () => patch("mistakes", m.id, { fixed_on: m.fixed_on }) },
    });
  }, [patch, toast]);

  const again = React.useCallback((m: Mistake) => {
    const next = madeAgain(m, todayISO());
    patch("mistakes", m.id, next);
    toast({
      title: `${m.title}: made it ${next.times} times`,
      description: "Back on To redo.",
      action: {
        label: "Undo",
        run: () => patch("mistakes", m.id, { times: m.times, fixed_on: m.fixed_on, happened_on: m.happened_on }),
      },
    });
  }, [patch, toast]);

  const unfix = React.useCallback((m: Mistake) => {
    patch("mistakes", m.id, { fixed_on: null });
  }, [patch]);

  return { fixed, again, unfix };
}

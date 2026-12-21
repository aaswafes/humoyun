"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { addDays, dayName, dayNumber, todayISO } from "@/lib/date";
import type { Lesson } from "@/lib/types";
import { Card, CardHeader, CARD_PX } from "@/components/ui/card";
import { FoldCard } from "@/components/ui/fold";
import { MANZIL_GAP, PLAN_IDS, PLANS, rungShort } from "./ladder";

/** The next seven days: how many lessons come back on each. */
export function ComingUpCard({ lessons, className }: { lessons: Lesson[]; className?: string }) {
  const today = todayISO();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1));
  const byDay = new Map<string, Lesson[]>();
  for (const l of lessons) {
    if (l.due_on > today && l.due_on <= days[6]) byDay.set(l.due_on, [...(byDay.get(l.due_on) ?? []), l]);
  }
  const total = [...byDay.values()].reduce((n, list) => n + list.length, 0);

  return (
    <Card className={className}>
      <CardHeader title="Coming up" meta={total ? `${total} this week` : undefined} />
      <ul className="mt-2 border-t border-line pb-1">
        {days.map((d, i) => {
          const list = byDay.get(d) ?? [];
          return (
            <li key={d} className={cn("flex min-h-10 items-center gap-3 border-b border-line-soft py-2 last:border-b-0", CARD_PX)}>
              <span className="w-20 shrink-0 text-[13px] text-ink-3">
                {i === 0 ? "Tomorrow" : dayName(d, "short")}{" "}
                {i > 0 && <span className="tnum">{dayNumber(d)}</span>}
              </span>
              <span className={cn("min-w-0 flex-1 truncate text-[14px]", list.length ? "text-ink" : "text-ink-3")}>
                {list.length ? list.map((l) => l.title).join(", ") : "Nothing"}
              </span>
              {list.length > 0 && <span className="text-[13px] text-ink tnum">{list.length}</span>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** What the three ladders are and where each comes from. */
export function MethodCard({ className }: { className?: string }) {
  return (
    <FoldCard
      title="How the ladders work"
      storageKey="humoyun.revision.method"
      defaultOpen
      className={className}
      data-tour="revision.method"
    >
      <div className={cn("space-y-4 pb-5 text-[13px] leading-5 text-ink-2", CARD_PX)}>
        {PLAN_IDS.map((id) => {
          const p = PLANS[id];
          return (
            <div key={id}>
              <p className="text-[14px] font-medium text-ink">{p.name}</p>
              <p className="mt-0.5 text-ink-3">{p.source}</p>
              <p className="mt-1 text-[12px] text-ink-3 tnum">
                {p.rungs.map((r) => `${rungShort(r.day)}${r.reps > 1 ? ` ×${r.reps}` : ""}`).join(" · ")} · manzil
              </p>
            </div>
          );
        })}
        <div className="border-t border-line-soft pt-4">
          <p className="text-[14px] font-medium text-ink">Your answer moves the lesson</p>
          <ul className="mt-1 space-y-1 text-ink-3">
            <li><b className="font-medium text-ink">Solid:</b> up to the next step.</li>
            <li><b className="font-medium text-ink">Shaky:</b> the same step again, in half the time.</li>
            <li><b className="font-medium text-ink">Forgot:</b> back to the first step, from tomorrow.</li>
            <li>After the last step a lesson joins <b className="font-medium text-ink">manzil</b> and comes back every {MANZIL_GAP} days. Old revision never stops.</li>
            <li>Gaps count from the day you actually revised, so a late revision is not pushed further away.</li>
          </ul>
        </div>
      </div>
    </FoldCard>
  );
}

"use client";

import * as React from "react";
import { addDays, dayNameOf, formatDate } from "@/lib/date";
import { Button, Segmented } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { Field, Select } from "@/components/ui/form";
import { useStore } from "@/lib/store";
import { goalOptions, lessonLabel, lessonPages } from "./hifz";
import type { HifzState } from "./hifz-store";
import { PLAN_HORIZON } from "./hifz-store";

// =========================================================
// Planning hifz like a book: a goal, a pace, and one lesson a day on the
// calendar ("Hifz p. 593 · Al-Ghashiyah 23 – Al-Fajr 22"), each after Isha.
// The goal lands on the Goals page and fills as the tasks are ticked.
// =========================================================

const PACES = ["0.5", "1", "1.5", "2"] as const;
const PACE_LABEL: Record<string, string> = {
  "0.5": "Half a page a day",
  "1": "One page a day",
  "1.5": "A page and a half a day",
  "2": "Two pages a day",
};

export function HifzPlanner({ state, today, onClose }: { state: HifzState; today: string; onClose: () => void }) {
  const toast = useStore((s) => s.toast);
  const options = React.useMemo(() => goalOptions(state.prefs.direction, state.edge), [state.prefs.direction, state.edge]);
  const [goalId, setGoalId] = React.useState(options[0]?.id ?? "");
  const [pace, setPace] = React.useState(PACES.includes(String(state.prefs.size) as (typeof PACES)[number]) ? String(state.prefs.size) : "1");
  // Tonight is the default once it is not already done or a rest day.
  const [start, setStart] = React.useState<"today" | "tomorrow">(state.tonightDone ? "tomorrow" : "today");
  const [rest, setRest] = React.useState(state.prefs.restDay == null ? "none" : String(state.prefs.restDay));

  const target = options.find((o) => o.id === goalId) ?? options[0];
  const startDate = start === "today" ? today : addDays(today, 1);
  const restDay = rest === "none" ? null : Number(rest);
  const plan = React.useMemo(
    () => (target ? state.previewPlan(target, startDate, Number(pace), restDay) : []),
    [state, target, startDate, pace, restDay],
  );
  const replacing = state.overdue.length + state.ahead.length + (state.todayTaskId && !state.tonightDone ? 1 : 0);

  function confirm() {
    if (!target) return;
    const n = state.schedulePlan(target, startDate, Number(pace), restDay);
    toast({
      title: n ? "Hifz planned" : "Nothing to plan",
      description: n ? `${n} daily lessons on the calendar, ending ${formatDate(plan[Math.min(plan.length, PLAN_HORIZON) - 1].date)}.` : undefined,
      tone: n ? "success" : "default",
    });
    onClose();
  }

  if (!target) {
    return (
      <Modal open onClose={onClose} title="Plan hifz" width={480}>
        <p className="px-4 py-4 text-[14px] text-ink-2">The whole Quran is memorised: there is nothing left to plan.</p>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} title="Plan daily pages" width={520}>
      <div className="max-h-[62dvh] space-y-4 overflow-y-auto overscroll-contain px-4 py-4 max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-120px)]">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Goal" description="Added to your Goals page.">
            <Select value={goalId} options={options.map((o) => ({ value: o.id, label: o.label }))} onChange={setGoalId} />
          </Field>
          <Field label="Pace">
            <Select value={pace} options={PACES.map((p) => ({ value: p, label: PACE_LABEL[p] }))} onChange={setPace} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First lesson">
            {(w) => (
              <div id={w.id}>
                <Segmented
                  value={start}
                  onChange={setStart}
                  options={[
                    { value: "today", label: "Tonight" },
                    { value: "tomorrow", label: "Tomorrow" },
                  ]}
                />
              </div>
            )}
          </Field>
          <Field label="Rest day">
            <Select
              value={rest}
              options={[{ value: "none", label: "No rest day" }, ...[0, 1, 2, 3, 4, 5, 6].map((d) => ({ value: String(d), label: dayNameOf(d, "long") }))]}
              onChange={setRest}
            />
          </Field>
        </div>

        <div className="rounded-lg border border-line">
          <div className="flex items-baseline justify-between gap-3 border-b border-line-soft px-3 py-2.5">
            <p className="text-[14px] font-medium text-ink">
              <span className="tnum">{plan.length}</span> lesson{plan.length === 1 ? "" : "s"}
            </p>
            {plan.length > 0 && (
              <p className="text-[13px] text-ink-3">done by <span className="tnum text-ink">{formatDate(plan[plan.length - 1].date, { year: true })}</span></p>
            )}
          </div>
          <ul className="max-h-56 overflow-y-auto">
            {plan.slice(0, 40).map((d) => (
              <li key={d.date} className="flex items-baseline gap-3 border-b border-line-soft px-3 py-2 text-[13px] last:border-b-0">
                <span className="tnum w-24 shrink-0 text-ink-3">{formatDate(d.date)}</span>
                <span className="tnum w-20 shrink-0 font-medium text-ink">{lessonPages(d)}</span>
                <span className="min-w-0 truncate text-ink-2">{lessonLabel(d)}</span>
              </li>
            ))}
            {plan.length > 40 && <li className="px-3 py-2 text-[13px] text-ink-3">…and {plan.length - 40} more</li>}
          </ul>
        </div>
        {plan.length > PLAN_HORIZON && (
          <p className="text-[13px] text-ink-3">
            The first {PLAN_HORIZON} go on the calendar now; re-plan later to add the rest.
          </p>
        )}
        {replacing > 0 && (
          <p className="text-[13px] text-ink-3">
            Replaces the <span className="tnum">{replacing}</span> unticked hifz task{replacing === 1 ? "" : "s"} already on the calendar.
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-line px-4 py-3">
        <div className="flex-1" />
        <Button size="sm" onClick={onClose}>Cancel</Button>
        <Button size="sm" variant="primary" onClick={confirm} disabled={!plan.length}>Put on the calendar</Button>
      </div>
    </Modal>
  );
}

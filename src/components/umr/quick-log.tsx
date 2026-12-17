"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useStore } from "@/lib/store";
import { nowMinutes } from "@/lib/date";
import {
  UMR_CATEGORIES, UMR_META, damBalance, type UmrCategory, type UmrPrefs, type UmrTotals,
} from "@/lib/umr";
import { Button, Input } from "@/components/ui/primitives";
import { Select } from "@/components/ui/form";
import { ConfirmDialog } from "@/components/ui/overlays";
import { KindDot } from "./category-bar";
import { fmtMin } from "./derive";

// =========================================================
// The minutes nothing else records: sleep, a meal, a commute, an hour on the
// phone. One card, three fields, no modal — this is meant to be used several
// times a day or it will not be used at all.
//
// The kind is a dropdown, not a row of six chips: the day ledger beside this
// card already lists the six kinds, and the page should say them once. Each
// option carries its gloss; the examples the chips showed on hover are on the
// ledger's rows.
//
// The one place the cap is enforced: logging Dam past the budget asks first.
// It still goes through if you say yes. Lying to the ledger to stay under a
// self-imposed cap would make every other number on the page worthless.
// =========================================================

const PRESETS = [15, 30, 60, 90];

const KIND_OPTIONS = UMR_CATEGORIES.map((c) => ({
  value: c,
  label: (
    // A block flex row, so the gloss can end in an ellipsis in a narrow
    // trigger instead of setting the form's minimum width.
    <span className="flex min-w-0 items-center gap-2">
      <KindDot category={c} />
      <span className="shrink-0">{UMR_META[c].label}</span>
      <span className="min-w-0 truncate text-ink-3">{UMR_META[c].gloss}</span>
    </span>
  ),
}));

export function QuickLog({
  date, totals, prefs, className,
}: {
  date: string;
  /** the budget window's totals, so the Dam warning knows what is already spent */
  totals: UmrTotals;
  prefs: UmrPrefs;
  className?: string;
}) {
  const logUmr = useStore((s) => s.logUmr);
  const toast = useStore((s) => s.toast);

  const [category, setCategory] = React.useState<UmrCategory>("xordiq");
  const [minutes, setMinutes] = React.useState("");
  const [label, setLabel] = React.useState("");
  const [pending, setPending] = React.useState<number | null>(null);

  const parsed = Math.round(Number(minutes));
  const valid = Number.isFinite(parsed) && parsed > 0 && parsed <= 1440;

  const balance = damBalance(totals.talim, totals.dam, prefs);

  function write(mins: number) {
    logUmr({
      date,
      category,
      minutes: mins,
      label: label.trim() || null,
      // The clock matters for the hour profile, and "now" is the honest guess
      // for something being logged as it happens.
      startMin: nowMinutes(),
    });
    setMinutes("");
    setLabel("");
    toast({
      title: `${fmtMin(mins)} of ${UMR_META[category].label}`,
      description: label.trim() || undefined,
      tone: "success",
    });
  }

  function submit(mins: number) {
    if (!(mins > 0)) return;
    // Only Dam is policed, and only when this entry is what breaks the budget.
    if (category === "dam" && balance.spent + mins > balance.budget) {
      setPending(mins);
      return;
    }
    write(mins);
  }

  return (
    <Card
      className={className}
      aria-labelledby="umr-log-title"
      data-tour="umr.log"
    >
      <header className="flex items-baseline gap-2 px-5 pt-4 max-md:px-4">
        <h2 id="umr-log-title" className="text-[16px] font-medium tracking-[-0.01em] text-ink">
          Log time
        </h2>
      </header>
      <p className="px-5 pt-1 text-[13px] leading-snug text-ink-3 max-md:px-4">
        For what the app cannot see: sleep, meals, a walk, an hour on the phone.
      </p>

      <form
        className="space-y-2 px-5 pb-4 pt-3 max-md:px-4"
        onSubmit={(e) => { e.preventDefault(); submit(parsed); }}
      >
        <div className="flex gap-2">
          <Select
            label="Kind of living"
            value={category}
            options={KIND_OPTIONS}
            onChange={setCategory}
            className="min-w-0 flex-1"
          />
          <Input
            aria-label="Minutes"
            inputMode="numeric"
            placeholder="Min"
            value={minutes}
            onChange={(e) => setMinutes(e.target.value.replace(/[^\d]/g, ""))}
            className="w-[76px] shrink-0 tnum touch:h-10"
          />
        </div>
        <div className="flex gap-2">
          <Input
            aria-label="What it was"
            placeholder="What was it?"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="min-w-0 flex-1 touch:h-10"
          />
          <Button type="submit" variant="primary" disabled={!valid} className="shrink-0 touch:h-10">
            <Plus className="size-4" />
            Log
          </Button>
        </div>
      </form>

      {/* One tap logs a common length of the chosen kind, with the label typed
          above if there is one. */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line-soft px-5 py-3 max-md:px-4 touch:gap-2">
        <span className="mr-1 text-[13px] text-ink-3">Quick</span>
        {PRESETS.map((n) => (
          <Button
            key={n}
            type="button"
            size="xs"
            variant="secondary"
            aria-label={`Log ${fmtMin(n)} of ${UMR_META[category].label}`}
            onClick={() => submit(n)}
            className="tnum"
          >
            +{fmtMin(n)}
          </Button>
        ))}
      </div>

      <ConfirmDialog
        open={pending != null}
        onClose={() => setPending(null)}
        onConfirm={() => { if (pending != null) write(pending); setPending(null); }}
        title="That puts Dam over budget"
        confirmLabel="Log it anyway"
        description={
          balance.budget > 0
            ? `Taʼlim has earned ${fmtMin(balance.budget)} of Dam and ${fmtMin(balance.spent)} is already spent. This adds ${fmtMin(pending ?? 0)}, putting you ${fmtMin(balance.spent + (pending ?? 0) - balance.budget)} over. Logging it is still the right thing to do — the ledger should say what happened.`
            : `No Taʼlim has been recorded ${prefs.damWindow === "day" ? "today" : "this week"}, so the Dam budget is zero. Logging it is still the right thing to do — the ledger should say what happened.`
        }
      />
    </Card>
  );
}

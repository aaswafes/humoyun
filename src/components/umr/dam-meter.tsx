"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/card";
import { UMR_META, ratioPhrase, talimNeededFor, type DamBalance, type UmrPrefs } from "@/lib/umr";
import { KindDot } from "./category-bar";
import { fmtMin } from "./derive";

// =========================================================
// The cap, drawn.
//
// Ten minutes of Taʼlim buys one minute of Dam. The meter never blocks
// anything — an app cannot stop anyone picking up a phone — but it refuses to
// be vague: it says exactly how much is left, and when the budget is gone it
// says how much study would buy the next ten minutes.
// =========================================================

export function DamMeter({
  balance, prefs, className, compact,
}: {
  balance: DamBalance;
  prefs: UmrPrefs;
  className?: string;
  compact?: boolean;
}) {
  const { budget, spent, left, used, over } = balance;
  const windowWord = balance.window === "day" ? "today" : "this week";
  const meta = UMR_META.dam;

  // The figure is the headline; the words beside it say which way it points.
  // Display numerals are for numbers only, so "nothing earned" is a zero.
  const figure = over ? fmtMin(-left) : fmtMin(Math.max(0, left));
  const words = over ? "over budget" : budget > 0 ? "left to spend" : "nothing earned yet";

  return (
    <Card
      className={className}
      aria-label={`${meta.label} budget`}
      data-tour="umr.dam"
    >
      <header className="flex items-baseline gap-2 px-5 pt-4 max-md:px-4">
        <span className="flex items-center gap-2 self-center">
          <KindDot category="dam" />
          <h2 className="text-[16px] font-medium tracking-[-0.01em] text-ink">{meta.label}</h2>
        </span>
        <span className="text-[14px] text-ink-3">{windowWord}</span>
      </header>

      <div className="px-5 pb-4 pt-3 max-md:px-4">
        <p className="flex items-baseline gap-2">
          <span className="display-serif text-[32px] leading-none text-ink tnum">{figure}</span>
          {/* Over budget is the one state here that asks for something, so it
              is the one that spends colour — and says it in words too. */}
          <span className={cn("text-[14px]", over ? "font-medium text-danger" : "text-ink-3")}>
            {words}
          </span>
        </p>

        {/* The bar fills as Dam is spent, in Dam's own tint, and turns danger
            when it passes the budget. */}
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-active"
          role="img"
          aria-label={`${fmtMin(spent)} of a ${fmtMin(budget)} budget used`}
        >
          <div
            className={cn(
              `tint-${meta.tint}`,
              "h-full rounded-full transition-[width] duration-300 ease-[var(--ease-out-apple)]",
            )}
            style={{
              width: `${Math.round(used * 100)}%`,
              background: over ? "var(--danger)" : "var(--tint)",
            }}
          />
        </div>
      </div>

      {/* Key and value, like every small ledger in B: the label on the left,
          the figure on the right in tnum (mono is for clock times only). */}
      <dl className="divide-y divide-line-soft border-t border-line-soft">
        {[
          ["Earned", fmtMin(budget)],
          ["Spent", fmtMin(spent)],
          ["From Taʼlim", fmtMin(balance.earned)],
        ].map(([term, value]) => (
          <div key={term} className="flex h-10 items-center justify-between px-5 max-md:px-4">
            <dt className="text-[14px] text-ink-2">{term}</dt>
            <dd className="text-[14px] text-ink tnum">{value}</dd>
          </div>
        ))}
      </dl>

      {!compact && (
        <p className="border-t border-line-soft px-5 py-3.5 text-[13px] leading-relaxed text-ink-3 max-md:px-4">
          {ratioPhrase(prefs)}.{" "}
          {over
            ? `Another ${fmtMin(-left)} of Taʼlim at this rate would square it.`
            : left <= 0 && budget === 0
              ? `Ten more minutes of Dam would need ${fmtMin(talimNeededFor(10, prefs))} of Taʼlim first.`
              : "The budget resets when the window does — it does not roll over."}
        </p>
      )}
    </Card>
  );
}

/** The one-line version, for a rail or a header. */
export function DamChip({ balance, className }: { balance: DamBalance; className?: string }) {
  const { left, over, budget } = balance;
  const words = over
    ? `Dam ${fmtMin(-left)} over budget`
    : budget > 0
      ? `Dam ${fmtMin(left)} left`
      : "Dam not earned yet";

  return (
    <span
      title={words}
      className={cn(
        "inline-flex h-5 items-center gap-1.5 rounded-sm px-1.5 text-[12px] font-medium tnum",
        over ? "bg-danger-soft text-danger" : "bg-hover text-ink-2",
        className,
      )}
    >
      <KindDot category="dam" className="size-1.5" />
      {words}
    </span>
  );
}

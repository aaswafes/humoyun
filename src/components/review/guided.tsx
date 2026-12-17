"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, Kbd } from "@/components/ui/primitives";
import { SectionChrome } from "./section";

export interface GuidedStep {
  id: string;
  label: string;
  /** One line saying what this step is for — the ritual's instruction. */
  hint: string;
  /** Whether this part of the ritual is settled, shown as a tick. */
  done?: boolean;
  content: React.ReactNode;
}

/**
 * One step at a time, with the shape of the whole thing still visible. The
 * step buttons are the progress and the navigation at once — a bar and a
 * "step 2 of 5" beside them would be the same fact three times — and the same
 * content is rendered by the page when the user would rather see it all at once.
 */
export function Guided({
  steps, index, onIndex, onFinish,
}: {
  steps: GuidedStep[];
  index: number;
  onIndex: (next: number) => void;
  onFinish: () => void;
}) {
  const clamped = Math.max(0, Math.min(steps.length - 1, index));
  const step = steps[clamped];
  const last = clamped === steps.length - 1;

  return (
    <div>
      <nav
        data-tour="review.steps"
        aria-label="Review steps"
        // Five labels outgrow a phone, so the row scrolls in its own box.
        className="no-scrollbar -mx-1 flex items-center gap-1 overflow-x-auto overscroll-x-contain px-1"
      >
        {steps.map((s, i) => {
          const current = i === clamped;
          return (
            <button
              key={s.id}
              onClick={() => onIndex(i)}
              aria-current={current ? "step" : undefined}
              aria-label={`Step ${i + 1} of ${steps.length}: ${s.label}${s.done ? " — done" : ""}`}
              className={cn(
                "inline-flex h-8 shrink-0 items-center gap-2 rounded-md px-2.5 text-[14px] touch:h-10 cursor-pointer",
                "transition-[background-color,color] duration-150 ease-[var(--ease-out-apple)]",
                // Grey, like the current nav item: the accent is kept for now and next.
                current
                  ? "bg-active font-medium text-ink"
                  : "text-ink-3 hover:bg-hover hover:text-ink",
              )}
            >
              <span className="text-[13px] text-ink-3 tnum">{i + 1}</span>
              {/* On the phone only the current step spells its name out. */}
              <span className={cn(!current && "max-sm:hidden")}>{s.label}</span>
              {s.done && <Check aria-hidden className="size-3.5 text-ink-3" strokeWidth={2.5} />}
            </button>
          );
        })}
      </nav>

      <div key={step.id} className="anim-fade">
        {/* The stepper already shows the name; the heading is for the page outline. */}
        <h2 className="sr-only">{step.label}</h2>
        <p className="mt-3 max-w-[72ch] px-1 text-[14px] leading-relaxed text-ink-3">{step.hint}</p>

        <div className="mt-5">
          <SectionChrome headless>{step.content}</SectionChrome>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={clamped === 0}
          onClick={() => onIndex(clamped - 1)}
        >
          <ArrowLeft className="size-3.5" />
          Back
        </Button>
        {/* A plain text box, not a flex row: in a flex row the spaces round
            the keys gave way to the gap. */}
        <span className="hidden text-[12px] text-ink-3 sm:block touch:hidden">
          <Kbd>K</Kbd> back · <Kbd>J</Kbd> next
        </span>
        <div className="flex-1" />
        {last ? (
          <Button size="sm" variant="primary" onClick={onFinish}>
            <Check className="size-3.5" />
            Finish review
          </Button>
        ) : (
          <Button size="sm" variant="primary" onClick={() => onIndex(clamped + 1)}>
            Next: {steps[clamped + 1].label}
            <ArrowRight className="size-3.5" />
          </Button>
        )}
      </div>
    </div>
  );
}

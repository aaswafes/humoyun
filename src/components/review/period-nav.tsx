"use client";

import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "@/components/ui/primitives";
import { Popover } from "@/components/ui/overlays";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import type { Period } from "./period";

/**
 * One way to step through time, wherever a page has periods: the label first
 * (16px medium, and the jump trigger, because that is where the eye already
 * is), then ‹ ›, then the way back to now. That last button only appears once
 * you have left the current period; a disabled "This week" beside the current
 * week was a control with nothing to do.
 *
 * Review and Umr use it. It belongs in the kit (src/components/ui) so Calendar
 * can share it; until then it lives here.
 */
export function PeriodStepper({
  label, jumpLabel, value, weekStart, onJump,
  prevLabel, nextLabel, onPrev, onNext, canGoForward = true,
  currentLabel, atCurrent, onCurrent, className,
}: {
  label: React.ReactNode;
  /** The trigger's accessible name: what it shows, and that it jumps. */
  jumpLabel: string;
  /** The date the jump calendar opens on. */
  value: string;
  weekStart: number;
  onJump: (iso: string) => void;
  prevLabel: string;
  /** Said on the next arrow; when it is disabled, say why. */
  nextLabel: string;
  onPrev: () => void;
  onNext: () => void;
  canGoForward?: boolean;
  /** "Today", "This week". */
  currentLabel: string;
  atCurrent: boolean;
  onCurrent: () => void;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <div className={cn("flex shrink-0 items-center gap-1", className)}>
      <Popover
        open={open}
        onOpenChange={setOpen}
        align="start"
        className="w-[268px] p-2"
        trigger={
          <button
            type="button"
            aria-label={jumpLabel}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={
              "relative inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 " +
              "text-[16px] font-medium tracking-[-0.01em] text-ink tnum cursor-pointer hover:bg-hover " +
              "transition-colors duration-150 touch-hit"
            }
          >
            {label}
            <ChevronDown aria-hidden className="size-3.5 shrink-0 text-ink-3" />
          </button>
        }
      >
        {(close) => (
          <MiniCalendar
            value={value}
            weekStart={weekStart}
            onChange={(iso) => { onJump(iso); close(); }}
          />
        )}
      </Popover>

      <div className="flex items-center gap-0.5">
        <IconButton label={prevLabel} onClick={onPrev}>
          <ChevronLeft />
        </IconButton>
        <IconButton label={nextLabel} onClick={onNext} disabled={!canGoForward}>
          <ChevronRight />
        </IconButton>
      </div>

      {!atCurrent && (
        <Button size="sm" variant="secondary" className="ml-1 shrink-0" onClick={onCurrent}>
          {currentLabel}
        </Button>
      )}
    </div>
  );
}

/** The review's stepper: weeks, months or years. */
export function PeriodNav({
  period, weekStartDay, canGoForward, atCurrent, onPrev, onNext, onJump, onCurrent,
}: {
  period: Period;
  weekStartDay: number;
  /** One step past the current period is planning; two is fiction. */
  canGoForward: boolean;
  atCurrent: boolean;
  onPrev: () => void;
  onNext: () => void;
  onJump: (iso: string) => void;
  onCurrent: () => void;
}) {
  const noun = period.scope;
  return (
    <PeriodStepper
      label={period.navLabel}
      jumpLabel={`${period.title}, ${period.rangeLabel} — jump to another ${noun}`}
      value={period.start}
      weekStart={weekStartDay}
      onJump={onJump}
      prevLabel={`Previous ${noun}`}
      nextLabel={canGoForward ? `Next ${noun}` : `The ${noun} ahead is as far as the review goes`}
      onPrev={onPrev}
      onNext={onNext}
      canGoForward={canGoForward}
      currentLabel={`This ${noun}`}
      atCurrent={atCurrent}
      onCurrent={onCurrent}
    />
  );
}

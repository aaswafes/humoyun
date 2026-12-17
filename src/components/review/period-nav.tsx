"use client";

import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Button, IconButton } from "@/components/ui/primitives";
import { Popover } from "@/components/ui/overlays";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import type { Period } from "./period";

/**
 * The review's stepper through weeks, months or years: the label first (16px
 * medium, and the jump trigger, because that is where the eye already is),
 * then ‹ ›, then the way back to now. That last button only appears once you
 * have left the current period; a disabled "This week" beside the current
 * week was a control with nothing to do.
 *
 * Only the review steps through periods this way. Calendar's header is
 * another control (Today, the arrows, then the range as a live title), so
 * this stays with the review rather than in the kit.
 */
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
  const [open, setOpen] = React.useState(false);
  const noun = period.scope;

  return (
    <div className="flex shrink-0 items-center gap-1">
      <Popover
        open={open}
        onOpenChange={setOpen}
        align="start"
        className="w-[268px] p-2"
        trigger={
          <button
            type="button"
            aria-label={`${period.title}, ${period.rangeLabel} — jump to another ${noun}`}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={
              "relative inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 " +
              "text-[16px] font-medium tracking-[-0.01em] text-ink tnum cursor-pointer hover:bg-hover " +
              "transition-colors duration-150 touch-hit"
            }
          >
            {period.navLabel}
            <ChevronDown aria-hidden className="size-3.5 shrink-0 text-ink-3" />
          </button>
        }
      >
        {(close) => (
          <MiniCalendar
            value={period.start}
            weekStart={weekStartDay}
            onChange={(iso) => { onJump(iso); close(); }}
          />
        )}
      </Popover>

      <div className="flex items-center gap-0.5">
        <IconButton label={`Previous ${noun}`} onClick={onPrev}>
          <ChevronLeft />
        </IconButton>
        {/* Disabled, it says why. */}
        <IconButton
          label={canGoForward ? `Next ${noun}` : `The ${noun} ahead is as far as the review goes`}
          onClick={onNext}
          disabled={!canGoForward}
        >
          <ChevronRight />
        </IconButton>
      </div>

      {!atCurrent && (
        <Button size="sm" variant="secondary" className="ml-1 shrink-0" onClick={onCurrent}>
          This {noun}
        </Button>
      )}
    </div>
  );
}

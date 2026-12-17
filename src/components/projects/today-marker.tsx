"use client";

/**
 * Where today falls on a timeline's header: an accent word on the card's own
 * ground, never a filled chip (B lets accent mark now as text or a rule).
 * Below md a month is about 30px wide, so the word would blot out its own
 * month and half the next; there a 6px dot above the labels marks today.
 *
 * Shared by the project and the goal timelines so the two never drift apart.
 * The 1px line down the rows is each timeline's own, since it lives in the
 * rows, not the header.
 */
export function TodayMarker({ left }: { left: number }) {
  return (
    <>
      <span
        className="absolute top-1.5 z-[2] -translate-x-1/2 rounded-sm bg-raised px-1 text-[11px] font-medium text-accent max-md:hidden"
        style={{ left: `${left}%` }}
      >
        Today
      </span>
      <span
        aria-hidden
        className="absolute top-0.5 hidden size-1.5 -translate-x-1/2 rounded-full bg-accent max-md:block"
        style={{ left: `${left}%` }}
      />
    </>
  );
}

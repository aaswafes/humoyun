"use client";

import { Minus, Plus } from "lucide-react";
import { formatDate } from "@/lib/date";
import { IconButton } from "@/components/ui/primitives";
import { HIJRI_MONTHS, hijriFor, hijriNote } from "./hijri";

/**
 * The tabular calendar is arithmetic, not a sighting. Rather than hide that,
 * the card says so and hands over a two-day adjustment either way.
 */
export function HijriCard({
  date, afterMaghrib, offset, onOffset,
}: {
  date: string;
  afterMaghrib: boolean;
  offset: number;
  onOffset: (next: number) => void;
}) {
  const hijri = hijriFor(date, offset, afterMaghrib);
  const note = hijriNote(hijri);

  return (
    <div className="px-4 py-4 md:px-5">
      <h3 className="text-[14px] font-medium text-ink">Hijri date</h3>
      {/* The day number in display numerals; the month is a word, and words
          stay in the interface face. */}
      <p className="mt-3 flex items-baseline gap-2">
        <span className="display-serif tnum text-[22px] leading-none text-ink">{hijri.day}</span>
        <span className="text-[16px] font-medium text-ink">{HIJRI_MONTHS[hijri.month - 1]}</span>
      </p>
      <p className="mt-1.5 text-[13px] text-ink-3">
        <span className="tnum">{hijri.year}</span> AH · {formatDate(date, { year: true })}
        {note && <span className="text-ink-2"> · {note}</span>}
      </p>

      <p className="mt-3 text-[13px] leading-relaxed text-ink-3">
        {afterMaghrib
          ? "Maghrib has passed, so the Hijri date has already turned over to the next day."
          : "The Hijri day turns at maghrib — this date advances this evening."}
      </p>

      <div className="mt-4 flex items-center gap-2 border-t border-line-soft pt-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-ink-2">Sighting offset</p>
          <p className="mt-0.5 text-[13px] leading-snug text-ink-3">
            Computed arithmetically. Shift it to match your local moon sighting.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton
            label="Shift the Hijri date a day earlier"
            onClick={() => onOffset(Math.max(-2, offset - 1))}
            disabled={offset <= -2}
          >
            <Minus />
          </IconButton>
          <span className="tnum w-7 text-center text-[14px] font-medium text-ink">
            {offset > 0 ? `+${offset}` : offset}
          </span>
          <IconButton
            label="Shift the Hijri date a day later"
            onClick={() => onOffset(Math.min(2, offset + 1))}
            disabled={offset >= 2}
          >
            <Plus />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

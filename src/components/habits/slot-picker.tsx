"use client";

import { cn } from "@/lib/cn";
import { Segmented } from "@/components/ui/primitives";
import { SLOT_HINT, SLOT_ICON, SLOT_LABEL, SLOTS, type Slot } from "./habit-meta";

/**
 * Which part of the day a habit belongs to: the kit's segmented control,
 * stretched to the field's width so four parts share it evenly.
 *
 * `disabledReason` greys it out — a stacked habit lands wherever its anchor
 * does — and a fieldset is what disables every segment at once.
 */
export function SlotPicker({
  value, onChange, disabledReason, className,
}: {
  value: Slot;
  onChange: (slot: Slot) => void;
  disabledReason?: string | null;
  className?: string;
}) {
  return (
    <fieldset
      disabled={!!disabledReason}
      title={disabledReason ?? undefined}
      aria-label="Time of day"
      className={cn("min-w-0 disabled:opacity-40", className)}
    >
      <Segmented<Slot>
        value={value}
        onChange={onChange}
        // A grid, not the default inline row: four even parts across the
        // field, so the narrowest phone still fits them on one line.
        className="grid w-full grid-cols-4"
        options={SLOTS.map((slot) => {
          const Icon = SLOT_ICON[slot];
          return {
            value: slot,
            title: SLOT_HINT[slot],
            label: (
              <>
                {/* The icon steps aside on a phone, where the word needs the room. */}
                <Icon className="mr-1.5 size-3.5 shrink-0 max-sm:hidden" />
                {SLOT_LABEL[slot]}
              </>
            ),
          };
        })}
      />
    </fieldset>
  );
}

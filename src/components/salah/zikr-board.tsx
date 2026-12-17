"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, EmptyState, IconButton } from "@/components/ui/primitives";
import { groupNumber, setTotal, type ZikrCounts, type ZikrItem, type ZikrSet } from "./zikr-data";

/**
 * The board.
 *
 * One press records the whole count — the tasbih happens in the hand, this
 * only keeps the record of it. A set presses several at once, which is why
 * its tile shows what it is made of underneath the number it adds.
 *
 * The tiles are big grey buttons, the secondary-button fill at thumb size.
 * A zikr's own colour stays small, an 8px dot beside its name: in B a tint
 * never fills a surface.
 */
export function ZikrBoard({
  items, sets, counts, onPressItem, onPressSet, onAddZikr, onAddSet,
}: {
  items: ZikrItem[];
  sets: ZikrSet[];
  counts: ZikrCounts;
  onPressItem: (item: ZikrItem) => void;
  onPressSet: (set: ZikrSet) => void;
  onAddZikr: () => void;
  onAddSet: () => void;
}) {
  const byId = React.useMemo(
    () => Object.fromEntries(items.map((i) => [i.id, i])) as Record<string, ZikrItem>,
    [items],
  );

  if (items.length === 0) {
    return (
      <EmptyState
        title="No zikr yet"
        description="Make a button for each one you keep — the name and how many a press records. Nothing is here until you put it here."
        action={<Button variant="primary" onClick={onAddZikr}>Add a zikr</Button>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {sets.length > 0 && (
        <section>
          <p className="text-[13px] font-medium text-ink-2">Sets</p>
          {/* grid-cols-1, not the implicit auto column: auto grows to fit the
              nowrap make-up line and pushed the tiles out past the card. */}
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {sets.map((set) => (
              <PressTile
                key={set.id}
                tint={set.tint}
                label={set.label}
                amount={setTotal(set)}
                note={composition(set, byId)}
                onPress={() => onPressSet(set)}
              />
            ))}
            {/* Sets stay one to a row on a phone so their make-up reads in
                full, which leaves this alone in its row — no need for 84px. */}
            <GhostTile label="Add set" onClick={onAddSet} className="max-sm:min-h-11" />
          </div>
        </section>
      )}

      <section>
        {sets.length > 0 && (
          <p className="text-[13px] font-medium text-ink-2">Zikr</p>
        )}
        {/* Two across on a phone: every button stays a big thumb target and
            the whole board fits on one screen instead of a column to scroll. */}
        <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3", sets.length > 0 && "mt-2.5")}>
          {items.map((item) => (
            <PressTile
              key={item.id}
              tint={item.tint}
              label={item.label}
              amount={item.step}
              note={
                counts[item.id]
                  ? `${groupNumber(counts[item.id])} today`
                  : undefined
              }
              onPress={() => onPressItem(item)}
            />
          ))}
          <GhostTile label="Add zikr" onClick={onAddZikr} />
          {sets.length === 0 && <GhostTile label="Add set" onClick={onAddSet} />}
        </div>
      </section>
    </div>
  );
}

function composition(set: ZikrSet, byId: Record<string, ZikrItem>): string | undefined {
  const parts = set.entries
    .filter((e) => e.count > 0)
    .map((e) => `${byId[e.zikrId]?.label ?? "removed"} ${e.count}`);
  return parts.length ? parts.join(" · ") : "empty — nothing to record";
}

/**
 * A tile is a single button with nothing nested inside it, so a press can
 * never land on the wrong thing. Editing lives in Manage, below.
 */
function PressTile({
  tint, label, amount, note, onPress,
}: {
  tint: string;
  label: string;
  amount: number;
  note?: string;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={`${label}, add ${amount}`}
      className={cn(
        "flex min-h-[84px] cursor-pointer flex-col justify-between rounded-md bg-control p-3 text-left",
        "transition-[background-color,transform] duration-150 ease-[var(--ease-out-apple)]",
        "hover:bg-control-hover active:scale-[0.97]",
        // Pressed over and over by a thumb; a press held a beat too long must
        // not start a text selection or raise the iOS callout over the board.
        "touch:select-none touch:[-webkit-touch-callout:none]",
      )}
    >
      <span className="flex items-center gap-2">
        <span aria-hidden className={`tint-${tint} size-2 shrink-0 rounded-full bg-[var(--tint)]`} />
        <span className="min-w-0 text-[14px] font-medium leading-snug text-ink">{label}</span>
      </span>
      {/* On a phone a set's make-up drops under its number when the two do
          not fit side by side, rather than being cut off mid-name. */}
      <span className="flex items-baseline justify-between gap-2 max-sm:flex-wrap max-sm:gap-y-0.5">
        <span className="tnum text-[18px] font-semibold text-ink">+{groupNumber(amount)}</span>
        {note && <span className="min-w-0 truncate text-[13px] text-ink-3 max-sm:whitespace-normal">{note}</span>}
      </span>
    </button>
  );
}

function GhostTile({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-[84px] cursor-pointer items-center justify-center gap-1.5 rounded-md",
        "border border-dashed border-line-strong text-[14px] text-ink-3",
        "transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover hover:text-ink",
        className,
      )}
    >
      <Plus aria-hidden className="size-3.5" />
      {label}
    </button>
  );
}

/**
 * What today holds, and the only place a number can be taken back.
 *
 * A press is easy to make twice; the row that shows the count is where it is
 * corrected, rather than a second gesture on a tile whose whole job is to add.
 */
export function ZikrToday({
  items, counts, onAdjust, emptyLabel = "Nothing recorded today yet.",
}: {
  items: ZikrItem[];
  counts: ZikrCounts;
  onAdjust: (item: ZikrItem, by: number) => void;
  /** The board can be pointed at an older day, and then "today" is a lie. */
  emptyLabel?: string;
}) {
  const rows = items
    .map((item) => ({ item, count: counts[item.id] ?? 0 }))
    .filter((row) => row.count > 0);

  if (rows.length === 0) {
    return <p className="py-3 text-[13px] text-ink-3">{emptyLabel}</p>;
  }

  // Rows on rules rather than chips: each one a name, the count right-aligned
  // in tabular figures, and the minus that takes one press back.
  return (
    <ul className="divide-y divide-line-soft">
      {rows.map(({ item, count }) => (
        <li key={item.id} className="flex min-h-11 items-center gap-3 py-1">
          <span aria-hidden className={`tint-${item.tint} size-2 shrink-0 rounded-full bg-[var(--tint)]`} />
          <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{item.label}</span>
          <span className="tnum text-[14px] font-medium text-ink">{groupNumber(count)}</span>
          <IconButton
            size="md"
            label={`Take ${item.step} off ${item.label}`}
            onClick={() => onAdjust(item, -item.step)}
          >
            <Minus />
          </IconButton>
        </li>
      ))}
    </ul>
  );
}

"use client";

import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/card";
import { Sparkline, useReducedMotion } from "./chart-kit";
import { openSection } from "./sections";

export interface Tile {
  key: string;
  label: string;
  value: string;
  unit?: string;
  /**
   * The sentence behind the number. It is spoken and shown on hover rather than
   * printed — the panel this tile points at states the same thing in full.
   */
  hint: string;
  /** Percentage change against the equally long window before this one. */
  delta?: number | null;
  /** What the delta counts, e.g. "tasks done". Read out with the direction. */
  deltaOf?: string;
  /** The same measure across the window, drawn small beside the number. */
  spark?: number[];
  /** Panel id this tile summarises — the tile becomes a jump button. */
  target?: string;
  targetLabel?: string;
}

/**
 * Direction of travel. Grey on purpose: a week with fewer tasks closed is
 * information, not a failure, so the arrow carries the meaning and no colour
 * competes with the accent.
 */
function Delta({ value, of }: { value: number; of?: string }) {
  const flat = Math.abs(value) < 1;
  const Icon = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
  const subject = of ? `${of} ` : "";

  const words = flat
    ? `${subject}flat against the previous window`
    : `${subject}${Math.abs(Math.round(value))} percent ${value > 0 ? "up on" : "down on"} the previous window`;

  return (
    // role="img" is what makes aria-label legal here — on a bare span it is
    // ignored, which left the direction of change carried by colour alone.
    <span
      role="img"
      aria-label={words}
      title={words}
      className="inline-flex items-center gap-0.5 text-[13px] text-ink-3 tnum"
    >
      <Icon className="size-3.5" aria-hidden />
      {flat ? "flat" : `${Math.abs(Math.round(value))}%`}
    </span>
  );
}

/**
 * One slot of the board, read top to bottom like a timetable slot: what it
 * counts, the number, then a line under it. The line is the window's shape
 * where there is one, and the hint in words where there is not, so every
 * slot ends at the same height.
 */
function TileBody({ tile }: { tile: Tile }) {
  const spark = tile.spark && tile.spark.length > 1 ? tile.spark : null;
  return (
    <>
      <span className="block truncate text-[13px] text-ink-3">{tile.label}</span>

      <span className="mt-1.5 flex items-baseline gap-2">
        <span className="display-serif text-[32px] leading-9 text-ink tnum">{tile.value}</span>
        {tile.unit && <span className="text-[13px] text-ink-3">{tile.unit}</span>}
        {tile.delta != null && (
          <span className="ml-auto shrink-0">
            <Delta value={tile.delta} of={tile.deltaOf} />
          </span>
        )}
      </span>

      <span className="mt-2 block h-5">
        {spark ? (
          <Sparkline values={spark} height={20} fluid />
        ) : (
          <span className="block truncate text-[13px] leading-5 text-ink-3">{tile.hint}</span>
        )}
      </span>
    </>
  );
}

/**
 * The headline board: one card, six slots split by 1px rules, the way the
 * prayer timetable is on Today. Each slot is a button onto the section that
 * explains it — and because that section may be folded, opening it is part
 * of the jump.
 */
export function StatTiles({ tiles, tour }: { tiles: Tile[]; /** `data-tour` anchor for the page tour. */ tour?: string }) {
  const reduced = useReducedMotion();

  function jump(id: string) {
    openSection(id);
    // The panel body mounts on the next frame; scroll once it has height.
    requestAnimationFrame(() => {
      const panel = document.getElementById(id);
      if (!panel) return;
      panel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      panel.querySelector<HTMLButtonElement>("[data-fold-toggle]")?.focus({ preventScroll: true });
    });
  }

  // Each slot draws its own right and bottom rule; the grid hangs 1px past
  // the card on those two sides, so the outermost rules fall outside the clip
  // and the rules hold whichever way the six slots wrap.
  const slot =
    "flex min-w-0 flex-col px-4 py-4 text-left md:px-5 shadow-[inset_-1px_-1px_0_var(--line)]";

  // The three-across step stops short of 1180px rather than leaving the six
  // to override it: Tailwind writes min-[1180px] rules before md ones, so a
  // plain md:grid-cols-3 would win on the desktop too.
  return (
    <Card as="div" className="overflow-hidden" data-tour={tour}>
      <div className="-mb-px -mr-px grid grid-cols-2 md:max-[1180px]:grid-cols-3 min-[1180px]:grid-cols-6">
        {tiles.map((t) => {
          if (!t.target) {
            return (
              <div key={t.key} className={slot}>
                <TileBody tile={t} />
              </div>
            );
          }
          const target = t.target;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => jump(target)}
              title={t.hint}
              aria-label={
                `${t.label}: ${t.value}${t.unit ? ` ${t.unit}` : ""}. ${t.hint}. ` +
                `Go to ${t.targetLabel ?? t.label}.`
              }
              className={cn(
                slot,
                "cursor-pointer transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
              )}
            >
              <TileBody tile={t} />
            </button>
          );
        })}
      </div>
    </Card>
  );
}

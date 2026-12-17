"use client";

import * as React from "react";
import { Download, GitCompareArrows, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { MenuItem, MenuLabel, MenuSeparator, Popover } from "@/components/ui/overlays";
import { MiniEmpty } from "@/components/ui/form";
import type { TagUsage } from "./derive";

/**
 * One control, and everything the page can be steered by lives inside it: which
 * tags every panel is narrowed to, whether the previous window is ghosted in,
 * and the CSV of what is on screen. The count on the button is the only thing
 * that has to be read at rest. Clicking a tag anywhere else on the page still
 * lands here as a chip.
 *
 * It sits in the page header's switcher row, which scrolls sideways on a
 * phone, so nothing in it wraps; the plain-words note of what a filter
 * narrows is the page's to print, under the header.
 */
export function FilterBar({
  tags, active, onToggle, onClear, compare, onCompare, compareLabel, onExport,
}: {
  tags: TagUsage[];
  active: string[];
  onToggle: (tag: string) => void;
  onClear: () => void;
  compare: boolean;
  onCompare: (next: boolean) => void;
  compareLabel: string;
  onExport: () => void;
}) {
  const activeSet = React.useMemo(() => new Set(active), [active]);
  const count = active.length + (compare ? 1 : 0);

  return (
    <div className="flex shrink-0 items-center gap-2" data-tour="stats.filters">
      <Popover
        align="start"
        className="max-h-[360px] w-[304px] overflow-y-auto"
        trigger={
          <button
            type="button"
            aria-haspopup="menu"
            aria-label={
              count
                ? `Filters, ${count} active. Tags, comparison window and export.`
                : "Filters. Tags, comparison window and export."
            }
            className={cn(
              "relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium",
              "touch-hit [--touch-hit:-8px_-4px] cursor-pointer select-none active:translate-y-px",
              "bg-control text-ink transition-[background-color,transform] duration-150 hover:bg-control-hover",
            )}
          >
            <SlidersHorizontal className="size-3.5 text-ink-3" aria-hidden />
            Filters
            {count > 0 && (
              <span
                className="min-w-[18px] rounded-full bg-ink px-1 text-center text-[12px] leading-[18px] text-canvas tnum"
                aria-hidden
              >
                {count}
              </span>
            )}
          </button>
        }
      >
        {() => (
          <div role="menu" aria-label="Filter the whole page, compare, and export">
            <MenuLabel>Narrow every panel by tag</MenuLabel>
            {tags.length === 0 ? (
              <MiniEmpty>
                Nothing in this window carries a tag yet. Tag a task and every panel here can be
                narrowed to it.
              </MiniEmpty>
            ) : (
              <>
                {tags.map((t) => (
                  <MenuItem
                    key={t.name}
                    checked={activeSet.has(t.name)}
                    onClick={() => onToggle(t.name)}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={cn("size-2 shrink-0 rounded-full", t.tint ? `tint-${t.tint}` : "tint-slate")}
                        style={{ background: "var(--tint)" }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate">{t.name}</span>
                      <span className="shrink-0 text-[12px] text-ink-3 tnum">
                        {`${t.tasks}×`}
                      </span>
                    </span>
                  </MenuItem>
                ))}
                {active.length > 0 && (
                  <MenuItem icon={X} onClick={onClear}>Clear all tag filters</MenuItem>
                )}
              </>
            )}

            <MenuSeparator />
            <MenuLabel>This view</MenuLabel>
            <MenuItem
              icon={GitCompareArrows}
              checked={compare}
              onClick={() => onCompare(!compare)}
            >
              {compareLabel}
            </MenuItem>
            <MenuItem icon={Download} onClick={onExport}>
              Export CSV of this window
            </MenuItem>
          </div>
        )}
      </Popover>

      {/* The tag's colour stays a dot: the chip itself is grey, like any
          other chip that is a control rather than a label. */}
      {active.map((tag) => {
        const usage = tags.find((t) => t.name === tag);
        return (
          <button
            key={tag}
            type="button"
            onClick={() => onToggle(tag)}
            aria-label={`Remove the ${tag} filter`}
            className={cn(
              "relative inline-flex h-8 max-w-[200px] shrink-0 items-center gap-1.5 rounded-md px-2.5 cursor-pointer",
              "touch-hit [--touch-hit:-8px_-2px] bg-hover text-[13px] font-medium text-ink",
              "transition-colors duration-150 hover:bg-active",
            )}
          >
            <span
              className={cn("size-2 shrink-0 rounded-full", usage?.tint ? `tint-${usage.tint}` : "tint-slate")}
              style={{ background: "var(--tint)" }}
              aria-hidden
            />
            <span className="truncate">{tag}</span>
            <X className="size-3.5 shrink-0 text-ink-3" aria-hidden />
          </button>
        );
      })}

      {compare && (
        <span className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-ink-3">
          <GitCompareArrows className="size-3.5" aria-hidden />
          {compareLabel}
        </span>
      )}
    </div>
  );
}

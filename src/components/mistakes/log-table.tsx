"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/date";
import type { Mistake } from "@/lib/types";
import { Segmented } from "@/components/ui/primitives";
import { Card, CardHeader, GroupLabel, CARD_PX } from "@/components/ui/card";
import { kindLabel } from "./kinds";

type Filter = "open" | "fixed" | "all";

/** The whole log, grouped by subject, newest first in each. */
export function LogTable({
  mistakes, onOpen, className,
}: {
  mistakes: Mistake[];
  onOpen: (m: Mistake) => void;
  className?: string;
}) {
  const [filter, setFilter] = React.useState<Filter>("all");
  const open = mistakes.filter((m) => !m.fixed_on);
  const fixed = mistakes.filter((m) => m.fixed_on);
  const shown = filter === "open" ? open : filter === "fixed" ? fixed : mistakes;

  const groups = React.useMemo(() => {
    const map = new Map<string, Mistake[]>();
    for (const m of [...shown].sort((a, b) => b.happened_on.localeCompare(a.happened_on))) {
      const key = m.subject?.trim() || "";
      const list = map.get(key);
      if (list) list.push(m);
      else map.set(key, [m]);
    }
    // Named subjects A–Z, the unfiled ones last.
    return [...map.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  }, [shown]);

  if (mistakes.length === 0) return null;

  return (
    <Card className={className} data-tour="mistakes.log">
      <CardHeader
        title="The log"
        meta={`${open.length} open, ${fixed.length} fixed`}
        endBelow="md"
        end={
          <Segmented<Filter>
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All" },
              { value: "open", label: "Open" },
              { value: "fixed", label: "Fixed" },
            ]}
          />
        }
      />
      {shown.length === 0 ? (
        <p className={cn("pb-5 pt-3 text-[14px] text-ink-3", CARD_PX)}>
          {filter === "fixed" ? "Nothing fixed yet. Redo a mistake without help, then mark it fixed." : "Every mistake in the log is fixed."}
        </p>
      ) : (
        <div className="mt-3">
          <div className={cn("grid h-9 grid-cols-[minmax(0,1fr)_128px_96px_48px_96px] items-center gap-4 border-b border-line text-[12px] text-ink-3 max-md:hidden", CARD_PX)}>
            <span>Mistake</span>
            <span>Kind</span>
            <span>When</span>
            <span className="text-right">Times</span>
            <span className="text-right">Status</span>
          </div>
          {groups.map(([subject, rows]) => (
            <div key={subject || "none"}>
              {groups.length > 1 && (
                <div className={cn("flex h-9 items-center border-b border-line-soft", CARD_PX)}>
                  <GroupLabel count={rows.length}>{subject || "No subject"}</GroupLabel>
                </div>
              )}
              <ul>
                {rows.map((m) => (
                  <li key={m.id} className="border-b border-line-soft last:border-b-0">
                    <button
                      type="button"
                      onClick={() => onOpen(m)}
                      className={cn(
                        "grid w-full cursor-pointer items-center gap-x-4 py-2.5 text-left transition-colors duration-150 hover:bg-hover",
                        "grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_128px_96px_48px_96px]",
                        CARD_PX,
                      )}
                    >
                      <span className="min-w-0">
                        <span className={cn("block truncate text-[14px] font-medium leading-5", m.fixed_on ? "text-ink-2" : "text-ink")}>{m.title}</span>
                        <span className="block truncate text-[13px] leading-5 text-ink-3">
                          <span className="md:hidden">{kindLabel(m.kind)}{m.source || m.fix ? " · " : ""}</span>
                          {m.source || m.fix}
                        </span>
                      </span>
                      <span className="truncate text-[13px] text-ink-3 max-md:hidden">{kindLabel(m.kind)}</span>
                      <span className="text-[13px] text-ink-3 tnum max-md:hidden">{formatDate(m.happened_on, { weekday: false })}</span>
                      <span className={cn("text-right text-[13px] tnum max-md:hidden", m.times > 1 ? "text-warn" : "text-ink-3")}>{m.times}×</span>
                      <span className={cn("text-right text-[13px]", m.fixed_on ? "text-ink-3" : "text-ink")}>
                        {m.fixed_on ? "Fixed" : "To redo"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

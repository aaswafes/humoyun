"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { UMR_CATEGORIES, UMR_META, type UmrCategory, type UmrEntry } from "@/lib/umr";
import { Button } from "@/components/ui/primitives";
import { MenuItem, MenuLabel, Popover } from "@/components/ui/overlays";
import { KindDot } from "./category-bar";
import { fmtMin } from "./derive";

// =========================================================
// Time that was recorded but that nothing has said the kind of.
//
// This list is the reason `taskCategory` returns null instead of guessing. A
// guess would look settled and be wrong; a null shows up here, is fixed in two
// taps, and — because the answer is written onto the task or the habit itself
// — never has to be fixed again.
//
// Each row answers through one menu rather than six chips: three waiting rows
// would otherwise list the six kinds three more times on a page that already
// lists them once, in the day ledger.
// =========================================================

interface Row {
  key: string;
  label: string;
  minutes: number;
  entries: UmrEntry[];
  /** the task or habit to write the answer onto, when there is one */
  target: { kind: "task" | "habit"; id: string } | null;
}

function groupRows(entries: UmrEntry[]): Row[] {
  const by = new Map<string, Row>();
  for (const e of entries) {
    if (e.category) continue;
    const target: Row["target"] =
      e.source === "habit" && e.sourceId ? { kind: "habit", id: e.sourceId } : null;

    const key = target ? `${target.kind}:${target.id}` : `label:${e.label.toLowerCase()}`;
    const hit = by.get(key);
    if (hit) {
      hit.minutes += e.minutes;
      hit.entries.push(e);
    } else {
      by.set(key, { key, label: e.label, minutes: e.minutes, entries: [e], target });
    }
  }
  return [...by.values()].sort((a, b) => b.minutes - a.minutes);
}

function KindMenu({ row, onPick }: { row: Row; onPick: (c: UmrCategory) => void }) {
  return (
    <Popover
      align="end"
      className="w-[260px]"
      trigger={
        <Button size="xs" variant="secondary" aria-label={`Choose the kind of living for ${row.label}`}>
          Choose kind
          <ChevronDown className="size-3.5 text-ink-3" />
        </Button>
      }
    >
      {(close) => (
        <div>
          <MenuLabel>{row.label} is…</MenuLabel>
          {UMR_CATEGORIES.map((c) => (
            <MenuItem key={c} onClick={() => { onPick(c); close(); }}>
              <span className="flex items-center gap-2">
                <KindDot category={c} />
                <span>{UMR_META[c].label}</span>
                <span className="truncate text-[13px] text-ink-3">{UMR_META[c].gloss}</span>
              </span>
            </MenuItem>
          ))}
        </div>
      )}
    </Popover>
  );
}

export function UmrTriage({
  entries, className, limit = 6,
}: {
  entries: UmrEntry[];
  className?: string;
  limit?: number;
}) {
  const setTaskUmr = useStore((s) => s.setTaskUmr);
  const setHabitUmr = useStore((s) => s.setHabitUmr);
  const toast = useStore((s) => s.toast);
  const [expanded, setExpanded] = React.useState(false);

  const rows = React.useMemo(() => groupRows(entries), [entries]);
  const total = rows.reduce((n, r) => n + r.minutes, 0);
  const visible = expanded ? rows : rows.slice(0, limit);

  function assign(row: Row, category: UmrCategory) {
    const target = row.target;
    if (!target) {
      toast({
        title: "Nothing to write it on",
        description: "This time came from a source that carries no category of its own. Set a rule in Settings → Umr instead.",
      });
      return;
    }
    if (target.kind === "task") setTaskUmr(target.id, category);
    else setHabitUmr(target.id, category);
    toast({
      title: `${row.label} is ${UMR_META[category].label}`,
      description: `${fmtMin(row.minutes)} moved, and it will answer the same way next time.`,
      tone: "success",
    });
  }

  // Nothing waiting is good news, not a panel: one quiet line, no card.
  if (rows.length === 0) {
    return (
      <p
        className={cn("flex items-center gap-2 px-1 text-[13px] text-ink-3", className)}
        data-tour="umr.triage"
      >
        <Check className="size-4 shrink-0" aria-hidden />
        Every recorded minute has a kind.
      </p>
    );
  }

  return (
    <section
      className={cn("rounded-lg border border-line bg-raised", className)}
      aria-labelledby="umr-triage-title"
      data-tour="umr.triage"
    >
      <header className="flex items-baseline gap-2 px-5 pb-2 pt-4 max-md:px-4">
        <h2 id="umr-triage-title" className="shrink-0 text-[16px] font-medium tracking-[-0.01em] text-ink">
          Uncategorised
        </h2>
        <p className="min-w-0 flex-1 truncate text-[14px] text-ink-3">
          <span className="tnum">{fmtMin(total)}</span> · answering once teaches it
        </p>
      </header>

      <ul className="divide-y divide-line-soft">
        {visible.map((row) => (
          <li key={row.key} className="flex min-h-14 items-center gap-3 px-5 py-2 max-md:px-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium text-ink">{row.label}</p>
              <p className="text-[13px] text-ink-3 tnum">
                <span className="font-mono">{fmtMin(row.minutes)}</span> · {row.entries.length}{" "}
                {row.entries.length === 1 ? "entry" : "entries"}
              </p>
            </div>
            <KindMenu row={row} onPick={(c) => assign(row, c)} />
          </li>
        ))}
      </ul>

      {rows.length > limit && (
        <div className="border-t border-line-soft px-5 py-2 max-md:px-4">
          <Button size="sm" variant="ghost" className="-mx-2" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Show fewer" : `Show all ${rows.length}`}
          </Button>
        </div>
      )}
    </section>
  );
}

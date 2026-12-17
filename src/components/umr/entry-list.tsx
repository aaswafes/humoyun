"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen, Flame, Hand, MoreHorizontal, Moon, Pencil, Trash2, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatTime } from "@/lib/date";
import { UMR_META, type UmrEntry, type UmrSource } from "@/lib/umr";
import { IconButton } from "@/components/ui/primitives";
import { ConfirmDialog, MenuItem, Popover } from "@/components/ui/overlays";
import { MiniEmpty } from "@/components/ui/form";
import { KindDot } from "./category-bar";
import { fmtMin } from "./derive";

// =========================================================
// Everything that made up a day, in order, with where each minute came from —
// as a ledger: clock time in mono, the entry, its kind, its length on the
// right.
//
// The icon is not decoration: it says where a figure came from — a prayer, a
// habit, the day log's sleep, or a minute logged by hand. The words say it
// too, on the row's second line, so it is never carried by the glyph alone.
//
// Every row can be acted on, and that is the point of the menu: a wrong figure
// is noticed here, so this is where it has to be fixable, on any day, not only
// today. A prayer or a habit still opens the page that owns it rather than
// pretending this list does.
// =========================================================

const SOURCE_ICON: Record<UmrSource, LucideIcon> = {
  prayer: BookOpen,
  habit: Flame,
  sleep: Moon,
  manual: Hand,
};

const SOURCE_WORD: Record<UmrSource, string> = {
  prayer: "Declared for a prayer",
  habit: "From a habit",
  sleep: "From the day log",
  manual: "Logged by hand",
};

// Time · entry · kind · length · menu. Below md the time and kind move onto
// the entry's second line, so a 390px row keeps its title whole.
const GRID =
  "grid grid-cols-[minmax(0,1fr)_64px_28px] items-center gap-x-3 md:grid-cols-[56px_minmax(0,1fr)_120px_64px_28px] md:gap-x-4";

export function UmrEntryList({
  entries, hour12, className, emptyLabel = "Nothing recorded yet.",
}: {
  entries: UmrEntry[];
  hour12: boolean;
  className?: string;
  emptyLabel?: string;
}) {
  const remove = useStore((s) => s.remove);
  const toast = useStore((s) => s.toast);
  const router = useRouter();
  const [confirm, setConfirm] = React.useState<UmrEntry | null>(null);

  const sorted = React.useMemo(
    () => [...entries].sort((a, b) => {
      // Entries with a clock time lead, in order; the rest follow by size.
      if (a.startMin != null && b.startMin != null) return a.startMin - b.startMin;
      if (a.startMin != null) return -1;
      if (b.startMin != null) return 1;
      return b.minutes - a.minutes;
    }),
    [entries],
  );

  if (!sorted.length) return <MiniEmpty className={cn("py-6", className)}>{emptyLabel}</MiniEmpty>;

  const head = "text-[12px] font-normal text-ink-3";

  return (
    <div className={className}>
      <div className={cn(GRID, "h-9 border-b border-line px-5 max-md:hidden")} aria-hidden>
        <span className={head}>Time</span>
        <span className={head}>Entry</span>
        <span className={head}>Kind</span>
        <span className={cn(head, "text-right")}>Length</span>
        <span />
      </div>

      <ul className="divide-y divide-line-soft">
        {sorted.map((e) => {
          const Icon = SOURCE_ICON[e.source];
          const meta = e.category ? UMR_META[e.category] : null;
          const time = e.startMin != null ? formatTime(e.startMin, hour12) : null;
          const kind = (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              {e.category ? <KindDot category={e.category} /> : (
                <span className="size-2 shrink-0 rounded-full border-[1.5px] border-ink-3" aria-hidden />
              )}
              <span className="truncate whitespace-nowrap">{meta ? meta.label : "Not set"}</span>
            </span>
          );

          return (
            <li key={e.id} className={cn(GRID, "group/entry min-h-14 px-5 py-2 max-md:px-4")}>
              <span className="font-mono text-[14px] text-ink-2 tnum max-md:hidden">
                {time ?? "—"}
              </span>

              <span className="flex min-w-0 items-center gap-2.5">
                <Icon className="size-4 shrink-0 text-ink-3" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium text-ink">{e.label}</span>
                  <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-3">
                    {/* On a phone the time and the kind keep their width; the
                        source words are what give way. */}
                    {time && <span className="shrink-0 font-mono tnum md:hidden">{time}</span>}
                    {time && <span className="text-ink-4 md:hidden" aria-hidden>·</span>}
                    <span className="shrink-0 md:hidden">{kind}</span>
                    <span className="text-ink-4 md:hidden" aria-hidden>·</span>
                    <span className="truncate">{SOURCE_WORD[e.source]}</span>
                  </span>
                </span>
              </span>

              <span className="min-w-0 text-[13px] text-ink-2 max-md:hidden">{kind}</span>

              <span className="text-right font-mono text-[14px] text-ink tnum">{fmtMin(e.minutes)}</span>

              <span className="flex justify-end">
                <Popover
                  align="end"
                  className="w-[220px]"
                  trigger={
                    <IconButton
                      size="md"
                      label={`Options for ${e.label}`}
                      // Hover is how a mouse finds this menu; on touch it is simply there.
                      className="opacity-0 transition-opacity focus-visible:opacity-100 group-hover/entry:opacity-100 touch:opacity-100"
                    >
                      <MoreHorizontal />
                    </IconButton>
                  }
                >
                  {(close) => (
                    <>
                      {e.source === "manual" && e.sourceId && (
                        <MenuItem icon={Trash2} danger onClick={() => { close(); setConfirm(e); }}>
                          Delete this entry
                        </MenuItem>
                      )}

                      {e.source === "prayer" && (
                        <MenuItem icon={Pencil} onClick={() => { close(); router.push("/salah"); }}>
                          Open Salah
                        </MenuItem>
                      )}

                      {e.source === "habit" && (
                        <MenuItem icon={Pencil} onClick={() => { close(); router.push("/habits"); }}>
                          Open Habits
                        </MenuItem>
                      )}

                      {e.source === "sleep" && (
                        <MenuItem icon={Pencil} onClick={() => { close(); router.push("/"); }}>
                          Edit on Today
                        </MenuItem>
                      )}
                    </>
                  )}
                </Popover>
              </span>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={confirm != null}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const e = confirm;
          if (!e?.sourceId) return;
          remove("umrLogs", e.sourceId);
          toast({
            title: "Removed",
            description: `${fmtMin(e.minutes)} of ${e.label} is off the record.`,
          });
          setConfirm(null);
        }}
        title="Delete this entry?"
        description={
          confirm
            ? `${fmtMin(confirm.minutes)} of ${confirm.label} comes off the record.`
            : undefined
        }
      />
    </div>
  );
}

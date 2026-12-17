"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, History } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, formatDate, friendlyDate } from "@/lib/date";
import { Button, IconButton } from "@/components/ui/primitives";
import { PageTour } from "@/components/tour/tour";
import { SALAH_ZIKR_TOUR } from "@/components/tour/tours/salah";
import { FoldCard, useFold } from "@/components/ui/fold";
import { ZikrBoard, ZikrToday } from "./zikr-board";
import { groupNumber, setDeltas, setTotal, type ZikrItem, type ZikrSet } from "./zikr-data";
import { ZikrManage, type Editing } from "./zikr-manage";
import { buzz, useZikrLog, useZikrPrefs } from "./zikr-prefs";
import { ZikrLifetime, ZikrReport } from "./zikr-report";
import { buildZikrStats } from "./zikr-stats";
import { Card, CardHeader, GRID, MAIN, SIDE } from "@/components/ui/card";


/**
 * Zikr.
 *
 * The counting happens on a tasbih; this keeps the record. One press puts the
 * whole thirty-three down, a set puts several down at once, and everything
 * else on the surface answers what that has come to — this week, this month,
 * this year, and in all.
 *
 * The board records against a chosen day, not against now. A tasbih finished
 * last night and remembered this morning has to land on last night, or the
 * record is a record of when you opened the app.
 */
export function ZikrView({ today }: { today: string }) {
  const dayLogs = useStore((s) => s.dayLogs);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const toast = useStore((s) => s.toast);

  const [prefs, setPrefs] = useZikrPrefs();
  const [date, setDate] = React.useState(today);
  const { counts, add } = useZikrLog(date);
  const isToday = date === today;
  const [editing, setEditing] = React.useState<Editing>({ kind: null });

  const { open: recordOpen, setOpen: setRecordOpen } = useFold("humoyun.salah.zikr.record", true);
  const { open: manageOpen, setOpen: setManageOpen } = useFold("humoyun.salah.zikr.manage", false);

  const stats = React.useMemo(() => buildZikrStats(dayLogs, today), [dayLogs, today]);
  const dayTotal = React.useMemo(
    () => Object.values(counts).reduce((sum, n) => sum + n, 0),
    [counts],
  );

  function pressItem(item: ZikrItem) {
    add({ [item.id]: item.step });
    buzz(12);
  }

  function pressSet(set: ZikrSet) {
    const deltas = setDeltas(set);
    if (!Object.keys(deltas).length) {
      toast({ title: `${set.label} has nothing in it`, description: "Add a line to it in Manage." });
      return;
    }
    add(deltas);
    buzz([12, 40, 12]);
  }

  return (
    <div className={GRID}>
      <PageTour id="salah.zikr" steps={SALAH_ZIKR_TOUR} />
      {/* The main column holds the board and its two folds; the lifetime
          card sits beside it from 1180px and under it below that. The year
          heatmap inside the record scrolls in its own box at any width. */}
      <div className={cn(MAIN, "flex flex-col gap-3")}>
        <Card>
          <div data-tour="salah.zikr.day">
            <CardHeader
              title={
                <span title={formatDate(date, { weekday: true })}>{friendlyDate(date)}</span>
              }
              meta={
                <>
                  <span className="tnum font-medium text-ink">{groupNumber(dayTotal)}</span> recorded
                  {prefs.sets.length > 0 && (
                    <span className="max-sm:hidden">
                      {" · a set records "}
                      <span className="tnum">{groupNumber(setTotal(prefs.sets[0]))}</span> in one press
                    </span>
                  )}
                </>
              }
              end={
                <>
                  {!isToday && (
                    <Button size="sm" variant="ghost" onClick={() => setDate(today)}>
                      Today
                    </Button>
                  )}
                  <IconButton label="Previous day" onClick={() => setDate(addDays(date, -1))}>
                    <ChevronLeft />
                  </IconButton>
                  <IconButton label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>
                    <ChevronRight />
                  </IconButton>
                </>
              }
            />

            {/* A press on an older day is a deliberate act, so the surface says
                so rather than letting it look like today's count. Said in ink,
                with an icon: it needs noticing, not alarm. */}
            {!isToday && (
              <p className="mt-2 flex items-center gap-1.5 px-4 text-[13px] font-medium text-ink md:px-5">
                <History aria-hidden className="size-3.5 shrink-0 text-ink-3" />
                Recording against {formatDate(date, { weekday: true })} — not today.
              </p>
            )}
          </div>

          <div data-tour="salah.zikr.board" className="px-4 pb-4 pt-4 md:px-5 md:pb-5">
            <ZikrBoard
              items={prefs.items}
              sets={prefs.sets}
              counts={counts}
              onPressItem={pressItem}
              onPressSet={pressSet}
              onAddZikr={() => { setManageOpen(true); setEditing({ kind: "item", item: null }); }}
              onAddSet={() => { setManageOpen(true); setEditing({ kind: "set", set: null }); }}
            />
          </div>

          {prefs.items.length > 0 && (
            <div data-tour="salah.zikr.today" className="border-t border-line-soft px-4 pb-2 pt-3 md:px-5">
              <p className="text-[12px] text-ink-3">
                {isToday ? "Recorded today" : `Recorded on ${formatDate(date, { weekday: true })}`}
              </p>
              <ZikrToday
                items={prefs.items}
                counts={counts}
                onAdjust={(item, by) => add({ [item.id]: by })}
                emptyLabel={
                  isToday
                    ? "Nothing recorded today yet."
                    : `Nothing recorded on ${formatDate(date, { weekday: true })} yet.`
                }
              />
            </div>
          )}
        </Card>

        <FoldCard
          className="overflow-hidden"
          tour="salah.zikr.stats"
          title="Statistics and history"
          meta={
            stats.total > 0
              ? `${groupNumber(stats.total)} in all · ${stats.streak} day${stats.streak === 1 ? "" : "s"} running`
              : "Nothing recorded yet"
          }
          open={recordOpen}
          onOpenChange={setRecordOpen}
          bodyClassName="border-t border-line-soft"
        >
          <ZikrReport stats={stats} today={today} items={prefs.items} weekStart={weekStart} />
        </FoldCard>

        <FoldCard
          className="overflow-hidden"
          tour="salah.zikr.manage"
          title="Manage"
          meta={
            prefs.items.length === 0
              ? "Nothing yet — make your first button"
              : `${prefs.items.length} zikr · ${prefs.sets.length} ${prefs.sets.length === 1 ? "set" : "sets"}`
          }
          open={manageOpen}
          onOpenChange={setManageOpen}
          bodyClassName="border-t border-line-soft"
        >
          <ZikrManage
            items={prefs.items}
            sets={prefs.sets}
            lifetime={stats.perZikr}
            editing={editing}
            onEditingChange={setEditing}
            onSaveItem={(item) => setPrefs({
              items: prefs.items.some((i) => i.id === item.id)
                ? prefs.items.map((i) => (i.id === item.id ? item : i))
                : [...prefs.items, item],
            })}
            onDeleteItem={(id) => setPrefs({
              items: prefs.items.filter((i) => i.id !== id),
              // A set pointing at a deleted zikr would press into nothing, so
              // the line goes with it. The counts already recorded stay.
              sets: prefs.sets.map((s) => ({ ...s, entries: s.entries.filter((e) => e.zikrId !== id) })),
            })}
            onSaveSet={(set) => setPrefs({
              sets: prefs.sets.some((s) => s.id === set.id)
                ? prefs.sets.map((s) => (s.id === set.id ? set : s))
                : [...prefs.sets, set],
            })}
            onDeleteSet={(id) => setPrefs({ sets: prefs.sets.filter((s) => s.id !== id) })}
          />
        </FoldCard>
      </div>

      <div data-tour="salah.zikr.lifetime" className={SIDE}>
        <ZikrLifetime stats={stats} today={today} />
      </div>
    </div>
  );
}

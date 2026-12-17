"use client";

import * as React from "react";
import { Check, ChevronDown, MoonStar, Sun, Sunrise } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { dayName, dayNumber, formatRange, formatTime, monthName } from "@/lib/date";
import { prayerLabel } from "@/lib/prayer";
import { PRAYER_NAMES, type PrayerName, type PrayerStatus } from "@/lib/types";
import { IconButton } from "@/components/ui/primitives";
import { PageTour } from "@/components/tour/tour";
import { SALAH_TOUR } from "@/components/tour/tours/salah";
import { HANDLED_STATUSES, PRAYER_STATE, SLOT_WORD } from "./prayer-state";
import { WindowCountdown, useWindowUrgent } from "./countdown";
import { Card, CardFooter, CardHeader, FULL, MAIN } from "@/components/ui/card";
import { Timetable, type TimetableSlot } from "./timetable";
import { beforeItsTime } from "./before-its-time";
import { LocationLine } from "./location-line";
import { PrayerPanel, TickBox } from "./prayer-panel";
import { formatHijri, hijriFor, hijriNote } from "./hijri";
import {
  NAFL_BY_ID, allSunnahIds, rawatibFor, salahDataOf, toggleInList, withSalahData,
  type SunnahDef,
} from "./day-data";
import { duhaWindow, nextPrayer, openWindow, type TimesTriple } from "./windows";

type Row =
  | { kind: "prayer"; key: string; min: number; name: PrayerName }
  | {
      kind: "marker";
      key: string;
      min: number;
      label: string;
      note: string;
      icon: React.ComponentType<{ className?: string }>;
    }
  | {
      kind: "nafl";
      key: string;
      min: number;
      def: SunnahDef;
      icon: React.ComponentType<{ className?: string }>;
    };

/** The time column of the ledger: fixed, so every name starts on one line. */
const TIME_COL = "w-[88px] shrink-0 max-md:hidden";

/**
 * The Today tab: the timetable, and under it the ledger of the day.
 *
 * The timetable is the face of the page and its one hero — six slots in
 * display numerals, the next prayer ruled in accent. Tapping a slot logs it.
 * The ledger below holds everything the board has no room for: the open
 * window and what is left of it, each prayer's details (late, missed, the
 * rawatib, the adhkar after it), duha and witr, and where the times come from.
 *
 * `date` is always today, the day `nowMin` is read from, so a prayer still
 * ahead of the clock cannot be logged yet: not from the board, the ledger or
 * a row's panel (see `beforeItsTime`).
 *
 * Renders two cells of the page's 12-column grid; the month sits in the third.
 */
export function TodayCard({
  date, t, nowMin, showSunnah, onToggleSunnah, hijriOffset,
}: {
  date: string;
  t: TimesTriple;
  nowMin: number;
  showSunnah: boolean;
  onToggleSunnah: () => void;
  hijriOffset: number;
}) {
  const prayers = useStore((s) => s.prayers);
  const dayLogs = useStore((s) => s.dayLogs);
  const cyclePrayer = useStore((s) => s.cyclePrayer);
  const setPrayer = useStore((s) => s.setPrayer);
  const setDayLog = useStore((s) => s.setDayLog);
  const hour12 = useStore((s) => s.hour12);
  const madhab = useStore((s) => s.profile?.madhab ?? "hanafi");

  const [expanded, setExpanded] = React.useState<PrayerName | null>(null);

  const statuses = React.useMemo(() => {
    const map = new Map<PrayerName, PrayerStatus>();
    prayers.forEach((p) => { if (p.date === date) map.set(p.name, p.status); });
    return map;
  }, [prayers, date]);

  const log = React.useMemo(() => dayLogs.find((d) => d.date === date), [dayLogs, date]);
  const data = React.useMemo(() => salahDataOf(log), [log]);
  const rawatib = React.useMemo(() => rawatibFor(madhab), [madhab]);

  const open = openWindow(t, nowMin);
  const next = nextPrayer(t, nowMin);
  const urgent = useWindowUrgent(open?.window.end ?? Number.POSITIVE_INFINITY, 20);

  // Sunrise and duha sit in the same timeline as the five, so the day reads
  // top to bottom in clock order instead of in a footnote. Tahajjud and the
  // last third live on their own tab.
  const rows = React.useMemo<Row[]>(() => {
    const list: Row[] = [
      ...PRAYER_NAMES.map((name) => ({ kind: "prayer" as const, key: name, name, min: t.today[name] })),
      { kind: "marker", key: "sunrise", min: t.today.sunrise, label: "Sunrise", note: "Fajr window closes", icon: Sunrise },
    ];
    if (showSunnah) {
      list.push(
        { kind: "nafl", key: "duha", min: duhaWindow(t).start, def: NAFL_BY_ID["nafl:duha"], icon: Sun },
        { kind: "nafl", key: "witr", min: t.today.isha + 45, def: NAFL_BY_ID["nafl:witr"], icon: MoonStar },
      );
    }
    return list.sort((a, b) => a.min - b.min);
  }, [t, showSunnah]);

  const recorded = PRAYER_NAMES.filter((n) => HANDLED_STATUSES.includes(statuses.get(n) ?? "none")).length;
  const sunnahIds = React.useMemo(() => allSunnahIds(madhab), [madhab]);
  // A day can still hold ids that left this list (the old tahajjud tick), so
  // count only the ones this card can show.
  const sunnahDone = data.sunnah.filter((id) => sunnahIds.includes(id)).length;

  const hijri = hijriFor(date, hijriOffset, nowMin >= t.today.maghrib);
  const note = hijriNote(hijri);

  function toggleNafl(id: string) {
    setDayLog(date, { data: withSalahData(log, { ...data, sunnah: toggleInList(data.sunnah, id) }) });
  }

  // The board: the five and Sunrise in clock order. Only today's next prayer
  // is ruled — after Isha the next one is tomorrow's Fajr, which this board
  // (today's record) does not show; the header's countdown carries it then.
  const slots: TimetableSlot[] = [
    ...PRAYER_NAMES.map((name): TimetableSlot => {
      const status = statuses.get(name) ?? "none";
      const isNext = !next.tomorrow && next.name === name;
      const Icon = PRAYER_STATE[status].icon;
      const label = prayerLabel(name, date);
      const at = t.today[name];
      const time = formatTime(at, hour12);
      const stateWord = (
        <span className={cn("flex items-center gap-1.5", status === "missed" ? "text-danger" : "text-ink-2")}>
          {Icon && <Icon aria-hidden className="size-3.5 shrink-0 stroke-[2.5]" />}
          {SLOT_WORD[status]}
        </span>
      );

      // The same rule as Today's board, so the two boards never disagree: a
      // prayer whose time has not come cannot be prayed yet, so a tap must
      // not log it. Unmarked, it is a locked slot. Marked early (by mistake,
      // or sample data), the tap clears it, and the slot shows the mark
      // beside the countdown, as the ledger below does.
      const early = beforeItsTime({
        date, today: date, nowMin, at, status, name: `${label} at ${time}`, next: isNext,
      });
      if (early) {
        return {
          key: name, name: label, min: at, next: isNext,
          onPress: early.clears ? () => setPrayer(date, name, "none") : undefined,
          locked: !early.clears,
          label: early.label,
          // Two short lines, so a narrow slot never breaks a phrase.
          note: early.clears ? (
            <span className="flex flex-col gap-1">
              <span>{early.note}</span>
              {stateWord}
            </span>
          ) : early.note,
        };
      }

      return {
        key: name,
        name: label,
        min: at,
        next: isNext,
        onPress: () => cyclePrayer(date, name),
        label: `${label} at ${time}, ${SLOT_WORD[status]}. Activate to cycle the status.`,
        note: status === "none" ? "Not marked" : stateWord,
      };
    }),
    {
      key: "sunrise",
      name: "Sunrise",
      min: t.today.sunrise,
      quiet: true,
      note: "Fajr time ends",
    },
  ].sort((a, b) => a.min - b.min);

  return (
    <>
      <PageTour id="salah" steps={SALAH_TOUR} />
      <Timetable className={FULL} slots={slots} hour12={hour12} />

      <Card className={MAIN}>
        <div data-tour="salah.now">
          <CardHeader
            title="Today"
            meta={
              <>
                {dayName(date)} <span className="tnum">{dayNumber(date)}</span> {monthName(date)}
                {" · "}
                <span className="tnum whitespace-nowrap">{formatHijri(hijri)}</span>
                {note && <> · {note}</>}
              </>
            }
            end={
              <button
                type="button"
                aria-pressed={showSunnah}
                onClick={onToggleSunnah}
                data-tour="salah.sunnah"
                className={cn(
                  "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium touch-hit",
                  "transition-[background-color,color] duration-150 ease-[var(--ease-out-apple)] active:translate-y-px",
                  showSunnah ? "bg-active text-ink" : "bg-control text-ink hover:bg-control-hover",
                )}
              >
                {showSunnah && <Check aria-hidden className="size-3.5 stroke-[2.5]" />}
                Sunnah &amp; nafl
                {showSunnah && (
                  <span className="tnum font-normal text-ink-3">
                    {sunnahDone}/{sunnahIds.length}
                  </span>
                )}
              </button>
            }
          />

          {/* What is left of the open window. It steps down to a 22px card
              stat: the board above is the page's one hero. Ink, not accent —
              the accent on this screen belongs to the next prayer. It is a
              duration in words ("59 min"), not in mono: "59:00" would read as
              a clock time right under the board's. */}
          {open ? (
            <div className="relative mt-3 flex items-center gap-x-3 border-t border-line px-4 py-3 md:px-5">
              <span className={cn(TIME_COL, "font-mono tnum text-[14px] text-ink")}>
                {formatRange(open.window.start, open.window.end, hour12, { pad: true })}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium text-ink">
                  {prayerLabel(open.name, date)} is open
                </span>
                <span className="block truncate text-[13px] text-ink-3 max-md:whitespace-normal">
                  {open.dayOffset === -1 ? "Carried from last night · " : ""}
                  Closes at <span className="font-mono tnum">{formatTime(open.window.end, hour12)}</span>
                  {urgent && <span className="font-medium text-ink"> · Closing soon</span>}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="tnum block text-[22px] font-medium leading-none tracking-[-0.02em] text-ink">
                  <WindowCountdown end={open.window.end} />
                </span>
                <span className="mt-1 block text-[13px] text-ink-3">left</span>
              </span>
              <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-active">
                <span
                  className="block h-full bg-ink transition-[width] duration-500 ease-[var(--ease-out-apple)]"
                  style={{ width: `${open.progress * 100}%` }}
                />
              </span>
            </div>
          ) : (
            <p className="mt-3 border-t border-line px-4 py-3 text-[13px] leading-relaxed text-ink-3 md:px-5">
              Nothing is open between sunrise and Dhuhr. That stretch belongs to duha, if you want one.
            </p>
          )}
        </div>

        {/* Column heads only where there are columns: on a phone the time
            moves under each name and the rows are two lines. */}
        <div aria-hidden className="flex h-9 items-center border-b border-line px-4 text-[12px] text-ink-3 max-md:hidden md:px-5">
          <span className={TIME_COL}>Time</span>
          <span className="flex-1">Prayer</span>
        </div>

        <ul data-tour="salah.prayers" className="divide-y divide-line-soft">
          {rows.map((row) => {
            if (row.kind === "marker") {
              return (
                <li key={row.key} className="flex min-h-11 items-center gap-x-3 px-4 py-2 md:px-5">
                  <span className={cn(TIME_COL, "font-mono tnum text-[14px] text-ink-3")}>
                    {formatTime(row.min, hour12, { pad: true })}
                  </span>
                  <span className="min-w-0 flex-1 text-[14px] text-ink-3">
                    {row.label} · {row.note}
                    <span className="md:hidden"> · <span className="font-mono tnum">{formatTime(row.min, hour12)}</span></span>
                  </span>
                </li>
              );
            }

            if (row.kind === "nafl") {
              const ticked = data.sunnah.includes(row.def.id);
              return (
                <li key={row.key}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={ticked}
                    onClick={() => toggleNafl(row.def.id)}
                    className={cn(
                      // The row is the target, so on touch it grows to a fingertip.
                      "flex min-h-14 w-full cursor-pointer items-center gap-x-3 px-4 py-2 text-left md:px-5",
                      "transition-[background-color] duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
                    )}
                  >
                    <span className={cn(TIME_COL, "font-mono tnum text-[14px] text-ink-3")}>
                      {formatTime(row.min, hour12, { pad: true })}
                    </span>
                    <TickBox checked={ticked} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-[14px] font-medium", ticked ? "text-ink-3" : "text-ink")}>
                        {row.def.label} <span className="font-normal text-ink-3">· {row.def.rakat}</span>
                      </span>
                      <span className="block text-[13px] text-ink-3">
                        <span className="md:hidden"><span className="font-mono tnum">{formatTime(row.min, hour12, { pad: true })}</span> · </span>
                        {row.def.detail}
                      </span>
                    </span>
                  </button>
                </li>
              );
            }

            const status = statuses.get(row.name) ?? "none";
            const StateIcon = PRAYER_STATE[status].icon;
            const isOpen = expanded === row.name;
            const panelId = `salah-panel-${row.name}`;
            const adhkarDone = (data.adhkar[row.name] ?? []).length;
            const slots = [rawatib[row.name].before, rawatib[row.name].after].filter(Boolean) as SunnahDef[];
            const slotsDone = slots.filter((s) => data.sunnah.includes(s.id)).length;
            const label = prayerLabel(row.name, date);
            const time = formatTime(row.min, hour12);
            // The same time as it stands in the ledger's column.
            const columnTime = formatTime(row.min, hour12, { pad: true });

            // The board's rule, row by row, so the slot and its row never
            // disagree: before its time a prayer cannot be logged, so the row
            // says when it comes and only a mark made too early can be pressed,
            // to clear it. Once the time has come the row cycles as it always
            // did, and late and missed are still recorded from its panel.
            const early = beforeItsTime({
              date, today: date, nowMin, at: row.min, status,
              name: `${label} at ${time}`, next: !next.tomorrow && next.name === row.name,
            });
            const locked = !!early && !early.clears;

            const face = (
              <>
                <span className={cn(TIME_COL, "font-mono tnum text-[14px] text-ink")}>{columnTime}</span>
                {/* The board's mark, bare: a 14px icon beside the word, the
                    same pair the slot above shows. A fixed box, so a row
                    with no mark yet still lines its name up. */}
                <span aria-hidden className="grid size-4 shrink-0 place-items-center">
                  {StateIcon && (
                    <StateIcon
                      className={cn("size-3.5 stroke-[2.5]", status === "missed" ? "text-danger" : "text-ink-2")}
                    />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-medium text-ink">{label}</span>
                  <span className="block truncate text-[13px] text-ink-3 max-md:whitespace-normal">
                    <span className="md:hidden"><span className="font-mono tnum">{columnTime}</span> · </span>
                    {/* Before its time the row counts down in the slot's own
                        words; a mark made early follows, as it does there. */}
                    {early && (
                      <>
                        <span className="tnum">{early.note}</span>
                        {early.clears && " · "}
                      </>
                    )}
                    {!locked && (
                      <span className={status === "missed" ? "text-danger" : undefined}>{SLOT_WORD[status]}</span>
                    )}
                    {adhkarDone > 0 && (
                      <>
                        {" · "}
                        <span className="tnum">{adhkarDone}</span> adhkar
                      </>
                    )}
                    {showSunnah && slots.length > 0 && (
                      <>
                        {" · sunnah "}
                        <span className="tnum">{slotsDone}/{slots.length}</span>
                      </>
                    )}
                  </span>
                </span>
              </>
            );
            const rowBox = "flex min-h-14 min-w-0 flex-1 items-center gap-x-3 py-2 pl-4 pr-2 text-left md:pl-5";

            return (
              <li key={row.key}>
                <div className="flex items-center pr-2 md:pr-3">
                  {/* Nothing to press until its time comes, so nothing that
                      looks pressable: no hover, no pointer. It stays the same
                      button, disabled, so clearing an early mark from the
                      keyboard leaves focus on the row (see `beforeItsTime`). */}
                  <button
                    type="button"
                    onClick={
                      locked ? undefined
                      : () => (early ? setPrayer(date, row.name, "none") : cyclePrayer(date, row.name))
                    }
                    aria-label={early?.label ?? `${label} at ${time}, ${SLOT_WORD[status]}. Activate to cycle the status.`}
                    aria-disabled={locked || undefined}
                    tabIndex={locked ? -1 : undefined}
                    className={cn(
                      rowBox,
                      !locked &&
                        "cursor-pointer transition-[background-color] duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
                    )}
                  >
                    {face}
                  </button>

                  <IconButton
                    size="md"
                    label={`${prayerLabel(row.name, date)} details`}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setExpanded(isOpen ? null : row.name)}
                  >
                    <ChevronDown
                      className={cn(
                        "transition-transform duration-200 ease-[var(--ease-out-apple)]",
                        isOpen && "rotate-180",
                      )}
                    />
                  </IconButton>
                </div>

                {isOpen && (
                  <PrayerPanel
                    id={panelId}
                    date={date}
                    name={row.name}
                    status={status}
                    early={early}
                    showSunnah={showSunnah}
                    madhab={madhab}
                  />
                )}
              </li>
            );
          })}
        </ul>

        <CardFooter>
          <span className="tnum font-medium text-ink">{recorded} of 5</span> recorded. Once a prayer&rsquo;s time has
          come, tap it to cycle: not marked, prayed, jamaah, qadha. Open a row for late, missed, the rawatib around it
          and the adhkar after it.
        </CardFooter>
        <CardFooter>
          <div data-tour="salah.location">
            <LocationLine />
          </div>
        </CardFooter>
      </Card>
    </>
  );
}

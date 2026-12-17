"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { prayerLabel } from "@/lib/prayer";
import type { PrayerName, PrayerStatus } from "@/lib/types";
import { Button } from "@/components/ui/primitives";
import { SLOT_WORD, StatusPicker } from "./prayer-state";
import type { BeforeItsTime } from "./before-its-time";
import {
  ADHKAR, ADHKAR_IDS, adhkarFor, rawatibFor, salahDataOf, setAdhkar,
  toggleInList, withSalahData, type SunnahDef,
} from "./day-data";

/** The kit checkbox's look — an ink square when ticked — for a row that is itself the checkbox. */
export function TickBox({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-sm border-[1.5px]",
        "transition-[background-color,border-color] duration-150 ease-[var(--ease-out-apple)]",
        checked ? "border-ink bg-ink text-canvas" : "border-ink-3",
      )}
    >
      {checked && <Check className="size-2.5 stroke-[3.5]" />}
    </span>
  );
}

/**
 * One tick. A whole button rather than a checkbox next to a label, so the
 * row is a single target and the name is the accessible name.
 */
export function TickRow({
  checked, onToggle, title, detail, className,
}: {
  checked: boolean;
  onToggle: () => void;
  title: string;
  detail?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      className={cn(
        // The row is the target, so on touch it grows rather than borrowing
        // an invisible margin from the row beneath it.
        "flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-left touch:min-h-11",
        "transition-[background-color] duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
        className,
      )}
    >
      <TickBox checked={checked} />
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-[14px]", checked ? "text-ink-3" : "text-ink")}>{title}</span>
        {detail && <span className="block truncate text-[13px] text-ink-3">{detail}</span>}
      </span>
    </button>
  );
}

/**
 * The optional half of a prayer, folded away until asked for: the exact
 * status, the rawatib around it, and the adhkar that follow it.
 */
export function PrayerPanel({
  id, date, name, status, early, showSunnah, madhab,
}: {
  id: string;
  date: string;
  name: PrayerName;
  status: PrayerStatus;
  /** Set while its time has not come: the status can then only be cleared, never chosen. */
  early: BeforeItsTime | null;
  showSunnah: boolean;
  madhab: string;
}) {
  const dayLogs = useStore((s) => s.dayLogs);
  const setDayLog = useStore((s) => s.setDayLog);
  const setPrayer = useStore((s) => s.setPrayer);

  const log = React.useMemo(() => dayLogs.find((d) => d.date === date), [dayLogs, date]);
  const data = React.useMemo(() => salahDataOf(log), [log]);
  const done = adhkarFor(data, name);
  // The panel's day is one dated day, so a Friday's Dhuhr is Jumu'ah here
  // too, as on the row, the slot and the details button above it.
  const label = prayerLabel(name, date);
  const sentence = React.useRef<HTMLParagraphElement>(null);

  const rawatib = rawatibFor(madhab)[name];
  const sunnahDefs = [rawatib.before, rawatib.after].filter((d): d is SunnahDef => !!d);

  function writeAdhkar(ids: string[]) {
    setDayLog(date, { data: withSalahData(log, setAdhkar(data, name, ids)) });
  }

  function toggleSunnah(sunnahId: string) {
    setDayLog(date, { data: withSalahData(log, { ...data, sunnah: toggleInList(data.sunnah, sunnahId) }) });
  }

  // Clear goes with the mark it clears, and focus would go with it, to the
  // page. It moves to the sentence beside it instead, which is the press's
  // result: rendered first (flushSync), so it is read in its new words.
  function clearEarly() {
    flushSync(() => setPrayer(date, name, "none"));
    sentence.current?.focus();
  }

  const allDone = done.length === ADHKAR.length;

  return (
    // An inset region under its row, not a box: inside a card the parts are
    // set apart by rules, never by a second surface. On a desktop it lines
    // up with the prayer column, past the ledger's time column.
    <div id={id} className="anim-fade border-t border-line-soft px-4 pb-4 pt-3 md:pl-[120px] md:pr-5">
      <p className="text-[12px] text-ink-3">How it went</p>
      {early ? (
        // Before its time there is nothing to choose between: it cannot have
        // been prayed yet, late or otherwise. The picker comes back once the
        // time has; until then a mark made early can only be cleared.
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p ref={sentence} tabIndex={-1} className="min-w-0 flex-1 text-[13px] text-ink-3">
            {early.clears ? (
              <>Marked {SLOT_WORD[status].toLowerCase()} before its time.</>
            ) : (
              <>
                <span className="tnum">{early.note}</span>. {label} can be marked once its time comes.
              </>
            )}
          </p>
          {early.clears && (
            <Button size="sm" variant="secondary" aria-label={early.label} onClick={clearEarly}>
              Clear
            </Button>
          )}
        </div>
      ) : (
        <StatusPicker
          className="mt-2"
          status={status}
          label={label}
          onPick={(next) => setPrayer(date, name, next)}
        />
      )}

      {showSunnah && sunnahDefs.length > 0 && (
        <div className="mt-4 border-t border-line-soft pt-3">
          <p className="text-[12px] text-ink-3">Rawatib</p>
          <div className="mt-1 -mx-2">
            {sunnahDefs.map((def) => (
              <TickRow
                key={def.id}
                checked={data.sunnah.includes(def.id)}
                onToggle={() => toggleSunnah(def.id)}
                title={`${def.label} · ${def.rakat}`}
                detail={def.detail}
              />
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 border-t border-line-soft pt-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] text-ink-3">Adhkar after {label}</p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => writeAdhkar(allDone ? [] : [...ADHKAR_IDS])}
          >
            {allDone ? "Clear" : "Tick all"}
          </Button>
        </div>

        <div className="mt-1 -mx-2 grid gap-x-2 sm:grid-cols-2">
          {ADHKAR.map((dhikr) => (
            <TickRow
              key={dhikr.id}
              checked={done.includes(dhikr.id)}
              onToggle={() => writeAdhkar(toggleInList(done, dhikr.id))}
              title={dhikr.label}
              detail={dhikr.detail}
            />
          ))}
        </div>

        <p className="mt-1.5 text-[13px] text-ink-3">
          Optional, and never counted against you — <span className="tnum">{done.length}</span> of{" "}
          <span className="tnum">{ADHKAR.length}</span> ticked today.
        </p>
      </div>
    </div>
  );
}

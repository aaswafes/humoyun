// =========================================================
// Before its time.
//
// A prayer cannot be prayed before its time comes, so nothing may record one
// then: not the timetable, not the ledger under it, not a month's mark, the
// calendar's markers or Today's board. Every surface that writes a prayer's
// status asks this one function first, so no two of them can disagree about
// whether Isha can be marked at 17:30.
//
// Qazo never asks. It counts prayers made up for years already gone, and a
// prayer made up has no time of its own to wait for.
// =========================================================

import { diffDays } from "@/lib/date";
import type { PrayerStatus } from "@/lib/types";
import { SLOT_WORD } from "./prayer-state";
import { inMinutes } from "./timetable";

/**
 * Whether a prayer's time has come: whether the clock has reached its start,
 * counted from its own day's midnight. Every prayer of a past day's has (late
 * and missed ones are still recorded there), none of a future day's has, and
 * one of today's has once the clock reaches it. The one start that crosses a
 * midnight is an Isha anchored past it (`anchorIsha`, 1502 for 01:02): never
 * on its own date, and on the next one only once the small hours reach it.
 */
export function timeHasCome(date: string, at: number, today: string, nowMin: number): boolean {
  return diffDays(date, today) * 1440 + at <= nowMin;
}

export interface BeforeItsTime {
  /** "In 59 min" for today's next prayer, "Not yet" for any other. */
  note: string;
  /** The accessible name of the slot, row or mark that shows it. */
  label: string;
  /**
   * Marked anyway (an old record, another device, sample data), so a press
   * clears it back to none. Unmarked, there is nothing a press could honestly
   * do, and the control is not pressable at all. It stays the same button,
   * though, disabled with `aria-disabled` and out of the tab order: a mark
   * cleared from the keyboard must leave focus where it was, and a control
   * that turns into a div, or gets `disabled`, drops it to the page.
   */
  clears: boolean;
}

/**
 * A prayer whose time has not come, in the words every surface uses for it;
 * null once it has, when a press records it as usual.
 */
export function beforeItsTime({
  date, today, nowMin, at, status, name, next = false,
}: {
  date: string;
  today: string;
  nowMin: number;
  /**
   * Its start, in minutes from its own day's midnight, so above 1440 for an
   * Isha after midnight. Only today's, and such an Isha of yesterday's, can
   * be ahead of the clock; any other day is wholly past or wholly to come.
   */
  at: number;
  status: PrayerStatus;
  /** What the label calls it: "Isha at 18:29", or "Isha on Thu, 17 Dec" where no time is shown. */
  name: string;
  /** Today's next prayer counts down ("In 59 min") instead of saying "Not yet". */
  next?: boolean;
}): BeforeItsTime | null {
  if (timeHasCome(date, at, today, nowMin)) return null;
  const note = next && date === today ? inMinutes(at - nowMin) : "Not yet";
  if (status === "none") return { note, label: `${name}, ${note.toLowerCase()}.`, clears: false };
  // The slot's own word, so a screen reader hears "in jamaah" where the
  // board and the ledger show "In jamaah".
  return {
    note,
    label: `${name}, marked ${SLOT_WORD[status].toLowerCase()} before its time. Activate to clear it.`,
    clears: true,
  };
}

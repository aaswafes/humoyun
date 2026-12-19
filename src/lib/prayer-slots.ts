// =========================================================
// Prayer slots: the day cut into the five stretches between prayers.
//
// A task's `prayer_slot` names the prayer its stretch STARTS at:
//   fajr    = Fajr → Dhuhr
//   dhuhr   = Dhuhr → Asr
//   asr     = Asr → Maghrib
//   maghrib = Maghrib → Isha
//   isha    = Isha → Fajr (the night)
// The Telegram bot sends each stretch's list when its prayer comes in.
// A timed task needs no slot: its clock time already says which stretch
// it falls in (`slotAt`).
// =========================================================

import type { PrayerName } from "./types";

export type PrayerSlot = PrayerName;

export const PRAYER_SLOTS: PrayerSlot[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

const NAME: Record<PrayerSlot, string> = {
  fajr: "Fajr", dhuhr: "Dhuhr", asr: "Asr", maghrib: "Maghrib", isha: "Isha",
};

const NEXT: Record<PrayerSlot, PrayerSlot> = {
  fajr: "dhuhr", dhuhr: "asr", asr: "maghrib", maghrib: "isha", isha: "fajr",
};

/** "Fajr – Dhuhr" */
export function slotLabel(slot: PrayerSlot): string {
  return `${NAME[slot]} – ${NAME[NEXT[slot]]}`;
}

/** "After Fajr": the short form for chips. */
export function slotShort(slot: PrayerSlot): string {
  return `After ${NAME[slot]}`;
}

export function isPrayerSlot(v: unknown): v is PrayerSlot {
  return typeof v === "string" && (PRAYER_SLOTS as string[]).includes(v);
}

type Times = Record<PrayerName, number>;

/**
 * The stretch a minute of the day falls in. Before Fajr is still last
 * night's Isha stretch.
 */
export function slotAt(times: Times, minute: number): PrayerSlot {
  for (let i = PRAYER_SLOTS.length - 1; i >= 0; i--) {
    if (minute >= times[PRAYER_SLOTS[i]]) return PRAYER_SLOTS[i];
  }
  return "isha";
}

/** The stretch a task belongs to: its chosen slot, else its clock time's. */
export function slotOfTask(
  t: { prayer_slot?: PrayerSlot | null; start_min: number | null },
  times: Times,
): PrayerSlot | null {
  if (t.prayer_slot) return t.prayer_slot;
  if (t.start_min != null) return slotAt(times, t.start_min);
  return null;
}

/** "after asr" / "asrdan keyin" anywhere in the sentence picks Asr's stretch. */
const SLOT_WORDS: [RegExp, PrayerSlot][] = [
  [/\s(?:after\s+fajr|bomdoddan\s+keyin)(?=\s|$)/i, "fajr"],
  [/\s(?:after\s+(?:dhuhr|zuhr|jumu'?ah)|peshindan\s+keyin)(?=\s|$)/i, "dhuhr"],
  [/\s(?:after\s+asr|asrdan\s+keyin)(?=\s|$)/i, "asr"],
  [/\s(?:after\s+maghrib|shomdan\s+keyin)(?=\s|$)/i, "maghrib"],
  [/\s(?:after\s+isha|xuftondan\s+keyin)(?=\s|$)/i, "isha"],
];

export function slotFromText(text: string): { slot: PrayerSlot | null; rest: string } {
  for (const [re, slot] of SLOT_WORDS) {
    const padded = ` ${text} `;
    if (re.test(padded)) return { slot, rest: padded.replace(re, " ").replace(/\s+/g, " ").trim() };
  }
  return { slot: null, rest: text };
}

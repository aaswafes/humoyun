// =========================================================
// Hifz — memorising the Quran, by the method in Husayn Buxoriy's lesson
// "Qur'on yodlashdagi samarali uslublar":
//
//  1. Sabaq. The new lesson is as much as you can learn in one hour (most
//     people: half a page). Learn it late in the evening, last thing before
//     sleep — no phone after.
//  2. Sabqi. At 4–5 AM recite it from memory, 33 times. Each lesson is then
//     recited 30 times a day for three days, so every morning carries the
//     last three lessons. Looking at the page does not count.
//  3. Murojaa. Everything older is recited fast, on a rotation that grows
//     with what you know: under 2 juz all of it daily, then 2 juz a day,
//     2.5 from 10 juz, 3 from 15, 4 from 20, and 5 from 25 — a khatm a week.
//  4. One rest day a week with no new lesson (Friday by default).
//  5. Consistency over zeal: a light daily task, and a sadaqa you owe for
//     every day you skip.
//
// Pure: no store, no React, no "@/" imports — tested in tests/hifz.test.mts.
// Settings live in `profile.prefs.hifz`; each day's record in
// `day_logs.data.hifz`. Nothing derived is stored: where you are, what is due
// and what you owe are all worked out from those two.
// =========================================================

import { SURAHS, ayahPosition, rangePages, surah, surahPages } from "./surahs.ts";

// ---------------------------------------------------------
// Shapes
// ---------------------------------------------------------

export type HifzDirection = "back" | "forward";
export type HifzMode = "work" | "full";

/** A point in the mushaf: the last ayah memorised of surah `s` (0 = none yet). */
export interface Cursor {
  s: number;
  a: number;
}

export interface HifzPayment {
  on: string;
  amount: number;
}

export interface HifzPrefs {
  /** Set up at least once. */
  on: boolean;
  direction: HifzDirection;
  /**
   * Where you stood when you last said so by hand. Going back, every surah
   * after `base.s` is known plus ayahs 1..a of it; going forward, every surah
   * before it plus 1..a. `baseAt` orders it against logged lessons.
   */
  base: Cursor;
  baseAt: string;
  /** Pages in one new lesson. */
  size: number;
  /** Pages you learn in one hour, from the capacity test; null until taken. */
  capacity: number | null;
  mode: HifzMode;
  /** Weekday with no new lesson, 0 = Sunday; null for none. */
  restDay: number | null;
  /** Days before this are never counted as missed. */
  startedOn: string;
  /** So'm owed as sadaqa per missed day; 0 turns the pledge off. */
  pledge: number;
  paid: HifzPayment[];
}

/** One lesson learned: ayahs `from..to` of surah `s`. */
export interface HifzLesson {
  s: number;
  from: number;
  to: number;
  /** When it was logged, ISO timestamp — orders it against a by-hand base. */
  at: string;
}

/** What `day_logs.data.hifz` holds for one day. */
export interface HifzDay {
  /** The new lesson learned that evening. */
  lesson?: HifzLesson;
  /** Recitations from memory, keyed by the date of the lesson recited. */
  reps?: Record<string, number>;
  /** The murojaa portion done: index into that day's rotation, of `n`. */
  murojaa?: { i: number; n: number };
}

export const NEW_TARGET = 33;
export const SABQI_TARGET = 30;
export const SABQI_DAYS = 3;
/** Fast recitation (hadr): about 25 minutes a juz when well memorised. */
export const MINUTES_PER_PAGE = 1.25;
export const JUZ_PAGES = 20;

export function defaultPrefs(today: string): HifzPrefs {
  return {
    on: false,
    direction: "back",
    base: { s: 114, a: 0 },
    baseAt: `${today}T00:00:00.000Z`,
    size: 0.5,
    capacity: null,
    mode: "work",
    restDay: 5,
    startedOn: today,
    pledge: 0,
    paid: [],
  };
}

// ---------------------------------------------------------
// Reading what is stored — tolerant of anything
// ---------------------------------------------------------

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clampSurah(n: number): number {
  return Math.max(1, Math.min(114, Math.round(n)));
}

function asCursor(v: unknown, fallback: Cursor): Cursor {
  if (!v || typeof v !== "object") return fallback;
  const r = v as Record<string, unknown>;
  const s = clampSurah(num(r.s, fallback.s));
  const a = Math.max(0, Math.min(surah(s).ayahs, Math.round(num(r.a, 0))));
  return { s, a };
}

export function readPrefs(raw: unknown, today: string): HifzPrefs {
  const d = defaultPrefs(today);
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Record<string, unknown>;
  const paid: HifzPayment[] = Array.isArray(r.paid)
    ? r.paid.flatMap((p) => {
        if (!p || typeof p !== "object") return [];
        const x = p as Record<string, unknown>;
        const amount = num(x.amount, 0);
        return typeof x.on === "string" && amount > 0 ? [{ on: x.on, amount }] : [];
      })
    : [];
  const size = num(r.size, d.size);
  const cap = r.capacity == null ? null : num(r.capacity, 0);
  const rest = r.restDay == null ? null : Math.round(num(r.restDay, 5));
  return {
    on: r.on === true,
    direction: r.direction === "forward" ? "forward" : "back",
    base: asCursor(r.base, d.base),
    baseAt: typeof r.baseAt === "string" ? r.baseAt : d.baseAt,
    size: size > 0 && size <= 20 ? size : d.size,
    capacity: cap && cap > 0 ? cap : null,
    mode: r.mode === "full" ? "full" : "work",
    restDay: rest != null && rest >= 0 && rest <= 6 ? rest : null,
    startedOn: typeof r.startedOn === "string" && ISO_DAY.test(r.startedOn) ? r.startedOn : d.startedOn,
    pledge: Math.max(0, num(r.pledge, 0)),
    paid,
  };
}

export function readDay(data: unknown): HifzDay {
  const raw = (data as Record<string, unknown> | undefined)?.hifz;
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const out: HifzDay = {};
  if (r.lesson && typeof r.lesson === "object") {
    const l = r.lesson as Record<string, unknown>;
    const s = clampSurah(num(l.s, 0) || 1);
    const max = surah(s).ayahs;
    const from = Math.max(1, Math.min(max, Math.round(num(l.from, 1))));
    const to = Math.max(from, Math.min(max, Math.round(num(l.to, from))));
    out.lesson = { s, from, to, at: typeof l.at === "string" ? l.at : "" };
  }
  if (r.reps && typeof r.reps === "object") {
    const reps: Record<string, number> = {};
    for (const [k, v] of Object.entries(r.reps as Record<string, unknown>)) {
      const n = Math.floor(num(v, 0));
      if (ISO_DAY.test(k) && n > 0) reps[k] = n;
    }
    if (Object.keys(reps).length) out.reps = reps;
  }
  if (r.murojaa && typeof r.murojaa === "object") {
    const m = r.murojaa as Record<string, unknown>;
    out.murojaa = { i: Math.max(0, Math.round(num(m.i, 0))), n: Math.max(1, Math.round(num(m.n, 1))) };
  }
  return out;
}

/** Writes the day's hifz block back, leaving salah, zikr and tahajjud alone. */
export function withDay(data: Record<string, unknown> | null | undefined, next: HifzDay): Record<string, unknown> {
  const clean: HifzDay = {};
  if (next.lesson) clean.lesson = next.lesson;
  if (next.reps) {
    const reps = Object.fromEntries(Object.entries(next.reps).filter(([, n]) => n > 0));
    if (Object.keys(reps).length) clean.reps = reps;
  }
  if (next.murojaa) clean.murojaa = next.murojaa;
  const rest = { ...(data ?? {}) };
  if (!clean.lesson && !clean.reps && !clean.murojaa) {
    delete rest.hifz;
    return rest;
  }
  return { ...rest, hifz: clean };
}

// ---------------------------------------------------------
// Dates — calendar days, no time zone (same rules as revision/ladder.ts)
// ---------------------------------------------------------

function toUTC(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function shift(iso: string, days: number): string {
  return new Date(toUTC(iso) + days * 86_400_000).toISOString().slice(0, 10);
}

export function weekdayOf(iso: string): number {
  return new Date(toUTC(iso)).getUTCDay();
}

function daysBetween(a: string, b: string): number {
  return Math.round((toUTC(b) - toUTC(a)) / 86_400_000);
}

// ---------------------------------------------------------
// Where you stand
// ---------------------------------------------------------

/** A day's record with its date, as the readers below take them. */
export interface DayEntry {
  date: string;
  day: HifzDay;
}

/** Lessons logged after the by-hand base, oldest first. */
export function lessonsSince(prefs: HifzPrefs, days: DayEntry[]): (HifzLesson & { date: string })[] {
  return days
    .filter((d) => d.day.lesson && d.day.lesson.at > prefs.baseAt)
    .map((d) => ({ ...(d.day.lesson as HifzLesson), date: d.date }))
    .sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
}

/** The last ayah memorised: the newest lesson, or the base if none is newer. */
export function cursorOf(prefs: HifzPrefs, days: DayEntry[]): Cursor {
  const lessons = lessonsSince(prefs, days);
  const last = lessons[lessons.length - 1];
  return last ? { s: last.s, a: last.to } : prefs.base;
}

/** One stretch of ayahs inside a surah. */
export interface Span {
  s: number;
  from: number;
  to: number;
}

/** Everything memorised, in mushaf order. */
export function memorised(direction: HifzDirection, cursor: Cursor): Span[] {
  const spans: Span[] = [];
  const partial = cursor.a > 0 ? [{ s: cursor.s, from: 1, to: cursor.a }] : [];
  if (direction === "back") {
    spans.push(...partial);
    for (let s = cursor.s + 1; s <= 114; s++) spans.push({ s, from: 1, to: surah(s).ayahs });
  } else {
    for (let s = 1; s < cursor.s; s++) spans.push({ s, from: 1, to: surah(s).ayahs });
    spans.push(...partial);
  }
  return spans;
}

export function pagesOfSpans(spans: Span[]): number {
  return spans.reduce((sum, x) => sum + rangePages(x.s, x.from, x.to), 0);
}

/** The next surah to start after finishing `s`, or null at the end. */
function nextSurah(direction: HifzDirection, s: number): number | null {
  const n = direction === "back" ? s - 1 : s + 1;
  return n >= 1 && n <= 114 ? n : null;
}

/**
 * The lesson after the cursor: about `size` pages from where you stopped,
 * inside one surah. A leftover under a third of a lesson joins this one so a
 * surah never ends on a two-ayah scrap.
 */
export function nextLesson(direction: HifzDirection, cursor: Cursor, size: number): Span | null {
  let s = cursor.s;
  let a = cursor.a;
  if (a >= surah(s).ayahs) {
    const n = nextSurah(direction, s);
    if (n == null) return null;
    s = n;
    a = 0;
  }
  const total = surah(s).ayahs;
  const chunk = Math.max(1, Math.round((total * size) / surahPages(s)));
  let to = Math.min(total, a + chunk);
  if (total - to > 0 && total - to < chunk / 3) to = total;
  return { s, from: a + 1, to };
}

export function spanLabel(x: Span): string {
  const name = surah(x.s).name;
  if (x.from <= 1 && x.to >= surah(x.s).ayahs) return name;
  return x.from === x.to ? `${name} ${x.from}` : `${name} ${x.from}–${x.to}`;
}

export function spanPage(x: Span): number {
  return Math.floor(ayahPosition(x.s, x.from));
}

// ---------------------------------------------------------
// Juz map
// ---------------------------------------------------------

function juzStart(n: number): number {
  return n <= 1 ? 1 : 22 + (n - 2) * 20;
}

function juzEnd(n: number): number {
  return n >= 30 ? 604 : juzStart(n + 1) - 1;
}

export interface JuzFill {
  juz: number;
  /** 0..1 memorised. */
  fill: number;
}

/** How much of each juz is memorised, from the page position of each span. */
export function juzFill(spans: Span[]): JuzFill[] {
  const ranges = spans.map((x) => {
    const start = ayahPosition(x.s, x.from);
    return [start, start + rangePages(x.s, x.from, x.to)] as const;
  });
  return Array.from({ length: 30 }, (_, i) => {
    const juz = i + 1;
    const lo = juzStart(juz);
    const hi = juzEnd(juz) + 1;
    let covered = 0;
    for (const [a, b] of ranges) covered += Math.max(0, Math.min(b, hi) - Math.max(a, lo));
    return { juz, fill: Math.min(1, covered / (hi - lo)) };
  });
}

// ---------------------------------------------------------
// Sabqi — the last three lessons, recited every morning
// ---------------------------------------------------------

export interface SabqiItem extends Span {
  /** The evening it was learned — the key its recitations are counted under. */
  date: string;
  target: number;
  done: number;
}

/**
 * The last three lessons learned before today, within a week. The newest
 * (usually last night's) is recited 33 times; the two before it 30.
 */
export function sabqiFor(prefs: HifzPrefs, days: DayEntry[], today: string): SabqiItem[] {
  const reps = days.find((d) => d.date === today)?.day.reps ?? {};
  const floor = shift(today, -7);
  return lessonsSince(prefs, days)
    .filter((l) => l.date < today && l.date >= floor)
    .slice(-SABQI_DAYS)
    .reverse()
    .map((l, i) => ({
      s: l.s, from: l.from, to: l.to, date: l.date,
      target: i === 0 ? NEW_TARGET : SABQI_TARGET,
      done: reps[l.date] ?? 0,
    }));
}

// ---------------------------------------------------------
// Murojaa — the rotation over everything older
// ---------------------------------------------------------

/** Juz a day by how many juz are memorised; null means all of it, daily. */
export function murojaaRate(juz: number): number | null {
  if (juz <= 2) return null;
  if (juz < 10) return 2;
  if (juz < 15) return 2.5;
  if (juz < 20) return 3;
  if (juz < 25) return 4;
  return 5;
}

export interface Portion {
  spans: Span[];
  pages: number;
}

/** Cuts the memorised spans into daily portions of `rate` juz, splitting inside a surah where it must. */
export function portionsOf(spans: Span[]): Portion[] {
  const total = pagesOfSpans(spans);
  if (total <= 0) return [];
  const rate = murojaaRate(total / JUZ_PAGES);
  if (rate == null) return [{ spans, pages: total }];
  const cap = rate * JUZ_PAGES;

  const out: Portion[] = [];
  let cur: Span[] = [];
  let curPages = 0;
  for (const x of spans) {
    const perAyah = surahPages(x.s) / surah(x.s).ayahs;
    let from = x.from;
    while (from <= x.to) {
      const room = cap - curPages;
      const fit = Math.max(1, Math.floor(room / perAyah + 1e-9));
      const to = Math.min(x.to, from + fit - 1);
      cur.push({ s: x.s, from, to });
      curPages += (to - from + 1) * perAyah;
      from = to + 1;
      if (curPages >= cap - perAyah / 2) {
        out.push({ spans: cur, pages: curPages });
        cur = [];
        curPages = 0;
      }
    }
  }
  // A last sliver under a quarter of a portion rides with the one before it.
  if (cur.length) {
    if (out.length && curPages < cap / 4) {
      const last = out[out.length - 1];
      last.spans.push(...cur);
      last.pages += curPages;
    } else out.push({ spans: cur, pages: curPages });
  }
  return out;
}

export function portionLabel(p: Portion): string {
  if (!p.spans.length) return "";
  const first = p.spans[0];
  const last = p.spans[p.spans.length - 1];
  if (p.spans.length === 1) return spanLabel(first);
  const head = first.from <= 1 ? surah(first.s).name : `${surah(first.s).name} ${first.from}`;
  const lastFull = last.to >= surah(last.s).ayahs;
  const tail = lastFull ? surah(last.s).name : `${surah(last.s).name} ${last.to}`;
  return `${head} – ${tail}`;
}

export function minutesFor(pages: number): number {
  return Math.max(5, Math.round((pages * MINUTES_PER_PAGE) / 5) * 5);
}

export interface MurojaaToday {
  portion: Portion;
  index: number;
  count: number;
  done: boolean;
}

/**
 * Today's portion. The rotation moves on by one for every earlier day it was
 * done; a day already done keeps showing the portion it recorded, so the card
 * does not jump after the tick.
 */
export function murojaaFor(spans: Span[], days: DayEntry[], today: string, startedOn: string): MurojaaToday | null {
  const portions = portionsOf(spans);
  if (!portions.length) return null;
  const mine = days.find((d) => d.date === today)?.day.murojaa;
  if (mine) {
    const index = mine.i % portions.length;
    return { portion: portions[index], index, count: portions.length, done: true };
  }
  const before = days.filter((d) => d.date < today && d.date >= startedOn && d.day.murojaa).length;
  const index = before % portions.length;
  return { portion: portions[index], index, count: portions.length, done: false };
}

// ---------------------------------------------------------
// Consistency — the streak, the missed days, the sadaqa owed
// ---------------------------------------------------------

export function kept(day: HifzDay | undefined): boolean {
  if (!day) return false;
  return !!day.lesson || !!day.murojaa || Object.values(day.reps ?? {}).some((n) => n > 0);
}

export interface Consistency {
  streak: number;
  missed: string[];
  owed: number;
  paid: number;
  keptDays: number;
}

/**
 * A rest day never breaks the streak and is never missed. Today only counts
 * once it is kept — an unfinished today is not a miss yet.
 */
export function consistency(prefs: HifzPrefs, days: DayEntry[], today: string): Consistency {
  const by = new Map(days.map((d) => [d.date, d.day]));
  const isRest = (iso: string) => prefs.restDay != null && weekdayOf(iso) === prefs.restDay;

  const missed: string[] = [];
  let keptDays = 0;
  const span = Math.max(0, daysBetween(prefs.startedOn, today));
  for (let i = 0; i <= span; i++) {
    const d = shift(prefs.startedOn, i);
    if (kept(by.get(d))) keptDays++;
    else if (d < today && !isRest(d)) missed.push(d);
  }

  let streak = 0;
  let d = kept(by.get(today)) ? today : shift(today, -1);
  while (d >= prefs.startedOn) {
    if (kept(by.get(d))) streak++;
    else if (!isRest(d)) break;
    d = shift(d, -1);
  }

  const paid = prefs.paid.reduce((sum, p) => sum + p.amount, 0);
  const owed = Math.max(0, missed.length * prefs.pledge - paid);
  return { streak, missed, owed, paid, keptDays };
}

// ---------------------------------------------------------
// Projection — when the rest would be done at this pace
// ---------------------------------------------------------

/** Lesson days in a week given the rest day. */
export function lessonDaysPerWeek(prefs: HifzPrefs): number {
  return prefs.restDay == null ? 7 : 6;
}

/** Days until `pagesLeft` are learned at `size` pages a lesson. */
export function daysToLearn(pagesLeft: number, prefs: HifzPrefs): number {
  if (pagesLeft <= 0) return 0;
  const perDay = (prefs.size * lessonDaysPerWeek(prefs)) / 7;
  return Math.ceil(pagesLeft / perDay);
}

/** Pages left in the juz you are working in, and in the whole mushaf. */
export function remaining(spans: Span[], next: Span | null): { juz: number | null; juzLeft: number; allLeft: number } {
  const total = 604;
  const known = pagesOfSpans(spans);
  if (!next) return { juz: null, juzLeft: 0, allLeft: 0 };
  const juz = juzOfPos(ayahPosition(next.s, next.from));
  const fill = juzFill(spans)[juz - 1].fill;
  const pages = juzEnd(juz) - juzStart(juz) + 1;
  return { juz, juzLeft: Math.max(0, (1 - fill) * pages), allLeft: Math.max(0, total - known) };
}

export function juzOfPos(pos: number): number {
  const p = Math.max(1, Math.min(604, Math.floor(pos)));
  return p <= 21 ? 1 : Math.min(30, Math.floor((p - 22) / 20) + 2);
}

/** Capacity-test answers: pages learned in one hour. */
export const CAPACITY_OPTIONS: { value: number; label: string; hint: string }[] = [
  { value: 0.25, label: "3–4 lines", hint: "A quarter page" },
  { value: 0.5, label: "Half a page", hint: "What most people manage" },
  { value: 1, label: "One page", hint: "A strong memory" },
  { value: 2, label: "Two pages", hint: "Rare" },
];

export { SURAHS };

// ---------------------------------------------------------
// The whole day at once — what the app, the Telegram brief and the Claude
// connector all show, worked out in one place so they cannot disagree.
// ---------------------------------------------------------

export function summarize(prefs: HifzPrefs, days: DayEntry[], today: string) {
  const todayDay = days.find((d) => d.date === today)?.day ?? {};
  // Tonight's lesson, once logged, is part of what you know, but the card
  // still shows what it was — so the cursor before it is kept as well.
  const before = cursorOf(prefs, days.filter((d) => d.date !== today || !d.day.lesson));
  const cursor = cursorOf(prefs, days);
  const spans = memorised(prefs.direction, cursor);
  const tonight: Span | null = todayDay.lesson
    ? { s: todayDay.lesson.s, from: todayDay.lesson.from, to: todayDay.lesson.to }
    : nextLesson(prefs.direction, before, prefs.size);
  const nextAfter = nextLesson(prefs.direction, cursor, prefs.size);
  return {
    todayDay,
    cursor,
    spans,
    pages: pagesOfSpans(spans),
    juz: juzFill(spans),
    tonight,
    tonightDone: !!todayDay.lesson,
    /** The lesson after everything logged, tonight's included. */
    nextAfter,
    isRestDay: prefs.restDay != null && weekdayOf(today) === prefs.restDay,
    sabqi: sabqiFor(prefs, days, today),
    murojaa: murojaaFor(spans, days, today, prefs.startedOn),
    consistency: consistency(prefs, days, today),
    left: remaining(spans, nextAfter),
  };
}

export type HifzSummary = ReturnType<typeof summarize>;

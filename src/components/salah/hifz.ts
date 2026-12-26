// =========================================================
// Hifz — memorising the Quran, by the method in Husayn Buxoriy's lesson
// "Qur'on yodlashdagi samarali uslublar":
//
//  1. Sabaq. The new lesson is as much as you can learn in one hour. Learn
//     it late in the evening, last thing before sleep — no phone after.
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
// Lessons are page ranges of the Madinah mushaf, held as mushaf-wide ayah
// numbers (see surahs.ts), so a lesson can run across surahs.
//
// Pure: no store, no React, no "@/" imports — tested in tests/hifz.test.mts.
// Settings live in `profile.prefs.hifz`; each day's record in
// `day_logs.data.hifz`; the daily lessons are also calendar tasks tagged
// `hifz`. Nothing derived is stored: where you are, what is due and what you
// owe are all worked out from those.
// =========================================================

import {
  MUSHAF_PAGES, TOTAL_AYAHS, ayahAt, ayahNo, pageFirst, pageOf, pagesBetween, pagesLabel, posOf,
  rangeLabel, surah,
} from "./surahs.ts";

// ---------------------------------------------------------
// Shapes
// ---------------------------------------------------------

export type HifzDirection = "back" | "forward";
export type HifzMode = "work" | "full";

/** Ayahs `a..b` (inclusive), numbered across the mushaf. */
export interface Range {
  a: number;
  b: number;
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
   * The edge of what you know, as you last said it by hand. Going back you
   * know ayah `edge` to the end of the mushaf; going forward, ayah 1 up to
   * (not including) `edge`. `edgeAt` orders it against logged lessons.
   */
  edge: number;
  edgeAt: string;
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
  /** The goal on the Goals page that hifz progress moves. */
  goalId: string | null;
  /**
   * The far end of that goal: going back it covers ayah `goalEdge` to the
   * end of the mushaf, going forward ayah 1 up to (not including) it.
   */
  goalEdge: number | null;
}

/** One lesson learned, logged in the day record (not through a task). */
export interface HifzLessonRecord extends Range {
  /** When it was logged, ISO timestamp — orders it against a by-hand edge. */
  at: string;
}

/** What `day_logs.data.hifz` holds for one day. */
export interface HifzDay {
  lesson?: HifzLessonRecord;
  /** Pages logged by hand ("I memorised p. 594–595"), as many as you like. */
  logs?: HifzLessonRecord[];
  /** Recitations from memory, keyed by the date of the lesson recited. */
  reps?: Record<string, number>;
  /** The murojaa portion done: index into that day's rotation, of `n`. */
  murojaa?: { i: number; n: number };
}

/**
 * The fields of a calendar task hifz reads. A hifz task is tagged `hifz`
 * and keeps its exact ayah range in `episode_from`/`episode_to` (columns that
 * otherwise only mean something on a video or a series).
 */
export interface HifzTaskLike {
  id: string;
  date: string | null;
  status: string;
  tags: string[];
  episode_from: number | null;
  episode_to: number | null;
  completed_at: string | null;
  updated_at?: string;
  deleted_at?: string | null;
}

export const HIFZ_TAG = "hifz";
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
    edge: TOTAL_AYAHS + 1,
    edgeAt: `${today}T00:00:00.000Z`,
    size: 1,
    capacity: null,
    mode: "work",
    restDay: 5,
    startedOn: today,
    pledge: 0,
    paid: [],
    goalId: null,
    goalEdge: null,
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

function clampAyah(n: number): number {
  return Math.max(1, Math.min(TOTAL_AYAHS, Math.round(n)));
}

/** The first build stored `base: { s, a }` (surah cursor); read it as an edge. */
function legacyEdge(direction: HifzDirection, base: unknown): number | null {
  if (!base || typeof base !== "object") return null;
  const r = base as Record<string, unknown>;
  const s = Math.max(1, Math.min(114, Math.round(num(r.s, 114))));
  const a = Math.max(0, Math.round(num(r.a, 0)));
  if (direction === "back") return s >= 114 && a === 0 ? TOTAL_AYAHS + 1 : a === 0 ? ayahNo(s + 1, 1) : ayahNo(s, 1);
  return a >= surah(s).ayahs ? ayahNo(s, surah(s).ayahs) + 1 : ayahNo(s, a + 1);
}

export function readPrefs(raw: unknown, today: string): HifzPrefs {
  const d = defaultPrefs(today);
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Record<string, unknown>;
  const direction: HifzDirection = r.direction === "forward" ? "forward" : "back";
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
  const edgeRaw = r.edge != null ? num(r.edge, NaN) : legacyEdge(direction, r.base);
  const edge = edgeRaw != null && Number.isFinite(edgeRaw)
    ? Math.max(1, Math.min(TOTAL_AYAHS + 1, Math.round(edgeRaw)))
    : direction === "back" ? TOTAL_AYAHS + 1 : 1;
  const edgeAt = typeof r.edgeAt === "string" ? r.edgeAt : typeof r.baseAt === "string" ? r.baseAt : d.edgeAt;
  return {
    on: r.on === true,
    direction,
    edge,
    edgeAt,
    size: size > 0 && size <= 20 ? size : d.size,
    capacity: cap && cap > 0 ? cap : null,
    mode: r.mode === "full" ? "full" : "work",
    restDay: rest != null && rest >= 0 && rest <= 6 ? rest : null,
    startedOn: typeof r.startedOn === "string" && ISO_DAY.test(r.startedOn) ? r.startedOn : d.startedOn,
    pledge: Math.max(0, num(r.pledge, 0)),
    paid,
    goalId: typeof r.goalId === "string" ? r.goalId : null,
    goalEdge: r.goalEdge == null || !Number.isFinite(Number(r.goalEdge))
      ? null
      : Math.max(1, Math.min(TOTAL_AYAHS + 1, Math.round(Number(r.goalEdge)))),
  };
}

export function readDay(data: unknown): HifzDay {
  const raw = (data as Record<string, unknown> | undefined)?.hifz;
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const out: HifzDay = {};
  if (r.lesson && typeof r.lesson === "object") {
    const l = r.lesson as Record<string, unknown>;
    const at = typeof l.at === "string" ? l.at : "";
    if (l.a != null) {
      const a = clampAyah(num(l.a, 1));
      out.lesson = { a, b: Math.max(a, clampAyah(num(l.b, a))), at };
    } else if (l.s != null) {
      // The first build's shape: one surah, ayahs from..to.
      const s = Math.max(1, Math.min(114, Math.round(num(l.s, 1))));
      const a = ayahNo(s, num(l.from, 1));
      out.lesson = { a, b: Math.max(a, ayahNo(s, num(l.to, 1))), at };
    }
  }
  if (Array.isArray(r.logs)) {
    const logs = r.logs.flatMap((x) => {
      if (!x || typeof x !== "object") return [];
      const l = x as Record<string, unknown>;
      if (l.a == null) return [];
      const a = clampAyah(num(l.a, 1));
      return [{ a, b: Math.max(a, clampAyah(num(l.b, a))), at: typeof l.at === "string" ? l.at : "" }];
    });
    if (logs.length) out.logs = logs;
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
  if (next.logs?.length) clean.logs = next.logs;
  if (next.reps) {
    const reps = Object.fromEntries(Object.entries(next.reps).filter(([, n]) => n > 0));
    if (Object.keys(reps).length) clean.reps = reps;
  }
  if (next.murojaa) clean.murojaa = next.murojaa;
  const rest = { ...(data ?? {}) };
  if (!clean.lesson && !clean.logs && !clean.reps && !clean.murojaa) {
    delete rest.hifz;
    return rest;
  }
  return { ...rest, hifz: clean };
}

export function isHifzTask(t: HifzTaskLike): boolean {
  return !t.deleted_at && t.tags.includes(HIFZ_TAG) && t.episode_from != null && t.episode_to != null;
}

export function taskRange(t: HifzTaskLike): Range {
  const a = clampAyah(t.episode_from ?? 1);
  return { a, b: Math.max(a, clampAyah(t.episode_to ?? a)) };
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
// Labels
// ---------------------------------------------------------

export function lessonLabel(r: Range): string {
  return rangeLabel(r.a, r.b);
}

export function lessonPages(r: Range): string {
  return pagesLabel(r.a, r.b);
}

/** "Hifz p. 594–595 · Al-Fajr 23 – Al-Balad 20" — what a daily task is called. */
export function taskTitle(r: Range): string {
  return `Hifz ${pagesLabel(r.a, r.b)} · ${rangeLabel(r.a, r.b)}`;
}

export function rangePages(r: Range): number {
  return pagesBetween(r.a, r.b);
}

// ---------------------------------------------------------
// Lessons, from both places they are recorded
// ---------------------------------------------------------

export interface DayEntry {
  date: string;
  day: HifzDay;
}

export interface Lesson extends Range {
  date: string;
  at: string;
  /** Set when the lesson is a ticked calendar task. */
  taskId?: string;
}

/**
 * Every lesson learned after the by-hand edge: day records, plus hifz tasks
 * ticked done. Ticking the task on the calendar and pressing "Learned it" in
 * Hifz are the same act; when both exist for one day, the task wins.
 */
export function lessonsOf(prefs: HifzPrefs, days: DayEntry[], tasks: HifzTaskLike[]): Lesson[] {
  const out: Lesson[] = [];
  const taskDays = new Set<string>();
  for (const t of tasks) {
    if (!isHifzTask(t) || t.status !== "done" || !t.date) continue;
    const at = t.completed_at ?? t.updated_at ?? `${t.date}T20:00:00.000Z`;
    if (at <= prefs.edgeAt) continue;
    out.push({ ...taskRange(t), date: t.date, at, taskId: t.id });
    taskDays.add(t.date);
  }
  for (const d of days) {
    const l = d.day.lesson;
    if (l && l.at > prefs.edgeAt && !taskDays.has(d.date)) out.push({ a: l.a, b: l.b, date: d.date, at: l.at });
    // Pages logged by hand always count, task or not.
    for (const x of d.day.logs ?? []) {
      if (x.at > prefs.edgeAt) out.push({ a: x.a, b: x.b, date: d.date, at: x.at });
    }
  }
  return out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.at < y.at ? -1 : 1));
}

/**
 * Where what you know now ends. Lessons only move the edge when they touch
 * it, so ticking an old task late, or out of order, still adds up.
 */
export function edgeOf(prefs: HifzPrefs, lessons: Range[]): number {
  let edge = prefs.edge;
  if (prefs.direction === "back") {
    for (let moved = true; moved;) {
      moved = false;
      for (const l of lessons) if (l.a < edge && l.b >= edge - 1) { edge = l.a; moved = true; }
    }
  } else {
    for (let moved = true; moved;) {
      moved = false;
      for (const l of lessons) if (l.b >= edge && l.a <= edge) { edge = l.b + 1; moved = true; }
    }
  }
  return edge;
}

/** Pages `from`–`to` of the mushaf (either order) as an ayah range. */
export function pagesRange(from: number, to: number): Range {
  const lo = Math.max(1, Math.min(MUSHAF_PAGES, Math.round(Math.min(from, to))));
  const hi = Math.max(1, Math.min(MUSHAF_PAGES, Math.round(Math.max(from, to))));
  return { a: pageFirst(lo), b: pageFirst(hi + 1) - 1 };
}

/** Ranges sorted and joined where they touch or overlap. */
export function mergeRanges(ranges: Range[]): Range[] {
  const out: Range[] = [];
  for (const r of [...ranges].sort((x, y) => x.a - y.a)) {
    const last = out[out.length - 1];
    if (last && r.a <= last.b + 1) last.b = Math.max(last.b, r.b);
    else out.push({ a: r.a, b: r.b });
  }
  return out;
}

/**
 * Everything you know: the by-hand edge plus every lesson and logged page,
 * wherever it falls — pages learned out of order still count.
 */
export function knownSet(prefs: HifzPrefs, lessons: Range[]): Range[] {
  const base = knownRange(prefs.direction, prefs.edge);
  return mergeRanges([...(base ? [base] : []), ...lessons]);
}

export function setPages(set: Range[]): number {
  return set.reduce((n, r) => n + rangePages(r), 0);
}

/** The goal's span of ayahs, or null when no goal is set. */
export function goalSpan(prefs: HifzPrefs): Range | null {
  if (prefs.goalEdge == null) return null;
  return knownRange(prefs.direction, prefs.goalEdge);
}

/** Pages of `span` that the set covers. */
export function coveredPages(set: Range[], span: Range): number {
  return set.reduce((n, r) => {
    const a = Math.max(r.a, span.a);
    const b = Math.min(r.b, span.b);
    return n + (b >= a ? pagesBetween(a, b) : 0);
  }, 0);
}

/** What you know, as one range, or null for nothing yet. */
export function knownRange(direction: HifzDirection, edge: number): Range | null {
  if (direction === "back") return edge > TOTAL_AYAHS ? null : { a: edge, b: TOTAL_AYAHS };
  return edge <= 1 ? null : { a: 1, b: edge - 1 };
}

/**
 * The lesson after the edge: `size` pages, ending (going back) or starting
 * (going forward) at the edge, with its far end snapped to a page — or a
 * half or quarter page for smaller lessons — so a page lesson is a mushaf
 * page. A lesson that would come out more than half again too long gives
 * back the extra page.
 */
export function nextLesson(direction: HifzDirection, edge: number, size: number): Range | null {
  const unit = size >= 1 ? 1 : size;
  if (direction === "back") {
    if (edge <= 1) return null;
    const end = posOf(edge);
    let start = Math.floor((end - size) / unit + 1e-9) * unit;
    if (end - start > size * 1.5) start += unit;
    start = Math.max(1, start);
    const a = Math.min(ayahAt(start), edge - 1);
    return { a, b: edge - 1 };
  }
  if (edge > TOTAL_AYAHS) return null;
  const startPos = posOf(edge);
  let end = Math.ceil((startPos + size) / unit - 1e-9) * unit;
  if (end - startPos > size * 1.5) end -= unit;
  end = Math.min(MUSHAF_PAGES + 1, end);
  const b = Math.max(edge, ayahAt(end) - 1);
  return { a: edge, b };
}

// ---------------------------------------------------------
// Juz
// ---------------------------------------------------------

export function juzStart(n: number): number {
  return n <= 1 ? 1 : 22 + (n - 2) * 20;
}

export function juzEnd(n: number): number {
  return n >= 30 ? 604 : juzStart(n + 1) - 1;
}

export function juzOfPage(page: number): number {
  const p = Math.max(1, Math.min(604, Math.floor(page)));
  return p <= 21 ? 1 : Math.min(30, Math.floor((p - 22) / 20) + 2);
}

export interface JuzFill {
  juz: number;
  /** 0..1 memorised. */
  fill: number;
}

export function juzFill(known: Range | Range[] | null): JuzFill[] {
  const set = known == null ? [] : Array.isArray(known) ? known : [known];
  const spans = set.map((r) => [posOf(r.a), posOf(r.b + 1)] as const);
  return Array.from({ length: 30 }, (_, i) => {
    const juz = i + 1;
    const a = juzStart(juz);
    const b = juzEnd(juz) + 1;
    const covered = spans.reduce((n, [lo, hi]) => n + Math.max(0, Math.min(hi, b) - Math.max(lo, a)), 0);
    return { juz, fill: Math.min(1, covered / (b - a)) };
  });
}

// ---------------------------------------------------------
// Sabqi — the last three lessons, recited every morning
// ---------------------------------------------------------

export interface SabqiItem extends Range {
  /** The evening it was learned — the key its recitations are counted under. */
  date: string;
  target: number;
  done: number;
}

/**
 * The last three lessons learned before today, within a week. The newest
 * (usually last night's) is recited 33 times; the two before it 30.
 */
export function sabqiFor(lessons: Lesson[], days: DayEntry[], today: string): SabqiItem[] {
  const reps = days.find((d) => d.date === today)?.day.reps ?? {};
  const floor = shift(today, -7);
  const byDate = new Map<string, Lesson>();
  for (const l of lessons) if (l.date < today && l.date >= floor) byDate.set(l.date, l);
  return [...byDate.values()]
    .sort((x, y) => (x.date < y.date ? -1 : 1))
    .slice(-SABQI_DAYS)
    .reverse()
    .map((l, i) => ({
      a: l.a, b: l.b, date: l.date,
      target: i === 0 ? NEW_TARGET : SABQI_TARGET,
      done: reps[l.date] ?? 0,
    }));
}

// ---------------------------------------------------------
// Murojaa — the rotation over everything memorised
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

export interface Portion extends Range {
  pages: number;
}

/** Cuts what you know into daily portions of the rate, on page boundaries. */
export function portionsOf(known: Range | null): Portion[] {
  if (!known) return [];
  const total = rangePages(known);
  const rate = murojaaRate(total / JUZ_PAGES);
  if (rate == null) return [{ ...known, pages: total }];
  const cap = rate * JUZ_PAGES;
  const out: Portion[] = [];
  let a = known.a;
  while (a <= known.b) {
    const endPos = Math.round(posOf(a) + cap);
    let b = Math.min(known.b, ayahAt(endPos) - 1);
    if (b < a) b = a;
    // A last sliver under a quarter of a portion rides with this one.
    if (known.b > b && pagesBetween(b + 1, known.b) < cap / 4) b = known.b;
    out.push({ a, b, pages: pagesBetween(a, b) });
    a = b + 1;
  }
  return out;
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
 * done; a day already done keeps showing the portion it recorded.
 */
export function murojaaFor(known: Range | null, days: DayEntry[], today: string, startedOn: string): MurojaaToday | null {
  const portions = portionsOf(known);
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

export function keptDay(day: HifzDay | undefined, lessonDay: boolean): boolean {
  if (lessonDay) return true;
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
export function consistency(prefs: HifzPrefs, days: DayEntry[], lessons: Lesson[], today: string): Consistency {
  const by = new Map(days.map((d) => [d.date, d.day]));
  const lessonDays = new Set(lessons.map((l) => l.date));
  const kept = (d: string) => keptDay(by.get(d), lessonDays.has(d));
  const isRest = (iso: string) => prefs.restDay != null && weekdayOf(iso) === prefs.restDay;

  const missed: string[] = [];
  let keptDays = 0;
  const span = Math.max(0, daysBetween(prefs.startedOn, today));
  for (let i = 0; i <= span; i++) {
    const d = shift(prefs.startedOn, i);
    if (kept(d)) keptDays++;
    else if (d < today && !isRest(d)) missed.push(d);
  }

  let streak = 0;
  let d = kept(today) ? today : shift(today, -1);
  while (d >= prefs.startedOn) {
    if (kept(d)) streak++;
    else if (!isRest(d)) break;
    d = shift(d, -1);
  }

  const paid = prefs.paid.reduce((sum, p) => sum + p.amount, 0);
  const owed = Math.max(0, missed.length * prefs.pledge - paid);
  return { streak, missed, owed, paid, keptDays };
}

// ---------------------------------------------------------
// The plan — one lesson a day onto the calendar, up to a goal
// ---------------------------------------------------------

export interface PlanDay extends Range {
  date: string;
}

/** Has the edge reached the goal? */
export function reached(direction: HifzDirection, edge: number, goalEdge: number): boolean {
  return direction === "back" ? edge <= goalEdge : edge >= goalEdge;
}

/**
 * One lesson per day from `start`, skipping the rest day, until the goal
 * edge is reached (or `max` lessons). Each lesson starts where the last one
 * stopped, so the pages are continuous.
 */
export function buildPlan(
  direction: HifzDirection, edge: number, size: number, start: string, restDay: number | null,
  goalEdge: number, max = 1000,
): PlanDay[] {
  const out: PlanDay[] = [];
  let cur = edge;
  let date = start;
  while (out.length < max && !reached(direction, cur, goalEdge)) {
    if (restDay != null && weekdayOf(date) === restDay) { date = shift(date, 1); continue; }
    const next = nextLesson(direction, cur, size);
    if (!next) break;
    // Never run past the goal: the last lesson stops on it.
    const lesson = direction === "back"
      ? { a: Math.max(next.a, goalEdge), b: next.b }
      : { a: next.a, b: Math.min(next.b, goalEdge - 1) };
    out.push({ ...lesson, date });
    cur = direction === "back" ? lesson.a : lesson.b + 1;
    date = shift(date, 1);
  }
  return out;
}

export interface GoalOption {
  id: string;
  /** The edge that means done. */
  edge: number;
  title: string;
  label: string;
}

/**
 * The goals worth offering from where you stand: finishing the juz you are
 * in, the next two after it, and the whole Quran.
 */
export function goalOptions(direction: HifzDirection, edge: number): GoalOption[] {
  const out: GoalOption[] = [];
  if (direction === "back") {
    if (edge <= 1) return out;
    const current = juzOfPage(posOf(edge - 1));
    for (let j = current; j >= Math.max(1, current - 2); j--) {
      const title = j === 30 ? "Memorise Juz 30" : `Memorise back to Juz ${j}`;
      out.push({ id: `juz-${j}`, edge: pageFirst(juzStart(j)), title, label: j === current ? `Finish juz ${j}` : `Through juz ${j}` });
    }
    out.push({ id: "all", edge: 1, title: "Memorise the whole Quran", label: "The whole Quran" });
  } else {
    if (edge > TOTAL_AYAHS) return out;
    const current = juzOfPage(posOf(edge));
    for (let j = current; j <= Math.min(30, current + 2); j++) {
      const title = j === 1 ? "Memorise Juz 1" : `Memorise through Juz ${j}`;
      out.push({ id: `juz-${j}`, edge: pageFirst(juzEnd(j) + 1), title, label: j === current ? `Finish juz ${j}` : `Through juz ${j}` });
    }
    out.push({ id: "all", edge: TOTAL_AYAHS + 1, title: "Memorise the whole Quran", label: "The whole Quran" });
  }
  return out;
}

// ---------------------------------------------------------
// The whole day at once — what the app, the Telegram brief and the Claude
// connector all show, worked out in one place so they cannot disagree.
// ---------------------------------------------------------

export function summarize(prefs: HifzPrefs, days: DayEntry[], tasks: HifzTaskLike[], today: string) {
  const todayDay = days.find((d) => d.date === today)?.day ?? {};
  const hifzTasks = tasks.filter(isHifzTask);
  const lessons = lessonsOf(prefs, days, hifzTasks);
  const edge = edgeOf(prefs, lessons);
  const known = knownRange(prefs.direction, edge);
  const set = knownSet(prefs, lessons);
  const span = goalSpan(prefs);
  const edgeBefore = edgeOf(prefs, lessons.filter((l) => l.date !== today));

  const todayTask = hifzTasks.find((t) => t.date === today) ?? null;
  const todayLesson = lessons.find((l) => l.date === today) ?? null;
  const tonight: Range | null = todayTask
    ? taskRange(todayTask)
    : todayLesson ?? nextLesson(prefs.direction, edgeBefore, prefs.size);

  const open = hifzTasks
    .filter((t) => t.status !== "done" && !!t.date)
    .sort((x, y) => ((x.date as string) < (y.date as string) ? -1 : 1));

  return {
    todayDay,
    lessons,
    edge,
    known,
    /** Everything known, edge plus pages logged anywhere. */
    set,
    pages: setPages(set),
    juz: juzFill(set),
    /** Pages of the goal done, of its total; null with no goal. */
    goalPages: span ? { done: coveredPages(set, span), total: rangePages(span) } : null,
    /** Pages logged by hand today. */
    logsToday: todayDay.logs ?? [],
    tonight,
    tonightDone: todayTask ? todayTask.status === "done" : !!todayLesson,
    todayTaskId: todayTask?.id ?? null,
    nextAfter: nextLesson(prefs.direction, edge, prefs.size),
    isRestDay: prefs.restDay != null && weekdayOf(today) === prefs.restDay,
    sabqi: sabqiFor(lessons, days, today),
    murojaa: murojaaFor(known, days, today, prefs.startedOn),
    consistency: consistency(prefs, days, lessons, today),
    overdue: open.filter((t) => (t.date as string) < today),
    ahead: open.filter((t) => (t.date as string) > today),
    /** The last planned lesson day, if a plan is on the calendar. */
    planEnd: open.length ? (open[open.length - 1].date as string) : null,
  };
}

export type HifzSummary = ReturnType<typeof summarize>;

/** Capacity-test answers: pages learned in one hour. */
export const CAPACITY_OPTIONS: { value: number; label: string; hint: string }[] = [
  { value: 0.25, label: "3–4 lines", hint: "A quarter page" },
  { value: 0.5, label: "Half a page", hint: "What most people manage" },
  { value: 1, label: "One page", hint: "A strong memory" },
  { value: 2, label: "Two pages", hint: "Rare" },
];

export { pageOf, posOf };

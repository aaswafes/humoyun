// Run with `npm test`. Hifz: src/components/salah/hifz.ts and surahs.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { SURAHS, TOTAL_AYAHS, surahPages } from "../src/components/salah/surahs.ts";
import {
  consistency, cursorOf, defaultPrefs, juzFill, memorised, murojaaFor, murojaaRate, nextLesson,
  pagesOfSpans, portionsOf, readDay, readPrefs, sabqiFor, spanLabel, withDay,
  type DayEntry, type HifzPrefs,
} from "../src/components/salah/hifz.ts";

const TODAY = "2026-12-25"; // a Friday

const prefs = (over: Partial<HifzPrefs> = {}): HifzPrefs => ({
  ...defaultPrefs("2026-12-20"),
  on: true,
  base: { s: 90, a: 0 }, // Ash-Shams to An-Nas known
  baseAt: "2026-12-20T00:00:00.000Z",
  ...over,
});

const lessonDay = (date: string, s: number, from: number, to: number): DayEntry => ({
  date, day: { lesson: { s, from, to, at: `${date}T18:00:00.000Z` } },
});

test("the surah table is whole", () => {
  assert.equal(SURAHS.length, 114);
  assert.equal(SURAHS.reduce((n, s) => n + s.ayahs, 0), TOTAL_AYAHS);
  for (let i = 1; i < 114; i++) assert.ok(SURAHS[i].page >= SURAHS[i - 1].page, `page order at ${i + 1}`);
  const pages = SURAHS.reduce((n, s) => n + surahPages(s.n), 0);
  assert.ok(Math.abs(pages - 604) < 1e-9, `pages add to 604, got ${pages}`);
});

test("going back from Ash-Shams, the next lesson is the start of Al-Balad", () => {
  const next = nextLesson("back", { s: 90, a: 0 }, 0.5);
  assert.deepEqual(next, { s: 90, from: 1, to: 10 });
  assert.equal(spanLabel(next!), "Al-Balad 1–10");
});

test("a finished surah moves to the one before it, going back", () => {
  assert.deepEqual(nextLesson("back", { s: 90, a: 20 }, 0.5)?.s, 89);
  assert.equal(nextLesson("back", { s: 1, a: 7 }, 0.5), null);
  assert.equal(nextLesson("forward", { s: 2, a: 286 }, 1)?.s, 3);
});

test("a small leftover joins the lesson instead of trailing", () => {
  // Al-Balad has 20 ayahs on a page; at 0.45 page a lesson is 9, leaving 2 → joined.
  const next = nextLesson("back", { s: 90, a: 9 }, 0.45);
  assert.equal(next?.to, 20);
});

test("the cursor follows the newest lesson after the base", () => {
  const p = prefs();
  const days = [lessonDay("2026-12-22", 90, 1, 10), lessonDay("2026-12-23", 90, 11, 20)];
  assert.deepEqual(cursorOf(p, days), { s: 90, a: 20 });
  // Resetting the base by hand later wins over older lessons.
  const reset = prefs({ base: { s: 80, a: 0 }, baseAt: "2026-12-24T00:00:00.000Z" });
  assert.deepEqual(cursorOf(reset, days), { s: 80, a: 0 });
});

test("memorised spans and juz fill: Ash-Shams to An-Nas is about 10 pages of juz 30", () => {
  const spans = memorised("back", { s: 90, a: 0 });
  assert.equal(spans[0].s, 91);
  assert.equal(spans.length, 24);
  const pages = pagesOfSpans(spans);
  assert.ok(pages > 9 && pages < 11, `got ${pages}`);
  const fill = juzFill(spans);
  assert.ok(fill[29].fill > 0.35 && fill[29].fill < 0.5);
  assert.equal(fill[28].fill, 0);
});

test("sabqi carries the last three lessons, newest at 33", () => {
  const p = prefs();
  const days: DayEntry[] = [
    lessonDay("2026-12-21", 90, 1, 5),
    lessonDay("2026-12-22", 90, 6, 10),
    lessonDay("2026-12-23", 90, 11, 15),
    lessonDay("2026-12-24", 90, 16, 20),
    { date: TODAY, day: { reps: { "2026-12-24": 12 } } },
  ];
  const s = sabqiFor(p, days, TODAY);
  assert.equal(s.length, 3);
  assert.deepEqual(s.map((x) => x.date), ["2026-12-24", "2026-12-23", "2026-12-22"]);
  assert.deepEqual(s.map((x) => x.target), [33, 30, 30]);
  assert.equal(s[0].done, 12);
});

test("murojaa rate follows the video's table", () => {
  assert.equal(murojaaRate(1), null);
  assert.equal(murojaaRate(4), 2);
  assert.equal(murojaaRate(10), 2.5);
  assert.equal(murojaaRate(15), 3);
  assert.equal(murojaaRate(20), 4);
  assert.equal(murojaaRate(25), 5);
  assert.equal(murojaaRate(30), 5);
});

test("under two juz, murojaa is all of it daily", () => {
  const spans = memorised("back", { s: 90, a: 0 });
  assert.equal(portionsOf(spans).length, 1);
});

test("the whole Quran rotates in six portions of five juz — a khatm a week", () => {
  const spans = memorised("back", { s: 1, a: 7 });
  const portions = portionsOf(spans);
  assert.ok(portions.length >= 6 && portions.length <= 7, `got ${portions.length}`);
  const total = portions.reduce((n, p) => n + p.pages, 0);
  assert.ok(Math.abs(total - pagesOfSpans(spans)) < 0.01);
});

test("four juz rotate two a day", () => {
  // Back from An-Naba covers juz 30; back to Al-Ahqaf (46) is about juz 26–30.
  const spans = memorised("back", { s: 66, a: 12 });
  const portions = portionsOf(spans);
  assert.ok(portions.length === 1 || portions.length === 2, `got ${portions.length}`);
});

test("the murojaa rotation advances by days done, and a done day holds still", () => {
  const spans = memorised("back", { s: 45, a: 37 }); // ~5+ juz → 2 a day, 3 portions
  const days: DayEntry[] = [
    { date: "2026-12-21", day: { murojaa: { i: 0, n: 3 } } },
    { date: "2026-12-22", day: { murojaa: { i: 1, n: 3 } } },
  ];
  const today = murojaaFor(spans, days, TODAY, "2026-12-20");
  assert.ok(today);
  assert.equal(today.index, 2 % today.count);
  assert.equal(today.done, false);
  const doneToday = murojaaFor(spans, [...days, { date: TODAY, day: { murojaa: { i: 1, n: 3 } } }], TODAY, "2026-12-20");
  assert.equal(doneToday?.index, 1);
  assert.equal(doneToday?.done, true);
});

test("consistency: rest days never break the streak; misses cost the pledge", () => {
  const p = prefs({ startedOn: "2026-12-20", pledge: 10000, restDay: 5, paid: [{ on: "2026-12-24", amount: 5000 }] });
  const days: DayEntry[] = [
    lessonDay("2026-12-20", 90, 1, 5),
    // 21st missed
    lessonDay("2026-12-22", 90, 6, 10),
    lessonDay("2026-12-23", 90, 11, 15),
    lessonDay("2026-12-24", 90, 16, 20),
  ];
  const c = consistency(p, days, TODAY);
  assert.deepEqual(c.missed, ["2026-12-21"]);
  assert.equal(c.owed, 5000);
  assert.equal(c.streak, 3);
  // Friday the 25th is the rest day — a Saturday lesson keeps the streak going over it.
  const sat = consistency(p, [...days, lessonDay("2026-12-26", 89, 1, 8)], "2026-12-26");
  assert.equal(sat.streak, 4);
  assert.deepEqual(sat.missed, ["2026-12-21"]);
});

test("reading stored blocks is tolerant, and writing keeps the neighbours", () => {
  assert.deepEqual(readDay({ hifz: "junk" }), {});
  const day = readDay({ hifz: { lesson: { s: 500, from: -3, to: 99, at: "x" }, reps: { bad: 3, "2026-12-24": "7" } } });
  assert.equal(day.lesson?.s, 114);
  assert.equal(day.lesson?.from, 1);
  assert.equal(day.lesson?.to, 6);
  assert.deepEqual(day.reps, { "2026-12-24": 7 });

  const data = withDay({ zikr: { a: 33 } }, { reps: { "2026-12-24": 3 } });
  assert.deepEqual(data, { zikr: { a: 33 }, hifz: { reps: { "2026-12-24": 3 } } });
  assert.deepEqual(withDay(data, {}), { zikr: { a: 33 } });

  const p = readPrefs({ direction: "nope", size: -1, restDay: 9, base: { s: 90, a: 99 } }, TODAY);
  assert.equal(p.direction, "back");
  assert.equal(p.size, 0.5);
  assert.equal(p.restDay, null);
  assert.deepEqual(p.base, { s: 90, a: 20 });
});

test("summarize: tonight's logged lesson shows as done and the next moves on", async () => {
  const { summarize } = await import("../src/components/salah/hifz.ts");
  const p = prefs({ restDay: null });
  const days = [lessonDay(TODAY, 90, 1, 10)];
  const s = summarize(p, days, TODAY);
  assert.equal(s.tonightDone, true);
  assert.deepEqual(s.tonight, { s: 90, from: 1, to: 10 });
  assert.deepEqual(s.nextAfter, { s: 90, from: 11, to: 20 });
  assert.equal(s.isRestDay, false);
  assert.equal(s.murojaa?.count, 1);
});

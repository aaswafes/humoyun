// Run with `npm test`. Hifz: src/components/salah/hifz.ts and surahs.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SURAHS, TOTAL_AYAHS, ayahNo, ayahOf, pageFirst, pageOf, pagesBetween, posOf, rangeLabel,
} from "../src/components/salah/surahs.ts";
import {
  buildPlan, consistency, defaultPrefs, edgeOf, goalOptions, juzFill, knownRange, lessonsOf, mergeRanges, pagesRange,
  murojaaFor, murojaaRate, nextLesson, portionsOf, readDay, readPrefs, sabqiFor, summarize, taskTitle,
  withDay, type DayEntry, type HifzPrefs, type HifzTaskLike,
} from "../src/components/salah/hifz.ts";

const SHAMS = ayahNo(91, 1);

const prefs = (over: Partial<HifzPrefs> = {}): HifzPrefs => ({
  ...defaultPrefs("2026-12-20"),
  on: true,
  edge: SHAMS,
  edgeAt: "2026-12-20T00:00:00.000Z",
  ...over,
});

const lessonDay = (date: string, a: number, b: number): DayEntry => ({
  date, day: { lesson: { a, b, at: `${date}T18:00:00.000Z` } },
});

const task = (id: string, date: string, a: number, b: number, done = false): HifzTaskLike => ({
  id, date, status: done ? "done" : "todo", tags: ["hifz"], episode_from: a, episode_to: b,
  completed_at: done ? `${date}T19:00:00.000Z` : null,
});

test("the tables are whole", () => {
  assert.equal(SURAHS.reduce((n, s) => n + s.ayahs, 0), TOTAL_AYAHS);
  assert.equal(ayahNo(114, 6), TOTAL_AYAHS);
  assert.deepEqual(ayahOf(ayahNo(89, 23)), { s: 89, a: 23 });
  assert.equal(pageOf(ayahNo(2, 5)), 2);
  assert.equal(pageOf(ayahNo(2, 6)), 3);
  assert.equal(pageOf(ayahNo(114, 6)), 604);
  assert.ok(Math.abs(pagesBetween(1, TOTAL_AYAHS) - 604) < 1e-9);
  for (let p = 2; p <= 604; p++) assert.ok(pageFirst(p) > pageFirst(p - 1), `page ${p}`);
});

test("from Ash-Shams, the first page lesson is p. 594 plus the end of Al-Balad", () => {
  const next = nextLesson("back", SHAMS, 1)!;
  assert.deepEqual(ayahOf(next.a), { s: 89, a: 23 });
  assert.deepEqual(ayahOf(next.b), { s: 90, a: 20 });
  assert.equal(taskTitle(next), "Hifz p. 594–595 · Al-Fajr 23 – Al-Balad");
  // The next one is exactly page 593.
  const then = nextLesson("back", next.a, 1)!;
  assert.equal(pageOf(then.a), 593);
  assert.equal(pageOf(then.b), 593);
  assert.equal(then.b, next.a - 1);
});

test("half-page lessons snap to half pages; forward lessons too", () => {
  const half = nextLesson("back", pageFirst(594), 0.5)!;
  assert.ok(Math.abs(posOf(half.a) - 593.5) < 0.1);
  const fwd = nextLesson("forward", 1, 1)!;
  assert.equal(fwd.a, 1);
  assert.equal(fwd.b, pageFirst(2) - 1); // Al-Fatihah: page 1
  assert.equal(rangeLabel(fwd.a, fwd.b), "Al-Fatihah");
});

test("the plan to finish Juz 30 is 13 page tasks, Fridays off, continuous", () => {
  const goal = goalOptions("back", SHAMS)[0];
  assert.equal(goal.title, "Memorise Juz 30");
  assert.equal(goal.edge, ayahNo(78, 1));
  const plan = buildPlan("back", SHAMS, 1, "2026-12-26", 5, goal.edge);
  assert.equal(plan.length, 13);
  assert.equal(plan[0].date, "2026-12-26");
  assert.ok(!plan.some((d) => d.date === "2027-01-01"), "Friday skipped");
  assert.ok(!plan.some((d) => d.date === "2027-01-08"), "Friday skipped");
  assert.equal(plan[plan.length - 1].date, "2027-01-09");
  assert.equal(plan[plan.length - 1].a, goal.edge);
  for (let i = 1; i < plan.length; i++) assert.equal(plan[i].b, plan[i - 1].a - 1);
});

test("the edge follows ticked tasks and logged lessons, in any order", () => {
  const p = prefs();
  const plan = buildPlan("back", SHAMS, 1, "2026-12-26", null, ayahNo(78, 1));
  // Second lesson ticked before the first: no move until the first is in.
  const second = [task("t2", plan[1].date, plan[1].a, plan[1].b, true)];
  assert.equal(edgeOf(p, lessonsOf(p, [], second)), SHAMS);
  const both = [...second, task("t1", plan[0].date, plan[0].a, plan[0].b, true)];
  assert.equal(edgeOf(p, lessonsOf(p, [], both)), plan[1].a);
  // A by-hand edge set later wins over older lessons.
  const reset = prefs({ edge: ayahNo(80, 1), edgeAt: "2026-12-30T00:00:00.000Z" });
  assert.equal(edgeOf(reset, lessonsOf(reset, [], both)), ayahNo(80, 1));
});

test("Ash-Shams to An-Nas: about 9.9 pages, all of it the daily murojaa", () => {
  const known = knownRange("back", SHAMS)!;
  const fill = juzFill(known);
  assert.ok(fill[29].fill > 0.4 && fill[29].fill < 0.45, String(fill[29].fill));
  assert.equal(portionsOf(known).length, 1);
});

test("sabqi carries the last three lessons, newest at 33", () => {
  const p = prefs();
  const days: DayEntry[] = [
    lessonDay("2026-12-21", 10, 11), lessonDay("2026-12-22", 8, 9), lessonDay("2026-12-23", 6, 7),
    { date: "2026-12-25", day: { reps: { "2026-12-24": 12 } } },
  ];
  const tasks = [task("t", "2026-12-24", 4, 5, true)];
  const s = sabqiFor(lessonsOf(p, days, tasks), days, "2026-12-25");
  assert.deepEqual(s.map((x) => x.date), ["2026-12-24", "2026-12-23", "2026-12-22"]);
  assert.deepEqual(s.map((x) => x.target), [33, 30, 30]);
  assert.equal(s[0].done, 12);
});

test("murojaa rate follows the video's table, and the whole Quran rotates weekly", () => {
  assert.deepEqual([1, 4, 10, 15, 20, 25, 30].map(murojaaRate), [null, 2, 2.5, 3, 4, 5, 5]);
  const all = portionsOf({ a: 1, b: TOTAL_AYAHS });
  assert.ok(all.length >= 6 && all.length <= 7, String(all.length));
  assert.equal(all[0].a, 1);
  assert.equal(all[all.length - 1].b, TOTAL_AYAHS);
  for (let i = 1; i < all.length; i++) assert.equal(all[i].a, all[i - 1].b + 1);
});

test("the murojaa rotation advances by days done, and a done day holds still", () => {
  const known = { a: ayahNo(46, 1), b: TOTAL_AYAHS };
  const days: DayEntry[] = [
    { date: "2026-12-21", day: { murojaa: { i: 0, n: 3 } } },
    { date: "2026-12-22", day: { murojaa: { i: 1, n: 3 } } },
  ];
  const today = murojaaFor(known, days, "2026-12-25", "2026-12-20")!;
  assert.equal(today.index, 2 % today.count);
  const done = murojaaFor(known, [...days, { date: "2026-12-25", day: { murojaa: { i: 1, n: 3 } } }], "2026-12-25", "2026-12-20");
  assert.equal(done?.index, 1);
  assert.equal(done?.done, true);
});

test("consistency: a ticked task keeps the day; rest days never break the streak", () => {
  const p = prefs({ startedOn: "2026-12-20", pledge: 10000, restDay: 5, paid: [{ on: "2026-12-24", amount: 5000 }] });
  const tasks = ["2026-12-20", "2026-12-22", "2026-12-23", "2026-12-24"].map((d, i) => task(`t${i}`, d, 100 - i, 100 - i, true));
  const c = consistency(p, [], lessonsOf(p, [], tasks), "2026-12-25");
  assert.deepEqual(c.missed, ["2026-12-21"]);
  assert.equal(c.owed, 5000);
  assert.equal(c.streak, 3);
});

test("summarize: today's task is tonight's lesson; ticking it moves everything on", () => {
  const p = prefs({ restDay: null });
  const plan = buildPlan("back", SHAMS, 1, "2026-12-26", null, ayahNo(78, 1));
  const tasks = plan.map((d, i) => task(`t${i}`, d.date, d.a, d.b));
  let s = summarize(p, [], tasks, "2026-12-26");
  assert.deepEqual(s.tonight, { a: plan[0].a, b: plan[0].b });
  assert.equal(s.tonightDone, false);
  assert.equal(s.todayTaskId, "t0");
  assert.equal(s.ahead.length, 12);
  tasks[0] = { ...tasks[0], status: "done", completed_at: "2026-12-26T19:00:00.000Z" };
  s = summarize(p, [], tasks, "2026-12-26");
  assert.equal(s.tonightDone, true);
  assert.equal(s.edge, plan[0].a);
  assert.deepEqual(s.nextAfter, { a: plan[1].a, b: plan[1].b });
});

test("stored blocks: tolerant reads, the first build's shapes, merged writes", () => {
  assert.deepEqual(readDay({ hifz: "junk" }), {});
  const old = readDay({ hifz: { lesson: { s: 90, from: 1, to: 10, at: "x" } } });
  assert.deepEqual(old.lesson, { a: ayahNo(90, 1), b: ayahNo(90, 10), at: "x" });
  const data = withDay({ zikr: { a: 33 } }, { reps: { "2026-12-24": 3 } });
  assert.deepEqual(data, { zikr: { a: 33 }, hifz: { reps: { "2026-12-24": 3 } } });
  assert.deepEqual(withDay(data, {}), { zikr: { a: 33 } });
  // The first build's `base: { s: 90, a: 0 }` meant Ash-Shams onwards.
  const p = readPrefs({ on: true, direction: "back", base: { s: 90, a: 0 }, baseAt: "t" }, "2026-12-26");
  assert.equal(p.edge, SHAMS);
  assert.equal(p.edgeAt, "t");
  assert.equal(readPrefs({ size: -1 }, "2026-12-26").size, 1);
});

test("pages logged by hand: any range, any order, all counted; the goal follows", () => {
  assert.deepEqual(pagesRange(595, 594), { a: pageFirst(594), b: pageFirst(596) - 1 });
  assert.deepEqual(mergeRanges([{ a: 10, b: 20 }, { a: 1, b: 5 }, { a: 6, b: 8 }]), [{ a: 1, b: 8 }, { a: 10, b: 20 }]);

  const juz30 = goalOptions("back", SHAMS)[0];
  const p = prefs({ goalEdge: juz30.edge });
  const before = summarize(p, [], [], "2026-12-26");
  assert.equal(before.goalPages!.total, 23);
  assert.ok(Math.abs(before.goalPages!.done - before.pages) < 1e-9);

  // p. 590 first (out of order), then p. 594–595 the next day.
  const r590 = pagesRange(590, 590);
  const r594 = pagesRange(594, 595);
  const days: DayEntry[] = [
    { date: "2026-12-26", day: { logs: [{ ...r590, at: "2026-12-26T18:00:00.000Z" }] } },
    { date: "2026-12-27", day: { logs: [{ ...r594, at: "2026-12-27T18:00:00.000Z" }] } },
  ];
  const s = summarize(p, days, [], "2026-12-27");
  // 594 joins the edge, 590 sits apart but still counts.
  assert.equal(s.edge, pageFirst(594));
  assert.equal(s.set.length, 2);
  const gained = s.pages - before.pages;
  // All of p. 590, plus p. 594 up to where Ash-Shams starts on p. 595.
  assert.ok(Math.abs(gained - (1 + posOf(SHAMS) - 594)) < 1e-9, String(gained));
  assert.ok(Math.abs(s.goalPages!.done - s.pages) < 1e-9);
  assert.equal(s.logsToday.length, 1);
  assert.ok(juzFill(s.set)[29].fill > juzFill(before.set)[29].fill);

  // Logs survive the round trip and never drop salah.
  const data = withDay({ salah: { x: 1 } }, { logs: [{ ...r590, at: "t" }] });
  assert.deepEqual((data as { salah: unknown }).salah, { x: 1 });
  assert.deepEqual(readDay(data).logs, [{ ...r590, at: "t" }]);
});

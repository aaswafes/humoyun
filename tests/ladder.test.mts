// Run with `npm test`. The revision ladder: src/components/revision/ladder.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyReview, undoReview, firstDue, ladderOf, inManzil, rungName, rungShort, gapTo,
  PLANS, MANZIL_GAP, shift, type LadderLesson,
} from "../src/components/revision/ladder.ts";

const fresh = (plan: LadderLesson["plan"], learned = "2026-12-21"): LadderLesson => ({
  learned_on: learned, plan, rung: 0, due_on: firstDue(learned, plan), reviews: [],
});

test("a new lesson is first due the next day on every plan", () => {
  for (const plan of ["zarnuji", "curve", "hifz"] as const) {
    assert.equal(fresh(plan).due_on, "2026-12-22");
  }
});

test("az-Zarnuji: five days of 5·4·3·2·1, then spaced", () => {
  const reps = PLANS.zarnuji.rungs.slice(0, 5).map((r) => r.reps);
  assert.deepEqual(reps, [5, 4, 3, 2, 1]);
  let l = fresh("zarnuji");
  const dates: string[] = [];
  while (!inManzil(l)) {
    dates.push(l.due_on);
    l = { ...l, ...applyReview(l, l.due_on, "solid") };
  }
  assert.deepEqual(dates, [
    "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26",
    "2027-01-04", "2027-01-20", "2027-02-19", "2027-04-20",
  ]);
  // Then manzil, for good.
  assert.equal(l.due_on, shift("2027-04-20", MANZIL_GAP));
  const after = applyReview(l, l.due_on, "solid");
  assert.equal(after.rung, PLANS.zarnuji.rungs.length);
  assert.equal(after.due_on, shift(l.due_on, MANZIL_GAP));
});

test("gaps count from the day the review happened", () => {
  const l = fresh("curve");
  const late = applyReview(l, "2026-12-25", "solid"); // due 22nd, done 25th
  assert.equal(late.rung, 1);
  assert.equal(late.due_on, shift("2026-12-25", gapTo(PLANS.curve, 1))); // +2
});

test("shaky repeats the rung sooner; forgot restarts the ladder", () => {
  let l = fresh("curve");
  for (let i = 0; i < 4; i++) l = { ...l, ...applyReview(l, l.due_on, "solid") };
  assert.equal(l.rung, 4); // Month 1, gap 16
  const shaky = applyReview(l, l.due_on, "shaky");
  assert.equal(shaky.rung, 4);
  assert.equal(shaky.due_on, shift(l.due_on, 8));
  const forgot = applyReview(l, l.due_on, "forgot");
  assert.equal(forgot.rung, 0);
  assert.equal(forgot.due_on, shift(l.due_on, 1));
  assert.equal(forgot.reviews.length, 5);
});

test("undo replays to exactly the state before the last review", () => {
  let l = fresh("hifz");
  const states: LadderLesson[] = [];
  for (const recall of ["solid", "shaky", "solid", "forgot", "solid"] as const) {
    states.push(l);
    l = { ...l, ...applyReview(l, shift(l.due_on, 1), recall) };
  }
  for (let i = states.length - 1; i >= 0; i--) {
    const back = undoReview(l)!;
    assert.deepEqual(back, { rung: states[i].rung, due_on: states[i].due_on, reviews: states[i].reviews });
    l = { ...l, ...back };
  }
  assert.equal(undoReview(l), null);
});

test("ladderOf marks done, late and projected rungs", () => {
  let l = fresh("curve");
  l = { ...l, ...applyReview(l, "2026-12-22", "solid") }; // rung 1 due 24th
  const view = ladderOf(l, "2026-12-26");
  assert.equal(view[0].state, "done");
  assert.equal(view[0].date, "2026-12-22");
  assert.equal(view[1].state, "late");
  assert.equal(view[1].date, "2026-12-24");
  assert.equal(view[2].state, "ahead");
  assert.equal(view[2].date, "2026-12-30"); // +4 from today, the 26th: the late step is done today at the earliest
});

test("rung names", () => {
  assert.equal(rungName(3), "Day 3");
  assert.equal(rungName(7), "Day 7");
  assert.equal(rungName(14), "Week 2");
  assert.equal(rungName(30), "Month 1");
  assert.equal(rungName(120), "Month 4");
  assert.equal(rungShort(14), "W2");
});

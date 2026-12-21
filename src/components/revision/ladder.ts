// =========================================================
// The revision ladders.
//
// Pure: no store, no React, no path aliases, so `npm test` can run it as is.
// A lesson stores which rung is due next (`rung`) and when (`due_on`); every
// other date on its ladder is derived here from those two and its reviews.
//
// The three plans:
//
// - Az-Zarnuji, then the curve. Burhan al-Din az-Zarnuji, Ta'lim
//   al-Muta'allim (c. 1200), chapter on the beginning of study: "repeat
//   yesterday's lesson five times, the day before's four times, the one
//   before that three times, then two, then one." That is a five-day ladder
//   of 5·4·3·2·1 repetitions. After it, the lesson goes onto spaced gaps
//   (two weeks, one, two and four months) so it is not lost once the week
//   ends.
// - The forgetting curve. Ebbinghaus (1885) found that most of what is
//   learned is lost within days unless it is reviewed, and that each review
//   at a growing gap flattens the curve. Day 1, 3, 7, then two weeks, one,
//   two and four months.
// - Hifz: sabaq, sabqi, manzil. The method of the Qur'an schools: the new
//   lesson (sabaq) is revised every day for its first week (sabqi), then
//   weekly, then it joins the old revision (manzil) and comes round on a
//   long cycle.
//
// Every plan ends in manzil: after the last rung a lesson comes back every
// MANZIL_GAP days for good. In the tradition old revision never stops.
// =========================================================

export type LessonPlan = "zarnuji" | "curve" | "hifz";
export type Recall = "forgot" | "shaky" | "solid";

export interface LessonReview {
  on: string;
  recall: Recall;
  rung: number;
}

/** The fields of a lesson the ladder reads. */
export interface LadderLesson {
  learned_on: string;
  plan: LessonPlan;
  rung: number;
  due_on: string;
  reviews: LessonReview[];
}

export interface Rung {
  /** days after the day it was learned, on the plan as written */
  day: number;
  /** times to go over it at this sitting */
  reps: number;
  /** the stage of the method this rung belongs to */
  phase: string;
}

export interface Plan {
  id: LessonPlan;
  name: string;
  /** one line for a picker */
  short: string;
  /** where the rule comes from */
  source: string;
  rungs: Rung[];
}

export const MANZIL_GAP = 90;

const r = (day: number, phase: string, reps = 1): Rung => ({ day, reps, phase });

export const PLANS: Record<LessonPlan, Plan> = {
  zarnuji: {
    id: "zarnuji",
    name: "Az-Zarnuji, then the curve",
    short: "Five days of 5·4·3·2·1 repetitions, then spaced gaps",
    source:
      "Az-Zarnuji, Ta'lim al-Muta'allim: yesterday's lesson five times, the day before's four, then three, two and one. Then the forgetting curve's gaps.",
    rungs: [
      r(1, "Takrar", 5), r(2, "Takrar", 4), r(3, "Takrar", 3), r(4, "Takrar", 2), r(5, "Takrar", 1),
      r(14, "Spaced"), r(30, "Spaced"), r(60, "Spaced"), r(120, "Spaced"),
    ],
  },
  curve: {
    id: "curve",
    name: "Forgetting curve",
    short: "Day 1, 3, 7, then 2 weeks, 1, 2 and 4 months",
    source:
      "Ebbinghaus, Memory (1885), and the spaced repetition built on it: review just before you would forget, at gaps that grow.",
    rungs: [
      r(1, "Spaced"), r(3, "Spaced"), r(7, "Spaced"), r(14, "Spaced"),
      r(30, "Spaced"), r(60, "Spaced"), r(120, "Spaced"),
    ],
  },
  hifz: {
    id: "hifz",
    name: "Hifz: sabaq, sabqi, manzil",
    short: "Every day for a week, weekly for a month, then manzil",
    source:
      "The Qur'an schools' method: the new lesson (sabaq) is revised daily for its first week (sabqi), then weekly, then joins the old revision (manzil).",
    rungs: [
      r(1, "Sabqi"), r(2, "Sabqi"), r(3, "Sabqi"), r(4, "Sabqi"), r(5, "Sabqi"), r(6, "Sabqi"), r(7, "Sabqi"),
      r(14, "Weekly"), r(21, "Weekly"), r(28, "Weekly"),
      r(60, "Manzil"), r(120, "Manzil"),
    ],
  },
};

export const PLAN_IDS: LessonPlan[] = ["zarnuji", "curve", "hifz"];

export function planOf(id: string | null | undefined): Plan {
  return PLANS[id as LessonPlan] ?? PLANS.zarnuji;
}

// ---- dates (yyyy-MM-dd, calendar days, no time zone) -----------------------

function toUTC(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function shift(iso: string, days: number): string {
  return new Date(toUTC(iso) + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysFrom(from: string, to: string): number {
  return Math.round((toUTC(to) - toUTC(from)) / 86_400_000);
}

// ---- the ladder ------------------------------------------------------------

/** "Day 3", "Week 2", "Month 4": what a rung is called, from its day. */
export function rungName(day: number): string {
  if (day >= 30 && day % 30 === 0) return `Month ${day / 30}`;
  if (day >= 14 && day % 7 === 0) return `Week ${day / 7}`;
  return `Day ${day}`;
}

/** Short form for a narrow column: "D3", "W2", "M4". */
export function rungShort(day: number): string {
  return rungName(day).replace(/^(\w)\w+ /, "$1");
}

export function inManzil(lesson: Pick<LadderLesson, "plan" | "rung">): boolean {
  return lesson.rung >= planOf(lesson.plan).rungs.length;
}

/** Days between rung i-1 (or the day it was learned) and rung i. */
export function gapTo(plan: Plan, i: number): number {
  if (i >= plan.rungs.length) return MANZIL_GAP;
  return plan.rungs[i].day - (i > 0 ? plan.rungs[i - 1].day : 0);
}

/** A new lesson's first review. */
export function firstDue(learnedOn: string, planId: LessonPlan): string {
  return shift(learnedOn, planOf(planId).rungs[0].day);
}

/**
 * What one review does to the ladder. Gaps count from the day the review
 * actually happened, not from the day it was due: a lesson revised three days
 * late has had three more days to fade, so it is not pushed further out.
 *
 * - solid: up one rung.
 * - shaky: the same rung again, sooner (half its gap, at least a day).
 * - forgot: the ladder starts again, from tomorrow.
 */
export function applyReview(lesson: LadderLesson, on: string, recall: Recall): Pick<LadderLesson, "rung" | "due_on" | "reviews"> {
  const plan = planOf(lesson.plan);
  const reviews = [...lesson.reviews, { on, recall, rung: lesson.rung }];
  if (recall === "forgot") {
    return { rung: 0, due_on: shift(on, plan.rungs[0].day), reviews };
  }
  if (recall === "shaky") {
    const gap = inManzil(lesson) ? 14 : Math.max(1, Math.ceil(gapTo(plan, lesson.rung) / 2));
    return { rung: lesson.rung, due_on: shift(on, gap), reviews };
  }
  const next = Math.min(lesson.rung + 1, plan.rungs.length);
  return { rung: next, due_on: shift(on, gapTo(plan, next)), reviews };
}

/** Takes back the last review: the rung and due date it left behind. */
export function undoReview(lesson: LadderLesson): Pick<LadderLesson, "rung" | "due_on" | "reviews"> | null {
  if (lesson.reviews.length === 0) return null;
  const reviews = lesson.reviews.slice(0, -1);
  // Replaying is the only exact answer: due dates depend on every review.
  let state: LadderLesson = {
    ...lesson, rung: 0, due_on: firstDue(lesson.learned_on, lesson.plan), reviews: [],
  };
  for (const rv of reviews) state = { ...state, ...applyReview(state, rv.on, rv.recall) };
  return { rung: state.rung, due_on: state.due_on, reviews: state.reviews };
}

export type RungState = "done" | "due" | "late" | "ahead";

export interface RungView {
  index: number;
  rung: Rung;
  state: RungState;
  /** when it was done, or when it is (or would be) due */
  date: string;
  /** how the last pass at this rung went */
  recall: Recall | null;
  /** how many times this rung was gone over, counting repeats after "shaky" */
  passes: number;
}

/**
 * Every rung of a lesson's ladder, for the table. Rungs below `rung` are done
 * (dated by their last solid pass); the current one is due or late; the rest
 * are projected from the current due date along the plan's gaps.
 */
export function ladderOf(lesson: LadderLesson, today: string): RungView[] {
  const plan = planOf(lesson.plan);
  // A late step will be done today at the earliest, and the gaps after it
  // count from that day, so the projection starts there.
  let ahead = lesson.due_on < today ? today : lesson.due_on;
  return plan.rungs.map((rung, index) => {
    const passes = lesson.reviews.filter((rv) => rv.rung === index);
    const last = passes[passes.length - 1];
    if (index < lesson.rung) {
      return { index, rung, state: "done", date: last?.on ?? lesson.learned_on, recall: last?.recall ?? null, passes: passes.length };
    }
    if (index === lesson.rung) {
      return {
        index, rung, state: lesson.due_on < today ? "late" : "due", date: lesson.due_on,
        recall: last?.recall ?? null, passes: passes.length,
      };
    }
    ahead = shift(ahead, gapTo(plan, index));
    return { index, rung, state: "ahead", date: ahead, recall: null, passes: 0 };
  });
}

/** The rung the lesson is on, by name, or "Manzil". */
export function currentStep(lesson: LadderLesson): { label: string; phase: string; reps: number } {
  const plan = planOf(lesson.plan);
  const rung = plan.rungs[lesson.rung];
  if (!rung) return { label: "Manzil", phase: "Manzil", reps: 1 };
  return { label: rungName(rung.day), phase: rung.phase, reps: rung.reps };
}

/** Lessons due on or before `today`, the most overdue first. */
export function dueBy<T extends Pick<LadderLesson, "due_on">>(lessons: T[], today: string): T[] {
  return lessons.filter((l) => l.due_on <= today).sort((a, b) => a.due_on.localeCompare(b.due_on));
}

/** Did this lesson get a review today? */
export function reviewedOn<T extends Pick<LadderLesson, "reviews">>(lesson: T, day: string): LessonReview | undefined {
  for (let i = lesson.reviews.length - 1; i >= 0; i--) if (lesson.reviews[i].on === day) return lesson.reviews[i];
  return undefined;
}

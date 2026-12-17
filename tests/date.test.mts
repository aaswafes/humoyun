// Run with `npm test`. Plain node:test; Node strips the TypeScript itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays, dayInSentence, dayName, dayWord, formatDate, formatRange, formatTime, todayISO,
} from "../src/lib/date.ts";

test("formatTime keeps the short 12-hour form for prose", () => {
  assert.equal(formatTime(8 * 60, true), "8 AM");
  assert.equal(formatTime(10 * 60 + 15, true), "10:15 AM");
  assert.equal(formatTime(0, true), "12 AM");
  assert.equal(formatTime(12 * 60, true), "12 PM");
  assert.equal(formatTime(null, true), "");
});

test("formatTime pads whole hours for a column on the 12-hour clock", () => {
  assert.equal(formatTime(8 * 60, true, { pad: true }), "8:00 AM");
  assert.equal(formatTime(0, true, { pad: true }), "12:00 AM");
  assert.equal(formatTime(13 * 60, true, { pad: true }), "1:00 PM");
  // A time that already has minutes reads the same either way.
  assert.equal(formatTime(10 * 60 + 15, true, { pad: true }), "10:15 AM");
});

test("the 24-hour clock ignores the column option", () => {
  for (const min of [0, 8 * 60, 10 * 60 + 15, 23 * 60 + 59]) {
    assert.equal(formatTime(min, false, { pad: true }), formatTime(min, false));
  }
  assert.equal(formatTime(8 * 60, false), "08:00");
  assert.equal(formatRange(8 * 60, 9 * 60 + 30, false, { pad: true }), "08:00–09:30");
  assert.equal(formatRange(8 * 60, 9 * 60 + 30, false), "08:00–09:30");
});

test("formatRange pads both ends for a column", () => {
  assert.equal(formatRange(8 * 60, 10 * 60, true), "8 AM – 10 AM");
  assert.equal(formatRange(8 * 60, 10 * 60, true, { pad: true }), "8:00 AM – 10:00 AM");
  assert.equal(formatRange(5 * 60 + 20, 6 * 60, true, { pad: true }), "5:20 AM – 6:00 AM");
  assert.equal(formatRange(8 * 60, null, true, { pad: true }), "8:00 AM");
  assert.equal(formatRange(null, 60, true, { pad: true }), "");
});

// The day-name tests run against the real clock, so every date is built from
// today rather than written out.
test("dayInSentence lowers only the relative words", () => {
  const today = todayISO();
  assert.equal(dayInSentence(today), "today");
  assert.equal(dayInSentence(addDays(today, 1)), "tomorrow");
  assert.equal(dayInSentence(addDays(today, -1)), "yesterday");
  // A weekday later this week, and a date further off, keep their capitals.
  assert.equal(dayInSentence(addDays(today, 3)), dayName(addDays(today, 3)));
  assert.equal(dayInSentence(addDays(today, -9)), formatDate(addDays(today, -9)));
});

test("dayInSentence puts a preposition before a date, never before a relative word", () => {
  const today = todayISO();
  assert.equal(dayInSentence(addDays(today, -1), "on"), "yesterday");
  assert.equal(dayInSentence(addDays(today, -9), "on"), `on ${formatDate(addDays(today, -9))}`);
  assert.equal(dayInSentence(addDays(today, 3), "on"), `on ${dayName(addDays(today, 3))}`);
});

test("dayWord names the day without repeating its number", () => {
  const today = todayISO();
  assert.equal(dayWord(today), "Today");
  assert.equal(dayWord(addDays(today, 1)), "Tomorrow");
  assert.equal(dayWord(addDays(today, -1)), "Yesterday");
  assert.equal(dayWord(addDays(today, 9)), dayName(addDays(today, 9)));
});

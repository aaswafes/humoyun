import type { TourStep } from "@/components/tour/tour";
import { ModShortcut } from "@/components/shell/brand";

export const TODAY_TOUR: TourStep[] = [
  {
    title: "Welcome to Today",
    body: "This is your day on one page: what is due, what is next, and the prayers, habits and reading that go with it.",
  },
  {
    anchor: "today.masthead",
    title: "The day at a glance",
    body: (
      <>
        The date, the Hijri date and how many tasks are open. From 8 pm, or once every task is done,{" "}
        <b>Close the day</b> appears beside it for a short reflection.
      </>
    ),
  },
  {
    anchor: "today.salah",
    title: "The prayer timetable",
    body: (
      <>
        Today&apos;s times, with the next prayer marked and counted down. <b>Tap</b> a prayer to cycle it
        through Prayed, Jamaah and Qadha.
      </>
    ),
  },
  {
    anchor: "today.tasks",
    title: "Rest of today",
    body: (
      <>
        What is running now, the coming prayer, then timed and anytime tasks, in the order you will live
        them. <b>Drag</b> a row onto the tray that appears to send it to Tomorrow, Next week or the Inbox. On
        a phone, hold it first. What is done folds into the last line.
      </>
    ),
  },
  {
    anchor: "today.plan",
    title: "Plan the day",
    body: (
      <>
        Click to open an hour ribbon. <b>Drag</b> a task chip onto a half hour to schedule it, or tap a chip
        to pick a time. On a phone, hold the chip first.
      </>
    ),
  },
  {
    anchor: "today.rail",
    title: "Habits and the rest",
    body: (
      <>
        Tap a habit to log it. Reading folds away: <b>click</b> its title to open it.
      </>
    ),
    // No forced side. Below 1180px the rail runs the full width under the
    // tasks, and a card forced to its left landed on top of it; from 1180px
    // the rail is the right-hand column and the card finds the room on its left.
  },
  {
    anchor: "today.tomorrow",
    title: "Plan tomorrow",
    body: "Plan opens tomorrow in the calendar's day view, so you can line it up before you finish tonight. Show lists the next three days.",
  },
  {
    anchor: "today.week",
    title: "This week",
    body: "Tasks done each day, and a square for each prayer recorded. Weekly review is one click away.",
  },
  {
    title: "Handy keys",
    body: (
      <>
        Press <b>N</b> anywhere to add a task, <b>G</b> then <b>C</b> for the calendar, <b>G</b> then <b>I</b>{" "}
        for the Inbox, and <b><ModShortcut keyName="K" /></b> to search every command.
      </>
    ),
    keyboard: true,
  },
];

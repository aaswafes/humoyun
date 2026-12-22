import type { TourStep } from "@/components/tour/tour";

// The Error log page: mistakes, the fix for each, and the patterns in them.
export const MISTAKES_TOUR: TourStep[] = [
  {
    title: "Error log",
    body: "Write down a mistake when you make it, with the right way. It stays here until you can get it right without help.",
  },
  {
    anchor: "mistakes.new",
    title: "Log a mistake",
    body: "What went wrong, its subject, what kind of mistake it was, and the fix.",
  },
  {
    anchor: "mistakes.redo",
    title: "To redo",
    body: (
      <>
        Redo each one without looking. <b>Fixed</b> takes it off the list; <b>Wrong again</b> counts
        one more time and keeps it here.
      </>
    ),
  },
  {
    anchor: "mistakes.patterns",
    title: "Patterns",
    body: "Which kind of mistake you make most. That is the habit worth working on.",
  },
];

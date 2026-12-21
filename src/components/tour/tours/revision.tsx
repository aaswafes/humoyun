import type { TourStep } from "@/components/tour/tour";

// The Revision page: lessons learned, each climbing a revision ladder.
export const REVISION_TOUR: TourStep[] = [
  {
    title: "Revision",
    body: (
      <>
        Log what you learn and it comes back on a ladder: the next day, then at growing gaps,
        until it is yours. The ladders follow az-Zarnuji, the hifz schools and the forgetting curve.
      </>
    ),
  },
  {
    anchor: "revision.new",
    title: "Log a lesson",
    body: "Name what you learned, its subject and the day. Its first revision is the next day.",
  },
  {
    anchor: "revision.due",
    title: "Revise today",
    body: (
      <>
        Go over each lesson the number of times shown, from memory, then say how it went.
        <b> Solid</b> moves it up, <b>Shaky</b> repeats the step sooner, <b>Forgot</b> starts it again.
      </>
    ),
  },
  {
    anchor: "revision.ladder",
    title: "The ladder",
    body: "Every lesson as a row of steps: filled once done, outlined while due. Tap one for its full table.",
  },
];

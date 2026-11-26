import type { TourStep } from "@/components/tour/tour";

/** The mushaf reader. */
export const QURAN_TOUR: TourStep[] = [
  {
    title: "The mushaf",
    body: "The Madinah mushaf, page for page, in the King Fahd Complex script with the tajweed rules in colour. It opens on the page you last read, on any device.",
  },
  {
    anchor: "quran.where",
    title: "Where you are",
    body: (
      <>
        The juz, the page and the surah. <b>Tap</b> any of them to jump by juz, by bookmark or by surah, or type a page number.
      </>
    ),
    side: "bottom",
  },
  {
    anchor: "quran.page",
    title: "Tap an ayah",
    body: (
      <>
        <b>Tap</b> any ayah to bookmark it or copy it. Bookmarked ayahs show a small mark by their number. Turn the page by <b>swiping sideways</b>, or with ← and → on a keyboard.
      </>
    ),
  },
  {
    anchor: "quran.bookmark",
    title: "Keep this page",
    body: "Bookmarks the page you are on. Tap it again to lift it.",
    side: "bottom",
  },
  {
    anchor: "quran.look",
    title: "Your page",
    body: "Text size, the paper — green, cream, or the app's own theme — and the tajweed colours with what each one means.",
    side: "bottom",
  },
  {
    anchor: "quran.read",
    title: "Counts toward your khatm",
    body: (
      <>
        <b>Mark read</b> at the end of a page and it is added to the pages you read today on Salah → Quran, where your khatm progress lives.
      </>
    ),
    side: "top",
  },
];

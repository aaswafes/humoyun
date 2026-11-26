// =========================================================
// The tajweed legend, as the King Fahd Complex's tajweed mushaf has it.
//
// Nothing here colours the text — the colours are drawn into the page
// fonts. This only names them: each rule points at the palette entry the
// fonts use for it, so a swatch is always the exact colour on the page.
// The eight rules, their names and their colours match Quran.com's tajweed
// bar for the same fonts (TajweedBar in quran.com-frontend-next).
// =========================================================

export interface TajweedRule {
  /** Index into a FONT_PALETTES palette. */
  index: number;
  label: string;
  hint: string;
}

export const LEGEND: TajweedRule[] = [
  { index: 3, label: "Necessary madd", hint: "6 counts" },
  { index: 9, label: "Connected madd", hint: "4 or 5" },
  { index: 4, label: "Separated madd", hint: "2, 4 or 6" },
  { index: 5, label: "Normal madd", hint: "2 counts" },
  { index: 6, label: "Ghunna / ikhfa", hint: "nasal sound" },
  { index: 8, label: "Qalqala", hint: "the echo" },
  { index: 7, label: "Tafkhim", hint: "heavy letter" },
  { index: 2, label: "Silent letter", hint: "written, not read" },
];

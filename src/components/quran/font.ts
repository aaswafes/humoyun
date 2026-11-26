import localFont from "next/font/local";

// The King Fahd Complex's UthmanicHafs face (v18), the Madinah naskh the
// Hafs text is drawn for. Its Arabic-Indic digits are ayah rosettes, so the
// ayah numbers need no artwork of their own.
//
// `block`, not `swap`: a flash of the Quran in a fallback naskh would put the
// wrong letterforms in front of a reader for a moment. 88 KB, and only the
// reader's route loads it.
export const mushafFont = localFont({
  src: "./fonts/UthmanicHafs1Ver18.woff2",
  variable: "--font-mushaf",
  display: "block",
  fallback: ["serif"],
  adjustFontFallback: false,
});

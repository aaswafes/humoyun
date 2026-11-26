import * as React from "react";
import localFont from "next/font/local";

// =========================================================
// Two kinds of font.
//
// The page fonts are the King Fahd Complex's QCF V4 tajweed fonts, one per
// Madinah page (/quran/f/p<n>.woff2, 27-114 KB). Each word is a single glyph
// with the tajweed colours drawn into it as COLR layers, so the page looks
// like the printed tajweed mushaf and no letter is ever split from its
// neighbour by a colour change. They are COLR version 0 — what Safari,
// Chrome and Firefox all draw.
//
// The UthmanicHafs face is the plain Hafs text: what shows while a page's
// font is still on its way, and if it never arrives.
// =========================================================

export const mushafFont = localFont({
  src: "./fonts/UthmanicHafs1Ver18.woff2",
  variable: "--font-mushaf",
  // A flash of the Quran in a fallback naskh would put the wrong letterforms
  // in front of a reader; 88 KB, and only the reader's route loads it.
  display: "block",
  fallback: ["serif"],
  adjustFontFallback: false,
});

export const pageFontFamily = (page: number) => `qcf4-p${page}`;

/**
 * The Green paper's ink. It mirrors `--m-ink` in quran.module.css:
 * @font-palette-values cannot read a CSS variable, so the value is repeated.
 */
const GREEN_INK = "#f3efe4";
/** Palette entries that are ink rather than a rule: the letters, the ayah number. */
const INK = [0, 13, 14];
/** Every entry but the rosette's own three (10-12): ink when tajweed is off. */
const ALL_BUT_ROSETTE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15];

const overrides = (entries: number[], color: string) =>
  entries.map((i) => `${i} ${color}`).join(", ");

/**
 * The font's palettes, named once per page font. The fonts carry six: 0
 * light, 1 dark, 2 sepia, and 3-5 the same with the tajweed in ink. The
 * reader's CSS picks a name by paper and by the tajweed switch.
 */
function paletteRules(family: string): string {
  const rule = (name: string, base: number, override?: string) =>
    `@font-palette-values --${name} { font-family: "${family}"; base-palette: ${base};${override ? ` override-colors: ${override};` : ""} }`;
  return [
    rule("q-green", 1, overrides(INK, GREEN_INK)),
    rule("q-green-plain", 4, overrides(ALL_BUT_ROSETTE, GREEN_INK)),
    rule("q-paper", 2),
    rule("q-paper-plain", 5),
    rule("q-light", 0),
    rule("q-light-plain", 3),
    rule("q-dark", 1),
    rule("q-dark-plain", 4),
  ].join("\n");
}

const loading = new Map<number, Promise<void>>();
const ready = new Set<number>();

export function loadPageFont(page: number): Promise<void> {
  let pending = loading.get(page);
  if (!pending) {
    const family = pageFontFamily(page);
    const face = new FontFace(family, `url(/quran/f/p${page}.woff2) format("woff2")`, { display: "block" });
    pending = face.load().then((loaded) => {
      document.fonts.add(loaded);
      const style = document.createElement("style");
      style.dataset.quranPage = String(page);
      style.textContent = paletteRules(family);
      document.head.appendChild(style);
      ready.add(page);
    });
    // A failed load is forgotten, so the page tries again next time it opens;
    // until then it shows the plain Hafs text.
    pending.catch(() => loading.delete(page));
    loading.set(page, pending);
  }
  return pending;
}

/**
 * Whether every font in `pages` is ready to draw with, loading the missing
 * ones. Re-renders once they arrive.
 */
export function usePageFonts(pages: number[]): boolean {
  const key = pages.join(",");
  const [, arrived] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    const list = key ? key.split(",").map(Number) : [];
    if (list.every((p) => ready.has(p))) return;
    let live = true;
    Promise.all(list.map(loadPageFont)).then(
      () => { if (live) arrived(); },
      () => { /* stays on the Hafs text; see loadPageFont */ },
    );
    return () => { live = false; };
  }, [key]);
  return pages.every((p) => ready.has(p));
}

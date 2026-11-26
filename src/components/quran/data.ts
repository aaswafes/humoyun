// =========================================================
// The mushaf, one Madinah page at a time.
//
// The text is not in the bundle. scripts/quran/build.py writes one small JSON
// file per page into /public/quran/p/, and a page is fetched the first time
// it is opened — about 7 KB each, and the service worker keeps every page
// once seen, so a page read once opens without a network afterwards.
//
// Nothing here is typed by hand: every letter comes from the KFGQPC Hafs text
// as Quran.com publishes it. See the build script for how the tajweed rules
// are carried onto it.
// =========================================================

import { SURAHS, type SurahInfo } from "./surahs";

export const PAGE_COUNT = 604;

/** A run of letters with the tajweed rule it is coloured for. */
export type Segment = string | [text: string, rule: string];
/** A plain string when no rule touches the word. */
export type Word = string | Segment[];

export interface Ayah {
  /** "15:9" */
  k: string;
  w: Word[];
  /** The ayah number as the mushaf writes it, drawn as a rosette by the font. */
  e: string;
  /** A prostration ayah. */
  s?: 1;
}

/** A surah's opening (its name, and the basmala where there is one), or a run of ayahs. */
export type Block = { h: number } | { a: Ayah[] };

export interface MushafPage {
  p: number;
  juz: number;
  hizb: number;
  /** The surah the page opens in. */
  s: number;
  b: Block[];
}

const cache = new Map<number, Promise<MushafPage>>();

export function clampPage(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.max(1, Math.min(PAGE_COUNT, Math.round(n)));
}

export function loadPage(n: number): Promise<MushafPage> {
  const page = clampPage(n);
  let pending = cache.get(page);
  if (!pending) {
    pending = fetch(`/quran/p/${page}.json`).then((r) => {
      if (!r.ok) throw new Error(`page ${page}: ${r.status}`);
      return r.json() as Promise<MushafPage>;
    });
    // A failed fetch must not stay cached, or the page could never load again
    // once the network came back.
    pending.catch(() => cache.delete(page));
    cache.set(page, pending);
  }
  return pending;
}

export function surah(n: number): SurahInfo {
  return SURAHS[Math.max(1, Math.min(114, n)) - 1];
}

export function surahOfKey(key: string): SurahInfo {
  return surah(Number(key.split(":")[0]));
}

export function ayahNumber(key: string): number {
  return Number(key.split(":")[1]);
}

/** The ayah's text without colouring, for copying. */
export function plainAyah(a: Ayah): string {
  const words = a.w.map((w) => (typeof w === "string" ? w : w.map((s) => (typeof s === "string" ? s : s[0])).join("")));
  return `${words.join(" ")} ${a.e}`;
}

export function ayahsOf(page: MushafPage): Ayah[] {
  return page.b.flatMap((b) => ("a" in b ? b.a : []));
}

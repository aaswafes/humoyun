// =========================================================
// The 114 surahs: name, ayah count and the page each starts on in the
// standard 604-page Madinah mushaf. Reference numbers only — no Quran text
// is kept in the app (see CONTRACT.md: never type Quran text by hand).
// =========================================================

export interface Surah {
  /** 1..114 */
  n: number;
  name: string;
  ayahs: number;
  /** First page in the Madinah mushaf. */
  page: number;
}

const NAMES = [
  "Al-Fatihah", "Al-Baqarah", "Al 'Imran", "An-Nisa", "Al-Ma'idah", "Al-An'am", "Al-A'raf", "Al-Anfal",
  "At-Tawbah", "Yunus", "Hud", "Yusuf", "Ar-Ra'd", "Ibrahim", "Al-Hijr", "An-Nahl", "Al-Isra", "Al-Kahf",
  "Maryam", "Ta-Ha", "Al-Anbiya", "Al-Hajj", "Al-Mu'minun", "An-Nur", "Al-Furqan", "Ash-Shu'ara",
  "An-Naml", "Al-Qasas", "Al-'Ankabut", "Ar-Rum", "Luqman", "As-Sajdah", "Al-Ahzab", "Saba", "Fatir",
  "Ya-Sin", "As-Saffat", "Sad", "Az-Zumar", "Ghafir", "Fussilat", "Ash-Shura", "Az-Zukhruf",
  "Ad-Dukhan", "Al-Jathiyah", "Al-Ahqaf", "Muhammad", "Al-Fath", "Al-Hujurat", "Qaf", "Adh-Dhariyat",
  "At-Tur", "An-Najm", "Al-Qamar", "Ar-Rahman", "Al-Waqi'ah", "Al-Hadid", "Al-Mujadilah", "Al-Hashr",
  "Al-Mumtahanah", "As-Saff", "Al-Jumu'ah", "Al-Munafiqun", "At-Taghabun", "At-Talaq", "At-Tahrim",
  "Al-Mulk", "Al-Qalam", "Al-Haqqah", "Al-Ma'arij", "Nuh", "Al-Jinn", "Al-Muzzammil",
  "Al-Muddaththir", "Al-Qiyamah", "Al-Insan", "Al-Mursalat", "An-Naba", "An-Nazi'at", "'Abasa",
  "At-Takwir", "Al-Infitar", "Al-Mutaffifin", "Al-Inshiqaq", "Al-Buruj", "At-Tariq", "Al-A'la",
  "Al-Ghashiyah", "Al-Fajr", "Al-Balad", "Ash-Shams", "Al-Layl", "Ad-Duha", "Ash-Sharh", "At-Tin",
  "Al-'Alaq", "Al-Qadr", "Al-Bayyinah", "Az-Zalzalah", "Al-'Adiyat", "Al-Qari'ah", "At-Takathur",
  "Al-'Asr", "Al-Humazah", "Al-Fil", "Quraysh", "Al-Ma'un", "Al-Kawthar", "Al-Kafirun", "An-Nasr",
  "Al-Masad", "Al-Ikhlas", "Al-Falaq", "An-Nas",
];

const AYAHS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78,
  118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38,
  29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28,
  20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8,
  8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

const PAGES = [
  1, 2, 50, 77, 106, 128, 151, 177, 187, 208, 221, 235, 249, 255, 262, 267, 282, 293, 305, 312, 322,
  332, 342, 350, 359, 367, 377, 385, 396, 404, 411, 415, 418, 428, 434, 440, 446, 453, 458, 467, 477,
  483, 489, 496, 499, 502, 507, 511, 515, 518, 520, 523, 526, 528, 531, 534, 537, 542, 545, 549, 551,
  553, 554, 556, 558, 560, 562, 564, 566, 568, 570, 572, 574, 575, 577, 578, 580, 582, 583, 585, 586,
  587, 587, 589, 590, 591, 591, 592, 593, 594, 595, 595, 596, 596, 597, 597, 598, 598, 599, 599, 600,
  600, 601, 601, 601, 602, 602, 602, 603, 603, 603, 604, 604, 604,
];

export const SURAHS: Surah[] = NAMES.map((name, i) => ({
  n: i + 1, name, ayahs: AYAHS[i], page: PAGES[i],
}));

export const TOTAL_AYAHS = 6236;
export const MUSHAF_PAGES = 604;

export function surah(n: number): Surah {
  return SURAHS[Math.max(1, Math.min(114, Math.round(n))) - 1];
}

/**
 * A continuous start position for each surah. The table only knows the page a
 * surah starts on, so surahs starting on the same page are spread evenly over
 * it (Al-Ikhlas, Al-Falaq and An-Nas each get a third of page 604). The
 * lengths then add up to exactly 604 pages. Close enough to size a lesson and
 * fill a juz cell; it is not a mushaf.
 */
const STARTS: number[] = (() => {
  const out: number[] = [];
  let i = 0;
  while (i < PAGES.length) {
    let j = i;
    while (j + 1 < PAGES.length && PAGES[j + 1] === PAGES[i]) j++;
    const k = j - i + 1;
    for (let x = 0; x < k; x++) out.push(PAGES[i] + x / k);
    i = j + 1;
  }
  return out;
})();

/** How many pages a surah fills, as a fraction. */
export function surahPages(n: number): number {
  const i = Math.max(1, Math.min(114, Math.round(n))) - 1;
  const next = i >= 113 ? MUSHAF_PAGES + 1 : STARTS[i + 1];
  return next - STARTS[i];
}

/** Continuous page position of the start of an ayah (1-based page numbers). */
export function ayahPosition(n: number, ayah: number): number {
  const s = surah(n);
  const a = Math.max(1, Math.min(s.ayahs, ayah));
  return STARTS[s.n - 1] + ((a - 1) / s.ayahs) * surahPages(n);
}

/** Pages an ayah range fills. */
export function rangePages(n: number, from: number, to: number): number {
  const s = surah(n);
  const a = Math.max(1, Math.min(s.ayahs, from));
  const b = Math.max(a, Math.min(s.ayahs, to));
  return ((b - a + 1) / s.ayahs) * surahPages(n);
}

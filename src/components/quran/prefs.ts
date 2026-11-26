"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { clampPage } from "./data";

// =========================================================
// Bookmarks, where you stopped, and how the page looks.
//
// All of it follows the account in `profile.prefs.quran`, the jsonb the rest
// of the app keeps its knobs in, so the Mac and the phone open on the same
// page and share the same bookmarks without a migration. It stays small:
// a bookmark is a verse key and a page.
//
// Where you stopped changes on every page turn, so it is written to
// localStorage at once and to the account only once the page has settled —
// flicking through ten pages is one save, not ten.
// =========================================================

export type Paper = "green" | "paper" | "night";

export interface QuranBookmark {
  /** "15:9" */
  k: string;
  p: number;
  /** ISO timestamp it was made. */
  at: string;
}

export interface QuranPrefs {
  bookmarks: QuranBookmark[];
  last: { p: number; at: string } | null;
  /** 0-4, see TEXT_SIZES. */
  size: number;
  paper: Paper;
  tajweed: boolean;
}

/** Mushaf text sizes in px. A phone starts on the third; a laptop gets the same number of words per line at a bigger size because the column is wider. */
export const TEXT_SIZES = [26, 31, 36, 42, 50] as const;

const DEFAULTS: QuranPrefs = { bookmarks: [], last: null, size: 2, paper: "green", tajweed: true };
const LAST_KEY = "humoyun.quran.last";

function asBookmarks(value: unknown): QuranBookmark[] {
  if (!Array.isArray(value)) return [];
  const out: QuranBookmark[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.k !== "string" || !/^\d{1,3}:\d{1,3}$/.test(r.k)) continue;
    out.push({ k: r.k, p: clampPage(Number(r.p)), at: typeof r.at === "string" ? r.at : new Date(0).toISOString() });
  }
  return out;
}

function read(root: Record<string, unknown> | undefined): QuranPrefs {
  const raw = ((root ?? {}).quran ?? {}) as Record<string, unknown>;
  const last = raw.last as { p?: unknown; at?: unknown } | null | undefined;
  const size = Number(raw.size);
  return {
    bookmarks: asBookmarks(raw.bookmarks),
    last: last && Number.isFinite(Number(last.p))
      ? { p: clampPage(Number(last.p)), at: typeof last.at === "string" ? last.at : "" }
      : null,
    size: Number.isInteger(size) && size >= 0 && size < TEXT_SIZES.length ? size : DEFAULTS.size,
    paper: raw.paper === "paper" || raw.paper === "night" ? raw.paper : "green",
    tajweed: raw.tajweed !== false,
  };
}

export function useQuranPrefs(): [QuranPrefs, (changes: Partial<QuranPrefs>) => void] {
  const profile = useStore((s) => s.profile);
  const updateProfile = useStore((s) => s.updateProfile);
  const prefs = React.useMemo(() => read(profile?.prefs as Record<string, unknown> | undefined), [profile?.prefs]);

  const set = React.useCallback((changes: Partial<QuranPrefs>) => {
    // The live prefs, not the closed-over copy: a bookmark and a page save in
    // the same tick would otherwise drop one of them.
    const root = (useStore.getState().profile?.prefs ?? {}) as Record<string, unknown>;
    const current = (root.quran ?? {}) as Record<string, unknown>;
    updateProfile({ prefs: { ...root, quran: { ...DEFAULTS, ...current, ...changes } } });
  }, [updateProfile]);

  return [prefs, set];
}

/** The page to open on: this device's own memory first, it is newer than any save. */
export function lastPageHere(fallback: QuranPrefs["last"]): number | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (raw) {
      const local = JSON.parse(raw) as { p: number; at: string };
      if (!fallback || local.at >= fallback.at) return clampPage(local.p);
    }
  } catch {
    // Private mode or a full disk: the account's copy is still there.
  }
  return fallback ? fallback.p : null;
}

/**
 * Remembers the page on screen. Written locally straight away, and to the
 * account once the reader has stayed on one page for a couple of seconds.
 */
export function useRememberPage(page: number | null, save: (changes: Partial<QuranPrefs>) => void, saved: number | null) {
  React.useEffect(() => {
    if (page == null) return;
    const at = new Date().toISOString();
    try { localStorage.setItem(LAST_KEY, JSON.stringify({ p: page, at })); } catch { /* see lastPageHere */ }
    if (page === saved) return;
    const id = setTimeout(() => save({ last: { p: page, at } }), 2500);
    return () => clearTimeout(id);
  }, [page, save, saved]);
}

// ---------------------------------------------------------
// Pages read today, for the khatm
// ---------------------------------------------------------
// The khatm counts pages per day in day_logs.quran_pages. Ticking a page here
// adds one; this list only remembers which pages were ticked today on this
// device, so a second tap takes the page back off instead of counting it twice.

const READ_KEY = "humoyun.quran.read";

export function readToday(today: string): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(READ_KEY) || "null") as { date: string; pages: number[] } | null;
    return raw && raw.date === today && Array.isArray(raw.pages) ? raw.pages : [];
  } catch {
    return [];
  }
}

export function writeToday(today: string, pages: number[]) {
  try { localStorage.setItem(READ_KEY, JSON.stringify({ date: today, pages })); } catch { /* cosmetic */ }
}

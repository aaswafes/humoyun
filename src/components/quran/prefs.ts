"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { supabase } from "@/lib/supabase/client";
import { SOLO } from "@/lib/local-db";
import type { DayLog } from "@/lib/types";
import { clampPage } from "./data";

// =========================================================
// Bookmarks, where you stopped, and how the page looks.
//
// All of it follows the account in `profile.prefs.quran`, the jsonb the rest
// of the app keeps its knobs in, so the Mac and the phone share bookmarks
// and the last page without a migration.
//
// Writes are read-modify-write against the server, not the store's
// updateProfile. updateProfile sends the whole prefs object as this tab last
// saw it — and a laptop tab opened in the morning would then erase a bookmark
// the phone made at noon. Here each change is a function, applied to the
// account's prefs as they are *now*. A change that fails (offline) is kept
// and applied again with the next write, or when the connection returns; it
// is never rolled back on screen, so nothing flickers or loops.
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

/** Mushaf text sizes in px. */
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
    if (out.some((b) => b.k === r.k)) continue;
    out.push({ k: r.k, p: clampPage(Number(r.p)), at: typeof r.at === "string" ? r.at : new Date(0).toISOString() });
  }
  return out;
}

export function readQuranPrefs(root: Record<string, unknown> | undefined | null): QuranPrefs {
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

export type QuranUpdate = (current: QuranPrefs) => Partial<QuranPrefs>;

// ---------------------------------------------------------
// Writing
// ---------------------------------------------------------

/** Changes the server has not taken yet, oldest first. */
let unsynced: QuranUpdate[] = [];
let chain: Promise<void> = Promise.resolve();
let inFlight = 0;

function apply(prefs: QuranPrefs, updates: QuranUpdate[]): QuranPrefs {
  return updates.reduce((acc, u) => ({ ...acc, ...u(acc) }), prefs);
}

function setLocalQuran(update: (root: Record<string, unknown>) => Record<string, unknown>) {
  const profile = useStore.getState().profile;
  if (!profile) return;
  useStore.setState({ profile: { ...profile, prefs: update((profile.prefs ?? {}) as Record<string, unknown>) } });
}

/** Send everything not yet synced, applied to the account's prefs as they are now. */
function flush() {
  const profile = useStore.getState().profile;
  if (!profile || SOLO || unsynced.length === 0) return chain;
  inFlight += 1;
  chain = chain.then(async () => {
    const batch = unsynced;
    try {
      // An earlier flush in the chain may already have taken everything.
      if (batch.length === 0) return;
      const { data, error } = await supabase.from("profiles").select("prefs").eq("id", profile.id).single();
      if (error) throw error;
      const serverRoot = ((data?.prefs ?? {}) as Record<string, unknown>);
      const merged = apply(readQuranPrefs(serverRoot), batch);
      const nextRoot = { ...serverRoot, quran: merged };
      const { error: writeError } = await supabase.from("profiles").update({ prefs: nextRoot }).eq("id", profile.id);
      if (writeError) throw writeError;
      unsynced = unsynced.slice(batch.length);
      // Take the server's copy of every other key too — this tab may have
      // been open for hours — and re-apply whatever was changed meanwhile.
      if (inFlight === 1) {
        setLocalQuran(() => ({ ...nextRoot, quran: apply(merged, unsynced) }));
      }
    } catch {
      // Offline or refused: the changes stay queued and on screen. The next
      // write, or the connection coming back, sends them again.
    } finally {
      inFlight -= 1;
    }
  });
  return chain;
}

if (typeof window !== "undefined") {
  window.addEventListener("online", () => { void flush(); });
}

/** Change the Quran prefs: shown at once, saved as a change to the account's current prefs. */
export function updateQuran(update: QuranUpdate) {
  const state = useStore.getState();
  if (!state.profile) return;
  if (SOLO) {
    const root = (state.profile.prefs ?? {}) as Record<string, unknown>;
    state.updateProfile({ prefs: { ...root, quran: apply(readQuranPrefs(root), [update]) } });
    return;
  }
  setLocalQuran((root) => ({ ...root, quran: apply(readQuranPrefs(root), [update]) }));
  unsynced = [...unsynced, update];
  void flush();
}

/**
 * Re-read the account's prefs, for a tab that has been open a while: another
 * device may have bookmarked or read on since. Resolves to the fresh prefs,
 * or null when they could not be fetched.
 */
export async function refreshQuran(): Promise<QuranPrefs | null> {
  const profile = useStore.getState().profile;
  if (!profile || SOLO) return null;
  await chain;
  const { data, error } = await supabase.from("profiles").select("prefs").eq("id", profile.id).single();
  if (error || !data) return null;
  const serverRoot = (data.prefs ?? {}) as Record<string, unknown>;
  if (inFlight > 0) return readQuranPrefs(serverRoot);
  const fresh = apply(readQuranPrefs(serverRoot), unsynced);
  setLocalQuran(() => ({ ...serverRoot, quran: fresh }));
  return fresh;
}

export function useQuranPrefs(): QuranPrefs {
  const prefs = useStore((s) => s.profile?.prefs);
  return React.useMemo(() => readQuranPrefs(prefs as Record<string, unknown> | undefined), [prefs]);
}

// ---------------------------------------------------------
// Where you stopped
// ---------------------------------------------------------

/** The page to open on: whichever of this device's and the account's is newer. */
export function lastPageHere(account: QuranPrefs["last"]): { p: number; at: string } | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (raw) {
      const local = JSON.parse(raw) as { p: number; at: string };
      if (!account || local.at >= account.at) return { p: clampPage(local.p), at: local.at };
    }
  } catch {
    // Private mode or a full disk: the account's copy is still there.
  }
  return account;
}

/**
 * Remembers the page on screen: locally at once, and to the account once the
 * reader has stayed on it for a couple of seconds — or straight away if the
 * reader closes first, so leaving right after a turn is not lost.
 */
export function useRememberPage(page: number, accountPage: number | null) {
  const pending = React.useRef<{ p: number; at: string } | null>(null);
  // What the account holds: a page opened from a link is saved like a turn.
  const saved = React.useRef<number | null>(accountPage);

  React.useEffect(() => {
    const at = new Date().toISOString();
    try { localStorage.setItem(LAST_KEY, JSON.stringify({ p: page, at })); } catch { /* see lastPageHere */ }
    if (page === saved.current) { pending.current = null; return; }
    pending.current = { p: page, at };
    const id = setTimeout(() => {
      const last = pending.current;
      if (!last) return;
      pending.current = null;
      saved.current = last.p;
      updateQuran(() => ({ last }));
    }, 2500);
    return () => clearTimeout(id);
  }, [page]);

  React.useEffect(() => () => {
    const last = pending.current;
    if (last) updateQuran(() => ({ last }));
  }, []);
}

// ---------------------------------------------------------
// Pages read today, for the khatm
// ---------------------------------------------------------
// The khatm counts pages per day in day_logs.quran_pages. Which pages were
// ticked lives in the same row, in data.quran.read, and both are written in
// one patch — so ⌘Z takes back the count and the tick together, a failed
// write rolls back both, and the phone and the Mac agree on what was ticked.

export function readPagesOf(log: DayLog | undefined): number[] {
  const raw = (log?.data?.quran as { read?: unknown } | undefined)?.read;
  return Array.isArray(raw) ? raw.filter((n): n is number => Number.isInteger(n)) : [];
}

export function withReadPages(log: DayLog | undefined, pages: number[]): Record<string, unknown> {
  const data = (log?.data ?? {}) as Record<string, unknown>;
  const quran = (data.quran ?? {}) as Record<string, unknown>;
  return { ...data, quran: { ...quran, read: pages } };
}

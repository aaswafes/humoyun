"use client";

import * as React from "react";

// =========================================================
// A string remembered in localStorage, read without a hydration mismatch.
//
// The old pattern — useState(default), then read storage in an effect and
// setState — rendered twice and is what React's set-state-in-effect rule
// flags. useSyncExternalStore is the supported way: the server snapshot is
// `null` (so SSR and the first client render agree), and the client snapshot
// is the stored value. Writes notify every hook reading the same key, in
// this tab and, through the `storage` event, in others.
// =========================================================

const listeners = new Set<() => void>();

/**
 * Values whose write to localStorage failed (storage blocked, a strict
 * private mode). Without this, a failed write re-read as null and the fold
 * snapped back to its default, so toggling did nothing at all.
 */
const memory = new Map<string, string | null>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = () => cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function readStored(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // storage denied: callers fall back to their default
  }
}

export function writeStored(key: string, value: string | null) {
  try {
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    // Not remembered across reloads, but kept for this session.
    memory.set(key, value);
  }
  for (const cb of listeners) cb();
}

/** The raw stored string for `key`, or null (always null on the server). */
export function useStoredString(key: string | null): string | null {
  return React.useSyncExternalStore(
    subscribe,
    () => (key ? readStored(key) : null),
    () => null,
  );
}

/** Open/closed, remembered under `key`. A null key is not remembered. */
export function useStoredBool(key: string | null, fallback: boolean): [boolean, (next: boolean) => void] {
  const raw = useStoredString(key);
  const [local, setLocal] = React.useState(fallback);
  const value = key ? (raw === "1" ? true : raw === "0" ? false : fallback) : local;
  const set = React.useCallback((next: boolean) => {
    if (key) writeStored(key, next ? "1" : "0");
    else setLocal(next);
  }, [key]);
  return [value, set];
}

/** One of `allowed`, remembered under `key`. Pass a stable `allowed`. */
export function useStoredChoice<T extends string>(
  key: string,
  fallback: T,
  allowed: readonly T[],
): [T, (next: T) => void] {
  const raw = useStoredString(key);
  const value = raw != null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const set = React.useCallback((next: T) => writeStored(key, next), [key]);
  return [value, set];
}

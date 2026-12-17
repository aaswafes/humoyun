"use client";

import * as React from "react";
import { useStoredString, writeStored } from "@/lib/use-stored";

// =========================================================
// A fold that remembers. Every panel triage puts away starts closed, states
// what is inside on its summary line, and comes back the way the user left it
// — per browser, under one namespace so nothing else can collide with it.
// =========================================================

const NS = "humoyun.inbox.";

/**
 * `key` is the short name — "railCalendarOpen" becomes
 * "humoyun.inbox.railCalendarOpen". Stored as "1"/"0"; any other stored value
 * reads as closed, a missing one as `fallback` (as before). Read through
 * useStoredString, so the server render and first client render agree.
 */
export function useDisclosure(key: string, fallback = false): [boolean, (next: boolean) => void] {
  const raw = useStoredString(NS + key);
  const open = raw === null ? fallback : raw === "1";

  const set = React.useCallback(
    (next: boolean) => writeStored(NS + key, next ? "1" : "0"),
    [key],
  );

  return [open, set];
}

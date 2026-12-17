"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * The Q mark, drawn from tokens so it follows the theme: an ink square with
 * the letter cut out in the ground colour. icon.svg is the same mark for the
 * home screen, where no token can reach.
 */
export function BrandMark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-md bg-ink font-bold leading-none text-canvas", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.6) }}
    >
      Q
    </span>
  );
}

// The platform never changes under a running page, so there is nothing to
// subscribe to. The server snapshot is "Ctrl": the shell only renders after
// the store is ready on the client, so the two never meet in one hydration.
const noop = () => () => {};
function readMac() {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    "";
  return /mac|iphone|ipad/i.test(platform);
}

/** "⌘" on a Mac, "Ctrl" everywhere else: the word the key itself carries. */
export function useModKey(): string {
  const mac = React.useSyncExternalStore(noop, readMac, () => false);
  return mac ? "⌘" : "Ctrl";
}

/** A shortcut with the platform's modifier, for text: "⌘K" on a Mac, "Ctrl K" elsewhere. */
export function ModShortcut({ keyName }: { keyName: string }) {
  const mod = useModKey();
  return <>{mod === "⌘" ? `⌘${keyName}` : `${mod} ${keyName}`}</>;
}

/**
 * Every row in the sidebar, nav or not, shares one shape so the column reads
 * as a single list. On touch a row grows to a fingertip instead of borrowing
 * a hit area: the rows are stacked, and an invisible overhang would overlap
 * the next one.
 */
export const SIDEBAR_ROW =
  "flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[14px] " +
  "cursor-pointer transition-colors duration-120 touch:h-11 touch:gap-3 touch:text-[16px]";

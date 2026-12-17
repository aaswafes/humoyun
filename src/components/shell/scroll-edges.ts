"use client";

import * as React from "react";

/**
 * Marks the edges of a scroll box that still have more beyond them, as
 * `data-more-start` and `data-more-end`, for the `fade-x` and `fade-y`
 * utilities in globals.css to fade out. A hidden scrollbar says nothing, and
 * a list cut off above a pinned foot reads as a list that ends there.
 */
export function useScrollEdges(ref: React.RefObject<HTMLElement | null>, axis: "x" | "y") {
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const max = axis === "x" ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
      const at = axis === "x" ? el.scrollLeft : el.scrollTop;
      el.toggleAttribute("data-more-start", max > 1 && at > 1);
      el.toggleAttribute("data-more-end", max > 1 && at < max - 1);
    };
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    // A child that changes its own size (a count arriving, a label swapping,
    // a group folding) changes the overflow without resizing the box itself.
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => {
      el.removeEventListener("scroll", sync);
      ro.disconnect();
    };
  }, [ref, axis]);
}

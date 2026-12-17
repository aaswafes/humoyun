"use client";

import * as React from "react";
import { PanelLeft, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { IconButton, Button } from "@/components/ui/primitives";
import { openQuickAdd } from "./quick-add";
import { useScrollEdges } from "./scroll-edges";
import { TourButton } from "@/components/tour/tour";

/**
 * The top of every page: title, subtitle, actions, then the view switchers.
 *
 * It is part of the page, not a bar: same ground, no blur, no rule (B.md).
 * It stays put while `PageBody` scrolls beneath it, so a calendar's steppers
 * and a list's filters are always in reach, but it never draws a line under
 * itself, even once content passes beneath it.
 *
 * The header sits outside the body's scroll box, so it cannot inherit the
 * body's width. `PageBody` publishes its max width as `--page-max` on their
 * shared parent, and the header lines its title up with the content below.
 *
 * The title block is a two-column grid. On a desktop the actions span both
 * rows and sit on the subtitle's baseline. On a phone they sit beside the
 * title only, and the subtitle runs the full width under both, so it does
 * not wrap at 250px and leave a widow.
 *
 * Below md, `children` (view switchers, filters, date steppers) scroll
 * sideways in their own row, because on a 390px screen they never fit and
 * squeezing them is how controls end up unreadable or off-screen. When the
 * row does overflow, its far edge fades, so it shows that it scrolls.
 */
export function PageHeader({
  title, subtitle, actions, children, sticky = true, className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  sticky?: boolean;
  className?: string;
}) {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  const toggleSidebar = useStore((s) => s.toggleSidebar);

  return (
    <header className={cn("z-30 shrink-0 bg-canvas", sticky && "sticky top-0", className)}>
      <div className="mx-auto w-full max-w-[var(--page-max,1400px)] px-4 pb-4 pt-5 md:px-8 md:pb-5 md:pt-8">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
          <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 self-center">
            {/* Below lg there is no sidebar column to show: the tab bar's More is it. */}
            {!sidebarOpen && (
              <IconButton label="Show sidebar" onClick={toggleSidebar} className="-ml-1.5 max-lg:hidden">
                <PanelLeft />
              </IconButton>
            )}
            <h1 className="min-w-0 truncate text-[24px] font-bold leading-[30px] tracking-[-0.02em] text-ink max-md:text-[20px] max-md:leading-[26px]">
              {title}
            </h1>
          </div>

          {/* A div, not a p: some pages pass a live status component here. */}
          {subtitle && (
            // One line on a desktop; on a phone it has the full width and may
            // still take two lines, so the last fact is not lost to an ellipsis.
            <div className="col-start-1 row-start-2 mt-1 min-w-0 truncate text-[14px] leading-5 text-ink-3 max-md:col-span-2 max-md:line-clamp-2 max-md:whitespace-normal">
              {subtitle}
            </div>
          )}

          <div className="col-start-2 row-span-2 row-start-1 flex shrink-0 items-center gap-1.5 self-end max-md:row-span-1 max-md:self-center">
            <TourButton />
            {actions ?? (
              // The tab bar's + is New below lg; a second one here would be
              // the same button twice on one screen.
              <Button variant="secondary" onClick={openQuickAdd} className="max-lg:hidden">
                <Plus className="size-4" />
                New
              </Button>
            )}
          </div>
        </div>

        {children && <SwitcherRow>{children}</SwitcherRow>}
      </div>
    </header>
  );
}

/**
 * The view-switcher row. Edge to edge on a phone, inside its own scroll, so
 * the last switcher is reachable without the page itself ever widening; the
 * edge that still has more beyond it fades out (.fade-x in globals.css).
 *
 * A box that scrolls sideways scrolls up and down too, and a segment's
 * fingertip area reaches 8px past it above and below. So on a phone the row
 * carries 8px of padding to hold that reach, and its margins give the room
 * back: without it the row moved 6px under a thumb and cut the focus ring.
 */
function SwitcherRow({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null);
  useScrollEdges(ref, "x");

  return (
    <div
      ref={ref}
      className={cn(
        "mt-4 flex items-center gap-2",
        "max-md:-mx-4 max-md:-mb-2 max-md:mt-1 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:px-4 max-md:py-2 no-scrollbar fade-x",
      )}
    >
      {children}
    </div>
  );
}

/** Standard page scroll container — keeps max width and rhythm consistent. */
export function PageBody({
  children, className, wide,
}: {
  children: React.ReactNode;
  className?: string;
  wide?: boolean;
}) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const innerRef = React.useRef<HTMLDivElement>(null);

  // Before paint, so the header never renders at one width and then jumps
  // to another. The width is read from the computed style rather than from
  // `wide`, because a page may narrow it further with its own max-w class.
  React.useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const inner = innerRef.current;
    const parent = scroller?.parentElement;
    if (!scroller || !inner || !parent) return;

    const max = getComputedStyle(inner).maxWidth;
    parent.style.setProperty("--page-max", max === "none" ? "100%" : max);
    return () => {
      parent.style.removeProperty("--page-max");
    };
  }, [wide, className]);

  return (
    // overscroll-contain: the page's own scroll ends at the page. Without it a
    // fling past the bottom on iOS rubber-bands the whole shell, tab bar and all.
    // relative: whatever a page positions absolutely without a positioned
    // parent of its own (a visually hidden summary, say) is placed and clipped
    // here. Otherwise it belongs to the document, which then scrolls whenever
    // one sits below the fold, and a wheel turn over the sidebar or a tour
    // step's scrollIntoView lifts the whole shell off the top of the window.
    <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
      {/* The header above holds the page's top padding (32px, 20px on the
          phone). Its bottom padding plus this pt-1 is the 24px between the
          title block and the first card. */}
      <div
        ref={innerRef}
        className={cn(
          "mx-auto w-full px-4 pb-8 pt-1 md:px-8 md:pb-12",
          wide ? "max-w-[1400px]" : "max-w-[880px]",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

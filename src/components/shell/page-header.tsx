"use client";

import * as React from "react";
import { PanelLeft, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/cn";
import { IconButton, Button } from "@/components/ui/primitives";
import { openQuickAdd } from "./quick-add";
import { TourButton } from "@/components/tour/tour";

/**
 * The top of every page: title, subtitle, actions, then the view switchers.
 *
 * It is part of the page, not a bar — same ground, no blur, no rule — but it
 * stays put while `PageBody` scrolls beneath it, so a calendar's steppers and
 * a list's filters are always in reach. A rule appears only once content is
 * actually passing under it (see `PageBody`): that is the one moment the eye
 * needs telling where the page's top edge is.
 *
 * The header sits outside the body's scroll box, so it cannot inherit the
 * body's width. `PageBody` publishes its max width as `--page-max` on their
 * shared parent, and the header lines its title up with the content below.
 *
 * Below md, `children` — view switchers, filters, date steppers — scroll
 * sideways in their own row, because on a 390px screen they never fit and
 * squeezing them is how controls end up unreadable or off-screen.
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
    <header
      className={cn(
        "z-30 shrink-0 bg-canvas transition-shadow duration-150",
        "in-data-[page-scrolled]:hairline-b",
        sticky && "sticky top-0",
        className,
      )}
    >
      <div className="mx-auto w-full max-w-[var(--page-max,1400px)] px-4 pb-4 pt-5 md:px-8 md:pb-5 md:pt-8">
        {/* Actions sit on the title block's baseline on a desktop. On a
            phone they belong to the title line, beside a 20px title. */}
        <div className="flex items-end gap-3 max-md:items-start">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              {/* The phone has no sidebar column to show — the tab bar's More is it. */}
              {!sidebarOpen && (
                <IconButton label="Show sidebar" onClick={toggleSidebar} className="-ml-1.5 max-md:hidden">
                  <PanelLeft />
                </IconButton>
              )}
              <h1 className="min-w-0 truncate text-[24px] font-bold leading-[30px] tracking-[-0.02em] text-ink max-md:text-[20px] max-md:leading-[26px]">
                {title}
              </h1>
            </div>
            {/* A div, not a p: some pages pass a live status component here. */}
            {subtitle && (
              // One line on a desktop; on a phone, beside the actions, it may
              // take two so the last fact is not lost to an ellipsis.
              <div className="mt-1 truncate text-[14px] leading-5 text-ink-3 max-md:line-clamp-2 max-md:whitespace-normal">
                {subtitle}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <TourButton />
            {actions ?? (
              // The tab bar's + is the phone's New; a second one here would be
              // the same button twice on one screen.
              <Button variant="secondary" onClick={openQuickAdd} className="max-md:hidden">
                <Plus className="size-4" />
                New
              </Button>
            )}
          </div>
        </div>

        {children && (
          <div
            className={cn(
              "mt-4 flex items-center gap-2",
              // Edge to edge inside its own scroll, so the last switcher is
              // reachable without the page itself ever widening.
              "max-md:-mx-4 max-md:mt-3 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:px-4 no-scrollbar",
            )}
          >
            {children}
          </div>
        )}
      </div>
    </header>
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

    // Only the crossing is written, not every scroll event.
    let scrolled = false;
    const sync = () => {
      const next = scroller.scrollTop > 0;
      if (next === scrolled) return;
      scrolled = next;
      parent.toggleAttribute("data-page-scrolled", next);
    };
    sync();
    scroller.addEventListener("scroll", sync, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", sync);
      parent.removeAttribute("data-page-scrolled");
      parent.style.removeProperty("--page-max");
    };
  }, [wide, className]);

  return (
    // overscroll-contain: the page's own scroll ends at the page. Without it a
    // fling past the bottom on iOS rubber-bands the whole shell, tab bar and all.
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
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

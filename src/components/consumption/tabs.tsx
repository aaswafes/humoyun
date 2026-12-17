"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { YOUTUBE_KINDS } from "@/lib/types";
import { useT, type MsgKey } from "@/lib/i18n";

// =========================================================
// Books, films and YouTube used to be three sidebar entries and three pages.
// They are one section now — Consumption — because they answer the same
// question: what is going into your head, and how much of it is waiting.
//
// Only the chrome merged: one nav entry, one title, and these tabs to move
// between them. Each shelf keeps its own toolbar, its own views and its own
// add button.
// =========================================================

export type ConsumptionTab = "books" | "films" | "youtube";

export const CONSUMPTION_TABS: { tab: ConsumptionTab; href: string; key: MsgKey }[] = [
  { tab: "books", href: "/consumption/books", key: "nav.books" },
  { tab: "films", href: "/consumption/films", key: "nav.watch" },
  { tab: "youtube", href: "/consumption/youtube", key: "nav.youtube" },
];

/**
 * How many titles sit on each shelf. Drawn beside the tab so switching is an
 * informed choice rather than a guess — the same reason the Inbox badges.
 */
function useShelfCounts(): Record<ConsumptionTab, number> {
  const books = useStore((s) => s.books);
  const media = useStore((s) => s.media);
  return React.useMemo(() => {
    let films = 0;
    let youtube = 0;
    for (const m of media) {
      if (YOUTUBE_KINDS.includes(m.kind)) youtube += 1;
      else films += 1;
    }
    return { books: books.length, films, youtube };
  }, [books, media]);
}

/**
 * The shelf switcher. It lives in the page header's switcher row (pass it as
 * `PageHeader` children), beside the shelf's own Shelf / Table control.
 *
 * It is the switcher every other page puts there, Salah's Today / Tahajjud /
 * … among them: the kit's segmented control, a white thumb on a grey track,
 * with the count beside each word the way the Inbox's tabs carry theirs. On a
 * phone it spans the row as Salah's does, because these three are the
 * section's navigation, not a control at the end of a line.
 *
 * Only the element differs. The shelves are three routes, so each one is a
 * link and the strip is a nav: Tab reaches each, Enter follows it, a middle
 * click opens it in a new tab, and the current one is aria-current. Tab roles
 * would promise arrow keys and a tab panel that a page load cannot keep.
 * `Segmented` draws buttons and takes no href, so its track and thumb are
 * repeated here class for class; a change to one belongs in the other.
 */
export function ConsumptionTabs({ active }: { active: ConsumptionTab }) {
  const { t } = useT();
  const counts = useShelfCounts();

  return (
    <nav
      aria-label="Shelves"
      data-tour="consumption.tabs"
      className={cn(
        "relative inline-flex shrink-0 items-center gap-0.5 rounded-md bg-hover p-0.5",
        // At least the row's width on a phone, and wider rather than spilling
        // off the track if the counts ever outgrow it: the row scrolls.
        "max-md:flex max-md:min-w-full",
      )}
    >
      {CONSUMPTION_TABS.map(({ tab, href, key }) => {
        const current = tab === active;
        const count = counts[tab];
        return (
          <Link
            key={tab}
            href={href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "relative inline-flex h-7 items-center justify-center gap-1.5 rounded-[5px] px-2.5",
              "text-[13px] font-medium cursor-pointer whitespace-nowrap",
              // Neighbours touch, so the press area only grows up and down.
              "touch-hit [--touch-hit:-8px_0px]",
              "transition-[color,background-color,box-shadow] duration-150 ease-[var(--ease-out-apple)]",
              current ? "bg-raised text-ink shadow-sm" : "text-ink-3 hover:text-ink",
              "max-md:flex-1 max-md:px-1 max-md:text-[13.5px] touch:min-w-10",
            )}
          >
            {t(key)}
            {/* The space keeps the link's name "Books 4" rather than "Books4";
                between two flex items it takes no room. */}
            {count > 0 && <>{" "}<span className="text-[12px] text-ink-3 tnum">{count}</span></>}
          </Link>
        );
      })}
    </nav>
  );
}

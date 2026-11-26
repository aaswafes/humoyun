"use client";

import * as React from "react";
import { Bookmark, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button, IconButton, Input, Segmented } from "@/components/ui/primitives";
import { MiniEmpty } from "@/components/ui/form";
import { Modal } from "@/components/ui/overlays";
import { PAGE_COUNT, ayahNumber, clampPage, surahOfKey } from "./data";
import { mushafFont } from "./font";
import type { QuranBookmark } from "./prefs";
import { JUZ_START, SURAHS } from "./surahs";

export type IndexTab = "surah" | "juz" | "saved";

/**
 * Every way into the mushaf in one place: by surah, by juz, by page number,
 * or back to something bookmarked.
 */
export function IndexPanel({
  open, onClose, tab, onTab, page, juz, bookmarks, onGo, onRemove,
}: {
  open: boolean;
  onClose: () => void;
  tab: IndexTab;
  onTab: (tab: IndexTab) => void;
  page: number;
  juz: number;
  bookmarks: QuranBookmark[];
  /** Go to a page, optionally to an ayah on it. */
  onGo: (page: number, key?: string) => void;
  onRemove: (key: string) => void;
}) {
  const [query, setQuery] = React.useState("");
  const [jump, setJump] = React.useState("");

  const surahs = React.useMemo(() => {
    const q = query.trim().toLowerCase().replace(/[^a-z0-9؀-ۿ ]/g, "");
    if (!q) return SURAHS;
    return SURAHS.filter((s) =>
      String(s.n) === q
      || s.en.toLowerCase().replace(/[^a-z0-9 ]/g, "").includes(q)
      || s.meaning.toLowerCase().includes(q)
      || s.ar.includes(q));
  }, [query]);

  const saved = React.useMemo(() => [...bookmarks].sort((a, b) => b.at.localeCompare(a.at)), [bookmarks]);

  function submitJump(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(jump);
    if (!Number.isFinite(n) || jump.trim() === "") return;
    onGo(clampPage(n));
    setJump("");
  }

  return (
    // The dialog is portaled out of the reader, so it brings the mushaf
    // font's variable with it for the surah names.
    <Modal open={open} onClose={onClose} title="Go to" width={520} className={mushafFont.variable}>
      <div className="flex flex-col gap-3 px-4 pb-4 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            className="max-md:flex max-md:w-full max-md:[&>button]:flex-1"
            value={tab}
            onChange={onTab}
            options={[
              { value: "surah", label: "Surah" },
              { value: "juz", label: "Juz" },
              { value: "saved", label: `Bookmarks${bookmarks.length ? ` · ${bookmarks.length}` : ""}` },
            ]}
          />
          <form onSubmit={submitJump} className="ml-auto flex items-center gap-1.5 max-md:ml-0 max-md:w-full">
            <Input
              aria-label={`Go to page, 1 to ${PAGE_COUNT}`}
              inputMode="numeric"
              value={jump}
              onChange={(e) => setJump(e.target.value.replace(/\D/g, "").slice(0, 3))}
              placeholder={`Page 1–${PAGE_COUNT}`}
              className="h-7 w-[112px] tnum max-md:h-9 max-md:flex-1"
            />
            <Button size="sm" type="submit" disabled={!jump} className="max-md:h-9">Go to page</Button>
          </form>
        </div>

        {tab === "surah" && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-4" aria-hidden />
              <Input
                aria-label="Find a surah by name, meaning or number"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, meaning or number"
                className="pl-8"
              />
            </div>
            {/* 114 short rows: cheap enough to draw whole, and the search
                above is the way through them rather than a long scroll. */}
            <ul className="-mx-1 max-h-[min(52vh,440px)] overflow-y-auto overscroll-contain max-md:max-h-none">
              {surahs.map((s) => {
                const here = page >= s.pages[0] && page <= s.pages[1];
                return (
                  <li key={s.n}>
                    <button
                      type="button"
                      onClick={() => onGo(s.pages[0])}
                      aria-current={here ? "true" : undefined}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left cursor-pointer transition-colors touch:py-2.5",
                        here ? "bg-selected" : "hover:bg-hover",
                      )}
                    >
                      <span className="w-6 shrink-0 text-right text-[11.5px] text-ink-4 tnum">{s.n}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] text-ink">{s.en}</span>
                        <span className="block truncate text-[11.5px] text-ink-3">
                          {s.meaning} · <span className="tnum">{s.ayahs}</span> ayahs
                        </span>
                      </span>
                      <span className="shrink-0 text-[11.5px] text-ink-4 tnum">p.{s.pages[0]}</span>
                      <span lang="ar" dir="rtl" className="w-[72px] shrink-0 text-right text-[17px] leading-none text-ink-2 [font-family:var(--font-mushaf),serif]">
                        {s.ar}
                      </span>
                    </button>
                  </li>
                );
              })}
              {surahs.length === 0 && (
                <li><MiniEmpty>No surah matches “{query}”.</MiniEmpty></li>
              )}
            </ul>
          </>
        )}

        {tab === "juz" && (
          <ul className="grid grid-cols-5 gap-1.5 max-sm:grid-cols-4">
            {JUZ_START.map((start, i) => {
              const n = i + 1;
              return (
                <li key={n}>
                  <button
                    type="button"
                    onClick={() => onGo(start)}
                    aria-current={n === juz ? "true" : undefined}
                    className={cn(
                      "flex h-14 w-full flex-col items-center justify-center rounded-lg cursor-pointer transition-[background-color,transform] duration-150 active:scale-[0.97]",
                      n === juz ? "bg-accent-soft text-accent" : "bg-hover text-ink hover:bg-active",
                    )}
                  >
                    <span className="text-[15px] font-semibold tnum">{n}</span>
                    <span className="text-[10.5px] text-ink-3 tnum">p.{start}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {tab === "saved" && (
          saved.length === 0 ? (
            <MiniEmpty>
              <Bookmark className="mx-auto mb-1.5 size-4 text-ink-4" aria-hidden />
              Tap any ayah, then Bookmark — or use the bookmark at the top to keep the whole page.
            </MiniEmpty>
          ) : (
            <ul className="-mx-1 max-h-[min(52vh,440px)] overflow-y-auto overscroll-contain max-md:max-h-none">
              {saved.map((b) => {
                const s = surahOfKey(b.k);
                return (
                  <li key={b.k} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onGo(b.p, b.k)}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-1.5 text-left cursor-pointer transition-colors hover:bg-hover touch:py-2.5"
                    >
                      <Bookmark className="size-3.5 shrink-0 text-ink-3" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] text-ink">
                          {s.en} <span className="text-ink-3 tnum">{s.n}:{ayahNumber(b.k)}</span>
                        </span>
                        <span className="block truncate text-[11.5px] text-ink-3">
                          Page <span className="tnum">{b.p}</span> · saved {formatSaved(b.at)}
                        </span>
                      </span>
                    </button>
                    <IconButton
                      label={`Remove the bookmark on ${s.en} ${ayahNumber(b.k)}`}
                      onClick={() => onRemove(b.k)}
                      className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 touch:opacity-100"
                    >
                      <X />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          )
        )}
      </div>
    </Modal>
  );
}

function formatSaved(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return "earlier";
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: days > 300 ? "numeric" : undefined });
}

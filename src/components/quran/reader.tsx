"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Bookmark, BookmarkCheck, Check, ChevronLeft, ChevronRight, Copy, Minus, Plus, Type, X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, todayISO, toISO } from "@/lib/date";
import { prayerTimesFor } from "@/lib/prayer";
import { useHotkeys, useNow } from "@/hooks/use-hotkeys";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button, IconButton, Segmented } from "@/components/ui/primitives";
import { Toggle } from "@/components/ui/form";
import { Popover } from "@/components/ui/overlays";
import { PageTour } from "@/components/tour/tour";
import { QURAN_TOUR } from "@/components/tour/tours/quran";
import { HeaderStatus } from "@/components/salah/countdown";
import { nextPrayer, openWindow, type TimesTriple } from "@/components/salah/windows";
import {
  PAGE_COUNT, ayahNumber, ayahsOf, clampPage, loadPage, plainAyah, surah, surahOfKey,
  type MushafPage,
} from "./data";
import { mushafFont } from "./font";
import { IndexPanel, type IndexTab } from "./index-panel";
import { MushafPageView } from "./mushaf-page";
import {
  TEXT_SIZES, lastPageHere, readToday, useQuranPrefs, useRememberPage, writeToday,
  type Paper, type QuranBookmark,
} from "./prefs";
import { LEGEND } from "./tajweed";
import styles from "./quran.module.css";

const PAPERS: { value: Paper; label: string }[] = [
  { value: "green", label: "Green" },
  { value: "paper", label: "Paper" },
  { value: "night", label: "App" },
];

/**
 * The page is in the URL (/quran?p=262), so a page can be linked to and
 * survives a reload; without one the reader opens where you stopped.
 */
export function QuranScreen() {
  const ready = useStore((s) => s.ready);
  const [prefs] = useQuranPrefs();
  const params = useSearchParams();

  if (!ready) {
    return (
      <>
        <PageHeader title="Quran" actions={<span />} />
        <PageBody className="max-w-[920px]">
          <PageSkeleton />
        </PageBody>
      </>
    );
  }

  const asked = Number(params.get("p"));
  const first = asked >= 1 && asked <= PAGE_COUNT ? clampPage(asked) : lastPageHere(prefs.last) ?? 1;
  const focus = params.get("a");
  return <Reader initialPage={first} initialFocus={focus && /^\d+:\d+$/.test(focus) ? focus : null} />;
}

function Reader({ initialPage, initialFocus }: { initialPage: number; initialFocus: string | null }) {
  const [prefs, setPrefs] = useQuranPrefs();
  const [page, setPage] = React.useState(initialPage);
  const [loaded, setLoaded] = React.useState<MushafPage | null>(null);
  const [failed, setFailed] = React.useState<number | null>(null);
  /** Bumped by "Try again", so a failed page is fetched afresh. */
  const [attempt, setAttempt] = React.useState(0);
  const [selected, setSelected] = React.useState<string | null>(initialFocus);
  const [indexOpen, setIndexOpen] = React.useState(false);
  const [indexTab, setIndexTab] = React.useState<IndexTab>("surah");
  const bodyRef = React.useRef<HTMLDivElement>(null);
  /** An ayah to bring into view once its page has drawn. */
  const pendingFocus = React.useRef<string | null>(initialFocus);

  useRememberPage(page, setPrefs, prefs.last?.p ?? null);

  // The text is a static file per page, not account data, so it is the one
  // thing in the app fetched outside the store.
  React.useEffect(() => {
    let live = true;
    loadPage(page)
      .then((data) => {
        if (!live) return;
        setLoaded(data);
        setFailed(null);
        // The neighbours, so the next turn is instant either way.
        if (page < PAGE_COUNT) void loadPage(page + 1).catch(() => {});
        if (page > 1) void loadPage(page - 1).catch(() => {});
      })
      .catch(() => { if (live) setFailed(page); });
    return () => { live = false; };
  }, [page, attempt]);

  const shown = loaded?.p === page ? loaded : null;

  // Bring a bookmarked ayah to the middle of the screen once it is drawn.
  React.useEffect(() => {
    const key = pendingFocus.current;
    if (!shown || !key) return;
    pendingFocus.current = null;
    const el = bodyRef.current?.querySelector<HTMLElement>(`[data-k="${key}"]`);
    el?.scrollIntoView({ block: "center" });
  }, [shown]);

  const scroller = () => bodyRef.current?.firstElementChild as HTMLElement | null | undefined;

  // Plain functions, not callbacks: useHotkeys reads its map through a ref,
  // so the keys always see the current page. The URL is written here, in the
  // event, never inside a state updater — Next's router listens to
  // replaceState and must not be updated while the reader is rendering.
  function goTo(n: number, key?: string) {
    const next = clampPage(n);
    setSelected(key ?? null);
    pendingFocus.current = key ?? null;
    setPage(next);
    if (!key) scroller()?.scrollTo({ top: 0 });
    window.history.replaceState(null, "", `/quran?p=${next}`);
  }

  function turn(by: 1 | -1) {
    if (clampPage(page + by) !== page) goTo(page + by);
  }

  // A mushaf turns right to left: the left arrow is the next page.
  useHotkeys({
    arrowleft: () => turn(1),
    arrowright: () => turn(-1),
    escape: () => setSelected(null),
  }, { enabled: !indexOpen });

  // ---- bookmarks ----
  const savedKeys = React.useMemo(() => new Set(prefs.bookmarks.map((b) => b.k)), [prefs.bookmarks]);
  const onThisPage = prefs.bookmarks.filter((b) => b.p === page);

  function toggleBookmark(key: string, p: number) {
    const has = prefs.bookmarks.some((b) => b.k === key);
    const next: QuranBookmark[] = has
      ? prefs.bookmarks.filter((b) => b.k !== key)
      : [...prefs.bookmarks, { k: key, p, at: new Date().toISOString() }];
    setPrefs({ bookmarks: next });
  }

  /** The top bar's bookmark keeps the page: it marks the page's first ayah, and lifts every mark on it. */
  function togglePageBookmark() {
    if (!shown) return;
    if (onThisPage.length) {
      setPrefs({ bookmarks: prefs.bookmarks.filter((b) => b.p !== page) });
      return;
    }
    const first = ayahsOf(shown)[0];
    if (first) toggleBookmark(first.k, page);
  }

  // ---- the khatm ----
  const today = todayISO();
  const dayLogs = useStore((s) => s.dayLogs);
  const setDayLog = useStore((s) => s.setDayLog);
  const todayPages = dayLogs.find((d) => d.date === today)?.quran_pages ?? 0;
  const [readPages, setReadPages] = React.useState<number[]>(() => readToday(today));
  const readHere = readPages.includes(page);

  function toggleRead() {
    const pages = readHere ? readPages.filter((p) => p !== page) : [...readPages, page];
    setReadPages(pages);
    writeToday(today, pages);
    setDayLog(today, { quran_pages: Math.max(0, todayPages + (readHere ? -1 : 1)) });
  }

  // ---- swipe ----
  // Measured from touchstart to touchend and never preventDefault-ed, so a
  // vertical scroll is never held up waiting to see if it was a swipe.
  const touch = React.useRef<{ x: number; y: number; t: number } | null>(null);
  function onTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    // The screen's edges belong to the system (Safari's back gesture).
    if (e.touches.length !== 1 || t.clientX < 24 || t.clientX > window.innerWidth - 24) {
      touch.current = null;
      return;
    }
    touch.current = { x: t.clientX, y: t.clientY, t: Date.now() };
  }
  function onTouchEnd(e: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8 && Date.now() - start.t < 700) {
      // Right to left, like the printed mushaf: drag the page rightwards for the next one.
      turn(dx > 0 ? 1 : -1);
    }
  }

  const info = surah(shown?.s ?? surahAtPage(page));
  const fontPx = TEXT_SIZES[prefs.size];
  const selectedAyah = selected && shown ? ayahsOf(shown).find((a) => a.k === selected) ?? null : null;

  function openIndex(tab: IndexTab) {
    setIndexTab(tab);
    setIndexOpen(true);
  }

  return (
    <>
      <PageHeader
        title="Quran"
        subtitle={<PrayerStatus />}
        actions={
          <div className="flex items-center gap-1">
            <IconButton
              label={onThisPage.length ? "Remove this page's bookmark" : "Bookmark this page"}
              active={onThisPage.length > 0}
              onClick={togglePageBookmark}
              disabled={!shown}
              data-tour="quran.bookmark"
            >
              {onThisPage.length ? <BookmarkCheck /> : <Bookmark />}
            </IconButton>
            <AppearanceMenu
              size={prefs.size}
              paper={prefs.paper}
              tajweed={prefs.tajweed}
              onChange={setPrefs}
            />
          </div>
        }
      />

      <div
        ref={bodyRef}
        className={cn("flex min-h-0 flex-1 flex-col", styles.surface, styles[prefs.paper], mushafFont.variable)}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <PageBody className="max-w-[920px] pb-10 max-md:px-3">
          <nav aria-label="Where you are" className="mb-3 flex items-center gap-2" data-tour="quran.where">
            <button
              type="button"
              onClick={() => openIndex("juz")}
              className={cn(styles.chip, "h-8 flex-1 rounded-lg px-3 text-[13px] font-medium cursor-pointer tnum")}
            >
              Juz {shown?.juz ?? "…"}
            </button>
            <button
              type="button"
              onClick={() => openIndex("saved")}
              aria-label={`Page ${page} of ${PAGE_COUNT}. Open bookmarks`}
              className={cn(styles.chip, "h-8 min-w-14 rounded-lg px-3 text-[15px] cursor-pointer display-serif tnum")}
            >
              {page}
            </button>
            <button
              type="button"
              onClick={() => openIndex("surah")}
              className={cn(styles.chip, "h-8 min-w-0 flex-1 truncate rounded-lg px-3 text-[13px] font-medium cursor-pointer")}
            >
              {info.en}
            </button>
          </nav>

          {failed === page ? (
            <div className="py-16 text-center">
              <p className={cn("text-[13px]", styles.muted)}>This page could not be loaded. Check the connection and try again.</p>
              <Button size="sm" className="mt-3" onClick={() => { setFailed(null); setAttempt((a) => a + 1); }}>
                Try again
              </Button>
            </div>
          ) : shown ? (
            <div key={page} className="anim-fade" data-tour="quran.page">
              <MushafPageView
                page={shown}
                fontPx={fontPx}
                tajweed={prefs.tajweed}
                selected={selected}
                saved={savedKeys}
                onSelect={setSelected}
              />
            </div>
          ) : (
            <PageSkeleton />
          )}

          <footer className={cn("mt-6 flex items-center gap-2 border-t pt-4", styles.hairline)} dir="ltr">
            <button
              type="button"
              onClick={() => turn(1)}
              disabled={page >= PAGE_COUNT}
              className={cn(styles.chip, "flex h-10 items-center gap-1 rounded-lg pl-2 pr-3.5 text-[13px] font-medium cursor-pointer disabled:opacity-40")}
            >
              <ChevronLeft className="size-4" aria-hidden />
              Next page
            </button>
            <div className="flex flex-1 justify-center" data-tour="quran.read">
              <button
                type="button"
                onClick={toggleRead}
                aria-pressed={readHere}
                className={cn(
                  styles.chip, readHere && styles.chipOn,
                  "flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium cursor-pointer",
                )}
              >
                <Check className={cn("size-4", !readHere && "opacity-50")} aria-hidden />
                {readHere ? "Read" : "Mark read"}
                <span className={cn("text-[11.5px] font-normal tnum", styles.muted)}>· {todayPages} today</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => turn(-1)}
              disabled={page <= 1}
              className={cn(styles.chip, "flex h-10 items-center gap-1 rounded-lg pl-3.5 pr-2 text-[13px] font-medium cursor-pointer disabled:opacity-40")}
            >
              Previous
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </footer>
          <p className={cn("mt-3 text-center text-[11.5px]", styles.muted)}>
            <span className="touch:hidden">← and → turn the page</span>
            <span className="hidden touch:inline">Swipe sideways to turn the page</span>
          </p>
        </PageBody>
      </div>

      {selectedAyah && (
        <AyahBar
          ayahKey={selectedAyah.k}
          saved={savedKeys.has(selectedAyah.k)}
          onBookmark={() => toggleBookmark(selectedAyah.k, page)}
          onCopy={() => copyAyah(plainAyah(selectedAyah), selectedAyah.k)}
          onClose={() => setSelected(null)}
        />
      )}

      <IndexPanel
        open={indexOpen}
        onClose={() => setIndexOpen(false)}
        tab={indexTab}
        onTab={setIndexTab}
        page={page}
        juz={shown?.juz ?? 0}
        bookmarks={prefs.bookmarks}
        onGo={(p, key) => { setIndexOpen(false); goTo(p, key); }}
        onRemove={(key) => setPrefs({ bookmarks: prefs.bookmarks.filter((b) => b.k !== key) })}
      />

      <PageTour id="quran" steps={QURAN_TOUR} />
    </>
  );
}

function surahAtPage(page: number): number {
  // Before a page has loaded: the last surah that starts on or before it.
  let n = 1;
  for (let i = 1; i <= 114; i++) if (surah(i).pages[0] <= page) n = i;
  return n;
}

function copyAyah(text: string, key: string) {
  const s = surahOfKey(key);
  const toast = useStore.getState().toast;
  const full = `${text}\n— ${s.en} ${s.n}:${ayahNumber(key)}`;
  navigator.clipboard?.writeText(full).then(
    () => toast({ title: "Copied", description: `${s.en} ${s.n}:${ayahNumber(key)}`, tone: "success" }),
    () => toast({ title: "Couldn't copy", description: "Your browser didn't allow it.", tone: "danger" }),
  );
}

// ---------------------------------------------------------
// The selected ayah's actions
// ---------------------------------------------------------

function AyahBar({
  ayahKey, saved, onBookmark, onCopy, onClose,
}: {
  ayahKey: string;
  saved: boolean;
  onBookmark: () => void;
  onCopy: () => void;
  onClose: () => void;
}) {
  const s = surahOfKey(ayahKey);
  return (
    <div
      role="toolbar"
      aria-label={`${s.en}, ayah ${ayahNumber(ayahKey)}`}
      className={cn(
        "fixed inset-x-0 z-40 mx-auto flex w-max max-w-[calc(100vw-24px)] items-center gap-1 rounded-full py-1 pl-4 pr-1 shadow-pop anim-pop",
        // Solid, not the translucent material: over the green paper a see-through
        // bar turned grey and its label was hard to read.
        "surface bottom-[calc(var(--bottom-inset)+14px)]",
      )}
    >
      <span className="mr-1 truncate text-[12.5px] text-ink-2">
        {s.en} <span className="tnum text-ink">{s.n}:{ayahNumber(ayahKey)}</span>
      </span>
      <Button size="sm" variant={saved ? "primary" : "secondary"} onClick={onBookmark} aria-pressed={saved}>
        {saved ? <BookmarkCheck className="size-3.5" /> : <Bookmark className="size-3.5" />}
        {saved ? "Saved" : "Bookmark"}
      </Button>
      <IconButton label="Copy the ayah" onClick={onCopy}>
        <Copy />
      </IconButton>
      <IconButton label="Close" onClick={onClose}>
        <X />
      </IconButton>
    </div>
  );
}

// ---------------------------------------------------------
// Size, paper and tajweed
// ---------------------------------------------------------

function AppearanceMenu({
  size, paper, tajweed, onChange,
}: {
  size: number;
  paper: Paper;
  tajweed: boolean;
  onChange: (changes: { size?: number; paper?: Paper; tajweed?: boolean }) => void;
}) {
  return (
    <Popover
      align="end"
      className="w-[300px] p-3"
      trigger={
        <IconButton label="Text size, paper and tajweed" data-tour="quran.look">
          <Type />
        </IconButton>
      }
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-[12px] font-medium text-ink-2">Text size</p>
          <div className="flex items-center gap-2">
            <IconButton label="Smaller text" onClick={() => onChange({ size: size - 1 })} disabled={size <= 0}>
              <Minus />
            </IconButton>
            <div className="flex flex-1 items-center justify-center gap-1" aria-hidden>
              {TEXT_SIZES.map((_, i) => (
                <span key={i} className={cn("h-1.5 flex-1 rounded-full", i <= size ? "bg-accent" : "bg-active")} />
              ))}
            </div>
            <IconButton label="Bigger text" onClick={() => onChange({ size: size + 1 })} disabled={size >= TEXT_SIZES.length - 1}>
              <Plus />
            </IconButton>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[12px] font-medium text-ink-2">Paper</p>
          <Segmented size="sm" value={paper} onChange={(v) => onChange({ paper: v })} options={PAPERS} className="flex w-full [&>button]:flex-1" />
        </div>

        <Toggle
          checked={tajweed}
          onChange={(v) => onChange({ tajweed: v })}
          label="Tajweed colours"
          description="Off shows the text in one ink."
        />

        {tajweed && (
          // Drawn on the reader's own paper, so each swatch is the colour it
          // will be on the page.
          <ul className={cn("grid grid-cols-1 gap-1 rounded-lg p-2.5", styles.surface, styles[paper])}>
            {LEGEND.map((l) => (
              <li key={l.group} className="flex items-center gap-2 text-[12px]">
                <span className={styles.swatch} data-t={l.group} aria-hidden />
                <span className="flex-1">{l.label}</span>
                <span className={cn("text-[11px]", styles.muted)}>{l.hint}</span>
              </li>
            ))}
          </ul>
        )}

        <p className="text-[11px] leading-snug text-ink-4">
          Text: King Fahd Complex (KFGQPC) Hafs. Tajweed marking: Quran.com.
        </p>
      </div>
    </Popover>
  );
}

// ---------------------------------------------------------
// Bits
// ---------------------------------------------------------

/** The next prayer, the way Salah's header shows it. */
function PrayerStatus() {
  const profile = useStore((s) => s.profile);
  const nowTs = useNow(20_000);
  const today = toISO(new Date(nowTs));
  const d = new Date(nowTs);
  const nowMin = d.getHours() * 60 + d.getMinutes();
  const times = React.useMemo<TimesTriple | null>(() => {
    if (!profile) return null;
    const config = {
      latitude: profile.latitude,
      longitude: profile.longitude,
      method: profile.calc_method,
      madhab: profile.madhab,
    };
    return {
      prev: prayerTimesFor(addDays(today, -1), config),
      today: prayerTimesFor(today, config),
      next: prayerTimesFor(addDays(today, 1), config),
    };
  }, [profile, today]);
  if (!times) return null;
  return <HeaderStatus open={openWindow(times, nowMin)} next={nextPrayer(times, nowMin)} />;
}

function PageSkeleton() {
  return (
    <div className="space-y-5 pt-2" aria-label="Loading the page" role="status">
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className={cn("h-7", styles.skeleton, "bg-hover")} style={{ width: `${i % 4 === 3 ? 62 : 100}%`, marginInlineStart: "auto" }} />
      ))}
    </div>
  );
}

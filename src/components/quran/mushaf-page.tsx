"use client";

import * as React from "react";
import { Bookmark } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Ayah, MushafPage, Word } from "./data";
import { surah } from "./data";
import { pageFontFamily, usePageFonts } from "./font";
import { BASMALA } from "./surahs";
import styles from "./quran.module.css";

// =========================================================
// One Madinah page, flowed into ruled lines.
//
// The printed page has fifteen fixed lines; a phone cannot show them at a
// size anyone can read, so — like the phone mushafs people already use —
// the page's words flow into as many full-width lines as the size allows,
// and the page still ends where the printed page ends.
//
// Each word is drawn as its glyph in the page's own tajweed font, so the
// colours are the King Fahd Complex's, not ours. Until that font has
// arrived the same words show as plain Hafs text.
// =========================================================

export function MushafPageView({
  page, fontPx, tajweed, selected, saved, onSelect,
}: {
  page: MushafPage;
  fontPx: number;
  tajweed: boolean;
  selected: string | null;
  saved: ReadonlySet<string>;
  onSelect: (key: string | null) => void;
}) {
  // The basmala is Al-Fatiha's first ayah, so its glyphs live in page 1's font.
  const needsBasmala = page.b.some((b) => "h" in b && b.h !== 1 && b.h !== 9);
  const pageReady = usePageFonts([page.p]);
  const basmalaReady = usePageFonts(needsBasmala ? [1] : []);

  return (
    <div style={{ fontSize: fontPx }} lang="ar">
      {page.b.map((block, i) =>
        "h" in block ? (
          <SurahOpening key={`h${block.h}`} n={block.h} glyphs={basmalaReady} tajweed={tajweed} />
        ) : (
          <p
            key={`a${i}`}
            className={cn(styles.text, pageReady && styles.glyphs, !tajweed && styles.plain)}
            style={pageReady ? { fontFamily: `"${pageFontFamily(page.p)}", var(--font-mushaf)` } : undefined}
          >
            {block.a.map((a, j) => (
              <React.Fragment key={a.k}>
                {j > 0 && " "}
                <AyahView
                  ayah={a}
                  glyphs={pageReady}
                  selected={selected === a.k}
                  saved={saved.has(a.k)}
                  onSelect={onSelect}
                />
              </React.Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}

// A page re-renders when the selection moves; an ayah only when its own
// state does. A page is a few hundred words, and a tap should not redo them all.
const AyahView = React.memo(function AyahView({
  ayah, glyphs, selected, saved, onSelect,
}: {
  ayah: Ayah;
  glyphs: boolean;
  selected: boolean;
  saved: boolean;
  onSelect: (key: string | null) => void;
}) {
  const [s, n] = ayah.k.split(":");
  return (
    // Tapping anywhere in an ayah selects it — a fingertip finds a word far
    // more easily than the rosette at its end — and the keyboard gets there
    // with Tab and Enter. The label carries the name; the glyphs themselves
    // are presentation-form code points that mean nothing read aloud.
    <span
      role="button"
      tabIndex={0}
      data-k={ayah.k}
      aria-pressed={selected}
      aria-label={`${surah(Number(s)).en}, ayah ${n}${saved ? ", bookmarked" : ""}`}
      className={cn(styles.ayah, saved && styles.saved)}
      onClick={() => onSelect(selected ? null : ayah.k)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(selected ? null : ayah.k);
        }
      }}
    >
      {ayah.w.map((w, i) => (
        <React.Fragment key={i}>
          {i > 0 && " "}
          {shown(w, glyphs)}
        </React.Fragment>
      ))}
      {/* The rosette stays on the line with its last word. */}
      {" "}
      {saved && <Bookmark className={styles.savedMark} aria-hidden fill="currentColor" />}
      <span className={styles.end}>{shown(ayah.e, glyphs)}</span>
    </span>
  );
});

function shown(word: Word, glyphs: boolean): string {
  return glyphs ? word[0] : word[1];
}

function SurahOpening({ n, glyphs, tajweed }: { n: number; glyphs: boolean; tajweed: boolean }) {
  const info = surah(n);
  return (
    <>
      <div className={styles.head}>
        <span className={styles.headName}>سورة {info.ar}</span>
        <span className={styles.headMeta}>
          {n}. {info.en} · {info.meaning} · <span className="tnum">{info.ayahs}</span> ayahs ·{" "}
          {info.place === "makkah" ? "Makkah" : "Madinah"}
        </span>
      </div>
      {/* Al-Fatiha's basmala is its first ayah, and At-Tawbah has none. */}
      {n !== 1 && n !== 9 && (
        <div
          className={cn(styles.text, styles.basmala, glyphs && styles.glyphs, !tajweed && styles.plain)}
          style={glyphs ? { fontFamily: `"${pageFontFamily(1)}", var(--font-mushaf)` } : undefined}
          aria-label="Bismillah"
        >
          {BASMALA.map((w, i) => (
            <React.Fragment key={i}>
              {i > 0 && " "}
              {shown(w, glyphs)}
            </React.Fragment>
          ))}
        </div>
      )}
    </>
  );
}

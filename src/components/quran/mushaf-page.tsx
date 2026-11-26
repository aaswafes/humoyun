"use client";

import * as React from "react";
import { Bookmark } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Ayah, MushafPage, Word } from "./data";
import { surah } from "./data";
import { BASMALA } from "./surahs";
import { groupOf } from "./tajweed";
import styles from "./quran.module.css";

// =========================================================
// One Madinah page, flowed into ruled lines.
//
// The printed page has fifteen fixed lines; a phone cannot show them at a
// size anyone can read, so — like the phone mushafs people already use —
// the page's words flow into as many full-width lines as the size allows,
// and the page still ends where the printed page ends. Turning a page here
// is turning a page in the mushaf.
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
  return (
    <div style={{ fontSize: fontPx }} lang="ar">
      {page.b.map((block, i) =>
        "h" in block ? (
          <SurahOpening key={`h${block.h}`} n={block.h} tajweed={tajweed} />
        ) : (
          <p key={`a${i}`} className={cn(styles.text, !tajweed && styles.plain)}>
            {block.a.map((a, j) => (
              <React.Fragment key={a.k}>
                {j > 0 && " "}
                <AyahView
                  ayah={a}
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
// state does. A page is a few hundred spans, and a tap should not redo them all.
const AyahView = React.memo(function AyahView({
  ayah, selected, saved, onSelect,
}: {
  ayah: Ayah;
  selected: boolean;
  saved: boolean;
  onSelect: (key: string | null) => void;
}) {
  const [s, n] = ayah.k.split(":");
  return (
    // Tapping anywhere in an ayah selects it — a fingertip finds a word far
    // more easily than the rosette at its end — and the keyboard gets there
    // with Tab and Enter.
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
          <WordView word={w} />
        </React.Fragment>
      ))}
      {/* The rosette stays on the line with its last word. */}
      {" "}
      {saved && <Bookmark className={styles.savedMark} aria-hidden fill="currentColor" />}
      <span className={styles.end}>{ayah.e}</span>
    </span>
  );
});

function WordView({ word }: { word: Word }) {
  if (typeof word === "string") return <>{word}</>;
  // No whitespace between the runs: they are one word, and the letters on
  // either side of a colour change still have to join.
  return (
    <>
      {word.map((seg, i) =>
        typeof seg === "string" ? (
          <React.Fragment key={i}>{seg}</React.Fragment>
        ) : (
          <span key={i} data-t={groupOf(seg[1])}>{seg[0]}</span>
        ),
      )}
    </>
  );
}

function SurahOpening({ n, tajweed }: { n: number; tajweed: boolean }) {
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
        <div className={cn(styles.text, styles.basmala, !tajweed && styles.plain)} aria-label="Bismillah">
          {BASMALA.map((w, i) => (
            <React.Fragment key={i}>
              {i > 0 && " "}
              <WordView word={w} />
            </React.Fragment>
          ))}
        </div>
      )}
    </>
  );
}

"use client";

import * as React from "react";
import { Keyboard } from "lucide-react";
import { Kbd } from "@/components/ui/primitives";
import { useModKey } from "@/components/shell/brand";
import { CARD, FoldHeader, FoldRegion, useFold } from "./ui";

interface Shortcut {
  label: string;
  keys: string[];
  alt?: string[];
}

const GLOBAL: Shortcut[] = [
  { label: "Command palette", keys: ["⌘", "K"], alt: ["⌘", "/"] },
  { label: "Quick add", keys: ["N"], alt: ["C"] },
  { label: "Undo the last change", keys: ["⌘", "Z"] },
  { label: "Redo it", keys: ["⌘", "⇧", "Z"], alt: ["⌘", "Y"] },
  { label: "Show or hide the sidebar", keys: ["⌘", "\\"] },
  { label: "Jump to today", keys: ["T"] },
  { label: "Previous day", keys: ["⇧", "←"] },
  { label: "Next day", keys: ["⇧", "→"] },
  { label: "Close any panel", keys: ["Esc"] },
];

const GO_TO: Shortcut[] = [
  { label: "Today", keys: ["T"] },
  { label: "Calendar", keys: ["C"] },
  { label: "Inbox", keys: ["I"] },
  { label: "Projects", keys: ["P"] },
  { label: "Umr", keys: ["U"] },
  { label: "Consumption", keys: ["B"] },
  { label: "Habits", keys: ["H"] },
  { label: "Salah", keys: ["S"] },
  { label: "Goals", keys: ["G"] },
  { label: "Weekly review", keys: ["R"] },
  { label: "Stats", keys: ["A"] },
];

const TOTAL = GLOBAL.length + GO_TO.length;

/**
 * The tables are written with ⌘ and ⇧; they are shown as the user's own keys,
 * "⌘" or "Ctrl" as the sidebar prints it, and Shift as a word, because the
 * interface face has no ⇧ glyph.
 */
function keyLabel(k: string, mod: string) {
  if (k === "⌘") return mod;
  if (k === "⇧") return "Shift";
  return k;
}

function ShortcutRow({ item, mod }: { item: Shortcut; mod: string }) {
  return (
    <li className="flex h-10 items-center gap-3 border-b border-line-soft last:border-b-0">
      <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{item.label}</span>
      <span className="flex shrink-0 items-center gap-1">
        {item.keys.map((k, i) => <Kbd key={`${k}-${i}`}>{keyLabel(k, mod)}</Kbd>)}
        {item.alt && (
          <>
            <span className="px-0.5 text-[12px] text-ink-3">or</span>
            {item.alt.map((k, i) => <Kbd key={`alt-${k}-${i}`}>{keyLabel(k, mod)}</Kbd>)}
          </>
        )}
      </span>
    </li>
  );
}

/** The whole reference, resting as one card header. Nothing here is a setting — it is a reminder. */
export function ShortcutsCard() {
  const [open, setOpen] = useFold("humoyun.settings.shortcutsOpen", false);
  const mod = useModKey();

  return (
    <section aria-labelledby="shortcuts-heading" className={`${CARD} mt-10`} data-tour="settings.shortcuts">
      <FoldHeader
        id="shortcuts-heading"
        icon={Keyboard}
        title="Keyboard shortcuts"
        summary={`${TOTAL} of them · ${mod} K opens the palette`}
        open={open}
        onToggle={() => setOpen(!open)}
      />

      <FoldRegion open={open}>
        <div className="grid gap-x-10 gap-y-5 px-5 pb-4 pt-1 max-md:px-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div>
            <p className="flex h-9 items-center border-b border-line text-[12px] text-ink-3">Anywhere</p>
            <ul>
              {GLOBAL.map((s) => <ShortcutRow key={s.label} item={s} mod={mod} />)}
            </ul>
          </div>

          <div>
            <p className="flex h-9 items-center border-b border-line text-[12px] text-ink-3">
              Go to: press G, then
            </p>
            <ul>
              {GO_TO.map((s) => <ShortcutRow key={s.label} item={s} mod={mod} />)}
            </ul>
          </div>

          <p className="text-[13px] leading-relaxed text-ink-3 md:col-span-2">
            Shortcuts pause while you are typing in a field.
          </p>
        </div>
      </FoldRegion>
    </section>
  );
}

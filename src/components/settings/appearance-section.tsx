"use client";

import * as React from "react";
import { Check, Monitor, MoonStar, SunMedium } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatTime } from "@/lib/date";
import { isHex } from "@/lib/color";
import { ACCENTS, type Accent, type Tint } from "@/lib/types";
import { Button, Checkbox, Segmented } from "@/components/ui/primitives";
import { SwatchCheck } from "@/components/ui/form";
import { Group, Pane, Row } from "./ui";
import {
  CustomAccentRow, MotionRow, PaletteRow, ResetCard, ShapeGroup, TILE, TILE_OFF, TILE_ON,
  TintsGroup, TypeGroup,
} from "./appearance-extras";

type Theme = "light" | "dark" | "system";

const ACCENT_TINT: Record<Accent, Tint> = {
  blue: "blue",
  violet: "violet",
  emerald: "emerald",
  amber: "amber",
  rose: "pink",
  graphite: "slate",
};

const ACCENT_LABEL: Record<Accent, string> = {
  // The "blue" preset is design B's Samarkand blue, so it is called that.
  blue: "Samarkand blue",
  violet: "Violet",
  emerald: "Emerald",
  amber: "Amber",
  rose: "Rose",
  graphite: "Graphite",
};

interface RovingProps {
  ref: (el: HTMLButtonElement | null) => void;
  tabIndex: number;
  onKeyDown: (e: React.KeyboardEvent) => void;
}

/**
 * Arrow-key movement inside a radio group, with a roving tab stop — one Tab
 * lands in the group, arrows choose. Returns the props each option needs.
 */
function useRovingRadio<T extends string>(
  values: readonly T[], value: T, onChange: (v: T) => void,
): (i: number) => RovingProps {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, values.indexOf(value));

  function onKeyDown(e: React.KeyboardEvent, i: number) {
    const last = values.length - 1;
    let next = i;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = i === last ? 0 : i + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = i === 0 ? last : i - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else return;
    e.preventDefault();
    onChange(values[next]);
    refs.current[next]?.focus();
  }

  return (i: number) => ({
    ref: (el: HTMLButtonElement | null) => { refs.current[i] = el; },
    tabIndex: i === index ? 0 : -1,
    onKeyDown: (e: React.KeyboardEvent) => onKeyDown(e, i),
  });
}

/**
 * A miniature of the app in one theme, painted so it stays true under *both*
 * themes: the light half leans on --canvas/--ink and the dark half swaps them,
 * because those two tokens invert against each other by definition.
 */
function Chrome({ variant }: { variant: "light" | "dark" }) {
  const light = variant === "light";
  const base = light ? "bg-canvas dark:bg-ink" : "bg-ink dark:bg-canvas";
  const rail = light ? "bg-ink/[6%] dark:bg-canvas/[8%]" : "bg-canvas/[7%] dark:bg-ink/[6%]";
  const strong = light ? "bg-ink/[30%] dark:bg-canvas/[35%]" : "bg-canvas/[35%] dark:bg-ink/[30%]";
  const faint = light ? "bg-ink/[13%] dark:bg-canvas/[16%]" : "bg-canvas/[16%] dark:bg-ink/[13%]";
  const edge = light ? "border-ink/[10%] dark:border-canvas/[12%]" : "border-canvas/[12%] dark:border-ink/[10%]";

  return (
    <div className={cn("absolute inset-0", base)}>
      <div className={cn("absolute inset-y-0 left-0 w-[32px] border-r", rail, edge)}>
        <div className={cn("absolute left-2 top-2.5 size-2 rounded-[3px]", strong)} />
        <div className={cn("absolute left-2 top-[26px] h-1 w-[15px] rounded-full", faint)} />
        <div className={cn("absolute left-2 top-[34px] h-1 w-[11px] rounded-full", faint)} />
        <div className={cn("absolute left-2 top-[42px] h-1 w-[17px] rounded-full", faint)} />
      </div>

      <div className={cn("absolute left-[42px] top-[11px] h-[7px] w-[46%] rounded-full", strong)} />
      <div className={cn("absolute left-[42px] top-[28px] h-1 w-[62%] rounded-full", faint)} />
      <div className={cn("absolute left-[42px] top-[36px] h-1 w-[48%] rounded-full", faint)} />
      <div
        className={cn(
          "absolute bottom-2.5 left-[42px] right-3 h-[18px] rounded-[5px] border",
          rail, edge,
        )}
      >
        <div className={cn("absolute left-1.5 top-1.5 size-[7px] rounded-[2px]", strong)} />
        <div className={cn("absolute left-[18px] top-[7px] h-1 w-[54%] rounded-full", faint)} />
      </div>
    </div>
  );
}

function ThemeCard({
  theme, label, icon: Icon, active, onSelect, roving,
}: {
  theme: Theme;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: boolean;
  onSelect: () => void;
  roving: RovingProps;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onSelect}
      {...roving}
      className={cn(TILE, "group min-w-0 flex-1 flex-col items-stretch gap-2 p-1.5 text-left", active ? TILE_ON : TILE_OFF)}
    >
      <div className="relative h-[76px] w-full overflow-hidden rounded-sm">
        {theme === "dark" ? (
          <Chrome variant="dark" />
        ) : theme === "light" ? (
          <Chrome variant="light" />
        ) : (
          <>
            <Chrome variant="light" />
            <div className="absolute inset-0" style={{ clipPath: "polygon(100% 0, 100% 100%, 0 100%)" }}>
              <Chrome variant="dark" />
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 px-1 pb-0.5">
        <Icon className={cn("size-3.5 shrink-0", active ? "text-ink" : "text-ink-3")} />
        <span className={cn("flex-1 truncate text-[14px]", active ? "font-medium text-ink" : "text-ink-2")}>
          {label}
        </span>
        {/* On a phone the tile is too narrow for the word and a tick; the
            ink ring and the weight still say which one it is. */}
        {active && <Check className="size-3.5 shrink-0 text-ink max-md:hidden" aria-hidden />}
      </div>
    </button>
  );
}

/**
 * The accent, shown doing its one job: marking what is happening now. The
 * row is the current task as Today draws it, its time and a 2px progress
 * line in the accent, beside the ink primary button, so the choice is judged
 * where it will actually appear. Everything in here is a live primitive.
 */
function AccentPreview() {
  const [done, setDone] = React.useState(false);

  return (
    <div className="relative flex min-h-14 max-w-[480px] items-center gap-3 border-y border-line-soft py-2">
      <Checkbox checked={done} onChange={setDone} label="Preview task" size="sm" />
      <span className="w-[44px] shrink-0 font-mono text-[14px] text-accent tnum">17:05</span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-[14px] font-medium", done ? "text-ink-3" : "text-ink")}>
          Deep work — hardest thing first
        </span>
        <span className="block text-[13px] text-ink-3 tnum">49 min left</span>
      </span>
      <Button variant="primary" size="xs" onClick={() => setDone(!done)}>
        {done ? "Undo" : "Done"}
      </Button>
      <span className="absolute bottom-0 left-0 h-0.5 w-[38%] bg-accent" aria-hidden />
    </div>
  );
}

export function AppearanceSection() {
  const profile = useStore((s) => s.profile);
  const hour12 = useStore((s) => s.hour12);
  const setTheme = useStore((s) => s.setTheme);
  const setAccent = useStore((s) => s.setAccent);
  const updateProfile = useStore((s) => s.updateProfile);
  const readAppearance = useStore((s) => s.appearance);

  const theme = (profile?.theme ?? "system") as Theme;
  const accent = (profile?.accent ?? "blue") as Accent;

  const themes: Theme[] = ["light", "dark", "system"];
  const themeRoving = useRovingRadio(themes, theme, setTheme);
  const accentRoving = useRovingRadio(ACCENTS, accent, setAccent);

  function setClock(next: boolean) {
    // `hour12` is lifted out of prefs at hydrate, so it needs updating alongside.
    useStore.setState({ hour12: next });
    updateProfile({ prefs: { ...(profile?.prefs ?? {}), hour12: next } });
  }

  // A custom colour lives in prefs only (the column holds preset names), so
  // it is read through the appearance model; then no preset is the chosen one.
  // `profile` is in the deps so this follows each save.
  const custom = React.useMemo(() => isHex(readAppearance().accent), [readAppearance, profile]);

  return (
    <Pane
      title="Appearance"
      description="How the app looks and how it writes the time. Changes apply the moment you pick them."
    >
      <Group title="Theme and colour">
        <Row label="Theme" hint="System follows your device between light and dark on its own." stacked>
          <div role="radiogroup" aria-label="Theme" className="flex gap-2.5 max-md:gap-2">
            <ThemeCard theme="light" label="Light" icon={SunMedium} active={theme === "light"} onSelect={() => setTheme("light")} roving={themeRoving(0)} />
            <ThemeCard theme="dark" label="Dark" icon={MoonStar} active={theme === "dark"} onSelect={() => setTheme("dark")} roving={themeRoving(1)} />
            <ThemeCard theme="system" label="System" icon={Monitor} active={theme === "system"} onSelect={() => setTheme("system")} roving={themeRoving(2)} />
          </div>
        </Row>

        <PaletteRow />

        <Row
          label="Accent"
          hint={`One colour, for now and next: the current task, the next prayer, today, and focus. ${
            custom ? "A custom colour is in use." : `Currently ${ACCENT_LABEL[accent]}.`
          }`}
          stacked
        >
          <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap gap-2.5">
            {ACCENTS.map((a, i) => {
              const active = accent === a && !custom;
              return (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={ACCENT_LABEL[a]}
                  title={ACCENT_LABEL[a]}
                  onClick={() => setAccent(a)}
                  {...accentRoving(i)}
                  className={cn(
                    `tint-${ACCENT_TINT[a]}`,
                    "relative grid size-7 cursor-pointer place-items-center rounded-md touch:size-9 touch-hit",
                    "transition-transform duration-150 ease-[var(--ease-out-apple)] active:translate-y-px",
                    active && "ring-2 ring-ink ring-offset-2 ring-offset-[var(--raised)]",
                  )}
                  // The chosen preset shows the live accent, so Samarkand
                  // blue is its real self rather than the nearest tint.
                  style={{ background: active ? "var(--accent)" : "var(--tint)" }}
                >
                  {/* A bare white tick washes out on Amber and Slate; SwatchCheck
                      carries its own scrim so it reads on every tint. */}
                  {active && <SwatchCheck />}
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <AccentPreview />
          </div>
        </Row>

        <CustomAccentRow />
      </Group>

      <TypeGroup />

      <Group title="Time and motion">
        <Row
          label="Clock"
          hint={
            <>
              Every time in the app follows this — currently{" "}
              <span className="font-mono text-ink-2">{formatTime(14 * 60 + 5, hour12)}</span> and{" "}
              <span className="font-mono text-ink-2">{formatTime(8 * 60, hour12)}</span>.
            </>
          }
        >
          <Segmented
            value={hour12 ? "12" : "24"}
            onChange={(v) => setClock(v === "12")}
            options={[
              { value: "12", label: "12-hour" },
              { value: "24", label: "24-hour" },
            ]}
          />
        </Row>

        <MotionRow />
      </Group>

      <ShapeGroup />
      <TintsGroup />
      <ResetCard />
    </Pane>
  );
}

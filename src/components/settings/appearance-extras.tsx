"use client";

import * as React from "react";
import { Check, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { useT } from "@/lib/i18n";
import { accentReadable, isHex } from "@/lib/color";
import {
  DEFAULT_APPEARANCE, DISPLAY_FONTS, MONO_FONTS, PALETTE_LABELS, SANS_FONTS,
  TINT_SET_LABELS, resolveDark,
  type DisplayFont, type MonoFont, type MotionPref, type Palette,
  type SansFont, type TintSet,
} from "@/lib/customize";
import { TINTS, type Tint } from "@/lib/types";
import { Badge, Button, Segmented } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/overlays";
import { Select, type SelectOption } from "@/components/ui/form";
import { Card, CARD_PX } from "@/components/ui/card";
import { Block, FoldGroup, Group, Row, ToggleRow } from "./ui";
import { Slider } from "./slider";

// =========================================================
// Everything about the look that is not theme or accent.
//
// Every control writes through `setAppearance`, which paints the document
// immediately and saves in the background — so each one is its own preview.
// There is no Apply button because there is nothing to apply.
// =========================================================

function useAppearance() {
  const profile = useStore((s) => s.profile);
  const setAppearance = useStore((s) => s.setAppearance);
  const appearance = useStore((s) => s.appearance);
  // `profile` is in the deps so this recomputes when a setting is saved.
  const current = React.useMemo(() => appearance(), [appearance, profile]);
  return { a: current, set: setAppearance };
}

/** Three bars showing what a palette does to the ground, the cards and the ink. */
function PaletteSwatch({ palette, dark }: { palette: Palette; dark: boolean }) {
  return (
    <span
      data-palette={palette}
      className={cn("flex h-6 w-10 shrink-0 overflow-hidden rounded-sm border border-line", dark && "dark")}
    >
      <span className="flex-1 bg-canvas" />
      <span className="w-1/3 bg-raised" />
      <span className="w-1.5 bg-ink" />
    </span>
  );
}

/** A choice among a few tiles: chosen is an ink ring and a tick, never the accent. */
export const TILE =
  "flex cursor-pointer items-center gap-2 rounded-md border text-[14px] transition-colors duration-150 active:translate-y-px";
export const TILE_ON = "border-ink ring-1 ring-ink text-ink";
export const TILE_OFF = "border-line-strong text-ink-2 hover:bg-hover hover:text-ink";

// ---------------------------------------------------------
// Theme and colour: the rows that sit beside theme and accent
// ---------------------------------------------------------

export function PaletteRow() {
  const { a, set } = useAppearance();
  const { t } = useT();
  const dark = resolveDark(a.theme);
  const palettes = Object.keys(PALETTE_LABELS) as Palette[];

  return (
    <Row label={t("appearance.palette")} hint={t("appearance.paletteHint")} stacked>
      <div role="radiogroup" aria-label={t("appearance.palette")} className="flex flex-wrap gap-2">
        {palettes.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={a.palette === p}
            onClick={() => set({ palette: p })}
            className={cn(TILE, "h-9 px-2 touch:h-11", a.palette === p ? TILE_ON : TILE_OFF)}
          >
            <PaletteSwatch palette={p} dark={dark} />
            {PALETTE_LABELS[p]}
            {a.palette === p && <Check className="size-3.5" aria-hidden />}
          </button>
        ))}
      </div>
    </Row>
  );
}

export function CustomAccentRow() {
  const { a, set } = useAppearance();
  const { t } = useT();
  const dark = resolveDark(a.theme);
  const customAccent = isHex(a.accent);
  const readable = !customAccent || accentReadable(a.accent, dark);

  return (
    <Row
      label={t("appearance.accentCustom")}
      hint={
        !readable
          ? <span className="text-warn">{t("appearance.accentUnreadable")}</span>
          : customAccent
            ? <span className="font-mono">{a.accent.toUpperCase()}</span>
            : "Any colour in place of the presets. It still only marks now and next."
      }
    >
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={t("appearance.accentCustom")}
          // The picker opens on Samarkand blue, the preset it replaces.
          value={customAccent ? a.accent : "#1d5fbf"}
          onChange={(e) => set({ accent: e.target.value })}
          className="size-9 shrink-0 cursor-pointer rounded-md border border-line-strong bg-raised p-0.5 touch:size-11"
        />
        {customAccent && (
          <Button variant="ghost" size="sm" onClick={() => set({ accent: "blue" })}>
            {t("action.reset")}
          </Button>
        )}
      </div>
    </Row>
  );
}

// ---------------------------------------------------------
// Type
// ---------------------------------------------------------

/**
 * Each face's menu entry is set in that face, and the default says so, so
 * the menu is a specimen sheet rather than a list of names.
 */
function faceOptions<K extends string>(
  table: Record<K, { label: string; stack: string; italic?: boolean }>,
  fallback: K,
): SelectOption<K>[] {
  return (Object.keys(table) as K[]).map((k) => ({
    value: k,
    label: (
      <span style={{ fontFamily: table[k].stack, fontStyle: table[k].italic ? "italic" : undefined }}>
        {table[k].label}
      </span>
    ),
    description: k === fallback ? "Default" : undefined,
  }));
}

/** The specimen line under a font row's label, set in the chosen face. */
function Specimen({ children, style, className }: {
  children: React.ReactNode;
  style: React.CSSProperties;
  className?: string;
}) {
  return (
    <span className={cn("mt-1.5 block leading-tight text-ink-2", className)} style={style}>
      {children}
    </span>
  );
}

const FONT_SELECT = "w-[232px] max-md:w-[260px]";

export function TypeGroup() {
  const { a, set } = useAppearance();
  const { t } = useT();
  // With display numerals off the big figures fall back to the body face, so
  // the specimen shows what the app will actually draw.
  const display = DISPLAY_FONTS[a.serifNumerals ? a.display : "body"];

  return (
    <Group
      title={t("appearance.fonts")}
      description="Geist for the interface, and Geist Mono for clock times and the big numerals, unless you choose otherwise."
    >
      <Row
        label={t("appearance.fontBody")}
        hint={
          <Specimen className="text-[15px]" style={{ fontFamily: SANS_FONTS[a.sans].stack }}>
            Bugun — oʻqish, gʻayrat, 0123456789
          </Specimen>
        }
      >
        <div className={FONT_SELECT}>
          <Select<SansFont>
            value={a.sans}
            onChange={(sans) => set({ sans })}
            label={t("appearance.fontBody")}
            options={faceOptions(SANS_FONTS, DEFAULT_APPEARANCE.sans)}
            align="end"
          />
        </div>
      </Row>

      <Row
        label={t("appearance.fontDisplay")}
        hint={
          // Figures, not words: the display face is only ever used for the
          // timetable, stat headlines and day numbers, so that is what the
          // specimen shows, at a card stat's 22px.
          <Specimen
            className="text-[22px] text-ink tnum"
            style={{
              fontFamily: display.stack,
              fontStyle: display.italic ? "italic" : "normal",
              letterSpacing: display.tracking,
            }}
          >
            06:03&ensp;18:29
          </Specimen>
        }
      >
        <div className={FONT_SELECT}>
          <Select<DisplayFont>
            value={a.display}
            onChange={(next) => set({ display: next })}
            label={t("appearance.fontDisplay")}
            options={faceOptions(DISPLAY_FONTS, DEFAULT_APPEARANCE.display)}
            align="end"
          />
        </div>
      </Row>

      <Row
        label={t("appearance.fontMono")}
        hint={
          // Clock times are set in this face everywhere, so show one.
          <Specimen className="text-[14px] tnum" style={{ fontFamily: MONO_FONTS[a.mono].stack }}>
            Fajr 06:03 · 17:05–18:20
          </Specimen>
        }
      >
        <div className={FONT_SELECT}>
          <Select<MonoFont>
            value={a.mono}
            onChange={(mono) => set({ mono })}
            label={t("appearance.fontMono")}
            options={faceOptions(MONO_FONTS, DEFAULT_APPEARANCE.mono)}
            align="end"
          />
        </div>
      </Row>

      <ToggleRow
        checked={a.serifNumerals}
        onChange={(on) => set({ serifNumerals: on })}
        label={t("appearance.serifNumerals")}
        description={t("appearance.serifNumeralsHint")}
      />
    </Group>
  );
}

export function MotionRow() {
  const { a, set } = useAppearance();
  const { t } = useT();
  return (
    <Row label={t("appearance.motion")} hint={t("appearance.motionHint")}>
      <Segmented<MotionPref>
        value={a.motion}
        onChange={(motion) => set({ motion })}
        options={[
          { value: "full", label: t("appearance.motion.full") },
          { value: "calm", label: t("appearance.motion.calm") },
          { value: "none", label: t("appearance.motion.none") },
        ]}
      />
    </Row>
  );
}

// ---------------------------------------------------------
// Size and shape: fine-tuning, so it rests folded
// ---------------------------------------------------------

const SLIDER_BOX = "w-[300px] max-md:w-full";

/** "2", "1.25": the icon weight without trailing zeros. */
const strokeLabel = (v: number) => v.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");

export function ShapeGroup() {
  const { a, set } = useAppearance();
  const { t } = useT();

  return (
    <FoldGroup
      title="Size and shape"
      storageKey="humoyun.settings.shapeOpen"
      summary={`${Math.round(a.scale * 100)}% · ${Math.round(8 * a.radius)}px corners · icons ${strokeLabel(a.iconStroke)} · sidebar ${a.sidebarWidth}px`}
    >
      <Row label={t("appearance.scale")}>
        <Slider
          label={t("appearance.scale")}
          value={a.scale} min={0.85} max={1.3} step={0.05}
          onChange={(scale) => set({ scale })}
          minLabel={t("appearance.small")}
          maxLabel={t("appearance.large")}
          format={(v) => `${Math.round(v * 100)}%`}
          className={SLIDER_BOX}
        />
      </Row>

      <Row label={t("appearance.radius")}>
        <Slider
          label={t("appearance.radius")}
          value={a.radius} min={0} max={1.6} step={0.1}
          onChange={(radius) => set({ radius })}
          minLabel={t("appearance.sharp")}
          maxLabel={t("appearance.round")}
          // Read out as a card's corner (--r-lg, 8px at 1×), the radius
          // people actually see most.
          format={(v) => `${Math.round(8 * v)}px`}
          className={SLIDER_BOX}
        />
      </Row>

      <Row label={t("appearance.iconStroke")}>
        <Slider
          label={t("appearance.iconStroke")}
          value={a.iconStroke} min={1} max={2.5} step={0.25}
          onChange={(iconStroke) => set({ iconStroke })}
          minLabel={t("appearance.light")}
          maxLabel={t("appearance.heavy")}
          format={strokeLabel}
          className={SLIDER_BOX}
        />
      </Row>

      <Row label={t("appearance.sidebarWidth")}>
        <Slider
          label={t("appearance.sidebarWidth")}
          value={a.sidebarWidth} min={200} max={380} step={4}
          onChange={(sidebarWidth) => set({ sidebarWidth })}
          minLabel={t("appearance.narrow")}
          maxLabel={t("appearance.wide")}
          format={(v) => `${v}px`}
          className={SLIDER_BOX}
        />
      </Row>
    </FoldGroup>
  );
}

// ---------------------------------------------------------
// Entity colours: the set, and the ten names it gives you
// ---------------------------------------------------------

const TINT_LABEL: Record<Tint, string> = {
  slate: "Slate", red: "Red", orange: "Orange", amber: "Amber", emerald: "Emerald",
  teal: "Teal", blue: "Blue", violet: "Violet", pink: "Pink", brown: "Brown",
};

export function TintsGroup() {
  const { a, set } = useAppearance();
  const { t } = useT();

  return (
    <FoldGroup
      title={t("appearance.tints")}
      storageKey="humoyun.settings.tintsOpen"
      summary={`${TINT_SET_LABELS[a.tints]} set · ten tints for tasks, books, habits and tags`}
      description="They are tuned separately for light and dark, so a task keeps its identity when the theme flips."
    >
      <Row label="Set" hint={t("appearance.tintsHint")}>
        <Segmented<TintSet>
          value={a.tints}
          onChange={(tints) => set({ tints })}
          options={(Object.keys(TINT_SET_LABELS) as TintSet[]).map((k) => ({
            value: k, label: TINT_SET_LABELS[k],
          }))}
        />
      </Row>
      <Block>
        {/* The colour is the content here, so the chips carry their tint;
            they are still B's small soft chips. */}
        <div className="flex flex-wrap gap-1.5">
          {TINTS.map((tint) => (
            <Badge key={tint} tint={tint} dot>
              {TINT_LABEL[tint]}
            </Badge>
          ))}
        </div>
        <p className="mt-2.5 text-[13px] text-ink-3">
          Not editable — this is the reference, so you can name a colour when you pick one.
        </p>
      </Block>
    </FoldGroup>
  );
}

// ---------------------------------------------------------
// Reset
// ---------------------------------------------------------

export function ResetCard() {
  const { a, set } = useAppearance();
  const { t } = useT();
  const [open, setOpen] = React.useState(false);

  return (
    <Card className={CARD_PX}>
      <Row
        label={t("appearance.resetAll")}
        hint="Back to Geist, Geist Mono numerals, Samarkand blue and the standard sizes."
      >
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          <RotateCcw className="size-3.5" />
          {t("action.reset")}
        </Button>
      </Row>

      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        // Language is deliberately not reset — it is not a look, and someone
        // resetting their theme has not asked to read English again.
        onConfirm={() => set({ ...DEFAULT_APPEARANCE, lang: a.lang })}
        title={t("appearance.resetAll")}
        description={t("appearance.resetConfirm")}
        confirmLabel={t("action.reset")}
      />
    </Card>
  );
}

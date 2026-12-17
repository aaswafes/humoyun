"use client";

import * as React from "react";
import { ChevronDown, MoreHorizontal, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Tint } from "@/lib/types";
import { AutoTextarea, Button, IconButton } from "@/components/ui/primitives";
import { Popover, SheetMaximize, TintPicker } from "@/components/ui/overlays";
import { CARD_PX } from "@/components/ui/card";
import { Fold } from "@/components/ui/fold";

// =========================================================
// The entity sheets (a project, a goal, a habit, a book, a film, a video) as
// one family. Each holds something different; they are put together the same
// way, so a reader who knows one knows where everything is in the others.
//
// - One default width. A width the reader dragged is still kept per sheet.
// - A 52px bar: the thing's colour, its status, one fact about it; then what
//   can be done to it, its ⋯ menu, maximize and close, always in that order.
// - The intro: the name as an 18px field that wraps, its meta under it, and
//   whatever has to be in view on arrival.
// - Then sections: each a 44px fold row on a line-soft rule that runs edge to
//   edge, its content in the sheet's padding.
// - No footer. Deleting lives at the end of the ⋯ menu, behind a confirm.
//
// docs/design/B.md describes the same standard in words.
// =========================================================

/**
 * Every entity sheet opens this wide. It is set by the widest row they hold:
 * a task with a long title, its flag, estimate and date ("Onboarding copy for
 * an empty workspace") fits at 576 and is cut at 560, and a habit's four
 * stats need 560 for "since 20 Oct 2026". Past this only a title of fifty
 * characters still ends in an ellipsis, which a row is built to do.
 */
export const SHEET_WIDTH = 576;

/**
 * The sheet's top bar. The leading mark and the close glyph sit on the same
 * lines as the body's text, 16px in on a phone and 20px above it: the padding
 * is that inset less the 28px button's own margin round its glyph.
 */
export function SheetBar({
  children, actions, closeLabel, onClose,
}: {
  /** The thing's own marks, left to right: its colour, its status, one fact. */
  children?: React.ReactNode;
  /** What can be done to it: a kind's own buttons first, then its ⋯ menu. */
  actions?: React.ReactNode;
  closeLabel: string;
  onClose: () => void;
}) {
  return (
    <header className="flex h-[var(--topbar-h)] shrink-0 items-center gap-1 pl-1.5 pr-2.5 hairline-b md:pl-2.5 md:pr-3.5">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">{children}</div>
      {actions}
      <SheetMaximize size="md" />
      <IconButton label={closeLabel} onClick={onClose}>
        <X />
      </IconButton>
    </header>
  );
}

/** The thing's colour: B's 8px dot on a 28px button, the swatches behind it. */
export function SheetColour({
  color, label, onChange,
}: {
  color: Tint;
  label: string;
  onChange: (tint: Tint) => void;
}) {
  return (
    <Popover
      className="w-auto"
      trigger={
        <IconButton label={label} className={`tint-${color}`}>
          <span aria-hidden className="size-2 rounded-full" style={{ background: "var(--tint)" }} />
        </IconButton>
      }
    >
      {/* Every one of these things has a colour, so "none" is never offered. */}
      <TintPicker value={color} onChange={(tint) => { if (tint) onChange(tint); }} />
    </Popover>
  );
}

/**
 * The status, as a word that opens its menu. A word and not a coloured dot:
 * a state never rides on colour alone, and the chevron says it can change.
 */
export function SheetStatus({
  label, menuClassName = "w-[176px]", children,
}: {
  label: string;
  menuClassName?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  return (
    <Popover
      className={menuClassName}
      trigger={
        <Button size="xs" variant="subtle" aria-label={`Status: ${label}`}>
          {label}
          <ChevronDown aria-hidden className="size-3.5 text-ink-3" />
        </Button>
      }
    >
      {children}
    </Popover>
  );
}

/** One fact in the bar after the status: a habit's cadence, a film's kind. */
export function SheetMeta({ children }: { children: React.ReactNode }) {
  return <span className="min-w-0 truncate text-[13px] text-ink-3">{children}</span>;
}

/**
 * The ⋯ menu. Destructive items go last, after a separator, and each one asks
 * through a ConfirmDialog before it acts.
 */
export function SheetMenu({
  label, className = "w-[210px]", children,
}: {
  label: string;
  className?: string;
  children: (close: () => void) => React.ReactNode;
}) {
  return (
    <Popover
      align="end"
      className={className}
      trigger={<IconButton label={label}><MoreHorizontal /></IconButton>}
    >
      {children}
    </Popover>
  );
}

/**
 * Everything under the bar. overscroll-contain: a fling past the end stops at
 * the sheet instead of rubber-banding the page underneath. The room left at
 * the end lets the last section's content scroll clear of the screen's edge.
 */
export function SheetScroll({ children }: { children: React.ReactNode }) {
  return <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10">{children}</div>;
}

/**
 * The top of the body: what the thing is, and whatever has to be in view on
 * arrival. Its groups sit 20px apart, as the sections below do.
 */
export function SheetIntro({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("space-y-5 pb-5 pt-5", CARD_PX, className)}>{children}</div>;
}

/** The name, with a cover or an icon before it when the thing has one. */
export function SheetName({ lead, children }: { lead?: React.ReactNode; children: React.ReactNode }) {
  if (!lead) return <div>{children}</div>;
  return (
    <div className="flex gap-4">
      <div className="shrink-0">{lead}</div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * The name as an editable title (CONTRACT: 18px semibold, −0.01em). It wraps
 * rather than cutting a long name off, and Enter commits it: a name is one
 * line of thought, so a line break in it is never what was meant.
 */
export function SheetTitle({
  value, onChange, onCommit, label, placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  onCommit: () => void;
  label: string;
  placeholder: string;
}) {
  return (
    // On touch the 18px is set here as well as on the field: globals.css
    // sizes every text field max(16px, 1em) there, 1em of the parent, so iOS
    // never zooms, and without it the name shrank to 16px. Touch only: with a
    // mouse the field's own size applies, and an 18px parent would just
    // enlarge the line's strut by a pixel.
    <div className="touch:text-[18px]">
      <AutoTextarea
        value={value}
        onChange={onChange}
        onBlur={onCommit}
        onKeyDown={(e) => {
          // Not while an input method is composing: there Enter picks the word.
          if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.blur(); }
        }}
        aria-label={label}
        placeholder={placeholder}
        // On touch, padding the margin gives back: a one-line field that
        // answers to a 40px fingertip without moving a pixel.
        className="text-[18px] font-semibold leading-[1.3] tracking-[-0.01em] text-ink placeholder:text-ink-4 touch:-my-2 touch:py-2"
      />
    </div>
  );
}

/**
 * A state the thing is resting in (paused, archived): grey, never an alarm,
 * with the way back out of it.
 */
export function SheetNotice({
  icon: Icon, title, children, actions,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg bg-hover px-4 py-3">
      <div className="flex items-start gap-2">
        {Icon && <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3" />}
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium text-ink">{title}</p>
          {children && <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3 tnum">{children}</p>}
        </div>
      </div>
      {actions && <div className="mt-2.5 flex flex-wrap gap-1.5">{actions}</div>}
    </div>
  );
}

type FoldProps = React.ComponentProps<typeof Fold>;

/**
 * One section of a sheet: B's 44px fold row, a full-width row of the sheet on
 * a line-soft rule, saying on its one line what it holds. Its content sits in
 * the sheet's padding, 4px under the row and 20px clear of the next rule.
 * Every section folds; one that has to be in view on arrival is open by
 * default, never a bare heading.
 */
export function SheetSection({ className, bodyClassName, ...props }: Omit<FoldProps, "inset" | "strong">) {
  return (
    <Fold
      {...props}
      inset
      className={cn("border-t border-line-soft", className)}
      bodyClassName={cn("pb-5 pt-1", bodyClassName)}
    />
  );
}

/** A fold inside a section: 16px of room and a rule above it, never a second card. */
export function SheetSubsection({ className, bodyClassName, ...props }: Omit<FoldProps, "inset" | "strong">) {
  return (
    <Fold
      {...props}
      className={cn("mt-4 border-t border-line-soft", className)}
      bodyClassName={cn("pb-1 pt-1", bodyClassName)}
    />
  );
}

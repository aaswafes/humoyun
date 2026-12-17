"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { Card as KitCard, CardHeader, CARD_PX } from "@/components/ui/card";
import { FoldCard } from "@/components/ui/fold";
import { SectionLabel } from "@/components/ui/primitives";

// =========================================================
// The review page's chrome, in design B: white cards on the grey ground,
// rows split by soft rules, and a ledger wherever a list has columns.
//
// Guided mode names the part you are looking at in its own stepper, so a
// section rendered inside a step drops its section label rather than saying
// the same word twice. The cards keep their own titles either way.
// =========================================================

const HeadlessContext = React.createContext(false);

/** True when a group heading already sits above, so card titles step down to h3. */
const GroupedContext = React.createContext(false);

export function SectionChrome({
  headless, children,
}: {
  headless: boolean;
  children: React.ReactNode;
}) {
  return (
    <HeadlessContext.Provider value={headless}>
      {/* Guided mode puts the step's name in an h2 of its own. */}
      <GroupedContext.Provider value={headless}>{children}</GroupedContext.Provider>
    </HeadlessContext.Provider>
  );
}

/** True when an ancestor already titled this content. */
export function useHeadless() {
  return React.useContext(HeadlessContext);
}

/**
 * One part of the review. The cards inside carry their own titles, so the
 * section label only appears where a part holds more than one card, and never
 * in guided mode, where the stepper has already named it.
 */
export function Section({
  id, label, note, children, className,
}: {
  id?: string;
  /** Only for a part made of several cards. */
  label?: React.ReactNode;
  note?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const headless = useHeadless();
  const grouped = React.useContext(GroupedContext);
  const showLabel = !headless && !!label;

  return (
    <section id={id} className={cn("min-w-0 scroll-mt-20", className)}>
      {showLabel && (
        // The kit's label over a group of cards, kept apart from the 16px
        // titles of the cards under it.
        <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 px-1">
          <SectionLabel>
            <h2>{label}</h2>
          </SectionLabel>
          {note && <span className="text-[13px] text-ink-3">{note}</span>}
        </div>
      )}
      <GroupedContext.Provider value={grouped || showLabel}>{children}</GroupedContext.Provider>
    </section>
  );
}

/** A card title's level: h3 under a group heading, h2 where the card stands alone. */
export function useCardHeading(): "h2" | "h3" {
  return React.useContext(GroupedContext) ? "h3" : "h2";
}

/**
 * The kit's folding card at its place in the review: its title steps down to
 * h3 under a group heading, as every card's here does. Folds are remembered
 * under `humoyun.review.`, so pass the whole key.
 */
export function SectionFoldCard(props: Omit<React.ComponentProps<typeof FoldCard>, "as">) {
  const as = useCardHeading();
  return <FoldCard as={as} {...props} className={cn("scroll-mt-20", props.className)} />;
}

/**
 * A white card: the kit's card and header, with the title a step down under a
 * group heading. On the phone a long meta wraps under the title whole.
 */
export function Card({
  id, title, meta, action, children, footer, className,
}: {
  id?: string;
  title: React.ReactNode;
  meta?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  const heading = useCardHeading();
  return (
    <KitCard id={id} className={cn("scroll-mt-20", className)}>
      <CardHeader as={heading} title={title} meta={meta} end={action} className="pb-3" />
      {children}
      {footer}
    </KitCard>
  );
}

/** A row-shaped toggle for the last line of a card ("Show 5 more"). */
export function FooterToggle({
  open, onToggle, controls, children,
}: {
  open: boolean;
  onToggle: () => void;
  controls?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className={cn(
        "flex min-h-11 w-full items-center gap-2 border-t border-line-soft py-3 text-left text-[13px] text-ink-3 tnum",
        "rounded-b-[7px] cursor-pointer transition-colors duration-150 hover:bg-hover",
        CARD_PX,
      )}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRight
        aria-hidden
        className={cn(
          "size-3.5 shrink-0 transition-transform duration-200 ease-[var(--ease-out-apple)]",
          open && "rotate-90",
        )}
      />
    </button>
  );
}

/** A plain "Show N more" line at the foot of a long list. */
export function MoreRow({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-11 w-full items-center border-t border-line-soft py-3 text-left text-[13px] font-medium text-ink tnum",
        "cursor-pointer transition-colors duration-150 hover:bg-hover last:rounded-b-[7px]",
        CARD_PX,
      )}
    >
      {children}
    </button>
  );
}

/** An 8px dot in the entity's own colour — the only size a tint takes in B. */
export function TintDot({ className }: { className?: string }) {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full bg-[var(--tint)]", className)} />;
}

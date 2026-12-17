"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { Card as KitCard, CARD_PX } from "@/components/ui/card";
import { FoldCard } from "@/components/ui/fold";

// =========================================================
// The review page's chrome, in design B: white cards on the grey ground,
// rows split by soft rules, and a ledger wherever a list has columns.
//
// Guided mode names the part you are looking at in its own stepper, so a
// section rendered inside a step drops its group label rather than saying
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
 * group label only appears where a part holds more than one card, and never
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
        <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 px-1">
          <h2 className="text-[13px] font-medium text-ink-2">{label}</h2>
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

function Heading({ className, children }: { className?: string; children: React.ReactNode }) {
  return useCardHeading() === "h3"
    ? <h3 className={className}>{children}</h3>
    : <h2 className={className}>{children}</h2>;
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

const TITLE = "shrink-0 text-[16px] font-medium tracking-[-0.01em] text-ink";
const META = "min-w-0 text-[14px] text-ink-3 tnum";

/**
 * A white card: title, a meta line, and an end slot pushed right. On the
 * phone the meta wraps under the title instead of being cut off.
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
  // The kit's card, but this header keeps its own markup: the kit's meta is
  // cut to one line, and the review's metas ("First 4 days — measured
  // against…") are facts that must wrap whole on a phone.
  return (
    <KitCard id={id} className={cn("scroll-mt-20", className)}>
      <div className={cn("flex items-start gap-3 pb-3 pt-4", CARD_PX)}>
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <Heading className={TITLE}>{title}</Heading>
          {meta && <span className={META}>{meta}</span>}
        </div>
        {action && <div className="-my-1 flex shrink-0 items-center gap-1.5">{action}</div>}
      </div>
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

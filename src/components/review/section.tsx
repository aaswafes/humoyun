"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { useStoredString, writeStored } from "@/lib/use-stored";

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

/** Card padding: 16px on the phone, 20px from md up — B's card rhythm. */
export const PAD_X = "px-4 md:px-5";

/** For TaskRow: its hover and rules run edge to edge, its text lines up with the card title. */
export const ROW_PX = "[--row-px:16px] md:[--row-px:20px]";

/** Rows inside a card: soft rules between them, none after the last. */
export const ROWS = "divide-y divide-line-soft";

const CARD = "min-w-0 rounded-lg border border-line bg-raised";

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

/** A card title: h3 under a group heading, h2 where the card stands alone. */
function Heading({ className, children }: { className?: string; children: React.ReactNode }) {
  return React.useContext(GroupedContext)
    ? <h3 className={className}>{children}</h3>
    : <h2 className={className}>{children}</h2>;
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
  return (
    <section id={id} className={cn(CARD, "scroll-mt-20", className)}>
      <div className={cn("flex items-start gap-3 pb-3 pt-4", PAD_X)}>
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <Heading className={TITLE}>{title}</Heading>
          {meta && <span className={META}>{meta}</span>}
        </div>
        {action && <div className="-my-1 flex shrink-0 items-center gap-1.5">{action}</div>}
      </div>
      {children}
      {footer}
    </section>
  );
}

/** B's card footer: quiet words, with its counts in ink. */
export function CardFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("border-t border-line-soft py-3.5 text-[13px] leading-5 text-ink-3 tnum", PAD_X, className)}>
      {children}
    </div>
  );
}

/** The card header's end link: "Habits ›". */
export function EndLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "relative inline-flex h-7 items-center gap-0.5 rounded-md px-1.5 text-[14px] font-medium text-ink touch-hit",
        "cursor-pointer transition-colors duration-150 hover:bg-hover",
      )}
    >
      {children}
      <ChevronRight className="size-3.5 text-ink-3" />
    </Link>
  );
}

// =========================================================
// Folding
// =========================================================

const FOLD_PREFIX = "humoyun.review.";

/**
 * Fold state, remembered per surface as "1"/"0" (any other stored value reads
 * as closed, a missing one as the default). Read through useStoredString, so
 * the first paint always matches what the server sent.
 */
export function useFold(key: string, defaultOpen = false): [boolean, (next: boolean) => void] {
  const stored = useStoredString(FOLD_PREFIX + key);
  const open = stored != null ? stored === "1" : defaultOpen;

  const set = React.useCallback((next: boolean) => {
    writeStored(FOLD_PREFIX + key, next ? "1" : "0");
  }, [key]);

  return [open, set];
}

/**
 * A card that rests folded to its header: the title, a summary that says
 * what is inside, and a chevron. The whole header is the button, and the card
 * remembers whether it was left open. Never a dead end — the summary always
 * carries the count or the value the card would have shown.
 */
export function FoldCard({
  id, storageKey, title, summary, defaultOpen = false, children, className,
}: {
  id?: string;
  /** Namespaced under `humoyun.review.` in localStorage. */
  storageKey: string;
  title: React.ReactNode;
  summary?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useFold(storageKey, defaultOpen);
  const panelId = React.useId();

  return (
    <section id={id} className={cn(CARD, "scroll-mt-20", className)}>
      <Heading>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          className={cn(
            "flex w-full items-center gap-3 py-4 text-left cursor-pointer",
            "transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
            open ? "rounded-t-[7px] pb-3" : "rounded-[7px]",
            PAD_X,
          )}
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className={TITLE}>{title}</span>
            {summary && <span className={META}>{summary}</span>}
          </span>
          <ChevronRight
            aria-hidden
            className={cn(
              "size-4 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)]",
              open && "rotate-90",
            )}
          />
        </button>
      </Heading>

      <div id={panelId} hidden={!open}>
        {open && (
          // 200ms, and the global reduced-motion rule still wins with !important.
          <div style={{ animation: "hm-fade-in 200ms var(--ease-out-apple) both" }}>{children}</div>
        )}
      </div>
    </section>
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
        PAD_X,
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
        PAD_X,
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

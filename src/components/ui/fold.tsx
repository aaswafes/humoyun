"use client";

import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStoredString, writeStored } from "@/lib/use-stored";
import { Card, CARD_PX } from "./card";

// =========================================================
// Folds: a part of a page that rests as one line saying what is inside, and
// opens in place. Folding changes where a feature rests, never whether it is
// there, so a folded line always states the value of what it holds and is
// never a dead end.
//
// Two shapes, and only two:
// - Fold, B's fold row: 44px, a 14px chevron that leads and turns when open,
//   a 14px medium label and a 13px ink-3 summary. It sits among a card's
//   rows, or in a sheet, which is already the surface.
// - FoldCard, B's folding card: a card whose header is the toggle. The 16px
//   title, its meta on the baseline, and a chevron at the far right that
//   turns over when open. A trailing › belongs to end links ("Calendar ›"),
//   so a card's fold never uses one.
//
// Each remembers whether you left it open, so a page opens the way you left
// it, and every fold in the app reads and writes that memory through useFold.
// =========================================================

/** What a fold writes for open and for closed. */
export type FoldValues = readonly [open: string, closed: string];

/** Every fold writes "1"/"0"… */
const ONE_ZERO: FoldValues = ["1", "0"];
/** …except the Calendar's, which have always written "on"/"off". */
export const ON_OFF: FoldValues = ["on", "off"];

/**
 * Open or closed, remembered in localStorage under `key` (the whole key,
 * "humoyun.today.planOpen"). A stored value other than the two `values`
 * reads as `defaultOpen`; a null key is not remembered at all. It is read
 * through useStoredString, so the server render and the first client render
 * agree on the default, and two folds sharing a key never drift apart.
 */
export function useFold(key: string | null, defaultOpen = false, values: FoldValues = ONE_ZERO) {
  const [on, off] = values;
  const stored = useStoredString(key);
  const [local, setLocal] = React.useState(defaultOpen);
  const open = key == null ? local : stored === on ? true : stored === off ? false : defaultOpen;

  const setOpen = React.useCallback((next: boolean) => {
    if (key == null) setLocal(next);
    else writeStored(key, next ? on : off);
  }, [key, on, off]);

  const toggle = React.useCallback(() => setOpen(!open), [open, setOpen]);

  /** Anything that targets folded content unfolds it first — never a dead end. */
  const reveal = React.useCallback(() => {
    if (!open) setOpen(true);
  }, [open, setOpen]);

  return { open, setOpen, toggle, reveal };
}

/**
 * Who owns the open state: the caller (`open` and `onOpenChange`, from its
 * own useFold or a store of its own), or the fold itself, under `storageKey`.
 */
type FoldState = {
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  /** The whole localStorage key, when the fold keeps its own state. */
  storageKey?: string | null;
  defaultOpen?: boolean;
  values?: FoldValues;
};

function useFoldState({ open, onOpenChange, storageKey = null, defaultOpen = false, values }: FoldState) {
  // A caller that passes `open` owns the state, and the fold remembers nothing.
  const own = useFold(open === undefined ? storageKey : null, defaultOpen, values);
  return {
    open: open ?? own.open,
    setOpen: onOpenChange ?? own.setOpen,
  };
}

function shows(node: React.ReactNode) {
  return node != null && node !== false && node !== "";
}

/**
 * B's fold row. `inset` makes it a full-width row of a card or sheet: the
 * card's own side padding (16px on a phone, 20 above), so its hover runs edge
 * to edge and its label lines up with the card's title. Without it the row
 * sits in someone else's padding, its hover hanging 6px past the words.
 */
export function Fold({
  label, summary, end, inset = false, strong = false, heading: Heading,
  keepMounted = false, id, tour, className, bodyClassName, children, ...state
}: FoldState & {
  label: React.ReactNode;
  /** States what is inside, so a closed fold is worth opening. Shown open or closed; pass it only while closed to drop it once the content is in view. */
  summary?: React.ReactNode;
  /** Controls that belong to the row, beside the toggle and never inside it. */
  end?: React.ReactNode;
  inset?: boolean;
  /** A section of a sheet that earns a heading's weight: 15px, not 14. */
  strong?: boolean;
  /** Wraps the toggle in a heading, where the row titles a part of the page. */
  heading?: "h2" | "h3" | "h4";
  /** Keeps the content mounted while folded, so it keeps its state; see FoldBody. */
  keepMounted?: boolean;
  /** The panel's id, for something else that controls or targets it. */
  id?: string;
  /** `data-tour` anchor for a page tour, which can point at a closed fold. */
  tour?: string;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  const { open, setOpen } = useFoldState(state);
  const autoId = React.useId();
  const panelId = id ?? autoId;

  const toggle = (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={() => setOpen(!open)}
      className={cn(
        "group/fold flex min-h-11 w-full min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-2 text-left",
        "transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
        inset ? CARD_PX : "-mx-1.5 rounded-md px-1.5",
      )}
    >
      <ChevronRight
        aria-hidden
        className={cn(
          "size-3.5 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)] group-hover/fold:text-ink",
          open && "rotate-90",
        )}
      />
      {/* On a phone a summary that does not fit beside the label drops under
          it rather than losing its end: the last fact is often the one that
          matters ("over by 3h"), and it is the part an ellipsis cuts first. */}
      <span className="flex min-w-0 items-baseline gap-2 max-md:flex-wrap max-md:gap-y-0">
        <span className={cn("shrink-0 font-medium text-ink", strong ? "text-[15px]" : "text-[14px]")}>{label}</span>
        {shows(summary) && (
          <span className="min-w-0 truncate text-[13px] text-ink-3 tnum max-md:whitespace-normal">{summary}</span>
        )}
      </span>
    </button>
  );

  return (
    <section data-tour={tour} className={cn("min-w-0", className)}>
      <div className={cn("flex min-w-0 items-center gap-2", inset && shows(end) && "pr-4 md:pr-5")}>
        {Heading ? <Heading className="flex min-w-0 flex-1">{toggle}</Heading> : toggle}
        {shows(end) && <div className="flex shrink-0 items-center gap-1">{end}</div>}
      </div>
      <FoldBody id={panelId} open={open} keepMounted={keepMounted} className={cn(inset && CARD_PX, bodyClassName)}>
        {children}
      </FoldBody>
    </section>
  );
}

/**
 * B's folding card. While folded it is its header alone: the title, its meta
 * on the baseline (a count, a value) and, where a card needs a sentence to
 * say what it is for, a description under them. The whole header is the
 * button. `end` (an end link, a control) shows once the card is open; the
 * chevron then becomes a button of its own beside it, since buttons never nest.
 */
export function FoldCard({
  title, meta, description, end, as: Heading = "h2", tone, tour, titleId,
  keepMounted = false, bodyClassName, className, children,
  open: openProp, onOpenChange, storageKey, defaultOpen, values, ...rest
}: FoldState & {
  title: React.ReactNode;
  /** One short fact on the title's baseline, open or folded: "3 of 5", "4h 20m". */
  meta?: React.ReactNode;
  /** A sentence under the title row. */
  description?: React.ReactNode;
  end?: React.ReactNode;
  as?: "h2" | "h3";
  /** "danger" for a destructive zone: the title in danger, the border tinted. */
  tone?: "danger";
  /** `data-tour` anchor on the header, so a page tour can point at a folded card. */
  tour?: string;
  titleId?: string;
  keepMounted?: boolean;
  bodyClassName?: string;
  className?: string;
  children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "title" | "className" | "children">) {
  const { open, setOpen } = useFoldState({ open: openProp, onOpenChange, storageKey, defaultOpen, values });
  const panelId = React.useId();
  const withEnd = open && shows(end);

  return (
    <Card {...rest} className={cn(tone === "danger" && "border-danger/30", className)}>
      <div className="flex min-w-0 items-start">
        <Heading data-tour={tour} className="min-w-0 flex-1">
          <button
            type="button"
            data-fold-toggle
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen(!open)}
            className={cn(
              "group/fold flex w-full cursor-pointer items-start gap-3 py-4 text-left",
              CARD_PX,
              "transition-colors duration-150 ease-[var(--ease-out-apple)] hover:bg-hover",
              // The card's own corner, less its 1px border.
              open ? "rounded-t-[7px]" : "rounded-[7px]",
              withEnd && "rounded-tr-none",
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span
                  id={titleId}
                  className={cn(
                    "text-[16px] font-medium leading-6 tracking-[-0.01em]",
                    tone === "danger" ? "text-danger" : "text-ink",
                  )}
                >
                  {title}
                </span>
                {shows(meta) && (
                  // As the card header's meta: beside the title when it fits,
                  // under it when it does not, and on a phone it wraps rather
                  // than losing its last fact to an ellipsis.
                  <span className="min-w-0 max-w-full truncate text-[14px] text-ink-3 tnum max-md:whitespace-normal">
                    {meta}
                  </span>
                )}
              </span>
              {shows(description) && (
                <span className="mt-1 block max-w-[76ch] text-[14px] leading-5 text-ink-3">{description}</span>
              )}
            </span>
            {/* Centred on the 24px title line, so it stays with the title when the meta wraps. */}
            {!withEnd && <CardChevron open={open} className="mt-1" />}
          </button>
        </Heading>

        {withEnd && (
          <div className="flex h-14 shrink-0 items-center gap-1 pr-4 md:pr-5">
            {end}
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panelId}
              aria-label={typeof title === "string" ? `Fold ${title}` : "Fold"}
              onClick={() => setOpen(false)}
              className="group/fold relative grid size-7 cursor-pointer place-items-center rounded-md transition-colors duration-150 hover:bg-hover touch-hit"
            >
              <CardChevron open={open} />
            </button>
          </div>
        )}
      </div>

      <FoldBody id={panelId} open={open} keepMounted={keepMounted} className={bodyClassName}>
        {children}
      </FoldBody>
    </Card>
  );
}

/** The folding card's chevron: 16px ink-3, turning over when open. */
function CardChevron({ open, className }: { open: boolean; className?: string }) {
  return (
    <ChevronDown
      aria-hidden
      className={cn(
        "size-4 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)] group-hover/fold:text-ink",
        open && "rotate-180",
        className,
      )}
    />
  );
}

/** 200ms, opacity only: safe around a drag surface, and nothing it holds moves. */
const OPENING = { animation: "hm-fade-in 200ms var(--ease-out-apple) both" } as const;

/**
 * What a fold holds. By default it mounts when opened and fades in, which
 * costs nothing while folded. `keepMounted` keeps it mounted, so a form or a
 * scroll position inside survives a fold, and animates its height instead;
 * folded, it is `inert`, so Tab never walks into what cannot be seen.
 */
function FoldBody({
  id, open, keepMounted, className, children,
}: {
  id: string;
  open: boolean;
  keepMounted: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  if (!keepMounted) {
    return (
      <div id={id} hidden={!open}>
        {open && <div className={className} style={OPENING}>{children}</div>}
      </div>
    );
  }
  return <MountedBody id={id} open={open} className={className}>{children}</MountedBody>;
}

function MountedBody({
  id, open, className, children,
}: {
  id: string;
  open: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  // Once the close has run, the content is made invisible too. Clipped to
  // nothing it was already out of sight, but a touch screen's accessibility
  // and hit-testing treat a visible control as there. It stays laid out
  // rather than going display:none, so what sizes itself on mount (the day
  // log's growing note) still has a width to measure against.
  const [settled, setSettled] = React.useState(!open);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setSettled(false);
  }
  React.useEffect(() => {
    if (open) return;
    const t = window.setTimeout(() => setSettled(true), 220);
    return () => window.clearTimeout(t);
  }, [open]);

  return (
    <div
      id={id}
      inert={!open}
      className={cn(
        "grid transition-[grid-template-rows] duration-200 ease-[var(--ease-out-apple)] motion-reduce:transition-none",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
      )}
    >
      <div
        className={cn(
          "min-h-0 overflow-hidden transition-opacity duration-200 ease-[var(--ease-out-apple)] motion-reduce:transition-none",
          open ? "opacity-100" : "opacity-0",
          !open && settled && "invisible",
        )}
      >
        <div className={className}>{children}</div>
      </div>
    </div>
  );
}

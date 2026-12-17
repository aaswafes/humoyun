"use client";

import * as React from "react";
import { CalendarDays, Minus, Plus, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/date";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import { Popover } from "@/components/ui/overlays";
import { FIELD_FOCUS } from "@/components/ui/primitives";

// =========================================================
// The small controls the three shelves (Books, Films & Anime, YouTube) build
// their forms from; Books reaches them through components/books/fields.
//
// Field draws the kit's caption (components/ui/form) with one thing the kit's
// lacks: `plain`, for a caption over a swatch grid or a segmented switch,
// which a <label for> cannot name. Folds are the kit's (components/ui/fold).
// =========================================================

// ---------------------------------------------------------
// Field — caption above control, the shape every form row uses here
// ---------------------------------------------------------
export function Field({
  label, hint, children, className, htmlFor, plain,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** id of the control this labels — turns the caption into a real <label> */
  htmlFor?: string;
  /**
   * The child is not a single labelable control — a swatch grid, a segmented
   * switch. A <label for> pointing at those is a label pointing at nothing, so
   * the caption stays a span and the control carries its own accessible name.
   */
  plain?: boolean;
}) {
  // A div, not a <label> — several of these wrap buttons that open popovers,
  // and an implicit label would fire the trigger twice. Controls that can take
  // an id get a proper <label for>; the rest carry their own aria-label.
  // The kit's caption: 13px medium ink-2, sentence case.
  const caption = "text-[13px] font-medium text-ink-2";
  const generated = React.useId();

  const single = !plain && React.isValidElement(children) ? children : null;
  const controlId = plain ? undefined : htmlFor ?? (single ? generated : undefined);
  const control = single && !htmlFor
    ? React.cloneElement(single as React.ReactElement<{ id?: string }>, { id: generated })
    : children;

  return (
    <div className={cn("block", className)}>
      <div className="mb-1 flex items-baseline gap-2">
        {controlId
          ? <label htmlFor={controlId} className={cn(caption, "cursor-pointer")}>{label}</label>
          : <span className={caption}>{label}</span>}
        {hint && <span className="ml-auto text-[12px] text-ink-3">{hint}</span>}
      </div>
      {control}
    </div>
  );
}

// ---------------------------------------------------------
// NumberField — steppers either side, tabular figures in the middle
// ---------------------------------------------------------
export function NumberField({
  value, onChange, min = 0, max = 100000, step = 1, suffix, label, className, id,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  label: string;
  className?: string;
  id?: string;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  const [draft, setDraft] = React.useState(String(value));
  const [seen, setSeen] = React.useState(value);

  // The parent owns the number; steppers and outside edits have to show through.
  if (seen !== value) {
    setSeen(value);
    setDraft(String(value));
  }

  return (
    <div
      className={cn(
        // The kit's field: h-9, raised fill, line-strong border that turns
        // accent while any part of it has focus.
        "flex h-9 items-center rounded-md border border-line-strong bg-raised touch:h-10",
        "transition-[border-color] duration-150 hover:border-ink-4 focus-within:border-accent",
        // The focus ring moves from the bare input to the whole box, drawn
        // over the border like the kit's fields (FIELD_FOCUS).
        "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-[-1px]",
        "has-[input:focus-visible]:outline-solid has-[input:focus-visible]:outline-accent",
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(clamp(value - step))}
        disabled={value <= min}
        className="grid h-full w-8 shrink-0 cursor-pointer place-items-center rounded-l-[5px] text-ink-3 transition-colors hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-30 touch:w-10"
      >
        <Minus className="size-3.5" />
      </button>
      <input
        id={id}
        inputMode="numeric"
        aria-label={label}
        value={draft}
        onChange={(e) => {
          const next = e.target.value.replace(/[^0-9]/g, "");
          setDraft(next);
          if (next !== "") onChange(clamp(Number(next)));
        }}
        onBlur={() => setDraft(String(value))}
        // The box draws the focus ring for the whole control (above), so the
        // bare input inside it does not draw a second one.
        className="min-w-0 flex-1 bg-transparent text-center text-[14px] text-ink tnum focus-visible:outline-none!"
      />
      {suffix && <span className="pr-1 text-[13px] text-ink-3">{suffix}</span>}
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(clamp(value + step))}
        disabled={value >= max}
        className="grid h-full w-8 shrink-0 cursor-pointer place-items-center rounded-r-[5px] text-ink-3 transition-colors hover:bg-hover hover:text-ink disabled:pointer-events-none disabled:opacity-30 touch:w-10"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

// ---------------------------------------------------------
// DateField — button that opens the shared MiniCalendar
// ---------------------------------------------------------
export function DateField({
  value, onChange, weekStart = 1, label, className, id,
}: {
  value: string;
  onChange: (iso: string) => void;
  weekStart?: number;
  label: string;
  className?: string;
  id?: string;
}) {
  return (
    <Popover
      align="start"
      className="w-[252px] p-2"
      trigger={
        <button
          type="button"
          id={id}
          aria-label={label}
          className={cn(
            "flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-line-strong bg-raised px-3 text-[14px] text-ink touch:h-10",
            FIELD_FOCUS,
            className,
          )}
        >
          <CalendarDays className="size-3.5 shrink-0 text-ink-3" />
          <span className="truncate tnum">{formatDate(value, { year: false })}</span>
        </button>
      }
    >
      {(close) => (
        <MiniCalendar
          value={value}
          weekStart={weekStart}
          onChange={(iso) => { onChange(iso); close(); }}
        />
      )}
    </Popover>
  );
}

// ---------------------------------------------------------
// RatingStars
// ---------------------------------------------------------
export function RatingStars({
  value, onChange, size = 18, className,
}: {
  value: number | null;
  onChange?: (next: number | null) => void;
  size?: number;
  className?: string;
}) {
  const [hover, setHover] = React.useState<number | null>(null);
  const shown = hover ?? value ?? 0;

  const star = (n: number) => (
    <Star
      // Ink, not gold: a rating is a fact about the title, not a state that
      // needs attention, so it stays in the achromatic interface.
      className={cn(n <= shown ? "text-ink-2" : "text-ink-4")}
      style={{ width: size, height: size }}
      fill={n <= shown ? "currentColor" : "none"}
      strokeWidth={n <= shown ? 0 : 1.6}
    />
  );

  // Read-only ratings render as spans — they appear inside shelf cards, which
  // are themselves buttons, and a button may not nest another.
  if (!onChange) {
    return (
      <span
        className={cn("inline-flex items-center gap-0.5", className)}
        role="img"
        aria-label={`Rated ${value ?? 0} out of 5`}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className="grid place-items-center p-0.5">{star(n)}</span>
        ))}
      </span>
    );
  }

  return (
    <div className={cn("flex items-center gap-0.5", className)} onMouseLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`${n} star${n === 1 ? "" : "s"}`}
          aria-pressed={value === n}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(value === n ? null : n)}
          className="relative grid cursor-pointer place-items-center rounded-sm p-1 touch-hit [--touch-hit:-6px_0px] transition-transform duration-150 ease-[var(--ease-out-apple)] active:translate-y-px"
        >
          {star(n)}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------
// SuggestInput — a text field that remembers what you typed elsewhere.
// Genre, topic, series and creator all live or die on consistent spelling.
// ---------------------------------------------------------
export function SuggestInput({
  value, onChange, onCommit, suggestions, label, placeholder, id, className,
}: {
  value: string;
  onChange: (next: string) => void;
  onCommit: (next: string) => void;
  suggestions: string[];
  label: string;
  placeholder?: string;
  id?: string;
  className?: string;
}) {
  const listId = React.useId();
  return (
    <>
      <input
        id={id}
        list={suggestions.length ? listId : undefined}
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => onCommit(value)}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className={cn(
          "w-full h-9 px-3 rounded-md bg-raised border border-line-strong text-[14px] text-ink touch:h-10",
          "placeholder:text-ink-4",
          FIELD_FOCUS,
          className,
        )}
      />
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.map((s) => <option key={s} value={s} />)}
        </datalist>
      )}
    </>
  );
}

// ---------------------------------------------------------
// InlineFacet — the editable fact that sits under the title in the sheet.
// Burying these behind a disclosure was the exact complaint about books:
// an editable field the user cannot see reads as an uneditable one.
// ---------------------------------------------------------
export function InlineFacet({
  label, value, onChange, onCommit, suggestions, numeric, placeholder = "—",
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  onCommit: () => void;
  suggestions?: string[];
  numeric?: boolean;
  placeholder?: string;
}) {
  const listId = React.useId();
  const hasList = !!suggestions?.length;

  return (
    <label className="min-w-0">
      <span className="mb-0.5 block text-[12px] text-ink-3">
        {label}
      </span>
      <input
        aria-label={label}
        list={hasList ? listId : undefined}
        type={numeric ? "number" : "text"}
        min={numeric ? 1 : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onCommit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className={cn(
          "w-full rounded-sm bg-transparent px-1 -mx-1 py-0.5 text-[14px] text-ink",
          "transition-colors hover:bg-hover focus:bg-hover placeholder:text-ink-4",
          numeric && "tnum",
        )}
      />
      {hasList && (
        <datalist id={listId}>
          {suggestions?.map((s) => <option key={s} value={s} />)}
        </datalist>
      )}
    </label>
  );
}

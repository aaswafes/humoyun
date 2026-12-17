"use client";

import * as React from "react";
import { CalendarDays, Minus, Plus, Star } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/date";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import { Popover } from "@/components/ui/overlays";
import { FIELD_FOCUS } from "@/components/ui/primitives";

// =========================================================
// Field — label above control, the shape every form row uses here
// =========================================================
export function Field({
  label, hint, children, className, htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** id of the control this labels — turns the caption into a real <label>. */
  htmlFor?: string;
}) {
  // A div, not a <label> — several of these wrap buttons that open popovers,
  // and an implicit label would fire the trigger twice. Controls that can take
  // an id get a proper <label for> instead; the rest carry their own aria-label.
  // Sentence case, not the uppercase micro-label: these are form captions
  // sitting five to a panel, and shouting five times is what made the sheet
  // feel loud. 13px ink-3, the same caption the task inspector uses.
  const caption = "text-[13px] text-ink-3";
  const generated = React.useId();

  // One element child can be given the id, so the caption becomes a real label
  // even when the caller did not supply one. Anything else keeps its own
  // aria-label and the caption stays a plain span.
  const single = React.isValidElement(children) ? children : null;
  const controlId = htmlFor ?? (single ? generated : undefined);
  const control = single && !htmlFor
    ? React.cloneElement(single as React.ReactElement<{ id?: string }>, { id: generated })
    : children;

  return (
    <div className={cn("block", className)}>
      <div className="mb-1 flex items-baseline gap-2">
        {controlId
          ? <label htmlFor={controlId} className={cn(caption, "cursor-pointer")}>{label}</label>
          : <span className={caption}>{label}</span>}
        {hint && <span className="text-[12px] text-ink-3">{hint}</span>}
      </div>
      {control}
    </div>
  );
}

// The kit gained a Toggle after this file was written; keeping a second one
// meant two switch sizes in the same product. Re-exported so callers here and
// the import path both stay valid.
export { Toggle } from "@/components/ui/form";


// =========================================================
// NumberField — steppers either side, tabular figures in the middle
// =========================================================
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
        // Shaped like the kit's Input, so a stepper and a text field side by
        // side read as one form. The border turns accent while either the
        // number or a stepper has focus.
        "flex h-9 items-center rounded-md border border-line-strong bg-raised touch:h-10",
        "transition-[border-color] duration-150 hover:border-ink-4 focus-within:border-accent",
        className,
      )}
    >
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(clamp(value - step))}
        disabled={value <= min}
        className="grid h-full w-9 shrink-0 place-items-center rounded-l-md text-ink-3 hover:bg-hover hover:text-ink cursor-pointer transition-colors disabled:pointer-events-none disabled:opacity-30"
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
        className="min-w-0 flex-1 bg-transparent text-center text-[14px] text-ink outline-none tnum"
      />
      {suffix && <span className="pr-1 text-[13px] text-ink-3">{suffix}</span>}
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(clamp(value + step))}
        disabled={value >= max}
        className="grid h-full w-9 shrink-0 place-items-center rounded-r-md text-ink-3 hover:bg-hover hover:text-ink cursor-pointer transition-colors disabled:pointer-events-none disabled:opacity-30"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

// =========================================================
// DateField — button that opens the shared MiniCalendar
// =========================================================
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
            "flex h-9 w-full items-center gap-2 rounded-md border border-line-strong bg-raised px-3 text-[14px] text-ink touch:h-10",
            "cursor-pointer transition-colors duration-150 hover:border-ink-4",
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

// =========================================================
// RatingStars — ink, like everything else that is not now or next. A row of
// amber stars was the loudest thing on a finished shelf.
// =========================================================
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
      className={cn(n <= shown ? "text-ink" : "text-ink-4")}
      style={{ width: size, height: size }}
      fill={n <= shown ? "currentColor" : "none"}
      strokeWidth={n <= shown ? 0 : 1.6}
    />
  );

  // Read-only ratings render as spans — they appear inside the shelf card,
  // which is itself a button, and a button may not nest another.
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
          className="grid place-items-center rounded-sm p-0.5 cursor-pointer transition-transform duration-150 ease-[var(--ease-out-apple)] hover:scale-110 active:scale-95"
        >
          {star(n)}
        </button>
      ))}
    </div>
  );
}

// =========================================================
// SuggestInput — a text field that remembers what you already typed
// elsewhere. Used for series names, where consistency is the whole point.
// =========================================================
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

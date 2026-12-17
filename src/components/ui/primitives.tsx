"use client";

import * as React from "react";
import { Check, Loader2, Minus } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Tint } from "@/lib/types";

// =========================================================
// Button
// =========================================================
type ButtonVariant = "primary" | "secondary" | "ghost" | "subtle" | "danger";
type ButtonSize = "xs" | "sm" | "md" | "lg";

// `relative touch-hit`: on a touch screen the press area reaches 8px past the
// top and bottom and 4px past the sides, so a 28px button answers to a 44px
// fingertip without the toolbar it sits in growing at all.
// The press is a 1px drop rather than a shrink: a shrinking label blurs for a
// frame, a dropped one reads as a key going down.
const BUTTON_BASE =
  "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium " +
  "transition-[background-color,color,transform,opacity] duration-150 ease-[var(--ease-out-apple)] " +
  "cursor-pointer select-none active:translate-y-px disabled:pointer-events-none " +
  "touch-hit [--touch-hit:-8px_-4px]";

// The accent is kept for now and next, so the strongest button is ink, not blue.
// A disabled button reads as an empty control, not as a dimmed version of
// itself: at 40% opacity a dark-mode primary became a mid-grey slab with
// near-black text, neither clearly off nor readable. Keyed to data-disabled,
// not :disabled, so a button that is only busy (`loading`) keeps its fill
// and shows its spinner instead of greying out mid-press.
const DISABLED_FILLED = "data-disabled:bg-control data-disabled:text-ink-4";
const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: `bg-ink text-canvas hover:bg-ink/85 ${DISABLED_FILLED}`,
  secondary: `bg-control text-ink hover:bg-control-hover ${DISABLED_FILLED}`,
  ghost: "text-ink-2 hover:text-ink hover:bg-hover data-disabled:text-ink-4",
  subtle: "bg-hover text-ink hover:bg-active data-disabled:text-ink-4",
  danger: `bg-danger-soft text-danger hover:brightness-95 dark:hover:brightness-110 ${DISABLED_FILLED}`,
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: "h-7 px-2.5 text-[12px] gap-1",
  sm: "h-8 px-3 text-[13px]",
  md: "h-9 px-3.5 text-[14px]",
  lg: "h-10 px-4 text-[15px]",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "secondary", size = "md", loading, children, disabled, ...props }, ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      data-disabled={disabled ? "" : undefined}
      aria-busy={loading || undefined}
      className={cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)}
      {...props}
    >
      {loading && <Loader2 className="size-3.5 anim-spin" aria-hidden />}
      {children}
    </button>
  );
});

// =========================================================
// IconButton — square, ≥28px hit area, tooltip-friendly
// =========================================================
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: "sm" | "md" | "lg";
  active?: boolean;
  tone?: "default" | "danger";
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { className, label, size = "md", active, tone = "default", children, ...props }, ref,
) {
  return (
    <button
      ref={ref}
      aria-label={label}
      title={label}
      className={cn(
        "relative inline-flex items-center justify-center rounded-md cursor-pointer",
        "transition-[background-color,color,transform] duration-150 ease-[var(--ease-out-apple)]",
        "active:translate-y-px disabled:pointer-events-none disabled:opacity-40",
        // 24 and 28px are mouse sizes; a fingertip gets 44 without the glyph moving.
        "touch-hit",
        size === "sm" && "size-6 [&_svg]:size-3.5 [--touch-hit:-10px]",
        size === "md" && "size-7 [&_svg]:size-4",
        size === "lg" && "size-9 [&_svg]:size-[18px]",
        // On is grey like every other selection; blue is reserved for now and next.
        active ? "bg-active text-ink" : "text-ink-3 hover:text-ink hover:bg-hover",
        tone === "danger" && "hover:text-danger hover:bg-danger-soft",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

// =========================================================
// Checkbox — a square that fills with ink when done
// =========================================================
export interface CheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (next: boolean) => void;
  size?: "sm" | "md";
  tint?: Tint | null;
  label?: string;
  className?: string;
  disabled?: boolean;
}

export function Checkbox({
  checked, indeterminate, onChange, size = "md", tint, label, className, disabled,
}: CheckboxProps) {
  const [burst, setBurst] = React.useState(false);

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label ?? (checked ? "Mark as not done" : "Mark as done")}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!checked) { setBurst(true); setTimeout(() => setBurst(false), 280); }
        onChange(!checked);
      }}
      // `tint` is still accepted so no caller breaks, but it no longer colours
      // the box: done is ink in every list, whatever the task's colour. The
      // colour lives in the row's own dot or chip.
      data-tint={tint ?? undefined}
      className={cn(
        "relative shrink-0 grid place-items-center rounded-sm border-[1.5px] cursor-pointer",
        "transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out-apple)]",
        "active:scale-90 disabled:opacity-40 disabled:pointer-events-none",
        // An 18px box is the most-pressed control in the app; on touch it
        // answers to ~42px around itself.
        "touch-hit [--touch-hit:-12px]",
        size === "sm" ? "size-4" : "size-[18px]",
        checked || indeterminate
          ? "border-ink bg-ink text-canvas"
          : "border-ink-3 hover:border-ink hover:bg-hover",
        burst && "anim-check",
        className,
      )}
    >
      {indeterminate ? (
        <Minus className={cn(size === "sm" ? "size-2.5" : "size-3", "stroke-[3.5]")} />
      ) : checked ? (
        <Check className={cn(size === "sm" ? "size-2.5" : "size-3", "stroke-[3.5]")} />
      ) : null}
    </button>
  );
}

// =========================================================
// Inputs
// =========================================================
/**
 * A focused field turns its border accent. The global focus ring still
 * applies; pulled in by a pixel it lies over the border instead of floating
 * 2px outside it, so the field reads as one 2px accent edge, not two lines.
 * `!` because the global ring is unlayered and beats any plain utility.
 * Shared with Select, whose trigger is meant to look like a field.
 */
export const FIELD_FOCUS =
  "transition-[border-color] duration-150 hover:border-ink-4 " +
  "focus:border-accent focus-visible:outline-offset-[-1px]! " +
  "disabled:cursor-not-allowed disabled:opacity-60";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          // Taller on touch: the type there is 16px (globals.css keeps iOS
          // from zooming), and it needs the room.
          "w-full h-9 px-3 rounded-md bg-raised border border-line-strong text-[14px] text-ink touch:h-10",
          FIELD_FOCUS,
          className,
        )}
        {...props}
      />
    );
  },
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        className={cn(
          "w-full px-3 py-2 rounded-md bg-raised border border-line-strong text-[14px] text-ink resize-none leading-relaxed",
          FIELD_FOCUS,
          className,
        )}
        {...props}
      />
    );
  },
);

/** Borderless field that only reveals its chrome on hover — Notion's inline editing. */
export const InlineInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function InlineInput({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "w-full bg-transparent border-0 outline-none rounded-sm px-1 -mx-1 py-0.5 placeholder:text-ink-4",
          "hover:bg-hover focus:bg-hover transition-colors duration-150",
          className,
        )}
        {...props}
      />
    );
  },
);

/** Textarea that grows with its content. */
export function AutoTextarea({
  value, onChange, className, minRows = 1, ...props
}: {
  value: string;
  onChange: (v: string) => void;
  minRows?: number;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  const ref = React.useRef<HTMLTextAreaElement>(null);

  const resize = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  React.useEffect(resize, [value, resize]);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "w-full bg-transparent border-0 outline-none resize-none overflow-hidden leading-relaxed",
        className,
      )}
      {...props}
    />
  );
}

// =========================================================
// Segmented control — a white thumb on a grey track
// =========================================================
export function Segmented<T extends string>({
  value, options, onChange, size = "md", className,
}: {
  value: T;
  options: { value: T; label: React.ReactNode; title?: string }[];
  onChange: (v: T) => void;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "relative inline-flex items-center gap-0.5 rounded-md bg-hover p-0.5",
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            role="tab"
            aria-selected={active}
            title={opt.title}
            onClick={() => onChange(opt.value)}
            className={cn(
              // inline-flex, not the default inline: Tailwind's preflight sets
              // svg { display: block }, so an icon inside a non-flex button
              // pushes its label onto a second line and overflows the pill.
              "relative inline-flex items-center justify-center rounded-[5px]",
              "font-medium cursor-pointer whitespace-nowrap",
              // Neighbours touch, so the press area only grows up and down.
              "touch-hit [--touch-hit:-8px_0px]",
              "transition-[color,background-color,box-shadow] duration-150 ease-[var(--ease-out-apple)]",
              size === "sm" ? "h-6 px-2 text-[12px]" : "h-7 px-2.5 text-[13px]",
              // The thumb is edged by a 1px ring, not lifted by a blur: nothing
              // at rest casts a shadow.
              active
                ? "bg-raised text-ink shadow-sm"
                : "text-ink-3 hover:text-ink",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

// =========================================================
// Badge / Chip
// =========================================================
export function Badge({
  children, tint, className, dot, onClick,
}: {
  children: React.ReactNode;
  tint?: Tint | null;
  className?: string;
  dot?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}) {
  const Tag = onClick ? "button" : "span";
  return (
    <Tag
      onClick={onClick}
      className={cn(
        tint ? `tint-${tint}` : "tint-slate",
        "inline-flex items-center gap-1 h-5 px-1.5 rounded-sm text-[12px] font-medium leading-none",
        "bg-[var(--tint-soft)] text-[var(--tint-ink)] max-w-[160px] truncate",
        onClick && "cursor-pointer hover:brightness-95 dark:hover:brightness-110 transition-[filter]",
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-[var(--tint)]" />}
      <span className="truncate">{children}</span>
    </Tag>
  );
}

// =========================================================
// Progress
// =========================================================
/**
 * Ink by default. `tone="accent"` is for the thing happening now (the current
 * block, today's count), which is the only place blue belongs. A tint, when
 * given, still wins, so entity colours keep working.
 */
export type ProgressTone = "ink" | "accent";

const TONE_FILL: Record<ProgressTone, string> = { ink: "var(--ink)", accent: "var(--accent)" };

export function Progress({
  value, max = 100, tint, tone = "ink", className, height = 4,
}: {
  value: number;
  max?: number;
  tint?: Tint | null;
  tone?: ProgressTone;
  className?: string;
  height?: number;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(tint ? `tint-${tint}` : "", "w-full rounded-full bg-active overflow-hidden", className)}
      style={{ height }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-[var(--ease-out-apple)]"
        style={{ width: `${pct}%`, background: tint ? "var(--tint)" : TONE_FILL[tone] }}
      />
    </div>
  );
}

/** Circular progress used by the habit rings. */
export function Ring({
  value, max = 100, size = 40, stroke = 3, tint, tone = "ink", children, className,
}: {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  tint?: Tint | null;
  tone?: ProgressTone;
  children?: React.ReactNode;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className={cn(tint ? `tint-${tint}` : "", "relative grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--active)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke={tint ? "var(--tint)" : TONE_FILL[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="transition-[stroke-dashoffset] duration-500 ease-[var(--ease-out-apple)]"
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

// =========================================================
// Misc
// =========================================================
export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    // Plain text, no keycap: "Ctrl K" reads fine as words, and a box around
    // every hint was more chrome than the hint was worth.
    <kbd
      className={cn(
        "inline text-ink-3 text-[12px] font-medium font-keys whitespace-nowrap",
        // A keyboard shortcut is noise on a phone that has no keyboard.
        "touch:hidden",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 anim-spin text-ink-3", className)} />;
}

export function Divider({ className, vertical }: { className?: string; vertical?: boolean }) {
  return (
    <div
      role="separator"
      className={cn(vertical ? "w-px h-full" : "h-px w-full", "bg-line shrink-0", className)}
    />
  );
}

export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("text-[13px] font-medium text-ink-2", className)}>
      {children}
    </div>
  );
}

export function EmptyState({
  icon: Icon, title, description, action, className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center py-14 px-6", className)}>
      {/* The icon is a quiet mark on nothing: no tinted square behind it. */}
      {Icon && <Icon className="mb-3 size-6 text-ink-4" />}
      <p className="text-[16px] font-medium tracking-[-0.01em] text-ink">{title}</p>
      {description && <p className="mt-1 max-w-[34ch] text-[14px] leading-relaxed text-ink-3">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} />;
}

/** Lightweight hover tooltip. No portal, no dependency. */
export function Tooltip({
  content, children, side = "top", className,
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex group/tt", className)}>
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute z-50 whitespace-nowrap rounded-md px-2 py-1 text-[12px] font-medium",
          "bg-ink text-canvas opacity-0 transition-opacity duration-150 ease-[var(--ease-out-apple)]",
          "group-hover/tt:opacity-100",
          side === "top" && "bottom-[calc(100%+6px)] left-1/2 -translate-x-1/2",
          side === "bottom" && "top-[calc(100%+6px)] left-1/2 -translate-x-1/2",
          side === "left" && "right-[calc(100%+6px)] top-1/2 -translate-y-1/2",
          side === "right" && "left-[calc(100%+6px)] top-1/2 -translate-y-1/2",
        )}
      >
        {content}
      </span>
    </span>
  );
}

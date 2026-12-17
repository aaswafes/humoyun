"use client";

import * as React from "react";
import { Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatTime, parseTime } from "@/lib/date";
import { Input } from "@/components/ui/primitives";
import { Select, Toggle } from "@/components/ui/form";
import { Card, CardHeader, CARD_PX } from "@/components/ui/card";
import { FoldCard } from "@/components/ui/fold";

// =========================================================
// The settings surface, in design B: each pane is a column of white cards on
// the grey ground, and each setting is a row inside a card, split from the
// next by a soft rule. A card is never put inside a card; inside one, it is
// rows and rules all the way down. The cards, their headers and the folding
// card are the kit's (components/ui); what is here is only what Settings has.
// =========================================================

const DANGER = "border-danger/30";

/** One settings pane: what it is, then its cards. */
export function Pane({
  title, description, children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="anim-fade">
      <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
      <p className="mt-1 max-w-[62ch] text-[14px] leading-relaxed text-ink-3">{description}</p>
      <div className="mt-5 flex flex-col gap-3">{children}</div>
    </section>
  );
}

/** A titled card of setting rows. Most of a pane is these. Its title is an h3, under the pane's h2. */
export function Group({
  title, description, meta, action, children, className, tone,
}: {
  title: string;
  description?: React.ReactNode;
  /** A short fact beside the title, B's "3 of 5". */
  meta?: React.ReactNode;
  /** One control at the end of the header row. */
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  tone?: "danger";
}) {
  return (
    <Card className={cn(tone === "danger" && DANGER, className)}>
      <CardHeader as="h3" title={title} meta={meta} description={description} end={action} tone={tone} className="pb-1" />
      <div className={cn(CARD_PX, "pb-1")}>{children}</div>
    </Card>
  );
}

/**
 * A `Group` that rests as its header alone (the title, and a line that says
 * what opening it gets you) and remembers whether you opened it. Nothing in
 * it is removed by folding. It stays mounted while folded, so a half-typed
 * field inside survives a fold.
 */
export function FoldGroup({
  title, summary, storageKey, description, defaultOpen = false, children, className, tone,
}: {
  title: string;
  /** Says what opening it gets you, so the header is never a dead end. */
  summary?: React.ReactNode;
  /** The whole localStorage key, "humoyun.settings.exportOpen". */
  storageKey: string;
  /** A sentence at the top of the open card. */
  description?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
  tone?: "danger";
}) {
  return (
    <FoldCard
      as="h3"
      title={title}
      description={summary}
      tone={tone}
      storageKey={storageKey}
      defaultOpen={defaultOpen}
      keepMounted
      className={className}
      bodyClassName={cn(CARD_PX, "pb-1")}
    >
      {description && (
        <p className="max-w-[62ch] pb-1 text-[14px] leading-relaxed text-ink-3">
          {description}
        </p>
      )}
      {children}
    </FoldCard>
  );
}

/** The rule between two rows inside a card; the last row draws none. */
const ROW_RULE = "border-b border-line-soft last:border-b-0";

/**
 * A labelled setting: the label and its description on the left, the control
 * on the right. `stacked` drops the control onto its own line for anything
 * wider than a button — pickers, previews, prayer times.
 */
export function Row({
  label, hint, children, stacked, className,
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  children?: React.ReactNode;
  stacked?: boolean;
  className?: string;
}) {
  return (
    <div className={cn(ROW_RULE, "py-3.5", className)}>
      <div className={cn(!stacked && "flex flex-wrap items-center gap-x-8 gap-y-3 max-md:gap-x-6")}>
        {/* A control that will not fit beside a 13rem label drops under it,
            instead of squeezing the hint to one word a line. This goes by the
            row's own width (flex-wrap against the label's basis), not by the
            viewport: the same card can be narrow on a tablet beside the pane
            nav and wide on a phone. */}
        <div className={cn("min-w-0 flex-1", !stacked && "basis-52")}>
          <p className="text-[14px] font-medium leading-5 text-ink">{label}</p>
          {hint && (
            <p className="mt-0.5 max-w-[56ch] text-[13px] leading-[18px] text-ink-3">{hint}</p>
          )}
        </div>
        {children && <div className={cn(stacked ? "mt-3" : "min-w-0 max-w-full")}>{children}</div>}
      </div>
    </div>
  );
}

/** Free content that takes a row's place in a card, with the same rules either side. */
export function Block({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn(ROW_RULE, "py-4", className)}>{children}</div>;
}

/**
 * A switch on its own row. `Toggle` already renders the label and description,
 * so it takes the place of `Row`'s left-hand column rather than sitting inside it.
 */
export function ToggleRow({
  checked, onChange, label, description, className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn(ROW_RULE, "py-3.5", className)}>
      <Toggle checked={checked} onChange={onChange} label={label} description={description} />
    </div>
  );
}

/**
 * A short standing note: an explanation, a warning, a state the user should
 * know. An explanation is a plain line inside its card. Only a real warning
 * or danger gets a soft fill, because those need acting on.
 */
export function Callout({
  tone = "info", title, children, action, className,
}: {
  tone?: "info" | "warn" | "danger";
  title?: React.ReactNode;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const Icon = tone === "info" ? Info : TriangleAlert;
  return (
    <div
      className={cn(
        "flex items-start gap-3",
        tone === "info" ? "py-3.5" : "rounded-md p-3.5",
        tone === "warn" && "bg-warn-soft",
        tone === "danger" && "bg-danger-soft",
        className,
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "info" && "text-ink-3",
          tone === "warn" && "text-warn",
          tone === "danger" && "text-danger",
        )}
      />
      <div className="min-w-0 flex-1">
        {title && <p className="text-[14px] font-medium text-ink">{title}</p>}
        <div className={cn("max-w-[60ch] text-[13px] leading-relaxed", tone === "info" ? "text-ink-3" : "text-ink-2", title && "mt-0.5")}>
          {children}
        </div>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

/**
 * Dropdown for lists too long to segment. A thin wrapper over the kit's
 * `Select` so this surface cannot drift away from every other dropdown.
 */
export function SelectField<T extends string>({
  value, options, onChange, label, width = 236, id, describedBy,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  width?: number;
  id?: string;
  describedBy?: string;
}) {
  // `width` sizes the trigger only — the menu is portaled to the body and keeps
  // the kit's own width, which is what every other Select in the app does.
  return (
    <div style={{ width }}>
      <Select
        id={id}
        label={label}
        value={value}
        options={options}
        onChange={onChange}
        align="end"
        aria-describedby={describedBy}
      />
    </div>
  );
}

const NUDGE = 15;

/**
 * Time entry that speaks the user's clock format both ways, on top of the
 * `Input` primitive rather than a copy of it. Arrow keys nudge by a quarter of
 * an hour (an hour with Shift), so the field is usable without retyping it.
 *
 * It seeds its draft once, so give it a `key` that carries `value` when the
 * stored time can also change from elsewhere.
 */
export function TimeField({
  value, onChange, hour12, label, width = 96, disabled, id,
}: {
  value: number;
  onChange: (minutes: number) => void;
  hour12: boolean;
  label: string;
  width?: number;
  disabled?: boolean;
  id?: string;
}) {
  const [draft, setDraft] = React.useState(() => formatTime(value, hour12));

  function commit() {
    const parsed = parseTime(draft);
    if (parsed == null) { setDraft(formatTime(value, hour12)); return; }
    setDraft(formatTime(parsed, hour12));
    if (parsed !== value) onChange(parsed);
  }

  function nudge(delta: number) {
    const from = parseTime(draft) ?? value;
    const next = Math.max(0, Math.min(1439, from + delta));
    setDraft(formatTime(next, hour12));
    if (next !== value) onChange(next);
  }

  return (
    <Input
      id={id}
      aria-label={label}
      value={draft}
      disabled={disabled}
      inputMode="numeric"
      autoComplete="off"
      style={{ width }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.currentTarget.blur(); return; }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const step = e.shiftKey ? 60 : NUDGE;
          nudge(e.key === "ArrowUp" ? step : -step);
        }
      }}
      className="px-1 text-center font-mono tnum"
    />
  );
}

/** A read-only field that looks like an Input but is explicitly not one. */
export function StaticField({
  icon: Icon, children, width = 236, className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  width?: number;
  className?: string;
}) {
  return (
    <div
      style={{ width }}
      className={cn(
        "flex h-9 max-w-full items-center gap-2 rounded-md border border-line bg-hover px-3 text-[14px] text-ink-2 touch:h-10",
        className,
      )}
    >
      {Icon && <Icon className="size-3.5 shrink-0 text-ink-3" />}
      <span className="truncate">{children}</span>
    </div>
  );
}

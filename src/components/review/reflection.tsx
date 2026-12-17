"use client";

import * as React from "react";
import { Check, CornerDownLeft, Quote } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { Button, Textarea } from "@/components/ui/primitives";
import { Field } from "@/components/ui/form";
import { CARD_PX } from "@/components/ui/card";
import { Card, Section } from "./section";
import { SCOPE_NOUN, shiftPeriod, type Period, type ReviewScope } from "./period";
import {
  answeredCount, draftOf, findReview, hasContent, useSaveReview,
  type ReviewDraft,
} from "./review-doc";

const RATING_LABELS = ["Rough", "Hard", "Steady", "Strong", "Excellent"];

type FieldKey = keyof Omit<ReviewDraft, "rating">;

interface FieldDef {
  key: FieldKey;
  label: string;
  hint: string;
}

/** The prompts change with the horizon — a year does not ask about Monday. */
function fieldsFor(scope: ReviewScope): FieldDef[] {
  const noun = SCOPE_NOUN[scope];
  const nextNoun = scope === "week" ? "next week" : scope === "month" ? "next month" : "next year";
  const horizon = scope === "week" ? "by next Sunday" : scope === "month" ? "by the end of next month" : "by this time next year";

  return [
    {
      key: "went_well",
      label: "What went well",
      hint: "The wins, however small. What would you happily repeat?",
    },
    {
      key: "went_bad",
      label: "What didn't",
      hint: `Where did the ${noun} leak? Be specific rather than harsh.`,
    },
    {
      key: "learned",
      label: "What I learned",
      hint: scope === "week"
        ? "One thing you know now that you didn't on Monday."
        : `One thing you know now that you didn't at the start of the ${noun}.`,
    },
    {
      key: "stop",
      label: "What to stop",
      hint: "One thing you will not carry into the next stretch.",
    },
    {
      key: "grateful",
      label: "Grateful for",
      hint: "Name it plainly — this is the line you will reread in a year.",
    },
    {
      key: "next_week",
      label: `${nextNoun[0].toUpperCase()}${nextNoun.slice(1)}'s focus`,
      hint: `The single thing that has to be true ${horizon}.`,
    },
  ];
}

const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** A switch rather than a computed key, so the draft keeps its exact type. */
function withField(d: ReviewDraft, key: FieldKey, value: string): ReviewDraft {
  switch (key) {
    case "went_well": return { ...d, went_well: value };
    case "went_bad": return { ...d, went_bad: value };
    case "learned": return { ...d, learned: value };
    case "next_week": return { ...d, next_week: value };
    case "stop": return { ...d, stop: value };
    case "grateful": return { ...d, grateful: value };
  }
}

/** Mount with `key={period.start}` — every period gets its own draft. */
export function Reflection({ period }: { period: Period }) {
  const fields = React.useMemo(() => fieldsFor(period.scope), [period.scope]);
  const review = useStore((s) => findReview(s.reviews, period.start, period.scope));
  const previous = useStore((s) =>
    findReview(s.reviews, shiftPeriod(period.scope, period.start, -1), period.scope));
  const save = useSaveReview();

  const [draft, setDraft] = React.useState<ReviewDraft>(() => draftOf(review));
  const [status, setStatus] = React.useState<"idle" | "pending" | "saved">(() =>
    hasContent(draftOf(review)) ? "saved" : "idle",
  );

  const pending = React.useRef<ReviewDraft | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = React.useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const next = pending.current;
    pending.current = null;
    if (next) save(period.start, period.scope, next);
  }, [save, period.start, period.scope]);

  // Leaving the page or switching periods mid-sentence must not drop the
  // sentence, so the unmount flush has to reach the newest closure.
  const commitRef = React.useRef(commit);
  React.useEffect(() => { commitRef.current = commit; }, [commit]);
  React.useEffect(() => () => commitRef.current(), []);

  const apply = React.useCallback((next: ReviewDraft, immediate = false) => {
    setDraft(next);
    // Never create a review row for a period the user only glanced at.
    if (!hasContent(next) && !review) return;

    pending.current = next;
    setStatus("pending");
    if (timer.current) clearTimeout(timer.current);
    if (immediate) { commit(); setStatus("saved"); return; }
    timer.current = setTimeout(() => { commit(); setStatus("saved"); }, 650);
  }, [commit, review]);

  const answered = answeredCount(draft);
  const carried = previous?.next_week?.trim();

  return (
    <Section id="review-reflection">
      <Card
        title="Reflection"
        meta={`${answered} of ${fields.length} answered`}
        action={
          // A live region, so a screen reader hears the save land without moving focus.
          <span aria-live="polite" className="text-[13px] text-ink-3">
            {status === "pending" ? (
              "Saving…"
            ) : status === "saved" ? (
              <span className="anim-fade inline-flex items-center gap-1">
                <Check className="size-3.5" strokeWidth={2.5} />
                Saved
              </span>
            ) : null}
          </span>
        }
      >
        <div className={cn("border-t border-line-soft py-3", CARD_PX)}>
          <RatingRow
            value={draft.rating}
            scope={period.scope}
            onChange={(n) => apply({ ...draft, rating: n }, true)}
          />
        </div>

        {carried && (
          <div className={cn("flex flex-wrap items-start gap-x-3 gap-y-2 border-t border-line-soft py-3.5", CARD_PX)}>
            <Quote className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
            <div className="min-w-0 flex-1 basis-[200px]">
              <p className="text-[13px] text-ink-3">Last {SCOPE_NOUN[period.scope]} you promised</p>
              <p className="mt-0.5 whitespace-pre-wrap text-[14px] leading-relaxed text-ink">{carried}</p>
            </div>
            <Button
              size="xs"
              variant="secondary"
              className="shrink-0 max-sm:ml-7"
              title="Append it to what went well, so you can answer it directly"
              onClick={() =>
                apply({
                  ...draft,
                  went_well: draft.went_well ? `${draft.went_well}\n\n“${carried}” — ` : `“${carried}” — `,
                }, true)
              }
            >
              <CornerDownLeft className="size-3" />
              Answer it
            </Button>
          </div>
        )}

        {/* Two prompts to a row on a wide screen, so a line of writing stays a
            readable length; the 1px gaps over a soft fill are the rules. */}
        <div className="grid gap-px overflow-hidden rounded-b-[7px] border-t border-line-soft bg-line-soft md:grid-cols-2">
          {fields.map((field) => {
            const words = wordCount(draft[field.key]);
            return (
              <Field
                key={field.key}
                label={field.label}
                hint={words > 0 ? `${words} ${words === 1 ? "word" : "words"}` : undefined}
                className={cn("bg-raised py-4", CARD_PX)}
              >
                {(wiring) => (
                  <PromptBox
                    {...wiring}
                    prompt={field.key}
                    value={draft[field.key]}
                    onChange={(v) => apply(withField(draft, field.key, v))}
                    onBlur={() => { if (pending.current) { commit(); setStatus("saved"); } }}
                    placeholder={field.hint}
                  />
                )}
              </Field>
            );
          })}
        </div>
      </Card>
    </Section>
  );
}

/**
 * The kit's Textarea, grown to fit what is written, so a long answer never
 * hides inside a scroll box. `data-review-prompt` is how the "Start this
 * review" button finds the first one.
 */
function PromptBox({
  prompt, value, onChange, ...props
}: {
  prompt: FieldKey;
  value: string;
  onChange: (v: string) => void;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  const ref = React.useRef<HTMLTextAreaElement>(null);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    // scrollHeight leaves out the border; border-box sizing needs it back.
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [value]);

  return (
    <Textarea
      ref={ref}
      data-review-prompt={prompt}
      rows={3}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="overflow-hidden"
      {...props}
    />
  );
}

// ---------------------------------------------------------
// A real radiogroup: one tab stop, arrows move the selection.
// ---------------------------------------------------------
function RatingRow({
  value, scope, onChange,
}: {
  value: number | null;
  scope: ReviewScope;
  onChange: (next: number | null) => void;
}) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const [focused, setFocused] = React.useState(() => (value ? value - 1 : 0));

  function move(delta: number) {
    const next = Math.max(0, Math.min(4, focused + delta));
    setFocused(next);
    refs.current[next]?.focus();
    onChange(next + 1);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="text-[14px] font-medium text-ink">How was the {SCOPE_NOUN[scope]}?</span>
      <div
        role="radiogroup"
        aria-label={`${SCOPE_NOUN[scope]} rating`}
        className="flex items-center gap-1.5"
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); move(1); }
          if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); move(-1); }
          if (e.key === "Home") { e.preventDefault(); setFocused(0); refs.current[0]?.focus(); onChange(1); }
          if (e.key === "End") { e.preventDefault(); setFocused(4); refs.current[4]?.focus(); onChange(5); }
        }}
      >
        {[1, 2, 3, 4, 5].map((n, i) => {
          const active = value === n;
          return (
            <button
              key={n}
              ref={(el) => { refs.current[i] = el; }}
              role="radio"
              aria-checked={active}
              // Exactly one tab stop, as the radiogroup role promises.
              tabIndex={i === (value ? value - 1 : focused) ? 0 : -1}
              aria-label={`${n} out of 5 — ${RATING_LABELS[n - 1]}`}
              onFocus={() => setFocused(i)}
              onClick={() => { setFocused(i); onChange(active ? null : n); }}
              className={cn(
                "relative size-8 rounded-md text-[14px] font-medium tnum cursor-pointer touch-hit touch:size-10",
                "transition-[background-color,color,transform] duration-150 ease-[var(--ease-out-apple)] active:translate-y-px",
                // The chosen number is ink, like a ticked box: the accent is
                // kept for now and next.
                active ? "bg-ink text-canvas" : "bg-control text-ink-2 hover:bg-control-hover hover:text-ink",
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
      <span className="text-[13px] text-ink-3">
        {value ? RATING_LABELS[value - 1] : "Pick a number, then write."}
      </span>
    </div>
  );
}

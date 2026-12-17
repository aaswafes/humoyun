"use client";

import * as React from "react";
import { ChevronRight, Columns2, PenLine, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { todayISO } from "@/lib/date";
import type { Review } from "@/lib/types";
import { Badge, Button, EmptyState, IconButton, Input, Segmented } from "@/components/ui/primitives";
import { Field, MiniEmpty } from "@/components/ui/form";
import { CARD_PX, CARD_ROWS } from "@/components/ui/card";
import { Card, MoreRow, Section, SectionFoldCard, useHeadless } from "./section";
import { Delta } from "./sparkline";
import { metricsFor, plural, type Metrics } from "./metrics";
import { useMetricSource } from "./recap";
import {
  buildPeriod, SCOPES, SCOPE_LABEL, type Period, type ReviewScope,
} from "./period";
import { draftOf, isWritten, scopeOf, type ReviewDraft } from "./review-doc";

const PREVIEW_COUNT = 10;

const ENTRIES: { key: keyof Omit<ReviewDraft, "rating">; label: string }[] = [
  { key: "went_well", label: "What went well" },
  { key: "went_bad", label: "What didn't" },
  { key: "learned", label: "What I learned" },
  { key: "stop", label: "What to stop" },
  { key: "grateful", label: "Grateful for" },
  { key: "next_week", label: "Next focus" },
];

type ScopeFilter = ReviewScope | "all";

function haystack(r: Review, period: Period): string {
  const d = draftOf(r);
  return [
    period.title, period.rangeLabel,
    d.went_well, d.went_bad, d.learned, d.next_week, d.stop, d.grateful,
  ].join(" ").toLowerCase();
}

export function PastReviews({
  period, weekStartDay, onOpenPeriod, onStartWriting,
}: {
  period: Period;
  weekStartDay: number;
  onOpenPeriod: (start: string, scope: ReviewScope) => void;
  /** Guided mode may not have the reflection on screen, so the page decides. */
  onStartWriting: () => void;
}) {
  const reviews = useStore((s) => s.reviews);
  const headless = useHeadless();
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [showAll, setShowAll] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState<ScopeFilter>("all");
  const [compare, setCompare] = React.useState<string[]>([]);

  const rows = React.useMemo(() => {
    const today = todayISO();
    return reviews
      .filter(isWritten)
      .map((r) => ({ review: r, period: buildPeriod(scopeOf(r), r.week_start, weekStartDay, today) }))
      .sort((a, b) => b.review.week_start.localeCompare(a.review.week_start));
  }, [reviews, weekStartDay]);

  const matches = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter !== "all" && row.period.scope !== filter) return false;
      if (!q) return true;
      return haystack(row.review, row.period).includes(q);
    });
  }, [rows, query, filter]);

  const visible = showAll ? matches : matches.slice(0, PREVIEW_COUNT);
  const compared = compare
    .map((id) => rows.find((r) => r.review.id === id))
    .filter((r): r is (typeof rows)[number] => !!r);

  function toggleCompare(id: string) {
    setCompare((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      // Two columns is the whole point — a third pushes the oldest out.
      return [...prev, id].slice(-2);
    });
  }

  const latest = rows[0];
  const toolbar = (
    <div className={cn("flex flex-wrap items-end gap-3 pb-4", CARD_PX)}>
      <Field label="Find a review" className="min-w-[200px] flex-1" hint={query ? `${matches.length} found` : undefined}>
        {(wiring) => (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" />
            <Input
              {...wiring}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setShowAll(true); }}
              placeholder="A word you wrote, or a week number"
              className="pl-8"
            />
          </div>
        )}
      </Field>
      <Segmented
        size="sm"
        value={filter}
        onChange={setFilter}
        className="mb-0.5"
        options={[
          { value: "all" as ScopeFilter, label: "All" },
          ...SCOPES.map((s) => ({ value: s as ScopeFilter, label: SCOPE_LABEL[s].replace("ly", "") })),
        ]}
      />
    </div>
  );

  const body = rows.length === 0 ? (
    <EmptyState
      icon={PenLine}
      title="No reviews written yet"
      description="Once you write your first reflection it lands here, so you can read the last three months of your own advice in one scroll."
      action={
        <Button size="sm" variant="primary" onClick={onStartWriting}>
          Start this review
        </Button>
      }
    />
  ) : (
    <>
      {toolbar}
      {matches.length === 0 ? (
        <MiniEmpty
          className="border-t border-line-soft pb-5 pt-4"
          action={<Button size="xs" variant="secondary" onClick={() => { setQuery(""); setFilter("all"); }}>Clear filters</Button>}
        >
          Nothing matches “{query}”.
        </MiniEmpty>
      ) : (
        <>
          <div className={cn(CARD_ROWS, "border-t border-line-soft")}>
            {visible.map((row) => (
              <PastReviewRow
                key={row.review.id}
                review={row.review}
                period={row.period}
                viewing={row.review.week_start === period.start && row.period.scope === period.scope}
                open={openId === row.review.id}
                comparing={compare.includes(row.review.id)}
                onToggle={() => setOpenId((id) => (id === row.review.id ? null : row.review.id))}
                onCompare={() => toggleCompare(row.review.id)}
                onOpenPeriod={onOpenPeriod}
              />
            ))}
          </div>
          {matches.length > visible.length && (
            <MoreRow onClick={() => setShowAll(true)}>
              Show {matches.length - visible.length} older {plural(matches.length - visible.length, "review")}
            </MoreRow>
          )}
        </>
      )}
    </>
  );

  return (
    <Section id="review-past" className="space-y-3">
      {/* Its own card, never inside the list's: a card in a card is one edge too many. */}
      {compared.length === 2 && (
        <ComparePanel
          left={compared[1]}
          right={compared[0]}
          weekStartDay={weekStartDay}
          onOpenPeriod={onOpenPeriod}
          onClear={() => setCompare([])}
        />
      )}

      {/* Guided mode gives this its own step, so it opens with the step. Everywhere
          else it stays folded behind a row that says how much is in there. */}
      {headless ? (
        <Card title="Past reviews" meta={rows.length ? `${rows.length} written` : undefined}>
          {body}
        </Card>
      ) : (
        <SectionFoldCard
          storageKey="humoyun.review.past"
          title="Past reviews"
          meta={rows.length ? `${rows.length} written · latest ${latest.period.title}` : "none written yet"}
        >
          {body}
        </SectionFoldCard>
      )}
    </Section>
  );
}

// ---------------------------------------------------------
// One written review: a row that opens onto what was written. Two lines on
// the phone (the period, then the first words), one ledger line above it.
// ---------------------------------------------------------
function PastReviewRow({
  review, period, open, viewing, comparing, onToggle, onCompare, onOpenPeriod,
}: {
  review: Review;
  period: Period;
  open: boolean;
  viewing: boolean;
  comparing: boolean;
  onToggle: () => void;
  onCompare: () => void;
  onOpenPeriod: (start: string, scope: ReviewScope) => void;
}) {
  const draft = draftOf(review);
  const preview = draft.next_week || draft.went_well || draft.learned || draft.went_bad || draft.grateful || "";
  const panelId = React.useId();

  return (
    <div>
      <div className="flex items-center gap-1 pr-2 md:pr-3">
        <button
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          aria-current={viewing ? "page" : undefined}
          className={cn(
            "flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 pr-2 text-left cursor-pointer md:pl-5",
            "transition-colors duration-150 hover:bg-hover",
          )}
        >
          <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
            <span className="flex shrink-0 items-center gap-2 sm:w-[136px]">
              <span className="text-[14px] font-medium text-ink tnum">{period.title}</span>
              {period.scope !== "week" && <Badge>{SCOPE_LABEL[period.scope]}</Badge>}
              {viewing && <Badge>Open now</Badge>}
            </span>
            <span className="hidden w-[156px] shrink-0 truncate text-[13px] text-ink-3 tnum md:block">
              {period.rangeLabel}
            </span>
            <span className="min-w-0 truncate text-[13px] text-ink-3 sm:flex-1">{preview}</span>
          </span>
          <RatingDots value={review.rating} />
          <ChevronRight
            aria-hidden
            className={cn(
              "size-3.5 shrink-0 text-ink-3 transition-transform duration-200 ease-[var(--ease-out-apple)]",
              open && "rotate-90",
            )}
          />
        </button>

        <IconButton
          label={comparing ? `Stop comparing ${period.title}` : `Compare ${period.title} with another`}
          aria-pressed={comparing}
          active={comparing}
          onClick={onCompare}
        >
          <Columns2 />
        </IconButton>
      </div>

      {open && (
        <div id={panelId} className={cn("anim-fade space-y-3.5 pb-4 pt-1", CARD_PX)}>
          {ENTRIES.map((entry) =>
            draft[entry.key] ? (
              <div key={entry.key}>
                <div className="text-[13px] text-ink-3">{entry.label}</div>
                <p className="mt-0.5 whitespace-pre-wrap text-[14px] leading-relaxed text-ink">
                  {draft[entry.key]}
                </p>
              </div>
            ) : null,
          )}
          {!viewing && (
            <Button size="xs" variant="secondary" onClick={() => onOpenPeriod(review.week_start, period.scope)}>
              Open this {period.scope}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------
// Two periods, side by side — the numbers first, as a ledger, then the words.
// ---------------------------------------------------------
const COMPARE_STATS: { label: string; read: (m: Metrics) => number; format: (n: number) => string }[] = [
  { label: "Tasks done", read: (m) => m.tasksDone, format: (n) => String(n) },
  { label: "Habits hit", read: (m) => m.habitsHit, format: (n) => String(n) },
  { label: "Salah", read: (m) => m.salahDone, format: (n) => String(n) },
  { label: "Pages", read: (m) => m.pagesRead, format: (n) => String(n) },
];

const CELL_X = "first:pl-4 last:pr-4 md:first:pl-5 md:last:pr-5";

function ComparePanel({
  left, right, weekStartDay, onOpenPeriod, onClear,
}: {
  left: { review: Review; period: Period };
  right: { review: Review; period: Period };
  weekStartDay: number;
  onOpenPeriod: (start: string, scope: ReviewScope) => void;
  onClear: () => void;
}) {
  const src = useMetricSource();
  const metrics = React.useMemo(() => ({
    left: metricsFor(left.period.days, src, weekStartDay),
    right: metricsFor(right.period.days, src, weekStartDay),
  }), [left.period.days, right.period.days, src, weekStartDay]);

  const leftDraft = draftOf(left.review);
  const rightDraft = draftOf(right.review);
  const head = "h-9 border-b border-line px-2 text-[12px] font-normal text-ink-3";

  return (
    <Card
      title="Side by side"
      meta={`${left.period.title} and ${right.period.title}`}
      action={
        <Button size="xs" variant="ghost" onClick={onClear}>
          <X className="size-3" />
          Clear comparison
        </Button>
      }
    >
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cn(head, "text-left", CELL_X)}>Measure</th>
            {[left, right].map((side) => (
              <th key={side.review.id} scope="col" className={cn(head, "text-right", CELL_X)}>
                <span className="font-medium text-ink tnum">{side.period.title}</span>
                <span className="max-sm:hidden"> · {side.period.rangeLabel}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className={cn("h-11 px-2 text-left text-[14px] font-normal text-ink-2", CELL_X)}>Rating</th>
            {[left, right].map((side) => (
              <td key={side.review.id} className={cn("px-2", CELL_X)}>
                <span className="flex justify-end"><RatingDots value={side.review.rating} /></span>
              </td>
            ))}
          </tr>
          {COMPARE_STATS.map((s) => {
            const value = s.read(metrics.right);
            const before = s.read(metrics.left);
            return (
              <tr key={s.label} className="border-t border-line-soft">
                <th scope="row" className={cn("h-11 px-2 text-left text-[14px] font-normal text-ink-2", CELL_X)}>{s.label}</th>
                <td className={cn("px-2 text-right text-[14px] font-medium text-ink tnum", CELL_X)}>{s.format(before)}</td>
                <td className={cn("px-2 text-right text-[14px] font-medium text-ink tnum", CELL_X)}>
                  <span className="inline-flex items-center gap-2">
                    <Delta value={value - before} previous={before} format={s.format} />
                    {s.format(value)}
                  </span>
                </td>
              </tr>
            );
          })}
          <tr className="border-t border-line-soft">
            <td className={cn("px-2", CELL_X)} />
            {[left, right].map((side) => (
              <td key={side.review.id} className={cn("h-11 px-2 text-right", CELL_X)}>
                <Button size="xs" variant="secondary" onClick={() => onOpenPeriod(side.review.week_start, side.period.scope)}>
                  Open {side.period.title}
                </Button>
              </td>
            ))}
          </tr>
        </tbody>
      </table>

      {ENTRIES.map((entry) => {
        if (!leftDraft[entry.key] && !rightDraft[entry.key]) return null;
        return (
          // The same three columns as the numbers above; on the phone the
          // label goes over the two answers instead of beside them.
          <div key={entry.key} className="grid grid-cols-2 gap-x-4 gap-y-1 border-t border-line-soft py-3 pl-4 pr-4 md:grid-cols-3 md:pl-5 md:pr-5">
            <div className="col-span-2 text-[13px] text-ink-3 md:col-span-1 md:pt-0.5">{entry.label}</div>
            {[leftDraft, rightDraft].map((d, i) => (
              <p key={i} className="whitespace-pre-wrap text-[14px] leading-relaxed text-ink">
                {d[entry.key] || <span className="text-ink-3">—</span>}
              </p>
            ))}
          </div>
        );
      })}
    </Card>
  );
}

/** Five small squares, filled to the rating, as on Today's week strip. */
function RatingDots({ value }: { value: number | null }) {
  if (value == null) {
    return <span className="w-[46px] shrink-0 text-right text-[13px] text-ink-3" aria-label="Not rated">—</span>;
  }
  return (
    <span role="img" className="flex w-[46px] shrink-0 justify-end gap-[3px]" aria-label={`Rated ${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={cn("size-[6px] rounded-[1.5px]", n <= value ? "bg-ink" : "bg-line-strong")}
        />
      ))}
    </span>
  );
}

/**
 * The empty state's job is to start the ritual, so it jumps to the first prompt
 * of the form that is already on screen rather than routing anywhere. The
 * global reduced-motion override cannot reach a scroll started from script, so
 * the preference is read here.
 */
export function focusReflection() {
  const el = document.querySelector<HTMLTextAreaElement>('[data-review-prompt="went_well"]');
  const reduce = typeof window !== "undefined"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  el?.focus({ preventScroll: true });
}

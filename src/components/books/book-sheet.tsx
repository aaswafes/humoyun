"use client";

import * as React from "react";
import {
  CalendarX, Check, ExternalLink, Gauge, PauseCircle, PlayCircle, Trash2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, diffDays, formatDate, friendlyDate, startOfWeek, todayISO } from "@/lib/date";
import type { Book, Task } from "@/lib/types";
import {
  AutoTextarea, Button, Checkbox, FIELD_FOCUS, InlineInput, Input, Progress,
} from "@/components/ui/primitives";
import { ConfirmDialog, MenuItem, MenuSeparator, Sheet } from "@/components/ui/overlays";
import { InlineFacet } from "@/components/watch/watch-fields";
import {
  SHEET_WIDTH, SheetBar, SheetColour, SheetIntro, SheetMenu, SheetName, SheetNotice,
  SheetScroll, SheetSection, SheetStatus, SheetSubsection, SheetTitle,
} from "@/components/sheet/sheet-parts";
import { facetValues } from "./facets";
import { BookCover } from "./book-cover";
import { Field, NumberField, RatingStars, SuggestInput } from "./fields";
import { PlanEditor } from "./plan-editor";
import { BookCalendarStrip } from "./book-calendar-strip";
import { SessionLog } from "./session-log";
import { PauseDialog } from "./pause-dialog";
import { computePlan, shortDate, skipWeekdaysOf, type PlanDraft } from "./plan";
import { diffPlan, diffSummary, projectBlocks, rangeLabel } from "./plan-diff";
import { PlanPreview } from "@/components/sheet/plan-preview";
import { daysPhrase, paceStats, projectFinish, ratePhrase, readDays } from "./pace";
import {
  clearPause, forgetBook, pauseUntil, seriesNames, sessionsFor, setSeries,
  useLibraryPrefs,
} from "./library-prefs";
import { recordReading } from "./reading-actions";

type BookStatus = Book["status"];

const STATUS_LABEL: Record<BookStatus, string> = {
  reading: "Reading",
  planned: "Planned",
  finished: "Finished",
  paused: "Paused",
  dropped: "Dropped",
};

const STATUS_ORDER: BookStatus[] = ["reading", "planned", "paused", "finished", "dropped"];

// =========================================================
export function BookSheet({ bookId, onClose }: { bookId: string | null; onClose: () => void }) {
  const book = useStore((s) => s.books.find((b) => b.id === bookId) ?? null);

  return (
    <Sheet open={!!book} onClose={onClose} width={SHEET_WIDTH} resizeKey="book">
      {book && <BookSheetBody key={book.id} book={book} onClose={onClose} />}
    </Sheet>
  );
}

function BookSheetBody({ book, onClose }: { book: Book; onClose: () => void }) {
  const tasks = useStore((s) => s.tasks);
  const patch = useStore((s) => s.patch);
  const remove = useStore((s) => s.remove);
  const removeWhere = useStore((s) => s.removeWhere);
  const toggleTask = useStore((s) => s.toggleTask);
  const scheduleBook = useStore((s) => s.scheduleBook);
  const unscheduleBook = useStore((s) => s.unscheduleBook);
  const toast = useStore((s) => s.toast);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const library = useLibraryPrefs();

  const today = todayISO();
  const total = Math.max(1, book.total_pages);
  const read = Math.max(0, Math.min(book.current_page, total));
  const pct = Math.round((read / total) * 100);

  // ---- local drafts: text commits on blur, numbers follow the store ----
  const [title, setTitle] = React.useState(book.title);
  const books = useStore((s) => s.books);
  const [author, setAuthor] = React.useState(book.author ?? "");
  const [genre, setGenre] = React.useState(book.genre ?? "");
  const [topic, setTopic] = React.useState(book.topic ?? "");
  const [seriesName, setSeriesName] = React.useState(book.series ?? "");
  const [pages, setPages] = React.useState(String(book.total_pages));
  const [cover, setCover] = React.useState(book.cover_url ?? "");
  const [source, setSource] = React.useState(book.source_url ?? "");
  const [notes, setNotes] = React.useState(book.notes ?? "");
  const [series, setSeriesDraft] = React.useState(library.series[book.id] ?? "");
  const [pageDraft, setPageDraft] = React.useState(read);
  const [seenPage, setSeenPage] = React.useState(read);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [pausing, setPausing] = React.useState(false);
  const [showAllWeeks, setShowAllWeeks] = React.useState(false);

  // Ticking a block advances the bookmark — the "on page" field has to follow.
  if (seenPage !== read) {
    setSeenPage(read);
    setPageDraft(read);
  }

  const [plan, setPlan] = React.useState<PlanDraft>(() => ({
    mode: "rate",
    startDate: today,
    pagesPerDay: book.pages_per_day ?? 30,
    endDate: book.end_date && book.end_date > today ? book.end_date : addDays(today, 21),
    skipWeekends: false,
  }));
  const planResult = computePlan(plan, total, read);

  // ---- blocks, grouped by week ----
  const blocks = React.useMemo(
    () => tasks
      .filter((t) => t.book_id === book.id && t.kind === "reading")
      .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999")),
    [tasks, book.id],
  );

  const weeks = React.useMemo(() => {
    const groups = new Map<string, Task[]>();
    for (const t of blocks) {
      const key = t.date ? startOfWeek(t.date, weekStart) : "";
      const bucket = groups.get(key);
      if (bucket) bucket.push(t);
      else groups.set(key, [t]);
    }
    return [...groups.entries()].map(([start, items]) => ({
      start,
      items,
      done: items.filter((t) => t.status === "done").length,
      pages: items.reduce((s, t) => s + Math.max(0, (t.page_to ?? 0) - (t.page_from ?? 0) + 1), 0),
    }));
  }, [blocks, weekStart]);

  // ---- what actually happened ----
  const sessions = React.useMemo(
    () => sessionsFor(library.sessions, book.id), [library.sessions, book.id]);
  const history = React.useMemo(
    () => readDays(book.id, tasks, library.sessions), [book.id, tasks, library.sessions]);
  const pace = React.useMemo(() => paceStats(history), [history]);
  const projection = projectFinish(book, pace, today);

  // ---- what the reschedule would do ----
  const projected = React.useMemo(
    () => projectBlocks(plan, total, read), [plan, total, read]);
  const diff = React.useMemo(
    () => diffPlan(blocks, projected, plan.startDate), [blocks, projected, plan.startDate]);

  const upcoming = blocks.filter((t) => t.status !== "done" && (t.date ?? "") >= today).length;
  const doneBlocks = blocks.filter((t) => t.status === "done").length;
  const visibleWeeks = showAllWeeks ? weeks : weeks.slice(0, 5);
  const resumeDate = library.paused[book.id];
  const paused = book.status === "paused";
  const projectedFinish = projection.finish;
  const hasPace = pace.perDay > 0 && projectedFinish != null;

  // ---- the one line each folded group leads with ----
  const planSummary = book.pages_per_day
    ? `${book.pages_per_day} pp/day${book.end_date ? ` · ends ${shortDate(book.end_date)}` : ""}${upcoming ? ` · ${upcoming} ahead` : ""}`
    : upcoming
      ? `${upcoming} unfinished ${upcoming === 1 ? "block" : "blocks"} ahead`
      : "Not on the calendar yet";

  const insightsSummary = hasPace && projectedFinish
    ? `At ${ratePhrase(pace.perDay)} you finish ${shortDate(projectedFinish)}`
    : "No pace yet — tick a block or log a session";

  const sessionsSummary = sessions.length
    ? `${sessions.length} ${sessions.length === 1 ? "sitting" : "sittings"} · ${pace.pages} pp in ${pace.spanDays} days`
    : "Log what you actually read";

  const notesSummary = book.notes?.trim() ? "written" : "What stayed with you?";

  const detailsSummary = [
    `${total.toLocaleString()} pages`,
    library.series[book.id] || null,
    book.cover_url ? "cover set" : null,
    book.source_url ? "link set" : null,
  ].filter(Boolean).join(" · ");

  function commit<K extends keyof Book>(field: K, value: Book[K]) {
    if (book[field] === value) return;
    const changes: Partial<Book> = {};
    changes[field] = value;
    patch("books", book.id, changes);
  }

  function reschedule() {
    if (!planResult.valid) return;
    const created = scheduleBook(book.id, {
      startDate: plan.startDate,
      pagesPerDay: planResult.perDay,
      skipWeekdays: skipWeekdaysOf(plan.skipWeekends),
      replace: true,
    });
    if (created && paused) clearPause(book.id);
    toast({
      title: created ? "Plan updated" : "Nothing left to schedule",
      description: created
        ? `${created} ${created === 1 ? "block" : "blocks"} · ${planResult.perDay} pages a day · done by ${shortDate(planResult.finish)}`
        : "Every page is already read.",
      tone: created ? "success" : "default",
    });
  }

  function pause(date: string) {
    unscheduleBook(book.id, today);
    patch("books", book.id, { status: "paused" });
    pauseUntil(book.id, date);
    toast({
      title: `${book.title} is paused`,
      description: `Back on ${formatDate(date)}. ${upcoming ? `${upcoming} upcoming ${upcoming === 1 ? "block" : "blocks"} cleared.` : ""}`.trim(),
    });
  }

  function resume(from: string) {
    const start = from < today ? today : from;
    // The pace the plan editor is currently showing is the one the user can see,
    // so resuming honours it rather than a rate saved weeks ago.
    const perDay = planResult.valid ? planResult.perDay : (book.pages_per_day ?? 30);
    patch("books", book.id, { status: "reading" });
    clearPause(book.id);
    const created = scheduleBook(book.id, {
      startDate: start,
      pagesPerDay: perDay,
      skipWeekdays: skipWeekdaysOf(plan.skipWeekends),
      replace: true,
    });
    setPlan((p) => ({ ...p, startDate: start }));
    toast({
      title: created ? "Back on the calendar" : "Nothing left to schedule",
      description: created
        ? `${created} ${created === 1 ? "block" : "blocks"} from ${formatDate(start)} · ${perDay} pages a day`
        : "Every page is already read.",
      tone: created ? "success" : "default",
    });
  }

  return (
    <>
      <SheetBar
        closeLabel="Close book"
        onClose={onClose}
        actions={
          <SheetMenu label={`Actions for ${book.title}`}>
            {(close) => (
              <>
                {paused ? (
                  <MenuItem icon={PlayCircle} onClick={() => { resume(today); close(); }}>
                    Resume today
                  </MenuItem>
                ) : (
                  <MenuItem
                    icon={PauseCircle}
                    disabled={book.status === "finished"}
                    onClick={() => { setPausing(true); close(); }}
                  >
                    Pause until…
                  </MenuItem>
                )}
                <MenuItem
                  icon={CalendarX}
                  disabled={!upcoming}
                  onClick={() => { setConfirmClear(true); close(); }}
                >
                  Clear upcoming blocks
                </MenuItem>
                <MenuSeparator />
                <MenuItem icon={Trash2} danger onClick={() => { setConfirmDelete(true); close(); }}>
                  Delete book
                </MenuItem>
              </>
            )}
          </SheetMenu>
        }
      >
        <SheetColour color={book.color} label="Book colour" onChange={(color) => commit("color", color)} />

        <SheetStatus label={STATUS_LABEL[book.status]} menuClassName="w-[168px]">
          {(close) => (
            <>
              {STATUS_ORDER.map((s) => (
                <MenuItem
                  key={s}
                  checked={book.status === s}
                  onClick={() => {
                    // Pausing is a scheduling decision, so it asks for a date.
                    if (s === "paused" && book.status !== "paused") setPausing(true);
                    else if (s === "finished") recordReading(book.id, total);
                    else {
                      if (book.status === "paused") clearPause(book.id);
                      commit("status", s);
                    }
                    close();
                  }}
                >
                  {STATUS_LABEL[s]}
                </MenuItem>
              ))}
            </>
          )}
        </SheetStatus>
      </SheetBar>

      <SheetScroll>
        {/* ---- identity ---- */}
        <SheetIntro>
          <SheetName
            lead={
              // A 64px thumbnail: the words beside it are what the sheet is for.
              <div className="w-16">
                <BookCover
                  title={title}
                  tint={book.color}
                  coverUrl={book.cover_url}
                  dim={book.status === "paused" || book.status === "dropped"}
                />
              </div>
            }
          >
            <SheetTitle
              value={title}
              onChange={setTitle}
              onCommit={() => {
                const next = title.trim();
                if (next) commit("title", next);
                else setTitle(book.title);
              }}
              label="Book title"
              placeholder="Name this book"
            />
            <InlineInput
              aria-label="Author"
              placeholder="Author"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              onBlur={() => commit("author", author.trim() || null)}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="mt-0.5 text-[14px] text-ink-3"
            />

            {book.source_url && /^https?:\/\//i.test(book.source_url) && (
              <a
                href={book.source_url}
                target="_blank"
                rel="noopener noreferrer"
                // The kit's secondary button, as a link: it opens the book
                // elsewhere, and blue is kept for now and next.
                className={cn(
                  "relative mt-2 inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-control px-3 text-[13px] font-medium text-ink",
                  "transition-[background-color,transform] duration-150 hover:bg-control-hover active:translate-y-px",
                  "touch-hit [--touch-hit:-8px_-4px]",
                )}
              >
                <ExternalLink className="size-3.5" />
                Open to read
              </a>
            )}

            {/* How the book is filed, and how long it is. Each commits on blur
                like the title above, so there is nothing extra to save. Page
                count lived at the bottom of the sheet behind a disclosure,
                which made it read as uneditable; it belongs with the other
                facts about the book. */}
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              <InlineFacet
                label="Genre"
                value={genre}
                onChange={setGenre}
                onCommit={() => commit("genre", genre.trim() || null)}
                suggestions={facetValues(books, "genre")}
              />
              <InlineFacet
                label="Topic"
                value={topic}
                onChange={setTopic}
                onCommit={() => commit("topic", topic.trim() || null)}
                suggestions={facetValues(books, "topic")}
              />
              <InlineFacet
                label="Series"
                value={seriesName}
                onChange={setSeriesName}
                onCommit={() => commit("series", seriesName.trim() || null)}
                suggestions={facetValues(books, "series")}
              />
              <InlineFacet
                label="Pages"
                value={pages}
                onChange={setPages}
                onCommit={() => {
                  const n = Math.max(1, Math.round(Number(pages) || book.total_pages));
                  setPages(String(n));
                  if (n !== book.total_pages) commit("total_pages", n);
                }}
                numeric
              />
            </div>

            {library.series[book.id] && (
              <span className="mt-3 inline-flex h-6 items-center rounded-sm bg-hover px-1.5 text-[12px] text-ink-2">
                {library.series[book.id]}
              </span>
            )}
          </SheetName>

          {/* ---- paused: a state to come back from, not an alarm ---- */}
          {paused && (
            <SheetNotice
              icon={PauseCircle}
              title={
                resumeDate
                  ? resumeDate <= today
                    ? "Ready to pick back up"
                    : `Paused until ${formatDate(resumeDate)}`
                  : "Paused"
              }
              actions={
                <>
                  <Button size="sm" variant="primary" onClick={() => resume(today)}>
                    <PlayCircle className="size-3.5" />
                    Resume today
                  </Button>
                  {resumeDate && resumeDate > today && (
                    <Button size="sm" variant="secondary" onClick={() => resume(resumeDate)}>
                      Resume on {shortDate(resumeDate)}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setPausing(true)}>
                    Change date
                  </Button>
                </>
              }
            >
              {resumeDate && resumeDate > today
                ? `${daysPhrase(Math.max(0, diffDays(resumeDate, today)))} to go. Resuming re-lays the plan from that day.`
                : "Resuming re-lays the plan from the day you choose."}
            </SheetNotice>
          )}
        </SheetIntro>

        {/* ---- Reading: where you are, and moving the bookmark ---- */}
        <SheetSection
          storageKey="humoyun.books.sheet.reading"
          label="Reading"
          summary={`Page ${read.toLocaleString()} of ${total.toLocaleString()}`}
          defaultOpen
        >
          {/* The sheet's one big number, with the bookmark it stands for. */}
          <div className="flex items-baseline gap-3">
            <p className="display-serif text-[32px] leading-none text-ink tnum">{pct}%</p>
            <p className="text-[14px] text-ink-3 tnum">
              page {read.toLocaleString()} of {total.toLocaleString()}
            </p>
          </div>
          <Progress value={read} max={total} height={2} className="mt-3" />

          <div className="mt-4 flex items-end gap-2">
            <Field label="I'm on page" className="w-[132px]">
              <NumberField
                label="Current page"
                value={pageDraft}
                min={0}
                max={total}
                step={10}
                onChange={setPageDraft}
              />
            </Field>
            <Button
              size="sm"
              variant={pageDraft === read ? "secondary" : "primary"}
              disabled={pageDraft === read}
              onClick={() => {
                recordReading(book.id, pageDraft);
                toast({
                  title: pageDraft >= total ? "Finished — nice." : `Bookmark moved to p.${pageDraft}`,
                  tone: "success",
                });
              }}
            >
              Save
            </Button>
            {book.status !== "finished" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => { recordReading(book.id, total); toast({ title: "Marked as finished", tone: "success" }); }}
              >
                <Check className="size-3.5" />
                Finish
              </Button>
            )}
          </div>

          {/* A finished book has one question left, so it is asked here. */}
          {book.status === "finished" && (
            <div className="mt-4 flex items-center gap-3">
              <RatingStars value={book.rating} onChange={(r) => commit("rating", r)} />
              <span className="text-[13px] text-ink-3">
                {book.rating ? `${book.rating} of 5` : "Not rated"}
              </span>
            </div>
          )}

          <SheetSubsection
            storageKey="humoyun.books.sheet.sessions"
            label="Sessions"
            summary={sessionsSummary}
          >
            <SessionLog book={book} sessions={sessions} weekStart={weekStart} />
          </SheetSubsection>
        </SheetSection>

        {/* ---- Plan: the calendar side of this book ---- */}
        <SheetSection
          storageKey="humoyun.books.sheet.plan"
          label="Plan"
          summary={planSummary}
        >
          <PlanEditor
            draft={plan}
            onChange={setPlan}
            totalPages={total}
            currentPage={read}
            weekStart={weekStart}
          />

          {/* One-tap adjustments: the kit's smallest secondary button. */}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {plan.startDate !== today && (
              <Button size="xs" variant="secondary" onClick={() => setPlan((p) => ({ ...p, startDate: today }))}>
                Start today
              </Button>
            )}
            {pace.perDay >= 1 && plan.mode === "rate" && Math.round(pace.perDay) !== plan.pagesPerDay && (
              <Button size="xs" variant="secondary" onClick={() => setPlan((p) => ({ ...p, pagesPerDay: Math.round(pace.perDay) }))}>
                <Gauge className="size-3" aria-hidden />
                Match my real pace ({Math.round(pace.perDay)} pp/day)
              </Button>
            )}
            {book.pages_per_day != null && plan.mode === "rate" && book.pages_per_day !== plan.pagesPerDay && (
              <Button size="xs" variant="secondary" onClick={() => setPlan((p) => ({ ...p, pagesPerDay: book.pages_per_day as number }))}>
                Back to {book.pages_per_day} pp/day
              </Button>
            )}
          </div>

          {planResult.valid && (
            <PlanPreview
              diff={diff}
              summary={diffSummary(diff)}
              label={rangeLabel}
              words={{ changed: "Pages change", recut: "days re-paged", kept: "finished" }}
              className="mt-3"
            />
          )}

          <div className="mt-3 flex items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={!planResult.valid || (!diff.touched && !!blocks.length)}
              onClick={reschedule}
            >
              {upcoming ? "Apply changes" : "Schedule"}
            </Button>
            {!!upcoming && (
              <Button size="sm" variant="ghost" onClick={() => setConfirmClear(true)}>
                Clear {upcoming} upcoming
              </Button>
            )}
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
            Applying replaces every unfinished block from {shortDate(plan.startDate)} onward. Blocks you
            have already ticked off stay put.
          </p>

          <SheetSubsection
            storageKey="humoyun.books.sheet.blocks"
            label="Reading blocks"
            summary={blocks.length
              ? `${doneBlocks} of ${blocks.length} done · ${weeks.length} ${weeks.length === 1 ? "week" : "weeks"}`
              : "Nothing on the calendar yet"}
          >
            {weeks.length === 0 ? (
              <p className="text-[14px] leading-relaxed text-ink-3">
                No blocks on the calendar yet. Pick a pace above and hit Schedule — Qalamchi will lay
                them out day by day.
              </p>
            ) : (
              <div className="space-y-4">
                {visibleWeeks.map((w) => (
                  <div key={w.start || "unscheduled"}>
                    {/* A small ledger per week: a 12px group label over its
                        rows, rules between them, no box around them. */}
                    <div className="flex h-8 items-baseline justify-between gap-2 border-b border-line pt-2">
                      <span className="text-[12px] text-ink-3">
                        {w.start ? `Week of ${shortDate(w.start)}` : "Unscheduled"}
                      </span>
                      <span className="text-[12px] text-ink-3 tnum">
                        {w.done}/{w.items.length} · {w.pages} pp
                      </span>
                    </div>
                    <div className="divide-y divide-line-soft">
                      {w.items.map((t) => {
                        const isToday = t.date === today;
                        const done = t.status === "done";
                        return (
                          <div
                            key={t.id}
                            className={cn(
                              "-mx-1.5 flex min-h-10 items-center gap-3 px-1.5 transition-colors",
                              // Today's block is the one reading that is now.
                              isToday && !done && "rounded-sm bg-selected",
                            )}
                          >
                            <Checkbox
                              size="sm"
                              checked={done}
                              onChange={() => toggleTask(t.id)}
                              label={done ? `Mark ${t.title} as not done` : `Mark ${t.title} as done`}
                            />
                            <span
                              className={cn(
                                "w-[92px] shrink-0 text-[14px] tnum",
                                done ? "text-ink-3" : isToday ? "font-medium text-accent" : "text-ink",
                              )}
                            >
                              {t.date ? formatDate(t.date) : "No date"}
                            </span>
                            <span className={cn("flex-1 truncate text-[14px] tnum", done ? "text-ink-3" : "text-ink-2")}>
                              {t.page_from != null && t.page_to != null ? `p.${t.page_from}–${t.page_to}` : t.title}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {weeks.length > visibleWeeks.length && (
                  <Button size="sm" variant="ghost" className="w-full" onClick={() => setShowAllWeeks(true)}>
                    Show all {weeks.length} weeks
                  </Button>
                )}
              </div>
            )}
          </SheetSubsection>
        </SheetSection>

        {/* ---- Insights: the projection, and the evidence behind it ---- */}
        <SheetSection
          storageKey="humoyun.books.sheet.insights"
          label="Insights"
          summary={insightsSummary}
        >
          {hasPace ? (
            <p className="text-[12.5px] leading-relaxed text-ink-3 tnum">
                {pace.activeDays} {pace.activeDays === 1 ? "day" : "days"} read out of the last {pace.spanDays}
                {pace.minutesPerPage ? ` · ${Math.round(pace.minutesPerPage * 10) / 10} min a page` : ""}
                {pace.lastRead ? ` · last read ${friendlyDate(pace.lastRead).toLowerCase()}` : ""}
                {projection.vsPlan != null && (
                  projection.vsPlan === 0
                    ? " · dead on the plan"
                    : projection.vsPlan > 0
                      ? ` · ${daysPhrase(projection.vsPlan)} ahead of the plan`
                      : ` · ${daysPhrase(projection.vsPlan)} behind the plan`
              )}
            </p>
          ) : (
            <p className="text-[13.5px] leading-relaxed text-ink-3">
              Tick a reading block or log a session, and a real finish date appears here — one built
              on what you read, not what you planned.
            </p>
          )}

          {/* Renders nothing until this book has a day worth drawing. */}
          <BookCalendarStrip
            className="mt-4"
            blocks={blocks}
            readDays={history}
            weekStart={weekStart}
            onToggle={(t) => toggleTask(t.id)}
          />
        </SheetSection>

        {/* ---- The verdict: one field on the book, not a note ---- */}
        <SheetSection
          storageKey="humoyun.books.sheet.notes"
          label="Verdict"
          summary={notesSummary}
        >
          <AutoTextarea
            aria-label="Verdict"
            value={notes}
            onChange={setNotes}
            onBlur={() => commit("notes", notes.trim() || null)}
            minRows={3}
            placeholder="What stayed with you?"
            className={cn(
              "rounded-md border border-line-strong bg-raised px-3 py-2 text-[14px] text-ink placeholder:text-ink-4",
              FIELD_FOCUS,
            )}
          />
        </SheetSection>

        {/* ---- Details ---- */}
        <SheetSection
          storageKey="humoyun.books.sheet.details"
          label="Details"
          summary={detailsSummary}
        >
          <div className="grid grid-cols-[132px_minmax(0,1fr)] gap-3">
            <Field label="Total pages">
              <NumberField
                label="Total pages"
                value={total}
                min={1}
                max={20000}
                step={10}
                onChange={(v) => commit("total_pages", Math.max(1, v))}
              />
            </Field>
            <Field label="Series" hint="optional">
              <SuggestInput
                label="Series or collection"
                placeholder="The Lord of the Rings"
                value={series}
                suggestions={seriesNames(library.series)}
                onChange={setSeriesDraft}
                onCommit={(v) => {
                  if (v.trim() !== (library.series[book.id] ?? "")) setSeries(book.id, v);
                }}
              />
            </Field>
          </div>
          <Field label="Cover image" hint="optional" className="mt-3">
            <Input
              aria-label="Cover image URL"
              placeholder="https://…"
              value={cover}
              onChange={(e) => setCover(e.target.value)}
              onBlur={() => commit("cover_url", cover.trim() || null)}
            />
          </Field>
          <Field label="Read online" hint="PDF or library link" className="mt-3">
            <Input
              aria-label="Link to read the book"
              placeholder="https://archive.org/…"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              onBlur={() => commit("source_url", source.trim() || null)}
            />
          </Field>
        </SheetSection>
      </SheetScroll>

      <PauseDialog
        open={pausing}
        onClose={() => setPausing(false)}
        onConfirm={pause}
        bookTitle={book.title}
        upcoming={upcoming}
        initialDate={resumeDate}
        weekStart={weekStart}
      />

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => {
          unscheduleBook(book.id, today);
          toast({ title: "Upcoming blocks cleared", description: `${book.title} is off the calendar from today.` });
        }}
        title="Clear upcoming blocks?"
        description={`${upcoming} unfinished reading ${upcoming === 1 ? "block" : "blocks"} from today onward will be removed. Ticked-off blocks stay.`}
        confirmLabel="Clear"
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          removeWhere("tasks", (t) => t.book_id === book.id);
          remove("books", book.id);
          forgetBook(book.id);
          toast({ title: "Book deleted", description: `${book.title}, its blocks, sessions and highlights are gone.` });
          onClose();
        }}
        title={`Delete ${book.title}?`}
        description="The book, every reading block it put on your calendar, and its sessions and highlights will be removed. This cannot be undone."
      />
    </>
  );
}

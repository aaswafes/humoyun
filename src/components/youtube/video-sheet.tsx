"use client";

import * as React from "react";
import {
  ArrowRight, CalendarRange, CalendarX, Check, ChevronDown, Dot, Gauge,
  Minus, MoreHorizontal, Palette, Plus, Trash2, X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, formatDate, formatDuration, friendlyDate, startOfWeek, todayISO } from "@/lib/date";
import { MEDIA_KIND_LABELS, type Media, type Task } from "@/lib/types";
import {
  AutoTextarea, Button, Checkbox, FIELD_FOCUS, IconButton, InlineInput, Input, SectionLabel,
  Segmented,
} from "@/components/ui/primitives";
import { Toggle, VisuallyHidden } from "@/components/ui/form";
import { Fold } from "@/components/ui/fold";
import {
  ConfirmDialog, MenuItem, MenuSeparator, Popover, Sheet, TintPicker, SheetMaximize,
} from "@/components/ui/overlays";
import { MediaCover } from "@/components/watch/media-cover";
import {
  DateField, Field, InlineFacet, NumberField, RatingStars,
} from "@/components/watch/watch-fields";
import {
  computeWatchPlan, diffWatchPlan, projectWatchBlocks, shortDate, skipWeekdaysOf,
  watchDiffSummary,
  type WatchDiff, type WatchDiffKind, type WatchDiffRow, type WatchPlanDraft, type WatchPlanMode,
} from "@/components/watch/watch-plan";
import { youtubeFacetValues } from "./youtube-facets";
import { videoRangeLabel, videoRateLabel, youtubePlanSentence } from "./youtube-plan";
import { VideoLog } from "./video-log";
import { OpenOnYoutube } from "./youtube-link";
import { normalizeUrl, urlHint } from "./youtube-url";

type MediaStatus = Media["status"];

const STATUS_ORDER: MediaStatus[] = ["watching", "planned", "paused", "finished", "dropped"];

// A dot never carries the state on its own — the label sits right beside it —
// so it stays grey: ink for the title you are on, quieter greys for the rest.
// The accent is kept for now and next, and a status is neither.
const STATUS_DOT: Record<MediaStatus, string> = {
  watching: "var(--ink)",
  planned: "var(--ink-3)",
  finished: "var(--ink-3)",
  paused: "var(--ink-4)",
  dropped: "var(--ink-4)",
};

/** A single video is watched, not finished. The rest read the same either way. */
function statusLabel(status: MediaStatus, single: boolean): string {
  if (status === "finished") return single ? "Watched" : "Finished";
  if (status === "watching") return "Watching";
  if (status === "planned") return "Planned";
  if (status === "paused") return "Paused";
  return "Dropped";
}

/** One group of the sheet: a rule, a 44px fold row with its summary, and room. */
function Group({
  storageKey, label, summary, defaultOpen, children,
}: {
  storageKey: string;
  label: string;
  summary: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Fold
      storageKey={storageKey}
      label={label}
      summary={summary}
      defaultOpen={defaultOpen}
      inset
      className="border-t border-line-soft"
      bodyClassName="pb-5 pt-1"
    >
      {children}
    </Fold>
  );
}

/** A fold inside a group — spacing and a rule, never a second card. */
function SubGroup({
  storageKey, label, summary, children,
}: {
  storageKey: string;
  label: string;
  summary: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Fold
      storageKey={storageKey}
      label={label}
      summary={summary}
      className="mt-4 border-t border-line-soft"
      bodyClassName="pb-1 pt-1"
    >
      {children}
    </Fold>
  );
}

// =========================================================
export function VideoSheet({ mediaId, onClose }: { mediaId: string; onClose: () => void }) {
  const item = useStore((s) => s.media.find((m) => m.id === mediaId) ?? null);

  return (
    <Sheet open={!!item} onClose={onClose} width={470} resizeKey="video">
      {item && <VideoSheetBody key={item.id} item={item} onClose={onClose} />}
    </Sheet>
  );
}

function VideoSheetBody({ item, onClose }: { item: Media; onClose: () => void }) {
  const media = useStore((s) => s.media);
  const tasks = useStore((s) => s.tasks);
  const patch = useStore((s) => s.patch);
  const remove = useStore((s) => s.remove);
  const removeWhere = useStore((s) => s.removeWhere);
  const toggleTask = useStore((s) => s.toggleTask);
  const scheduleMedia = useStore((s) => s.scheduleMedia);
  const unscheduleMedia = useStore((s) => s.unscheduleMedia);
  const logWatch = useStore((s) => s.logWatch);
  const toast = useStore((s) => s.toast);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);

  const today = todayISO();
  const total = Math.max(1, item.total_episodes);
  const seen = Math.max(0, Math.min(item.current_episode, total));
  const pct = Math.round((seen / total) * 100);

  /** The one fact the whole surface bends around. */
  const single = total <= 1;

  // ---- local drafts: text commits on blur, numbers follow the store ----
  const [title, setTitle] = React.useState(item.title);
  const [channel, setChannel] = React.useState(item.channel ?? "");
  const [url, setUrl] = React.useState(item.url ?? "");
  const [genre, setGenre] = React.useState(item.genre ?? "");
  const [topic, setTopic] = React.useState(item.topic ?? "");
  const [seriesName, setSeriesName] = React.useState(item.series ?? "");
  const [videosField, setVideosField] = React.useState(String(item.total_episodes));
  const [runtimeField, setRuntimeField] = React.useState(
    item.runtime_min == null ? "" : String(item.runtime_min));
  const [cover, setCover] = React.useState(item.cover_url ?? "");
  const [notes, setNotes] = React.useState(item.notes ?? "");
  const [videoDraft, setVideoDraft] = React.useState(seen);
  const [seenVideo, setSeenVideo] = React.useState(seen);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [showAllWeeks, setShowAllWeeks] = React.useState(false);

  // Ticking a block advances the bookmark — the "on video" field has to follow.
  if (seenVideo !== seen) {
    setSeenVideo(seen);
    setVideoDraft(seen);
  }

  const [plan, setPlan] = React.useState<WatchPlanDraft>(() => ({
    mode: "perDay",
    startDate: today,
    perDay: item.episodes_per_day ?? 1,
    endDate: item.end_date && item.end_date > today ? item.end_date : addDays(today, 14),
    skipWeekends: false,
  }));
  const planResult = computeWatchPlan(plan, total, seen);

  // ---- blocks, grouped by week ----
  const blocks = React.useMemo(
    () => tasks
      .filter((t) => t.media_id === item.id && t.kind === "watching")
      .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999")),
    [tasks, item.id],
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
      videos: items.reduce(
        (n, t) => n + Math.max(0, (t.episode_to ?? 0) - (t.episode_from ?? 0) + 1), 0),
    }));
  }, [blocks, weekStart]);

  // ---- what the reschedule would do ----
  const projected = React.useMemo(
    () => projectWatchBlocks(plan, total, seen), [plan, total, seen]);
  const diff = React.useMemo(
    () => diffWatchPlan(blocks, projected, plan.startDate), [blocks, projected, plan.startDate]);

  const pending = blocks.filter((t) => t.status !== "done" && (t.date ?? "") >= today);
  const upcoming = pending.length;
  // A single video hides the whole plan panel, so the sheet has to say
  // somewhere that an evening is already booked for it.
  const nextBlock = pending[0] ?? null;
  const doneBlocks = blocks.filter((t) => t.status === "done").length;
  const visibleWeeks = showAllWeeks ? weeks : weeks.slice(0, 5);
  const watched = seen >= total;
  const linkHint = urlHint(url);

  // ---- the one line each folded group leads with ----
  const progressSummary = single
    ? watched ? "Watched" : "Not watched yet"
    : `video ${seen} of ${total}`;

  const planSummary = item.episodes_per_day
    ? `${videoRateLabel(item.episodes_per_day)}${item.end_date ? ` · ends ${shortDate(item.end_date)}` : ""}${upcoming ? ` · ${upcoming} ahead` : ""}`
    : upcoming
      ? `${upcoming} unfinished ${upcoming === 1 ? "block" : "blocks"} ahead`
      : "Not on the calendar yet";

  const notesSummary = [
    item.rating ? `${item.rating} of 5` : null,
    item.notes?.trim() ? "your verdict written" : null,
  ].filter(Boolean).join(" · ") || "Rate it, and say what stayed with you";

  // The single video's length is already stated, editable, in the header —
  // repeating it here would be the same number said twice.
  const detailsSummary = single
    ? item.cover_url ? "Thumbnail set" : "Add a thumbnail image"
    : [
        item.runtime_min ? `${formatDuration(item.runtime_min)} a video` : "No video length set",
        item.cover_url ? "thumbnail set" : null,
      ].filter(Boolean).join(" · ");

  function commit<K extends keyof Media>(field: K, value: Media[K]) {
    if (item[field] === value) return;
    const changes: Partial<Media> = {};
    changes[field] = value;
    patch("media", item.id, changes);
  }

  function commitVideos() {
    const n = Math.max(1, Math.round(Number(videosField) || item.total_episodes));
    setVideosField(String(n));
    if (n === item.total_episodes) return;
    // Shrinking a playlist below the bookmark would leave "video 20 of 12" on screen.
    patch("media", item.id, {
      total_episodes: n,
      ...(item.current_episode > n ? { current_episode: n } : {}),
    });
  }

  function commitRuntime() {
    const raw = runtimeField.trim();
    const n = raw === "" ? null : Math.max(0, Math.round(Number(raw) || 0));
    const next = n && n > 0 ? n : null;
    setRuntimeField(next == null ? "" : String(next));
    commit("runtime_min", next);
  }

  /** A link never blocks anything — it is tidied on the way in and saved as typed. */
  function commitUrl() {
    const next = normalizeUrl(url);
    setUrl(next ?? "");
    commit("url", next);
  }

  function apply() {
    if (!planResult.valid) return;
    const created = scheduleMedia(item.id, {
      startDate: plan.startDate,
      episodesPerDay: planResult.perDay,
      skipWeekdays: skipWeekdaysOf(plan.skipWeekends),
      replace: true,
    });
    toast({
      title: created ? "Plan updated" : "Nothing left to schedule",
      description: created
        ? `${created} ${created === 1 ? "block" : "blocks"} · ${videoRateLabel(planResult.perDay)} · done by ${shortDate(planResult.endDate)}`
        : "Every video is watched.",
      tone: created ? "success" : "default",
    });
  }

  /** A single video never gets a pace — it gets an evening. */
  function watchToday() {
    const created = scheduleMedia(item.id, { startDate: today, replace: true });
    toast({
      title: created ? "On today" : "Nothing to schedule",
      description: created
        ? `${item.title} is on your calendar for today.`
        : "You have already watched it.",
      tone: created ? "success" : "default",
    });
  }

  return (
    <>
      <header className="flex h-[var(--topbar-h)] shrink-0 items-center gap-2 px-3 hairline-b">
        <SectionLabel className="flex-1 truncate">{MEDIA_KIND_LABELS[item.kind]}</SectionLabel>

        <Popover
          align="end"
          className="w-[210px]"
          trigger={<IconButton label="Video options" size="sm"><MoreHorizontal /></IconButton>}
        >
          {(close) => (
            <>
              <MenuItem
                icon={CalendarX}
                disabled={!upcoming}
                onClick={() => { setConfirmClear(true); close(); }}
              >
                Clear upcoming blocks
              </MenuItem>
              <MenuSeparator />
              <MenuItem icon={Trash2} danger onClick={() => { setConfirmDelete(true); close(); }}>
                Delete {single ? "video" : "playlist"}
              </MenuItem>
            </>
          )}
        </Popover>

        <SheetMaximize size="sm" />
        <IconButton label="Close" size="sm" onClick={onClose}><X /></IconButton>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto pb-10">
        {/* ---- identity ---- */}
        <div className="flex gap-4 px-5 pb-5 pt-4 max-md:px-4">
          <div className="w-[112px] shrink-0">
            {/* The draft title, so the thumbnail keeps up while you retype it. */}
            <MediaCover item={{ ...item, title }} />
          </div>

          <div className="min-w-0 flex-1">
            <InlineInput
              aria-label="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                const next = title.trim();
                if (next) commit("title", next);
                else setTitle(item.title);
              }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="text-[18px] font-semibold tracking-[-0.01em] text-ink"
            />
            <InlineInput
              aria-label="Channel"
              placeholder="Channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              onBlur={() => commit("channel", channel.trim() || null)}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
              className="mt-0.5 text-[14px] text-ink-3"
            />

            {/* How the video is filed, and how long it is. Each commits on blur
                like the title above, so there is nothing extra to save — and
                nothing editable hidden behind a disclosure. */}
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              <InlineFacet
                label="Genre"
                value={genre}
                onChange={setGenre}
                onCommit={() => commit("genre", genre.trim() || null)}
                suggestions={youtubeFacetValues(media, "genre")}
              />
              <InlineFacet
                label="Topic"
                value={topic}
                onChange={setTopic}
                onCommit={() => commit("topic", topic.trim() || null)}
                suggestions={youtubeFacetValues(media, "topic")}
              />
              <InlineFacet
                label="Series"
                value={seriesName}
                onChange={setSeriesName}
                onCommit={() => commit("series", seriesName.trim() || null)}
                suggestions={youtubeFacetValues(media, "series")}
              />
              {single ? (
                <InlineFacet
                  label="Length"
                  value={runtimeField}
                  onChange={setRuntimeField}
                  onCommit={commitRuntime}
                  numeric
                  placeholder="min"
                />
              ) : (
                <InlineFacet
                  label="Videos"
                  value={videosField}
                  onChange={setVideosField}
                  onCommit={commitVideos}
                  numeric
                />
              )}
            </div>

            {/* The link is the point of a YouTube shelf, so it is editable in
                plain sight rather than filed under Details. */}
            <div className="mt-2">
              <InlineFacet
                label="Link"
                value={url}
                onChange={setUrl}
                onCommit={commitUrl}
                placeholder="https://youtube.com/watch?v=…"
              />
              {linkHint && <p className="mt-0.5 text-[12px] text-ink-3">{linkHint}</p>}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <Popover
                className="w-[168px]"
                trigger={
                  <button
                    type="button"
                    className={SHEET_CHIP}
                  >
                    <span aria-hidden className="size-1.5 rounded-full" style={{ background: STATUS_DOT[item.status] }} />
                    {statusLabel(item.status, single)}
                    <ChevronDown className="size-3.5 text-ink-3" aria-hidden />
                  </button>
                }
              >
                {(close) => (
                  <>
                    {STATUS_ORDER.map((s) => (
                      <MenuItem
                        key={s}
                        checked={item.status === s}
                        onClick={() => {
                          // Finishing is a progress fact, not a label — it has to
                          // move the bookmark or the two disagree.
                          if (s === "finished") logWatch(item.id, total);
                          else commit("status", s);
                          close();
                        }}
                      >
                        {statusLabel(s, single)}
                      </MenuItem>
                    ))}
                  </>
                )}
              </Popover>

              <Popover
                className="w-auto"
                trigger={
                  <button
                    type="button"
                    aria-label="Colour"
                    className={cn(`tint-${item.color}`, SHEET_CHIP)}
                  >
                    <Palette className="size-3.5 text-ink-3" aria-hidden />
                    <span aria-hidden className="size-2 rounded-full" style={{ background: "var(--tint)" }} />
                  </button>
                }
              >
                <TintPicker value={item.color} onChange={(t) => { if (t) commit("color", t); }} />
              </Popover>

              {item.url && (
                <OpenOnYoutube url={item.url} title={item.title} tone="pill" className="h-[24px]" />
              )}
            </div>
          </div>
        </div>

        {/* ---- Progress: one video answers yes or no, a playlist counts ---- */}
        <Group
          storageKey="humoyun.youtube.sheet.progress"
          label="Progress"
          summary={progressSummary}
          defaultOpen
        >
          {single ? (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Seen it?" plain>
                  <Segmented<"yes" | "no">
                    value={watched ? "yes" : "no"}
                    onChange={(v) => {
                      logWatch(item.id, v === "yes" ? 1 : 0);
                      toast({
                        title: v === "yes" ? "Marked as watched" : "Back on the list",
                        tone: v === "yes" ? "success" : "default",
                      });
                    }}
                    options={[
                      { value: "yes", label: "Watched" },
                      { value: "no", label: "Not yet" },
                    ]}
                  />
                </Field>

                {!watched && !upcoming && (
                  <Button size="sm" variant="secondary" onClick={watchToday}>
                    Put it on today
                  </Button>
                )}
              </div>

              {!watched && nextBlock?.date && (
                <p className="mt-3 text-[13px] text-ink-3 tnum">
                  On your calendar for {friendlyDate(nextBlock.date).toLowerCase()}.
                </p>
              )}
            </>
          ) : (
            <>
              <p className="display-serif text-[32px] leading-none text-ink tnum">{pct}%</p>

              <div className="mt-4 flex items-end gap-2">
                <Field label="I'm on video" className="w-[136px]">
                  <NumberField
                    label="Current video"
                    value={videoDraft}
                    min={0}
                    max={total}
                    step={1}
                    onChange={setVideoDraft}
                  />
                </Field>
                <Button
                  size="sm"
                  variant={videoDraft === seen ? "secondary" : "primary"}
                  disabled={videoDraft === seen}
                  onClick={() => {
                    logWatch(item.id, videoDraft);
                    toast({
                      title: videoDraft >= total ? "Finished — nice." : `Now on video ${videoDraft}`,
                      tone: "success",
                    });
                  }}
                >
                  Save
                </Button>
                {item.status !== "finished" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      logWatch(item.id, total);
                      toast({ title: "Marked as finished", tone: "success" });
                    }}
                  >
                    <Check className="size-3.5" />
                    Finish
                  </Button>
                )}
              </div>
            </>
          )}

          <VideoLog item={item} />
        </Group>

        {/* ---- Plan: videos a day, the way a series gets episodes a day.
                A single video is one sitting, so there is nothing to decide. ---- */}
        {!single && (
          <Group
            storageKey="humoyun.youtube.sheet.plan"
            label="Plan"
            summary={planSummary}
          >
            <div className="space-y-3">
              <Segmented<WatchPlanMode>
                value={plan.mode}
                onChange={(mode) => setPlan((p) => ({ ...p, mode }))}
                options={[
                  { value: "perDay", label: <span className="inline-flex items-center gap-1.5"><Gauge className="size-3.5" />Videos per day</span> },
                  { value: "finishBy", label: <span className="inline-flex items-center gap-1.5"><CalendarRange className="size-3.5" />Finish by</span> },
                ]}
                className="w-full [&>button]:flex-1"
              />

              <div className="grid grid-cols-2 gap-3">
                <Field label="Start">
                  <DateField
                    label="Start date"
                    value={plan.startDate}
                    weekStart={weekStart}
                    onChange={(startDate) => setPlan((p) => ({ ...p, startDate }))}
                  />
                </Field>

                {plan.mode === "perDay" ? (
                  <Field label="Pace">
                    <NumberField
                      label="Videos per day"
                      value={plan.perDay}
                      min={1}
                      max={100}
                      step={1}
                      suffix="vid"
                      onChange={(perDay) => setPlan((p) => ({ ...p, perDay }))}
                    />
                  </Field>
                ) : (
                  <Field label="Finish by">
                    <DateField
                      label="Finish date"
                      value={plan.endDate}
                      weekStart={weekStart}
                      onChange={(endDate) => setPlan((p) => ({ ...p, endDate }))}
                    />
                  </Field>
                )}
              </div>

              <Toggle
                label="Skip weekends"
                description="Watch blocks land Monday to Friday only."
                checked={plan.skipWeekends}
                onChange={(skipWeekends) => setPlan((p) => ({ ...p, skipWeekends }))}
              />

              {/* A working plan is information, not an announcement — only a plan
                  that cannot be scheduled earns a colour. */}
              <p
                className={cn(
                  "rounded-md bg-hover px-2.5 py-2 text-[13.5px] leading-relaxed tnum",
                  planResult.valid ? "text-ink-2" : "text-warn",
                )}
                aria-live="polite"
              >
                {youtubePlanSentence(plan, planResult)}
              </p>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {plan.startDate !== today && (
                <QuickChip onClick={() => setPlan((p) => ({ ...p, startDate: today }))}>
                  Start today
                </QuickChip>
              )}
              {item.episodes_per_day != null && plan.mode === "perDay"
                && item.episodes_per_day !== plan.perDay && (
                <QuickChip onClick={() => setPlan((p) => ({ ...p, perDay: item.episodes_per_day as number }))}>
                  Back to {videoRateLabel(item.episodes_per_day)}
                </QuickChip>
              )}
            </div>

            {planResult.valid && <VideoDiffView diff={diff} className="mt-3" />}

            <div className="mt-3 flex items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                disabled={!planResult.valid || (!diff.touched && !!blocks.length)}
                onClick={apply}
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

            <SubGroup
              storageKey="humoyun.youtube.sheet.blocks"
              label="Watch blocks"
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
                      <div className="flex h-8 items-baseline justify-between gap-2 border-b border-line pt-2">
                        <span className="text-[12px] text-ink-3">
                          {w.start ? `Week of ${shortDate(w.start)}` : "Unscheduled"}
                        </span>
                        <span className="text-[12px] text-ink-3 tnum">
                          {w.done}/{w.items.length} · {w.videos} vid
                        </span>
                      </div>
                      <div className="divide-y divide-line-soft">
                        {w.items.map((t) => {
                          const isToday = t.date === today;
                          const done = t.status === "done";
                          const range = t.episode_from != null && t.episode_to != null
                            ? { from: t.episode_from, to: t.episode_to }
                            : null;
                          return (
                            <div
                              key={t.id}
                              className={cn(
                                "-mx-1.5 flex min-h-10 items-center gap-3 px-1.5 transition-colors",
                                // Today's block is the one "now" in this list.
                                isToday && !done && "rounded-sm bg-selected",
                              )}
                            >
                              <Checkbox
                                size="sm"
                                checked={done}
                                onChange={() => toggleTask(t.id)}
                                label={done ? `Mark ${t.title} as not watched` : `Mark ${t.title} as watched`}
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
                                {range ? videoRangeLabel(range) : t.title}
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
            </SubGroup>
          </Group>
        )}

        {/* ---- Notes: the verdict, and the stars ---- */}
        <Group
          storageKey="humoyun.youtube.sheet.notes"
          label="Notes"
          summary={notesSummary}
        >
          <div className="flex items-center gap-3">
            <RatingStars value={item.rating} onChange={(r) => commit("rating", r)} />
            <span className="text-[13px] text-ink-3 tnum">
              {item.rating ? `${item.rating} of 5` : "Not rated"}
            </span>
          </div>

          <div className="mt-4">
            <AutoTextarea
              aria-label="Notes"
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
          </div>
        </Group>

        {/* ---- Details ---- */}
        <Group
          storageKey="humoyun.youtube.sheet.details"
          label="Details"
          summary={detailsSummary}
        >
          {!single && (
            <Field label="Each video" hint="optional" className="w-[168px]">
              <NumberField
                label="Minutes per video"
                value={item.runtime_min ?? 0}
                min={0}
                max={600}
                step={5}
                suffix="min"
                onChange={(v) => commit("runtime_min", v > 0 ? v : null)}
              />
            </Field>
          )}
          <Field label="Thumbnail image" hint="optional" className={single ? "" : "mt-3"}>
            <Input
              aria-label="Thumbnail image URL"
              placeholder="https://…"
              value={cover}
              onChange={(e) => setCover(e.target.value)}
              onBlur={() => commit("cover_url", cover.trim() || null)}
            />
          </Field>
        </Group>
      </div>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => {
          unscheduleMedia(item.id, today);
          toast({
            title: "Upcoming blocks cleared",
            description: `${item.title} is off the calendar from today.`,
          });
        }}
        title="Clear upcoming blocks?"
        description={`${upcoming} unfinished watch ${upcoming === 1 ? "block" : "blocks"} from today onward will be removed. Ticked-off blocks stay.`}
        confirmLabel="Clear"
      />

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          removeWhere("tasks", (t) => t.media_id === item.id);
          remove("media", item.id);
          toast({
            title: "Deleted",
            description: `${item.title} and every watch block it put on your calendar are gone.`,
          });
          onClose();
        }}
        title={`Delete ${item.title}?`}
        description="The video and every watch block it put on your calendar will be removed. This cannot be undone."
      />
    </>
  );
}

/** Small one-tap plan adjustment: the kit's smallest secondary button. */
function QuickChip({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <Button size="xs" variant="secondary" onClick={onClick}>
      {children}
    </Button>
  );
}

/** The status and colour triggers under the title: small secondary controls. */
const SHEET_CHIP = cn(
  "relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md bg-control px-2.5 touch-hit",
  "text-[13px] font-medium text-ink transition-[background-color,transform] duration-150",
  "hover:bg-control-hover active:translate-y-px",
);


// =========================================================
// The live before/after for a reschedule, rendered under the plan controls so
// the calendar damage is visible while the pace is still being dialled in.
// =========================================================
const PREVIEW_ROWS = 7;

const KIND_META: Record<WatchDiffKind, {
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  verb: string;
}> = {
  added:   { icon: Plus,       tone: "text-ink",     verb: "New block" },
  removed: { icon: Minus,      tone: "text-ink-3",   verb: "Block removed" },
  changed: { icon: ArrowRight, tone: "text-ink-2",   verb: "Videos change" },
  same:    { icon: Dot,        tone: "text-ink-3",   verb: "Unchanged" },
};

function DiffChip({ n, mark, word, tone }: { n: number; mark: string; word: string; tone: string }) {
  if (!n) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[13px] font-medium tnum", tone)}>
      <span aria-hidden>{mark}</span>
      <span aria-hidden>{n}</span>
      <VisuallyHidden>{`${n} ${word}`}</VisuallyHidden>
    </span>
  );
}

function DiffRow({ row, divided }: { row: WatchDiffRow; divided: boolean }) {
  const meta = KIND_META[row.kind];
  const Icon = meta.icon;
  return (
    <div className={cn("flex min-h-8 items-center gap-2 px-3", divided && "border-t border-line-soft")}>
      <Icon className={cn("size-3 shrink-0", meta.tone)} aria-hidden />
      <VisuallyHidden>{`${meta.verb}. `}</VisuallyHidden>
      <span className={cn("w-[78px] shrink-0 text-[13px] tnum", row.kind === "same" ? "text-ink-3" : "text-ink-2")}>
        {formatDate(row.date)}
      </span>
      {row.kind === "changed" ? (
        <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] tnum">
          <span className="truncate text-ink-3 line-through">{videoRangeLabel(row.before)}</span>
          <ArrowRight className="size-3 shrink-0 text-ink-4" aria-hidden />
          <span className="truncate text-ink">{videoRangeLabel(row.after)}</span>
        </span>
      ) : (
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-[13px] tnum",
            row.kind === "removed" ? "text-ink-3 line-through" : row.kind === "added" ? "text-ink" : "text-ink-3",
          )}
        >
          {videoRangeLabel(row.after ?? row.before)}
        </span>
      )}
    </div>
  );
}

function VideoDiffView({ diff, className }: { diff: WatchDiff; className?: string }) {
  const [expanded, setExpanded] = React.useState(false);

  // Unchanged days are noise while scanning a diff — show them only on request.
  const interesting = diff.rows.filter((r) => r.kind !== "same");
  const source = interesting.length ? interesting : diff.rows;
  const visible = expanded ? source : source.slice(0, PREVIEW_ROWS);

  return (
    <div className={cn("rounded-md border border-line", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line-soft px-3 py-2.5">
        <p className="text-[13px] text-ink-2 tnum" aria-live="polite">{watchDiffSummary(diff)}</p>
        <span className="flex items-center gap-2.5">
          <DiffChip n={diff.added} mark="+" word="days added" tone="text-ink" />
          <DiffChip n={diff.changed} mark="~" word="days re-cut" tone="text-ink-2" />
          <DiffChip n={diff.removed} mark="−" word="days dropped" tone="text-ink-3" />
        </span>
      </div>

      {/* No inner scroll: the sheet already scrolls, and a second scroll region
          inside it traps the wheel. The show-more button governs the length. */}
      {visible.length > 0 && (
        <div>
          {visible.map((row, i) => <DiffRow key={row.date} row={row} divided={i > 0} />)}
        </div>
      )}

      {source.length > PREVIEW_ROWS && (
        <div className="border-t border-line-soft p-1">
          <Button size="sm" variant="ghost" className="w-full" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Show fewer days" : `Show all ${source.length} days`}
          </Button>
        </div>
      )}

      {diff.kept > 0 && (
        <p className="border-t border-line-soft px-3 py-2 text-[13px] text-ink-3 tnum">
          {diff.kept} watched {diff.kept === 1 ? "block stays" : "blocks stay"} where {diff.kept === 1 ? "it is" : "they are"}.
        </p>
      )}
    </div>
  );
}

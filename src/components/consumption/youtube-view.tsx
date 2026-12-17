"use client";

import * as React from "react";
import { useStoredChoice } from "@/lib/use-stored";
import { LayoutGrid, MonitorPlay, Plus, Rows3 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { todayISO } from "@/lib/date";
import { MEDIA_KIND_LABELS, YOUTUBE_KINDS, type Media } from "@/lib/types";
import { Button, EmptyState, Segmented, Skeleton } from "@/components/ui/primitives";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { useT } from "@/lib/i18n";
import { ConsumptionTabs } from "@/components/consumption/tabs";
import { PageTour } from "@/components/tour/tour";
import { YOUTUBE_TOUR } from "@/components/tour/tours/consumption";
import { SHELF_GRID, SHELF_TILE, ShelfDnd, ShelfGroup, ShelfItem } from "@/components/shelf/shelf-dnd";
import { MEDIA_REFILABLE, useMediaRefile } from "@/components/shelf/use-media-refile";
import {
  buildMediaRows, mergeWatchDays, watchDaysIndex, type MediaRow, type SortDir,
} from "@/components/watch/media-table";
import { AddVideoModal } from "@/components/youtube/add-video-modal";
import { VideoSheet } from "@/components/youtube/video-sheet";
import { VideoCard, type VideoCardMeta } from "@/components/youtube/video-card";
import { VideoTable, sortVideoRows, type VideoSortKey } from "@/components/youtube/video-table";
import { YoutubeInsights } from "@/components/youtube/youtube-insights";
import {
  YoutubeToolbar, type YoutubeGroupBy, type YoutubeStatusFilter,
} from "@/components/youtube/youtube-toolbar";
import { YOUTUBE_FACET_FALLBACKS, type YoutubeFacet } from "@/components/youtube/youtube-facets";

type View = "shelf" | "table";

const VIEWS: readonly View[] = ["shelf", "table"];
const GROUPS: readonly YoutubeGroupBy[] =
  ["status", "kind", "channel", "genre", "topic", "series", "none"];

const STATUS_ORDER: { status: Media["status"]; label: string }[] = [
  { status: "watching", label: "Watching" },
  { status: "planned", label: "Planned" },
  { status: "finished", label: "Finished" },
  { status: "paused", label: "Paused" },
  { status: "dropped", label: "Dropped" },
];


/** Above this the shelf pages rather than rendering a thousand thumbnails. */
const PAGE_SIZE = 60;

const VIEW_OPTIONS = [
  { value: "shelf" as const, label: <span className="inline-flex items-center gap-1.5"><LayoutGrid className="size-3.5" />Shelf</span>, title: "Thumbnails on a shelf" },
  { value: "table" as const, label: <span className="inline-flex items-center gap-1.5"><Rows3 className="size-3.5" />Table</span>, title: "Sortable table" },
];

interface Group {
  key: string;
  label: string;
  rows: MediaRow[];
}

/**
 * View and grouping are per-device furniture, not data: they live in
 * localStorage, read through useSyncExternalStore so the server render and the
 * first client render agree on the fallback.
 */
function useStickyChoice<T extends string>(
  key: string, fallback: T, allowed: readonly T[],
): [T, (next: T) => void] {
  return useStoredChoice(key, fallback, allowed);
}

export function YoutubeView() {
  const { t } = useT();
  const ready = useStore((s) => s.ready);
  const allMedia = useStore((s) => s.media);
  // Films and anime share the media model but have their own shelf, so this
  // one only lists what came off YouTube.
  const media = React.useMemo(
    () => allMedia.filter((m) => (YOUTUBE_KINDS as string[]).includes(m.kind)),
    [allMedia],
  );
  const allTasks = useStore((s) => s.tasks);

  // Every watch block belongs to some title; only the ones pointing at this
  // shelf may feed its pace, streak and hours, or a film night would show up
  // as a YouTube streak.
  const tasks = React.useMemo(() => {
    const ids = new Set(media.map((m) => m.id));
    return allTasks.filter((t) => t.media_id != null && ids.has(t.media_id));
  }, [allTasks, media]);

  const [view, setView] = useStickyChoice<View>("humoyun.youtube.view", "shelf", VIEWS);
  const [group, setGroup] = useStickyChoice<YoutubeGroupBy>("humoyun.youtube.group", "status", GROUPS);
  const [filter, setFilter] = React.useState<YoutubeStatusFilter>("all");
  const [query, setQuery] = React.useState("");
  // A watch-later list opens on what you saved last.
  const [sort, setSort] = React.useState<VideoSortKey>("added");
  const [dir, setDir] = React.useState<SortDir>("desc");
  const [adding, setAdding] = React.useState(false);
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [limit, setLimit] = React.useState(PAGE_SIZE);

  const today = todayISO();

  // One pass over the task list feeds every pace number on this page.
  const history = React.useMemo(() => watchDaysIndex(tasks, media), [tasks, media]);
  const days = React.useMemo(() => mergeWatchDays(history), [history]);
  const rows = React.useMemo(() => buildMediaRows(media, history), [media, history]);

  /** Titles with an unfinished watch block sitting on today. */
  const dueToday = React.useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      if (t.kind === "watching" && t.media_id && t.date === today && t.status !== "done") {
        set.add(t.media_id);
      }
    }
    return set;
  }, [tasks, today]);

  const matches = React.useCallback((row: MediaRow) => {
    if (filter !== "all" && row.item.status !== filter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [
      row.item.title,
      row.item.channel ?? "",
      row.item.genre ?? "",
      row.item.topic ?? "",
      row.item.series ?? "",
    ].some((field) => field.toLowerCase().includes(q));
  }, [filter, query]);

  const visibleRows = React.useMemo(
    () => sortVideoRows(rows.filter(matches), sort, dir), [rows, matches, sort, dir]);

  const paged = React.useMemo(() => visibleRows.slice(0, limit), [visibleRows, limit]);

  const groups: Group[] = React.useMemo(() => {
    if (view === "table") return [];
    if (group === "none") return [{ key: "all", label: "Everything saved", rows: paged }];

    if (group === "status") {
      // Empty shelves stay in the model: the render drops them at rest and
      // brings them back mid-drag, because a shelf you cannot see is a shelf
      // you cannot drop on.
      return STATUS_ORDER.map(({ status, label }) => ({
        key: status,
        label,
        rows: paged.filter((r) => r.item.status === status),
      }));
    }

    if (group === "kind") {
      return YOUTUBE_KINDS.map((kind) => ({
        key: kind,
        label: MEDIA_KIND_LABELS[kind],
        rows: paged.filter((r) => r.item.kind === kind),
      }));
    }

    const facet: YoutubeFacet = group;
    const fallback = YOUTUBE_FACET_FALLBACKS[facet];

    const buckets = new Map<string, MediaRow[]>();
    for (const row of paged) {
      const k = row.item[facet]?.trim() || fallback;
      const list = buckets.get(k);
      if (list) list.push(row);
      else buckets.set(k, [row]);
    }
    return [...buckets.entries()]
      .map(([k, list]) => ({ key: k, label: k, rows: list }))
      // The catch-all bucket is not a shelf of its own; it belongs at the bottom.
      .sort((a, b) =>
        a.label === fallback ? 1 : b.label === fallback ? -1 : a.label.localeCompare(b.label));
  }, [paged, group, view]);

  const waiting = media.filter((m) => m.status === "planned").length;
  const dueCount = dueToday.size;

  const metaFor = React.useCallback((row: MediaRow): VideoCardMeta => ({
    perDay: row.perDay,
    finish: row.finish,
    dueToday: dueToday.has(row.item.id),
  }), [dueToday]);

  const canRefile = view === "shelf" && MEDIA_REFILABLE.includes(group);
  const refile = useMediaRefile(group, YOUTUBE_FACET_FALLBACKS);

  // The header's copy carries the tour anchor; the empty state's does not.
  // Grey in the header, as on Books and the reference's "New task"; ink in the
  // empty state, where it is the one thing to do. One step smaller on the
  // phone, beside the 20px title.
  const addButton = (tour?: string, variant: "primary" | "secondary" = "secondary") => (
    <Button variant={variant} onClick={() => setAdding(true)} data-tour={tour} className="max-md:h-8 max-md:px-3 max-md:text-[13px]">
      <Plus className="size-4" />
      Add video
    </Button>
  );

  // The one number this shelf exists for: how much is queued up.
  const subtitle = media.length
    ? `${waiting} waiting · ${media.length} saved${dueCount ? ` · ${dueCount} due today` : ""}`
    : undefined;

  return (
    <>
      <PageHeader title={t("nav.consumption")} subtitle={subtitle} actions={addButton("youtube.add")}>
        {/* The section's tabs and this shelf's view switch share one row. */}
        <ConsumptionTabs active="youtube" />
        {media.length > 0 && (
          <Segmented<View>
            value={view}
            onChange={setView}
            options={VIEW_OPTIONS}
            // On the phone it moves to the toolbar, where it stays in view.
            className="ml-auto max-md:hidden"
          />
        )}
      </PageHeader>

      <PageTour id="youtube" steps={YOUTUBE_TOUR} />

      <PageBody wide>
        {!ready ? (
          <ShelfSkeleton />
        ) : media.length === 0 ? (
          <EmptyState
            icon={MonitorPlay}
            title="Nothing saved to watch yet"
            description="Paste a YouTube link, give it a channel, and it waits here until you want it. A playlist takes a number of videos and a pace — videos a day — and Qalamchi lays a watch block on every day until the last one."
            action={addButton(undefined, "primary")}
            className="py-24"
          />
        ) : (
          <>
            {/* The analysis card folds away, so the page opens on the queue. */}
            <div data-tour="youtube.insights">
              <YoutubeInsights days={days} />
            </div>

            <YoutubeToolbar
              className="mb-3 mt-6"
              query={query}
              onQuery={(v) => { setQuery(v); setLimit(PAGE_SIZE); }}
              filter={filter}
              onFilter={(v) => { setFilter(v); setLimit(PAGE_SIZE); }}
              group={group}
              onGroup={setGroup}
              sort={sort}
              onSort={setSort}
              dir={dir}
              onDir={setDir}
              showGrouping={view === "shelf"}
              count={visibleRows.length}
              total={rows.length}
              viewSwitch={<Segmented<View> value={view} onChange={setView} options={VIEW_OPTIONS} />}
            />

            {visibleRows.length === 0 ? (
              <EmptyState
                icon={MonitorPlay}
                title={query.trim() ? `Nothing matches “${query.trim()}”` : "Nothing on this shelf"}
                description={query.trim()
                  ? "Try a different title, channel, genre or series."
                  : "Nothing you have saved sits in this state right now."}
                action={
                  <Button size="sm" onClick={() => { setQuery(""); setFilter("all"); }}>
                    Show everything saved
                  </Button>
                }
              />
            ) : view === "table" ? (
              <VideoTable
                rows={paged}
                sort={sort}
                dir={dir}
                onSort={(key) => {
                  if (key === sort) setDir(dir === "asc" ? "desc" : "asc");
                  else { setSort(key); setDir("asc"); }
                }}
                onOpen={(item) => setOpenId(item.id)}
              />
            ) : (
              <ShelfDnd
                enabled={canRefile}
                onRefile={refile}
                overlay={(id) => (
                  <p className="truncate text-[14px] font-medium text-ink">
                    {media.find((m) => m.id === id)?.title || "Untitled"}
                  </p>
                )}
              >
                {(dragging) => (
                <div className="space-y-3" data-tour="youtube.shelf">
                  {[
                    ...groups.filter((g) => g.rows.length > 0),
                    // Empty destinations join at the end, never in the middle:
                    // inserting one above the cursor mid-drag would slide the
                    // shelf you were aiming at out from under it.
                    ...(dragging ? groups.filter((g) => g.rows.length === 0) : []),
                  ].map((g) => (
                    // Each shelf is a card: its name and count in the header,
                    // its titles as tiles below — the same shelf Books draws.
                    <ShelfGroup
                      key={g.key}
                      groupKey={g.key}
                      empty={g.rows.length === 0}
                      title={g.label}
                      count={g.rows.length}
                    >
                      {g.rows.length > 0 && (
                        <div className={SHELF_GRID}>
                          {g.rows.map((row) => (
                            <div key={row.item.id} className={SHELF_TILE}>
                              <ShelfItem
                                id={row.item.id}
                                groupKey={g.key}
                                label={row.item.title || "this title"}
                              >
                                <VideoCard
                                  item={row.item}
                                  meta={metaFor(row)}
                                  onOpen={(item) => setOpenId(item.id)}
                                />
                              </ShelfItem>
                            </div>
                          ))}
                        </div>
                      )}
                    </ShelfGroup>
                  ))}
                </div>
                )}
              </ShelfDnd>
            )}

            {visibleRows.length > paged.length && (
              <div className="mt-6 flex justify-center">
                <Button size="sm" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, visibleRows.length - paged.length)} more
                  <span className="text-ink-3 tnum">
                    ({paged.length} of {visibleRows.length})
                  </span>
                </Button>
              </div>
            )}
          </>
        )}
      </PageBody>

      {adding && <AddVideoModal open onClose={() => setAdding(false)} />}
      {openId && <VideoSheet mediaId={openId} onClose={() => setOpenId(null)} />}
    </>
  );
}

function ShelfSkeleton() {
  return (
    // One shelf card's worth of tiles, the shape the shelf arrives in.
    <div className="overflow-hidden rounded-lg border border-line bg-raised pt-12" aria-hidden>
      <div className={SHELF_GRID}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={cn(SHELF_TILE, "flex gap-3.5 px-5 py-4")}>
            <Skeleton className="aspect-video w-20 shrink-0 rounded-sm" />
            <div className="flex-1 space-y-2 pt-0.5">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate, formatDuration, friendlyDate } from "@/lib/date";
import type { Media } from "@/lib/types";
import { Button } from "@/components/ui/primitives";
import { Fold } from "@/components/ui/fold";
import { episodeRangeLabel } from "./watch-plan";

const PREVIEW = 6;

/**
 * "Watched today", "Watched on Tue, 15 Dec". Only the relative words are
 * lowered into the sentence: a weekday and a month keep their capitals.
 */
export function watchedOn(iso: string): string {
  const when = friendlyDate(iso);
  return /^(Today|Yesterday|Tomorrow)$/.test(when) ? `Watched ${when.toLowerCase()}` : `Watched on ${when}`;
}

/**
 * What was actually watched, and when. Built from ticked-off watch blocks
 * rather than a second store of its own, so the log and the calendar can never
 * tell different stories.
 *
 * A film has one row and no episode numbers — "1 of 1 episodes" is a fact
 * nobody needs.
 */
export function EpisodeLog({ item, className }: { item: Media; className?: string }) {
  const tasks = useStore((s) => s.tasks);
  const [expanded, setExpanded] = React.useState(false);

  const single = item.total_episodes <= 1;

  const watched = React.useMemo(
    () => tasks
      .filter((t) => t.media_id === item.id && t.kind === "watching" && t.status === "done")
      // Newest first: the last thing watched is the thing being looked for.
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
    [tasks, item.id],
  );

  const episodes = watched.reduce(
    (n, t) => n + Math.max(0, (t.episode_to ?? 0) - (t.episode_from ?? 0) + 1), 0);
  const lastDate = watched.find((t) => t.date)?.date ?? null;

  const summary = watched.length
    ? single
      ? lastDate ? watchedOn(lastDate) : "Watched"
      : `${watched.length} ${watched.length === 1 ? "sitting" : "sittings"} · ${episodes} watched`
    : "Nothing ticked off yet";

  const visible = expanded ? watched : watched.slice(0, PREVIEW);

  return (
    <Fold
      storageKey="humoyun.watch.sheet.log"
      label="Log"
      summary={summary}
      className={cn("mt-4 border-t border-line-soft", className)}
      bodyClassName="pb-1 pt-1"
    >
      {watched.length === 0 ? (
        <p className="text-[14px] leading-relaxed text-ink-3">
          Tick a watch block off on your calendar and it lands here, with the day you watched it.
        </p>
      ) : (
        <div className="divide-y divide-line-soft">
          {visible.map((t) => {
            const range = t.episode_from != null && t.episode_to != null
              ? { from: t.episode_from, to: t.episode_to }
              : null;
            return (
              <div
                key={t.id}
                className="flex min-h-10 items-center gap-3"
              >
                <span className="w-[92px] shrink-0 text-[14px] text-ink-2 tnum">
                  {t.date ? formatDate(t.date) : "No date"}
                </span>
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-ink tnum">
                  {single ? "Watched" : episodeRangeLabel(range)}
                </span>
                {/* How long it took is a length, not a clock time: sans, tnum. */}
                {t.duration_min ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[13px] text-ink-3 tnum">
                    <Clock className="size-3 text-ink-4" aria-hidden />
                    {formatDuration(t.duration_min)}
                  </span>
                ) : null}
              </div>
            );
          })}

          {watched.length > PREVIEW && (
            <div className="pt-1">
              <Button size="sm" variant="ghost" className="w-full" onClick={() => setExpanded((v) => !v)}>
                {expanded ? "Show fewer" : `Show all ${watched.length}`}
              </Button>
            </div>
          )}
        </div>
      )}
    </Fold>
  );
}

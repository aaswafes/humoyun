"use client";

import * as React from "react";
import { ListChecks, Search, SlidersHorizontal, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { addDays, formatDate, todayISO } from "@/lib/date";
import { PRIORITY_LABELS, type Tint } from "@/lib/types";
import { Button, IconButton, Input, Segmented } from "@/components/ui/primitives";
import { MenuItem, MenuLabel, MenuSeparator, Popover, ConfirmDialog } from "@/components/ui/overlays";
import { Select } from "@/components/ui/form";
import { useTriage, type SortKey, type TriageLayout, type TriageTab } from "./triage-context";
import {
  GROUP_LABELS, GROUP_ORDER, INBOX_SORTS, INBOX_SORT_LABELS, SORT_LABELS, SORT_ORDER,
  STATUS_LABELS, STATUS_ORDER,
} from "./labels";
import { KEEP_DAYS, staleTasks } from "./archive";

// =========================================================
// The list card: one white card for whichever tab is showing.
//
// Its header carries the card's title, the one quiet count the active view
// fills in, and the view's own controls on the right (order, layout, clear
// the archive). The tabs that search — All and Done — get a second line for
// the search box and the filters. Saved views moved up beside the tabs, since
// a view is a tab plus its filters. Nothing here is new; it is the old
// control row, laid out as B's card header.
// =========================================================

/** Facets that count as "a filter is on" — sort is always set, so it never counts. */
function activeFilterCount(f: {
  tags: string[]; priority: number | null; status: string; group: string;
}): number {
  return (
    (f.tags.length ? 1 : 0) +
    (f.priority !== null ? 1 : 0) +
    (f.status !== "any" ? 1 : 0) +
    (f.group !== "none" ? 1 : 0)
  );
}

function SearchBox({
  inputRef, placeholder, label,
}: {
  inputRef?: React.RefObject<HTMLInputElement | null>;
  placeholder: string;
  label: string;
}) {
  const { filters, patchFilters } = useTriage();
  return (
    // A phone gives the search its own line, first, at full width: squeezed
    // between the other controls it showed half its placeholder.
    <div className="relative min-w-[150px] max-w-[360px] flex-1 max-md:order-first max-md:max-w-none max-md:basis-full">
      <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-3" />
      <Input
        ref={inputRef}
        // The iOS keyboard's return key reads "search" here. The results are
        // already live, so on a touch screen pressing it puts the keyboard
        // away; a desktop's Enter keeps doing nothing, as before.
        enterKeyHint="search"
        onKeyDown={(e) => {
          if (e.key === "Enter" && window.matchMedia?.("(pointer: coarse)").matches) e.currentTarget.blur();
        }}
        value={filters.q}
        onChange={(e) => patchFilters({ q: e.target.value })}
        placeholder={placeholder}
        aria-label={label}
        className="h-8 pl-8 pr-8"
      />
      {filters.q && (
        <button
          type="button"
          onClick={() => patchFilters({ q: "" })}
          aria-label="Clear search"
          className="absolute right-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-sm text-ink-3 hover:bg-hover hover:text-ink cursor-pointer transition-colors touch-hit [--touch-hit:-10px]"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}

/** Tags, priority, status, grouping and sort — five menus folded into one. */
function FiltersMenu() {
  const tasks = useStore((s) => s.tasks);
  const tagRows = useStore((s) => s.tags);
  const { filters: f, patchFilters, resetFilters } = useTriage();

  const tagColors = React.useMemo(() => {
    const map = new Map<string, Tint>();
    tagRows.forEach((t) => map.set(t.name, t.color));
    return map;
  }, [tagRows]);

  const allTags = React.useMemo(() => {
    const set = new Set<string>();
    tagRows.forEach((t) => set.add(t.name));
    tasks.forEach((t) => t.tags.forEach((tag) => set.add(tag)));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [tagRows, tasks]);

  const n = activeFilterCount(f);

  return (
    <Popover
      align="start"
      className="max-h-[420px] w-[240px] overflow-y-auto"
      trigger={
        // Grey when a filter is on, like every other selection: the count says
        // how many, and blue stays for now and next.
        <Button
          variant={n ? "subtle" : "ghost"}
          size="sm"
          aria-label={n ? `Filters, ${n} active` : "Filters"}
          className={cn("relative shrink-0 touch-hit [--touch-hit:-6px_0px]", n && "text-ink")}
        >
          <SlidersHorizontal aria-hidden className="size-3.5" />
          Filters
          {n > 0 && <span className="tnum">{n}</span>}
        </Button>
      }
    >
      <>
        <MenuLabel>Tags</MenuLabel>
        {allTags.length === 0 ? (
          <p className="px-2 pb-1 text-[13px] leading-snug text-ink-3">
            None yet. Type <span className="font-mono text-ink-2">#focus</span> while adding a task.
          </p>
        ) : (
          <>
            {allTags.map((tag) => {
              const on = f.tags.includes(tag);
              return (
                <MenuItem
                  key={tag}
                  checked={on}
                  onClick={() =>
                    patchFilters({ tags: on ? f.tags.filter((t) => t !== tag) : [...f.tags, tag] })
                  }
                >
                  <span className={cn(`tint-${tagColors.get(tag) ?? "slate"}`, "inline-flex items-center gap-1.5")}>
                    <span className="size-2 shrink-0 rounded-full bg-[var(--tint)]" />
                    {tag}
                  </span>
                </MenuItem>
              );
            })}
            {f.tags.length > 0 && (
              <MenuItem icon={X} onClick={() => patchFilters({ tags: [] })}>Clear tags</MenuItem>
            )}
          </>
        )}

        <MenuSeparator />
        <MenuLabel>Priority</MenuLabel>
        <MenuItem checked={f.priority === null} onClick={() => patchFilters({ priority: null })}>
          Any priority
        </MenuItem>
        {[3, 2, 1, 0].map((p) => (
          <MenuItem key={p} checked={f.priority === p} onClick={() => patchFilters({ priority: p })}>
            {PRIORITY_LABELS[p]}
          </MenuItem>
        ))}

        <MenuSeparator />
        <MenuLabel>Status</MenuLabel>
        <MenuItem checked={f.status === "any"} onClick={() => patchFilters({ status: "any" })}>
          Any status
        </MenuItem>
        {STATUS_ORDER.map((s) => (
          <MenuItem key={s} checked={f.status === s} onClick={() => patchFilters({ status: s })}>
            {STATUS_LABELS[s]}
          </MenuItem>
        ))}

        <MenuSeparator />
        <MenuLabel>Group by</MenuLabel>
        {GROUP_ORDER.map((key) => (
          <MenuItem key={key} checked={f.group === key} onClick={() => patchFilters({ group: key })}>
            {GROUP_LABELS[key]}
          </MenuItem>
        ))}
        {f.group === "tag" && (
          <p className="px-2 pb-1 pt-0.5 text-[12px] leading-snug text-ink-3">
            A task with several tags sits under its first one.
          </p>
        )}

        <MenuSeparator />
        <MenuLabel>Sort by</MenuLabel>
        {SORT_ORDER.map((key) => (
          <MenuItem key={key} checked={f.sort === key} onClick={() => patchFilters({ sort: key })}>
            {SORT_LABELS[key]}
          </MenuItem>
        ))}

        <MenuSeparator />
        <MenuItem icon={X} onClick={resetFilters}>Reset everything</MenuItem>
      </>
    </Popover>
  );
}

/** Prune the archive. Lives out here so the Done view is nothing but its list. */
function ClearOlder() {
  const tasks = useStore((s) => s.tasks);
  const remove = useStore((s) => s.remove);
  const toast = useStore((s) => s.toast);
  const { announce } = useTriage();
  const [confirming, setConfirming] = React.useState(false);

  const cutoff = addDays(todayISO(), -KEEP_DAYS);
  const stale = React.useMemo(() => staleTasks(tasks, cutoff), [tasks, cutoff]);

  function clear() {
    const n = stale.length;
    stale.forEach((t) => remove("tasks", t.id));
    toast({ title: `Cleared ${n} completed ${n === 1 ? "task" : "tasks"}`, tone: "success" });
    announce(`Cleared ${n} completed tasks`);
  }

  return (
    <>
      <IconButton
        label={
          stale.length
            ? `Clear ${stale.length} completed before ${formatDate(cutoff, { weekday: false })}`
            : `Nothing completed before ${formatDate(cutoff, { weekday: false })}`
        }
        size="md"
        disabled={stale.length === 0}
        onClick={() => setConfirming(true)}
      >
        <Trash2 />
      </IconButton>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={clear}
        title={`Delete ${stale.length} completed ${stale.length === 1 ? "task" : "tasks"}?`}
        description={`Everything ticked off before ${formatDate(cutoff, { weekday: false, year: true })} will be removed permanently. Tasks that still have unfinished subtasks are kept.`}
        confirmLabel="Delete"
      />
    </>
  );
}

function LayoutToggle() {
  const { layout, setLayout } = useTriage();
  return (
    <Segmented<TriageLayout>
      value={layout}
      onChange={setLayout}
      size="sm"
      className="touch:[&>button]:min-w-11"
      options={[
        { value: "list", label: "List" },
        { value: "matrix", label: "Matrix", title: "Urgent against important" },
      ]}
    />
  );
}

/** The card's title for each tab. The page subtitle already says how many. */
const CARD_TITLES: Record<TriageTab, string> = {
  inbox: "To triage",
  upcoming: "Coming up",
  someday: "Maybe later",
  all: "Every task",
  done: "Archive",
};

export function ListCard({
  searchRef, className, children, "data-tour": dataTour,
}: {
  searchRef?: React.RefObject<HTMLInputElement | null>;
  className?: string;
  children: React.ReactNode;
  "data-tour"?: string;
}) {
  const {
    tab, filters, resetFilters, inboxSort, setInboxSort, summary,
    rows, selecting, setSelecting, setSelected, announce,
  } = useTriage();

  const dirty =
    filters.q !== "" || activeFilterCount(filters) > 0 || filters.sort !== "date";
  const searchable = tab === "all" || tab === "done";

  return (
    <section
      aria-labelledby="triage-card-title"
      data-tour={dataTour}
      className={cn(
        // `clip`, not `hidden`: the rows' hover and rules run to the rounded
        // edge, and clipping without a scroll box keeps the day and group
        // headers sticky against the page. The row inset is the card's own
        // padding, so rows line up with the title: 16px on a phone, 20 above.
        "min-w-0 overflow-clip rounded-lg border border-line bg-raised",
        "[--row-px:16px] md:[--row-px:20px]",
        className,
      )}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-[var(--row-px)] pb-2 pt-4">
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <h2 id="triage-card-title" className="shrink-0 text-[16px] font-medium tracking-[-0.01em] text-ink">
            {CARD_TITLES[tab]}
          </h2>
          {/* The one place a count is spoken inside the card. */}
          <p aria-live="polite" aria-atomic="true" className="min-w-0 truncate text-[14px] text-ink-3 tnum">
            {summary}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {tab === "inbox" && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (!selecting) setSelecting(true);
                setSelected(rows, true);
                announce(`Selected all ${rows.length} tasks`);
              }}
              className={cn(
                "relative touch-hit [--touch-hit:-6px_0px]",
                // On touch the select panel carries its own Select all; one is enough.
                selecting && "touch:hidden",
              )}
            >
              <ListChecks aria-hidden className="size-3.5" />
              Select all
            </Button>
          )}

          {tab === "inbox" && (
            <Select<SortKey>
              value={inboxSort}
              onChange={setInboxSort}
              label="Order"
              size="sm"
              align="end"
              className="relative w-[126px] touch-hit [--touch-hit:-6px_0px]"
              options={INBOX_SORTS.map((key) => ({ value: key, label: INBOX_SORT_LABELS[key] }))}
            />
          )}

          {tab === "all" && <LayoutToggle />}
          {tab === "done" && <ClearOlder />}
        </div>
      </header>

      {searchable && (
        <div className="flex flex-wrap items-center gap-1.5 px-[var(--row-px)] pb-3 pt-1">
          <SearchBox
            inputRef={searchRef}
            placeholder={tab === "done" ? "Search the archive" : "Search titles, notes and tags"}
            label={tab === "done" ? "Search completed tasks" : "Search tasks"}
          />
          {tab === "all" && <FiltersMenu />}
          {tab === "all" && dirty && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>Clear</Button>
          )}
        </div>
      )}

      {children}
    </section>
  );
}

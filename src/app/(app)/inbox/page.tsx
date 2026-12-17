"use client";

import * as React from "react";
import { Keyboard, ListChecks, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { useStore, inboxTasks, overdueTasks, somedayTasks } from "@/lib/store";
import { todayISO } from "@/lib/date";
import { PageHeader, PageBody } from "@/components/shell/page-header";
import { openQuickAdd } from "@/components/shell/quick-add";
import { Button, IconButton, Segmented } from "@/components/ui/primitives";
import { ConfirmDialog, Modal } from "@/components/ui/overlays";
import { VisuallyHidden } from "@/components/ui/form";
import { TriageProvider, useTriage, type TriageTab } from "@/components/inbox/triage-context";
import { useTriageActions } from "@/components/inbox/actions";
import { useTriageKeys } from "@/components/inbox/triage-keys";
import { TriageDnd } from "@/components/inbox/triage-dnd";
import { DateRail } from "@/components/inbox/date-rail";
import { LegendList } from "@/components/inbox/legend";
import { ListCard } from "@/components/inbox/control-row";
import { ViewsMenu } from "@/components/inbox/views-bar";
import { InboxView } from "@/components/inbox/inbox-view";
import { SomedayView } from "@/components/inbox/someday-view";
import { UpcomingView } from "@/components/inbox/upcoming-view";
import { AllView, filterTasks } from "@/components/inbox/all-view";
import { DoneView } from "@/components/inbox/done-view";
import { BulkBar } from "@/components/inbox/bulk-bar";
import { PageTour } from "@/components/tour/tour";
import { INBOX_TOUR } from "@/components/tour/tours/inbox";

function TabLabel({
  text, count, tone = "default",
}: {
  text: string;
  count: number;
  tone?: "default" | "danger";
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {text}
      {count > 0 && (
        <span className={cn("text-[12px] tnum", tone === "danger" ? "text-danger" : "text-ink-3")}>
          {count}
        </span>
      )}
    </span>
  );
}

/** A subtitle's key number: ink and medium, the rest of the line stays grey. */
function Num({ n }: { n: number }) {
  return <span className="font-medium text-ink tnum">{n}</span>;
}

/**
 * Sets the first appearance of `n` in a translated line as the key number.
 * A language that spells the number some other way simply gets the plain line.
 */
function emphasise(text: string, n: number): React.ReactNode {
  const at = text.indexOf(String(n));
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <Num n={n} />
      {text.slice(at + String(n).length)}
    </>
  );
}

function InboxSurface() {
  const { t } = useT();
  const tasks = useStore((s) => s.tasks);
  const {
    tab, setTab, filters, selecting, setSelecting, message, legendOpen, setLegendOpen,
  } = useTriage();
  const actions = useTriageActions();

  const searchRef = React.useRef<HTMLInputElement>(null);
  const [pendingDelete, setPendingDelete] = React.useState<string[] | null>(null);

  const today = todayISO();
  const inboxCount = React.useMemo(() => inboxTasks(tasks).length, [tasks]);
  const overdueCount = React.useMemo(() => overdueTasks(tasks, today).length, [tasks, today]);
  const somedayCount = React.useMemo(() => somedayTasks(tasks).length, [tasks]);
  const topLevel = React.useMemo(() => tasks.filter((t) => !t.parent_id), [tasks]);
  const doneCount = React.useMemo(() => topLevel.filter((t) => t.status === "done").length, [topLevel]);

  // The All tab's count belongs in the header with every other tab's count, and
  // it is the same pass the list runs — so it is computed the same way, once here.
  const shown = React.useMemo(
    () => (tab === "all" ? filterTasks(tasks, filters).length : 0),
    [tab, tasks, filters],
  );

  // One row deletes straight away with an undo in the toast; a whole selection
  // is worth a beat of friction first.
  const requestDelete = React.useCallback(
    (ids: string[]) => {
      if (ids.length <= 1) actions.deleteTasks(ids);
      else setPendingDelete(ids);
    },
    [actions],
  );

  // "/" works from any tab. The two tabs that search already own the box; from
  // anywhere else it lands on All, focused the frame after the box exists.
  const focusSearch = React.useCallback(() => {
    if (tab === "all" || tab === "done") { searchRef.current?.focus(); return; }
    setTab("all");
    requestAnimationFrame(() => requestAnimationFrame(() => searchRef.current?.focus()));
  }, [tab, setTab]);

  useTriageKeys({ onRequestDelete: requestDelete, onFocusSearch: focusSearch });

  // The key number of each tab is set in ink, the words around it in the
  // subtitle's grey — B's "4 open, 5 done". The words come from the catalogue,
  // so the number is found inside whatever the language made of them.
  const subtitle =
    tab === "inbox" ? (inboxCount ? emphasise(t("inbox.unscheduled", { n: inboxCount }), inboxCount) : t("inbox.nothingWaiting"))
    : tab === "someday" ? (somedayCount ? emphasise(t("inbox.somedayCount", { n: somedayCount }), somedayCount) : t("inbox.nothingHeldBack"))
    : tab === "upcoming" ? "Next 14 days"
    : tab === "all"
      ? (shown === topLevel.length
          ? emphasise(`${topLevel.length} ${topLevel.length === 1 ? "task" : "tasks"}`, topLevel.length)
          : <><Num n={shown} /> of {topLevel.length}</>)
      : emphasise(`${doneCount} completed`, doneCount);

  // Someday has no dates in it, so a date rail would have nothing to act on.
  const withRail = tab !== "done" && tab !== "someday";

  return (
    <>
      <PageTour id="inbox" steps={INBOX_TOUR} />
      <PageHeader
        title="Inbox"
        subtitle={subtitle}
        // Five tabs and the actions fill a narrow header — an iPad beside its
        // sidebar — and everything used to shrink at once: the title down to
        // "I…", the select button to half a button. Now only the subtitle
        // gives way. A wide header never shrinks anything, so it is unchanged.
        className="[&_h1]:shrink-0"
        actions={
          <>
            {/* A legend of keys is nothing to a finger, the same reason Kbd
                hides itself on touch. The "?" key still opens it. A keyboard,
                not a second question mark: the tour's "?" sits right beside it. */}
            <IconButton
              label="Keyboard shortcuts"
              title="Keyboard shortcuts — press ?"
              active={legendOpen}
              onClick={() => setLegendOpen(!legendOpen)}
              className="shrink-0 touch:hidden"
              data-tour="inbox.keys"
            >
              <Keyboard />
            </IconButton>
            <IconButton
              label={selecting ? "Leave select mode" : "Select tasks"}
              active={selecting}
              onClick={() => setSelecting(!selecting)}
              className="shrink-0"
              data-tour="inbox.select"
            >
              <ListChecks />
            </IconButton>
            {/* The tab bar's + is the phone's New, as on every other page —
                and, as on every other page, a secondary button: the ink fill
                is kept for the one thing a card asks you to do. */}
            <Button variant="secondary" onClick={openQuickAdd} className="shrink-0 max-md:hidden" data-tour="inbox.new">
              <Plus className="size-4" />
              New
            </Button>
          </>
        }
      >
        {/* Segmented takes no extra props, so the tour's anchor is a plain flex box around it. */}
        <div data-tour="inbox.tabs" className="flex shrink-0">
          <Segmented<TriageTab>
            value={tab}
            onChange={setTab}
            // "All" is 36px of word; a fingertip gets 44 of tab.
            className="touch:[&>button]:min-w-11"
            options={[
              { value: "inbox", label: <TabLabel text={t("nav.inbox")} count={inboxCount} /> },
              {
                value: "upcoming",
                label: <TabLabel text={t("when.upcoming")} count={overdueCount} tone="danger" />,
                title: overdueCount ? `${overdueCount} overdue` : undefined,
              },
              { value: "someday", label: <TabLabel text={t("when.someday")} count={somedayCount} /> },
              { value: "all", label: t("when.all") },
              { value: "done", label: t("action.done") },
            ]}
          />
        </div>
        {/* A saved view is a tab plus its filters, so it lives beside the tabs. */}
        <ViewsMenu />
      </PageHeader>

      {/* 1120px of content, the width this surface has always had; the
          header reads the same max width, so the title lines up with the cards. */}
      <PageBody wide className="max-w-[1184px]">
        {/* On a phone the bulk panel docks over the bottom of the list, so
            the list gets that much room to scroll its last rows clear of it. */}
        <div className={cn(selecting && "max-md:pb-28")}>
          <TriageDnd>
            {/* B's grid: the list takes 8 of 12 columns and the rail 4 from
                1180px; below that the rail stacks under the list. */}
            <div className="grid grid-cols-12 items-start gap-3">
              <ListCard
                searchRef={searchRef}
                data-tour="inbox.list"
                className={cn("col-span-12", withRail && "min-[1180px]:col-span-8")}
              >
                {tab === "inbox" && <InboxView />}
                {tab === "someday" && <SomedayView onSeeInbox={() => setTab("inbox")} />}
                {tab === "upcoming" && <UpcomingView onSeeAll={() => setTab("all")} />}
                {tab === "all" && <AllView />}
                {tab === "done" && <DoneView onSeeUpcoming={() => setTab("upcoming")} />}
              </ListCard>

              {withRail && (
                <aside
                  data-tour="inbox.rail"
                  aria-label="Triage rail"
                  className="col-span-12 min-[1180px]:sticky min-[1180px]:top-0 min-[1180px]:col-span-4"
                >
                  <DateRail />
                </aside>
              )}
            </div>
          </TriageDnd>
        </div>
      </PageBody>

      <BulkBar />

      {/* The keyboard cursor is virtual, so its position is spoken here. */}
      <div aria-live="polite" aria-atomic="true">
        <VisuallyHidden>
          {message.text ? <span key={message.n}>{message.text}</span> : null}
        </VisuallyHidden>
      </div>

      <Modal open={legendOpen} onClose={() => setLegendOpen(false)} title="Keyboard triage" width={600}>
        {/* dvh, not vh: Safari's vh is the tall viewport, taller than what
            shows with its toolbar up. A phone's dialog is bounded by what sits
            above the keyboard; this takes off its 49px title bar and 2px of
            border, so the title and its close button stay put while the
            list scrolls. */}
        <div className="max-h-[70dvh] overflow-y-auto overscroll-contain p-5 max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-16px-52px)]">
          <p className="mb-5 text-[13.5px] leading-relaxed text-ink-3">
            Every key acts on the selection when there is one, and on the row under the cursor
            otherwise. Nothing here is destructive without an undo.
          </p>
          <LegendList />
        </div>
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => { if (pendingDelete) actions.deleteTasks(pendingDelete); }}
        title={`Delete ${pendingDelete?.length ?? 0} tasks?`}
        description="They go to the trash, along with anything nested underneath — restore them from Settings → Data, or undo straight away from the toast."
        confirmLabel="Delete"
      />
    </>
  );
}

export default function InboxPage() {
  return (
    <TriageProvider>
      <InboxSurface />
    </TriageProvider>
  );
}

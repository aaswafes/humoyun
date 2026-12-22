"use client";

import * as React from "react";
import { useStoredString, writeStored } from "@/lib/use-stored";
import { useFold } from "@/components/ui/fold";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays, Sun, Inbox, Flame, Moon, Target,
  BarChart3, ClipboardCheck, Settings, Search, Library,
  Boxes, GraduationCap, CircleX, ChevronDown, ChevronRight, LogOut, Monitor, SunMedium, MoonStar, Check,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { accountLabel } from "@/lib/username";
import { useStore, completionOn, inboxTasks, overdueTasks } from "@/lib/store";
import { todayISO, monthName, dayNumber } from "@/lib/date";
import { ACCENTS, type Accent } from "@/lib/types";
import { Popover, MenuItem, MenuSeparator, MenuLabel } from "@/components/ui/overlays";
import { Ring } from "@/components/ui/primitives";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import { BrandMark, SIDEBAR_ROW, useModKey } from "./brand";
import { useScrollEdges } from "./scroll-edges";
import { supabase } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

const CAL_KEY = "humoyun.sidebar.calendar";
const GROUPS_KEY = "humoyun.sidebar.groups";

/**
 * The desktop column. Below md it is not drawn at all — a phone reaches the
 * same contents through the drawer (`mobile-nav.tsx`), which renders
 * `SidebarContent` itself. Hidden with CSS rather than a media-query hook so
 * the server and the first client paint agree, whatever the screen.
 */
export function Sidebar() {
  const sidebarOpen = useStore((s) => s.sidebarOpen);
  if (!sidebarOpen) return null;

  // No divider: the column is the page's own ground, and the content's white
  // cards are what separate the two.
  return (
    <aside
      className="flex h-full w-[var(--sidebar-w)] shrink-0 flex-col bg-canvas max-lg:hidden"
      aria-label="Primary"
    >
      <SidebarContent />
    </aside>
  );
}

/**
 * Everything the sidebar holds: the account menu behind the brand row,
 * search, navigation, the month and today's progress. `onNavigate` lets the
 * phone drawer close itself when a row opens something that is not a route
 * change (search opens the palette in place).
 */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useT();
  const mod = useModKey();
  // Whichever of the two scrolls (the nav on a desktop, the whole column in
  // the phone's drawer) marks its edges for fade-y; the other never overflows.
  const columnRef = React.useRef<HTMLDivElement>(null);
  const navRef = React.useRef<HTMLElement>(null);
  useScrollEdges(columnRef, "y");
  useScrollEdges(navRef, "y");
  // Both read through useSyncExternalStore (lib/use-stored): the server and
  // the first client render see nothing stored, so hydration always matches.
  const { open: calendarOpen, setOpen: setCalendarOpen } = useFold(CAL_KEY);
  const groupsRaw = useStoredString(GROUPS_KEY);
  const collapsed = React.useMemo<Set<string>>(() => {
    if (!groupsRaw) return new Set();
    try { return new Set(JSON.parse(groupsRaw) as string[]); } catch { return new Set(); }
  }, [groupsRaw]);

  const toggleGroup = React.useCallback((label: string) => {
    const next = new Set(collapsed);
    if (next.has(label)) next.delete(label);
    else next.add(label);
    writeStored(GROUPS_KEY, JSON.stringify([...next]));
  }, [collapsed]);
  const {
    profile, email, tasks, selectedDate, setSelectedDate,
    setCommandOpen, setTheme, setAccent,
  } = useStore();

  const today = todayISO();
  const inboxCount = inboxTasks(tasks).length;
  const overdueCount = overdueTasks(tasks, today).length;
  const lessons = useStore((s) => s.lessons);
  const dueLessons = lessons.filter((l) => l.due_on <= today).length;
  const progress = completionOn(tasks, today);
  // The timetable belongs to a place; naming it says whose prayer times these are.
  const city = profile?.city?.trim();

  const taskMarkers = React.useMemo(() => {
    const map = new Map<string, number>();
    tasks.forEach((t) => {
      if (!t.date || t.parent_id || t.status === "done") return;
      map.set(t.date, (map.get(t.date) ?? 0) + 1);
    });
    return map;
  }, [tasks]);

  // `id` is what the collapse state is keyed on and `label` is what is
  // drawn. Keeping them apart matters: the label is translated, and a
  // language change must not silently reset which groups are folded.
  const groups: { id: string; label: string; items: NavItem[] }[] = [
    {
      id: "plan",
      label: t("nav.group.plan"),
      items: [
        { href: "/", label: t("nav.today"), icon: Sun },
        { href: "/calendar", label: t("nav.calendar"), icon: CalendarDays },
        { href: "/inbox", label: t("nav.inbox"), icon: Inbox, badge: inboxCount },
        { href: "/projects", label: t("nav.projects"), icon: Boxes },
      ],
    },
    {
      id: "track",
      label: t("nav.group.track"),
      items: [
        { href: "/habits", label: t("nav.habits"), icon: Flame },
        { href: "/salah", label: t("nav.salah"), icon: Moon },
        { href: "/revision", label: t("nav.revision"), icon: GraduationCap, badge: dueLessons },
        { href: "/mistakes", label: t("nav.mistakes"), icon: CircleX },
        { href: "/consumption", label: t("nav.consumption"), icon: Library },
      ],
    },
    {
      id: "reflect",
      label: t("nav.group.reflect"),
      items: [
        { href: "/goals", label: t("nav.goals"), icon: Target },
        { href: "/stats", label: t("nav.stats"), icon: BarChart3 },
        { href: "/review", label: t("nav.review"), icon: ClipboardCheck },
      ],
    },
  ];

  /**
   * Exactly one entry lights up: the longest href the path starts with.
   *
   * A plain `startsWith` per item lights two entries at once as soon as one
   * route sits under another. Picking the longest match is the general answer
   * and needs no per-item flag. Settings, at the foot of the column, takes
   * part like any other entry.
   */
  const activeHref = (() => {
    let best = "";
    const hrefs = [...groups.flatMap((g) => g.items.map((i) => i.href)), "/settings"];
    for (const href of hrefs) {
      if (href === "/") continue;
      if ((pathname === href || pathname.startsWith(`${href}/`)) && href.length > best.length) {
        best = href;
      }
    }
    return best || (pathname === "/" ? "/" : "");
  })();

  return (
    // In the phone's drawer (below lg) the whole column scrolls as one. The
    // nav then gets the height a pinned foot would take, and when it does not
    // fit it is cut at the screen's edge, where a list is expected to go on.
    // The desktop column keeps the foot pinned and scrolls only the nav.
    <div
      ref={columnRef}
      className="flex min-h-0 flex-1 scroll-py-8 flex-col px-3.5 pb-4 pt-5 max-lg:fade-y max-lg:overflow-y-auto max-lg:overscroll-contain"
    >
      {/* ---- brand, which is also the account menu ---- */}
      <Popover
        align="start"
        className="w-[248px]"
        trigger={
          <button
            type="button"
            aria-label={`Account and appearance: ${profile?.display_name ?? "you"}`}
            className="group/brand mb-3 flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left cursor-pointer transition-colors hover:bg-hover touch:py-2.5"
          >
            <BrandMark />
            <span className="text-[15px] font-bold tracking-[-0.01em] text-ink">Qalamchi</span>
            <span className="ml-auto flex min-w-0 items-center gap-1">
              {city && <span className="truncate text-[12px] text-ink-3">{city}</span>}
              {/* With a city in that corner, a pointer learns the row is a
                  menu from its hover; a finger has no hover, so on touch the
                  chevron is always there. */}
              <ChevronDown className={cn("size-3.5 shrink-0 text-ink-3", city && "hidden touch:block")} />
            </span>
          </button>
        }
      >
        {(close) => (
          <>
            <div className="px-2 pb-1.5 pt-1">
              <p className="truncate text-[14px] font-medium text-ink">{profile?.display_name ?? "You"}</p>
              <p className="truncate text-[13px] text-ink-3">{accountLabel(email)}</p>
            </div>
            <MenuSeparator />
            <MenuLabel>Appearance</MenuLabel>
            <div className="flex gap-1 px-1 pb-1">
              {([
                { v: "light", icon: SunMedium, label: "Light" },
                { v: "dark", icon: MoonStar, label: "Dark" },
                { v: "system", icon: Monitor, label: "Auto" },
              ] as const).map(({ v, icon: Icon, label }) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={profile?.theme === v}
                  onClick={() => setTheme(v)}
                  className={cn(
                    "flex flex-1 flex-col items-center gap-1 rounded-md py-2 text-[12px] cursor-pointer transition-colors",
                    profile?.theme === v ? "bg-active font-medium text-ink" : "text-ink-3 hover:bg-hover hover:text-ink",
                  )}
                >
                  <Icon className="size-4" />
                  {label}
                </button>
              ))}
            </div>
            <MenuLabel>Accent</MenuLabel>
            <div className="flex gap-1.5 px-2 pb-2">
              {ACCENTS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAccent(a as Accent)}
                  aria-label={a}
                  aria-pressed={profile?.accent === a}
                  title={a}
                  data-swatch={a}
                  className={cn(
                    "relative grid size-5 place-items-center rounded-full bg-[var(--swatch)] cursor-pointer transition-transform hover:scale-110 touch-hit [--touch-hit:-6px]",
                    profile?.accent === a && "ring-2 ring-offset-2 ring-offset-[var(--raised)] ring-line-strong",
                  )}
                >
                  {profile?.accent === a && <Check className="size-2.5 stroke-[4] text-[var(--swatch-ink)]" />}
                </button>
              ))}
            </div>
            <MenuSeparator />
            <Link href="/settings" onClick={close}>
              <MenuItem icon={Settings}>Settings</MenuItem>
            </Link>
            <MenuItem
              icon={LogOut}
              danger
              onClick={async () => { await supabase.auth.signOut(); window.location.href = "/login"; }}
            >
              Sign out
            </MenuItem>
          </>
        )}
      </Popover>

      {/* ---- search ---- */}
      <button
        type="button"
        // In the phone drawer, search replaces the drawer: whatever it opens
        // (a task in the inspector) must not land underneath it.
        onClick={() => { setCommandOpen(true); onNavigate?.(); }}
        className={cn(
          "flex h-[34px] w-full shrink-0 items-center gap-2 rounded-md border border-line bg-raised px-2.5 text-left",
          "text-[14px] text-ink-3 cursor-pointer transition-colors hover:border-line-strong hover:text-ink-2",
          "touch:h-11 touch:text-[16px]",
        )}
      >
        <Search className="size-4 shrink-0" />
        <span className="flex-1">Search</span>
        <span className="text-[12px] text-ink-3 touch:hidden">{mod} K</span>
      </button>

      {/* ---- nav ---- */}
      {/* The -mx/px pair gives focus rings room inside the scroll box, which
          would otherwise clip them at its edges. In a short window the last
          groups sit below the box: fade-y fades the edge with more beyond it,
          and the scroll padding keeps a row reached with Tab clear of that
          fade. In the drawer the nav is not a scroll box of its own. */}
      <nav
        ref={navRef}
        className="fade-y -mx-1 mt-6 min-h-0 flex-1 scroll-py-8 overflow-y-auto overscroll-contain px-1 pb-2 max-lg:flex-none max-lg:overflow-visible"
      >
        {groups.map((group, gi) => {
          const shut = collapsed.has(group.id);
          return (
            <div key={group.id} className={cn(gi > 0 && "mt-6")}>
              <button
                type="button"
                aria-expanded={!shut}
                onClick={() => toggleGroup(group.id)}
                className="group/gh mb-1.5 flex h-5 w-full items-center gap-1 rounded-md px-2.5 text-left cursor-pointer touch:h-9"
              >
                <span className="text-[12px] text-ink-3 transition-colors group-hover/gh:text-ink">
                  {group.label}
                </span>
                <ChevronRight
                  className={cn(
                    "size-3 text-ink-3 opacity-0 transition-[transform,opacity] duration-200",
                    "group-hover/gh:opacity-100 group-focus-visible/gh:opacity-100 touch:opacity-100",
                    !shut && "rotate-90",
                  )}
                />
                {/* A folded group still has to say how much it is hiding. */}
                {shut && (
                  <span className="ml-auto text-[12px] text-ink-3 tnum">{group.items.length}</span>
                )}
              </button>
              <ul className={cn("space-y-0.5", shut && "hidden")}>
                {group.items.map((item) => (
                  <li key={item.href}>
                    <NavLink
                      item={item}
                      active={item.href === activeHref}
                      onNavigate={onNavigate}
                      overdue={item.href === "/" ? overdueCount : 0}
                    />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* ---- the foot: the month, today's tally, settings ---- */}
      {/* mt-auto: in the drawer, where the nav does not stretch, the foot
          still sits at the bottom whenever everything fits. */}
      <div className="mt-auto shrink-0 space-y-0.5 pt-2">
        {/* Folded by default: at 1080p an always-open month pushed the last
            two nav groups off the bottom, which read as the app hiding half
            its navigation. */}
        <button
          type="button"
          aria-expanded={calendarOpen}
          onClick={() => setCalendarOpen(!calendarOpen)}
          className={cn(SIDEBAR_ROW, "text-ink-2 hover:bg-hover hover:text-ink")}
        >
          <ChevronRight
            className={cn("size-4 shrink-0 text-ink-3 transition-transform duration-200", calendarOpen && "rotate-90")}
          />
          <span className="flex-1 truncate">Calendar</span>
          <span className="text-[12px] text-ink-3 tnum">
            {monthName(selectedDate, true)} {dayNumber(selectedDate)}
          </span>
        </button>
        {calendarOpen && (
          <div className="pb-2 pt-1">
            <MiniCalendar
              value={selectedDate}
              onChange={setSelectedDate}
              weekStart={profile?.week_start ?? 1}
              markers={taskMarkers}
            />
          </div>
        )}

        {/* The ring is the gauge and the words are the count; a percentage
            inside the ring would say the same thing a third time. */}
        <div className="flex h-8 items-center gap-2.5 px-2.5 touch:h-11 touch:gap-3">
          <Ring value={progress.done} max={Math.max(1, progress.total)} size={16} stroke={2} />
          <p className="min-w-0 flex-1 truncate text-[13px] text-ink-3 touch:text-[15px]">
            <span className="font-medium text-ink tnum">{progress.done}</span>
            <span className="tnum"> of {progress.total}</span> done today
          </p>
        </div>

        <NavLink
          item={{ href: "/settings", label: t("nav.settings"), icon: Settings }}
          active={activeHref === "/settings"}
          onNavigate={onNavigate}
        />
      </div>
    </div>
  );
}

function NavLink({
  item, active, onNavigate, overdue = 0,
}: {
  item: NavItem;
  active: boolean;
  onNavigate?: () => void;
  overdue?: number;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        SIDEBAR_ROW,
        active ? "bg-active font-medium text-ink" : "text-ink-2 hover:bg-hover hover:text-ink",
      )}
    >
      <Icon className={cn("size-4 shrink-0", active ? "text-ink" : "text-ink-3")} />
      <span className="flex-1 truncate">{item.label}</span>
      {/* Overdue is a real state that wants action, so it alone may carry
          colour; every other count is plain ink. */}
      {overdue > 0 && (
        <span className="text-[12px] font-medium text-danger tnum">
          {overdue}
          <span className="sr-only"> overdue</span>
        </span>
      )}
      {!!item.badge && (
        <span className="text-[12px] text-ink tnum">{item.badge}</span>
      )}
    </Link>
  );
}

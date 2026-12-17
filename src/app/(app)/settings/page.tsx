"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell, CalendarDays, Database, Hourglass, LogOut, MoonStar, Palette, User } from "lucide-react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { supabase } from "@/lib/supabase/client";
import { accountLabel } from "@/lib/username";
import { Button } from "@/components/ui/primitives";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { ProfileSection } from "@/components/settings/profile-section";
import { AppearanceSection } from "@/components/settings/appearance-section";
import { CalendarSection } from "@/components/settings/calendar-section";
import { SalahSection } from "@/components/settings/salah-section";
import { NotificationsSection } from "@/components/settings/notifications-section";
import { TelegramSection } from "@/components/settings/telegram-section";
import { ClaudeSection } from "@/components/settings/claude-section";
import { DataSection } from "@/components/settings/data-section";
import { TrashSection } from "@/components/settings/trash-section";
import { UmrSection } from "@/components/settings/umr-section";
import { ShortcutsCard } from "@/components/settings/shortcuts-card";
import { startReminders } from "@/components/settings/reminders";
import { PageTour } from "@/components/tour/tour";
import { SETTINGS_TOUR } from "@/components/tour/tours/settings";

// `id` is the stable thing — it is in the URL and in the tab's DOM id — so
// the label is looked up at render rather than stored here.
const TABS = [
  { id: "profile", labelKey: "settings.profile", icon: User },
  { id: "appearance", labelKey: "settings.appearance", icon: Palette },
  { id: "calendar", labelKey: "settings.calendar", icon: CalendarDays },
  { id: "salah", labelKey: "settings.salah", icon: MoonStar },
  { id: "umr", labelKey: "settings.umr", icon: Hourglass },
  { id: "notifications", labelKey: "settings.notifications", icon: Bell },
  { id: "data", labelKey: "settings.data", icon: Database },
] as const;

type TabId = (typeof TABS)[number]["id"];

const TAB_KEY = "humoyun.settings.tab";
const isTabId = (v: string): v is TabId => TABS.some((t) => t.id === v);

// ---------------------------------------------------------
// Which pane you were last reading lives in localStorage, which is an external
// store: reading it during render would not survive hydration, and writing it
// into state from an effect costs a second render. useSyncExternalStore is the
// shape React provides for exactly this.
// ---------------------------------------------------------
const tabListeners = new Set<() => void>();
let cachedTab: TabId | null = null;

function subscribeTab(fn: () => void) {
  tabListeners.add(fn);
  return () => { tabListeners.delete(fn); };
}

function tabSnapshot(): TabId {
  if (cachedTab) return cachedTab;
  try {
    const saved = localStorage.getItem(TAB_KEY);
    cachedTab = saved && isTabId(saved) ? saved : "profile";
  } catch {
    cachedTab = "profile";
  }
  return cachedTab;
}

const tabServerSnapshot = (): TabId => "profile";

function writeTab(next: TabId) {
  cachedTab = next;
  try { localStorage.setItem(TAB_KEY, next); } catch { /* private mode */ }
  tabListeners.forEach((fn) => fn());
}

export default function SettingsPage() {
  const router = useRouter();
  const { t } = useT();
  const email = useStore((s) => s.email);
  const tab = React.useSyncExternalStore(subscribeTab, tabSnapshot, tabServerSnapshot);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const tabRefs = React.useRef<(HTMLButtonElement | null)[]>([]);

  // Reminders keep running for the session once they are switched on, so the
  // engine is woken here rather than inside the panel that configures it.
  React.useEffect(() => { startReminders(); }, []);

  function selectTab(next: TabId, focusPanel = false) {
    writeTab(next);
    if (focusPanel) requestAnimationFrame(() => panelRef.current?.focus());
  }

  function onTabKeyDown(e: React.KeyboardEvent, index: number) {
    const last = TABS.length - 1;
    let next = index;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else return;
    e.preventDefault();
    selectTab(TABS[next].id);
    tabRefs.current[next]?.focus();
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle={accountLabel(email) ?? undefined}
        actions={
          <Button variant="ghost" size="sm" onClick={signOut}>
            <LogOut className="size-3.5" />
            Sign out
          </Button>
        }
      />

      {/* Wide, so the body and the header start at the same 32px page padding
          as every other page instead of being centred in a narrower box. The
          1040 cap sits on the grid instead: the pane nav takes 196px of it,
          and a settings row needs room for its words and its control without
          its lines running the full width of a large screen. */}
      <PageBody wide>
        <div className="grid max-w-[1040px] gap-6 lg:grid-cols-[196px_minmax(0,1fr)] lg:gap-8">
          <div
            role="tablist"
            aria-label="Settings sections"
            data-tour="settings.tabs"
            className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 lg:sticky lg:top-0 lg:mx-0 lg:flex-col lg:gap-px lg:self-start lg:overflow-visible lg:px-0"
          >
            {TABS.map(({ id, labelKey, icon: Icon }, i) => {
              const label = t(labelKey);
              const active = tab === id;
              return (
                <button
                  key={id}
                  ref={(el) => { tabRefs.current[i] = el; }}
                  role="tab"
                  id={`settings-tab-${id}`}
                  data-tour={`settings.tab-${id}`}
                  aria-selected={active}
                  aria-controls="settings-panel"
                  tabIndex={active ? 0 : -1}
                  onClick={(e) => selectTab(id, e.detail > 0)}
                  onKeyDown={(e) => onTabKeyDown(e, i)}
                  // The shape of a sidebar row: h-8, a 16px icon, 14px ink-2,
                  // and the current one grey (bg-active), never blue.
                  className={cn(
                    "flex h-8 shrink-0 cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-md px-2.5 text-[14px] lg:w-full",
                    "touch:h-11 touch:gap-3 touch:px-3",
                    "transition-colors duration-150",
                    active
                      ? "bg-active font-medium text-ink"
                      : "text-ink-2 hover:bg-hover hover:text-ink",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", active ? "text-ink" : "text-ink-3")} />
                  {label}
                </button>
              );
            })}
          </div>

          <div className="min-w-0">
            <div
              ref={panelRef}
              id="settings-panel"
              role="tabpanel"
              aria-labelledby={`settings-tab-${tab}`}
              tabIndex={-1}
              // Two panes share a tab on Notifications and Data; they stand
              // apart by space, not by a rule.
              className="flex min-w-0 flex-col gap-10 outline-none"
            >
              {tab === "profile" && <ProfileSection />}
              {tab === "appearance" && <AppearanceSection />}
              {tab === "calendar" && <CalendarSection />}
              {tab === "salah" && <SalahSection />}
              {tab === "umr" && <UmrSection />}
              {tab === "notifications" && (
                <>
                  <NotificationsSection />
                  <TelegramSection />
                  <ClaudeSection />
                </>
              )}
              {tab === "data" && (
                <>
                  <DataSection />
                  <TrashSection />
                </>
              )}
            </div>

            <ShortcutsCard />
          </div>
        </div>
      </PageBody>

      <PageTour id="settings" steps={SETTINGS_TOUR} />
    </>
  );
}

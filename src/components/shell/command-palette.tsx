"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Search, GraduationCap, CircleX, CalendarDays, Sun, Inbox, BookOpen, Flame, Moon,
  Target, BarChart3, ClipboardCheck, Settings,
  Plus, CornerDownLeft, CheckSquare, Circle, SunMedium, MoonStar, Clapperboard,
  MonitorPlay, Boxes,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { MEDIA_KIND_LABELS } from "@/lib/types";
import { friendlyDate, todayISO } from "@/lib/date";
import { Modal } from "@/components/ui/overlays";
import { Kbd } from "@/components/ui/primitives";

interface Command {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
  keywords?: string;
}

export function CommandPalette() {
  const router = useRouter();
  const commandOpen = useStore((s) => s.commandOpen);
  const setCommandOpen = useStore((s) => s.setCommandOpen);
  const tasks = useStore((s) => s.tasks);
  const books = useStore((s) => s.books);
  const habits = useStore((s) => s.habits);
  const goals = useStore((s) => s.goals);
  const projects = useStore((s) => s.projects);
  const media = useStore((s) => s.media);
  const openInspector = useStore((s) => s.openInspector);
  const setSelectedDate = useStore((s) => s.setSelectedDate);
  const setTheme = useStore((s) => s.setTheme);

  const [query, setQuery] = React.useState("");
  const [cursor, setCursor] = React.useState(0);
  const listRef = React.useRef<HTMLDivElement>(null);

  const close = React.useCallback(() => {
    setCommandOpen(false);
    setQuery("");
    setCursor(0);
  }, [setCommandOpen]);

  const go = React.useCallback((href: string) => { router.push(href); close(); }, [router, close]);

  const commands = React.useMemo<Command[]>(() => {
    const nav: Command[] = [
      { id: "n-today", label: "Today", group: "Go to", icon: Sun, run: () => go("/") },
      { id: "n-cal", label: "Calendar", group: "Go to", icon: CalendarDays, run: () => go("/calendar") },
      { id: "n-inbox", label: "Inbox", group: "Go to", icon: Inbox, run: () => go("/inbox") },
      { id: "n-projects", label: "Projects", group: "Go to", icon: Boxes, run: () => go("/projects") },
      { id: "n-books", label: "Books", group: "Go to", icon: BookOpen, run: () => go("/consumption/books") },
      { id: "n-watch", label: "Films & Anime", group: "Go to", icon: Clapperboard, run: () => go("/consumption/films") },
      { id: "n-youtube", label: "YouTube", group: "Go to", icon: MonitorPlay, run: () => go("/consumption/youtube") },
      { id: "n-habits", label: "Habits", group: "Go to", icon: Flame, run: () => go("/habits") },
      { id: "n-salah", label: "Salah", group: "Go to", icon: Moon, run: () => go("/salah") },
      { id: "n-tahajjud", label: "Tahajjud", group: "Go to", icon: MoonStar, keywords: "salah night qiyam last third", run: () => go("/salah?view=tahajjud") },
      { id: "n-revision", label: "Revision", group: "Go to", icon: GraduationCap, keywords: "learn lesson review memorise muroja'a takror spaced repetition", run: () => go("/revision") },
      { id: "n-mistakes", label: "Error log", group: "Go to", icon: CircleX, keywords: "mistake error wrong xato oshibka redo past paper", run: () => go("/mistakes") },
      { id: "n-goals", label: "Goals", group: "Go to", icon: Target, run: () => go("/goals") },
      { id: "n-stats", label: "Stats", group: "Go to", icon: BarChart3, run: () => go("/stats") },
      { id: "n-review", label: "Weekly review", group: "Go to", icon: ClipboardCheck, run: () => go("/review") },
      { id: "n-settings", label: "Settings", group: "Go to", icon: Settings, run: () => go("/settings") },
    ];

    const actions: Command[] = [
      {
        id: "a-new", label: "New task", hint: "N", group: "Actions", icon: Plus,
        run: () => { close(); window.dispatchEvent(new CustomEvent("humoyun:quick-add")); },
      },
      {
        id: "a-today", label: "Jump to today", group: "Actions", icon: Sun,
        run: () => { setSelectedDate(todayISO()); go("/calendar"); },
      },
      {
        id: "a-light", label: "Switch to light theme", group: "Actions", icon: SunMedium,
        run: () => { setTheme("light"); close(); },
      },
      {
        id: "a-dark", label: "Switch to dark theme", group: "Actions", icon: MoonStar,
        run: () => { setTheme("dark"); close(); },
      },
    ];

    const taskResults: Command[] = tasks
      .filter((t) => t.status !== "dropped")
      .slice(0, 400)
      .map((t) => ({
        id: `t-${t.id}`,
        label: t.title || "Untitled",
        hint: t.date ? friendlyDate(t.date) : "Inbox",
        group: "Tasks",
        icon: t.status === "done" ? CheckSquare : Circle,
        keywords: t.tags.join(" "),
        run: () => { if (t.date) setSelectedDate(t.date); openInspector(t.id); close(); },
      }));

    const bookResults: Command[] = books.map((b) => ({
      id: `b-${b.id}`, label: b.title, hint: b.author ?? "Book", group: "Books",
      icon: BookOpen, run: () => go("/consumption/books"),
    }));

    const habitResults: Command[] = habits.filter((h) => !h.archived).map((h) => ({
      id: `h-${h.id}`, label: h.name, hint: "Habit", group: "Habits",
      icon: Flame, run: () => go("/habits"),
    }));

    const goalResults: Command[] = goals.map((g) => ({
      id: `g-${g.id}`, label: g.title, hint: g.horizon, group: "Goals",
      icon: Target, run: () => go("/goals"),
    }));

    const projectResults: Command[] = projects.map((p) => ({
      id: `pj-${p.id}`,
      label: p.name || "Untitled project",
      hint: p.status,
      group: "Projects",
      icon: Boxes,
      run: () => go("/projects"),
    }));

    const mediaResults: Command[] = media.map((m) => ({
      id: `md-${m.id}`,
      label: m.title,
      hint: m.creator ?? m.channel ?? MEDIA_KIND_LABELS[m.kind],
      group: m.kind === "youtube" || m.kind === "playlist" ? "YouTube" : "Films & Anime",
      icon: m.kind === "youtube" || m.kind === "playlist" ? MonitorPlay : Clapperboard,
      keywords: [m.genre, m.topic, m.series, m.channel].filter(Boolean).join(" "),
      run: () => go(m.kind === "youtube" || m.kind === "playlist" ? "/consumption/youtube" : "/consumption/films"),
    }));

    return [
      ...actions, ...nav, ...taskResults, ...bookResults,
      ...mediaResults, ...habitResults, ...goalResults, ...projectResults,
    ];
  }, [tasks, books, media, habits, goals, projects, go, close, openInspector, setSelectedDate, setTheme]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return commands.filter((c) => c.group === "Actions" || c.group === "Go to").slice(0, 14);
    }
    const scored = commands
      .map((c) => {
        const label = c.label.toLowerCase();
        const kw = (c.keywords ?? "").toLowerCase();
        let score = -1;
        if (label.startsWith(q)) score = 100;
        else if (label.includes(q)) score = 60;
        else if (kw.includes(q)) score = 40;
        else if (q.split(" ").every((w) => label.includes(w))) score = 25;
        return { c, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 40);
    return scored.map((x) => x.c);
  }, [commands, query]);

  // A new query puts the cursor back on the first result (adjusted during render).
  const [prevQuery, setPrevQuery] = React.useState(query);
  if (prevQuery !== query) {
    setPrevQuery(query);
    setCursor(0);
  }

  React.useEffect(() => {
    if (!commandOpen) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [cursor, commandOpen]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(c + 1, filtered.length - 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    if (e.key === "Enter") { e.preventDefault(); filtered[cursor]?.run(); }
  }

  return (
    <Modal open={commandOpen} onClose={close} width={560}>
      <div className="flex items-center gap-2.5 border-b border-line px-4">
        <Search className="size-[18px] shrink-0 text-ink-3" />
        <input
          data-bare-field
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          enterKeyHint="go"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Search tasks, books, habits — or run a command"
          className="h-[52px] min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-4"
        />
        <Kbd>Esc</Kbd>
        {/* esc is a key a phone does not have. */}
        <button
          type="button"
          onClick={close}
          className="hidden h-11 shrink-0 px-1 text-[16px] font-medium text-ink cursor-pointer touch:block"
        >
          Cancel
        </button>
      </div>

      {/* On a phone the list ends where the keyboard begins (--vvh-app). */}
      <div
        ref={listRef}
        className="max-h-[52vh] overflow-y-auto overscroll-contain p-1.5 max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-120px)]"
      >
        {filtered.length === 0 && (
          <p className="px-3 py-8 text-center text-[14px] text-ink-3">No matches for “{query}”.</p>
        )}
        {filtered.map((c, i) => {
          // group header wherever the group changes from the previous row
          const showGroup = i === 0 || c.group !== filtered[i - 1].group;
          const Icon = c.icon;
          const active = i === cursor;
          return (
            <React.Fragment key={c.id}>
              {showGroup && (
                <p className="px-2.5 pb-1.5 pt-3 text-[12px] text-ink-3 first:pt-1.5">
                  {c.group}
                </p>
              )}
              <button
                data-index={i}
                onMouseMove={() => setCursor(i)}
                onClick={() => c.run()}
                className={cn(
                  "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left cursor-pointer transition-colors",
                  "touch:h-11",
                  // The cursor is a place in a list, not a "now", so it is grey.
                  active ? "bg-active" : "hover:bg-hover",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-ink" : "text-ink-3")} />
                <span className={cn("flex-1 truncate text-[14px]", active ? "text-ink" : "text-ink-2")}>
                  {c.label}
                </span>
                {c.hint && <span className="shrink-0 text-[13px] text-ink-3">{c.hint}</span>}
                {active && <CornerDownLeft className="size-3.5 shrink-0 text-ink-3 touch:hidden" />}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 text-[12px] text-ink-3">
        <span className="flex items-center gap-1 touch:hidden"><Kbd>↑</Kbd><Kbd>↓</Kbd> to move</span>
        <span className="flex items-center gap-1 touch:hidden"><Kbd>↵</Kbd> to open</span>
        <span className="ml-auto tnum">
          {filtered.length} {filtered.length === 1 ? "result" : "results"}
        </span>
      </div>
    </Modal>
  );
}

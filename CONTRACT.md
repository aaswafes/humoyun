# Qalamchi — build contract

Read this before writing a line. Everything here already exists and works; do not
re-invent it, do not edit the files listed under "Do not touch".

## The product

A calendar-first personal operating system. Notion's structure (checkboxes, inline
editing, tints, templates) with Apple's manners (hairlines, springs, restraint,
tabular numerals). One user, their whole life: tasks, events, reading plans, habits,
salah, goals, the Umr time ledger, and weekly review. One owner, English only.

## Stack

Next.js 16 (App Router, Turbopack default — never pass `--turbopack`), React 19,
TypeScript, Tailwind v4 (tokens live in CSS via `@theme inline`, there is NO
tailwind.config.ts), Zustand, Supabase (auth + Postgres + RLS), lucide-react icons,
`motion` (Framer Motion v13 namespace) only where a spring genuinely helps,
`@dnd-kit/*` for drag and drop, `adhan` for prayer times.

Next 16 notes: `params`/`searchParams` are async; `middleware.ts` is `proxy.ts`;
`next lint` is gone.

## Design language — non-negotiable

The app is **design B, the timetable ledger**, chosen by the owner on 2026-12-17.
**`docs/design/B.md` is the authority on every visual decision**; where anything
in this file disagrees with it about looks, B.md wins. The reference screen is
`docs/design/b/today.html` (with `today-desktop.png` and `today-phone.png`).
The summary: calm and exact, like Linear or Vercel. A light grey ground, white
cards on 1px borders, black type, clock times in Geist Mono like a mosque
timetable, and one Samarkand blue that means *now* and *next* and nothing else.

**Colour.** Never write a raw hex or a Tailwind palette colour (`bg-slate-100`,
`text-gray-500`) in a component. Only semantic tokens:

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg-canvas` | `#f8f8f8` | `#0b0b0b` | page ground |
| `bg-sunken` | `#f8f8f8` | `#0b0b0b` | sidebar / app chrome — the same as the ground, no divider |
| `bg-raised` | `#ffffff` | `#141414` | cards, popovers, inputs |
| `bg-hover` / `bg-active` | black / white at 4% / 6.5% (dark 5% / 9%) | | hover; pressed, current nav item, progress track |
| `bg-selected` | accent at 8% | accent at 16% | a selected row |
| `bg-control` / `hover:bg-control-hover` | black at 7.5% / 11% | white at 9% / 13% | fill of a secondary button |
| `text-ink` | `#0a0a0a` | `#ededed` | primary text |
| `text-ink-2` | `#474747` | `#c7c7c7` | secondary text, nav items |
| `text-ink-3` | `#6b6b6b` | `#a1a1a1` | meta, captions, column headers, icons (passes 4.5:1) |
| `text-ink-4` | `#a3a3a3` | `#5e5e5e` | placeholders, disabled, decoration — never text someone must read |
| `border-line` | black at 10% | white at 10% | card borders, dividers |
| `border-line-soft` | black at 6% | white at 6.5% | row rules *inside* a card |
| `border-line-strong` | black at 17% | white at 18% | input and control borders |
| `bg-accent` `text-accent` `bg-accent-soft` `text-accent-ink` | `#1d5fbf` | `#5b9bf5` | Samarkand blue: now, next, focus |
| `text-success` `text-warn` `text-danger` + `-soft` variants | | | real states that need action |
| `material` | | | a solid ground-coloured surface (B has no glass; the name is kept for callers) |
| `surface` | | | raised + 1px border + radius, in one utility |
| `hairline-b` / `-t` / `-l` / `-r` | | | 1px inset separators |

The accent preset is still called `"blue"`; it now *is* Samarkand blue. Nothing at
rest has a shadow: `--shadow-sm` is a 1px ring in `line`, `--shadow-md` the same
ring with a hint of drop. Only what floats (menus, popovers, dialogs, sheets,
toasts) uses `--shadow-lg` / `--shadow-pop`.

**Accent means now and next, and nothing else:** the current task or time block,
the next prayer, today's date in a calendar, the now-line in a time grid, focus
rings and a focused input's border. No more than two accent elements on a screen.
**The primary button is an `ink` fill**, never the accent; secondary buttons use
`bg-control`; ghost buttons have none. The current nav item and selected segment
are grey (`bg-active`), not blue. Done is ink: a ticked checkbox is an ink square.
No gradients, no glass, no glows, no emoji in the interface.

Entity colours (tasks, books, habits, tags) use the ten **tints**. Put `tint-${color}`
on an element then read `var(--tint)`, `var(--tint-soft)`, `var(--tint-ink)`. Tints
are already tuned for both themes — never hand-pick a dark-mode value. In B they stay
small: an 8px dot or a soft chip, never a large tinted fill or a tinted square behind
an icon.

**Type.** **Geist** for the interface, **Geist Mono** for clock times; both are
loaded by next/font and preloaded. **Sentence case everywhere** — no uppercase,
letter-spaced micro-labels. Page titles 24px bold `tracking-[-0.02em]` (20px on the
phone); card titles 16px medium; body and row titles 14px; meta 13px `text-ink-3`;
column headers and captions 12px `text-ink-3`. Every clock time is `font-mono tnum`.
`display-serif` keeps its name for compatibility but now means **display
numerals**: Geist Mono, upright, weight 400, tracking −0.04em, for the timetable, a
stat's headline and a day number — never for words. Every number that changes
(timers, counts, prices, stats) gets `tnum`. The full scale is under "Type scale".

**Shape and space.** Radii: `rounded-xs` 3px, `rounded-sm` 4px (chips, checkboxes),
`rounded-md` 6px (buttons, inputs, nav and menu items), `rounded-lg` 8px (cards,
popovers), `rounded-xl` 12px (dialogs, sheets), `rounded-2xl` 16px. `rounded-full`
only for counts, avatars and the phone's + button, never for buttons. Cards are
`bg-raised border border-line rounded-lg`, no shadow, `px-5`; rows are 44px (one line)
or 56px (two), split by `border-line-soft`. Cards sit on a 12-column grid with a 12px
gap. Page padding 32px on the desktop, 16px sides / 20px top on the phone.

**Motion.** 120–260ms, `ease-[var(--ease-out-apple)]`. A button's press feedback is a
1px drop. Animate transform and opacity only. Entrance classes exist: `anim-fade`,
`anim-pop`, `anim-slide`, `anim-check`. Respect reduced-motion (already handled
globally).

**Interaction rules.** `cursor-pointer` on everything clickable. Icon-only buttons get
`aria-label`. Hit areas ≥28px. Focus rings are global — never remove them. Destructive
actions confirm via `ConfirmDialog`. Empty states always offer the action that fills them.

## Existing API — use it, don't rebuild it

### `@/lib/store` (Zustand)

```ts
const { tasks, books, media, habits, habitLogs, goals, projects,
        prayers, dayLogs, umrLogs, reviews, tags,
        profile, ready, selectedDate, calendarView, hour12 } = useStore();
```

Prefer narrow selectors — `useStore(s => s.tasks)` — over destructuring the whole store.

Generic optimistic CRUD (writes to Supabase, rolls back and toasts on failure):

```ts
insert(collectionKey, partialRow) -> full row     // id/user_id/timestamps filled in
patch(collectionKey, id, changes)
remove(collectionKey, id)
removeWhere(collectionKey, predicate)
```

Collection keys: `tasks books media habits habitLogs goals projects
prayers dayLogs umrLogs reviews tags`.

Semantic actions already written — call these instead of hand-rolling:

```ts
addTask(partial) toggleTask(id) moveTask(id, date, startMin?) duplicateTask(id)
addSubtask(parentId, title) createSeries(base, recurrence) deleteSeries(seriesId, from?)
logHabit(habitId, date, count?) toggleHabit(habitId, date)
setPrayer(date, name, status) cyclePrayer(date, name)
setDayLog(date, changes) setReview(weekStart, changes)
logUmr({date?, category, minutes, label?, startMin?})
setTaskUmr(taskId, category|null) setHabitUmr(habitId, category|null)
scheduleBook(bookId, { startDate, pagesPerDay, endDate, skipWeekdays, replace })
unscheduleBook(bookId, from?) logReading(bookId, page)
startTimer({taskId,label,mode,targetMinutes}) pauseTimer() resumeTimer() stopTimer(save)
setSelectedDate(iso) setCalendarView(v) openInspector(taskId|null)
toast({title, description?, tone?: 'default'|'success'|'danger', action?})
setTheme(t) setAccent(a) updateProfile(changes)
```

Selectors exported from the same module:
`tasksOn(tasks,date)`, `subtasksOf`, `inboxTasks`, `overdueTasks`, `completionOn`,
`habitStreak`, `prayerStreak`, `orderBetween(before,after)`, `uid()`.

### `@/lib/username`

An account is a **username and a password**. No email, no confirmation step.
`emailForUsername` stores the name as an address inside `users.qalamchi.app`,
which is an identifier and not an inbox; `credentialToEmail` passes anything
containing `@` through untouched, because accounts made before this have real
addresses. **Never print `user.email` on a screen** — `accountLabel(email)`
gives the username for a username account and the address for an older one, and
`isUsernameAccount(email)` says which word to put on the label.

Creating the account is `/api/auth/signup`, server-side with the service-role
key, because the browser's `supabase.auth.signUp` can only ever make an
unconfirmed user and that confirmation mail is what kept not arriving.

### `@/lib/date`

`todayISO toISO fromISO addDays addMonths diffDays isToday isPast weekday startOfWeek
endOfWeek weekDates startOfMonth endOfMonth monthGrid isSameMonth daysBetween monthName
dayName dayNameOf dayNumber yearOf weekdayHeaders formatDate friendlyDate formatTime
formatRange parseTime formatDuration formatClock nowMinutes quarterOf weekNumber`

Dates are always `'yyyy-MM-dd'` local strings. Times are integer minutes from midnight.
Never call `toISOString()` on a user-facing date.

### `@/lib/types`

All entity interfaces plus `TINTS`, `ACCENTS`, `PRAYER_NAMES`, `PRAYER_LABELS`,
`PRIORITY_LABELS`, `TABLE_OF`, `UMR_CATEGORIES`. The Umr *category type* is here
because it is a column type; everything else about Umr is in `@/lib/umr`.

### `@/lib/parse`

`parseTask(input, weekStart)` — natural language to `{title,date,start_min,end_min,
duration_min,tags,priority}`. Reuse it anywhere the user types a task.

### `@/lib/prayer`

`prayerTimesFor(iso, {latitude,longitude,method,madhab})` → minutes for fajr, sunrise,
dhuhr, asr, maghrib, isha, lastThird. `currentPrayer(times, minutesNow)`.
`CALC_METHODS`, `CITY_PRESETS`. Calculated locally — no network.

### UI kit

`@/components/ui/primitives`: `Button IconButton Checkbox Input Textarea InlineInput
AutoTextarea Segmented Badge Progress Ring Kbd Spinner Divider SectionLabel EmptyState
Skeleton Tooltip`

`@/components/ui/overlays`: `Popover MenuItem MenuSeparator MenuLabel Modal Sheet
ConfirmDialog TintPicker useMounted`

`@/components/ui/mini-calendar`: `MiniCalendar` (value, onChange, weekStart, markers)

`@/components/ui/toaster`: mounted globally, drive it with `toast()`.

`@/components/shell/page-header`: `PageHeader` (title, subtitle, actions, children) and
`PageBody` (wide?) — **every page starts with these two.**

`@/components/shell/quick-add`: `openQuickAdd()`

`@/hooks/use-hotkeys`: `useHotkeys(map, opts)`, `useNow(ms)`

## Page skeleton every route follows

```tsx
"use client";
export default function XPage() {
  return (
    <>
      <PageHeader title="…" subtitle="…" actions={…}>{/* view switchers */}</PageHeader>
      <PageBody wide>…</PageBody>
    </>
  );
}
```

The route group `(app)` already provides sidebar, command palette, quick add, task
inspector and timer bar. Pages render content only.

## Do not touch

`src/app/globals.css`, `src/app/layout.tsx`, `src/lib/*`, `src/hooks/*`,
`src/components/ui/*`, `src/components/shell/*`, `src/proxy.ts`, `src/app/login/*`,
`src/app/(app)/layout.tsx`, `package.json`.

(The phone pass amended the shell, the kit and globals.css on the owner's
explicit request — see "Addendum — the phone" at the end. The list still holds
for feature work.)

If you genuinely need a new shared primitive, put it in your own feature folder and
export it — do not edit the shared kit.

## Quality bar

- TypeScript strict. No `any` without a comment explaining why.
- No `useEffect` that could be derived state. No fetching — the store holds everything.
- Lists over ~60 rows need windowing or pagination.
- Every interactive element: keyboard reachable, labelled, visible focus.
- Both themes must be checked. Both. The tints handle it if you use them.
- Write the comment that explains *why*, never the one that restates the code.

---

# Addendum — standards settled after the first review

The first build drifted in a few places because these were never pinned down.
They are pinned now.

## Type scale

Text, in px: **11, 12, 12.5, 13, 13.5, 14, 15, 16, 18, 20, 24**. Nothing below 11px,
nothing between these steps. The display numerals add **22, 30, 32 and 44**, and
those four sizes belong to `display-serif` alone.

`display-serif` (display numerals: Geist Mono by default) has exactly four sizes
and no others:

| Size | Role |
|---|---|
| `text-[30px]` | timetable numerals — the prayer times on Today (22px on the phone) |
| `text-[44px]` | section hero — focus dial clock, Day-view date |
| `text-[32px]` | stat headline |
| `text-[22px]` | card stat |

64px is retired: nothing in the app is set that large any more.

Editable sheet and panel titles are `text-[18px] font-semibold tracking-[-0.01em]`.

## Hit areas

Minimum **28px effective** on every interactive element. A smaller glyph is fine
as long as padding brings the box to 28px (`-m-1 p-1` is the usual trick). Prefer
`IconButton` — its `sm`/`md`/`lg` are already 24/28/36px, so use `md` or larger for
anything that is not inside a dense row that already has a big parent target.

## Shared primitives — use these, do not rebuild them

`@/components/ui/form` now exports:

- `Field` — renders a real `<label for>`, description and error, and hands your
  control `{ id, aria-describedby, aria-invalid }`. **Every labelled input goes
  through this.** No more bare `<label>` next to a bare `<Input>`.
- `Select` — the one dropdown. Keyboard-operable, labelled, styled with the kit.
  Replaces every hand-rolled trigger + Popover + button-list.
- `Toggle` — switch with `role="switch"` and a proper label.
- `MiniEmpty` — compact empty state for rail cards and panels, where `EmptyState`
  (py-14) is far too tall.
- `VisuallyHidden` — for the text alternative behind a chart, heatmap or graphic.
  Point at it with `aria-describedby`.
- `SwatchCheck` — contrast-safe tick for a selected colour swatch. Never put a
  bare white check on a light tint.

`@/lib/habits` is the single source of truth for habit scheduling:
`habitScheduledOn`, `weeklyTarget`, `isHabitComplete`, `habitStreakOn`,
`buildLogIndex`, `loggedThisWeek`, `cadenceLabel`. **Never read `habit.weekdays`
directly.** `weekdays` always means weekday indices; `times_per_week` carries N for
the `custom` cadence. Anything that answers "is this habit due today" imports
`habitScheduledOn`.

## Projects

`src/components/projects/` owns the surface. Read `project-model.ts` first: it is
the single source of truth for a project's numbers.

- `buildProjectIndex(projects, tasks)` → `index.stats(id)`. Board, list,
  timeline and sheet all read the same index, so three views can never disagree
  about how far along a project is. **Never count a project's tasks by hand.**
- Only top-level tasks count (`parent_id === null`); a subtask inherits its
  parent's `project_id` for labelling and is deliberately not in the denominator.
  A `dropped` task leaves the denominator too — it is a decision, not a debt.
- A **milestone is a task**, `kind: "milestone"` with a date, inside the project.
  There is no milestones table and there must not be one — the calendar and the
  timeline already draw them.
- Deleting a project unlinks its tasks and keeps them. `useProjectActions`
  wraps that in one `batchUndo` step; go through the hook, not `remove` directly.
- Attention flags come from `projectAttention`. `danger` is for a due date that
  has already passed and nothing else; everything else is `quiet`.

## Consumption — the three shelves, one section

Books, Films & Anime and YouTube are **one section called Consumption**, at
`/consumption/{books,films,youtube}`, with one sidebar entry and one tab strip
(`src/components/consumption/tabs.tsx`). The shelves themselves were not
redesigned — only the chrome merged. Each keeps its own toolbar, views, add
button and sheet.

- The views live in `src/components/consumption/{books,films,youtube}-view.tsx`
  and the route files under `src/app/(app)/consumption/` do nothing but render
  one. A view renders its own `PageHeader` (titled with `nav.consumption`),
  then `<ConsumptionTabs active="…" />`, then its `PageBody`.
- `/books`, `/watch` and `/youtube` are permanent redirects in `next.config.ts`.
  They exist for bookmarks and old deep links; **link to `/consumption/…`
  inside the app**, or every in-app navigation pays for a round trip.
- The sidebar lights **one** entry: the longest `href` the path starts with.
  A plain `startsWith` per item lit two things at once as soon as one route sat
  under another, which is why the rule is stated rather than inferred.

Underneath, they are still one surface drawn three times: cards in a grid,
grouped by whatever the toolbar is grouping by. `src/components/shelf/` owns
what they share.

- `ShelfDnd` / `ShelfGroup` / `ShelfItem` make a card draggable **between
  shelves**, and nothing else. A drop re-files the card under the group it
  landed on. It is deliberately not a reorder — these shelves sort by title,
  pace and progress, never by hand, so a card dropped between two others would
  spring back, and a drag that appears to do something and doesn't is the whole
  bug this pass was about.
- Drag is off unless the current grouping is one a drop can honestly change:
  status, kind, genre, topic, series. **Author, creator and channel are facts
  about the work, not shelves you choose** — dragging never rewrites them, and
  the grip does not appear.
- Empty groups stay in the model and are hidden at rest, then appended **at the
  end** for the length of a drag. A shelf you cannot see is a shelf you cannot
  drop on; inserting one above the cursor mid-drag would slide the target out
  from under it.
- A drop runs the same code the sheet's status menu runs. Finishing a book moves
  the bookmark to the last page, pausing one asks for a resume date. If those
  ever disagree, the drag is wrong, not the menu.

## Umr — the time ledger

Umr is a lifetime, counted. Every minute the app knows about belongs to one of
six kinds of living: **taʼlim** (learning), **ibodat** (worship), **xordiq**
(restoring yourself), **dam** (amusement), **inson** (people) and **isrof**
(waste). The section is `/umr` in the Plan group. (A separate `/umr/stats` page and the
Focus timer that fed most of the ledger were both removed on 2026-12-17.)

**Isrof is not Dam.** Dam is amusement you chose and budgeted for; Isrof is
time that left nothing behind. Keeping them apart is the point — one bucket
called "not work" would hide the difference. Isrof is deliberately **uncapped**:
you do not ration waste, you drive it to zero, so it has no ratio and does not
spend the Dam budget.

**Adding a kind means SQL.** Six CHECK constraints name the allowed words
(`tasks`, `habits`, `focus_sessions.umr` + `.umr_kinds` — the table stays though nothing reads it — `umr_logs`), and a
CHECK can only be widened by dropping and re-adding it. `docs/sql/umr-isrof.sql`
is the worked example. Everything in TypeScript derives from `UMR_CATEGORIES`,
so a seventh kind is one line there plus one SQL file — never a hand-written
`{ talim: 0, ibodat: 0, … }` map, which is why `ZERO_TOTALS` builds itself.
Until the SQL runs, the write fails and `writeFailure` in the store turns the
constraint violation into a sentence that names the file to run.

**The rule the section exists for.** Dam is capped at a share of taʼlim —
ten minutes of study buys one minute of games, by default. That cap is the
reason everything funnels through **one** module: if study time and game time
were counted by two different pieces of code the cap would drift and mean
nothing.

### `@/lib/umr` is the only place any of this is decided

`UMR_CATEGORIES`, `UMR_META` (label, gloss, examples, tint), `parseUmrPrefs` /
`writeUmrPrefs`, `buildUmrIndex`, `taskCategory`,
`habitCategory`, `buildLedger`, `totalsOf`, `damBalance`, `ratioPhrase`.
**No surface re-derives a category or a budget.** `@/components/umr/use-umr`
wraps it for React (`useUmrLedger`, `useDamBalance`, `useSetUmrPrefs`) and
`@/components/umr/derive` holds every statistic, as pure functions.

### What is stored, and what is not

Almost nothing is stored. Prayers, habit ticks and sleep are already rows; Umr
reads them. Focus sessions and timer minutes on tasks are **not** counted any
more: the timer was removed, and the owner chose to let its history go too. Only two things were added:

- `tasks.umr` and `habits.umr` — nullable text, checked against the five names.
  **Null means nobody has said yet**, which is not the same as "none": the Umr
  page lists exactly those rows for triage, and answering once writes the
  category onto the task or habit so it never has to be answered again.
- `umr_logs` — the minutes nothing else records: sleep, meals, a commute, an
  hour on the phone. One user, their own rows, the same four `own_*` policies
  every other table carries. `docs/sql/umr.sql`, applied.

Everything else — the ratio, the budget window, the minutes a prayer is worth,
the kind and tag rules, the minutes a habit tick is worth, where sleep goes —
lives in `profiles.prefs.umr`, so retuning a rule never needs a migration.

### Fixing the record, on any day

`UmrEntryList` gives every row a menu: a hand-logged minute offers delete; a
prayer, a habit and sleep each open the page that owns them rather than
pretending this list does.

### The honesty rules, which must not be softened

- **Nothing is estimated.** A minute is in the ledger because a row records it
  or the user said so. Prayers are the single declared
  figure, at a length the user sets, and every surface that shows them says so.
- **The gap stays visible.** Bars are drawn against the whole 24 hours, not
  against what was recorded, so the hours nothing knows about read as empty
  space instead of being normalised away.
- **The cap warns, never blocks.** Logging Dam past the budget asks once and
  then goes through. A ledger you lie to in order to stay under a self-imposed
  cap is worth nothing, and every other number on the page depends on it.
- **The budget does not roll over.** An unspent hour on Monday buys nothing on
  Tuesday — the only version of the rule that cannot be gamed.
- **Balance is a description, not a score.** The panel says so out loud: a week
  spent almost entirely on taʼlim reads low, and may be exactly the right week.

### Drawing a category

Tints are theme-aware and tint-set aware, so a hex value in a chart is wrong in
dark mode and wrong again under "vivid". Custom properties inherit through SVG:
put `tint-<name>` on a `<g>` and every shape inside reads `var(--tint)`. That is
why no chart in this section names a colour.

## Accessibility floor

- Anything clickable is a `<button>` (or has `role`, `tabIndex={0}` and a key handler).
  A `<div onClick>` is a bug.
- Never nest interactive elements. A row that is itself clickable cannot contain
  buttons — make the row a non-interactive container with an explicit primary button,
  or drop the row handler.
- Every input has an accessible name via `Field`. A placeholder is not a name.
- State is never carried by colour alone — pair it with an icon, a shape or text.
- Any modal or portaled panel with `role="dialog"` needs `aria-modal`, initial focus,
  focus containment and focus restore on close. If that is more than the surface needs,
  use `Modal`/`Sheet` from the kit, which already do it, or drop the dialog role.
- Drag and drop always has a keyboard path. For dnd-kit that means adding
  `useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })`
  and a visible button that performs the same action on the current selection.
- **The card is the grab target, not just the grip.** Every draggable surface
  pairs `useDragBody(listeners)` from `@/components/ui/drag`, spread on the card
  or row body, with dnd-kit's own `attributes` + `listeners` on the grip — which
  gets `data-no-drag` so one press activates once. The grip is the affordance
  and the keyboard path; the pointer belongs on the body. Mark the card's title
  `{...DRAG_OK}` so the one control that is really content can still be grabbed.
  A grip-only draggable is a bug: it looks draggable and is not.
- Charts and heatmaps: focusable data or a `VisuallyHidden` summary, plus `<title>`
  on meaningful SVG shapes.

---

# The calm pass — density rules

The owner's words: *"too dense … simplify the UI … now it seems too much stuff on
display … but don't cut any feature, just make it look less overwhelming."*

So: **nothing is deleted. Things are folded, quietened, and given room.** If you find
yourself removing a capability, you have misread the brief — collapse it instead.

## The nine rules

1. **One hero per screen.** Exactly one element may use `display-serif` at 44px — or,
   on Today, the 30px timetable row. Everything else steps down to 32/22. Two big
   display numbers on one screen fight.

2. **Card budget: four.** At most four bordered surfaces visible without scrolling.
   Prefer whitespace and a hairline over a border. **A bordered card inside a bordered
   card is banned** — pick one level and let the inner content breathe.

3. **Collapsed by default.** Anything not needed the second the page opens starts folded
   behind a one-line summary that states its own value ("5h 20m planned · 1 unscheduled").
   Planning tools, analysis strips, secondary rails, option rows. Expansion state persists
   in localStorage per surface. The feature stays; only its resting state changes.

4. **Label diet.** **No uppercase micro-labels at all.** Labels are sentence case at
   12–13px (`text-ink-3`, or 13px medium `text-ink-2` for `SectionLabel`). If the
   content explains itself, the label is noise. Delete it.

5. **One number per idea.** "1 of 6 done · 5 still open" states the same fact twice, next
   to a ring that states it a third time. Choose the single clearest expression and drop
   the rest.

6. **Quiet by default.** Warning and danger colours are for things the user must act on
   *now*. Planning more than fits in a day is information, not an emergency — state it in
   `text-ink-3`, not in orange with a triangle. Reserve `--warn` and `--danger` for real
   failure.

7. **Room to breathe.** Section gap 32px (`space-y-8`). Card padding 16–20px. Between a
   heading and its content, 8–12px. Density lives in the rows, not in the chrome.

8. **Push text down a step.** Supporting copy that is `text-ink-2` today should mostly be
   `text-ink-3`; hints and units go to `text-ink-4`. Only what the user came for stays at
   `text-ink`.

9. **Two accents, visible.** At most two accent-coloured elements on screen at once. The
   accent marks *the* action or *the* selection — a screen where six things are blue has
   told the user nothing.

## What "folded" looks like

A folded section is a single row: a quiet label, its summary in `text-ink-3`, and a
chevron. It is a real `<button>` with `aria-expanded`, it animates open in 200ms, and it
remembers. It is never a dead end — the summary line always says what is inside.

## Applying this

Work surface by surface. For each one ask, in order:
- What did the user come to this screen to do? That is the hero. Everything else is
  support and should look like it.
- What is on screen that they did not ask for? Fold it.
- What is stated more than once? Say it once.
- What is bordered that could just be spaced?
- What is coloured that could be grey?

Then check your work against the nine rules literally, one by one.


---

# Addendum — customisation and language

## The one rule that is easy to break

`@theme inline` **inlines values into utilities**. `--radius-lg: 8px` there
compiles `rounded-lg` to `border-radius:8px` — a literal, which no runtime
override can reach. So every customisable token goes through a second
variable:

```css
:root      { --r-lg: 8px; --ui-font-sans: …; }
@theme inline { --radius-lg: var(--r-lg); --font-sans: var(--ui-font-sans); }
```

`rounded-lg` then compiles to `var(--r-lg)`, which `lib/customize.ts` can
re-point. **Adding a customisable token means adding a `--…` in `:root` and
pointing `@theme` at it — never a literal.** Verify by grepping the built CSS
for the utility; if it holds a number, it is not customisable.

## Appearance

`lib/customize.ts` owns the whole model. It lives in `profiles.prefs.ui`, a
jsonb column that already existed, so a new knob never needs a migration.

- `useStore().setAppearance(changes)` is the only way it changes. It paints
  first, then saves. `setTheme` and `setAccent` are thin wrappers over it.
- `applyAppearance()` writes CSS custom properties onto `<html>`. Nothing
  re-renders to change a colour.
- `theme` and `accent` still have real columns and are mirrored, so anything
  reading the profile stays correct. A **custom hex accent lives in prefs
  only** — the column's type cannot hold one.
- The pre-paint script in `layout.tsx` mirrors this logic from a localStorage
  copy. If you add a knob that affects first paint, add it there too, and keep
  it inside its `try` — a broken boot script is a white page.
- `zoom` on `<html>` is the interface-size control. Anything sized against the
  viewport must divide it back out: use `h-dvh-app`, never `h-dvh`.

The defaults, which an account with nothing saved gets, are **Geist** for
the interface, **Geist Mono numerals** for `display-serif`, Geist Mono for
clock times, **Samarkand blue** (the `"blue"` preset) and the B radii. Each
display face carries its own tracking, written to `--display-tracking`.

Fonts are loaded by `next/font` in `layout.tsx` with `preload: false` on
everything but the two defaults (Geist and Geist Mono), so the twelve
alternatives cost a first-time visitor nothing. next/font is a compile-time transform — **every option must
be a literal**, so the subset arrays are repeated rather than shared.

## Language

English only. Uzbek was removed on 2026-12-17. `lib/i18n.ts` still holds the
UI strings in one flat dictionary — `const { t } = useT()` and
`t("nav.today")` — so new strings may go there or inline; don't add a second
language without asking the owner.

## Storage keys stay `humoyun.*`

The product is Qalamchi; the localStorage prefix is not. Renaming the keys
would silently drop saved views, pinned items and every folded section for no
user-visible gain. The backup file's `app: "humoyun"` marker stays for the
same reason — old exports must keep importing.


---

# Sync — device copy, outbox, realtime

Added 2026-12-17. Code in `src/lib/sync/` (pure, unit-tested in
`tests/sync.test.mts`, run with `npm test`) and the glue in `src/lib/store.ts`.

- **Boot is cache-first.** `hydrate` opens from the IndexedDB copy
  (`sync/cache.ts`), then `refresh()` re-reads every table in the background and
  folds it in with `mergeSnapshot`. A table whose fetch fails keeps what it had —
  never replace a table with a partial page.
- **Every write goes through the outbox** (`sync/outbox.ts`), persisted in
  localStorage under `qalamchi.outbox.<userId>` *before* it is sent. Network
  failures retry forever (waiting for `online`); only a server *rejection* is
  dropped, rolled back and toasted. Writes keep their order (foreign keys).
  Never call `supabase.from(...).insert/update/delete` from a component for
  store-owned tables — go through `insert/patch/remove`.
- **Local wins while it is unconfirmed.** A refresh replays pending outbox ops
  over the server copy (`applyPending`) and keeps any row touched locally after
  the fetch began. Realtime events for a row with a pending outbox write are
  ignored; echoes of confirmed writes arrive in commit order, so they settle on
  what this device sent.
- **Realtime** (`subscribeRealtime`) listens to every store table plus
  `profiles`; RLS decides delivery. Tables must be in the `supabase_realtime`
  publication — `docs/sql/realtime-sync.sql`. A new store table needs adding there.
- Coming back to the tab (visibility/focus, >15 s since the last read) or coming
  back online re-reads. Signing out deletes the device copy; unsent writes stay
  queued for that account.
- `patch` sends only the changed fields, so two devices editing different
  fields of one row never overwrite each other.

# Backups

`backup.take_snapshot()` runs weekly via pg_cron (`qalamchi-weekly-backup`,
Saturday 22:00 UTC) and keeps the newest 8 JSON snapshots in
`backup.snapshots`. The `backup` schema is not reachable through the API.
`docs/sql/weekly-backup.sql` documents restoring.

# Zikr — a tab on Salah

`src/components/salah/zikr-*` owns it. Times used to sit here; it is now folded
inside Rhythm (`rhythm-view.tsx`), because a month of times, the Hijri date and
the qibla are reference — looked up a few times a year, and in the way every
other day. Nothing was removed.

**Nothing is shipped with it.** There is no library of adhkar and there must not
be one: every button on the board was written by the person using it, and the
empty state says so. A button carries its own `step`, so **one press records the
whole thirty-three** — the counting happens on a tasbih, in the hand, and this
surface only keeps the record. There is no tap counter.

**A set is one press over several zikr.** `setDeltas` turns it into the block to
add, merging a zikr named twice rather than overwriting it, and the whole block
is written at once so a set of three is still one patch and one undo step.

**A count lives in `day_logs.data.zikr`,** `{ [zikrId]: number }`, one row per
day, next to the sunnah ticks already in `data.salah`. There is no `zikr` table
and there must not be one: the day's record stays in one row, no migration was
needed, and every lifetime number is a sum over rows the store already holds.
`zikrCountsOf` / `withZikrCounts` are the only readers and writers, and
`withZikrCounts` merges, so it can never drop the salah block sharing that
column.

**No running total is stored anywhere.** `buildZikrStats` derives all of it. A
total kept twice can disagree with itself, and correcting yesterday's number
would leave the stored one wrong forever.

**A count outlives the button that made it.** Deleting a zikr removes the button
and drops it from any set that named it; the history keeps every number already
recorded and labels it "Deleted zikr". Deleting must never silently subtract
from a total that was true.

**The buttons are `profile.prefs.zikr`** — `items` and `sets`. Per-day data never
goes there; it would grow without limit in a jsonb column meant for knobs. The
reader still accepts `custom` and `target`, the names the first build used.

**Periods are one function.** `rangeFor(stats, period, offset, today, weekStart)`
returns the window *and* the bars that describe it — days for a week or a month,
months for a year, years for lifetime — so the headline, the breakdown and the
history can never disagree about which days they counted.

---

# Tahajjud — a tab on Salah, with its own numbers

The owner wants it inside the Salah section but not mixed into it. So it is
the second tab on Salah (Today · Tahajjud · Rhythm · Quran · Zikr), with its
own night card, month and stats, and its `/stats` panel sits directly under
the Salah panel. It is never added into a salah number: the five are owed, the
night prayer is offered. `src/components/tahajjud/` owns it; `night-data.ts`
is the only place a night is read, written or counted.

**Salah's tab is in the URL** — `/salah?view=tahajjud`, written with
`history.replaceState`, which Next keeps `useSearchParams` in step with. Link to
a tab that way. `/tahajjud` (its own page for one day) redirects there.

**A night is named by the morning it ends in.** Prayed at 3 AM on Tuesday, it
is Tuesday's. `nightClock` decides which night is in play: before Maghrib it is
the one that ended this morning, from Maghrib on it is tonight (tomorrow's
date).

**A night lives in `day_logs.data.tahajjud`,** `{ rakat, at }`, and no record
means not kept. `withTahajjud` merges, so it never drops the salah or zikr
blocks in the same column. There are no stored totals.

**A night is marked from the card's tick or from its square on the month.** A
square not yet kept marks the night on a tap and opens it in the card; a kept
square only opens, so a stray tap never erases a count and time — un-marking
is the card's tick. Both write `freshNight`, so they agree on the count and on
when a time is filled in. (The month used to only open a night, and the owner
tapped it, got nothing, and could not find the way to mark one.)

**Old ticks still count.** Before this page, Tahajjud was a sunnah tick
(`nafl:tahajjud` in `data.salah.sunnah`). `tahajjudOf` reads that as a kept night
with no count, and `withTahajjud` removes it the first time the night is
changed, so a night is never recorded in two places. The Salah card no longer
shows Tahajjud or the last third, and its sunnah count ignores ids it cannot
show.

---

# Addendum — the phone (Safari first)

The owner uses Qalamchi on an iPhone, in Safari and as a home-screen app. Every
surface has to work there as well as it does on the laptop. **Nothing is cut
for the phone** — the calm-pass rule holds: fold, stack, move into a menu;
never delete a capability because the screen is small.

## Two axes, never mixed

- **Width decides layout.** Below `md` (768px) is the phone: `max-md:` and `md:`.
  An iPad is a touch screen with a desktop's room and gets the desktop layout.
- **The pointer decides affordances.** `touch:` is `(pointer: coarse)`: bigger
  targets, revealed-on-hover controls made visible, keyboard hints hidden.
- Both are CSS. No `useMediaQuery`-style hook for layout — the server cannot
  know the screen, and a JS branch is a hydration mismatch and a flash.
  Never sniff the user agent.

## The shell (already built — use it, don't rebuild it)

- Below lg (1024px) there is no sidebar column. `TabBar` (`shell/tab-bar.tsx`)
  sits in the flow at the bottom: Today, Calendar, **+** (quick add), Inbox, More.
  More opens `MobileNav` (`shell/mobile-nav.tsx`), a drawer that renders the
  same `SidebarContent`. Its state is `useMobileNav`, not `sidebarOpen` —
  `sidebarOpen` means "the desktop column is showing" and nothing else.
  Pages still switch layouts at md: from 768px they get their desktop layout
  and the full width, which a 256px sidebar would have cut to ~450px.
- `PageHeader` on a phone: title + `actions` on the first row, the subtitle
  across the full width under both, then `children` (switchers, filters,
  steppers) on a row that scrolls sideways and fades at the edge that has
  more. Anything that must always be reachable belongs in `actions`, not at
  the end of that row. The default **New** button is hidden below lg; the
  tab bar's + is it. It draws no rule under itself, scrolled or not.
  Custom `actions` must fit beside a 20px title in ~360px — two compact
  controls at most. Anything more goes into `children` or a `Popover` menu.
- `PageBody` is `px-4` on a phone. Wide two-column layouts stack below md; a
  secondary rail goes under the main column or behind a fold, never beside it.

## Tokens

| Token | Use |
|---|---|
| `--safe-top/right/bottom/left` | notch, Dynamic Island, home indicator (`viewport-fit=cover`) |
| `--bottom-inset` | everything the bottom edge loses to the tab bar + home indicator |
| `--vvh-app` | the height visible **above the iOS keyboard** |

- Anything `fixed` to the bottom sits at `bottom-[calc(var(--bottom-inset)+12px)]`
  or similar — never a bare `bottom-4`, which lands under the tab bar.
- iOS never shrinks the layout viewport for the keyboard, so `100dvh` still
  counts the covered half. Overlays and anything that must stay above the
  keyboard size by `--vvh-app`. Never `vh` for an overlay: Safari's `vh` is the
  *large* viewport, taller than what is visible while the toolbar is showing.

## Rules

1. **Text fields are 16px on touch.** globals.css does it, unlayered, because
   iOS zooms the page into any smaller field and never zooms back. Don't fight
   it with `!text-[…]`. To keep a bigger size, set it on the field's parent:
   the rule is `max(16px, 1em)`.
2. **44px effective hit area on touch.** The kit already does it (`Button`,
   `IconButton`, `Checkbox`, `Segmented` carry `touch-hit`). A hand-rolled small
   control in a dense row gets `relative touch-hit` (tune with
   `[--touch-hit:-8px_0px]`); a row that *is* the target grows instead
   (`touch:h-11`, `touch:py-[11px]`).
3. **Hover reveals nothing on a phone.** Tailwind v4's `hover:` only applies
   where hover exists, so `opacity-0 group-hover:opacity-100` is invisible
   forever on touch. Every such control also gets `touch:opacity-100`, or moves
   into the row's menu. `title` and `Tooltip` are not information on touch.
4. **Every keyboard-only or mouse-only action has a touch path.** Shortcuts,
   Enter-to-submit, Escape-to-cancel (give the dialog a visible Cancel/Done),
   double-click (iOS does not deliver it reliably — add a tap or a menu item),
   right-click. `Kbd` hides itself on touch; the words beside it ("add
   another") need `touch:hidden` too.
5. **Drag and drop uses `useAppSensors()`** from `@/components/ui/drag` —
   mouse by distance, finger by a 220ms hold, keyboard as before. A quick
   swipe is always a scroll. `touch-none` is banned on anything inside a list
   that scrolls (it stops the list scrolling under that finger); dnd-kit's
   TouchSensor already does what iOS needs. Draggable bodies use
   `DRAG_BODY_CLASS`, which also suppresses the iOS loupe and callout.
6. **Hand-written pointer gestures** (the time grid, ribbon, resizers) must not
   steal a scroll: on touch they start from a long press or from a dedicated
   handle that carries `touch-none` — never from the scrolling surface itself.
7. **Outside-click is `pointerdown`.** iOS only synthesises mouse events for a
   tap on something it thinks is clickable; a `mousedown` listener on
   `document` misses taps on empty page.
8. **Wide things stack.** Tables, multi-column grids and fixed-width panels
   become stacked cards or a single column below md. If a grid genuinely has
   to stay wide (a heatmap, a timeline), it scrolls inside its own
   `overflow-x-auto overscroll-x-contain` box and the page never widens.
9. **Overlays already adapt**: `Modal` hangs from the top on a phone (the
   keyboard covers the middle) and scrolls; `Sheet` fills the screen; `Popover`
   clamps to the visual viewport and scrolls if taller. Don't re-implement any
   of that per surface.

## Safari facts that bite

- `Notification` does not exist in a Safari tab — only in an installed web app
  (iOS 16.4+). Always feature-detect; `@/components/settings/reminders.ts`
  already does.
- `navigator.vibrate` and `requestIdleCallback` do not exist in Safari.
- Lucide's `strokeWidth` prop is overridden by globals.css; weight an icon
  with a `stroke-[…]` class.
- globals.css keeps its base rules in `@layer base`. An unlayered rule beats
  every utility regardless of specificity — add one only when that is the point
  (focus rings, the 16px touch fields).
- Home-screen icons are PNGs rendered from `icon.svg`'s mark:
  `src/app/apple-icon.png` (180) and `public/icon-{192,512}.png`. Change the
  mark, regenerate all three.
- `applyAppearance` writes the canvas colour into `<meta name="theme-color">`,
  so Safari's toolbar follows the app's theme rather than the OS's.

## Claude connector & Telegram briefs

- **Claude connector**: `/api/mcp/[token]` is a stateless MCP server (Streamable HTTP, JSON responses). Settings → Notifications → Claude makes the URL; only its SHA-256 is stored in `profiles.prefs.connector_hash`, so the link is shown once and revoking clears the hash. Tools live in `src/lib/assistant/tools.ts` and must keep the store's side effects (ticking a reading block moves the bookmark, a habit block writes the habit log, delete is a soft delete). Service-role client: every query filters by `user_id`.
- **Telegram briefs**: `/api/telegram/brief?slot=morning|evening`, run by Vercel Cron (`vercel.json`, 04:00 / 16:00 UTC = 09:00 / 21:00 Tashkent). It checks each user's local hour, so other timezones aren't messaged at night. Needs `CRON_SECRET` and `TELEGRAM_BOT_TOKEN`. Opt-out: `prefs.telegram_briefs === false` (toggle in the Telegram pane). No AI: plain lists from the database.

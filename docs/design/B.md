# Design B: the timetable ledger

The owner picked this direction on 2026-12-17, out of four shown side by side.
It is now the whole app's design language. Where this file disagrees with an
older design rule in CONTRACT.md, this file wins.

Reference, the Today screen as designed:
- `docs/design/b/today.html`: open it in a browser (it is static HTML)
- `docs/design/b/today-desktop.png` (1440 wide)
- `docs/design/b/today-phone.png` (390 wide, the whole page)

The mock was drawn before Umr was removed on 2026-12-17, so its sidebar still
lists Umr under Plan. The app has no Umr: leave it out when matching the mock.

## The idea

The app is calm and exact, in the manner of Linear and Vercel. Its one face
is the mosque timetable, the board of prayer times by the mihrab: clock times
are set in **Geist Mono**. The rest of it:
- a light grey ground with white cards and 1px borders
- black type
- one Samarkand blue, used only for *now* and *next*

Everything else is grey. When something looks plain, make the content bigger
or the hierarchy clearer. Do not reach for colour, icons in tinted squares,
gradients or shadows.

## Tokens

These live in `src/app/globals.css`. Components use the semantic utilities
(`bg-canvas`, `text-ink-3`, `border-line`…), never a raw hex or a Tailwind
palette colour.

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#f8f8f8` | `#0b0b0b` | the page ground |
| `sunken` | `#f8f8f8` | `#0b0b0b` | sidebar and app chrome: the same as the ground, with no divider |
| `raised` | `#ffffff` | `#141414` | cards, popovers, inputs |
| `hover` | `rgba(0,0,0,.04)` | `rgba(255,255,255,.05)` | hover layer |
| `active` | `rgba(0,0,0,.065)` | `rgba(255,255,255,.09)` | pressed, current nav item, progress track |
| `selected` | `rgba(29,95,191,.08)` | `rgba(91,155,245,.16)` | a selected row |
| `control` (new) | `rgba(0,0,0,.075)` | `rgba(255,255,255,.09)` | fill of a secondary button |
| `control-hover` (new) | `rgba(0,0,0,.11)` | `rgba(255,255,255,.13)` | the same, hovered |
| `ink` | `#0a0a0a` | `#ededed` | primary text |
| `ink-2` | `#474747` | `#c7c7c7` | secondary text, nav items |
| `ink-3` | `#6b6b6b` | `#a1a1a1` | meta, captions, column headers, icons (passes 4.5:1) |
| `ink-4` | `#a3a3a3` | `#5e5e5e` | placeholders, disabled, decoration only, never text someone must read |
| `line` | `rgba(0,0,0,.1)` | `rgba(255,255,255,.1)` | card borders, dividers |
| `line-soft` (new) | `rgba(0,0,0,.06)` | `rgba(255,255,255,.065)` | row separators *inside* a card |
| `line-strong` | `rgba(0,0,0,.17)` | `rgba(255,255,255,.18)` | input and control borders |
| `accent` | `#1d5fbf` | `#5b9bf5` | Samarkand blue: now, next, focus |
| `accent-ink` | `#ffffff` | `#0b0b0b` | text on an accent fill |
| `success` `warn` `danger` | unchanged | unchanged | real states only |

The accent preset is still called "blue"; it now *is* Samarkand blue.

Shadows: nothing at rest has a shadow. Things that float (menus, popovers,
dialogs, sheets, toasts) keep one soft shadow. `--shadow-sm` is a 1px ring
with no blur.

## Type

- **Geist** for the interface and **Geist Mono** for clock times. Both are
  loaded by next/font and preloaded. The other faces stay available in
  Settings → Appearance.
- The scale, in px: **11, 12, 12.5, 13, 13.5, 14, 15, 16, 18, 20, 24**. The
  display numerals are 22, 30, 32 and 44. Nothing else.

| Role | Style |
|---|---|
| Page title | 24px/30px, bold (700), tracking −0.02em. On the phone, 20px bold. |
| Card title | 16px, medium (500), tracking −0.01em |
| Body, row titles | 14px/20px; a row's title is medium (500) |
| Secondary line in a row, meta | 13px, `ink-3` |
| Column header, group label, caption | 12px, regular, `ink-3`, sentence case |
| Clock times | `font-mono tnum` (Geist Mono), at the size of the text around them; clock times only, not durations |
| Timetable numerals | `display-serif` at 30px/36px, weight 400, tracking −0.04em; 22px on the phone |

- **Sentence case everywhere.** Uppercase, letter-spaced micro-labels are
  gone. `SectionLabel` is sentence case now.
- `display-serif` keeps its name for compatibility, but it now means *display
  numerals*: Geist Mono, upright, 400, −0.04em. Use it for the timetable, a
  stat's headline number and a day number. It is not for words.
- Every number that changes uses `tnum`. Every clock time uses `font-mono`.
  A duration (a runtime, "1h 52m", how long a sitting took) is a length, not
  a clock time: sans with `tnum`, never mono.
- An inline " · " separator is text in the same run as the words it
  separates, never its own flex item. As a flex item the gap falls on one
  side only, and the dot looks glued to the next word.

## Shape and space

- **Radii:**
  - `rounded-xs`: 3
  - `rounded-sm`: 4 (chips, checkboxes)
  - `rounded-md`: 6 (buttons, inputs, nav items, menu items)
  - `rounded-lg`: 8 (cards, popovers)
  - `rounded-xl`: 12 (dialogs, sheets)
  - `rounded-2xl`: 16
  - `rounded-full` is only for counts, avatars and the phone's + button, never for buttons.
- **Page:** 32px top and side padding on the desktop; 16px sides and 20px top
  on the phone.
- **Cards:** `bg-raised border border-line rounded-lg`, no shadow.
  - Header: a row aligned on the baseline, `px-5 pt-4`. It holds the title
    (16/500), its meta (14px `ink-3`, e.g. "3 of 5"), and an end link pushed
    right (14px medium `ink`, the words plus a 14px `ChevronRight`, e.g.
    "Calendar ›").
  - Body: `px-5`.
  - Rows: 44px for one line, 56px for two, separated by `border-line-soft`.
    The last row has no rule.
  - Footer: `px-5 py-3.5`, `ink-3` with the counts in `text-ink font-medium`.
  - A board of slots (the prayer timetable, Stats' headline tiles) is a kit
    `Card` too, its rules drawn in `line` over the card's raised ground. Over
    the bare canvas they came out a shade darker than every card border.
- **Grid:** 12 columns with a 12px gap (`gap-3`) between cards. A secondary
  column takes 4 of 12 at ≥1180px and stacks below that.
  - Tailwind v4 writes arbitrary `min-[1180px]:` rules before `md:` and
    `lg:`, so where both set the same property `md:` wins at every width from
    768px: `md:grid-cols-3 min-[1180px]:grid-cols-6` never reaches six. Bound
    the smaller step instead:
    `md:max-[1180px]:grid-cols-3 min-[1180px]:grid-cols-6`. `max-[N]` means
    narrower than N, so `max-[1180px]` is the exact complement of
    `min-[1180px]`; `max-[1179px]` leaves 1179px out.
- **Ledger tables** (the Today list, any list with columns):
  - Header row: 36px, 12px regular `ink-3`, with a bottom border in `line`.
    It sits 8px under the card header, or 12px when the card header holds
    controls, because those hang 4px below its line. On the phone, where a
    ledger drops its header row, a `line` rule under the card header takes
    its place.
  - Body rows: 56px or 44px, with `line-soft` rules. A row with a thumbnail
    keeps to those heights with `py-2` and a 20px title line; a poster as
    tall as two lines makes every row 56.
  - Times sit in a fixed first column in mono. Numbers are right-aligned
    `tnum`. The first and last cells get 20px padding.
  - On the 12-hour clock a time in a column is written in full, 8:00 AM
    (`formatTime(min, hour12, { pad: true })`, and the same option on
    `formatRange`), so the column lines up. Prose keeps 8 AM, and the
    24-hour clock is unchanged.
  - When the card is narrower than the columns, one text column gives way:
    it takes what is left and truncates. Dates, statuses and counts never
    wrap, so rows keep their 44 or 56px.
- **Plain lists:** rows 40–44px, with the title at 14px.
- **A card inside a card is still banned.** Inside a card, use rows and rules.

## Colour discipline

- The interface is achromatic: `ink` for what matters and `ink-3` for meta.
- **Accent means now and next, and nothing else:**
  - the current task or time block (its time, "49 min left", a 2px progress
    line under it)
  - the next prayer (a 2px top rule on its slot, "In 58 min")
  - today's date in a calendar, the Agenda's day-header number included.
    Those headers stay calendar day headers (a mono number, a 14px medium
    day word), not GroupLabels, and name the month only for a day in
    another year.
  - the now-line in a time grid
  - focus rings
  - a focused input's border

  No more than two accent-coloured elements on a screen. In a time grid
  with a scale, today is marked once in the scale and once by a bare 1px
  accent line through the rows. In the scale it is the 11px accent "Today",
  or a 6px dot on the phone. The line has no dot of its own: that would be a
  third accent.
- **The primary button is an `ink` fill:** black on light, near-white on dark.
  It is never the accent. Secondary buttons use the `control` fill. Ghost
  buttons have none.
- **Selection:**
  - The current nav item and the selected segment are grey (`bg-active`, or a
    white thumb on a grey track), not blue.
  - A selected row may use `bg-selected`.
- **Done is ink.** A ticked checkbox is an ink square with a canvas-coloured
  tick, never blue or green. Completed rows go to `ink-3`.
- **Semantic colours** (`success`, `warn`, `danger`) are for real states that
  need action. Rule 6 of the calm pass still holds.
- **Tints** (the user's own entity colours) stay, but small: an 8px dot, or a
  soft chip (12px text, `rounded-sm`). Never a large tinted fill, and never a
  tinted square behind an icon.
- **No gradients, no glass, no glows.** No emoji in the interface.

## The kit (src/components/ui)

- **Button** (`rounded-md font-medium`):

  | Size | Classes | Text |
  |---|---|---|
  | `xs` | `h-7 px-2.5` | 12px |
  | `sm` | `h-8 px-3` | 13px |
  | `md` | `h-9 px-3.5` | 14px |
  | `lg` | `h-10 px-4` | 15px |

  | Variant | Look |
  |---|---|
  | `primary` | `bg-ink text-canvas`; hover a little lighter |
  | `secondary` | `bg-control hover:bg-control-hover text-ink`, no border |
  | `ghost` | `text-ink-2`, with `hover:bg-hover hover:text-ink` |
  | `subtle` | `bg-hover`, with `hover:bg-active` |
  | `danger` | `bg-danger-soft text-danger` |

  The press feedback is a 1px drop. A disabled button looks like an empty
  control: `bg-control` with `ink-4` text (ghost and subtle: `ink-4` text
  only), never the same button at 40% opacity.
- **IconButton:** `rounded-md`; the icon is `ink-3` and turns `ink` on hover,
  over `bg-hover`.
- **Checkbox:** a square, 18px (`md`) or 16px (`sm`), `rounded-sm`, with a
  1.5px border in `ink-3`. Checked, it is `bg-ink` with a canvas-coloured tick.
- **Input, Textarea, Select trigger:** `h-9 rounded-md bg-raised border
  border-line-strong px-3`, 14px text, `ink-4` placeholder. On focus the
  border turns accent.
- **Segmented:** a `bg-hover` track, `rounded-md`, `p-0.5`. Each item is
  `h-7`, 13px, `rounded-[5px]`. The active item is `bg-raised text-ink` with a
  1px ring in `line`; the others are `text-ink-3`.
- **Badge:** `rounded-sm h-5 px-1.5`, 12px medium, on a soft tint.
- **Progress:** an `active` track. The fill is `ink`, or accent when the
  thing is current (`tone="accent"`), or the tint when a tint is given.
  Timeline bars follow the same rule: an `ink` fill, `ink-3` once the item
  is done. A milestone diamond on a bar is hollow with an `ink` edge while
  it is ahead; once reached it is filled `ink-3` with a `raised` edge, so it
  still shows on the ink fill.
- **Ring:** an `ink` stroke, or accent when current.
- **Kbd:** no box. Plain `ink-3` 12px text, like "Ctrl K". It is still hidden
  on touch.
- **SectionLabel:** 13px medium `ink-2`, sentence case, no tracking. It
  labels a group of cards (Review's "Evidence", "The log") or heads a part
  of a card: a block of controls, a chart, a sub-section (Salah's "Plan
  by", "By juz", "The last year"). Every sub-heading inside a card is one.
  A label over rows is a `GroupLabel` instead (a ledger's "Morning", the
  day panel's "Habits due", the Inbox's groups, the Matrix quadrants).
- **Tooltip:** `bg-ink text-canvas`, 12px, `rounded-md`.
- **EmptyState:** the icon in `ink-4` on nothing (no tinted square). The title
  is 16px medium, the description 14px `ink-3`, then one button.
- **Popover and menus:** `bg-raised border border-line rounded-lg`, with the
  floating shadow. Menu items are `h-8 rounded-md px-2` at 14px. Menu labels
  are 12px `ink-3` in sentence case.
- **Modal and Sheet:** `rounded-xl border border-line`, with the floating
  shadow.
- **Item sheets** (project, goal, habit, book, film, video) are one family,
  built from `components/sheet/sheet-parts`:
  - They open at 576px (`SHEET_WIDTH`), the narrowest width at which their
    real rows (dated task rows, habit stats, session steppers) stop cutting.
    A width the user drags is kept per sheet.
  - The bar is the topbar's height over a hairline: the 8px colour dot, the
    status as a small subtle word with a chevron, then 13px `ink-3` meta. On
    the right, the item's own actions, the ⋯ menu, maximize and close, all
    28px icon buttons.
  - Then the intro: the 18px semibold title (`SheetTitle`), which wraps and
    saves on Enter, the identity and the always-on fields, on a 20px rhythm.
  - Every section after it is an inset `Fold` on a soft rule, its label and
    summary in one row; a nested group is an uninset fold with its own rule.
    Captions are SectionLabel. Ledgers are rows on soft rules, never boxes;
    the one box is a plan preview, because it is a proposal.
  - There is no footer. Completing, pausing and the rest belong to the
    status menu. Destructive actions sit last in ⋯, behind a separator, and
    always confirm. A paused or archived state is a grey notice at the end
    of the intro.
- **Toggle:** an `ink` track when on, `active` when off, with a `raised`
  knob.
- **Toast:** inverse: `bg-ink text-canvas rounded-lg`, 14px.

## The shell

- **Sidebar** (from lg, 1024px; below it the phone tab bar and its More
  drawer stand in, so a tablet gets the full width):
  - 256px wide on `bg-canvas`, with no border against the content. Padding
    `20px 14px 16px`.
  - Brand row: the Q mark, "Qalamchi" at 15px bold, and the city at 12px
    `ink-3`, pushed right.
  - Search: `h-[34px] rounded-md bg-raised border border-line`, showing
    "Search" in `ink-3` and "Ctrl K" on the right.
  - Group labels (Plan, Track, Reflect): 12px `ink-3`, with margin
    `24px 10px 6px`.
  - Items: `h-8 rounded-md px-2.5 gap-2.5`, a 16px icon, 14px `ink-2` text.
    Hover is `bg-hover` with `ink` text. The current item is `bg-active`,
    `text-ink`, `font-medium`. A count sits right at 12px `ink`, `tnum`.
  - Settings sits at the bottom.
  - Every existing sidebar capability stays.
- **Page header:**
  - It is part of the page, not a bar: no blur and no bottom hairline.
  - Title: 24px bold. Under it, a 14px `ink-3` subtitle, with its key numbers
    in `text-ink font-medium`. On the phone the subtitle runs the full width
    under the title and the actions.
  - Actions sit on the right, aligned to the bottom of the title row.
  - View switchers (`children`) sit on their own row under the title. On the
    phone that row scrolls sideways and fades at the edge with more beyond it.
  - A switcher whose options are routes (Consumption's Books / Films & Anime
    / YouTube) is a nav of links with `aria-current="page"`, drawn exactly as
    the Segmented (`SEGMENTED_TRACK`, `segmentedItem`). Its keys are Tab and
    Enter, not arrows.
- **Card header** (`ui/card.tsx`): the title and its meta share one baseline
  on the phone too; a meta too long for the line drops under the title, with
  no extra row gap. The end slot is centred on the title row. A description
  takes its own line under the title row: 14px `ink-3`, at most 62ch.
  - On the phone, end controls that don't fit beside the title and its meta
    (a Segmented plus steppers) take their own line under them, from the
    left (`endBelow="md"`), and the title and meta keep the first line
    whole. The Goals and Projects timelines work this way.
  - Group labels over rows or board columns are `GroupLabel`: 12px regular
    `ink-3`, the count in `tnum`. Under a card whose `CardHeader` is the h2,
    a group label is an h3 (By date's timeframes). Where the card has no
    header and the groups are the page's sections (a board's columns, the
    ladder's rungs, Finished's months), it is an h2.
  - A group of rows inside a list card gets a ledger header row: 36px, a
    `line` rule under it, the GroupLabel filling it, whole-group actions in
    `end`. A group that folds ends with a small IconButton holding a
    ChevronDown that turns over while open, labelled Show …/Hide …. The row
    is 44px on touch, and a folded group draws no rule of its own.
- **Folds** (`ui/fold.tsx`): every fold is `Fold` or `FoldCard`.
  - A fold row is 44px: a leading 14px ChevronRight that turns 90°, a 14px
    medium `ink` label, and a 13px `ink-3` summary. The summary truncates on
    the desktop and wraps under the label on the phone, where its last fact
    is often the one that matters.
  - A folding card's header is its button: 16px above and below the title
    (56px closed), the meta on the title's baseline, and a 16px ChevronDown
    at the far right that turns over.
  - A trailing ChevronRight (›) is only ever an end link, never a fold.
- **Phone tab bar:**
  - `bg-canvas` with a `line` top border, 52px tall.
  - Icons are `ink-3`; the current one is `ink`.
  - The + is an `ink` circle with a canvas-coloured plus. It carries
    `data-tour="tabbar.new"`: below lg it is New, and tours point at it
    there.
- **Command palette and quick add:** dialogs, as above. The active result is
  `bg-active`, not blue.

## Today

The layout of `docs/design/b/today.html`, from top to bottom:

1. **Title row:**
   - "Today", then a subtitle: the date, the Hijri date, and "**4 open**, 5 done".
   - A "New task" button on the right.
2. **The prayer timetable:** one card, six slots: Fajr, Sunrise, Dhuhr, Asr,
   Maghrib, Isha.
   - Each slot shows its name, the time as a timetable numeral, and its state
     ("✓ In jamaah", "Fajr time ends" under Sunrise).
   - The next prayer has a 2px accent top rule and "In 58 min" in accent.
   - Tapping a slot logs that prayer, exactly as the old Salah card did.
3. **Rest of today:** a ledger card, 8 of 12 columns.
   - The current item first: accent time, "49 min left · ends 9 min before
     Isha", a primary Done button, and a 2px accent progress line.
   - Then the coming prayer as a quiet row, then timed tasks, then anytime
     tasks with checkboxes.
   - A footer line: "**5 done** Qur'an after Fajr · Deep work · … Show ›".
4. **Side column,** 4 of 12:
   - Habits as a key–value card: a check or an empty box, the name, and the
     value on the right ("21 days", "10/20", "Not yet").
   - Tomorrow: the first items with their times, and "Plan ›".
5. **This week:** seven day columns. Each shows done/total tasks and five
   small squares, one per prayer.

Nothing the old Today did is lost. Fold it instead:
- overdue, with "Reschedule all"
- left from yesterday
- the composer
- plan the day (the time budget)
- the day log
- plan tomorrow
- reading
- coming up

## The phone

- Same tokens. Cards are full width inside 16px gutters, with 16px card
  padding.
- The timetable becomes a 3 × 2 board.
- Ledger rows become two lines, with the time in mono under the title.
- Side columns stack under the main column.
- Wide grids scroll inside their own box. The page never widens.

## Every surface, before it is done

- Check light and dark, at 1440 and 390 wide.
- No raw hex in components. Text contrast is at least 4.5:1.
- Hit areas and the touch rules in CONTRACT.md are unchanged.
- Nothing that worked before is missing.

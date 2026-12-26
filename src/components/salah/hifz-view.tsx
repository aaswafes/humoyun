"use client";

import * as React from "react";
import { BookOpenCheck, Minus, Moon, NotebookPen, Repeat, Settings2, Sunrise, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { dayNameOf, diffDays, formatDate } from "@/lib/date";
import { Button, IconButton, Input, Progress, SectionLabel, Segmented } from "@/components/ui/primitives";
import { Select } from "@/components/ui/form";
import { Card, CardFooter, CardHeader, CARD_PX, GRID, MAIN, SIDE } from "@/components/ui/card";
import { TickBox } from "./prayer-panel";
import { goalOptions, lessonLabel, lessonPages, minutesFor, pagesRange, shift, weekdayOf, type SabqiItem } from "./hifz";
import { MUSHAF_PAGES } from "./surahs";
import { useHifz, type HifzState } from "./hifz-store";
import { HifzSetup } from "./hifz-setup";

// =========================================================
// Hifz — the memorisation side of the Quran tab. The day reads in the order
// it is lived: the morning recitation from memory, the murojaa, and tonight's
// new lesson. The method and its source are in hifz.ts.
// =========================================================

const VIDEO_URL = "https://youtu.be/wU2bcyoEfAA";

function pagesWord(p: number): string {
  if (p === 0.25) return "a quarter page";
  if (p === 0.5) return "half a page";
  if (p === 0.75) return "three quarters of a page";
  if (p === 1) return "one page";
  return `${p} pages`;
}

function som(n: number): string {
  return `${Math.round(n).toLocaleString("en-US")} so'm`;
}

export function HifzView({ today }: { today: string }) {
  const h = useHifz(today);
  const [setup, setSetup] = React.useState(false);

  if (!h.prefs.on) {
    return (
      <div className={GRID}>
        <Card className={MAIN}>
          <CardHeader title="Hifz" description="Memorise the Quran by the sabaq, sabqi and murojaa method." />
          <div className={cn(CARD_PX, "py-4 text-[14px] leading-relaxed text-ink-2")}>
            <p>
              Every evening you learn a small new lesson. Every morning you recite your last three lessons
              from memory, 30 times each. Every day you revise part of what you already know, on a rotation
              that grows until you finish a khatm every week.
            </p>
            <p className="mt-3 text-ink-3">
              Tell it where you are and how much you can learn in an hour, and it works out each day for you.
            </p>
          </div>
          <CardFooter className="flex justify-end py-3">
            <Button variant="primary" size="sm" onClick={() => setSetup(true)}>Set up hifz</Button>
          </CardFooter>
        </Card>
        <MethodCard className={SIDE} />
        {setup && <HifzSetup state={h} today={today} onClose={() => setSetup(false)} />}
      </div>
    );
  }

  return (
    <div className={GRID}>
      <TodayHifz className={MAIN} h={h} today={today} onSetup={() => setSetup(true)} />
      <div className={cn(SIDE, "flex flex-col gap-3")}>
        <LogCard h={h} today={today} />
        <MapCard h={h} />
        <ConsistencyCard h={h} onSetup={() => setSetup(true)} />
        <MethodCard />
      </div>
      {setup && <HifzSetup state={h} today={today} onClose={() => setSetup(false)} />}
    </div>
  );
}

// ---------------------------------------------------------
// Today
// ---------------------------------------------------------

function Block({
  icon, title, meta, children,
}: {
  icon: React.ReactNode;
  title: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(CARD_PX, "border-t border-line-soft py-4 first:border-t-0")}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 className="flex items-center gap-2 text-[14px] font-medium text-ink">
          <span className="text-ink-3 [&_svg]:size-4" aria-hidden>{icon}</span>
          {title}
        </h3>
        {meta && <p className="text-[13px] text-ink-3">{meta}</p>}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function TodayHifz({ h, today, onSetup, className }: { h: HifzState; today: string; onSetup: () => void; className?: string }) {
  const isRest = h.prefs.restDay != null && weekdayOf(today) === h.prefs.restDay;
  const [anyway, setAnyway] = React.useState(false);
  const juzDone = h.juz.filter((j) => j.fill >= 0.999).length;
  const sabqiDone = h.sabqi.length > 0 && h.sabqi.every((s) => s.done >= s.target);


  return (
    <Card className={className}>
      <CardHeader
        title="Hifz"
        meta={
          <>
            <span className="tnum">{h.pages.toFixed(h.pages < 10 ? 1 : 0)}</span> pages memorised
            {juzDone > 0 && <> · <span className="tnum">{juzDone}</span> juz complete</>}
          </>
        }
        end={
          <IconButton label="Hifz settings" onClick={onSetup}>
            <Settings2 />
          </IconButton>
        }
      />

      <Block
        icon={<Sunrise />}
        title="Morning, from memory"
        meta={h.sabqi.length > 0 ? (sabqiDone ? "All recited" : <span className="max-md:hidden">Without looking at the page</span>) : undefined}
      >
        {h.sabqi.length === 0 ? (
          <p className="text-[13px] leading-relaxed text-ink-3">
            Nothing to recite yet. The lesson you learn tonight shows up here tomorrow morning, to recite
            33 times from memory. After that, each lesson is recited 30 times a day for three days.
          </p>
        ) : (
          <ul className="flex flex-col">
            {h.sabqi.map((item) => (
              <SabqiRow key={item.date} item={item} today={today} h={h} />
            ))}
          </ul>
        )}
      </Block>

      <Block
        icon={<Repeat />}
        title="Murojaa"
        meta={h.murojaa && h.murojaa.count > 1 ? <>portion <span className="tnum">{h.murojaa.index + 1}</span> of <span className="tnum">{h.murojaa.count}</span></> : undefined}
      >
        {h.murojaa ? (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className={cn("truncate text-[14px] font-medium", h.murojaa.done ? "text-ink-3" : "text-ink")}>
                {lessonLabel(h.murojaa.portion)}
              </p>
              <p className="text-[13px] text-ink-3">
                {lessonPages(h.murojaa.portion)} · <span className="tnum">{h.murojaa.portion.pages.toFixed(h.murojaa.portion.pages < 10 ? 1 : 0)}</span> pages,
                about <span className="tnum">{minutesFor(h.murojaa.portion.pages)}</span> min reading fast
                {h.murojaa.count === 1 && <span className="max-md:hidden"> · all of it, every day, until you know 2 juz</span>}
              </p>
            </div>
            <button
              type="button"
              onClick={() => h.toggleMurojaa(h.murojaa!.index, h.murojaa!.count)}
              aria-pressed={h.murojaa.done}
              className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] text-ink-2 hover:bg-hover"
            >
              <TickBox checked={h.murojaa.done} />
              {h.murojaa.done ? "Done" : "Mark done"}
            </button>
          </div>
        ) : (
          <p className="text-[13px] text-ink-3">Nothing memorised yet, so nothing to revise. It starts with your first lesson.</p>
        )}
      </Block>

      <Block
        icon={<Moon />}
        title="Tonight, new lesson"
        meta={h.tonight && !h.tonightDone ? (h.todayTaskId ? "On your calendar after Isha" : `Suggested: ${pagesWord(h.prefs.size)}`) : undefined}
      >
        {!h.tonight ? (
          <p className="text-[14px] text-ink">The whole Quran is memorised. Keep the murojaa going: five juz a day, a khatm a week.</p>
        ) : h.tonightDone ? (
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 text-[14px] text-ink-3">
              <span className="inline-flex items-center gap-2"><TickBox checked /> Learned {lessonPages(h.tonight)} · {lessonLabel(h.tonight)}</span>
              <span className="block text-[13px]">Now sleep on it. Recite it from memory in the morning.</span>
            </p>
            <Button size="sm" variant="ghost" onClick={() => h.undoLesson(h.tonight)}>Undo</Button>
          </div>
        ) : isRest && !anyway ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] leading-relaxed text-ink-3">
              {dayNameOf(h.prefs.restDay!, "long")} is your rest day: no new lesson, so your memory rests
              and comes back fresh. Recite and revise as usual.
            </p>
            <Button size="sm" variant="ghost" onClick={() => setAnyway(true)}>Learn one anyway</Button>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0">
                <span className="tnum block text-[18px] font-semibold tracking-[-0.01em] text-ink">{lessonPages(h.tonight)}</span>
                <span className="block text-[14px] text-ink-2">{lessonLabel(h.tonight)}</span>
              </p>
              <Button size="sm" variant="primary" onClick={() => h.logLesson(h.tonight!)}>
                <BookOpenCheck className="size-3.5" />
                Learned it
              </Button>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-3">
              Learn it in one sitting late in the evening, as the last thing before sleep. Afterwards: no phone,
              no films, nothing else. Sleep keeps what came last.
            </p>
          </div>
        )}
      </Block>

      <CardFooter className="flex flex-wrap items-center justify-between gap-3 py-3">
        {h.goal && h.goalPages ? (
          <div className="min-w-0 flex-1">
            <p className="leading-relaxed">
              <Link href="/goals" className="font-medium text-ink hover:underline">{h.goal.title}</Link>
              {": "}<span className="tnum font-medium text-ink">{fmtPages(h.goalPages.done)}</span> of{" "}
              <span className="tnum">{fmtPages(h.goalPages.total)}</span> pages. Steady beats fast.
            </p>
            <Progress value={h.goalPages.done} max={h.goalPages.total} height={3} className="mt-1.5 max-w-80" />
          </div>
        ) : (
          <p>Log the pages you memorise and set a goal; both are in the side panel.</p>
        )}
      </CardFooter>
    </Card>
  );
}

function SabqiRow({ item, today, h }: { item: SabqiItem; today: string; h: HifzState }) {
  const ago = diffDays(today, item.date);
  const when = ago === 1 ? "last night" : `${ago} days ago`;
  const done = item.done >= item.target;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-soft py-2.5 first:border-t-0 first:pt-0">
      <div className="min-w-0 flex-1 basis-48">
        <p className={cn("truncate text-[14px] font-medium", done ? "text-ink-3" : "text-ink")}>{lessonLabel(item)}</p>
        <p className="text-[13px] text-ink-3">
          <span className="tnum">{lessonPages(item)}</span> · {when} · <span className="tnum">{item.target}</span> times
        </p>
        <Progress value={Math.min(item.done, item.target)} max={item.target} height={3} className="mt-1.5 max-w-60" />
      </div>
      <div className="flex items-center gap-1">
        <span className="tnum mr-1 min-w-12 text-right text-[14px] text-ink">
          <span className="font-medium">{item.done}</span>
          <span className="text-ink-3">/{item.target}</span>
        </span>
        <IconButton label={`One fewer for ${lessonLabel(item)}`} onClick={() => h.addReps(item.date, -1)} disabled={item.done === 0}>
          <Minus />
        </IconButton>
        <Button size="sm" variant="secondary" className="tnum w-10" onClick={() => h.addReps(item.date, 1)}>+1</Button>
        <Button size="sm" variant="secondary" className="tnum w-10" onClick={() => h.addReps(item.date, 5)}>+5</Button>
        <Button
          size="sm"
          variant={done ? "ghost" : "primary"}
          onClick={() => h.setReps(item.date, done ? 0 : item.target)}
          aria-label={done ? `Clear ${lessonLabel(item)}` : `Recited ${lessonLabel(item)} ${item.target} times`}
        >
          {done ? "Clear" : "All"}
        </Button>
      </div>
    </li>
  );
}

// ---------------------------------------------------------
// Side cards
// ---------------------------------------------------------

function fmtPages(n: number): string {
  return n.toFixed(Math.abs(n - Math.round(n)) < 0.05 ? 0 : 1);
}

/** Page number from a field: digits only, within the mushaf. */
function readPage(v: string): number | null {
  const n = Number(v);
  return v !== "" && Number.isInteger(n) && n >= 1 && n <= MUSHAF_PAGES ? n : null;
}

function LogCard({ h, today }: { h: HifzState; today: string }) {
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [when, setWhen] = React.useState<"today" | "yesterday">("today");
  const [goalPick, setGoalPick] = React.useState<string>("");

  const a = readPage(from);
  const b = readPage(to === "" ? from : to);
  const range = a != null && b != null ? pagesRange(a, b) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (a == null || b == null) return;
    h.logPages(a, b, when === "today" ? today : shift(today, -1));
    setFrom("");
    setTo("");
  };

  // The last few logs, newest first, with where they sit so one can be taken off.
  const recent = h.days
    .flatMap((d) => (d.day.logs ?? []).map((l, i) => ({ ...l, date: d.date, i })))
    .sort((x, y) => (x.at < y.at ? 1 : -1))
    .slice(0, 6);

  const options = goalOptions(h.prefs.direction, h.edge);
  const picked = options.find((o) => o.id === goalPick) ?? options[0];

  return (
    <Card>
      <CardHeader title="Log pages" description="Memorised some pages? Put them here." />
      <form onSubmit={submit} className={cn(CARD_PX, "pb-3 pt-3")}>
        <div className="flex items-end gap-2">
          <label className="flex-1 text-[13px] text-ink-3">
            From page
            <Input inputMode="numeric" placeholder="594" value={from} onChange={(e) => setFrom(e.target.value.replace(/[^\d]/g, ""))} className="tnum mt-1" />
          </label>
          <label className="flex-1 text-[13px] text-ink-3">
            To page
            <Input inputMode="numeric" placeholder={from || "595"} value={to} onChange={(e) => setTo(e.target.value.replace(/[^\d]/g, ""))} className="tnum mt-1" />
          </label>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <Segmented
            size="sm"
            value={when}
            onChange={setWhen}
            options={[{ value: "today", label: "Today" }, { value: "yesterday", label: "Yesterday" }]}
          />
          <Button type="submit" size="sm" variant="primary" disabled={!range}>
            <NotebookPen className="size-3.5" />
            Log
          </Button>
        </div>
        <p className="mt-2 min-h-[18px] truncate text-[13px] text-ink-3">
          {range ? <>{lessonPages(range)} · {lessonLabel(range)}</> : from !== "" ? `Pages run from 1 to ${MUSHAF_PAGES}.` : "\u00a0"}
        </p>
      </form>

      {recent.length > 0 && (
        <ul className={cn(CARD_PX, "flex flex-col border-t border-line-soft py-2")}>
          {recent.map((l) => (
            <li key={`${l.date}-${l.i}-${l.at}`} className="flex items-center gap-2 py-1 text-[13px]">
              <span className="tnum w-[88px] shrink-0 whitespace-nowrap text-ink-3">
                {l.date === today ? "Today" : formatDate(l.date)}
              </span>
              <span className="tnum shrink-0 font-medium text-ink">{lessonPages(l)}</span>
              <span className="min-w-0 flex-1 truncate text-ink-3">{lessonLabel(l)}</span>
              <IconButton label={`Remove ${lessonPages(l)} from ${l.date}`} onClick={() => h.removeLog(l.date, l.i)}>
                <X />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      <CardFooter className="py-3">
        {h.goal && h.goalPages ? (
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <Link href="/goals" className="truncate text-[14px] font-medium text-ink hover:underline">{h.goal.title}</Link>
              <span className="tnum shrink-0 text-[13px]">
                {fmtPages(h.goalPages.done)}/{fmtPages(h.goalPages.total)} pages
              </span>
            </div>
            <Progress value={h.goalPages.done} max={h.goalPages.total} height={3} className="mt-1.5" />
          </div>
        ) : options.length > 0 ? (
          <div className="flex items-center gap-2">
            <Select
              size="sm"
              className="min-w-0 flex-1"
              value={picked?.id ?? ""}
              onChange={setGoalPick}
              label="Memorisation goal"
              options={options.map((o) => ({ value: o.id, label: o.title }))}
            />
            <Button size="sm" variant="secondary" onClick={() => picked && h.setGoal(picked)}>Set goal</Button>
          </div>
        ) : null}
      </CardFooter>
    </Card>
  );
}

function MapCard({ h }: { h: HifzState }) {
  const complete = h.juz.filter((j) => j.fill >= 0.999).length;
  return (
    <Card>
      <CardHeader title="Memorised" meta={<><span className="tnum">{complete}</span> of <span className="tnum">30</span> juz</>} />
      <div className={cn(CARD_PX, "pb-4 pt-3")}>
        <div role="img" aria-label={`Memorised by juz: ${h.juz.filter((j) => j.fill > 0).map((j) => `juz ${j.juz} ${Math.round(j.fill * 100)}%`).join(", ") || "nothing yet"}`} className="grid grid-cols-10 gap-1">
          {h.juz.map((j) => (
            <div
              key={j.juz}
              title={`Juz ${j.juz}: ${Math.round(j.fill * 100)}%`}
              className="relative flex h-8 items-end overflow-hidden rounded-sm bg-active"
            >
              <span className="absolute inset-x-0 bottom-0 bg-ink" style={{ height: `${Math.round(j.fill * 100)}%` }} />
              <span
                className={cn(
                  "tnum relative w-full pb-0.5 text-center text-[11px]",
                  j.fill >= 0.25 ? "text-canvas" : "text-ink-3",
                )}
              >
                {j.juz}
              </span>
            </div>
          ))}
        </div>
        {h.tonight && (
          <p className="mt-3 text-[13px] text-ink-3">
            Next lesson: <span className="text-ink">{(() => { const n = h.tonightDone ? h.nextAfter ?? h.tonight : h.tonight; return `${lessonPages(n)} · ${lessonLabel(n)}`; })()}</span>
          </p>
        )}
      </div>
    </Card>
  );
}

function ConsistencyCard({ h, onSetup }: { h: HifzState; onSetup: () => void }) {
  const c = h.consistency;
  const [amount, setAmount] = React.useState("");
  return (
    <Card>
      <CardHeader title="Consistency" />
      <div className={cn(CARD_PX, "pb-4 pt-3")}>
        <div className="flex items-baseline gap-4">
          <p className="flex items-baseline gap-1.5">
            <span className="display-serif tnum text-[22px] leading-none text-ink">{c.streak}</span>
            <span className="text-[13px] text-ink-3">day streak</span>
          </p>
          <p className="flex items-baseline gap-1.5">
            <span className="display-serif tnum text-[22px] leading-none text-ink">{c.missed.length}</span>
            <span className="text-[13px] text-ink-3">missed</span>
          </p>
        </div>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-3">
          Two days of zeal, then a slow third and a fourth that never comes: that is how most hifz stops.
          Keep the daily task light, and don&apos;t skip.
        </p>

        {h.prefs.pledge > 0 ? (
          <div className="mt-3 border-t border-line-soft pt-3">
            <div className="flex items-baseline justify-between gap-3">
              <SectionLabel>Sadaqa owed</SectionLabel>
              <span className="text-[12px] text-ink-3">{som(h.prefs.pledge)} a missed day</span>
            </div>
            <p className={cn("tnum mt-1 text-[16px] font-medium", c.owed > 0 ? "text-ink" : "text-ink-3")}>
              {c.owed > 0 ? som(c.owed) : "Nothing owed"}
            </p>
            {c.owed > 0 && (
              <form
                className="mt-2 flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const n = Number(amount.replace(/[^\d]/g, "")) || c.owed;
                  h.pay(Math.min(n, c.owed));
                  setAmount("");
                }}
              >
                <Input
                  inputMode="numeric"
                  aria-label="Amount given"
                  placeholder={String(c.owed)}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-8 w-32 text-[13px]"
                />
                <Button size="sm" variant="secondary" type="submit">Mark given</Button>
              </form>
            )}
            <p className="mt-2 text-[12px] text-ink-3">Give it to someone outside your family, so it costs you something.</p>
          </div>
        ) : (
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-line-soft pt-3">
            <p className="text-[13px] text-ink-3">Owe a sadaqa for every day you skip.</p>
            <Button size="sm" variant="ghost" onClick={onSetup}>Set a pledge</Button>
          </div>
        )}
      </div>
    </Card>
  );
}

const RULES: { title: string; body: string }[] = [
  { title: "Measure your hour", body: "However much you learn in one hour is your daily lesson. For most people that is half a page." },
  { title: "Learn it last at night", body: "Around 9 or 10 pm, then sleep. No phone and no films after it." },
  { title: "Recite at dawn, 33 times", body: "At 4 or 5 am, from memory. Reading off the page does not count: recalling is what fixes it." },
  { title: "Three days of 30", body: "Spread the repetitions: each lesson 30 times a day for three days, never 90 in one go." },
  { title: "Murojaa grows with you", body: "All of it daily under 2 juz, then 2, 2.5, 3, 4 and finally 5 juz a day: a khatm every week, recited fast." },
  { title: "Rest one day, never quit", body: "One day a week without a new lesson. Stop only for real illness. A small task kept every day beats a big one dropped." },
];

function MethodCard({ className }: { className?: string }) {
  const [open, setOpen] = React.useState(false);
  const shown = open ? RULES : RULES.slice(0, 3);
  return (
    <Card className={className}>
      <CardHeader title="The method" />
      <ol className={cn(CARD_PX, "flex flex-col gap-2.5 pb-3 pt-3")}>
        {shown.map((r, i) => (
          <li key={r.title} className="flex gap-2.5">
            <span className="tnum w-4 shrink-0 text-[13px] text-ink-3">{i + 1}</span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-medium text-ink">{r.title}</span>
              <span className="block text-[13px] leading-relaxed text-ink-3">{r.body}</span>
            </span>
          </li>
        ))}
      </ol>
      <CardFooter className="flex items-center justify-between gap-3 py-2.5">
        <a href={VIDEO_URL} target="_blank" rel="noreferrer" className="truncate text-[12px] text-ink-3 underline-offset-2 hover:text-ink hover:underline">
          Husayn Buxoriy, &ldquo;Qur&apos;on yodlashdagi samarali uslublar&rdquo;
        </a>
        <Button size="xs" variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Less" : "All six"}
        </Button>
      </CardFooter>
    </Card>
  );
}

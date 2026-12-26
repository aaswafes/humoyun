"use client";

import * as React from "react";
import { BookOpenCheck, CalendarPlus, Minus, Moon, Repeat, Settings2, Sunrise } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { dayNameOf, diffDays, formatDate } from "@/lib/date";
import { useStore } from "@/lib/store";
import { Button, IconButton, Input, Progress, SectionLabel } from "@/components/ui/primitives";
import { Card, CardFooter, CardHeader, CARD_PX, GRID, MAIN, SIDE } from "@/components/ui/card";
import { TickBox } from "./prayer-panel";
import { lessonLabel, lessonPages, minutesFor, weekdayOf, type SabqiItem } from "./hifz";
import { useHifz, type HifzState } from "./hifz-store";
import { HifzSetup } from "./hifz-setup";
import { HifzPlanner } from "./hifz-plan";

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
  const [planning, setPlanning] = React.useState(false);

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
      <TodayHifz className={MAIN} h={h} today={today} onSetup={() => setSetup(true)} onPlan={() => setPlanning(true)} />
      <div className={cn(SIDE, "flex flex-col gap-3")}>
        <PlanCard h={h} today={today} onPlan={() => setPlanning(true)} />
        <MapCard h={h} />
        <ConsistencyCard h={h} onSetup={() => setSetup(true)} />
        <MethodCard />
      </div>
      {setup && <HifzSetup state={h} today={today} onClose={() => setSetup(false)} />}
      {planning && <HifzPlanner state={h} today={today} onClose={() => setPlanning(false)} />}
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

function TodayHifz({ h, today, onSetup, onPlan, className }: { h: HifzState; today: string; onSetup: () => void; onPlan: () => void; className?: string }) {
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
        meta={h.tonight && !h.tonightDone ? (h.todayTaskId ? "On your calendar after Isha" : pagesWord(h.prefs.size)) : undefined}
      >
        {!h.tonight ? (
          <p className="text-[14px] text-ink">The whole Quran is memorised. Keep the murojaa going: five juz a day, a khatm a week.</p>
        ) : h.tonightDone ? (
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 text-[14px] text-ink-3">
              <span className="inline-flex items-center gap-2"><TickBox checked /> Learned {lessonPages(h.tonight)} · {lessonLabel(h.tonight)}</span>
              <span className="block text-[13px]">Now sleep on it. Recite it from memory in the morning.</span>
            </p>
            <Button size="sm" variant="ghost" onClick={h.undoLesson}>Undo</Button>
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
        {h.goal && h.planEnd ? (
          <p className="leading-relaxed">
            {h.goal.title}: done by <span className="tnum font-medium text-ink">{formatDate(h.planEnd, { year: true })}</span>
            {h.overdue.length > 0 && <>, <span className="tnum">{h.overdue.length}</span> lesson{h.overdue.length === 1 ? "" : "s"} behind</>}.
            {" "}Steady beats fast.
          </p>
        ) : (
          <p>No daily pages on the calendar yet.</p>
        )}
        <Button size="sm" variant="secondary" onClick={onPlan}>
          <CalendarPlus className="size-3.5" />
          {h.planEnd ? "Re-plan" : "Plan daily pages"}
        </Button>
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

function PlanCard({ h, today, onPlan }: { h: HifzState; today: string; onPlan: () => void }) {
  const tasks = useStore((s) => s.tasks);
  const linked = h.goal ? tasks.filter((t) => t.goal_id === h.goal!.id && !t.deleted_at) : [];
  const done = linked.filter((t) => t.status === "done").length;
  const next = [...h.overdue, ...(h.todayTaskId && !h.tonightDone ? tasks.filter((t) => t.id === h.todayTaskId) : []), ...h.ahead].slice(0, 5);

  return (
    <Card>
      <CardHeader
        title="Daily pages"
        meta={h.goal && linked.length ? <><span className="tnum">{done}</span> of <span className="tnum">{linked.length}</span></> : undefined}
      />
      {h.goal ? (
        <div className={cn(CARD_PX, "pb-3 pt-3")}>
          <Link href="/goals" className="block text-[14px] font-medium text-ink hover:underline">{h.goal.title}</Link>
          {h.planEnd && (
            <p className="text-[13px] text-ink-3">
              done by <span className="tnum">{formatDate(h.planEnd, { year: true })}</span>
            </p>
          )}
          {linked.length > 0 && <Progress value={done} max={linked.length} height={3} className="mt-2" />}
          {next.length > 0 && (
            <ul className="mt-3 flex flex-col">
              {next.map((t) => {
                const r = { a: t.episode_from ?? 1, b: t.episode_to ?? 1 };
                const late = (t.date ?? "") < today;
                return (
                  <li key={t.id} className="flex items-baseline gap-2 border-t border-line-soft py-1.5 text-[13px] first:border-t-0">
                    <span className={cn("tnum w-[88px] shrink-0 whitespace-nowrap", late ? "text-warn" : "text-ink-3")}>
                      {t.date === today ? "Tonight" : formatDate(t.date as string)}
                    </span>
                    <span className="tnum shrink-0 font-medium text-ink">{lessonPages(r)}</span>
                    <span className="min-w-0 truncate text-ink-3">{lessonLabel(r)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div className={cn(CARD_PX, "pb-4 pt-3")}>
          <p className="text-[13px] leading-relaxed text-ink-3">
            Set a goal and a pace, and every lesson goes on your calendar like a book&apos;s reading: which pages, which night.
          </p>
        </div>
      )}
      <CardFooter className="flex justify-end py-2.5">
        <Button size="sm" variant={h.goal ? "ghost" : "primary"} onClick={onPlan}>
          {h.planEnd ? "Re-plan" : "Plan daily pages"}
        </Button>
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

import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import {
  PRAYED, SCORED_KINDS, type DaySnapshot, daySnapshot, hhmm, loadUser, localNow, quranProgress,
} from "@/lib/assistant/day";
import type { Task } from "@/lib/types";
import { prayerTimesFor, prayerLabel, type DayPrayerTimes } from "@/lib/prayer";
import { PRAYER_SLOTS, slotOfTask, type PrayerSlot } from "@/lib/prayer-slots";
import { hifzBriefLines, loadHifz } from "@/lib/assistant/hifz";

// =========================================================
// Telegram briefs. Plain lists straight from the database — no AI, no cost.
//
// ?slot=prayer — at each of the five prayers, what is planned for the
//   stretch until the next one (tasks given that `prayer_slot`, plus timed
//   ones whose clock time falls in it). Fajr's message also carries habits
//   and leftovers, as the old 09:00 morning brief did. Run every 5 minutes
//   by Supabase pg_cron (docs/sql/prayer-briefs.sql), since Vercel Hobby
//   crons are daily and prayer times move every day. Each prayer is sent
//   once (`telegram_prayer_sent`), within 20 minutes of its time.
// ?slot=evening — planned-vs-done at 21:00.
//
// Triggered by Vercel Cron (vercel.json) with ?slot=morning|evening. Vercel
// sends `Authorization: Bearer $CRON_SECRET`; without that secret set this
// route stays shut. The crons are daily (Hobby-plan safe) at 04:00 and 16:00
// UTC — 09:00 and 21:00 in Tashkent — and the route double-checks each
// person's own local hour, so someone in another timezone isn't messaged at
// 4am. Hobby may fire anywhere inside the hour, which the hour check allows.
//
// Opt out per account: profiles.prefs.telegram_briefs === false.
// Manual test: add &force=1 to skip the hour check.
// =========================================================

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const API = "https://api.telegram.org/bot";
const HOURS = { morning: 9, evening: 21 } as const;
type Slot = keyof typeof HOURS | "prayer";
/** How late after a prayer's time its message may still go out. */
const PRAYER_GRACE_MIN = 20;
const NEXT_PRAYER: Record<PrayerSlot, PrayerSlot> = {
  fajr: "dhuhr", dhuhr: "asr", asr: "maghrib", maghrib: "isha", isha: "fajr",
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const DAY_FMT = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
function dayTitle(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return DAY_FMT.format(new Date(Date.UTC(y, m - 1, d)));
}

function timeOf(t: Task) {
  if (t.start_min == null) return "";
  return t.end_min != null && t.end_min > t.start_min ? `${hhmm(t.start_min)}–${hhmm(t.end_min)}` : hhmm(t.start_min);
}

function morning(s: DaySnapshot): string {
  const lines = [`☀️ <b>${dayTitle(s.date)}</b>`];
  const timed = s.items.filter((t) => t.start_min != null && t.kind !== "prayer");
  const untimed = s.items.filter((t) => t.start_min == null && t.kind !== "prayer");

  if (!timed.length && !untimed.length) {
    lines.push("", "Nothing planned for today yet. Tell Claude what's on and it'll go in the calendar.");
  } else {
    lines.push("", "<b>Today's plan</b>");
    for (const t of timed) lines.push(`${t.status === "done" ? "✅" : "🕘"} ${timeOf(t)}  ${esc(t.title)}`);
    for (const t of untimed) lines.push(`${t.status === "done" ? "✅" : "▫️"} ${esc(t.title)}`);
  }

  if (s.habits.length) lines.push("", `🔁 Habits: ${s.habits.map((h) => esc(h.habit.name)).join(", ")}`);
  if (s.overdue.length) {
    lines.push("", `⚠️ <b>${s.overdue.length} left over</b> from earlier days:`);
    for (const t of s.overdue.slice(0, 5)) lines.push(`▫️ ${esc(t.title)}`);
    if (s.overdue.length > 5) lines.push(`…and ${s.overdue.length - 5} more`);
  }
  return lines.join("\n");
}

function evening(s: DaySnapshot, quranToday: number): string {
  const scored = s.items.filter((t) => SCORED_KINDS.has(t.kind));
  const done = scored.filter((t) => t.status === "done");
  const left = scored.filter((t) => t.status !== "done");
  const lines = [`🌙 <b>${dayTitle(s.date)}</b>`];

  if (scored.length) {
    lines.push(`<b>${done.length} of ${scored.length} done</b>${done.length === scored.length ? " — everything 🎉" : ""}`, "");
    for (const t of done) lines.push(`✅ ${esc(t.title)}`);
    for (const t of left) lines.push(`⬜ ${esc(t.title)}`);
  } else {
    lines.push("No tasks were planned today.");
  }

  const prayed = s.prayers.filter((p) => PRAYED.has(p.status)).length;
  const habitsDone = s.habits.filter((h) => h.count >= (h.habit.target_count || 1)).length;
  const stats = [`🕌 Salah ${prayed}/5`, `📖 Quran ${quranToday} pages`];
  if (s.habits.length) stats.push(`🔁 Habits ${habitsDone}/${s.habits.length}`);
  lines.push("", stats.join(" · "));

  if (left.length) lines.push("", "Anything here you did but didn't log? Tell Claude. Or ask it to move the rest to tomorrow.");
  return lines.join("\n");
}

const isOpen = (t: Task) => t.status !== "done" && t.status !== "dropped" && t.kind !== "prayer";

function prayerBrief(
  s: DaySnapshot, prayer: PrayerSlot, times: DayPrayerTimes, tomorrowFajr: number, hifz: string[] = [],
): string | null {
  const name = prayerLabel(prayer, s.date);
  const next = NEXT_PRAYER[prayer];
  const nextAt = next === "fajr" ? tomorrowFajr : times[next];
  const nextName = next === "fajr" ? "Fajr" : prayerLabel(next, s.date);

  // A timed task before Fajr belongs to last night's Isha stretch, which
  // has been and gone: tonight's Isha message is from Isha onwards.
  const mine = s.items.filter((t) => isOpen(t) && slotOfTask(t, times) === prayer
    && !(prayer === "isha" && t.start_min != null && t.start_min < times.isha));
  const timed = mine.filter((t) => t.start_min != null);
  const untimed = mine.filter((t) => t.start_min == null);

  // Fajr opens the day: it also carries what the morning brief used to.
  const isFajr = prayer === "fajr";
  const later = isFajr ? s.items.filter((t) => isOpen(t) && !mine.includes(t)) : [];
  const habits = isFajr ? s.habits : [];
  const overdue = isFajr ? s.overdue : [];

  if (!mine.length && !later.length && !habits.length && !overdue.length && !hifz.length) return null;

  const lines = [`🕌 <b>${esc(name)}</b> · ${hhmm(times[prayer])}`];
  if (isFajr) lines[0] += ` — ${dayTitle(s.date)}`;
  lines.push(`<i>Until ${esc(nextName)} (${hhmm(nextAt)})</i>`, "");
  if (mine.length) {
    for (const t of timed) lines.push(`🕘 ${timeOf(t)}  ${esc(t.title)}`);
    for (const t of untimed) lines.push(`▫️ ${esc(t.title)}`);
  } else {
    lines.push(`Nothing planned until ${esc(nextName)}.`);
  }

  if (later.length) {
    const unplaced = later.filter((t) => slotOfTask(t, times) == null).length;
    lines.push("", `Later today: ${later.length - unplaced} more${unplaced ? `, ${unplaced} anytime` : ""}`);
  }
  if (habits.length) lines.push("", `🔁 Habits: ${habits.map((h) => esc(h.habit.name)).join(", ")}`);
  if (hifz.length) lines.push("", ...hifz);
  if (overdue.length) {
    lines.push("", `⚠️ <b>${overdue.length} left over</b> from earlier days:`);
    for (const t of overdue.slice(0, 5)) lines.push(`▫️ ${esc(t.title)}`);
    if (overdue.length > 5) lines.push(`…and ${overdue.length - 5} more`);
  }
  return lines.join("\n");
}

async function send(token: string, chatId: number, text: string) {
  const res = await fetch(`${API}${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  return res.ok;
}

export async function GET(request: NextRequest) {
  // Vercel Cron signs with CRON_SECRET; the pg_cron prayer job with its own.
  const secrets = [process.env.CRON_SECRET, process.env.PRAYER_CRON_SECRET].filter(Boolean);
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!secrets.length || !token) return NextResponse.json({ ok: false, error: "not configured" }, { status: 503 });
  const auth = request.headers.get("authorization");
  if (!secrets.some((s) => auth === `Bearer ${s}`)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const slot = request.nextUrl.searchParams.get("slot") as Slot | null;
  if (slot !== "morning" && slot !== "evening" && slot !== "prayer") {
    return NextResponse.json({ ok: false, error: "slot must be prayer, morning or evening" }, { status: 400 });
  }
  const force = request.nextUrl.searchParams.get("force") === "1";

  const db = adminClient();
  if (!db) return NextResponse.json({ ok: false, error: "not configured" }, { status: 503 });

  const { data: links } = await db.from("telegram_links").select("user_id, chat_id")
    .not("linked_at", "is", null).not("chat_id", "is", null);

  let sent = 0, skipped = 0, failed = 0;
  for (const link of links ?? []) {
    try {
      const ctx = await loadUser(db, link.user_id as string);
      if (ctx.prefs.telegram_briefs === false) { skipped++; continue; }
      const now = localNow(ctx.tz);

      if (slot === "prayer") {
        const sent1 = await prayerTick(db, ctx, link.chat_id as number, token, now, request.nextUrl.searchParams.get("prayer"));
        if (sent1 === "sent") sent++; else if (sent1 === "failed") failed++; else skipped++;
        continue;
      }

      if (!force && now.hour !== HOURS[slot]) { skipped++; continue; }

      const snap = await daySnapshot(ctx, now.date);
      const text = slot === "morning"
        ? morning(snap)
        : evening(snap, (await quranProgress(ctx, now.date)).pages_today);
      if (await send(token, link.chat_id as number, text)) sent++; else failed++;
    } catch {
      failed++;
    }
  }
  return NextResponse.json({ ok: true, slot, sent, skipped, failed });
}

type Ctx = Awaited<ReturnType<typeof loadUser>>;

/**
 * One user's prayer tick: if a prayer came in within the grace window and
 * its message hasn't gone yet, send it. `forcePrayer` (manual test) sends
 * that prayer's message now, without the time check or the once-only mark.
 */
async function prayerTick(
  db: NonNullable<ReturnType<typeof adminClient>>,
  ctx: Ctx,
  chatId: number,
  token: string,
  now: ReturnType<typeof localNow>,
  forcePrayer: string | null,
): Promise<"sent" | "skipped" | "failed"> {
  const { data: prof } = await db.from("profiles")
    .select("latitude, longitude, calc_method, madhab").eq("id", ctx.userId).maybeSingle();
  const config = {
    latitude: (prof?.latitude as number) ?? 41.2995,
    longitude: (prof?.longitude as number) ?? 69.2401,
    method: (prof?.calc_method as string) || "MuslimWorldLeague",
    madhab: (prof?.madhab as string) || "hanafi",
  };
  const times = prayerTimesFor(now.date, config, ctx.tz);
  const tomorrowFajr = prayerTimesFor(shiftDay(now.date, 1), config, ctx.tz).fajr;

  const forced = (PRAYER_SLOTS as string[]).includes(forcePrayer ?? "") ? (forcePrayer as PrayerSlot) : null;
  const prayer = forced ?? PRAYER_SLOTS.find((p) => {
    const since = now.minutes - times[p];
    return since >= 0 && since < PRAYER_GRACE_MIN;
  });
  if (!prayer) return "skipped";

  if (!forced) {
    // Claim it first, so two overlapping ticks can't both send.
    const { error } = await db.from("telegram_prayer_sent")
      .insert({ user_id: ctx.userId, date: now.date, prayer });
    if (error) return "skipped"; // already sent (primary key)
  }

  const snap = await daySnapshot(ctx, now.date);
  // Fajr carries the morning recitation and murojaa; Isha, tonight's lesson.
  const hifz = prayer === "fajr" || prayer === "isha"
    ? await loadHifz(ctx, now.date).then((h) => (h ? hifzBriefLines(h, prayer, esc) : []), () => [])
    : [];
  const text = prayerBrief(snap, prayer, times, tomorrowFajr, hifz);
  if (!text) return "skipped";
  if (await send(token, chatId, text)) return "sent";
  if (!forced) {
    // Let the next tick try again.
    await db.from("telegram_prayer_sent").delete()
      .eq("user_id", ctx.userId).eq("date", now.date).eq("prayer", prayer);
  }
  return "failed";
}

function shiftDay(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

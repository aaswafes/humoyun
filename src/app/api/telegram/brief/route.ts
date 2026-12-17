import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import {
  PRAYED, SCORED_KINDS, type DaySnapshot, daySnapshot, hhmm, loadUser, localNow, quranProgress,
} from "@/lib/assistant/day";
import type { Task } from "@/lib/types";

// =========================================================
// Telegram daily briefs: today's plan in the morning, planned-vs-done in
// the evening. Plain lists straight from the database — no AI, no cost.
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
type Slot = keyof typeof HOURS;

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

async function send(token: string, chatId: number, text: string) {
  const res = await fetch(`${API}${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  return res.ok;
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!secret || !token) return NextResponse.json({ ok: false, error: "not configured" }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const slot = request.nextUrl.searchParams.get("slot") as Slot | null;
  if (slot !== "morning" && slot !== "evening") {
    return NextResponse.json({ ok: false, error: "slot must be morning or evening" }, { status: 400 });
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

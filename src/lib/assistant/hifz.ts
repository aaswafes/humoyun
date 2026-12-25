import {
  minutesFor, portionLabel, readDay, readPrefs, spanLabel, spanPage, summarize, withDay,
  type DayEntry, type HifzDay, type HifzPrefs, type HifzSummary,
} from "@/components/salah/hifz";
import type { UserCtx } from "./day";

// =========================================================
// Hifz on the server: the Claude connector and the Telegram briefs read the
// same `profile.prefs.hifz` and `day_logs.data.hifz` the app does, and work
// the day out with the same `summarize`, so all three always agree.
// =========================================================

export interface HifzLoaded {
  prefs: HifzPrefs;
  days: DayEntry[];
  summary: HifzSummary;
}

/** Null when hifz has not been set up. */
export async function loadHifz(ctx: UserCtx, date: string): Promise<HifzLoaded | null> {
  const prefs = readPrefs(ctx.prefs.hifz, date);
  if (!prefs.on) return null;
  const { data } = await ctx.db.from("day_logs").select("date, data")
    .eq("user_id", ctx.userId).not("data->hifz", "is", null);
  const days: DayEntry[] = (data ?? [])
    .map((r) => ({ date: r.date as string, day: readDay(r.data) }))
    .filter((d) => Object.keys(d.day).length > 0);
  return { prefs, days, summary: summarize(prefs, days, date) };
}

/** Rewrites one day's hifz block, leaving the rest of `data` alone. */
export async function writeHifzDay(ctx: UserCtx, date: string, change: (d: HifzDay) => HifzDay): Promise<HifzDay> {
  const { data: row } = await ctx.db.from("day_logs").select("id, data")
    .eq("user_id", ctx.userId).eq("date", date).maybeSingle();
  const current = readDay(row?.data);
  const next = change(current);
  const data = withDay((row?.data as Record<string, unknown> | null) ?? {}, next);
  const now = new Date().toISOString();
  const { error } = row
    ? await ctx.db.from("day_logs").update({ data, updated_at: now }).eq("id", row.id).eq("user_id", ctx.userId)
    : await ctx.db.from("day_logs").insert({ user_id: ctx.userId, date, data });
  if (error) throw new Error(error.message);
  return next;
}

/** The shape get_today and log_hifz hand to Claude. */
export function hifzView(h: HifzLoaded) {
  const s = h.summary;
  return {
    pages_memorised: Math.round(s.pages * 10) / 10,
    juz_complete: s.juz.filter((j) => j.fill >= 0.999).length,
    tonight_new_lesson: s.tonight && {
      lesson: spanLabel(s.tonight),
      page: spanPage(s.tonight),
      learned: s.tonightDone,
      rest_day: s.isRestDay && !s.tonightDone,
    },
    morning_recitation: s.sabqi.map((x) => ({
      lesson: spanLabel(x), learned_on: x.date, recited: x.done, target: x.target,
    })),
    murojaa: s.murojaa && {
      portion: portionLabel(s.murojaa.portion),
      pages: Math.round(s.murojaa.portion.pages * 10) / 10,
      minutes: minutesFor(s.murojaa.portion.pages),
      done: s.murojaa.done,
    },
    streak_days: s.consistency.streak,
    missed_days: s.consistency.missed.length,
    sadaqa_owed_som: h.prefs.pledge > 0 ? s.consistency.owed : undefined,
  };
}

/** Lines for a prayer's Telegram message: the morning work at Fajr, tonight's lesson at Isha. */
export function hifzBriefLines(h: HifzLoaded, prayer: "fajr" | "isha", esc: (s: string) => string): string[] {
  const s = h.summary;
  const lines: string[] = [];
  if (prayer === "fajr") {
    const due = s.sabqi.filter((x) => x.done < x.target);
    if (due.length) {
      lines.push("<b>Hifz: recite from memory</b>");
      for (const x of due) lines.push(`▫️ ${esc(spanLabel(x))} ×${x.target - x.done}`);
    }
    if (s.murojaa && !s.murojaa.done) {
      lines.push(`🔁 Murojaa: ${esc(portionLabel(s.murojaa.portion))} (~${minutesFor(s.murojaa.portion.pages)} min)`);
    }
  } else if (s.tonight && !s.tonightDone) {
    if (s.isRestDay) {
      lines.push("<b>Hifz</b>: rest day, no new lesson tonight.");
    } else {
      lines.push(`<b>Tonight's lesson</b>: ${esc(spanLabel(s.tonight))} (p. ${spanPage(s.tonight)})`);
      lines.push("<i>Learn it last thing before sleep. No phone after.</i>");
    }
  }
  return lines;
}

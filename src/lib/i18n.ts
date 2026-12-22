"use client";

import * as React from "react";
import type { Lang } from "./customize";

// =========================================================
// UI strings, one flat dictionary. Qalamchi is English-only (Uzbek was
// removed on 2026-12-17); the dictionary stays so strings live in one place.
// =========================================================

const en = {
  // ---- navigation ----
  "nav.today": "Today",
  "nav.calendar": "Calendar",
  "nav.inbox": "Inbox",
  "nav.projects": "Projects",
  "nav.consumption": "Consumption",
  "nav.books": "Books",
  "nav.watch": "Films & Anime",
  "nav.youtube": "YouTube",
  "nav.habits": "Habits",
  "nav.salah": "Salah",
  "nav.revision": "Revision",
  "nav.mistakes": "Error log",
  "nav.goals": "Goals",
  "nav.stats": "Stats",
  "nav.review": "Weekly review",
  "nav.settings": "Settings",
  "nav.group.plan": "Plan",
  "nav.group.track": "Track",
  "nav.group.reflect": "Reflect",
  "nav.more": "More",
  "nav.menu": "Menu",
  "nav.newTask": "New task",

  // ---- common actions ----
  "action.done": "Done",
  "action.reset": "Reset",

  // ---- scheduling ----
  "when.someday": "Someday",
  "when.upcoming": "Upcoming",
  "when.all": "All",

  // ---- inbox ----
  "inbox.unscheduled": "{n} unscheduled",
  "inbox.nothingWaiting": "Nothing waiting",
  "inbox.somedayCount": "{n} on the maybe pile",
  "inbox.nothingHeldBack": "Nothing held back",
  "matrix.do": "Do first",
  "matrix.plan": "Schedule",
  "matrix.quick": "Quick wins",
  "matrix.letGo": "Let go",
  "matrix.do.hint": "Urgent and important",
  "matrix.plan.hint": "Important, not urgent",
  "matrix.quick.hint": "Urgent, not important",
  "matrix.letGo.hint": "Neither — drop or park it",
  "matrix.nothing": "Nothing here",

  // ---- settings: sections ----
  "settings.profile": "Profile",
  "settings.appearance": "Appearance",
  "settings.calendar": "Calendar",
  "settings.salah": "Salah",
  "settings.notifications": "Notifications",
  "settings.data": "Data",

  // ---- settings: appearance ----
  "appearance.palette": "Surface palette",
  "appearance.paletteHint": "The greys everything else sits on.",
  "appearance.accentCustom": "Custom colour",
  "appearance.accentUnreadable": "This colour is hard to read on the current background.",
  "appearance.fonts": "Typefaces",
  "appearance.fontBody": "Body",
  "appearance.fontDisplay": "Display",
  "appearance.fontMono": "Monospace",
  "appearance.serifNumerals": "Display numerals",
  "appearance.serifNumeralsHint": "The prayer timetable, big stats and day numbers use the display face. Turn it off to set them in the body font.",
  "appearance.scale": "Interface size",
  "appearance.radius": "Corner radius",
  "appearance.iconStroke": "Icon weight",
  "appearance.sidebarWidth": "Sidebar width",
  "appearance.motion": "Motion",
  "appearance.motion.full": "Full",
  "appearance.motion.calm": "Calm",
  "appearance.motion.none": "None",
  "appearance.motionHint": "Your system's reduce-motion setting always wins over this.",
  "appearance.tints": "Entity colours",
  "appearance.tintsHint": "The ten colours tasks, books, habits and tags are labelled with.",
  "appearance.resetAll": "Reset appearance",
  "appearance.resetConfirm": "Put every appearance setting back to its default?",
  "appearance.sharp": "Sharp",
  "appearance.round": "Round",
  "appearance.light": "Light",
  "appearance.heavy": "Heavy",
  "appearance.small": "Small",
  "appearance.large": "Large",
  "appearance.narrow": "Narrow",
  "appearance.wide": "Wide",

  // ---- misc ----
  "misc.offline": "Offline — your changes are saved on this device and will sync when you reconnect.",
} as const;

export type MsgKey = keyof typeof en;


const DICTS: Record<Lang, Partial<Record<MsgKey, string>>> = { en };

/** Fill `{name}` placeholders. Anything unmatched is left alone. */
function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in vars ? String(vars[key]) : whole);
}

export function translate(
  lang: Lang, key: MsgKey, vars?: Record<string, string | number>,
): string {
  const hit = DICTS[lang]?.[key] ?? en[key];
  return interpolate(hit, vars);
}

export type TFn = (key: MsgKey, vars?: Record<string, string | number>) => string;

/**
 * The hook every component uses. Reads the language straight off the profile
 * so changing it re-renders the tree — no context provider, because the
 * store already is one.
 */
export function useT(): { t: TFn; lang: Lang } {
  const lang: Lang = "en";
  const t = React.useCallback<TFn>((key, vars) => translate(lang, key, vars), [lang]);
  return { t, lang };
}

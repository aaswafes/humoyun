"use client";

// =========================================================
// Page tours — a first-visit walk through whatever page you are on.
//
//   · A page marks its features with `data-tour="page.thing"` and renders
//     `<PageTour id="page" steps={…} />` once. Nothing else is threaded
//     through — no refs, no wrappers.
//   · A step with no anchor is a centred card (the welcome, the sign-off).
//     A step whose anchor is missing or hidden when the tour starts — an
//     empty state, a fold that is shut, a rail the phone does not show — is
//     dropped rather than pointing at nothing.
//   · A control that lives in a different place at each width names every
//     place, and the step points at the first one showing: New is the
//     header's button on a desktop and the tab bar's + below lg. If a
//     resize takes the target away mid-step, the step turns into a centred
//     card instead of a cut-out over nothing.
//   · A step about keyboard shortcuts (`keyboard: true`) is dropped on a
//     touch screen, which has no keys to press.
//   · Seen-ness lives on the account (`profiles.prefs.tours`), so a tour
//     shows once per person, not once per browser.
//   · Only accounts made after tours shipped get them unprompted. Everyone
//     else — the owner included — has the "?" in the page header.
// =========================================================

import * as React from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, HelpCircle, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { SOLO } from "@/lib/local-db";
import { Button, IconButton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { Profile } from "@/lib/types";

export interface TourStep {
  /**
   * `data-tour` value of the element to point at, or several in order of
   * preference, of which the first one showing wins. Omit for a centred card.
   */
  anchor?: string | readonly string[];
  title: string;
  body: React.ReactNode;
  /** Force a side; otherwise whichever has room. */
  side?: Side;
  /** The step is about keyboard shortcuts, so a touch screen skips it. */
  keyboard?: boolean;
}

type Side = "top" | "bottom" | "left" | "right";
type Box = { x: number; y: number; w: number; h: number };

/** Accounts created on or after this day get tours without asking. */
const AUTO_SINCE = "2026-11-10";
const GAP = 14;
const EDGE = 12;
const PAD = 6;
/** How near the edge of its view a target may sit before it is scrolled to the middle. */
const ROOM = 16;
/** How long the target must hold still before the tour takes it as settled. */
const SETTLE_MS = 200;

/* ---------------------------------------------------------
   Seen-ness, on the account
   --------------------------------------------------------- */
function seenMap(profile: Profile | null): Record<string, number> {
  const raw = (profile?.prefs as Record<string, unknown> | undefined)?.tours;
  return raw && typeof raw === "object" ? (raw as Record<string, number>) : {};
}

function markSeen(id: string) {
  const { profile, updateProfile } = useStore.getState();
  if (!profile) return;
  const tours = seenMap(profile);
  if (tours[id]) return;
  updateProfile({ prefs: { ...(profile.prefs ?? {}), tours: { ...tours, [id]: 1 } } });
}

/** Settings' "Show the tours again". */
export function resetTours() {
  const { profile, updateProfile } = useStore.getState();
  if (!profile) return;
  updateProfile({ prefs: { ...(profile.prefs ?? {}), tours: {} } });
}

function isNewAccount(profile: Profile | null) {
  if (SOLO) return true;
  return !!profile?.created_at && profile.created_at.slice(0, 10) >= AUTO_SINCE;
}

/* ---------------------------------------------------------
   Which tour the "?" replays. A stack, because Salah's page and
   its open tab both declare one and the innermost should win.
   --------------------------------------------------------- */
type Registered = { key: number; id: string; start: () => void };
let stack: Registered[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
const current = () => stack[stack.length - 1] ?? null;

/** Only one tour may be on screen; a second auto-start waits its turn. */
let showing = false;

/* ---------------------------------------------------------
   The component a page renders
   --------------------------------------------------------- */
/**
 * `steps` must be a module-level constant: it is a dependency of `start`, and
 * a fresh array each render would re-register the tour on every render.
 */
export function PageTour({ id, steps }: { id: string; steps: TourStep[] }) {
  const profile = useStore((s) => s.profile);
  const [live, setLive] = React.useState<TourStep[] | null>(null);

  const start = React.useCallback(() => {
    if (showing) return;
    // The same test as the `touch:` variant, so a skipped step and a hidden
    // Kbd agree about which screens have no keyboard.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const usable = steps.filter((s) => (!s.anchor || findAnchor(s.anchor)) && !(touch && s.keyboard));
    if (usable.length === 0) return;
    showing = true;
    setLive(usable);
  }, [steps]);

  const close = React.useCallback(() => {
    showing = false;
    setLive(null);
    markSeen(id);
  }, [id]);

  // Register for the header's "?".
  React.useEffect(() => {
    const entry = { key: ++seq, id, start };
    stack = [...stack, entry];
    emit();
    return () => {
      stack = stack.filter((e) => e.key !== entry.key);
      emit();
    };
  }, [id, start]);

  // Leaving the page mid-tour must free the slot, or no tour could ever
  // start again this session.
  React.useEffect(() => () => {
    if (live) showing = false;
  }, [live]);

  // First visit: start by itself once the page has laid out. Measuring a
  // target mid-paint puts the card in the wrong place, which is worse than
  // a short wait.
  const seen = !!seenMap(profile)[id];
  const auto = !!profile && !seen && isNewAccount(profile);
  React.useEffect(() => {
    if (!auto) return;
    const t = window.setTimeout(start, 900);
    return () => window.clearTimeout(t);
  }, [auto, start]);

  return live ? <TourOverlay steps={live} onClose={close} /> : null;
}

/** The "?" in the page header. Renders nothing on a page without a tour. */
export function TourButton({ className }: { className?: string }) {
  const entry = React.useSyncExternalStore(subscribe, current, () => null);
  if (!entry) return null;
  return (
    <IconButton label="Show me around this page" onClick={entry.start} className={className}>
      <HelpCircle />
    </IconButton>
  );
}

/**
 * The element a step points at: the first of its anchors that is showing.
 * Every copy of an anchor is looked at, not only the first in the document,
 * because a page may render one control twice and hide a different copy at
 * each width.
 */
function findAnchor(anchor: string | readonly string[]): HTMLElement | null {
  for (const name of typeof anchor === "string" ? [anchor] : anchor) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
      if (typeof el.checkVisibility === "function" && !el.checkVisibility()) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

/**
 * The band of the screen a target can be seen in: the window, narrowed to
 * every box around it that scrolls up and down. The page scrolls inside
 * PageBody, under a header that stays put, so a target scrolled up out of the
 * body is still on screen by the window's measure: behind the header.
 */
function viewOf(el: HTMLElement): { top: number; bottom: number } {
  let top = 0;
  let bottom = window.innerHeight;
  for (let box = el.parentElement; box; box = box.parentElement) {
    if (!scrollsY(box)) continue;
    const r = box.getBoundingClientRect();
    top = Math.max(top, r.top + box.clientTop);
    bottom = Math.min(bottom, r.top + box.clientTop + box.clientHeight);
  }
  return { top, bottom };
}

/** Whether a box scrolls up and down: it lets its content scroll, and has more than fits. */
function scrollsY(box: HTMLElement) {
  if (box.scrollHeight <= box.clientHeight) return false;
  const { overflowY } = getComputedStyle(box);
  return overflowY === "auto" || overflowY === "scroll";
}

/** Whether some of the target that could show is cut off by the edge of its view. */
function outOfView(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const v = viewOf(el);
  const shown = Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top);
  return shown < Math.min(r.height, v.bottom - v.top) - 1;
}

/**
 * Scrolls the target into its view unless it already sits there with room
 * around it: to the middle, or to the top when it is too tall for the middle.
 */
function reveal(el: HTMLElement, behavior: ScrollBehavior) {
  const r = el.getBoundingClientRect();
  const v = viewOf(el);
  const offY = r.top < v.top + ROOM || r.bottom > v.bottom - ROOM;
  // A row of tabs scrolls sideways on a phone, and its last tabs start
  // out of view (Settings' Notifications and Data). Something wider than
  // the screen can never be wholly in view, so it stays where it is.
  const offX = r.width < window.innerWidth && (r.left < 0 || r.right > window.innerWidth);
  if (!offY && !offX) return;
  el.scrollIntoView({
    block: !offY ? "nearest" : r.height > (v.bottom - v.top) * 0.6 ? "start" : "center",
    inline: offX ? "center" : "nearest",
    behavior,
  });
}

/* =========================================================
   Overlay
   ========================================================= */
function TourOverlay({ steps, onClose }: { steps: TourStep[]; onClose: () => void }) {
  const [index, setIndex] = React.useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;
  const [hole, setHole] = React.useState<Box | null>(null);
  const [vp, setVp] = React.useState({ w: 0, h: 0 });
  const [cardH, setCardH] = React.useState(180);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const nextRef = React.useRef<HTMLButtonElement>(null);

  const next = React.useCallback(() => {
    if (last) onClose();
    else setIndex((i) => i + 1);
  }, [last, onClose]);
  const back = React.useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // Give focus back to whatever had it before the tour took over.
  React.useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => before?.focus?.();
  }, []);

  // Measure the target, and keep measuring until it holds still: a card
  // pinned to a stale rect is the most obvious way for a tour to look broken.
  // The target is looked up afresh on every measure, so a resize that swaps
  // the header's New for the tab bar's + moves the cut-out with it.
  React.useEffect(() => {
    const anchor = step.anchor;
    const same = (a: Box | null, b: Box | null) =>
      a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

    const measure = () => {
      setVp((v) => (v.w === window.innerWidth && v.h === window.innerHeight ? v : { w: window.innerWidth, h: window.innerHeight }));
      const el = anchor ? findAnchor(anchor) : null;
      let box: Box | null = null;
      if (el) {
        const r = el.getBoundingClientRect();
        // The cut-out frames what shows of the target. One taller than its
        // view, or partly scrolled out of it, is clipped to the view, so the
        // ring never stands over the page header or the tab bar, and the
        // card can still find room beside it.
        const v = viewOf(el);
        const top = Math.max(r.top, v.top + PAD, EDGE);
        const bottom = Math.min(r.bottom, v.bottom - PAD, window.innerHeight - EDGE);
        box = { x: r.left - PAD, y: top - PAD, w: r.width + PAD * 2, h: Math.max(0, bottom - top) + PAD * 2 };
      }
      setHole((h) => (same(h, box) ? h : box));
      return el;
    };

    const first = anchor ? findAnchor(anchor) : null;
    if (first) reveal(first, "smooth");
    measure();

    // A smooth scroll takes a while, and a list that measures its rows as
    // they pass (the Inbox's All tab, which is windowed) grows under it, so
    // the scroll can stop well short of a target that turned out to be
    // further down. So the loop runs until the target has held still for a
    // moment. A target still out of view then is scrolled to again, at once,
    // and a scroll that moved nothing ends the chase.
    let raf = 0;
    let running = false;
    let rect = "";
    let still = 0;
    let until = 0;
    let chased = "";
    let chases = 0;
    const loop = () => {
      const el = measure();
      const r = el?.getBoundingClientRect();
      const key = r ? `${r.left} ${r.top} ${r.width} ${r.height}` : "";
      const now = performance.now();
      if (key !== rect) {
        rect = key;
        still = now;
      } else if (now - still >= SETTLE_MS) {
        if (!el || !outOfView(el) || key === chased || chases === 4) {
          running = false;
          return;
        }
        chased = key;
        chases += 1;
        reveal(el, "auto");
        still = now;
      }
      // A target that never holds still (something animating it) is not
      // chased forever; scrolls and resizes still move the cut-out after this.
      if (now < until) raf = window.requestAnimationFrame(loop);
      else running = false;
    };
    const watch = () => {
      if (running) return;
      running = true;
      still = performance.now();
      until = still + 8000;
      raf = window.requestAnimationFrame(loop);
    };
    watch();

    // The rows a scroll brought in are measured a render or two after it
    // stops, and the list can grow then, after the target has settled.
    // Nothing scrolls when that happens, so the page's content is watched
    // for a change of size, which wakes the loop again.
    let scroller = first?.parentElement ?? null;
    while (scroller && !scrollsY(scroller)) scroller = scroller.parentElement;
    const content = new ResizeObserver(watch);
    if (scroller) for (const child of scroller.children) content.observe(child);

    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      content.disconnect();
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step.anchor]);

  React.useLayoutEffect(() => {
    const h = cardRef.current?.offsetHeight;
    if (h && h !== cardH) setCardH(h);
  }, [index, vp.w, cardH]);

  React.useEffect(() => {
    const t = window.setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 60);
    return () => window.clearTimeout(t);
  }, [index]);

  // Escape leaves, arrows move, Tab stays inside the card.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
      else if (e.key === "Tab" && cardRef.current) {
        const items = Array.from(cardRef.current.querySelectorAll<HTMLElement>("button:not([disabled])"));
        if (items.length === 0) return;
        const first = items[0];
        const lastItem = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !cardRef.current.contains(active))) { e.preventDefault(); lastItem.focus(); }
        else if (!e.shiftKey && (active === lastItem || !cardRef.current.contains(active))) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [next, back, onClose]);

  const cardW = Math.min(340, Math.max(0, vp.w - EDGE * 2));
  const side = step.side && hole ? step.side : pickSide(hole, vp, cardW, cardH);
  const pos = place(hole, side, vp, cardW, cardH);

  // No anchor: the cut-out shrinks to nothing in the middle, so the whole
  // page dims and the hole glides out from there on the next step.
  const cut = hole ?? { x: vp.w / 2, y: vp.h / 2, w: 0, h: 0 };

  return createPortal(
    <div
      className="fixed inset-0 z-[200]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
    >
      {/* Swallows clicks so the page cannot be changed under the tour. */}
      <div className="absolute inset-0" aria-hidden />

      {/* The scrim is the shadow of the cut-out, which is what lets the hole
          slide from one target to the next instead of jumping. */}
      {/* The ring is the focus ring's colour because that is what it is: it
          says where attention goes. It does not glow; B has no glows. */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute rounded-lg anim-fade",
          "transition-[left,top,width,height] duration-[260ms] ease-[var(--ease-out-apple)]",
          hole && "border-2 border-accent",
        )}
        style={{
          left: cut.x, top: cut.y, width: cut.w, height: cut.h,
          outline: "9999px solid var(--scrim)",
        }}
      />

      <div
        ref={cardRef}
        key={index}
        className="absolute rounded-lg bg-raised p-4 shadow-lg anim-pop"
        style={{ left: pos.x, top: pos.y, width: cardW }}
      >
        <div className="mb-1.5 flex items-start gap-2">
          <p className="tnum flex-1 pt-1 text-[12px] text-ink-3">
            {index + 1} of {steps.length}
          </p>
          <IconButton label="Close the tour" size="sm" onClick={onClose} className="-mr-1 -mt-0.5">
            <X />
          </IconButton>
        </div>
        <h2 id="tour-title" className="text-[16px] font-medium tracking-[-0.01em] text-ink">
          {step.title}
        </h2>
        <div id="tour-body" className="mt-1 text-[14px] leading-[1.5] text-ink-2">
          {step.body}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <div className="mr-auto flex items-center gap-1" aria-hidden>
            {steps.map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 rounded-full transition-[width,background-color] duration-200",
                  i === index ? "w-4 bg-ink" : "w-1.5 bg-active",
                )}
              />
            ))}
          </div>
          {index === 0 && !last ? (
            <Button size="sm" variant="ghost" onClick={onClose}>Skip</Button>
          ) : index > 0 ? (
            <Button size="sm" variant="ghost" onClick={back}>
              <ArrowLeft className="size-3.5" />
              Back
            </Button>
          ) : null}
          <Button ref={nextRef} size="sm" variant="primary" onClick={next}>
            {last ? "Got it" : "Next"}
            {!last && <ArrowRight className="size-3.5" />}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------------------------------------------------------
   Placement
   --------------------------------------------------------- */
function pickSide(hole: Box | null, vp: { w: number; h: number }, w: number, h: number): Side {
  if (!hole) return "bottom";
  const below = vp.h - (hole.y + hole.h);
  const above = hole.y;
  // A phone has no room beside anything; above or below only.
  if (vp.w >= 768) {
    if (vp.w - (hole.x + hole.w) > w + GAP + EDGE) return "right";
    if (hole.x > w + GAP + EDGE) return "left";
  }
  if (below >= h + GAP + EDGE) return "bottom";
  if (above >= h + GAP + EDGE) return "top";
  return below >= above ? "bottom" : "top";
}

function place(hole: Box | null, side: Side, vp: { w: number; h: number }, w: number, h: number) {
  if (!hole) return { x: Math.max(EDGE, vp.w / 2 - w / 2), y: Math.max(EDGE, vp.h / 2 - h / 2) };
  let x: number;
  let y: number;
  if (side === "right") { x = hole.x + hole.w + GAP; y = hole.y + hole.h / 2 - h / 2; }
  else if (side === "left") { x = hole.x - w - GAP; y = hole.y + hole.h / 2 - h / 2; }
  else if (side === "bottom") { x = hole.x + hole.w / 2 - w / 2; y = hole.y + hole.h + GAP; }
  else { x = hole.x + hole.w / 2 - w / 2; y = hole.y - GAP - h; }
  x = Math.min(Math.max(EDGE, x), Math.max(EDGE, vp.w - w - EDGE));
  y = Math.min(Math.max(EDGE, y), Math.max(EDGE, vp.h - h - EDGE));
  return { x, y };
}

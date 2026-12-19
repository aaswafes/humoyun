"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, Maximize2, Minimize2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { TINTS, type Tint } from "@/lib/types";
// primitives imports nothing from here, so this direction cannot cycle.
import { Button, IconButton } from "./primitives";

/**
 * Everything that floats shares one edge and one shadow. The token's 1px ring
 * *is* the border, so there is no `border` class beside it: both together drew
 * a 2px edge. Written as var() because the bare `shadow-lg` utility resolves to
 * Tailwind's stock shadow, not ours, and there is no `shadow-pop` utility.
 */
const FLOAT = "shadow-lg";
const FLOAT_HIGH = "shadow-pop";

// =========================================================
// useMounted — portals need the client
// =========================================================
// false on the server and during hydration, true on the client afterwards.
const noopSubscribe = () => () => {};
export function useMounted() {
  return React.useSyncExternalStore(noopSubscribe, () => true, () => false);
}

// =========================================================
// Popover — anchored floating panel, flips when it would clip
// =========================================================
export interface PopoverProps {
  trigger: React.ReactElement<{ onClick?: (e: React.MouseEvent) => void; ref?: React.Ref<HTMLElement> }>;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
  align?: "start" | "center" | "end";
  side?: "bottom" | "top";
  offset?: number;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function Popover({
  trigger, children, align = "start", side = "bottom", offset = 6, className,
  open: controlledOpen, onOpenChange,
}: PopoverProps) {
  const [uncontrolled, setUncontrolled] = React.useState(false);
  const open = controlledOpen ?? uncontrolled;
  const setOpen = React.useCallback((next: boolean) => {
    if (controlledOpen === undefined) setUncontrolled(next);
    onOpenChange?.(next);
  }, [controlledOpen, onOpenChange]);

  const anchorRef = React.useRef<HTMLSpanElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);
  const mounted = useMounted();

  // Closing forgets the last position, so the next open stays hidden until placed.
  const [wasOpen, setWasOpen] = React.useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setPos(null);
  }

  const place = React.useCallback(() => {
    const anchor = anchorRef.current?.firstElementChild ?? anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const a = anchor.getBoundingClientRect();
    const p = panel.getBoundingClientRect();
    // Clamp to the *visual* viewport. On iOS the keyboard covers the bottom of
    // the layout viewport without shrinking it, and a pinch-zoom moves the
    // visible part around inside it; window.inner* knows about neither, so a
    // menu opened above the keyboard would land underneath it.
    const vv = window.visualViewport;
    const vx = vv?.offsetLeft ?? 0;
    const vy = vv?.offsetTop ?? 0;
    const vw = vv?.width ?? window.innerWidth;
    const vh = vv?.height ?? window.innerHeight;

    let top = side === "bottom" ? a.bottom + offset : a.top - p.height - offset;
    if (top + p.height > vy + vh - 8) top = a.top - p.height - offset;
    if (top < vy + 8) top = Math.max(vy + 8, Math.min(a.bottom + offset, vy + vh - p.height - 8));

    let left = align === "start" ? a.left : align === "end" ? a.right - p.width : a.left + a.width / 2 - p.width / 2;
    left = Math.max(vx + 8, Math.min(left, vx + vw - p.width - 8));

    setPos({ top, left });
  }, [align, side, offset]);

  React.useLayoutEffect(() => {
    if (!open) return;
    place();
    const onScroll = () => place();
    const vv = window.visualViewport;
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    vv?.addEventListener("resize", onScroll);
    vv?.addEventListener("scroll", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      vv?.removeEventListener("resize", onScroll);
      vv?.removeEventListener("scroll", onScroll);
    };
  }, [open, place]);

  React.useEffect(() => {
    if (!open) return;
    // pointerdown, not mousedown: iOS Safari only synthesises mouse events for
    // a tap on something it considers clickable, so tapping empty page left a
    // menu hanging open. Pointer events fire for every touch.
    const onDown = (e: PointerEvent) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      if (anchorRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, setOpen]);

  return (
    <>
      <span ref={anchorRef} className="contents">
        {React.cloneElement(trigger, {
          onClick: (e: React.MouseEvent) => {
            trigger.props.onClick?.(e);
            setOpen(!open);
          },
        })}
      </span>
      {mounted && open && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, visibility: pos ? "visible" : "hidden" }}
          className={cn(
            // Above Sheet (90) and Modal (100): a popover opened from inside
            // one is always the most recent thing the user asked for.
            "fixed z-[120] min-w-[180px] rounded-lg bg-raised p-1 anim-pop",
            FLOAT,
            // Never wider than the screen. A phone also never gets a menu
            // taller than what is visible above the keyboard — it scrolls
            // instead of hanging off the bottom where no finger can reach.
            "max-w-[calc((100vw-16px)/var(--ui-scale,1))]",
            "max-md:max-h-[calc(var(--vvh-app)-16px)] max-md:overflow-y-auto max-md:overscroll-contain",
            className,
          )}
        >
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </div>,
        document.body,
      )}
    </>
  );
}

// =========================================================
// Menu items
// =========================================================
export function MenuItem({
  children, icon: Icon, onClick, danger, checked, shortcut, className, disabled,
}: {
  children: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
  danger?: boolean;
  checked?: boolean;
  shortcut?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        // min-h, not h: a Select option can carry a second line.
        "flex w-full min-h-8 items-center gap-2 rounded-md px-2 py-1.5 text-[14px] text-left cursor-pointer",
        // A menu row is the whole target, so on a touch screen the row itself
        // grows to a fingertip instead of borrowing an invisible margin.
        "touch:py-[11px] touch:text-[16px]",
        "transition-colors duration-100 disabled:opacity-40 disabled:pointer-events-none",
        danger ? "text-danger hover:bg-danger-soft" : "text-ink hover:bg-hover",
        className,
      )}
    >
      {Icon && <Icon className="size-4 shrink-0 text-ink-3" />}
      <span className="flex-1 truncate">{children}</span>
      {checked && <Check className="size-3.5 text-ink" />}
      {shortcut && <span className="text-[12px] text-ink-3 tnum touch:hidden">{shortcut}</span>}
    </button>
  );
}

export function MenuSeparator() {
  return <div className="-mx-1 my-1 h-px bg-line-soft" />;
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <div className="px-2 pb-1 pt-2 text-[12px] text-ink-3">{children}</div>;
}

// =========================================================
// Modal
// =========================================================
export function Modal({
  open, onClose, children, title, className, width = 480,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: React.ReactNode;
  className?: string;
  width?: number;
}) {
  const mounted = useMounted();

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    // On a phone the dialog hangs from the top instead of the middle. Nearly
    // every dialog here opens on a text field, and iOS raises the keyboard
    // over the bottom half without moving anything: a centred field ends up
    // underneath it, a top one never does.
    // One explicit minmax(0,1fr) column: an auto column grows to fit the
    // dialog's inline width, and then max-w-full has nothing smaller to clamp to.
    <div
      className={cn(
        "fixed inset-0 z-[100] grid grid-cols-[minmax(0,1fr)] place-items-center p-4",
        "max-md:place-items-start max-md:px-2 max-md:pb-2 max-md:pt-[calc(var(--safe-top)+8px)]",
      )}
    >
      <div className="absolute inset-0 bg-scrim anim-fade" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        // `width` is the most it may be, not what it must be: an inline 480px
        // on a 390px phone pushed every dialog off the right-hand edge.
        style={{ width }}
        className={cn(
          "relative max-h-[86vh] w-full max-w-full overflow-hidden rounded-xl bg-raised anim-pop",
          FLOAT_HIGH,
          // Bounded by what is visible above the keyboard, and scrollable,
          // so the end of a long form can still be reached with it up.
          "max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-16px)] max-md:overflow-y-auto max-md:overscroll-contain",
          className,
        )}
      >
        {title && (
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
            <IconButton label="Close" onClick={onClose}>
              <X />
            </IconButton>
          </div>
        )}
        {children}
      </div>
    </div>,
    document.body,
  );
}

// =========================================================
// Sheet — right-hand inspector panel
// =========================================================
/** Narrower than this and the forms inside stop fitting; wider and it is a page. */
const SHEET_MIN = 360;
const SHEET_MAX = 1200;
/** The gap between a desktop sheet and the window's edges, in px. */
const SHEET_INSET = 8;

/**
 * Whether the panel currently covers the page, and how to change that.
 *
 * Through context rather than a prop because the button belongs in the
 * surface's own header, beside its close button, where the reader is already
 * looking — but the state belongs to the shell that owns the width.
 */
const SheetView = React.createContext<{ maximized: boolean; toggle: () => void } | null>(null);

/**
 * The maximize button. Put it in a sheet header next to Close, whose 28px it
 * shares; outside a Sheet it renders nothing, so it is safe to drop into a
 * shared header.
 */
export function SheetMaximize() {
  const view = React.useContext(SheetView);
  if (!view) return null;
  return (
    <IconButton
      label={view.maximized ? "Shrink back to a panel" : "Fill the page"}
      aria-pressed={view.maximized}
      onClick={view.toggle}
      // A phone's sheet already fills the screen; there is nothing to toggle.
      className="max-md:hidden"
    >
      {view.maximized ? <Minimize2 /> : <Maximize2 />}
    </IconButton>
  );
}

function sheetMaxed(key: string | undefined): boolean {
  if (!key || typeof window === "undefined") return false;
  try { return localStorage.getItem("humoyun.sheet." + key + ".max") === "1"; }
  catch { return false; }
}

function sheetWidth(key: string | undefined, fallback: number): number {
  if (!key || typeof window === "undefined") return fallback;
  try {
    const raw = Number(localStorage.getItem("humoyun.sheet." + key));
    return Number.isFinite(raw) && raw >= SHEET_MIN ? raw : fallback;
  } catch {
    return fallback;   // private mode
  }
}

/**
 * The right-hand panel, which the reader can widen.
 *
 * Every surface has a different idea of how wide it should start — a task
 * inspector is not a template editor — so `width` stays the default. What
 * `resizeKey` adds is the memory: drag the left edge and that surface opens
 * that wide from then on, on this browser.
 *
 * The width is read once, on open, rather than watched: re-reading storage on
 * every render would fight the drag it is meant to remember.
 */
export function Sheet({
  open, onClose, children, width = 400, resizeKey, className,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
  /** enables the drag handle and remembers the width under this name */
  resizeKey?: string;
  className?: string;
}) {
  const mounted = useMounted();
  const [dragging, setDragging] = React.useState(false);

  /**
   * The width is derived, not stored.
   *
   * Untouched, it is whatever this surface remembered — read on the render
   * that needs it, with no effect to run and nothing to get out of step when
   * the surface changes its mind about its default. A drag records a width
   * against the key it was made for; a different key falls back to storage.
   */
  const [sized, setSized] = React.useState<{ key: string; px: number } | null>(null);
  const activeKey = resizeKey ?? "";
  const size = sized?.key === activeKey ? sized.px : sheetWidth(resizeKey, width);
  const setSize = React.useCallback(
    (px: number) => setSized({ key: activeKey, px }), [activeKey]);

  // Maximised is remembered the same way, and for the same reason: a panel you
  // opened out is a panel you meant to keep open out.
  const [full, setFull] = React.useState<{ key: string; on: boolean } | null>(null);
  const maximized = full?.key === activeKey ? full.on : sheetMaxed(resizeKey);

  const toggleMax = React.useCallback(() => {
    const next = !(full?.key === activeKey ? full.on : sheetMaxed(resizeKey));
    setFull({ key: activeKey, on: next });
    if (!resizeKey) return;
    try { localStorage.setItem("humoyun.sheet." + resizeKey + ".max", next ? "1" : "0"); }
    catch { /* private mode */ }
  }, [full, activeKey, resizeKey]);

  const view = React.useMemo(
    () => ({ maximized, toggle: toggleMax }), [maximized, toggleMax]);

  /**
   * Maximised means "as wide as the page", and the page starts where the
   * sidebar ends — not at the left edge of the window. Covering the navigation
   * is not filling the page, it is hiding it.
   *
   * The offset is measured rather than taken from --sidebar-w because the
   * sidebar unmounts when it is collapsed, so there is no width to read; the
   * observer on <main> catches the collapse and the window resize alike.
   *
   * It is written straight to the node instead of through state: this is a
   * layout measurement driving a style, and putting a setState in the middle
   * of that only adds a render for React to undo.
   */
  const panelRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    if (!maximized) { panel.style.left = ""; return; }

    const host = document.querySelector<HTMLElement>("[data-app-main]");
    const apply = () => {
      panel.style.left = host ? `${Math.max(0, host.getBoundingClientRect().left)}px` : "0px";
    };
    apply();

    const observer = new ResizeObserver(apply);
    if (host) observer.observe(host);
    window.addEventListener("resize", apply);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", apply);
    };
  }, [maximized, open]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const commit = React.useCallback((next: number) => {
    setSize(next);
    if (!resizeKey) return;
    try { localStorage.setItem("humoyun.sheet." + resizeKey, String(Math.round(next))); }
    catch { /* private mode: it just will not be remembered */ }
  }, [resizeKey, setSize]);

  const limit = React.useCallback((px: number) => {
    const ceiling = typeof window === "undefined"
      ? SHEET_MAX
      : Math.min(SHEET_MAX, window.innerWidth - 80);
    return Math.max(SHEET_MIN, Math.min(px, ceiling));
  }, []);

  const startResize = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setDragging(true);
    // The panel is pinned right, so moving its left edge widens it by as
    // much. Counting from where the press began keeps the edge under the
    // pointer, and a press that never travels (a click, or the first half of
    // the double-click that resets the width) changes and saves nothing.
    const startX = e.clientX;
    const startWidth = panelRef.current?.offsetWidth ?? size;
    let moved = false;
    const widthAt = (x: number) => limit(startWidth + startX - x);
    const onMove = (ev: PointerEvent) => {
      moved ||= Math.abs(ev.clientX - startX) > 2;
      if (moved) setSize(widthAt(ev.clientX));
    };
    const onUp = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setDragging(false);
      if (moved) commit(widthAt(ev.clientX));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[90]">
      <div className="absolute inset-0 bg-scrim anim-fade" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        style={{
          // Maximised, the panel is pinned to both sides and the left offset
          // is set by the effect above; otherwise it is a fixed width on the right.
          width: maximized ? "auto" : size,
          right: SHEET_INSET,
          maxWidth: maximized ? "none" : undefined,
          // The entrance slide plays once, when the panel opens, and the value
          // never changes after that. It used to be taken off for a drag, and
          // putting it back replayed it: every resize, and every click on the
          // handle, ended with the panel jumping 16px right and sliding back.
          animation: "hm-sheet-in 260ms var(--ease-out-apple) both",
        }}
        className={cn(
          // On a desktop the panel floats 8px in from the window's edges, as a
          // card with the dialog radius, rather than being bolted to the side.
          "absolute inset-y-2 flex flex-col overflow-hidden rounded-xl bg-canvas",
          FLOAT_HIGH,
          !maximized && "max-w-[96vw]",
          // Clear of the status bar and the home indicator in a standalone
          // app; every inset is zero in a desktop window.
          "pt-[var(--safe-top)] pb-[var(--safe-bottom)]",
          // A phone gets the whole screen. A 16px strip of page beside a panel
          // is not a way back, it is a mis-tap waiting to happen; the sheet's
          // own close button is. `!` because the remembered width and the
          // right offset are inline.
          "max-md:inset-y-0 max-md:right-0! max-md:w-full! max-md:max-w-none! max-md:rounded-none max-md:shadow-none",
          "max-md:pl-[var(--safe-left)] max-md:pr-[var(--safe-right)]",
          className,
        )}
      >
        <style>{`@keyframes hm-sheet-in { from { transform: translateX(16px); opacity: 0 } to { transform: none; opacity: 1 } }`}</style>

        {/* Nothing to drag when it already fills the page — or the screen. */}
        {resizeKey && !maximized && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Drag to resize this panel"
            aria-valuenow={Math.round(size)}
            aria-valuemin={SHEET_MIN}
            aria-valuemax={SHEET_MAX}
            tabIndex={0}
            onPointerDown={startResize}
            onDoubleClick={() => commit(width)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 80 : 16;
              if (e.key === "ArrowLeft") { e.preventDefault(); commit(limit(size + step)); }
              if (e.key === "ArrowRight") { e.preventDefault(); commit(limit(size - step)); }
              if (e.key === "Home") { e.preventDefault(); commit(width); }
            }}
            className={cn(
              "absolute inset-y-0 left-0 z-10 w-2 cursor-col-resize touch-none max-md:hidden",
              "before:absolute before:inset-y-3 before:left-[3px] before:w-[2px] before:rounded-full",
              "before:bg-ink-4 before:opacity-0 before:transition-opacity before:duration-150",
              "hover:before:opacity-60 focus-visible:outline-none focus-visible:before:opacity-100",
              dragging && "before:opacity-100",
            )}
          />
        )}

        <SheetView.Provider value={view}>{children}</SheetView.Provider>
      </div>
    </div>,
    document.body,
  );
}

// =========================================================
// Confirm — destructive actions get a beat of friction
// =========================================================
export function ConfirmDialog({
  open, onClose, onConfirm, title, description, confirmLabel = "Delete", tone = "danger",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  tone?: "danger" | "primary";
}) {
  return (
    <Modal open={open} onClose={onClose} width={380}>
      <div className="p-5">
        <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
        {description && <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{description}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} className="touch:h-11 touch:flex-1 touch:text-[16px]">
            Cancel
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={() => { onConfirm(); onClose(); }}
            className="touch:h-11 touch:flex-1 touch:text-[16px]"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// =========================================================
// Colour picker — the Notion tint swatches
// =========================================================
export function TintPicker({
  value, onChange, allowNone,
}: {
  value: Tint | null;
  onChange: (t: Tint | null) => void;
  allowNone?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1 p-1 touch:gap-2">
      {allowNone && (
        <button
          onClick={() => onChange(null)}
          aria-label="No colour"
          className={cn(
            "grid size-6 place-items-center rounded-sm border border-line-strong cursor-pointer touch:size-9",
            "transition-shadow duration-150 hover:ring-2 hover:ring-line-strong hover:ring-offset-2 hover:ring-offset-[var(--raised)]",
            value === null && "ring-2 ring-ink! ring-offset-2 ring-offset-[var(--raised)]",
          )}
        >
          <X className="size-3 text-ink-3" />
        </button>
      )}
      {TINTS.map((t) => (
        <button
          key={t}
          onClick={() => onChange(t)}
          aria-label={t}
          title={t}
          className={cn(
            `tint-${t}`,
            // Squares, like the checkbox: the kit keeps circles for avatars and counts.
            "size-6 rounded-sm cursor-pointer touch:size-9",
            "transition-shadow duration-150 hover:ring-2 hover:ring-line-strong hover:ring-offset-2 hover:ring-offset-[var(--raised)]",
            // The chosen swatch is ringed in ink: a selection is never blue.
            value === t && "ring-2 ring-ink! ring-offset-2 ring-offset-[var(--raised)]",
          )}
          style={{ background: "var(--tint)" }}
        />
      ))}
    </div>
  );
}

"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { CalendarDays, Clock, Hash, Flag, Timer as TimerIcon, CornerDownLeft } from "lucide-react";
import { useStore } from "@/lib/store";
import { parseTask } from "@/lib/parse";
import { formatDuration, formatTime, friendlyDate } from "@/lib/date";
import { Modal } from "@/components/ui/overlays";
import { Button, Kbd } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { PRAYER_SLOTS, slotFromText, slotLabel, type PrayerSlot } from "@/lib/prayer-slots";

const PRIORITY_TINT = ["", "text-ink-2", "text-warn", "text-danger"];

/**
 * One field. Type a sentence, get a scheduled task.
 * "gym tomorrow 7am for 45m #health !high"
 */
export function QuickAdd() {
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState("");
  const [pickedSlot, setPickedSlot] = React.useState<PrayerSlot | null>(null);
  const addTask = useStore((s) => s.addTask);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);
  const hour12 = useStore((s) => s.hour12);
  const toast = useStore((s) => s.toast);

  React.useEffect(() => {
    // flushSync so the field mounts — and autoFocus runs — inside the tap that
    // asked for it. iOS only raises the keyboard for a focus() made during a
    // user gesture; a render that lands a tick later gets a focused field and
    // no keyboard, which on a phone is no capture at all.
    const onOpen = () => flushSync(() => setOpen(true));
    window.addEventListener("humoyun:quick-add", onOpen);
    return () => window.removeEventListener("humoyun:quick-add", onOpen);
  }, []);

  const typedSlot = React.useMemo(() => slotFromText(value), [value]);
  const slot = pickedSlot ?? typedSlot.slot;
  const parsed = React.useMemo(() => parseTask(typedSlot.rest, weekStart), [typedSlot.rest, weekStart]);

  function submit(keepOpen = false) {
    const title = parsed.title.trim();
    if (!title) return;
    addTask({
      title,
      // Unplanned unless the sentence actually named a day. Capture should never
      // silently commit you to a date you did not choose.
      date: parsed.date,
      start_min: parsed.start_min,
      end_min: parsed.end_min,
      all_day: parsed.start_min == null,
      duration_min: parsed.duration_min,
      priority: parsed.priority,
      tags: parsed.tags,
      prayer_slot: slot,
    });
    toast({
      title: "Task added",
      description: parsed.date ? `${title} · ${friendlyDate(parsed.date)}` : `${title} · Inbox`,
    });
    setValue("");
    setPickedSlot(null);
    if (!keepOpen) setOpen(false);
  }

  const chips: { icon: React.ComponentType<{ className?: string }>; text: string; className?: string }[] = [];
  if (parsed.date) chips.push({ icon: CalendarDays, text: friendlyDate(parsed.date) });
  if (parsed.start_min != null) {
    chips.push({
      icon: Clock,
      text: parsed.end_min != null
        ? `${formatTime(parsed.start_min, hour12)} – ${formatTime(parsed.end_min, hour12)}`
        : formatTime(parsed.start_min, hour12),
    });
  }
  if (parsed.duration_min) chips.push({ icon: TimerIcon, text: formatDuration(parsed.duration_min) });
  if (parsed.priority) {
    chips.push({
      icon: Flag,
      text: ["", "Low", "Medium", "High"][parsed.priority],
      className: PRIORITY_TINT[parsed.priority],
    });
  }
  parsed.tags.forEach((t) => chips.push({ icon: Hash, text: t }));

  return (
    <Modal open={open} onClose={() => { setOpen(false); setValue(""); setPickedSlot(null); }} width={560}>
      <div className="px-4 py-3.5">
        <div className="flex items-center gap-2">
          <input
          data-bare-field
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); submit(e.shiftKey); }
            }}
            // The return key on a phone keyboard says what it does.
            enterKeyHint="done"
            autoComplete="off"
            placeholder="Read 30 pages tomorrow 9am for 45m #deep !high"
            className="h-9 min-w-0 flex-1 bg-transparent text-[16px] font-medium text-ink outline-none placeholder:font-normal placeholder:text-ink-4"
          />
          {/* A phone has no ↵ hint to read, so the action it stands for is a button. */}
          <Button
            variant="primary"
            onClick={() => submit()}
            disabled={!parsed.title.trim()}
            className="hidden shrink-0 touch:inline-flex"
          >
            Add
          </Button>
        </div>

        {/* Which stretch between prayers it is for. The bot sends each
            stretch's list when its prayer comes in. */}
        <div role="group" aria-label="Between which prayers" className="mt-2.5 flex flex-wrap gap-1">
          {PRAYER_SLOTS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={slot === s}
              // Keep the caret in the field, so Enter still adds the task.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setPickedSlot(slot === s ? null : s)}
              className={cn(
                "h-7 rounded-md border px-2 text-[12px] font-medium transition-colors cursor-pointer",
                slot === s ? "border-ink bg-ink text-canvas" : "border-line text-ink-2 hover:bg-hover",
              )}
            >
              {slotLabel(s)}
            </button>
          ))}
        </div>

        {chips.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {chips.map((chip, i) => {
              const Icon = chip.icon;
              return (
                <span
                  key={i}
                  className={cn(
                    "inline-flex h-6 items-center gap-1 rounded-sm bg-hover px-1.5 text-[12px] font-medium text-ink-2",
                    chip.className,
                  )}
                >
                  <Icon className="size-3" />
                  {chip.text}
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-line px-4 py-2.5 text-[12px] text-ink-3">
        <span>
          Try <span className="text-ink-2">tomorrow</span>, <span className="text-ink-2">friday 9am</span>,{" "}
          <span className="text-ink-2">#tag</span>, <span className="text-ink-2">!high</span>,{" "}
          <span className="text-ink-2">after asr</span>
        </span>
        <span className="ml-auto flex items-center gap-1.5 touch:hidden">
          <Kbd>⇧</Kbd><Kbd>↵</Kbd> add another
          <span aria-hidden className="mx-1 text-ink-4">·</span>
          <Kbd><CornerDownLeft className="size-2.5" /></Kbd> add
        </span>
      </div>
    </Modal>
  );
}

export function openQuickAdd() {
  window.dispatchEvent(new CustomEvent("humoyun:quick-add"));
}

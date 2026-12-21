"use client";

import * as React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { formatDate, todayISO } from "@/lib/date";
import type { Lesson, Recall } from "@/lib/types";
import { Button, IconButton, SectionLabel } from "@/components/ui/primitives";
import { ConfirmDialog, Modal } from "@/components/ui/overlays";
import { MANZIL_GAP, inManzil, ladderOf, planOf, rungName } from "./ladder";
import { RECALLS, useReview } from "./use-review";

const RECALL_WORD: Record<Recall, string> = { solid: "Solid", shaky: "Shaky", forgot: "Forgot" };

/**
 * One lesson's whole ladder as a table: every step, how many times to go
 * over it, the day it was done or is due, and how it went. Under it, every
 * revision in order, repeats included.
 */
export function LessonDetail({
  lessonId, onClose, onEdit,
}: {
  lessonId: string;
  onClose: () => void;
  onEdit: (lesson: Lesson) => void;
}) {
  const lesson = useStore((s) => s.lessons.find((l) => l.id === lessonId));
  const remove = useStore((s) => s.remove);
  const toast = useStore((s) => s.toast);
  const review = useReview();
  const [confirm, setConfirm] = React.useState(false);
  const today = todayISO();

  if (!lesson) return null;
  const plan = planOf(lesson.plan);
  const rungs = ladderOf(lesson, today);
  const manzil = inManzil(lesson);
  const due = lesson.due_on <= today;

  return (
    <Modal
      open
      onClose={onClose}
      width={600}
      title={<span className="block truncate">{lesson.title}</span>}
    >
      <div className="max-h-[66dvh] overflow-y-auto overscroll-contain max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-120px)]">
        <div className="flex items-start gap-3 px-5 pt-4">
          <p className="min-w-0 flex-1 text-[13px] leading-5 text-ink-3">
            {[lesson.subject, `learned ${formatDate(lesson.learned_on)}`, plan.name].filter(Boolean).join(" · ")}
          </p>
          <IconButton label="Edit lesson" onClick={() => onEdit(lesson)}><Pencil /></IconButton>
          <IconButton label="Delete lesson" tone="danger" onClick={() => setConfirm(true)}><Trash2 /></IconButton>
        </div>
        {lesson.notes && (
          <p className="whitespace-pre-wrap px-5 pt-3 text-[14px] leading-5 text-ink-2">{lesson.notes}</p>
        )}

        <table className="mt-4 w-full border-t border-line text-[14px]">
          <thead>
            <tr className="h-9 border-b border-line text-left text-[12px] text-ink-3">
              <th scope="col" className="pl-5 font-normal">Step</th>
              <th scope="col" className="font-normal">Stage</th>
              <th scope="col" className="text-right font-normal">Times</th>
              <th scope="col" className="pl-4 font-normal">Date</th>
              <th scope="col" className="pr-5 text-right font-normal">How it went</th>
            </tr>
          </thead>
          <tbody>
            {rungs.map((r) => (
              <tr key={r.index} className={cn("h-11 border-b border-line-soft", r.state === "ahead" && "text-ink-3")}>
                <td className="pl-5 font-medium">{rungName(r.rung.day)}</td>
                <td className="text-[13px] text-ink-3">{r.rung.phase}</td>
                <td className="text-right tnum">{r.rung.reps}×</td>
                <td className="pl-4 tnum whitespace-nowrap">
                  {formatDate(r.date)}
                  {r.state === "ahead" && <span className="text-ink-3"> (about)</span>}
                </td>
                <td className="pr-5 text-right text-[13px]">
                  {r.state === "done" ? (
                    <span className="text-ink">{r.passes > 1 ? `Solid after ${r.passes}` : "Solid"}</span>
                  ) : r.state === "late" ? (
                    <span className="text-warn">Late</span>
                  ) : r.state === "due" ? (
                    <span className="text-ink">{r.date === today ? "Due today" : "Next"}</span>
                  ) : (
                    <span className="text-ink-3">Ahead</span>
                  )}
                </td>
              </tr>
            ))}
            <tr className="h-11">
              <td className="pl-5 font-medium">Manzil</td>
              <td className="text-[13px] text-ink-3">Old revision</td>
              <td className="text-right tnum">1×</td>
              <td className="pl-4 text-[13px] text-ink-3" colSpan={2}>
                {manzil
                  ? `Every ${MANZIL_GAP} days, next ${formatDate(lesson.due_on)}`
                  : `Every ${MANZIL_GAP} days once the ladder is done`}
              </td>
            </tr>
          </tbody>
        </table>

        {lesson.reviews.length > 0 && (
          <div className="border-t border-line px-5 pb-4 pt-4">
            <SectionLabel>Every revision</SectionLabel>
            <ol className="mt-2 text-[13px]">
              {[...lesson.reviews].reverse().map((rv, i) => (
                <li key={i} className="flex h-8 items-center gap-3 border-b border-line-soft last:border-b-0">
                  <span className="w-28 shrink-0 tnum text-ink-2">{formatDate(rv.on)}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-3">
                    {plan.rungs[rv.rung] ? rungName(plan.rungs[rv.rung].day) : "Manzil"}
                  </span>
                  <span className={rv.recall === "forgot" ? "text-warn" : "text-ink"}>{RECALL_WORD[rv.recall]}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-line px-4 py-3 max-md:flex-wrap">
        <span className="flex-1 text-[13px] text-ink-3 max-md:basis-full">
          {due ? "Revise it now:" : "Revising early? It counts from today."}
        </span>
        {RECALLS.map((r) => (
          <Button
            key={r.value}
            size="sm"
            variant={r.value === "solid" ? "primary" : r.value === "shaky" ? "secondary" : "ghost"}
            title={r.hint}
            onClick={() => review(lesson, r.value)}
          >
            {r.label}
          </Button>
        ))}
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Delete ${lesson.title}?`}
        description="It leaves the ladder and goes to Trash, with its revisions. You can restore it from Settings."
        onConfirm={() => {
          remove("lessons", lesson.id);
          toast({ title: `${lesson.title} moved to Trash` });
          setConfirm(false);
          onClose();
        }}
      />
    </Modal>
  );
}

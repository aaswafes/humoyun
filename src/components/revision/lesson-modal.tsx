"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import { dayInSentence, todayISO } from "@/lib/date";
import type { Lesson, LessonPlan } from "@/lib/types";
import { Button, Input, Textarea } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { Field } from "@/components/ui/form";
import { PLAN_IDS, PLANS, firstDue } from "./ladder";

/**
 * New lesson, or an edit of one. A lesson needs only its title: the subject
 * folders it, the date defaults to today and the plan to az-Zarnuji's.
 */
export function LessonModal({
  lesson, onClose,
}: {
  lesson: Lesson | null;
  onClose: () => void;
}) {
  const insert = useStore((s) => s.insert);
  const patch = useStore((s) => s.patch);
  const toast = useStore((s) => s.toast);
  const lessons = useStore((s) => s.lessons);
  const today = todayISO();

  const [title, setTitle] = React.useState(lesson?.title ?? "");
  const [subject, setSubject] = React.useState(lesson?.subject ?? "");
  const [learnedOn, setLearnedOn] = React.useState(lesson?.learned_on ?? today);
  const [plan, setPlan] = React.useState<LessonPlan>(lesson?.plan ?? "zarnuji");
  const [notes, setNotes] = React.useState(lesson?.notes ?? "");
  const [submitted, setSubmitted] = React.useState(false);
  const listId = React.useId();

  const subjects = React.useMemo(
    () => [...new Set(lessons.map((l) => l.subject?.trim()).filter((s): s is string => !!s))].sort(),
    [lessons],
  );

  const titleError = title.trim() ? null : "Say what you learned.";
  const dateError = /^\d{4}-\d{2}-\d{2}$/.test(learnedOn) ? null : "Pick a day.";
  const reviewed = (lesson?.reviews.length ?? 0) > 0;

  function save() {
    setSubmitted(true);
    if (titleError || dateError) return;
    const fields = {
      title: title.trim(),
      subject: subject.trim() || null,
      notes: notes.trim() || null,
      learned_on: learnedOn,
      plan,
    };
    if (!lesson) {
      const row = insert("lessons", { ...fields, rung: 0, due_on: firstDue(learnedOn, plan), reviews: [] });
      toast({ title: `${row.title} is on the ladder`, description: row.due_on <= today ? "Its first revision is due now, under Revise today." : `First revision ${dayInSentence(row.due_on, "on")}.`, tone: "success" });
    } else {
      const changes: Partial<Lesson> = { ...fields };
      if (!reviewed && (plan !== lesson.plan || learnedOn !== lesson.learned_on)) {
        // Nothing revised yet, so the ladder can start over from the new day.
        changes.rung = 0;
        changes.due_on = firstDue(learnedOn, plan);
      } else if (plan !== lesson.plan) {
        // Keep the progress made; a shorter ladder may put it straight into manzil.
        changes.rung = Math.min(lesson.rung, PLANS[plan].rungs.length);
      }
      patch("lessons", lesson.id, changes);
    }
    onClose();
  }

  return (
    <Modal open onClose={onClose} title={lesson ? "Edit lesson" : "What did you learn?"} width={520}>
      <div className="max-h-[62dvh] space-y-4 overflow-y-auto overscroll-contain px-4 py-4 max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-120px)]">
        <Field label="Lesson" required error={submitted ? titleError : null}>
          <Input
            value={title}
            autoFocus
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") save(); }}
            placeholder="Moles and Avogadro's number"
          />
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Subject" hint="Optional">
            <Input
              value={subject}
              list={listId}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Chemistry"
            />
          </Field>
          <Field label="Learned on" error={submitted ? dateError : null}>
            <Input type="date" value={learnedOn} max={today} onChange={(e) => setLearnedOn(e.target.value)} />
          </Field>
        </div>
        {subjects.length > 0 && (
          <datalist id={listId}>
            {subjects.map((s) => <option key={s} value={s} />)}
          </datalist>
        )}

        <fieldset>
          <legend className="mb-1 text-[13px] font-medium text-ink-2">Revision ladder</legend>
          <div role="radiogroup" className="divide-y divide-line-soft rounded-md border border-line-strong">
            {PLAN_IDS.map((id) => {
              const p = PLANS[id];
              const on = plan === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPlan(id)}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3 px-3 py-2.5 text-left transition-colors duration-150",
                    on ? "bg-selected" : "hover:bg-hover",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-[3px] grid size-4 shrink-0 place-items-center rounded-full border-[1.5px]",
                      on ? "border-ink" : "border-ink-3",
                    )}
                  >
                    {on && <span className="size-2 rounded-full bg-ink" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium text-ink">{p.name}</span>
                    <span className="block text-[13px] text-ink-3">{p.short}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {lesson && reviewed && plan !== lesson.plan && (
            <p className="mt-1.5 text-[13px] text-ink-3">Revisions done so far are kept; it carries on from the same step.</p>
          )}
        </fieldset>

        <Field label="Notes" hint="Optional">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="Key points, the page or lecture it came from"
          />
        </Field>
      </div>

      <div className="flex items-center gap-2 border-t border-line px-4 py-3">
        <div className="flex-1" />
        <Button size="sm" onClick={onClose}>Cancel</Button>
        <Button variant="primary" size="sm" onClick={save}>
          {lesson ? "Save changes" : "Put on the ladder"}
        </Button>
      </div>
    </Modal>
  );
}

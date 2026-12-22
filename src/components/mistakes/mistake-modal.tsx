"use client";

import * as React from "react";
import { useStore } from "@/lib/store";
import { todayISO } from "@/lib/date";
import type { Mistake, MistakeKind } from "@/lib/types";
import { Button, Input, Textarea } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/overlays";
import { Field, Select } from "@/components/ui/form";
import { KINDS } from "./kinds";

/**
 * New mistake, or an edit of one. Only the line saying what went wrong is
 * needed; the rest helps later, above all the fix.
 */
export function MistakeModal({
  mistake, onClose,
}: {
  mistake: Mistake | null;
  onClose: () => void;
}) {
  const insert = useStore((s) => s.insert);
  const patch = useStore((s) => s.patch);
  const toast = useStore((s) => s.toast);
  const mistakes = useStore((s) => s.mistakes);
  const today = todayISO();

  const [title, setTitle] = React.useState(mistake?.title ?? "");
  const [subject, setSubject] = React.useState(mistake?.subject ?? "");
  const [kind, setKind] = React.useState<MistakeKind>(mistake?.kind ?? "unknown");
  const [happenedOn, setHappenedOn] = React.useState(mistake?.happened_on ?? today);
  const [source, setSource] = React.useState(mistake?.source ?? "");
  const [fix, setFix] = React.useState(mistake?.fix ?? "");
  const [submitted, setSubmitted] = React.useState(false);
  const listId = React.useId();

  const subjects = React.useMemo(
    () => [...new Set(mistakes.map((m) => m.subject?.trim()).filter((s): s is string => !!s))].sort(),
    [mistakes],
  );

  const titleError = title.trim() ? null : "Say what went wrong.";
  const dateError = /^\d{4}-\d{2}-\d{2}$/.test(happenedOn) ? null : "Pick a day.";

  function save() {
    setSubmitted(true);
    if (titleError || dateError) return;
    const fields = {
      title: title.trim(),
      subject: subject.trim() || null,
      kind,
      happened_on: happenedOn,
      source: source.trim() || null,
      fix: fix.trim() || null,
    };
    if (!mistake) {
      const row = insert("mistakes", { ...fields, times: 1, fixed_on: null });
      toast({ title: `${row.title} is in the log`, description: "It stays under To redo until you can get it right without help.", tone: "success" });
    } else {
      patch("mistakes", mistake.id, fields);
    }
    onClose();
  }

  return (
    <Modal open onClose={onClose} title={mistake ? "Edit mistake" : "What went wrong?"} width={520}>
      <div className="max-h-[62dvh] space-y-4 overflow-y-auto overscroll-contain px-4 py-4 max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-120px)]">
        <Field label="Mistake" required error={submitted ? titleError : null}>
          <Input
            value={title}
            autoFocus
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") save(); }}
            placeholder="Mixed up structural and geometric isomers"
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
          <Field label="When" error={submitted ? dateError : null}>
            <Input type="date" value={happenedOn} max={today} onChange={(e) => setHappenedOn(e.target.value)} />
          </Field>
        </div>
        {subjects.length > 0 && (
          <datalist id={listId}>
            {subjects.map((s) => <option key={s} value={s} />)}
          </datalist>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Kind of mistake">
            {(props) => (
              <Select<MistakeKind>
                {...props}
                value={kind}
                onChange={setKind}
                options={KINDS.map((k) => ({ value: k.id, label: k.label, description: k.hint }))}
              />
            )}
          </Field>
          <Field label="Where" hint="Optional">
            <Input
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="9701/22 M/J 2024 Q3"
            />
          </Field>
        </div>

        <Field label="The fix" hint="Optional">
          <Textarea
            value={fix}
            onChange={(e) => setFix(e.target.value)}
            rows={3}
            placeholder="The right way, or what to do next time"
          />
        </Field>
      </div>

      <div className="flex items-center gap-2 border-t border-line px-4 py-3">
        <div className="flex-1" />
        <Button size="sm" onClick={onClose}>Cancel</Button>
        <Button variant="primary" size="sm" onClick={save}>
          {mistake ? "Save changes" : "Add to the log"}
        </Button>
      </div>
    </Modal>
  );
}

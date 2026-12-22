"use client";

import * as React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { formatDate } from "@/lib/date";
import type { Mistake } from "@/lib/types";
import { Button, IconButton, SectionLabel } from "@/components/ui/primitives";
import { ConfirmDialog, Modal } from "@/components/ui/overlays";
import { kindLabel } from "./kinds";
import { useMistakeActions } from "./use-mistake";

/** One mistake in full: what went wrong, where, and the fix. */
export function MistakeDetail({
  mistakeId, onClose, onEdit,
}: {
  mistakeId: string;
  onClose: () => void;
  onEdit: (mistake: Mistake) => void;
}) {
  const mistake = useStore((s) => s.mistakes.find((m) => m.id === mistakeId));
  const remove = useStore((s) => s.remove);
  const toast = useStore((s) => s.toast);
  const { fixed, again, unfix } = useMistakeActions();
  const [confirm, setConfirm] = React.useState(false);

  if (!mistake) return null;

  const facts = [
    mistake.subject,
    kindLabel(mistake.kind),
    `${mistake.times > 1 ? "last " : ""}${formatDate(mistake.happened_on)}`,
    mistake.times > 1 ? `made ${mistake.times} times` : null,
  ].filter(Boolean).join(" · ");

  return (
    <Modal
      open
      onClose={onClose}
      width={560}
      title={<span className="block truncate">{mistake.title}</span>}
    >
      <div className="max-h-[66dvh] overflow-y-auto overscroll-contain pb-5 max-md:max-h-[calc(var(--vvh-app)-var(--safe-top)-120px)]">
        <div className="flex items-start gap-3 px-5 pt-4">
          <p className="min-w-0 flex-1 text-[13px] leading-5 text-ink-3">{facts}</p>
          <IconButton label="Edit mistake" onClick={() => onEdit(mistake)}><Pencil /></IconButton>
          <IconButton label="Delete mistake" tone="danger" onClick={() => setConfirm(true)}><Trash2 /></IconButton>
        </div>

        {mistake.source && (
          <div className="px-5 pt-4">
            <SectionLabel>Where</SectionLabel>
            <p className="mt-1 whitespace-pre-wrap text-[14px] leading-5 text-ink-2">{mistake.source}</p>
          </div>
        )}

        <div className="px-5 pt-4">
          <SectionLabel>The fix</SectionLabel>
          {mistake.fix ? (
            <p className="mt-1 whitespace-pre-wrap text-[14px] leading-5 text-ink">{mistake.fix}</p>
          ) : (
            <p className="mt-1 text-[14px] leading-5 text-ink-3">
              Not written yet. Writing the right way down is most of what makes it stick.{" "}
              <button type="button" className="cursor-pointer text-ink underline" onClick={() => onEdit(mistake)}>Add it</button>
            </p>
          )}
        </div>

        <p className="px-5 pt-4 text-[13px] text-ink-3">
          {mistake.fixed_on ? `Fixed ${formatDate(mistake.fixed_on)}.` : "Not fixed yet: redo it without looking, then mark it fixed."}
        </p>
      </div>

      <div className="flex items-center gap-2 border-t border-line px-4 py-3">
        <div className="flex-1" />
        <Button size="sm" variant="ghost" onClick={() => again(mistake)}>Made it again</Button>
        {mistake.fixed_on ? (
          <Button size="sm" onClick={() => unfix(mistake)}>Not fixed after all</Button>
        ) : (
          <Button size="sm" variant="primary" onClick={() => fixed(mistake)}>I can do it now</Button>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Delete ${mistake.title}?`}
        description="It leaves the error log and goes to Trash. You can restore it from Settings."
        onConfirm={() => {
          remove("mistakes", mistake.id);
          toast({ title: `${mistake.title} moved to Trash` });
          setConfirm(false);
          onClose();
        }}
      />
    </Modal>
  );
}

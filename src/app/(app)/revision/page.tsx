"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { todayISO } from "@/lib/date";
import type { Lesson } from "@/lib/types";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button, Skeleton } from "@/components/ui/primitives";
import { FULL, GRID, MAIN, SIDE } from "@/components/ui/card";
import { DueCard } from "@/components/revision/due-card";
import { LadderTable } from "@/components/revision/ladder-table";
import { LessonModal } from "@/components/revision/lesson-modal";
import { LessonDetail } from "@/components/revision/lesson-detail";
import { ComingUpCard, MethodCard } from "@/components/revision/side-cards";
import { PageTour } from "@/components/tour/tour";
import { REVISION_TOUR } from "@/components/tour/tours/revision";

export default function RevisionPage() {
  const ready = useStore((s) => s.ready);
  const lessons = useStore((s) => s.lessons);
  const [editing, setEditing] = React.useState<{ lesson: Lesson | null } | null>(null);
  const [openId, setOpenId] = React.useState<string | null>(null);

  const today = todayISO();
  const due = lessons.filter((l) => l.due_on <= today).length;

  return (
    <>
      <PageHeader
        title="Revision"
        subtitle={
          lessons.length ? (
            <>
              <span className="font-medium text-ink tnum">{due}</span> due today
              {" · "}
              <span className="tnum">{lessons.length}</span> lesson{lessons.length === 1 ? "" : "s"} on the ladder
            </>
          ) : (
            "What you learn, brought back before you forget it"
          )
        }
        actions={
          <Button variant="primary" size="sm" onClick={() => setEditing({ lesson: null })} data-tour="revision.new">
            <Plus className="size-4" />
            Log a lesson
          </Button>
        }
      />
      <PageBody wide>
        {!ready ? (
          <div className={GRID}>
            <Skeleton className={`${MAIN} h-64`} />
            <Skeleton className={`${SIDE} h-64`} />
          </div>
        ) : (
          <div className={GRID}>
            <DueCard
              className={MAIN}
              lessons={lessons}
              onOpen={(l) => setOpenId(l.id)}
              onAdd={() => setEditing({ lesson: null })}
            />
            <div className={`${SIDE} flex flex-col gap-3`}>
              {lessons.length > 0 && <ComingUpCard lessons={lessons} />}
              <MethodCard />
            </div>
            <LadderTable className={FULL} lessons={lessons} onOpen={(l) => setOpenId(l.id)} />
          </div>
        )}
      </PageBody>

      {editing && <LessonModal lesson={editing.lesson} onClose={() => setEditing(null)} />}
      {openId && (
        <LessonDetail
          lessonId={openId}
          onClose={() => setOpenId(null)}
          onEdit={(l) => { setOpenId(null); setEditing({ lesson: l }); }}
        />
      )}
      <PageTour id="revision" steps={REVISION_TOUR} />
    </>
  );
}

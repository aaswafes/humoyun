"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Mistake } from "@/lib/types";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button, Skeleton } from "@/components/ui/primitives";
import { FULL, GRID, MAIN, SIDE } from "@/components/ui/card";
import { RedoCard } from "@/components/mistakes/redo-card";
import { PatternsCard } from "@/components/mistakes/patterns-card";
import { LogTable } from "@/components/mistakes/log-table";
import { MistakeModal } from "@/components/mistakes/mistake-modal";
import { MistakeDetail } from "@/components/mistakes/mistake-detail";
import { PageTour } from "@/components/tour/tour";
import { MISTAKES_TOUR } from "@/components/tour/tours/mistakes";

export default function MistakesPage() {
  const ready = useStore((s) => s.ready);
  const mistakes = useStore((s) => s.mistakes);
  const [editing, setEditing] = React.useState<{ mistake: Mistake | null } | null>(null);
  const [openId, setOpenId] = React.useState<string | null>(null);

  const open = mistakes.filter((m) => !m.fixed_on).length;

  return (
    <>
      <PageHeader
        title="Error log"
        subtitle={
          mistakes.length ? (
            <>
              <span className="font-medium text-ink tnum">{open}</span> to redo
              {" · "}
              <span className="tnum">{mistakes.length - open}</span> fixed
            </>
          ) : (
            "Every mistake once, with the fix, so it doesn't happen twice"
          )
        }
        actions={
          <Button variant="primary" size="sm" onClick={() => setEditing({ mistake: null })} data-tour="mistakes.new">
            <Plus className="size-4" />
            Log a mistake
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
            <RedoCard
              className={MAIN}
              mistakes={mistakes}
              onOpen={(m) => setOpenId(m.id)}
              onAdd={() => setEditing({ mistake: null })}
            />
            <div className={`${SIDE} flex flex-col gap-3`}>
              <PatternsCard mistakes={mistakes} />
            </div>
            <LogTable className={FULL} mistakes={mistakes} onOpen={(m) => setOpenId(m.id)} />
          </div>
        )}
      </PageBody>

      {editing && <MistakeModal mistake={editing.mistake} onClose={() => setEditing(null)} />}
      {openId && (
        <MistakeDetail
          mistakeId={openId}
          onClose={() => setOpenId(null)}
          onEdit={(m) => { setOpenId(null); setEditing({ mistake: m }); }}
        />
      )}
      <PageTour id="mistakes" steps={MISTAKES_TOUR} />
    </>
  );
}

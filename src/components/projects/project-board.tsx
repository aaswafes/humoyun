"use client";

import * as React from "react";
import {
  DndContext, DragOverlay, closestCorners, useDraggable, useDroppable,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { GripVertical, Plus } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Project, ProjectStatus } from "@/lib/types";
import { IconButton } from "@/components/ui/primitives";
import { GroupLabel } from "@/components/ui/card";
import { useAppSensors, useDragBody } from "@/components/ui/drag";
import { ProjectCard } from "./project-card";
import { useProjectActions } from "./use-project-actions";
import {
  BOARD_STATUSES, STATUS_BLURB, STATUS_LABEL, type ProjectIndex,
} from "./project-model";

const COL = "status:";

function BoardCard({
  project, index, onOpen, activeId,
}: {
  project: Project;
  index: ProjectIndex;
  onOpen: (id: string) => void;
  activeId: string | null;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: project.id });
  const body = useDragBody(listeners);

  return (
    <div ref={setNodeRef} className={cn("relative", isDragging && "opacity-40")} data-tour="projects.card">
      <ProjectCard
        project={project}
        stats={index.stats(project.id)}
        onOpen={onOpen}
        dragging={activeId === project.id}
        dragProps={body}
        dragHandle={
          <button
            {...attributes}
            {...listeners}
            data-no-drag
            aria-label={`Move ${project.name || "project"} to another status`}
            className="relative z-[1] grid size-7 cursor-grab place-items-center rounded-md text-ink-3 transition-colors hover:bg-hover hover:text-ink active:cursor-grabbing touch-hit"
          >
            <GripVertical className="size-4" />
          </button>
        }
      />
    </div>
  );
}

function BoardColumn({
  status, projects, index, onOpen, onCreate, activeId,
}: {
  status: ProjectStatus;
  projects: Project[];
  index: ProjectIndex;
  onOpen: (id: string) => void;
  onCreate: (status: ProjectStatus) => void;
  activeId: string | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${COL}${status}` });

  return (
    <section className="group/col relative min-w-0">
      {/* A column header is a group label (B.md: 12px regular ink-3, count in
          tnum), so the cards under it stay the loudest thing in the column;
          the quiet + starts a project already filed there. */}
      <GroupLabel
        as="h2"
        className="mb-2 h-7 px-1"
        count={projects.length}
        end={
          <IconButton
            label={`New ${STATUS_LABEL[status].toLowerCase()} project`}
            className="opacity-0 transition-opacity duration-150 focus-visible:opacity-100 group-hover/col:opacity-100 touch:opacity-100"
            onClick={() => onCreate(status)}
          >
            <Plus />
          </IconButton>
        }
      >
        {STATUS_LABEL[status]}
      </GroupLabel>

      <div
        ref={setNodeRef}
        className={cn(
          "-m-1 min-h-[72px] space-y-2 rounded-lg p-1 transition-colors duration-150",
          // Grey, not blue: a drop target is a selection, and blue means now.
          isOver && activeId && "bg-active",
        )}
      >
        {projects.map((project) => (
          <BoardCard
            key={project.id}
            project={project}
            index={index}
            onOpen={onOpen}
            activeId={activeId}
          />
        ))}

        {projects.length === 0 && (
          <p className="rounded-lg border border-dashed border-line px-4 py-3 text-[13px] leading-relaxed text-ink-3">
            {STATUS_BLURB[status]}
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * Projects filed by what stage they are at. Dragging a card to another column
 * is the whole status model — there is no separate form for it, and the ⋯ menu
 * on every card does the same move from the keyboard.
 */
export function ProjectBoard({
  projects, index, onOpen, onCreate,
}: {
  projects: Project[];
  index: ProjectIndex;
  onOpen: (id: string) => void;
  onCreate: (status: ProjectStatus) => void;
}) {
  const { setStatus } = useProjectActions();
  const [activeId, setActiveId] = React.useState<string | null>(null);

  // Mouse by distance as before, a finger by a short hold — a quick swipe over
  // the stacked phone board has to stay a scroll.
  const sensors = useAppSensors({ distance: 5, coordinateGetter: sortableKeyboardCoordinates });

  const columns = React.useMemo(() => {
    const map = new Map<ProjectStatus, Project[]>(BOARD_STATUSES.map((s) => [s, []]));
    for (const project of projects) map.get(project.status)?.push(project);
    for (const [status, list] of map) {
      list.sort((a, b) => (
        // Done reads newest first — it is a record, not a queue.
        status === "done"
          ? (b.due_date ?? b.updated_at).localeCompare(a.due_date ?? a.updated_at)
          : (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")
            || a.order_index - b.order_index
      ));
    }
    return map;
  }, [projects]);

  const dragged = activeId ? projects.find((p) => p.id === activeId) ?? null : null;

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const overId = event.over ? String(event.over.id) : "";
    if (!overId.startsWith(COL)) return;

    const status = overId.slice(COL.length) as ProjectStatus;
    const project = projects.find((p) => p.id === String(event.active.id));
    if (project) setStatus(project, status);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      {/* The four stages share the 12-column grid, three columns each. Below
          1180px they pair up, and below md they stack: four shelves side by
          side leave a phone one column and a sliver, and a drag between
          stacked sections is the same up-and-down the thumb already scrolls
          with. */}
      <div
        data-tour="projects.board"
        className="grid grid-cols-1 gap-x-3 gap-y-8 pb-4 md:max-[1179px]:grid-cols-2 min-[1180px]:grid-cols-4"
      >
        {BOARD_STATUSES.map((status) => (
          <BoardColumn
            key={status}
            status={status}
            projects={columns.get(status) ?? []}
            index={index}
            onOpen={onOpen}
            onCreate={onCreate}
            activeId={activeId}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={null}>
        {dragged && (
          // The overlay's wrapper is sized to the card that was lifted. It is
          // the one thing on the board that floats, so it alone has a shadow.
          <div className="w-full rounded-lg border border-line bg-raised px-4 py-3 shadow-pop">
            <p className="truncate text-[14px] font-medium text-ink">
              {dragged.name || "Untitled project"}
            </p>
            <p className="mt-0.5 text-[13px] text-ink-3 tnum">
              {index.stats(dragged.id).done} of {index.stats(dragged.id).total} done
            </p>
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

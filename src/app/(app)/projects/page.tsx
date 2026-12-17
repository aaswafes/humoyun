"use client";

import * as React from "react";
import {
  Boxes, Check, ChartNoAxesGantt, Columns3, Plus, Rows3,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useStore } from "@/lib/store";
import type { ProjectStatus } from "@/lib/types";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { Button, EmptyState, Segmented, Skeleton } from "@/components/ui/primitives";
import { ProjectBoard } from "@/components/projects/project-board";
import { ProjectList } from "@/components/projects/project-list";
import { ProjectSheet } from "@/components/projects/project-sheet";
import { ProjectTimeline } from "@/components/projects/project-timeline";
import { buildProjectIndex, isLive } from "@/components/projects/project-model";
import { useProjectActions } from "@/components/projects/use-project-actions";
import { PageTour } from "@/components/tour/tour";
import { PROJECTS_TOUR } from "@/components/tour/tours/projects";

type View = "board" | "list" | "timeline";

// The words stay on a phone too: the switcher has the header's second row to
// itself there, and three bare glyphs are a guessing game for a thumb.
const VIEW_OPTIONS = [
  {
    value: "board" as const,
    label: <><Columns3 className="size-3.5" /><span className="ml-1.5">Board</span></>,
    title: "Projects by what stage they are at",
  },
  {
    value: "list" as const,
    label: <><Rows3 className="size-3.5" /><span className="ml-1.5">List</span></>,
    title: "Everything on one screen",
  },
  {
    value: "timeline" as const,
    label: <><ChartNoAxesGantt className="size-3.5" /><span className="ml-1.5">Timeline</span></>,
    title: "Projects across the year",
  },
];

export default function ProjectsPage() {
  const projects = useStore((s) => s.projects);
  const tasks = useStore((s) => s.tasks);
  const ready = useStore((s) => s.ready);
  const { createProject } = useProjectActions();

  // Stages are how the work is actually thought about, so the board leads.
  const [view, setView] = React.useState<View>("board");
  const [includeClosed, setIncludeClosed] = React.useState(false);
  const [openId, setOpenId] = React.useState<string | null>(null);

  const index = React.useMemo(
    () => buildProjectIndex(projects, tasks),
    [projects, tasks],
  );

  // The board draws its own Done column, so it always gets the whole set; the
  // other two views hide what is finished until asked.
  const visible = React.useMemo(
    () => (includeClosed || view === "board"
      ? projects
      : projects.filter((p) => isLive(p.status))),
    [projects, includeClosed, view],
  );

  const active = React.useMemo(() => projects.filter((p) => p.status === "active"), [projects]);
  const openTasks = React.useMemo(
    () => active.reduce((sum, p) => sum + index.stats(p.id).open, 0),
    [active, index],
  );

  const create = React.useCallback((status: ProjectStatus = "active") => {
    const project = createProject({ status });
    setOpenId(project.id);
  }, [createProject]);

  // Two facts, not five: how many are running, and how much work that is.
  const subtitle = projects.length
    ? `${active.length} active · ${openTasks} open ${openTasks === 1 ? "task" : "tasks"}`
    : "Idea · Active · Paused · Done";

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={ready ? subtitle : undefined}
        actions={
          <Button variant="primary" onClick={() => create("active")} data-tour="projects.new" className="max-md:h-8 max-md:px-3 max-md:text-[13px]">
            <Plus className="size-4" />
            New project
          </Button>
        }
      >
        {/* A bare box for the tour to point at: Segmented takes no extra props. */}
        <div data-tour="projects.views">
          <Segmented value={view} options={VIEW_OPTIONS} onChange={setView} />
        </div>
        {/* The filter belongs to the views it filters, so it sits with the
            switcher rather than taking a row of the page. The board always
            shows Done as a column of its own. */}
        {ready && projects.length > 0 && view !== "board" && (
          <Button
            size="sm"
            variant={includeClosed ? "subtle" : "ghost"}
            onClick={() => setIncludeClosed((v) => !v)}
            aria-pressed={includeClosed}
            className="shrink-0"
          >
            <Check className={cn("size-3.5", !includeClosed && "opacity-0")} />
            Show finished
          </Button>
        )}
      </PageHeader>

      <PageBody wide>
        {!ready ? (
          <BoardSkeleton />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="No projects yet"
            description="A goal says what you are aiming at. A project is the thing you actually build to get there — it holds the tasks and the milestones, and it ends."
            className="rounded-lg border border-line bg-raised py-20"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => create("active")}>
                  Start a project
                </Button>
                <Button variant="secondary" onClick={() => create("idea")}>
                  Park an idea
                </Button>
              </div>
            }
          />
        ) : (
          <>
            {view === "board" && (
              <ProjectBoard
                projects={visible}
                index={index}
                onOpen={setOpenId}
                onCreate={create}
              />
            )}

            {view === "list" && (
              <ProjectList projects={visible} index={index} onOpen={setOpenId} />
            )}

            {view === "timeline" && (
              <ProjectTimeline
                projects={visible}
                index={index}
                openId={openId}
                onOpen={setOpenId}
              />
            )}
          </>
        )}
      </PageBody>

      <ProjectSheet projectId={openId} index={index} onClose={() => setOpenId(null)} />

      <PageTour id="projects" steps={PROJECTS_TOUR} />
    </>
  );
}

function BoardSkeleton() {
  // The same grid as the board it stands in for: four, two, then one column.
  return (
    <div className="grid grid-cols-1 gap-x-3 gap-y-8 md:max-[1179px]:grid-cols-2 min-[1180px]:grid-cols-4">
      {[0, 1, 2, 3].map((column) => (
        <div key={column} className="min-w-0 space-y-2">
          <Skeleton className="mb-3 h-4 w-16" />
          {Array.from({ length: 3 - (column % 2) }, (_, i) => (
            <Skeleton key={i} className="h-[92px] w-full rounded-lg" />
          ))}
        </div>
      ))}
    </div>
  );
}

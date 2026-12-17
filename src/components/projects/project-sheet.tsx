"use client";

import * as React from "react";
import { Ban, CircleCheck, Lightbulb, Pause, Play } from "lucide-react";
import { useStore } from "@/lib/store";
import { daysBetween, diffDays, formatDate, todayISO } from "@/lib/date";
import type { Project, ProjectStatus } from "@/lib/types";
import {
  AutoTextarea, Button, Progress, SectionLabel, Segmented,
} from "@/components/ui/primitives";
import { Select } from "@/components/ui/form";
import { MenuItem, Sheet } from "@/components/ui/overlays";
import { MiniCalendar } from "@/components/ui/mini-calendar";
import { TaskList } from "@/components/tasks/task-list";
import { useFold } from "@/components/ui/fold";
import {
  SHEET_WIDTH, SheetBar, SheetIntro, SheetScroll, SheetSection, SheetStatus, SheetTitle,
} from "@/components/sheet/sheet-parts";
import { FlagLine, IdentityPicker, ProjectMenu } from "./project-card";
import { ProjectMilestones } from "./project-milestones";
import {
  dueLabel, formatRange, pct, projectAttention, STATUS_LABEL,
  type ProjectIndex,
} from "./project-model";

const STATUS_ICON: Record<ProjectStatus, React.ComponentType<{ className?: string }>> = {
  idea: Lightbulb, active: Play, paused: Pause, done: CircleCheck, dropped: Ban,
};

/** Only mark days when the range is short enough for dots to mean anything. */
function rangeMarkers(project: Project): Set<string> | undefined {
  const { start_date: start, due_date: end } = project;
  if (!start || !end || end < start) return undefined;
  if (diffDays(end, start) > 400) return undefined;
  return new Set(daysBetween(start, end));
}

export function ProjectSheet({
  projectId, index, onClose,
}: {
  projectId: string | null;
  index: ProjectIndex;
  onClose: () => void;
}) {
  const project = useStore(
    (s) => (projectId ? s.projects.find((p) => p.id === projectId) ?? null : null),
  );

  return (
    <Sheet open={!!project} onClose={onClose} width={SHEET_WIDTH} resizeKey="project">
      {project && (
        <ProjectSheetBody key={project.id} project={project} index={index} onClose={onClose} />
      )}
    </Sheet>
  );
}

/**
 * Everything about one project, in the order it is asked about: what it is and
 * how far along, then when, then the work itself. Only the work is open on
 * arrival — the sections say their totals on the line, so nothing has to be
 * opened to be known.
 */
function ProjectSheetBody({
  project, index, onClose,
}: {
  project: Project;
  index: ProjectIndex;
  onClose: () => void;
}) {
  const patch = useStore((s) => s.patch);
  const goals = useStore((s) => s.goals);
  const allTasks = useStore((s) => s.tasks);
  const weekStart = useStore((s) => s.profile?.week_start ?? 1);

  const stats = index.stats(project.id);
  const flags = React.useMemo(() => projectAttention(project, stats), [project, stats]);

  const [name, setName] = React.useState(project.name);
  const [brief, setBrief] = React.useState(project.description ?? "");
  const [dateMode, setDateMode] = React.useState<"start" | "due">("start");

  const plan = useFold("humoyun.projects.sheet.plan", false);
  const milestones = useFold("humoyun.projects.sheet.milestones", false);
  // The work is the reason the sheet is opened, so it is the one section that
  // arrives open; folding it is remembered like the others.
  const work = useFold("humoyun.projects.sheet.tasks", true);

  // The list is the work; milestones are the checkpoints and have their own
  // panel, so showing them in both places would say the same thing twice.
  const tasks = React.useMemo(
    () => allTasks.filter((t) => t.project_id === project.id && !t.parent_id && t.kind !== "milestone"),
    [allTasks, project.id],
  );
  const milestoneTasks = React.useMemo(
    () => allTasks.filter((t) => t.project_id === project.id && t.kind === "milestone"),
    [allTasks, project.id],
  );
  const goalOptions = React.useMemo(() => [
    { value: "", label: <span className="text-ink-4">Not linked</span> },
    ...goals
      .filter((g) => g.status === "active" || g.id === project.goal_id)
      .map((g) => ({ value: g.id, label: g.title || "Untitled goal" })),
  ], [goals, project.goal_id]);

  const markers = React.useMemo(() => rangeMarkers(project), [project]);
  const due = dueLabel(project);

  function pickDate(iso: string) {
    if (dateMode === "start") {
      const due = project.due_date && project.due_date < iso ? iso : project.due_date;
      patch("projects", project.id, { start_date: iso, due_date: due ?? null });
      setDateMode("due");
    } else {
      const start = project.start_date && project.start_date > iso ? iso : project.start_date;
      patch("projects", project.id, { due_date: iso, start_date: start ?? null });
    }
  }

  return (
    <div className="flex h-full flex-col">
      <SheetBar
        closeLabel="Close project"
        onClose={onClose}
        actions={<ProjectMenu project={project} onDeleted={onClose} />}
      >
        {/* The picker's button hangs 6px into its surroundings, as it does on
            a card; the padding gives that back, so the project's mark sits
            where every other sheet keeps its colour. */}
        <span className="flex p-1.5">
          <IdentityPicker project={project} />
        </span>

        <SheetStatus label={STATUS_LABEL[project.status]}>
          {(close) => (
            <>
              {(["idea", "active", "paused", "done", "dropped"] as ProjectStatus[]).map((status) => {
                const Icon = STATUS_ICON[status];
                return (
                  <MenuItem
                    key={status}
                    icon={Icon}
                    checked={project.status === status}
                    onClick={() => { patch("projects", project.id, { status }); close(); }}
                  >
                    {STATUS_LABEL[status]}
                  </MenuItem>
                );
              })}
            </>
          )}
        </SheetStatus>
      </SheetBar>

      <SheetScroll>
        {/* ================= What it is ================= */}
        <SheetIntro>
          <div>
            <SheetTitle
              value={name}
              onChange={setName}
              onCommit={() => {
                const next = name.trim();
                if (next !== project.name) patch("projects", project.id, { name: next });
              }}
              label="Project name"
              placeholder="Name this project"
            />
            {/* The progress line below says "Nothing to do yet" itself. */}
            <FlagLine flags={flags.filter((f) => f.key !== "empty")} className="mt-2" />
          </div>

          {/* The bar is the gauge and the line is the fact — the percentage that
              would state it a third time is only in the tooltip. */}
          <div title={`${pct(stats.progress)} complete`}>
            {stats.total > 0 && <Progress value={stats.done} max={stats.total} className="mb-2" />}
            <p className="text-[14px] text-ink-3 tnum">
              {stats.total === 0 ? (
                "Nothing to do yet"
              ) : (
                <>
                  <span className="font-medium text-ink">{stats.done}</span> of {stats.total} tasks done
                </>
              )}
              {due && <span> · {due}</span>}
            </p>
          </div>

          <div>
            <SectionLabel>What done looks like</SectionLabel>
            <AutoTextarea
              value={brief}
              onChange={setBrief}
              aria-label="What done looks like"
              onBlur={() => {
                const next = brief.trim();
                if (next !== (project.description ?? "")) {
                  patch("projects", project.id, { description: next || null });
                }
              }}
              placeholder="The sentence you will be able to say when this project is finished."
              className="mt-1 text-[14px] text-ink placeholder:text-ink-4 touch:-mb-2 touch:-mt-1 touch:py-2"
            />
          </div>
        </SheetIntro>

        <SheetSection
          id="project-sheet-plan"
          label="Dates and goal"
          summary={
            [
              formatRange(project.start_date, project.due_date) ?? "no dates",
              project.goal_id
                ? goals.find((g) => g.id === project.goal_id)?.title ?? null
                : null,
            ].filter(Boolean).join(" · ")
          }
          open={plan.open}
          onOpenChange={plan.setOpen}
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Segmented
                size="sm"
                value={dateMode}
                onChange={setDateMode}
                options={[
                  {
                    value: "start" as const,
                    label: project.start_date
                      ? formatDate(project.start_date, { weekday: false })
                      : "Start",
                  },
                  {
                    value: "due" as const,
                    label: project.due_date
                      ? formatDate(project.due_date, { weekday: false })
                      : "Due",
                  },
                ]}
              />
              {(project.start_date || project.due_date) && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => patch("projects", project.id, { start_date: null, due_date: null })}
                >
                  Clear
                </Button>
              )}
            </div>

            <MiniCalendar
              value={(dateMode === "start" ? project.start_date : project.due_date) ?? todayISO()}
              onChange={pickDate}
              weekStart={weekStart}
              markers={markers}
            />

            <Select
              label="Part of"
              size="sm"
              // The kit's small trigger is 28px; a thumb needs more.
              className="touch:h-10"
              value={project.goal_id ?? ""}
              options={goalOptions}
              onChange={(id) => patch("projects", project.id, { goal_id: id || null })}
            />
          </div>
        </SheetSection>

        {/* ================= The work ================= */}
        <SheetSection
          id="project-sheet-tasks"
          label="Tasks"
          summary={
            stats.total === 0
              ? "none yet"
              : stats.open > 0
                ? `${stats.open} open`
                : "all done"
          }
          open={work.open}
          onOpenChange={work.setOpen}
        >
          <TaskList
            tasks={tasks}
            showDate
            composer
            composerDefaults={{ project_id: project.id, color: project.color, goal_id: project.goal_id }}
            emptyTitle="No tasks yet"
            emptyDescription="Add the first thing that has to happen. Everything you add here shows up on the calendar and counts towards this project."
            controls={tasks.length >= 6}
          />
        </SheetSection>

        <SheetSection
          id="project-sheet-milestones"
          label="Milestones"
          summary={
            stats.milestoneTotal
              ? `${stats.milestoneDone} of ${stats.milestoneTotal} reached`
              : "none yet"
          }
          open={milestones.open}
          onOpenChange={milestones.setOpen}
        >
          <ProjectMilestones project={project} milestones={milestoneTasks} />
        </SheetSection>
      </SheetScroll>
    </div>
  );
}

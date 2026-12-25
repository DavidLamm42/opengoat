import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import {
  formatAbsoluteTime,
  formatRelativeTime,
  resolveTaskUpdatedAt,
  taskStatusLabel,
  taskStatusPillClasses,
} from "./utils";

interface TasksPageAgent {
  id: string;
  displayName: string;
}

interface TasksPageTask {
  taskId: string;
  title: string;
  createdAt: string;
  updatedAt?: string;
  assignedTo: string;
  status: string;
}

interface TasksPageWorkspace {
  taskWorkspaceId: string;
  title: string;
  tasks: TasksPageTask[];
}

interface TasksPageProps {
  selectedTaskWorkspace: TasksPageWorkspace | null;
  missingTaskWorkspaceId: string;
  taskActorId: string;
  agents: TasksPageAgent[];
  onTaskActorChange: (nextTaskActorId: string) => void;
  hasSelectedTasks: boolean;
  selectedTaskIdsCount: number;
  onDeleteSelectedTasks: () => void;
  isMutating: boolean;
  isLoading: boolean;
  selectAllCheckboxState: boolean | "indeterminate";
  onToggleSelectAllTasks: (checked: boolean) => void;
  selectedTaskIdSet: Set<string>;
  onToggleTaskSelection: (taskId: string, checked: boolean) => void;
  onOpenTaskDetails: (taskId: string) => void;
  onApproveTask?: (taskId: string) => Promise<void>;
  onRequestTaskChanges?: (taskId: string, reason: string) => Promise<void>;
}

export function TasksPage({
  selectedTaskWorkspace,
  missingTaskWorkspaceId,
  taskActorId,
  agents,
  onTaskActorChange,
  hasSelectedTasks,
  selectedTaskIdsCount,
  onDeleteSelectedTasks,
  isMutating,
  isLoading,
  selectAllCheckboxState,
  onToggleSelectAllTasks,
  selectedTaskIdSet,
  onToggleTaskSelection,
  onOpenTaskDetails,
  onApproveTask,
  onRequestTaskChanges,
}: TasksPageProps): ReactElement {
  const [referenceTimestampMs, setReferenceTimestampMs] = useState(() =>
    Date.now(),
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | "todo" | "doing" | "pending" | "blocked" | "done"
  >("all");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [signingOffTaskId, setSigningOffTaskId] = useState<string | null>(null);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setReferenceTimestampMs(Date.now());
    }, 60_000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const allTasks = selectedTaskWorkspace?.tasks ?? [];
  const statusCounts = useMemo(() => {
    const counts = {
      all: allTasks.length,
      todo: 0,
      doing: 0,
      pending: 0,
      blocked: 0,
      done: 0,
    };
    for (const task of allTasks) {
      const normalized = task.status.trim().toLowerCase();
      if (normalized === "todo") counts.todo += 1;
      else if (normalized === "doing") counts.doing += 1;
      else if (normalized === "pending") counts.pending += 1;
      else if (normalized === "blocked") counts.blocked += 1;
      else if (normalized === "done") counts.done += 1;
    }
    return counts;
  }, [allTasks]);

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTasks.filter((task) => {
      const normalizedStatus = task.status.trim().toLowerCase();
      if (statusFilter !== "all" && normalizedStatus !== statusFilter) {
        return false;
      }
      if (assigneeFilter !== "all" && task.assignedTo !== assigneeFilter) {
        return false;
      }
      if (q) {
        const matches =
          task.title.toLowerCase().includes(q) ||
          task.taskId.toLowerCase().includes(q) ||
          task.assignedTo.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [allTasks, assigneeFilter, searchQuery, statusFilter]);

  if (!selectedTaskWorkspace) {
    return (
      <p className="text-sm text-muted-foreground">{`No task workspace was found for id ${missingTaskWorkspaceId}.`}</p>
    );
  }

  const pendingSignOffTasks = allTasks.filter(
    (task) => task.status.toLowerCase() === "pending",
  );

  return (
    <div className="space-y-4">
      {pendingSignOffTasks.length > 0 ? (
        <section className="rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-amber-200">
                {`Founder Approval Queue (${pendingSignOffTasks.length} ready for sign-off)`}
              </p>
              <p className="text-xs text-muted-foreground">
                Tasks marked pending await your review before completion.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant={statusFilter === "pending" ? "default" : "outline"}
              onClick={() =>
                setStatusFilter((cur) => (cur === "pending" ? "all" : "pending"))
              }
            >
              {statusFilter === "pending" ? "Show All Tasks" : "Filter Sign-Offs"}
            </Button>
          </div>
          <div className="mt-3 space-y-2">
            {pendingSignOffTasks.map((task) => (
              <div
                key={task.taskId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-background/70 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => onOpenTaskDetails(task.taskId)}
                  className="min-w-0 flex-1 text-left hover:underline"
                >
                  <span className="block truncate text-sm font-medium">
                    {task.title}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {`@${task.assignedTo} · ${task.taskId}`}
                  </span>
                </button>
                <div className="flex items-center gap-2">
                  {onRequestTaskChanges ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isMutating || signingOffTaskId === task.taskId}
                      onClick={async () => {
                        const reason = window.prompt(
                          `Feedback for "${task.title}":`,
                          "Please revise and resubmit.",
                        );
                        if (!reason) return;
                        setSigningOffTaskId(task.taskId);
                        try {
                          await onRequestTaskChanges(task.taskId, reason);
                        } finally {
                          setSigningOffTaskId(null);
                        }
                      }}
                    >
                      Request Changes
                    </Button>
                  ) : null}
                  {onApproveTask ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isMutating || signingOffTaskId === task.taskId}
                      onClick={async () => {
                        setSigningOffTaskId(task.taskId);
                        try {
                          await onApproveTask(task.taskId);
                        } finally {
                          setSigningOffTaskId(null);
                        }
                      }}
                    >
                      Approve & Done
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-lg border border-border/80 bg-card/40 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-2xl font-semibold tracking-tight">
              {selectedTaskWorkspace.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label
                className="text-[11px] uppercase tracking-wide text-muted-foreground"
                htmlFor="taskWorkspaceTaskActor"
              >
                Act As
              </label>
              <select
                id="taskWorkspaceTaskActor"
                className="h-9 min-w-[220px] rounded-md border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                value={taskActorId}
                onChange={(event) => {
                  onTaskActorChange(event.target.value);
                }}
              >
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.displayName} ({agent.id})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-lg border border-border/80 bg-card/25">
        <div className="space-y-3 border-b border-border/70 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">
                {`Tasks (${visibleTasks.length}${visibleTasks.length !== allTasks.length ? ` of ${allTasks.length}` : ""})`}
              </p>
              <p className="text-xs text-muted-foreground">
                Filter by status or specialist, search by title/ID, or open any task to inspect &amp; reassign.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tasks..."
                  className="h-8 w-44 pr-7 pl-8 text-xs sm:w-56"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label="Clear task search"
                    onClick={() => setSearchQuery("")}
                    className="absolute top-2 right-2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>

              <select
                aria-label="Filter by assignee"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                className="h-8 rounded-md border border-border bg-background px-2.5 text-xs"
              >
                <option value="all">All assignees</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    @{agent.id} ({agent.displayName})
                  </option>
                ))}
              </select>

              {hasSelectedTasks ? (
                <Button
                  variant="destructive"
                  size="sm"
                  className="h-8 px-3"
                  disabled={isMutating || isLoading}
                  onClick={onDeleteSelectedTasks}
                >
                  {`Delete ${selectedTaskIdsCount}`}
                </Button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "All", count: statusCounts.all },
                { id: "todo", label: "To do", count: statusCounts.todo },
                { id: "doing", label: "In progress", count: statusCounts.doing },
                { id: "pending", label: "Pending sign-off", count: statusCounts.pending },
                { id: "blocked", label: "Blocked", count: statusCounts.blocked },
                { id: "done", label: "Done", count: statusCounts.done },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                  statusFilter === pill.id
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border/70 text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                )}
              >
                <span>{pill.label}</span>
                <span className="rounded-full bg-background/70 px-1.5 py-0.2 font-mono text-[10px]">
                  {pill.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {allTasks.length === 0 ? (
          <div className="px-4 py-8">
            <p className="text-sm text-muted-foreground">
              No tasks yet. Ask the CEO to start planning, or create tasks
              manually.
            </p>
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-8">
            <p className="text-sm text-muted-foreground">
              No tasks match the active filters.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setStatusFilter("all");
                setAssigneeFilter("all");
                setSearchQuery("");
              }}
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-border/70 bg-accent/25 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="w-12 px-3 py-2 font-medium">
                    <Checkbox
                      checked={selectAllCheckboxState}
                      onCheckedChange={(checked) => {
                        onToggleSelectAllTasks(checked === true);
                      }}
                      aria-label="Select all tasks"
                    />
                  </th>
                  <th className="px-4 py-2 font-medium">Task</th>
                  <th className="px-4 py-2 font-medium">Assignee</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {visibleTasks.map((task) => {
                  const updatedAt = resolveTaskUpdatedAt(
                    task.updatedAt,
                    task.createdAt,
                  );
                  return (
                    <tr
                      key={task.taskId}
                      className={cn(
                        "transition-colors hover:bg-accent/20",
                        selectedTaskIdSet.has(task.taskId) && "bg-accent/10",
                      )}
                    >
                      <td className="px-3 py-3">
                        <Checkbox
                          checked={selectedTaskIdSet.has(task.taskId)}
                          onCheckedChange={(checked) => {
                            onToggleTaskSelection(
                              task.taskId,
                              checked === true,
                            );
                          }}
                          aria-label={`Select task ${task.title}`}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="group text-left"
                          onClick={() => {
                            onOpenTaskDetails(task.taskId);
                          }}
                        >
                          <span className="block font-medium text-foreground group-hover:underline">
                            {task.title}
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{`@${task.assignedTo}`}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
                            taskStatusPillClasses(task.status),
                          )}
                        >
                          {taskStatusLabel(task.status)}
                        </span>
                      </td>
                      <td
                        className="px-4 py-3 text-sm text-muted-foreground"
                        title={formatAbsoluteTime(updatedAt)}
                      >
                        {formatRelativeTime(updatedAt, referenceTimestampMs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

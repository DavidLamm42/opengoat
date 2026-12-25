import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Clock3, Pause, Play, RefreshCw, Settings } from "lucide-react";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import { toast } from "sonner";

interface AutomationCycleDispatch {
  kind: string;
  targetAgentId: string;
  sessionRef: string;
  taskId?: string;
  subjectAgentId?: string;
  message?: string;
  ok: boolean;
  error?: string;
}

interface AutomationCycleSummary {
  ranAt: string;
  scannedTasks: number;
  todoTasks: number;
  doingTasks?: number;
  blockedTasks: number;
  inactiveAgents: number;
  sent: number;
  failed: number;
  dispatches?: AutomationCycleDispatch[];
}

interface AutomationsResponse {
  taskCron: {
    enabled: boolean;
    maxInProgressMinutes: number;
    maxParallelFlows: number;
    strategies: {
      topDown: { enabled: boolean; openTasksThreshold: number };
      bottomUp: {
        enabled: boolean;
        maxInactivityMinutes: number;
        inactiveAgentNotificationTarget: string;
      };
    };
    lastCycle?: AutomationCycleSummary | null;
  };
  cronJobs: Array<{
    id: string;
    name: string;
    schedule: string;
    enabled: boolean;
    agentId?: string;
    lastRunAt?: string | null;
    nextRunAt?: string | null;
    lastStatus?: string | null;
  }>;
}

interface AutomationsPageProps {
  onOpenSettings: () => void;
}

export function AutomationsPage({
  onOpenSettings,
}: AutomationsPageProps): ReactElement {
  const [data, setData] = useState<AutomationsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRunningCycle, setIsRunningCycle] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [runningJobId, setRunningJobId] = useState<string | null>(null);

  const loadAutomations = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/automations");
      const json = (await res.json()) as AutomationsResponse & { error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to load automations.");
      }
      setData(json);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to load automations.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAutomations();
  }, [loadAutomations]);

  const handleToggleEnabled = async () => {
    if (!data) return;
    const nextEnabled = !data.taskCron.enabled;
    setIsToggling(true);
    try {
      const res = await fetch("/api/automations/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        enabled?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to toggle autonomous cycle.");
      }
      toast.success(
        json.message ??
          (nextEnabled
            ? "Autonomous task cycle enabled."
            : "Autonomous task cycle paused."),
      );
      await loadAutomations();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Toggle failed.");
    } finally {
      setIsToggling(false);
    }
  };

  const handleRunCycle = async () => {
    setIsRunningCycle(true);
    try {
      const res = await fetch("/api/automations/run", { method: "POST" });
      const json = (await res.json()) as {
        ok?: boolean;
        result?: AutomationCycleSummary;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error ?? "Failed to run task cycle.");
      }
      const r = json.result;
      toast.success(
        r
          ? `Cycle scanned ${r.scannedTasks} tasks · sent ${r.sent} dispatch(es)${r.failed ? ` · ${r.failed} failed` : ""}.`
          : "Autonomous task cycle completed.",
      );
      await loadAutomations();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Run failed.");
    } finally {
      setIsRunningCycle(false);
    }
  };

  const handleRunCronJob = async (jobId: string) => {
    setRunningJobId(jobId);
    try {
      const res = await fetch(
        `/api/automations/cron/${encodeURIComponent(jobId)}/run`,
        { method: "POST" },
      );
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(json.error ?? `Failed to run job ${jobId}.`);
      }
      toast.success(`Triggered cron job "${jobId}".`);
      await loadAutomations();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Cron run failed.");
    } finally {
      setRunningJobId(null);
    }
  };

  const lastCycle = data?.taskCron.lastCycle ?? null;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Scheduled studio loops, autonomous task delegation, and OpenClaw cron jobs.
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadAutomations()}
            disabled={isLoading}
          >
            <RefreshCw className="mr-1.5 size-3.5" />
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenSettings}
          >
            <Settings className="mr-1.5 size-3.5" />
            Configure
          </Button>
        </div>
      </div>

      <Card className="border-border/80 bg-card/40">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock3 className="size-4 text-primary" />
              OpenGoat Autonomous Task Cycle
            </CardTitle>
            <CardDescription className="mt-1">
              Periodically checks open tasks and inactive agents to keep studio work moving.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={data?.taskCron.enabled ? "default" : "secondary"}>
              {data?.taskCron.enabled ? "Enabled" : "Paused"}
            </Badge>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isToggling || isLoading || !data}
              onClick={() => void handleToggleEnabled()}
            >
              {data?.taskCron.enabled ? (
                <>
                  <Pause className="mr-1.5 size-3.5" />
                  {isToggling ? "Pausing..." : "Pause"}
                </>
              ) : (
                <>
                  <Play className="mr-1.5 size-3.5" />
                  {isToggling ? "Enabling..." : "Enable"}
                </>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isRunningCycle || isLoading}
              onClick={() => void handleRunCycle()}
            >
              <Play className="mr-1.5 size-3.5" />
              {isRunningCycle ? "Running..." : "Run Now"}
            </Button>
          </div>
        </CardHeader>
        {data ? (
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border/60 bg-background/40 p-3">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Top-Down Strategy
                </p>
                <p className="mt-1 text-sm font-medium">
                  {data.taskCron.strategies.topDown.enabled
                    ? `Active (threshold: ${data.taskCron.strategies.topDown.openTasksThreshold})`
                    : "Disabled"}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-background/40 p-3">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Bottom-Up Follow-Up
                </p>
                <p className="mt-1 text-sm font-medium">
                  {data.taskCron.strategies.bottomUp.enabled
                    ? `Active (${data.taskCron.strategies.bottomUp.maxInactivityMinutes}m)`
                    : "Disabled"}
                </p>
              </div>
              <div className="rounded-lg border border-border/60 bg-background/40 p-3">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Parallel Flows
                </p>
                <p className="mt-1 text-sm font-medium">
                  {`Max ${data.taskCron.maxParallelFlows} · ${data.taskCron.maxInProgressMinutes}m timeout`}
                </p>
              </div>
            </div>

            {lastCycle ? (
              <div className="space-y-2 rounded-lg border border-border/70 bg-background/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-foreground">
                    {`Last Cycle (${new Date(lastCycle.ranAt).toLocaleString()})`}
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {`scanned=${lastCycle.scannedTasks} · todo=${lastCycle.todoTasks} · doing=${lastCycle.doingTasks ?? 0} · blocked=${lastCycle.blockedTasks} · inactive=${lastCycle.inactiveAgents} · sent=${lastCycle.sent} · failed=${lastCycle.failed}`}
                  </span>
                </div>
                {Array.isArray(lastCycle.dispatches) &&
                lastCycle.dispatches.length > 0 ? (
                  <div className="divide-y divide-border/50 rounded-md border border-border/60 bg-background/60">
                    {lastCycle.dispatches.map((dispatch, idx) => (
                      <div
                        key={`${dispatch.targetAgentId}:${dispatch.kind}:${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={dispatch.ok ? "secondary" : "destructive"}
                            className="text-[10px] uppercase"
                          >
                            {dispatch.kind}
                          </Badge>
                          <span className="font-medium">
                            @{dispatch.targetAgentId}
                          </span>
                          {dispatch.taskId ? (
                            <span className="font-mono text-muted-foreground">
                              {dispatch.taskId}
                            </span>
                          ) : null}
                        </div>
                        <span className="truncate text-muted-foreground">
                          {dispatch.ok
                            ? "Dispatched"
                            : dispatch.error ?? "Failed"}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No agent dispatches were needed during the last cycle.
                  </p>
                )}
              </div>
            ) : null}
          </CardContent>
        ) : null}
      </Card>

      <Card className="border-border/80 bg-card/40">
        <CardHeader>
          <CardTitle className="text-base">OpenClaw Scheduled Cron Jobs</CardTitle>
          <CardDescription>
            Gateway cron schedules registered in OpenClaw.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading cron jobs...</p>
          ) : !data || data.cronJobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No OpenClaw cron jobs configured yet.
            </p>
          ) : (
            <div className="divide-y divide-border/60 rounded-lg border border-border/70">
              {data.cronJobs.map((job) => (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{job.name}</span>
                      <Badge variant={job.enabled ? "default" : "secondary"}>
                        {job.enabled ? "Active" : "Disabled"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {job.schedule || "No schedule"}
                      {job.agentId ? ` · @${job.agentId}` : ""}
                      {job.lastStatus ? ` · last: ${job.lastStatus}` : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={runningJobId === job.id}
                    onClick={() => void handleRunCronJob(job.id)}
                  >
                    <Play className="mr-1.5 size-3.5" />
                    {runningJobId === job.id ? "Running..." : "Trigger"}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

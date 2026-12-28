import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Archive,
  CheckCircle2,
  Compass,
  Play,
  Plus,
  Radio,
  Rocket,
  Target,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import { toast } from "sonner";

type WorkflowTab = "objectives" | "playbooks" | "runs" | "signals";

interface ObjectiveItem {
  objectiveId: string;
  title: string;
  goalType: string;
  summary: string;
  status: string;
  timeframe?: string;
  isPrimary?: boolean;
  createdAt: string;
}

interface PlaybookPhase {
  name: string;
  description: string;
  expectedArtifacts?: string[];
  specialistId?: string;
}

interface PlaybookItem {
  playbookId: string;
  title: string;
  description: string;
  idealFor: string;
  goalTypes: string[];
  timeToFirstValue: string;
  defaultPhases: PlaybookPhase[];
  skillRefs: string[];
}

interface RunItem {
  runId: string;
  objectiveId: string;
  playbookId?: string;
  title: string;
  status: string;
  phase: string;
  startedFrom: string;
  createdAt: string;
  updatedAt: string;
}

interface SignalItem {
  signalId: string;
  title: string;
  summary: string;
  signalType: string;
  sourceType: string;
  importance: string;
  status: string;
  evidence?: string;
  createdAt: string;
}

export function WorkflowsPage(): ReactElement {
  const [activeTab, setActiveTab] = useState<WorkflowTab>("objectives");
  const [objectives, setObjectives] = useState<ObjectiveItem[]>([]);
  const [playbooks, setPlaybooks] = useState<PlaybookItem[]>([]);
  const [runs, setRuns] = useState<RunItem[]>([]);
  const [signals, setSignals] = useState<SignalItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const [newObjTitle, setNewObjTitle] = useState("");
  const [newObjGoal, setNewObjGoal] = useState("launch");
  const [newObjSummary, setNewObjSummary] = useState("");

  const [newSignalTitle, setNewSignalTitle] = useState("");
  const [newSignalSummary, setNewSignalSummary] = useState("");
  const [newSignalImportance, setNewSignalImportance] = useState("medium");

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [objRes, pbRes, runRes, sigRes] = await Promise.all([
        fetch("/api/objectives"),
        fetch("/api/playbooks"),
        fetch("/api/runs"),
        fetch("/api/signals"),
      ]);
      if (objRes.ok) {
        const d = (await objRes.json()) as { objectives?: ObjectiveItem[] };
        setObjectives(Array.isArray(d.objectives) ? d.objectives : []);
      }
      if (pbRes.ok) {
        const d = (await pbRes.json()) as { playbooks?: PlaybookItem[] };
        setPlaybooks(Array.isArray(d.playbooks) ? d.playbooks : []);
      }
      if (runRes.ok) {
        const d = (await runRes.json()) as { items?: RunItem[]; runs?: RunItem[] };
        setRuns(Array.isArray(d.items) ? d.items : Array.isArray(d.runs) ? d.runs : []);
      }
      if (sigRes.ok) {
        const d = (await sigRes.json()) as {
          signals?: SignalItem[] | { items?: SignalItem[] };
        };
        const items = Array.isArray(d.signals)
          ? d.signals
          : Array.isArray(d.signals?.items)
            ? d.signals.items
            : [];
        setSignals(items);
      }
    } catch {
      toast.error("Failed to load workflow data.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleCreateObjective = async () => {
    const title = newObjTitle.trim();
    if (!title) return;
    try {
      const res = await fetch("/api/objectives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          goalType: newObjGoal.trim() || "launch",
          summary: newObjSummary.trim(),
        }),
      });
      if (!res.ok) throw new Error("Failed to create objective.");
      setNewObjTitle("");
      setNewObjSummary("");
      toast.success("Objective created.");
      await refreshAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create objective.");
    }
  };

  const handleArchiveObjective = async (objectiveId: string) => {
    try {
      const res = await fetch(
        `/api/objectives/${encodeURIComponent(objectiveId)}/archive`,
        { method: "POST" },
      );
      if (!res.ok) throw new Error("Failed to archive objective.");
      toast.success("Objective archived.");
      await refreshAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to archive objective.");
    }
  };

  const handleStartPlaybook = async (playbook: PlaybookItem) => {
    try {
      const activeObj = objectives.find((o) => o.status === "active");
      const res = await fetch(
        `/api/playbooks/${encodeURIComponent(playbook.playbookId)}/start`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            objectiveId: activeObj?.objectiveId,
            title: `${playbook.title} Run`,
          }),
        },
      );
      if (!res.ok) throw new Error("Failed to start playbook run.");
      toast.success(`Started "${playbook.title}" run.`);
      setActiveTab("runs");
      await refreshAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to start playbook.");
    }
  };

  const handleRunAction = async (runId: string, action: "complete" | "cancel") => {
    try {
      const res = await fetch(`/api/runs/${encodeURIComponent(runId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error(`Failed to ${action} run.`);
      toast.success(action === "complete" ? "Run completed." : "Run cancelled.");
      await refreshAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update run.");
    }
  };

  const handleCreateSignal = async () => {
    const title = newSignalTitle.trim();
    if (!title) return;
    try {
      const res = await fetch("/api/signals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary: newSignalSummary.trim(),
          importance: newSignalImportance,
        }),
      });
      if (!res.ok) throw new Error("Failed to create signal.");
      setNewSignalTitle("");
      setNewSignalSummary("");
      toast.success("Signal added.");
      await refreshAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create signal.");
    }
  };

  const handleSignalAction = async (
    signalId: string,
    action: "promote" | "dismiss",
  ) => {
    try {
      const activeObj = objectives.find((o) => o.status === "active");
      const res = await fetch(`/api/signals/${encodeURIComponent(signalId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          objectiveId: activeObj?.objectiveId,
        }),
      });
      if (!res.ok) throw new Error(`Failed to ${action} signal.`);
      toast.success(action === "promote" ? "Signal promoted." : "Signal dismissed.");
      await refreshAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update signal.");
    }
  };

  const tabs: Array<{ id: WorkflowTab; label: string; count: number; icon: typeof Target }> = [
    { id: "objectives", label: "Objectives", count: objectives.length, icon: Target },
    { id: "playbooks", label: "Playbooks", count: playbooks.length, icon: Compass },
    { id: "runs", label: "Runs", count: runs.length, icon: Rocket },
    { id: "signals", label: "Signals", count: signals.length, icon: Radio },
  ];

  return (
    <section className="space-y-4">
      <Card className="border-border/80 bg-card">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Compass className="size-4 text-foreground" />
                <CardTitle>Workflows</CardTitle>
              </div>
              <CardDescription>
                Manage Objectives, launch Playbooks, track Runs, and triage Signals.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <Button
                    key={tab.id}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    onClick={() => setActiveTab(tab.id)}
                  >
                    <Icon className="mr-1.5 size-3.5" />
                    {tab.label}
                    <Badge
                      variant={active ? "secondary" : "outline"}
                      className="ml-1.5 text-[10px]"
                    >
                      {tab.count}
                    </Badge>
                  </Button>
                );
              })}
            </div>
          </div>
        </CardHeader>
      </Card>

      {activeTab === "objectives" ? (
        <Card className="border-border/80 bg-card">
          <CardHeader>
            <CardTitle className="text-base">Objectives</CardTitle>
            <CardDescription>
              High-level goals that anchor playbooks, runs, and signals.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 rounded-lg border border-border/70 bg-background p-3 sm:grid-cols-3">
              <Input
                value={newObjTitle}
                onChange={(e) => setNewObjTitle(e.target.value)}
                placeholder="Objective title..."
              />
              <Input
                value={newObjGoal}
                onChange={(e) => setNewObjGoal(e.target.value)}
                placeholder="Goal type (launch, seo, conversion...)"
              />
              <Button
                type="button"
                disabled={!newObjTitle.trim()}
                onClick={() => {
                  void handleCreateObjective();
                }}
              >
                <Plus className="mr-1.5 size-3.5" />
                Add Objective
              </Button>
              <Textarea
                value={newObjSummary}
                onChange={(e) => setNewObjSummary(e.target.value)}
                placeholder="Summary / success criteria (optional)..."
                className="min-h-14 sm:col-span-3"
              />
            </div>

            {isLoading && objectives.length === 0 ? (
              <p className="text-sm text-muted-foreground">Loading objectives...</p>
            ) : objectives.length === 0 ? (
              <p className="text-sm text-muted-foreground">No objectives yet.</p>
            ) : (
              <div className="space-y-2">
                {objectives.map((obj) => (
                  <div
                    key={obj.objectiveId}
                    className="flex items-start justify-between gap-3 rounded-lg border border-border/70 bg-background px-3 py-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-sm">{obj.title}</p>
                        <Badge variant="secondary" className="text-[10px]">
                          {obj.goalType}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {obj.status}
                        </Badge>
                      </div>
                      {obj.summary ? (
                        <p className="text-xs text-muted-foreground">{obj.summary}</p>
                      ) : null}
                    </div>
                    {obj.status !== "archived" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          void handleArchiveObjective(obj.objectiveId);
                        }}
                      >
                        <Archive className="mr-1 size-3.5" />
                        Archive
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "playbooks" ? (
        <div className="grid gap-3 md:grid-cols-2">
          {playbooks.map((pb) => (
            <Card key={pb.playbookId} className="border-border/80 bg-card">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{pb.title}</CardTitle>
                    <CardDescription className="mt-1">{pb.description}</CardDescription>
                  </div>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {pb.timeToFirstValue}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1">
                  {pb.defaultPhases.map((phase) => (
                    <Badge key={phase.name} variant="secondary" className="text-[10px]">
                      {phase.name}
                    </Badge>
                  ))}
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    void handleStartPlaybook(pb);
                  }}
                >
                  <Play className="mr-1.5 size-3.5" />
                  Start Run
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {activeTab === "runs" ? (
        <Card className="border-border/80 bg-card">
          <CardHeader>
            <CardTitle className="text-base">Runs</CardTitle>
            <CardDescription>
              Active and completed playbook executions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {runs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No runs yet. Start one from the Playbooks tab.
              </p>
            ) : (
              <div className="space-y-2">
                {runs.map((run) => (
                  <div
                    key={run.runId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background px-3 py-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-sm">{run.title}</p>
                        <Badge variant="secondary" className="text-[10px]">
                          {run.status}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          Phase: {run.phase}
                        </Badge>
                      </div>
                      {run.playbookId ? (
                        <p className="text-xs text-muted-foreground">
                          Playbook: {run.playbookId}
                        </p>
                      ) : null}
                    </div>
                    {run.status === "running" || run.status === "draft" ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            void handleRunAction(run.runId, "complete");
                          }}
                        >
                          <CheckCircle2 className="mr-1 size-3.5" />
                          Complete
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            void handleRunAction(run.runId, "cancel");
                          }}
                        >
                          <XCircle className="mr-1 size-3.5" />
                          Cancel
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "signals" ? (
        <Card className="border-border/80 bg-card">
          <CardHeader>
            <CardTitle className="text-base">Signals</CardTitle>
            <CardDescription>
              Capture opportunities, gaps, and risks to promote or dismiss.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 rounded-lg border border-border/70 bg-background p-3 sm:grid-cols-3">
              <Input
                value={newSignalTitle}
                onChange={(e) => setNewSignalTitle(e.target.value)}
                placeholder="Signal title..."
              />
              <Input
                value={newSignalImportance}
                onChange={(e) => setNewSignalImportance(e.target.value)}
                placeholder="Importance (low, medium, high)"
              />
              <Button
                type="button"
                disabled={!newSignalTitle.trim()}
                onClick={() => {
                  void handleCreateSignal();
                }}
              >
                <Plus className="mr-1.5 size-3.5" />
                Add Signal
              </Button>
              <Textarea
                value={newSignalSummary}
                onChange={(e) => setNewSignalSummary(e.target.value)}
                placeholder="Summary / evidence (optional)..."
                className="min-h-14 sm:col-span-3"
              />
            </div>

            {signals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No signals yet.</p>
            ) : (
              <div className="space-y-2">
                {signals.map((sig) => (
                  <div
                    key={sig.signalId}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border/70 bg-background px-3 py-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-sm">{sig.title}</p>
                        <Badge variant="secondary" className="text-[10px]">
                          {sig.importance}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {sig.status}
                        </Badge>
                      </div>
                      {sig.summary ? (
                        <p className="text-xs text-muted-foreground">{sig.summary}</p>
                      ) : null}
                    </div>
                    {sig.status === "new" || sig.status === "seen" ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            void handleSignalAction(sig.signalId, "promote");
                          }}
                        >
                          Promote
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            void handleSignalAction(sig.signalId, "dismiss");
                          }}
                        >
                          Dismiss
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}

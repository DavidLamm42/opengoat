import path from "node:path";
import {
  BUILTIN_PLAYBOOKS,
  NodeFileSystem,
  NodePathPort,
  ObjectiveService,
  PlaybookRegistryService,
  RunService,
  SignalService,
  type CreateObjectiveOptions,
  type CreateRunOptions,
  type CreateSignalOptions,
  type ListObjectivesOptions,
  type ListRunsOptions,
  type ListSignalsOptions,
  type OpenGoatPaths,
  type RunStatus,
  type UpdateObjectiveOptions,
} from "@opengoat/core";

const fileSystem = new NodeFileSystem();
const pathPort = new NodePathPort();
const nowIso = () => new Date().toISOString();

const objectiveService = new ObjectiveService({ fileSystem, pathPort, nowIso });
const playbookRegistry = new PlaybookRegistryService([...BUILTIN_PLAYBOOKS]);
const runService = new RunService({ fileSystem, pathPort, nowIso });
const signalService = new SignalService({ fileSystem, pathPort, nowIso });

function toOpenGoatPaths(homeDir: string): OpenGoatPaths {
  return {
    homeDir,
    workspacesDir: path.join(homeDir, "workspaces"),
    organizationDir: path.join(homeDir, "organization"),
    agentsDir: path.join(homeDir, "agents"),
    skillsDir: path.join(homeDir, "skills"),
    providersDir: path.join(homeDir, "providers"),
    sessionsDir: path.join(homeDir, "sessions"),
    runsDir: path.join(homeDir, "runs"),
    globalConfigJsonPath: path.join(homeDir, "config.json"),
    globalConfigMarkdownPath: path.join(homeDir, "CONFIG.md"),
    agentsIndexJsonPath: path.join(homeDir, "agents.json"),
  };
}

export async function listUiObjectives(
  homeDir: string,
  options: ListObjectivesOptions = { projectId: "default" },
) {
  return objectiveService.list(toOpenGoatPaths(homeDir), options);
}

export async function createUiObjective(
  homeDir: string,
  projectId: string,
  options: CreateObjectiveOptions,
) {
  return objectiveService.create(toOpenGoatPaths(homeDir), projectId, options);
}

export async function updateUiObjective(
  homeDir: string,
  objectiveId: string,
  options: UpdateObjectiveOptions,
) {
  return objectiveService.update(
    toOpenGoatPaths(homeDir),
    objectiveId,
    options,
  );
}

export async function archiveUiObjective(homeDir: string, objectiveId: string) {
  return objectiveService.archive(toOpenGoatPaths(homeDir), objectiveId);
}

export function listUiPlaybooks() {
  return playbookRegistry.listPlaybooks();
}

export function getUiPlaybook(playbookId: string) {
  return playbookRegistry.getPlaybook(playbookId);
}

export async function startUiPlaybook(
  homeDir: string,
  playbookId: string,
  options: { projectId?: string; objectiveId?: string; title?: string },
) {
  const playbook = playbookRegistry.getPlaybook(playbookId);
  const paths = toOpenGoatPaths(homeDir);
  const projectId = options.projectId?.trim() || "default";
  let objectiveId = options.objectiveId?.trim();
  if (!objectiveId) {
    const existing = await objectiveService.list(paths, {
      projectId,
      status: "active",
    });
    if (existing.length > 0 && existing[0]) {
      objectiveId = existing[0].objectiveId;
    } else {
      const created = await objectiveService.create(paths, projectId, {
        title: options.title?.trim() || playbook.title,
        goalType: playbook.goalTypes[0] || "launch",
        summary: playbook.description,
      });
      objectiveId = created.objectiveId;
    }
  }
  return runService.createRun(paths, {
    projectId,
    objectiveId,
    playbookId: playbook.playbookId,
    title: options.title?.trim() || `${playbook.title} Run`,
    startedFrom: "action",
    phase: playbook.defaultPhases[0]?.name || "Research",
  });
}

export async function listUiRuns(homeDir: string, options: ListRunsOptions = {}) {
  return runService.listRuns(toOpenGoatPaths(homeDir), options);
}

export async function createUiRun(homeDir: string, options: CreateRunOptions) {
  return runService.createRun(toOpenGoatPaths(homeDir), options);
}

export async function updateUiRun(
  homeDir: string,
  runId: string,
  body: { action?: string; status?: string; phase?: string; phaseSummary?: string },
) {
  const paths = toOpenGoatPaths(homeDir);
  if (body.action === "complete") {
    return runService.completeRun(paths, runId);
  }
  if (body.action === "cancel") {
    return runService.cancelRun(paths, runId);
  }
  if (body.action === "advance" && body.phase) {
    return runService.advancePhase(paths, runId, {
      phase: body.phase,
      phaseSummary: body.phaseSummary,
    });
  }
  if (body.status) {
    return runService.updateRunStatus(paths, runId, body.status as RunStatus);
  }
  return runService.getRun(paths, runId);
}

export async function listUiSignals(
  homeDir: string,
  options: ListSignalsOptions = { projectId: "default" },
) {
  return signalService.listSignals(toOpenGoatPaths(homeDir), options);
}

export async function createUiSignal(
  homeDir: string,
  options: CreateSignalOptions,
) {
  return signalService.createSignal(toOpenGoatPaths(homeDir), options);
}

export async function updateUiSignal(
  homeDir: string,
  signalId: string,
  body: { action?: string; status?: string; objectiveId?: string },
) {
  const paths = toOpenGoatPaths(homeDir);
  if (body.action === "dismiss") {
    return signalService.dismissSignal(paths, signalId);
  }
  if (body.action === "promote") {
    return signalService.promoteSignal(paths, signalId, body.objectiveId || "default");
  }
  if (body.status) {
    return signalService.updateSignalStatus(paths, signalId, body.status as never);
  }
  return signalService.getSignal(paths, signalId);
}

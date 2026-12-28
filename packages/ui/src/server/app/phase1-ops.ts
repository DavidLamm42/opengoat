import path from "node:path";
import {
  ArtifactService,
  BundledSkillProvisioner,
  MemoryService,
  NodeFileSystem,
  NodePathPort,
  type CreateArtifactOptions,
  type CreateMemoryOptions,
  type ListArtifactsOptions,
  type ListMemoriesOptions,
  type OpenGoatPaths,
  type UpdateArtifactOptions,
  type UpdateMemoryOptions,
} from "@opengoat/core";

const fileSystem = new NodeFileSystem();
const pathPort = new NodePathPort();
const bundledSkillProvisioner = new BundledSkillProvisioner({
  fileSystem,
  pathPort,
});
const memoryService = new MemoryService({
  fileSystem,
  pathPort,
  nowIso: () => new Date().toISOString(),
});
const artifactService = new ArtifactService({
  fileSystem,
  pathPort,
  nowIso: () => new Date().toISOString(),
});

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

export async function provisionBundledSkillsForAgent(
  homeDir: string,
  agentId: string,
) {
  const workspaceDir = path.join(homeDir, "workspaces", agentId);
  return bundledSkillProvisioner.provisionBundledSkills(workspaceDir);
}

export async function listUiMemories(
  homeDir: string,
  options: ListMemoriesOptions,
) {
  return memoryService.listMemories(toOpenGoatPaths(homeDir), options);
}

export async function createUiMemory(
  homeDir: string,
  options: CreateMemoryOptions,
) {
  return memoryService.createMemory(toOpenGoatPaths(homeDir), options);
}

export async function updateUiMemory(
  homeDir: string,
  memoryId: string,
  options: UpdateMemoryOptions,
) {
  return memoryService.updateMemory(
    toOpenGoatPaths(homeDir),
    memoryId,
    options,
  );
}

export async function deleteUiMemory(homeDir: string, memoryId: string) {
  return memoryService.deleteMemory(toOpenGoatPaths(homeDir), memoryId);
}

export async function listUiArtifacts(
  homeDir: string,
  options: ListArtifactsOptions,
) {
  return artifactService.listArtifacts(toOpenGoatPaths(homeDir), options);
}

export async function createUiArtifact(
  homeDir: string,
  options: CreateArtifactOptions,
) {
  return artifactService.createArtifact(toOpenGoatPaths(homeDir), options);
}

export async function updateUiArtifact(
  homeDir: string,
  artifactId: string,
  options: UpdateArtifactOptions,
) {
  return artifactService.updateArtifact(
    toOpenGoatPaths(homeDir),
    artifactId,
    options,
  );
}

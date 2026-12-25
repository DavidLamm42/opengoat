import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const SAFE_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;

const PROVIDER_SKILL_DIRS: Record<string, string> = {
  openclaw: "skills",
  "claude-code": ".claude/skills",
  codex: ".agents/skills",
  cursor: ".cursor/skills",
  "copilot-cli": ".copilot/skills",
  opencode: ".opencode/skills",
  "gemini-cli": ".gemini/skills",
};

const ALL_WORKSPACE_SKILL_DIRS = [
  "skills",
  ".claude/skills",
  ".agents/skills",
  ".cursor/skills",
  ".copilot/skills",
  ".opencode/skills",
  ".gemini/skills",
];

export interface SkillContentResult {
  skillId: string;
  scope: "agent" | "global";
  agentId?: string;
  path: string;
  content: string;
  writable: boolean;
}

function assertSafeId(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed || !SAFE_ID_PATTERN.test(trimmed) || trimmed === "." || trimmed === "..") {
    throw new Error(`Invalid ${label}: "${value}"`);
  }
  return trimmed;
}

function resolvePreferredWorkspaceSkillDir(homeDir: string, agentId: string): string {
  try {
    const configPath = path.resolve(homeDir, "agents", agentId, "config.json");
    if (existsSync(configPath)) {
      const parsed = JSON.parse(readFileSync(configPath, "utf8")) as {
        runtime?: { provider?: { id?: string } };
      };
      const providerId = parsed.runtime?.provider?.id?.trim().toLowerCase() ?? "";
      if (providerId && PROVIDER_SKILL_DIRS[providerId]) {
        return PROVIDER_SKILL_DIRS[providerId]!;
      }
    }
  } catch {
    // Fallback to openclaw skills directory
  }
  return "skills";
}

function resolveSkillFileCandidates(
  homeDir: string,
  skillId: string,
  agentId?: string,
): Array<{ scope: "agent" | "global"; agentId?: string; filePath: string }> {
  const candidates: Array<{ scope: "agent" | "global"; agentId?: string; filePath: string }> = [];
  if (agentId) {
    const safeAgent = assertSafeId(agentId, "agentId");
    const preferredDir = resolvePreferredWorkspaceSkillDir(homeDir, safeAgent);
    const orderedDirs = [
      preferredDir,
      ...ALL_WORKSPACE_SKILL_DIRS.filter((dir) => dir !== preferredDir),
    ];
    for (const relDir of orderedDirs) {
      candidates.push({
        scope: "agent",
        agentId: safeAgent,
        filePath: path.resolve(
          homeDir,
          "workspaces",
          safeAgent,
          ...relDir.split("/"),
          skillId,
          "SKILL.md",
        ),
      });
    }
  }
  candidates.push({
    scope: "global",
    filePath: path.resolve(homeDir, "skills", skillId, "SKILL.md"),
  });
  candidates.push({
    scope: "global",
    filePath: path.resolve(os.homedir(), ".openclaw", "skills", skillId, "SKILL.md"),
  });
  return candidates;
}

export async function readSkillContent(
  homeDir: string,
  skillId: string,
  agentId?: string,
): Promise<SkillContentResult> {
  const safeSkillId = assertSafeId(skillId, "skillId");
  const candidates = resolveSkillFileCandidates(homeDir, safeSkillId, agentId);
  for (const candidate of candidates) {
    if (existsSync(candidate.filePath)) {
      const content = await readFile(candidate.filePath, "utf8");
      return {
        skillId: safeSkillId,
        scope: candidate.scope,
        agentId: candidate.agentId,
        path: candidate.filePath,
        content,
        writable: true,
      };
    }
  }
  const fallback = candidates[0]!;
  return {
    skillId: safeSkillId,
    scope: fallback.scope,
    agentId: fallback.agentId,
    path: fallback.filePath,
    content: `---\nname: ${safeSkillId}\ndescription: \n---\n\n# ${safeSkillId}\n\n`,
    writable: true,
  };
}

export async function writeSkillContent(
  homeDir: string,
  skillId: string,
  content: string,
  agentId?: string,
): Promise<SkillContentResult> {
  const safeSkillId = assertSafeId(skillId, "skillId");
  const candidates = resolveSkillFileCandidates(homeDir, safeSkillId, agentId);
  const existing = candidates.find((c) => existsSync(c.filePath));
  const target = existing ?? candidates[0]!;
  await mkdir(path.dirname(target.filePath), { recursive: true });
  await writeFile(target.filePath, content, "utf8");
  return {
    skillId: safeSkillId,
    scope: target.scope,
    agentId: target.agentId,
    path: target.filePath,
    content,
    writable: true,
  };
}

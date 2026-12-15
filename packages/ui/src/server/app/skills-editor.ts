import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const SAFE_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;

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

function resolveSkillFileCandidates(
  homeDir: string,
  skillId: string,
  agentId?: string,
): Array<{ scope: "agent" | "global"; agentId?: string; filePath: string }> {
  const candidates: Array<{ scope: "agent" | "global"; agentId?: string; filePath: string }> = [];
  if (agentId) {
    const safeAgent = assertSafeId(agentId, "agentId");
    candidates.push({
      scope: "agent",
      agentId: safeAgent,
      filePath: path.resolve(homeDir, "workspaces", safeAgent, "skills", skillId, "SKILL.md"),
    });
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

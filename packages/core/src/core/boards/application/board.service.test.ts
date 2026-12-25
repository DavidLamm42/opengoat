import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AgentManifestService } from "../../agents/application/agent-manifest.service.js";
import type { OpenGoatPaths } from "../../domain/opengoat-paths.js";
import { NodeFileSystem } from "../../../platform/node/node-file-system.js";
import { NodePathPort } from "../../../platform/node/node-path.port.js";
import { BoardService } from "./board.service.js";

describe("BoardService.assignTask", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        await rm(dir, { recursive: true, force: true });
      }
    }
  });

  it("allows managers to reassign tasks among reportees and records a worklog entry", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "opengoat-board-assign-"));
    tempDirs.push(root);
    const paths = createPaths(root);

    await seedAgentConfig(paths, "ceo", { type: "manager", reportsTo: null });
    await seedAgentConfig(paths, "ops-prep", { type: "individual", reportsTo: "ceo" });
    await seedAgentConfig(paths, "web-booking", { type: "individual", reportsTo: "ceo" });

    const fileSystem = new NodeFileSystem();
    const pathPort = new NodePathPort();
    const boardService = new BoardService({
      fileSystem,
      pathPort,
      nowIso: () => "2026-12-25T09:00:00.000Z",
      agentManifestService: new AgentManifestService({ fileSystem, pathPort }),
    });

    const created = await boardService.createTask(paths, "ceo", {
      title: "Verify hide waste yield",
      description: "Check 25% waste factor across all 3 tiers",
      assignedTo: "ops-prep",
    });

    const reassigned = await boardService.assignTask(
      paths,
      "ceo",
      created.taskId,
      "web-booking",
    );

    expect(reassigned.assignedTo).toBe("web-booking");
    expect(reassigned.worklog).toHaveLength(1);
    expect(reassigned.worklog[0]?.content).toContain(
      "Reassigned task from @ops-prep to @web-booking.",
    );

    await expect(
      boardService.assignTask(paths, "web-booking", created.taskId, "ops-prep"),
    ).rejects.toThrow(/reportees/);
  });
});

async function seedAgentConfig(
  paths: OpenGoatPaths,
  agentId: string,
  options: { type: "manager" | "individual"; reportsTo: string | null },
): Promise<void> {
  const configDir = path.join(paths.agentsDir, agentId);
  const workspaceDir = path.join(paths.workspacesDir, agentId);
  await mkdir(configDir, { recursive: true });
  await mkdir(workspaceDir, { recursive: true });
  await writeFile(
    path.join(configDir, "config.json"),
    JSON.stringify(
      {
        id: agentId,
        displayName: agentId.toUpperCase(),
        organization: {
          type: options.type,
          reportsTo: options.reportsTo,
          discoverable: true,
          tags: [],
          priority: 50,
        },
        runtime: {
          provider: { id: "openclaw" },
        },
      },
      null,
      2,
    ),
    "utf8",
  );
  await writeFile(
    path.join(workspaceDir, "ROLE.md"),
    `# ROLE: ${agentId}\n`,
    "utf8",
  );
}

function createPaths(root: string): OpenGoatPaths {
  return {
    homeDir: root,
    workspacesDir: path.join(root, "workspaces"),
    organizationDir: path.join(root, "organization"),
    agentsDir: path.join(root, "agents"),
    skillsDir: path.join(root, "skills"),
    providersDir: path.join(root, "providers"),
    sessionsDir: path.join(root, "sessions"),
    runsDir: path.join(root, "runs"),
    globalConfigJsonPath: path.join(root, "config.json"),
    globalConfigMarkdownPath: path.join(root, "CONFIG.md"),
    agentsIndexJsonPath: path.join(root, "agents.json"),
  };
}

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fetchOpenClawGatewayLogTail } from "./runtime-logs.js";
import { listUiTasks, resolveOrganizationAgents } from "./session.js";
import type {
  AgentBudgetCap,
  OpenClawUiService,
  UiServerSettings,
} from "./types.js";

const execFileAsync = promisify(execFile);

export interface ActivityFeedItem {
  id: string;
  timestamp: string;
  kind: "gateway" | "task" | "worklog" | "artifact" | "blocker";
  agentId: string;
  title: string;
  detail: string;
  status?: string;
  taskId?: string;
}

export interface AgentBudgetBreakdown {
  agentId: string;
  displayName: string;
  role?: string;
  sessionsCount: number;
  totalChars: number;
  estimatedShareUsd: number;
  todayEstimatedShareUsd: number;
  dailyLimitUsd: number | null;
  monthlyLimitUsd: number | null;
  overDailyCap: boolean;
  overMonthlyCap: boolean;
}

export interface OpenClawCronJobSummary {
  id: string;
  name: string;
  schedule: string;
  enabled: boolean;
  agentId?: string;
  lastRunAt?: string | null;
  nextRunAt?: string | null;
  lastStatus?: string | null;
}

export async function getLiveActivityFeed(
  service: OpenClawUiService,
  limit = 40,
): Promise<ActivityFeedItem[]> {
  const items: ActivityFeedItem[] = [];

  try {
    const tail = await fetchOpenClawGatewayLogTail(service, {
      limit: 120,
      maxBytes: 64_000,
    });
    for (const rawLine of tail.lines) {
      let msg = rawLine;
      let ts = new Date().toISOString();
      let agent = "gateway";
      try {
        const parsed = JSON.parse(rawLine) as {
          time?: string;
          msg?: string;
          message?: string;
          agentId?: string;
          runId?: string;
        };
        msg = parsed.msg ?? parsed.message ?? rawLine;
        if (parsed.time) ts = parsed.time;
        if (parsed.agentId) agent = parsed.agentId;
      } catch {
        // Plain text log line
      }
      if (!msg.trim()) continue;
      items.push({
        id: `gw-${items.length}`,
        timestamp: ts,
        kind: "gateway",
        agentId: agent,
        title: msg.slice(0, 140),
        detail: msg.length > 140 ? msg.slice(140, 320) : "gateway event",
      });
    }
  } catch {
    // Gateway logs optional when gateway is offline
  }

  try {
    const tasks = await listUiTasks(service, { limit: 30 });
    for (const task of tasks) {
      items.push({
        id: `task-${task.taskId}`,
        timestamp: task.updatedAt ?? task.createdAt,
        kind: "task",
        agentId: task.assignedTo || "unassigned",
        title: task.title,
        detail: `Task ${task.taskId} · ${task.status}${task.statusReason ? ` (${task.statusReason})` : ""}`,
        status: task.status,
        taskId: task.taskId,
      });
      const worklogs = Array.isArray(task.worklog) ? task.worklog.slice(-2) : [];
      for (let i = 0; i < worklogs.length; i += 1) {
        const entry = worklogs[i];
        if (!entry) continue;
        items.push({
          id: `wl-${task.taskId}-${i}`,
          timestamp: entry.createdAt,
          kind: "worklog",
          agentId: entry.createdBy || task.assignedTo || "agent",
          title: `${task.title} — worklog`,
          detail: entry.content,
          status: task.status,
          taskId: task.taskId,
        });
      }
      const artifacts = Array.isArray(task.artifacts) ? task.artifacts.slice(-2) : [];
      for (let i = 0; i < artifacts.length; i += 1) {
        const entry = artifacts[i];
        if (!entry) continue;
        items.push({
          id: `art-${task.taskId}-${i}`,
          timestamp: entry.createdAt,
          kind: "artifact",
          agentId: entry.createdBy || task.assignedTo || "agent",
          title: `${task.title} — deliverable`,
          detail: entry.content,
          status: task.status,
          taskId: task.taskId,
        });
      }
      const blockers = Array.isArray(task.blockers) ? task.blockers.slice(-1) : [];
      for (let i = 0; i < blockers.length; i += 1) {
        const blockerText = blockers[i];
        if (!blockerText) continue;
        items.push({
          id: `blk-${task.taskId}-${i}`,
          timestamp: task.updatedAt ?? task.createdAt,
          kind: "blocker",
          agentId: task.assignedTo || "agent",
          title: `${task.title} — blocker`,
          detail: blockerText,
          status: task.status,
          taskId: task.taskId,
        });
      }
    }
  } catch {
    // Non-fatal
  }

  return items
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, Math.max(1, Math.min(100, limit)));
}

export async function getBudgetSummary(
  service: OpenClawUiService,
  settings: UiServerSettings,
): Promise<{
  totalCostUsd: number;
  todayCostUsd: number;
  totalTokens: number;
  agents: AgentBudgetBreakdown[];
}> {
  let totalCostUsd = 0;
  let todayCostUsd = 0;
  let totalTokens = 0;

  try {
    const { stdout } = await execFileAsync(
      "openclaw",
      ["gateway", "usage-cost", "--json"],
      { timeout: 8000 },
    );
    const parsed = JSON.parse(stdout) as {
      daily?: Array<{ totalTokens?: number; totalCost?: number }>;
    };
    const daily = Array.isArray(parsed.daily) ? parsed.daily : [];
    for (const day of daily) {
      totalCostUsd += Number(day.totalCost ?? 0);
      totalTokens += Number(day.totalTokens ?? 0);
    }
    const latest = daily[daily.length - 1];
    todayCostUsd = Number(latest?.totalCost ?? 0);
  } catch {
    // Fall back to zero if gateway usage-cost unavailable
  }

  const orgAgents = await resolveOrganizationAgents(service);
  const perAgentRaw = await Promise.all(
    orgAgents.map(async (agent) => {
      try {
        const sessions = await service.listSessions(agent.id);
        const totalChars = sessions.reduce(
          (sum, session) => sum + (Number(session.totalChars) || 0),
          0,
        );
        return { agent, sessionsCount: sessions.length, totalChars };
      } catch {
        return { agent, sessionsCount: 0, totalChars: 0 };
      }
    }),
  );

  const grandTotalChars = perAgentRaw.reduce((sum, row) => sum + row.totalChars, 0);
  const budgets: Record<string, AgentBudgetCap> = settings.agentBudgets ?? {};

  const agents: AgentBudgetBreakdown[] = perAgentRaw.map((row) => {
    const ratio = grandTotalChars > 0 ? row.totalChars / grandTotalChars : 0;
    const share = ratio * totalCostUsd;
    const todayShare = ratio * todayCostUsd;
    const estimatedShareUsd = Math.round(share * 10000) / 10000;
    const todayEstimatedShareUsd = Math.round(todayShare * 10000) / 10000;
    const cap = budgets[row.agent.id] ?? {};
    const dailyLimitUsd =
      typeof cap.dailyLimitUsd === "number" ? cap.dailyLimitUsd : null;
    const monthlyLimitUsd =
      typeof cap.monthlyLimitUsd === "number" ? cap.monthlyLimitUsd : null;
    return {
      agentId: row.agent.id,
      displayName: row.agent.displayName,
      role: row.agent.role,
      sessionsCount: row.sessionsCount,
      totalChars: row.totalChars,
      estimatedShareUsd,
      todayEstimatedShareUsd,
      dailyLimitUsd,
      monthlyLimitUsd,
      overDailyCap:
        dailyLimitUsd !== null && todayEstimatedShareUsd > dailyLimitUsd,
      overMonthlyCap:
        monthlyLimitUsd !== null && estimatedShareUsd > monthlyLimitUsd,
    };
  });

  return {
    totalCostUsd: Math.round(totalCostUsd * 10000) / 10000,
    todayCostUsd: Math.round(todayCostUsd * 10000) / 10000,
    totalTokens,
    agents,
  };
}

export async function listOpenClawCronJobs(): Promise<OpenClawCronJobSummary[]> {
  try {
    const { stdout } = await execFileAsync(
      "openclaw",
      ["cron", "list", "--json"],
      { timeout: 8000 },
    );
    const parsed = JSON.parse(stdout) as
      | OpenClawCronJobSummary[]
      | { jobs?: OpenClawCronJobSummary[] };
    const jobs = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.jobs)
        ? parsed.jobs
        : [];
    return jobs.map((job) => ({
      id: String(job.id ?? ""),
      name: String(job.name ?? job.id ?? "Cron Job"),
      schedule: String(job.schedule ?? ""),
      enabled: job.enabled !== false,
      agentId: job.agentId,
      lastRunAt: job.lastRunAt ?? null,
      nextRunAt: job.nextRunAt ?? null,
      lastStatus: job.lastStatus ?? null,
    }));
  } catch {
    return [];
  }
}

export async function runOpenClawCronJob(jobId: string): Promise<{
  ok: boolean;
  output: string;
}> {
  if (!/^[a-zA-Z0-9._-]+$/.test(jobId)) {
    throw new Error(`Invalid cron job id: "${jobId}"`);
  }
  const { stdout, stderr } = await execFileAsync(
    "openclaw",
    ["cron", "run", jobId],
    { timeout: 20_000 },
  );
  return {
    ok: true,
    output: [stdout, stderr].filter(Boolean).join("\n").trim(),
  };
}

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
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import { toast } from "sonner";

interface AgentBudgetBreakdown {
  agentId: string;
  displayName: string;
  role?: string;
  sessionsCount: number;
  totalChars: number;
  estimatedShareUsd: number;
  todayEstimatedShareUsd?: number;
  dailyLimitUsd: number | null;
  monthlyLimitUsd: number | null;
  overDailyCap?: boolean;
  overMonthlyCap: boolean;
}

interface BudgetSummaryResponse {
  totalCostUsd: number;
  todayCostUsd: number;
  totalTokens: number;
  agents: AgentBudgetBreakdown[];
}

interface AgentsPageAgent {
  id: string;
  displayName: string;
  role?: string;
}

interface AgentsPageProps {
  agents: AgentsPageAgent[];
  isMutating: boolean;
  onSelectAgent: (agentId: string) => void;
  onDeleteAgent: (agentId: string) => void;
  renderAgentAvatar: (agent: AgentsPageAgent) => ReactElement;
}

export function AgentsPage({
  agents,
  isMutating,
  onSelectAgent,
  onDeleteAgent,
  renderAgentAvatar,
}: AgentsPageProps): ReactElement {
  const [budgetSummary, setBudgetSummary] = useState<BudgetSummaryResponse | null>(null);
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [dailyCapInput, setDailyCapInput] = useState<string>("");
  const [monthlyCapInput, setMonthlyCapInput] = useState<string>("");
  const [isSavingCap, setIsSavingCap] = useState(false);

  const loadBudgetSummary = useCallback(async () => {
    try {
      const res = await fetch("/api/budget/summary");
      if (res.ok) {
        const data = (await res.json()) as BudgetSummaryResponse;
        setBudgetSummary(data);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    void loadBudgetSummary();
  }, [loadBudgetSummary]);

  const handleSaveCap = async (agentId: string) => {
    setIsSavingCap(true);
    try {
      const parsedDaily =
        dailyCapInput.trim() === "" ? null : Number.parseFloat(dailyCapInput);
      const parsedMonthly =
        monthlyCapInput.trim() === "" ? null : Number.parseFloat(monthlyCapInput);
      const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}/budget`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dailyLimitUsd:
            parsedDaily !== null && Number.isFinite(parsedDaily) ? parsedDaily : null,
          monthlyLimitUsd:
            parsedMonthly !== null && Number.isFinite(parsedMonthly)
              ? parsedMonthly
              : null,
        }),
      });
      if (!res.ok) {
        throw new Error("Failed to save budget cap.");
      }
      toast.success(`Updated budget caps for @${agentId}.`);
      setEditingAgentId(null);
      await loadBudgetSummary();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save cap.");
    } finally {
      setIsSavingCap(false);
    }
  };

  return (
    <section className="space-y-4">
      {budgetSummary ? (
        <Card className="border-border/80 bg-card/40">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Spend & Per-Agent Budget Caps</CardTitle>
                <CardDescription>
                  {`30-day gateway spend: $${budgetSummary.totalCostUsd.toFixed(4)} · Today: $${budgetSummary.todayCostUsd.toFixed(4)} · Tokens: ${budgetSummary.totalTokens.toLocaleString()}`}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {budgetSummary.agents.map((row) => {
              const pct =
                row.monthlyLimitUsd && row.monthlyLimitUsd > 0
                  ? Math.min(100, Math.round((row.estimatedShareUsd / row.monthlyLimitUsd) * 100))
                  : null;
              return (
                <div
                  key={row.agentId}
                  className="rounded-lg border border-border/70 bg-background/40 px-3 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{row.displayName}</span>
                      <span className="text-xs text-muted-foreground">
                        {`${row.sessionsCount} sessions · 30d ~$${row.estimatedShareUsd.toFixed(4)} · today ~$${(row.todayEstimatedShareUsd ?? 0).toFixed(4)}`}
                      </span>
                      {row.overDailyCap ? (
                        <Badge variant="destructive" className="text-[10px]">
                          Over Daily Cap
                        </Badge>
                      ) : null}
                      {row.overMonthlyCap ? (
                        <Badge variant="destructive" className="text-[10px]">
                          Over Monthly Cap
                        </Badge>
                      ) : null}
                    </div>
                    {editingAgentId === row.agentId ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Input
                          type="number"
                          min="0"
                          step="0.25"
                          placeholder="USD/day"
                          value={dailyCapInput}
                          onChange={(e) => setDailyCapInput(e.target.value)}
                          className="h-7 w-24 text-xs"
                        />
                        <Input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="USD/mo"
                          value={monthlyCapInput}
                          onChange={(e) => setMonthlyCapInput(e.target.value)}
                          className="h-7 w-24 text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          disabled={isSavingCap}
                          onClick={() => void handleSaveCap(row.agentId)}
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() => setEditingAgentId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          setEditingAgentId(row.agentId);
                          setDailyCapInput(
                            row.dailyLimitUsd !== null ? String(row.dailyLimitUsd) : "",
                          );
                          setMonthlyCapInput(
                            row.monthlyLimitUsd !== null ? String(row.monthlyLimitUsd) : "",
                          );
                        }}
                      >
                        {row.dailyLimitUsd !== null || row.monthlyLimitUsd !== null
                          ? [
                              row.dailyLimitUsd !== null
                                ? `$${row.dailyLimitUsd.toFixed(2)}/d`
                                : null,
                              row.monthlyLimitUsd !== null
                                ? `$${row.monthlyLimitUsd.toFixed(2)}/mo`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : "Set Caps"}
                      </Button>
                    )}
                  </div>
                  {pct !== null ? (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full transition-all",
                          row.overMonthlyCap ? "bg-destructive" : "bg-primary",
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <p className="text-sm text-muted-foreground">Current organization members.</p>
      {agents.length === 0 ? (
        <p className="text-sm text-muted-foreground">No agents found.</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border/80">
          {agents.map((agent, index) => (
            <div
              key={agent.id}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-3 bg-background/30 px-4 py-3 transition-colors hover:bg-accent/30",
                index !== agents.length - 1 && "border-b border-border/70",
              )}
              role="button"
              tabIndex={0}
              onClick={() => {
                onSelectAgent(agent.id);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectAgent(agent.id);
                }
              }}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {renderAgentAvatar(agent)}
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-3">
                    <p className="min-w-0 flex-1 truncate font-medium">
                      {agent.displayName}
                    </p>
                    {agent.role ? (
                      <p className="max-w-[46%] truncate text-right text-xs text-muted-foreground">
                        {agent.role}
                      </p>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{agent.id}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={agent.id === "ceo" || isMutating}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onDeleteAgent(agent.id);
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

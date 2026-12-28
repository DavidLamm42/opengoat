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
import { Brain, FileText, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import { toast } from "sonner";

interface MemoryItem {
  memoryId: string;
  scope: string;
  category: string;
  content: string;
  source: string;
  createdAt: string;
}

interface ArtifactItem {
  artifactId: string;
  title: string;
  type: string;
  status: string;
  format: string;
  summary?: string | null;
  content?: string | null;
  createdAt: string;
}

export function MemoryArtifactsPanel(): ReactElement {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [artifacts, setArtifacts] = useState<ArtifactItem[]>([]);
  const [newMemory, setNewMemory] = useState("");
  const [newArtifactTitle, setNewArtifactTitle] = useState("");
  const [newArtifactContent, setNewArtifactContent] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [memRes, artRes] = await Promise.all([
        fetch("/api/memories"),
        fetch("/api/artifacts"),
      ]);
      if (memRes.ok) {
        const memData = (await memRes.json()) as { memories?: MemoryItem[] };
        setMemories(Array.isArray(memData.memories) ? memData.memories : []);
      }
      if (artRes.ok) {
        const artData = (await artRes.json()) as { items?: ArtifactItem[] };
        setArtifacts(Array.isArray(artData.items) ? artData.items : []);
      }
    } catch {
      // Keep UI calm if empty or temporarily unavailable
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleAddMemory = async () => {
    const content = newMemory.trim();
    if (!content) return;
    try {
      const res = await fetch("/api/memories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, scope: "project", category: "product_facts" }),
      });
      if (!res.ok) throw new Error("Failed to save memory.");
      setNewMemory("");
      toast.success("Memory saved.");
      await refreshAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save memory.");
    }
  };

  const handleDeleteMemory = async (memoryId: string) => {
    try {
      const res = await fetch(`/api/memories/${encodeURIComponent(memoryId)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete memory.");
      setMemories((prev) => prev.filter((item) => item.memoryId !== memoryId));
      toast.success("Memory deleted.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete memory.");
    }
  };

  const handleAddArtifact = async () => {
    const title = newArtifactTitle.trim();
    if (!title) return;
    try {
      const res = await fetch("/api/artifacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          content: newArtifactContent,
          type: "report",
          format: "markdown",
        }),
      });
      if (!res.ok) throw new Error("Failed to save artifact.");
      setNewArtifactTitle("");
      setNewArtifactContent("");
      toast.success("Artifact created.");
      await refreshAll();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save artifact.");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="border-border/80 bg-card">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Brain className="size-4 text-foreground" />
              <CardTitle className="text-base">Memories</CardTitle>
            </div>
            <Badge variant="outline">{memories.length}</Badge>
          </div>
          <CardDescription>
            Durable facts and decisions stored in OpenGoat&apos;s memory database.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              value={newMemory}
              onChange={(event) => setNewMemory(event.target.value)}
              placeholder="Add a durable fact or decision..."
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  void handleAddMemory();
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              disabled={!newMemory.trim()}
              onClick={() => {
                void handleAddMemory();
              }}
            >
              <Plus className="mr-1 size-3.5" />
              Add
            </Button>
          </div>
          {isLoading && memories.length === 0 ? (
            <p className="text-xs text-muted-foreground">Loading memories...</p>
          ) : memories.length === 0 ? (
            <p className="text-xs text-muted-foreground">No memories recorded yet.</p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {memories.map((item) => (
                <div
                  key={item.memoryId}
                  className="flex items-start justify-between gap-2 rounded-md border border-border/70 bg-background px-3 py-2 text-xs"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="whitespace-pre-wrap text-foreground">{item.content}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Badge variant="secondary" className="text-[10px]">
                        {item.category}
                      </Badge>
                      <span>{item.scope}</span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Delete memory"
                    onClick={() => {
                      void handleDeleteMemory(item.memoryId);
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/80 bg-card">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-foreground" />
              <CardTitle className="text-base">Artifacts</CardTitle>
            </div>
            <Badge variant="outline">{artifacts.length}</Badge>
          </div>
          <CardDescription>
            Structured deliverables tracked in OpenGoat&apos;s artifact database.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            <Input
              value={newArtifactTitle}
              onChange={(event) => setNewArtifactTitle(event.target.value)}
              placeholder="Artifact title..."
            />
            <Textarea
              value={newArtifactContent}
              onChange={(event) => setNewArtifactContent(event.target.value)}
              placeholder="Markdown content (optional)..."
              className="min-h-16 text-xs"
            />
            <Button
              type="button"
              size="sm"
              disabled={!newArtifactTitle.trim()}
              onClick={() => {
                void handleAddArtifact();
              }}
            >
              <Plus className="mr-1 size-3.5" />
              Save Artifact
            </Button>
          </div>
          {isLoading && artifacts.length === 0 ? (
            <p className="text-xs text-muted-foreground">Loading artifacts...</p>
          ) : artifacts.length === 0 ? (
            <p className="text-xs text-muted-foreground">No artifacts saved yet.</p>
          ) : (
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {artifacts.map((item) => (
                <div
                  key={item.artifactId}
                  className="rounded-md border border-border/70 bg-background px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-medium text-foreground">{item.title}</p>
                    <Badge variant="secondary" className="text-[10px]">
                      {item.status}
                    </Badge>
                  </div>
                  {(item.summary || item.content) && (
                    <p className="mt-1 line-clamp-2 text-muted-foreground">
                      {item.summary || item.content}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

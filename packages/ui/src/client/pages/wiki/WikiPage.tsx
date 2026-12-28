import { MessageResponse } from "@/components/ai-elements/message";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { FilePlus2, Save, Search } from "lucide-react";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { MemoryArtifactsPanel } from "./MemoryArtifactsPanel";
import type { WikiPageController } from "./useWikiPageController";
import { normalizeWikiPath } from "./utils";

interface OrgDocItem {
  name: string;
  exists: boolean;
  content: string;
}

interface WikiPageProps {
  controller: WikiPageController;
}

export function WikiPage({ controller }: WikiPageProps): ReactElement {
  const [orgDocs, setOrgDocs] = useState<OrgDocItem[]>([]);
  const [activeOrgDoc, setActiveOrgDoc] = useState<string | null>(null);
  const [orgDocDraft, setOrgDocDraft] = useState<string>("");
  const [isSavingOrgDoc, setSavingOrgDoc] = useState<boolean>(false);
  const [isCreatingNewPage, setCreatingNewPage] = useState<boolean>(false);
  const [newPagePath, setNewPagePath] = useState<string>("");
  const [wikiSearch, setWikiSearch] = useState<string>("");

  const filteredWikiPages = useMemo(() => {
    const q = wikiSearch.trim().toLowerCase();
    if (!q) return controller.pages;
    return controller.pages.filter(
      (page) =>
        page.title.toLowerCase().includes(q) ||
        page.path.toLowerCase().includes(q),
    );
  }, [controller.pages, wikiSearch]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/organization/docs")
      .then((res) => res.json())
      .then((data: { docs?: OrgDocItem[] }) => {
        if (!cancelled && data.docs) {
          setOrgDocs(data.docs);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const currentOrgDoc = orgDocs.find((d) => d.name === activeOrgDoc) ?? null;
  const orgDocDirty = currentOrgDoc ? orgDocDraft !== currentOrgDoc.content : false;

  const handleSaveOrgDoc = async () => {
    if (!currentOrgDoc) return;
    setSavingOrgDoc(true);
    try {
      const res = await fetch(
        `/api/organization/docs/${encodeURIComponent(currentOrgDoc.name)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: orgDocDraft }),
        },
      );
      const data = (await res.json()) as { content?: string; message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to save doc.");
      const saved = data.content ?? orgDocDraft;
      setOrgDocs((curr) =>
        curr.map((d) =>
          d.name === currentOrgDoc.name ? { ...d, exists: true, content: saved } : d,
        ),
      );
      setOrgDocDraft(saved);
      toast.success(data.message ?? `Saved ${currentOrgDoc.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to save doc.");
    } finally {
      setSavingOrgDoc(false);
    }
  };

  return (
    <section className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="space-y-4 rounded-xl border border-border/70 bg-card/40 p-3">
        <div>
          <p className="px-1 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Organization Docs
          </p>
          <div className="space-y-1">
            {orgDocs.map((doc) => (
              <button
                key={doc.name}
                type="button"
                onClick={() => {
                  setActiveOrgDoc(doc.name);
                  setOrgDocDraft(doc.content);
                }}
                className={cn(
                  "block w-full truncate rounded-md px-2 py-1.5 text-left font-mono text-xs transition-colors",
                  activeOrgDoc === doc.name
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                )}
              >
                {doc.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1 px-1">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Wiki Pages
            </p>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 gap-1 px-1.5 text-xs"
              onClick={() => {
                setActiveOrgDoc(null);
                setCreatingNewPage((prev) => !prev);
              }}
            >
              <FilePlus2 className="size-3.5" />
              New
            </Button>
          </div>

          {isCreatingNewPage ? (
            <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/60 p-2">
              <Input
                value={newPagePath}
                onChange={(e) => setNewPagePath(e.target.value)}
                placeholder="notes/hide-suppliers"
                className="h-8 font-mono text-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void controller.createPage(newPagePath).then((ok) => {
                      if (ok) {
                        setNewPagePath("");
                        setCreatingNewPage(false);
                      }
                    });
                  }
                }}
              />
              <div className="flex items-center justify-end gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    setCreatingNewPage(false);
                    setNewPagePath("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  disabled={controller.isSaving || !newPagePath.trim()}
                  onClick={() => {
                    void controller.createPage(newPagePath).then((ok) => {
                      if (ok) {
                        setNewPagePath("");
                        setCreatingNewPage(false);
                      }
                    });
                  }}
                >
                  Create
                </Button>
              </div>
            </div>
          ) : null}

          {controller.pages.length > 3 ? (
            <div className="relative">
              <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted-foreground" />
              <Input
                value={wikiSearch}
                onChange={(e) => setWikiSearch(e.target.value)}
                placeholder="Filter pages..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          ) : null}

          {filteredWikiPages.length === 0 ? (
            <p className="px-1 text-sm text-muted-foreground">
              {controller.pages.length === 0
                ? "No wiki pages found."
                : "No matching wiki pages."}
            </p>
          ) : (
            <div className="space-y-1">
              {filteredWikiPages.map((page) => {
                const pagePath = normalizeWikiPath(page.path);
                const isActive = !activeOrgDoc && pagePath === controller.activePath;

                return (
                  <button
                    key={page.path || "wiki-root"}
                    type="button"
                    title={page.href}
                    onClick={() => {
                      setActiveOrgDoc(null);
                      controller.selectPage(pagePath);
                    }}
                    className={cn(
                      "block w-full truncate rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                      isActive
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                    )}
                  >
                    {page.title}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      <div className="space-y-3">
        {currentOrgDoc ? (
          <div className="space-y-3 rounded-xl border border-border/70 bg-card/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-sm font-medium">
                organization/{currentOrgDoc.name}
              </p>
              <Button
                type="button"
                size="sm"
                disabled={isSavingOrgDoc || !orgDocDirty}
                onClick={() => {
                  void handleSaveOrgDoc();
                }}
              >
                <Save className="size-4" />
                {isSavingOrgDoc ? "Saving..." : `Save ${currentOrgDoc.name}`}
              </Button>
            </div>
            <Textarea
              value={orgDocDraft}
              disabled={isSavingOrgDoc}
              rows={20}
              className="font-mono text-xs leading-relaxed"
              onChange={(event) => setOrgDocDraft(event.target.value)}
            />
          </div>
        ) : (
          <>
        {controller.error ? (
          <Card className="border-danger/40 bg-danger/5">
            <CardContent className="pt-5">
              <p className="text-sm text-danger">{controller.error}</p>
            </CardContent>
          </Card>
        ) : null}

        <div className="overflow-hidden rounded-xl border border-border/70 bg-card/30">
          {controller.isLoading ? (
            <div className="px-4 py-8 text-sm text-muted-foreground">
              Loading wiki page...
            </div>
          ) : !controller.page ? (
            <div className="px-4 py-8 text-sm text-muted-foreground">
              Select a wiki page to continue.
            </div>
          ) : controller.isEditing ? (
            <div className="p-4">
              <textarea
                className="min-h-[60vh] w-full rounded-md border border-border bg-background px-3 py-2 text-sm leading-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                value={controller.draft}
                onChange={(event) => controller.setDraft(event.target.value)}
                placeholder="Write markdown..."
              />
            </div>
          ) : (
            <div className="p-4">
              <MessageResponse className="space-y-4 leading-7">
                {controller.page.content || "_This page is empty._"}
              </MessageResponse>
            </div>
          )}
        </div>

        {controller.page ? (
          <p className="text-xs text-muted-foreground">
            Source: {controller.page.sourcePath}
          </p>
        ) : controller.wikiRootPath ? (
          <p className="text-xs text-muted-foreground">
            Wiki root: {controller.wikiRootPath}
          </p>
        ) : null}
          </>
        )}
        <div className="pt-4">
          <MemoryArtifactsPanel />
        </div>
      </div>
    </section>
  );
}

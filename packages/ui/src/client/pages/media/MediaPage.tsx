import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  Camera,
  Copy,
  ExternalLink,
  ImageIcon,
  MessageSquarePlus,
  Save,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";

interface GooglePhotosStatus {
  configured: boolean;
  connected: boolean;
  clientIdPreview?: string;
}

interface MediaItem {
  filename: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  caption: string;
  tag: string;
  createdAt: string;
}

const MEDIA_TAGS = ["all", "product", "craft-fair", "workshop", "general"] as const;

export function MediaPage(): ReactElement {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [uploadTag, setUploadTag] = useState<string>("product");
  const [uploadCaption, setUploadCaption] = useState<string>("");
  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const [editCaption, setEditCaption] = useState<string>("");
  const [editTag, setEditTag] = useState<string>("general");
  const [isSavingMeta, setIsSavingMeta] = useState<boolean>(false);
  const [gpStatus, setGpStatus] = useState<GooglePhotosStatus>({
    configured: false,
    connected: false,
  });
  const [gpConfigOpen, setGpConfigOpen] = useState(false);
  const [gpClientId, setGpClientId] = useState("");
  const [gpClientSecret, setGpClientSecret] = useState("");
  const [gpSavingConfig, setGpSavingConfig] = useState(false);
  const [gpPickerSessionId, setGpPickerSessionId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const redirectUri = `${window.location.origin}/api/media/google-photos/callback`;

  const loadGooglePhotosStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/media/google-photos/status");
      if (res.ok) {
        const data = (await res.json()) as GooglePhotosStatus;
        setGpStatus(data);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const loadMedia = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/media");
      const data = (await res.json()) as { items?: MediaItem[]; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to load media library.");
      }
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load media.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMedia();
    void loadGooglePhotosStatus();
  }, [loadMedia, loadGooglePhotosStatus]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data && typeof event.data === "object" && (event.data as { type?: string }).type === "google-photos-connected") {
        toast.success("Google Photos connected!");
        setGpConfigOpen(false);
        void loadGooglePhotosStatus();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [loadGooglePhotosStatus]);

  useEffect(() => {
    if (!gpPickerSessionId) return;
    const interval = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/media/google-photos/picker/session/${encodeURIComponent(gpPickerSessionId)}?tag=${encodeURIComponent(uploadTag)}`,
        );
        const data = (await res.json()) as {
          done?: boolean;
          importedCount?: number;
          items?: MediaItem[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? "Google Photos import failed.");
        }
        if (data.done) {
          setGpPickerSessionId(null);
          if (Array.isArray(data.items) && data.items.length > 0) {
            setItems((prev) => [...data.items!, ...prev]);
          }
          toast.success(
            data.importedCount
              ? `Imported ${data.importedCount} photo(s) from Google Photos.`
              : "Google Photos picker closed.",
          );
        }
      } catch (err) {
        setGpPickerSessionId(null);
        toast.error(err instanceof Error ? err.message : "Google Photos polling error.");
      }
    }, 2500);
    return () => window.clearInterval(interval);
  }, [gpPickerSessionId, uploadTag]);

  const handleOpenGooglePhotos = async () => {
    if (!gpStatus.connected) {
      setGpConfigOpen(true);
      return;
    }
    try {
      const res = await fetch("/api/media/google-photos/picker/session", {
        method: "POST",
      });
      const data = (await res.json()) as {
        sessionId?: string;
        pickerUri?: string;
        error?: string;
      };
      if (!res.ok || !data.sessionId || !data.pickerUri) {
        throw new Error(data.error ?? "Could not start Google Photos Picker.");
      }
      setGpPickerSessionId(data.sessionId);
      window.open(data.pickerUri, "_blank", "noopener,noreferrer");
      toast.info("Select photos in the Google Photos tab and click Done.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Google Photos failed.");
    }
  };

  const handleSaveAndConnectGooglePhotos = async () => {
    setGpSavingConfig(true);
    try {
      if (gpClientId.trim() && gpClientSecret.trim()) {
        const cfgRes = await fetch("/api/media/google-photos/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId: gpClientId.trim(),
            clientSecret: gpClientSecret.trim(),
          }),
        });
        const cfgData = (await cfgRes.json()) as { error?: string };
        if (!cfgRes.ok) {
          throw new Error(cfgData.error ?? "Failed to save OAuth config.");
        }
      }
      const urlRes = await fetch("/api/media/google-photos/auth-url");
      const urlData = (await urlRes.json()) as { authUrl?: string; error?: string };
      if (!urlRes.ok || !urlData.authUrl) {
        throw new Error(urlData.error ?? "Failed to build Google auth URL.");
      }
      window.open(urlData.authUrl, "google_photos_oauth", "width=540,height=680");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to connect Google Photos.");
    } finally {
      setGpSavingConfig(false);
    }
  };

  const tagCounts = useMemo(() => {
    const counts: Record<string, number> = { all: items.length };
    for (const item of items) {
      counts[item.tag] = (counts[item.tag] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedTag !== "all" && item.tag !== selectedTag) {
        return false;
      }
      if (q) {
        const hay = `${item.caption} ${item.filename} ${item.tag}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, searchQuery, selectedTag]);

  const openPreview = (item: MediaItem) => {
    setPreviewItem(item);
    setEditCaption(item.caption || "");
    setEditTag(item.tag || "general");
  };

  const handleSaveMetadata = async () => {
    if (!previewItem) return;
    setIsSavingMeta(true);
    try {
      const res = await fetch(`/api/media/${encodeURIComponent(previewItem.filename)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption: editCaption.trim(),
          tag: editTag,
        }),
      });
      const data = (await res.json()) as { item?: MediaItem; error?: string };
      if (!res.ok || !data.item) {
        throw new Error(data.error ?? "Failed to update photo metadata.");
      }
      setItems((prev) =>
        prev.map((item) => (item.filename === data.item!.filename ? data.item! : item)),
      );
      setPreviewItem(data.item);
      toast.success("Updated photo details.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save details.");
    } finally {
      setIsSavingMeta(false);
    }
  };

  const copyAgentPrompt = async (item: MediaItem) => {
    const prompt = `Use studio photo "${item.caption || item.filename}" (${item.tag}): ![${item.caption || item.filename}](${item.url})`;
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("Copied agent-ready photo prompt to clipboard.");
    } catch {
      toast.error("Clipboard unavailable.");
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setIsUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Could not read selected file."));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          dataUrl,
          caption: uploadCaption.trim() || file.name.replace(/\.[^.]+$/, ""),
          tag: uploadTag,
        }),
      });
      const data = (await res.json()) as { item?: MediaItem; error?: string };
      if (!res.ok || !data.item) {
        throw new Error(data.error ?? "Upload failed.");
      }
      setItems((prev) => [data.item!, ...prev]);
      setUploadCaption("");
      toast.success("Photo uploaded to Studio Media Library.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDelete = async (filename: string) => {
    try {
      const res = await fetch(`/api/media/${encodeURIComponent(filename)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error("Delete failed.");
      }
      setItems((prev) => prev.filter((item) => item.filename !== filename));
      setPreviewItem(null);
      toast.success("Photo removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed.");
    }
  };

  const copyMarkdown = async (item: MediaItem) => {
    const md = `![${item.caption || item.filename}](${item.url})`;
    try {
      await navigator.clipboard.writeText(md);
      toast.success("Copied Markdown image link.");
    } catch {
      toast.error("Clipboard unavailable.");
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-xl border border-border/80 bg-card/40 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              Studio Media Library
            </h2>
            <p className="text-xs text-muted-foreground">
              Upload product shots, craft-fair photos, and workshop images from your phone or desktop.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Optional caption..."
              value={uploadCaption}
              onChange={(e) => setUploadCaption(e.target.value)}
              className="h-10 w-full sm:w-48"
            />
            <select
              value={uploadTag}
              onChange={(e) => setUploadTag(e.target.value)}
              className="h-10 rounded-md border border-border bg-background px-3 text-sm"
            >
              {MEDIA_TAGS.filter((t) => t !== "all").map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0])}
            />
            <Button
              type="button"
              size="lg"
              className="h-10 w-full gap-2 sm:w-auto"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {isUploading ? (
                <Upload className="size-4 animate-pulse" />
              ) : (
                <Camera className="size-4" />
              )}
              {isUploading ? "Uploading..." : "Take Photo / Upload"}
            </Button>
            <Button
              type="button"
              size="lg"
              variant="outline"
              className="h-10 w-full gap-2 sm:w-auto"
              disabled={Boolean(gpPickerSessionId)}
              onClick={() => void handleOpenGooglePhotos()}
            >
              <ExternalLink className="size-4" />
              {gpPickerSessionId
                ? "Waiting for Google Photos..."
                : gpStatus.connected
                  ? "Import from Google Photos"
                  : "Connect Google Photos"}
            </Button>
            {gpStatus.connected ? (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                title="Google Photos settings"
                onClick={() => setGpConfigOpen(true)}
              >
                <Settings className="size-4" />
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {MEDIA_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setSelectedTag(tag)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
                  selectedTag === tag
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border/70 text-muted-foreground hover:bg-accent/50",
                )}
              >
                <span>{tag}</span>
                <span className="rounded-full bg-background/70 px-1.5 font-mono text-[10px]">
                  {tagCounts[tag] ?? 0}
                </span>
              </button>
            ))}
          </div>

          {items.length > 0 ? (
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search caption or filename..."
                className="h-8 pr-7 pl-8 text-xs"
              />
              {searchQuery ? (
                <button
                  type="button"
                  aria-label="Clear media search"
                  onClick={() => setSearchQuery("")}
                  className="absolute top-2 right-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading media library...</p>
      ) : filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 py-12 text-center">
          <ImageIcon className="mb-2 size-8 text-muted-foreground" />
          <p className="text-sm font-medium">No photos yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Tap &ldquo;Take Photo / Upload&rdquo; to add leathercraft photos for your agents and storefront.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {filteredItems.map((item) => (
            <button
              key={item.filename}
              type="button"
              onClick={() => openPreview(item)}
              className="group overflow-hidden rounded-xl border border-border/80 bg-card/40 text-left transition-colors hover:border-primary/60"
            >
              <div className="aspect-square w-full overflow-hidden bg-muted/40">
                <img
                  src={item.url}
                  alt={item.caption || item.filename}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
              </div>
              <div className="space-y-1 p-2.5">
                <p className="truncate text-xs font-medium">
                  {item.caption || item.filename}
                </p>
                <div className="flex items-center justify-between gap-1">
                  <Badge variant="secondary" className="text-[10px] capitalize">
                    {item.tag}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {`${Math.max(1, Math.round(item.sizeBytes / 1024))} KB`}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={gpConfigOpen} onOpenChange={setGpConfigOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Google Photos Integration</DialogTitle>
            <DialogDescription>
              Connect your Google account via the Google Photos Picker API to import photos directly into the studio library.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
              <p className="font-medium text-foreground">Authorized Redirect URI (for Google Cloud Console)</p>
              <div className="mt-1 flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-background px-2 py-1 text-[11px]">
                  {redirectUri}
                </code>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(redirectUri);
                    toast.success("Copied Redirect URI.");
                  }}
                >
                  Copy
                </Button>
              </div>
              <p className="mt-1.5 text-muted-foreground">
                Enable the <strong>Google Photos Picker API</strong> in Google Cloud Console and add this redirect URI to your OAuth 2.0 Web Client.
              </p>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">
                {gpStatus.configured
                  ? `OAuth Client ID (configured: ${gpStatus.clientIdPreview})`
                  : "OAuth Client ID"}
              </label>
              <Input
                placeholder="1234567890-abc.apps.googleusercontent.com"
                value={gpClientId}
                onChange={(e) => setGpClientId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">OAuth Client Secret</label>
              <Input
                type="password"
                placeholder="GOCSPX-..."
                value={gpClientSecret}
                onChange={(e) => setGpClientSecret(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter className="flex-wrap justify-between gap-2 sm:justify-between">
            {gpStatus.connected ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={async () => {
                  await fetch("/api/media/google-photos/disconnect", { method: "POST" });
                  toast.success("Disconnected Google Photos.");
                  void loadGooglePhotosStatus();
                }}
              >
                Disconnect
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setGpConfigOpen(false)}
              >
                Close
              </Button>
              <Button
                type="button"
                disabled={gpSavingConfig || (!gpStatus.configured && (!gpClientId.trim() || !gpClientSecret.trim()))}
                onClick={() => void handleSaveAndConnectGooglePhotos()}
              >
                {gpSavingConfig ? "Connecting..." : "Save & Connect Google"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={previewItem !== null} onOpenChange={(open) => !open && setPreviewItem(null)}>
        <DialogContent className="max-w-lg">
          {previewItem ? (
            <>
              <DialogHeader>
                <DialogTitle className="truncate">
                  {previewItem.caption || previewItem.filename}
                </DialogTitle>
                <DialogDescription>
                  {`${previewItem.tag} · ${Math.max(1, Math.round(previewItem.sizeBytes / 1024))} KB`}
                </DialogDescription>
              </DialogHeader>
              <div className="overflow-hidden rounded-lg border border-border/70 bg-black/30">
                <img
                  src={previewItem.url}
                  alt={previewItem.caption || previewItem.filename}
                  className="max-h-[48vh] w-full object-contain"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
                <Input
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  placeholder="Photo caption..."
                  className="h-9 text-xs"
                />
                <select
                  aria-label="Photo category tag"
                  value={editTag}
                  onChange={(e) => setEditTag(e.target.value)}
                  className="h-9 rounded-md border border-border bg-background px-2.5 text-xs capitalize"
                >
                  {MEDIA_TAGS.filter((t) => t !== "all").map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-9"
                  disabled={
                    isSavingMeta ||
                    (editCaption.trim() === (previewItem.caption || "") &&
                      editTag === previewItem.tag)
                  }
                  onClick={() => void handleSaveMetadata()}
                >
                  <Save className="mr-1.5 size-3.5" />
                  {isSavingMeta ? "Saving..." : "Save Details"}
                </Button>
              </div>
              <DialogFooter className="flex-wrap justify-between gap-2 sm:justify-between">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => void handleDelete(previewItem.filename)}
                >
                  <Trash2 className="mr-1.5 size-4" />
                  Delete
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copyAgentPrompt(previewItem)}
                  >
                    <MessageSquarePlus className="mr-1.5 size-4" />
                    Copy Agent Prompt
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void copyMarkdown(previewItem)}
                  >
                    <Copy className="mr-1.5 size-4" />
                    Copy Markdown
                  </Button>
                </div>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

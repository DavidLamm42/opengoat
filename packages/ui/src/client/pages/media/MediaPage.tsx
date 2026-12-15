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
import { Camera, Copy, ImageIcon, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";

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
  const [uploadTag, setUploadTag] = useState<string>("product");
  const [uploadCaption, setUploadCaption] = useState<string>("");
  const [previewItem, setPreviewItem] = useState<MediaItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
  }, [loadMedia]);

  const filteredItems = useMemo(() => {
    if (selectedTag === "all") return items;
    return items.filter((item) => item.tag === selectedTag);
  }, [items, selectedTag]);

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
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {MEDIA_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag(tag)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
                selectedTag === tag
                  ? "border-primary bg-primary/15 text-foreground"
                  : "border-border/70 text-muted-foreground hover:bg-accent/50",
              )}
            >
              {tag}
            </button>
          ))}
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
              onClick={() => setPreviewItem(item)}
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
                  className="max-h-[60vh] w-full object-contain"
                />
              </div>
              <DialogFooter className="flex-row justify-between gap-2 sm:justify-between">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => void handleDelete(previewItem.filename)}
                >
                  <Trash2 className="mr-1.5 size-4" />
                  Delete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void copyMarkdown(previewItem)}
                >
                  <Copy className="mr-1.5 size-4" />
                  Copy Markdown
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

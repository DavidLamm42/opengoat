import { existsSync } from "node:fs";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const SAFE_FILENAME_PATTERN = /^[a-zA-Z0-9._-]+$/;
const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
const EXT_BY_MIME: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export interface MediaItem {
  filename: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  caption: string;
  tag: string;
  createdAt: string;
}

function getMediaDir(homeDir: string): string {
  return path.resolve(homeDir, "organization", "media");
}

function getIndexPath(homeDir: string): string {
  return path.join(getMediaDir(homeDir), "media.json");
}

async function readIndex(homeDir: string): Promise<MediaItem[]> {
  const indexPath = getIndexPath(homeDir);
  if (!existsSync(indexPath)) {
    return [];
  }
  try {
    const raw = await readFile(indexPath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as MediaItem[]) : [];
  } catch {
    return [];
  }
}

async function writeIndex(homeDir: string, items: MediaItem[]): Promise<void> {
  const dir = getMediaDir(homeDir);
  await mkdir(dir, { recursive: true });
  await writeFile(getIndexPath(homeDir), `${JSON.stringify(items, null, 2)}\n`, "utf8");
}

function sanitizeFilename(raw: string, ext: string): string {
  const base = path.basename(raw, path.extname(raw))
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "studio-photo";
  const stamp = Date.now().toString(36);
  return `${base}-${stamp}${ext}`;
}

export async function listMediaItems(homeDir: string): Promise<MediaItem[]> {
  const dir = getMediaDir(homeDir);
  const items = await readIndex(homeDir);
  return items
    .filter((item) => item?.filename && existsSync(path.join(dir, item.filename)))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function saveMediaItem(
  homeDir: string,
  input: {
    filename?: string;
    dataUrl: string;
    caption?: string;
    tag?: string;
  },
): Promise<MediaItem> {
  const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    input.dataUrl.trim(),
  );
  if (!match || !match[1] || !match[2]) {
    throw new Error("Unsupported image format. Use PNG, JPEG, WEBP, or GIF.");
  }
  const mimeType = match[1].toLowerCase();
  const ext = EXT_BY_MIME[mimeType];
  if (!ext) {
    throw new Error(`Unsupported MIME type: ${mimeType}`);
  }
  const buffer = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  return saveMediaBuffer(homeDir, {
    filename: input.filename,
    buffer,
    mimeType,
    caption: input.caption,
    tag: input.tag,
  });
}

export async function saveMediaBuffer(
  homeDir: string,
  input: {
    filename?: string;
    buffer: Buffer;
    mimeType: string;
    caption?: string;
    tag?: string;
  },
): Promise<MediaItem> {
  const mimeType = input.mimeType.toLowerCase().split(";")[0]?.trim() ?? "";
  const ext = EXT_BY_MIME[mimeType];
  if (!ext) {
    throw new Error(`Unsupported MIME type: ${mimeType}`);
  }
  if (input.buffer.byteLength === 0 || input.buffer.byteLength > MAX_MEDIA_BYTES) {
    throw new Error("Image must be between 1 byte and 10 MB.");
  }

  const filename = sanitizeFilename(input.filename ?? "photo", ext);
  const dir = getMediaDir(homeDir);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), input.buffer);

  const item: MediaItem = {
    filename,
    url: `/api/media/${encodeURIComponent(filename)}`,
    mimeType,
    sizeBytes: input.buffer.byteLength,
    caption: (input.caption ?? "").trim(),
    tag: (input.tag ?? "general").trim() || "general",
    createdAt: new Date().toISOString(),
  };

  const existing = await readIndex(homeDir);
  await writeIndex(homeDir, [item, ...existing.filter((x) => x.filename !== filename)]);
  return item;
}

export async function readMediaFile(
  homeDir: string,
  filename: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  if (!SAFE_FILENAME_PATTERN.test(filename) || filename === "." || filename === "..") {
    return null;
  }
  const ext = path.extname(filename).toLowerCase();
  const mimeType = MIME_BY_EXT[ext];
  if (!mimeType) {
    return null;
  }
  const filePath = path.join(getMediaDir(homeDir), filename);
  if (!existsSync(filePath)) {
    return null;
  }
  const buffer = await readFile(filePath);
  return { buffer, mimeType };
}

export async function updateMediaItem(
  homeDir: string,
  filename: string,
  updates: {
    caption?: string;
    tag?: string;
  },
): Promise<MediaItem | null> {
  if (!SAFE_FILENAME_PATTERN.test(filename) || filename === "." || filename === "..") {
    return null;
  }
  const dir = getMediaDir(homeDir);
  if (!existsSync(path.join(dir, filename))) {
    return null;
  }
  const existing = await readIndex(homeDir);
  const idx = existing.findIndex((item) => item.filename === filename);
  if (idx < 0) {
    return null;
  }
  const current = existing[idx]!;
  const updated: MediaItem = {
    ...current,
    ...(typeof updates.caption === "string"
      ? { caption: updates.caption.trim() }
      : {}),
    ...(typeof updates.tag === "string" && updates.tag.trim()
      ? { tag: updates.tag.trim() }
      : {}),
  };
  const next = [...existing];
  next[idx] = updated;
  await writeIndex(homeDir, next);
  return updated;
}

export async function deleteMediaItem(
  homeDir: string,
  filename: string,
): Promise<boolean> {
  if (!SAFE_FILENAME_PATTERN.test(filename) || filename === "." || filename === "..") {
    return false;
  }
  const filePath = path.join(getMediaDir(homeDir), filename);
  if (existsSync(filePath)) {
    await unlink(filePath);
  }
  const existing = await readIndex(homeDir);
  const next = existing.filter((item) => item.filename !== filename);
  if (next.length !== existing.length) {
    await writeIndex(homeDir, next);
    return true;
  }
  return false;
}

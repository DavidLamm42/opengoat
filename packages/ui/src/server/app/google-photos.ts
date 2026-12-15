import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { saveMediaBuffer, type MediaItem } from "./media.js";

const GOOGLE_PHOTOS_SCOPE =
  "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";
const PICKER_API_BASE = "https://photospicker.googleapis.com/v1";

interface GooglePhotosAuthState {
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  accessToken?: string;
  expiresAt?: number;
}

function getAuthFilePath(homeDir: string): string {
  return path.resolve(homeDir, "organization", "media", "google-photos-auth.json");
}

async function readAuthState(homeDir: string): Promise<GooglePhotosAuthState> {
  const filePath = getAuthFilePath(homeDir);
  if (!existsSync(filePath)) {
    return {};
  }
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as GooglePhotosAuthState;
  } catch {
    return {};
  }
}

async function writeAuthState(
  homeDir: string,
  state: GooglePhotosAuthState,
): Promise<void> {
  const filePath = getAuthFilePath(homeDir);
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  try {
    await chmod(filePath, 0o600);
  } catch {
    // Ignore on platforms where chmod is a no-op
  }
}

export async function getGooglePhotosStatus(homeDir: string): Promise<{
  configured: boolean;
  connected: boolean;
  clientIdPreview?: string;
}> {
  const state = await readAuthState(homeDir);
  const configured = Boolean(state.clientId && state.clientSecret);
  const connected = Boolean(
    configured && (state.refreshToken || (state.accessToken && (state.expiresAt ?? 0) > Date.now())),
  );
  return {
    configured,
    connected,
    clientIdPreview: state.clientId
      ? `${state.clientId.slice(0, 12)}...`
      : undefined,
  };
}

export async function saveGooglePhotosConfig(
  homeDir: string,
  input: { clientId: string; clientSecret: string },
): Promise<void> {
  const clientId = input.clientId.trim();
  const clientSecret = input.clientSecret.trim();
  if (!clientId || !clientSecret) {
    throw new Error("Both Google OAuth Client ID and Client Secret are required.");
  }
  const existing = await readAuthState(homeDir);
  await writeAuthState(homeDir, {
    ...existing,
    clientId,
    clientSecret,
  });
}

export async function disconnectGooglePhotos(homeDir: string): Promise<void> {
  const existing = await readAuthState(homeDir);
  await writeAuthState(homeDir, {
    clientId: existing.clientId,
    clientSecret: existing.clientSecret,
  });
}

export async function buildGooglePhotosAuthUrl(
  homeDir: string,
  redirectUri: string,
): Promise<{ authUrl: string; redirectUri: string }> {
  const state = await readAuthState(homeDir);
  if (!state.clientId || !state.clientSecret) {
    throw new Error("Configure Google OAuth Client ID and Client Secret first.");
  }
  const params = new URLSearchParams({
    client_id: state.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_PHOTOS_SCOPE,
    access_type: "offline",
    prompt: "consent",
  });
  return {
    authUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    redirectUri,
  };
}

export async function exchangeGooglePhotosCode(
  homeDir: string,
  code: string,
  redirectUri: string,
): Promise<void> {
  const state = await readAuthState(homeDir);
  if (!state.clientId || !state.clientSecret) {
    throw new Error("Google OAuth Client ID and Client Secret are not configured.");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: state.clientId,
      client_secret: state.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ?? data.error ?? "Google OAuth token exchange failed.",
    );
  }
  await writeAuthState(homeDir, {
    ...state,
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? state.refreshToken,
    expiresAt: Date.now() + Math.max(60, (data.expires_in ?? 3600) - 60) * 1000,
  });
}

async function getValidAccessToken(homeDir: string): Promise<string> {
  const state = await readAuthState(homeDir);
  if (!state.clientId || !state.clientSecret) {
    throw new Error("Google Photos is not configured.");
  }
  if (state.accessToken && (state.expiresAt ?? 0) > Date.now()) {
    return state.accessToken;
  }
  if (!state.refreshToken) {
    throw new Error("Google Photos session expired. Please reconnect your Google account.");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: state.clientId,
      client_secret: state.clientSecret,
      refresh_token: state.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ?? data.error ?? "Failed to refresh Google Photos token.",
    );
  }
  await writeAuthState(homeDir, {
    ...state,
    accessToken: data.access_token,
    expiresAt: Date.now() + Math.max(60, (data.expires_in ?? 3600) - 60) * 1000,
  });
  return data.access_token;
}

export async function createGooglePhotosPickerSession(homeDir: string): Promise<{
  sessionId: string;
  pickerUri: string;
}> {
  const token = await getValidAccessToken(homeDir);
  const res = await fetch(`${PICKER_API_BASE}/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  const data = (await res.json()) as {
    id?: string;
    pickerUri?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.id || !data.pickerUri) {
    throw new Error(
      data.error?.message ?? "Failed to create Google Photos Picker session.",
    );
  }
  return {
    sessionId: data.id,
    pickerUri: data.pickerUri,
  };
}

export async function pollAndImportGooglePhotosSession(
  homeDir: string,
  sessionId: string,
  options: { tag?: string } = {},
): Promise<{
  done: boolean;
  importedCount: number;
  items: MediaItem[];
}> {
  if (!/^[a-zA-Z0-9._-]+$/.test(sessionId)) {
    throw new Error(`Invalid session id: "${sessionId}"`);
  }
  const token = await getValidAccessToken(homeDir);
  const sessionRes = await fetch(`${PICKER_API_BASE}/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const sessionData = (await sessionRes.json()) as {
    mediaItemsSet?: boolean;
    error?: { message?: string };
  };
  if (!sessionRes.ok) {
    throw new Error(
      sessionData.error?.message ?? "Failed to poll Google Photos Picker session.",
    );
  }
  if (!sessionData.mediaItemsSet) {
    return { done: false, importedCount: 0, items: [] };
  }

  const listRes = await fetch(
    `${PICKER_API_BASE}/mediaItems?sessionId=${encodeURIComponent(sessionId)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const listData = (await listRes.json()) as {
    mediaItems?: Array<{
      id?: string;
      type?: string;
      mediaFile?: {
        baseUrl?: string;
        mimeType?: string;
        filename?: string;
      };
    }>;
    error?: { message?: string };
  };
  if (!listRes.ok) {
    throw new Error(
      listData.error?.message ?? "Failed to list picked Google Photos items.",
    );
  }

  const picked = Array.isArray(listData.mediaItems) ? listData.mediaItems : [];
  const imported: MediaItem[] = [];
  for (const media of picked) {
    const baseUrl = media.mediaFile?.baseUrl;
    if (!baseUrl) continue;
    if (media.type && media.type !== "PHOTO") continue;
    const downloadUrl = `${baseUrl}=w2048-h2048`;
    const imgRes = await fetch(downloadUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!imgRes.ok) continue;
    const contentType =
      imgRes.headers.get("content-type") ?? media.mediaFile?.mimeType ?? "image/jpeg";
    const arrayBuffer = await imgRes.arrayBuffer();
    const rawName = media.mediaFile?.filename ?? `google-photo-${media.id ?? Date.now()}.jpg`;
    const saved = await saveMediaBuffer(homeDir, {
      filename: rawName,
      buffer: Buffer.from(arrayBuffer),
      mimeType: contentType,
      caption: rawName.replace(/\.[^.]+$/, ""),
      tag: options.tag ?? "product",
    });
    imported.push(saved);
  }

  // Best-effort cleanup of Picker session
  void fetch(`${PICKER_API_BASE}/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => undefined);

  return {
    done: true,
    importedCount: imported.length,
    items: imported,
  };
}

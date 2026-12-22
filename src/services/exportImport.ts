import { assertCapacity } from "../db/capacity";
import type { AsterfoldDatabase } from "../db/database";
import { version as packageVersion } from "../../package.json";
import { db } from "../db/database";
import { ensureStarterWorkspace } from "../db/repository";
import { CURRENT_DB_SCHEMA_VERSION } from "../db/migrations";
import type { Board, Bookmark, Page, Wallpaper } from "../domain/models";
import { ImportError, ValidationError } from "../domain/errors";
import { allocateBetween, allocateManyAtEnd, compareRanks } from "../domain/ordering";
import { backupSchema, type AsterfoldBackup } from "../domain/schemas";
import { normalizeUrl } from "../domain/urls";
import { MAX_TITLE_LENGTH, normalizeDescription, normalizeEntityTitle } from "../domain/text";
import { recoverBookmarkTitle } from "../domain/bookmarkNaming";
import { IMPORT_LIMITS } from "../domain/importLimits";
import { safeCustomIconUrl } from "../domain/icons";
import { WALLPAPER_LIMITS } from "../domain/mediaLimits";
import { isWallpaperMimeType, type WallpaperMimeType } from "../domain/wallpaperFormats";
import { createId, nowIso } from "../utils/ids";
import { inspectWallpaperSource } from "./wallpaper";

export const CURRENT_BACKUP_FORMAT_VERSION = 4;
/** Browser exports carry 16–32 px icons of about a kilobyte; anything much larger is not a favicon. */
const MAX_IMPORTED_ICON_LENGTH = 24_000;
export { backupSchema, type AsterfoldBackup } from "../domain/schemas";

export interface ImportRecord {
  title: string;
  url: string;
  description: string | null;
  folderPath: string[];
  source?: "manual" | "chrome" | undefined;
  sourceId?: string | null | undefined;
  folderSourceId?: string | null | undefined;
  /** Small raster icon carried by a browser bookmark export (`ICON="data:image/png;base64,…"`). */
  icon?: string | null | undefined;
}

export interface ImportSummary {
  imported: number;
  skippedDuplicates: number;
  invalid: Array<{ row: number; reason: string }>;
}

export interface BackupImportPreview {
  valid: { pages: number; boards: number; bookmarks: number };
  invalid: number;
  skipped: number;
  conflicts: number;
  destructiveScope: "none" | "workspace";
  estimatedBytes: number;
}

export function assertNoPrototypeKeys(value: unknown): void {
  const stack: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }];
  let nodes = 0;
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current.value === null || typeof current.value !== "object") continue;
    nodes += 1;
    if (nodes > IMPORT_LIMITS.nodes) throw new ImportError("The backup contains too many nested values");
    if (current.depth > IMPORT_LIMITS.depth) throw new ImportError("The backup nesting is too deep");
    for (const [key, nested] of Object.entries(current.value)) {
      if (["__proto__", "constructor", "prototype"].includes(key)) {
        throw new ImportError("The backup contains an unsafe object key");
      }
      stack.push({ value: nested, depth: current.depth + 1 });
    }
  }
}

async function encodeBlob(blob: Blob): Promise<string> {
  const buffer = typeof blob.arrayBuffer === "function"
    ? await blob.arrayBuffer()
    : blob instanceof Blob ? await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => resolve(reader.result as ArrayBuffer), { once: true });
      reader.addEventListener("error", () => reject(new ImportError("Wallpaper data could not be read")), { once: true });
      reader.readAsArrayBuffer(blob);
    }) : await new Response(blob).arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function decodeBlob(value: string, mimeType: WallpaperMimeType | "image/webp"): Blob {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: mimeType });
}

async function serializeActiveWallpaper(settings: { theme: { wallpaperId: string | null } }, database: AsterfoldDatabase) {
  const wallpaperId = settings.theme.wallpaperId;
  if (!wallpaperId || wallpaperId.startsWith("builtin-")) return [];
  const wallpaper = await database.wallpapers.get(wallpaperId);
  if (!wallpaper || wallpaper.kind !== "upload" || !isWallpaperMimeType(wallpaper.mimeType) || !wallpaper.blob || !wallpaper.thumbnail
    || !wallpaper.width || !wallpaper.height || !wallpaper.sourceBytes || !wallpaper.storedBytes) {
    throw new ImportError("The active uploaded wallpaper is unavailable for a complete backup");
  }
  const [data, thumbnail] = await Promise.all([encodeBlob(wallpaper.blob), encodeBlob(wallpaper.thumbnail)]);
  const sourceBytes = wallpaper.blob.size;
  const storedBytes = sourceBytes + wallpaper.thumbnail.size;
  return [{
    id: wallpaper.id,
    name: wallpaper.name,
    kind: wallpaper.kind,
    mimeType: wallpaper.mimeType,
    width: wallpaper.width,
    height: wallpaper.height,
    sourceBytes,
    storedBytes,
    data,
    thumbnail,
    createdAt: wallpaper.createdAt,
    updatedAt: wallpaper.updatedAt,
  }];
}

export async function createBackup(
  options: { pageId?: string; boardId?: string } = {},
  database: AsterfoldDatabase = db,
): Promise<AsterfoldBackup> {
  await ensureStarterWorkspace(database);
  const [allPages, allBoards, allBookmarks, settings] = await Promise.all([
    database.pages.toArray(),
    database.boards.toArray(),
    database.bookmarks.toArray(),
    database.settings.get("app"),
  ]);
  if (!settings) throw new ImportError("Settings are unavailable");

  let pages = allPages;
  let boards = allBoards;
  let bookmarks = allBookmarks;
  let scope: "full" | "page" | "board" = "full";
  if (options.boardId) {
    scope = "board";
    boards = allBoards.filter((board) => board.id === options.boardId);
    const pageIds = new Set(boards.map((board) => board.pageId));
    pages = allPages.filter((page) => pageIds.has(page.id));
    bookmarks = allBookmarks.filter((bookmark) => bookmark.boardId === options.boardId);
  } else if (options.pageId) {
    scope = "page";
    pages = allPages.filter((page) => page.id === options.pageId);
    const boardIds = new Set(allBoards.filter((board) => board.pageId === options.pageId).map((board) => board.id));
    boards = allBoards.filter((board) => boardIds.has(board.id));
    bookmarks = allBookmarks.filter((bookmark) => boardIds.has(bookmark.boardId));
  }
  const wallpapers = scope === "full" ? await serializeActiveWallpaper(settings, database) : [];
  return backupSchema.parse({
    schemaVersion: CURRENT_BACKUP_FORMAT_VERSION,
    exportVersion: CURRENT_BACKUP_FORMAT_VERSION,
    exportedAt: nowIso(),
    appVersion: packageVersion,
    scope,
    entities: { pages, boards, bookmarks },
    ...(scope === "full" ? { settings, theme: settings.theme } : {}),
    assets: { wallpapers },
  });
}

export async function createSelectionBackup(
  bookmarkIds: readonly string[],
  database: AsterfoldDatabase = db,
): Promise<AsterfoldBackup> {
  await ensureStarterWorkspace(database);
  const ids = [...new Set(bookmarkIds)];
  if (ids.length === 0) throw new ImportError("Select at least one bookmark to export");
  const bookmarks = await database.bookmarks.where("id").anyOf(ids).toArray();
  if (bookmarks.length !== ids.length || bookmarks.some((bookmark) => bookmark.deletedAt !== null)) throw new ImportError("One or more selected bookmarks are unavailable");
  const boardIds = new Set(bookmarks.map((bookmark) => bookmark.boardId));
  const boards = await database.boards.where("id").anyOf([...boardIds]).toArray();
  if (boards.length !== boardIds.size || boards.some((board) => board.deletedAt !== null)) throw new ImportError("A selected bookmark has no active parent Board");
  const pageIds = new Set(boards.map((board) => board.pageId));
  const pages = await database.pages.where("id").anyOf([...pageIds]).toArray();
  if (pages.length !== pageIds.size || pages.some((page) => page.deletedAt !== null)) throw new ImportError("A selected Board has no active parent Page");
  return backupSchema.parse({
    schemaVersion: CURRENT_BACKUP_FORMAT_VERSION,
    exportVersion: CURRENT_BACKUP_FORMAT_VERSION,
    exportedAt: nowIso(),
    appVersion: packageVersion,
    scope: "selection",
    entities: { pages, boards, bookmarks },
    assets: { wallpapers: [] },
  });
}

export function serializeBackup(backup: AsterfoldBackup): string {
  return JSON.stringify(backup, null, 2);
}

function normalizeValidatedBackup(validated: AsterfoldBackup): AsterfoldBackup {
  const normalizedBookmarks = validated.entities.bookmarks.map((bookmark) => {
    const normalized = normalizeUrl(bookmark.url, false);
    return {
      ...bookmark,
      url: normalized.url,
      normalizedUrl: normalized.normalizedUrl,
      hostname: normalized.hostname,
    };
  });
  const normalizedData = {
    ...validated,
    entities: { ...validated.entities, bookmarks: normalizedBookmarks },
  };
  const legacyTheme = normalizedData.exportVersion < 3 && normalizedData.settings?.theme.wallpaperId
    && !normalizedData.settings.theme.wallpaperId.startsWith("builtin-")
    ? { ...normalizedData.settings.theme, wallpaperId: null, backgroundMode: "auto" as const }
    : normalizedData.settings?.theme;
  return {
    ...normalizedData,
    ...(normalizedData.settings ? {
      settings: {
        ...normalizedData.settings,
        schemaVersion: CURRENT_DB_SCHEMA_VERSION,
        ...(legacyTheme ? { theme: legacyTheme } : {}),
      },
      ...(legacyTheme ? { theme: legacyTheme } : {}),
    } : {}),
  };
}

export function parseBackup(text: string): AsterfoldBackup {
  if (new Blob([text]).size > IMPORT_LIMITS.fileBytes) throw new ImportError("Backup must be 128 MB or smaller");
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    throw new ImportError("The selected file is not valid JSON");
  }
  assertNoPrototypeKeys(raw);
  const result = backupSchema.safeParse(raw);
  if (!result.success) {
    throw new ImportError(`Backup validation failed: ${result.error.issues[0]?.message ?? "unknown schema error"}`);
  }
  return normalizeValidatedBackup(result.data);
}

export function previewBackup(text: string, strategy: "merge" | "replace"): { backup: AsterfoldBackup; preview: BackupImportPreview } {
  const backup = parseBackup(text);
  if (strategy === "replace" && backup.scope !== "full") throw new ImportError("Only a full backup can replace the workspace");
  return {
    backup,
    preview: {
      valid: {
        pages: backup.entities.pages.length,
        boards: backup.entities.boards.length,
        bookmarks: backup.entities.bookmarks.length,
      },
      invalid: 0,
      skipped: 0,
      conflicts: 0,
      destructiveScope: strategy === "replace" ? "workspace" : "none",
      estimatedBytes: new Blob([text]).size,
    },
  };
}

async function prepareWallpaperAssets(backup: AsterfoldBackup): Promise<Wallpaper[]> {
  if (backup.exportVersion < 3) return [];
  return Promise.all((backup.assets?.wallpapers ?? []).map(async (asset) => {
    const blob = decodeBlob(asset.data, asset.mimeType);
    const thumbnail = decodeBlob(asset.thumbnail, "image/webp");
    const [imageInfo, compatibilityInfo] = await Promise.all([
      inspectWallpaperSource(blob),
      inspectWallpaperSource(thumbnail),
    ]);
    if (imageInfo.width !== asset.width || imageInfo.height !== asset.height) {
      throw new ImportError("Wallpaper dimensions do not match the backup metadata");
    }
    if (backup.exportVersion >= 4 && imageInfo.sourceBytes !== asset.sourceBytes) {
      throw new ImportError("Wallpaper source size does not match the backup metadata");
    }
    if (Math.max(compatibilityInfo.width, compatibilityInfo.height) > WALLPAPER_LIMITS.outputDimension) {
      throw new ImportError("Wallpaper compatibility copy exceeds the rendering limit");
    }
    if (blob.size + thumbnail.size !== asset.storedBytes) {
      throw new ImportError("Wallpaper size does not match the backup metadata");
    }
    return {
      id: asset.id,
      name: asset.name,
      kind: asset.kind,
      mimeType: asset.mimeType,
      blob,
      thumbnail,
      value: null,
      width: asset.width,
      height: asset.height,
      sourceBytes: backup.exportVersion >= 4 ? asset.sourceBytes : blob.size,
      storedBytes: asset.storedBytes,
      createdAt: asset.createdAt,
      updatedAt: asset.updatedAt,
    };
  }));
}

export async function restoreBackup(
  backup: AsterfoldBackup,
  strategy: "merge" | "replace",
  database: AsterfoldDatabase = db,
): Promise<void> {
  const validated = normalizeValidatedBackup(backupSchema.parse(backup));
  if (strategy === "replace" && validated.scope !== "full") {
    throw new ImportError("Only a full backup can replace the workspace");
  }
  const wallpaperAssets = await prepareWallpaperAssets(validated);
  await database.transaction("rw", [database.pages, database.boards, database.bookmarks, database.settings, database.wallpapers], async () => {
    if (strategy === "replace") {
      await Promise.all([database.bookmarks.clear(), database.boards.clear(), database.pages.clear(), database.wallpapers.clear()]);
      if (wallpaperAssets.length > 0) await database.wallpapers.bulkPut(wallpaperAssets);
    }
    const currentEntities = strategy === "merge"
      ? await Promise.all([database.pages.toArray(), database.boards.toArray(), database.bookmarks.toArray()])
      : [[], [], []];
    let currentPages = currentEntities[0];
    const currentBoards = currentEntities[1];
    const currentBookmarks = currentEntities[2];
    let incomingPages = validated.entities.pages as Page[];
    let incomingBoards = validated.entities.boards as Board[];
    let incomingBookmarks = validated.entities.bookmarks as Bookmark[];
    if (strategy === "merge") {
      incomingPages = [...incomingPages].sort((a, b) => compareRanks(a.position, b.position));
      incomingBoards = [...incomingBoards].sort((a, b) => compareRanks(a.position, b.position));
      incomingBookmarks = [...incomingBookmarks].sort((a, b) => compareRanks(a.position, b.position));
      const pageIds = new Map(incomingPages.map((page) => [page.id, createId()]));
      const boardIds = new Map(incomingBoards.map((board) => [board.id, createId()]));
      const deletedBatchIds = new Map(
        [...incomingPages, ...incomingBoards, ...incomingBookmarks]
          .map((entity) => entity.deletedBatchId)
          .filter((id): id is string => id !== null)
          .map((id) => [id, createId()]),
      );
      const pageAllocation = allocateManyAtEnd(currentPages, incomingPages.length);
      const previousPagePositions = new Map(currentPages.map((page) => [page.id, page.position]));
      const mergeTimestamp = nowIso();
      currentPages = pageAllocation.scope.map((page) => previousPagePositions.get(page.id) === page.position
        ? page
        : { ...page, updatedAt: mergeTimestamp, version: page.version + 1 });
      incomingPages = incomingPages.map((page, index) => ({
        ...page,
        id: pageIds.get(page.id)!,
        position: pageAllocation.positions[index]!,
        isDefault: false,
        deletedBatchId: page.deletedBatchId ? deletedBatchIds.get(page.deletedBatchId)! : null,
      }));
      incomingBoards = incomingBoards.map((board) => ({
        ...board,
        id: boardIds.get(board.id)!,
        pageId: pageIds.get(board.pageId)!,
        deletedBatchId: board.deletedBatchId ? deletedBatchIds.get(board.deletedBatchId)! : null,
      }));
      incomingBookmarks = incomingBookmarks.map((bookmark) => ({
        ...bookmark,
        id: createId(),
        boardId: boardIds.get(bookmark.boardId)!,
        deletedBatchId: bookmark.deletedBatchId ? deletedBatchIds.get(bookmark.deletedBatchId)! : null,
      }));
    }
    await assertCapacity(database, "pages", incomingPages.length);
    await assertCapacity(database, "boards", incomingBoards.length);
    await assertCapacity(database, "bookmarks", incomingBookmarks.length);
    await database.pages.bulkPut([...currentPages, ...incomingPages]);
    await database.boards.bulkPut([...currentBoards, ...incomingBoards]);
    await database.bookmarks.bulkPut([...currentBookmarks, ...incomingBookmarks]);
    if (validated.settings && strategy === "replace") await database.settings.put(validated.settings);
    await ensureStarterWorkspace(database);
  });
}

/**
 * Stable id of an imported folder, derived from its full path. It survives renaming the Board in
 * Asterfold, so importing a newer export of the same browser fills the same Boards again.
 */
export function folderPathId(folderPath: readonly string[]): string {
  let high = 0xdeadbeef;
  let low = 0x41c6ce57;
  const path = JSON.stringify(folderPath);
  for (let index = 0; index < path.length; index += 1) {
    const code = path.charCodeAt(index);
    high = Math.imul(high ^ code, 2654435761);
    low = Math.imul(low ^ code, 1597334677);
  }
  high = Math.imul(high ^ (high >>> 16), 2246822507) ^ Math.imul(low ^ (low >>> 13), 3266489909);
  low = Math.imul(low ^ (low >>> 16), 2246822507) ^ Math.imul(high ^ (high >>> 13), 3266489909);
  return `path:${(low >>> 0).toString(16).padStart(8, "0")}${(high >>> 0).toString(16).padStart(8, "0")}`;
}

/** The Page that already holds most of these links, so a repeated import can add to it instead of piling up copies. */
export function findImportedPage(records: readonly ImportRecord[], workspace: { pages: readonly Page[]; boards: readonly Board[]; bookmarks: readonly Bookmark[] }): string | null {
  const urls = new Set<string>();
  for (const record of records) {
    try { urls.add(normalizeUrl(record.url).normalizedUrl); } catch { /* Invalid rows are reported by the import itself. */ }
  }
  if (urls.size === 0) return null;
  const pageOfBoard = new Map(workspace.boards.map((board) => [board.id, board.pageId]));
  const found = new Map<string, Set<string>>();
  for (const bookmark of workspace.bookmarks) {
    const pageId = pageOfBoard.get(bookmark.boardId);
    if (!pageId || !urls.has(bookmark.normalizedUrl)) continue;
    let matches = found.get(pageId);
    if (!matches) { matches = new Set(); found.set(pageId, matches); }
    matches.add(bookmark.normalizedUrl);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const page of workspace.pages) {
    const count = found.get(page.id)?.size ?? 0;
    if (count > bestCount) { best = page.id; bestCount = count; }
  }
  return bestCount * 2 >= urls.size ? best : null;
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function toNetscapeHtml(backup: AsterfoldBackup): string {
  const boardsByPage = new Map<string, Board[]>();
  const bookmarksByBoard = new Map<string, Bookmark[]>();
  for (const board of backup.entities.boards.filter((item) => item.deletedAt === null)) {
    boardsByPage.set(board.pageId, [...(boardsByPage.get(board.pageId) ?? []), board as Board]);
  }
  for (const bookmark of backup.entities.bookmarks.filter((item) => item.deletedAt === null)) {
    bookmarksByBoard.set(bookmark.boardId, [...(bookmarksByBoard.get(bookmark.boardId) ?? []), bookmark as Bookmark]);
  }
  const lines = ["<!DOCTYPE NETSCAPE-Bookmark-file-1>", "<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">", "<TITLE>Asterfold Bookmarks</TITLE>", "<H1>Asterfold Bookmarks</H1>", "<DL><p>"];
  for (const page of backup.entities.pages.filter((item) => item.deletedAt === null)) {
    lines.push(`  <DT><H3>${escapeHtml(page.title)}</H3>`, "  <DL><p>");
    for (const board of (boardsByPage.get(page.id) ?? []).sort((a, b) => a.position.localeCompare(b.position))) {
      lines.push(`    <DT><H3>${escapeHtml(board.title)}</H3>`, "    <DL><p>");
      for (const bookmark of (bookmarksByBoard.get(board.id) ?? []).sort((a, b) => a.position.localeCompare(b.position))) {
        const storedIcon = safeCustomIconUrl(bookmark.customIcon);
        lines.push(`      <DT><A HREF="${escapeHtml(bookmark.url)}" ADD_DATE="${Math.floor(new Date(bookmark.createdAt).getTime() / 1000)}"${storedIcon ? ` ICON="${storedIcon}"` : ""}>${escapeHtml(bookmark.title)}</A>`);
        if (bookmark.description) lines.push(`      <DD>${escapeHtml(bookmark.description)}</DD>`);
      }
      lines.push("    </DL><p>");
    }
    lines.push("  </DL><p>");
  }
  lines.push("</DL><p>");
  return lines.join("\n");
}

export function toMarkdown(backup: AsterfoldBackup): string {
  const text = (value: string): string => value
    .replace(/\r?\n|\r/gu, " ")
    .replace(/([\\#*_`[\]()<>])/gu, "\\$1");
  const destination = (value: string): string => value
    .replace(/\r?\n|\r/gu, "")
    .replace(/([\\()])/gu, "\\$1");
  const output = ["# Asterfold bookmarks", ""];
  for (const page of backup.entities.pages.filter((item) => item.deletedAt === null).sort((a, b) => a.position.localeCompare(b.position))) {
    output.push(`## ${text(page.title)}`, "");
    for (const board of backup.entities.boards.filter((item) => item.pageId === page.id && item.deletedAt === null).sort((a, b) => a.position.localeCompare(b.position))) {
      output.push(`### ${text(board.title)}`, "");
      for (const bookmark of backup.entities.bookmarks.filter((item) => item.boardId === board.id && item.deletedAt === null).sort((a, b) => a.position.localeCompare(b.position))) {
        output.push(`- [${text(bookmark.title)}](${destination(bookmark.url)})${bookmark.description ? ` — ${text(bookmark.description)}` : ""}`);
      }
      output.push("");
    }
  }
  return output.join("\n");
}

export function downloadText(filename: string, content: string, mimeType: string): void {
  downloadBlob(filename, new Blob([content], { type: mimeType }));
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function parseNetscapeHtml(text: string): ImportRecord[] {
  if (new Blob([text]).size > IMPORT_LIMITS.fileBytes) throw new ImportError("Bookmark file must be 128 MB or smaller");
  const records: ImportRecord[] = [];
  const folders: string[] = [];
  let pendingFolder: string | null = null;
  let capture: "folder" | "anchor" | "description" | null = null;
  let buffer = "";
  let href = "";
  let icon = "";
  let lastRecord: ImportRecord | undefined;
  const decodeNumericEntity = (match: string, codeStr: string, radix: number): string => {
    const num = Number.parseInt(codeStr, radix);
    if (
      Number.isNaN(num) ||
      !Number.isFinite(num) ||
      num < 0 ||
      num > 0x10ffff ||
      (num >= 0xd800 && num <= 0xdfff)
    ) {
      return match;
    }
    try {
      return String.fromCodePoint(num);
    } catch {
      return match;
    }
  };
  const decode = (value: string): string => value
    .replace(/&#(\d+);/gu, (match, code: string) => decodeNumericEntity(match, code, 10))
    .replace(/&#x([\da-f]+);/giu, (match, code: string) => decodeNumericEntity(match, code, 16))
    .replaceAll("&quot;", "\"").replaceAll("&apos;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
  const finishDescription = (): void => {
    if (capture === "description" && lastRecord) lastRecord.description = decode(buffer).trim().slice(0, 2_000) || null;
    if (capture === "description") { capture = null; buffer = ""; }
  };
  for (const match of text.matchAll(/<\/?(?:dl|dt|h3|a|dd)\b[^>]*>|[^<]+/giu)) {
    const token = match[0];
    if (!token.startsWith("<")) {
      if (capture) buffer += token;
      continue;
    }
    const closing = token.startsWith("</");
    const tag = /^<\/?([a-z0-9]+)/iu.exec(token)?.[1]?.toLowerCase();
    if (capture === "description" && !(tag === "dd" && closing)) finishDescription();
    if (tag === "dt") continue;
    if (tag === "h3" && !closing) { capture = "folder"; buffer = ""; }
    else if (tag === "h3" && closing && capture === "folder") { pendingFolder = decode(buffer).trim().slice(0, 240) || null; capture = null; }
    else if (tag === "dl" && !closing) {
      if (pendingFolder) folders.push(pendingFolder);
      pendingFolder = null;
      if (folders.length > IMPORT_LIMITS.depth) throw new ImportError("Bookmark folder nesting is too deep");
    } else if (tag === "dl" && closing) { folders.pop(); }
    else if (tag === "a" && !closing) {
      href = decode(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/iu.exec(token)?.slice(1).find(Boolean) ?? "");
      // Browsers embed each bookmark's icon in the export; only small validated rasters are kept.
      const rawIcon = /\sicon\s*=\s*(?:"(data:image\/[^"]*)"|'(data:image\/[^']*)')/iu.exec(token)?.slice(1).find(Boolean);
      icon = rawIcon && rawIcon.length <= MAX_IMPORTED_ICON_LENGTH ? safeCustomIconUrl(rawIcon) : "";
      capture = "anchor"; buffer = "";
    } else if (tag === "a" && closing && capture === "anchor") {
      try {
        const normalized = normalizeUrl(href, false);
        lastRecord = { title: recoverBookmarkTitle(decode(buffer), normalized.url), url: normalized.url, description: null, folderPath: [...folders], ...(icon ? { icon } : {}) };
        if (records.length >= IMPORT_LIMITS.bookmarks) throw new ImportError("Bookmark file contains too many bookmarks");
        records.push(lastRecord);
      } catch (error) {
        if (error instanceof ImportError) throw error;
        lastRecord = undefined;
      }
      capture = null;
    } else if (tag === "dd" && !closing) { finishDescription(); capture = "description"; buffer = ""; }
    else if (tag === "dd" && closing) finishDescription();
  }
  finishDescription();
  return records;
}

export interface ImportDestination {
  pageTitle: string;
  pageId?: string;
  source?: "manual" | "chrome";
  sourceId?: string | null;
}

export async function importRecords(
  records: ImportRecord[],
  destination: ImportDestination,
  duplicateStrategy: "skip" | "allow",
  database: AsterfoldDatabase = db,
): Promise<ImportSummary> {
  await ensureStarterWorkspace(database);
  if (records.length > IMPORT_LIMITS.bookmarks) throw new ImportError("Import contains too many bookmarks");
  let importNodes = records.length;
  for (const record of records) {
    if (record.folderPath.length > IMPORT_LIMITS.depth) throw new ImportError("Import folder nesting is too deep");
    importNodes += record.folderPath.length;
    if (importNodes > IMPORT_LIMITS.nodes) throw new ImportError("Import contains too many values");
  }
  const valid: Array<ImportRecord & { normalizedUrl: string; hostname: string }> = [];
  const invalid: ImportSummary["invalid"] = [];
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index]!;
    try {
      const normalized = normalizeUrl(record.url);
      valid.push({
        title: recoverBookmarkTitle(record.title, normalized.url),
        url: normalized.url,
        description: normalizeDescription(record.description),
        folderPath: record.folderPath.map((folder) => normalizeEntityTitle(folder, "Imported bookmarks")),
        normalizedUrl: normalized.normalizedUrl,
        hostname: normalized.hostname,
        ...(record.source !== undefined ? { source: record.source } : {}),
        ...(record.sourceId !== undefined ? { sourceId: record.sourceId } : {}),
        ...(record.folderSourceId !== undefined ? { folderSourceId: record.folderSourceId } : {}),
        ...(safeCustomIconUrl(record.icon) ? { icon: record.icon } : {}),
      });
    } catch (error) {
      invalid.push({ row: index + 1, reason: error instanceof Error ? error.message : "Invalid URL" });
    }
  }
  if (valid.length === 0 && records.length > 0) throw new ImportError("No valid bookmarks were found");
  return database.transaction("rw", [database.pages, database.boards, database.bookmarks, database.settings, database.wallpapers], async () => {
    let pageId = destination.pageId;
    const isChromeImport = destination.source === "chrome" || (valid.length > 0 && valid.every((r) => r.source === "chrome"));
    const chromeSourceId = destination.sourceId ?? "chrome";

    if (pageId) {
      const page = await database.pages.get(pageId);
      if (!page || page.deletedAt !== null) throw new ValidationError("Import destination Page not found");
      if (isChromeImport && (page.source !== "chrome" || !page.sourceId)) {
        await database.pages.update(pageId, { source: "chrome", sourceId: chromeSourceId, updatedAt: nowIso() });
      }
    } else if (isChromeImport) {
      const existingPages = (await database.pages.toArray()).filter((page) => page.deletedAt === null);
      const existingChromePage = existingPages.find((page) => page.source === "chrome" && (page.sourceId === chromeSourceId || page.sourceId === "chrome"));
      if (existingChromePage) {
        pageId = existingChromePage.id;
      } else {
        const allBoards = await database.boards.toArray();
        const chromeBoards = allBoards.filter((b) => b.deletedAt === null && b.source === "chrome");
        const chromeBoardPageIds = new Set(chromeBoards.map((b) => b.pageId));
        const candidatePage = existingPages.find((p) => chromeBoardPageIds.has(p.id));
        if (candidatePage) {
          pageId = candidatePage.id;
          await database.pages.update(pageId, { source: "chrome", sourceId: chromeSourceId, updatedAt: nowIso() });
        }
      }
    }

    if (!pageId) {
      const existingPages = (await database.pages.toArray()).filter((page) => page.deletedAt === null).sort((a, b) => compareRanks(a.position, b.position));
      pageId = createId();
      const timestamp = nowIso();
      const allocation = allocateBetween(existingPages, null, existingPages[0]?.id ?? null);
      const previousPositions = new Map(existingPages.map((page) => [page.id, page.position]));
      const rebalancedPages = allocation.scope
        .filter((page) => previousPositions.get(page.id) !== page.position)
        .map((page) => ({ ...page, updatedAt: timestamp, version: page.version + 1 }));
      if (rebalancedPages.length > 0) await database.pages.bulkPut(rebalancedPages);
      await assertCapacity(database, "pages", 1);
      await database.pages.add({
        id: pageId,
        userId: null,
        title: normalizeEntityTitle(destination.pageTitle, "Imported"),
        icon: "download",
        accent: null,
        position: allocation.position,
        isDefault: false,
        createdAt: timestamp,
        updatedAt: timestamp,
        deletedAt: null,
        deletedBatchId: null,
        version: 1,
        source: isChromeImport ? "chrome" : (destination.source ?? "manual"),
        sourceId: isChromeImport ? chromeSourceId : (destination.sourceId ?? null),
      });
    }

    interface FolderGroup {
      groupKey: string;
      title: string;
      source: "manual" | "chrome";
      folderSourceId: string | null;
      parentTitle: string | null;
      records: typeof valid;
    }

    const folderGroups = new Map<string, FolderGroup>();
    const addsToPage = destination.pageId !== undefined && !isChromeImport && duplicateStrategy === "skip";
    const alreadyOnPage = new Set<string>();
    if (addsToPage) {
      // One keyed read per Board: a cursor over many keys is far slower on large Pages.
      const pageBoards = await database.boards.where("pageId").equals(pageId).toArray();
      for (const board of pageBoards) {
        if (board.deletedAt !== null) continue;
        for (const bookmark of await database.bookmarks.where("boardId").equals(board.id).toArray()) {
          if (bookmark.deletedAt === null) alreadyOnPage.add(bookmark.normalizedUrl);
        }
      }
    }
    let skippedDuplicates = 0;
    for (const record of valid) {
      // Links the Page already has stay where the user put them, even if that is another Board.
      if (alreadyOnPage.has(record.normalizedUrl)) { skippedDuplicates += 1; continue; }
      const folderTitle = normalizeEntityTitle(record.folderPath.at(-1) ?? "", "Imported bookmarks");
      const isChromeFolder = record.source === "chrome" && record.folderSourceId !== undefined && record.folderSourceId !== null;
      const groupKey = isChromeFolder
        ? `chrome:${record.folderSourceId}`
        : folderPathId(record.folderPath);
      let group = folderGroups.get(groupKey);
      if (!group) {
        group = {
          groupKey,
          title: folderTitle,
          source: record.source ?? (isChromeImport ? "chrome" : "manual"),
          folderSourceId: record.folderSourceId ?? (isChromeFolder || record.source === "chrome" ? null : groupKey),
          parentTitle: record.folderPath.at(-2) ?? null,
          records: [],
        };
        folderGroups.set(groupKey, group);
      }
      group.records.push(record);
    }

    const existingBoards = (await database.boards.where("pageId").equals(pageId).toArray())
      .filter((board) => board.deletedAt === null)
      .sort((left, right) => compareRanks(left.position, right.position));

    // "Docs" from two different folders would be two Boards nobody can tell apart.
    const titleUses = new Map<string, number>();
    for (const group of folderGroups.values()) titleUses.set(group.title, (titleUses.get(group.title) ?? 0) + 1);
    for (const group of folderGroups.values()) {
      if (group.source === "manual" && group.parentTitle && titleUses.get(group.title)! > 1) {
        group.title = normalizeEntityTitle(`${group.parentTitle} / ${group.title}`.slice(0, MAX_TITLE_LENGTH), group.title);
      }
    }

    const boardByGroupKey = new Map<string, Board>();
    const missingGroups: FolderGroup[] = [];
    const boardsToUpdate: Board[] = [];

    for (const group of folderGroups.values()) {
      let matchedBoard: Board | undefined;
      if (group.source === "chrome" && group.folderSourceId) {
        matchedBoard = existingBoards.find((b) => b.source === "chrome" && b.sourceId === group.folderSourceId);
        if (!matchedBoard) {
          matchedBoard = existingBoards.find((b) => !b.sourceId && b.title === group.title);
          if (matchedBoard) {
            matchedBoard.source = "chrome";
            matchedBoard.sourceId = group.folderSourceId;
            matchedBoard.updatedAt = nowIso();
            matchedBoard.version += 1;
            boardsToUpdate.push(matchedBoard);
          }
        }
      } else {
        matchedBoard = existingBoards.find((b) => b.sourceId === group.folderSourceId)
          ?? existingBoards.find((b) => !b.sourceId && b.title === group.title);
        if (matchedBoard && !matchedBoard.sourceId) {
          matchedBoard.sourceId = group.folderSourceId;
          matchedBoard.updatedAt = nowIso();
          matchedBoard.version += 1;
          boardsToUpdate.push(matchedBoard);
        }
      }

      if (matchedBoard) {
        boardByGroupKey.set(group.groupKey, matchedBoard);
      } else {
        missingGroups.push(group);
      }
    }

    if (boardsToUpdate.length > 0) {
      await database.boards.bulkPut(boardsToUpdate);
    }

    const boardAllocation = allocateManyAtEnd(existingBoards, missingGroups.length);
    const previousBoardPositions = new Map(existingBoards.map((board) => [board.id, board.position]));
    const boardTimestamp = nowIso();
    const rebalancedBoards = boardAllocation.scope
      .filter((board) => previousBoardPositions.get(board.id) !== board.position)
      .map((board) => ({ ...board, updatedAt: boardTimestamp, version: board.version + 1 }));
    if (rebalancedBoards.length > 0) await database.boards.bulkPut(rebalancedBoards);

    const newBoards = missingGroups.map((group, index): Board => ({
      id: createId(),
      userId: null,
      pageId,
      title: group.title,
      icon: "folder",
      accent: null,
      position: boardAllocation.positions[index]!,
      collapsed: false,
      layout: "list",
      bookmarkColumns: "auto",
      gridColumn: 1,
      gridRow: 0,
      gridSpan: 3,
      createdAt: boardTimestamp,
      updatedAt: boardTimestamp,
      deletedAt: null,
      deletedBatchId: null,
      version: 1,
      source: group.source,
      sourceId: group.folderSourceId,
    }));
    await assertCapacity(database, "boards", newBoards.length);
    if (newBoards.length > 0) await database.boards.bulkAdd(newBoards);

    for (let i = 0; i < missingGroups.length; i += 1) {
      boardByGroupKey.set(missingGroups[i]!.groupKey, newBoards[i]!);
    }

    let imported = 0;
    for (const group of folderGroups.values()) {
      const board = boardByGroupKey.get(group.groupKey);
      if (!board) throw new ImportError("Import destination Board could not be allocated");
      const current = (await database.bookmarks.where("boardId").equals(board.id).toArray()).filter((bookmark) => bookmark.deletedAt === null);
      const existingBySourceId = new Map<string, Bookmark>();
      const existingByUrl = new Map<string, Bookmark>();
      for (const b of current) {
        if (b.sourceId) existingBySourceId.set(b.sourceId, b);
        existingByUrl.set(b.normalizedUrl, b);
      }
      const toUpdate: Bookmark[] = [];
      const accepted: typeof group.records = [];
      for (const record of group.records) {
        const matchBySource = record.sourceId ? existingBySourceId.get(record.sourceId) : undefined;
        const matchByUrl = existingByUrl.get(record.normalizedUrl);
        const matched = matchBySource ?? (duplicateStrategy === "skip" ? matchByUrl : undefined);
        if (matched) {
          if (record.sourceId && !matched.sourceId) {
            matched.sourceId = record.sourceId;
            if (record.source) matched.source = record.source;
            matched.updatedAt = nowIso();
            matched.version += 1;
            toUpdate.push(matched);
            existingBySourceId.set(record.sourceId, matched);
          }
          skippedDuplicates += 1;
        } else {
          accepted.push(record);
          if (record.sourceId) existingBySourceId.set(record.sourceId, {} as Bookmark);
          existingByUrl.set(record.normalizedUrl, {} as Bookmark);
        }
      }
      if (toUpdate.length > 0) await database.bookmarks.bulkPut(toUpdate);
      const timestamp = nowIso();
      const allocation = allocateManyAtEnd(current, accepted.length);
      const previousPositions = new Map(current.map((bookmark) => [bookmark.id, bookmark.position]));
      const rebalancedBookmarks = allocation.scope
        .filter((bookmark) => previousPositions.get(bookmark.id) !== bookmark.position)
        .map((bookmark) => ({ ...bookmark, updatedAt: timestamp, version: bookmark.version + 1 }));
      if (rebalancedBookmarks.length > 0) await database.bookmarks.bulkPut(rebalancedBookmarks);
      if (accepted.length > 0) {
        await assertCapacity(database, "bookmarks", accepted.length);
        await database.bookmarks.bulkAdd(accepted.map((record, index) => ({
          id: createId(), userId: null, boardId: board.id, title: record.title, url: record.url,
          normalizedUrl: record.normalizedUrl, hostname: record.hostname, description: record.description,
          faviconUrl: null, customIcon: record.icon ?? null, position: allocation.positions[index]!, openMode: "current" as const, pinned: false,
          createdAt: timestamp, updatedAt: timestamp, deletedAt: null, deletedBatchId: null, version: 1,
          source: record.source ?? "manual",
          sourceId: record.sourceId ?? null,
        })));
      }
      imported += accepted.length;
    }
    await database.settings.update("app", { activePageId: pageId, updatedAt: nowIso() });
    return { imported, skippedDuplicates, invalid };
  });
}

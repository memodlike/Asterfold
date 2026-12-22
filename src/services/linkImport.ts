import { recoverBookmarkTitle } from "../domain/bookmarkNaming";
import { ImportError } from "../domain/errors";
import { IMPORT_LIMITS } from "../domain/importLimits";
import { readLinkLine } from "../domain/linkText";
import type { AsterfoldBackup } from "../domain/schemas";
import { isSafeOpenUrl } from "../domain/urls";
import { assertNoPrototypeKeys, parseBackup, parseNetscapeHtml, type ImportRecord } from "./exportImport";

export type ParsedImport =
  | { kind: "backup"; backup: AsterfoldBackup }
  | { kind: "records"; records: ImportRecord[] };

type Json = Record<string, unknown>;

const MAX_FOLDER_TITLE = 240;
const MAX_DESCRIPTION = 2_000;
/** First headings that only name the file; the sections below them are the real folders. */
const DOCUMENT_HEADING = /^(?:arc data export|asterfold bookmarks)$/iu;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const folder = (value: unknown, fallback: string): string => asText(value).slice(0, MAX_FOLDER_TITLE) || fallback;

function pushRecord(records: ImportRecord[], link: { url: string; title: string | null; description?: string | null }, folderPath: string[]): void {
  if (!isSafeOpenUrl(link.url)) return;
  if (records.length >= IMPORT_LIMITS.bookmarks) throw new ImportError("Import contains too many bookmarks");
  records.push({
    title: recoverBookmarkTitle(link.title, link.url),
    url: link.url,
    description: link.description?.slice(0, MAX_DESCRIPTION) || null,
    folderPath,
  });
}

/** Toby: `{ lists: [{ title, cards }] }`, `{ groups: [{ name, lists }] }` or a bare array of lists. */
function parseToby(raw: unknown): ImportRecord[] {
  const records: ImportRecord[] = [];
  const readLists = (lists: unknown, parents: string[]): void => {
    for (const list of asArray(lists)) {
      if (!isObject(list)) continue;
      const path = [...parents, folder(list.title, "Toby")];
      for (const card of asArray(list.cards)) {
        if (!isObject(card)) continue;
        pushRecord(records, {
          url: asText(card.url),
          title: asText(card.customTitle) || asText(card.title) || null,
          description: asText(card.customDescription) || null,
        }, path);
      }
    }
  };
  if (Array.isArray(raw)) readLists(raw, []);
  else if (isObject(raw)) {
    readLists(raw.lists, []);
    const groups = asArray(raw.groups).filter(isObject);
    for (const group of groups) readLists(group.lists, groups.length > 1 ? [folder(group.name, "Toby")] : []);
  }
  return records;
}

/** Arc's `StorableSidebar.json`: arrays that alternate an id with the object that carries it. */
function parseArcSidebar(raw: Json): ImportRecord[] {
  const records: ImportRecord[] = [];
  const sidebar = isObject(raw.sidebar) ? raw.sidebar : {};
  for (const container of asArray(sidebar.containers).filter(isObject)) {
    const items = new Map<string, Json>();
    for (const item of asArray(container.items)) if (isObject(item) && typeof item.id === "string") items.set(item.id, item);
    const visited = new Set<string>();
    const walk = (id: unknown, path: string[]): void => {
      if (typeof id !== "string" || visited.has(id)) return;
      const item = items.get(id);
      if (!item) return;
      visited.add(id);
      if (path.length > IMPORT_LIMITS.depth) throw new ImportError("Import folder nesting is too deep");
      const data = isObject(item.data) ? item.data : {};
      if (isObject(data.tab)) {
        pushRecord(records, { url: asText(data.tab.savedURL), title: asText(item.title) || asText(data.tab.savedTitle) || null }, path);
      }
      const isRoot = isObject(data.itemContainer) || typeof data.itemContainer === "string";
      const isSplit = isObject(data.splitView);
      const next = isRoot || isSplit || !asText(item.title) || isObject(data.tab) ? path : [...path, folder(item.title, "Arc")];
      for (const child of asArray(item.childrenIds)) walk(child, next);
    };
    for (const id of asArray(container.topAppsContainerIDs)) walk(id, ["Favorites"]);
    let unnamed = 0;
    for (const space of asArray(container.spaces).filter(isObject)) {
      const name = folder(space.title, `Space ${unnamed += 1}`);
      const ids = asArray(space.containerIDs);
      const today = ids[ids.indexOf("unpinned") + 1];
      for (const id of ids) {
        if (id === "pinned" || id === "unpinned") continue;
        walk(id, ids.includes("unpinned") && id === today ? [name, "Today"] : [name]);
      }
    }
  }
  return records;
}

function indentOf(line: string): number {
  return (/^[ \t]*/u.exec(line)?.[0] ?? "").replaceAll("\t", "    ").length;
}

/**
 * Plain text and Markdown. Headings and parent list items become folders, blank lines split an
 * unnamed OneTab export into its tab groups, and every link keeps the name written next to it.
 * `plainHeadings` also accepts a bare line right above a list of links as the name of that list.
 */
export function parseLinkText(text: string, { plainHeadings = false }: { plainHeadings?: boolean } = {}): ImportRecord[] {
  const lines = text.replace(/^\uFEFF/u, "").split(/\r\n?|\n/u);
  const records: ImportRecord[] = [];
  const headings: Array<{ level: number; title: string }> = [];
  let bullets: Array<{ indent: number; title: string }> = [];
  let plain: string | null = null;
  let oneTabGroup = 0;
  let oneTabBreak = true;
  let sawContent = false;
  const oneTab = lines.filter((line) => /^https?:\/\/\S+ \| /iu.test(line)).length * 2 > lines.filter((line) => line.trim()).length;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (!line.trim()) {
      oneTabBreak = true;
      plain = null;
      continue;
    }
    const links = readLinkLine(line);
    const heading = links.length === 0 ? /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/u.exec(line) : null;
    if (heading) {
      const level = heading[1]!.length;
      const title = heading[2]!.replace(/\\([\\#*_`[\]()<>])/gu, "$1").slice(0, MAX_FOLDER_TITLE);
      bullets = [];
      plain = null;
      while (headings.length > 0 && headings.at(-1)!.level >= level) headings.pop();
      if (sawContent || !DOCUMENT_HEADING.test(title)) headings.push({ level, title });
      sawContent = true;
      continue;
    }
    sawContent = true;
    const bullet = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/u.exec(line);
    const indent = indentOf(line);
    while (bullets.length > 0 && bullets.at(-1)!.indent >= indent) bullets.pop();
    if (links.length === 0) {
      if (bullet) {
        const name = bullet[1]!.replace(/\\([\\#*_`[\]()<>])/gu, "$1").trim().slice(0, MAX_FOLDER_TITLE);
        if (name) bullets.push({ indent, title: name });
        if (bullets.length > IMPORT_LIMITS.depth) throw new ImportError("Import folder nesting is too deep");
      } else if (plainHeadings && readLinkLine(lines[index + 1] ?? "").length > 0) {
        plain = line.trim().replace(/:$/u, "").slice(0, MAX_FOLDER_TITLE) || null;
      }
      continue;
    }
    if (oneTab && oneTabBreak) oneTabGroup += 1;
    oneTabBreak = false;
    const path = [...headings.map((item) => item.title), ...bullets.map((item) => item.title), ...(plain ? [plain] : [])];
    const folderPath = path.length > 0 ? path : oneTab ? [`OneTab ${oneTabGroup}`] : [];
    for (const link of links) pushRecord(records, link, folderPath);
  }
  return records;
}

/** How many different Boards the records would fill. */
export function countSections(records: readonly ImportRecord[]): number {
  return new Set(records.map((record) => JSON.stringify(record.folderPath))).size;
}

function parseJson(text: string): ParsedImport | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return null;
  }
  assertNoPrototypeKeys(raw);
  if (isObject(raw) && isObject(raw.sidebar)) return { kind: "records", records: parseArcSidebar(raw) };
  if (Array.isArray(raw) || (isObject(raw) && (Array.isArray(raw.lists) || Array.isArray(raw.groups)))) {
    return { kind: "records", records: parseToby(raw) };
  }
  return { kind: "backup", backup: parseBackup(text) };
}

/** Recognises a file by what is inside it: Asterfold backup, browser export, Toby, Arc, OneTab, Markdown or plain links. */
export function parseImport(text: string): ParsedImport {
  if (new Blob([text]).size > IMPORT_LIMITS.fileBytes) throw new ImportError("Import file must be 128 MB or smaller");
  const start = text.replace(/^\uFEFF/u, "").trimStart().slice(0, 2_000);
  if (/^[{[]/u.test(start)) {
    const json = parseJson(text.replace(/^\uFEFF/u, ""));
    if (json) return json;
    if (start.startsWith("{")) throw new ImportError("The selected file is not valid JSON");
  }
  if (/<!doctype\s+(?:netscape|html)|<(?:dl|dt|html)\b/iu.test(start)) return { kind: "records", records: parseNetscapeHtml(text) };
  return { kind: "records", records: parseLinkText(text, { plainHeadings: true }) };
}

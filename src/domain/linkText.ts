import { parseSafeNavigationUrl } from "./urls";

/** A link found in plain text together with the name its author gave it, when there is one. */
export interface TextLink {
  url: string;
  title: string | null;
  description: string | null;
}

const MAX_CONTEXT = 2_500;

function trimProsePunctuation(candidate: string): string {
  const excess = new Map<string, number>(([["(", ")"], ["[", "]"], ["{", "}"]] as const)
    .map(([opening, closing]) => [closing, candidate.split(closing).length - candidate.split(opening).length]));
  let end = candidate.length;
  while (end > 0) {
    const character = candidate[end - 1]!;
    if (/[.,;:!?]/u.test(character)) end -= 1;
    else if ((excess.get(character) ?? 0) > 0) {
      excess.set(character, excess.get(character)! - 1);
      end -= 1;
    } else break;
  }
  return candidate.slice(0, end);
}

function parseStandaloneUrl(candidate: string): string {
  try {
    return parseSafeNavigationUrl(candidate);
  } catch {
    return parseSafeNavigationUrl(trimProsePunctuation(candidate));
  }
}

const unescapeMarkdown = (value: string): string => value.replace(/\\([\\#*_`[\]()<>])/gu, "$1");

/** Reads the `[label]` that ends right before `end`, honouring nested and escaped brackets. */
function markdownLabel(line: string, end: number): string | null {
  let depth = 0;
  for (let index = end; index >= 0; index -= 1) {
    if (line[index - 1] === "\\") continue;
    if (line[index] === "]") depth += 1;
    else if (line[index] === "[") {
      depth -= 1;
      if (depth === 0) return unescapeMarkdown(line.slice(index + 1, end)).trim() || null;
    }
  }
  return null;
}

/**
 * Finds every safe HTTP(S) link of one line and the name written next to it:
 * `[Name](url) — note`, `url | Name` (OneTab) and `Name<tab>url` / `url<tab>Name` (spreadsheets).
 */
export function readLinkLine(line: string): TextLink[] {
  const trimmedLine = line.trim();
  const links: TextLink[] = [];
  // Require a text boundary, so an HTTP substring inside an unsafe scheme is not extracted.
  // A Markdown label such as [https://a](https://b) must not swallow its target.
  const scanLine = line.replaceAll("](", "] (");
  for (const match of scanLine.matchAll(/(?<=^|[\s<>([{'"`])https?:\/\/[^\s<>"'`]+/giu)) {
    const raw = match[0];
    // Bounded context, so a single huge line stays linear.
    const before = scanLine.slice(Math.max(0, match.index - MAX_CONTEXT), match.index);
    const after = scanLine.slice(match.index + raw.length, match.index + raw.length + MAX_CONTEXT);
    const isTarget = /\] \(<?$/u.test(before);
    try {
      let url: string;
      // A line that is exactly one URL is kept intact when valid: trailing "!" or ")" may be part of it.
      if (raw === trimmedLine) url = parseStandaloneUrl(raw);
      else {
        const candidate = trimProsePunctuation(raw);
        url = parseSafeNavigationUrl(isTarget ? candidate.replace(/\\([\\()])/gu, "$1") : candidate);
      }
      let title: string | null = null;
      let description: string | null = null;
      if (isTarget) {
        title = markdownLabel(before, before.lastIndexOf("]"));
        const note = /^\)?\s+—\s+(.+)$/u.exec(after)?.[1];
        if (note && !/https?:\/\//iu.test(note)) description = unescapeMarkdown(note).trim() || null;
      } else if (!before.trim()) {
        title = /^\s+\|\s+(.+)$/u.exec(after)?.[1]?.trim() ?? /^\t+([^\t]+)/u.exec(after)?.[1]?.trim() ?? null;
      } else if (!after.trim()) {
        title = /^([^\t]*[^\s\t][^\t]*)\t+$/u.exec(before)?.[1]?.trim() ?? null;
      }
      links.push({ url, title, description });
    } catch {
      // An unsafe candidate is dropped; the caller decides what a line without links means.
    }
  }
  return links;
}

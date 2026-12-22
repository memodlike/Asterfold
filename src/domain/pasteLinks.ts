import { recoverBookmarkTitle } from "./bookmarkNaming";
import { readLinkLine } from "./linkText";
import { normalizeUrl } from "./urls";

export const MAX_PASTE_TEXT_LENGTH = 100_000;
export const MAX_PASTE_URLS = 200;

export interface PastedLinks {
  urls: string[];
  items: { url: string; title: string }[];
  duplicate: number;
  invalid: number;
}

/**
 * True for a whole export rather than a few links: several headings, several OneTab groups or more
 * links than one Board takes at once. Those open the import preview, which keeps their sections.
 */
export function looksLikeExport(text: string): boolean {
  const links = text.match(/https?:\/\//giu)?.length ?? 0;
  if (links < 2) return false;
  return links > MAX_PASTE_URLS
    || (text.match(/^ {0,3}#{1,6}[ \t]+\S/gmu)?.length ?? 0) > 1
    || /^https?:\/\/\S+ \| .*\r?\n[ \t]*\r?\n(?:[ \t]*\r?\n)*https?:\/\/\S+ \| /imu.test(text);
}

export function analyzePastedLinks(text: string, existingUrls: readonly string[] = []): PastedLinks {
  const result: PastedLinks = { urls: [], items: [], duplicate: 0, invalid: 0 };
  if (text.length > MAX_PASTE_TEXT_LENGTH) return result;
  const seen = new Set(existingUrls);
  for (const line of text.split(/\r\n?|\n/u)) {
    if (!line.trim()) continue;
    const links = readLinkLine(line);
    const lineUrls = new Set<string>();
    for (const { url, title } of links) {
      const normalized = normalizeUrl(url).normalizedUrl;
      if (lineUrls.has(normalized)) continue;
      lineUrls.add(normalized);
      result.urls.push(url);
      if (seen.has(normalized)) result.duplicate += 1;
      else {
        seen.add(normalized);
        result.items.push({ url, title: recoverBookmarkTitle(title, url) });
      }
      if (result.urls.length === MAX_PASTE_URLS) return result;
    }
    if (links.length === 0) result.invalid += 1;
  }
  return result;
}

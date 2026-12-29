import { decodeHtml, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

const PRIMARY_PAGES = [
  "https://www.futurepedia.io/",
  "https://www.futurepedia.io/ai-tools",
  "https://theresanaiforthat.com/",
  "https://www.toolify.ai/",
];

const FALLBACK_PAGES = ["https://www.futuretools.io/", "https://www.futuretools.io/tools"];

function candidate(name: string, url: string, description: string, heat: number): RawCandidate | null {
  const safe = safeHttpUrl(url);
  if (!name.trim() || !safe) return null;
  return {
    name: name.trim().slice(0, 80),
    url: safe,
    sourceUrl: safe,
    source: "AI 工具目录",
    description: `${description || name} AI tool directory`.trim(),
    stars: null,
    heat,
    language: null,
    publishedAt: new Date().toISOString(),
    topics: ["ai", "directory", "productivity"],
    openSourceHint: false,
  };
}

function parseFutureTools(html: string): RawCandidate[] {
  const items: RawCandidate[] = [];
  const seen = new Set<string>();
  for (const match of html.matchAll(/href="(\/tools\/[^"]+)"/gi)) {
    const path = match[1];
    if (!path || seen.has(path)) continue;
    seen.add(path);
    const slug = path.split("/").filter(Boolean).at(-1) ?? "";
    const name = decodeHtml(slug.replace(/-[a-z0-9]{4,}$/i, "").replace(/-/g, " "));
    const item = candidate(name, `https://www.futuretools.io${path}`, `${name} AI tool`, Math.max(10, 48 - items.length));
    if (item) items.push(item);
    if (items.length >= 16) break;
  }
  return items;
}

function parseDirectoryHtml(html: string, base: string): RawCandidate[] {
  const items: RawCandidate[] = [];
  const seen = new Set<string>();
  const patterns = [
    /href="(\/tool\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
    /href="(\/ai\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
    /href="(https?:\/\/[^"]+\/tool\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
  ];
  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) {
      const href = match[1] ?? "";
      const name = decodeHtml(match[2] ?? "");
      const url = href.startsWith("http") ? href : new URL(href, base).toString();
      if (!name || name.length < 2 || seen.has(url)) continue;
      seen.add(url);
      const item = candidate(name, url, `${name} AI tool`, Math.max(10, 46 - items.length));
      if (item) items.push(item);
      if (items.length >= 16) return items;
    }
  }
  return items;
}

async function readPages(pages: string[], parser: (html: string, page: string) => RawCandidate[]): Promise<RawCandidate[]> {
  const errors: string[] = [];
  for (const page of pages) {
    try {
      const html = await fetchText(page, { timeoutMs: 10_000 });
      if (/just a moment|cf-browser-verification|attention required/i.test(html)) {
        errors.push(`${new URL(page).host} blocked`);
        continue;
      }
      const items = parser(html, page);
      if (items.length > 0) return items;
      errors.push(`${new URL(page).host} returned no tools`);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(errors[0] || "AI directory pages unavailable");
}

async function enrichFutureTools(items: RawCandidate[]): Promise<RawCandidate[]> {
  const enriched: RawCandidate[] = [];
  for (const item of items.slice(0, 10)) {
    try {
      const html = await fetchText(item.url, { timeoutMs: 8_000 });
      const title = decodeHtml(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/^Future Tools\s*-\s*/i, "");
      const description = decodeHtml(html.match(/name="description" content="([^"]*)"/i)?.[1] ?? "");
      enriched.push({
        ...item,
        name: (title || item.name).slice(0, 80),
        description: `${description || item.description} AI tool`,
      });
    } catch {
      enriched.push(item);
    }
  }
  return enriched.length > 0 ? enriched : items;
}

export async function collectAiDirectories(): Promise<RawCandidate[]> {
  const errors: string[] = [];
  try {
    return await readPages(PRIMARY_PAGES, parseDirectoryHtml);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  try {
    const items = await readPages(FALLBACK_PAGES, (html) => parseFutureTools(html));
    return enrichFutureTools(items);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  throw new Error(errors.join("; ") || "AI tool directories unavailable");
}

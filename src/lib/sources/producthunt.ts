import { decodeHtml, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

function extractTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return decodeHtml(match?.[1] ?? "");
}

function extractLink(block: string): string | null {
  const matches = [...block.matchAll(/<link\b([^>]*)\/?>/gi)];
  for (const match of matches) {
    const attrs = match[1] ?? "";
    const href = attrs.match(/href="([^"]+)"/i)?.[1];
    const rel = attrs.match(/rel="([^"]+)"/i)?.[1] ?? "alternate";
    if (href && (rel === "alternate" || !attrs.includes("rel="))) {
      return safeHttpUrl(href);
    }
  }
  return null;
}

export async function collectProductHunt(): Promise<RawCandidate[]> {
  const xml = await fetchText("https://www.producthunt.com/feed", {
    timeoutMs: 12_000,
    headers: { accept: "application/atom+xml, application/rss+xml, text/xml" },
  });
  const entries = xml.split(/<entry\b/i).slice(1);
  const items: RawCandidate[] = [];
  entries.forEach((entry, index) => {
    const name = extractTag(entry, "title");
    const link = extractLink(entry);
    if (!name || !link) return;
    const content = (extractTag(entry, "content") || extractTag(entry, "summary"))
      .replace(/\bDiscussion\b/gi, "")
      .replace(/\bLink\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    const published = extractTag(entry, "published") || extractTag(entry, "updated") || new Date().toISOString();
    items.push({
      name,
      url: link,
      sourceUrl: link,
      source: "Product Hunt",
      description: content,
      stars: null,
      heat: Math.max(10, 80 - index * 3),
      language: null,
      publishedAt: published,
      topics: [],
      openSourceHint: /github\.com|open source/i.test(`${content} ${link}`),
    });
  });
  if (items.length === 0) throw new Error("Product Hunt feed returned no items");
  return items;
}

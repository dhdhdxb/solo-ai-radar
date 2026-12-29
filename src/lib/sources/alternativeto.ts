import { decodeHtml, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

const PAGES = [
  "https://alternativeto.net/browse/new/",
  "https://alternativeto.net/",
];

function parseApps(html: string): RawCandidate[] {
  const items: RawCandidate[] = [];
  const seen = new Set<string>();
  const pattern = /href="(\/software\/[^"/]+\/about\/?)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(pattern)) {
    const path = match[1];
    const name = decodeHtml(match[2] ?? "");
    const url = safeHttpUrl(`https://alternativeto.net${path}`);
    if (!url || !name || name.length < 2 || seen.has(url)) continue;
    seen.add(url);
    items.push({
      name: name.slice(0, 80),
      url,
      sourceUrl: url,
      source: "AlternativeTo",
      description: "可以在这个替代软件目录里，查看它能换成哪些相近的选择。",
      stars: null,
      heat: Math.max(10, 40 - items.length),
      language: null,
      publishedAt: new Date().toISOString(),
      topics: ["software", "alternative", "productivity"],
      openSourceHint: false,
    });
    if (items.length >= 20) break;
  }
  return items;
}

export async function collectAlternativeTo(): Promise<RawCandidate[]> {
  const errors: string[] = [];
  for (const page of PAGES) {
    try {
      const html = await fetchText(page, {
        timeoutMs: 10_000,
        headers: {
          accept: "text/html",
          "user-agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
      });
      const items = parseApps(html);
      if (items.length > 0) return items;
      errors.push(`${page} had no apps`);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(errors.join("; ") || "AlternativeTo unavailable");
}

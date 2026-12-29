import { fetchJson } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

type AlgoliaHit = {
  objectID: string;
  title?: string;
  url?: string | null;
  points?: number | null;
  created_at?: string;
  story_text?: string | null;
};

type AlgoliaResponse = { hits?: AlgoliaHit[] };

function toCandidate(hit: AlgoliaHit): RawCandidate | null {
  const rawTitle = (hit.title ?? "").trim();
  const title = rawTitle.replace(/^Show HN:\s*/i, "").trim();
  if (!title) return null;
  const discussion = `https://news.ycombinator.com/item?id=${hit.objectID}`;
  const url = safeHttpUrl(hit.url ?? "") ?? discussion;
  const head = title.split(/\s[-–—:|]\s/)[0]?.trim() || title;
  const name = head.length <= 72 ? head : head.slice(0, 72).replace(/\s+\S*$/, "").trim() || head.slice(0, 72);
  return {
    name,
    url,
    sourceUrl: discussion,
    source: "Hacker News",
    description: rawTitle,
    stars: null,
    heat: (hit.points ?? 0) * 8,
    language: null,
    publishedAt: hit.created_at ?? new Date().toISOString(),
    topics: [],
    openSourceHint: /github\.com/i.test(url),
  };
}

export async function collectHackerNews(): Promise<RawCandidate[]> {
  const endpoints = [
    "https://hn.algolia.com/api/v1/search_by_date?tags=show_hn&hitsPerPage=40",
    "https://hn.algolia.com/api/v1/search?tags=show_hn&hitsPerPage=20",
  ];
  const pages = await Promise.all(
    endpoints.map((endpoint) => fetchJson<AlgoliaResponse>(endpoint, { timeoutMs: 12_000 })),
  );
  const items: RawCandidate[] = [];
  for (const page of pages) {
    for (const hit of page.hits ?? []) {
      const candidate = toCandidate(hit);
      if (candidate) items.push(candidate);
    }
  }
  if (items.length === 0) throw new Error("Hacker News returned no items");
  return items;
}

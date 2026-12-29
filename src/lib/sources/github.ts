import { decodeHtml, fetchJson, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { parseCompactCount, safeHttpUrl } from "../urls";

type SearchResponse = {
  items?: Array<{
    full_name: string;
    html_url: string;
    description: string | null;
    stargazers_count: number;
    language: string | null;
    created_at: string;
    pushed_at?: string;
    archived?: boolean;
    topics?: string[];
    homepage?: string | null;
  }>;
  message?: string;
};

function parseCount(value: string | undefined): number {
  return parseCompactCount(value);
}

function starCountFromArticle(article: string): number {
  const block = article.match(/href="\/[^"]+\/stargazers"[\s\S]*?<\/a>/i)?.[0] ?? "";
  const text = block.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const match = text.match(/([\d,.]+)\s*([kKmM])?\s*$/);
  return parseCount(match ? `${match[1]}${match[2] ?? ""}` : undefined);
}

function parseTrending(html: string): RawCandidate[] {
  const articles = html.split(/<article\b/i).slice(1);
  const items: RawCandidate[] = [];
  for (const article of articles) {
    const repo = article.match(/<h2\b[\s\S]*?href="\/([^"/]+\/[^"/?#]+)"/i);
    if (!repo) continue;
    const fullName = repo[1];
    if (fullName.split("/").length !== 2) continue;
    if (fullName.startsWith("sponsors/") || fullName.startsWith("topics/")) continue;
    if (/archived|public archive/i.test(article)) continue;
    const descMatch = article.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
    const langMatch = article.match(/itemprop="programmingLanguage">([^<]+)/);
    const starsToday = article.match(/([\d,.]+)\s*([kKmM])?\s+stars today/i);
    const stars = starCountFromArticle(article);
    const description = decodeHtml(descMatch?.[1] ?? "");
    items.push({
      name: fullName.split("/")[1] ?? fullName,
      url: `https://github.com/${fullName}`,
      sourceUrl: `https://github.com/trending`,
      source: "GitHub",
      description,
      stars: stars || null,
      heat: stars + parseCount(starsToday ? `${starsToday[1]}${starsToday[2] ?? ""}` : undefined) * 10,
      language: langMatch?.[1]?.trim() ?? null,
      publishedAt: new Date().toISOString(),
      topics: [],
      openSourceHint: true,
      archived: false,
    });
  }
  return items;
}

async function fetchTrending(): Promise<RawCandidate[]> {
  const pages = [
    "https://github.com/trending?since=daily",
    "https://github.com/trending?since=weekly",
  ];
  const collected: RawCandidate[] = [];
  for (const page of pages) {
    const html = await fetchText(page, {
      timeoutMs: 12_000,
      headers: { accept: "text/html" },
    });
    collected.push(...parseTrending(html));
  }
  return collected;
}

async function fetchSearch(): Promise<RawCandidate[]> {
  const since = new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const queries = [
    `ai OR llm OR agent created:>${since} stars:>15 archived:false`,
    `video OR design OR productivity OR editor created:>${since} stars:>10 archived:false`,
  ];
  const collected: RawCandidate[] = [];
  for (const q of queries) {
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=15`;
    const data = await fetchJson<SearchResponse>(url, {
      timeoutMs: 12_000,
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
      },
    });
    if (data.message) throw new Error(data.message);
    for (const repo of data.items ?? []) {
      if (repo.archived) continue;
      const homepage = safeHttpUrl(repo.homepage ?? "");
      const homepageHost = homepage ? new URL(homepage).hostname.replace(/^www\./, "") : "";
      const usableHomepage =
        homepage && !["x.com", "twitter.com", "github.com"].includes(homepageHost) ? homepage : repo.html_url;
      collected.push({
        name: repo.full_name.split("/")[1] ?? repo.full_name,
        url: usableHomepage,
        sourceUrl: repo.html_url,
        source: "GitHub",
        description: repo.description ?? "",
        stars: repo.stargazers_count,
        heat: repo.stargazers_count,
        language: repo.language,
        publishedAt: repo.created_at,
        topics: repo.topics ?? [],
        openSourceHint: true,
        archived: Boolean(repo.archived),
        pushedAt: repo.pushed_at,
      });
    }
  }
  return collected;
}

export async function collectGitHub(): Promise<RawCandidate[]> {
  const results = await Promise.allSettled([fetchTrending(), fetchSearch()]);
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") items.push(...result.value);
    else errors.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
  }
  if (items.length === 0) {
    throw new Error(errors.join("; ") || "GitHub returned no items");
  }
  return items;
}

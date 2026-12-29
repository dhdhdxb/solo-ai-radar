import { fetchJson } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

type AppleRss = {
  feed?: {
    results?: Array<{
      id?: string;
      name?: string;
      artistName?: string;
      url?: string;
      releaseDate?: string;
    }>;
  };
};

type ItunesApp = {
  trackId?: number;
  trackName?: string;
  trackViewUrl?: string;
  description?: string;
  primaryGenreName?: string;
  genres?: string[];
  averageUserRating?: number;
  userRatingCount?: number;
  formattedPrice?: string;
  releaseDate?: string;
  artistName?: string;
};

type ItunesResponse = { results?: ItunesApp[] };

const SEARCH_TERMS = [
  "AI assistant",
  "AI video editor",
  "AI image generator",
  "AI photo editor",
  "AI writing",
  "video editor",
  "design canvas",
  "productivity notes",
  "podcast editor",
];

const RSS_FEEDS = [
  "https://rss.marketingtools.apple.com/api/v2/us/apps/top-free/50/apps.json",
  "https://rss.marketingtools.apple.com/api/v2/us/apps/top-paid/25/apps.json",
  "https://rss.applemarketingtools.com/api/v2/us/apps/top-free/50/apps.json",
];

function toCandidate(app: ItunesApp, heatBoost = 0): RawCandidate | null {
  const name = app.trackName?.trim();
  const url = safeHttpUrl(app.trackViewUrl ?? "");
  if (!name || !url) return null;
  const genre = app.primaryGenreName || app.genres?.[0] || "App Store";
  const ratingCount = app.userRatingCount ?? 0;
  return {
    name: name.slice(0, 80),
    url: url.split("?")[0] ?? url,
    sourceUrl: url.split("?")[0] ?? url,
    source: "App Store",
    description: `${app.description ?? name} ${genre} ${app.artistName ?? ""}`.trim(),
    stars: null,
    heat: Math.round((app.averageUserRating ?? 0) * 10) + Math.min(80, Math.log10(ratingCount + 1) * 18) + heatBoost,
    language: `iOS · ${genre}${app.formattedPrice ? ` · ${app.formattedPrice}` : ""}`,
    publishedAt: app.releaseDate ?? new Date().toISOString(),
    topics: [genre, "iOS", "App Store"],
    openSourceHint: false,
  };
}

async function lookupApps(ids: string[]): Promise<ItunesApp[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  const found: ItunesApp[] = [];
  for (let i = 0; i < unique.length; i += 20) {
    const chunk = unique.slice(i, i + 20);
    const data = await fetchJson<ItunesResponse>(
      `https://itunes.apple.com/lookup?id=${chunk.join(",")}&country=us&entity=software`,
      { timeoutMs: 12_000 },
    );
    found.push(...(data.results ?? []));
  }
  return found;
}

async function collectCharts(): Promise<RawCandidate[]> {
  const ids: string[] = [];
  const errors: string[] = [];
  for (const feedUrl of RSS_FEEDS) {
    try {
      const data = await fetchJson<AppleRss>(feedUrl, { timeoutMs: 12_000 });
      for (const item of data.feed?.results ?? []) {
        if (item.id) ids.push(item.id);
      }
      if (ids.length > 0 && feedUrl.includes("top-paid")) break;
      if (ids.length >= 40 && feedUrl.includes("top-free")) {
        // keep going to paid chart, but top-free succeeded
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (ids.length === 0) {
    throw new Error(errors[0] || "App Store charts unavailable");
  }
  const apps = await lookupApps(ids.slice(0, 60));
  return apps
    .map((app, index) => toCandidate(app, Math.max(0, 20 - index)))
    .filter((item): item is RawCandidate => Boolean(item));
}

async function collectSearch(): Promise<RawCandidate[]> {
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const term of SEARCH_TERMS) {
    try {
      const data = await fetchJson<ItunesResponse>(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=software&country=us&limit=8`,
        { timeoutMs: 10_000 },
      );
      for (const app of data.results ?? []) {
        const candidate = toCandidate(app, 8);
        if (candidate) items.push(candidate);
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (items.length === 0) {
    throw new Error(errors[0] || "iTunes Search returned no apps");
  }
  return items;
}

export async function collectAppStore(): Promise<RawCandidate[]> {
  const results = await Promise.allSettled([collectCharts(), collectSearch()]);
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") items.push(...result.value);
    else errors.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
  }
  if (items.length === 0) {
    throw new Error(errors.join("; ") || "App Store returned no items");
  }
  return items;
}

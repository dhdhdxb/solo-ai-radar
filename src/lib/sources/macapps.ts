import { decodeHtml, fetchJson, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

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

type MacRss = {
  feed?: {
    entry?: Array<{
      id?: { label?: string; attributes?: { "im:id"?: string } };
      category?: { attributes?: { label?: string } };
    }>;
  };
};

const SEARCH_TERMS = [
  "AI writing",
  "AI assistant",
  "video editor",
  "notes productivity",
  "screenshot",
  "markdown editor",
  "podcast editor",
];

const MAC_RSS = [
  "https://itunes.apple.com/us/rss/topfreemacapps/limit=25/json",
  "https://itunes.apple.com/rss/topfreemacapps/limit=25/json",
];

const MACUPDATE_FEED = "https://feeds.feedburner.com/macupdate/apps";

function macGenre(genre: string): string {
  const key = genre.toLowerCase();
  if (key.includes("photo") || key.includes("video")) return "影音";
  if (key.includes("productiv")) return "效率";
  if (key.includes("utilit")) return "工具";
  if (key.includes("business")) return "商务";
  if (key.includes("education")) return "学习";
  if (key.includes("music")) return "音乐";
  if (key.includes("book")) return "阅读";
  if (key.includes("reference")) return "参考";
  if (key.includes("developer")) return "开发";
  return "应用";
}

function macPrice(price?: string): string {
  if (!price) return "";
  if (/free/i.test(price)) return " · 免费";
  return " · 付费";
}

function toCandidate(app: ItunesApp, heatBoost = 0): RawCandidate | null {
  const name = app.trackName?.trim();
  const url = safeHttpUrl(app.trackViewUrl ?? "");
  if (!name || !url) return null;
  const genre = app.primaryGenreName || app.genres?.[0] || "Mac";
  const ratingCount = app.userRatingCount ?? 0;
  return {
    name: name.slice(0, 80),
    url: url.split("?")[0] ?? url,
    sourceUrl: url.split("?")[0] ?? url,
    source: "Mac 应用",
    description: `${app.description ?? name} ${genre} ${app.artistName ?? ""} Mac app`.trim(),
    stars: null,
    heat: Math.round((app.averageUserRating ?? 0) * 10) + Math.min(80, Math.log10(ratingCount + 1) * 18) + heatBoost,
    language: `苹果电脑 · ${macGenre(genre)}${macPrice(app.formattedPrice)}`,
    publishedAt: app.releaseDate ?? new Date().toISOString(),
    topics: [genre, "Mac", "macOS"],
    openSourceHint: false,
  };
}

async function lookupMacApps(ids: string[]): Promise<ItunesApp[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  const found: ItunesApp[] = [];
  for (let i = 0; i < unique.length; i += 20) {
    const chunk = unique.slice(i, i + 20);
    const data = await fetchJson<ItunesResponse>(
      `https://itunes.apple.com/lookup?id=${chunk.join(",")}&country=us&entity=macSoftware`,
      { timeoutMs: 12_000 },
    );
    found.push(...(data.results ?? []));
  }
  return found;
}

async function collectMacCharts(): Promise<RawCandidate[]> {
  const errors: string[] = [];
  for (const feedUrl of MAC_RSS) {
    try {
      const data = await fetchJson<MacRss>(feedUrl, { timeoutMs: 12_000 });
      const ids = (data.feed?.entry ?? [])
        .map((entry) => entry.id?.attributes?.["im:id"] || entry.id?.label?.match(/id(\d+)/)?.[1] || "")
        .filter(Boolean);
      if (ids.length === 0) continue;
      const apps = await lookupMacApps(ids);
      const items = apps
        .map((app, index) => toCandidate(app, Math.max(0, 16 - index)))
        .filter((item): item is RawCandidate => Boolean(item));
      if (items.length > 0) return items;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(errors[0] || "Mac App Store charts unavailable");
}

async function collectMacSearch(): Promise<RawCandidate[]> {
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const term of SEARCH_TERMS) {
    try {
      const data = await fetchJson<ItunesResponse>(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=macSoftware&country=us&limit=8`,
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
  if (items.length === 0) throw new Error(errors[0] || "Mac App Store search returned no apps");
  return items;
}

async function collectMacUpdate(): Promise<RawCandidate[]> {
  const xml = await fetchText(MACUPDATE_FEED, { timeoutMs: 12_000 });
  const items: RawCandidate[] = [];
  for (const block of xml.split("<item>").slice(1)) {
    const title = decodeHtml(block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] ?? "");
    const link = safeHttpUrl(decodeHtml(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? ""));
    const description = decodeHtml(block.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i)?.[1] ?? "");
    const name = title.split(" - ")[0]?.replace(/\s+\d+(?:\.\d+)*$/, "").trim();
    if (!name || !link) continue;
    items.push({
      name: name.slice(0, 80),
      url: link,
      sourceUrl: link,
      source: "Mac 应用",
      description: `${description || title} Mac app productivity`,
      stars: null,
      heat: Math.max(12, 40 - items.length),
      language: "苹果电脑 · 独立应用",
      publishedAt: new Date().toISOString(),
      topics: ["Mac", "indie"],
      openSourceHint: false,
    });
  }
  if (items.length === 0) throw new Error("MacUpdate feed returned no apps");
  return items;
}

export async function collectMacApps(): Promise<RawCandidate[]> {
  const results = await Promise.allSettled([collectMacCharts(), collectMacSearch(), collectMacUpdate()]);
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") items.push(...result.value);
    else errors.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
  }
  if (items.length === 0) throw new Error(errors.join("; ") || "Mac app sources returned no items");
  return items;
}

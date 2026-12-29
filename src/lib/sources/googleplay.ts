import { decodeHtml, fetchText, withTimeout } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

type PlayApp = {
  title?: string;
  appId?: string;
  url?: string;
  summary?: string;
  genre?: string;
  score?: number;
  ratings?: number;
  priceText?: string;
  free?: boolean;
  released?: string;
};

const SEARCH_TERMS = [
  "AI assistant",
  "AI video editor",
  "AI photo editor",
  "AI image generator",
  "productivity notes",
  "art design",
];

const CATEGORY_PAGES = [
  { url: "https://play.google.com/store/apps/category/PRODUCTIVITY?hl=en&gl=us", genre: "Productivity" },
  { url: "https://play.google.com/store/apps/category/PHOTOGRAPHY?hl=en&gl=us", genre: "Photography" },
  { url: "https://play.google.com/store/apps/category/VIDEO_PLAYERS?hl=en&gl=us", genre: "Video Players & Editors" },
  { url: "https://play.google.com/store/apps/category/ART_AND_DESIGN?hl=en&gl=us", genre: "Art & Design" },
];

function playUrl(appId: string): string {
  return `https://play.google.com/store/apps/details?id=${encodeURIComponent(appId)}`;
}

function toCandidate(app: PlayApp, genreFallback: string, heatBoost = 0): RawCandidate | null {
  const name = app.title?.trim();
  const appId = app.appId?.trim();
  const url = safeHttpUrl(app.url ?? (appId ? playUrl(appId) : ""));
  if (!name || !url) return null;
  const genre = app.genre || genreFallback;
  return {
    name: name.slice(0, 80),
    url,
    sourceUrl: url,
    source: "Google Play",
    description: `${app.summary ?? name} ${genre}`.trim(),
    stars: null,
    heat: Math.round((app.score ?? 0) * 10) + Math.min(70, Math.log10((app.ratings ?? 0) + 1) * 14) + heatBoost,
    language: `Android · ${genre}${app.priceText ? ` · ${app.priceText}` : app.free === false ? " · 付费" : " · 免费"}`,
    publishedAt: app.released ? new Date(app.released).toISOString() : new Date().toISOString(),
    topics: [genre, "Android", "Google Play"],
    openSourceHint: false,
  };
}

async function loadScraper() {
  return import("google-play-scraper");
}

async function collectWithScraper(): Promise<RawCandidate[]> {
  const gplay = await loadScraper();
  const api = (gplay.default ?? gplay) as {
    search: (opts: Record<string, unknown>) => Promise<PlayApp[]>;
    list: (opts: Record<string, unknown>) => Promise<PlayApp[]>;
  };
  const items: RawCandidate[] = [];

  for (const term of SEARCH_TERMS) {
    const results = (await withTimeout(
      api.search({ term, num: 8, country: "us", lang: "en" }),
      10_000,
      `Play search ${term}`,
    )) as PlayApp[];
    for (const app of results) {
      const candidate = toCandidate(app, "Google Play", 8);
      if (candidate) items.push(candidate);
    }
  }

  const categories = ["PRODUCTIVITY", "PHOTOGRAPHY", "ART_AND_DESIGN", "VIDEO_PLAYERS"];

  for (const category of categories) {
    try {
      const results = (await withTimeout(
        api.list({
          category,
          collection: "TOP_FREE",
          num: 12,
          country: "us",
          lang: "en",
        }),
        10_000,
        `Play list ${category}`,
      )) as PlayApp[];
      for (const app of results) {
        const candidate = toCandidate(app, category, 4);
        if (candidate) items.push(candidate);
      }
    } catch {
      // Category charts are optional; search results still count.
    }
  }

  if (items.length === 0) throw new Error("google-play-scraper returned no apps");
  return items;
}

function parsePlayHtml(html: string, genre: string): RawCandidate[] {
  const items: RawCandidate[] = [];
  const seen = new Set<string>();
  const blocks = html.split("/store/apps/details?id=");
  for (const block of blocks.slice(1)) {
    const appId = block.match(/^([a-zA-Z0-9._]+)/)?.[1];
    if (!appId || seen.has(appId)) continue;
    seen.add(appId);
    const label = block.match(/aria-label="(?:Play )?([^"]{2,90})"/)?.[1];
    const title = decodeHtml(label ?? appId);
    if (!title || /^rated /i.test(title)) continue;
    const candidate = toCandidate(
      {
        title,
        appId,
        url: playUrl(appId),
        summary: `${title} ${genre}`,
        genre,
      },
      genre,
    );
    if (candidate) items.push(candidate);
  }
  return items;
}

async function collectWithHtml(): Promise<RawCandidate[]> {
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  const pages = [
    ...CATEGORY_PAGES,
    ...SEARCH_TERMS.map((term) => ({
      url: `https://play.google.com/store/search?q=${encodeURIComponent(term)}&c=apps&hl=en&gl=us`,
      genre: "Google Play",
    })),
  ];

  for (const page of pages) {
    try {
      const html = await fetchText(page.url, {
        timeoutMs: 12_000,
        headers: {
          accept: "text/html",
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
      });
      items.push(...parsePlayHtml(html, page.genre));
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  if (items.length === 0) {
    throw new Error(errors[0] || "Google Play pages returned no apps");
  }
  return items;
}

export async function collectGooglePlay(): Promise<RawCandidate[]> {
  const errors: string[] = [];
  try {
    const items = await collectWithScraper();
    if (items.length > 0) return items;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  try {
    const items = await collectWithHtml();
    if (items.length > 0) return items;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  throw new Error(errors.join("; ") || "Google Play returned no items");
}

import { decodeHtml, fetchJson, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

const X_SEARCH = "https://api.x.com/2/tweets/search/recent";
const MAX_FEEDS = 8;
const MIN_ENGAGEMENT = 15;

type XTweet = {
  id?: string;
  text?: string;
  created_at?: string;
  public_metrics?: {
    like_count?: number;
    retweet_count?: number;
    reply_count?: number;
    quote_count?: number;
  };
  entities?: {
    urls?: Array<{ expanded_url?: string; unwound_url?: string }>;
  };
};

type XSearchResponse = {
  data?: XTweet[];
};

export function xBearerToken(): string {
  return process.env.X_BEARER_TOKEN?.trim() ?? "";
}

export function xRssFeeds(): string[] {
  return (process.env.X_RSS_FEEDS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, MAX_FEEDS);
}

export function xCollectorConfigured(): boolean {
  return Boolean(xBearerToken() || xRssFeeds().length > 0);
}

function blockedHost(host: string): boolean {
  const value = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (value === "localhost" || value.endsWith(".localhost") || value === "127.0.0.1" || value === "::1" || value === "0.0.0.0") {
    return true;
  }
  return /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(value);
}

export function safeFeedUrl(value: string): string | null {
  const safe = safeHttpUrl(value);
  if (!safe) return null;
  const url = new URL(safe);
  if (blockedHost(url.hostname)) return null;
  return url.toString();
}

function engagement(tweet: XTweet): number {
  const metrics = tweet.public_metrics ?? {};
  return (metrics.like_count ?? 0) + (metrics.retweet_count ?? 0) * 2 + (metrics.reply_count ?? 0) + (metrics.quote_count ?? 0);
}

function firstProductUrl(text: string, urls: string[]): string | null {
  const found = [...urls, ...[...text.matchAll(/https?:\/\/[^\s)>\]]+/gi)].map((match) => match[0])];
  for (const raw of found) {
    const safe = safeHttpUrl(raw.replace(/[.,;]+$/, ""));
    if (!safe) continue;
    const host = new URL(safe).hostname.replace(/^www\./, "");
    if (host === "x.com" || host === "twitter.com" || host.endsWith(".x.com") || host.endsWith(".twitter.com")) continue;
    if (host === "t.co") continue;
    return safe;
  }
  return null;
}

function toolName(text: string, url: string, preferred = ""): string {
  const repo = url.match(/github\.com\/([^/]+\/[^/#?]+)/i)?.[1];
  if (repo) return repo.split("/")[1] ?? repo;
  const titled = preferred.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  if (titled.length >= 2 && titled.length <= 80) return titled;
  const host = new URL(url).hostname.replace(/^www\./, "");
  const cleaned = text.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  const head = cleaned.split(/[.!?。！？\n]/)[0]?.trim() ?? "";
  if (head.length >= 4 && head.length <= 72) return head;
  if (head.length > 72) return head.slice(0, 72).trim();
  return host;
}

export function candidatesFromTweets(tweets: XTweet[]): RawCandidate[] {
  return tweets.flatMap((tweet) => {
    const text = (tweet.text ?? "").trim();
    const id = tweet.id?.trim();
    if (!text || !id) return [];
    const score = engagement(tweet);
    if (score < MIN_ENGAGEMENT) return [];
    const urls = (tweet.entities?.urls ?? []).map((item) => item.unwound_url || item.expanded_url || "").filter(Boolean);
    const product = firstProductUrl(text, urls);
    if (!product) return [];
    const sourceUrl = `https://x.com/i/web/status/${id}`;
    return [
      {
        name: toolName(text, product).slice(0, 80),
        url: product,
        sourceUrl,
        source: "X" as const,
        description: text,
        stars: null,
        heat: score,
        language: null,
        publishedAt: tweet.created_at || new Date().toISOString(),
        topics: ["X", "发布"],
        openSourceHint: /github\.com|open[ -]?source|开源/i.test(`${text} ${product}`),
      },
    ];
  });
}

function tagText(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return decodeHtml((match?.[1] ?? "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"));
}

function itemLink(block: string): string | null {
  const href = block.match(/<link\b[^>]*href="([^"]+)"/i)?.[1];
  if (href) return safeHttpUrl(href);
  const text = tagText(block, "link");
  return safeHttpUrl(text);
}

export function candidatesFromRss(xml: string, feedUrl: string): RawCandidate[] {
  const blocks = xml.includes("<entry") ? xml.split(/<entry\b/i).slice(1) : xml.split(/<item\b/i).slice(1);
  return blocks.flatMap((block, index) => {
    const title = tagText(block, "title");
    const description = tagText(block, "description") || tagText(block, "content") || tagText(block, "summary");
    const link = itemLink(block);
    if (!title && !description) return [];
    const product = firstProductUrl(`${title} ${description}`, link ? [link] : []);
    if (!product) return [];
    const published = tagText(block, "pubDate") || tagText(block, "published") || tagText(block, "updated") || new Date().toISOString();
    return [
      {
        name: toolName(`${title} ${description}`, product, title).slice(0, 80),
        url: product,
        sourceUrl: link || feedUrl,
        source: "X" as const,
        description: `${title}. ${description}`.trim(),
        stars: null,
        heat: Math.max(12, 70 - index * 3),
        language: null,
        publishedAt: Number.isNaN(Date.parse(published)) ? new Date().toISOString() : new Date(published).toISOString(),
        topics: ["X", "RSS"],
        openSourceHint: /github\.com|open[ -]?source|开源/i.test(`${title} ${description} ${product}`),
      },
    ];
  });
}

async function fromApi(token: string): Promise<RawCandidate[]> {
  const query = encodeURIComponent('(launch OR introducing OR "open source" OR github.com) (AI OR tool OR app) -is:retweet -is:reply');
  const url = `${X_SEARCH}?query=${query}&max_results=25&tweet.fields=created_at,public_metrics,entities`;
  const payload = await fetchJson<XSearchResponse>(url, {
    timeoutMs: 12_000,
    headers: { authorization: `Bearer ${token}` },
  });
  return candidatesFromTweets(payload.data ?? []);
}

async function fromFeed(feedUrl: string): Promise<RawCandidate[]> {
  const xml = await fetchText(feedUrl, {
    timeoutMs: 12_000,
    headers: { accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
  });
  return candidatesFromRss(xml, feedUrl);
}

export async function collectX(): Promise<RawCandidate[]> {
  const token = xBearerToken();
  const requestedFeeds = xRssFeeds();
  const feeds = requestedFeeds.map(safeFeedUrl).filter((item): item is string => Boolean(item));
  if (!token && requestedFeeds.length === 0) return [];
  if (!token && feeds.length === 0) {
    throw new Error("X_RSS_FEEDS 里没有可用的 http 或 https 地址");
  }

  const items: RawCandidate[] = [];
  const errors: string[] = [];

  if (token) {
    try {
      items.push(...(await fromApi(token)));
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "X API 暂时不可用");
    }
  }

  for (const feed of feeds) {
    try {
      items.push(...(await fromFeed(feed)));
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "X RSS 暂时不可用");
    }
  }

  if (items.length === 0 && errors.length > 0) {
    throw new Error(errors[0]);
  }
  return items;
}

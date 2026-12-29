import { decodeHtml, fetchJson, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

const SUBREDDITS = ["LocalLLaMA", "opensource", "SideProject"] as const;

type RedditListing = {
  data?: {
    children?: Array<{
      data?: {
        title?: string;
        url?: string;
        permalink?: string;
        score?: number;
        created_utc?: number;
        selftext?: string;
        is_self?: boolean;
      };
    }>;
  };
};

function fromJson(sub: string, listing: RedditListing): RawCandidate[] {
  const items: RawCandidate[] = [];
  for (const child of listing.data?.children ?? []) {
    const post = child.data;
    if (!post?.title) continue;
    const discussion = post.permalink
      ? `https://www.reddit.com${post.permalink}`
      : `https://www.reddit.com/r/${sub}`;
    const url = safeHttpUrl(post.url ?? "") ?? discussion;
    items.push({
      name: (post.title.split(/\s[-–—:|]\s/)[0]?.trim() || post.title).slice(0, 72),
      url: post.is_self ? discussion : url,
      sourceUrl: discussion,
      source: "Reddit",
      description: `${post.title}. ${post.selftext ?? ""}`.trim(),
      stars: null,
      heat: (post.score ?? 0) * 3,
      language: null,
      publishedAt: post.created_utc
        ? new Date(post.created_utc * 1000).toISOString()
        : new Date().toISOString(),
      topics: [sub],
      openSourceHint: /github\.com|open source/i.test(`${post.title} ${post.url} ${post.selftext}`),
    });
  }
  return items;
}

function fromRss(sub: string, xml: string): RawCandidate[] {
  const entries = xml.split(/<entry\b/i).slice(1);
  const items: RawCandidate[] = [];
  for (const entry of entries) {
    const title = decodeHtml(entry.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    const href = entry.match(/<link\b[^>]*href="([^"]+)"/i)?.[1];
    const link = safeHttpUrl(href ?? "");
    if (!title || !link) continue;
    const content = decodeHtml(entry.match(/<content\b[^>]*>([\s\S]*?)<\/content>/i)?.[1] ?? "");
    const updated = decodeHtml(entry.match(/<updated\b[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ?? "");
    items.push({
      name: (title.split(/\s[-–—:|]\s/)[0]?.trim() || title).slice(0, 72),
      url: link,
      sourceUrl: link,
      source: "Reddit",
      description: `${title}. ${content}`.trim(),
      stars: null,
      heat: 20,
      language: null,
      publishedAt: updated || new Date().toISOString(),
      topics: [sub],
      openSourceHint: /github\.com|open source/i.test(`${title} ${content} ${link}`),
    });
  }
  return items;
}

async function collectSubreddit(sub: string): Promise<RawCandidate[]> {
  const jsonUrls = [
    `https://www.reddit.com/r/${sub}/hot.json?limit=15&raw_json=1`,
    `https://old.reddit.com/r/${sub}/hot.json?limit=15&raw_json=1`,
  ];
  const rssUrls = [
    `https://www.reddit.com/r/${sub}/.rss`,
    `https://www.reddit.com/r/${sub}/hot/.rss`,
  ];

  const errors: string[] = [];
  for (const url of jsonUrls) {
    try {
      const listing = await fetchJson<RedditListing>(url, {
        timeoutMs: 10_000,
        headers: { accept: "application/json" },
      });
      const items = fromJson(sub, listing);
      if (items.length > 0) return items;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  for (const url of rssUrls) {
    try {
      const xml = await fetchText(url, {
        timeoutMs: 10_000,
        headers: { accept: "application/atom+xml, application/rss+xml, text/xml" },
      });
      const items = fromRss(sub, xml);
      if (items.length > 0) return items;
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  throw new Error(errors[0] || `Reddit r/${sub} unavailable`);
}

export async function collectReddit(): Promise<RawCandidate[]> {
  const results = await Promise.allSettled(SUBREDDITS.map((sub) => collectSubreddit(sub)));
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") items.push(...result.value);
    else errors.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
  }
  if (items.length === 0) {
    throw new Error(errors[0] || "Reddit returned no items");
  }
  return items;
}

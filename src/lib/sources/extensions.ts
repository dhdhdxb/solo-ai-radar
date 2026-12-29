import { decodeHtml, fetchJson, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

type Localized = string | Record<string, string> | null | undefined;

type MozillaAddon = {
  name?: Localized;
  summary?: Localized;
  description?: Localized;
  url?: string;
  slug?: string;
  average_daily_users?: number;
  weekly_downloads?: number;
  created?: string;
  last_updated?: string;
  categories?: string[];
  tags?: string[];
  is_disabled?: boolean;
};

type MozillaSearch = { results?: MozillaAddon[] };

const MOZILLA_QUERIES = [
  "https://addons.mozilla.org/api/v5/addons/search/?sort=hotness&type=extension&page_size=20",
  "https://addons.mozilla.org/api/v5/addons/search/?q=AI%20writing&sort=users&type=extension&page_size=12",
  "https://addons.mozilla.org/api/v5/addons/search/?q=productivity&sort=users&type=extension&page_size=12",
  "https://addons.mozilla.org/api/v5/addons/search/?q=video%20editor&sort=users&type=extension&page_size=8",
  "https://addons.mozilla.org/api/v5/addons/search/?q=notes&sort=users&type=extension&page_size=8",
];

const CHROME_QUERIES = ["AI writing", "AI video", "productivity notes", "screenshot markup"];

function localized(value: Localized): string {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  return (value["en-US"] || value["zh-CN"] || Object.values(value)[0] || "").trim();
}

function mozillaCandidate(addon: MozillaAddon): RawCandidate | null {
  if (addon.is_disabled) return null;
  const name = localized(addon.name);
  const url = safeHttpUrl(addon.url || (addon.slug ? `https://addons.mozilla.org/firefox/addon/${addon.slug}/` : ""));
  if (!name || !url) return null;
  const users = addon.average_daily_users ?? addon.weekly_downloads ?? 0;
  const summary = localized(addon.summary) || localized(addon.description) || name;
  return {
    name: name.slice(0, 80),
    url,
    sourceUrl: url,
    source: "浏览器扩展",
    description: `${summary} ${(addon.categories ?? []).join(" ")} ${(addon.tags ?? []).join(" ")} browser extension`.trim(),
    stars: null,
    heat: Math.min(100, Math.round(Math.log10(users + 1) * 18)),
    language: "火狐扩展",
    publishedAt: addon.last_updated || addon.created || new Date().toISOString(),
    topics: ["browser extension", "firefox", ...(addon.categories ?? [])],
    openSourceHint: false,
  };
}

async function collectMozilla(): Promise<RawCandidate[]> {
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const url of MOZILLA_QUERIES) {
    try {
      const data = await fetchJson<MozillaSearch>(url, { timeoutMs: 12_000 });
      for (const addon of data.results ?? []) {
        const candidate = mozillaCandidate(addon);
        if (candidate) items.push(candidate);
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (items.length === 0) throw new Error(errors[0] || "Mozilla Add-ons returned no extensions");
  return items;
}

function chromeCandidate(html: string, path: string): RawCandidate | null {
  const index = html.indexOf(path);
  if (index < 0) return null;
  const slice = html.slice(Math.max(0, index - 900), index + 1800);
  const name = decodeHtml(slice.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ?? "");
  const summary = decodeHtml(slice.match(/<p class="g3IrHd"[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? "");
  const url = safeHttpUrl(`https://chromewebstore.google.com${path}`);
  if (!name || !url) return null;
  return {
    name: name.slice(0, 80),
    url,
    sourceUrl: url,
    source: "浏览器扩展",
    description: `${summary || name} ${name} chrome extension`,
    stars: null,
    heat: 36,
    language: "谷歌浏览器扩展",
    publishedAt: new Date().toISOString(),
    topics: ["browser extension", "chrome"],
    openSourceHint: false,
  };
}

async function enrichChrome(item: RawCandidate): Promise<RawCandidate> {
  try {
    const html = await fetchText(item.url, { timeoutMs: 8_000 });
    const description = decodeHtml(html.match(/name="description" content="([^"]*)"/i)?.[1] ?? "");
    if (!description) return item;
    return { ...item, description: `${description} ${item.name} chrome extension` };
  } catch {
    return item;
  }
}

async function collectChrome(): Promise<RawCandidate[]> {
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const query of CHROME_QUERIES) {
    try {
      const html = await fetchText(`https://chromewebstore.google.com/search/${encodeURIComponent(query)}?hl=en`, {
        timeoutMs: 12_000,
      });
      const paths = [...html.matchAll(/\/detail\/[a-z0-9-]+\/[a-p]{32}/gi)].map((match) => match[0]);
      for (const path of [...new Set(paths)].slice(0, 8)) {
        const candidate = chromeCandidate(html, path);
        if (candidate) items.push(await enrichChrome(candidate));
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (items.length === 0) throw new Error(errors[0] || "Chrome Web Store returned no extensions");
  return items;
}

export async function collectExtensions(): Promise<RawCandidate[]> {
  const results = await Promise.allSettled([collectMozilla(), collectChrome()]);
  const items: RawCandidate[] = [];
  const errors: string[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") items.push(...result.value);
    else errors.push(result.reason instanceof Error ? result.reason.message : String(result.reason));
  }
  if (items.length === 0) throw new Error(errors.join("; ") || "Browser extension sources returned no items");
  return items;
}

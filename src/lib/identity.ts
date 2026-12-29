import type { SourceName, Tool } from "./types";
import { githubRepoFromUrl, normalizeName, normalizeUrl, safeHttpUrl } from "./urls";

const PLATFORM_HOSTS = new Set([
  "github.com",
  "apps.apple.com",
  "itunes.apple.com",
  "play.google.com",
  "producthunt.com",
  "news.ycombinator.com",
  "reddit.com",
  "huggingface.co",
  "v2ex.com",
  "alternativeto.net",
  "chromewebstore.google.com",
  "addons.mozilla.org",
  "futuretools.io",
  "macupdate.com",
  "feedburner.com",
  "openai.com",
  "blog.google",
  "anthropic.com",
  "deepseek.com",
  "api-docs.deepseek.com",
  "qwenlm.github.io",
  "qwen.ai",
  "cursor.com",
  "figma.com",
  "notion.com",
  "canva.com",
]);

const GENERIC_NAMES = new Set(["notes", "note", "chat", "video", "editor", "camera", "music", "photo", "photos", "mail", "files"]);

export function officialHost(url: string): string | null {
  const safe = safeHttpUrl(url);
  if (!safe) return null;
  try {
    const host = new URL(safe).hostname.replace(/^www\./, "").toLowerCase();
    if (!host || PLATFORM_HOSTS.has(host)) return null;
    return host;
  } catch {
    return null;
  }
}

export function canonicalName(name: string): string {
  const head = name
    .toLowerCase()
    .replace(/\bby\s+[a-z0-9][a-z0-9 .'-]*$/i, "")
    .split(/[:：|]/)[0] ?? name;
  return normalizeName(
    head
      .replace(/\b(ai|app|apps|ios|android|official)\b/g, " ")
      .replace(/的?(苹果|安卓)?(手机)?应用$/g, ""),
  );
}

export function toolSources(tool: Pick<Tool, "source" | "sources">): SourceName[] {
  const list = tool.sources?.length ? tool.sources : [tool.source];
  return [...new Set(list.filter(Boolean))];
}

export function sameCanonicalTool(
  a: Pick<Tool, "name" | "url" | "sourceUrl">,
  b: Pick<Tool, "name" | "url" | "sourceUrl">,
): boolean {
  if (normalizeUrl(a.url) === normalizeUrl(b.url)) return true;
  const repoA = githubRepoFromUrl(a.url) || githubRepoFromUrl(a.sourceUrl);
  const repoB = githubRepoFromUrl(b.url) || githubRepoFromUrl(b.sourceUrl);
  if (repoA && repoB && repoA === repoB) return true;
  const hostA = officialHost(a.url);
  const hostB = officialHost(b.url);
  if (hostA && hostB && hostA === hostB) return true;
  const nameA = canonicalName(a.name);
  const nameB = canonicalName(b.name);
  if (!nameA || nameA !== nameB || nameA.length < 4 || GENERIC_NAMES.has(nameA)) return false;
  return true;
}

export function unionSources(current: Pick<Tool, "source" | "sources">, incoming: Pick<Tool, "source" | "sources">): SourceName[] {
  return [...new Set([...toolSources(current), ...toolSources(incoming)])];
}

export function preferOfficialUrl(current: string, incoming: string): string {
  const currentHost = officialHost(current);
  const incomingHost = officialHost(incoming);
  if (!currentHost && incomingHost) return incoming;
  return current || incoming;
}

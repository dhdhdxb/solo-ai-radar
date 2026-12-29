import { decodeHtml, fetchJson, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

type V2exTopic = {
  title: string;
  url: string;
  content?: string;
  created?: number;
  replies?: number;
};

function firstHttpUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s)>\]]+/i);
  return safeHttpUrl(match?.[0] ?? "");
}

function fromTopics(topics: V2exTopic[]): RawCandidate[] {
  return topics.flatMap((topic) => {
    const title = topic.title?.trim();
    const page = safeHttpUrl(topic.url);
    if (!title || !page) return [];
    const content = decodeHtml(topic.content ?? "");
    const product = firstHttpUrl(content);
    return [
      {
        name: title.slice(0, 80),
        url: product || page,
        sourceUrl: page,
        source: "V2EX" as const,
        description: title.length >= 12 ? title : `${title}。${content}`.trim(),
        stars: null,
        heat: (topic.replies ?? 0) * 8 + 20,
        language: null,
        publishedAt: topic.created ? new Date(topic.created * 1000).toISOString() : new Date().toISOString(),
        topics: ["分享创造", "独立开发"],
        openSourceHint: /github\.com|开源|open source/i.test(`${title} ${content}`),
      },
    ];
  });
}

async function fromApi(): Promise<RawCandidate[]> {
  const topics = await fetchJson<V2exTopic[]>("https://www.v2ex.com/api/topics/show.json?node_name=create", {
    timeoutMs: 12_000,
  });
  return fromTopics(topics);
}

async function fromFeed(): Promise<RawCandidate[]> {
  const xml = await fetchText("https://www.v2ex.com/feed/tab/creative.xml", {
    timeoutMs: 12_000,
    headers: { accept: "application/atom+xml, application/xml, text/xml" },
  });
  const entries = xml.split(/<entry\b/i).slice(1);
  const topics: V2exTopic[] = entries.map((entry) => {
    const title = decodeHtml(entry.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    const link = entry.match(/<link\b[^>]*href="([^"]+)"/i)?.[1] ?? "";
    const content = decodeHtml(entry.match(/<content\b[^>]*>([\s\S]*?)<\/content>/i)?.[1] ?? "");
    const updated = entry.match(/<updated>([^<]+)<\/updated>/i)?.[1];
    return {
      title,
      url: link,
      content,
      created: updated ? Math.floor(+new Date(updated) / 1000) : undefined,
      replies: 0,
    };
  });
  return fromTopics(topics);
}

export async function collectV2ex(): Promise<RawCandidate[]> {
  try {
    const items = await fromApi();
    if (items.length > 0) return items;
  } catch {
    // Fall through to the public Atom feed.
  }
  return fromFeed();
}

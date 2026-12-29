import { fetchJson } from "../http";
import type { RawCandidate } from "../types";

type SpaceListItem = {
  id: string;
  likes?: number;
  trendingScore?: number;
  private?: boolean;
  sdk?: string;
  tags?: string[];
  createdAt?: string;
};

type SpaceDetail = SpaceListItem & {
  cardData?: {
    title?: string;
    short_description?: string;
  } | null;
};

async function mapPool<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  let index = 0;
  async function run() {
    while (index < items.length) {
      const current = index;
      index += 1;
      out[current] = await worker(items[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return out;
}

export async function collectHuggingFace(): Promise<RawCandidate[]> {
  const spaces = await fetchJson<SpaceListItem[]>(
    "https://huggingface.co/api/spaces?sort=trendingScore&direction=-1&limit=30",
    { timeoutMs: 12_000 },
  );
  const publicSpaces = spaces.filter((space) => space.id && !space.private).slice(0, 30);
  const detailed = await mapPool(publicSpaces, 4, async (space) => {
    try {
      return await fetchJson<SpaceDetail>(`https://huggingface.co/api/spaces/${space.id}`, { timeoutMs: 8000 });
    } catch {
      return space;
    }
  });

  return detailed.map((space) => {
    const card = ("cardData" in space ? space.cardData : null) as SpaceDetail["cardData"];
    const title = card?.title || space.id.split("/")[1] || space.id;
    const short = card?.short_description || `${title} ${(space.tags ?? []).join(" ")} ${space.sdk ?? ""}`.trim();
    return {
      name: title,
      url: `https://huggingface.co/spaces/${space.id}`,
      sourceUrl: `https://huggingface.co/spaces/${space.id}`,
      source: "Hugging Face" as const,
      description: short,
      stars: space.likes ?? null,
      heat: (space.trendingScore ?? 0) + (space.likes ?? 0),
      language: space.sdk ?? null,
      publishedAt: space.createdAt || new Date().toISOString(),
      topics: space.tags ?? [],
      openSourceHint: true,
    };
  });
}

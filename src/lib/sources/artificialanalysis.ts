import { fetchText } from "../http";
import type { RawCandidate } from "../types";

type ModelHit = {
  name: string;
  slug: string;
  creator: string;
  openWeights: boolean;
  score: number;
};

function parseModels(html: string): ModelHit[] {
  const text = html.replace(/\\"/g, '"');
  const pattern =
    /"release":\{"slug":"([^"]+)","name":"([^"]+)"\}[\s\S]{0,500}?"deprecated":(true|false)[\s\S]{0,220}?"isOpenWeights":(true|false)[\s\S]{0,280}?"modelCreatorName":"([^"]+)"[\s\S]{0,180}?"intelligenceIndex":([0-9.]+)/g;
  const seen = new Set<string>();
  const models: ModelHit[] = [];
  for (const match of text.matchAll(pattern)) {
    const slug = match[1];
    if (!slug || seen.has(slug) || match[3] === "true") continue;
    const score = Number(match[6]);
    if (!Number.isFinite(score)) continue;
    seen.add(slug);
    models.push({
      slug,
      name: match[2],
      openWeights: match[4] === "true",
      creator: match[5],
      score,
    });
  }
  return models.sort((a, b) => b.score - a.score);
}

export async function collectArtificialAnalysis(): Promise<RawCandidate[]> {
  const html = await fetchText("https://artificialanalysis.ai/leaderboards/models", {
    timeoutMs: 15_000,
    headers: { accept: "text/html" },
  });
  const models = parseModels(html).slice(0, 12);
  if (models.length === 0) {
    throw new Error("Artificial Analysis leaderboard had no parseable models");
  }
  const now = new Date().toISOString();
  return models.map((model, index) => ({
    name: model.name,
    url: `https://artificialanalysis.ai/models/${model.slug}`,
    sourceUrl: "https://artificialanalysis.ai/leaderboards/models",
    source: "Artificial Analysis" as const,
    description: `这是公开跑分榜上靠前的模型，智能分大约 ${model.score.toFixed(0)} 分。分数越高，通常越能把难一点的活做好。适合先比一比，再决定日常用哪个。`,
    stars: null,
    heat: Math.round(model.score * 10) + (12 - index),
    language: model.creator,
    publishedAt: now,
    topics: ["ai", "llm", "model", model.openWeights ? "open weights" : "closed"],
    openSourceHint: model.openWeights,
  }));
}

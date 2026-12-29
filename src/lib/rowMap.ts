import { toolSources } from "./identity";
import type { HeatSnapshot, ScoreBreakdown, SourceName, Tool } from "./types";
import { SOURCES } from "./types";

type ToolRow = Record<string, unknown>;

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export function rowToTool(row: ToolRow): Tool {
  const alternatives = asString(row.alternatives);
  let parsedAlts: string[] = [];
  try {
    parsedAlts = alternatives ? (JSON.parse(alternatives) as string[]) : [];
  } catch {
    parsedAlts = [];
  }
  let sources: SourceName[] = [];
  try {
    const parsed = JSON.parse(asString(row.sources_json, "[]")) as unknown;
    if (Array.isArray(parsed)) {
      sources = parsed.filter((item): item is SourceName => typeof item === "string" && (SOURCES as readonly string[]).includes(item));
    }
  } catch {
    sources = [];
  }
  let editorScore: ScoreBreakdown | undefined;
  try {
    const parsed = JSON.parse(asString(row.editor_score_json)) as ScoreBreakdown;
    if (parsed && typeof parsed.total === "number") editorScore = parsed;
  } catch {
    editorScore = undefined;
  }
  const source = asString(row.source) as Tool["source"];
  return {
    id: asString(row.id),
    name: asString(row.name),
    url: asString(row.url),
    sourceUrl: asString(row.source_url),
    source,
    sources: toolSources({ source, sources }),
    license: asString(row.license) as Tool["license"],
    category: asString(row.category) as Tool["category"],
    summary: asString(row.summary),
    useCase: asString(row.use_case),
    meta: asString(row.meta),
    stars: row.stars == null ? null : asNumber(row.stars),
    heat: asNumber(row.heat),
    language: row.language == null ? null : asString(row.language),
    pricing: row.pricing == null ? null : asString(row.pricing),
    alternative: parsedAlts[0] ?? null,
    publishedAt: asString(row.published_at),
    collectedAt: asString(row.collected_at),
    firstSeenAt: asString(row.first_seen_at),
    lastSeenAt: asString(row.last_seen_at),
    updatedAt: asString(row.updated_at),
    curated: asNumber(row.curated) === 1,
    dataOrigin: (asString(row.data_origin, "migrated") as Tool["dataOrigin"]) ?? "migrated",
    isSeed: asNumber(row.is_seed) === 1,
    isFree: asNumber(row.is_free) === 1,
    isAgent: asNumber(row.is_agent) === 1,
    isMajorUpdate: asNumber(row.is_major_update) === 1,
    isMustSee: asNumber(row.is_must_see) === 1,
    mustSeeReason: row.must_see_reason == null || asString(row.must_see_reason) === "" ? null : asString(row.must_see_reason),
    pricingKind: asString(row.pricing_kind, "freemium"),
    alternatives: parsedAlts,
    score: {
      total: asNumber(row.score_total),
      value: asNumber(row.score_value),
      growth: asNumber(row.score_growth),
      solo: asNumber(row.score_solo),
      cross: asNumber(row.score_cross),
      innovation: asNumber(row.score_innovation),
      price: asNumber(row.score_price),
      ease: asNumber(row.score_ease),
    },
    growthVelocity: asNumber(row.growth_velocity),
    growthBasis: asString(row.growth_basis, "recency") === "delta" ? "delta" : "recency",
    editorScore,
    tags: (() => {
      try {
        const parsed = JSON.parse(asString(row.tags_json, "[]")) as unknown;
        return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
      } catch {
        return [];
      }
    })(),
  };
}

export function rowToSnapshot(row: ToolRow): HeatSnapshot {
  return {
    toolId: asString(row.tool_id),
    recordedAt: asString(row.recorded_at),
    platform: asString(row.platform),
    rawHeat: asNumber(row.raw_heat),
    normalizedHeat: asNumber(row.normalized_heat),
    stars: row.stars == null ? null : asNumber(row.stars),
  };
}

export function toolValues(tool: Tool): Array<string | number | null> {
  return [
    tool.id,
    tool.name,
    tool.url,
    tool.sourceUrl,
    tool.source,
    tool.license,
    tool.category,
    tool.summary,
    tool.useCase ?? "",
    tool.pricing,
    tool.pricingKind ?? "freemium",
    tool.isFree ? 1 : 0,
    tool.isAgent ? 1 : 0,
    tool.isMajorUpdate ? 1 : 0,
    tool.isMustSee ? 1 : 0,
    tool.mustSeeReason ?? "",
    JSON.stringify(tool.alternatives ?? []),
    tool.stars,
    tool.heat,
    tool.language,
    tool.meta,
    tool.publishedAt,
    tool.firstSeenAt,
    tool.lastSeenAt ?? tool.collectedAt,
    tool.updatedAt ?? tool.collectedAt,
    tool.collectedAt,
    tool.dataOrigin ?? (tool.curated ? "seed" : "migrated"),
    tool.isSeed || tool.curated ? 1 : 0,
    tool.curated ? 1 : 0,
    tool.score?.total ?? null,
    tool.score?.value ?? null,
    tool.score?.growth ?? null,
    tool.score?.solo ?? null,
    tool.score?.cross ?? null,
    tool.score?.innovation ?? null,
    tool.score?.price ?? null,
    tool.score?.ease ?? null,
    tool.growthVelocity ?? null,
    tool.growthBasis ?? null,
    JSON.stringify(toolSources(tool)),
    tool.editorScore ? JSON.stringify(tool.editorScore) : "",
    JSON.stringify(tool.tags ?? []),
  ];
}

export const TOOL_COLUMNS = `
  id, name, url, source_url, source, license, category, summary, use_case, pricing, pricing_kind,
  is_free, is_agent, is_major_update, is_must_see, must_see_reason, alternatives, stars, heat, language, meta,
  published_at, first_seen_at, last_seen_at, updated_at, collected_at, data_origin,
  is_seed, curated, score_total, score_value, score_growth, score_solo, score_cross,
  score_innovation, score_price, score_ease, growth_velocity, growth_basis,
  sources_json, editor_score_json, tags_json
`;

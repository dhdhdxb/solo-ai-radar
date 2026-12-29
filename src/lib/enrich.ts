import { sameCanonicalTool, toolSources } from "./identity";
import {
  blendEditorScore,
  crossPlatformCounts,
  decayedHeat,
  detectFlags,
  logNormalize,
  scoreTool,
} from "./score";
import { applyMustSee } from "./mustSee";
import type { HeatSnapshot, Tool } from "./types";
import { normalizeName } from "./urls";

export function applyFlags(tool: Tool): Tool {
  const flags = detectFlags(tool);
  const origin = tool.dataOrigin ?? (tool.curated ? "seed" : "migrated");
  return {
    ...tool,
    ...flags,
    dataOrigin: origin,
    isSeed: origin === "seed" || tool.curated,
    lastSeenAt: tool.lastSeenAt || tool.collectedAt,
    updatedAt: tool.updatedAt || tool.collectedAt,
  };
}

function looksLikeProductName(name: string): boolean {
  const clean = name.trim();
  return clean.length > 0 && clean.length <= 36 && !/[，。！？]/.test(clean);
}

export function attachAlternatives(tools: Tool[]): Tool[] {
  return tools.map((tool) => {
    const key = normalizeName(tool.name);
    const ranked = tools
      .filter((other) => other.id !== tool.id && other.source !== "V2EX" && looksLikeProductName(other.name))
      .map((other) => {
        let score = 0;
        if (other.category !== tool.category) return { other, score };
        score += 3;
        if (other.license === "开源" || other.isFree) score += 3;
        if (tool.license === "闭源" && other.license === "开源") score += 2;
        const otherKey = normalizeName(other.name);
        const shared = key && otherKey && key.length >= 5 && otherKey.length >= 5 && (otherKey.includes(key.slice(0, 5)) || key.includes(otherKey.slice(0, 5)));
        if (shared) score += 2;
        return { other, score };
      })
      .filter((item) => item.score >= 6)
      .sort((a, b) => b.score - a.score || (b.other.score?.total ?? 0) - (a.other.score?.total ?? 0))
      .slice(0, 3)
      .map((item) => item.other.name);
    return {
      ...tool,
      alternatives: ranked,
      alternative: ranked[0] ?? tool.alternative,
    };
  });
}

function platformOf(snapshot: HeatSnapshot): string {
  return snapshot.platform.replace(/·迁移基线$/, "");
}

function snapshotsFor(tool: Tool, snapshots: HeatSnapshot[]): HeatSnapshot[] {
  const own = snapshots.filter((item) => item.toolId === tool.id);
  const primary = own.filter((item) => platformOf(item) === tool.source);
  return primary.length > 0 ? primary : own;
}

function observedPlatformCount(tool: Tool, snapshots: HeatSnapshot[], grouped: number): number {
  const platforms = new Set<string>(toolSources(tool));
  for (const snapshot of snapshots) {
    if (snapshot.toolId === tool.id) platforms.add(platformOf(snapshot));
  }
  return Math.max(grouped, platforms.size, 1);
}

export function rescoreTools(tools: Tool[], snapshots: HeatSnapshot[], now = Date.now()): Tool[] {
  const flagged = tools.map(applyFlags);
  const counts = crossPlatformCounts(flagged);
  const latestRaw = new Map<string, number>();
  const platformValues = new Map<string, number[]>();

  for (const tool of flagged) {
    const snaps = snapshotsFor(tool, snapshots).sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
    const raw = snaps[0]?.rawHeat ?? tool.heat ?? 0;
    latestRaw.set(tool.id, raw);
    const list = platformValues.get(tool.source) ?? [];
    list.push(raw);
    platformValues.set(tool.source, list);
  }

  const scored = flagged.map((tool) => {
    const snaps = snapshotsFor(tool, snapshots);
    const values = platformValues.get(tool.source) ?? [latestRaw.get(tool.id) ?? 0];
    const result = scoreTool(tool, snaps, values, observedPlatformCount(tool, snapshots, counts.get(tool.id) ?? 1), now);
    const fallbackHeat =
      snaps.length === 0 ? decayedHeat(logNormalize(tool.heat, Math.max(tool.heat, 1)), tool.lastSeenAt || tool.collectedAt, now) : result.heat;
    return {
      ...tool,
      score: blendEditorScore(result.breakdown, tool.editorScore),
      heat: snaps.length === 0 ? fallbackHeat : result.heat,
      growthVelocity: result.velocity,
      growthBasis: result.growthBasis,
    };
  });

  return applyMustSee(attachAlternatives(scored));
}

export function baselineSnapshots(tools: Tool[], recordedAt: string): HeatSnapshot[] {
  const platformMax = new Map<string, number>();
  for (const tool of tools) {
    platformMax.set(tool.source, Math.max(platformMax.get(tool.source) ?? 1, tool.heat || 0, 1));
  }
  return tools.map((tool) => ({
    toolId: tool.id,
    recordedAt: tool.collectedAt || recordedAt,
    platform: `${tool.source}·迁移基线`,
    rawHeat: tool.heat || 0,
    normalizedHeat: logNormalize(tool.heat || 0, platformMax.get(tool.source) ?? 1),
    stars: tool.stars,
  }));
}

export function liveSnapshots(tools: Tool[], recordedAt: string): HeatSnapshot[] {
  const platformMax = new Map<string, number>();
  for (const tool of tools) {
    platformMax.set(tool.source, Math.max(platformMax.get(tool.source) ?? 1, tool.heat || 0, 1));
  }
  return tools.map((tool) => ({
    toolId: tool.id,
    recordedAt,
    platform: tool.source,
    rawHeat: tool.heat || 0,
    normalizedHeat: logNormalize(tool.heat || 0, platformMax.get(tool.source) ?? 1),
    stars: tool.stars,
  }));
}

export function observationSnapshots(observations: Tool[], canonical: Tool[], recordedAt: string): HeatSnapshot[] {
  const platformMax = new Map<string, number>();
  for (const tool of observations) {
    platformMax.set(tool.source, Math.max(platformMax.get(tool.source) ?? 1, tool.heat || 0, 1));
  }
  return observations.map((observation) => {
    const match =
      canonical.find((tool) => tool.id === observation.id) ??
      canonical.find((tool) => sameCanonicalTool(tool, observation));
    return {
      toolId: match?.id ?? observation.id,
      recordedAt,
      platform: observation.source,
      rawHeat: observation.heat || 0,
      normalizedHeat: logNormalize(observation.heat || 0, platformMax.get(observation.source) ?? 1),
      stars: observation.stars,
    };
  });
}

export function originLabel(tool: Tool): string {
  if (tool.dataOrigin === "seed" || tool.curated || tool.isSeed) return "编辑精选";
  if (tool.dataOrigin === "live") return "实时采集";
  return "迁移收录";
}

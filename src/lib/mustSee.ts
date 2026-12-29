import { toolSources } from "./identity";
import type { Tool } from "./types";

export const MUST_SEE_REASONS = {
  high: "高分高杠杆，一人公司直接提效",
  breakout: "多个平台同时提到，近期关注够强",
  major: "官方重大更新，实际使用价值高",
} as const;

const MAX_SHARE = 0.12;

function realPlatforms(tool: Tool): string[] {
  return [...new Set(toolSources(tool).filter((source) => source !== "编辑精选"))];
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function recentStrong(tool: Tool, heatMedian: number): boolean {
  if ((tool.growthVelocity ?? 0) > 0) return true;
  const growth = tool.score?.growth ?? 0;
  if (tool.growthBasis === "delta" && growth >= 55) return true;
  return (tool.heat ?? 0) >= heatMedian && growth >= 60;
}

function reasonFor(tool: Tool, heatMedian: number): string | null {
  const total = tool.score?.total ?? 0;
  const value = tool.score?.value ?? 0;
  const solo = tool.score?.solo ?? 0;
  if (total >= 80 && value >= 90 && solo >= 80) return MUST_SEE_REASONS.high;
  if (realPlatforms(tool).length >= 2 && value >= 85 && total >= 75 && recentStrong(tool, heatMedian)) {
    return MUST_SEE_REASONS.breakout;
  }
  if (tool.isMajorUpdate && total >= 77 && value >= 86 && solo >= 80) return MUST_SEE_REASONS.major;
  return null;
}

function rank(tool: Tool): number {
  const score = tool.score;
  return (score?.total ?? 0) * 1000 + (score?.value ?? 0) * 10 + (score?.solo ?? 0);
}

export function applyMustSee(tools: Tool[]): Tool[] {
  const heatMedian = median(tools.map((tool) => tool.heat ?? 0));
  const judged = tools.map((tool) => {
    const reason = reasonFor(tool, heatMedian);
    return { tool, reason };
  });
  const selected = judged
    .filter((item) => item.reason)
    .sort((a, b) => rank(b.tool) - rank(a.tool) || b.tool.heat - a.tool.heat);
  const cap = Math.max(1, Math.floor(tools.length * MAX_SHARE));
  const keep = new Set(selected.slice(0, cap).map((item) => item.tool.id));
  const reasons = new Map(selected.map((item) => [item.tool.id, item.reason]));
  return judged.map(({ tool }) => ({
    ...tool,
    isMustSee: keep.has(tool.id),
    mustSeeReason: keep.has(tool.id) ? reasons.get(tool.id) ?? null : null,
  }));
}

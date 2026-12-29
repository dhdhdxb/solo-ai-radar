import { candidateFromTool, relevanceScore } from "./filter";
import { canonicalName, sameCanonicalTool, toolSources } from "./identity";
import type { HeatSnapshot, ScoreBreakdown, Tool } from "./types";

export const SCORE_WEIGHTS = {
  value: 0.25,
  growth: 0.2,
  solo: 0.15,
  cross: 0.15,
  innovation: 0.1,
  price: 0.1,
  ease: 0.05,
} as const;

const HALF_LIFE_HOURS = 72;

function clamp(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function hoursSince(iso: string, now = Date.now()): number {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return 24 * 30;
  return Math.max(0, (now - then) / 3_600_000);
}

export function decayFactor(recordedAt: string, now = Date.now(), halfLifeHours = HALF_LIFE_HOURS): number {
  return 0.5 ** (hoursSince(recordedAt, now) / halfLifeHours);
}

export function decayedHeat(rawHeat: number, recordedAt: string, now = Date.now()): number {
  return Math.max(0, rawHeat) * decayFactor(recordedAt, now);
}

export function logNormalize(raw: number, platformMax: number): number {
  const safeRaw = Math.max(0, raw);
  const safeMax = Math.max(safeRaw, platformMax, 1);
  return clamp((Math.log1p(safeRaw) / Math.log1p(safeMax)) * 100);
}

export function percentileNormalize(raw: number, platformValues: number[]): number {
  if (platformValues.length === 0) return 0;
  const sorted = [...platformValues].map((value) => Math.max(0, value)).sort((a, b) => a - b);
  const below = sorted.filter((value) => value < raw).length;
  const equal = sorted.filter((value) => value === raw).length;
  return clamp(((below + equal * 0.5) / sorted.length) * 100);
}

function textOf(tool: Tool): string {
  return `${tool.name} ${tool.summary} ${tool.category} ${tool.pricing ?? ""} ${tool.meta}`.toLowerCase();
}

function hit(text: string, words: string[]): number {
  return words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0);
}

export function detectFlags(tool: Pick<Tool, "name" | "summary" | "category" | "license" | "pricing" | "source" | "meta" | "sources">) {
  const summary = tool.summary.replace(/^自动办事。/, "");
  const text = `${tool.name} ${summary} ${tool.pricing ?? ""} ${tool.meta}`.toLowerCase();
  const behavior = `${summary} ${tool.meta} ${tool.category}`.toLowerCase();
  const name = tool.name.toLowerCase();
  const chatOrSearchOnly = /用聊天的方式|问一个问题|生成或调整画面|打一句话就能出图/.test(summary);
  const isAgent =
    /智能体|自动化|工作流|看屏幕|看懂屏幕|帮你操作|技能包|操作浏览器|串成自动/.test(behavior) ||
    (/看屏幕|帮你操作|自动化/.test(name) && !chatOrSearchOnly) ||
    (/\bautomation\b|\bworkflow\b/.test(name) && /批量|步骤|自动|清单|流程/.test(behavior)) ||
    (/\bagents?\b/.test(name) && !chatOrSearchOnly && /助手|自动|操作|审查|上网找|处理消息|写代码|管理待办|办事|对话里/.test(`${name} ${behavior}`));
  const sources = tool.sources?.length ? tool.sources : [tool.source];
  const isMajorUpdate = tool.source === "官方更新" || sources.includes("官方更新") || /重大更新/.test(tool.meta);
  const open = tool.license === "开源";
  const trialOnly = /先免费试用|多数能先免费试用/.test(text);
  const paidGate = /内购|内购买|应用内购买|使用已有.+订阅|付费方案|付费版|\bpro\b|premier/.test(text);
  const free =
    open ||
    tool.source === "Hugging Face" ||
    (!trialOnly && !paidGate && /免费|开源|\bfree\b/.test(text));
  const pricingKind = open ? "open" : free ? "free" : trialOnly || paidGate || /订阅|付费|enterprise|企业/.test(text) ? "freemium" : "freemium";
  return { isAgent, isMajorUpdate, isFree: free, pricingKind };
}

function valueScore(tool: Tool): number {
  const text = textOf(tool);
  const relevance = relevanceScore(candidateFromTool(tool));
  let score = 28 + Math.min(42, relevance * 2);
  score += hit(text, ["打开就能用", "直接", "免费", "开源", "网页", "剪", "写", "修图", "记账"]) * 4;
  if (tool.source === "App Store" || tool.source === "Google Play" || tool.source === "浏览器扩展" || tool.source === "Mac 应用") score += 6;
  if (tool.license === "开源") score += 8;
  if (tool.curated || tool.dataOrigin === "seed") score += 8;
  score += Math.min(12, Math.max(0, toolSources(tool).length - 1) * 4);
  if (/随手记下想法和待办/.test(tool.summary) && !/智能|自动|聊天/.test(tool.summary)) score -= 14;
  return clamp(score);
}

function soloScore(tool: Tool): number {
  const text = textOf(tool);
  const relevance = relevanceScore(candidateFromTool(tool));
  let score = 26 + Math.min(36, relevance * 2);
  score += hit(text, ["一人", "个人", "创业", "赚钱", "成本", "免费", "开源", "效率", "自动", "客户", "发票", "内容"]) * 5;
  if (tool.category === "个人效率" || tool.category === "独立开发") score += 8;
  if (tool.license === "开源") score += 8;
  if (tool.curated || tool.dataOrigin === "seed") score += 6;
  if (/随手记下想法和待办/.test(tool.summary) && !/智能|自动|聊天/.test(tool.summary)) score -= 10;
  return clamp(score);
}

function innovationScore(tool: Tool): number {
  const text = textOf(tool);
  let score = 36;
  score += hit(text, ["生成", "智能", "自动", "开源", "本地", "一次", "直接"]) * 6;
  const ageDays = hoursSince(tool.firstSeenAt || tool.publishedAt) / 24;
  if (ageDays <= 7) score += 16;
  else if (ageDays <= 30) score += 8;
  return clamp(score);
}

function priceScore(tool: Tool): number {
  const flags = detectFlags(tool);
  if (tool.license === "开源" || flags.pricingKind === "open") return 96;
  if (flags.isFree || flags.pricingKind === "freemium") return 78;
  if (flags.pricingKind === "paid") return 42;
  return 60;
}

function easeScore(tool: Tool): number {
  if (tool.source === "App Store" || tool.source === "Google Play" || tool.source === "浏览器扩展" || tool.source === "Mac 应用") return 96;
  const text = textOf(tool);
  if (/命令行|cli|自己编译|self-host|部署/.test(text)) return 48;
  if (tool.source === "GitHub" || tool.source === "Hugging Face") return 62;
  return 84;
}

export function growthScore(snapshots: HeatSnapshot[], now = Date.now()): { score: number; velocity: number; basis: "delta" | "recency" } {
  const ordered = [...snapshots].sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  if (ordered.length >= 2) {
    const prev = ordered[ordered.length - 2];
    const last = ordered[ordered.length - 1];
    const hours = Math.max(1, (Date.parse(last.recordedAt) - Date.parse(prev.recordedAt)) / 3_600_000);
    const delta = last.normalizedHeat - prev.normalizedHeat;
    const velocity = delta / hours;
    return { score: clamp(50 + velocity * 18), velocity, basis: "delta" };
  }
  if (ordered.length === 1) {
    const age = hoursSince(ordered[0].recordedAt, now);
    const recency = clamp(100 - age * 1.2);
    return { score: clamp(28 + recency * 0.35), velocity: 0, basis: "recency" };
  }
  return { score: 20, velocity: 0, basis: "recency" };
}

export function latestDecayedHeat(snapshots: HeatSnapshot[], now = Date.now()): number {
  if (snapshots.length === 0) return 0;
  const latest = [...snapshots].sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0];
  return decayedHeat(latest.normalizedHeat, latest.recordedAt, now);
}

export function scoreTool(
  tool: Tool,
  snapshots: HeatSnapshot[],
  platformValues: number[],
  platformCount: number,
  now = Date.now(),
): { breakdown: ScoreBreakdown; heat: number; velocity: number; growthBasis: "delta" | "recency" } {
  const latest = [...snapshots].sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt))[0];
  const raw = latest?.rawHeat ?? tool.heat ?? 0;
  const percentile = percentileNormalize(raw, platformValues);
  const logged = logNormalize(raw, Math.max(...platformValues, raw, 1));
  const cross = clamp((percentile * 0.6 + logged * 0.4) + Math.max(0, platformCount - 1) * 12);
  const growth = growthScore(snapshots, now);
  const breakdown: ScoreBreakdown = {
    value: Math.round(valueScore(tool)),
    growth: Math.round(growth.score),
    solo: Math.round(soloScore(tool)),
    cross: Math.round(cross),
    innovation: Math.round(innovationScore(tool)),
    price: Math.round(priceScore(tool)),
    ease: Math.round(easeScore(tool)),
    total: 0,
  };
  breakdown.total = Math.round(
    breakdown.value * SCORE_WEIGHTS.value +
      breakdown.growth * SCORE_WEIGHTS.growth +
      breakdown.solo * SCORE_WEIGHTS.solo +
      breakdown.cross * SCORE_WEIGHTS.cross +
      breakdown.innovation * SCORE_WEIGHTS.innovation +
      breakdown.price * SCORE_WEIGHTS.price +
      breakdown.ease * SCORE_WEIGHTS.ease,
  );
  return {
    breakdown,
    heat: latestDecayedHeat(snapshots, now),
    velocity: growth.velocity,
    growthBasis: growth.basis,
  };
}

export function platformKey(tool: Tool): string {
  return tool.source;
}

export function crossPlatformCounts(tools: Tool[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const tool of tools) {
    const platforms = new Set(toolSources(tool));
    for (const other of tools) {
      if (other.id === tool.id) continue;
      if (sameCanonicalTool(tool, other) || (canonicalName(tool.name) && canonicalName(tool.name) === canonicalName(other.name))) {
        for (const source of toolSources(other)) platforms.add(source);
      }
    }
    counts.set(tool.id, Math.max(1, platforms.size));
  }
  return counts;
}

export function blendEditorScore(local: ScoreBreakdown, editor?: ScoreBreakdown): ScoreBreakdown {
  if (!editor) return local;
  const mixed = (key: keyof ScoreBreakdown) => Math.round(local[key] * 0.6 + editor[key] * 0.4);
  const breakdown: ScoreBreakdown = {
    value: mixed("value"),
    growth: mixed("growth"),
    solo: mixed("solo"),
    cross: Math.max(local.cross, mixed("cross")),
    innovation: mixed("innovation"),
    price: mixed("price"),
    ease: mixed("ease"),
    total: 0,
  };
  breakdown.total = Math.round(
    breakdown.value * SCORE_WEIGHTS.value +
      breakdown.growth * SCORE_WEIGHTS.growth +
      breakdown.solo * SCORE_WEIGHTS.solo +
      breakdown.cross * SCORE_WEIGHTS.cross +
      breakdown.innovation * SCORE_WEIGHTS.innovation +
      breakdown.price * SCORE_WEIGHTS.price +
      breakdown.ease * SCORE_WEIGHTS.ease,
  );
  return breakdown;
}

import { isPureChineseSummary } from "./plainSummary";
import { isPureChineseUseCase } from "./useCase";
import type { RawCandidate, ScoreBreakdown, Tool } from "./types";

const SCORE_KEYS = ["value", "growth", "solo", "cross", "innovation", "price", "ease"] as const;

export function chiefEditorEnabled(): boolean {
  const key = process.env.OPENAI_API_KEY?.trim();
  const base = process.env.OPENAI_BASE_URL?.trim();
  return Boolean(key || (base && base !== "https://api.openai.com/v1"));
}

function clampScore(value: unknown): number | null {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function readEditorScore(raw: unknown): ScoreBreakdown | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const next: Partial<ScoreBreakdown> = {};
  for (const key of SCORE_KEYS) {
    const value = clampScore(record[key]);
    if (value == null) return null;
    next[key] = value;
  }
  const total = clampScore(record.total);
  return {
    value: next.value ?? 0,
    growth: next.growth ?? 0,
    solo: next.solo ?? 0,
    cross: next.cross ?? 0,
    innovation: next.innovation ?? 0,
    price: next.price ?? 0,
    ease: next.ease ?? 0,
    total: total ?? 0,
  };
}

export type EditorVerdict = {
  keep: boolean;
  highlight?: string;
  useCase?: string;
  score?: ScoreBreakdown;
};

export async function reviewCandidate(tool: Tool, candidate: RawCandidate): Promise<EditorVerdict | null> {
  if (!chiefEditorEnabled()) return null;
  const key = process.env.OPENAI_API_KEY?.trim() || "local";
  const base = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "你是一人公司工具雷达的主编。只根据给出的资料判断。优先留下普通人能直接用、能提高效率、能代替重复劳动、能帮个人创业赚钱或降低成本、有实际用途、能独立运行的智能体和自动化工具，以及已有产品的重大功能更新。丢掉只有预约或即将上线、没有可用产品的介绍，纯新闻纯论文，大型企业基础设施，低质量套壳，以及无关硬件娱乐广告。highlight 和 useCase 必须是大白话中文，不要英文，不要“您”，不要“适合一人公司用来”。useCase 以“比如：”开头，写一个具体场景。分数是 0 到 100 的整数。只返回 JSON。",
          },
          {
            role: "user",
            content: JSON.stringify({
              name: tool.name,
              url: tool.url,
              source: tool.source,
              description: candidate.description.slice(0, 600),
              summary: tool.summary,
              criteria: {
                include: ["普通人能直接用", "提高个人效率", "代替重复劳动", "帮助个人创业赚钱或降低成本", "有实际用途", "能独立运行的智能体和自动化", "已有产品的重大更新"],
                drop: ["没有可用产品的概念宣传", "纯新闻纯论文", "大型企业基础设施", "低质量套壳", "无关硬件娱乐广告"],
              },
            }),
          },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const parsed = JSON.parse(data.choices?.[0]?.message?.content ?? "") as {
      decision?: string;
      highlight?: string;
      useCase?: string;
      scores?: unknown;
    };
    const keep = parsed.decision !== "reject";
    const highlight = parsed.highlight?.trim() ?? "";
    const useCase = parsed.useCase?.trim() ?? "";
    return {
      keep,
      highlight: isPureChineseSummary(highlight) ? highlight : undefined,
      useCase: isPureChineseUseCase(useCase) ? useCase : undefined,
      score: readEditorScore(parsed.scores) ?? undefined,
    };
  } catch {
    return null;
  }
}

export async function reviewNewTools(
  tools: Tool[],
  candidates: RawCandidate[],
  existing: Array<Pick<Tool, "id" | "name" | "url" | "sourceUrl">>,
): Promise<Tool[]> {
  if (!chiefEditorEnabled()) return tools;
  const { sameCanonicalTool } = await import("./identity");
  const fresh = tools
    .filter((tool) => !existing.some((item) => item.id === tool.id || sameCanonicalTool(item, tool)))
    .slice(0, 8);
  const verdicts = await Promise.all(
    fresh.map(async (tool) => {
      const candidate =
        candidates.find((item) => item.url === tool.url && item.source === tool.source) ??
        candidates.find((item) => item.name === tool.name);
      if (!candidate) return { id: tool.id, verdict: null };
      return { id: tool.id, verdict: await reviewCandidate(tool, candidate) };
    }),
  );
  const rejected = new Set<string>();
  const updated = new Map<string, Tool>();
  for (const item of verdicts) {
    const tool = fresh.find((entry) => entry.id === item.id);
    if (!tool || !item.verdict) continue;
    if (!item.verdict.keep) {
      rejected.add(tool.id);
      continue;
    }
    updated.set(tool.id, {
      ...tool,
      summary: item.verdict.highlight ?? tool.summary,
      useCase: item.verdict.useCase ?? tool.useCase,
      editorScore: item.verdict.score ?? tool.editorScore,
    });
  }
  return tools.filter((tool) => !rejected.has(tool.id)).map((tool) => updated.get(tool.id) ?? tool);
}

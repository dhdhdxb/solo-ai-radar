import type { Tool } from "./types";

const INTENTS: Array<{ words: string[]; tags?: string[]; free?: boolean; counterpart?: boolean }> = [
  { words: ["剪视频", "短视频", "去水印", "剪辑", "剪映", "字幕", "剪映"], tags: ["视频剪辑"] },
  { words: ["做图", "海报", "修图", "抠图", "封面", "生图", "设计"], tags: ["生图设计"] },
  { words: ["配音", "克隆声音", "声音克隆", "仿声", "播客", "旁白", "有声书"], tags: ["语音配音"] },
  { words: ["写代码", "做网站", "建站", "编程", "代码"], tags: ["AI 编程", "网页制作"] },
  { words: ["自动化", "自动办事", "工作流", "智能体"], tags: ["自动化"] },
  { words: ["笔记", "写作", "写稿", "待办"], tags: ["写作笔记"] },
  { words: ["插件", "扩展", "浏览器"], tags: ["浏览器插件"] },
  { words: ["免费", "白嫖", "开源"], free: true },
  { words: ["替代", "平替", "替换"], counterpart: true },
];

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "");
}

function tokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s,，、。！？；;：:]+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 1);
}

function fieldText(tool: Tool): string {
  return [
    tool.name,
    tool.summary,
    tool.useCase ?? "",
    ...(tool.tags ?? []),
    tool.category,
    tool.alternative ?? "",
    ...(tool.alternatives ?? []),
    tool.license,
    tool.pricing ?? "",
    tool.pricingKind ?? "",
    tool.source,
    ...(tool.sources ?? []),
  ]
    .join(" ")
    .toLowerCase();
}

function copyText(tool: Tool): string {
  return [tool.name, tool.summary, tool.useCase ?? "", tool.category, tool.pricing ?? "", tool.license]
    .join(" ")
    .toLowerCase();
}

function isOriginalProduct(tool: Tool, target: string): boolean {
  const name = normalize(tool.name);
  if (!target) return false;
  if (name.includes(target)) return true;
  if (target.includes("剪映") && (name.includes("capcut") || name.includes("剪映"))) return true;
  return false;
}

export function searchTools(tools: Tool[], query: string, tag?: string | null): Tool[] {
  const q = query.trim();
  const scoped = tag ? tools.filter((tool) => (tool.tags ?? []).includes(tag)) : tools;
  if (!q) {
    return [...scoped].sort((a, b) => (b.score?.total ?? 0) - (a.score?.total ?? 0) || b.heat - a.heat);
  }
  const compact = normalize(q);
  const parts = tokens(q);
  const intents = INTENTS.filter((intent) => intent.words.some((word) => compact.includes(normalize(word)) || q.includes(word)));
  const contentIntents = intents.filter((intent) => (intent.tags?.length ?? 0) > 0);
  const freeIntent = intents.some((intent) => intent.free);
  const counterpartIntent = intents.some((intent) => intent.counterpart);
  const counterpartTarget = counterpartIntent ? compact.replace(/替代|平替|替换|免费|开源|白嫖/g, "") : "";

  const ranked = scoped
    .map((tool) => {
      const text = fieldText(tool);
      const prose = copyText(tool);
      const compactText = normalize(text);
      let score = 0;
      let matched = false;

      if (normalize(tool.name).includes(compact) || (compact.length >= 2 && compact.includes(normalize(tool.name)) && normalize(tool.name).length >= 2)) {
        score += 40;
        matched = true;
      }
      for (const part of parts) {
        if (part.length < 2 && !/[\u4e00-\u9fff]/.test(part)) continue;
        if (normalize(tool.name).includes(normalize(part))) {
          score += 18;
          matched = true;
        } else if (compactText.includes(normalize(part))) {
          score += 8;
          matched = true;
        }
      }
      for (const intent of contentIntents) {
        if (intent.tags?.some((item) => (tool.tags ?? []).includes(item))) {
          score += 30;
          matched = true;
        }
        if (intent.words.some((word) => prose.includes(word.toLowerCase()))) {
          score += 14;
          matched = true;
        }
      }
      if ((tool.tags ?? []).some((item) => compact.includes(normalize(item)))) {
        score += 20;
        matched = true;
      }
      if (normalize(prose).includes("仿声") && compact.includes("克隆")) {
        score += 18;
        matched = true;
      }
      if (prose.includes("声音克隆") || prose.includes("克隆声音")) {
        score += 22;
        matched = true;
      }
      if (contentIntents.some((intent) => intent.tags?.includes("视频剪辑"))) {
        if (/剪辑|剪视频|去水印|剪映/.test(prose)) {
          score += 22;
          matched = true;
        } else if (/出图出视频|换脸|修图|修照片/.test(prose)) {
          score -= 10;
        }
      }
      if (counterpartTarget.includes("剪映") && /剪辑|剪视频|换它|免费剪辑/.test(prose) && !isOriginalProduct(tool, counterpartTarget)) {
        score += 16;
        matched = true;
      }

      if (freeIntent && (tool.isFree || tool.license === "开源")) {
        if (matched || contentIntents.length === 0) {
          score += 16;
          matched = true;
        }
      }

      if (counterpartIntent) {
        if (counterpartTarget.length >= 2) {
          const altText = normalize([tool.alternative ?? "", ...(tool.alternatives ?? [])].join(" "));
          if (isOriginalProduct(tool, counterpartTarget)) {
            score = 0;
            matched = false;
          } else if (altText.includes(counterpartTarget)) {
            score += 40;
            matched = true;
          } else if (matched) {
            score += 10;
          } else if (contentIntents.length === 0 && (tool.license === "开源" || tool.isFree || (tool.alternatives?.length ?? 0) > 0)) {
            score += 14;
            matched = true;
          }
        } else if (matched || contentIntents.length === 0) {
          if ((tool.alternatives?.length ?? 0) > 0 || tool.license === "开源" || tool.isFree) {
            score += 14;
            matched = true;
          }
        }
      }

      if (contentIntents.length > 0 && !matched) score = 0;
      if (score === 0 && compactText.includes(compact)) {
        score += 4;
        matched = true;
      }
      return { tool, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || (b.tool.score?.total ?? 0) - (a.tool.score?.total ?? 0) || b.tool.heat - a.tool.heat);
  return ranked.map((item) => item.tool);
}

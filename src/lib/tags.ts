import type { Tool } from "./types";

export const NICHE_TAGS = [
  "视频剪辑",
  "语音配音",
  "生图设计",
  "AI 编程",
  "自动化",
  "写作笔记",
  "桌面效率",
  "3D 与游戏",
  "模型跑分",
  "网页制作",
  "浏览器插件",
] as const;

export type NicheTag = (typeof NICHE_TAGS)[number];

const RULES: Array<{ tag: NicheTag; words: string[] }> = [
  { tag: "视频剪辑", words: ["剪视频", "剪辑", "短视频", "去水印", "成片", "视频生成", "出视频", "加字幕", "capcut", "剪映", "opencut"] },
  { tag: "语音配音", words: ["配音", "人声", "播客", "听写", "转写", "录音", "克隆声音", "声音克隆", "仿声", "克隆", "tts", "旁白", "有声书"] },
  { tag: "生图设计", words: ["出图", "生图", "海报", "修图", "抠图", "封面", "配图", "原型", "改图", "figma", "canva"] },
  { tag: "AI 编程", words: ["写代码", "改代码", "编程", "代码助手", "cursor", "opencode", "copilot"] },
  { tag: "自动化", words: ["自动化", "工作流", "智能体", "办事", "操作浏览器", "批量", "n8n"] },
  { tag: "写作笔记", words: ["写作", "写稿", "笔记", "待办", "选题", "notion", "长文", "写文案"] },
  { tag: "桌面效率", words: ["桌面", "窗口", "苹果电脑", "文件夹", "剪贴板", "效率工具"] },
  { tag: "3D 与游戏", words: ["3d", "三维", "游戏", "建模", "动画"] },
  { tag: "模型跑分", words: ["跑分", "模型榜", "谁更聪明", "artificial analysis"] },
  { tag: "网页制作", words: ["网页", "网站", "建站", "落地页"] },
  { tag: "浏览器插件", words: ["浏览器扩展", "浏览器插件", "装进浏览器", "chrome", "firefox", "扩展"] },
];

function haystack(tool: Pick<Tool, "name" | "summary" | "useCase" | "category" | "source" | "pricing" | "meta" | "license">): string {
  return [
    tool.name,
    tool.summary,
    tool.useCase ?? "",
    tool.category,
    tool.source,
    tool.pricing ?? "",
    tool.meta,
    tool.license,
  ]
    .join(" ")
    .toLowerCase();
}

function fallbackTag(tool: Pick<Tool, "category" | "source" | "name" | "summary" | "useCase">): NicheTag {
  const text = `${tool.name} ${tool.summary} ${tool.useCase ?? ""}`.toLowerCase();
  if (tool.source === "浏览器扩展") return "浏览器插件";
  if (tool.source === "Artificial Analysis") return "模型跑分";
  if (/配音|旁白|播客|录音|听写|仿声|有声书/.test(text)) return "语音配音";
  if (/剪辑|剪视频|短视频|字幕|视频/.test(text)) return "视频剪辑";
  if (/海报|封面|出图|修图|抠图|设计/.test(text)) return "生图设计";
  if (/笔记|写作|写稿|待办|写东西|改稿/.test(text)) return "写作笔记";
  if (/网页|网站|建站/.test(text)) return "网页制作";
  if (/代码|编程/.test(text)) return "AI 编程";
  if (tool.category === "音视频与创作") return "视频剪辑";
  if (tool.category === "设计与写作") return "生图设计";
  if (tool.category === "个人效率") return "桌面效率";
  if (tool.category === "独立开发") return "AI 编程";
  return "自动化";
}

export function assignTags(tool: Pick<Tool, "name" | "summary" | "useCase" | "category" | "source" | "pricing" | "meta" | "license">): NicheTag[] {
  const text = haystack(tool);
  const tags = RULES.filter((rule) => rule.words.some((word) => text.includes(word))).map((rule) => rule.tag);
  if (tool.source === "浏览器扩展" && !tags.includes("浏览器插件")) tags.unshift("浏览器插件");
  if (tool.source === "Artificial Analysis" && !tags.includes("模型跑分")) tags.unshift("模型跑分");
  const unique = [...new Set(tags)];
  if (unique.length === 0) unique.push(fallbackTag(tool));
  return unique.slice(0, 4);
}

export function tagCounts(tools: Array<Pick<Tool, "tags">>): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const tool of tools) {
    for (const tag of tool.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh"));
}

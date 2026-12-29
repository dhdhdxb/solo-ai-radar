import { plainSummary } from "./plainSummary";

import type { Category, LicenseKind, RawCandidate } from "./types";

const HARD_EXCLUDE = [
  "kubernetes",
  "k8s",
  "helm chart",
  "terraform",
  "ansible",
  "prometheus",
  "grafana",
  "istio",
  "kafka",
  "elasticsearch",
  "clickhouse operator",
  "postgres operator",
  "database internals",
  "query planner",
  "service mesh",
  "ci/cd pipeline",
  "devsecops",
  "observability",
  "distributed file system",
  "mlflow",
  "enterprise b2b",
  "salesforce",
  "malware",
  "ransomware",
  "exploit",
  "red team",
  "pentest",
  "vulnerability scanner",
  "c2 framework",
  "anti-detect",
  "fingerprint browser",
  "crypto miner",
  "nsfw",
  "onlyfans",
  "uncensored",
  "deepfake",
  "adults (18+)",
  "18+",
  "futa",
  "for adults",
  "hot ai photos",
  "trading agent",
  "license excluding",
  "mit-style permissive license",
  "agentic commerce",
  "store checkout",
  "marketplace",
  "banking",
  "casino",
  "dating",
  "vpn",
  "social app",
  "friends only",
  "for your bffs",
  "photo frame",
  "ask hn:",
  "mosquito",
  "morris worm",
  "逆向",
  "bypass",
];

const PRIORITY_BOOSTS: Array<{ score: number; words: string[] }> = [
  {
    score: 5,
    words: [
      "ready to use",
      "ready-to-use",
      "no code",
      "no-code",
      "download",
      "try free",
      "free trial",
      "web app",
      "打开就能用",
      "直接使用",
      "普通人",
      "不用写代码",
    ],
  },
  {
    score: 5,
    words: [
      "productivity",
      "todo",
      "notes",
      "notepad",
      "calendar",
      "clipboard",
      "meeting notes",
      "效率",
      "待办",
      "笔记",
      "个人效率",
    ],
  },
  {
    score: 5,
    words: [
      "automation",
      "automate",
      "repetitive",
      "transcri",
      "ocr",
      "summarize",
      "batch",
      "自动",
      "重复",
      "代劳",
      "批量",
    ],
  },
  {
    score: 5,
    words: [
      "invoice",
      "billing",
      "freelance",
      "indie",
      "solo",
      "monetiz",
      "pricing",
      "cost",
      "cheap",
      "赚钱",
      "创业",
      "降本",
      "成本",
      "一人公司",
      "独立开发",
    ],
  },
  {
    score: 4,
    words: [
      "open source",
      "open-source",
      "practical",
      "workflow",
      "editor",
      "generator",
      "开源",
      "实用",
      "工具",
      "应用",
    ],
  },
  {
    score: 5,
    words: [
      "agent",
      "assistant",
      "automation",
      "autonomous",
      "workflow",
      "copilot",
      "智能体",
      "助手",
      "自动化",
    ],
  },
  {
    score: 4,
    words: [
      "major update",
      "new feature",
      "now available",
      "introducing",
      "2.0",
      "v2",
      "what's new",
      "重大更新",
      "新功能",
      "全新版本",
    ],
  },
];

const USABLE_SIGNALS = [
  "github.com",
  "open source",
  "open-source",
  "download",
  "install",
  "app store",
  "google play",
  "try it",
  "demo",
  "web app",
  "开源",
  "下载",
  "工具",
  "应用",
  "可用",
];

const VAPORWARE = [
  "waitlist",
  "join the waitlist",
  "coming soon",
  "launching soon",
  "vaporware",
  "concept only",
  "request access",
  "即将上线",
  "即将推出",
  "预约体验",
  "概念宣传",
  "敬请期待",
];

const PURE_CONTENT = [
  "arxiv.org",
  "research paper",
  "preprint",
  "whitepaper",
  "white paper",
  "survey paper",
  "we propose",
  "theoretical",
  "news roundup",
  "press release",
  "论文",
  "预印本",
  "纯新闻",
  "理论研究",
];

const ENTERPRISE_INFRA = [
  "enterprise infrastructure",
  "for fortune 500",
  "data center",
  "kubernetes operator",
  "observability platform",
  "service mesh",
  "erp implementation",
  "企业级基础设施",
  "大型企业",
  "数据中心",
];

const THIN_WRAPPERS = [
  "chatgpt wrapper",
  "gpt wrapper",
  "openai wrapper",
  "llm wrapper",
  "wrapper for chatgpt",
  "wrapper for openai",
  "thin wrapper",
  "just a wrapper",
  "just calls openai",
  "another chatgpt",
  "chatgpt clone",
  "gpt clone",
  "chatgpt ui",
  "chatgpt frontend",
  "simple chatgpt",
  "套壳",
  "换皮",
  "低质量套壳",
];

const NOISE = [
  "game console",
  "smartphone review",
  "movie trailer",
  "celebrity",
  "sponsored",
  "advertisement",
  "buy followers",
  "crypto pump",
  "e-ink frame",
  "open-source laptop",
  "laptop from scratch",
  "benchmark for autonomous",
  "无关硬件",
  "娱乐新闻",
  "广告",
  "垃圾信息",
];

const KEEP = [
  "ai",
  "llm",
  "agent",
  "gpt",
  "claude",
  "openai",
  "ollama",
  "whisper",
  "diffusion",
  "comfyui",
  "video editor",
  "video",
  "audio",
  "music",
  "image",
  "photo",
  "design",
  "editor",
  "writing",
  "writer",
  "notebook",
  "productivity",
  "voice",
  "tts",
  "podcast",
  "caption",
  "subtitle",
  "thumbnail",
  "creator",
  "creative",
  "canvas",
  "illustration",
  "animation",
  "anime",
  "newsletter",
  "markdown",
  "workflow",
  "automation",
  "no-code",
  "local-first",
  "self-hosted",
  "mac app",
  "launcher",
  "clipboard",
  "ocr",
  "translate",
  "coding agent",
  "copilot",
  "notepad",
  "meeting notes",
  "transcri",
  "gradio",
  "工具",
  "开源",
  "应用",
  "剪辑",
  "写作",
  "设计",
  "效率",
];

const MOBILE_BLOCK_GENRES = [
  "games",
  "game",
  "social networking",
  "social",
  "shopping",
  "finance",
  "sports",
  "entertainment",
  "lifestyle",
  "medical",
  "navigation",
  "news",
  "weather",
  "stickers",
  "casino",
  "dating",
  "food & drink",
  "travel",
  "maps & navigation",
  "house & home",
  "parenting",
  "comics",
];

const NEWS_HOSTS = [
  "bloomberg.com",
  "nytimes.com",
  "youtube.com",
  "youtu.be",
  "journals.plos.org",
  "media.ccc.de",
  "wikipedia.org",
  "arxiv.org",
  "medium.com",
  "substack.com",
];

const READY_SIGNALS = [
  "github.com/",
  "apps.apple.com",
  "play.google.com",
  "download",
  "install",
  "open source",
  "open-source",
  "available now",
  "now available",
  "try free",
  "try it free",
  "下载",
  "开源仓库",
  "已经上线",
  "web app",
  "try it",
  "demo",
  "app store",
  "google play",
];

const ABANDONED = [
  "archived",
  "deprecated",
  "unmaintained",
  "no longer maintained",
  "looking for maintainer",
  "停止维护",
  "已归档",
  "不再维护",
];

const CATEGORY_RULES: Array<{ category: Category; words: string[] }> = [
  {
    category: "音视频与创作",
    words: [
      "video",
      "audio",
      "music",
      "voice",
      "tts",
      "podcast",
      "caption",
      "subtitle",
      "anime",
      "animation",
      "film",
      "dub",
      "song",
      "sound",
      "whisper",
      "editor video",
      "capcut",
    ],
  },
  {
    category: "设计与写作",
    words: [
      "design",
      "image",
      "photo",
      "illustration",
      "canvas",
      "draw",
      "write",
      "writing",
      "writer",
      "blog",
      "newsletter",
      "markdown",
      "copy",
      "logo",
      "ui design",
      "figma",
      "slide",
      "presentation",
      "book",
    ],
  },
  {
    category: "独立开发",
    words: [
      "coding agent",
      "codegen",
      "ide",
      "cli",
      "terminal",
      "developer",
      "sdk",
      "github",
      "open source",
      "self-hosted",
      "boilerplate",
      "deploy",
      "indie hacker",
    ],
  },
  {
    category: "个人效率",
    words: [
      "productivity",
      "note",
      "notebook",
      "todo",
      "calendar",
      "clipboard",
      "launcher",
      "window",
      "mac app",
      "meeting",
      "recorder",
      "ocr",
      "translate",
      "personal",
      "habit",
    ],
  },
  {
    category: "AI 与 Agent",
    words: ["ai", "llm", "agent", "assistant", "gpt", "claude", "openai", "grok", "ollama", "model", "chat", "rag"],
  },
];

function haystack(item: RawCandidate): string {
  return [item.name, item.description, item.language ?? "", item.topics.join(" "), item.url]
    .join(" ")
    .toLowerCase();
}

function hasTerm(text: string, word: string): boolean {
  if (word.length <= 3) {
    return new RegExp(`(?:^|[^a-z0-9])${word}(?:$|[^a-z0-9])`, "i").test(text);
  }
  return text.includes(word);
}

function hasAny(text: string, words: string[]): boolean {
  return words.some((word) => hasTerm(text, word) || text.includes(word));
}

function hasUsableProduct(item: RawCandidate, text: string): boolean {
  if (item.source === "GitHub" || item.source === "Hugging Face") return true;
  if (item.source === "App Store" || item.source === "Google Play") return true;
  if (item.source === "Artificial Analysis" || item.source === "AlternativeTo") return true;
  if (item.source === "浏览器扩展" || item.source === "Mac 应用" || item.source === "AI 工具目录" || item.source === "官方更新") return true;
  if (item.url.includes("github.com")) return true;
  return hasAny(text, USABLE_SIGNALS);
}

function hasReadyProduct(item: RawCandidate, text: string): boolean {
  if (item.archived) return false;
  if (item.source === "GitHub" || item.source === "Hugging Face") return true;
  if (item.source === "App Store" || item.source === "Google Play" || item.source === "Mac 应用") return true;
  if (item.source === "浏览器扩展" || item.source === "AI 工具目录" || item.source === "官方更新") return true;
  if (item.source === "Artificial Analysis" || item.source === "AlternativeTo") return true;
  if (/github\.com\/[^/\s]+\/[^/\s]+/.test(`${item.url} ${item.sourceUrl} ${text}`)) return true;
  if (item.url.includes("apps.apple.com") || item.url.includes("play.google.com")) return true;
  const host = hostOf(item.url);
  const discussionHost = ["news.ycombinator.com", "reddit.com", "producthunt.com", "v2ex.com"].includes(host);
  if (host && !discussionHost && !NEWS_HOSTS.some((news) => host === news || host.endsWith(`.${news}`))) return true;
  return hasAny(text, READY_SIGNALS);
}

function isWaitlistOnly(item: RawCandidate, text: string): boolean {
  if (!hasAny(text, VAPORWARE) && !hasAny(item.name.toLowerCase(), VAPORWARE)) return false;
  if (hasReadyProduct(item, text) && !hasAny(item.name.toLowerCase(), VAPORWARE)) {
    const onlyTeaser = /waitlist|coming soon|launching soon|request access|即将上线|即将推出|预约体验|敬请期待/.test(text);
    const readyNow = /download|install|github\.com\/|apps\.apple\.com|play\.google\.com|available now|now available|try free|open source|下载|已经上线/.test(text);
    return onlyTeaser && !readyNow;
  }
  return !hasReadyProduct(item, text) || hasAny(item.name.toLowerCase(), VAPORWARE);
}

function isAbandonedRepo(item: RawCandidate, text: string): boolean {
  if (item.source !== "GitHub") return false;
  if (item.archived) return true;
  if (hasAny(text, ABANDONED)) return true;
  if (!item.pushedAt) return false;
  const pushed = Date.parse(item.pushedAt);
  if (!Number.isFinite(pushed)) return false;
  const ageDays = (Date.now() - pushed) / 86_400_000;
  return ageDays > 730 && (item.stars ?? 0) < 80;
}

export function dropReason(item: RawCandidate): string | null {
  const text = haystack(item);
  if (HARD_EXCLUDE.some((word) => hasTerm(text, word) || text.includes(word))) {
    return "hard-exclude";
  }
  if (isAbandonedRepo(item, text)) {
    return "abandoned";
  }
  if (isWaitlistOnly(item, text)) {
    return "vaporware";
  }
  const host = hostOf(item.url);
  const contentHost = NEWS_HOSTS.some((news) => host === news || host.endsWith(`.${news}`));
  if ((hasAny(text, PURE_CONTENT) || contentHost) && !hasReadyProduct(item, text)) {
    return "pure-content";
  }
  if (hasAny(text, ENTERPRISE_INFRA)) {
    return "enterprise-infra";
  }
  if (hasAny(text, THIN_WRAPPERS) || /^(chatgpt|gpt|openai)[\s-]*(wrapper|clone|ui|frontend)$/i.test(item.name.trim())) {
    return "thin-wrapper";
  }
  if (hasAny(text, NOISE)) {
    return "noise";
  }
  return null;
}

export function isHardExcluded(item: RawCandidate): boolean {
  return dropReason(item) !== null;
}

export function relevanceScore(item: RawCandidate): number {
  const text = haystack(item);
  let score = 0;
  for (const word of KEEP) {
    if (hasTerm(text, word)) score += word.length > 4 ? 3 : 2;
  }
  for (const boost of PRIORITY_BOOSTS) {
    if (hasAny(text, boost.words)) score += boost.score;
  }
  if (item.source === "App Store" || item.source === "Google Play") score += 5;
  if (item.source === "浏览器扩展" || item.source === "Mac 应用") score += 4;
  if (item.openSourceHint) score += 1;
  if ((item.stars ?? 0) >= 50) score += 1;
  if (item.heat >= 50) score += 1;
  if (item.source === "编辑精选") score += 10;
  if (item.source === "官方更新") score += 8;
  return score;
}

export function candidateFromTool(tool: {
  name: string;
  url: string;
  sourceUrl: string;
  source: RawCandidate["source"];
  summary: string;
  stars: number | null;
  language: string | null;
  publishedAt: string;
  heat: number;
  license: string;
  category: string;
}): RawCandidate {
  return {
    name: tool.name,
    url: tool.url,
    sourceUrl: tool.sourceUrl,
    source: tool.source,
    description: `${tool.name}。${tool.summary}`,
    stars: tool.stars,
    heat: tool.heat,
    language: tool.language,
    publishedAt: tool.publishedAt,
    topics: [tool.category, tool.license],
    openSourceHint: tool.license === "开源",
  };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

const SOLO_SOURCE_SIGNALS = [
  "ai",
  "assistant",
  "writing",
  "writer",
  "grammar",
  "translat",
  "video",
  "editor",
  "photo",
  "design",
  "note",
  "markdown",
  "screenshot",
  "podcast",
  "transcri",
  "summar",
  "productiv",
  "automat",
  "ocr",
  "caption",
  "subtitle",
  "record",
  "clipboard",
  "todo",
  "task",
  "calendar",
  "invoice",
];

const SOLO_SOURCE_BLOCKS = [
  "instagram",
  "roblox",
  "netflix",
  "coupon",
  "cashback",
  "torrent",
  "hackintosh",
  "hackintool",
  "games-entertainment",
  "shopping",
  "cookie",
  "chess",
];

function passesSoloSourceGate(item: RawCandidate): boolean {
  if (item.source !== "浏览器扩展" && item.source !== "Mac 应用" && item.source !== "AI 工具目录") return true;
  const text = haystack(item);
  if (SOLO_SOURCE_BLOCKS.some((word) => text.includes(word))) return false;
  return SOLO_SOURCE_SIGNALS.some((word) => text.includes(word));
}

export function isSoloRelevant(item: RawCandidate): boolean {
  if (!item.name.trim() || !item.url.trim()) return false;
  if (dropReason(item)) return false;
  if (!passesSoloSourceGate(item)) return false;
  const host = hostOf(item.url);
  if (NEWS_HOSTS.some((news) => host === news || host.endsWith(`.${news}`))) return false;
  if (item.url.includes("/sponsors/")) return false;
  if (item.source === "Hacker News") {
    const title = item.description.toLowerCase();
    const show = title.startsWith("show hn");
    if (!show) return false;
  }
  if (item.source === "App Store" || item.source === "Google Play" || item.source === "Mac 应用") {
    const genreText = item.topics.join(" ").toLowerCase();
    if (MOBILE_BLOCK_GENRES.some((genre) => genreText.includes(genre))) return false;
  }
  const score = relevanceScore(item);
  const text = haystack(item);
  const ready = hasReadyProduct(item, text);
  if (!ready && item.source !== "V2EX") return false;
  if (item.source === "GitHub") return score >= 6;
  if (item.source === "Hacker News") return score >= 6;
  if (item.source === "Product Hunt") return score >= 5;
  if (item.source === "Reddit") return score >= 6;
  if (item.source === "App Store") return score >= 4;
  if (item.source === "Google Play") return score >= 4;
  if (item.source === "Hugging Face") return score >= 4;
  if (item.source === "Artificial Analysis") return score >= 2;
  if (item.source === "AlternativeTo") return score >= 3;
  if (item.source === "浏览器扩展" || item.source === "Mac 应用" || item.source === "AI 工具目录") return score >= 5;
  if (item.source === "官方更新") return true;
  if (item.source === "X") return score >= 5;
  if (item.source === "V2EX") {
    if (/游戏|打怪/.test(text) && !/工具|开源|应用/.test(text)) return false;
    if (/有啥|怎么获客|都来聊聊|求推荐|讨论一下/.test(text) && !/开源了|做了个|写了个|工具|插件|客户端/.test(text)) {
      return false;
    }
    if (/有啥|都来聊聊|求推荐/.test(text)) return false;
    return score >= 3;
  }
  return score >= 5;
}

export function assignCategory(item: RawCandidate): Category {
  const text = haystack(item);
  const name = item.name.toLowerCase();
  let best: { category: Category; score: number } = { category: "AI 与 Agent", score: 0 };
  for (const rule of CATEGORY_RULES) {
    const score = rule.words.reduce((sum, word) => sum + (hasTerm(text, word) ? 1 : 0), 0);
    if (score > best.score) best = { category: rule.category, score };
  }
  const namedAssistant = ["assistant", "chatbot", "llm", "chatgpt", "claude", "grok"].some((word) => name.includes(word));
  if (namedAssistant) return "AI 与 Agent";
  if (best.score > 0) return best.category;
  if (["assistant", "chatbot", "llm"].some((word) => hasTerm(text, word) || text.includes(word))) {
    return "AI 与 Agent";
  }
  if (["notepad", "notes", "todo", "to-do", "notebook"].some((word) => text.includes(word))) {
    return "个人效率";
  }
  return best.category;
}

export function detectLicense(item: RawCandidate): LicenseKind {
  if (item.source === "App Store" || item.source === "Google Play" || item.source === "Mac 应用") return "闭源";
  if (item.source === "GitHub" || item.source === "Hugging Face" || item.openSourceHint) return "开源";
  if (item.source === "Artificial Analysis" || item.source === "AlternativeTo") return "闭源";
  const text = haystack(item);
  if (
    text.includes("github.com") ||
    text.includes("open source") ||
    text.includes("open-source") ||
    text.includes("opensource") ||
    text.includes("mit license") ||
    text.includes("apache")
  ) {
    return "开源";
  }
  return "闭源";
}

export function chineseSummary(item: RawCandidate, category: Category): string {
  return plainSummary(item, category);
}

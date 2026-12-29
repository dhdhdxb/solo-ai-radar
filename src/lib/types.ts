export const CATEGORIES = [
  "AI 与 Agent",
  "音视频与创作",
  "设计与写作",
  "个人效率",
  "独立开发",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const SOURCES = [
  "GitHub",
  "Product Hunt",
  "Hacker News",
  "Reddit",
  "App Store",
  "Google Play",
  "Hugging Face",
  "V2EX",
  "Artificial Analysis",
  "AlternativeTo",
  "浏览器扩展",
  "Mac 应用",
  "AI 工具目录",
  "官方更新",
  "X",
  "编辑精选",
] as const;

export type SourceName = (typeof SOURCES)[number];

export type LicenseKind = "开源" | "闭源";

export type DataOrigin = "seed" | "live" | "migrated";

export type ScoreBreakdown = {
  value: number;
  growth: number;
  solo: number;
  cross: number;
  innovation: number;
  price: number;
  ease: number;
  total: number;
};

export type HeatSnapshot = {
  toolId: string;
  recordedAt: string;
  platform: string;
  rawHeat: number;
  normalizedHeat: number;
  stars: number | null;
};

export type Tool = {
  id: string;
  name: string;
  url: string;
  sourceUrl: string;
  source: SourceName;
  sources?: SourceName[];
  license: LicenseKind;
  category: Category;
  summary: string;
  useCase?: string;
  meta: string;
  stars: number | null;
  heat: number;
  language: string | null;
  pricing: string | null;
  alternative: string | null;
  publishedAt: string;
  collectedAt: string;
  firstSeenAt: string;
  lastSeenAt?: string;
  updatedAt?: string;
  curated: boolean;
  dataOrigin?: DataOrigin;
  isSeed?: boolean;
  isFree?: boolean;
  isAgent?: boolean;
  isMajorUpdate?: boolean;
  isMustSee?: boolean;
  mustSeeReason?: string | null;
  pricingKind?: string;
  alternatives?: string[];
  tags?: string[];
  score?: ScoreBreakdown;
  editorScore?: ScoreBreakdown;
  growthVelocity?: number;
  growthBasis?: "delta" | "recency";
};

export const RANKING_BOARDS = [
  { id: "solo-leverage", label: "一人公司杠杆榜" },
  { id: "creator", label: "内容创作神器榜" },
  { id: "cross-platform", label: "多平台口碑榜" },
  { id: "today", label: "今日新品榜" },
  { id: "hot24", label: "24小时热榜" },
  { id: "trend7", label: "7天趋势榜" },
  { id: "hot30", label: "30天热门榜" },
  { id: "growth", label: "涨幅最快榜" },
  { id: "gems", label: "小众潜力榜" },
  { id: "free", label: "免费工具榜" },
  { id: "open", label: "开源工具榜" },
  { id: "updates", label: "重大更新榜" },
  { id: "agents", label: "AI 智能体榜" },
] as const;

export const RANKING_GROUPS = [
  { label: "一人公司", ids: ["solo-leverage", "creator", "cross-platform", "agents", "gems", "free", "open"] },
  { label: "热度变化", ids: ["today", "hot24", "trend7", "hot30", "growth", "updates"] },
] as const;

export type RankingId = (typeof RANKING_BOARDS)[number]["id"];

export type SourceStatus = {
  ok: boolean;
  count: number;
  kept: number;
  ms: number;
  error: string | null;
  note?: string | null;
};

export type CollectStatus = {
  running: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  lastRunAt: string | null;
  trigger: "manual" | "schedule" | "cli" | null;
  message: string;
  added: number;
  updated: number;
  total: number;
  sources: Record<string, SourceStatus>;
};

export type RadarStore = {
  version: 1;
  updatedAt: string;
  lastCollect: CollectStatus | null;
  tools: Tool[];
};

export type RawCandidate = {
  name: string;
  url: string;
  sourceUrl: string;
  source: SourceName;
  description: string;
  stars: number | null;
  heat: number;
  language: string | null;
  publishedAt: string;
  topics: string[];
  openSourceHint: boolean;
  archived?: boolean;
  pushedAt?: string;
};

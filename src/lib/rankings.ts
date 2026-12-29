import { dbQueryTools } from "./radarDb";
import type { RankingId, Tool } from "./types";

const SQLITE_PLATFORMS = `max(1, coalesce(json_array_length(sources_json), 1))`;
const PG_PLATFORMS = `greatest(1, coalesce(json_array_length(sources_json::json), 1))`;

const BOARD_SQL: Record<RankingId, { sqlite: string; pg: string; hours?: number }> = {
  "solo-leverage": {
    sqlite: `select * from tools order by (score_value * 0.5 + score_solo * 0.3 + score_price * 0.2) desc, score_total desc limit 30`,
    pg: `select * from tools order by (score_value * 0.5 + score_solo * 0.3 + score_price * 0.2) desc, score_total desc limit 30`,
  },
  creator: {
    sqlite: `select * from tools where category in ('音视频与创作', '设计与写作') order by score_total desc, heat desc limit 30`,
    pg: `select * from tools where category in ('音视频与创作', '设计与写作') order by score_total desc, heat desc limit 30`,
  },
  "cross-platform": {
    sqlite: `select * from tools order by case when ${SQLITE_PLATFORMS} >= 2 then 1 else 0 end desc, ${SQLITE_PLATFORMS} desc, score_cross desc, score_total desc limit 30`,
    pg: `select * from tools order by case when ${PG_PLATFORMS} >= 2 then 1 else 0 end desc, ${PG_PLATFORMS} desc, score_cross desc, score_total desc limit 30`,
  },
  today: {
    hours: 24,
    sqlite: `select * from tools where first_seen_at >= ? order by score_total desc, heat desc limit 30`,
    pg: `select * from tools where first_seen_at >= $1 order by score_total desc, heat desc limit 30`,
  },
  hot24: {
    hours: 24,
    sqlite: `select * from tools where last_seen_at >= ? order by heat desc, score_total desc limit 30`,
    pg: `select * from tools where last_seen_at >= $1 order by heat desc, score_total desc limit 30`,
  },
  trend7: {
    hours: 24 * 7,
    sqlite: `select * from tools where last_seen_at >= ? order by (score_total * 0.7 + score_growth * 0.3) desc, heat desc limit 30`,
    pg: `select * from tools where last_seen_at >= $1 order by (score_total * 0.7 + score_growth * 0.3) desc, heat desc limit 30`,
  },
  hot30: {
    hours: 24 * 30,
    sqlite: `select * from tools where last_seen_at >= ? order by score_total desc, heat desc limit 30`,
    pg: `select * from tools where last_seen_at >= $1 order by score_total desc, heat desc limit 30`,
  },
  growth: {
    sqlite: `select * from tools order by growth_velocity desc, score_growth desc, heat desc limit 30`,
    pg: `select * from tools order by growth_velocity desc, score_growth desc, heat desc limit 30`,
  },
  gems: {
    sqlite: `select * from tools where score_value >= 55 and score_innovation >= 50 order by (score_value + score_innovation - heat) desc, score_total desc limit 30`,
    pg: `select * from tools where score_value >= 55 and score_innovation >= 50 order by (score_value + score_innovation - heat) desc, score_total desc limit 30`,
  },
  free: {
    sqlite: `select * from tools where is_free = 1 or license = '开源' order by score_total desc, heat desc limit 30`,
    pg: `select * from tools where is_free = 1 or license = '开源' order by score_total desc, heat desc limit 30`,
  },
  open: {
    sqlite: `select * from tools where license = '开源' order by score_total desc, stars desc limit 30`,
    pg: `select * from tools where license = '开源' order by score_total desc, stars desc limit 30`,
  },
  updates: {
    sqlite: `select * from tools where is_major_update = 1 order by last_seen_at desc, score_total desc limit 30`,
    pg: `select * from tools where is_major_update = 1 order by last_seen_at desc, score_total desc limit 30`,
  },
  agents: {
    sqlite: `select * from tools where is_agent = 1 order by score_total desc, heat desc limit 30`,
    pg: `select * from tools where is_agent = 1 order by score_total desc, heat desc limit 30`,
  },
};

function sinceIso(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

export async function queryRanking(board: RankingId): Promise<Tool[]> {
  const spec = BOARD_SQL[board];
  const params = spec.hours ? [sinceIso(spec.hours)] : [];
  return dbQueryTools(spec.sqlite, spec.pg, params);
}

export function rankToolsLocally(board: RankingId, tools: Tool[]): Tool[] {
  const now = Date.now();
  const within = (iso: string | undefined, hours: number) => {
    const stamp = Date.parse(iso || "");
    return Number.isFinite(stamp) && now - stamp <= hours * 3_600_000;
  };
  const byScore = (a: Tool, b: Tool) => (b.score?.total ?? 0) - (a.score?.total ?? 0) || b.heat - a.heat;
  const leverage = (tool: Tool) => (tool.score?.value ?? 0) * 0.5 + (tool.score?.solo ?? 0) * 0.3 + (tool.score?.price ?? 0) * 0.2;
  const platforms = (tool: Tool) => Math.max(1, new Set(tool.sources?.length ? tool.sources : [tool.source]).size);
  if (board === "solo-leverage") {
    return [...tools].sort((a, b) => leverage(b) - leverage(a) || (b.score?.total ?? 0) - (a.score?.total ?? 0)).slice(0, 30);
  }
  if (board === "creator") {
    return tools.filter((tool) => tool.category === "音视频与创作" || tool.category === "设计与写作").sort(byScore).slice(0, 30);
  }
  if (board === "cross-platform") {
    return [...tools]
      .sort((a, b) => {
        const aMulti = platforms(a) >= 2 ? 1 : 0;
        const bMulti = platforms(b) >= 2 ? 1 : 0;
        return bMulti - aMulti || platforms(b) - platforms(a) || (b.score?.cross ?? 0) - (a.score?.cross ?? 0) || (b.score?.total ?? 0) - (a.score?.total ?? 0);
      })
      .slice(0, 30);
  }
  if (board === "today") return tools.filter((tool) => within(tool.firstSeenAt, 24)).sort(byScore).slice(0, 30);
  if (board === "hot24") return tools.filter((tool) => within(tool.lastSeenAt || tool.collectedAt, 24)).sort((a, b) => b.heat - a.heat || (b.score?.total ?? 0) - (a.score?.total ?? 0)).slice(0, 30);
  if (board === "trend7") {
    return tools
      .filter((tool) => within(tool.lastSeenAt || tool.collectedAt, 24 * 7))
      .sort((a, b) => ((b.score?.total ?? 0) * 0.7 + (b.score?.growth ?? 0) * 0.3) - ((a.score?.total ?? 0) * 0.7 + (a.score?.growth ?? 0) * 0.3) || b.heat - a.heat)
      .slice(0, 30);
  }
  if (board === "hot30") return tools.filter((tool) => within(tool.lastSeenAt || tool.collectedAt, 24 * 30)).sort(byScore).slice(0, 30);
  if (board === "growth") return [...tools].sort((a, b) => (b.growthVelocity ?? 0) - (a.growthVelocity ?? 0) || (b.score?.growth ?? 0) - (a.score?.growth ?? 0) || b.heat - a.heat).slice(0, 30);
  if (board === "gems") {
    return tools
      .filter((tool) => (tool.score?.value ?? 0) >= 55 && (tool.score?.innovation ?? 0) >= 50)
      .sort((a, b) => ((b.score?.value ?? 0) + (b.score?.innovation ?? 0) - b.heat) - ((a.score?.value ?? 0) + (a.score?.innovation ?? 0) - a.heat))
      .slice(0, 30);
  }
  if (board === "free") return tools.filter((tool) => tool.isFree || tool.license === "开源").sort(byScore).slice(0, 30);
  if (board === "open") return tools.filter((tool) => tool.license === "开源").sort((a, b) => (b.score?.total ?? 0) - (a.score?.total ?? 0) || (b.stars ?? -1) - (a.stars ?? -1)).slice(0, 30);
  if (board === "updates") return tools.filter((tool) => tool.isMajorUpdate).sort((a, b) => Date.parse(b.lastSeenAt || b.collectedAt) - Date.parse(a.lastSeenAt || a.collectedAt) || (b.score?.total ?? 0) - (a.score?.total ?? 0)).slice(0, 30);
  return tools.filter((tool) => tool.isAgent).sort(byScore).slice(0, 30);
}

import { RANKING_BOARDS, type RankingId } from "./types";

const BOARD_IDS = new Set<string>(RANKING_BOARDS.map((item) => item.id));

export function clipQuery(value: string | null, max = 80): string {
  return (value ?? "").trim().slice(0, max);
}

export function parseRankingId(value: string | null): RankingId | null {
  if (!value || !BOARD_IDS.has(value)) return null;
  return value as RankingId;
}

export function parseAdminToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  if (token.length < 8 || token.length > 200) return null;
  return token;
}

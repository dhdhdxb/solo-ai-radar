import { guardApi } from "@/lib/apiGuard";
import { rankToolsLocally } from "@/lib/rankings";
import { loadStore } from "@/lib/storage";
import { RANKING_BOARDS } from "@/lib/types";
import { parseRankingId } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const blocked = await guardApi(request, "api");
  if (blocked) return blocked;
  const store = await loadStore();
  const url = new URL(request.url);
  const board = parseRankingId(url.searchParams.get("board"));
  if (url.searchParams.get("board") && !board) {
    return Response.json({ error: "未知榜单" }, { status: 400, headers: { "cache-control": "no-store" } });
  }
  if (board) {
    const tools = rankToolsLocally(board, store.tools);
    return Response.json({ board, tools }, { headers: { "cache-control": "no-store" } });
  }
  const boards = RANKING_BOARDS.map((item) => ({
    id: item.id,
    label: item.label,
    tools: rankToolsLocally(item.id, store.tools),
  }));
  return Response.json({ boards }, { headers: { "cache-control": "no-store" } });
}

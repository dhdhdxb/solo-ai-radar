import { guardApi } from "@/lib/apiGuard";
import { loadStore } from "@/lib/storage";
import { clipQuery } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const blocked = await guardApi(request, "api");
  if (blocked) return blocked;
  const query = clipQuery(new URL(request.url).searchParams.get("q")).toLowerCase();
  const store = await loadStore();
  if (!query) {
    return Response.json({ query, matches: [], alternatives: [] }, { headers: { "cache-control": "no-store" } });
  }
  const matches = store.tools.filter((tool) =>
    [tool.name, tool.summary, tool.category, tool.source].join(" ").toLowerCase().includes(query),
  );
  const names = new Set(matches.flatMap((tool) => tool.alternatives ?? []));
  const alternatives = store.tools.filter(
    (tool) =>
      (tool.license === "开源" || tool.isFree) &&
      (names.has(tool.name) ||
        matches.some((match) => match.category === tool.category && match.id !== tool.id)),
  );
  return Response.json(
    {
      query,
      matches: matches.slice(0, 12),
      alternatives: alternatives.slice(0, 12),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

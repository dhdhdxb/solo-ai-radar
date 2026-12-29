import { guardApi } from "@/lib/apiGuard";
import { loadStore, summarizeStore } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const blocked = await guardApi(request, "api");
  if (blocked) return blocked;
  const store = await loadStore();
  return Response.json(
    {
      tools: store.tools,
      summary: summarizeStore(store),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

import { allowedFetchSite, guardApi } from "@/lib/apiGuard";
import { readStatus, startCollection } from "@/lib/collector";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = await guardApi(request, "collect");
  if (blocked) return blocked;
  if (!allowedFetchSite(request)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const current = await readStatus();
  if (current.running) {
    return Response.json(current, { status: 202, headers: { "cache-control": "no-store" } });
  }

  const status = startCollection("manual");
  return Response.json(status, { status: 202, headers: { "cache-control": "no-store" } });
}

export async function GET(request: Request) {
  const blocked = await guardApi(request, "api");
  if (blocked) return blocked;
  const status = await readStatus();
  return Response.json(status, { headers: { "cache-control": "no-store" } });
}

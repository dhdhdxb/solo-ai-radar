import { guardApi } from "@/lib/apiGuard";
import { readStatus } from "@/lib/collector";
import { adminTokenConfigured } from "@/lib/adminAuth";
import { storeKind } from "@/lib/radarDb";
import { formatBeijing } from "@/lib/time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const blocked = await guardApi(request, "api");
  if (blocked) return blocked;
  const status = await readStatus();
  return Response.json(
    {
      ...status,
      lastRunAtBeijing: formatBeijing(status.lastRunAt),
      adminRequired: adminTokenConfigured(),
      store: storeKind(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

import { adminTokenConfigured, isAdminRequest } from "@/lib/adminAuth";
import { guardApi } from "@/lib/apiGuard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const blocked = await guardApi(request, "api");
  if (blocked) return blocked;
  return Response.json(
    {
      adminRequired: adminTokenConfigured(),
      unlocked: isAdminRequest(request),
    },
    { headers: { "cache-control": "no-store" } },
  );
}

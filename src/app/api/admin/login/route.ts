import { adminCookie, adminTokenConfigured, tokenMatches } from "@/lib/adminAuth";
import { allowedFetchSite, guardApi } from "@/lib/apiGuard";
import { parseAdminToken } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = await guardApi(request, "api");
  if (blocked) return blocked;
  if (!allowedFetchSite(request)) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }
  if (!adminTokenConfigured()) {
    return Response.json({ ok: true, adminRequired: false }, { headers: { "cache-control": "no-store" } });
  }
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "口令格式不对" }, { status: 400 });
  }
  const token = parseAdminToken((body as { token?: unknown })?.token);
  if (!token || !tokenMatches(token)) {
    return Response.json({ error: "管理员口令不正确" }, { status: 401, headers: { "cache-control": "no-store" } });
  }
  return Response.json(
    { ok: true, adminRequired: true },
    { headers: { "cache-control": "no-store", "set-cookie": adminCookie(token) } },
  );
}

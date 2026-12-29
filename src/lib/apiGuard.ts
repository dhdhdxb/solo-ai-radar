import { getIdentity, requireIdentity } from "../../cursor/identity";
import { requireAdmin } from "./adminAuth";
import { limitRequest } from "./rateLimit";

function hostedOnGrokBot(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

async function rateKey(request: Request): Promise<string> {
  if (!hostedOnGrokBot()) return "local";
  const identity = await getIdentity(request);
  return identity.verified ? identity.sub : "unsigned";
}

export async function guardApi(
  request: Request,
  kind: "api" | "collect" | "admin" = "api",
): Promise<Response | null> {
  if ((kind === "collect" || kind === "admin") && hostedOnGrokBot()) {
    const identity = await requireIdentity(request);
    if (identity instanceof Response) return identity;
    if (identity.stage === "preview") {
      return Response.json({ error: "预览环境不能改目录" }, { status: 403, headers: { "cache-control": "no-store" } });
    }
  } else if (kind === "collect" || kind === "admin") {
    const denied = requireAdmin(request);
    if (denied) return denied;
  }

  return limitRequest(await rateKey(request), kind === "collect" || kind === "admin" ? "collect" : "api");
}

export function allowedFetchSite(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (!site) return true;
  return site === "same-origin" || site === "none" || site === "same-site";
}

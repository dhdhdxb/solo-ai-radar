import { createHash, timingSafeEqual } from "node:crypto";

const COOKIE = "radar_admin";

export function adminTokenConfigured(): boolean {
  return (process.env.ADMIN_TOKEN?.trim() ?? "") !== "";
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function tokenMatches(candidate: string | null | undefined): boolean {
  const expected = process.env.ADMIN_TOKEN?.trim() ?? "";
  if (!expected || !candidate) return false;
  const left = digest(candidate);
  const right = digest(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function readAdminToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  const direct = request.headers.get("x-admin-token")?.trim();
  if (direct) return direct;
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function isAdminRequest(request: Request): boolean {
  if (!adminTokenConfigured()) return true;
  return tokenMatches(readAdminToken(request));
}

export function adminCookie(token: string): string {
  const secure = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "" ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure}`;
}

export function clearAdminCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function requireAdmin(request: Request): Response | null {
  if (isAdminRequest(request)) return null;
  return Response.json({ error: "需要管理员口令" }, { status: 401, headers: { "cache-control": "no-store" } });
}

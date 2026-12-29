const BLOCKED_SCHEMES = /^(javascript|data|vbscript|file):/i;

export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || BLOCKED_SCHEMES.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizeUrl(value: string): string {
  const safe = safeHttpUrl(value);
  if (!safe) return value.trim().toLowerCase();
  const url = new URL(safe);
  url.hash = "";
  url.hostname = url.hostname.replace(/^www\./, "").toLowerCase();
  if (url.pathname.endsWith("/") && url.pathname !== "/") {
    url.pathname = url.pathname.slice(0, -1);
  }
  const drop = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ref", "ref_src"];
  for (const key of drop) url.searchParams.delete(key);
  return url.toString().replace(/\/$/, "").toLowerCase();
}

export function normalizeName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "")
    .trim();
}

export function githubRepoFromUrl(value: string): string | null {
  const safe = safeHttpUrl(value);
  if (!safe) return null;
  const url = new URL(safe);
  if (url.hostname.replace(/^www\./, "") !== "github.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  return `${parts[0]}/${parts[1]}`.toLowerCase();
}

export function toolId(name: string, url: string): string {
  return `${normalizeName(name)}::${normalizeUrl(url)}`;
}

export function formatStars(stars: number | null): string | null {
  if (stars == null || !Number.isFinite(stars) || stars < 0) return null;
  if (stars >= 1_000_000) {
    return `${(stars / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  }
  if (stars >= 1000) {
    return `${(stars / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(Math.round(stars));
}

export function parseCompactCount(value: string | undefined): number {
  if (!value) return 0;
  const match = value.trim().toLowerCase().replace(/,/g, "").match(/^([\d.]+)\s*([km])?$/);
  if (!match) return Number(value.replace(/,/g, "")) || 0;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return 0;
  if (match[2] === "m") return Math.round(amount * 1_000_000);
  if (match[2] === "k") return Math.round(amount * 1000);
  return Math.round(amount);
}

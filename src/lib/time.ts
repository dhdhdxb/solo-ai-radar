export function nowIso(): string {
  return new Date().toISOString();
}

export function beijingDate(iso = nowIso()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export function formatBeijing(iso: string | null): string {
  if (!iso) return "尚未采集";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function isTodayBeijing(iso: string): boolean {
  return beijingDate(iso) === beijingDate();
}

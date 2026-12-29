import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { hasPostgres, sql } from "./db";
import { baselineSnapshots, rescoreTools } from "./enrich";
import {
  dbCountSnapshots,
  dbCountTools,
  dbGetMeta,
  dbInsertSnapshots,
  dbLoadSnapshots,
  dbLoadTools,
  dbReplaceTools,
  dbSetMeta,
  storeKind,
} from "./radarDb";
import { backupDataStore } from "./sqliteStore";
import { nowIso } from "./time";
import type { CollectStatus, RadarStore, Tool } from "./types";
import { candidateFromTool, chineseSummary, dropReason } from "./filter";
import { forceChineseSummary, isGenericSummary, isPureChineseSummary } from "./plainSummary";
import { assignTags } from "./tags";
import { buildUseCase, uniquifyUseCases } from "./useCase";
import { preferOfficialUrl, sameCanonicalTool, toolSources, unionSources } from "./identity";
import { safeHttpUrl, toolId } from "./urls";

const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";

function dataDir(): string {
  return process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
}

function storePath(): string {
  return path.join(dataDir(), "tools.json");
}

const memory = globalThis as unknown as {
  radarStore?: RadarStore;
  radarLock?: Promise<void>;
  radarReady?: Promise<void>;
};

function emptyStore(): RadarStore {
  return {
    version: 1,
    updatedAt: nowIso(),
    lastCollect: null,
    tools: [],
  };
}

function plainStatusMessage(message: string): string {
  return message
    .replace(/采集完成：新增 (\d+)，更新 (\d+)/, "找完了：新收录 $1 个，更新 $2 个")
    .replace("刚刚采集过，请稍后再试", "刚找过一轮，稍等一会儿再点")
    .replace("全部来源暂时不可用，已保留现有目录", "这会儿公开来源都没打开，先保留原来的目录");
}

function plainMeta(meta: string): string {
  return meta
    .replaceAll("开源可自托管或本地运行", "开源，可装在自己电脑上用")
    .replaceAll("开源可自托管", "开源，可装在自己电脑上用")
    .trim();
}

function plainToolSummary(tool: Tool): string {
  const summary = tool.summary.trim();
  const mobile = tool.source === "App Store" || tool.source === "Google Play";
  if (isPureChineseSummary(summary) && !isGenericSummary(summary)) return summary;
  const sourceText = summary
    .replace(/^[^：:]{1,80}[：:]/, "")
    .replace(/：这是一个[\s\S]*$/, "")
    .trim() || tool.name;
  const rewritten = chineseSummary(
    {
      name: tool.name,
      url: tool.url,
      sourceUrl: tool.sourceUrl,
      source: tool.source,
      description:
        tool.source === "V2EX" || isGenericSummary(summary)
          ? tool.name
          : isPureChineseSummary(summary)
            ? summary
            : `${tool.name}。${sourceText}`,
      stars: tool.stars,
      language: tool.language,
      topics: [tool.category, tool.license],
      publishedAt: tool.publishedAt,
      heat: tool.heat,
      openSourceHint: tool.license === "开源",
    },
    tool.category,
  );
  return isPureChineseSummary(rewritten) ? rewritten : forceChineseSummary(rewritten, tool.category, mobile);
}

function sanitizeTool(tool: Tool): Tool | null {
  const url = safeHttpUrl(tool.url);
  const sourceUrl = safeHttpUrl(tool.sourceUrl) ?? url;
  if (!url || !sourceUrl || !tool.name.trim()) return null;
  const origin = tool.dataOrigin ?? (tool.curated ? "seed" : "migrated");
  return {
    ...tool,
    name: tool.name.trim().slice(0, 120),
    url,
    sourceUrl,
    sources: toolSources(tool),
    summary: plainToolSummary(tool).slice(0, 280),
    useCase: buildUseCase({ ...tool, summary: plainToolSummary(tool) }).slice(0, 220),
    meta: plainMeta(tool.meta).slice(0, 220),
    tags: assignTags({ ...tool, summary: plainToolSummary(tool), useCase: buildUseCase({ ...tool, summary: plainToolSummary(tool) }) }),
    firstSeenAt: tool.firstSeenAt || tool.collectedAt,
    lastSeenAt: tool.lastSeenAt || tool.collectedAt,
    updatedAt: tool.updatedAt || tool.collectedAt,
    dataOrigin: origin,
    isSeed: origin === "seed" || tool.curated,
    curated: Boolean(tool.curated || origin === "seed"),
  };
}

function sameTool(a: Tool, b: Tool): boolean {
  return sameCanonicalTool(a, b);
}

function keepExistingTool(tool: Tool): boolean {
  if (tool.curated || tool.dataOrigin === "seed" || tool.dataOrigin === "migrated") return true;
  if (tool.source === "编辑精选") return true;
  if (tool.source === "Artificial Analysis" || tool.source === "AlternativeTo") return true;
  const candidate = candidateFromTool(tool);
  const reason = dropReason(candidate);
  if (reason === "hard-exclude" || reason === "enterprise-infra" || reason === "noise" || reason === "thin-wrapper") return false;
  if (tool.source === "V2EX" && /有啥|都来聊聊|求推荐/.test(`${tool.name} ${tool.summary}`)) return false;
  if (tool.dataOrigin === "live" && isGenericSummary(tool.summary)) return false;
  return true;
}

function dedupeTools(tools: Tool[], preserveExisting = false): Tool[] {
  const result: Tool[] = [];

  for (const raw of tools) {
    const tool = sanitizeTool(raw);
    if (!tool) continue;
    const index = result.findIndex((item) => sameTool(item, tool));
    if (index >= 0) {
      result[index] = mergeTool(result[index], tool);
      continue;
    }
    result.push(tool);
  }
  const kept = result.filter((tool) => {
    if (tool.dataOrigin === "live" && isGenericSummary(tool.summary)) return false;
    return preserveExisting || keepExistingTool(tool);
  });
  return uniquifyUseCases(uniquifySummaries(kept));
}

function uniquifySummaries(tools: Tool[]): Tool[] {
  const seen = new Map<string, number>();
  return tools.map((tool) => {
    const count = seen.get(tool.summary) ?? 0;
    seen.set(tool.summary, count + 1);
    if (count === 0) return tool;
    const categoryLabel = tool.category === "AI 与 Agent" ? "智能助手" : tool.category;
    const extra = `同属${categoryLabel}，这是其中第${count + 1}款${tool.license}选择。`;
    const summary = `${tool.summary.replace(/。$/, "")}。${extra}`;
    return { ...tool, summary: summary.slice(0, 280) };
  });
}

export function mergeTool(current: Tool, incoming: Tool): Tool {
  const curated = current.curated || incoming.curated;
  const preferCurrent = current.curated && !incoming.curated;
  const origin = current.dataOrigin === "seed" || current.curated
    ? "seed"
    : incoming.dataOrigin === "live"
      ? current.dataOrigin === "migrated"
        ? "migrated"
        : "live"
      : current.dataOrigin ?? incoming.dataOrigin ?? "migrated";
  const officialRefresh = incoming.source === "官方更新" && current.source !== "官方更新";
  if (incoming.source === "官方更新" && current.source === "官方更新") {
    return {
      ...current,
      summary: incoming.summary || current.summary,
      useCase: incoming.useCase || current.useCase,
      pricing: current.pricing || incoming.pricing,
      sources: unionSources(current, incoming),
      lastSeenAt: incoming.lastSeenAt || incoming.collectedAt || current.lastSeenAt,
      updatedAt: incoming.updatedAt || nowIso(),
      publishedAt: incoming.publishedAt || current.publishedAt,
      heat: Math.max(current.heat || 0, incoming.heat || 0),
    };
  }
  if (officialRefresh) {
    const meta = current.meta.includes("重大更新") ? current.meta : `${current.meta} · 重大更新`;
    return {
      ...current,
      sources: unionSources(current, incoming),
      meta,
      heat: Math.max(current.heat || 0, incoming.heat || 0),
      lastSeenAt: incoming.lastSeenAt || incoming.collectedAt || current.lastSeenAt,
      updatedAt: incoming.updatedAt || nowIso(),
      publishedAt: incoming.publishedAt || current.publishedAt,
    };
  }
  return {
    ...current,
    ...incoming,
    id: current.id,
    name: preferCurrent ? current.name : incoming.name || current.name,
    url: preferCurrent ? current.url : preferOfficialUrl(current.url, incoming.url || current.url),
    sourceUrl: current.sourceUrl || incoming.sourceUrl,
    source: current.curated || current.dataOrigin === "seed" ? current.source : current.source || incoming.source,
    sources: unionSources(current, incoming),
    license: preferCurrent ? current.license : incoming.license || current.license,
    category: preferCurrent ? current.category : incoming.category || current.category,
    summary: preferCurrent ? current.summary : current.summary || incoming.summary,
    useCase: preferCurrent ? current.useCase || incoming.useCase : current.useCase || incoming.useCase,
    meta: preferCurrent ? current.meta : current.meta || incoming.meta,
    stars: current.stars == null && incoming.stars == null ? null : Math.max(current.stars ?? 0, incoming.stars ?? 0),
    heat: Math.max(current.heat || 0, incoming.heat || 0),
    language: incoming.language ?? current.language,
    pricing: current.pricing || incoming.pricing,
    alternative: current.alternative ?? incoming.alternative,
    publishedAt: current.publishedAt || incoming.publishedAt,
    collectedAt: incoming.collectedAt || current.collectedAt,
    firstSeenAt: current.firstSeenAt || incoming.firstSeenAt || current.collectedAt,
    lastSeenAt: incoming.lastSeenAt || incoming.collectedAt || current.lastSeenAt,
    updatedAt: incoming.updatedAt || nowIso(),
    curated,
    dataOrigin: origin,
    isSeed: origin === "seed",
    editorScore: incoming.editorScore ?? current.editorScore,
  };
}

async function readJsonStore(): Promise<RadarStore | null> {
  try {
    const raw = await readFile(storePath(), "utf8");
    const parsed = JSON.parse(raw) as RadarStore;
    if (!parsed || !Array.isArray(parsed.tools)) return null;
    return {
      version: 1,
      updatedAt: parsed.updatedAt || nowIso(),
      lastCollect: parsed.lastCollect ?? null,
      tools: dedupeTools(
        parsed.tools.map((tool) => ({
          ...tool,
          dataOrigin: tool.curated ? "seed" : tool.dataOrigin ?? "migrated",
        })),
        true,
      ),
    };
  } catch {
    return null;
  }
}

async function writeJsonStore(store: RadarStore): Promise<void> {
  if (published) return;
  try {
    await mkdir(dataDir(), { recursive: true });
    await writeFile(storePath(), `${JSON.stringify(store, null, 2)}\n`, "utf8");
  } catch (error) {
    console.warn("json store write skipped:", error instanceof Error ? error.message : error);
  }
}

async function readLegacySqlStore(): Promise<RadarStore | null> {
  if (!(hasPostgres() || published)) return null;
  try {
    const rows = await sql<{ payload: RadarStore }>(
      "select payload from radar_store where id = $1",
      ["main"],
    );
    const payload = rows[0]?.payload;
    if (!payload || !Array.isArray(payload.tools)) return null;
    return {
      version: 1,
      updatedAt: payload.updatedAt || nowIso(),
      lastCollect: payload.lastCollect ?? null,
      tools: dedupeTools(payload.tools, true),
    };
  } catch {
    return null;
  }
}

async function writeLegacySqlStore(store: RadarStore): Promise<void> {
  if (!(hasPostgres() || published)) return;
  await sql(
    `insert into radar_store (id, payload, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (id) do update set payload = excluded.payload, updated_at = now()`,
    ["main", JSON.stringify(store)],
  );
}

async function migrateIfNeeded(): Promise<void> {
  memory.radarReady ??= (async () => {
    const count = await dbCountTools();
    if (count > 0) return;

    await backupDataStore("pre-migrate");
    const jsonStore = (await readJsonStore()) ?? (await readLegacySqlStore()) ?? emptyStore();
    const imported = jsonStore.tools.map((tool) =>
      sanitizeTool({
        ...tool,
        dataOrigin: tool.curated ? "seed" : "migrated",
        isSeed: Boolean(tool.curated),
        lastSeenAt: tool.lastSeenAt || tool.collectedAt,
        updatedAt: tool.updatedAt || tool.collectedAt,
      }),
    ).filter((tool): tool is Tool => Boolean(tool));

    if (imported.length === 0) return;

    await dbReplaceTools(imported);
    if ((await dbCountSnapshots()) === 0) {
      await dbInsertSnapshots(baselineSnapshots(imported, nowIso()));
    }
    if (jsonStore.lastCollect) {
      await dbSetMeta("lastCollect", JSON.stringify(jsonStore.lastCollect));
    }
    await dbSetMeta("migratedAt", nowIso());
    await dbSetMeta("storeKind", storeKind());
  })().catch((error: unknown) => {
    memory.radarReady = undefined;
    throw error;
  });
  await memory.radarReady;
}

async function hydrateStore(): Promise<RadarStore> {
  await migrateIfNeeded();
  const tools = dedupeTools(await dbLoadTools(), true);
  const snapshots = await dbLoadSnapshots();
  const scored = rescoreTools(tools, snapshots);
  await dbReplaceTools(scored);

  const lastRaw = await dbGetMeta("lastCollect");
  let lastCollect: CollectStatus | null = null;
  if (lastRaw) {
    try {
      lastCollect = JSON.parse(lastRaw) as CollectStatus;
    } catch {
      lastCollect = null;
    }
  }
  if (lastCollect?.message) {
    lastCollect = { ...lastCollect, message: plainStatusMessage(lastCollect.message) };
  }

  return {
    version: 1,
    updatedAt: nowIso(),
    lastCollect,
    tools: scored,
  };
}

export async function loadStore(): Promise<RadarStore> {
  if (memory.radarStore) {
    const snapshots = await dbLoadSnapshots();
    const tools = rescoreTools(memory.radarStore.tools, snapshots);
    memory.radarStore = { ...memory.radarStore, tools };
    return memory.radarStore;
  }

  const store = await hydrateStore();
  memory.radarStore = store;
  await writeJsonStore(store);
  await writeLegacySqlStore(store).catch((error) => {
    console.warn("legacy sql export skipped:", error instanceof Error ? error.message : error);
  });
  return store;
}

export async function saveStore(store: RadarStore): Promise<RadarStore> {
  const snapshots = await dbLoadSnapshots();
  const next: RadarStore = {
    version: 1,
    updatedAt: nowIso(),
    lastCollect: store.lastCollect,
    tools: rescoreTools(dedupeTools(store.tools), snapshots),
  };
  await dbReplaceTools(next.tools);
  if (next.lastCollect) {
    await dbSetMeta("lastCollect", JSON.stringify(next.lastCollect));
  }
  memory.radarStore = next;
  await writeJsonStore(next);
  await writeLegacySqlStore(next).catch((error) => {
    console.warn("legacy sql export skipped:", error instanceof Error ? error.message : error);
  });
  return next;
}

export async function recordHeatSnapshots(tools: Tool[], recordedAt: string): Promise<void> {
  const { liveSnapshots } = await import("./enrich");
  await dbInsertSnapshots(liveSnapshots(tools, recordedAt));
  memory.radarStore = undefined;
}

export async function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const previous = memory.radarLock ?? Promise.resolve();
  let release: () => void = () => undefined;
  memory.radarLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
}

export function summarizeStore(store: RadarStore) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const isToday = (iso: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso)) === today;

  return {
    total: store.tools.length,
    closed: store.tools.filter((tool) => tool.license === "闭源").length,
    open: store.tools.filter((tool) => tool.license === "开源").length,
    today: store.tools.filter((tool) => isToday(tool.firstSeenAt || tool.collectedAt)).length,
    live: store.tools.filter((tool) => tool.dataOrigin === "live").length,
    seed: store.tools.filter((tool) => tool.dataOrigin === "seed" || tool.curated).length,
    migrated: store.tools.filter((tool) => tool.dataOrigin === "migrated").length,
    store: storeKind(),
    updatedAt: store.updatedAt,
    lastCollect: store.lastCollect,
  };
}

export function upsertTools(existing: Tool[], incoming: Tool[]): { tools: Tool[]; added: number; updated: number } {
  const tools = [...existing];
  let added = 0;
  let updated = 0;

  for (const item of incoming) {
    const clean = sanitizeTool(item);
    if (!clean) continue;
    const index = tools.findIndex((tool) => sameTool(tool, clean));
    if (index >= 0) {
      tools[index] = mergeTool(tools[index], clean);
      updated += 1;
    } else {
      tools.push({ ...clean, id: clean.id || toolId(clean.name, clean.url) });
      added += 1;
    }
  }

  return { tools: dedupeTools(tools), added, updated };
}

export function idleStatus(partial?: Partial<CollectStatus>): CollectStatus {
  return {
    running: false,
    startedAt: null,
    finishedAt: null,
    lastRunAt: null,
    trigger: null,
    message: "尚未采集",
    added: 0,
    updated: 0,
    total: 0,
    sources: {},
    ...partial,
  };
}

export function invalidateStoreCache(): void {
  memory.radarStore = undefined;
}

import { reviewNewTools } from "./chiefEditor";
import { assignCategory, detectLicense, isSoloRelevant, relevanceScore } from "./filter";
import { collectAiDirectories } from "./sources/aidirectories";
import { collectAlternativeTo } from "./sources/alternativeto";
import { collectAppStore } from "./sources/appstore";
import { collectExtensions } from "./sources/extensions";
import { collectMacApps } from "./sources/macapps";
import { collectOfficialUpdates } from "./sources/officialUpdates";
import { collectArtificialAnalysis } from "./sources/artificialanalysis";
import { collectGitHub } from "./sources/github";
import { collectGooglePlay } from "./sources/googleplay";
import { collectHackerNews } from "./sources/hackernews";
import { collectHuggingFace } from "./sources/huggingface";
import { collectProductHunt } from "./sources/producthunt";
import { collectReddit } from "./sources/reddit";
import { collectV2ex } from "./sources/v2ex";
import { collectX, xCollectorConfigured } from "./sources/x";
import { forceChineseSummary, isGenericSummary, isPureChineseSummary } from "./plainSummary";
import { assignTags } from "./tags";
import { buildUseCase } from "./useCase";
import { buildPlainSummary } from "./translate";
import { dbSaveRun } from "./radarDb";
import { idleStatus, loadStore, saveStore, upsertTools, withStoreLock } from "./storage";
import { observationSnapshots } from "./enrich";
import { dbInsertSnapshots } from "./radarDb";
import { nowIso } from "./time";
import type { CollectStatus, RawCandidate, SourceStatus, Tool } from "./types";
import { toolId } from "./urls";

const SOURCE_JOBS = [
  { key: "GitHub", run: collectGitHub },
  { key: "Hacker News", run: collectHackerNews },
  { key: "Product Hunt", run: collectProductHunt },
  { key: "Reddit", run: collectReddit },
  { key: "App Store", run: collectAppStore },
  { key: "Google Play", run: collectGooglePlay },
  { key: "Hugging Face", run: collectHuggingFace },
  { key: "V2EX", run: collectV2ex },
  { key: "Artificial Analysis", run: collectArtificialAnalysis },
  { key: "AlternativeTo", run: collectAlternativeTo },
  { key: "浏览器扩展", run: collectExtensions },
  { key: "Mac 应用", run: collectMacApps },
  { key: "AI 工具目录", run: collectAiDirectories },
  { key: "官方更新", run: collectOfficialUpdates, keep: 20 },
  { key: "X", run: collectX },
] as const;

const runtime = globalThis as unknown as {
  collectStatus?: CollectStatus;
  collectPromise?: Promise<CollectStatus>;
  lastCollectStarted?: number;
};

async function candidateToTool(item: RawCandidate): Promise<Tool> {
  const category = assignCategory(item);
  const license = detectLicense(item);
  const collectedAt = nowIso();
  const mobile = item.source === "App Store" || item.source === "Google Play";
  const pricing = mobile
    ? item.language || (item.source === "App Store" ? "iOS · 闭源应用" : "Android · 闭源应用")
    : item.source === "浏览器扩展" || item.source === "Mac 应用"
      ? item.language || (item.source === "浏览器扩展" ? "浏览器扩展" : "苹果电脑应用")
    : item.source === "官方更新"
      ? license === "开源"
        ? "开源，刚发布了能直接用的更新"
        : "官方刚发布，打开就能先试用"
    : license === "开源"
      ? item.language
        ? `${item.language} · 开源，可装在自己电脑上用`
        : "开源，可免费拿走使用"
      : "要注册或订阅的产品，多数能先免费试用";
  return {
    id: toolId(item.name, item.url),
    name: item.name,
    url: item.url,
    sourceUrl: item.sourceUrl,
    source: item.source,
    sources: [item.source],
    license,
    category,
    summary: await (async () => {
      const summary = await buildPlainSummary(item, category);
      return isPureChineseSummary(summary) ? summary : forceChineseSummary(summary, category, mobile);
    })(),
    useCase: buildUseCase({ name: item.name, summary: item.description, category, source: item.source }),
    tags: assignTags({
      name: item.name,
      summary: item.description,
      useCase: buildUseCase({ name: item.name, summary: item.description, category, source: item.source }),
      category,
      source: item.source,
      pricing,
      meta: item.topics.join(" "),
      license,
    }),
    meta: [pricing, item.source, item.topics.includes("重大更新") ? "重大更新" : "", collectedAt.slice(0, 10)].filter(Boolean).join(" · "),
    stars: item.stars,
    heat: item.heat,
    language: item.language,
    pricing,
    alternative: null,
    publishedAt: item.publishedAt || collectedAt,
    collectedAt,
    firstSeenAt: collectedAt,
    lastSeenAt: collectedAt,
    updatedAt: collectedAt,
    curated: false,
    dataOrigin: "live",
    isSeed: false,
  };
}

function setStatus(status: CollectStatus) {
  runtime.collectStatus = status;
}

export function getLiveStatus(): CollectStatus | null {
  return runtime.collectStatus ?? null;
}

export async function readStatus(): Promise<CollectStatus> {
  if (runtime.collectStatus) return runtime.collectStatus;
  const store = await loadStore();
  return store.lastCollect ?? idleStatus({ total: store.tools.length, message: "已载入本地目录" });
}

async function runSource(
  key: string,
  run: () => Promise<RawCandidate[]>,
  keep = 8,
): Promise<{ key: string; items: RawCandidate[]; status: SourceStatus }> {
  const started = Date.now();
  if (key === "X" && !xCollectorConfigured()) {
    return {
      key,
      items: [],
      status: {
        ok: true,
        count: 0,
        kept: 0,
        ms: Date.now() - started,
        error: null,
        note: "未设置 X_BEARER_TOKEN 或 X_RSS_FEEDS，已跳过",
      },
    };
  }
  try {
    const raw = await run();
    const seen = new Set<string>();
    const kept = raw
      .filter(isSoloRelevant)
      .filter((item) => {
        const key = item.name.trim().toLowerCase().replace(/\s+/g, " ");
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => relevanceScore(b) - relevanceScore(a) || b.heat - a.heat)
      .slice(0, keep);
    return {
      key,
      items: kept,
      status: {
        ok: true,
        count: raw.length,
        kept: kept.length,
        ms: Date.now() - started,
        error: null,
      },
    };
  } catch (error) {
    return {
      key,
      items: [],
      status: {
        ok: false,
        count: 0,
        kept: 0,
        ms: Date.now() - started,
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

export async function runCollection(
  trigger: CollectStatus["trigger"] = "manual",
): Promise<CollectStatus> {
  if (runtime.collectPromise) return runtime.collectPromise;

  const cooldownMs = 45_000;
  if (
    trigger === "manual" &&
    runtime.lastCollectStarted &&
    Date.now() - runtime.lastCollectStarted < cooldownMs
  ) {
    const current = await readStatus();
    const cooled = {
      ...current,
      running: false,
      message: "刚找过一轮，稍等一会儿再点",
    };
    setStatus(cooled);
    return cooled;
  }

  runtime.lastCollectStarted = Date.now();
  runtime.collectPromise = withStoreLock(async () => {
    const startedAt = nowIso();
    const status: CollectStatus = idleStatus({
      running: true,
      startedAt,
      trigger,
      message: "正在从公开网站找新工具…",
    });
    setStatus(status);

    const settled = await Promise.all(
      SOURCE_JOBS.map(async (job) => {
        const result = await runSource(job.key, job.run, "keep" in job ? job.keep : 8);
        status.sources[job.key] = result.status;
        status.message = `${job.key} ${result.status.ok ? "看完了" : "这会儿没打开"}，接着看别处…`;
        setStatus({ ...status, sources: { ...status.sources } });
        return result;
      }),
    );

    const candidates = settled.flatMap((result) => result.items);
    const incoming = await Promise.all(candidates.map(candidateToTool));
    const store = await loadStore();
    const reviewed = (await reviewNewTools(incoming, candidates, store.tools)).filter((tool) => !isGenericSummary(tool.summary));
    const merged = upsertTools(store.tools, reviewed);
    const finishedAt = nowIso();
    if (reviewed.length > 0) {
      await dbInsertSnapshots(observationSnapshots(reviewed, merged.tools, finishedAt));
    }
    const okCount = settled.filter((result) => result.status.ok).length;
    const finalStatus: CollectStatus = {
      running: false,
      startedAt,
      finishedAt,
      lastRunAt: finishedAt,
      trigger,
      message:
        okCount === 0
          ? "这会儿公开来源都没打开，先保留原来的目录"
          : `找完了：新收录 ${merged.added} 个，更新 ${merged.updated} 个`,
      added: merged.added,
      updated: merged.updated,
      total: merged.tools.length,
      sources: Object.fromEntries(settled.map((result) => [result.key, result.status])),
    };

    await saveStore({
      ...store,
      tools: merged.tools,
      lastCollect: finalStatus,
    });
    await dbSaveRun(finalStatus);
    setStatus(finalStatus);
    return finalStatus;
  }).finally(() => {
    runtime.collectPromise = undefined;
  });

  return runtime.collectPromise;
}

export function startCollection(trigger: CollectStatus["trigger"] = "manual"): CollectStatus {
  if (runtime.collectPromise || runtime.collectStatus?.running) {
    return (
      runtime.collectStatus ??
      idleStatus({ running: true, trigger, message: "还在找新工具…" })
    );
  }

  const cooldownMs = 45_000;
  if (
    trigger === "manual" &&
    runtime.lastCollectStarted &&
    Date.now() - runtime.lastCollectStarted < cooldownMs
  ) {
    const cooled = idleStatus({
      ...(runtime.collectStatus ?? {}),
      running: false,
      message: "刚找过一轮，稍等一会儿再点",
    });
    setStatus(cooled);
    return cooled;
  }

  const started = idleStatus({
    running: true,
    startedAt: nowIso(),
    trigger,
    message: "开始找新工具了…",
    lastRunAt: runtime.collectStatus?.lastRunAt ?? null,
  });
  setStatus(started);
  void runCollection(trigger)
    .then((finalStatus) => {
      if (!finalStatus.running) setStatus(finalStatus);
    })
    .catch((error: unknown) => {
      setStatus(
        idleStatus({
          running: false,
          finishedAt: nowIso(),
          lastRunAt: runtime.collectStatus?.lastRunAt ?? null,
          trigger,
          message: error instanceof Error ? error.message : "这一轮没找成，稍后再试",
        }),
      );
    });
  return started;
}

import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createServer } from "node:http";
import { chiefEditorEnabled, reviewCandidate, reviewNewTools } from "../src/lib/chiefEditor";
import { isGenericSummary } from "../src/lib/plainSummary";
import { dropReason, isSoloRelevant } from "../src/lib/filter";
import { sameCanonicalTool } from "../src/lib/identity";
import { attachAlternatives } from "../src/lib/enrich";
import { decayFactor, decayedHeat, detectFlags, logNormalize, percentileNormalize, SCORE_WEIGHTS, scoreTool } from "../src/lib/score";
import { isGenuineFeatureRelease, isOfficialLaunch, isPrereleaseTag } from "../src/lib/sources/officialUpdates";
import { candidatesFromRss, candidatesFromTweets, collectX, safeFeedUrl, xCollectorConfigured } from "../src/lib/sources/x";
import { mergeTool, upsertTools } from "../src/lib/storage";
import { adminTokenConfigured, isAdminRequest, tokenMatches } from "../src/lib/adminAuth";
import { guardApi } from "../src/lib/apiGuard";
import { clientIp } from "../src/lib/rateLimit";
import { rateLimit, resetRateLimit } from "../src/lib/rateLimit";
import { backupDataStore, sqliteCountSnapshots, sqliteCountTools, sqlitePath } from "../src/lib/sqliteStore";
import { buildUseCase, isPureChineseUseCase, uniquifyUseCases } from "../src/lib/useCase";
import { queryRanking, rankToolsLocally } from "../src/lib/rankings";
import { applyMustSee } from "../src/lib/mustSee";
import { searchTools } from "../src/lib/search";
import { assignTags, tagCounts } from "../src/lib/tags";
import { RANKING_BOARDS, SOURCES } from "../src/lib/types";
import { invalidateStoreCache, loadStore } from "../src/lib/storage";
import type { HeatSnapshot, RawCandidate, Tool } from "../src/lib/types";

function sampleTool(partial: Partial<Tool> = {}): Tool {
  return {
    id: "demo::https://example.com",
    name: "示例工具",
    url: "https://example.com",
    sourceUrl: "https://example.com",
    source: "GitHub",
    license: "开源",
    category: "独立开发",
    summary: "打开网页就能改图，适合一个人快速出活。",
    meta: "开源",
    stars: 1200,
    heat: 80,
    language: "TypeScript",
    pricing: "开源，可免费拿走使用",
    alternative: null,
    publishedAt: "2026-12-28T00:00:00.000Z",
    collectedAt: "2026-12-29T00:00:00.000Z",
    firstSeenAt: "2026-12-29T00:00:00.000Z",
    curated: false,
    dataOrigin: "live",
    ...partial,
  };
}

test("score weights add up to 100 percent", () => {
  const total = Object.values(SCORE_WEIGHTS).reduce((sum, value) => sum + value, 0);
  assert.equal(Number(total.toFixed(2)), 1);
});

test("time decay halves heat after one half-life", () => {
  const now = Date.parse("2026-12-29T00:00:00.000Z");
  const recorded = "2026-12-26T00:00:00.000Z";
  assert.equal(Number(decayFactor(recorded, now).toFixed(4)), 0.5);
  assert.equal(Number(decayedHeat(80, recorded, now).toFixed(4)), 40);
});

test("normalization keeps different platforms on a 0-100 scale", () => {
  assert.ok(logNormalize(10, 1000) < logNormalize(800, 1000));
  assert.equal(percentileNormalize(5, [1, 5, 9]), 50);
});

test("growth uses real snapshot deltas when two records exist", () => {
  const tool = sampleTool();
  const snapshots: HeatSnapshot[] = [
    { toolId: tool.id, recordedAt: "2026-12-28T00:00:00.000Z", platform: "GitHub", rawHeat: 10, normalizedHeat: 20, stars: 10 },
    { toolId: tool.id, recordedAt: "2026-12-29T00:00:00.000Z", platform: "GitHub", rawHeat: 40, normalizedHeat: 60, stars: 40 },
  ];
  const scored = scoreTool(tool, snapshots, [10, 40], 1, Date.parse("2026-12-29T01:00:00.000Z"));
  assert.equal(scored.growthBasis, "delta");
  assert.ok(scored.velocity > 0);
  assert.ok(scored.breakdown.total >= 0 && scored.breakdown.total <= 100);
  assert.ok(scored.heat < 60);
});

test("one snapshot is labeled as recency, not a fake delta", () => {
  const tool = sampleTool();
  const snapshots: HeatSnapshot[] = [
    { toolId: tool.id, recordedAt: "2026-12-29T00:00:00.000Z", platform: "GitHub·迁移基线", rawHeat: 40, normalizedHeat: 60, stars: 40 },
  ];
  const scored = scoreTool(tool, snapshots, [40], 1, Date.parse("2026-12-29T02:00:00.000Z"));
  assert.equal(scored.growthBasis, "recency");
  assert.equal(scored.velocity, 0);
});

test("admin token stays open when unset and rejects a wrong token when set", async () => {
  const previous = process.env.ADMIN_TOKEN;
  const previousApp = process.env.CURSOR_APP_ID;
  delete process.env.CURSOR_APP_ID;
  delete process.env.ADMIN_TOKEN;
  assert.equal(adminTokenConfigured(), false);
  assert.equal(isAdminRequest(new Request("http://127.0.0.1/api/collect")), true);
  process.env.ADMIN_TOKEN = "radar-admin-token";
  assert.equal(tokenMatches("wrong-token"), false);
  assert.equal(tokenMatches("radar-admin-token"), true);
  assert.equal(
    isAdminRequest(new Request("http://127.0.0.1/api/collect", { headers: { authorization: "Bearer radar-admin-token" } })),
    true,
  );
  assert.equal(isAdminRequest(new Request("http://127.0.0.1/api/collect")), false);
  process.env.CURSOR_APP_ID = "solo-ai-radar";
  assert.equal(adminTokenConfigured(), true);
  assert.equal(isAdminRequest(new Request("http://127.0.0.1/api/collect")), false);
  const hosted = await guardApi(new Request("http://127.0.0.1/api/collect", { method: "POST" }), "collect");
  assert.equal(hosted?.status, 401);
  assert.equal(
    clientIp(new Request("http://127.0.0.1/api/tools", { headers: { "x-forwarded-for": "203.0.113.9" } })),
    "local",
  );
  if (previous === undefined) delete process.env.ADMIN_TOKEN;
  else process.env.ADMIN_TOKEN = previous;
  if (previousApp === undefined) delete process.env.CURSOR_APP_ID;
  else process.env.CURSOR_APP_ID = previousApp;
});

test("each tool gets its own plain Chinese use case", () => {
  const first = buildUseCase({
    name: "OpenCut",
    source: "编辑精选",
    category: "音视频与创作",
    summary: "免费的剪辑软件，网页、电脑、手机都能用。",
  });
  const second = buildUseCase({
    name: "CapCut: Video & Photo Editor",
    source: "App Store",
    category: "音视频与创作",
    summary: "手机上就能剪视频、加字幕、配乐。",
  });
  assert.equal(isPureChineseUseCase(first), true);
  assert.equal(isPureChineseUseCase(second), true);
  assert.notEqual(first, second);
});

test("source list includes the new public collectors", () => {
  assert.ok(SOURCES.includes("浏览器扩展"));
  assert.ok(SOURCES.includes("Mac 应用"));
  assert.ok(SOURCES.includes("AI 工具目录"));
  assert.ok(SOURCES.includes("官方更新"));
  assert.ok(SOURCES.includes("X"));
});

test("official launches keep product updates and drop policy or hiring posts", () => {
  assert.equal(isOfficialLaunch("Introducing GPT-Live-1.2 with full-duplex video", "GPT-Live-1.2 brings video to ChatGPT.", "Release"), true);
  assert.equal(isOfficialLaunch("An update on OpenAI’s approach to safety cases", "We explain safety cases.", "Safety and Alignment"), false);
  assert.equal(isOfficialLaunch("Opening an OpenAI Office in Canada", "OpenAI is hiring locally.", "Company"), false);
  assert.equal(isOfficialLaunch("6 ways to stick to your 2027 resolutions with Search", "Tips for the new year.", "AI"), false);
  assert.equal(isOfficialLaunch("A more helpful creative agent in Google Flow", "Google Flow can now finish a short clip.", "Product"), true);
});

test("github releases skip rc tags and bugfix-only patches", () => {
  assert.equal(isPrereleaseTag("v0.40.26-rc1"), true);
  assert.equal(isGenuineFeatureRelease("v0.40.26-rc1", "parsers: new improved version"), false);
  assert.equal(isGenuineFeatureRelease("n8n@3.7.6", "Bug Fixes: Name the n8n version when a workflow fails."), false);
  assert.equal(isGenuineFeatureRelease("v1.17.1 - Bug Fixes and Improvements", "Bug Fixes and Improvements"), false);
  assert.equal(isGenuineFeatureRelease("OpenDesign 1.0.0-beta.6", "What’s new crash reports"), false);
  assert.equal(isGenuineFeatureRelease("v0.3.0", "This release adds masks, a graph editor for keyframe curves, and stickers."), true);
  assert.equal(isGenuineFeatureRelease("v1.21.0", "Dify 1.21.0 opens your workspace to personal agents and external agents."), true);
});

test("ranking flags ignore license versions, paid trials, and name-only agent hints", () => {
  const apache = detectFlags(sampleTool({
    name: "OpenDesign",
    summary: "在自己电脑上做原型、网页、演示和动画，设计和改稿都留在自己手里。",
    meta: "Desktop / Web · TypeScript · Apache-2.0 · 编辑精选",
    pricing: "开源，可装在自己电脑上用",
  }));
  assert.equal(apache.isMajorUpdate, false);
  const official = detectFlags(sampleTool({
    name: "Open WebUI",
    source: "官方更新",
    sources: ["官方更新"],
    summary: "给自己电脑上的模型套一个聊天界面，刚更新后可以继续在本地问、改、存结果。",
    meta: "开源，刚发布了能直接用的更新 · 官方更新 · 重大更新",
  }));
  assert.equal(official.isMajorUpdate, true);
  const capcut = detectFlags(sampleTool({
    name: "CapCut",
    license: "闭源",
    source: "App Store",
    summary: "手机上就能剪视频、加字幕、配乐。",
    pricing: "免费，含 App 内购买",
    meta: "免费，含 App 内购买",
  }));
  assert.equal(capcut.isFree, false);
  const sprite = detectFlags(sampleTool({
    name: "agent-sprite-forge",
    summary: "自动办事。用来生成或调整画面素材，适合先出一版再挑选能用的。",
    category: "独立开发",
  }));
  assert.equal(sprite.isAgent, false);
  const browser = detectFlags(sampleTool({
    name: "Browser Use",
    summary: "让助手按你的要求操作浏览器，刚更新后可以先跑一件重复的网页活。",
    category: "AI 与 Agent",
  }));
  assert.equal(browser.isAgent, true);
});

test("duplicate use cases stay unique without a repeated suffix", () => {
  const tools = uniquifyUseCases([
    { name: "甲", source: "浏览器扩展", summary: "按清单批量生成视频，生成后还能直接下载下来。", useCase: "比如：一条短视频要连出几版，你让扩展按清单生成，下好文件后再挑能发的那条。" },
    { name: "乙", source: "浏览器扩展", summary: "按你排好的步骤，自动批量生成图片和视频。", useCase: "比如：一条短视频要连出几版，你让扩展按清单生成，下好文件后再挑能发的那条。" },
    { name: "丙", source: "浏览器扩展", summary: "把提示排成清单，批量生成图片和视频。", useCase: "比如：一条短视频要连出几版，你让扩展按清单生成，下好文件后再挑能发的那条。这一次就用在按清单批量生成视频。这一次就用在按清单批量生成视频。" },
  ]);
  const cases = tools.map((tool) => tool.useCase);
  assert.equal(new Set(cases).size, 3);
  assert.ok(cases.every((line) => line && !line.includes("这一次就用在按清单批量生成视频。这一次就用在")));
  assert.ok(cases.every((line) => line && !line.includes("、。")));
});

test("rate limiter blocks after the window fills", () => {
  resetRateLimit();
  const now = 1_000_000;
  for (let i = 0; i < 5; i += 1) {
    assert.equal(rateLimit("collect:test", 5, 60_000, now + i).ok, true);
  }
  const blocked = rateLimit("collect:test", 5, 60_000, now + 10);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSec >= 1);
});

test("backup and sqlite migration preserve the catalog", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "radar-v2-"));
  process.env.DATA_DIR = dir;
  process.env.SQLITE_PATH = path.join(dir, "radar.sqlite");
  invalidateStoreCache();
  const original = JSON.parse(await readFile(path.join(process.cwd(), "data/tools.json"), "utf8")) as { tools: Tool[] };
  await writeFile(path.join(dir, "tools.json"), `${JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), lastCollect: null, tools: original.tools }, null, 2)}\n`);
  const backups = await backupDataStore("test");
  assert.ok(backups.some((file) => file.endsWith(".json")));
  const store = await loadStore();
  assert.ok(store.tools.length > 0);
  assert.ok(store.tools.length <= original.tools.length);
  assert.equal(await sqliteCountTools(), store.tools.length);
  assert.ok((await sqliteCountSnapshots()) >= store.tools.length);
  assert.ok(store.tools.every((tool) => tool.dataOrigin === "seed" || tool.dataOrigin === "migrated"));
  assert.ok(store.tools.every((tool) => (tool.score?.total ?? -1) >= 0));
  assert.ok(store.tools.filter((tool) => tool.curated).every((tool) => tool.dataOrigin === "seed"));
  const sqliteFile = await readFile(sqlitePath());
  assert.ok(sqliteFile.length > 0);
});

function sampleCandidate(partial: Partial<RawCandidate> = {}): RawCandidate {
  return {
    name: "NoteFlow",
    url: "https://github.com/example/noteflow",
    sourceUrl: "https://github.com/example/noteflow",
    source: "GitHub",
    description: "Open source notes app you can download and use today for meeting notes and todos.",
    stars: 120,
    heat: 120,
    language: "TypeScript",
    publishedAt: "2026-12-20T00:00:00.000Z",
    topics: ["productivity"],
    openSourceHint: true,
    ...partial,
  };
}

test("same product on two stores merges into one record with both sources", () => {
  const ios = sampleTool({
    id: "canva-ios",
    name: "Canva: AI Video & Photo Editor",
    url: "https://apps.apple.com/app/canva/id1",
    sourceUrl: "https://apps.apple.com/app/canva/id1",
    source: "App Store",
    sources: ["App Store"],
    license: "闭源",
  });
  const android = sampleTool({
    id: "canva-android",
    name: "Canva: AI Photo & Video Editor",
    url: "https://play.google.com/store/apps/details?id=com.canva",
    sourceUrl: "https://play.google.com/store/apps/details?id=com.canva",
    source: "Google Play",
    sources: ["Google Play"],
    license: "闭源",
  });
  assert.equal(sameCanonicalTool(ios, android), true);
  const merged = upsertTools([ios], [android]);
  assert.equal(merged.tools.length, 1);
  assert.deepEqual(merged.tools[0]?.sources, ["App Store", "Google Play"]);
});

test("generic short names do not merge across unrelated products", () => {
  const left = sampleTool({ name: "Notes", url: "https://notes-one.example", sourceUrl: "https://notes-one.example" });
  const right = sampleTool({ name: "Notes", url: "https://notes-two.example", sourceUrl: "https://notes-two.example", source: "Product Hunt" });
  assert.equal(sameCanonicalTool(left, right), false);
});

test("official homepage merges a GitHub listing with a Product Hunt listing", () => {
  const github = sampleTool({
    name: "OpenCut",
    url: "https://opencut.app",
    sourceUrl: "https://github.com/opencut/opencut",
    source: "GitHub",
    sources: ["GitHub"],
  });
  const hunt = sampleTool({
    name: "OpenCut",
    url: "https://www.opencut.app/launch",
    sourceUrl: "https://www.producthunt.com/posts/opencut",
    source: "Product Hunt",
    sources: ["Product Hunt"],
  });
  const merged = mergeTool(github, hunt);
  assert.equal(merged.url, "https://opencut.app");
  assert.deepEqual(merged.sources, ["GitHub", "Product Hunt"]);
});

test("cross platform corroboration raises the cross score", () => {
  const single = sampleTool({ sources: ["GitHub"] });
  const multi = sampleTool({ sources: ["GitHub", "Hacker News", "Product Hunt"] });
  const snapshots: HeatSnapshot[] = [
    { toolId: single.id, recordedAt: "2026-12-29T00:00:00.000Z", platform: "GitHub", rawHeat: 40, normalizedHeat: 60, stars: 40 },
  ];
  const one = scoreTool(single, snapshots, [40], 1, Date.parse("2026-12-29T01:00:00.000Z"));
  const many = scoreTool(multi, snapshots, [40], 3, Date.parse("2026-12-29T01:00:00.000Z"));
  assert.ok(many.breakdown.cross > one.breakdown.cross);
  assert.ok(many.breakdown.value >= one.breakdown.value);
});

test("waitlist pages, papers, archived repos, and thin wrappers are dropped", () => {
  assert.equal(
    dropReason(sampleCandidate({
      name: "SoonBot",
      url: "https://soonbot.example",
      sourceUrl: "https://www.producthunt.com/posts/soonbot",
      source: "Product Hunt",
      description: "Join the waitlist. Coming soon. Request access.",
      openSourceHint: false,
    })),
    "vaporware",
  );
  assert.equal(
    dropReason(sampleCandidate({
      name: "Attention Paper",
      url: "https://arxiv.org/abs/1234.5678",
      sourceUrl: "https://arxiv.org/abs/1234.5678",
      source: "Hacker News",
      description: "Research paper and preprint. We propose a theoretical method.",
      openSourceHint: false,
    })),
    "pure-content",
  );
  assert.equal(dropReason(sampleCandidate({ archived: true, description: "Archived notes app" })), "abandoned");
  assert.equal(
    dropReason(sampleCandidate({
      name: "ChatGPT Wrapper",
      description: "A thin wrapper and chatgpt wrapper around the same chat box.",
    })),
    "thin-wrapper",
  );
  assert.equal(dropReason(sampleCandidate()), null);
  assert.equal(isSoloRelevant(sampleCandidate()), true);
});

test("in-library alternatives stay in the same kind of product", () => {
  const chat = sampleTool({
    id: "chatgpt",
    name: "ChatGPT",
    source: "App Store",
    category: "AI 与 Agent",
    license: "闭源",
  });
  const post = sampleTool({
    id: "post",
    name: "基于网页排版需求用助手自动审查中文排版，顺手开源了个小工具",
    source: "V2EX",
    category: "AI 与 Agent",
    license: "开源",
  });
  const editor = sampleTool({
    id: "cut",
    name: "OpenCut",
    source: "编辑精选",
    category: "音视频与创作",
    license: "开源",
  });
  const ranked = attachAlternatives([chat, post, editor]);
  assert.deepEqual(ranked[0]?.alternatives ?? [], []);
});

test("generic fallback summaries are not treated as a real product description", () => {
  assert.equal(isGenericSummary("这是一个智能工具，打开后能帮你处理一类具体事情。这是最近公开亮相的新品。"), true);
  assert.equal(isGenericSummary("打开网页就能改图，适合一个人快速出活。"), false);
});

test("chief editor stays off when no model key or custom endpoint is configured", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousBase = process.env.OPENAI_BASE_URL;
  delete process.env.OPENAI_API_KEY;
  process.env.OPENAI_BASE_URL = "https://api.openai.com/v1";
  assert.equal(chiefEditorEnabled(), false);
  const tool = sampleTool();
  const kept = await reviewNewTools([tool], [], []);
  assert.equal(kept.length, 1);
  assert.equal(kept[0]?.id, tool.id);
  if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = previousKey;
  if (previousBase === undefined) delete process.env.OPENAI_BASE_URL;
  else process.env.OPENAI_BASE_URL = previousBase;
});

test("chief editor uses a compatible endpoint to keep or reject a new tool", async () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousBase = process.env.OPENAI_BASE_URL;
  const server = createServer((request, response) => {
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({
      choices: [{
        message: {
          content: JSON.stringify({
            decision: "pass",
            highlight: "打开网页就能改图，适合一个人先出一版再发给客户。",
            useCase: "比如：客户明天要一张海报，你今晚先改好尺寸和标题，确认能发再交出去。",
            scores: { value: 80, growth: 60, solo: 78, cross: 55, innovation: 70, price: 90, ease: 88, total: 76 },
          }),
        },
      }],
    }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  delete process.env.OPENAI_API_KEY;
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${port}/v1`;
  try {
    assert.equal(chiefEditorEnabled(), true);
    const tool = sampleTool({ summary: "打开网页就能改图，适合一个人快速出活。" });
    const verdict = await reviewCandidate(tool, sampleCandidate());
    assert.equal(verdict?.keep, true);
    assert.equal(verdict?.highlight, "打开网页就能改图，适合一个人先出一版再发给客户。");
    assert.equal(verdict?.useCase?.startsWith("比如："), true);
    assert.equal(verdict?.score?.value, 80);
  } finally {
    server.close();
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    if (previousBase === undefined) delete process.env.OPENAI_BASE_URL;
    else process.env.OPENAI_BASE_URL = previousBase;
  }
});

test("solo founder rankings sort by leverage, creator categories, and cross-platform proof", () => {
  assert.equal(RANKING_BOARDS.length, 13);
  const score = (partial: Partial<NonNullable<Tool["score"]>>) => ({
    value: 40,
    growth: 40,
    solo: 40,
    cross: 40,
    innovation: 40,
    price: 40,
    ease: 40,
    total: 40,
    ...partial,
  });
  const tools = [
    sampleTool({ id: "cheap", name: "省钱助手", category: "个人效率", score: score({ value: 90, solo: 88, price: 92, total: 70 }) }),
    sampleTool({ id: "hype", name: "热闹新品", category: "独立开发", score: score({ value: 50, solo: 40, price: 30, total: 95, cross: 20 }) }),
    sampleTool({ id: "clip", name: "剪辑帮手", category: "音视频与创作", score: score({ total: 81 }) }),
    sampleTool({ id: "write", name: "写作帮手", category: "设计与写作", score: score({ total: 77 }) }),
    sampleTool({ id: "multi", name: "两边都有", sources: ["GitHub", "Hacker News"], score: score({ cross: 40, total: 60 }) }),
    sampleTool({ id: "single", name: "只在一处", sources: ["Product Hunt"], score: score({ cross: 99, total: 90 }) }),
  ];
  assert.equal(rankToolsLocally("solo-leverage", tools)[0]?.id, "cheap");
  assert.deepEqual(rankToolsLocally("creator", tools).map((tool) => tool.id), ["clip", "write"]);
  assert.equal(rankToolsLocally("cross-platform", tools)[0]?.id, "multi");
});

test("niche tags are assigned automatically and only tags on two or more tools surface", () => {
  const clip = assignTags({
    name: "OpenCut",
    summary: "打开就能剪短视频，还能去掉水印。",
    useCase: "比如：一个人晚上剪一条口播短视频。",
    category: "音视频与创作",
    source: "GitHub",
    pricing: "开源，可免费拿走使用",
    meta: "",
    license: "开源",
  });
  const voice = assignTags({
    name: "旁白助手",
    summary: "输入文字就能生成旁白，也能做声音克隆。",
    useCase: "比如：给一条产品介绍配上人声。",
    category: "音视频与创作",
    source: "编辑精选",
    pricing: "可先免费试用",
    meta: "",
    license: "闭源",
  });
  const poster = assignTags({
    name: "海报工坊",
    summary: "写一句需求就能出海报和封面。",
    useCase: "比如：给周末活动做一张海报。",
    category: "设计与写作",
    source: "编辑精选",
    pricing: "可先免费试用",
    meta: "",
    license: "闭源",
  });
  assert.ok(clip.includes("视频剪辑"));
  assert.ok(voice.includes("语音配音"));
  assert.ok(poster.includes("生图设计"));
  assert.ok(clip.length >= 1 && clip.length <= 4);
  const counts = tagCounts([
    { tags: ["视频剪辑"] },
    { tags: ["视频剪辑", "自动化"] },
    { tags: ["自动化"] },
    { tags: ["模型跑分"] },
  ]);
  assert.deepEqual(
    counts.map((item) => item.tag),
    ["视频剪辑", "自动化"],
  );
  assert.equal(counts[0]?.count, 2);
});

test("plain language search ranks intent matches first", () => {
  const tools = [
    sampleTool({
      id: "poster",
      name: "海报工坊",
      summary: "写一句需求就能出海报。",
      useCase: "比如：给活动做一张海报。",
      category: "设计与写作",
      license: "闭源",
      isFree: false,
      tags: ["生图设计"],
      score: { value: 80, growth: 70, solo: 70, cross: 40, innovation: 60, price: 40, ease: 80, total: 90 },
    }),
    sampleTool({
      id: "cut",
      name: "开源剪辑",
      summary: "打开就能剪短视频，还能去掉水印。",
      useCase: "比如：一个人晚上剪一条口播短视频。",
      category: "音视频与创作",
      license: "开源",
      isFree: true,
      tags: ["视频剪辑"],
      alternatives: ["剪映"],
      score: { value: 78, growth: 60, solo: 80, cross: 30, innovation: 55, price: 90, ease: 70, total: 72 },
    }),
    sampleTool({
      id: "voice",
      name: "旁白助手",
      summary: "文字转成旁白，也能克隆声音。",
      useCase: "比如：给产品介绍配上人声。",
      category: "音视频与创作",
      license: "闭源",
      isFree: true,
      tags: ["语音配音"],
      score: { value: 76, growth: 62, solo: 74, cross: 28, innovation: 58, price: 70, ease: 82, total: 80 },
    }),
    sampleTool({
      id: "jianying",
      name: "剪映",
      summary: "手机上就能剪短视频。",
      useCase: "比如：出门时先剪一版短视频。",
      category: "音视频与创作",
      license: "闭源",
      isFree: false,
      tags: ["视频剪辑"],
      score: { value: 70, growth: 60, solo: 60, cross: 40, innovation: 40, price: 30, ease: 80, total: 88 },
    }),
  ];
  assert.equal(searchTools(tools, "免费剪视频")[0]?.id, "cut");
  assert.ok(!searchTools(tools, "免费剪视频").some((tool) => tool.id === "poster"));
  assert.equal(searchTools(tools, "做海报")[0]?.id, "poster");
  assert.equal(searchTools(tools, "声音克隆")[0]?.id, "voice");
  assert.equal(searchTools(tools, "替代剪映")[0]?.id, "cut");
  assert.ok(!searchTools(tools, "替代剪映").some((tool) => tool.id === "jianying"));
  assert.deepEqual(
    searchTools(tools, "", "视频剪辑").map((tool) => tool.id),
    ["jianying", "cut"],
  );
});

test("must-see judgment stays selective and records a short reason", () => {
  const strong = sampleTool({
    id: "strong",
    name: "高分助手",
    score: { value: 94, growth: 62, solo: 92, cross: 80, innovation: 70, price: 90, ease: 80, total: 84 },
  });
  const ordinary = sampleTool({
    id: "ordinary",
    name: "普通工具",
    score: { value: 70, growth: 50, solo: 60, cross: 40, innovation: 50, price: 60, ease: 70, total: 62 },
  });
  const judged = applyMustSee([strong, ordinary, ...Array.from({ length: 18 }, (_, index) => sampleTool({
    id: `fill-${index}`,
    name: `填充工具${index}`,
    score: { value: 60, growth: 40, solo: 50, cross: 30, innovation: 40, price: 50, ease: 60, total: 55 },
  }))]);
  const picked = judged.filter((tool) => tool.isMustSee);
  assert.equal(picked.length, 1);
  assert.equal(picked[0]?.id, "strong");
  assert.equal(picked[0]?.mustSeeReason, "高分高杠杆，一人公司直接提效");
  assert.equal(judged.find((tool) => tool.id === "ordinary")?.isMustSee, false);
});

test("loaded catalog keeps must-see tools within the top share", async () => {
  const store = await loadStore();
  const picked = store.tools.filter((tool) => tool.isMustSee);
  assert.ok(store.tools.length > 0);
  assert.ok(picked.length / store.tools.length <= 0.12 + 1e-9);
  assert.ok(picked.every((tool) => Boolean(tool.mustSeeReason)));
});

test("loaded catalog tools all receive niche tags", async () => {
  const store = await loadStore();
  assert.ok(store.tools.length > 0);
  assert.ok(store.tools.every((tool) => (tool.tags?.length ?? 0) >= 1 && (tool.tags?.length ?? 0) <= 4));
});

test("ranking queries read the three solo founder boards from sqlite", async () => {
  await loadStore();
  const leverage = await queryRanking("solo-leverage");
  const creator = await queryRanking("creator");
  const cross = await queryRanking("cross-platform");
  assert.ok(leverage.length > 0);
  assert.ok(creator.length > 0);
  assert.ok(cross.length > 0);
  assert.ok(creator.every((tool) => tool.category === "音视频与创作" || tool.category === "设计与写作"));
  const leverageScore = (tool: Tool) => (tool.score?.value ?? 0) * 0.5 + (tool.score?.solo ?? 0) * 0.3 + (tool.score?.price ?? 0) * 0.2;
  for (let i = 1; i < leverage.length; i += 1) {
    assert.ok(leverageScore(leverage[i - 1]!) + 1e-6 >= leverageScore(leverage[i]!));
  }
  const platformCount = (tool: Tool) => Math.max(1, new Set(tool.sources?.length ? tool.sources : [tool.source]).size);
  const firstSingle = cross.findIndex((tool) => platformCount(tool) < 2);
  if (firstSingle > 0) {
    assert.ok(cross.slice(0, firstSingle).every((tool) => platformCount(tool) >= 2));
  }
});

test("X collector stays off until a token or RSS feed is configured", async () => {
  const previousToken = process.env.X_BEARER_TOKEN;
  const previousFeeds = process.env.X_RSS_FEEDS;
  delete process.env.X_BEARER_TOKEN;
  delete process.env.X_RSS_FEEDS;
  assert.equal(xCollectorConfigured(), false);
  assert.deepEqual(await collectX(), []);
  process.env.X_RSS_FEEDS = "javascript:alert(1),http://127.0.0.1/rss";
  assert.equal(safeFeedUrl("https://rsshub.example.com/twitter/keyword/AI"), "https://rsshub.example.com/twitter/keyword/AI");
  assert.equal(safeFeedUrl("http://127.0.0.1/twitter"), null);
  await assert.rejects(() => collectX(), /X_RSS_FEEDS/);
  if (previousToken === undefined) delete process.env.X_BEARER_TOKEN;
  else process.env.X_BEARER_TOKEN = previousToken;
  if (previousFeeds === undefined) delete process.env.X_RSS_FEEDS;
  else process.env.X_RSS_FEEDS = previousFeeds;
});

test("X posts and RSS items become screenable tool candidates", () => {
  const tweets = candidatesFromTweets([
    {
      id: "111",
      text: "Just launched an open source AI writing tool for solo creators https://github.com/example/plainwrite",
      created_at: "2026-12-28T00:00:00.000Z",
      public_metrics: { like_count: 40, retweet_count: 8, reply_count: 3, quote_count: 1 },
      entities: { urls: [{ expanded_url: "https://github.com/example/plainwrite" }] },
    },
    {
      id: "222",
      text: "quiet post https://github.com/example/plainwrite",
      public_metrics: { like_count: 1, retweet_count: 0, reply_count: 0, quote_count: 0 },
    },
  ]);
  assert.equal(tweets.length, 1);
  assert.equal(tweets[0]?.source, "X");
  assert.equal(tweets[0]?.url, "https://github.com/example/plainwrite");
  assert.equal(isSoloRelevant(tweets[0]!), true);

  const rss = candidatesFromRss(
    `<?xml version="1.0"?><rss><channel>
      <item>
        <title>Open source AI subtitle tool</title>
        <link>https://x.com/example/status/333</link>
        <description>New AI tool for solo creators https://github.com/example/subcut download and try it</description>
        <pubDate>Mon, 28 Dec 2026 00:00:00 GMT</pubDate>
      </item>
    </channel></rss>`,
    "https://rsshub.example.com/twitter/keyword/AI",
  );
  assert.equal(rss.length, 1);
  assert.equal(rss[0]?.url, "https://github.com/example/subcut");
  assert.equal(rss[0]?.name, "subcut");
  assert.equal(rss[0]?.source, "X");
});

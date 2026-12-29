"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CATEGORIES,
  RANKING_BOARDS,
  RANKING_GROUPS,
  SOURCES,
  type Category,
  type CollectStatus,
  type LicenseKind,
  type RankingId,
  type SourceName,
  type Tool,
} from "@/lib/types";
import { searchTools } from "@/lib/search";
import { tagCounts } from "@/lib/tags";
import { formatBeijing } from "@/lib/time";
import { formatStars, safeHttpUrl } from "@/lib/urls";

type Summary = {
  total: number;
  closed: number;
  open: number;
  today: number;
  live?: number;
  seed?: number;
  migrated?: number;
  store?: string;
  updatedAt: string;
  lastCollect: CollectStatus | null;
};

type TabId = "picks" | "discover" | "ranks" | "library" | "alts" | "compare" | "updates" | "saved";
type SortKey = "score" | "heat" | "growth" | "stars" | "latest";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "picks", label: "今日精选" },
  { id: "discover", label: "全球发现" },
  { id: "ranks", label: "排行榜" },
  { id: "library", label: "工具库" },
  { id: "alts", label: "找平替" },
  { id: "compare", label: "产品对比" },
  { id: "updates", label: "重大更新" },
  { id: "saved", label: "我的收藏" },
];

const SCORE_LABELS: Array<{ key: keyof NonNullable<Tool["score"]>; label: string; weight: string }> = [
  { key: "value", label: "实际使用价值", weight: "25%" },
  { key: "growth", label: "近期增长速度", weight: "20%" },
  { key: "solo", label: "个人创业适用性", weight: "15%" },
  { key: "cross", label: "跨平台关注度", weight: "15%" },
  { key: "innovation", label: "创新程度", weight: "10%" },
  { key: "price", label: "性价比", weight: "10%" },
  { key: "ease", label: "上手难度", weight: "5%" },
];

const BOOKMARK_KEY = "solo-ai-radar-bookmarks";
const SAVED_TAGS_KEY = "solo-ai-radar-saved-tags";
const THEME_KEY = "solo-ai-radar-theme";
const PICK_BATCH = 5;
const DISCOVER_BATCH = 8;
const PULL_READY_PX = 64;

function readBookmarks(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARK_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function readSavedTags(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(SAVED_TAGS_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const next: Record<string, string[]> = {};
    for (const [id, tags] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(tags)) continue;
      next[id] = tags.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim().slice(0, 12));
    }
    return next;
  } catch {
    return {};
  }
}

function toolScore(tool: Tool): number {
  return tool.score?.total ?? 0;
}

function highValuePool(tools: Tool[], source: "全部来源" | SourceName): Tool[] {
  const scoped = tools.filter((tool) => source === "全部来源" || tool.source === source || (tool.sources ?? []).includes(source));
  const ranked = [...scoped].sort((a, b) => toolScore(b) - toolScore(a) || b.heat - a.heat);
  const high = ranked.filter((tool) => toolScore(tool) >= 70);
  const pool = high.length >= PICK_BATCH ? high : ranked;
  const seenNames = new Set<string>();
  return pool.filter((tool) => {
    const key = tool.name.trim().toLowerCase();
    if (!key || seenNames.has(key)) return false;
    seenNames.add(key);
    return true;
  });
}

function takeFreshBatch(pool: Tool[], seen: Set<string>, size: number): Tool[] {
  if (pool.length === 0) return [];
  let fresh = pool.filter((tool) => !seen.has(tool.id));
  if (fresh.length === 0) {
    seen.clear();
    fresh = pool;
  }
  const batch = fresh.slice(0, size);
  if (batch.length < size) {
    const used = new Set(batch.map((tool) => tool.id));
    batch.push(...pool.filter((tool) => !used.has(tool.id)).slice(0, size - batch.length));
    seen.clear();
  }
  for (const tool of batch) seen.add(tool.id);
  return batch;
}

function originLabel(tool: Tool): string {
  if (tool.dataOrigin === "seed" || tool.curated || tool.isSeed) return "编辑精选";
  if (tool.dataOrigin === "live") return "实时采集";
  return "迁移收录";
}

function ScoreBadge({ tool, open, onToggle }: { tool: Tool; open: boolean; onToggle: () => void }) {
  return (
    <button className="score-badge" type="button" aria-expanded={open} onClick={onToggle}>
      {tool.score?.total ?? 0} 分
    </button>
  );
}

function ScoreBreak({ tool }: { tool: Tool }) {
  return (
    <ul className="score-break">
      {SCORE_LABELS.map((item) => (
        <li key={item.key}>
          <span>
            {item.label} · {item.weight}
          </span>
          <strong>{tool.score?.[item.key] ?? 0}</strong>
        </li>
      ))}
      {tool.isMustSee && tool.mustSeeReason ? <li className="score-note">必看原因：{tool.mustSeeReason}</li> : null}
      <li className="score-note">
        {tool.growthBasis === "delta" ? "增长速度按真实热度变化计算" : "目前只有一次热度记录，增长速度按新鲜度估算"}
      </li>
    </ul>
  );
}

function ToolCard({
  tool,
  bookmarked,
  onToggle,
  selectable,
  selected,
  onSelect,
  personalTags,
  onAddPersonalTag,
  onRemovePersonalTag,
}: {
  tool: Tool;
  bookmarked: boolean;
  onToggle: () => void;
  selectable?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  personalTags?: string[];
  onAddPersonalTag?: (tag: string) => void;
  onRemovePersonalTag?: (tag: string) => void;
}) {
  const href = safeHttpUrl(tool.url) ?? "#";
  const sourceHref = safeHttpUrl(tool.sourceUrl) ?? href;
  const stars = formatStars(tool.stars);
  const altHref = `https://alternativeto.net/browse/search/?q=${encodeURIComponent(tool.name)}`;
  const [scoreOpen, setScoreOpen] = useState(false);
  const [draftTag, setDraftTag] = useState("");
  return (
    <article className="item">
      <div className="item-top">
        <div className="identity">
          <div className="name-row">
            <a className="name" href={href} target="_blank" rel="noreferrer noopener">
              {tool.name}
            </a>
            {tool.isMustSee ? <span className="must-see-badge">必看</span> : null}
          </div>
          <span className="tags">
            {tool.license}
            {tool.license === "开源" && stars ? ` · ★ ${stars}` : ""}
            {` · ${tool.category}`}
          </span>
        </div>
        <div className="side">
          <ScoreBadge tool={tool} open={scoreOpen} onToggle={() => setScoreOpen((value) => !value)} />
          <a className="heat" href={sourceHref} target="_blank" rel="noreferrer noopener">
            {(tool.sources?.length ? tool.sources : [tool.source]).join(" · ")}
          </a>
          <button
            className="star"
            type="button"
            aria-pressed={bookmarked}
            aria-label={bookmarked ? "取消收藏" : "收藏"}
            onClick={onToggle}
          >
            {bookmarked ? "★" : "☆"}
          </button>
        </div>
      </div>
      {scoreOpen ? <ScoreBreak tool={tool} /> : null}
      <p className="summary-text">{tool.summary}</p>
      {tool.useCase ? <p className="use-case">场景举例：{tool.useCase.replace(/^比如：/, "")}</p> : null}
      {(tool.tags?.length || personalTags?.length) ? (
        <div className="tag-row" aria-label="工具标签">
          {(tool.tags ?? []).map((tag) => (
            <span className="mini-tag" key={tag}>{tag}</span>
          ))}
          {(personalTags ?? []).map((tag) => (
            <button className="mini-tag personal" type="button" key={`personal-${tag}`} title="点一下去掉这个标签" onClick={() => onRemovePersonalTag?.(tag)}>
              {tag}
            </button>
          ))}
        </div>
      ) : null}
      {onAddPersonalTag ? (
        <form
          className="personal-tag-form"
          onSubmit={(event) => {
            event.preventDefault();
            const next = draftTag.trim();
            if (!next) return;
            onAddPersonalTag(next);
            setDraftTag("");
          }}
        >
          <input value={draftTag} onChange={(event) => setDraftTag(event.target.value)} placeholder="给收藏加个标签" maxLength={12} />
          <button className="ghost" type="submit">加上</button>
        </form>
      ) : null}
      <p className="quiet">
        {originLabel(tool)}
        {tool.isFree ? " · 免费或可白嫖" : ""}
        {tool.pricing ? ` · ${tool.pricing}` : ""}
        {" · "}
        <a href={altHref} target="_blank" rel="noreferrer noopener">
          找平替 ↗
        </a>
        {tool.alternatives && tool.alternatives.length > 0 ? ` · 库内平替：${tool.alternatives.join("、")}` : ""}
      </p>
      {selectable ? (
        <button className="text-btn" type="button" onClick={onSelect}>
          {selected ? "已加入对比" : "加入对比"}
        </button>
      ) : null}
    </article>
  );
}

export function RadarApp() {
  const [tab, setTab] = useState<TabId>("picks");
  const [tools, setTools] = useState<Tool[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [status, setStatus] = useState<CollectStatus | null>(null);
  const [license, setLicense] = useState<"全部" | LicenseKind>("全部");
  const [category, setCategory] = useState<"全部分类" | Category>("全部分类");
  const [source, setSource] = useState<"全部来源" | SourceName>("全部来源");
  const [sort, setSort] = useState<SortKey>("score");
  const [query, setQuery] = useState("");
  const [altQuery, setAltQuery] = useState("");
  const [board, setBoard] = useState<RankingId>("today");
  const [rankTools, setRankTools] = useState<Tool[]>([]);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [personalTags, setPersonalTags] = useState<Record<string, string[]>>({});
  const [savedFolder, setSavedFolder] = useState<string | null>(null);
  const [mustSeeOnly, setMustSeeOnly] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [copied, setCopied] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showBackTop, setShowBackTop] = useState(false);
  const [pickBatch, setPickBatch] = useState<Tool[]>([]);
  const [discoverBatch, setDiscoverBatch] = useState<Tool[]>([]);
  const [pullDistance, setPullDistance] = useState(0);
  const [pullReady, setPullReady] = useState(false);
  const pickSeen = useRef(new Set<string>());
  const discoverSeen = useRef(new Set<string>());
  const rotateRef = useRef<() => void>(() => undefined);
  const tabRef = useRef(tab);
  tabRef.current = tab;

  async function refreshTools() {
    const response = await fetch("/api/tools", { cache: "no-store" });
    if (!response.ok) throw new Error("无法读取工具目录");
    const data = (await response.json()) as { tools: Tool[]; summary: Summary };
    setTools(data.tools);
    setSummary(data.summary);
  }

  async function refreshStatus() {
    const response = await fetch("/api/status", { cache: "no-store" });
    if (!response.ok) throw new Error("无法读取采集状态");
    const data = (await response.json()) as CollectStatus;
    setStatus(data);
    return data;
  }

  async function refreshRanking(nextBoard = board) {
    const response = await fetch(`/api/rankings?board=${nextBoard}`, { cache: "no-store" });
    if (!response.ok) throw new Error("无法读取排行榜");
    const data = (await response.json()) as { tools: Tool[] };
    setRankTools(data.tools);
  }

  useEffect(() => {
    const savedTheme = localStorage.getItem(THEME_KEY);
    const nextTheme = savedTheme === "dark" ? "dark" : "light";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    setBookmarks(readBookmarks());
    setPersonalTags(readSavedTags());

    Promise.all([refreshTools(), refreshStatus(), refreshRanking("today")])
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "加载失败"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (tab !== "ranks") return;
    refreshRanking(board).catch((err: unknown) => setError(err instanceof Error ? err.message : "排行榜读取失败"));
  }, [tab, board]);

  useEffect(() => {
    const onScroll = () => setShowBackTop(window.scrollY > 360);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (tools.length === 0) return;
    const byId = new Map(tools.map((tool) => [tool.id, tool]));
    setPickBatch((current) => {
      const kept = current.map((tool) => byId.get(tool.id)).filter((tool): tool is Tool => Boolean(tool));
      if (kept.length > 0) return kept;
      return takeFreshBatch(highValuePool(tools, "全部来源"), pickSeen.current, PICK_BATCH);
    });
  }, [tools]);

  useEffect(() => {
    if (tools.length === 0) return;
    discoverSeen.current = new Set();
    setDiscoverBatch(takeFreshBatch(highValuePool(tools, source), discoverSeen.current, DISCOVER_BATCH));
  }, [tools, source]);

  useEffect(() => {
    const touchDevice = window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
    if (!touchDevice) return;

    let startY = 0;
    let pulling = false;
    let ready = false;

    const resetPull = () => {
      pulling = false;
      ready = false;
      setPullDistance(0);
      setPullReady(false);
    };

    const onStart = (event: TouchEvent) => {
      if (tabRef.current !== "picks" && tabRef.current !== "discover") return;
      if (window.scrollY > 2) return;
      startY = event.touches[0]?.clientY ?? 0;
      pulling = true;
    };

    const onMove = (event: TouchEvent) => {
      if (!pulling) return;
      if (window.scrollY > 2) {
        resetPull();
        return;
      }
      const distance = (event.touches[0]?.clientY ?? 0) - startY;
      if (distance <= 0) {
        ready = false;
        setPullDistance(0);
        setPullReady(false);
        return;
      }
      event.preventDefault();
      const next = Math.min(108, distance);
      ready = next >= PULL_READY_PX;
      setPullDistance(next);
      setPullReady(ready);
    };

    const onEnd = () => {
      if (!pulling) return;
      const shouldRotate = ready;
      resetPull();
      if (shouldRotate) rotateRef.current();
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", resetPull);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", resetPull);
    };
  }, []);

  useEffect(() => {
    if (!status?.running) return;
    const timer = window.setInterval(() => {
      refreshStatus()
        .then(async (next) => {
          if (!next.running) {
            setSearching(false);
            await refreshTools();
            await refreshRanking(board);
          }
        })
        .catch((err: unknown) => {
          setSearching(false);
          setError(err instanceof Error ? err.message : "状态刷新失败");
        });
    }, 800);
    return () => window.clearInterval(timer);
  }, [status?.running, board]);

  const nicheTags = useMemo(() => tagCounts(tools), [tools]);
  const mustSeeTools = useMemo(
    () => tools.filter((tool) => tool.isMustSee).sort((a, b) => (b.score?.total ?? 0) - (a.score?.total ?? 0) || b.heat - a.heat),
    [tools],
  );
  const searchingCatalog = Boolean(query.trim() || activeTag);
  const searchResults = useMemo(() => searchTools(tools, query, activeTag), [tools, query, activeTag]);

  const visible = useMemo(() => {
    const filtered = tools.filter((tool) => {
      if (license !== "全部" && tool.license !== license) return false;
      if (category !== "全部分类" && tool.category !== category) return false;
      if (source !== "全部来源" && tool.source !== source && !(tool.sources ?? []).includes(source)) return false;
      if (activeTag && !(tool.tags ?? []).includes(activeTag)) return false;
      if (mustSeeOnly && !tool.isMustSee) return false;
      return true;
    });
    const ranked = query.trim() ? searchTools(filtered, query, activeTag) : filtered;
    if (query.trim()) return ranked;
    return ranked.sort((a, b) => {
      if (sort === "stars") return (b.stars ?? -1) - (a.stars ?? -1);
      if (sort === "latest") return +new Date(b.publishedAt) - +new Date(a.publishedAt);
      if (sort === "growth") return (b.growthVelocity ?? 0) - (a.growthVelocity ?? 0) || (b.score?.growth ?? 0) - (a.score?.growth ?? 0);
      if (sort === "heat") return b.heat - a.heat;
      return (b.score?.total ?? 0) - (a.score?.total ?? 0) || b.heat - a.heat;
    });
  }, [tools, license, category, source, query, sort, activeTag, mustSeeOnly]);

  const picks = mustSeeOnly ? mustSeeTools : pickBatch;
  const discovered = discoverBatch;

  const updates = useMemo(() => tools.filter((tool) => tool.isMajorUpdate).sort((a, b) => Date.parse(b.lastSeenAt || b.collectedAt) - Date.parse(a.lastSeenAt || a.collectedAt) || (b.score?.total ?? 0) - (a.score?.total ?? 0)), [tools]);
  const savedTools = tools.filter((tool) => bookmarks.includes(tool.id) && (!savedFolder || (personalTags[tool.id] ?? []).includes(savedFolder)));
  const savedFolders = [...new Set(bookmarks.flatMap((id) => personalTags[id] ?? []))];
  const compareTools = compareIds.map((id) => tools.find((tool) => tool.id === id)).filter((tool): tool is Tool => Boolean(tool));

  const altMatches = useMemo(() => {
    const q = altQuery.trim().toLowerCase();
    if (!q) return { matches: [] as Tool[], alternatives: [] as Tool[] };
    const matches = tools.filter((tool) => [tool.name, tool.summary, tool.useCase, tool.category].join(" ").toLowerCase().includes(q)).slice(0, 8);
    const names = new Set(matches.flatMap((tool) => tool.alternatives ?? []));
    const alternatives = tools
      .filter((tool) => (tool.license === "开源" || tool.isFree) && (names.has(tool.name) || matches.some((match) => match.category === tool.category && match.id !== tool.id)))
      .slice(0, 8);
    return { matches, alternatives };
  }, [altQuery, tools]);

  function rotateRecommendations() {
    if (tabRef.current === "discover") {
      setDiscoverBatch(takeFreshBatch(highValuePool(tools, source), discoverSeen.current, DISCOVER_BATCH));
      return;
    }
    if (tabRef.current === "picks") {
      setPickBatch(takeFreshBatch(highValuePool(tools, "全部来源"), pickSeen.current, PICK_BATCH));
    }
  }
  rotateRef.current = rotateRecommendations;

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem(THEME_KEY, next);
    document.documentElement.dataset.theme = next;
  }

  function toggleBookmark(id: string) {
    setBookmarks((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      localStorage.setItem(BOOKMARK_KEY, JSON.stringify(next));
      return next;
    });
  }

  function writePersonalTags(next: Record<string, string[]>) {
    setPersonalTags(next);
    localStorage.setItem(SAVED_TAGS_KEY, JSON.stringify(next));
  }

  function addPersonalTag(id: string, tag: string) {
    const clean = tag.trim().slice(0, 12);
    if (!clean) return;
    const current = personalTags[id] ?? [];
    if (current.includes(clean)) return;
    writePersonalTags({ ...personalTags, [id]: [...current, clean] });
  }

  function removePersonalTag(id: string, tag: string) {
    writePersonalTags({ ...personalTags, [id]: (personalTags[id] ?? []).filter((item) => item !== tag) });
  }

  function toggleCompare(id: string) {
    setCompareIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 3) return current;
      return [...current, id];
    });
  }

  async function copySaved() {
    const text = ["# 我的收藏", ...savedTools.map((tool) => `- ${tool.name}（${tool.score?.total ?? 0}分）：${tool.summary}${tool.useCase ? `\n  ${tool.useCase}` : ""}\n  ${tool.url}`)].join("\n");
    await navigator.clipboard.writeText(savedTools.length ? text : "还没有收藏。");
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function searchNow() {
    setError(null);
    setSearching(true);
    try {
      const response = await fetch("/api/collect", { method: "POST" });
      const data = (await response.json()) as CollectStatus & { error?: string };
      if (!response.ok && response.status !== 202) {
        throw new Error(data.error || "搜寻没有开始");
      }
      setStatus(data);
      if (!data.running) {
        setSearching(false);
        await refreshTools();
        await refreshRanking(board);
        await refreshStatus();
        if (data.message) setError(data.message);
      }
    } catch (err) {
      setSearching(false);
      setError(err instanceof Error ? err.message : "搜寻没有开始");
    }
  }

  const lastUpdated = formatBeijing(status?.lastRunAt ?? summary?.updatedAt ?? null);
  const busy = searching || Boolean(status?.running);

  function renderCards(list: Tool[], selectable = false, personal = false) {
    if (list.length === 0 && !loading) {
      return <p className="empty">这一栏暂时没有合适的工具。可以换个筛选。</p>;
    }
    return list.map((tool) => (
      <ToolCard
        key={tool.id}
        tool={tool}
        bookmarked={bookmarks.includes(tool.id)}
        onToggle={() => toggleBookmark(tool.id)}
        selectable={selectable}
        selected={compareIds.includes(tool.id)}
        onSelect={() => toggleCompare(tool.id)}
        personalTags={personal ? personalTags[tool.id] ?? [] : undefined}
        onAddPersonalTag={personal ? (tag) => addPersonalTag(tool.id, tag) : undefined}
        onRemovePersonalTag={personal ? (tag) => removePersonalTag(tool.id, tag) : undefined}
      />
    ));
  }

  return (
    <main className="page">
      <header className="top">
        <div className="top-row">
          <h1>超级个体 APP</h1>
          <div className="header-actions">
            <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label="切换深色模式">
              {theme === "light" ? (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M15.2 3.4A8.6 8.6 0 1 0 20.6 15 7 7 0 0 1 15.2 3.4Z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" d="M12 3.2v1.8M12 19v1.8M3.2 12h1.8M19 12h1.8M5.8 5.8l1.3 1.3M16.9 16.9l1.3 1.3M18.2 5.8l-1.3 1.3M7.1 16.9l-1.3 1.3" />
                </svg>
              )}
            </button>
            <button className="search-btn" type="button" onClick={searchNow} disabled={busy}>
              {busy ? "搜寻中…" : "立即搜寻"}
            </button>
          </div>
        </div>
        <p className="subtitle">每天精选，助你成为超级个体的工具</p>
        <p className="meta-line">最近更新 {lastUpdated}（北京时间）</p>
      </header>

      <label className="catalog-search">
        <span className="sr-only">搜索工具</span>
        <textarea
          rows={2}
          placeholder="用大白话搜需求，比如：免费剪视频、做海报、声音克隆、替代剪映"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
        />
      </label>

      {nicheTags.length > 0 ? (
        <div className="tag-strip" role="group" aria-label="细分标签">
          {nicheTags.map((item) => (
            <button
              key={item.tag}
              type="button"
              aria-pressed={activeTag === item.tag}
              onClick={() => setActiveTag((current) => (current === item.tag ? null : item.tag))}
            >
              {item.tag} {item.count}
            </button>
          ))}
        </div>
      ) : null}

      <nav className="tabs" aria-label="主要栏目">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => {
              setTab(item.id);
              setQuery("");
              setActiveTag(null);
            }}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <section className="summary" aria-label="收录概览">
        <div>
          <strong>{summary?.total ?? "—"}</strong>
          <span>收录总数</span>
        </div>
        <div>
          <strong>{summary?.open ?? "—"}</strong>
          <span>开源项目</span>
        </div>
        <div>
          <strong>{summary?.live ?? 0}</strong>
          <span>实时采集</span>
        </div>
        <div>
          <strong>{summary?.seed ?? "—"}</strong>
          <span>编辑精选</span>
        </div>
      </section>

      {error ? <p className="status error">{error}</p> : null}

      {pullDistance > 0 ? (
        <p className="pull-hint" style={{ height: Math.max(36, pullDistance) }}>
          {pullReady ? "松手换一批" : "继续下拉换一批推荐"}
        </p>
      ) : null}

      {searchingCatalog ? (
        <section className="feed" aria-label="搜索结果">
          <div className="feed-head">
            <h2>搜索结果</h2>
            <button
              className="swap-batch"
              type="button"
              onClick={() => {
                setQuery("");
                setActiveTag(null);
              }}
            >
              清除
            </button>
          </div>
          <p className="lead">
            {query.trim() ? `找到 ${searchResults.length} 个工具，按贴近程度排列。` : `正在看「${activeTag}」这类工具。`}
          </p>
          {renderCards(searchResults)}
        </section>
      ) : null}

      {!searchingCatalog && tab === "picks" ? (
        <section className="feed" aria-label="今日精选">
          <div className="feed-head">
            <h2>今日精选</h2>
            <div className="feed-actions">
              <button
                className="must-see-filter"
                type="button"
                aria-pressed={mustSeeOnly}
                onClick={() => setMustSeeOnly((value) => !value)}
              >
                必看 {mustSeeTools.length}
              </button>
              {mustSeeOnly ? null : (
                <button className="swap-batch" type="button" onClick={rotateRecommendations}>
                  换一批
                </button>
              )}
            </div>
          </div>
          <p className="lead">
            {mustSeeOnly
              ? "这里只看自动标成必看的工具。再点一次「必看」回到这一批推荐。"
              : "按综合分挑出这一批工具。下拉刷新，或点旁边按钮换一组。点分数可看明细。"}
          </p>
          {renderCards(picks)}
        </section>
      ) : null}

      {!searchingCatalog && tab === "discover" ? (
        <section className="feed" aria-label="全球发现">
          <div className="feed-head">
            <h2>全球发现</h2>
            <button className="swap-batch" type="button" onClick={rotateRecommendations}>
              换一批
            </button>
          </div>
          <p className="lead">这一批是还没看过的高分工具。下拉刷新，或点旁边按钮换一组。编辑精选和迁移收录会单独标明。</p>
          <div className="row">
            <select value={source} onChange={(event) => setSource(event.target.value as typeof source)}>
              <option>全部来源</option>
              {SOURCES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
          {renderCards(discovered)}
        </section>
      ) : null}

      {!searchingCatalog && tab === "ranks" ? (
        <section className="feed" aria-label="排行榜">
          <h2>排行榜</h2>
          <div className="board-groups">
            {RANKING_GROUPS.map((group) => (
              <div key={group.label} className="board-group">
                <p className="board-group-label">{group.label}</p>
                <div className="board-switch" role="group" aria-label={group.label}>
                  {group.ids.map((id) => {
                    const item = RANKING_BOARDS.find((entry) => entry.id === id);
                    if (!item) return null;
                    return (
                      <button key={item.id} type="button" aria-pressed={board === item.id} onClick={() => setBoard(item.id)}>
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          {board === "solo-leverage" ? <p className="lead">按个人创业适用性、性价比和实际使用价值一起排，优先能帮一个人省事、省钱或赚钱的工具。</p> : null}
          {board === "creator" ? <p className="lead">只看音视频与创作、设计与写作，按百分制总分排序。</p> : null}
          {board === "cross-platform" ? <p className="lead">先看被两个以上平台同时提到的工具，其余再按跨平台关注度补上。</p> : null}
          {board === "growth" ? <p className="lead">涨幅优先看热度快照的真实变化。只有一次记录时，会标明是按新鲜度估算。</p> : null}
          {renderCards(rankTools)}
        </section>
      ) : null}

      {!searchingCatalog && tab === "library" ? (
        <section className="feed" aria-label="工具库">
          <h2>工具库</h2>
          <div className="filters">
            <div className="row">
              <button
                className="must-see-filter"
                type="button"
                aria-pressed={mustSeeOnly}
                onClick={() => setMustSeeOnly((value) => !value)}
              >
                必看 {mustSeeTools.length}
              </button>
              <div className="switch" role="group" aria-label="开源闭源">
                {(["全部", "闭源", "开源"] as const).map((item) => (
                  <button key={item} type="button" aria-pressed={license === item} onClick={() => setLicense(item)}>
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <div className="row">
              <select value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
                <option>全部分类</option>
                {CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
              <select value={source} onChange={(event) => setSource(event.target.value as typeof source)}>
                <option>全部来源</option>
                {SOURCES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="row">
              <div className="switch" role="group" aria-label="排序">
                {(
                  [
                    ["score", "综合评分"],
                    ["heat", "热度"],
                    ["growth", "涨幅"],
                    ["stars", "Star"],
                    ["latest", "最新"],
                  ] as const
                ).map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={sort === key} onClick={() => setSort(key)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {renderCards(visible, true)}
        </section>
      ) : null}

      {!searchingCatalog && tab === "alts" ? (
        <section className="feed" aria-label="找平替">
          <h2>找平替</h2>
          <p className="lead">输入一个常见软件名，先看库里有没有，再看能替换它的开源或免费工具。</p>
          <div className="row">
            <input type="search" placeholder="例如：剪映、Notion、ChatGPT" value={altQuery} onChange={(event) => setAltQuery(event.target.value)} />
          </div>
          <p className="quick-links">
            <a href={`https://alternativeto.net/browse/search/?q=${encodeURIComponent(altQuery || "AI")}`} target="_blank" rel="noreferrer noopener">
              去 AlternativeTo 继续找
            </a>
            {" · "}
            <a href="https://artificialanalysis.ai/leaderboards/models" target="_blank" rel="noreferrer noopener">
              Artificial Analysis
            </a>
            {" · "}
            <a href="https://www.producthunt.com/" target="_blank" rel="noreferrer noopener">
              Product Hunt
            </a>
          </p>
          {altQuery.trim() ? (
            <>
              <h3>库里匹配到的</h3>
              {renderCards(altMatches.matches)}
              <h3>可以考虑的平替</h3>
              {renderCards(altMatches.alternatives)}
            </>
          ) : (
            <p className="empty">先输入一个软件名。</p>
          )}
        </section>
      ) : null}

      {!searchingCatalog && tab === "compare" ? (
        <section className="feed" aria-label="产品对比">
          <h2>产品对比</h2>
          <p className="lead">先到工具库点“加入对比”，最多选 3 个。这里并排看总分、七项明细、开源情况和收费方式。</p>
          {compareTools.length < 2 ? <p className="empty">至少选两个工具再对比。</p> : null}
          {compareTools.length >= 2 ? (
            <div className="compare-grid">
              {compareTools.map((tool) => (
                <article className="compare-card" key={tool.id}>
                  <h3>{tool.name}</h3>
                  <p className="score-badge">{tool.score?.total ?? 0} 分</p>
                  <p>{tool.summary}</p>
                  {tool.useCase ? <p className="use-case">场景举例：{tool.useCase.replace(/^比如：/, "")}</p> : null}
                  <p className="quiet">
                    {tool.license} · {tool.pricing || "收费方式未写明"} · {originLabel(tool)}
                  </p>
                  <ul className="score-break">
                    {SCORE_LABELS.map((item) => (
                      <li key={item.key}>
                        <span>{item.label}</span>
                        <strong>{tool.score?.[item.key] ?? 0}</strong>
                      </li>
                    ))}
                  </ul>
                  <p className="quiet">平替：{(tool.alternatives ?? []).join("、") || "暂无"}</p>
                  <button className="text-btn" type="button" onClick={() => toggleCompare(tool.id)}>
                    移出对比
                  </button>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {!searchingCatalog && tab === "updates" ? (
        <section className="feed" aria-label="重大更新">
          <h2>重大更新</h2>
          <p className="lead">这里只放已经能用的产品，而且看起来是一次像样的功能更新。</p>
          {renderCards(updates)}
        </section>
      ) : null}

      {!searchingCatalog && tab === "saved" ? (
        <section className="feed" aria-label="我的收藏">
          <h2>我的收藏</h2>
          <p className="lead">收藏后可以加上自己的标签，方便按文件夹再找。这些标签只存在这台设备上。</p>
          {savedFolders.length > 0 ? (
            <div className="tag-strip" role="group" aria-label="我的标签">
              {savedFolders.map((tag) => (
                <button key={tag} type="button" aria-pressed={savedFolder === tag} onClick={() => setSavedFolder((current) => (current === tag ? null : tag))}>
                  {tag}
                </button>
              ))}
            </div>
          ) : null}
          <button className="btn" type="button" onClick={() => void copySaved()}>
            {copied ? "已复制" : "复制收藏清单"}
          </button>
          {renderCards(savedTools, false, true)}
        </section>
      ) : null}

      <p className="footer">内容来自公开网页。编辑精选、迁移收录和实时采集分开标注。某一处暂时打不开，也不影响其他地方继续更新。</p>
      {showBackTop ? (
        <button
          className="back-top"
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          回顶部
        </button>
      ) : null}
    </main>
  );
}

import { decodeHtml, fetchText } from "../http";
import type { RawCandidate } from "../types";
import { safeHttpUrl } from "../urls";

const RECENT_DAYS = 90;

const DROP_POST =
  /policy|safety|alignment|constitution|hiring|career|job opening|office in|year in review|resolutions|tips and prompts|how scientists|learned from|joint statement|economic future|situation report|research breakthrough|preprint|memo series|evaluation ecosystem|policymaker|farm bureau|cyber defense|safety cases|in the loop|how we built|gets the right answer|reviews code|opening an openai office/i;

const LAUNCH_POST =
  /introduc|launch|releas|now available|available now|new model|new feature|gets smarter|adds new|now support|open-sourc|changelog|what's new|whats new|update[sd]? to|now in |voice chat|live apps|notetaker|custom blocks|search api|image search|embedding|tts|transcri|diffusers|tokenizer|rebuilt|qwen-|deepseek-v|claude (opus|sonnet)|gpt-/i;

const PRODUCT_PAGES: Array<{ test: RegExp; name: string; url: string; summary: string; useCase: string; open?: boolean }> = [
  {
    test: /chatgpt|gpt-?live|openai/i,
    name: "ChatGPT",
    url: "https://chatgpt.com/",
    summary: "官方刚更新了能直接用的聊天和办事能力，打开网页就能先试新功能。",
    useCase: "比如：客户要一版能发出去的介绍，你打开刚更新的聊天助手先出一稿，自己改完再发给对方。",
  },
  {
    test: /gemini|google flow|search live|synthid|embeddinggemma|playground/i,
    name: "Google Gemini",
    url: "https://gemini.google.com/",
    summary: "官方刚放出能直接用的新能力，问问题、看图、改文字或做内容都可以先试。",
    useCase: "比如：出门前还要改一版说明，你打开刚更新的助手，把要求和材料丢进去，确认能用再继续。",
  },
  {
    test: /claude|anthropic/i,
    name: "Claude",
    url: "https://claude.ai/",
    summary: "官方刚更新了能直接用的长文和办事能力，打开就能先拿自己的材料试。",
    useCase: "比如：客户发来一份很长的需求，你用刚更新的助手先整理成条目，再决定今天先做哪一条。",
  },
  {
    test: /deepseek/i,
    name: "DeepSeek",
    url: "https://chat.deepseek.com/",
    summary: "官方刚更新了能直接用的模型和搜索能力，打开网页就能先问、先试。",
    useCase: "比如：写方案前要核对一组资料，你用刚更新的搜索和对话先查清楚，再把结论写进稿子。",
  },
  {
    test: /qwen/i,
    name: "Qwen",
    url: "https://chat.qwen.ai/",
    summary: "官方刚发布了能直接用的新模型或新能力，写稿、改图、翻译都可以先试一版。",
    useCase: "比如：海报上的字总是写不对，你用刚发布的出图能力先做一版，看字和画面能不能直接用。",
    open: true,
  },
  {
    test: /cursor/i,
    name: "Cursor",
    url: "https://cursor.com/",
    summary: "官方刚更新了写代码和改项目的能力，打开就能让助手按你的要求改一处再验收。",
    useCase: "比如：客户网站有个按钮点了没反应，你让刚更新的写代码助手先看项目再改，改完自己点一遍。",
  },
  {
    test: /figma/i,
    name: "Figma",
    url: "https://www.figma.com/",
    summary: "官方刚更新了设计和协作能力，打开就能改稿、出方案，再把页面发给客户看。",
    useCase: "比如：客户要改一版落地页，你在刚更新的设计稿里改完，导出能看的页面再发给对方。",
  },
  {
    test: /notion/i,
    name: "Notion",
    url: "https://www.notion.com/",
    summary: "官方刚更新了笔记、资料和助手能力，打开就能把会议、任务和文档收在一起。",
    useCase: "比如：开完会纪要还散着，你用刚更新的笔记助手整理成待办，晚上按这几条改方案。",
  },
  {
    test: /hugging face|diffusers|phonon|tokenizers|lfm|qwen|granite|molmo/i,
    name: "Hugging Face",
    url: "https://huggingface.co/",
    summary: "官方刚发布了能直接试用的新模型或新工具，打开网页就能先看实际效果。",
    useCase: "比如：你想先试一个新模型能不能出图或转写，打开公开页面跑一条自己的材料，再决定留不留。",
    open: true,
  },
];

const RELEASE_REPOS = [
  { repo: "ollama/ollama", name: "Ollama", url: "https://github.com/ollama/ollama", summary: "在自己电脑上跑开源模型，刚更新后可以先换上新版本再继续本地对话。", useCase: "比如：出门前要断网改稿，你更新本机模型工具后，继续用已经装好的模型把说明改完。" },
  { repo: "open-webui/open-webui", name: "Open WebUI", url: "https://github.com/open-webui/open-webui", summary: "给自己电脑上的模型套一个聊天界面，刚更新后可以继续在本地问、改、存结果。", useCase: "比如：资料不想传到别人的服务器，你更新本地聊天界面后，继续把客户材料留在自己电脑上处理。" },
  { repo: "comfyanonymous/ComfyUI", name: "ComfyUI", url: "https://github.com/Comfy-Org/ComfyUI", summary: "用节点流程出图出视频，刚更新后可以先跑一条自己的流程看新能力。", useCase: "比如：同一套画面要反复出图，你更新节点工具后，先跑一条旧流程，确认新版本还能出片。" },
  { repo: "n8n-io/n8n", name: "n8n", url: "https://github.com/n8n-io/n8n", summary: "把重复步骤串成自动流程，刚更新后可以先跑一条自己正在用的流程。", useCase: "比如：每天要把表格里的新线索记进笔记，你更新自动流程后，先跑一遍确认没有漏记。" },
  { repo: "langgenius/dify", name: "Dify", url: "https://github.com/langgenius/dify", summary: "自己搭能办事的助手和工作流，刚更新后可以先打开一个现成应用试用。", useCase: "比如：客服问题总是重复，你更新助手平台后，先拿三条真实问题试，看回答能不能直接用。" },
  { repo: "anomalyco/opencode", name: "OpenCode", url: "https://github.com/anomalyco/opencode", summary: "装在自己电脑上的写代码助手，刚更新后可以先让它改一处小问题再验收。", useCase: "比如：小项目有个报错，你更新写代码助手后，让它先看报错再改，改完自己跑一遍。" },
  { repo: "OpenCut-app/editor", name: "OpenCut", url: "https://github.com/OpenCut-app/editor", summary: "免费剪辑工具刚加了能直接用的新能力，素材拖进去就能剪、加字幕再导出。", useCase: "比如：短视频还差字幕和贴纸，你更新剪辑工具后，把素材拖进去改完，导出一条能发的片子。" },
  { repo: "nexu-io/open-design", name: "OpenDesign", url: "https://github.com/nexu-io/open-design", summary: "在自己电脑上做原型和页面，刚更新后可以继续把设计和改稿留在本地。", useCase: "比如：接了个落地页，你更新本地设计工具后，先做一版能看的页面，改稿文件不交给别人的账号。" },
  { repo: "lfnovo/open-notebook", name: "Open Notebook", url: "https://github.com/lfnovo/open-notebook", summary: "把资料收进自己的笔记本，刚更新后可以继续查重点、听讲解、整理选题。", useCase: "比如：下周要做一期选题，你更新笔记本后，把访谈稿丢进去，先查出重复观点再整理结构。" },
  { repo: "browser-use/browser-use", name: "Browser Use", url: "https://github.com/browser-use/browser-use", summary: "让助手按你的要求操作浏览器，刚更新后可以先跑一件重复的网页活。", useCase: "比如：每天要打开几个后台抄数字，你更新浏览器助手后，先让它跑一遍，自己再核对结果。" },
] as const;

type FeedItem = {
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  category: string;
};

function stripCdata(value: string): string {
  return value.replace(/<!\[CDATA\[/g, "").replace(/\]\]>/g, "");
}

function tagText(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return decodeHtml(stripCdata(match?.[1] ?? ""));
}

function tagLink(block: string): string | null {
  const rss = block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1];
  if (rss) {
    const href = safeHttpUrl(decodeHtml(stripCdata(rss)));
    if (href) return href;
  }
  const matches = [...block.matchAll(/<link\b([^>]*)\/?>/gi)];
  for (const match of matches) {
    const attrs = match[1] ?? "";
    const href = attrs.match(/href="([^"]+)"/i)?.[1];
    const rel = attrs.match(/rel="([^"]+)"/i)?.[1] ?? "alternate";
    if (href && (rel === "alternate" || !attrs.includes("rel="))) return safeHttpUrl(href);
  }
  return null;
}

function recent(iso: string, days = RECENT_DAYS): boolean {
  const stamp = Date.parse(iso);
  return Number.isFinite(stamp) && Date.now() - stamp <= days * 86_400_000;
}

function parseFeed(xml: string): FeedItem[] {
  const blocks = xml.split(/<item\b|<entry\b/i).slice(1);
  const items: FeedItem[] = [];
  for (const block of blocks) {
    const title = tagText(block, "title");
    const url = tagLink(block);
    if (!title || !url) continue;
    items.push({
      title,
      description: tagText(block, "description") || tagText(block, "summary") || tagText(block, "content"),
      url,
      publishedAt: tagText(block, "pubDate") || tagText(block, "updated") || tagText(block, "published") || "",
      category: tagText(block, "category"),
    });
  }
  return items;
}

export function isOfficialLaunch(title: string, description: string, category = ""): boolean {
  const text = `${title} ${description} ${category}`;
  if (DROP_POST.test(text)) return false;
  if (/^(research|safety|company|science|publication|startup|engineering|safety and alignment)$/i.test(category.trim())) {
    return false;
  }
  if (/financial services|biomedicine|for companies|enterprise program|voyager|outbound ip|cyber|vulnerability|reverse engineering/i.test(text)) {
    return false;
  }
  if (/^(product|release)$/i.test(category.trim())) return true;
  return LAUNCH_POST.test(text);
}

export function isPrereleaseTag(tag: string): boolean {
  return /(?:^|[^a-z])(rc|alpha|beta|preview|dev|nightly)\d*(?:$|[^a-z])|\d+rc\d+/i.test(tag);
}

export function isChannelTag(tag: string): boolean {
  const clean = tag.trim();
  if (/^(stable|beta|latest|nightly|pre-rewrite|desktop next updates)$/i.test(clean)) return true;
  if (/^v?\d+$/i.test(clean)) return true;
  if (/ffmpeg|build \d+/i.test(clean)) return true;
  return !/\d+\.\d+/.test(clean);
}

function versionParts(tag: string): { major: number; minor: number; patch: number } | null {
  const match = tag.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3] ?? 0) };
}

export function isGenuineFeatureRelease(tag: string, notes: string): boolean {
  if (!tag.trim() || isPrereleaseTag(tag) || isChannelTag(tag)) return false;
  const text = `${tag} ${notes}`.toLowerCase();
  const feature =
    /feature|added|what's new|whats new|introduc|now support|new model|highlights|this release adds|brings |lets you|opens |new window|expands |restores /.test(
      text,
    );
  const bugfixOnly =
    /bug fixes only|bugfix|security release|maintainability|correctness release/.test(text) && !feature;
  if (bugfixOnly) return false;
  if (/^[\s\S]{0,80}(bug fixes|security:)/.test(notes.toLowerCase()) && !feature) return false;
  const version = versionParts(tag);
  const notesBody = notes.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (version && version.patch > 0) {
    if (notesBody.length < 40 && !feature) return false;
    if (!feature && /fix|patch|bump|dependenc/.test(text) && !/support|added|new /.test(text)) return false;
    return feature || /\b(added|now supports?|new (feature|model|capability|tool|node)s?)\b/.test(text);
  }
  if (notesBody.length < 18 && !(version && version.patch === 0)) return false;
  return true;
}

function productFor(text: string) {
  return PRODUCT_PAGES.find((item) => item.test.test(text)) ?? null;
}

function launchCandidate(item: FeedItem, fallbackName: string): RawCandidate | null {
  if (!recent(item.publishedAt || new Date().toISOString())) return null;
  if (!isOfficialLaunch(item.title, item.description, item.category)) return null;
  const product = productFor(`${item.title} ${item.description} ${fallbackName}`);
  const name = product?.name ?? fallbackName;
  const url = product?.url ?? item.url;
  return {
    name,
    url,
    sourceUrl: item.url,
    source: "官方更新",
    description: product?.summary ?? "官方刚发布了能直接用的新能力，打开就能先拿自己的事情试一次。",
    stars: null,
    heat: 72,
    language: null,
    publishedAt: item.publishedAt || new Date().toISOString(),
    topics: ["重大更新", "官方发布", item.title],
    openSourceHint: Boolean(product?.open),
  };
}

async function readFeed(url: string): Promise<FeedItem[]> {
  const xml = await fetchText(url, {
    timeoutMs: 12_000,
    headers: { accept: "application/rss+xml, application/atom+xml, text/xml, */*" },
  });
  const items = parseFeed(xml);
  if (items.length === 0) throw new Error(`${new URL(url).host} feed empty`);
  return items;
}

async function readHtml(url: string): Promise<string> {
  return fetchText(url, { timeoutMs: 12_000, headers: { accept: "text/html, */*" } });
}

function htmlLaunches(html: string, pageUrl: string, fallbackName: string, titles: string[]): RawCandidate[] {
  const items: RawCandidate[] = [];
  for (const title of titles) {
    const candidate = launchCandidate(
      {
        title,
        description: title,
        url: pageUrl,
        publishedAt: new Date().toISOString(),
        category: "Product",
      },
      fallbackName,
    );
    if (candidate) items.push(candidate);
  }
  return items;
}

function headings(html: string): string[] {
  return [...html.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)]
    .map((match) => decodeHtml(match[1] ?? ""))
    .filter((title) => title.length >= 8 && title.length <= 140);
}

function ariaLabels(html: string): string[] {
  return [...html.matchAll(/aria-label="([^"]{10,120})"/gi)]
    .map((match) => decodeHtml(match[1] ?? ""))
    .filter((title) => !/menu|navigation|language|cookie|search/i.test(title));
}

async function collectLabFeeds(): Promise<RawCandidate[]> {
  const jobs: Array<Promise<RawCandidate[]>> = [
    readFeed("https://openai.com/news/rss.xml").then((items) =>
      items.map((item) => launchCandidate(item, "ChatGPT")).filter((item): item is RawCandidate => Boolean(item)).slice(0, 4),
    ),
    readFeed("https://blog.google/technology/ai/rss/").then((items) =>
      items.map((item) => launchCandidate(item, "Google Gemini")).filter((item): item is RawCandidate => Boolean(item)).slice(0, 4),
    ),
    readFeed("https://huggingface.co/blog/feed.xml").then((items) =>
      items.map((item) => launchCandidate(item, "Hugging Face")).filter((item): item is RawCandidate => Boolean(item)).slice(0, 4),
    ),
    readFeed("https://qwenlm.github.io/blog/index.xml").then((items) =>
      items.map((item) => launchCandidate(item, "Qwen")).filter((item): item is RawCandidate => Boolean(item)).slice(0, 3),
    ),
    readFeed("https://cursor.com/changelog/rss.xml").then((items) =>
      items.map((item) => launchCandidate({ ...item, category: item.category || "Product" }, "Cursor")).filter((item): item is RawCandidate => Boolean(item)).slice(0, 3),
    ),
    readHtml("https://api-docs.deepseek.com/updates/").then((html) => htmlLaunches(html, "https://api-docs.deepseek.com/updates/", "DeepSeek", headings(html)).slice(0, 3)),
    readHtml("https://www.anthropic.com/news").then((html) => htmlLaunches(html, "https://www.anthropic.com/news", "Claude", headings(html)).slice(0, 3)),
    readHtml("https://www.figma.com/release-notes/").then((html) => htmlLaunches(html, "https://www.figma.com/release-notes/", "Figma", ariaLabels(html)).slice(0, 3)),
    readHtml("https://www.notion.com/releases").then((html) => htmlLaunches(html, "https://www.notion.com/releases", "Notion", headings(html)).slice(0, 3)),
    readHtml("https://www.canva.com/newsroom/news/").then((html) => htmlLaunches(html, "https://www.canva.com/newsroom/news/", "Canva", headings(html)).slice(0, 2)),
  ];
  const settled = await Promise.allSettled(jobs);
  const items = settled.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  if (items.length === 0 && settled.every((result) => result.status === "rejected")) {
    throw new Error("官方实验室更新源都没打开");
  }
  return items;
}

async function collectRepoRelease(repo: (typeof RELEASE_REPOS)[number]): Promise<RawCandidate | null> {
  const xml = await fetchText(`https://github.com/${repo.repo}/releases.atom`, {
    timeoutMs: 12_000,
    headers: { accept: "application/atom+xml, application/xml, text/xml" },
  });
  const entries = parseFeed(xml);
  const picked = entries.find((entry) => recent(entry.publishedAt, 120) && isGenuineFeatureRelease(entry.title, entry.description));
  if (!picked) return null;
  return {
    name: repo.name,
    url: repo.url,
    sourceUrl: picked.url,
    source: "官方更新",
    description: repo.summary,
    stars: null,
    heat: 80,
    language: null,
    publishedAt: picked.publishedAt || new Date().toISOString(),
    topics: ["重大更新", "功能更新", picked.title],
    openSourceHint: true,
  };
}

export async function collectOfficialUpdates(): Promise<RawCandidate[]> {
  const [labs, releases] = await Promise.all([
    collectLabFeeds().catch(() => [] as RawCandidate[]),
    Promise.allSettled(RELEASE_REPOS.map((repo) => collectRepoRelease(repo))),
  ]);
  const releaseItems = releases.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
  const items = [...releaseItems, ...labs];
  if (items.length === 0) throw new Error("官方更新源都没打开");
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.name.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

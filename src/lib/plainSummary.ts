import type { Category, RawCandidate } from "./types";

const JARGON = [
  "开放权重",
  "端侧模型",
  "自托管",
  "参数化",
  "原生音画同步",
  "工作流调度",
  "mcp",
  "llm-ready",
  "self-hosted",
  "self hosted",
  "agentic",
  "typed api",
  "local-first",
  "rag",
];

const GLOSSARY: Array<[RegExp, string]> = [
  [/\bnobody cares\b/gi, "没人在乎"],
  [/\bopen[-\s]?source\b/gi, "开源"],
  [/\biphone\b/gi, "苹果手机"],
  [/\bandroid\b/gi, "安卓"],
  [/\blicense\b/gi, "授权"],
  [/\bawesome\b/gi, "精选"],
  [/\bagents?\b/gi, "助手"],
  [/\bpdf\b/gi, "文档"],
  [/\brss\b/gi, "订阅"],
  [/远程\s*mcp\b/gi, "远程调用"],
  [/\bmcp\b/gi, "远程调用"],
  [/\bw3c\b/gi, "网页标准"],
  [/\bapi\s*接口/gi, "接口"],
  [/(?<![A-Za-z0-9-])llms?(?![A-Za-z0-9-])/gi, "模型"],
  [/(?<![A-Za-z0-9-])apis?(?![A-Za-z0-9-])/gi, "接口"],
  [/\bmacos\b/gi, "苹果电脑"],
  [/\bios\b/gi, "苹果手机"],
  [/\bkeepass\b/gi, "密码库"],
  [/\bswift\b/gi, ""],
  [/\bwhatskee\b/gi, ""],
  [/\bapps?\b/gi, "应用"],
  [/\bai\b/gi, "智能"],
];

const RULES: Array<{ words: string[]; line: string; generic?: boolean }> = [
  { words: ["access all ais", "ai toolbox"], line: "在浏览器里打开常用聊天助手，写东西、查资料不用来回切换。" },
  { words: ["browser automation", "record macros", "ui.vision"], line: "在浏览器里记下重复操作，填表、摘资料可以按步骤自动做完。" },
  { words: ["ai writer", "writing assistant", "grammar checker"], line: "在网页旁边帮你写稿、改句子，写完就能复制去用。" },
  { words: ["auto vibes", "video automation & downloader"], line: "按清单批量生成视频，生成后还能直接下载下来。" },
  { words: ["auto flow", "automate google flow"], line: "按你排好的步骤，自动批量生成图片和视频。" },
  { words: ["meta automator", "bulk image, video"], line: "把提示排成清单，批量生成图片和视频。" },
  { words: ["video automation", "bulk image", "auto prompt", "generate ai videos", "prompt list"], line: "按你的说明批量生成图片或视频，适合先出一版再挑选。" },
  { words: ["ai detection", "gptzero"], line: "检查一段文字像不像机器写的，改稿前可以先看一眼。" },
  { words: ["generating images, videos", "character designs"], line: "用多个模型出图、出视频和角色造型，适合先做一版再挑选。" },
  { words: ["canva"], line: "做海报、封面、短视频和品牌物料，改一版就能发。" },
  { words: ["create videos from text", "videos from text and images", "video generator"], line: "用文字或图片生成短视频，适合先试镜头再决定要不要继续做。" },
  { words: ["whiteboard videos", "narrated whiteboard"], line: "把题目、讲稿或文档做成带旁白的白板讲解视频。" },
  { words: ["long videos into short", "short clips"], line: "把长视频剪成能直接发出去的短片段。" },
  { words: ["color styles", "color match"], line: "把一张图或一段视频的色调，套到另一张图或另一段视频上。" },
  { words: ["sync lips", "clone voices"], line: "给视频对上口型，或换成另一种声音。" },
  { words: ["podcast & audio editor", "audio editor", "long-form audio"], line: "剪播客和长录音，去掉停顿后就能发出去。" },
  { words: ["leaderboard", "跑分榜"], line: "这是一张公开跑分榜，用来比较不同模型或做法谁更会干活，本身不是某一个模型。" },
  { words: ["linkedin-skills", "skills"], line: "这是一套现成技能包，帮你把一类重复工作交给助手去做。" },
  { words: ["reverse-api", "reverse api"], line: "帮你摸清别人的接口怎么调用，方便自己接上或排查问题。" },
  { words: ["messaging", "cross-project"], line: "帮你在不同项目之间传消息、同步进度，少来回切换窗口。" },
  { words: ["智能分"], line: "这是公开跑分榜上靠前的模型，分数越高，通常越能把难一点的活做好。" },
  { words: ["video editor", "capcut", "剪辑", "timeline"], line: "用来剪视频、加字幕和配乐，做完就能发出去。" },
  { words: ["face swap", "换脸"], line: "用来换脸或改人物样子，适合先试效果再决定要不要用。" },
  { words: ["image editor", "photo editor", "修图", "retouch"], line: "修照片用的，调亮、裁剪、加效果，改完就能发。" },
  { words: ["image generator", "text to image", "ai art", "leonardo", "flux", "qwen-image", "diffusers"], line: "打一句话就能出图，适合先做海报、封面和配图再挑选。" },
  { words: ["text to video", "image to video", "video gen", "wan2", "wan 2", "kling"], line: "用文字或图片生成短视频，适合先试镜头再决定要不要继续做。" },
  { words: ["tts", "elevenlabs", "配音", "text to speech", "voice clone", "voice design"], line: "打字就能生成人声，适合给视频、课程和播客配音。" },
  { words: ["perplexity", "search engine", "web search"], line: "问一个问题，它帮你找资料，并告诉你答案是从哪来的。" },
  { words: ["gemini"], line: "在手机或网页上问问题、看图、改文字，适合出门时先处理一件急事。" },
  { words: ["second brain"], line: "把资料收进一个地方，之后用对话把要点找回来。" },
  { words: ["nemotron", "model studio"], line: "打开网页就能试用这个模型，先拿自己的问题看看实际效果。" },
  { words: ["chatgpt", "claude", "grok", "chatbot", "assistant", "muse", "chat"], line: "用聊天的方式帮你写东西、改稿、查资料、想办法。", generic: true },
  { words: ["podcast studio", "mix & edit"], line: "用来录节目、剪声音，做完就能发出去。" },
  { words: ["notepad", "notes", "todo", "keep", "便签", "samsung notes", "colornote"], line: "随手记下想法和待办，回头查找也方便。" },
  { words: ["music", "song", "suno", "配乐"], line: "说一句想要的感觉，就能做出歌或配乐，给视频和播客补声音。" },
  { words: ["podcast", "transcri", "meeting note", "notetaker"], line: "把说话内容记下来，事后能回看要点，不用反复翻录音。" },
  { words: ["twitter", "reddit", "eyes to see", "browse the web"], line: "帮你的助手上网找资料，看看别人正在聊什么。" },
  { words: ["news radar", "ai news"], line: "帮你盯着新闻和动态，少看没用的消息。" },
  { words: ["screen agent", "computer use", "clicks"], line: "你说话或下指令，它就能看屏幕并帮你操作电脑。" },
  { words: ["vscode", "coding agent", "coding agents"], line: "帮你写代码、改代码，一个人也能把产品做出来。", generic: true },
  { words: ["web design"], line: "讲清楚怎么把网页做得好看、好读。" },
  { words: ["image search", "grep for images", "visiongrep"], line: "按画面内容找图片，方便从一堆图里挑出要用的那张。" },
  { words: ["whiteboard", "teacher"], line: "用白板带着你想问题，不会直接替你把答案写完。" },
  { words: ["pdf"], line: "在浏览器或电脑上直接改文档，不用先转成别的格式。" },
  { words: ["document", "markdown", "ocr"], line: "把文件里的字提出来，方便整理、修改和继续使用。" },
  { words: ["coding", "vscode", "ide", "codegen", "copilot"], line: "帮你写代码、改代码，一个人也能把产品做出来。", generic: true },
  { words: ["course", "lessons", "playbook", "from scratch", "教程"], line: "一套讲解材料，帮你从基础开始学会怎么用、怎么做。" },
  { words: ["invoice", "billing", "账单"], line: "把做过的事记成待办和账单，不容易漏记，也不容易漏收钱。" },
  { words: ["game console", "游戏机"], line: "有人自己做了一台复古游戏机，把做法和成品拿出来分享。" },
  { words: ["e-ink", "hears birds"], line: "一个会听声音的电子相框，听到什么，就画出对应的画面。" },
  { words: ["hitl", "human in the loop", "gates for ai"], line: "给自动办事的助手加一道人工确认，重要操作要你点头才会继续。" },
  { words: ["lora", "sprite"], line: "用来生成或调整画面素材，适合先出一版再挑选能用的。" },
  { words: ["wechat"], line: "帮你在聊天软件里处理消息和日常沟通，少来回切换。" },
  { words: ["design", "canvas", "poster", "slide", "figma", "海报"], line: "做海报、封面和页面，改一处不用整张重做。" },
  { words: ["write", "writing", "book", "newsletter"], line: "帮你起草、修改和整理文字，写完就能拿去用。" },
  { words: ["animation", "anime", "storyboard"], line: "把故事或画面做成能动的短片，适合先试一集再决定要不要做下去。" },
  { words: ["3d", "cad", "sculpt"], line: "做立体模型或人物造型，适合先打样、再决定要不要做实物。" },
  { words: ["translate", "翻译"], line: "把文字或对话翻成你看得懂的语言，方便查资料和沟通。" },
  { words: ["offline", "on-device", "local model", "ollama"], line: "装在自己电脑上用的聊天助手，资料可以留在自己这边。" },
];

const CATEGORY_LINE: Record<Category, string> = {
  "AI 与 Agent": "这是一个智能工具，打开后能帮你处理一类具体事情。",
  "音视频与创作": "这是一个做视频或声音的工具，帮你更快做出能发布的内容。",
  "设计与写作": "这是一个做图或写字的工具，帮你把海报、封面和文案做出来。",
  "个人效率": "这是一个整理日常事务的工具，帮你记下事情，少漏掉待办。",
  "独立开发": "这是一个帮你做产品的工具，一个人也能更快改完、发出去。",
};

export function stripMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#\d+;/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[`*_>#|]+/g, " ")
    .replace(/show hn:\s*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cjkCount(text: string): number {
  return (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
}

function hasWord(hay: string, word: string): boolean {
  if (/^[a-z0-9][a-z0-9 +./-]*$/i.test(word)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i").test(hay);
  }
  return hay.includes(word);
}

function tidyChinese(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, "$1$2")
    .replace(/\s+([，。！？、；：])/g, "$1")
    .replace(/([，。！？、；：])\s+/g, "$1")
    .replace(/^[\s:：\-—·,，.。]+/, "")
    .replace(/[\s:：\-—·,，]+$/, "")
    .trim();
}

export function applyGlossary(text: string): string {
  let next = stripMarkup(text);
  for (const [pattern, replacement] of GLOSSARY) {
    next = next.replace(pattern, replacement);
  }
  return tidyChinese(next);
}

export function dropLatin(text: string): string {
  return tidyChinese(
    applyGlossary(text)
      .replace(/[A-Za-z][A-Za-z0-9.+#_-]*/g, " ")
      .replace(/[()（）[\]【】]/g, " ")
      .replace(/^[\d.\s：:，,]+/, "")
      .replace(/：这是一个[\s\S]*$/, ""),
  );
}

export function isPureChineseSummary(text: string): boolean {
  const clean = stripMarkup(text);
  if (cjkCount(clean) < 12) return false;
  if (/[A-Za-z]/.test(clean)) return false;
  if (/^\d/.test(clean)) return false;
  if (/^[是的]/.test(clean)) return false;
  if (/适合一人公司用来/.test(clean)) return false;
  if (/[<>]|Show HN:/i.test(clean)) return false;
  if (/[您®™/]|人工智能|神经网络|远程远程|智能智能|接口接口|代理|带有文本提示/.test(clean)) return false;
  if (/[\u4e00-\u9fff]-|-\s*[\u4e00-\u9fff]/.test(clean)) return false;
  if (/[\u{1F300}-\u{1FAFF}]/u.test(clean)) return false;
  const lower = clean.toLowerCase();
  return !JARGON.some((word) => lower.includes(word));
}

export function looksPlainChinese(text: string): boolean {
  return isPureChineseSummary(text);
}

export function isGenericSummary(summary: string): boolean {
  return Object.values(CATEGORY_LINE).some((line) => summary.includes(line));
}

export function needsPlainRewrite(summary: string): boolean {
  return !isPureChineseSummary(summary);
}

export function clipPlain(text: string): string {
  const clean = tidyChinese(stripMarkup(text));
  const base = clean.replace(/[。.!！？?]+$/g, "").trim();
  if (base.length <= 140) return `${base}。`;
  const window = base.slice(0, 140);
  const breakAt = Math.max(
    window.lastIndexOf("。"),
    window.lastIndexOf("，"),
    window.lastIndexOf("；"),
    window.lastIndexOf("、"),
    window.lastIndexOf(" "),
  );
  const clipped = (breakAt >= 28 ? window.slice(0, breakAt) : window).trim();
  return `${clipped}。`;
}

export function forceChineseSummary(text: string, category: Category, mobile = false): string {
  const localized = applyGlossary(text);
  if (isPureChineseSummary(localized)) return clipPlain(localized);
  const stripped = dropLatin(localized);
  if (cjkCount(stripped) >= 12 && isPureChineseSummary(clipPlain(stripped))) return clipPlain(stripped);
  const fallback = CATEGORY_LINE[category];
  return mobile ? `手机上就能用。${fallback}` : fallback;
}

function matchRule(hay: string, allowGeneric = true): string | null {
  for (const rule of RULES) {
    if (!allowGeneric && rule.generic) continue;
    if (rule.words.some((word) => hasWord(hay, word))) return rule.line;
  }
  return null;
}

function chineseSummaryLooksWrong(name: string, summary: string): boolean {
  const n = name.toLowerCase();
  if (/leaderboard|跑分榜/.test(n) && /靠前的模型|智能分/.test(summary)) return true;
  if (summary.includes("用聊天的方式帮你写东西") && !/chatgpt|claude|grok|chatbot|assistant|muse|\bchat\b|聊天|对话/.test(n)) {
    return true;
  }
  if (/聊天或办事助手/.test(summary) && !/chatgpt|claude|grok|chatbot|assistant|muse|\bchat\b|聊天|对话|agent|助手/.test(n)) {
    return true;
  }
  if (/skills|reverse-api|messaging/.test(n) && /用聊天的方式|聊天或办事助手|长文整理/.test(summary)) return true;
  return false;
}

function withMobile(line: string, mobile: boolean): string {
  return mobile && !line.includes("手机") ? `手机上就能用。${line}` : line;
}

const NAME_HINTS: Array<[RegExp, string]> = [
  [/chatgpt/i, "聊天写作"],
  [/claude/i, "长文整理"],
  [/gemini/i, "多模态助手"],
  [/grok/i, "即时问答"],
  [/perplexity/i, "带出处的搜索"],
  [/capcut|剪映/i, "手机剪辑"],
  [/canva/i, "海报设计"],
  [/suno/i, "歌曲生成"],
  [/kling/i, "视频生成"],
  [/notion/i, "笔记和资料库"],
  [/colornote|notepad|notes/i, "随手笔记"],
  [/samsung notes/i, "系统笔记"],
  [/todo|待办/i, "待办清单"],
  [/photo|image editor|修图/i, "修图"],
  [/video editor|video maker/i, "剪视频"],
  [/voice|tts|配音/i, "配音"],
  [/transcri|听写/i, "录音转文字"],
  [/pdf/i, "文档编辑"],
  [/github copilot|cursor/i, "写代码"],
  [/agent/i, "办事助手"],
];

function nameHint(name: string): string {
  if (/leaderboard|skills|reverse-api|messaging|跑分榜/i.test(name)) return "";
  for (const [pattern, hint] of NAME_HINTS) {
    if (pattern.test(name)) return hint;
  }
  return "";
}

function withNameHint(line: string, name: string): string {
  const hint = nameHint(name);
  if (!hint || line.includes(hint) || (hint === "剪视频" && /剪视频|短视频|生成视频/.test(line))) return line;
  return `${hint}。${line}`;
}

function sourceHint(source: RawCandidate["source"]): string {
  if (source === "GitHub") return "代码公开，想改也可以自己改。";
  if (source === "Hugging Face") return "打开网页就能先试用。";
  if (source === "App Store") return "在苹果手机的应用商店就能下载。";
  if (source === "Google Play") return "在安卓手机的应用商店就能下载。";
  if (source === "Product Hunt") return "这是最近公开亮相的新品。";
  if (source === "Hacker News") return "这是开发者社区里正在讨论的可用工具。";
  if (source === "V2EX") return "这是中文社区里有人拿出来分享的工具。";
  if (source === "Artificial Analysis") return "这是公开跑分榜上能直接对照的模型。";
  if (source === "AlternativeTo") return "这是常被拿来当作替换选择的工具。";
  if (source === "Reddit") return "这是公开社区里有人推荐的可用工具。";
  if (source === "浏览器扩展") return "装进浏览器后就能直接用。";
  if (source === "Mac 应用") return "在苹果电脑上就能打开使用。";
  if (source === "AI 工具目录") return "这是公开工具目录里能直接打开的工具。";
  if (source === "官方更新") return "这是官方刚发布、现在就能用的更新。";
  if (source === "X") return "这是最近有人公开分享、打开就能看的工具。";
  return "";
}

function withSource(line: string, source: RawCandidate["source"]): string {
  const hint = sourceHint(source);
  if (!hint || line.includes(hint.slice(0, 6))) return line;
  return `${line.replace(/。$/, "")}。${hint}`;
}

export function plainSummary(item: RawCandidate, category: Category): string {
  const mobile = item.source === "App Store" || item.source === "Google Play";
  const rawCleaned = stripMarkup(item.description || "");
  const localized = applyGlossary(rawCleaned);
  const rewriteWrong = isPureChineseSummary(localized) && chineseSummaryLooksWrong(item.name, localized);
  if (isPureChineseSummary(localized) && !rewriteWrong) {
    return clipPlain(withSource(withNameHint(localized, item.name), item.source));
  }
  const cleaned = rewriteWrong ? item.name : rawCleaned;

  const chineseName = (item.name.match(/[\u4e00-\u9fff]/g) ?? []).length >= 8;
  const nameHit = chineseName ? null : matchRule(item.name.toLowerCase());
  if (nameHit) return forceChineseSummary(withSource(withNameHint(withMobile(nameHit, mobile), item.name), item.source), category, mobile);

  const hay = `${item.name} ${cleaned} ${item.topics.join(" ")} ${item.language ?? ""}`.toLowerCase();
  const hayHit = matchRule(hay, false);
  if (hayHit) return forceChineseSummary(withSource(withNameHint(withMobile(hayHit, mobile), item.name), item.source), category, mobile);

  const mixed = dropLatin(cleaned);
  if (cjkCount(mixed) >= 12) return forceChineseSummary(withSource(withNameHint(mixed, item.name), item.source), category, mobile);
  return forceChineseSummary(withSource(withNameHint(withMobile(CATEGORY_LINE[category], mobile), item.name), item.source), category, mobile);
}

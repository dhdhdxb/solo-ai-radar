import {
  applyGlossary,
  clipPlain,
  forceChineseSummary,
  isPureChineseSummary,
  plainSummary,
  stripMarkup,
} from "./plainSummary";
import type { Category, RawCandidate } from "./types";

const cache = new Map<string, string>();
let openaiBlocked = false;

function sourceText(item: RawCandidate): string {
  return stripMarkup(item.description || item.name).slice(0, 420);
}

function usableChinese(text: string): string | null {
  const clean = stripMarkup(text).replace(/^["“]|["”]$/g, "").trim();
  if (!clean || /适合一人公司用来/.test(clean)) return null;
  const localized = applyGlossary(clean);
  if (!isPureChineseSummary(localized)) return null;
  return clipPlain(localized);
}

async function rewriteWithOpenAI(text: string): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key || openaiBlocked) return null;
  const base = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  try {
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "把工具介绍改写成一句完整的大白话中文。只说它是干什么的、能帮普通人做成什么。不要术语，不要英文，不要半截句子，不要套话，不要用“您”。",
          },
          { role: "user", content: text },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 401 || response.status === 403 || response.status === 429) {
      openaiBlocked = true;
      return null;
    }
    if (!response.ok) return null;
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    return usableChinese(data.choices?.[0]?.message?.content ?? "");
  } catch {
    openaiBlocked = true;
    return null;
  }
}

export async function buildPlainSummary(item: RawCandidate, category: Category): Promise<string> {
  const mobile = item.source === "App Store" || item.source === "Google Play";
  const text = sourceText(item);
  const localized = applyGlossary(text);
  if (isPureChineseSummary(localized)) return clipPlain(localized);

  const cached = cache.get(text);
  if (cached && isPureChineseSummary(cached)) return cached;

  const rewritten = await rewriteWithOpenAI(text);
  const summary = rewritten || plainSummary(item, category);
  const safe = isPureChineseSummary(summary) ? summary : forceChineseSummary(summary, category, mobile);
  cache.set(text, safe);
  return safe;
}

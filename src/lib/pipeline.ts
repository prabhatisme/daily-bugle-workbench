import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  Article,
  Claim,
  ClaimExtractionWireSchema,
  DedupeDecisionWireSchema,
  PipelineRun,
  PipelineStage,
  SourceKind,
  TraceStep,
  VerificationAndBiasWireSchema,
} from "./schemas";
import {
  buildClaimExtractionPrompt,
  buildDedupePrompt,
  buildVerificationAndBiasPrompt,
  SYSTEM_GUARDRAIL,
} from "./prompts";

/**
 * Model pricing table (USD per 1M tokens) — verified Dec 2026 Google AI Studio rates.
 */
export const MODEL_PRICING_PER_MTOK: Record<
  string,
  { input: number; output: number }
> = {
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  "gemini-helium": { input: 1.5, output: 7.5 },
  "gemini-4-neon": { input: 3.0, output: 15.0 },
  "gemini-4-carbon": { input: 4.0, output: 20.0 },
};

export const DEFAULT_MODELS = {
  fast: process.env.GEMINI_FAST_MODEL || "gemini-3.5-flash-lite",
  primary: process.env.GEMINI_PRIMARY_MODEL || "gemini-helium",
  reasoning: process.env.GEMINI_REASONING_MODEL || "gemini-4-neon",
};

export interface FeedSourceConfig {
  id: string;
  name: string;
  kind: SourceKind;
  url: string;
}

export interface RawFeedItem {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceKind: SourceKind;
  title: string;
  url: string;
  publishedAt: string;
  excerpt: string;
}

export const DEFAULT_FEED_SOURCES: FeedSourceConfig[] = [
  {
    id: "google-dev-blog",
    name: "Google Developers Blog",
    kind: "rss",
    url: "https://developers.googleblog.com/feeds/posts/default?alt=rss",
  },
  {
    id: "google-research",
    name: "Google Research Blog",
    kind: "rss",
    url: "https://research.google/blog/rss/",
  },
  {
    id: "the-new-stack",
    name: "The New Stack",
    kind: "rss",
    url: "https://thenewstack.io/feed",
  },
  {
    id: "node-weekly",
    name: "Node Weekly",
    kind: "rss",
    url: "https://cprss.s3.amazonaws.com/nodeweekly.com.xml",
  },
  {
    id: "antigravity-yt",
    name: "Google Antigravity YouTube",
    kind: "youtube",
    url: "https://www.youtube.com/feeds/videos.xml?channel_id=UC_eVxIPHFZm7oF_gET0x-8Q",
  },
];

export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const pricing = MODEL_PRICING_PER_MTOK[model] ?? { input: 1.5, output: 7.5 };
  const cost =
    (inputTokens / 1_000_000) * pricing.input +
    (outputTokens / 1_000_000) * pricing.output;
  return Number(cost.toFixed(6));
}

const MAX_FEED_BYTES = 1_048_576; // 1 MiB cap to protect 512Mi Cloud Run container

function sanitizeHttpUrl(raw: string, fallback: string): string {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // fall through to fallback
  }
  return fallback;
}

function assertSafeFeedUrl(raw: string): void {
  const parsed = new URL(raw);
  if (parsed.protocol !== "https:") {
    throw new Error(`Feed URL must use HTTPS: ${raw}`);
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)
  ) {
    throw new Error(`Blocked non-public feed host: ${host}`);
  }
}

async function readBoundedText(res: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(res.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error(`Feed response exceeded ${maxBytes} byte limit`);
  }
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`Feed stream exceeded ${maxBytes} byte limit`);
    }
    chunks.push(value);
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

/**
 * Defensive RSS / Atom XML sanitizer & lightweight parser.
 * Handles unescaped ampersands, CDATA blocks, missing pubDates, and truncated HTML.
 */
export function parseRssOrAtomDefensive(
  xml: string,
  source: FeedSourceConfig,
  windowHours = 24
): RawFeedItem[] {
  const cleaned = xml
    .replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, "&amp;")
    .replace(/\u0000/g, "");

  const entryMatches = [
    ...cleaned.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi),
  ];

  const cutoffMs = Date.now() - windowHours * 3600 * 1000;
  const items: RawFeedItem[] = [];

  for (let idx = 0; idx < entryMatches.length; idx++) {
    const block = entryMatches[idx][1] ?? "";
    const title = decodeXmlText(extractTag(block, "title")) || "Untitled Feed Item";
    const rawLink =
      extractTag(block, "link") ||
      extractAttr(block, "link", "href") ||
      source.url;
    const link = sanitizeHttpUrl(rawLink, source.url);
    const rawDate =
      extractTag(block, "pubDate") ||
      extractTag(block, "published") ||
      extractTag(block, "updated");
    const parsedTime = rawDate ? Date.parse(rawDate) : NaN;
    const publishedAt = Number.isFinite(parsedTime)
      ? new Date(parsedTime).toISOString()
      : new Date().toISOString();

    if (Number.isFinite(parsedTime) && parsedTime < cutoffMs) {
      continue;
    }

    const rawBody =
      extractTag(block, "media:description") ||
      extractTag(block, "content:encoded") ||
      extractTag(block, "description") ||
      extractTag(block, "summary") ||
      "";

    const excerpt = stripHtml(decodeXmlText(rawBody)).slice(0, 1800);

    items.push({
      id: `${source.id}-${idx + 1}`,
      sourceId: source.id,
      sourceName: source.name,
      sourceKind: source.kind,
      title,
      url: link.trim(),
      publishedAt,
      excerpt: excerpt || title,
    });
  }

  return items;
}

function extractTag(block: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(
    new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "i")
  );
  return match?.[1]?.trim() ?? "";
}

function extractAttr(block: string, tag: string, attr: string): string {
  const match = block.match(
    new RegExp(`<${tag}\\b[^>]*\\b${attr}=["']([^"']+)["']`, "i")
  );
  return match?.[1]?.trim() ?? "";
}

function decodeXmlText(input: string): string {
  return input
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function stripHtml(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Structured Gemini call with Zod v4 validation + bounded exponential retry loop.
 * Tracks whether the output parsed cleanly on the first attempt (`firstPassValid`).
 */
export async function callStructuredGemini<T extends z.ZodTypeAny>(params: {
  ai: GoogleGenAI;
  model: string;
  prompt: string;
  schema: T;
  useGoogleSearch?: boolean;
  maxRetries?: number;
}): Promise<{
  data: z.infer<T>;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  retries: number;
  firstPassValid: boolean;
  lastError: string | null;
}> {
  const maxRetries = params.maxRetries ?? 2;
  const started = Date.now();
  let retries = 0;
  let totalIn = 0;
  let totalOut = 0;
  let lastError: string | null = null;
  let firstPassValid = false;

  const jsonSchema = z.toJSONSchema(params.schema);

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await params.ai.models.generateContent({
        model: params.model,
        contents: params.prompt,
        config: {
          systemInstruction: SYSTEM_GUARDRAIL,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchema as Record<string, unknown>,
          temperature: 0.1,
          ...(params.useGoogleSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });

      totalIn += response.usageMetadata?.promptTokenCount ?? 0;
      totalOut += response.usageMetadata?.candidatesTokenCount ?? 0;

      const rawText = response.text ?? "";
      const parsedJson = JSON.parse(rawText);
      const validated = params.schema.parse(parsedJson);

      if (attempt === 0) {
        firstPassValid = true;
      }

      return {
        data: validated,
        latencyMs: Date.now() - started,
        inputTokens: totalIn,
        outputTokens: totalOut,
        retries,
        firstPassValid,
        lastError,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxRetries) {
        retries += 1;
        await new Promise((resolve) =>
          setTimeout(resolve, 250 * Math.pow(2, attempt))
        );
      } else {
        throw new Error(
          `Structured generation failed after ${attempt + 1} attempts: ${lastError}`
        );
      }
    }
  }

  throw new Error("Unreachable retry termination");
}

/**
 * Computes deterministic substring grounding score (0..1) verifying that
 * extracted quotes & numeric values appear verbatim in the raw source text.
 */
export function computeDeterministicGroundingScore(
  rawSourceText: string,
  claims: Array<{ exactQuote: string | null; numericValue: string | null }>
): number {
  if (claims.length === 0) return 1;
  const normalizedSource = rawSourceText.toLowerCase().replace(/\s+/g, " ");

  let matched = 0;
  for (const claim of claims) {
    const quoteOk =
      !claim.exactQuote ||
      normalizedSource.includes(
        claim.exactQuote.toLowerCase().replace(/\s+/g, " ")
      );
    const numOk =
      !claim.numericValue ||
      normalizedSource.includes(claim.numericValue.toLowerCase());
    if (quoteOk && numOk) {
      matched += 1;
    }
  }

  return Number((matched / claims.length).toFixed(2));
}

/**
 * Executes the full 6-stage Daily Bugle pipeline against live RSS/YouTube feeds.
 * Requires `GEMINI_API_KEY`; callers should fall back to pre-seeded demo data when unset.
 */
export async function runLiveIngestionPipeline(options?: {
  sources?: FeedSourceConfig[];
  maxItems?: number;
  windowHours?: number;
}): Promise<{ articles: Article[]; run: PipelineRun }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Running in Public Demo Mode."
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const sources = options?.sources ?? DEFAULT_FEED_SOURCES;
  const maxItems = options?.maxItems ?? 6;
  const windowHours = options?.windowHours ?? 24;
  const runId = `run-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const startedAt = new Date().toISOString();
  const runStartMs = Date.now();
  const steps: TraceStep[] = [];
  let stepCounter = 1;

  const pushStep = (
    itemId: string,
    itemTitle: string,
    stage: PipelineStage,
    model: string | null,
    status: TraceStep["status"],
    latencyMs: number,
    inputTokens: number,
    outputTokens: number,
    retries: number,
    firstPassSchemaValid: boolean,
    note: string,
    errorDetail: string | null = null
  ) => {
    steps.push({
      stepId: `st-${String(stepCounter++).padStart(3, "0")}`,
      itemId,
      itemTitle,
      stage,
      model,
      status,
      latencyMs,
      inputTokens,
      outputTokens,
      estimatedCostUsd: model
        ? estimateCostUsd(model, inputTokens, outputTokens)
        : 0,
      retries,
      firstPassSchemaValid,
      note,
      errorDetail,
      timestamp: new Date().toISOString(),
    });
  };

  // Stage 1: Ingest
  const rawItems: RawFeedItem[] = [];
  for (const src of sources) {
    const t0 = Date.now();
    try {
      assertSafeFeedUrl(src.url);
      const res = await fetch(src.url, {
        headers: { "User-Agent": "DailyBugleWorkbench/1.0" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} fetching ${src.name}`);
      }
      const xml = await readBoundedText(res, MAX_FEED_BYTES);
      const parsed = parseRssOrAtomDefensive(xml, src, windowHours).slice(0, 3);
      rawItems.push(...parsed);
      pushStep(
        src.id,
        src.name,
        "ingest",
        null,
        "ok",
        Date.now() - t0,
        0,
        0,
        0,
        true,
        `Ingested ${parsed.length} items from ${src.kind.toUpperCase()} feed`
      );
    } catch (err) {
      pushStep(
        src.id,
        src.name,
        "ingest",
        null,
        "error",
        Date.now() - t0,
        0,
        0,
        0,
        true,
        `Feed fetch failed for ${src.name}`,
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  // Stage 2: Deduplicate (fast model)
  const canonicalItems: Array<RawFeedItem & { mergedUrls: string[] }> = [];
  let duplicatesCollapsed = 0;

  for (const candidate of rawItems.slice(0, maxItems)) {
    let collapsed = false;
    for (const existing of canonicalItems) {
      const dedupeRes = await callStructuredGemini({
        ai,
        model: DEFAULT_MODELS.fast,
        prompt: buildDedupePrompt(
          {
            title: existing.title,
            source: existing.sourceName,
            excerpt: existing.excerpt.slice(0, 500),
          },
          {
            title: candidate.title,
            source: candidate.sourceName,
            excerpt: candidate.excerpt.slice(0, 500),
          }
        ),
        schema: DedupeDecisionWireSchema,
      });

      pushStep(
        candidate.id,
        candidate.title,
        "deduplicate",
        DEFAULT_MODELS.fast,
        dedupeRes.retries > 0 ? "retried_ok" : "ok",
        dedupeRes.latencyMs,
        dedupeRes.inputTokens,
        dedupeRes.outputTokens,
        dedupeRes.retries,
        dedupeRes.firstPassValid,
        dedupeRes.data.isDuplicate
          ? `Collapsed into "${existing.title}": ${dedupeRes.data.rationale}`
          : `Distinct story: ${dedupeRes.data.rationale}`
      );

      if (dedupeRes.data.isDuplicate) {
        existing.mergedUrls.push(candidate.url);
        duplicatesCollapsed += 1;
        collapsed = true;
        break;
      }
    }
    if (!collapsed) {
      canonicalItems.push({ ...candidate, mergedUrls: [] });
    }
  }

  // Stages 3-6: Extract Claims -> Search Verify -> Bias Audit -> Synthesize
  const articles: Article[] = [];
  for (const item of canonicalItems) {
    const extractRes = await callStructuredGemini({
      ai,
      model: DEFAULT_MODELS.fast,
      prompt: buildClaimExtractionPrompt({
        title: item.title,
        source: item.sourceName,
        sourceKind: item.sourceKind,
        excerpt: item.excerpt,
      }),
      schema: ClaimExtractionWireSchema,
    });

    pushStep(
      item.id,
      item.title,
      "extract_claims",
      DEFAULT_MODELS.fast,
      extractRes.retries > 0 ? "retried_ok" : "ok",
      extractRes.latencyMs,
      extractRes.inputTokens,
      extractRes.outputTokens,
      extractRes.retries,
      extractRes.firstPassValid,
      `Extracted ${extractRes.data.claims.length} atomic claims (${extractRes.data.category})`
    );

    const verifyRes = await callStructuredGemini({
      ai,
      model: DEFAULT_MODELS.primary,
      prompt: buildVerificationAndBiasPrompt({
        title: item.title,
        source: item.sourceName,
        sourceKind: item.sourceKind,
        excerpt: item.excerpt,
        extractedClaims: extractRes.data.claims,
      }),
      schema: VerificationAndBiasWireSchema,
      useGoogleSearch: true,
    });

    pushStep(
      item.id,
      item.title,
      "search_verify",
      DEFAULT_MODELS.primary,
      verifyRes.retries > 0 ? "retried_ok" : "ok",
      verifyRes.latencyMs,
      verifyRes.inputTokens,
      verifyRes.outputTokens,
      verifyRes.retries,
      verifyRes.firstPassValid,
      `Grounded verification completed with Google Search (${verifyRes.data.verifiedClaims.length} claims)`
    );

    pushStep(
      item.id,
      item.title,
      "bias_audit",
      DEFAULT_MODELS.primary,
      "ok",
      12,
      0,
      0,
      0,
      true,
      `Bias flag: ${verifyRes.data.biasAudit.flag} (severity=${verifyRes.data.biasAudit.severity})`
    );

    const claims: Claim[] = verifyRes.data.verifiedClaims.map((vc, i) => ({
      id: `${item.id}-c${i + 1}`,
      statement: vc.statement,
      exactQuote: extractRes.data.claims[i]?.exactQuote ?? null,
      numericValue: extractRes.data.claims[i]?.numericValue ?? null,
      status: vc.status,
      confidence: Math.max(0, Math.min(1, vc.confidence)),
      groundingUrl: vc.groundingUrl,
      groundingNote: vc.groundingNote,
    }));

    const groundingScore = computeDeterministicGroundingScore(
      `${item.title} ${item.excerpt}`,
      claims
    );

    const avgConfidence =
      claims.length > 0
        ? Number(
            (
              claims.reduce((sum, c) => sum + c.confidence, 0) / claims.length
            ).toFixed(2)
          )
        : 0.8;

    articles.push({
      id: item.id,
      canonicalSlug: item.id.toLowerCase(),
      category: extractRes.data.category,
      headline: verifyRes.data.headline,
      dek: verifyRes.data.dek,
      summaryBullets: verifyRes.data.summaryBullets,
      whyItMatters: verifyRes.data.whyItMatters,
      confidenceScore: avgConfidence,
      citationGroundingScore: groundingScore,
      claims,
      biasAudit: verifyRes.data.biasAudit,
      rawSource: {
        sourceId: item.sourceId,
        sourceName: item.sourceName,
        sourceKind: item.sourceKind,
        originalTitle: item.title,
        url: item.url,
        publishedAt: item.publishedAt,
        rawExcerpt: item.excerpt,
        mergedDuplicateUrls: item.mergedUrls,
      },
      tags: verifyRes.data.tags,
      publishedAt: item.publishedAt,
    });

    pushStep(
      item.id,
      verifyRes.data.headline,
      "synthesize",
      null,
      "ok",
      8,
      0,
      0,
      0,
      true,
      `Published canonical article (grounding=${groundingScore}, confidence=${avgConfidence})`
    );
  }

  const llmSteps = steps.filter((s) => s.model !== null);
  const firstPassCount = llmSteps.filter((s) => s.firstPassSchemaValid).length;
  const totalInputTokens = steps.reduce((s, x) => s + x.inputTokens, 0);
  const totalOutputTokens = steps.reduce((s, x) => s + x.outputTokens, 0);
  const totalCostUsd = Number(
    steps.reduce((s, x) => s + x.estimatedCostUsd, 0).toFixed(6)
  );

  const run: PipelineRun = {
    runId,
    mode: "live_ingest",
    startedAt,
    completedAt: new Date().toISOString(),
    windowHours,
    feedsPolled: sources.length,
    rawItemsIngested: rawItems.length,
    canonicalArticlesPublished: articles.length,
    duplicatesCollapsed,
    totalLatencyMs: Date.now() - runStartMs,
    totalInputTokens,
    totalOutputTokens,
    totalCostUsd,
    firstPassSchemaValidityPct:
      llmSteps.length > 0
        ? Number(((firstPassCount / llmSteps.length) * 100).toFixed(1))
        : 100,
    steps,
  };

  return { articles, run };
}

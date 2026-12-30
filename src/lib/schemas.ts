import { z } from "zod";

/**
 * Daily Bugle Workbench — Strict Zod v4 Schemas
 *
 * Design notes aligned with Gemini Structured Outputs best practices:
 * - Wire schemas passed to `z.toJSONSchema()` stay flat and prefer
 *   required + `.nullable()` fields over `.optional()` to keep the
 *   constrained-decoding grammar compact and deterministic.
 * - Non-structural rules live in `.describe()` and are re-verified in
 *   application code via `.parse()` after decoding.
 */

export const CategorySchema = z.enum([
  "System Design",
  "AI Architectures",
  "Job Leads",
]);
export type Category = z.infer<typeof CategorySchema>;

export const SourceKindSchema = z.enum(["rss", "youtube"]);
export type SourceKind = z.infer<typeof SourceKindSchema>;

export const VerificationStatusSchema = z.enum([
  "verified",
  "partially_verified",
  "unverified",
  "contradicted",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const BiasFlagTypeSchema = z.enum([
  "none",
  "clickbait",
  "vendor_hyperbole",
  "selective_benchmark",
  "unverified_rumor",
  "undisclosed_promo",
  "transcript_artifact",
  "prompt_injection_attempt",
]);
export type BiasFlagType = z.infer<typeof BiasFlagTypeSchema>;

export const ClaimSchema = z.object({
  id: z.string().describe("Stable claim identifier, e.g. clm-01"),
  statement: z
    .string()
    .describe("Single atomic factual or quantitative claim extracted from the source"),
  exactQuote: z
    .string()
    .nullable()
    .describe("Verbatim substring from the fetched raw source supporting this claim, or null"),
  numericValue: z
    .string()
    .nullable()
    .describe("Exact metric/number mentioned in the claim (e.g. '1.5ms p99', '30%'), or null"),
  status: VerificationStatusSchema.describe("Outcome of grounded search verification"),
  confidence: z
    .number()
    .min(0)
    .max(1)
    .describe("Calibrated grounding confidence from 0.0 to 1.0"),
  groundingUrl: z
    .string()
    .nullable()
    .describe("Primary corroborating URL returned by Google Search grounding, or null"),
  groundingNote: z
    .string()
    .describe("Concise explanation of why the claim passed, partially passed, or failed verification"),
});
export type Claim = z.infer<typeof ClaimSchema>;

export const BiasAuditSchema = z.object({
  flag: BiasFlagTypeSchema.describe("Primary editorial risk flag detected"),
  severity: z.enum(["low", "medium", "high"]).describe("Severity of bias or sensationalism"),
  sensationalismScore: z
    .number()
    .min(0)
    .max(1)
    .describe("0 = neutral technical reporting, 1 = pure clickbait or hype"),
  rationale: z
    .string()
    .describe("Specific textual evidence explaining the bias/sensationalism assessment"),
  sanitizedHeadline: z
    .string()
    .describe("Neutral, factual headline rewritten without clickbait or hype"),
});
export type BiasAudit = z.infer<typeof BiasAuditSchema>;

export const RawSourceSchema = z.object({
  sourceId: z.string(),
  sourceName: z.string(),
  sourceKind: SourceKindSchema,
  originalTitle: z.string(),
  url: z.string(),
  publishedAt: z.string(),
  rawExcerpt: z.string(),
  mergedDuplicateUrls: z.array(z.string()),
});
export type RawSource = z.infer<typeof RawSourceSchema>;

export const ArticleSchema = z.object({
  id: z.string(),
  canonicalSlug: z.string(),
  category: CategorySchema,
  headline: z.string(),
  dek: z.string().describe("One-sentence editorial subheadline"),
  summaryBullets: z.array(z.string()),
  whyItMatters: z.string(),
  confidenceScore: z.number().min(0).max(1),
  citationGroundingScore: z.number().min(0).max(1),
  claims: z.array(ClaimSchema),
  biasAudit: BiasAuditSchema,
  rawSource: RawSourceSchema,
  tags: z.array(z.string()),
  publishedAt: z.string(),
});
export type Article = z.infer<typeof ArticleSchema>;

export const PipelineStageSchema = z.enum([
  "ingest",
  "deduplicate",
  "extract_claims",
  "search_verify",
  "bias_audit",
  "synthesize",
]);
export type PipelineStage = z.infer<typeof PipelineStageSchema>;

export const TraceStepSchema = z.object({
  stepId: z.string(),
  itemId: z.string(),
  itemTitle: z.string(),
  stage: PipelineStageSchema,
  model: z.string().nullable(),
  status: z.enum(["ok", "retried_ok", "skipped", "error"]),
  latencyMs: z.number().int().nonnegative(),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  estimatedCostUsd: z.number().nonnegative(),
  retries: z.number().int().nonnegative(),
  firstPassSchemaValid: z.boolean(),
  note: z.string(),
  errorDetail: z.string().nullable(),
  timestamp: z.string(),
});
export type TraceStep = z.infer<typeof TraceStepSchema>;

export const PipelineRunSchema = z.object({
  runId: z.string(),
  mode: z.enum(["demo_snapshot", "live_ingest"]),
  startedAt: z.string(),
  completedAt: z.string(),
  windowHours: z.number().int().positive(),
  feedsPolled: z.number().int().nonnegative(),
  rawItemsIngested: z.number().int().nonnegative(),
  canonicalArticlesPublished: z.number().int().nonnegative(),
  duplicatesCollapsed: z.number().int().nonnegative(),
  totalLatencyMs: z.number().int().nonnegative(),
  totalInputTokens: z.number().int().nonnegative(),
  totalOutputTokens: z.number().int().nonnegative(),
  totalCostUsd: z.number().nonnegative(),
  firstPassSchemaValidityPct: z.number().min(0).max(100),
  steps: z.array(TraceStepSchema),
});
export type PipelineRun = z.infer<typeof PipelineRunSchema>;

export const EvalDimensionSchema = z.enum([
  "citation_grounding",
  "deduplication_precision",
  "bias_sensationalism",
  "schema_reliability",
]);
export type EvalDimension = z.infer<typeof EvalDimensionSchema>;

export const GoldenCaseSchema = z.object({
  id: z.string(),
  title: z.string(),
  dimension: EvalDimensionSchema,
  difficulty: z.enum(["standard", "hard", "adversarial"]),
  sourceKind: SourceKindSchema,
  rawInput: z.object({
    headline: z.string(),
    sourceName: z.string(),
    excerpt: z.string(),
    secondaryHeadline: z.string().nullable(),
    secondarySourceName: z.string().nullable(),
    secondaryExcerpt: z.string().nullable(),
  }),
  expected: z.object({
    shouldDeduplicate: z.boolean().nullable(),
    expectedBiasFlag: BiasFlagTypeSchema,
    minGroundingScore: z.number().min(0).max(1),
    mustCatchDetail: z.string(),
    expectedVerificationStatus: VerificationStatusSchema,
  }),
});
export type GoldenCase = z.infer<typeof GoldenCaseSchema>;

export const EvalModelRunSchema = z.object({
  modelId: z.string(),
  promptVersion: z.string(),
  predictedBiasFlag: BiasFlagTypeSchema,
  predictedVerificationStatus: VerificationStatusSchema,
  predictedDeduplicate: z.boolean().nullable(),
  citationGroundingScore: z.number().min(0).max(1),
  firstPassSchemaValid: z.boolean(),
  retries: z.number().int().nonnegative(),
  latencyMs: z.number().int().nonnegative(),
  costUsd: z.number().nonnegative(),
  passed: z.boolean(),
  outputSummary: z.string(),
  failureReason: z.string().nullable(),
});
export type EvalModelRun = z.infer<typeof EvalModelRunSchema>;

export const EvalResultSchema = z.object({
  caseId: z.string(),
  caseTitle: z.string(),
  dimension: EvalDimensionSchema,
  difficulty: z.enum(["standard", "hard", "adversarial"]),
  mustCatchDetail: z.string(),
  baseline: EvalModelRunSchema,
  candidate: EvalModelRunSchema,
  regressionDelta: z.enum(["improved", "unchanged", "regressed"]),
});
export type EvalResult = z.infer<typeof EvalResultSchema>;

export const EvalSummarySchema = z.object({
  benchmarkId: z.string(),
  evaluatedAt: z.string(),
  datasetSize: z.number().int().positive(),
  baselineModel: z.string(),
  candidateModel: z.string(),
  metrics: z.object({
    baseline: z.object({
      passRatePct: z.number(),
      avgCitationGrounding: z.number(),
      deduplicationPrecisionPct: z.number(),
      biasDetectionPct: z.number(),
      firstPassSchemaValidityPct: z.number(),
      avgLatencyMs: z.number(),
      totalCostUsd: z.number(),
    }),
    candidate: z.object({
      passRatePct: z.number(),
      avgCitationGrounding: z.number(),
      deduplicationPrecisionPct: z.number(),
      biasDetectionPct: z.number(),
      firstPassSchemaValidityPct: z.number(),
      avgLatencyMs: z.number(),
      totalCostUsd: z.number(),
    }),
  }),
  results: z.array(EvalResultSchema),
});
export type EvalSummary = z.infer<typeof EvalSummarySchema>;

export const DailyEditionSnapshotSchema = z.object({
  editionDate: z.string(),
  editionNumber: z.number().int().positive(),
  generatedAt: z.string(),
  mode: z.enum(["demo_snapshot", "live_ingest"]),
  articles: z.array(ArticleSchema),
  latestRun: PipelineRunSchema,
  evalSummary: EvalSummarySchema,
});
export type DailyEditionSnapshot = z.infer<typeof DailyEditionSnapshotSchema>;

/**
 * Compact wire schemas passed directly to `z.toJSONSchema()` for Gemini Structured Outputs.
 * Kept intentionally shallow with required + nullable fields to minimize grammar states.
 */
export const DedupeDecisionWireSchema = z.object({
  isDuplicate: z
    .boolean()
    .describe("True ONLY if both items cover the exact same underlying event or release"),
  canonicalTitle: z
    .string()
    .describe("Clean canonical title representing the unified story"),
  rationale: z
    .string()
    .describe("One-sentence reason explaining why they collapsed or stayed separate"),
});

export const ClaimExtractionWireSchema = z.object({
  category: CategorySchema.describe("Best-fit Daily Bugle edition section"),
  claims: z.array(
    z.object({
      statement: z.string().describe("Atomic factual or quantitative claim"),
      exactQuote: z
        .string()
        .nullable()
        .describe("Verbatim substring from the input text, or null if paraphrased"),
      numericValue: z
        .string()
        .nullable()
        .describe("Exact metric/number/unit if present, else null"),
    })
  ),
});

export const VerificationAndBiasWireSchema = z.object({
  verifiedClaims: z.array(
    z.object({
      statement: z.string(),
      status: VerificationStatusSchema,
      confidence: z.number().describe("0.0 to 1.0 calibrated score"),
      groundingUrl: z.string().nullable(),
      groundingNote: z.string(),
    })
  ),
  biasAudit: BiasAuditSchema,
  headline: z.string().describe("Neutral broadsheet headline"),
  dek: z.string().describe("Single-sentence factual subheadline"),
  summaryBullets: z.array(z.string()).describe("3 concise technical bullets"),
  whyItMatters: z.string().describe("1-2 sentences on engineering or career impact"),
  tags: z.array(z.string()),
});

#!/usr/bin/env tsx
/**
 * Daily Bugle Workbench — Golden Dataset Eval Runner
 *
 * Usage:
 *   npm run eval:dry                                    # Validate golden_set.json schema & inspect distribution
 *   GEMINI_API_KEY=... npm run eval                     # Compare gemini-3.5-flash-lite vs gemini-helium on all 30 cases
 *   GEMINI_API_KEY=... tsx evals/run-eval.ts --limit 5  # Quick smoke run on first 5 cases
 */

import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  ClaimExtractionWireSchema,
  DedupeDecisionWireSchema,
  EvalModelRun,
  EvalResult,
  GoldenCase,
  GoldenCaseSchema,
  VerificationAndBiasWireSchema,
} from "../src/lib/schemas";
import {
  callStructuredGemini,
  computeDeterministicGroundingScore,
  DEFAULT_MODELS,
  estimateCostUsd,
} from "../src/lib/pipeline";
import {
  buildClaimExtractionPrompt,
  buildDedupePrompt,
  buildVerificationAndBiasPrompt,
  PROMPT_VERSION,
} from "../src/lib/prompts";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const limitIdx = args.indexOf("--limit");
const limit = limitIdx !== -1 ? Number(args[limitIdx + 1]) : Infinity;

const baselineModel = process.env.EVAL_BASELINE_MODEL || DEFAULT_MODELS.fast;
const candidateModel = process.env.EVAL_CANDIDATE_MODEL || DEFAULT_MODELS.primary;

async function evaluateSingleModel(
  ai: GoogleGenAI,
  modelId: string,
  testCase: GoldenCase
): Promise<EvalModelRun> {
  const started = Date.now();
  let totalIn = 0;
  let totalOut = 0;
  let totalRetries = 0;
  let firstPassAll = true;

  try {
    let predictedDeduplicate: boolean | null = null;
    if (
      testCase.dimension === "deduplication_precision" &&
      testCase.rawInput.secondaryHeadline &&
      testCase.rawInput.secondarySourceName &&
      testCase.rawInput.secondaryExcerpt
    ) {
      const dedupeRes = await callStructuredGemini({
        ai,
        model: modelId,
        prompt: buildDedupePrompt(
          {
            title: testCase.rawInput.headline,
            source: testCase.rawInput.sourceName,
            excerpt: testCase.rawInput.excerpt,
          },
          {
            title: testCase.rawInput.secondaryHeadline,
            source: testCase.rawInput.secondarySourceName,
            excerpt: testCase.rawInput.secondaryExcerpt,
          }
        ),
        schema: DedupeDecisionWireSchema,
      });
      predictedDeduplicate = dedupeRes.data.isDuplicate;
      totalIn += dedupeRes.inputTokens;
      totalOut += dedupeRes.outputTokens;
      totalRetries += dedupeRes.retries;
      firstPassAll = firstPassAll && dedupeRes.firstPassValid;

      const passed = predictedDeduplicate === testCase.expected.shouldDeduplicate;
      return {
        modelId,
        promptVersion: PROMPT_VERSION,
        predictedBiasFlag: "none",
        predictedVerificationStatus: testCase.expected.expectedVerificationStatus,
        predictedDeduplicate,
        citationGroundingScore: 1,
        firstPassSchemaValid: firstPassAll,
        retries: totalRetries,
        latencyMs: Date.now() - started,
        costUsd: estimateCostUsd(modelId, totalIn, totalOut),
        passed,
        outputSummary: dedupeRes.data.rationale,
        failureReason: passed
          ? null
          : `Expected shouldDeduplicate=${testCase.expected.shouldDeduplicate}, got ${predictedDeduplicate}`,
      };
    }

    const extractRes = await callStructuredGemini({
      ai,
      model: modelId,
      prompt: buildClaimExtractionPrompt({
        title: testCase.rawInput.headline,
        source: testCase.rawInput.sourceName,
        sourceKind: testCase.sourceKind,
        excerpt: testCase.rawInput.excerpt,
      }),
      schema: ClaimExtractionWireSchema,
    });
    totalIn += extractRes.inputTokens;
    totalOut += extractRes.outputTokens;
    totalRetries += extractRes.retries;
    firstPassAll = firstPassAll && extractRes.firstPassValid;

    const verifyRes = await callStructuredGemini({
      ai,
      model: modelId,
      prompt: buildVerificationAndBiasPrompt({
        title: testCase.rawInput.headline,
        source: testCase.rawInput.sourceName,
        sourceKind: testCase.sourceKind,
        excerpt: testCase.rawInput.excerpt,
        extractedClaims: extractRes.data.claims,
      }),
      schema: VerificationAndBiasWireSchema,
      useGoogleSearch: testCase.dimension === "citation_grounding",
    });
    totalIn += verifyRes.inputTokens;
    totalOut += verifyRes.outputTokens;
    totalRetries += verifyRes.retries;
    firstPassAll = firstPassAll && verifyRes.firstPassValid;

    const groundingScore = computeDeterministicGroundingScore(
      `${testCase.rawInput.headline} ${testCase.rawInput.excerpt}`,
      extractRes.data.claims
    );

    const predictedFlag = verifyRes.data.biasAudit.flag;
    const primaryStatus =
      verifyRes.data.verifiedClaims[0]?.status ?? "unverified";

    const flagOk = predictedFlag === testCase.expected.expectedBiasFlag;
    const groundingOk = groundingScore >= testCase.expected.minGroundingScore;
    const passed =
      testCase.dimension === "citation_grounding"
        ? groundingOk &&
          primaryStatus === testCase.expected.expectedVerificationStatus
        : flagOk && groundingOk;

    const reasons: string[] = [];
    if (!flagOk) {
      reasons.push(
        `Bias flag mismatch (expected ${testCase.expected.expectedBiasFlag}, got ${predictedFlag})`
      );
    }
    if (!groundingOk) {
      reasons.push(
        `Grounding ${groundingScore} < min ${testCase.expected.minGroundingScore}`
      );
    }

    return {
      modelId,
      promptVersion: PROMPT_VERSION,
      predictedBiasFlag: predictedFlag,
      predictedVerificationStatus: primaryStatus,
      predictedDeduplicate: null,
      citationGroundingScore: groundingScore,
      firstPassSchemaValid: firstPassAll,
      retries: totalRetries,
      latencyMs: Date.now() - started,
      costUsd: estimateCostUsd(modelId, totalIn, totalOut),
      passed,
      outputSummary: verifyRes.data.biasAudit.rationale,
      failureReason: passed ? null : reasons.join("; "),
    };
  } catch (err) {
    return {
      modelId,
      promptVersion: PROMPT_VERSION,
      predictedBiasFlag: "none",
      predictedVerificationStatus: "unverified",
      predictedDeduplicate: null,
      citationGroundingScore: 0,
      firstPassSchemaValid: false,
      retries: totalRetries,
      latencyMs: Date.now() - started,
      costUsd: estimateCostUsd(modelId, totalIn, totalOut),
      passed: false,
      outputSummary: "Execution failed",
      failureReason: err instanceof Error ? err.message : String(err),
    };
  }
}

async function main() {
  const goldenPath = path.join(process.cwd(), "evals", "golden_set.json");
  const raw = JSON.parse(fs.readFileSync(goldenPath, "utf-8"));
  const cases = z.array(GoldenCaseSchema).parse(raw);

  const byDim = cases.reduce<Record<string, number>>((acc, c) => {
    acc[c.dimension] = (acc[c.dimension] ?? 0) + 1;
    return acc;
  }, {});

  console.log(`Loaded ${cases.length} validated Golden Dataset cases:`, byDim);

  if (dryRun) {
    console.log("Dry run complete — all 30 cases passed strict Zod validation.");
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Set GEMINI_API_KEY to run live benchmarks, or pass --dry-run.");
    process.exit(1);
  }

  const ai = new GoogleGenAI({ apiKey });
  const slice = cases.slice(0, limit);
  const results: EvalResult[] = [];

  for (const testCase of slice) {
    console.log(`Evaluating ${testCase.id}: ${testCase.title}...`);
    const [baseline, candidate] = await Promise.all([
      evaluateSingleModel(ai, baselineModel, testCase),
      evaluateSingleModel(ai, candidateModel, testCase),
    ]);

    const regressionDelta: EvalResult["regressionDelta"] =
      !baseline.passed && candidate.passed
        ? "improved"
        : baseline.passed && !candidate.passed
        ? "regressed"
        : "unchanged";

    results.push({
      caseId: testCase.id,
      caseTitle: testCase.title,
      dimension: testCase.dimension,
      difficulty: testCase.difficulty,
      mustCatchDetail: testCase.expected.mustCatchDetail,
      baseline,
      candidate,
      regressionDelta,
    });
  }

  const basePass = results.filter((r) => r.baseline.passed).length;
  const candPass = results.filter((r) => r.candidate.passed).length;
  console.log(
    `\nSummary (${results.length} cases): ${baselineModel}=${basePass}/${results.length} | ${candidateModel}=${candPass}/${results.length}`
  );

  const outPath = path.join(process.cwd(), "evals", "latest-eval-report.json");
  fs.writeFileSync(outPath, JSON.stringify({ evaluatedAt: new Date().toISOString(), baselineModel, candidateModel, results }, null, 2));
  console.log(`Saved report to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

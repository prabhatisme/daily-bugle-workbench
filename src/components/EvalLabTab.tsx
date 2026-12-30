"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import type { EvalDimension, EvalSummary, GoldenCase } from "@/lib/schemas";

interface Props {
  summary: EvalSummary;
  goldenCases: GoldenCase[];
}

const DIMENSIONS: Array<{ id: "all" | EvalDimension; label: string }> = [
  { id: "all", label: "All 30 Cases" },
  { id: "citation_grounding", label: "Citation Grounding" },
  { id: "deduplication_precision", label: "Deduplication" },
  { id: "bias_sensationalism", label: "Bias / Sensationalism" },
  { id: "schema_reliability", label: "Schema & ASR Edge Cases" },
];

export function EvalLabTab({ summary, goldenCases }: Props) {
  const [dimFilter, setDimFilter] = useState<"all" | EvalDimension>("all");
  const [onlyDiffs, setOnlyDiffs] = useState(false);
  const [selectedCaseId, setSelectedCaseId] = useState<string>("GD-01");

  const filteredResults = summary.results.filter((r) => {
    if (dimFilter !== "all" && r.dimension !== dimFilter) return false;
    if (onlyDiffs && r.regressionDelta === "unchanged") return false;
    return true;
  });

  const selectedResult =
    summary.results.find((r) => r.caseId === selectedCaseId) ??
    summary.results[0];
  const selectedGolden = goldenCases.find(
    (c) => c.id === selectedResult?.caseId
  );

  const b = summary.metrics.baseline;
  const c = summary.metrics.candidate;

  const metricCards = [
    {
      label: "Overall Pass Rate",
      base: `${b.passRatePct}%`,
      cand: `${c.passRatePct}%`,
      delta: `+${(c.passRatePct - b.passRatePct).toFixed(1)}%`,
    },
    {
      label: "Citation Grounding",
      base: b.avgCitationGrounding.toFixed(2),
      cand: c.avgCitationGrounding.toFixed(2),
      delta: `+${(c.avgCitationGrounding - b.avgCitationGrounding).toFixed(2)}`,
    },
    {
      label: "Deduplication Precision",
      base: `${b.deduplicationPrecisionPct}%`,
      cand: `${c.deduplicationPrecisionPct}%`,
      delta: `+${(c.deduplicationPrecisionPct - b.deduplicationPrecisionPct).toFixed(1)}%`,
    },
    {
      label: "1st-Pass Schema Validity",
      base: `${b.firstPassSchemaValidityPct}%`,
      cand: `${c.firstPassSchemaValidityPct}%`,
      delta: `+${(c.firstPassSchemaValidityPct - b.firstPassSchemaValidityPct).toFixed(1)}%`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Model Matchup Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            Golden Dataset Benchmark · {summary.datasetSize} Labeled Cases
          </span>
          <h2 className="mt-1 font-serif text-xl font-semibold">
            <span className="font-mono text-base text-stone-600 dark:text-zinc-400">
              {summary.baselineModel}
            </span>{" "}
            <span className="text-stone-400">vs.</span>{" "}
            <span className="font-mono text-base text-stone-950 dark:text-zinc-50">
              {summary.candidateModel}
            </span>
          </h2>
        </div>
        <div className="flex flex-wrap gap-3 font-mono text-xs text-stone-600 dark:text-zinc-400">
          <span>
            Latency: {b.avgLatencyMs}ms → {c.avgLatencyMs}ms
          </span>
          <span>•</span>
          <span>
            30-case cost: ${b.totalCostUsd.toFixed(4)} → $
            {c.totalCostUsd.toFixed(4)}
          </span>
        </div>
      </div>

      {/* 4 Operational Metric Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metricCards.map((m) => (
          <div
            key={m.label}
            className="rounded-xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70"
          >
            <div className="text-xs text-stone-500 dark:text-zinc-400">
              {m.label}
            </div>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="font-mono text-2xl font-semibold">{m.cand}</span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                {m.delta}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-stone-500 dark:text-zinc-400">
              Baseline: {m.base}
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {DIMENSIONS.map((d) => {
            const active = dimFilter === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setDimFilter(d.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-stone-900 text-stone-50 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                }`}
              >
                {d.label}
              </button>
            );
          })}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={onlyDiffs}
            onChange={(e) => setOnlyDiffs(e.target.checked)}
            className="rounded border-stone-300"
          />
          Show regression diffs only
        </label>
      </div>

      {/* Split Layout: Table + Side-by-Side Diff Inspector */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Case List */}
        <div className="lg:col-span-7 overflow-hidden rounded-xl border border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="max-h-[560px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-stone-200 bg-stone-50 font-mono text-[11px] uppercase text-stone-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                <tr>
                  <th className="px-3.5 py-2.5">Case</th>
                  <th className="px-3 py-2.5 text-center">Flash-Lite</th>
                  <th className="px-3 py-2.5 text-center">Helium</th>
                  <th className="px-3.5 py-2.5 text-right">Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-zinc-800/80">
                {filteredResults.map((row) => {
                  const isSelected = row.caseId === selectedResult?.caseId;
                  return (
                    <tr
                      key={row.caseId}
                      onClick={() => setSelectedCaseId(row.caseId)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-stone-100 dark:bg-zinc-800"
                          : "hover:bg-stone-50 dark:hover:bg-zinc-800/40"
                      }`}
                    >
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-semibold text-stone-900 dark:text-zinc-100">
                            {row.caseId}
                          </span>
                          <span className="rounded border border-stone-200 px-1.5 py-0.2 font-mono text-[10px] text-stone-500 dark:border-zinc-700 dark:text-zinc-400">
                            {row.difficulty}
                          </span>
                        </div>
                        <div className="mt-0.5 text-stone-700 dark:text-zinc-300 line-clamp-1">
                          {row.caseTitle}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {row.baseline.passed ? (
                          <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="mx-auto h-4 w-4 text-rose-600 dark:text-rose-400" />
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {row.candidate.passed ? (
                          <CheckCircle2 className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="mx-auto h-4 w-4 text-rose-600 dark:text-rose-400" />
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono">
                        {row.regressionDelta === "improved" && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                            <ArrowUpRight className="h-3 w-3" /> improved
                          </span>
                        )}
                        {row.regressionDelta === "regressed" && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] text-rose-800 dark:text-rose-300">
                            <ArrowDownRight className="h-3 w-3" /> regressed
                          </span>
                        )}
                        {row.regressionDelta === "unchanged" && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-stone-400">
                            <Minus className="h-3 w-3" /> same
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Side-by-Side Diff Inspector */}
        {selectedResult && (
          <div className="lg:col-span-5 rounded-xl border border-stone-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div>
              <div className="flex items-center justify-between font-mono text-xs text-stone-500 dark:text-zinc-400">
                <span>
                  {selectedResult.caseId} ·{" "}
                  {selectedResult.dimension.replaceAll("_", " ")}
                </span>
                <span className="uppercase">{selectedResult.difficulty}</span>
              </div>
              <h3 className="mt-1 font-serif text-lg font-semibold text-stone-950 dark:text-zinc-50">
                {selectedResult.caseTitle}
              </h3>
              <p className="mt-1.5 rounded-lg border border-stone-200 bg-stone-50 p-2.5 text-xs text-stone-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                <strong className="font-semibold">Must-catch rubric:</strong>{" "}
                {selectedResult.mustCatchDetail}
              </p>
            </div>

            {selectedGolden && (
              <div>
                <div className="font-mono text-[11px] uppercase text-stone-500 dark:text-zinc-400">
                  Raw Input Excerpt
                </div>
                <pre className="mt-1 max-h-28 overflow-y-auto whitespace-pre-wrap rounded border border-stone-200 bg-stone-50 p-2.5 font-mono text-[11px] text-stone-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                  {selectedGolden.rawInput.headline}
                  {"\n"}
                  {selectedGolden.rawInput.excerpt || "(empty RSS body)"}
                </pre>
              </div>
            )}

            {/* Side-by-Side Model Output Cards */}
            <div className="grid grid-cols-1 gap-3">
              {[
                { label: "Baseline", run: selectedResult.baseline },
                { label: "Candidate", run: selectedResult.candidate },
              ].map(({ label, run }) => (
                <div
                  key={label}
                  className={`rounded-lg border p-3.5 text-xs ${
                    run.passed
                      ? "border-emerald-600/30 bg-emerald-500/5"
                      : "border-rose-600/30 bg-rose-500/5"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono">
                    <span className="font-semibold">
                      {label}: {run.modelId}
                    </span>
                    <span
                      className={
                        run.passed
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-rose-700 dark:text-rose-300"
                      }
                    >
                      {run.passed ? "PASS" : "FAIL"}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2 font-mono text-[11px] text-stone-600 dark:text-zinc-400">
                    <span>flag={run.predictedBiasFlag}</span>
                    <span>grounding={run.citationGroundingScore.toFixed(2)}</span>
                    <span>{run.latencyMs}ms</span>
                    <span>retries={run.retries}</span>
                  </div>
                  <p className="mt-2 text-stone-800 dark:text-zinc-200">
                    {run.outputSummary}
                  </p>
                  {run.failureReason && (
                    <p className="mt-1.5 font-mono text-[11px] text-rose-700 dark:text-rose-300">
                      Failure: {run.failureReason}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

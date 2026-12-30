"use client";

import { useState } from "react";
import {
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Clock,
  Coins,
  Cpu,
  ShieldCheck,
} from "lucide-react";
import type { PipelineRun, PipelineStage } from "@/lib/schemas";

interface Props {
  run: PipelineRun;
}

const STAGES: Array<{ id: PipelineStage; label: string }> = [
  { id: "ingest", label: "1. Ingest" },
  { id: "deduplicate", label: "2. Dedupe" },
  { id: "extract_claims", label: "3. Extract Claims" },
  { id: "search_verify", label: "4. Search Verify" },
  { id: "bias_audit", label: "5. Bias Audit" },
  { id: "synthesize", label: "6. Synthesize" },
];

export function AgentTraceTab({ run }: Props) {
  const [stageFilter, setStageFilter] = useState<"all" | PipelineStage>("all");
  const [expandedStepId, setExpandedStepId] = useState<string | null>("st-006");

  const visibleSteps =
    stageFilter === "all"
      ? run.steps
      : run.steps.filter((s) => s.stage === stageFilter);

  const retryCount = run.steps.reduce((acc, s) => acc + s.retries, 0);
  const stepLatencyMs = run.steps.reduce((acc, s) => acc + s.latencyMs, 0);

  return (
    <div className="space-y-6">
      {/* KPI Telemetry Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-zinc-400">
            <Clock className="h-3.5 w-3.5" />
            End-to-End Latency
          </div>
          <p className="mt-1 font-mono text-xl font-semibold">
            {(run.totalLatencyMs / 1000).toFixed(1)}s
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-zinc-400">
            {(stepLatencyMs / 1000).toFixed(1)}s steps · incl. retry &amp; I/O
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-zinc-400">
            <Cpu className="h-3.5 w-3.5" />
            Token Volume
          </div>
          <p className="mt-1 font-mono text-xl font-semibold">
            {((run.totalInputTokens + run.totalOutputTokens) / 1000).toFixed(1)}
            k
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-stone-500 dark:text-zinc-400">
            {run.totalInputTokens.toLocaleString()} in ·{" "}
            {run.totalOutputTokens.toLocaleString()} out
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-zinc-400">
            <Coins className="h-3.5 w-3.5" />
            Run API Cost
          </div>
          <p className="mt-1 font-mono text-xl font-semibold">
            ${run.totalCostUsd.toFixed(4)}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-zinc-400">
            ~$1.92/mo at 1 run/day
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            1st-Pass Schema Validity
          </div>
          <p className="mt-1 font-mono text-xl font-semibold">
            {run.firstPassSchemaValidityPct}%
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500 dark:text-zinc-400">
            {retryCount} auto-recovered retry · 0 hard fails
          </p>
        </div>
      </div>

      {/* 6-Stage Pipeline Stepper Filter */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-mono text-xs uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            Pipeline Stages (Click to Filter)
          </h2>
          <button
            type="button"
            onClick={() => setStageFilter("all")}
            className={`font-mono text-xs underline ${
              stageFilter === "all"
                ? "text-stone-950 font-semibold dark:text-zinc-100"
                : "text-stone-500 dark:text-zinc-400"
            }`}
          >
            Show all ({run.steps.length})
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {STAGES.map((st) => {
            const count = run.steps.filter((s) => s.stage === st.id).length;
            const active = stageFilter === st.id;
            const hasRetry = run.steps.some(
              (s) => s.stage === st.id && s.retries > 0
            );
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(active ? "all" : st.id)}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  active
                    ? "border-stone-900 bg-stone-900 text-stone-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border-stone-200 bg-stone-50 hover:bg-stone-100 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-800"
                }`}
              >
                <div className="font-mono text-xs font-medium">{st.label}</div>
                <div className="mt-1 flex items-center justify-between text-[11px] opacity-80">
                  <span>
                    {count} {count === 1 ? "step" : "steps"}
                  </span>
                  {hasRetry && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-amber-700 dark:text-amber-300">
                      1 retry
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Trace Execution Table */}
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 font-mono text-[11px] uppercase text-stone-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">Step / Stage</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Model</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Latency</th>
                <th className="px-4 py-3 text-right">Tokens</th>
                <th className="px-4 py-3 text-right">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-zinc-800/80">
              {visibleSteps.map((step) => {
                const isExpanded = expandedStepId === step.stepId;
                return (
                  <tr
                    key={step.stepId}
                    onClick={() =>
                      setExpandedStepId(isExpanded ? null : step.stepId)
                    }
                    className="cursor-pointer transition-colors hover:bg-stone-50 dark:hover:bg-zinc-800/50"
                  >
                    <td className="px-4 py-3 align-top whitespace-nowrap font-mono">
                      <div className="font-semibold text-stone-900 dark:text-zinc-100">
                        {step.stepId}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-zinc-400">
                        {step.stage}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top max-w-md">
                      <div className="font-medium text-stone-900 dark:text-zinc-100">
                        {step.itemTitle}
                      </div>
                      <p className="mt-0.5 text-stone-600 dark:text-zinc-400">
                        {step.note}
                      </p>
                      {isExpanded && step.errorDetail && (
                        <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/10 p-2.5 font-mono text-[11px] text-amber-900 dark:text-amber-200">
                          {step.errorDetail}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap font-mono text-stone-600 dark:text-zinc-400">
                      {step.model ?? "deterministic"}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap">
                      {step.status === "ok" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> ok
                        </span>
                      )}
                      {step.status === "retried_ok" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] text-amber-800 dark:text-amber-300">
                          <RefreshCw className="h-3 w-3" /> retried (
                          {step.retries})
                        </span>
                      )}
                      {step.status === "error" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] text-rose-800 dark:text-rose-300">
                          <AlertCircle className="h-3 w-3" /> error
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap text-right font-mono">
                      {step.latencyMs}ms
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap text-right font-mono text-stone-600 dark:text-zinc-400">
                      {step.inputTokens + step.outputTokens > 0
                        ? `${step.inputTokens}/${step.outputTokens}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 align-top whitespace-nowrap text-right font-mono">
                      {step.estimatedCostUsd > 0
                        ? `$${step.estimatedCostUsd.toFixed(5)}`
                        : "$0"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

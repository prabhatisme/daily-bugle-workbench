"use client";

import { useState } from "react";
import { Newspaper, Activity, FlaskConical, ShieldCheck } from "lucide-react";
import type { DailyEditionSnapshot, GoldenCase } from "@/lib/schemas";
import { DailyEditionTab } from "./DailyEditionTab";
import { AgentTraceTab } from "./AgentTraceTab";
import { EvalLabTab } from "./EvalLabTab";

type TabId = "edition" | "trace" | "evals";

interface Props {
  snapshot: DailyEditionSnapshot;
  goldenCases: GoldenCase[];
}

export function WorkbenchClient({ snapshot, goldenCases }: Props) {
  const [activeTab, setActiveTab] = useState<TabId>("edition");

  const tabs: Array<{
    id: TabId;
    label: string;
    subtitle: string;
    icon: typeof Newspaper;
    badge: string;
  }> = [
    {
      id: "edition",
      label: "Daily Edition",
      subtitle: "Grounded Reader",
      icon: Newspaper,
      badge: `${snapshot.articles.length} stories`,
    },
    {
      id: "trace",
      label: "Agent Trace",
      subtitle: "Pipeline Telemetry",
      icon: Activity,
      badge: `${snapshot.latestRun.steps.length} steps`,
    },
    {
      id: "evals",
      label: "Eval Lab",
      subtitle: "Golden Benchmark",
      icon: FlaskConical,
      badge: `${snapshot.evalSummary.datasetSize} cases`,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Masthead */}
      <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-stone-50/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 py-4 border-b border-stone-200/70 dark:border-zinc-800/70">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-stone-950 dark:text-zinc-50">
                  The Daily Bugle Workbench
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Public Demo Mode
                </span>
              </div>
              <p className="mt-0.5 text-xs sm:text-sm text-stone-600 dark:text-zinc-400">
                Edition #{snapshot.editionNumber} · {snapshot.editionDate} ·{" "}
                <span className="font-mono text-xs">
                  {snapshot.latestRun.feedsPolled} feeds ·{" "}
                  {snapshot.latestRun.firstPassSchemaValidityPct}% 1st-pass Zod
                  validity · ${snapshot.latestRun.totalCostUsd.toFixed(4)}/run
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-stone-500 dark:text-zinc-400">
              <span className="rounded border border-stone-200 bg-white px-2 py-1 dark:border-zinc-800 dark:bg-zinc-900">
                Zero Login · Zero Client Keys
              </span>
            </div>
          </div>

          {/* 3-Tab Navigation */}
          <nav
            aria-label="Workbench Views"
            className="flex gap-1 sm:gap-2 pt-2 -mb-px overflow-x-auto"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`group inline-flex items-center gap-2 border-b-2 px-3 sm:px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? "border-stone-950 text-stone-950 dark:border-zinc-100 dark:text-zinc-50"
                      : "border-transparent text-stone-500 hover:text-stone-800 hover:border-stone-300 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:border-zinc-700"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[11px] ${
                      isActive
                        ? "bg-stone-900 text-stone-50 dark:bg-zinc-100 dark:text-zinc-950"
                        : "bg-stone-200/80 text-stone-600 dark:bg-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {tab.badge}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-6 sm:py-8">
        {activeTab === "edition" && (
          <DailyEditionTab
            articles={snapshot.articles}
            editionDate={snapshot.editionDate}
          />
        )}
        {activeTab === "trace" && <AgentTraceTab run={snapshot.latestRun} />}
        {activeTab === "evals" && (
          <EvalLabTab
            summary={snapshot.evalSummary}
            goldenCases={goldenCases}
          />
        )}
      </main>

      <footer className="border-t border-stone-200 py-5 text-center text-xs text-stone-500 dark:border-zinc-800 dark:text-zinc-500">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2">
          <span>
            Daily Bugle Workbench · Next.js App Router + Zod v4 +{" "}
            <code className="font-mono">@google/genai</code>
          </span>
          <span className="font-mono">
            Pre-seeded JSON snapshot · Ready for Cloud Run (asia-south1)
          </span>
        </div>
      </footer>
    </div>
  );
}

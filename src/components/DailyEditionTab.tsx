"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  GitMerge,
  X,
  Youtube,
  Rss,
} from "lucide-react";
import type { Article, Category } from "@/lib/schemas";

interface Props {
  articles: Article[];
  editionDate: string;
}

const CATEGORIES: Array<"All" | Category> = [
  "All",
  "AI Architectures",
  "System Design",
  "Job Leads",
];

function badgeToneForStatus(status: string): string {
  switch (status) {
    case "verified":
      return "bg-emerald-500/10 text-emerald-800 border-emerald-600/25 dark:text-emerald-300";
    case "partially_verified":
      return "bg-amber-500/10 text-amber-800 border-amber-600/25 dark:text-amber-300";
    case "contradicted":
      return "bg-rose-500/10 text-rose-800 border-rose-600/25 dark:text-rose-300";
    default:
      return "bg-stone-500/10 text-stone-700 border-stone-500/25 dark:text-zinc-300";
  }
}

function safeHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function renderInlineCode(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded bg-stone-100 px-1 py-0.5 font-mono text-[0.85em] text-stone-800 dark:bg-zinc-800 dark:text-zinc-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}

export function DailyEditionTab({ articles, editionDate }: Props) {
  const [selectedCategory, setSelectedCategory] = useState<"All" | Category>(
    "All"
  );
  const [drawerArticle, setDrawerArticle] = useState<Article | null>(null);

  const visibleArticles =
    selectedCategory === "All"
      ? articles
      : articles.filter((a) => a.category === selectedCategory);

  return (
    <div className="space-y-6">
      {/* Category Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            const count =
              cat === "All"
                ? articles.length
                : articles.filter((a) => a.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-stone-900 text-stone-50 dark:bg-zinc-100 dark:text-zinc-950"
                    : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                {cat}{" "}
                <span className="ml-1 font-mono opacity-75">({count})</span>
              </button>
            );
          })}
        </div>

        <p className="font-mono text-xs text-stone-500 dark:text-zinc-400">
          24h rolling window · {editionDate}
        </p>
      </div>

      {/* Editorial Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {visibleArticles.map((article) => {
          const hasBiasFlag = article.biasAudit.flag !== "none";
          return (
            <article
              key={article.id}
              className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-5 sm:p-6 shadow-xs transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900/70"
            >
              <div>
                {/* Top Metadata Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:flex-nowrap">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 font-mono uppercase tracking-wider text-[11px] font-semibold text-stone-500 dark:text-zinc-400">
                      {article.category}
                    </span>
                    <span className="shrink-0 text-stone-300 dark:text-zinc-700">•</span>
                    <span
                      className="inline-flex min-w-0 items-center gap-1 text-stone-600 dark:text-zinc-400"
                      title={article.rawSource.sourceName}
                    >
                      {article.rawSource.sourceKind === "youtube" ? (
                        <Youtube className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                      ) : (
                        <Rss className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      )}
                      <span className="truncate">{article.rawSource.sourceName}</span>
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-600/25 bg-emerald-500/10 px-2 py-0.5 text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      {Math.round(article.confidenceScore * 100)}% conf
                    </span>
                    {hasBiasFlag && (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-600/30 bg-amber-500/10 px-2 py-0.5 text-amber-800 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                        {article.biasAudit.flag.replaceAll("_", " ")}
                      </span>
                    )}
                  </div>
                </div>

                {/* Headline & Dek */}
                <h2 className="mt-3 font-serif text-xl sm:text-2xl font-semibold leading-snug text-stone-950 dark:text-zinc-50">
                  {article.headline}
                </h2>
                <p className="mt-1.5 text-sm text-stone-600 dark:text-zinc-400">
                  {renderInlineCode(article.dek)}
                </p>

                {/* Summary Bullets */}
                <ul className="mt-4 space-y-2 text-sm text-stone-800 dark:text-zinc-200">
                  {article.summaryBullets.map((bullet, idx) => (
                    <li key={idx} className="flex gap-2 leading-relaxed">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-stone-400 dark:bg-zinc-600" />
                      <span>{renderInlineCode(bullet)}</span>
                    </li>
                  ))}
                </ul>

                {/* Inline Claim Citations */}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {article.claims.map((claim, idx) => (
                    <button
                      key={claim.id}
                      type="button"
                      onClick={() => setDrawerArticle(article)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[11px] transition-opacity hover:opacity-80 ${badgeToneForStatus(
                        claim.status
                      )}`}
                      title={claim.groundingNote}
                    >
                      <span>[{idx + 1}]</span>
                      <span>
                        {claim.numericValue ?? claim.status.replaceAll("_", " ")}
                      </span>
                    </button>
                  ))}
                  {article.rawSource.mergedDuplicateUrls.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-1 font-mono text-[11px] text-indigo-800 dark:text-indigo-300">
                      <GitMerge className="h-3 w-3" />+
                      {article.rawSource.mergedDuplicateUrls.length} merged
                    </span>
                  )}
                </div>
              </div>

              {/* Footer Action Bar */}
              <div className="mt-5 flex items-center justify-between gap-2 border-t border-stone-100 pt-3.5 dark:border-zinc-800">
                <p className="text-xs text-stone-600 dark:text-zinc-400 line-clamp-1">
                  <strong className="font-semibold text-stone-800 dark:text-zinc-200">
                    Signal:
                  </strong>{" "}
                  {renderInlineCode(article.whyItMatters)}
                </p>
                <button
                  type="button"
                  onClick={() => setDrawerArticle(article)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-800 transition-colors hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Show Raw Source
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Show Raw Source Drawer */}
      {drawerArticle && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
          onClick={() => setDrawerArticle(null)}
        >
          <aside
            className="h-full w-full max-w-xl overflow-y-auto border-l border-stone-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4 dark:border-zinc-800">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                  Raw Source & Verification Audit
                </span>
                <h3 className="mt-1 font-serif text-xl font-semibold text-stone-950 dark:text-zinc-50">
                  {drawerArticle.headline}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDrawerArticle(null)}
                aria-label="Close drawer"
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-6 text-sm">
              {/* Original Headline vs Sanitized */}
              <section className="rounded-lg border border-stone-200 bg-stone-50 p-4 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center justify-between text-xs font-mono text-stone-500 dark:text-zinc-400">
                  <span>
                    {drawerArticle.rawSource.sourceName} (
                    {drawerArticle.rawSource.sourceKind.toUpperCase()})
                  </span>
                  {(() => {
                    const safeUrl = safeHttpUrl(drawerArticle.rawSource.url);
                    return safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-stone-800 underline hover:text-stone-950 dark:text-zinc-200"
                      >
                        Source URL <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-stone-400 dark:text-zinc-500">
                        Invalid URL
                      </span>
                    );
                  })()}
                </div>
                <p className="mt-2 text-xs text-stone-500 dark:text-zinc-400">
                  Original title:{" "}
                  <span className="font-medium text-stone-900 dark:text-zinc-100">
                    {drawerArticle.rawSource.originalTitle}
                  </span>
                </p>
                <pre className="mt-3 whitespace-pre-wrap rounded border border-stone-200 bg-white p-3 font-mono text-xs leading-relaxed text-stone-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                  {drawerArticle.rawSource.rawExcerpt}
                </pre>
              </section>

              {/* Bias Audit */}
              <section className="space-y-2">
                <h4 className="font-mono text-xs uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                  Bias & Sensationalism Audit
                </h4>
                <div className="rounded-lg border border-stone-200 p-4 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                    <span className="rounded bg-stone-900 px-2 py-0.5 text-stone-50 dark:bg-zinc-100 dark:text-zinc-950">
                      flag: {drawerArticle.biasAudit.flag}
                    </span>
                    <span className="rounded border border-stone-300 px-2 py-0.5 dark:border-zinc-700">
                      severity: {drawerArticle.biasAudit.severity}
                    </span>
                    <span className="rounded border border-stone-300 px-2 py-0.5 dark:border-zinc-700">
                      sensationalism:{" "}
                      {drawerArticle.biasAudit.sensationalismScore.toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-2.5 text-stone-700 dark:text-zinc-300">
                    {drawerArticle.biasAudit.rationale}
                  </p>
                </div>
              </section>

              {/* Grounded Claims */}
              <section className="space-y-2.5">
                <h4 className="font-mono text-xs uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                  Extracted Claims & Search Grounding (Score:{" "}
                  {drawerArticle.citationGroundingScore.toFixed(2)})
                </h4>
                {drawerArticle.claims.map((claim, idx) => (
                  <div
                    key={claim.id}
                    className="rounded-lg border border-stone-200 p-4 dark:border-zinc-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold">
                        Claim #{idx + 1}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[11px] ${badgeToneForStatus(
                          claim.status
                        )}`}
                      >
                        {claim.status.replaceAll("_", " ")} (
                        {Math.round(claim.confidence * 100)}%)
                      </span>
                    </div>
                    <p className="mt-2 font-medium text-stone-900 dark:text-zinc-100">
                      {claim.statement}
                    </p>
                    {claim.exactQuote && (
                      <blockquote className="mt-2 border-l-2 border-stone-300 pl-3 font-mono text-xs text-stone-600 dark:border-zinc-700 dark:text-zinc-400">
                        &ldquo;{claim.exactQuote}&rdquo;
                      </blockquote>
                    )}
                    <p className="mt-2 text-xs text-stone-600 dark:text-zinc-400">
                      {claim.groundingNote}
                    </p>
                  </div>
                ))}
              </section>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

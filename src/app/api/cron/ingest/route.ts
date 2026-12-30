import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runLiveIngestionPipeline } from "@/lib/pipeline";
import { getActiveSnapshot, saveLiveSnapshot } from "@/lib/snapshot-store";
import type { DailyEditionSnapshot } from "@/lib/schemas";

function isAuthorized(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader) return false;
  const expected = Buffer.from(`Bearer ${expectedSecret}`, "utf8");
  const received = Buffer.from(authHeader, "utf8");
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

/**
 * Triggered by Cloud Scheduler or manual curl with `Authorization: Bearer <CRON_SECRET>`.
 * Fails closed when GEMINI_API_KEY is configured without CRON_SECRET.
 * Persists freshly generated editions to GCS when GCS_SNAPSHOT_BUCKET is set.
 * Falls back cleanly with HTTP 200 status info when GEMINI_API_KEY is unset (Public Demo Mode).
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const hasApiKey = Boolean(process.env.GEMINI_API_KEY?.trim());

  if (hasApiKey && !cronSecret) {
    return NextResponse.json(
      { error: "Cron authentication is not configured" },
      { status: 503 }
    );
  }

  if (cronSecret && !isAuthorized(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!hasApiKey) {
    return NextResponse.json({
      status: "skipped_demo_mode",
      message:
        "GEMINI_API_KEY is not configured; serving pre-seeded Public Demo Mode snapshot.",
    });
  }

  try {
    const previous = await getActiveSnapshot();
    const { articles, run } = await runLiveIngestionPipeline({ maxItems: 6 });

    const now = new Date();
    const nextSnapshot: DailyEditionSnapshot = {
      editionDate: now.toISOString().slice(0, 10),
      editionNumber: previous.editionNumber + 1,
      generatedAt: now.toISOString(),
      mode: "live_ingest",
      articles: articles.length > 0 ? articles : previous.articles,
      latestRun: run,
      evalSummary: previous.evalSummary,
    };

    const persistence = await saveLiveSnapshot(nextSnapshot);

    return NextResponse.json({
      status: "ok",
      runId: run.runId,
      editionNumber: nextSnapshot.editionNumber,
      articlesPublished: articles.length,
      preservedPreviousArticles: articles.length === 0,
      duplicatesCollapsed: run.duplicatesCollapsed,
      totalCostUsd: run.totalCostUsd,
      firstPassSchemaValidityPct: run.firstPassSchemaValidityPct,
      persistedToGcs: persistence.persisted,
      storageNote: persistence.reason ?? `gs://${persistence.bucket}/${persistence.objectName}`,
    });
  } catch (err) {
    console.error("[api/cron/ingest] Pipeline error:", err);
    return NextResponse.json(
      {
        status: "error",
        message: "Ingestion pipeline failed",
      },
      { status: 500 }
    );
  }
}

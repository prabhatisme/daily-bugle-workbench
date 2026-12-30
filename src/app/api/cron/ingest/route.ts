import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runLiveIngestionPipeline } from "@/lib/pipeline";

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
    const { articles, run } = await runLiveIngestionPipeline({ maxItems: 6 });
    return NextResponse.json({
      status: "ok",
      runId: run.runId,
      articlesPublished: articles.length,
      duplicatesCollapsed: run.duplicatesCollapsed,
      totalCostUsd: run.totalCostUsd,
      firstPassSchemaValidityPct: run.firstPassSchemaValidityPct,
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

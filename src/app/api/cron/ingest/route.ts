import { NextResponse } from "next/server";
import { runLiveIngestionPipeline } from "@/lib/pipeline";

/**
 * Triggered by Cloud Scheduler or manual curl with `Authorization: Bearer <CRON_SECRET>`.
 * Falls back cleanly with HTTP 200 status info when GEMINI_API_KEY is unset (Public Demo Mode).
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!process.env.GEMINI_API_KEY) {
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
    return NextResponse.json(
      {
        status: "error",
        message: err instanceof Error ? err.message : "Pipeline failed",
      },
      { status: 500 }
    );
  }
}

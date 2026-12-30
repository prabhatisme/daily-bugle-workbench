import { NextResponse } from "next/server";
import { getDemoSnapshot } from "@/lib/demo-loader";

export async function GET(request: Request) {
  const snapshot = getDemoSnapshot();
  const { searchParams } = new URL(request.url);
  const stage = searchParams.get("stage");

  const steps =
    stage && stage !== "all"
      ? snapshot.latestRun.steps.filter((s) => s.stage === stage)
      : snapshot.latestRun.steps;

  return NextResponse.json({
    ...snapshot.latestRun,
    steps,
  });
}

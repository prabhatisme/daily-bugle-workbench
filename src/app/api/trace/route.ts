import { NextResponse } from "next/server";
import { getActiveSnapshot } from "@/lib/snapshot-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const snapshot = await getActiveSnapshot();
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

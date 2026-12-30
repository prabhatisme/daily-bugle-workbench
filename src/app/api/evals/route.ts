import { NextResponse } from "next/server";
import { getGoldenDataset } from "@/lib/demo-loader";
import { getActiveSnapshot } from "@/lib/snapshot-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const snapshot = await getActiveSnapshot();
  const { searchParams } = new URL(request.url);
  const includeGoldenCases = searchParams.get("includeCases") === "true";

  return NextResponse.json({
    evalSummary: snapshot.evalSummary,
    ...(includeGoldenCases ? { goldenCases: getGoldenDataset() } : {}),
  });
}

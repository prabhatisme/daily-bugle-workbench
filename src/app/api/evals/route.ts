import { NextResponse } from "next/server";
import { getDemoSnapshot, getGoldenDataset } from "@/lib/demo-loader";

export async function GET(request: Request) {
  const snapshot = getDemoSnapshot();
  const { searchParams } = new URL(request.url);
  const includeGoldenCases = searchParams.get("includeCases") === "true";

  return NextResponse.json({
    evalSummary: snapshot.evalSummary,
    ...(includeGoldenCases ? { goldenCases: getGoldenDataset() } : {}),
  });
}

import { NextResponse } from "next/server";
import { getActiveSnapshot } from "@/lib/snapshot-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const snapshot = await getActiveSnapshot();
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");

  const articles =
    category && category !== "All"
      ? snapshot.articles.filter((a) => a.category === category)
      : snapshot.articles;

  return NextResponse.json({
    editionDate: snapshot.editionDate,
    editionNumber: snapshot.editionNumber,
    generatedAt: snapshot.generatedAt,
    mode: snapshot.mode,
    count: articles.length,
    articles,
  });
}

import { NextResponse } from "next/server";
import { getDemoSnapshot } from "@/lib/demo-loader";

export async function GET(request: Request) {
  const snapshot = getDemoSnapshot();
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

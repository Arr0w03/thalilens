import { NextResponse } from "next/server";
import { EXERCISE_META, searchExercises } from "@/lib/exercise-db";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") || "";
  const category = searchParams.get("category") || "all";
  const muscle = searchParams.get("muscle") || "all";
  const equipment = searchParams.get("equipment") || "all";
  const level = searchParams.get("level") || "all";
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 36));
  const includeMeta = searchParams.get("meta") === "1";

  const items = searchExercises(query, {
    category,
    muscle,
    equipment,
    level,
    limit,
  });

  if (includeMeta) {
    return NextResponse.json({ items, meta: EXERCISE_META });
  }

  return NextResponse.json({ items });
}

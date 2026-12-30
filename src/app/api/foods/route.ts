import { NextResponse } from "next/server";
import {
  ALL_FOOD_ITEMS,
  NUTRITION_META,
  PORTION_STANDARDS,
  searchFoods,
} from "@/lib/nutrition-db";
import type { DietPreference } from "@/lib/types";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") || "";
  const category = searchParams.get("category") || "All";
  const diet = (searchParams.get("diet") || "all") as DietPreference;
  const includeRawIfct = searchParams.get("includeRaw") !== "false";
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit")) || 40));
  const includeMeta = searchParams.get("meta") === "1";

  const items = searchFoods(query, {
    category,
    diet,
    includeRawIfct,
    limit,
  });

  if (includeMeta) {
    const categories = Array.from(new Set(ALL_FOOD_ITEMS.map((i) => i.category)));
    return NextResponse.json({
      items,
      meta: NUTRITION_META,
      portions: PORTION_STANDARDS,
      categories,
    });
  }

  return NextResponse.json({ items });
}

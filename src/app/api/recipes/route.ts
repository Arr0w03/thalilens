import { NextResponse } from "next/server";
import { RECIPES_META, searchRecipes } from "@/lib/recipes-db";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || "";
  const limit = Math.min(20, Math.max(1, Number(searchParams.get("limit")) || 6));
  const recipes = searchRecipes(q, limit);
  return NextResponse.json({
    meta: RECIPES_META,
    recipes,
  });
}

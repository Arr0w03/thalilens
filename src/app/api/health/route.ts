import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { EXERCISE_META } from "@/lib/exercise-db";
import { getOnnxEnsembleStatus } from "@/lib/model-status";
import { NUTRITION_META } from "@/lib/nutrition-db";
import { RECIPES_META } from "@/lib/recipes-db";
import { isSupabaseConfigured } from "@/lib/supabase";

export const runtime = "nodejs";

export async function GET() {
  const status = getOnnxEnsembleStatus();
  const benchPath = path.join(
    /*turbopackIgnore: true*/ process.cwd(),
    "src",
    "data",
    "model_benchmarks.json"
  );
  const benchmarks = fs.existsSync(benchPath)
    ? JSON.parse(fs.readFileSync(benchPath, "utf8"))
    : null;

  return NextResponse.json({
    ok: true,
    ...status,
    geminiServerConfigured: Boolean(process.env.GEMINI_API_KEY),
    supabaseConfigured: isSupabaseConfigured(),
    totalFoods: NUTRITION_META.totalItems,
    totalRecipes: RECIPES_META.totalRecipes,
    totalExercises: EXERCISE_META.totalExercises,
    sources: NUTRITION_META.sources,
    benchmarks,
  });
}

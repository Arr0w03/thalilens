import { EXERCISE_META } from "@/lib/exercise-db";
import { getOnnxEnsembleStatus } from "@/lib/model-status";
import { NUTRITION_META } from "@/lib/nutrition-db";
import { RECIPES_META } from "@/lib/recipes-db";
import { isSupabaseConfigured } from "@/lib/supabase";
import { TrackerShell } from "@/components/TrackerShell";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const status = getOnnxEnsembleStatus();

  return (
    <TrackerShell
      totalFoods={NUTRITION_META.totalItems}
      totalRecipes={RECIPES_META.totalRecipes}
      totalExercises={EXERCISE_META.totalExercises}
      onnxReady={status.onnxReady}
      ensembleModels={status.ensembleModels}
      unifiedClasses={status.unifiedClasses}
      yoloReady={status.yoloReady}
      geminiServerConfigured={Boolean(process.env.GEMINI_API_KEY)}
      supabaseConfigured={isSupabaseConfigured()}
    />
  );
}

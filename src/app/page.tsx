import fs from "node:fs";
import path from "node:path";
import { EXERCISE_META } from "@/lib/exercise-db";
import { NUTRITION_META } from "@/lib/nutrition-db";
import { RECIPES_META } from "@/lib/recipes-db";
import { isSupabaseConfigured } from "@/lib/supabase";
import { isYoloAvailable } from "@/lib/vision-yolo";
import { TrackerShell } from "@/components/TrackerShell";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const rootDir = process.cwd();
  const ensembleManifestPath = path.join(
    /*turbopackIgnore: true*/ rootDir,
    "models",
    "ensemble",
    "ensemble_manifest.json"
  );

  let ensembleModels = 0;
  let unifiedClasses = 60;
  if (fs.existsSync(ensembleManifestPath)) {
    const m = JSON.parse(fs.readFileSync(ensembleManifestPath, "utf8")) as {
      models?: Array<{ onnxPath: string; canonicalLabels?: string[] }>;
      unifiedClassCount?: number;
    };
    const active = (m.models || []).filter((entry) =>
      fs.existsSync(path.join(/*turbopackIgnore: true*/ rootDir, entry.onnxPath))
    );
    ensembleModels = active.length;
    if (active.length === 1 && active[0].canonicalLabels?.length) {
      unifiedClasses = active[0].canonicalLabels.length;
    } else if (m.unifiedClassCount) {
      unifiedClasses = m.unifiedClassCount;
    }
  }

  return (
    <TrackerShell
      totalFoods={NUTRITION_META.totalItems}
      totalRecipes={RECIPES_META.totalRecipes}
      totalExercises={EXERCISE_META.totalExercises}
      onnxReady={ensembleModels > 0}
      ensembleModels={ensembleModels}
      unifiedClasses={unifiedClasses}
      yoloReady={isYoloAvailable()}
      geminiServerConfigured={Boolean(process.env.GEMINI_API_KEY)}
      supabaseConfigured={isSupabaseConfigured()}
    />
  );
}

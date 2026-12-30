import rawExercises from "@/data/exercise_db.json";
import type { ExerciseItem } from "./types";

export const ALL_EXERCISES: ExerciseItem[] = rawExercises as ExerciseItem[];

export const EXERCISE_META = {
  totalExercises: ALL_EXERCISES.length,
  categories: Array.from(new Set(ALL_EXERCISES.map((e) => e.category))).sort(),
  muscles: Array.from(
    new Set(ALL_EXERCISES.flatMap((e) => e.primaryMuscles))
  ).sort(),
  equipment: Array.from(new Set(ALL_EXERCISES.map((e) => e.equipment))).sort(),
  sources: [
    "yuhonas/free-exercise-db (Unlicense · 897 exercises)",
    "Compendium of Physical Activities (18 Indian & Cardio MET presets)",
  ],
};

function scoreExercise(ex: ExerciseItem, qLower: string, tokens: string[]): number {
  if (!qLower) {
    // Surface Indian/traditional, sports, and popular compound lifts first
    let base = 0;
    if (ex.category === "indian_traditional") base += 40;
    else if (ex.category === "cardio") base += 30;
    else if (ex.category === "sports") base += 28;
    else if (ex.mechanic === "compound") base += 18;
    if (ex.equipment === "body only" || ex.equipment === "dumbbell" || ex.equipment === "barbell") {
      base += 6;
    }
    return base;
  }

  const nameLower = ex.name.toLowerCase();
  const catLower = ex.category.toLowerCase();
  const equipLower = ex.equipment.toLowerCase();
  const musclesLower = [...ex.primaryMuscles, ...ex.secondaryMuscles].join(" ");
  const haystack = `${nameLower} ${catLower} ${equipLower} ${musclesLower}`;

  if (nameLower === qLower) return 1000;
  let score = 0;
  if (nameLower.startsWith(qLower)) score += 350;
  else if (nameLower.includes(qLower)) score += 200;

  let matchedTokens = 0;
  for (const t of tokens) {
    if (nameLower.includes(t)) {
      score += 80;
      matchedTokens += 1;
    } else if (haystack.includes(t)) {
      score += 35;
      matchedTokens += 1;
    }
  }
  if (tokens.length > 0 && matchedTokens < tokens.length) {
    return matchedTokens > 0 ? score * 0.25 : 0;
  }
  if (ex.category === "indian_traditional") score += 25;
  return score;
}

export function searchExercises(
  query: string,
  options?: {
    category?: string;
    muscle?: string;
    equipment?: string;
    level?: string;
    limit?: number;
  }
): ExerciseItem[] {
  const qLower = query.trim().toLowerCase();
  const tokens = qLower.split(/\s+/).filter(Boolean);
  const category = options?.category?.toLowerCase();
  const muscle = options?.muscle?.toLowerCase();
  const equipment = options?.equipment?.toLowerCase();
  const level = options?.level?.toLowerCase();
  const limit = Math.min(100, Math.max(1, options?.limit ?? 36));

  const scored: Array<{ item: ExerciseItem; score: number }> = [];
  for (const item of ALL_EXERCISES) {
    if (category && category !== "all" && item.category.toLowerCase() !== category) {
      continue;
    }
    if (
      muscle &&
      muscle !== "all" &&
      !item.primaryMuscles.some((m) => m.toLowerCase() === muscle) &&
      !item.secondaryMuscles.some((m) => m.toLowerCase() === muscle)
    ) {
      continue;
    }
    if (equipment && equipment !== "all" && item.equipment.toLowerCase() !== equipment) {
      continue;
    }
    if (level && level !== "all" && item.level.toLowerCase() !== level) {
      continue;
    }

    const s = scoreExercise(item, qLower, tokens);
    if (!qLower || s > 0) {
      scored.push({ item, score: s });
    }
  }

  if (qLower) {
    scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  } else {
    scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  }

  return scored.slice(0, limit).map((x) => x.item);
}

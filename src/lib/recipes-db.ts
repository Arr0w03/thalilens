import rawRecipes from "@/data/indian_recipes_db.json";

export interface IndianRecipe {
  id: string;
  name: string;
  cuisine: string;
  course: string;
  diet: string;
  prepMins: number;
  cookMins: number;
  servings: number;
  ingredients: string[];
  instructions: string;
}

interface RecipesFile {
  meta: {
    totalRecipes: number;
    source: string;
    repo: string;
  };
  recipes: IndianRecipe[];
}

const data = rawRecipes as unknown as RecipesFile;
export const RECIPES_META = data.meta;
export const ALL_RECIPES = data.recipes;

export function searchRecipes(query: string, limit = 8): IndianRecipe[] {
  const q = query.trim().toLowerCase();
  if (!q) return ALL_RECIPES.slice(0, limit);

  const tokens = q
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scored: Array<{ score: number; recipe: IndianRecipe }> = [];
  for (const r of ALL_RECIPES) {
    const n = r.name.toLowerCase();
    let score = 0;
    if (n === q) score += 200;
    else if (n.startsWith(q)) score += 120;
    else if (n.includes(q)) score += 80;

    let hits = 0;
    for (const t of tokens) {
      if (n.includes(t)) {
        score += 24;
        hits++;
      } else if (r.cuisine.toLowerCase().includes(t)) {
        score += 10;
      }
    }
    if (score === 0) continue;
    if (hits >= tokens.length && tokens.length > 0) score += 30;
    if (r.cuisine.toLowerCase().includes("indian")) score += 6;
    scored.push({ score, recipe: r });
  }

  scored.sort((a, b) => b.score - a.score || a.recipe.name.length - b.recipe.name.length);
  return scored.slice(0, limit).map((s) => s.recipe);
}

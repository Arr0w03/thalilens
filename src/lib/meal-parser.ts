import {
  calculateFoodMacros,
  PORTION_STANDARDS,
  searchFoods,
} from "./nutrition-db";
import type {
  DietPreference,
  FoodItem,
  MacroProfile,
  PreparationStyle,
} from "./types";

export interface ParsedMealSuggestion {
  rawPhrase: string;
  quantity: number;
  unit: string;
  grams: number;
  preparationStyle: PreparationStyle;
  food: FoodItem;
  alternatives: FoodItem[];
  macros: MacroProfile;
}

const WORD_NUMBERS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  ek: 1,
  half: 0.5,
  aadha: 0.5,
  two: 2,
  do: 2,
  three: 3,
  teen: 3,
  four: 4,
  char: 4,
  five: 5,
  paanch: 5,
  six: 6,
  cheh: 6,
};

const COMBO_SPLITS: Record<string, string[]> = {
  "dal chawal": ["1 katori dal tadka", "1 katori rice"],
  "rajma chawal": ["1 katori rajma", "1 katori rice"],
  "chole chawal": ["1 katori chana masala", "1 katori rice"],
  "kadhi chawal": ["1 katori kadhi pakora", "1 katori rice"],
  "idli sambar": ["2 piece idli", "1 katori sambar"],
  "idli vada": ["2 piece idli", "1 piece vada"],
  "roti sabzi": ["2 chapati", "1 katori aloo gobhi"],
  "dal roti": ["1 katori dal tadka", "2 chapati"],
};

function detectPreparation(phrase: string): PreparationStyle {
  const lower = phrase.toLowerCase();
  if (/\bdhaba\b/.test(lower)) return "dhaba";
  if (/\b(restaurant|hotel|takeout|takeaway|outside|creamy|rich)\b/.test(lower)) {
    return "restaurant";
  }
  return "home";
}

function estimateGramsFromUnit(unit: string, food: FoodItem, qty: number): number | undefined {
  const u = unit.toLowerCase();
  if (u === "g" || u === "gm" || u === "grams" || u === "gram") {
    return qty;
  }
  if (u === "small katori") {
    return Math.round(PORTION_STANDARDS.katori.small.ml * qty);
  }
  if (u === "large katori") {
    return Math.round(PORTION_STANDARDS.katori.large.ml * qty);
  }
  if (u === "katori" || u === "bowl") {
    return Math.round((food.servingUnit === "katori" ? food.servingGrams : 150) * qty);
  }
  if (u === "cup" || u === "glass") {
    return Math.round((food.servingUnit === "cup" || food.servingUnit === "glass" ? food.servingGrams : 200) * qty);
  }
  if (u === "tbsp" || u === "tablespoon") return Math.round(15 * qty);
  if (u === "tsp" || u === "teaspoon") return Math.round(5 * qty);
  return undefined;
}

/**
 * Local zero-API-key Desi meal parser inspired by vidit-16/DesiMacros.
 * Turns plain text like "2 chapati, 1 katori dal tadka and 1 cup masala chai"
 * into verified calorie & macro items.
 */
export function parseDesiMealText(
  input: string,
  diet: DietPreference = "all"
): ParsedMealSuggestion[] {
  const trimmed = input.trim();
  if (!trimmed) return [];

  // Split by commas, '+', '&', 'and', 'with', newlines
  const rawSegments = trimmed
    .split(/\s*(?:,|\+|&|\band\b|\bwith\b|\n)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  // Expand popular combo phrases ("dal chawal", "idli sambar")
  const segments: string[] = [];
  for (const seg of rawSegments) {
    const cleanKey = seg.toLowerCase().replace(/\s+/g, " ").trim();
    if (COMBO_SPLITS[cleanKey]) {
      segments.push(...COMBO_SPLITS[cleanKey]);
    } else {
      segments.push(seg);
    }
  }

  const results: ParsedMealSuggestion[] = [];

  for (const seg of segments) {
    const prepStyle = detectPreparation(seg);
    let rest = seg
      .replace(/\b(home|homemade|ghar ka|restaurant|hotel|dhaba|style)\b/gi, "")
      .trim();

    let qty = 1;
    // Match leading numeric quantity like "2", "1.5", "1/2", or word number
    const numMatch = rest.match(/^(\d+(?:\.\d+)?|\d+\/\d+)\s*(.*)$/);
    if (numMatch) {
      if (numMatch[1].includes("/")) {
        const [a, b] = numMatch[1].split("/").map(Number);
        qty = b ? a / b : 1;
      } else {
        qty = parseFloat(numMatch[1]) || 1;
      }
      rest = numMatch[2].trim();
    } else {
      const firstWord = rest.split(/\s+/)[0]?.toLowerCase();
      if (firstWord && WORD_NUMBERS[firstWord] != null) {
        qty = WORD_NUMBERS[firstWord];
        rest = rest.split(/\s+/).slice(1).join(" ").trim();
      }
    }

    // Match optional unit ("katori", "small katori", "cup", "g", "grams", "plate", "piece")
    let unit = "";
    const unitMatch = rest.match(
      /^(small\s+katori|large\s+katori|katori|katoris|bowl|bowls|plate|plates|piece|pieces|pcs|pc|cup|cups|glass|glasses|tbsp|tsp|grams|gram|gm|g)\b\s*(?:of\s+)?(.*)$/i
    );
    if (unitMatch) {
      unit = unitMatch[1].toLowerCase().replace(/s$/, "");
      rest = unitMatch[2].trim();
    }

    const foodQuery = rest || seg;
    const matches = searchFoods(foodQuery, {
      diet,
      includeRawIfct: true,
      limit: 4,
    });
    const best = matches[0];
    if (!best) continue;

    const customGrams = unit ? estimateGramsFromUnit(unit, best, qty) : undefined;
    const calc = calculateFoodMacros(
      best,
      customGrams ? 1 : qty,
      prepStyle,
      customGrams
    );

    results.push({
      rawPhrase: seg,
      quantity: customGrams ? 1 : qty,
      unit: unit || best.servingUnit,
      grams: calc.grams,
      preparationStyle: prepStyle,
      food: best,
      alternatives: matches.slice(1),
      macros: calc.macros,
    });
  }

  return results;
}

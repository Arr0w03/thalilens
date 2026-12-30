import type { FoodItem, MacroProfile, PreparationStyle } from "./types";

/**
 * Pure client/server nutrition math helper with zero JSON dataset imports.
 * Resolves macros for a FoodItem given serving quantity, Home/Restaurant/Dhaba
 * preparation style, or explicit gram override.
 */
export function calculateFoodMacros(
  item: FoodItem,
  quantity: number,
  prepStyle: PreparationStyle = "home",
  customGrams?: number
): { macros: MacroProfile; grams: number; servingLabel: string } {
  const safeQty = Math.max(0.1, quantity || 1);
  const variant = item.variants?.[prepStyle];

  const styleFactor =
    variant != null
      ? 1
      : prepStyle === "restaurant"
      ? 1.24
      : prepStyle === "dhaba"
      ? 1.42
      : 1;

  const styleFatBoost =
    variant != null
      ? 1
      : prepStyle === "restaurant"
      ? 1.45
      : prepStyle === "dhaba"
      ? 1.75
      : 1;

  if (customGrams && customGrams > 0) {
    const base100 = variant
      ? {
          kcal: variant.kcalPer100g,
          proteinG: variant.proteinPer100g,
          carbsG: variant.carbsPer100g,
          fatG: variant.fatPer100g,
          fiberG: item.per100g.fiberG || 0,
        }
      : item.per100g;

    const factor = customGrams / 100;
    return {
      grams: Math.round(customGrams),
      servingLabel: `${Math.round(customGrams)} g`,
      macros: {
        kcal: Math.round(base100.kcal * factor * styleFactor),
        proteinG: Math.round(base100.proteinG * factor * 10) / 10,
        carbsG: Math.round(base100.carbsG * factor * 10) / 10,
        fatG: Math.round(base100.fatG * factor * styleFatBoost * 10) / 10,
        fiberG: Math.round((base100.fiberG || 0) * factor * 10) / 10,
      },
    };
  }

  if (variant) {
    return {
      grams: Math.round(variant.servingGrams * safeQty),
      servingLabel: `${safeQty} × ${variant.servingLabel}`,
      macros: {
        kcal: Math.round(variant.kcal * safeQty),
        proteinG: Math.round(variant.proteinG * safeQty * 10) / 10,
        carbsG: Math.round(variant.carbsG * safeQty * 10) / 10,
        fatG: Math.round(variant.fatG * safeQty * 10) / 10,
        fiberG: Math.round((item.perServing.fiberG || 0) * safeQty * 10) / 10,
      },
    };
  }

  return {
    grams: Math.round(item.servingGrams * safeQty),
    servingLabel: `${safeQty} × ${item.servingLabel}`,
    macros: {
      kcal: Math.round(item.perServing.kcal * safeQty * styleFactor),
      proteinG: Math.round(item.perServing.proteinG * safeQty * 10) / 10,
      carbsG: Math.round(item.perServing.carbsG * safeQty * 10) / 10,
      fatG: Math.round(item.perServing.fatG * safeQty * styleFatBoost * 10) / 10,
      fiberG: Math.round((item.perServing.fiberG || 0) * safeQty * 10) / 10,
    },
  };
}

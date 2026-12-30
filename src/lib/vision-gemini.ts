import { GoogleGenAI } from "@google/genai";
import { calculateFoodMacros, searchFoods } from "./nutrition-db";
import type {
  PreparationStyle,
  VisionAnalysisResponse,
  VisionDetectedItem,
} from "./types";

interface GeminiFoodScanResult {
  plateSummary: string;
  items: Array<{
    dishName: string;
    hindiName?: string;
    estimatedQuantity: number;
    estimatedUnit: string;
    estimatedGrams: number;
    preparationStyle: PreparationStyle;
    confidence: number;
    notes: string;
    fallbackPerServingKcal: number;
    fallbackProteinG: number;
    fallbackCarbsG: number;
    fallbackFatG: number;
  }>;
}

const GEMINI_SCAN_SCHEMA = {
  type: "object",
  properties: {
    plateSummary: {
      type: "string",
      description: "Concise 1-sentence summary of the entire Indian meal or thali.",
    },
    items: {
      type: "array",
      description: "Every distinct Indian food item visible on the plate.",
      items: {
        type: "object",
        properties: {
          dishName: { type: "string" },
          hindiName: { type: "string" },
          estimatedQuantity: { type: "number" },
          estimatedUnit: {
            type: "string",
            description: "katori, piece, plate, cup, glass, or g",
          },
          estimatedGrams: { type: "number" },
          preparationStyle: {
            type: "string",
            enum: ["home", "restaurant", "dhaba"],
          },
          confidence: { type: "number" },
          notes: {
            type: "string",
            description: "Portion cues and visible oil/ghee/butter notes",
          },
          fallbackPerServingKcal: { type: "number" },
          fallbackProteinG: { type: "number" },
          fallbackCarbsG: { type: "number" },
          fallbackFatG: { type: "number" },
        },
        required: [
          "dishName",
          "estimatedQuantity",
          "estimatedUnit",
          "estimatedGrams",
          "preparationStyle",
          "confidence",
          "notes",
          "fallbackPerServingKcal",
          "fallbackProteinG",
          "fallbackCarbsG",
          "fallbackFatG",
        ],
      },
    },
  },
  required: ["plateSummary", "items"],
};

/**
 * Full multi-dish Indian Thali & portion estimation using Google Gemini
 * Interactions API (gemini-helium) with structured JSON output.
 */
export async function analyzeImageWithGemini(
  base64Image: string,
  mimeType: string,
  apiKey: string,
  defaultPrepStyle: PreparationStyle = "home"
): Promise<VisionAnalysisResponse> {
  const start = Date.now();
  const client = new GoogleGenAI({ apiKey });

  const prompt = `You are an expert Indian clinical nutritionist and visual portion estimator.
Analyze this food photo carefully:
1. Identify EVERY distinct Indian dish, bread (roti/naan/paratha count), rice, dal, sabzi, raita, chutney, sweet, or beverage visible on the plate or thali.
2. Estimate realistic Indian household quantities (e.g., 2 pieces chapati, 1 katori dal tadka, 0.5 katori raita) AND total weight in grams.
3. Infer whether the preparation looks "home" (light oil/ghee), "restaurant" (richer gravy/butter), or "dhaba" (extra tadka/ghee/oil). Default to "${defaultPrepStyle}" if uncertain.
4. Provide fallback macro estimates for the total visible portion of each item in case an item is regional or composite.`;

  const interaction = await client.interactions.create({
    model: "gemini-helium",
    input: [
      { type: "text", text: prompt },
      {
        type: "image",
        data: base64Image,
        mime_type: mimeType || "image/jpeg",
      },
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: GEMINI_SCAN_SCHEMA,
    },
    store: false,
  });

  const text = interaction.output_text;
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  const parsed = JSON.parse(text) as GeminiFoodScanResult;
  const items: VisionDetectedItem[] = (parsed.items || []).map((raw) => {
    const hits = searchFoods(raw.dishName, { includeRawIfct: false, limit: 4 });
    const best = hits[0] ?? null;
    const prep = raw.preparationStyle || defaultPrepStyle;

    const calc = best
      ? calculateFoodMacros(best, raw.estimatedQuantity || 1, prep, raw.estimatedGrams)
      : {
          macros: {
            kcal: Math.round(raw.fallbackPerServingKcal || 180),
            proteinG: Math.round((raw.fallbackProteinG || 5) * 10) / 10,
            carbsG: Math.round((raw.fallbackCarbsG || 22) * 10) / 10,
            fatG: Math.round((raw.fallbackFatG || 7) * 10) / 10,
            fiberG: 2,
          },
          grams: Math.round(raw.estimatedGrams || 120),
          servingLabel: `${raw.estimatedQuantity || 1} ${raw.estimatedUnit || "serving"}`,
        };

    return {
      rawLabel: raw.dishName.toLowerCase().replace(/\s+/g, "_"),
      displayName: raw.hindiName ? `${raw.dishName} (${raw.hindiName})` : raw.dishName,
      confidence: Math.min(1, Math.max(0.1, raw.confidence || 0.85)),
      estimatedQuantity: raw.estimatedQuantity || 1,
      estimatedUnit: raw.estimatedUnit || best?.servingUnit || "serving",
      estimatedGrams: calc.grams,
      preparationStyle: prep,
      notes: raw.notes,
      matchedFood: best,
      alternatives: hits.slice(1),
      macros: calc.macros,
    };
  });

  return {
    engine: "gemini-vision",
    modelName: "gemini-helium (Interactions API Structured Output)",
    items,
    plateSummary: parsed.plateSummary,
    processingMs: Date.now() - start,
  };
}

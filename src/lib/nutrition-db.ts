import rawDb from "@/data/indian_nutrition_db.json";
import { calculateFoodMacros } from "./macro-math";
import type { DietPreference, FoodItem } from "./types";

export { calculateFoodMacros };

interface NutritionDatabaseFile {
  meta: {
    totalItems: number;
    sources: Array<{
      name: string;
      repo: string;
      license?: string;
      count?: number;
    }>;
  };
  portions: {
    katori: Record<"small" | "medium" | "large", { ml: number; typical_grams: Record<string, number> }>;
    roti: Record<"small" | "medium" | "large", { grams: number; diameter_cm: number }>;
    rice_cup: { grams_cooked: number };
    glass: { ml: number };
    spoon: { tbsp_ml: number; tsp_ml: number };
  };
  items: FoodItem[];
}

const dbData = rawDb as unknown as NutritionDatabaseFile;

export const NUTRITION_META = dbData.meta;
export const PORTION_STANDARDS = dbData.portions;
export const ALL_FOOD_ITEMS: FoodItem[] = dbData.items;

const FOOD_BY_ID = new Map<string, FoodItem>(
  ALL_FOOD_ITEMS.map((item) => [item.id, item])
);

/**
 * Maps all 46 classes of the open-source Hugging Face ViT model
 * (nitishbheema/vit-indian-food-46) to verified dish records + alternatives.
 */
export const VISION_CLASS_MAP: Record<
  string,
  { displayName: string; primaryId: string; altIds: string[] }
> = {
  aloo_gobi: {
    displayName: "Aloo Gobi (Potato Cauliflower)",
    primaryId: "indb-asc171",
    altIds: ["katori-gobi-paratha", "indb-asc180"],
  },
  aloo_masala: {
    displayName: "Aloo Masala (Spiced Potato Bhaji)",
    primaryId: "indb-bfp150",
    altIds: ["indb-asc214", "indb-bfp242"],
  },
  bhindi_masala: {
    displayName: "Bhindi Masala (Okra Fry)",
    primaryId: "indb-bfp269",
    altIds: ["indb-asc184", "indb-bfp270"],
  },
  biryani: {
    displayName: "Indian Biryani",
    primaryId: "katori-chicken-biryani",
    altIds: ["katori-veg-biryani", "katori-hyderabadi-biryani", "katori-mutton-biryani", "katori-paneer-biryani"],
  },
  burger: {
    displayName: "Burger",
    primaryId: "indb-asc375",
    altIds: ["indb-asc376"],
  },
  chai: {
    displayName: "Masala Chai (Indian Milk Tea)",
    primaryId: "katori-chai",
    altIds: ["indb-asc001"],
  },
  chapati_roti: {
    displayName: "Chapati / Whole Wheat Roti",
    primaryId: "katori-roti",
    altIds: ["indb-asc096", "katori-paratha"],
  },
  chicken_curry: {
    displayName: "Chicken Curry",
    primaryId: "katori-chicken-curry",
    altIds: ["katori-butter-chicken", "katori-chicken-tikka-masala", "katori-chicken-korma"],
  },
  chole: {
    displayName: "Chole / Chana Masala",
    primaryId: "katori-chana-masala",
    altIds: ["katori-chole-bhature"],
  },
  chole_bhature: {
    displayName: "Chole Bhature",
    primaryId: "katori-chole-bhature",
    altIds: ["katori-chana-masala"],
  },
  coconut_chutney: {
    displayName: "Coconut Chutney",
    primaryId: "indb-asc386",
    altIds: ["indb-bfp450"],
  },
  dabeli: {
    displayName: "Kutchi Dabeli",
    primaryId: "curated-dabeli",
    altIds: ["curated-vada-pav", "indb-osr112"],
  },
  dal: {
    displayName: "Dal (Lentil Curry)",
    primaryId: "katori-dal-tadka",
    altIds: ["katori-dal-makhani", "katori-toor-dal", "katori-moong-dal", "katori-masoor-dal"],
  },
  dhokla: {
    displayName: "Khaman Dhokla",
    primaryId: "indb-asc474",
    altIds: ["indb-osr115", "indb-bfp573"],
  },
  dosa: {
    displayName: "Dosa / Masala Dosa",
    primaryId: "katori-masala-dosa",
    altIds: ["katori-dosa", "indb-asc146"],
  },
  dum_aloo: {
    displayName: "Dum Aloo",
    primaryId: "indb-asc214",
    altIds: ["indb-bfp150"],
  },
  fish_curry: {
    displayName: "Indian Fish Curry",
    primaryId: "indb-asc246",
    altIds: ["indb-bfp223"],
  },
  fried_rice: {
    displayName: "Fried Rice / Veg Pulao",
    primaryId: "indb-asc129",
    altIds: ["katori-veg-pulao", "katori-jeera-rice"],
  },
  ghevar: {
    displayName: "Malai Ghevar",
    primaryId: "curated-ghevar",
    altIds: ["katori-jalebi"],
  },
  green_chutney: {
    displayName: "Green Mint-Coriander Chutney",
    primaryId: "indb-osr098",
    altIds: ["indb-osr096"],
  },
  gulab_jamun: {
    displayName: "Gulab Jamun",
    primaryId: "katori-gulab-jamun",
    altIds: ["indb-asc348"],
  },
  idli: {
    displayName: "Steamed Idli",
    primaryId: "katori-idli",
    altIds: ["indb-asc144", "katori-sambar"],
  },
  jalebi: {
    displayName: "Jalebi",
    primaryId: "katori-jalebi",
    altIds: ["katori-gulab-jamun"],
  },
  kathi_roll: {
    displayName: "Kathi Roll",
    primaryId: "curated-kathi-roll",
    altIds: ["katori-paneer-tikka"],
  },
  kebab: {
    displayName: "Tandoori Kebab",
    primaryId: "indb-asc243",
    altIds: ["indb-asc377", "katori-tandoori-chicken"],
  },
  kheer: {
    displayName: "Kheer / Payasam",
    primaryId: "indb-asc282",
    altIds: ["indb-asc283", "indb-osr012"],
  },
  kofta: {
    displayName: "Malai / Paneer Kofta Curry",
    primaryId: "indb-asc200",
    altIds: ["indb-asc198", "indb-bfp246"],
  },
  kulfi: {
    displayName: "Indian Kulfi",
    primaryId: "indb-asc321",
    altIds: ["katori-rasmalai"],
  },
  lassi: {
    displayName: "Lassi / Sweet Yogurt Drink",
    primaryId: "katori-lassi",
    altIds: ["indb-asc021", "indb-asc022"],
  },
  modak: {
    displayName: "Steamed Modak",
    primaryId: "curated-modak",
    altIds: ["katori-ladoo"],
  },
  momos: {
    displayName: "Steamed Momos",
    primaryId: "curated-momos",
    altIds: ["indb-osr112"],
  },
  mutton_curry: {
    displayName: "Mutton Curry",
    primaryId: "indb-asc228",
    altIds: ["indb-asc232", "katori-mutton-biryani"],
  },
  naan: {
    displayName: "Tandoori Naan / Butter Naan",
    primaryId: "katori-butter-naan",
    altIds: ["katori-naan", "katori-garlic-naan"],
  },
  pakora: {
    displayName: "Crispy Pakora / Bhajiya",
    primaryId: "katori-pakora",
    altIds: ["katori-samosa"],
  },
  palak_paneer: {
    displayName: "Palak Paneer",
    primaryId: "katori-palak-paneer",
    altIds: ["indb-asc215", "katori-matar-paneer"],
  },
  paneer_curry: {
    displayName: "Paneer Curry / Butter Masala",
    primaryId: "katori-paneer-butter-masala",
    altIds: ["katori-kadai-paneer", "katori-matar-paneer", "indb-asc195"],
  },
  pani_puri: {
    displayName: "Pani Puri / Golgappa",
    primaryId: "katori-pani-puri",
    altIds: ["indb-osr114"],
  },
  pav_bhaji: {
    displayName: "Pav Bhaji",
    primaryId: "indb-osr112",
    altIds: ["curated-vada-pav"],
  },
  pizza: {
    displayName: "Pizza",
    primaryId: "indb-bfp122",
    altIds: ["indb-asc376"],
  },
  poha: {
    displayName: "Kanda / Veg Poha",
    primaryId: "katori-poha",
    altIds: ["indb-bfp045", "katori-upma"],
  },
  rajma_curry: {
    displayName: "Rajma Masala / Rajma Chawal",
    primaryId: "indb-asc165",
    altIds: ["katori-rajma-chawal"],
  },
  ras_malai: {
    displayName: "Rasmalai",
    primaryId: "katori-rasmalai",
    altIds: ["katori-gulab-jamun"],
  },
  samosa: {
    displayName: "Punjabi Samosa",
    primaryId: "katori-samosa",
    altIds: ["indb-bfp431", "katori-pakora"],
  },
  shahi_paneer: {
    displayName: "Shahi Paneer",
    primaryId: "katori-shahi-paneer",
    altIds: ["katori-paneer-butter-masala", "katori-kadai-paneer"],
  },
  vada_pav: {
    displayName: "Mumbai Vada Pav",
    primaryId: "curated-vada-pav",
    altIds: ["curated-dabeli", "katori-samosa"],
  },
  white_rice: {
    displayName: "Steamed White Rice (Chawal)",
    primaryId: "katori-rice",
    altIds: ["katori-jeera-rice", "katori-veg-pulao"],
  },
  // Extended 80-class & YOLO regional dishes
  aloo_matar: {
    displayName: "Aloo Matar Curry",
    primaryId: "indb-asc190",
    altIds: ["indb-asc171"],
  },
  aloo_methi: {
    displayName: "Aloo Methi",
    primaryId: "indb-asc175",
    altIds: ["indb-asc171"],
  },
  aloo_shimla_mirch: {
    displayName: "Aloo Shimla Mirch",
    primaryId: "indb-asc172",
    altIds: ["indb-asc171"],
  },
  aloo_tikki: {
    displayName: "Aloo Tikki Chaat",
    primaryId: "curated-aloo-tikki",
    altIds: ["katori-samosa"],
  },
  bhatura: {
    displayName: "Bhatura",
    primaryId: "indb-asc143",
    altIds: ["katori-chole-bhature"],
  },
  butter_chicken: {
    displayName: "Butter Chicken (Murgh Makhani)",
    primaryId: "katori-butter-chicken",
    altIds: ["katori-chicken-tikka-masala", "katori-chicken-curry"],
  },
  chicken_tikka: {
    displayName: "Chicken Tikka",
    primaryId: "katori-chicken-tikka",
    altIds: ["katori-tandoori-chicken"],
  },
  chicken_tikka_masala: {
    displayName: "Chicken Tikka Masala",
    primaryId: "katori-chicken-tikka-masala",
    altIds: ["katori-butter-chicken"],
  },
  chana_masala: {
    displayName: "Chana Masala / Chole",
    primaryId: "katori-chana-masala",
    altIds: ["katori-chole-bhature"],
  },
  dal_makhani: {
    displayName: "Dal Makhani",
    primaryId: "katori-dal-makhani",
    altIds: ["katori-dal-tadka"],
  },
  dal_tadka: {
    displayName: "Dal Tadka",
    primaryId: "katori-dal-tadka",
    altIds: ["katori-dal-makhani", "katori-toor-dal"],
  },
  gajar_ka_halwa: {
    displayName: "Gajar Ka Halwa",
    primaryId: "katori-gajar-halwa",
    altIds: ["indb-asc295"],
  },
  kachori: {
    displayName: "Khasta Kachori",
    primaryId: "indb-asc365",
    altIds: ["indb-bfp118", "katori-samosa"],
  },
  kadai_paneer: {
    displayName: "Kadai Paneer",
    primaryId: "katori-kadai-paneer",
    altIds: ["katori-paneer-butter-masala", "katori-shahi-paneer"],
  },
  kadhi_pakoda: {
    displayName: "Kadhi Pakora",
    primaryId: "indb-asc168",
    altIds: ["katori-dal-tadka"],
  },
  karela_bharta: {
    displayName: "Bharwa Karela / Karela Sabzi",
    primaryId: "indb-bfp604",
    altIds: ["indb-bfp269"],
  },
  litti_chokha: {
    displayName: "Litti Chokha",
    primaryId: "curated-litti-chokha",
    altIds: ["katori-roti"],
  },
  daal_baati_churma: {
    displayName: "Dal Baati Churma",
    primaryId: "curated-daal-baati-churma",
    altIds: ["katori-dal-tadka"],
  },
  makki_di_roti_sarson_da_saag: {
    displayName: "Makki di Roti & Sarson da Saag",
    primaryId: "indb-asc217",
    altIds: ["indb-asc150"],
  },
  misi_roti: {
    displayName: "Missi Roti",
    primaryId: "curated-misi-roti",
    altIds: ["katori-roti"],
  },
  misti_doi: {
    displayName: "Mishti Doi",
    primaryId: "curated-misti-doi",
    altIds: ["indb-osr024"],
  },
  mysore_pak: {
    displayName: "Mysore Pak",
    primaryId: "n5k-mysore-pak",
    altIds: ["katori-ladoo"],
  },
  navrattan_korma: {
    displayName: "Navratan Korma",
    primaryId: "n5k-navratan-korma-curry",
    altIds: ["indb-asc195"],
  },
  phirni: {
    displayName: "Phirni",
    primaryId: "indb-asc292",
    altIds: ["indb-asc282"],
  },
  rabri: {
    displayName: "Rabri",
    primaryId: "indb-osr025",
    altIds: ["katori-rasmalai"],
  },
  rasgulla: {
    displayName: "Bengali Rasgulla",
    primaryId: "indb-bfp392",
    altIds: ["katori-gulab-jamun"],
  },
  sandesh: {
    displayName: "Bengali Sandesh",
    primaryId: "curated-sandesh",
    altIds: ["indb-bfp392"],
  },
  kalakand: {
    displayName: "Kalakand",
    primaryId: "curated-kalakand",
    altIds: ["katori-barfi"],
  },
  basundi: {
    displayName: "Basundi",
    primaryId: "curated-basundi",
    altIds: ["indb-osr025"],
  },
  shrikhand: {
    displayName: "Shrikhand",
    primaryId: "indb-osr024",
    altIds: ["curated-misti-doi"],
  },
  sohan_papdi: {
    displayName: "Soan Papdi",
    primaryId: "curated-sohan-papdi",
    altIds: ["katori-barfi"],
  },
  cham_cham: {
    displayName: "Cham Cham",
    primaryId: "curated-cham-cham",
    altIds: ["indb-bfp392"],
  },
  sheera: {
    displayName: "Suji Halwa / Sheera",
    primaryId: "curated-sheera",
    altIds: ["katori-gajar-halwa"],
  },
  sheer_korma: {
    displayName: "Sheer Khurma",
    primaryId: "curated-sheer-korma",
    altIds: ["indb-asc282"],
  },
  double_ka_meetha: {
    displayName: "Double Ka Meetha",
    primaryId: "curated-double-ka-meetha",
    altIds: ["katori-gulab-jamun"],
  },
  imarti: {
    displayName: "Imarti",
    primaryId: "curated-imarti",
    altIds: ["katori-jalebi"],
  },
  kuzhi_paniyaram: {
    displayName: "Kuzhi Paniyaram",
    primaryId: "curated-kuzhi-paniyaram",
    altIds: ["katori-idli"],
  },
  maach_jhol: {
    displayName: "Bengali Macher Jhol",
    primaryId: "n5k-bengali-macher-jhol-rohu",
    altIds: ["indb-bfp223"],
  },
  appam: {
    displayName: "Kerala Appam",
    primaryId: "indb-bfp153",
    altIds: ["katori-dosa"],
  },
  avial: {
    displayName: "Kerala Avial",
    primaryId: "indb-asc219",
    altIds: ["katori-sambar"],
  },
  banana_chips: {
    displayName: "Kerala Banana Chips",
    primaryId: "n5k-banana-chips",
    altIds: ["katori-pakora"],
  },
  puttu: {
    displayName: "Rice Puttu",
    primaryId: "n5k-puttu",
    altIds: ["katori-idli"],
  },
  uttapam: {
    displayName: "Vegetable Uttapam",
    primaryId: "indb-bfp152",
    altIds: ["katori-dosa"],
  },
  vada: {
    displayName: "Medu / Masala Vada",
    primaryId: "indb-asc378",
    altIds: ["katori-idli"],
  },
  sambar: {
    displayName: "South Indian Sambar",
    primaryId: "katori-sambar",
    altIds: ["katori-idli"],
  },
  omelette: {
    displayName: "Masala Omelette",
    primaryId: "n5k-omelette",
    altIds: ["indb-bfp058"],
  },
};

export function getFoodById(id: string): FoodItem | undefined {
  return FOOD_BY_ID.get(id);
}

const HINGLISH_SYNONYMS: Record<string, string[]> = {
  roti: ["chapati", "phulka", "rotis"],
  chawal: ["rice", "bhaat"],
  dahi: ["curd", "yogurt"],
  aloo: ["potato", "alu"],
  gobhi: ["gobi", "cauliflower"],
  palak: ["spinach"],
  matar: ["pea", "peas"],
  chana: ["chole", "chickpea"],
  rajma: ["rajmah", "kidney bean"],
  bhindi: ["okra", "lady finger"],
  pyaz: ["onion"],
  chai: ["tea"],
  paneer: ["cottage cheese"],
  makhan: ["butter"],
  anda: ["egg", "omelette"],
  murgh: ["chicken"],
  gosht: ["mutton", "lamb"],
  maach: ["fish"],
  dosa: ["dosai"],
};

function expandTokens(query: string): string[] {
  const base = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const expanded = new Set<string>(base);
  for (const tok of base) {
    if (HINGLISH_SYNONYMS[tok]) {
      HINGLISH_SYNONYMS[tok].forEach((s) => expanded.add(s));
    }
  }
  return Array.from(expanded);
}

export function searchFoods(
  query: string,
  options?: {
    category?: string;
    diet?: DietPreference;
    includeRawIfct?: boolean;
    limit?: number;
  }
): FoodItem[] {
  const limit = options?.limit ?? 30;
  const diet = options?.diet ?? "all";
  const category = options?.category ?? "All";
  const includeRawIfct = options?.includeRawIfct ?? true;

  const qNorm = query.trim().toLowerCase();
  const tokens = expandTokens(qNorm);

  const scored: Array<{ score: number; item: FoodItem }> = [];

  for (const item of ALL_FOOD_ITEMS) {
    if (!includeRawIfct && item.source === "IFCT 2017 (ICMR-NIN)") continue;
    if (category !== "All" && item.category !== category) continue;

    if (diet === "veg" && item.diet !== "veg") continue;
    if (diet === "egg" && item.diet === "non_veg") continue;
    if (diet === "jain") {
      if (item.diet !== "veg") continue;
      const lower = item.name.toLowerCase();
      if (/\b(onion|garlic|potato|aloo|ginger|carrot|beet|radish)\b/.test(lower)) {
        continue;
      }
    }

    if (!qNorm) {
      // Prioritize Katori & curated cooked dishes when query is empty
      const baseScore =
        item.source === "Katori / USDA-IFCT"
          ? 100
          : item.source === "Curated IFCT-Recipe"
          ? 90
          : item.source === "Anuvaad INDB 2024"
          ? 50
          : 10;
      scored.push({ score: baseScore, item });
      continue;
    }

    const nameLower = item.name.toLowerCase();
    const hindiLower = (item.hindiName || "").toLowerCase();
    const aliasText = (item.aliases || []).join(" ").toLowerCase();
    let score = 0;

    if (nameLower === qNorm) score += 200;
    else if (nameLower.startsWith(qNorm)) score += 120;
    else if (nameLower.includes(qNorm)) score += 75;
    if (hindiLower && hindiLower.includes(qNorm)) score += 90;
    if (aliasText && aliasText.includes(qNorm)) score += 70;

    let tokenHits = 0;
    for (const tok of tokens) {
      if (nameLower.includes(tok)) {
        score += 24;
        tokenHits++;
      } else if (hindiLower.includes(tok)) {
        score += 20;
        tokenHits++;
      } else if (aliasText.includes(tok)) {
        score += 18;
        tokenHits++;
      }
    }

    if (score === 0) continue;
    if (tokenHits >= tokens.length && tokens.length > 0) score += 30;

    // Boost cooked Indian household dishes over raw ingredients
    if (item.source === "Katori / USDA-IFCT") score += 28;
    else if (item.source === "Curated IFCT-Recipe") score += 24;
    else if (item.source === "Anuvaad INDB 2024") score += 12;
    else if (item.source === "Indian Food Nutrition 5K") score += 10;

    scored.push({ score, item });
  }

  scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return scored.slice(0, limit).map((s) => s.item);
}

export function resolveVisionClass(rawLabel: string): {
  displayName: string;
  matchedFood: FoodItem | null;
  alternatives: FoodItem[];
} {
  const mapped = VISION_CLASS_MAP[rawLabel];
  if (mapped) {
    const primary = getFoodById(mapped.primaryId) ?? null;
    const alts = mapped.altIds
      .map((id) => getFoodById(id))
      .filter((x): x is FoodItem => Boolean(x));
    return {
      displayName: mapped.displayName,
      matchedFood: primary,
      alternatives: alts,
    };
  }

  const hits = searchFoods(rawLabel.replace(/_/g, " "), {
    includeRawIfct: false,
    limit: 4,
  });
  return {
    displayName: rawLabel
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase()),
    matchedFood: hits[0] ?? null,
    alternatives: hits.slice(1),
  };
}

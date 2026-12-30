import type {
  ActivityLevel,
  DailyTargets,
  Gender,
  MacroPreset,
  MealSlot,
  UserProfile,
  WeightGoal,
} from "./types";

export const ACTIVITY_CONFIG: Record<
  ActivityLevel,
  { label: string; shortLabel: string; description: string; multiplier: number }
> = {
  sedentary: {
    label: "Sedentary (Desk / Minimal Movement)",
    shortLabel: "Sedentary",
    description: "Office work, < 4,000 steps/day",
    multiplier: 1.2,
  },
  light: {
    label: "Lightly Active (1-3 workouts/wk)",
    shortLabel: "Light",
    description: "Daily walks or 1-3 light sessions",
    multiplier: 1.375,
  },
  moderate: {
    label: "Moderately Active (3-5 workouts/wk)",
    shortLabel: "Moderate",
    description: "Regular gym, yoga, or sports",
    multiplier: 1.55,
  },
  active: {
    label: "Very Active (6-7 workouts/wk)",
    shortLabel: "Active",
    description: "Intense training almost every day",
    multiplier: 1.725,
  },
  very_active: {
    label: "Athlete / Physical Labor",
    shortLabel: "Athlete",
    description: "Two-a-day workouts or heavy manual job",
    multiplier: 1.9,
  },
};

export const GOAL_CONFIG: Record<
  WeightGoal,
  { label: string; shortLabel: string; calorieDelta: number; weeklyChangeKg: number }
> = {
  cut: {
    label: "Fat Loss (-0.5 kg / week)",
    shortLabel: "Fat Loss",
    calorieDelta: -500,
    weeklyChangeKg: -0.5,
  },
  mild_cut: {
    label: "Gentle Cut (-0.25 kg / week)",
    shortLabel: "Mild Cut",
    calorieDelta: -250,
    weeklyChangeKg: -0.25,
  },
  maintain: {
    label: "Maintain Weight",
    shortLabel: "Maintain",
    calorieDelta: 0,
    weeklyChangeKg: 0,
  },
  mild_bulk: {
    label: "Lean Gain (+0.25 kg / week)",
    shortLabel: "Lean Gain",
    calorieDelta: 250,
    weeklyChangeKg: 0.25,
  },
  bulk: {
    label: "Muscle Bulk (+0.5 kg / week)",
    shortLabel: "Bulk",
    calorieDelta: 500,
    weeklyChangeKg: 0.5,
  },
};

export const MACRO_PRESET_CONFIG: Record<
  MacroPreset,
  {
    label: string;
    description: string;
    proteinPct: number;
    carbsPct: number;
    fatPct: number;
  }
> = {
  balanced_indian: {
    label: "ICMR-NIN Balanced Indian",
    description: "Traditional roti-dal-sabzi friendly split (20P / 52C / 28F)",
    proteinPct: 0.2,
    carbsPct: 0.52,
    fatPct: 0.28,
  },
  high_protein: {
    label: "High Protein Desi",
    description: "Fat-loss & muscle retention focus (30P / 42C / 28F)",
    proteinPct: 0.3,
    carbsPct: 0.42,
    fatPct: 0.28,
  },
  low_carb: {
    label: "Moderate Low-Carb",
    description: "Lower rice/roti glycemic load (28P / 32C / 40F)",
    proteinPct: 0.28,
    carbsPct: 0.32,
    fatPct: 0.4,
  },
  athletic: {
    label: "Performance & Endurance",
    description: "Higher carb fuel for heavy training (25P / 50C / 25F)",
    proteinPct: 0.25,
    carbsPct: 0.5,
    fatPct: 0.25,
  },
};

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: "Aarav",
  weightKg: 72,
  heightCm: 173,
  age: 26,
  gender: "male",
  activityLevel: "moderate",
  goal: "mild_cut",
  macroPreset: "high_protein",
  dietPreference: "all",
  unitSystem: "metric",
};

export function calculateBmr(
  weightKg: number,
  heightCm: number,
  age: number,
  gender: Gender
): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return gender === "male" ? base + 5 : base - 161;
}

/**
 * Computes comprehensive Indian & global anthropometric and calorie targets
 * directly from the user's weight, height, age, gender, activity, and goal.
 */
export function calculateDailyTargets(profile: UserProfile): DailyTargets {
  const safeWeight = Math.max(30, Math.min(250, profile.weightKg || 70));
  const safeHeight = Math.max(100, Math.min(240, profile.heightCm || 170));
  const safeAge = Math.max(14, Math.min(100, profile.age || 25));

  const bmrRaw = calculateBmr(safeWeight, safeHeight, safeAge, profile.gender);
  const multiplier = ACTIVITY_CONFIG[profile.activityLevel]?.multiplier ?? 1.55;
  const tdeeRaw = bmrRaw * multiplier;

  const goalCfg = GOAL_CONFIG[profile.goal] ?? GOAL_CONFIG.maintain;
  const rawTarget = tdeeRaw + goalCfg.calorieDelta;
  const safeFloor = profile.gender === "male" ? 1500 : 1200;
  const floorApplied = rawTarget < safeFloor;
  const targetCalories = Math.round(Math.max(safeFloor, rawTarget));

  const heightM = safeHeight / 100;
  const bmi = Math.round((safeWeight / (heightM * heightM)) * 10) / 10;

  // Consensus BMI cutoffs for Asian Indians (Ministry of Health / ICMR)
  let bmiCategoryIndia: DailyTargets["bmiCategoryIndia"];
  if (bmi < 18.5) {
    bmiCategoryIndia = { label: "Underweight", tone: "underweight", range: "< 18.5" };
  } else if (bmi < 23.0) {
    bmiCategoryIndia = { label: "Healthy (Indian Norm)", tone: "normal", range: "18.5 - 22.9" };
  } else if (bmi < 25.0) {
    bmiCategoryIndia = { label: "Overweight (At-Risk)", tone: "overweight", range: "23.0 - 24.9" };
  } else {
    bmiCategoryIndia = { label: "Obese (Indian Cutoff)", tone: "obese", range: ">= 25.0" };
  }

  let bmiCategoryGlobal = "Normal";
  if (bmi < 18.5) bmiCategoryGlobal = "Underweight";
  else if (bmi < 25.0) bmiCategoryGlobal = "Normal";
  else if (bmi < 30.0) bmiCategoryGlobal = "Overweight";
  else bmiCategoryGlobal = "Obese";

  // Healthy weight range using Indian consensus BMI 18.5 - 22.9
  const healthyWeightRangeKg: [number, number] = [
    Math.round(18.5 * heightM * heightM * 10) / 10,
    Math.round(22.9 * heightM * heightM * 10) / 10,
  ];

  const preset = MACRO_PRESET_CONFIG[profile.macroPreset] ?? MACRO_PRESET_CONFIG.balanced_indian;
  const proteinG = Math.round((targetCalories * preset.proteinPct) / 4);
  const carbsG = Math.round((targetCalories * preset.carbsPct) / 4);
  const fatG = Math.round((targetCalories * preset.fatPct) / 9);
  // ICMR-NIN recommends ~14g fiber per 1,000 kcal (minimum ~25g)
  const fiberG = Math.max(25, Math.round((targetCalories / 1000) * 14));

  // Hydration target: ~35 ml per kg body weight
  const waterMl = Math.round((safeWeight * 35) / 50) * 50;
  const waterGlasses = Math.round(waterMl / 250);

  const mealBudgets: Record<MealSlot, number> = {
    breakfast: Math.round(targetCalories * 0.25),
    lunch: Math.round(targetCalories * 0.35),
    snack: Math.round(targetCalories * 0.15),
    dinner: Math.round(
      targetCalories -
        Math.round(targetCalories * 0.25) -
        Math.round(targetCalories * 0.35) -
        Math.round(targetCalories * 0.15)
    ),
  };

  return {
    bmr: Math.round(bmrRaw),
    tdee: Math.round(tdeeRaw),
    targetCalories,
    calorieDelta: targetCalories - Math.round(tdeeRaw),
    weeklyChangeKg: Math.round(((targetCalories - tdeeRaw) * 7) / 7700 * 100) / 100,
    bmi,
    bmiCategoryIndia,
    bmiCategoryGlobal,
    healthyWeightRangeKg,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    waterMl,
    waterGlasses,
    mealBudgets,
    floorApplied,
  };
}

export function kgToLbs(kg: number): number {
  return Math.round(kg * 2.20462 * 10) / 10;
}

export function lbsToKg(lbs: number): number {
  return Math.round((lbs / 2.20462) * 10) / 10;
}

export function cmToFtIn(cm: number): { feet: number; inches: number } {
  const totalInches = Math.round(cm / 2.54);
  return {
    feet: Math.floor(totalInches / 12),
    inches: totalInches % 12,
  };
}

export function ftInToCm(feet: number, inches: number): number {
  return Math.round((feet * 12 + inches) * 2.54 * 10) / 10;
}

/**
 * Estimates energy expenditure using the Compendium of Physical Activities:
 * kcal = MET × bodyWeightKg × (durationMins / 60).
 */
export function calculateExerciseBurnKcal(
  met: number,
  bodyWeightKg: number,
  durationMins: number
): number {
  const safeMet = Math.max(1, met || 3.5);
  const safeWeight = Math.max(30, Math.min(250, bodyWeightKg || 70));
  const safeMins = Math.max(1, Math.min(600, durationMins || 15));
  return Math.round(safeMet * safeWeight * (safeMins / 60));
}

export function estimateStrengthMinutes(sets: number, reps: number): number {
  const safeSets = Math.max(1, sets || 3);
  const safeReps = Math.max(1, reps || 10);
  // Roughly ~3s per rep + 90s set setup/rest
  return Math.max(5, Math.round(safeSets * ((safeReps * 3) / 60 + 1.8)));
}

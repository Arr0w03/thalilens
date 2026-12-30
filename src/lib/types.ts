export type Gender = "male" | "female";

export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "very_active";

export type WeightGoal =
  | "cut"
  | "mild_cut"
  | "maintain"
  | "mild_bulk"
  | "bulk";

export type MacroPreset =
  | "balanced_indian"
  | "high_protein"
  | "low_carb"
  | "athletic";

export type DietPreference = "all" | "veg" | "egg" | "jain";

export type UnitSystem = "metric" | "imperial";

export type PreparationStyle = "home" | "restaurant" | "dhaba";

export type MealSlot = "breakfast" | "lunch" | "snack" | "dinner";

export interface MacroProfile {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG?: number;
}

export interface PreparationVariant {
  servingLabel: string;
  servingGrams: number;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}

export interface FoodMicronutrients {
  calciumMg?: number;
  ironMg?: number;
  sodiumMg?: number;
  potassiumMg?: number;
  sugarG?: number;
  vitCMg?: number;
}

export interface FoodItem {
  id: string;
  indbCode?: string;
  name: string;
  hindiName: string;
  aliases?: string[];
  category: string;
  diet: "veg" | "egg" | "non_veg";
  source: string;
  servingUnit: string;
  servingLabel: string;
  servingGrams: number;
  multiServings?: Array<{ id: string; label: string; amount: number }>;
  per100g: MacroProfile;
  perServing: MacroProfile;
  variants?: Partial<Record<PreparationStyle, PreparationVariant>>;
  micronutrients?: FoodMicronutrients;
}

export interface UserProfile {
  name: string;
  weightKg: number;
  heightCm: number;
  age: number;
  gender: Gender;
  activityLevel: ActivityLevel;
  goal: WeightGoal;
  macroPreset: MacroPreset;
  dietPreference: DietPreference;
  unitSystem: UnitSystem;
}

export interface DailyTargets {
  bmr: number;
  tdee: number;
  targetCalories: number;
  calorieDelta: number;
  weeklyChangeKg: number;
  bmi: number;
  bmiCategoryIndia: {
    label: string;
    tone: "underweight" | "normal" | "overweight" | "obese";
    range: string;
  };
  bmiCategoryGlobal: string;
  healthyWeightRangeKg: [number, number];
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterMl: number;
  waterGlasses: number;
  mealBudgets: Record<MealSlot, number>;
  floorApplied: boolean;
}

export interface LoggedFoodEntry {
  id: string;
  dateKey: string;
  timestamp: string;
  mealSlot: MealSlot;
  foodId: string;
  foodName: string;
  hindiName?: string;
  preparationStyle: PreparationStyle;
  quantity: number;
  servingUnit: string;
  servingLabel: string;
  grams: number;
  macros: MacroProfile;
  source: "vision-onnx" | "vision-gemini" | "text-parser" | "manual";
  confidence?: number;
  notes?: string;
  imagePreview?: string;
}

export interface VisionDetectedItem {
  rawLabel: string;
  displayName: string;
  confidence: number;
  estimatedQuantity: number;
  estimatedUnit: string;
  estimatedGrams: number;
  preparationStyle: PreparationStyle;
  notes?: string;
  matchedFood: FoodItem | null;
  alternatives: FoodItem[];
  macros: MacroProfile;
  box?: [number, number, number, number];
}

export interface VisionAnalysisResponse {
  engine: "onnx-vit" | "gemini-vision";
  modelName: string;
  items: VisionDetectedItem[];
  rawTopPredictions?: Array<{
    label: string;
    displayName: string;
    confidence: number;
  }>;
  plateSummary?: string;
  processingMs: number;
}

export type ExerciseCategory =
  | "strength"
  | "cardio"
  | "indian_traditional"
  | "sports"
  | "stretching"
  | "plyometrics"
  | "powerlifting"
  | "olympic weightlifting"
  | "strongman";

export interface ExerciseItem {
  id: string;
  name: string;
  category: ExerciseCategory;
  level: string;
  equipment: string;
  force: string | null;
  mechanic: string | null;
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  images: string[];
  met: number;
  defaultMinutes: number;
  defaultSets: number;
  defaultReps: number;
  source: string;
}

export interface WorkoutEntry {
  id: string;
  dateKey: string;
  timestamp: string;
  exerciseId: string;
  exerciseName: string;
  category: ExerciseCategory;
  primaryMuscle: string;
  equipment: string;
  met: number;
  durationMins: number;
  sets: number;
  reps: number;
  weightLiftedKg: number;
  caloriesBurned: number;
  source: string;
  notes?: string;
}

export interface WeightCheckIn {
  dateKey: string;
  weightKg: number;
  note?: string;
}

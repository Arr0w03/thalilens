import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  ActivityLevel,
  DietPreference,
  ExerciseCategory,
  Gender,
  LoggedFoodEntry,
  MacroPreset,
  MealSlot,
  PreparationStyle,
  UnitSystem,
  UserProfile,
  WeightCheckIn,
  WeightGoal,
  WorkoutEntry,
} from "./types";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_KEY);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

export interface CloudWorkspaceSnapshot {
  profile: UserProfile | null;
  entries: LoggedFoodEntry[];
  workouts: WorkoutEntry[];
  weightHistory: WeightCheckIn[];
  waterByDate: Record<string, number>;
}

export async function fetchCloudWorkspace(
  userId: string
): Promise<CloudWorkspaceSnapshot | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;

  const [profRes, foodRes, wrkRes, wtRes, watRes] = await Promise.all([
    sb.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
    sb
      .from("food_logs")
      .select("*")
      .eq("user_id", userId)
      .order("date_key", { ascending: false })
      .limit(500),
    sb
      .from("workout_logs")
      .select("*")
      .eq("user_id", userId)
      .order("date_key", { ascending: false })
      .limit(500),
    sb
      .from("weight_checkins")
      .select("*")
      .eq("user_id", userId)
      .order("date_key", { ascending: true })
      .limit(365),
    sb.from("water_logs").select("*").eq("user_id", userId).limit(120),
  ]);

  const profile: UserProfile | null = profRes.data
    ? {
        name: String(profRes.data.name || "Aarav"),
        weightKg: Number(profRes.data.weight_kg),
        heightCm: Number(profRes.data.height_cm),
        age: Number(profRes.data.age),
        gender: profRes.data.gender as Gender,
        activityLevel: profRes.data.activity_level as ActivityLevel,
        goal: profRes.data.goal as WeightGoal,
        macroPreset: profRes.data.macro_preset as MacroPreset,
        dietPreference: profRes.data.diet_preference as DietPreference,
        unitSystem: profRes.data.unit_system as UnitSystem,
      }
    : null;

  const entries: LoggedFoodEntry[] = (foodRes.data || []).map((row) => ({
    id: String(row.client_id),
    dateKey: String(row.date_key),
    timestamp: String(row.logged_at),
    mealSlot: row.meal_slot as MealSlot,
    foodId: String(row.food_id),
    foodName: String(row.food_name),
    hindiName: row.hindi_name ? String(row.hindi_name) : undefined,
    preparationStyle: row.preparation_style as PreparationStyle,
    quantity: Number(row.quantity),
    servingUnit: String(row.serving_unit),
    servingLabel: String(row.serving_label),
    grams: Number(row.grams),
    macros: {
      kcal: Number(row.kcal),
      proteinG: Number(row.protein_g),
      carbsG: Number(row.carbs_g),
      fatG: Number(row.fat_g),
      fiberG: Number(row.fiber_g),
    },
    source: (row.source || "manual") as LoggedFoodEntry["source"],
    confidence: row.confidence != null ? Number(row.confidence) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
  }));

  const workouts: WorkoutEntry[] = (wrkRes.data || []).map((row) => ({
    id: String(row.client_id),
    dateKey: String(row.date_key),
    timestamp: String(row.logged_at),
    exerciseId: String(row.exercise_id),
    exerciseName: String(row.exercise_name),
    category: row.category as ExerciseCategory,
    primaryMuscle: String(row.primary_muscle),
    equipment: String(row.equipment),
    met: Number(row.met),
    durationMins: Number(row.duration_mins),
    sets: Number(row.sets),
    reps: Number(row.reps),
    weightLiftedKg: Number(row.weight_lifted_kg),
    caloriesBurned: Number(row.calories_burned),
    source: String(row.source),
    notes: row.notes ? String(row.notes) : undefined,
  }));

  const weightHistory: WeightCheckIn[] = (wtRes.data || []).map((row) => ({
    dateKey: String(row.date_key),
    weightKg: Number(row.weight_kg),
    note: row.note ? String(row.note) : undefined,
  }));

  const waterByDate: Record<string, number> = {};
  for (const row of watRes.data || []) {
    waterByDate[String(row.date_key)] = Number(row.glasses);
  }

  return { profile, entries, workouts, weightHistory, waterByDate };
}

export async function syncProfileCloud(
  userId: string,
  profile: UserProfile
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from("profiles").upsert(
    {
      user_id: userId,
      name: profile.name,
      weight_kg: profile.weightKg,
      height_cm: profile.heightCm,
      age: profile.age,
      gender: profile.gender,
      activity_level: profile.activityLevel,
      goal: profile.goal,
      macro_preset: profile.macroPreset,
      diet_preference: profile.dietPreference,
      unit_system: profile.unitSystem,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
}

export async function upsertFoodLogsCloud(
  userId: string,
  items: LoggedFoodEntry[]
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || items.length === 0) return;
  const rows = items.map((e) => ({
    user_id: userId,
    client_id: e.id,
    date_key: e.dateKey,
    logged_at: e.timestamp,
    meal_slot: e.mealSlot,
    food_id: e.foodId,
    food_name: e.foodName,
    hindi_name: e.hindiName ?? null,
    preparation_style: e.preparationStyle,
    quantity: e.quantity,
    serving_unit: e.servingUnit,
    serving_label: e.servingLabel,
    grams: e.grams,
    kcal: e.macros.kcal,
    protein_g: e.macros.proteinG,
    carbs_g: e.macros.carbsG,
    fat_g: e.macros.fatG,
    fiber_g: e.macros.fiberG,
    source: e.source,
    confidence: e.confidence ?? null,
    notes: e.notes ?? null,
  }));
  await sb.from("food_logs").upsert(rows, { onConflict: "user_id,client_id" });
}

export async function deleteFoodLogCloud(
  userId: string,
  clientId: string
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb
    .from("food_logs")
    .delete()
    .eq("user_id", userId)
    .eq("client_id", clientId);
}

export async function upsertWorkoutsCloud(
  userId: string,
  items: WorkoutEntry[]
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb || items.length === 0) return;
  const rows = items.map((w) => ({
    user_id: userId,
    client_id: w.id,
    date_key: w.dateKey,
    logged_at: w.timestamp,
    exercise_id: w.exerciseId,
    exercise_name: w.exerciseName,
    category: w.category,
    primary_muscle: w.primaryMuscle,
    equipment: w.equipment,
    met: w.met,
    duration_mins: w.durationMins,
    sets: w.sets,
    reps: w.reps,
    weight_lifted_kg: w.weightLiftedKg,
    calories_burned: w.caloriesBurned,
    source: w.source,
    notes: w.notes ?? null,
  }));
  await sb
    .from("workout_logs")
    .upsert(rows, { onConflict: "user_id,client_id" });
}

export async function deleteWorkoutCloud(
  userId: string,
  clientId: string
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb
    .from("workout_logs")
    .delete()
    .eq("user_id", userId)
    .eq("client_id", clientId);
}

export async function upsertWeightCheckInCloud(
  userId: string,
  checkIn: WeightCheckIn
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from("weight_checkins").upsert(
    {
      user_id: userId,
      date_key: checkIn.dateKey,
      weight_kg: checkIn.weightKg,
      note: checkIn.note ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,date_key" }
  );
}

export async function upsertWaterCloud(
  userId: string,
  dateKey: string,
  glasses: number
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.from("water_logs").upsert(
    {
      user_id: userId,
      date_key: dateKey,
      glasses,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,date_key" }
  );
}

"use client";

import dynamic from "next/dynamic";
import React, { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Command,
  Database,
  Dumbbell,
  MessageSquareText,
  Moon,
  Scale,
  Settings,
  Sun,
  UserRound,
  UtensilsCrossed,
} from "lucide-react";
import {
  calculateDailyTargets,
  calculateExerciseBurnKcal,
  DEFAULT_USER_PROFILE,
} from "@/lib/calorie-engine";
import {
  deleteFoodLogCloud,
  deleteWorkoutCloud,
  fetchCloudWorkspace,
  getSupabaseClient,
  syncProfileCloud,
  upsertFoodLogsCloud,
  upsertWaterCloud,
  upsertWeightCheckInCloud,
  upsertWorkoutsCloud,
} from "@/lib/supabase";
import { useLocalStorageState } from "@/lib/use-local-storage";
import { CalorieRing } from "@/components/CalorieRing";
import { FoodScanner } from "@/components/FoodScanner";
import type { PaletteCommand } from "@/components/CommandPalette";
import type {
  LoggedFoodEntry,
  MacroProfile,
  MealSlot,
  UserProfile,
  WeightCheckIn,
  WorkoutEntry,
} from "@/lib/types";

const CommandPalette = dynamic(
  () => import("@/components/CommandPalette").then((m) => m.CommandPalette),
  { ssr: false }
);
const MealTimeline = dynamic(
  () => import("@/components/MealTimeline").then((m) => m.MealTimeline),
  { ssr: false }
);
const FoodExplorer = dynamic(
  () => import("@/components/FoodExplorer").then((m) => m.FoodExplorer),
  { ssr: false }
);
const FitnessTracker = dynamic(
  () => import("@/components/FitnessTracker").then((m) => m.FitnessTracker),
  { ssr: false }
);
const ProgressProfileView = dynamic(
  () => import("@/components/ProgressProfileView").then((m) => m.ProgressProfileView),
  { ssr: false }
);
const SupabaseSyncModal = dynamic(
  () => import("@/components/SupabaseSyncModal").then((m) => m.SupabaseSyncModal),
  { ssr: false }
);
const SettingsModal = dynamic(
  () => import("@/components/SettingsModal").then((m) => m.SettingsModal),
  { ssr: false }
);

type PrimaryMode = "food" | "fitness" | "profile";
type FoodSubMode = "scan" | "meals" | "foods";

interface TrackerShellProps {
  totalFoods: number;
  totalRecipes: number;
  totalExercises: number;
  onnxReady: boolean;
  ensembleModels: number;
  unifiedClasses: number;
  yoloReady: boolean;
  geminiServerConfigured: boolean;
  supabaseConfigured: boolean;
}

const STORAGE_KEYS = {
  profile: "thalilens_profile_v1",
  entries: "thalilens_entries_v1",
  workouts: "thalilens_workouts_v1",
  weights: "thalilens_weight_history_v1",
  water: "thalilens_water_v1",
  apiKey: "thalilens_gemini_key",
  theme: "thalilens_theme",
};

const EMPTY_ENTRIES: LoggedFoodEntry[] = [];
const EMPTY_WORKOUTS: WorkoutEntry[] = [];
const EMPTY_WEIGHTS: WeightCheckIn[] = [];
const EMPTY_WATER: Record<string, number> = {};

function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 10);
}

const MODE_NAV: Array<{
  id: PrimaryMode;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "food", label: "Food", shortLabel: "Food", icon: UtensilsCrossed },
  { id: "fitness", label: "Fitness", shortLabel: "Fitness", icon: Dumbbell },
  { id: "profile", label: "Profile", shortLabel: "Profile", icon: UserRound },
];

export function TrackerShell({
  totalFoods,
  totalRecipes,
  totalExercises,
  unifiedClasses,
  geminiServerConfigured,
  supabaseConfigured,
}: TrackerShellProps) {
  const [mode, setMode] = useState<PrimaryMode>("food");
  const [foodSubMode, setFoodSubMode] = useState<FoodSubMode>("scan");

  const [profile, setProfile] = useLocalStorageState<UserProfile>(
    STORAGE_KEYS.profile,
    DEFAULT_USER_PROFILE
  );
  const [entries, setEntries] = useLocalStorageState<LoggedFoodEntry[]>(
    STORAGE_KEYS.entries,
    EMPTY_ENTRIES
  );
  const [workouts, setWorkouts] = useLocalStorageState<WorkoutEntry[]>(
    STORAGE_KEYS.workouts,
    EMPTY_WORKOUTS
  );
  const [weightHistory, setWeightHistory] = useLocalStorageState<WeightCheckIn[]>(
    STORAGE_KEYS.weights,
    EMPTY_WEIGHTS
  );
  const [waterByDate, setWaterByDate] = useLocalStorageState<Record<string, number>>(
    STORAGE_KEYS.water,
    EMPTY_WATER
  );
  const [geminiApiKey, setGeminiApiKey] = useLocalStorageState<string>(
    STORAGE_KEYS.apiKey,
    ""
  );
  const [darkMode, setDarkMode] = useLocalStorageState<boolean>(
    STORAGE_KEYS.theme,
    false
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [activeMealSlot, setActiveMealSlot] = useState<MealSlot>("lunch");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudEmail, setCloudEmail] = useState<string | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pullFromCloud = useCallback(
    async (uid: string) => {
      setCloudSyncing(true);
      try {
        const snap = await fetchCloudWorkspace(uid);
        if (!snap) return;
        if (snap.profile) setProfile(snap.profile);
        if (snap.entries.length > 0) setEntries(snap.entries);
        if (snap.workouts.length > 0) setWorkouts(snap.workouts);
        if (snap.weightHistory.length > 0) setWeightHistory(snap.weightHistory);
        if (Object.keys(snap.waterByDate).length > 0) {
          setWaterByDate((prev) => ({ ...prev, ...snap.waterByDate }));
        }
        setLastSyncedAt(new Date().toISOString());
      } finally {
        setCloudSyncing(false);
      }
    },
    [setProfile, setEntries, setWorkouts, setWeightHistory, setWaterByDate]
  );

  const pushAllToCloud = useCallback(
    async (uid: string) => {
      setCloudSyncing(true);
      try {
        await Promise.all([
          syncProfileCloud(uid, profile),
          upsertFoodLogsCloud(uid, entries),
          upsertWorkoutsCloud(uid, workouts),
          ...weightHistory.map((w) => upsertWeightCheckInCloud(uid, w)),
          ...Object.entries(waterByDate).map(([d, g]) =>
            upsertWaterCloud(uid, d, g)
          ),
        ]);
        setLastSyncedAt(new Date().toISOString());
      } finally {
        setCloudSyncing(false);
      }
    },
    [profile, entries, workouts, weightHistory, waterByDate]
  );

  useEffect(() => {
    const sb = getSupabaseClient();
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (user) {
        setCloudUserId(user.id);
        setCloudEmail(user.email || user.id.slice(0, 8));
        void pullFromCloud(user.id);
      }
    });
    const { data: sub } = sb.auth.onAuthStateChange((_ev, session) => {
      const user = session?.user;
      if (user) {
        setCloudUserId(user.id);
        setCloudEmail(user.email || user.id.slice(0, 8));
        void pullFromCloud(user.id);
      } else {
        setCloudUserId(null);
        setCloudEmail(null);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [pullFromCloud]);

  const toggleTheme = () => {
    setDarkMode((prev) => !prev);
  };

  const updateProfileWithSync = (
    updater: UserProfile | ((prev: UserProfile) => UserProfile)
  ) => {
    setProfile((prev) => {
      const next =
        typeof updater === "function"
          ? (updater as (p: UserProfile) => UserProfile)(prev)
          : updater;
      if (cloudUserId) {
        void syncProfileCloud(cloudUserId, next);
      }
      return next;
    });
  };

  const targets = useMemo(() => calculateDailyTargets(profile), [profile]);

  const dayEntries = useMemo(
    () => entries.filter((e) => e.dateKey === selectedDate),
    [entries, selectedDate]
  );

  const dayWorkouts = useMemo(
    () => workouts.filter((w) => w.dateKey === selectedDate),
    [workouts, selectedDate]
  );

  const consumed = useMemo<MacroProfile>(() => {
    return dayEntries.reduce(
      (acc, e) => ({
        kcal: acc.kcal + e.macros.kcal,
        proteinG: Math.round((acc.proteinG + e.macros.proteinG) * 10) / 10,
        carbsG: Math.round((acc.carbsG + e.macros.carbsG) * 10) / 10,
        fatG: Math.round((acc.fatG + e.macros.fatG) * 10) / 10,
        fiberG: Math.round((acc.fiberG + e.macros.fiberG) * 10) / 10,
      }),
      { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }
    );
  }, [dayEntries]);

  const exerciseBurnKcal = useMemo(
    () => dayWorkouts.reduce((acc, w) => acc + w.caloriesBurned, 0),
    [dayWorkouts]
  );

  const handleLogEntries = (
    newItems: Array<Omit<LoggedFoodEntry, "id" | "dateKey" | "timestamp">>
  ) => {
    const stamp = new Date().toISOString();
    const mapped: LoggedFoodEntry[] = newItems.map((item, idx) => ({
      ...item,
      id: `entry-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      dateKey: selectedDate,
      timestamp: stamp,
    }));
    setEntries((prev) => [...mapped, ...prev]);
    if (cloudUserId) void upsertFoodLogsCloud(cloudUserId, mapped);
    const totalAdded = mapped.reduce((a, m) => a + m.macros.kcal, 0);
    setToastMsg(
      `Logged ${mapped.length} item${mapped.length > 1 ? "s" : ""} (+${Math.round(totalAdded)} kcal) to ${activeMealSlot}`
    );
    setTimeout(() => setToastMsg(null), 2600);
  };

  const handleUpdateQuantity = (id: string, delta: number) => {
    setEntries((prev) =>
      prev.flatMap((e) => {
        if (e.id !== id) return [e];
        const nextQty = Math.round((e.quantity + delta) * 10) / 10;
        if (nextQty <= 0) {
          if (cloudUserId) void deleteFoodLogCloud(cloudUserId, id);
          return [];
        }
        const ratio = nextQty / Math.max(0.1, e.quantity);
        const updated: LoggedFoodEntry = {
          ...e,
          quantity: nextQty,
          grams: Math.round(e.grams * ratio),
          servingLabel: `${nextQty} × ${e.servingUnit} (${Math.round(e.grams * ratio)} g)`,
          macros: {
            kcal: Math.round(e.macros.kcal * ratio),
            proteinG: Math.round(e.macros.proteinG * ratio * 10) / 10,
            carbsG: Math.round(e.macros.carbsG * ratio * 10) / 10,
            fatG: Math.round(e.macros.fatG * ratio * 10) / 10,
            fiberG: Math.round(e.macros.fiberG * ratio * 10) / 10,
          },
        };
        if (cloudUserId) void upsertFoodLogsCloud(cloudUserId, [updated]);
        return [updated];
      })
    );
  };

  const handleRemoveEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    if (cloudUserId) void deleteFoodLogCloud(cloudUserId, id);
  };

  const handleLogWorkout = (
    item: Omit<WorkoutEntry, "id" | "dateKey" | "timestamp">
  ) => {
    const stamp = new Date().toISOString();
    const newWorkout: WorkoutEntry = {
      ...item,
      id: `wrk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      dateKey: selectedDate,
      timestamp: stamp,
    };
    setWorkouts((prev) => [newWorkout, ...prev]);
    if (cloudUserId) void upsertWorkoutsCloud(cloudUserId, [newWorkout]);
  };

  const handleUpdateWorkout = (id: string, deltaMins: number) => {
    setWorkouts((prev) =>
      prev.flatMap((w) => {
        if (w.id !== id) return [w];
        const nextMins = w.durationMins + deltaMins;
        if (nextMins <= 0) {
          if (cloudUserId) void deleteWorkoutCloud(cloudUserId, id);
          return [];
        }
        const updated: WorkoutEntry = {
          ...w,
          durationMins: nextMins,
          caloriesBurned: calculateExerciseBurnKcal(
            w.met,
            profile.weightKg,
            nextMins
          ),
        };
        if (cloudUserId) void upsertWorkoutsCloud(cloudUserId, [updated]);
        return [updated];
      })
    );
  };

  const handleRemoveWorkout = (id: string) => {
    setWorkouts((prev) => prev.filter((w) => w.id !== id));
    if (cloudUserId) void deleteWorkoutCloud(cloudUserId, id);
  };

  const handleLogWeightCheckIn = (weightKg: number, note?: string) => {
    updateProfileWithSync((p) => ({ ...p, weightKg }));
    const record: WeightCheckIn = { dateKey: selectedDate, weightKg, note };
    setWeightHistory((prev) => {
      const filtered = prev.filter((w) => w.dateKey !== selectedDate);
      return [...filtered, record];
    });
    if (cloudUserId) void upsertWeightCheckInCloud(cloudUserId, record);
  };

  const shiftDate = (days: number) => {
    const d = new Date(`${selectedDate}T00:00:00`);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const switchMode = (nextMode: PrimaryMode) => {
    startTransition(() => setMode(nextMode));
  };

  const switchFoodSubMode = (nextSub: FoodSubMode) => {
    startTransition(() => setFoodSubMode(nextSub));
  };

  const waterGlasses = waterByDate[selectedDate] || 0;
  const activeModeLabel =
    MODE_NAV.find((m) => m.id === mode)?.label ?? "Food";

  const paletteCommands: PaletteCommand[] = [
    {
      id: "mode-food-scan",
      label: "Open Food Photo Scanner",
      group: "Food",
      hint: `${unifiedClasses} classes`,
      run: () => {
        switchMode("food");
        switchFoodSubMode("scan");
      },
    },
    {
      id: "mode-food-meals",
      label: "Log Desi Meal & Timeline",
      group: "Food",
      hint: `${dayEntries.length} today`,
      run: () => {
        switchMode("food");
        switchFoodSubMode("meals");
      },
    },
    {
      id: "mode-food-db",
      label: `Search ${totalFoods.toLocaleString()} Foods & ${totalRecipes.toLocaleString()} Recipes`,
      group: "Food",
      run: () => {
        switchMode("food");
        switchFoodSubMode("foods");
      },
    },
    {
      id: "mode-fitness",
      label: `Open Fitness Tracker (${totalExercises} Exercises)`,
      group: "Fitness",
      hint: `-${exerciseBurnKcal} kcal`,
      run: () => switchMode("fitness"),
    },
    {
      id: "mode-profile",
      label: "Weight Check-In & Progress",
      group: "Profile",
      hint: `${targets.targetCalories} kcal`,
      run: () => switchMode("profile"),
    },
    {
      id: "open-supabase",
      label: cloudEmail ? `Supabase Cloud Sync (${cloudEmail})` : "Connect Supabase Sync",
      group: "Cloud",
      run: () => setSyncOpen(true),
    },
    {
      id: "open-settings",
      label: "Export CSV & API Settings",
      group: "Settings",
      run: () => setSettingsOpen(true),
    },
    {
      id: "toggle-theme",
      label: darkMode ? "Light Mode" : "Dark Mode",
      group: "Appearance",
      run: toggleTheme,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Minimal CadGen Studio Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--glass)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => switchMode("food")}
              className="inline-flex items-center gap-2 rounded-xl px-1 py-0.5 text-left transition hover:opacity-80"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-[var(--primary-fg)]">
                <UtensilsCrossed className="h-4 w-4" />
              </span>
              <span className="text-lg font-bold tracking-[-0.055em]">
                ThaliLens
              </span>
            </button>
            <span className="text-[var(--muted)] font-light hidden sm:inline">/</span>
            <span className="hidden sm:inline truncate text-sm font-semibold text-[var(--fg-dim)]">
              {activeModeLabel}
            </span>
          </div>

          {/* Desktop 3-Mode Switcher */}
          <nav
            aria-label="Primary app modes"
            className="hidden lg:inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] p-1"
          >
            {MODE_NAV.map(({ id, label, icon: Icon }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchMode(id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[var(--card)] text-[var(--fg)] shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                  {id === "fitness" && exerciseBurnKcal > 0 ? (
                    <span className="rounded-full bg-[var(--emerald-soft)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--emerald)] tabular-nums">
                      &minus;{exerciseBurnKcal}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Compact Action Strip */}
          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-full bg-[var(--bg-subtle)] px-1.5 py-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                aria-label="Previous day"
                className="rounded-full p-1 text-[var(--muted)] hover:bg-[var(--card)] hover:text-[var(--fg)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <div className="flex items-center gap-1 px-1.5 tabular-nums text-[11px] sm:text-xs">
                <Calendar className="h-3 w-3 text-[var(--muted)]" />
                <span>{selectedDate === todayIso() ? "Today" : selectedDate.slice(5)}</span>
              </div>
              <button
                type="button"
                onClick={() => shiftDate(1)}
                aria-label="Next day"
                className="rounded-full p-1 text-[var(--muted)] hover:bg-[var(--card)] hover:text-[var(--fg)]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {supabaseConfigured ? (
              <button
                type="button"
                onClick={() => setSyncOpen(true)}
                aria-label="Supabase Cloud Sync"
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition ${
                  cloudEmail
                    ? "bg-[var(--emerald-soft)] text-[var(--emerald)]"
                    : "bg-[var(--bg-subtle)] text-[var(--fg-dim)] hover:text-[var(--fg)]"
                }`}
              >
                {cloudEmail ? (
                  <Cloud className="h-3.5 w-3.5" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {cloudEmail ? "Synced" : "Cloud"}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Commands (Ctrl+K)"
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--fg-dim)] transition hover:text-[var(--fg)]"
            >
              <Command className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--fg)] transition hover:bg-[var(--surface-2)]"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Export and settings"
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--primary)] px-3 text-xs font-semibold text-[var(--primary-fg)] transition hover:opacity-90"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-28 sm:px-6 lg:py-6 lg:pb-12">
        {mode === "food" ? (
          <div className="space-y-4">
            {toastMsg ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--emerald-soft)] px-4 py-2.5 text-xs font-bold text-[var(--emerald)]">
                <span>{toastMsg}</span>
                <button
                  type="button"
                  onClick={() => switchFoodSubMode("meals")}
                  className="underline"
                >
                  View Meals &rarr;
                </button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-[var(--bg-subtle)] p-1">
                {(
                  [
                    { id: "scan", label: "Scan", icon: Camera },
                    {
                      id: "meals",
                      label: `Meals (${dayEntries.length})`,
                      icon: MessageSquareText,
                    },
                    {
                      id: "foods",
                      label: `${totalFoods.toLocaleString()} Foods`,
                      icon: Database,
                    },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = foodSubMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => switchFoodSubMode(id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-[var(--primary)] text-[var(--primary-fg)] shadow-xs"
                          : "text-[var(--muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => switchMode("profile")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--border-strong)]"
              >
                <Scale className="h-3.5 w-3.5 text-[var(--muted)]" />
                <span className="tabular-nums">
                  {profile.weightKg}kg &middot;{" "}
                  <strong>{targets.targetCalories.toLocaleString()} kcal</strong>
                </span>
              </button>
            </div>

            {foodSubMode === "scan" ? (
              <div className="space-y-4">
                <CalorieRing
                  profile={profile}
                  targets={targets}
                  consumed={consumed}
                  exerciseBurnKcal={exerciseBurnKcal}
                  waterGlasses={waterGlasses}
                  onUpdateWater={(delta) =>
                    setWaterByDate((prev) => {
                      const nextVal = Math.max(0, (prev[selectedDate] || 0) + delta);
                      if (cloudUserId) {
                        void upsertWaterCloud(cloudUserId, selectedDate, nextVal);
                      }
                      return { ...prev, [selectedDate]: nextVal };
                    })
                  }
                  onOpenBodyTab={() => switchMode("profile")}
                  onOpenFitnessTab={() => switchMode("fitness")}
                />

                <FoodScanner
                  activeMealSlot={activeMealSlot}
                  onChangeMealSlot={setActiveMealSlot}
                  geminiApiKey={geminiApiKey}
                  geminiServerConfigured={geminiServerConfigured}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onLogEntries={handleLogEntries}
                />
              </div>
            ) : null}

            {foodSubMode === "meals" ? (
              <MealTimeline
                entries={dayEntries}
                targets={targets}
                activeMealSlot={activeMealSlot}
                dietPreference={profile.dietPreference}
                onSelectMealSlot={setActiveMealSlot}
                onLogEntries={handleLogEntries}
                onUpdateQuantity={handleUpdateQuantity}
                onRemoveEntry={handleRemoveEntry}
              />
            ) : null}

            {foodSubMode === "foods" ? (
              <FoodExplorer
                activeMealSlot={activeMealSlot}
                dietPreference={profile.dietPreference}
                onLogEntries={handleLogEntries}
              />
            ) : null}
          </div>
        ) : null}

        {mode === "fitness" ? (
          <FitnessTracker
            weightKg={profile.weightKg}
            targetCalories={targets.targetCalories}
            consumedKcal={consumed.kcal}
            totalExercises={totalExercises}
            dayWorkouts={dayWorkouts}
            onLogWorkout={handleLogWorkout}
            onUpdateWorkout={handleUpdateWorkout}
            onRemoveWorkout={handleRemoveWorkout}
          />
        ) : null}

        {mode === "profile" ? (
          <ProgressProfileView
            profile={profile}
            targets={targets}
            selectedDate={selectedDate}
            entries={entries}
            workouts={workouts}
            weightHistory={weightHistory}
            onChangeProfile={updateProfileWithSync}
            onLogWeightCheckIn={handleLogWeightCheckIn}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : null}
      </main>

      {/* Phone-First Frosted CadGen Bottom Task Dock */}
      <nav
        aria-label="Mobile task mode switcher"
        className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 lg:hidden"
      >
        <div className="cad-dock flex items-center gap-1 rounded-full p-1.5">
          {MODE_NAV.map(({ id, shortLabel, icon: Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchMode(id)}
                className={`relative inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--primary)] text-[var(--primary-fg)] shadow-xs"
                    : "text-[var(--muted)] hover:text-[var(--fg)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{shortLabel}</span>
                {id === "fitness" && exerciseBurnKcal > 0 ? (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      active
                        ? "bg-[var(--emerald)] text-[var(--emerald-fg)]"
                        : "bg-[var(--emerald-soft)] text-[var(--emerald)]"
                    }`}
                  >
                    &minus;{exerciseBurnKcal}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

      {commandOpen ? (
        <CommandPalette
          open={commandOpen}
          commands={paletteCommands}
          onClose={() => setCommandOpen(false)}
        />
      ) : null}

      {syncOpen ? (
        <SupabaseSyncModal
          open={syncOpen}
          userEmail={cloudEmail}
          syncing={cloudSyncing}
          lastSyncedAt={lastSyncedAt}
          onClose={() => setSyncOpen(false)}
          onSyncNow={async () => {
            if (cloudUserId) await pushAllToCloud(cloudUserId);
          }}
          onPullNow={async () => {
            if (cloudUserId) await pullFromCloud(cloudUserId);
          }}
        />
      ) : null}

      {settingsOpen ? (
        <SettingsModal
          open={settingsOpen}
          geminiApiKey={geminiApiKey}
          geminiServerConfigured={geminiServerConfigured}
          entries={entries}
          workouts={workouts}
          onClose={() => setSettingsOpen(false)}
          onChangeApiKey={setGeminiApiKey}
          onClearDiary={() => {
            setEntries([]);
            setWorkouts([]);
            setWeightHistory([]);
            setWaterByDate({});
          }}
        />
      ) : null}
    </div>
  );
}

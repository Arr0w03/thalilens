"use client";

import Image from "next/image";
import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Flame,
  Loader2,
  Minus,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  calculateExerciseBurnKcal,
  estimateStrengthMinutes,
} from "@/lib/calorie-engine";
import type { ExerciseCategory, ExerciseItem, WorkoutEntry } from "@/lib/types";

interface FitnessTrackerProps {
  weightKg: number;
  targetCalories: number;
  consumedKcal: number;
  totalExercises: number;
  dayWorkouts: WorkoutEntry[];
  onLogWorkout: (
    entry: Omit<WorkoutEntry, "id" | "dateKey" | "timestamp">
  ) => void;
  onUpdateWorkout: (id: string, deltaMins: number) => void;
  onRemoveWorkout: (id: string) => void;
}

const CATEGORY_TABS: Array<{ id: string; label: string }> = [
  { id: "all", label: "All" },
  { id: "indian_traditional", label: "Yoga & Indian" },
  { id: "cardio", label: "Cardio" },
  { id: "sports", label: "Sports" },
  { id: "strength", label: "Strength" },
  { id: "stretching", label: "Mobility" },
  { id: "plyometrics", label: "HIIT & Plyo" },
  { id: "powerlifting", label: "Powerlifting" },
];

const QUICK_DURATION_CHIPS = [10, 15, 25, 30, 45, 60];

function isStrengthLike(cat: ExerciseCategory): boolean {
  return (
    cat === "strength" ||
    cat === "powerlifting" ||
    cat === "olympic weightlifting" ||
    cat === "strongman" ||
    cat === "plyometrics"
  );
}

export function FitnessTracker({
  weightKg,
  targetCalories,
  consumedKcal,
  totalExercises,
  dayWorkouts,
  onLogWorkout,
  onUpdateWorkout,
  onRemoveWorkout,
}: FitnessTrackerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [muscle, setMuscle] = useState("all");
  const [equipment, setEquipment] = useState("all");
  const [musclesList, setMusclesList] = useState<string[]>([]);
  const [equipmentList, setEquipmentList] = useState<string[]>([]);
  const [items, setItems] = useState<ExerciseItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<ExerciseItem | null>(null);
  const [sets, setSets] = useState(3);
  const [reps, setReps] = useState(12);
  const [loadKg, setLoadKg] = useState(0);
  const [durationMins, setDurationMins] = useState(20);
  const [manualDurationEdited, setManualDurationEdited] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [justLoggedId, setJustLoggedId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/exercises?meta=1&limit=36", { signal: controller.signal })
      .then((r) => r.json())
      .then(
        (d: {
          items?: ExerciseItem[];
          meta?: { muscles?: string[]; equipment?: string[] };
        }) => {
          if (d.meta?.muscles) setMusclesList(d.meta.muscles);
          if (d.meta?.equipment) setEquipmentList(d.meta.equipment);
          if (d.items && d.items.length > 0) {
            setItems(d.items);
            setSelected((prev) => prev ?? d.items?.[0] ?? null);
          }
        }
      )
      .catch(() => {})
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          q: query,
          category,
          muscle,
          equipment,
          limit: "40",
        });
        const res = await fetch(`/api/exercises?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { items?: ExerciseItem[] };
        setItems(data.items || []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setItems([]);
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, category, muscle, equipment]);

  const handleSelectExercise = (ex: ExerciseItem) => {
    setSelected(ex);
    setSets(ex.defaultSets || 3);
    setReps(ex.defaultReps || 12);
    setLoadKg(0);
    setDurationMins(ex.defaultMinutes || 20);
    setManualDurationEdited(false);
    setShowInstructions(false);
  };

  const todayStats = useMemo(() => {
    let burn = 0;
    let mins = 0;
    let volumeKg = 0;
    for (const w of dayWorkouts) {
      burn += w.caloriesBurned;
      mins += w.durationMins;
      if (w.weightLiftedKg > 0 && w.sets > 0 && w.reps > 0) {
        volumeKg += w.sets * w.reps * w.weightLiftedKg;
      }
    }
    return {
      burn: Math.round(burn),
      mins: Math.round(mins),
      count: dayWorkouts.length,
      volumeKg: Math.round(volumeKg),
    };
  }, [dayWorkouts]);

  const previewBurnKcal = useMemo(() => {
    if (!selected) return 0;
    return calculateExerciseBurnKcal(selected.met, weightKg, durationMins);
  }, [selected, weightKg, durationMins]);

  const handleLogSelected = () => {
    if (!selected) return;
    const strengthMode = isStrengthLike(selected.category);
    onLogWorkout({
      exerciseId: selected.id,
      exerciseName: selected.name,
      category: selected.category,
      primaryMuscle: selected.primaryMuscles[0] || selected.category,
      equipment: selected.equipment || "body only",
      met: selected.met,
      durationMins,
      sets: strengthMode ? sets : selected.defaultSets,
      reps: strengthMode ? reps : selected.defaultReps,
      weightLiftedKg: strengthMode ? loadKg : 0,
      caloriesBurned: previewBurnKcal,
      source: selected.source,
    });
    setJustLoggedId(selected.id);
    setTimeout(() => setJustLoggedId(null), 1500);
  };

  const handleQuickPresetLog = (ex: ExerciseItem) => {
    const kcal = calculateExerciseBurnKcal(
      ex.met,
      weightKg,
      ex.defaultMinutes || 20
    );
    onLogWorkout({
      exerciseId: ex.id,
      exerciseName: ex.name,
      category: ex.category,
      primaryMuscle: ex.primaryMuscles[0] || ex.category,
      equipment: ex.equipment || "body only",
      met: ex.met,
      durationMins: ex.defaultMinutes || 20,
      sets: ex.defaultSets,
      reps: ex.defaultReps,
      weightLiftedKg: 0,
      caloriesBurned: kcal,
      source: ex.source,
    });
    setJustLoggedId(ex.id);
    setTimeout(() => setJustLoggedId(null), 1500);
  };

  const netKcal = Math.round(consumedKcal) - todayStats.burn;
  const quickPresets = useMemo(
    () =>
      items
        .filter(
          (i) =>
            i.category === "indian_traditional" ||
            i.category === "cardio" ||
            i.category === "sports"
        )
        .slice(0, 6),
    [items]
  );

  return (
    <div className="space-y-5">
      {/* Top Active Burn Hero Summary */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--emerald-soft)] text-[var(--emerald)]">
              <Dumbbell className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="font-serif text-xl font-semibold tracking-tight">
                Fitness &amp; Exercise Tracker
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {totalExercises.toLocaleString()} exercises from{" "}
                <code>yuhonas/free-exercise-db</code> &amp; Compendium MET presets
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-mono tabular-nums">
            Body Weight: <strong>{weightKg} kg</strong>
          </div>
        </div>

        {/* 4 Compact Stat Tiles */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl bg-[var(--emerald-soft)]/70 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[var(--emerald)]">
              Burned Today
            </div>
            <div className="font-mono text-xl font-extrabold text-[var(--emerald)] tabular-nums">
              &minus;{todayStats.burn}
              <span className="ml-1 text-xs font-semibold">kcal</span>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <div className="text-[11px] text-[var(--muted)]">Active Time</div>
            <div className="font-mono text-xl font-extrabold tabular-nums">
              {todayStats.mins}
              <span className="ml-1 text-xs font-normal text-[var(--muted)]">min</span>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <div className="text-[11px] text-[var(--muted)]">Workouts</div>
            <div className="font-mono text-xl font-extrabold tabular-nums">
              {todayStats.count}
              <span className="ml-1 text-xs font-normal text-[var(--muted)]">
                {todayStats.volumeKg > 0 ? `(${todayStats.volumeKg} kg vol)` : "logged"}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--primary-soft)]/80 px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[var(--primary)]">
              Net Calorie Balance
            </div>
            <div className="font-mono text-xl font-extrabold text-[var(--primary)] tabular-nums">
              {netKcal.toLocaleString()}
              <span className="ml-1 text-xs font-semibold">
                / {targetCalories.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* 1-Tap Quick Presets */}
        {quickPresets.length > 0 ? (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Quick 1-Tap Workouts ({weightKg} kg Live Burn)
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {quickPresets.map((preset) => {
                const presetKcal = calculateExerciseBurnKcal(
                  preset.met,
                  weightKg,
                  preset.defaultMinutes || 20
                );
                const loggedNow = justLoggedId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleQuickPresetLog(preset)}
                    className={`shrink-0 rounded-xl border px-3 py-2 text-left transition ${
                      loggedNow
                        ? "border-[var(--emerald)] bg-[var(--emerald-soft)]"
                        : "border-[var(--border)] bg-[var(--bg-subtle)]/70 hover:border-[var(--emerald)]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      {loggedNow ? (
                        <Check className="h-3.5 w-3.5 text-[var(--emerald)]" />
                      ) : (
                        <Plus className="h-3.5 w-3.5 text-[var(--emerald)]" />
                      )}
                      <span>{preset.name.split(" (")[0]}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--muted)] tabular-nums">
                      {preset.defaultMinutes}m &middot;{" "}
                      <span className="font-bold text-[var(--emerald)]">
                        &minus;{presetKcal} kcal
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      {/* Main Split: Search Library + Selected Workout Logger */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Searchable 915 Open-Source Exercise Library */}
        <section className="lg:col-span-7 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 shadow-sm space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 915 exercises (Surya Namaskar, Push-up, Barbell Squat, Running)..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[var(--emerald)]"
            />
          </div>

          {/* Category Horizontal Pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_TABS.map((tab) => {
              const active = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategory(tab.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[var(--fg)] text-[var(--card)]"
                      : "bg-[var(--bg-subtle)] text-[var(--muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Muscle & Equipment Dropdowns */}
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={muscle}
              onChange={(e) => setMuscle(e.target.value)}
              aria-label="Filter by muscle group"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold capitalize outline-none focus:border-[var(--emerald)]"
            >
              <option value="all">All Muscles</option>
              {musclesList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={equipment}
              onChange={(e) => setEquipment(e.target.value)}
              aria-label="Filter by equipment"
              className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-semibold capitalize outline-none focus:border-[var(--emerald)]"
            >
              <option value="all">All Equipment</option>
              {equipmentList.map((eq) => (
                <option key={eq} value={eq}>
                  {eq}
                </option>
              ))}
            </select>
          </div>

          {/* Results List */}
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {loading ? (
              <div className="flex items-center justify-center py-12 text-sm text-[var(--muted)]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Searching exercises...
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 text-center text-sm text-[var(--muted)]">
                No matching exercises found. Try clearing muscle or equipment filters.
              </div>
            ) : (
              items.map((ex) => {
                const active = selected?.id === ex.id;
                const estBurn = calculateExerciseBurnKcal(
                  ex.met,
                  weightKg,
                  ex.defaultMinutes || 15
                );
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => handleSelectExercise(ex)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-[var(--emerald)] bg-[var(--emerald-soft)]/50"
                        : "border-[var(--border)] bg-[var(--bg-subtle)]/35 hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold">{ex.name}</div>
                        <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] text-[var(--muted)]">
                          <span className="rounded-md bg-[var(--card)] px-1.5 py-0.5 capitalize font-semibold">
                            {ex.category.replace("_", " ")}
                          </span>
                          {ex.primaryMuscles[0] ? (
                            <span className="rounded-md bg-[var(--card)] px-1.5 py-0.5 capitalize">
                              {ex.primaryMuscles[0]}
                            </span>
                          ) : null}
                          <span className="rounded-md bg-[var(--card)] px-1.5 py-0.5 capitalize">
                            {ex.equipment}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="text-xs font-extrabold text-[var(--emerald)]">
                          {ex.met} MET
                        </div>
                        <div className="text-[11px] text-[var(--muted)]">
                          ~{estBurn} kcal/{ex.defaultMinutes}m
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Workout Builder & Today's Logged Workouts */}
        <section className="lg:col-span-5 space-y-5">
          {selected ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--emerald-soft)] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[var(--emerald)]">
                    <Sparkles className="h-3 w-3" />
                    {selected.category.replace("_", " ")} &middot; MET {selected.met}
                  </span>
                  <h3 className="mt-1.5 text-lg font-bold leading-snug">
                    {selected.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--muted)] capitalize">
                    Primary: {selected.primaryMuscles.join(", ") || "Full Body"} &middot;
                    Equipment: {selected.equipment}
                  </p>
                </div>
              </div>

              {/* Sets/Reps/Load for Strength-like exercises */}
              {isStrengthLike(selected.category) ? (
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--muted)]">
                      Sets
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={sets}
                      onChange={(e) => {
                        const nextSets = Math.max(1, Number(e.target.value) || 1);
                        setSets(nextSets);
                        if (!manualDurationEdited) {
                          setDurationMins(estimateStrengthMinutes(nextSets, reps));
                        }
                      }}
                      className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--muted)]">
                      Reps / Set
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={reps}
                      onChange={(e) => {
                        const nextReps = Math.max(1, Number(e.target.value) || 1);
                        setReps(nextReps);
                        if (!manualDurationEdited) {
                          setDurationMins(estimateStrengthMinutes(sets, nextReps));
                        }
                      }}
                      className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--muted)]">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={400}
                      step={2.5}
                      value={loadKg}
                      onChange={(e) =>
                        setLoadKg(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-sm font-bold"
                    />
                  </div>
                </div>
              ) : null}

              {/* Duration Selector + Quick Chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[var(--muted)]">
                    <Clock className="h-3.5 w-3.5" />
                    Active Duration
                  </span>
                  <span className="font-mono font-bold tabular-nums">
                    {durationMins} min
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_DURATION_CHIPS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setDurationMins(m);
                        setManualDurationEdited(true);
                      }}
                      className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold transition ${
                        durationMins === m
                          ? "bg-[var(--emerald)] text-[var(--emerald-fg)]"
                          : "bg-[var(--bg-subtle)] text-[var(--muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={durationMins}
                    onChange={(e) => {
                      setDurationMins(Math.max(1, Number(e.target.value) || 1));
                      setManualDurationEdited(true);
                    }}
                    aria-label="Custom workout minutes"
                    className="w-16 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-1 font-mono text-xs font-bold text-center"
                  />
                </div>
              </div>

              {/* Transparent Calorie Formula Box */}
              <div className="flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5">
                <div className="text-[11px] text-[var(--muted)]">
                  MET {selected.met} &times; {weightKg} kg &times; ({durationMins}/60 hr)
                </div>
                <div className="font-mono text-base font-extrabold text-[var(--emerald)] tabular-nums">
                  &minus;{previewBurnKcal} kcal
                </div>
              </div>

              {/* Expandable Form Instructions & Reference Images */}
              {selected.instructions.length > 0 ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/35">
                  <button
                    type="button"
                    onClick={() => setShowInstructions((v) => !v)}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold"
                  >
                    <span>Exercise Form &amp; Steps ({selected.instructions.length})</span>
                    {showInstructions ? (
                      <ChevronUp className="h-4 w-4 text-[var(--muted)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[var(--muted)]" />
                    )}
                  </button>
                  {showInstructions ? (
                    <div className="border-t border-[var(--border)] px-3.5 py-3 space-y-2.5">
                      {selected.images.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2">
                          {selected.images.map((imgPath) =>
                            brokenImages[imgPath] ? null : (
                              <Image
                                key={imgPath}
                                src={`https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/${imgPath}`}
                                alt={selected.name}
                                width={280}
                                height={192}
                                unoptimized
                                loading="lazy"
                                onError={() =>
                                  setBrokenImages((prev) => ({
                                    ...prev,
                                    [imgPath]: true,
                                  }))
                                }
                                className="h-24 w-full rounded-lg border border-[var(--border)] object-cover bg-[var(--card)]"
                              />
                            )
                          )}
                        </div>
                      ) : null}
                      <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-[var(--muted)]">
                        {selected.instructions.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <button
                type="button"
                onClick={handleLogSelected}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--emerald)] px-4 py-3 text-sm font-bold text-[var(--emerald-fg)] shadow-sm transition hover:opacity-95"
              >
                {justLoggedId === selected.id ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Logged! (&minus;{previewBurnKcal} kcal)</span>
                  </>
                ) : (
                  <>
                    <Flame className="h-4 w-4" />
                    <span>Log Workout &middot; &minus;{previewBurnKcal} kcal</span>
                  </>
                )}
              </button>
            </div>
          ) : null}

          {/* Today's Completed Workouts Timeline */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Activity className="h-4 w-4 text-[var(--emerald)]" />
                <span>Today&apos;s Completed Workouts</span>
              </div>
              <span className="font-mono text-xs font-bold text-[var(--emerald)] tabular-nums">
                &minus;{todayStats.burn} kcal
              </span>
            </div>

            {dayWorkouts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-6 text-center text-xs text-[var(--muted)]">
                No workouts logged yet today. Tap a 1-tap preset above or select any exercise from{" "}
                <code>yuhonas/free-exercise-db</code>.
              </div>
            ) : (
              <div className="space-y-2">
                {dayWorkouts.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/40 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold">{w.exerciseName}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted)] font-mono tabular-nums">
                        <span>{w.durationMins} min</span>
                        {isStrengthLike(w.category) && w.sets > 0 ? (
                          <span>
                            {w.sets}&times;{w.reps}
                            {w.weightLiftedKg > 0 ? ` @ ${w.weightLiftedKg}kg` : ""}
                          </span>
                        ) : null}
                        <span className="text-[var(--emerald)] font-bold">
                          &minus;{w.caloriesBurned} kcal
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateWorkout(w.id, -5)}
                        aria-label={`Decrease duration for ${w.exerciseName}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--emerald)]"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateWorkout(w.id, 5)}
                        aria-label={`Increase duration for ${w.exerciseName}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-[var(--emerald)]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveWorkout(w.id)}
                        aria-label={`Delete ${w.exerciseName}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-rose-500/10 hover:text-[var(--rose)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

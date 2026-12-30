"use client";

import React from "react";
import { Droplets, Dumbbell, Flame, Minus, Plus, Scale, Sparkles } from "lucide-react";
import { GOAL_CONFIG } from "@/lib/calorie-engine";
import type { DailyTargets, MacroProfile, UserProfile } from "@/lib/types";

interface CalorieRingProps {
  profile: UserProfile;
  targets: DailyTargets;
  consumed: MacroProfile;
  exerciseBurnKcal: number;
  waterGlasses: number;
  onUpdateWater: (delta: number) => void;
  onOpenBodyTab: () => void;
  onOpenFitnessTab?: () => void;
}

export function CalorieRing({
  profile,
  targets,
  consumed,
  exerciseBurnKcal,
  waterGlasses,
  onUpdateWater,
  onOpenBodyTab,
  onOpenFitnessTab,
}: CalorieRingProps) {
  const netKcal = Math.round(consumed.kcal) - Math.round(exerciseBurnKcal);
  const pct = Math.min(
    100,
    Math.max(0, Math.round((netKcal / Math.max(1, targets.targetCalories)) * 100))
  );
  const remaining = targets.targetCalories - netKcal;
  const isOver = remaining < 0;

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const macros = [
    {
      label: "Protein",
      value: Math.round(consumed.proteinG),
      target: targets.proteinG,
      color: "bg-[var(--indigo)]",
      dot: "bg-[var(--indigo)]",
    },
    {
      label: "Carbs",
      value: Math.round(consumed.carbsG),
      target: targets.carbsG,
      color: "bg-[var(--amber)]",
      dot: "bg-[var(--amber)]",
    },
    {
      label: "Fat",
      value: Math.round(consumed.fatG),
      target: targets.fatG,
      color: "bg-[var(--rose)]",
      dot: "bg-[var(--rose)]",
    },
    {
      label: "Fiber",
      value: Math.round(consumed.fiberG),
      target: targets.fiberG,
      color: "bg-[var(--teal)]",
      dot: "bg-[var(--teal)]",
    },
  ];

  const waterMl = waterGlasses * 250;
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, targets.waterMl)) * 100));

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
              <Flame className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold tracking-tight">Daily Calorie Budget</h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Calculated from your {profile.weightKg} kg &middot; {profile.heightCm} cm &middot;{" "}
            {GOAL_CONFIG[profile.goal].shortLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenBodyTab}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
        >
          <Scale className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Edit Weight &amp; Height</span>
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-[auto_1fr] items-center">
        {/* SVG Calorie Progress Ring */}
        <div className="relative mx-auto flex h-44 w-44 items-center justify-center">
          <svg className="h-44 w-44 -rotate-90" viewBox="0 0 156 156" aria-hidden="true">
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke="var(--border)"
              strokeWidth="12"
            />
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke={isOver ? "var(--rose)" : "var(--primary)"}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              {isOver ? "Over Target" : "Remaining"}
            </span>
            <span
              className={`font-mono text-3xl font-bold tracking-tight tabular-nums ${
                isOver ? "text-[var(--rose)]" : "text-[var(--fg)]"
              }`}
            >
              {Math.abs(remaining).toLocaleString()}
            </span>
            <span className="text-[11px] text-[var(--muted)] tabular-nums">
              of {targets.targetCalories.toLocaleString()} kcal
            </span>
          </div>
        </div>

        {/* Macros + BMR/TDEE pills */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2">
              <div className="text-[11px] text-[var(--muted)]">Food In</div>
              <div className="font-mono text-base font-bold tabular-nums">
                {Math.round(consumed.kcal).toLocaleString()}
                <span className="ml-0.5 text-[11px] font-normal text-[var(--muted)]">kcal</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenFitnessTab}
              className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-left transition hover:ring-1 hover:ring-[var(--emerald)]"
            >
              <div className="flex items-center gap-1 text-[11px] text-[var(--muted)]">
                <Dumbbell className="h-3 w-3 text-[var(--emerald)]" />
                <span>Burned</span>
              </div>
              <div className="font-mono text-base font-bold text-[var(--emerald)] tabular-nums">
                &minus;{Math.round(exerciseBurnKcal).toLocaleString()}
                <span className="ml-0.5 text-[11px] font-normal text-[var(--muted)]">kcal</span>
              </div>
            </button>
            <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2">
              <div className="text-[11px] text-[var(--muted)]">BMR / TDEE</div>
              <div className="font-mono text-sm font-semibold tabular-nums">
                {targets.bmr} <span className="text-[var(--muted)]">/</span> {targets.tdee}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2">
              <div className="text-[11px] text-[var(--muted)]">Indian BMI</div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-base font-bold tabular-nums">{targets.bmi}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    targets.bmiCategoryIndia.tone === "normal"
                      ? "bg-[var(--emerald-soft)] text-[var(--emerald)]"
                      : "bg-[var(--primary-soft)] text-[var(--primary)]"
                  }`}
                >
                  {targets.bmiCategoryIndia.tone === "normal" ? "Optimal" : targets.bmiCategoryIndia.label.split(" ")[0]}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {macros.map((m) => {
              const mpct = Math.min(100, Math.round((m.value / Math.max(1, m.target)) * 100));
              return (
                <div key={m.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-medium">
                      <span className={`h-2 w-2 rounded-full ${m.dot}`} />
                      {m.label}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[var(--muted)]">
                      <strong className="text-[var(--fg)]">{m.value}g</strong> / {m.target}g
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${m.color}`}
                      style={{ width: `${mpct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Weight-derived Hydration Counter */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <Droplets className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs font-semibold">
                  Hydration Goal ({(targets.waterMl / 1000).toFixed(1)} L / day)
                </div>
                <div className="text-[11px] text-[var(--muted)] tabular-nums">
                  {waterGlasses} of {targets.waterGlasses} glasses ({waterMl} ml &middot; {waterPct}%)
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Remove one glass of water"
                onClick={() => onUpdateWater(-1)}
                disabled={waterGlasses <= 0}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--fg)] transition hover:border-[var(--primary)] disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Add one glass of water"
                onClick={() => onUpdateWater(1)}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-sky-600 px-2.5 text-xs font-semibold text-white transition hover:bg-sky-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>250ml</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {targets.floorApplied ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>
            Safe minimum floor applied ({profile.gender === "male" ? "1,500" : "1,200"} kcal) to
            preserve lean muscle and micronutrient sufficiency.
          </span>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import React from "react";
import {
  Activity,
  Calculator,
  CheckCircle2,
  Ruler,
  Scale,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  ACTIVITY_CONFIG,
  cmToFtIn,
  ftInToCm,
  GOAL_CONFIG,
  kgToLbs,
  lbsToKg,
  MACRO_PRESET_CONFIG,
} from "@/lib/calorie-engine";
import type {
  ActivityLevel,
  DailyTargets,
  DietPreference,
  LoggedFoodEntry,
  MacroPreset,
  UserProfile,
  WeightGoal,
} from "@/lib/types";

interface BodyCalculatorProps {
  profile: UserProfile;
  targets: DailyTargets;
  allEntries: LoggedFoodEntry[];
  onChangeProfile: (updater: (prev: UserProfile) => UserProfile) => void;
}

export function BodyCalculator({
  profile,
  targets,
  allEntries,
  onChangeProfile,
}: BodyCalculatorProps) {
  const isImperial = profile.unitSystem === "imperial";
  const ftIn = cmToFtIn(profile.heightCm);
  const weightLbs = kgToLbs(profile.weightKg);

  // BMI position on scale [14 .. 34]
  const bmiClamped = Math.max(14, Math.min(34, targets.bmi));
  const bmiMarkerPct = ((bmiClamped - 14) / (34 - 14)) * 100;

  // Build 7-day intake history chart
  const today = new Date();
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - i));
    const dateKey = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-IN", { weekday: "short" });
    const totalKcal = allEntries
      .filter((e) => e.dateKey === dateKey)
      .reduce((acc, e) => acc + e.macros.kcal, 0);
    return { dateKey, label, totalKcal: Math.round(totalKcal) };
  });

  const maxChartKcal = Math.max(
    targets.targetCalories * 1.15,
    ...last7Days.map((d) => d.totalKcal),
    2000
  );

  return (
    <div className="space-y-6">
      {/* Top Banner + Unit Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <div>
          <h2 className="font-serif text-2xl font-semibold tracking-tight">
            Weight &amp; Height Calorie Calculator
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Computes your BMR (Mifflin-St Jeor), TDEE, South Asian BMI, macro gram targets, and meal
            budgets automatically.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() =>
              onChangeProfile((p) => ({ ...p, unitSystem: "metric" }))
            }
            className={`rounded-lg px-3 py-1.5 transition ${
              !isImperial
                ? "bg-[var(--card)] text-[var(--fg)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--fg)]"
            }`}
          >
            Metric (kg / cm)
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeProfile((p) => ({ ...p, unitSystem: "imperial" }))
            }
            className={`rounded-lg px-3 py-1.5 transition ${
              isImperial
                ? "bg-[var(--card)] text-[var(--fg)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--fg)]"
            }`}
          >
            Imperial (lbs / ft)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Inputs Column */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Weight */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-4">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    <Scale className="h-3.5 w-3.5 text-[var(--primary)]" />
                    Current Weight
                  </label>
                  <span className="font-mono text-sm font-bold text-[var(--primary)] tabular-nums">
                    {isImperial ? `${weightLbs} lbs` : `${profile.weightKg} kg`}
                  </span>
                </div>
                {isImperial ? (
                  <div className="mt-3 space-y-2">
                    <input
                      type="range"
                      min={75}
                      max={400}
                      step={1}
                      value={Math.round(weightLbs)}
                      onChange={(e) =>
                        onChangeProfile((p) => ({
                          ...p,
                          weightKg: lbsToKg(Number(e.target.value)),
                        }))
                      }
                      className="w-full accent-[var(--primary)]"
                    />
                    <input
                      type="number"
                      min={66}
                      max={500}
                      value={Math.round(weightLbs)}
                      onChange={(e) =>
                        onChangeProfile((p) => ({
                          ...p,
                          weightKg: lbsToKg(Number(e.target.value) || 150),
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-sm"
                    />
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    <input
                      type="range"
                      min={35}
                      max={180}
                      step={0.5}
                      value={profile.weightKg}
                      onChange={(e) =>
                        onChangeProfile((p) => ({
                          ...p,
                          weightKg: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[var(--primary)]"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={30}
                        max={250}
                        step={0.5}
                        value={profile.weightKg}
                        onChange={(e) =>
                          onChangeProfile((p) => ({
                            ...p,
                            weightKg: Number(e.target.value) || 70,
                          }))
                        }
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-sm"
                      />
                      <span className="text-xs font-medium text-[var(--muted)]">kg</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Height */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-4">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    <Ruler className="h-3.5 w-3.5 text-[var(--primary)]" />
                    Height
                  </label>
                  <span className="font-mono text-sm font-bold text-[var(--primary)] tabular-nums">
                    {isImperial ? `${ftIn.feet}' ${ftIn.inches}"` : `${profile.heightCm} cm`}
                  </span>
                </div>
                {isImperial ? (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[11px] text-[var(--muted)]">Feet</span>
                      <input
                        type="number"
                        min={3}
                        max={8}
                        value={ftIn.feet}
                        onChange={(e) =>
                          onChangeProfile((p) => ({
                            ...p,
                            heightCm: ftInToCm(Number(e.target.value) || 5, ftIn.inches),
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-sm"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-[var(--muted)]">Inches</span>
                      <input
                        type="number"
                        min={0}
                        max={11}
                        value={ftIn.inches}
                        onChange={(e) =>
                          onChangeProfile((p) => ({
                            ...p,
                            heightCm: ftInToCm(ftIn.feet, Number(e.target.value) || 0),
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    <input
                      type="range"
                      min={120}
                      max={220}
                      step={1}
                      value={profile.heightCm}
                      onChange={(e) =>
                        onChangeProfile((p) => ({
                          ...p,
                          heightCm: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[var(--primary)]"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={100}
                        max={240}
                        value={profile.heightCm}
                        onChange={(e) =>
                          onChangeProfile((p) => ({
                            ...p,
                            heightCm: Number(e.target.value) || 170,
                          }))
                        }
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-sm"
                      />
                      <span className="text-xs font-medium text-[var(--muted)]">cm</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Age, Biological Sex, Diet Preference */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="text-xs font-semibold text-[var(--muted)]">Age (years)</label>
                <input
                  type="number"
                  min={14}
                  max={95}
                  value={profile.age}
                  onChange={(e) =>
                    onChangeProfile((p) => ({ ...p, age: Number(e.target.value) || 25 }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 px-3 py-2 font-mono text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--muted)]">Biological Sex</label>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-1">
                  {(["male", "female"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChangeProfile((p) => ({ ...p, gender: g }))}
                      className={`rounded-lg py-1.5 text-xs font-semibold capitalize transition ${
                        profile.gender === g
                          ? "bg-[var(--card)] text-[var(--fg)] shadow-sm"
                          : "text-[var(--muted)]"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--muted)]">Diet Filter</label>
                <select
                  value={profile.dietPreference}
                  onChange={(e) =>
                    onChangeProfile((p) => ({
                      ...p,
                      dietPreference: e.target.value as DietPreference,
                    }))
                  }
                  className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-sm font-medium"
                >
                  <option value="all">All Indian Foods</option>
                  <option value="veg">Pure Veg</option>
                  <option value="egg">Eggetarian</option>
                  <option value="jain">Jain (No Onion/Garlic/Root)</option>
                </select>
              </div>
            </div>

            {/* Activity Level */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                <Activity className="h-3.5 w-3.5 text-[var(--primary)]" />
                Activity Multiplier
              </label>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-5">
                {(Object.keys(ACTIVITY_CONFIG) as ActivityLevel[]).map((lvl) => {
                  const cfg = ACTIVITY_CONFIG[lvl];
                  const active = profile.activityLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() =>
                        onChangeProfile((p) => ({ ...p, activityLevel: lvl }))
                      }
                      className={`rounded-xl border p-2.5 text-left transition ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                          : "border-[var(--border)] bg-[var(--bg-subtle)]/40 hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="text-xs font-bold">{cfg.shortLabel}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-[var(--primary)]">
                        &times;{cfg.multiplier}
                      </div>
                      <div className="mt-1 text-[10px] leading-tight text-[var(--muted)]">
                        {cfg.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weight Goal */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                <Target className="h-3.5 w-3.5 text-[var(--primary)]" />
                Weight Goal
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                {(Object.keys(GOAL_CONFIG) as WeightGoal[]).map((g) => {
                  const cfg = GOAL_CONFIG[g];
                  const active = profile.goal === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChangeProfile((p) => ({ ...p, goal: g }))}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                          : "border-[var(--border)] bg-[var(--bg-subtle)]/40 hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">{cfg.shortLabel}</span>
                        {cfg.calorieDelta < 0 ? (
                          <TrendingDown className="h-3.5 w-3.5 text-emerald-600" />
                        ) : cfg.calorieDelta > 0 ? (
                          <TrendingUp className="h-3.5 w-3.5 text-amber-600" />
                        ) : null}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[var(--muted)]">
                        {cfg.calorieDelta > 0 ? `+${cfg.calorieDelta}` : cfg.calorieDelta} kcal/d
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Macro Preset */}
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                Indian Macro Split Preset
              </label>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(Object.keys(MACRO_PRESET_CONFIG) as MacroPreset[]).map((presetKey) => {
                  const preset = MACRO_PRESET_CONFIG[presetKey];
                  const active = profile.macroPreset === presetKey;
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() =>
                        onChangeProfile((p) => ({ ...p, macroPreset: presetKey }))
                      }
                      className={`flex items-start justify-between rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                          : "border-[var(--border)] bg-[var(--bg-subtle)]/40 hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold">{preset.label}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--muted)]">
                          {preset.description}
                        </div>
                      </div>
                      {active ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Analytics & Formula Column */}
        <div className="space-y-5 lg:col-span-5">
          {/* Output Summary */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
              <Calculator className="h-4 w-4" />
              <span>Your Daily Calorie Intake Plan</span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="font-mono text-4xl font-extrabold tracking-tight tabular-nums">
                {targets.targetCalories.toLocaleString()}
              </span>
              <span className="text-sm font-medium text-[var(--muted)]">kcal / day</span>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Estimated pace:{" "}
              <strong className="text-[var(--fg)]">
                {targets.weeklyChangeKg === 0
                  ? "Weight maintenance"
                  : `${targets.weeklyChangeKg > 0 ? "+" : ""}${targets.weeklyChangeKg} kg / week`}
              </strong>
            </p>

            {/* Formula Steps */}
            <div className="mt-4 space-y-2 rounded-xl bg-[var(--bg-subtle)] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">1. Basal Metabolic Rate (Mifflin-St Jeor)</span>
                <span className="font-mono font-bold tabular-nums">{targets.bmr} kcal</span>
              </div>
              <div className="text-[11px] font-mono text-[var(--muted)]">
                10&times;{profile.weightKg} + 6.25&times;{profile.heightCm} &minus; 5&times;{profile.age}{" "}
                {profile.gender === "male" ? "+ 5" : "\u2212 161"}
              </div>
              <div className="my-1 border-t border-[var(--border)]" />
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">
                  2. Maintenance TDEE (&times;{ACTIVITY_CONFIG[profile.activityLevel].multiplier})
                </span>
                <span className="font-mono font-bold tabular-nums">{targets.tdee} kcal</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">3. Goal Adjustment</span>
                <span className="font-mono font-bold text-[var(--primary)] tabular-nums">
                  {targets.calorieDelta >= 0 ? `+${targets.calorieDelta}` : targets.calorieDelta} kcal
                </span>
              </div>
            </div>

            {/* Meal Budget Split */}
            <div className="mt-4">
              <div className="text-xs font-semibold text-[var(--muted)]">
                Recommended Indian Meal Split
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                {(
                  [
                    ["Breakfast", targets.mealBudgets.breakfast],
                    ["Lunch", targets.mealBudgets.lunch],
                    ["Snack", targets.mealBudgets.snack],
                    ["Dinner", targets.mealBudgets.dinner],
                  ] as const
                ).map(([label, kcal]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/40 py-2"
                  >
                    <div className="text-[10px] font-medium text-[var(--muted)]">{label}</div>
                    <div className="mt-0.5 font-mono text-xs font-bold tabular-nums">{kcal}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* South Asian / Indian BMI Scale Card */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Body Mass Index (Indian Consensus)</h3>
                <p className="text-[11px] text-[var(--muted)]">
                  ICMR &amp; Consensus Group cutoffs tailored for South Asian body composition
                </p>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-extrabold tabular-nums">
                  {targets.bmi}
                </div>
                <div className="text-[11px] font-semibold text-[var(--primary)]">
                  {targets.bmiCategoryIndia.label}
                </div>
              </div>
            </div>

            {/* Visual Color Bar */}
            <div className="relative mt-5">
              <div className="flex h-3 w-full overflow-hidden rounded-full">
                <div className="w-[22.5%] bg-sky-400" title="Underweight < 18.5" />
                <div className="w-[22.5%] bg-emerald-500" title="Optimal 18.5 - 22.9" />
                <div className="w-[10%] bg-amber-400" title="Overweight 23.0 - 24.9" />
                <div className="w-[45%] bg-rose-500" title="Obese >= 25.0" />
              </div>
              <div
                className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 rounded-full bg-[var(--fg)] ring-2 ring-[var(--card)] transition-all duration-300"
                style={{ left: `${bmiMarkerPct}%` }}
              />
              <div className="mt-2 flex justify-between font-mono text-[10px] text-[var(--muted)]">
                <span>14</span>
                <span>18.5</span>
                <span>23.0</span>
                <span>25.0</span>
                <span>34</span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs">
              <span className="text-[var(--muted)]">Healthy weight for {profile.heightCm} cm:</span>
              <span className="font-mono font-bold tabular-nums">
                {targets.healthyWeightRangeKg[0]} &ndash; {targets.healthyWeightRangeKg[1]} kg
              </span>
            </div>
          </div>

          {/* 7-Day Intake vs Target SVG Chart */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">7-Day Calorie Trend</h3>
              <span className="text-[11px] text-[var(--muted)]">
                Dashed line: {targets.targetCalories} kcal
              </span>
            </div>
            <div className="mt-4">
              <svg viewBox="0 0 320 120" className="w-full overflow-visible">
                {/* Target dashed line */}
                {(() => {
                  const y = 96 - (targets.targetCalories / maxChartKcal) * 84;
                  return (
                    <line
                      x1="6"
                      y1={y}
                      x2="314"
                      y2={y}
                      stroke="var(--primary)"
                      strokeDasharray="4 4"
                      strokeWidth="1.5"
                    />
                  );
                })()}
                {last7Days.map((day, idx) => {
                  const barH = Math.max(3, (day.totalKcal / maxChartKcal) * 84);
                  const x = 14 + idx * 44;
                  const y = 96 - barH;
                  const over = day.totalKcal > targets.targetCalories;
                  return (
                    <g key={day.dateKey}>
                      <rect
                        x={x}
                        y={y}
                        width="24"
                        height={barH}
                        rx="6"
                        fill={
                          day.totalKcal === 0
                            ? "var(--border)"
                            : over
                            ? "var(--rose)"
                            : "var(--emerald)"
                        }
                      />
                      <text
                        x={x + 12}
                        y="113"
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--muted)"
                      >
                        {day.label}
                      </text>
                      {day.totalKcal > 0 ? (
                        <text
                          x={x + 12}
                          y={Math.max(10, y - 4)}
                          textAnchor="middle"
                          fontSize="9"
                          fill="var(--fg)"
                        >
                          {day.totalKcal}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import React, { useMemo, useState } from "react";
import {
  Activity,
  Award,
  Check,
  Flame,
  LineChart,
  Scale,
  Settings,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { BodyCalculator } from "@/components/BodyCalculator";
import type {
  DailyTargets,
  LoggedFoodEntry,
  UserProfile,
  WeightCheckIn,
  WorkoutEntry,
} from "@/lib/types";

const OpenSourceCredits = dynamic(
  () => import("@/components/OpenSourceCredits").then((m) => m.OpenSourceCredits),
  { ssr: false }
);

type ProfileSubTab = "progress" | "calculator";

interface ProgressProfileViewProps {
  profile: UserProfile;
  targets: DailyTargets;
  selectedDate: string;
  entries: LoggedFoodEntry[];
  workouts: WorkoutEntry[];
  weightHistory: WeightCheckIn[];
  onChangeProfile: (updater: (prev: UserProfile) => UserProfile) => void;
  onLogWeightCheckIn: (weightKg: number, note?: string) => void;
  onOpenSettings: () => void;
}

export function ProgressProfileView({
  profile,
  targets,
  selectedDate,
  entries,
  workouts,
  weightHistory,
  onChangeProfile,
  onLogWeightCheckIn,
  onOpenSettings,
}: ProgressProfileViewProps) {
  const [subTab, setSubTab] = useState<ProfileSubTab>("progress");
  const [checkInWeight, setCheckInWeight] = useState<number>(profile.weightKg);
  const [checkInNote, setCheckInNote] = useState("");
  const [savedToast, setSavedToast] = useState(false);
  const [showSources, setShowSources] = useState(false);

  const sortedWeights = useMemo(
    () => [...weightHistory].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [weightHistory]
  );

  const last10Weights = sortedWeights.slice(-10);
  const weightDelta =
    sortedWeights.length >= 2
      ? Math.round(
          (sortedWeights[sortedWeights.length - 1].weightKg -
            sortedWeights[0].weightKg) *
            10
        ) / 10
      : 0;

  const progress7Days = useMemo(() => {
    const today = new Date(`${selectedDate}T00:00:00`);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - i));
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-IN", { weekday: "short" });
      const foodKcal = entries
        .filter((e) => e.dateKey === dateKey)
        .reduce((acc, e) => acc + e.macros.kcal, 0);
      const burnKcal = workouts
        .filter((w) => w.dateKey === dateKey)
        .reduce((acc, w) => acc + w.caloriesBurned, 0);
      const workoutCount = workouts.filter((w) => w.dateKey === dateKey).length;
      const netKcal = Math.round(foodKcal) - Math.round(burnKcal);
      return {
        dateKey,
        label,
        foodKcal: Math.round(foodKcal),
        burnKcal: Math.round(burnKcal),
        netKcal,
        workoutCount,
      };
    });
  }, [entries, workouts, selectedDate]);

  const weeklySummary = useMemo(() => {
    const activeDays = progress7Days.filter(
      (d) => d.foodKcal > 0 || d.burnKcal > 0
    );
    const totalBurn = progress7Days.reduce((a, d) => a + d.burnKcal, 0);
    const workoutDays = progress7Days.filter((d) => d.workoutCount > 0).length;
    const avgNet =
      activeDays.length > 0
        ? Math.round(
            activeDays.reduce((a, d) => a + d.netKcal, 0) / activeDays.length
          )
        : 0;
    const projectedWeeklyKg =
      activeDays.length > 0
        ? Math.round((((avgNet - targets.tdee) * 7) / 7700) * 100) / 100
        : targets.weeklyChangeKg;
    return {
      totalBurn,
      workoutDays,
      activeDays: activeDays.length,
      avgNet,
      projectedWeeklyKg,
    };
  }, [progress7Days, targets.tdee, targets.weeklyChangeKg]);

  const maxEnergy = Math.max(
    targets.targetCalories * 1.15,
    ...progress7Days.map((d) => Math.max(d.foodKcal, d.burnKcal)),
    2200
  );

  const handleSaveWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const safeKg = Math.max(30, Math.min(250, Number(checkInWeight) || profile.weightKg));
    onLogWeightCheckIn(safeKg, checkInNote.trim() || undefined);
    setCheckInNote("");
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[var(--border)] bg-[var(--card)] p-3 sm:p-4 shadow-xs">
        <div className="flex gap-1.5 overflow-x-auto">
          {(
            [
              { id: "progress", label: "Progress & Weight", icon: LineChart },
              { id: "calculator", label: "Body & BMR", icon: Scale },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--primary)] text-[var(--primary-fg)] shadow-xs"
                    : "bg-[var(--bg-subtle)] text-[var(--muted)] hover:text-[var(--fg)]"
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
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--border-strong)]"
        >
          <Settings className="h-3.5 w-3.5" />
          <span>CSV &amp; Settings</span>
        </button>
      </div>

      {subTab === "progress" ? (
        <div className="space-y-5">
          {/* 4 Progress Summary KPI Tiles */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="text-[11px] font-medium text-[var(--muted)]">
                Current Weight
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                {profile.weightKg} kg
              </div>
              <div className="mt-1 text-[11px] text-[var(--muted)]">
                Healthy: {targets.healthyWeightRangeKg[0]}&ndash;
                {targets.healthyWeightRangeKg[1]} kg
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="text-[11px] font-medium text-[var(--muted)]">
                Logged Weight Shift
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-extrabold tabular-nums">
                {weightDelta <= 0 ? (
                  <TrendingDown className="h-5 w-5 text-[var(--emerald)]" />
                ) : (
                  <TrendingUp className="h-5 w-5 text-[var(--amber)]" />
                )}
                <span>
                  {weightDelta > 0 ? "+" : ""}
                  {weightDelta} kg
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[var(--muted)]">
                {sortedWeights.length} check-in{sortedWeights.length === 1 ? "" : "s"} recorded
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="text-[11px] font-medium text-[var(--muted)]">
                7-Day Workout Burn
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-[var(--emerald)] tabular-nums">
                {weeklySummary.totalBurn.toLocaleString()} kcal
              </div>
              <div className="mt-1 text-[11px] text-[var(--muted)]">
                {weeklySummary.workoutDays} / 7 active workout days
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm">
              <div className="text-[11px] font-medium text-[var(--muted)]">
                Pace Estimate
              </div>
              <div className="mt-1 font-mono text-2xl font-extrabold text-[var(--primary)] tabular-nums">
                {weeklySummary.projectedWeeklyKg > 0 ? "+" : ""}
                {weeklySummary.projectedWeeklyKg} kg/wk
              </div>
              <div className="mt-1 text-[11px] text-[var(--muted)]">
                Avg net:{" "}
                {weeklySummary.avgNet > 0
                  ? `${weeklySummary.avgNet} kcal`
                  : "Log meals to compute"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Weight Check-In & Trend Line Chart */}
            <section className="lg:col-span-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Scale className="h-4 w-4 text-[var(--primary)]" />
                  <span>Weight Check-In &amp; Trend</span>
                </div>
                <span className="text-[11px] text-[var(--muted)]">
                  Target BMI 18.5&ndash;22.9 ({targets.healthyWeightRangeKg[0]}&ndash;
                  {targets.healthyWeightRangeKg[1]} kg)
                </span>
              </div>

              <form onSubmit={handleSaveWeight} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className="text-[11px] font-semibold text-[var(--muted)]">
                    Weight for {selectedDate} (kg)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={250}
                    step={0.1}
                    value={checkInWeight}
                    onChange={(e) => setCheckInWeight(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 font-mono text-sm font-bold"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className="text-[11px] font-semibold text-[var(--muted)]">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    value={checkInNote}
                    onChange={(e) => setCheckInNote(e.target.value)}
                    placeholder="Morning fasted..."
                    className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--primary)] px-3 py-2.5 text-xs font-bold text-[var(--primary-fg)] transition hover:opacity-90"
                  >
                    {savedToast ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <span>Check In</span>
                    )}
                  </button>
                </div>
              </form>

              {/* Weight Trend SVG */}
              {last10Weights.length > 0 ? (
                <div className="pt-2">
                  <svg viewBox="0 0 340 120" className="w-full overflow-visible">
                    {(() => {
                      const vals = last10Weights.map((w) => w.weightKg);
                      const minW = Math.min(...vals, targets.healthyWeightRangeKg[1]) - 1.5;
                      const maxW = Math.max(...vals, targets.healthyWeightRangeKg[1]) + 1.5;
                      const span = Math.max(2, maxW - minW);
                      const coords = last10Weights.map((w, i) => {
                        const x =
                          last10Weights.length === 1
                            ? 170
                            : 24 + (i / (last10Weights.length - 1)) * 292;
                        const y = 92 - ((w.weightKg - minW) / span) * 74;
                        return { x, y, ...w };
                      });
                      const pathD = coords
                        .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x} ${c.y}`)
                        .join(" ");
                      return (
                        <>
                          {coords.length > 1 ? (
                            <path
                              d={pathD}
                              fill="none"
                              stroke="var(--primary)"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                            />
                          ) : null}
                          {coords.map((c) => (
                            <g key={c.dateKey}>
                              <circle
                                cx={c.x}
                                cy={c.y}
                                r="4.5"
                                fill="var(--card)"
                                stroke="var(--primary)"
                                strokeWidth="2.5"
                              />
                              <text
                                x={c.x}
                                y={c.y - 9}
                                textAnchor="middle"
                                fontSize="9.5"
                                fill="var(--fg)"
                                fontWeight="700"
                              >
                                {c.weightKg}
                              </text>
                              <text
                                x={c.x}
                                y="112"
                                textAnchor="middle"
                                fontSize="9"
                                fill="var(--muted)"
                              >
                                {c.dateKey.slice(5)}
                              </text>
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                </div>
              ) : null}
            </section>

            {/* 7-Day Net Energy Balance (Food In vs Workout Burn) */}
            <section className="lg:col-span-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Flame className="h-4 w-4 text-[var(--primary)]" />
                  <span>7-Day Food In vs. Exercise Burn</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[var(--muted)]">
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[var(--primary)]" />
                    Food
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[var(--emerald)]" />
                    Burn
                  </span>
                  <span>Target: {targets.targetCalories}</span>
                </div>
              </div>

              <svg viewBox="0 0 340 130" className="w-full overflow-visible">
                {(() => {
                  const targetY = 100 - (targets.targetCalories / maxEnergy) * 86;
                  return (
                    <line
                      x1="8"
                      y1={targetY}
                      x2="332"
                      y2={targetY}
                      stroke="var(--muted)"
                      strokeDasharray="4 4"
                      strokeWidth="1.25"
                    />
                  );
                })()}
                {progress7Days.map((day, idx) => {
                  const xBase = 16 + idx * 46;
                  const foodH =
                    day.foodKcal > 0
                      ? Math.max(4, (day.foodKcal / maxEnergy) * 86)
                      : 3;
                  const burnH =
                    day.burnKcal > 0
                      ? Math.max(4, (day.burnKcal / maxEnergy) * 86)
                      : 3;
                  return (
                    <g key={day.dateKey}>
                      <rect
                        x={xBase}
                        y={100 - foodH}
                        width="13"
                        height={foodH}
                        rx="4"
                        fill={
                          day.foodKcal === 0 ? "var(--border)" : "var(--primary)"
                        }
                      />
                      <rect
                        x={xBase + 16}
                        y={100 - burnH}
                        width="13"
                        height={burnH}
                        rx="4"
                        fill={
                          day.burnKcal === 0 ? "var(--border)" : "var(--emerald)"
                        }
                      />
                      <text
                        x={xBase + 14.5}
                        y="117"
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--muted)"
                      >
                        {day.label}
                      </text>
                      {day.foodKcal > 0 || day.burnKcal > 0 ? (
                        <text
                          x={xBase + 14.5}
                          y="128"
                          textAnchor="middle"
                          fontSize="8.5"
                          fill="var(--fg)"
                        >
                          {day.netKcal}
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </svg>

              <div className="flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs">
                <span className="flex items-center gap-1.5 text-[var(--muted)]">
                  <Activity className="h-3.5 w-3.5 text-[var(--emerald)]" />
                  Bottom numbers show Net kcal (Food &minus; Burn)
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--fg)]">
                  <Award className="h-3.5 w-3.5 text-[var(--primary)]" />
                  {weeklySummary.activeDays}d logged
                </span>
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {subTab === "calculator" ? (
        <BodyCalculator
          profile={profile}
          targets={targets}
          allEntries={entries}
          onChangeProfile={onChangeProfile}
        />
      ) : null}

      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowSources((v) => !v)}
          className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--fg)] underline underline-offset-4"
        >
          {showSources
            ? "Hide Model Benchmarks & Open-Source Datasets"
            : "View Model Benchmarks & Open-Source Datasets"}
        </button>
        {showSources ? (
          <div className="mt-4">
            <OpenSourceCredits />
          </div>
        ) : null}
      </div>
    </div>
  );
}

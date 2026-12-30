"use client";

import React from "react";
import { Download, KeyRound, RotateCcw, X } from "lucide-react";
import type { LoggedFoodEntry, WorkoutEntry } from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  geminiApiKey: string;
  geminiServerConfigured: boolean;
  entries: LoggedFoodEntry[];
  workouts: WorkoutEntry[];
  onClose: () => void;
  onChangeApiKey: (key: string) => void;
  onClearDiary: () => void;
}

export function SettingsModal({
  open,
  geminiApiKey,
  geminiServerConfigured,
  entries,
  workouts,
  onClose,
  onChangeApiKey,
  onClearDiary,
}: SettingsModalProps) {
  if (!open) return null;

  const exportCsv = () => {
    const headers = [
      "date",
      "meal_slot",
      "food_name",
      "prep_style",
      "serving",
      "grams",
      "kcal",
      "protein_g",
      "carbs_g",
      "fat_g",
      "fiber_g",
      "source",
    ];
    const rows = entries.map((e) =>
      [
        e.dateKey,
        e.mealSlot,
        `"${e.foodName.replace(/"/g, '""')}"`,
        e.preparationStyle,
        `"${e.servingLabel.replace(/"/g, '""')}"`,
        e.grams,
        e.macros.kcal,
        e.macros.proteinG,
        e.macros.carbsG,
        e.macros.fatG,
        e.macros.fiberG,
        e.source,
      ].join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `thalilens-diary-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportWorkoutCsv = () => {
    const headers = [
      "date",
      "exercise_name",
      "category",
      "primary_muscle",
      "equipment",
      "met",
      "duration_mins",
      "sets",
      "reps",
      "weight_lifted_kg",
      "calories_burned",
      "source",
    ];
    const rows = workouts.map((w) =>
      [
        w.dateKey,
        `"${w.exerciseName.replace(/"/g, '""')}"`,
        w.category,
        w.primaryMuscle,
        w.equipment,
        w.met,
        w.durationMins,
        w.sets,
        w.reps,
        w.weightLiftedKg,
        w.caloriesBurned,
        w.source,
      ].join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `thalilens-workouts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-xl space-y-5">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <h3 className="text-base font-bold">AI Vision &amp; Data Settings</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-bold">
            <KeyRound className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Optional Gemini API Key (Full Thali Multi-Dish AI)</span>
          </label>
          <p className="text-[11px] text-[var(--muted)] leading-relaxed">
            Local 46-class ViT ONNX runs 100% free without any key. Adding a Gemini API key unlocks
            whole-thali automatic multi-dish segmentation &amp; gram estimation with{" "}
            <code>gemini-helium</code>. Stored only in your browser&apos;s localStorage.
          </p>
          {geminiServerConfigured ? (
            <div className="rounded-xl bg-[var(--emerald-soft)] px-3 py-2 text-xs font-semibold text-[var(--emerald)]">
              Server GEMINI_API_KEY is already configured in environment.
            </div>
          ) : null}
          <input
            type="password"
            value={geminiApiKey}
            onChange={(e) => onChangeApiKey(e.target.value)}
            placeholder="AIza..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 px-3 py-2 font-mono text-xs outline-none focus:border-[var(--primary)]"
          />
        </div>

        <div className="space-y-2 border-t border-[var(--border)] pt-4">
          <div className="text-xs font-bold">Diary Export &amp; Management</div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportCsv}
              disabled={entries.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--primary)] disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              Food CSV ({entries.length})
            </button>
            <button
              type="button"
              onClick={exportWorkoutCsv}
              disabled={workouts.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--emerald)] disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5" />
              Workout CSV ({workouts.length})
            </button>
            <button
              type="button"
              onClick={() => {
                onClearDiary();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-[var(--rose)] hover:bg-rose-500/20"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear All Logs
            </button>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[var(--fg)] px-4 py-2 text-xs font-bold text-[var(--card)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

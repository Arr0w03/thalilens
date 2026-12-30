"use client";

import React, { useState } from "react";
import {
  Coffee,
  Loader2,
  MessageSquareText,
  Minus,
  Moon,
  Plus,
  Sun,
  Sunset,
  Trash2,
  Utensils,
} from "lucide-react";
import type { ParsedMealSuggestion } from "@/lib/meal-parser";
import type {
  DailyTargets,
  DietPreference,
  LoggedFoodEntry,
  MealSlot,
} from "@/lib/types";

interface MealTimelineProps {
  entries: LoggedFoodEntry[];
  targets: DailyTargets;
  activeMealSlot: MealSlot;
  dietPreference: DietPreference;
  onSelectMealSlot: (slot: MealSlot) => void;
  onLogEntries: (
    entries: Array<Omit<LoggedFoodEntry, "id" | "dateKey" | "timestamp">>
  ) => void;
  onUpdateQuantity: (id: string, delta: number) => void;
  onRemoveEntry: (id: string) => void;
}

const MEAL_SLOTS: Array<{
  key: MealSlot;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "breakfast", label: "Breakfast", icon: Coffee },
  { key: "lunch", label: "Lunch", icon: Sun },
  { key: "snack", label: "Evening Chai & Snacks", icon: Sunset },
  { key: "dinner", label: "Dinner", icon: Moon },
];

const QUICK_PHRASES = [
  "2 chapati, 1 katori dal tadka, 1 katori palak paneer",
  "2 piece idli, 1 katori sambar, 1 cup chai",
  "1 plate rajma chawal",
  "1 poha, 1 cup masala chai",
  "2 aloo paratha, 1 katori curd",
];

export function MealTimeline({
  entries,
  targets,
  activeMealSlot,
  dietPreference,
  onSelectMealSlot,
  onLogEntries,
  onUpdateQuantity,
  onRemoveEntry,
}: MealTimelineProps) {
  const [mealText, setMealText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parsedPreview, setParsedPreview] = useState<ParsedMealSuggestion[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  const handleParse = async (textToParse: string) => {
    const q = textToParse.trim();
    if (!q) return;
    setParsing(true);
    setParseError(null);
    try {
      const res = await fetch("/api/parse-meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: q, diet: dietPreference }),
      });
      const data = (await res.json()) as { items?: ParsedMealSuggestion[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not parse meal");
      setParsedPreview(data.items || []);
      if (!data.items || data.items.length === 0) {
        setParseError("No matching Indian dishes found. Try simpler names like '2 roti, 1 katori dal'.");
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Failed to parse meal.");
    } finally {
      setParsing(false);
    }
  };

  const confirmParsedAll = () => {
    if (parsedPreview.length === 0) return;
    onLogEntries(
      parsedPreview.map((p) => ({
        mealSlot: activeMealSlot,
        foodId: p.food.id,
        foodName: p.food.name,
        hindiName: p.food.hindiName,
        preparationStyle: p.preparationStyle,
        quantity: p.quantity,
        servingUnit: p.unit,
        servingLabel: `${p.quantity} × ${p.unit} (${p.grams} g)`,
        grams: p.grams,
        macros: p.macros,
        source: "text-parser",
      }))
    );
    setParsedPreview([]);
    setMealText("");
  };

  return (
    <div className="space-y-5">
      {/* Desi Natural Language Meal Parser */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
              <MessageSquareText className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold">Quick Desi Meal Logger</h3>
              <p className="text-[11px] text-[var(--muted)]">
                Type Indian units like katori, roti, cup, plate, or dhaba style (inspired by DesiMacros).
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-semibold capitalize text-[var(--muted)]">
            Adding to: <strong className="text-[var(--primary)]">{activeMealSlot}</strong>
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleParse(mealText);
          }}
          className="mt-3 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={mealText}
            onChange={(e) => setMealText(e.target.value)}
            placeholder="e.g. 2 chapati, 1 katori dal tadka, 1 cup masala chai"
            className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5 text-sm outline-none transition focus:border-[var(--primary)]"
          />
          <button
            type="submit"
            disabled={parsing || !mealText.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--fg)] px-4 py-2.5 text-xs font-bold text-[var(--card)] transition hover:opacity-90 disabled:opacity-45"
          >
            {parsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Utensils className="h-4 w-4" />}
            <span>Parse Meal</span>
          </button>
        </form>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => {
                setMealText(phrase);
                void handleParse(phrase);
              }}
              className="rounded-full border border-[var(--border)] bg-[var(--bg-subtle)]/60 px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] transition hover:border-[var(--primary)] hover:text-[var(--fg)]"
            >
              + {phrase}
            </button>
          ))}
        </div>

        {parseError ? (
          <p className="mt-3 text-xs text-[var(--rose)]">{parseError}</p>
        ) : null}

        {parsedPreview.length > 0 ? (
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">
                Parsed {parsedPreview.length} item{parsedPreview.length > 1 ? "s" : ""} &middot;{" "}
                <span className="font-mono text-[var(--primary)]">
                  {Math.round(parsedPreview.reduce((s, p) => s + p.macros.kcal, 0))} kcal total
                </span>
              </span>
              <button
                type="button"
                onClick={confirmParsedAll}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-bold text-[var(--primary-fg)] hover:opacity-90"
              >
                <Plus className="h-3.5 w-3.5" />
                Log All to {activeMealSlot}
              </button>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {parsedPreview.map((item, idx) => (
                <div
                  key={`${item.food.id}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold">{item.food.name}</span>
                    <span className="ml-2 text-[var(--muted)]">
                      {item.quantity} &times; {item.unit} ({item.grams}g &middot; {item.preparationStyle})
                    </span>
                  </div>
                  <div className="font-mono tabular-nums text-[var(--muted)]">
                    <strong className="text-[var(--fg)]">{item.macros.kcal} kcal</strong> &middot; P{" "}
                    {item.macros.proteinG}g &middot; C {item.macros.carbsG}g &middot; F {item.macros.fatG}g
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* 4 Meal Slots Timeline */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {MEAL_SLOTS.map(({ key, label, icon: Icon }) => {
          const slotEntries = entries.filter((e) => e.mealSlot === key);
          const slotKcal = Math.round(
            slotEntries.reduce((acc, e) => acc + e.macros.kcal, 0)
          );
          const budget = targets.mealBudgets[key];
          const pct = Math.min(100, Math.round((slotKcal / Math.max(1, budget)) * 100));
          const isActive = activeMealSlot === key;

          return (
            <div
              key={key}
              onClick={() => onSelectMealSlot(key)}
              className={`cursor-pointer rounded-2xl border p-4 shadow-sm transition ${
                isActive
                  ? "border-[var(--primary)] bg-[var(--card)] ring-1 ring-[var(--primary)]/20"
                  : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${
                      isActive
                        ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                        : "bg-[var(--bg-subtle)] text-[var(--muted)]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="text-sm font-bold">{label}</h4>
                    <p className="text-[11px] text-[var(--muted)] tabular-nums">
                      Budget: {budget} kcal
                    </p>
                  </div>
                </div>

                <div className="text-right font-mono">
                  <span className="text-base font-extrabold tabular-nums">{slotKcal}</span>
                  <span className="ml-1 text-[11px] text-[var(--muted)]">kcal</span>
                </div>
              </div>

              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    slotKcal > budget ? "bg-[var(--rose)]" : "bg-[var(--emerald)]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {slotEntries.length === 0 ? (
                <p className="mt-4 py-3 text-center text-xs text-[var(--muted)]">
                  Nothing logged for {label.toLowerCase()} yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-[var(--border)]">
                  {slotEntries.map((entry) => (
                    <div
                      key={entry.id}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold">{entry.foodName}</span>
                          <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] capitalize text-[var(--muted)]">
                            {entry.preparationStyle}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--muted)] tabular-nums">
                          {entry.servingLabel} &middot; P {entry.macros.proteinG}g &middot; C{" "}
                          {entry.macros.carbsG}g &middot; F {entry.macros.fatG}g
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold tabular-nums mr-1">
                          {Math.round(entry.macros.kcal)}
                        </span>
                        <button
                          type="button"
                          aria-label="Decrease portion"
                          onClick={() => onUpdateQuantity(entry.id, -0.5)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Increase portion"
                          onClick={() => onUpdateQuantity(entry.id, 0.5)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete entry"
                          onClick={() => onRemoveEntry(entry.id)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[var(--muted)] hover:text-[var(--rose)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Check,
  Clock,
  Database,
  Filter,
  Loader2,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import { calculateFoodMacros } from "@/lib/macro-math";
import type {
  DietPreference,
  FoodItem,
  LoggedFoodEntry,
  MealSlot,
  PreparationStyle,
} from "@/lib/types";

interface FoodExplorerProps {
  activeMealSlot: MealSlot;
  dietPreference: DietPreference;
  onLogEntries: (
    entries: Array<Omit<LoggedFoodEntry, "id" | "dateKey" | "timestamp">>
  ) => void;
}

const CATEGORIES = [
  "All",
  "Breads & Rotis",
  "Dals & Legumes",
  "Curries & Sabzi",
  "South Indian",
  "Rice & Biryani",
  "Snacks & Street Food",
  "Sweets & Mithai",
  "Beverages",
  "Sides & Chutneys",
  "Ingredients & Raw (IFCT)",
];

interface RecipePreview {
  id: string;
  name: string;
  cuisine: string;
  course: string;
  diet: string;
  prepMins: number;
  cookMins: number;
  ingredients: string[];
  instructions: string;
}

export function FoodExplorer({
  activeMealSlot,
  dietPreference,
  onLogEntries,
}: FoodExplorerProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [dietOverride, setDietOverride] = useState<DietPreference | null>(null);
  const diet = dietOverride ?? dietPreference;
  const [items, setItems] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [prepStyle, setPrepStyle] = useState<PreparationStyle>("home");
  const [qty, setQty] = useState(1);
  const [customGrams, setCustomGrams] = useState<number | undefined>(undefined);
  const [recipes, setRecipes] = useState<RecipePreview[]>([]);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) {
      return;
    }
    const controller = new AbortController();
    fetch(`/api/recipes?q=${encodeURIComponent(selected.name)}&limit=2`, {
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((d: { recipes?: RecipePreview[] }) => setRecipes(d.recipes || []))
      .catch(() => {});
    return () => controller.abort();
  }, [selected]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          q: query,
          category,
          diet,
          limit: "48",
        });
        const res = await fetch(`/api/foods?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { items?: FoodItem[] };
        setItems(data.items || []);
      } catch {
        // ignore abort
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, category, diet]);

  const handleQuickAdd = (
    food: FoodItem,
    customQty = 1,
    style: PreparationStyle = "home",
    gramsOverride?: number
  ) => {
    const calc = calculateFoodMacros(food, customQty, style, gramsOverride);
    onLogEntries([
      {
        mealSlot: activeMealSlot,
        foodId: food.id,
        foodName: food.name,
        hindiName: food.hindiName,
        preparationStyle: style,
        quantity: customQty,
        servingUnit: food.servingUnit,
        servingLabel: calc.servingLabel,
        grams: calc.grams,
        macros: calc.macros,
        source: "manual",
      },
    ]);
    setJustAddedId(food.id);
    setTimeout(() => setJustAddedId(null), 1500);
  };

  return (
    <div className="space-y-5">
      {/* Search & Filters Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-semibold tracking-tight">
              Indian Food, Nutrition 5K &amp; Recipe Explorer
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Search 6,671 verified foods &amp; 6,871 recipes across Anuvaad INDB 2024, Nutrition 5K, Katori, and IFCT 2017.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">
            <Database className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Supports English &amp; Hinglish (roti, chawal, dahi)</span>
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dal makhani, masala dosa, poha, bajra, paneer..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--primary)]"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[var(--muted)]" />
            <select
              value={diet}
              onChange={(e) => setDietOverride(e.target.value as DietPreference)}
              className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/50 px-3 py-2.5 text-xs font-semibold"
            >
              <option value="all">All Diets</option>
              <option value="veg">Pure Veg</option>
              <option value="egg">Eggetarian</option>
              <option value="jain">Jain</option>
            </select>
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                category === cat
                  ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                  : "border border-[var(--border)] bg-[var(--bg-subtle)]/60 text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Dish Results List */}
        <div className={`${selected ? "lg:col-span-7" : "lg:col-span-12"}`}>
          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] py-16">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--primary)]" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] py-14 text-center text-sm text-[var(--muted)]">
              No Indian foods matched &ldquo;{query}&rdquo;. Try another spelling or clear category filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {items.map((item) => {
                const isSelected = selected?.id === item.id;
                const added = justAddedId === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setSelected(item);
                      setPrepStyle("home");
                      setQty(1);
                      setCustomGrams(undefined);
                      setRecipes([]);
                    }}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      isSelected
                        ? "border-[var(--primary)] bg-[var(--card)] ring-1 ring-[var(--primary)]/20"
                        : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              item.diet === "veg"
                                ? "bg-emerald-500"
                                : item.diet === "egg"
                                ? "bg-amber-500"
                                : "bg-rose-500"
                            }`}
                            title={item.diet}
                          />
                          <h3 className="truncate text-sm font-bold">{item.name}</h3>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--muted)]">
                          {item.hindiName ? `${item.hindiName} · ` : ""}
                          {item.servingLabel}
                        </p>
                      </div>

                      <div className="shrink-0 text-right font-mono">
                        <div className="text-sm font-extrabold text-[var(--primary)] tabular-nums">
                          {Math.round(item.perServing.kcal)} kcal
                        </div>
                        <div className="text-[10px] text-[var(--muted)]">
                          {item.per100g.kcal}/100g
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-[var(--muted)] tabular-nums">
                        <span>P {item.perServing.proteinG}g</span>
                        <span>&middot;</span>
                        <span>C {item.perServing.carbsG}g</span>
                        <span>&middot;</span>
                        <span>F {item.perServing.fatG}g</span>
                        {item.variants ? (
                          <span className="ml-1 rounded bg-[var(--primary-soft)] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[var(--primary)]">
                            Home/Dhaba
                          </span>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleQuickAdd(item);
                        }}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                          added
                            ? "bg-[var(--emerald-soft)] text-[var(--emerald)]"
                            : "bg-[var(--bg-subtle)] text-[var(--fg)] hover:bg-[var(--primary)] hover:text-[var(--primary-fg)]"
                        }`}
                      >
                        {added ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                        <span>{added ? "Logged" : "Add"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Dish Inspector */}
        {selected ? (
          <div className="lg:col-span-5">
            <div className="sticky top-20 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--muted)]">
                    {selected.source} {selected.indbCode ? `· ${selected.indbCode}` : ""}
                  </span>
                  <h3 className="mt-2 text-lg font-bold">{selected.name}</h3>
                  {selected.hindiName ? (
                    <p className="text-xs text-[var(--muted)]">{selected.hindiName}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="text-xs text-[var(--muted)] hover:text-[var(--fg)]"
                >
                  Close
                </button>
              </div>

              {/* Prep style & Quantity */}
              <div className="space-y-3 rounded-xl bg-[var(--bg-subtle)]/60 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)]">Preparation Style</span>
                  <div className="flex gap-1">
                    {(["home", "restaurant", "dhaba"] as PreparationStyle[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setPrepStyle(st)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition ${
                          prepStyle === st
                            ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                            : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted)]"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--muted)]">Servings</span>
                  <div className="flex gap-1">
                    {[0.5, 1, 1.5, 2, 3].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => {
                          setQty(q);
                          setCustomGrams(undefined);
                        }}
                        className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold transition ${
                          qty === q && customGrams == null
                            ? "bg-[var(--fg)] text-[var(--card)]"
                            : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted)]"
                        }`}
                      >
                        {q}&times;
                      </button>
                    ))}
                  </div>
                </div>

                {selected.multiServings && selected.multiServings.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {selected.multiServings.map((srv) => (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => {
                          setCustomGrams(srv.amount);
                          setQty(1);
                        }}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                          customGrams === srv.amount
                            ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                            : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted)]"
                        }`}
                      >
                        {srv.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {(() => {
                const calc = calculateFoodMacros(selected, qty, prepStyle, customGrams);
                return (
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <div className="text-xs text-[var(--muted)]">
                          {calc.servingLabel} ({calc.grams} g)
                        </div>
                        <div className="font-mono text-3xl font-extrabold text-[var(--primary)] tabular-nums">
                          {calc.macros.kcal} kcal
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleQuickAdd(selected, qty, prepStyle, customGrams)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 py-2 text-xs font-bold text-[var(--primary-fg)] hover:opacity-90"
                      >
                        <Plus className="h-4 w-4" />
                        Add to {activeMealSlot}
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center">
                      {[
                        ["Protein", `${calc.macros.proteinG}g`],
                        ["Carbs", `${calc.macros.carbsG}g`],
                        ["Fat", `${calc.macros.fatG}g`],
                        ["Fiber", `${calc.macros.fiberG}g`],
                      ].map(([lbl, val]) => (
                        <div
                          key={lbl}
                          className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/40 py-2"
                        >
                          <div className="text-[10px] text-[var(--muted)]">{lbl}</div>
                          <div className="font-mono text-xs font-bold tabular-nums">{val}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Micronutrients from INDB if present */}
              {selected.micronutrients &&
              Object.values(selected.micronutrients).some((v) => v && v > 0) ? (
                <div className="rounded-xl border border-[var(--border)] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                    <span>INDB Micronutrients (per standard serving)</span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                    {selected.micronutrients.calciumMg != null ? (
                      <div>
                        <span className="text-[var(--muted)]">Calcium:</span>{" "}
                        <strong className="font-mono">{selected.micronutrients.calciumMg} mg</strong>
                      </div>
                    ) : null}
                    {selected.micronutrients.ironMg != null ? (
                      <div>
                        <span className="text-[var(--muted)]">Iron:</span>{" "}
                        <strong className="font-mono">{selected.micronutrients.ironMg} mg</strong>
                      </div>
                    ) : null}
                    {selected.micronutrients.potassiumMg != null ? (
                      <div>
                        <span className="text-[var(--muted)]">Potassium:</span>{" "}
                        <strong className="font-mono">{selected.micronutrients.potassiumMg} mg</strong>
                      </div>
                    ) : null}
                    {selected.micronutrients.sodiumMg != null ? (
                      <div>
                        <span className="text-[var(--muted)]">Sodium:</span>{" "}
                        <strong className="font-mono">{selected.micronutrients.sodiumMg} mg</strong>
                      </div>
                    ) : null}
                    {selected.micronutrients.vitCMg != null ? (
                      <div>
                        <span className="text-[var(--muted)]">Vit C:</span>{" "}
                        <strong className="font-mono">{selected.micronutrients.vitCMg} mg</strong>
                      </div>
                    ) : null}
                    {selected.micronutrients.sugarG != null ? (
                      <div>
                        <span className="text-[var(--muted)]">Free Sugar:</span>{" "}
                        <strong className="font-mono">{selected.micronutrients.sugarG} g</strong>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* Matching Recipe from Cleaned Indian Recipes Dataset */}
              {recipes.length > 0 ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <BookOpen className="h-3.5 w-3.5 text-[var(--primary)]" />
                      <span>{recipes[0].name}</span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--muted)]">
                      <Clock className="h-3 w-3" />
                      {recipes[0].prepMins + recipes[0].cookMins}m &middot; {recipes[0].cuisine}
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--muted)]">
                    <strong className="text-[var(--fg)]">Ingredients:</strong>{" "}
                    {recipes[0].ingredients.slice(0, 8).join(", ")}
                    {recipes[0].ingredients.length > 8 ? "..." : ""}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--muted)] line-clamp-4">
                    {recipes[0].instructions}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

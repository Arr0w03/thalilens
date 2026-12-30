"use client";

import React, { useEffect, useState } from "react";
import {
  Award,
  Cpu,
  Database,
  ExternalLink,
  GitBranch,
  Scale,
  Sparkles,
} from "lucide-react";

const DATA_SOURCES = [
  {
    name: "Anuvaad Indian Nutrient Databank (INDB 2024)",
    repo: "lindsayjaacks/Indian-Nutrient-Databank-INDB-",
    url: "https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-",
    badge: "1,002 Cooked Recipes",
    detail:
      "Peer-reviewed open-access Indian Nutrient Databank linking ICMR-NIN IFCT 2017 raw ingredients to cooked Indian dishes with household serving sizes & micronutrients.",
  },
  {
    name: "Indian Food Nutrition 5K",
    repo: "thebarbellcrew/indian-food-nutrition-5k",
    url: "https://huggingface.co/datasets/thebarbellcrew/indian-food-nutrition-5k",
    badge: "MIT · 5,020 Foods",
    detail:
      "5,020 Indian dishes with multi-serving household gram presets (piece, katori, plate), Hindi names, and Hinglish search aliases.",
  },
  {
    name: "Cleaned Indian Food Recipes Dataset",
    repo: "sooryaprakash12 / kanishk307",
    url: "https://www.kaggle.com/datasets/sooryaprakash12/cleaned-indian-recipes-dataset",
    badge: "6,871 Recipes",
    detail:
      "Comprehensive cleaned Indian culinary recipe corpus with regional cuisines, prep/cook durations, cleaned ingredients, and instructions.",
  },
  {
    name: "Katori Indian Food Nutrition Dataset",
    repo: "Vshivam01/indian-food-nutrition-dataset",
    url: "https://github.com/Vshivam01/indian-food-nutrition-dataset",
    badge: "CC BY 4.0 · Home / Dhaba",
    detail:
      "Recipe-level Indian meal dataset capturing preparation variance across Home, Restaurant, and Dhaba cooking styles with katori/plate gram weights.",
  },
  {
    name: "IFCT 2017 Indian Nutrition Data",
    repo: "prabhubng/indian-nutrition-data",
    url: "https://github.com/prabhubng/indian-nutrition-data",
    badge: "CC0-1.0 · 620 Staples",
    detail:
      "Open ICMR-NIN raw foods & Indian pantry ingredients complete with Hindi names for bilingual Hinglish search.",
  },
  {
    name: "Sangat Open Indian Food DB",
    repo: "akashthawaitcc/sangat-food-db",
    url: "https://github.com/akashthawaitcc/sangat-food-db",
    badge: "CC BY-SA 4.0 · Portions",
    detail:
      "Standard Indian kitchen portion calibration schema (small/medium/large katori ml-to-gram conversions, roti diameters, rice cups, and tadka spoons).",
  },
  {
    name: "DesiMacros Calorie Engine",
    repo: "vidit-16/DesiMacros",
    url: "https://github.com/vidit-16/DesiMacros",
    badge: "MIT · TDEE & Parser",
    detail:
      "Architecture inspiration for Mifflin-St Jeor TDEE calculations and plain-English Indian meal parsing ('2 roti + 1 katori dal tadka').",
  },
  {
    name: "Free Exercise DB (Fitness Tracker)",
    repo: "yuhonas/free-exercise-db",
    url: "https://github.com/yuhonas/free-exercise-db",
    badge: "Unlicense · 897 Exercises",
    detail:
      "Public-domain strength, cardio, stretching, and plyometrics exercise library with primary/secondary muscles, equipment filters, instructions, and Compendium MET calorie burn.",
  },
];

const MODEL_AND_VISION_SOURCES = [
  {
    name: "bharat-raghunathan/indian-foods-dataset",
    url: "https://huggingface.co/datasets/bharat-raghunathan/indian-foods-dataset",
    badge: "CC0-1.0 · 4,770 Images",
    detail:
      "Primary 15-class Indian food classification dataset (biryani, dosa, naan, panipuri, vadapav, dhokla, etc.) used for custom model training & held-out testing.",
  },
  {
    name: "SohlHealth/enhanced-indian-food-classification",
    url: "https://huggingface.co/datasets/SohlHealth/enhanced-indian-food-classification",
    badge: "CC BY 4.0 · 15,404 Images",
    detail:
      "43-class unified Indian food classification dataset used for MobileNetV3 fine-tuning, ensemble temperature calibration, and held-out test benchmarking.",
  },
  {
    name: "rajistics/indian_food_images & dima806 (80-Class) & Krithiga (94.6%)",
    url: "https://huggingface.co/models?search=indian%20food",
    badge: "Multi-ViT + ConvNet ONNX",
    detail:
      "Fuses 4 INT8 ViT specialists (vit46, dima80, krithiga20, bharat15) with our custom-trained MobileNetV3-Large across 89+ regional Indian dishes.",
  },
  {
    name: "siddharthhf1709/indian_food_dataset (YOLOv8n)",
    url: "https://huggingface.co/datasets/siddharthhf1709/indian_food_dataset",
    badge: "MIT · Bounding Boxes",
    detail:
      "20-class YOLO Indian food object-detection dataset (aligned with Ultralytics Indian food detection workflows) powering local multi-dish plate localization.",
  },
];

interface BenchmarkPayload {
  unifiedClassCount: number;
  modelsCount: number;
  customTraining?: {
    architecture: string;
    bestValAcc: number;
  };
  benchmarks?: Record<
    string,
    {
      label: string;
      totalImages: number;
      scores: Record<string, { samples: number; top1Acc: number; top3Acc: number }>;
    }
  >;
}

export function OpenSourceCredits() {
  const [bench, setBench] = useState<BenchmarkPayload | null>(null);
  const [yoloReady, setYoloReady] = useState(false);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d: { benchmarks?: BenchmarkPayload | null; yoloReady?: boolean }) => {
        if (d.benchmarks) setBench(d.benchmarks);
        setYoloReady(Boolean(d.yoloReady));
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
        <h2 className="font-serif text-2xl font-semibold tracking-tight">
          Trained Models, Benchmarks &amp; Open-Source Stack
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Trained and calibrated on Hugging Face Indian food vision &amp; YOLO datasets, combined
          with 6,671 Indian foods and 6,871 cleaned recipes from GitHub &amp; Kaggle.
        </p>
      </div>

      {/* Live Held-Out Benchmark Card */}
      {bench && bench.benchmarks ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Award className="h-4 w-4 text-[var(--primary)]" />
              <span>
                Held-Out Evaluation Benchmarks ({bench.modelsCount}-Model Calibrated Ensemble &middot;{" "}
                {bench.unifiedClassCount} Unified Classes)
              </span>
            </div>
            {yoloReady ? (
              <span className="rounded-full bg-[var(--emerald-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--emerald)]">
                YOLOv8n Plate Detector Active
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {Object.entries(bench.benchmarks).map(([key, ds]) => {
              const ens = ds.scores.calibrated_ensemble;
              const base = ds.scores.vit46;
              const custom = ds.scores.mobilenetv3_custom;
              return (
                <div
                  key={key}
                  className="rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/45 p-3.5 space-y-2"
                >
                  <div className="text-xs font-bold">{ds.label}</div>
                  <div className="text-[11px] text-[var(--muted)]">
                    {ds.totalImages.toLocaleString()} held-out test images
                  </div>
                  <div className="space-y-1 pt-1 font-mono text-xs tabular-nums">
                    {ens ? (
                      <div className="flex justify-between font-bold text-[var(--emerald)]">
                        <span>Trained Ensemble Top-1</span>
                        <span>{(ens.top1Acc * 100).toFixed(1)}%</span>
                      </div>
                    ) : null}
                    {ens ? (
                      <div className="flex justify-between text-[var(--fg)]">
                        <span>Trained Ensemble Top-3</span>
                        <span>{(ens.top3Acc * 100).toFixed(1)}%</span>
                      </div>
                    ) : null}
                    {base ? (
                      <div className="flex justify-between text-[var(--muted)]">
                        <span>Single Baseline (vit46)</span>
                        <span>{(base.top1Acc * 100).toFixed(1)}%</span>
                      </div>
                    ) : null}
                    {custom ? (
                      <div className="flex justify-between text-[var(--muted)]">
                        <span>Custom MobileNetV3</span>
                        <span>{(custom.top1Acc * 100).toFixed(1)}%</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Nutrition & Recipe Datasets */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Database className="h-4 w-4 text-[var(--primary)]" />
            <span>Open-Source Nutrition &amp; Recipe Datasets</span>
          </div>

          <div className="space-y-3">
            {DATA_SOURCES.map((src) => (
              <a
                key={src.repo}
                href={src.url}
                target="_blank"
                rel="noreferrer"
                className="block rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-3.5 transition hover:border-[var(--primary)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                      <span>{src.name}</span>
                      <ExternalLink className="h-3 w-3 text-[var(--muted)]" />
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-[var(--muted)]">
                      <GitBranch className="h-3 w-3" />
                      <span>{src.repo}</span>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                    {src.badge}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                  {src.detail}
                </p>
              </a>
            ))}
          </div>
        </div>

        {/* Vision Models & Datasets + Portion Guide */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Cpu className="h-4 w-4 text-[var(--emerald)]" />
              <span>Vision Datasets &amp; INT8 ONNX Ensemble</span>
            </div>

            <div className="space-y-3">
              {MODEL_AND_VISION_SOURCES.map((m) => (
                <a
                  key={m.name}
                  href={m.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-3.5 transition hover:border-[var(--primary)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                      <span>{m.name}</span>
                      <ExternalLink className="h-3 w-3 text-[var(--muted)]" />
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--emerald-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--emerald)]">
                      {m.badge}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                    {m.detail}
                  </p>
                </a>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Scale className="h-4 w-4 text-[var(--primary)]" />
              <span>Indian Kitchen Portion Reference (Sangat Schema)</span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <div className="font-bold">Katori (Bowl)</div>
                <div className="mt-1 text-[var(--muted)] font-mono text-[11px]">
                  Small: 100 ml (~90-110g)
                  <br />
                  Medium: 150 ml (~135-165g)
                  <br />
                  Large: 200 ml (~180-220g)
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
                <div className="font-bold">Roti / Phulka &amp; Cups</div>
                <div className="mt-1 text-[var(--muted)] font-mono text-[11px]">
                  Roti S/M/L: 30g / 40g / 50g
                  <br />
                  Cooked Rice Cup: 150g
                  <br />
                  Glass: 200 ml &middot; Tbsp: 15 ml
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-[var(--primary-soft)] px-3 py-2 text-xs text-[var(--primary)]">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                Compiled locally via <code>scripts/build_nutrition_db.py</code> &amp; trained with{" "}
                <code>scripts/train_indian_food_models.py</code>.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

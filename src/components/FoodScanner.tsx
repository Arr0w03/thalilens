"use client";

import Image from "next/image";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  Check,
  ChefHat,
  Cpu,
  Crop,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { calculateFoodMacros } from "@/lib/macro-math";
import type {
  FoodItem,
  LoggedFoodEntry,
  MealSlot,
  PreparationStyle,
  VisionAnalysisResponse,
  VisionDetectedItem,
} from "@/lib/types";

interface FoodScannerProps {
  activeMealSlot: MealSlot;
  onChangeMealSlot: (slot: MealSlot) => void;
  geminiApiKey: string;
  geminiServerConfigured: boolean;
  onOpenSettings: () => void;
  onLogEntries: (
    entries: Array<Omit<LoggedFoodEntry, "id" | "dateKey" | "timestamp">>
  ) => void;
}

interface EditableDetection extends VisionDetectedItem {
  uid: string;
  selectedFood: FoodItem | null;
  quantity: number;
  prepStyle: PreparationStyle;
  customGrams?: number;
  added?: boolean;
}

const SAMPLE_DISHES = [
  { label: "Masala Dosa", src: "/samples/dosa.jpg" },
  { label: "Steamed Idli", src: "/samples/idli.jpg" },
  { label: "Chapati / Roti", src: "/samples/chapati.jpg" },
  { label: "Pani Puri", src: "/samples/pani-puri.jpg" },
  { label: "Fried Rice", src: "/samples/fried-rice.jpg" },
];

const PREP_OPTIONS: Array<{ value: PreparationStyle; label: string; hint: string }> = [
  { value: "home", label: "Home", hint: "Light oil/ghee" },
  { value: "restaurant", label: "Restaurant", hint: "Richer gravy" },
  { value: "dhaba", label: "Dhaba", hint: "Extra tadka/butter" },
];

export function FoodScanner({
  activeMealSlot,
  onChangeMealSlot,
  geminiApiKey,
  geminiServerConfigured,
  onOpenSettings,
  onLogEntries,
}: FoodScannerProps) {
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [engine, setEngine] = useState<"ensemble" | "gemini">("ensemble");
  const [autoDetectYolo, setAutoDetectYolo] = useState(false);
  const [defaultPrep, setDefaultPrep] = useState<PreparationStyle>("home");
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recipeModal, setRecipeModal] = useState<{
    dishName: string;
    loading: boolean;
    recipe: {
      name: string;
      cuisine: string;
      prepMins: number;
      cookMins: number;
      ingredients: string[];
      instructions: string;
    } | null;
  } | null>(null);
  const [analysisMeta, setAnalysisMeta] = useState<{
    engine: string;
    modelName: string;
    plateSummary?: string;
    processingMs: number;
    topPredictions?: VisionAnalysisResponse["rawTopPredictions"];
  } | null>(null);
  const [detections, setDetections] = useState<EditableDetection[]>([]);

  // Thali multi-region crop boxes [ymin, xmin, ymax, xmax] normalized 0..1
  const [cropMode, setCropMode] = useState(false);
  const [cropBoxes, setCropBoxes] = useState<Array<[number, number, number, number]>>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const imgContainerRef = useRef<HTMLDivElement | null>(null);

  // Camera modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasGeminiKey = Boolean(geminiApiKey.trim() || geminiServerConfigured);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const runAnalysis = useCallback(
    async (
      dataUrl: string,
      selectedEngine: "ensemble" | "gemini",
      boxesToScan?: Array<[number, number, number, number]>,
      useYoloOverride?: boolean
    ) => {
      setAnalyzing(true);
      setError(null);
      try {
        const mimeMatch = dataUrl.match(/^data:(image\/\w+);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
        const res = await fetch("/api/analyze-food", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType,
            engine: selectedEngine,
            prepStyle: defaultPrep,
            boxes: boxesToScan && boxesToScan.length > 0 ? boxesToScan : undefined,
            autoDetectYolo: useYoloOverride ?? autoDetectYolo,
            apiKey: geminiApiKey.trim() || undefined,
          }),
        });

        const payload = (await res.json()) as VisionAnalysisResponse & { error?: string };
        if (!res.ok) {
          throw new Error(payload.error || "Image analysis failed.");
        }

        setAnalysisMeta({
          engine: payload.engine,
          modelName: payload.modelName,
          plateSummary: payload.plateSummary,
          processingMs: payload.processingMs,
          topPredictions: payload.rawTopPredictions,
        });

        setDetections(
          payload.items.map((item, idx) => ({
            ...item,
            uid: `${Date.now()}-${idx}`,
            selectedFood: item.matchedFood,
            quantity: item.estimatedQuantity || 1,
            prepStyle: item.preparationStyle || defaultPrep,
            customGrams: undefined,
            added: false,
          }))
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not analyze image.");
      } finally {
        setAnalyzing(false);
      }
    },
    [autoDetectYolo, defaultPrep, geminiApiKey]
  );

  const openRecipeLookup = async (dishName: string) => {
    setRecipeModal({ dishName, loading: true, recipe: null });
    try {
      const r = await fetch(`/api/recipes?q=${encodeURIComponent(dishName)}&limit=1`);
      const d = (await r.json()) as {
        recipes?: Array<{
          name: string;
          cuisine: string;
          prepMins: number;
          cookMins: number;
          ingredients: string[];
          instructions: string;
        }>;
      };
      setRecipeModal({
        dishName,
        loading: false,
        recipe: d.recipes?.[0] ?? null,
      });
    } catch {
      setRecipeModal({ dishName, loading: false, recipe: null });
    }
  };

  const handleFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith("image/")) {
        setError("Please select a valid JPG, PNG, or WebP food photo.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result);
        setImageDataUrl(url);
        setCropBoxes([]);
        setDetections([]);
        setAnalysisMeta(null);
        void runAnalysis(url, engine);
      };
      reader.readAsDataURL(file);
    },
    [engine, runAnalysis]
  );

  // Support Ctrl+V image paste anywhere when scanner is visible
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) {
            handleFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleFile]);

  const handleSampleClick = async (src: string) => {
    setError(null);
    setAnalyzing(true);
    try {
      const resp = await fetch(src);
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const url = String(reader.result);
        setImageDataUrl(url);
        setCropBoxes([]);
        setDetections([]);
        void runAnalysis(url, engine);
      };
      reader.readAsDataURL(blob);
    } catch {
      setAnalyzing(false);
      setError("Failed to load sample dish image.");
    }
  };

  const openCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setError("Camera access denied or unavailable on this device.");
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.9);
    stopCamera();
    setImageDataUrl(url);
    setCropBoxes([]);
    setDetections([]);
    void runAnalysis(url, engine);
  };

  // Interactive Thali box drawing handlers
  const getRelativePoint = (clientX: number, clientY: number) => {
    const rect = imgContainerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!cropMode) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (!pt) return;
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!cropMode || !dragStart) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    if (pt) setDragCurrent(pt);
  };

  const handlePointerUp = () => {
    if (!cropMode || !dragStart || !dragCurrent) return;
    const xmin = Math.min(dragStart.x, dragCurrent.x);
    const xmax = Math.max(dragStart.x, dragCurrent.x);
    const ymin = Math.min(dragStart.y, dragCurrent.y);
    const ymax = Math.max(dragStart.y, dragCurrent.y);
    if (xmax - xmin > 0.06 && ymax - ymin > 0.06) {
      setCropBoxes((prev) => [...prev.slice(-5), [ymin, xmin, ymax, xmax]]);
    }
    setDragStart(null);
    setDragCurrent(null);
  };

  const updateDetection = (
    uid: string,
    patch: Partial<Pick<EditableDetection, "selectedFood" | "quantity" | "prepStyle" | "customGrams" | "added">>
  ) => {
    setDetections((prev) =>
      prev.map((d) => (d.uid === uid ? { ...d, ...patch } : d))
    );
  };

  const getComputed = (det: EditableDetection) => {
    if (det.selectedFood) {
      return calculateFoodMacros(
        det.selectedFood,
        det.quantity,
        det.prepStyle,
        det.customGrams
      );
    }
    const factor = det.quantity;
    return {
      grams: Math.round(det.estimatedGrams * factor),
      servingLabel: `${factor} × ${det.estimatedUnit}`,
      macros: {
        kcal: Math.round(det.macros.kcal * factor),
        proteinG: Math.round(det.macros.proteinG * factor * 10) / 10,
        carbsG: Math.round(det.macros.carbsG * factor * 10) / 10,
        fatG: Math.round(det.macros.fatG * factor * 10) / 10,
        fiberG: Math.round((det.macros.fiberG || 0) * factor * 10) / 10,
      },
    };
  };

  const logSingle = (det: EditableDetection) => {
    const computed = getComputed(det);
    onLogEntries([
      {
        mealSlot: activeMealSlot,
        foodId: det.selectedFood?.id || det.rawLabel,
        foodName: det.selectedFood?.name || det.displayName,
        hindiName: det.selectedFood?.hindiName,
        preparationStyle: det.prepStyle,
        quantity: det.quantity,
        servingUnit: det.selectedFood?.servingUnit || det.estimatedUnit,
        servingLabel: computed.servingLabel,
        grams: computed.grams,
        macros: computed.macros,
        source: analysisMeta?.engine === "gemini-vision" ? "vision-gemini" : "vision-onnx",
        confidence: det.confidence,
        notes: det.notes,
      },
    ]);
    updateDetection(det.uid, { added: true });
  };

  const logAllDetected = () => {
    const pending = detections.filter((d) => !d.added);
    if (pending.length === 0) return;
    onLogEntries(
      pending.map((det) => {
        const computed = getComputed(det);
        return {
          mealSlot: activeMealSlot,
          foodId: det.selectedFood?.id || det.rawLabel,
          foodName: det.selectedFood?.name || det.displayName,
          hindiName: det.selectedFood?.hindiName,
          preparationStyle: det.prepStyle,
          quantity: det.quantity,
          servingUnit: det.selectedFood?.servingUnit || det.estimatedUnit,
          servingLabel: computed.servingLabel,
          grams: computed.grams,
          macros: computed.macros,
          source: analysisMeta?.engine === "gemini-vision" ? "vision-gemini" : "vision-onnx",
          confidence: det.confidence,
          notes: det.notes,
        };
      })
    );
    setDetections((prev) => prev.map((d) => ({ ...d, added: true })));
  };

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 shadow-sm">
      {/* Header + Engine Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
              <Camera className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold tracking-tight">Indian Food Photo Scanner</h2>
          </div>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            Upload, paste, or snap a meal photo. Supports multi-bowl Thali cropping &amp; home/dhaba oil calibration.
          </p>
        </div>

        {/* Vision Engine Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setEngine("ensemble");
                if (imageDataUrl) void runAnalysis(imageDataUrl, "ensemble", cropBoxes);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                engine === "ensemble"
                  ? "bg-[var(--card)] text-[var(--fg)] shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              <Cpu className="h-3.5 w-3.5 text-emerald-600" />
              <span>Trained Ensemble (Free)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!hasGeminiKey) {
                  onOpenSettings();
                  return;
                }
                setEngine("gemini");
                if (imageDataUrl) void runAnalysis(imageDataUrl, "gemini");
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition ${
                engine === "gemini"
                  ? "bg-[var(--card)] text-[var(--fg)] shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Gemini Thali AI</span>
            </button>
          </div>
        </div>
      </div>

      {/* Controls Row: Meal Slot + Default Prep */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-[var(--muted)] mr-1">Log into:</span>
          {(["breakfast", "lunch", "snack", "dinner"] as MealSlot[]).map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => onChangeMealSlot(slot)}
              className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                activeMealSlot === slot
                  ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                  : "border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              {slot}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <ChefHat className="h-3.5 w-3.5 text-[var(--muted)]" />
          <span className="text-xs font-semibold text-[var(--muted)]">Prep:</span>
          {PREP_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              title={opt.hint}
              onClick={() => setDefaultPrep(opt.value)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                defaultPrep === opt.value
                  ? "bg-[var(--fg)] text-[var(--card)]"
                  : "border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Upload / Preview + Interactive Crop Canvas */}
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-3">
          {cameraOpen ? (
            <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                className="aspect-[4/3] w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 py-2 text-xs font-bold text-[var(--primary-fg)] shadow-lg"
                >
                  <Camera className="h-4 w-4" />
                  Capture Dish
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1 rounded-full bg-black/70 px-3 py-2 text-xs font-semibold text-white"
                >
                  <X className="h-4 w-4" />
                  Cancel
                </button>
              </div>
            </div>
          ) : imageDataUrl ? (
            <div className="space-y-2.5">
              <div
                ref={imgContainerRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className={`relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)] select-none ${
                  cropMode ? "cursor-crosshair ring-2 ring-[var(--primary)]" : ""
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageDataUrl}
                  alt="Uploaded Indian meal"
                  className="max-h-72 w-full object-contain mx-auto pointer-events-none"
                />

                {/* Existing crop boxes or YOLO auto-detected boxes */}
                {(cropBoxes.length > 0
                  ? cropBoxes.map((b, idx) => ({ box: b, label: `Dish ${idx + 1}` }))
                  : detections
                      .filter((d) => d.box)
                      .map((d) => ({
                        box: d.box!,
                        label: d.selectedFood?.name || d.displayName,
                      }))
                ).map(({ box: [ymin, xmin, ymax, xmax], label }, idx) => (
                  <div
                    key={idx}
                    style={{
                      top: `${ymin * 100}%`,
                      left: `${xmin * 100}%`,
                      width: `${(xmax - xmin) * 100}%`,
                      height: `${(ymax - ymin) * 100}%`,
                    }}
                    className="absolute border-2 border-[var(--fg)] bg-black/15 rounded-lg pointer-events-none"
                  >
                    <span className="absolute -top-5 left-0 max-w-36 truncate rounded bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--primary-fg)]">
                      {label}
                    </span>
                  </div>
                ))}

                {/* Live drag rectangle */}
                {dragStart && dragCurrent ? (
                  <div
                    style={{
                      top: `${Math.min(dragStart.y, dragCurrent.y) * 100}%`,
                      left: `${Math.min(dragStart.x, dragCurrent.x) * 100}%`,
                      width: `${Math.abs(dragCurrent.x - dragStart.x) * 100}%`,
                      height: `${Math.abs(dragCurrent.y - dragStart.y) * 100}%`,
                    }}
                    className="absolute border-2 border-dashed border-white bg-white/20 rounded-lg"
                  />
                ) : null}

                {analyzing ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white backdrop-blur-[2px]">
                    <Loader2 className="h-7 w-7 animate-spin text-white" />
                    <span className="text-xs font-semibold">
                      {engine === "gemini"
                        ? "Analyzing full Thali with Gemini..."
                        : "Running multi-model Indian food ONNX ensemble..."}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Photo Action Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCropMode((c) => !c)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      cropMode
                        ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                        : "border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg)]"
                    }`}
                  >
                    <Crop className="h-3.5 w-3.5" />
                    <span>{cropMode ? "Done Drawing" : "Crop Thali Bowls"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !autoDetectYolo;
                      setAutoDetectYolo(next);
                      setCropBoxes([]);
                      if (imageDataUrl) {
                        void runAnalysis(imageDataUrl, "ensemble", undefined, next);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      autoDetectYolo
                        ? "bg-emerald-600 text-white"
                        : "border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg)]"
                    }`}
                  >
                    <ScanSearch className="h-3.5 w-3.5" />
                    <span>Auto-Box (YOLO)</span>
                  </button>

                  {cropBoxes.length > 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void runAnalysis(imageDataUrl, "ensemble", cropBoxes)}
                        disabled={analyzing}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <RefreshCw className="h-3 w-3" />
                        <span>Scan {cropBoxes.length} Region{cropBoxes.length > 1 ? "s" : ""}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCropBoxes([])}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--rose)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--primary)]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>New Photo</span>
                  </button>
                </div>
              </div>

              {cropMode ? (
                <p className="text-[11px] text-[var(--primary)] font-medium">
                  Tip: Drag boxes around each katori, roti, or rice bowl on your Thali photo, then
                  click &ldquo;Scan Regions&rdquo;.
                </p>
              ) : null}
            </div>
          ) : (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleFile(file);
              }}
              className="cad-dot-grid flex flex-col items-center justify-center rounded-[26px] border border-[var(--border)] bg-[var(--bg-subtle)]/75 px-5 py-10 text-center transition hover:border-[var(--border-strong)]"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--card)] border border-[var(--border)] text-[var(--fg)] shadow-xs">
                <ImagePlus className="h-5.5 w-5.5" />
              </span>
              <p className="mt-3.5 text-base font-semibold tracking-tight">
                Drop an Indian dish or Thali photo
              </p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Supports JPG, PNG, WebP or paste screenshot with <kbd className="rounded border px-1 py-0.5 font-mono text-[10px]">Ctrl+V</kbd>
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-5 py-2.5 text-xs font-semibold text-[var(--primary-fg)] shadow-xs transition hover:opacity-90"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import Photo
                </button>
                <button
                  type="button"
                  onClick={openCamera}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--card)] px-4 py-2.5 text-xs font-semibold hover:bg-[var(--card-hover)]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Use Camera
                </button>
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = "";
            }}
          />

          {/* 1-Click Sample Dishes */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Try Verified Indian Dish Photos
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SAMPLE_DISHES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => void handleSampleClick(sample.src)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)]/60 px-2.5 py-1 text-xs font-medium transition hover:border-[var(--primary)] hover:text-[var(--primary)]"
                >
                  <Image
                    src={sample.src}
                    alt={sample.label}
                    width={16}
                    height={16}
                    className="h-4 w-4 rounded-full object-cover"
                  />
                  <span>{sample.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Recognition Results & Portion Controls */}
        <div className="lg:col-span-7 space-y-3">
          {error ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          ) : null}

          {analysisMeta ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/60 px-3.5 py-2.5 text-xs">
              <div>
                <span className="font-bold text-[var(--fg)]">{analysisMeta.modelName}</span>
                {analysisMeta.plateSummary ? (
                  <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                    {analysisMeta.plateSummary}
                  </p>
                ) : null}
              </div>
              <span className="rounded-full bg-[var(--card)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--muted)]">
                {analysisMeta.processingMs} ms
              </span>
            </div>
          ) : null}

          {detections.length === 0 && !analyzing ? (
            <div className="flex h-full min-h-56 flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)]/30 p-6 text-center">
              <p className="text-sm font-semibold">No food scanned yet</p>
              <p className="mt-1 max-w-sm text-xs text-[var(--muted)]">
                Upload an Indian food photo or click any sample dish on the left to identify the
                dish, adjust home/restaurant/dhaba oil style, and calculate exact calories.
              </p>
            </div>
          ) : null}

          {detections.length > 0 ? (
            <div className="space-y-3">
              {detections.map((det) => {
                const computed = getComputed(det);
                const candidates = [
                  det.matchedFood,
                  ...det.alternatives,
                ].filter((x): x is FoodItem => Boolean(x));

                return (
                  <div
                    key={det.uid}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)]/35 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold">
                            {det.selectedFood?.name || det.displayName}
                          </h3>
                          {det.selectedFood?.hindiName ? (
                            <span className="text-xs text-[var(--muted)]">
                              {det.selectedFood.hindiName}
                            </span>
                          ) : null}
                          <span className="rounded-full bg-[var(--emerald-soft)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--emerald)]">
                            {Math.round(det.confidence * 100)}% match
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                          {det.selectedFood?.source || "Vision Estimate"} &middot; {computed.servingLabel} ({computed.grams} g)
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-xl font-extrabold text-[var(--primary)] tabular-nums">
                          {computed.macros.kcal}
                          <span className="ml-1 text-xs font-medium text-[var(--muted)]">kcal</span>
                        </div>
                        <div className="font-mono text-[11px] text-[var(--muted)] tabular-nums">
                          P {computed.macros.proteinG}g &middot; C {computed.macros.carbsG}g &middot; F{" "}
                          {computed.macros.fatG}g
                        </div>
                      </div>
                    </div>

                    {/* Swap similar Indian dishes */}
                    {candidates.length > 1 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-[var(--muted)]">
                          Dish variant:
                        </span>
                        {candidates.map((cand) => {
                          const isCurrent = det.selectedFood?.id === cand.id;
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() =>
                                updateDetection(det.uid, {
                                  selectedFood: cand,
                                  customGrams: undefined,
                                  added: false,
                                })
                              }
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                                isCurrent
                                  ? "bg-[var(--fg)] text-[var(--card)]"
                                  : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--fg)]"
                              }`}
                            >
                              {cand.name}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Preparation + Portion Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {PREP_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              updateDetection(det.uid, {
                                prepStyle: opt.value,
                                added: false,
                              })
                            }
                            className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                              det.prepStyle === opt.value
                                ? "bg-[var(--primary-soft)] text-[var(--primary)] ring-1 ring-[var(--primary)]"
                                : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted)]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}

                        <span className="mx-1 text-[var(--border-strong)]">|</span>

                        {[0.5, 1, 1.5, 2, 3].map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() =>
                              updateDetection(det.uid, {
                                quantity: q,
                                customGrams: undefined,
                                added: false,
                              })
                            }
                            className={`rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition ${
                              det.quantity === q && !det.customGrams
                                ? "bg-[var(--fg)] text-[var(--card)]"
                                : "border border-[var(--border)] bg-[var(--card)] text-[var(--muted)]"
                            }`}
                          >
                            {q}&times;
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void openRecipeLookup(det.selectedFood?.name || det.displayName)
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-semibold text-[var(--muted)] hover:border-[var(--primary)] hover:text-[var(--fg)]"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Recipe</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => logSingle(det)}
                          disabled={det.added}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                            det.added
                              ? "bg-[var(--emerald-soft)] text-[var(--emerald)]"
                              : "bg-[var(--primary)] text-[var(--primary-fg)] hover:opacity-90"
                          }`}
                        >
                          {det.added ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Added to {activeMealSlot}</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              <span>Add to {activeMealSlot}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {detections.length > 1 ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={logAllDetected}
                    disabled={detections.every((d) => d.added)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--emerald)] px-4 py-2 text-xs font-bold text-[var(--emerald-fg)] transition hover:opacity-95 disabled:opacity-45"
                  >
                    <Check className="h-4 w-4" />
                    <span>Log All {detections.length} Plate Items</span>
                  </button>
                </div>
              ) : null}

              {analysisMeta?.topPredictions && analysisMeta.topPredictions.length > 1 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-[var(--muted)]">
                  <span>Top Ensemble probabilities:</span>
                  {analysisMeta.topPredictions.slice(0, 4).map((p) => (
                    <span
                      key={p.label}
                      className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px]"
                    >
                      {p.label}: {Math.round(p.confidence * 100)}%
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {recipeModal ? (
            <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-subtle)]/60 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <BookOpen className="h-3.5 w-3.5 text-[var(--primary)]" />
                  <span>
                    Authentic Recipe:{" "}
                    {recipeModal.recipe?.name || recipeModal.dishName}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setRecipeModal(null)}
                  className="text-xs text-[var(--muted)] hover:text-[var(--fg)]"
                >
                  Close
                </button>
              </div>
              {recipeModal.loading ? (
                <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Searching 6,871 cleaned Indian recipes...</span>
                </div>
              ) : recipeModal.recipe ? (
                <div className="space-y-1.5 text-xs">
                  <div className="text-[11px] text-[var(--muted)]">
                    {recipeModal.recipe.cuisine} &middot; Prep {recipeModal.recipe.prepMins}m + Cook{" "}
                    {recipeModal.recipe.cookMins}m
                  </div>
                  <div>
                    <strong>Ingredients:</strong>{" "}
                    <span className="text-[var(--muted)]">
                      {recipeModal.recipe.ingredients.slice(0, 10).join(", ")}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--muted)]">
                    {recipeModal.recipe.instructions}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)]">
                  No matching recipe found in the cleaned recipes index.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

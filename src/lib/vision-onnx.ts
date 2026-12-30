import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as ort from "onnxruntime-web";
import sharp from "sharp";
import { calculateFoodMacros } from "./macro-math";
import { resolveVisionClass } from "./nutrition-db";
import type {
  PreparationStyle,
  VisionAnalysisResponse,
  VisionDetectedItem,
} from "./types";
import { detectDishesWithYolo } from "./vision-yolo";

let wasmConfigured = false;
function configureWasmOnce() {
  if (wasmConfigured) return;
  wasmConfigured = true;
  ort.env.wasm.numThreads = 1;
  const distDir = path.join(
    /*turbopackIgnore: true*/ process.cwd(),
    "node_modules",
    "onnxruntime-web",
    "dist"
  );
  if (fs.existsSync(distDir)) {
    ort.env.wasm.wasmPaths = pathToFileURL(distDir).href + "/";
  }
}

interface EnsembleModelEntry {
  key: string;
  name: string;
  onnxPath: string;
  mean: [number, number, number];
  std: [number, number, number];
  temperature: number;
  weight: number;
  canonicalLabels: string[];
}

interface EnsembleManifest {
  version: number;
  unifiedClassCount: number;
  unifiedClasses: string[];
  models: EnsembleModelEntry[];
}

interface LoadedModel {
  entry: EnsembleModelEntry;
  session: ort.InferenceSession;
}

let cachedEnsemble: LoadedModel[] | null = null;
let cachedManifest: EnsembleManifest | null = null;

function buildFallbackManifest(): EnsembleManifest {
  const customCfgPath = path.join(
    /*turbopackIgnore: true*/ process.cwd(),
    "models",
    "ensemble",
    "mobilenetv3_custom_config.json"
  );
  const vitCfgPath = path.join(
    /*turbopackIgnore: true*/ process.cwd(),
    "models",
    "vit-indian-food-46",
    "config.json"
  );

  if (fs.existsSync(customCfgPath)) {
    const customCfg = JSON.parse(fs.readFileSync(customCfgPath, "utf8")) as {
      canonicalLabels?: string[];
      classes?: string[];
    };
    const labels = customCfg.canonicalLabels || customCfg.classes || [];
    return {
      version: 2,
      unifiedClassCount: labels.length,
      unifiedClasses: labels,
      models: [
        {
          key: "mobilenetv3_custom",
          name: "ThaliLens MobileNetV3-Large (Custom 60-Class INT8)",
          onnxPath: "models/ensemble/mobilenetv3_custom_int8.onnx",
          mean: [0.485, 0.456, 0.406],
          std: [0.229, 0.224, 0.225],
          temperature: 0.65,
          weight: 1.0,
          canonicalLabels: labels,
        },
      ],
    };
  }

  const cfg = JSON.parse(fs.readFileSync(vitCfgPath, "utf8")) as {
    id2label: Record<string, string>;
  };
  const labels = Object.entries(cfg.id2label)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([, v]) => v);
  return {
    version: 1,
    unifiedClassCount: labels.length,
    unifiedClasses: labels,
    models: [
      {
        key: "vit46",
        name: "nitishbheema/vit-indian-food-46 (Local INT8 ONNX)",
        onnxPath: "models/vit-indian-food-46/model_quantized.onnx",
        mean: [0.5, 0.5, 0.5],
        std: [0.5, 0.5, 0.5],
        temperature: 1.0,
        weight: 1.0,
        canonicalLabels: labels,
      },
    ],
  };
}

async function ensureEnsembleLoaded(singleOnly = false): Promise<{
  manifest: EnsembleManifest;
  loaded: LoadedModel[];
}> {
  configureWasmOnce();
  if (singleOnly) {
    const fb = buildFallbackManifest();
    const mPath = path.join(/*turbopackIgnore: true*/ process.cwd(), fb.models[0].onnxPath);
    if (fs.existsSync(mPath)) {
      const sess = await ort.InferenceSession.create(
        new Uint8Array(fs.readFileSync(mPath)),
        { executionProviders: ["wasm"] }
      );
      return { manifest: fb, loaded: [{ entry: fb.models[0], session: sess }] };
    }
  }

  if (cachedEnsemble && cachedManifest) {
    return { manifest: cachedManifest, loaded: cachedEnsemble };
  }

  const manifestPath = path.join(
    /*turbopackIgnore: true*/ process.cwd(),
    "models",
    "ensemble",
    "ensemble_manifest.json"
  );

  const manifest = fs.existsSync(manifestPath)
    ? (JSON.parse(fs.readFileSync(manifestPath, "utf8")) as EnsembleManifest)
    : buildFallbackManifest();

  const loaded: LoadedModel[] = [];
  for (const entry of manifest.models) {
    const abs = path.join(/*turbopackIgnore: true*/ process.cwd(), entry.onnxPath);
    if (!fs.existsSync(abs)) continue;
    const session = await ort.InferenceSession.create(
      new Uint8Array(fs.readFileSync(abs)),
      { executionProviders: ["wasm"] }
    );
    loaded.push({ entry, session });
  }

  if (loaded.length === 0) {
    throw new Error("No ONNX Indian food models found in models/.");
  }

  cachedManifest = manifest;
  cachedEnsemble = loaded;
  return { manifest, loaded };
}

function softmaxWithTemperature(logits: number[], temp: number): number[] {
  const t = Math.max(0.1, temp);
  const scaled = logits.map((v) => v / t);
  const maxLogit = Math.max(...scaled);
  const exps = scaled.map((v) => Math.exp(v - maxLogit));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / sum);
}

function buildNormalizedTensor(
  rgbBytes: Buffer,
  mean: [number, number, number],
  std: [number, number, number]
): ort.Tensor {
  const pixels = 224 * 224;
  const floatData = new Float32Array(3 * pixels);
  for (let i = 0; i < pixels; i++) {
    floatData[i] = (rgbBytes[i * 3] / 255 - mean[0]) / std[0];
    floatData[pixels + i] = (rgbBytes[i * 3 + 1] / 255 - mean[1]) / std[1];
    floatData[2 * pixels + i] = (rgbBytes[i * 3 + 2] / 255 - mean[2]) / std[2];
  }
  return new ort.Tensor("float32", floatData, [1, 3, 224, 224]);
}

async function cropAndResize224(
  imageBuffer: Buffer,
  box?: [number, number, number, number]
): Promise<Buffer> {
  let pipeline = sharp(imageBuffer).rotate();
  if (box) {
    const meta = await pipeline.metadata();
    const imgW = meta.width || 224;
    const imgH = meta.height || 224;
    const [ymin, xmin, ymax, xmax] = box;
    const left = Math.max(0, Math.floor(xmin * imgW));
    const top = Math.max(0, Math.floor(ymin * imgH));
    const width = Math.max(
      16,
      Math.min(imgW - left, Math.floor((xmax - xmin) * imgW))
    );
    const height = Math.max(
      16,
      Math.min(imgH - top, Math.floor((ymax - ymin) * imgH))
    );
    pipeline = pipeline.extract({ left, top, width, height });
  }

  const { data } = await pipeline
    .resize(224, 224, { fit: "cover" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return data;
}

async function classifyRegionWithEnsemble(
  imageBuffer: Buffer,
  prepStyle: PreparationStyle,
  loaded: LoadedModel[],
  box?: [number, number, number, number],
  yoloHint?: { canonicalLabel: string; confidence: number }
): Promise<{
  detected: VisionDetectedItem;
  topPredictions: Array<{ label: string; displayName: string; confidence: number }>;
}> {
  const rgbBytes = await cropAndResize224(imageBuffer, box);
  const fusedScores = new Map<string, number>();
  const supportWeights = new Map<string, number>();

  for (const { entry, session } of loaded) {
    const tensor = buildNormalizedTensor(rgbBytes, entry.mean, entry.std);
    const results = await session.run({ [session.inputNames[0]]: tensor });
    const rawLogits = Array.from(
      results[session.outputNames[0]].data as Float32Array
    );
    const probs = softmaxWithTemperature(rawLogits, entry.temperature);
    const w = entry.weight;

    const seenInModel = new Set<string>();
    for (let i = 0; i < probs.length; i++) {
      const lbl = entry.canonicalLabels[i];
      if (!lbl) continue;
      fusedScores.set(lbl, (fusedScores.get(lbl) || 0) + probs[i] * w);
      if (!seenInModel.has(lbl)) {
        seenInModel.add(lbl);
        supportWeights.set(lbl, (supportWeights.get(lbl) || 0) + w);
      }
    }
  }

  if (yoloHint && yoloHint.confidence >= 0.3) {
    const bonusWeight = 0.18;
    fusedScores.set(
      yoloHint.canonicalLabel,
      (fusedScores.get(yoloHint.canonicalLabel) || 0) +
        yoloHint.confidence * bonusWeight
    );
    supportWeights.set(
      yoloHint.canonicalLabel,
      (supportWeights.get(yoloHint.canonicalLabel) || 0) + bonusWeight
    );
  }

  // Coverage-aware support normalization: prevents partial-vocabulary specialists
  // (e.g. 20-class models) from suppressing dishes outside their taxonomy.
  const priorAlpha = loaded.length > 1 ? 0.18 : 0;
  const rawRanked = Array.from(fusedScores.entries()).map(([label, score]) => {
    const support = supportWeights.get(label) || 1;
    const normScore = score / (priorAlpha + support);
    return { label, normScore };
  });
  const sumNorm = rawRanked.reduce((s, r) => s + r.normScore, 0) || 1;

  const ranked = rawRanked
    .map(({ label, normScore }) => {
      const resolved = resolveVisionClass(label);
      return {
        label,
        displayName: resolved.displayName,
        confidence: normScore / sumNorm,
        resolved,
      };
    })
    .sort((a, b) => b.confidence - a.confidence);

  const top = ranked[0];
  const matched = top.resolved.matchedFood;
  const calc = matched
    ? calculateFoodMacros(matched, 1, prepStyle)
    : {
        macros: { kcal: 220, proteinG: 6, carbsG: 28, fatG: 9, fiberG: 2 },
        grams: 150,
        servingLabel: "1 serving (150 g)",
      };

  const detected: VisionDetectedItem = {
    rawLabel: top.label,
    displayName: top.resolved.displayName,
    confidence: Math.round(top.confidence * 1000) / 1000,
    estimatedQuantity: 1,
    estimatedUnit: matched?.servingUnit || "serving",
    estimatedGrams: calc.grams,
    preparationStyle: prepStyle,
    notes: yoloHint
      ? `YOLO box (${Math.round(yoloHint.confidence * 100)}%) + ${loaded.length}-model ensemble`
      : loaded.length > 1
      ? `${loaded.length}-model calibrated ensemble consensus`
      : undefined,
    matchedFood: matched,
    alternatives: top.resolved.alternatives,
    macros: calc.macros,
    box,
  };

  return {
    detected,
    topPredictions: ranked.slice(0, 5).map((r) => ({
      label: r.label,
      displayName: r.displayName,
      confidence: Math.round(r.confidence * 1000) / 1000,
    })),
  };
}

export async function analyzeImageWithOnnx(
  imageBuffer: Buffer,
  options?: {
    prepStyle?: PreparationStyle;
    boxes?: Array<[number, number, number, number]>;
    singleModelOnly?: boolean;
    autoDetectYolo?: boolean;
  }
): Promise<VisionAnalysisResponse> {
  const start = Date.now();
  const prepStyle = options?.prepStyle ?? "home";
  const { manifest, loaded } = await ensureEnsembleLoaded(
    Boolean(options?.singleModelOnly)
  );
  const modelLabel =
    loaded.length > 1
      ? `ThaliLens ${loaded.length}-Model Calibrated Ensemble (${manifest.unifiedClassCount} Indian Dishes)`
      : loaded[0].entry.name;

  // 1. Explicit manual crop boxes from user
  if (options?.boxes && options.boxes.length > 0) {
    const regionResults = await Promise.all(
      options.boxes.map((box) =>
        classifyRegionWithEnsemble(imageBuffer, prepStyle, loaded, box)
      )
    );
    return {
      engine: "onnx-vit",
      modelName: modelLabel,
      items: regionResults.map((r) => r.detected),
      rawTopPredictions: regionResults[0]?.topPredictions ?? [],
      plateSummary: `Classified ${regionResults.length} cropped plate region${
        regionResults.length > 1 ? "s" : ""
      } across ${loaded.length} local INT8 ONNX model${loaded.length > 1 ? "s" : ""}.`,
      processingMs: Date.now() - start,
    };
  }

  // 2. Optional automatic multi-dish YOLOv8n localization
  if (options?.autoDetectYolo) {
    const yoloBoxes = await detectDishesWithYolo(imageBuffer);
    if (yoloBoxes.length >= 1) {
      const regionResults = await Promise.all(
        yoloBoxes.map((yb) =>
          classifyRegionWithEnsemble(imageBuffer, prepStyle, loaded, yb.box, {
            canonicalLabel: yb.canonicalLabel,
            confidence: yb.confidence,
          })
        )
      );
      return {
        engine: "onnx-vit",
        modelName: `${modelLabel} + YOLOv8n`,
        items: regionResults.map((r) => r.detected),
        rawTopPredictions: regionResults[0]?.topPredictions ?? [],
        plateSummary: `Auto-detected ${regionResults.length} dish region${
          regionResults.length > 1 ? "s" : ""
        } via local YOLOv8n and refined with ${loaded.length}-model ensemble.`,
        processingMs: Date.now() - start,
      };
    }
  }

  // 3. Whole-image ensemble classification
  const single = await classifyRegionWithEnsemble(imageBuffer, prepStyle, loaded);
  return {
    engine: "onnx-vit",
    modelName: modelLabel,
    items: [single.detected],
    rawTopPredictions: single.topPredictions,
    plateSummary: `Consensus across ${loaded.length} ONNX model${
      loaded.length > 1 ? "s" : ""
    }: ${single.detected.displayName} (${Math.round(
      single.detected.confidence * 100
    )}% calibrated confidence).`,
    processingMs: Date.now() - start,
  };
}

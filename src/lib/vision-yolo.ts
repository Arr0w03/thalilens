import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as ort from "onnxruntime-web";
import sharp from "sharp";
import { isYoloAvailable } from "./model-status";

interface YoloConfig {
  imgsz: number;
  numClasses: number;
  names: string[];
  canonicalNames: string[];
}

export interface YoloBoxDetection {
  label: string;
  canonicalLabel: string;
  confidence: number;
  // Normalized [ymin, xmin, ymax, xmax] in 0..1 original image coordinates
  box: [number, number, number, number];
}

let cachedYoloSession: ort.InferenceSession | null = null;
let cachedYoloConfig: YoloConfig | null = null;

async function ensureYoloLoaded(): Promise<{
  session: ort.InferenceSession;
  config: YoloConfig;
}> {
  if (cachedYoloSession && cachedYoloConfig) {
    return { session: cachedYoloSession, config: cachedYoloConfig };
  }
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
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "models", "yolo-indian-food");
  const onnxPath = path.join(dir, "yolov8n_indian_20.onnx");
  const cfgPath = path.join(dir, "config.json");
  cachedYoloConfig = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as YoloConfig;
  cachedYoloSession = await ort.InferenceSession.create(
    new Uint8Array(fs.readFileSync(onnxPath)),
    { executionProviders: ["wasm"] }
  );
  return { session: cachedYoloSession, config: cachedYoloConfig };
}

function iou(
  a: [number, number, number, number],
  b: [number, number, number, number]
): number {
  const interY1 = Math.max(a[0], b[0]);
  const interX1 = Math.max(a[1], b[1]);
  const interY2 = Math.min(a[2], b[2]);
  const interX2 = Math.min(a[3], b[3]);
  const interArea = Math.max(0, interY2 - interY1) * Math.max(0, interX2 - interX1);
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const union = areaA + areaB - interArea;
  return union > 0 ? interArea / union : 0;
}

/**
 * Runs local YOLOv8n Indian food object detection to localize multiple dishes
 * on a plate or thali, returning deduplicated bounding boxes with class labels.
 */
export async function detectDishesWithYolo(
  imageBuffer: Buffer,
  confThreshold = 0.28,
  iouThreshold = 0.45
): Promise<YoloBoxDetection[]> {
  if (!isYoloAvailable()) return [];
  const { session, config } = await ensureYoloLoaded();
  const sz = config.imgsz || 416;

  // Read original dimensions after EXIF auto-rotation
  const rotated = sharp(imageBuffer).rotate();
  const meta = await rotated.metadata();
  const origW = meta.width || sz;
  const origH = meta.height || sz;

  // Letterbox resize preserving aspect ratio (padding with 114 gray)
  const scale = Math.min(sz / origW, sz / origH);
  const newW = Math.round(origW * scale);
  const newH = Math.round(origH * scale);
  const padX = Math.floor((sz - newW) / 2);
  const padY = Math.floor((sz - newH) / 2);

  const { data } = await rotated
    .resize(newW, newH)
    .extend({
      top: padY,
      bottom: sz - newH - padY,
      left: padX,
      right: sz - newW - padX,
      background: { r: 114, g: 114, b: 114 },
    })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = sz * sz;
  const inputArr = new Float32Array(3 * pixels);
  for (let i = 0; i < pixels; i++) {
    inputArr[i] = data[i * 3] / 255.0;
    inputArr[pixels + i] = data[i * 3 + 1] / 255.0;
    inputArr[2 * pixels + i] = data[i * 3 + 2] / 255.0;
  }

  const tensor = new ort.Tensor("float32", inputArr, [1, 3, sz, sz]);
  const outMap = await session.run({ [session.inputNames[0]]: tensor });
  const outTensor = outMap[session.outputNames[0]];
  const [, channels, numAnchors] = outTensor.dims;
  const raw = outTensor.data as Float32Array;
  const nc = channels - 4;

  const candidates: YoloBoxDetection[] = [];

  for (let a = 0; a < numAnchors; a++) {
    let bestCls = 0;
    let bestScore = -1;
    for (let c = 0; c < nc; c++) {
      const score = raw[(4 + c) * numAnchors + a];
      if (score > bestScore) {
        bestScore = score;
        bestCls = c;
      }
    }
    if (bestScore < confThreshold) continue;

    const cx = raw[0 * numAnchors + a];
    const cy = raw[1 * numAnchors + a];
    const bw = raw[2 * numAnchors + a];
    const bh = raw[3 * numAnchors + a];

    const x1 = Math.max(0, (cx - bw / 2 - padX) / scale);
    const y1 = Math.max(0, (cy - bh / 2 - padY) / scale);
    const x2 = Math.min(origW, (cx + bw / 2 - padX) / scale);
    const y2 = Math.min(origH, (cy + bh / 2 - padY) / scale);

    const xmin = Math.max(0, Math.min(1, x1 / origW));
    const ymin = Math.max(0, Math.min(1, y1 / origH));
    const xmax = Math.max(0, Math.min(1, x2 / origW));
    const ymax = Math.max(0, Math.min(1, y2 / origH));

    if (xmax - xmin < 0.05 || ymax - ymin < 0.05) continue;

    candidates.push({
      label: config.names[bestCls] || `dish_${bestCls}`,
      canonicalLabel: config.canonicalNames[bestCls] || `dish_${bestCls}`,
      confidence: Math.round(bestScore * 1000) / 1000,
      box: [ymin, xmin, ymax, xmax],
    });
  }

  candidates.sort((a, b) => b.confidence - a.confidence);
  const kept: YoloBoxDetection[] = [];
  for (const cand of candidates) {
    if (kept.some((k) => iou(k.box, cand.box) > iouThreshold)) continue;
    kept.push(cand);
    if (kept.length >= 6) break;
  }

  return kept;
}

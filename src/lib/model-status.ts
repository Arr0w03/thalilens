import fs from "node:fs";
import path from "node:path";

export function isYoloAvailable(): boolean {
  const dir = path.join(
    /*turbopackIgnore: true*/ process.cwd(),
    "models",
    "yolo-indian-food"
  );
  return (
    fs.existsSync(path.join(dir, "yolov8n_indian_20.onnx")) &&
    fs.existsSync(path.join(dir, "config.json"))
  );
}

export function getOnnxEnsembleStatus(): {
  onnxReady: boolean;
  ensembleModels: number;
  unifiedClasses: number;
  yoloReady: boolean;
} {
  const rootDir = process.cwd();
  const ensembleManifestPath = path.join(
    /*turbopackIgnore: true*/ rootDir,
    "models",
    "ensemble",
    "ensemble_manifest.json"
  );

  let ensembleModels = 0;
  let unifiedClasses = 60;
  if (fs.existsSync(ensembleManifestPath)) {
    const m = JSON.parse(fs.readFileSync(ensembleManifestPath, "utf8")) as {
      models?: Array<{ onnxPath: string; canonicalLabels?: string[] }>;
      unifiedClassCount?: number;
    };
    const active = (m.models || []).filter((entry) =>
      fs.existsSync(path.join(/*turbopackIgnore: true*/ rootDir, entry.onnxPath))
    );
    ensembleModels = active.length;
    if (active.length === 1 && active[0].canonicalLabels?.length) {
      unifiedClasses = active[0].canonicalLabels.length;
    } else if (m.unifiedClassCount) {
      unifiedClasses = m.unifiedClassCount;
    }
  }

  return {
    onnxReady: ensembleModels > 0,
    ensembleModels,
    unifiedClasses,
    yoloReady: isYoloAvailable(),
  };
}

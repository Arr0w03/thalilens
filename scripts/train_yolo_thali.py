"""
Trains a lightweight YOLOv8n Indian Food Object Detector on
siddharthhf1709/indian_food_dataset (20 Indian dishes with bounding boxes)
and exports it to INT8/FP32 ONNX for local zero-key multi-dish Thali detection.
"""

import json
import shutil
from pathlib import Path
from onnxruntime.quantization import QuantType, quantize_dynamic
from ultralytics import YOLO
from ml_taxonomy import normalize_label

ROOT = Path(__file__).resolve().parent.parent
YOLO_DS = ROOT / "ml_cache" / "datasets" / "siddharth_yolo"
OUT_DIR = ROOT / "models" / "yolo-indian-food"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def main():
    data_yaml = YOLO_DS / "data.yaml"
    if not data_yaml.exists():
        raise FileNotFoundError(f"Missing YOLO data.yaml at {data_yaml}. Run prepare_datasets.py first.")

    model = YOLO("yolov8n.pt")
    results = model.train(
        data=str(data_yaml),
        epochs=4,
        imgsz=256,
        batch=16,
        freeze=10,
        workers=0,
        device="cpu",
        project=str(ROOT / "ml_cache" / "yolo_runs"),
        name="indian_food_20",
        exist_ok=True,
        verbose=True,
    )

    best_pt = Path(results.save_dir) / "weights" / "best.pt"
    if not best_pt.exists():
        best_pt = Path(results.save_dir) / "weights" / "last.pt"

    trained = YOLO(str(best_pt))
    val_metrics = trained.val(data=str(data_yaml), imgsz=256, device="cpu", workers=0)

    onnx_exported = Path(trained.export(format="onnx", imgsz=256, opset=17, simplify=True))
    fp32_dest = OUT_DIR / "yolov8n_indian_20_fp32.onnx"
    q_dest = OUT_DIR / "yolov8n_indian_20.onnx"
    shutil.copy2(onnx_exported, fp32_dest)
    quantize_dynamic(str(fp32_dest), str(q_dest), weight_type=QuantType.QUInt8)
    fp32_dest.unlink(missing_ok=True)

    names = [trained.names[i] for i in sorted(trained.names.keys())]
    cfg = {
        "model": "YOLOv8n Indian Food Object Detector",
        "dataset": "siddharthhf1709/indian_food_dataset",
        "imgsz": 256,
        "numClasses": len(names),
        "names": names,
        "canonicalNames": [normalize_label(n) for n in names],
        "metrics": {
            "mAP50": round(float(val_metrics.box.map50), 4),
            "mAP50_95": round(float(val_metrics.box.map), 4),
            "precision": round(float(val_metrics.box.mp), 4),
            "recall": round(float(val_metrics.box.mr), 4),
        },
    }
    (OUT_DIR / "config.json").write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    print(f"[DONE] YOLO detector exported -> {q_dest} ({q_dest.stat().st_size/1e6:.2f} MB) | mAP50={cfg['metrics']['mAP50']}")


if __name__ == "__main__":
    main()

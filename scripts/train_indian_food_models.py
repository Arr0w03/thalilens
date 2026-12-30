"""
Trains a multi-dataset Indian food classifier (MobileNetV3-Large via timm) on
combined Hugging Face datasets (bharat-raghunathan/indian-foods-dataset +
SohlHealth/enhanced-indian-food-classification), exports it to INT8 ONNX,
optimizes temperature-scaled ensemble fusion weights across all 5 models on the
validation split, and benchmarks exact held-out test accuracy across:
  - bharat-raghunathan/indian-foods-dataset (test split)
  - SohlHealth/enhanced-indian-food-classification (test split)
  - rajistics/indian_food_images (test split)
"""

import csv
import gc
import json
import math
import time
from pathlib import Path
import numpy as np
import onnxruntime as ort
from onnxruntime.quantization import QuantType, quantize_dynamic
from PIL import Image
from scipy.optimize import minimize
import timm
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset
import torchvision.transforms as T

from ml_taxonomy import normalize_label, to_coarse

ROOT = Path(__file__).resolve().parent.parent
CACHE_DS = ROOT / "ml_cache" / "datasets"
ENSEMBLE_DIR = ROOT / "models" / "ensemble"
ENSEMBLE_DIR.mkdir(parents=True, exist_ok=True)
BENCH_OUT = ROOT / "src" / "data" / "model_benchmarks.json"


def load_manifest(manifest_path: Path) -> list[tuple[Path, str]]:
    rows = []
    with open(manifest_path, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            p = ROOT / r["path"]
            if p.exists():
                rows.append((p, normalize_label(r["canonical_label"])))
    return rows


class IndianFoodDataset(Dataset):
    def __init__(self, samples: list[tuple[Path, int]], transform):
        self.samples = samples
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, idx):
        p, y = self.samples[idx]
        with Image.open(p) as im:
            img = im.convert("RGB")
            return self.transform(img), y


def train_custom_mobilenet():
    out_onnx = ENSEMBLE_DIR / "mobilenetv3_custom_int8.onnx"
    out_cfg = ENSEMBLE_DIR / "mobilenetv3_custom_config.json"

    unified_manifest = CACHE_DS / "unified_train" / "manifest.csv"
    if unified_manifest.exists():
        combined_train = load_manifest(unified_manifest)
    else:
        bharat_train = load_manifest(CACHE_DS / "bharat" / "train" / "manifest.csv")
        sohl_train = load_manifest(CACHE_DS / "sohl" / "train" / "manifest.csv")
        combined_train = bharat_train + sohl_train
    sohl_val = load_manifest(CACHE_DS / "sohl" / "validation" / "manifest.csv")
    classes = sorted({lbl for _, lbl in combined_train})
    label2id = {c: i for i, c in enumerate(classes)}
    id2label = {str(i): c for i, c in enumerate(classes)}

    train_samples = [(p, label2id[c]) for p, c in combined_train if c in label2id]
    val_samples = [(p, label2id[c]) for p, c in sohl_val if c in label2id]

    print(
        f"Training MobileNetV3-Large on {len(train_samples)} combined images "
        f"({len(classes)} canonical classes), val={len(val_samples)}..."
    )

    train_tf = T.Compose(
        [
            T.RandomResizedCrop(224, scale=(0.75, 1.0)),
            T.RandomHorizontalFlip(p=0.5),
            T.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.15),
            T.ToTensor(),
            T.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )
    val_tf = T.Compose(
        [
            T.Resize(256),
            T.CenterCrop(224),
            T.ToTensor(),
            T.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )

    train_loader = DataLoader(
        IndianFoodDataset(train_samples, train_tf),
        batch_size=32,
        shuffle=True,
        num_workers=0,
    )
    val_loader = DataLoader(
        IndianFoodDataset(val_samples, val_tf),
        batch_size=32,
        shuffle=False,
        num_workers=0,
    )

    torch.set_num_threads(6)
    model = timm.create_model(
        "mobilenetv3_large_100", pretrained=True, num_classes=len(classes)
    )

    # Freeze early stem/blocks 0-2 so CPU training converges fast without forgetting low-level filters
    for name, param in model.named_parameters():
        if name.startswith(("conv_stem", "bn1", "blocks.0.", "blocks.1.", "blocks.2.")):
            param.requires_grad = False

    optimizer = torch.optim.AdamW(
        [p for p in model.parameters() if p.requires_grad],
        lr=1e-3,
        weight_decay=1e-2,
    )
    epochs = 3
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=epochs * len(train_loader)
    )
    criterion = nn.CrossEntropyLoss(label_smoothing=0.08)

    best_val_acc = 0.0
    best_state = None
    history = []

    for epoch in range(1, epochs + 1):
        t0 = time.time()
        model.train()
        total_loss = 0.0
        correct = 0
        total = 0
        for step, (xb, yb) in enumerate(train_loader, 1):
            optimizer.zero_grad()
            logits = model(xb)
            loss = criterion(logits, yb)
            loss.backward()
            optimizer.step()
            scheduler.step()

            total_loss += float(loss.item()) * xb.size(0)
            correct += int((logits.argmax(dim=1) == yb).sum().item())
            total += xb.size(0)
            if step % 60 == 0 or step == len(train_loader):
                print(
                    f"  Epoch {epoch}/{epochs} [{step}/{len(train_loader)}] "
                    f"loss={total_loss/total:.4f} acc={correct/total:.3f}"
                )

        model.eval()
        v_correct = 0
        v_total = 0
        with torch.no_grad():
            for xb, yb in val_loader:
                logits = model(xb)
                v_correct += int((logits.argmax(dim=1) == yb).sum().item())
                v_total += xb.size(0)
        val_acc = v_correct / max(1, v_total)
        elapsed = time.time() - t0
        print(
            f"Epoch {epoch} complete in {elapsed:.1f}s | train_acc={correct/total:.4f} | val_acc={val_acc:.4f}"
        )
        history.append(
            {
                "epoch": epoch,
                "trainLoss": round(total_loss / total, 4),
                "trainAcc": round(correct / total, 4),
                "valAcc": round(val_acc, 4),
                "seconds": round(elapsed, 1),
            }
        )
        if val_acc >= best_val_acc:
            best_val_acc = val_acc
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)
    model.eval()

    fp32_path = ENSEMBLE_DIR / "mobilenetv3_custom_fp32.onnx"
    dummy = torch.randn(1, 3, 224, 224)
    torch.onnx.export(
        model,
        dummy,
        str(fp32_path),
        input_names=["pixel_values"],
        output_names=["logits"],
        dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    quantize_dynamic(str(fp32_path), str(out_onnx), weight_type=QuantType.QUInt8)
    fp32_path.unlink(missing_ok=True)

    out_cfg.write_text(
        json.dumps(
            {
                "repoId": "thalilens/mobilenetv3-indian-food-43",
                "id2label": id2label,
                "canonicalLabels": id2label,
                "numClasses": len(classes),
                "mean": [0.485, 0.456, 0.406],
                "std": [0.229, 0.224, 0.225],
                "trainHistory": history,
                "bestValAcc": round(best_val_acc, 4),
                "trainImages": len(train_samples),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"[DONE] Custom trained MobileNetV3 saved -> {out_onnx} ({out_onnx.stat().st_size/1e6:.2f} MB)")
    gc.collect()
    return history, best_val_acc


def preprocess_batch(paths: list[Path], mean: list[float], std: list[float]) -> np.ndarray:
    arr = np.empty((len(paths), 3, 224, 224), dtype=np.float32)
    m = np.array(mean, dtype=np.float32).reshape(3, 1, 1)
    s = np.array(std, dtype=np.float32).reshape(3, 1, 1)
    for idx, p in enumerate(paths):
        with Image.open(p) as im:
            rgb = im.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            hwc = np.asarray(rgb, dtype=np.float32) / 255.0
            chw = np.transpose(hwc, (2, 0, 1))
            arr[idx] = (chw - m) / s
    return arr


def load_ensemble_specs():
    specs = []
    # 1. Baseline 46-class ViT
    vit46_cfg = json.loads((ROOT / "models" / "vit-indian-food-46" / "config.json").read_text())
    specs.append(
        {
            "key": "vit46",
            "name": "vit-indian-food-46 (ViT INT8)",
            "onnxPath": "models/vit-indian-food-46/model_quantized.onnx",
            "mean": [0.5, 0.5, 0.5],
            "std": [0.5, 0.5, 0.5],
            "canonicalLabels": [normalize_label(v) for _, v in sorted(vit46_cfg["id2label"].items(), key=lambda x: int(x[0]))],
        }
    )

    # 2. Specialist ViTs + Custom Trained MobileNetV3
    for key, name in [
        ("dima80", "dima806/indian_food_image_detection (80-Class ViT)"),
        ("krithiga20", "Krithiga/finetuned-indian-food (20-Class ViT)"),
        ("bharat15", "therealcyberlord/vit-indian-food (Bharat-15 ViT)"),
        ("mobilenetv3_custom", "ThaliLens Custom Trained MobileNetV3 (Multi-Dataset)"),
    ]:
        cfg_file = ENSEMBLE_DIR / f"{key}_config.json"
        onnx_file = ENSEMBLE_DIR / f"{key}_int8.onnx"
        if cfg_file.exists() and onnx_file.exists():
            cfg = json.loads(cfg_file.read_text(encoding="utf-8"))
            id2l = cfg["canonicalLabels"]
            labels = [normalize_label(v) for _, v in sorted(id2l.items(), key=lambda x: int(x[0]))]
            specs.append(
                {
                    "key": key,
                    "name": name,
                    "onnxPath": f"models/ensemble/{key}_int8.onnx",
                    "mean": cfg.get("mean", [0.5, 0.5, 0.5]),
                    "std": cfg.get("std", [0.5, 0.5, 0.5]),
                    "canonicalLabels": labels,
                }
            )
    return specs


def infer_logits_over_dataset(
    spec: dict, samples: list[tuple[Path, str]], batch_size: int = 32
) -> np.ndarray:
    so = ort.SessionOptions()
    so.intra_op_num_threads = 6
    sess = ort.InferenceSession(
        str(ROOT / spec["onnxPath"]), sess_options=so, providers=["CPUExecutionProvider"]
    )
    in_name = sess.get_inputs()[0].name
    out_name = sess.get_outputs()[0].name
    all_logits = []
    paths = [p for p, _ in samples]
    for i in range(0, len(paths), batch_size):
        xb = preprocess_batch(paths[i : i + batch_size], spec["mean"], spec["std"])
        logits = sess.run([out_name], {in_name: xb})[0]
        all_logits.append(logits)
    print(f"    inferred {spec['key']} ({len(paths)} imgs)", flush=True)
    return np.vstack(all_logits)


def softmax_temp(logits: np.ndarray, temp: float) -> np.ndarray:
    z = logits / max(0.1, temp)
    z -= np.max(z, axis=1, keepdims=True)
    e = np.exp(z)
    return e / np.sum(e, axis=1, keepdims=True)


def aggregate_probs_to_union(
    probs: np.ndarray, model_labels: list[str], union_classes: list[str], coarse: bool
) -> np.ndarray:
    u_idx = {c: i for i, c in enumerate(union_classes)}
    out = np.zeros((probs.shape[0], len(union_classes)), dtype=np.float64)
    for j, lbl in enumerate(model_labels):
        mapped = to_coarse(lbl) if coarse else normalize_label(lbl)
        if mapped in u_idx:
            out[:, u_idx[mapped]] += probs[:, j]
    return out


def evaluate_predictions(
    probs: np.ndarray, union_classes: list[str], truths: list[str], coarse: bool
) -> dict:
    u_idx = {c: i for i, c in enumerate(union_classes)}
    top1 = 0
    top3 = 0
    valid = 0
    for i, t in enumerate(truths):
        tgt = to_coarse(t) if coarse else normalize_label(t)
        if tgt not in u_idx:
            continue
        valid += 1
        order = np.argsort(-probs[i])
        if order[0] == u_idx[tgt]:
            top1 += 1
        if u_idx[tgt] in order[:3]:
            top3 += 1
    return {
        "samples": valid,
        "top1Acc": round(top1 / max(1, valid), 4),
        "top3Acc": round(top3 / max(1, valid), 4),
    }


def calibrate_and_benchmark(train_history: list, custom_val_acc: float):
    specs = load_ensemble_specs()
    print(f"Loaded {len(specs)} ONNX models for calibration & benchmarking...")

    # Union of all canonical classes across all models
    union_classes = sorted({c for s in specs for c in s["canonicalLabels"]})
    union_coarse = sorted({to_coarse(c) for c in union_classes})

    # 1. Fit fusion temperatures and weights on SohlHealth validation set
    val_samples_all = load_manifest(CACHE_DS / "sohl" / "validation" / "manifest.csv")
    u_idx = {c: i for i, c in enumerate(union_classes)}
    val_samples = [(p, lbl) for p, lbl in val_samples_all if lbl in u_idx]
    print(f"Running inference on SohlHealth validation ({len(val_samples)} images) to optimize ensemble weights...")
    val_logits = {s["key"]: infer_logits_over_dataset(s, val_samples) for s in specs}
    val_truths = [lbl for _, lbl in val_samples]
    val_targets = np.array([u_idx[lbl] for lbl in val_truths], dtype=np.int64)

    # Optimize [log_temp_0..M-1, log_weight_0..M-1] by minimizing validation cross-entropy
    n_models = len(specs)
    x0 = np.array([0.0] * n_models + [0.0] * n_models, dtype=np.float64)

    def nll_loss(params):
        temps = np.exp(np.clip(params[:n_models], -1.5, 1.5))
        weights = np.exp(np.clip(params[n_models:], -3.0, 3.0))
        weights = weights / np.sum(weights)
        fused = np.zeros((len(val_samples), len(union_classes)), dtype=np.float64)
        for m_i, s in enumerate(specs):
            p = softmax_temp(val_logits[s["key"]], temps[m_i])
            agg = aggregate_probs_to_union(p, s["canonicalLabels"], union_classes, coarse=False)
            fused += weights[m_i] * agg
        row_probs = fused[np.arange(len(val_targets)), val_targets]
        return float(-np.mean(np.log(np.clip(row_probs, 1e-6, 1.0)))) + 0.005 * float(np.sum(params ** 2))

    res = minimize(nll_loss, x0, method="L-BFGS-B", options={"maxiter": 80})
    opt_temps = np.exp(np.clip(res.x[:n_models], -1.5, 1.5))
    opt_weights = np.exp(np.clip(res.x[n_models:], -3.0, 3.0))
    opt_weights = opt_weights / np.sum(opt_weights)

    calibration = {}
    for m_i, s in enumerate(specs):
        calibration[s["key"]] = {
            "temperature": round(float(opt_temps[m_i]), 4),
            "weight": round(float(opt_weights[m_i]), 4),
        }
    print("Fitted Ensemble Calibration:", json.dumps(calibration, indent=2))

    # 2. Evaluate on 3 completely held-out test splits
    eval_sets = [
        ("bharat_test", "bharat-raghunathan/indian-foods-dataset (Test Split)", CACHE_DS / "bharat" / "test" / "manifest.csv", True),
        ("sohl_test", "SohlHealth/enhanced-indian-food-classification (Test Split)", CACHE_DS / "sohl" / "test" / "manifest.csv", False),
        ("rajistics_test", "rajistics/indian_food_images (Test Split)", CACHE_DS / "rajistics" / "test" / "manifest.csv", False),
    ]

    benchmarks = {}
    for ds_key, ds_label, mpath, use_coarse in eval_sets:
        samples = load_manifest(mpath)
        truths = [lbl for _, lbl in samples]
        target_vocab = union_coarse if use_coarse else union_classes
        print(f"Benchmarking {ds_label} ({len(samples)} images)...")

        fused = np.zeros((len(samples), len(target_vocab)), dtype=np.float64)
        per_model_scores = {}

        for m_i, s in enumerate(specs):
            logits = infer_logits_over_dataset(s, samples)
            probs = softmax_temp(logits, calibration[s["key"]]["temperature"])
            agg = aggregate_probs_to_union(probs, s["canonicalLabels"], target_vocab, coarse=use_coarse)
            per_model_scores[s["key"]] = evaluate_predictions(agg, target_vocab, truths, coarse=use_coarse)
            fused += calibration[s["key"]]["weight"] * agg
            del logits, probs, agg
            gc.collect()

        per_model_scores["calibrated_ensemble"] = evaluate_predictions(
            fused, target_vocab, truths, coarse=use_coarse
        )
        benchmarks[ds_key] = {
            "label": ds_label,
            "totalImages": len(samples),
            "evaluationMode": "coarse-superclass" if use_coarse else "fine-grained",
            "scores": per_model_scores,
        }
        print(
            f"  -> vit46={per_model_scores['vit46']['top1Acc']:.3f} | "
            f"custom_mnv3={per_model_scores.get('mobilenetv3_custom',{}).get('top1Acc',0):.3f} | "
            f"ENSEMBLE={per_model_scores['calibrated_ensemble']['top1Acc']:.3f} "
            f"(Top-3={per_model_scores['calibrated_ensemble']['top3Acc']:.3f})"
        )

    # Save runtime ensemble manifest for Node.js onnxruntime-node
    ensemble_manifest = {
        "version": 2,
        "unifiedClassCount": len(union_classes),
        "unifiedClasses": union_classes,
        "models": [
            {
                "key": s["key"],
                "name": s["name"],
                "onnxPath": s["onnxPath"],
                "mean": s["mean"],
                "std": s["std"],
                "temperature": calibration[s["key"]]["temperature"],
                "weight": calibration[s["key"]]["weight"],
                "canonicalLabels": s["canonicalLabels"],
            }
            for s in specs
        ],
    }
    (ENSEMBLE_DIR / "ensemble_manifest.json").write_text(
        json.dumps(ensemble_manifest, indent=2), encoding="utf-8"
    )

    BENCH_OUT.write_text(
        json.dumps(
            {
                "unifiedClassCount": len(union_classes),
                "modelsCount": len(specs),
                "calibration": calibration,
                "customTraining": {
                    "architecture": "MobileNetV3-Large (timm)",
                    "bestValAcc": round(custom_val_acc, 4),
                    "history": train_history,
                },
                "benchmarks": benchmarks,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"[DONE] Saved ensemble manifest & held-out benchmarks -> {BENCH_OUT}")


if __name__ == "__main__":
    cfg_file = ENSEMBLE_DIR / "mobilenetv3_custom_config.json"
    onnx_file = ENSEMBLE_DIR / "mobilenetv3_custom_int8.onnx"
    if cfg_file.exists() and onnx_file.exists():
        saved = json.loads(cfg_file.read_text(encoding="utf-8"))
        hist = saved.get("trainHistory", [])
        val_acc = saved.get("bestValAcc", 0.0)
        print(f"[SKIP] Reusing trained MobileNetV3 ({onnx_file.name}, bestValAcc={val_acc})")
    else:
        hist, val_acc = train_custom_mobilenet()
    calibrate_and_benchmark(hist, val_acc)

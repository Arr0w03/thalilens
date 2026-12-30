"""
Unpacks the remaining two training shards of SohlHealth/enhanced-indian-food-classification
plus bounding-box crops from siddharthhf1709/indian_food_dataset into a unified
ml_cache/datasets/unified_train/manifest.csv so custom MobileNetV3 covers all classes.
"""

import csv
import gc
import io
import json
from pathlib import Path
from PIL import Image
import pyarrow.parquet as pq
from ml_taxonomy import normalize_label
from prepare_datasets import ROOT, CACHE_DIR, RAW_PQ_DIR, stream_hf_dataset_file

UNIFIED_DIR = CACHE_DIR / "unified_train"


def main():
    manifest_path = UNIFIED_DIR / "manifest.csv"
    if manifest_path.exists():
        with open(manifest_path, encoding="utf-8") as f:
            cnt = sum(1 for _ in f) - 1
        if cnt > 4000:
            print(f"[SKIP] unified_train already built ({cnt} images)")
            return

    UNIFIED_DIR.mkdir(parents=True, exist_ok=True)
    rows_out: list[tuple[str, str, str]] = []
    class_counts: dict[str, int] = {}

    # 1. Include all bharat/train (3,809) & existing sohl/train shard 0 (1,440)
    for m in [
        CACHE_DIR / "bharat" / "train" / "manifest.csv",
        CACHE_DIR / "sohl" / "train" / "manifest.csv",
    ]:
        if not m.exists():
            continue
        with open(m, encoding="utf-8") as f:
            for r in csv.DictReader(f):
                cls = normalize_label(r["canonical_label"])
                if class_counts.get(cls, 0) >= 180:
                    continue
                rows_out.append((r["path"], cls, r["raw_label"]))
                class_counts[cls] = class_counts.get(cls, 0) + 1

    # 2. Unpack SohlHealth train shards 1 & 2 (capped at 140/class total)
    idx = 0
    for pf_name in [
        "data/train-00001-of-00003.parquet",
        "data/train-00002-of-00003.parquet",
    ]:
        print(f"Streaming SohlHealth {pf_name} ...", flush=True)
        local_pq = stream_hf_dataset_file(
            "SohlHealth/enhanced-indian-food-classification",
            pf_name,
            RAW_PQ_DIR / "SohlHealth__enhanced-indian-food-classification" / pf_name,
        )
        pf = pq.ParquetFile(local_pq)
        for rg in range(pf.num_row_groups):
            table = pf.read_row_group(rg)
            col_img = table["image"].to_pylist()
            col_lbl = table["label"].to_pylist()
            del table

            for img_obj, lbl_raw in zip(col_img, col_lbl):
                cls = normalize_label(str(lbl_raw))
                if class_counts.get(cls, 0) >= 140:
                    continue
                img_bytes = img_obj.get("bytes") if isinstance(img_obj, dict) else None
                if not img_bytes:
                    continue
                try:
                    im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
                    im.thumbnail((320, 320))
                    cls_dir = UNIFIED_DIR / cls
                    cls_dir.mkdir(parents=True, exist_ok=True)
                    fpath = cls_dir / f"sohl_{idx:06d}.jpg"
                    im.save(fpath, format="JPEG", quality=88)
                    rows_out.append((str(fpath.relative_to(ROOT)), cls, str(lbl_raw)))
                    class_counts[cls] = class_counts.get(cls, 0) + 1
                    idx += 1
                except Exception:
                    continue

            del col_img, col_lbl
            gc.collect()

    # 3. Extract YOLO training bounding-box crops from siddharthhf1709 (adds South Indian classes!)
    yolo_names = [
        "Chicken_Curry", "Plain_Omelette", "Spinach_Paneer", "Appam", "Avial",
        "Banana_Chips", "Chapati_Roti", "Chocolate_Cake", "Fruit_Salad", "Idli",
        "Kulfi", "Marble_Cake", "Masala_Dosa", "Masala_Vada", "Mutton_Biryani",
        "Pancake", "Sambar", "Uttapam", "Lemonade", "Rice_Puttu",
    ]
    yolo_img_dir = CACHE_DIR / "siddharth_yolo" / "images" / "train"
    yolo_lbl_dir = CACHE_DIR / "siddharth_yolo" / "labels" / "train"
    if yolo_img_dir.exists():
        c_idx = 0
        for img_path in yolo_img_dir.glob("*.jpg"):
            lbl_path = yolo_lbl_dir / f"{img_path.stem}.txt"
            if not lbl_path.exists():
                continue
            try:
                with Image.open(img_path) as im:
                    rgb = im.convert("RGB")
                    w, h = rgb.size
                    for line in lbl_path.read_text(encoding="utf-8").splitlines():
                        parts = line.strip().split()
                        if len(parts) != 5:
                            continue
                        cid = int(float(parts[0]))
                        if cid < 0 or cid >= len(yolo_names):
                            continue
                        raw_name = yolo_names[cid]
                        cls = normalize_label(raw_name)
                        if class_counts.get(cls, 0) >= 140:
                            continue
                        cx, cy, bw, bh = map(float, parts[1:])
                        x1 = max(0, int((cx - bw / 2) * w))
                        y1 = max(0, int((cy - bh / 2) * h))
                        x2 = min(w, int((cx + bw / 2) * w))
                        y2 = min(h, int((cy + bh / 2) * h))
                        if x2 - x1 < 24 or y2 - y1 < 24:
                            continue
                        crop = rgb.crop((x1, y1, x2, y2))
                        crop.thumbnail((320, 320))
                        cls_dir = UNIFIED_DIR / cls
                        cls_dir.mkdir(parents=True, exist_ok=True)
                        fpath = cls_dir / f"yolo_{c_idx:05d}.jpg"
                        crop.save(fpath, format="JPEG", quality=88)
                        rows_out.append((str(fpath.relative_to(ROOT)), cls, raw_name))
                        class_counts[cls] = class_counts.get(cls, 0) + 1
                        c_idx += 1
            except Exception:
                continue

    with open(manifest_path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["path", "canonical_label", "raw_label"])
        w.writerows(rows_out)

    print(f"[DONE] unified_train: {len(rows_out)} images across {len(class_counts)} classes", flush=True)


if __name__ == "__main__":
    main()

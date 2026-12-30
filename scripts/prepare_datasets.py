"""
Download and unpack Hugging Face Indian food classification & YOLO detection
datasets into ml_cache/datasets/ with low peak memory footprint.
"""

import csv
import gc
import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
import pyarrow.parquet as pq
from ml_taxonomy import normalize_label

ROOT = Path(__file__).resolve().parent.parent
CACHE_DIR = ROOT / "ml_cache" / "datasets"
RAW_PQ_DIR = ROOT / "ml_cache" / "raw_parquet"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
RAW_PQ_DIR.mkdir(parents=True, exist_ok=True)


def stream_hf_dataset_file(repo_id: str, rel_path: str, dest: Path) -> Path:
    if dest.exists() and dest.stat().st_size > 100:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    encoded_path = urllib.request.quote(rel_path, safe="/")
    url = f"https://huggingface.co/datasets/{repo_id}/resolve/main/{encoded_path}"
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "ThaliLens/2.0"})
    with urllib.request.urlopen(req, timeout=180) as resp, open(tmp, "wb") as out:
        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        last_mb = -1
        while True:
            chunk = resp.read(1024 * 1024)
            if not chunk:
                break
            out.write(chunk)
            done += len(chunk)
            mb = done // (40 * 1024 * 1024)
            if total > 5_000_000 and mb != last_mb:
                last_mb = mb
                print(f"    {rel_path}: {done/1e6:.1f} / {total/1e6:.1f} MB", flush=True)
    tmp.replace(dest)
    return dest


def list_hf_tree(repo_id: str, subdir: str) -> list[str]:
    url = f"https://huggingface.co/api/datasets/{repo_id}/tree/main/{subdir}"
    req = urllib.request.Request(url, headers={"User-Agent": "ThaliLens/2.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        items = json.loads(resp.read().decode("utf-8"))
    return [it["path"] for it in items if it.get("type") == "file"]


def unpack_parquet_split(
    repo_id: str,
    parquet_files: list[str],
    split_name: str,
    out_dir: Path,
    label_names: list[str] | None = None,
    max_per_class: int | None = None,
):
    split_dir = out_dir / split_name
    manifest_path = split_dir / "manifest.csv"
    if manifest_path.exists():
        with open(manifest_path, encoding="utf-8") as f:
            existing = sum(1 for _ in f) - 1
        if existing > 50:
            print(f"[SKIP] {repo_id}/{split_name} already unpacked ({existing} images)", flush=True)
            return

    split_dir.mkdir(parents=True, exist_ok=True)
    rows_out = []
    class_counts: dict[str, int] = {}
    idx = 0

    for pf_name in parquet_files:
        print(f"Fetching {repo_id} -> {pf_name} ...", flush=True)
        slug = repo_id.replace("/", "__")
        local_pq = stream_hf_dataset_file(
            repo_id, pf_name, RAW_PQ_DIR / slug / pf_name
        )
        pf = pq.ParquetFile(local_pq)
        for rg in range(pf.num_row_groups):
            table = pf.read_row_group(rg)
            col_img = table["image"].to_pylist()
            col_lbl = table["label"].to_pylist()
            del table

            for img_obj, lbl_raw in zip(col_img, col_lbl):
                if isinstance(lbl_raw, int) and label_names:
                    raw_name = label_names[lbl_raw]
                else:
                    raw_name = str(lbl_raw)
                cls = normalize_label(raw_name)
                if max_per_class and class_counts.get(cls, 0) >= max_per_class:
                    continue

                img_bytes = img_obj.get("bytes") if isinstance(img_obj, dict) else None
                if not img_bytes:
                    continue

                try:
                    im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
                    im.thumbnail((320, 320))
                    cls_dir = split_dir / cls
                    cls_dir.mkdir(parents=True, exist_ok=True)
                    fname = f"{idx:06d}.jpg"
                    fpath = cls_dir / fname
                    im.save(fpath, format="JPEG", quality=88)
                    rows_out.append((str(fpath.relative_to(ROOT)), cls, raw_name))
                    class_counts[cls] = class_counts.get(cls, 0) + 1
                    idx += 1
                except Exception:
                    continue

            del col_img, col_lbl
            gc.collect()

    with open(manifest_path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["path", "canonical_label", "raw_label"])
        w.writerows(rows_out)

    print(f"[DONE] {repo_id}/{split_name}: {len(rows_out)} images across {len(class_counts)} classes", flush=True)


def download_yolo_dataset():
    yolo_dir = CACHE_DIR / "siddharth_yolo"
    marker = yolo_dir / "ready.json"
    if marker.exists():
        print("[SKIP] siddharthhf1709/indian_food_dataset already downloaded", flush=True)
        return

    print("Listing siddharthhf1709/indian_food_dataset files...", flush=True)
    repo_id = "siddharthhf1709/indian_food_dataset"
    yolo_dir.mkdir(parents=True, exist_ok=True)
    stream_hf_dataset_file(repo_id, "data.yaml", yolo_dir / "data.yaml")

    all_imgs = list_hf_tree(repo_id, "images/train") + list_hf_tree(repo_id, "images/valid")
    all_lbls = set(list_hf_tree(repo_id, "labels/train") + list_hf_tree(repo_id, "labels/valid"))

    pairs = []
    for img_rel in all_imgs:
        if not img_rel.endswith(".jpg"):
            continue
        lbl_rel = "labels/" + img_rel[len("images/"):].rsplit(".", 1)[0] + ".txt"
        if lbl_rel in all_lbls:
            pairs.append((img_rel, lbl_rel))

    print(f"Downloading {len(pairs)} YOLO image/label pairs...", flush=True)

    def fetch_pair(pair: tuple[str, str]):
        img_rel, lbl_rel = pair
        stream_hf_dataset_file(repo_id, img_rel, yolo_dir / img_rel)
        stream_hf_dataset_file(repo_id, lbl_rel, yolo_dir / lbl_rel)

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(fetch_pair, pairs))

    kept = len(pairs)

    # Rewrite data.yaml with absolute root path for Ultralytics
    yaml_lines = (yolo_dir / "data.yaml").read_text(encoding="utf-8").splitlines()
    filtered = [l for l in yaml_lines if not l.strip().startswith("path:")]
    (yolo_dir / "data.yaml").write_text(
        f"path: {yolo_dir.as_posix()}\n" + "\n".join(filtered) + "\n",
        encoding="utf-8",
    )
    marker.write_text(json.dumps({"images": kept}), encoding="utf-8")
    print(f"[DONE] YOLO dataset ready: {kept} labeled images")


def main():
    bharat_labels = [
        "biryani", "cholebhature", "dabeli", "dal", "dhokla", "dosa", "jalebi",
        "kathiroll", "kofta", "naan", "pakora", "paneer", "panipuri", "pavbhaji", "vadapav",
    ]
    raj_labels = [
        "burger", "butter_naan", "chai", "chapati", "chole_bhature", "dal_makhani",
        "dhokla", "fried_rice", "idli", "jalebi", "kaathi_rolls", "kadai_paneer",
        "kulfi", "masala_dosa", "momos", "paani_puri", "pakode", "pav_bhaji", "pizza", "samosa",
    ]

    # 1. bharat-raghunathan/indian-foods-dataset (full train + full held-out test)
    unpack_parquet_split(
        "bharat-raghunathan/indian-foods-dataset",
        ["data/test-00000-of-00001-75236f054535aed8.parquet"],
        "test",
        CACHE_DIR / "bharat",
        label_names=bharat_labels,
    )
    unpack_parquet_split(
        "bharat-raghunathan/indian-foods-dataset",
        [
            "data/train-00000-of-00002-5de00600cb70f0ee.parquet",
            "data/train-00001-of-00002-7cca688335b50fc2.parquet",
        ],
        "train",
        CACHE_DIR / "bharat",
        label_names=bharat_labels,
    )

    # 2. SohlHealth/enhanced-indian-food-classification (43 unified classes: train shard + val + test)
    unpack_parquet_split(
        "SohlHealth/enhanced-indian-food-classification",
        ["data/test-00000-of-00001.parquet"],
        "test",
        CACHE_DIR / "sohl",
    )
    unpack_parquet_split(
        "SohlHealth/enhanced-indian-food-classification",
        ["data/validation-00000-of-00001.parquet"],
        "validation",
        CACHE_DIR / "sohl",
    )
    unpack_parquet_split(
        "SohlHealth/enhanced-indian-food-classification",
        ["data/train-00000-of-00003.parquet"],
        "train",
        CACHE_DIR / "sohl",
        max_per_class=120,
    )

    # 3. rajistics/indian_food_images (held-out test split)
    unpack_parquet_split(
        "rajistics/indian_food_images",
        ["data/test-00000-of-00001-899c7c7e401d279b.parquet"],
        "test",
        CACHE_DIR / "rajistics",
        label_names=raj_labels,
    )

    # 4. siddharthhf1709/indian_food_dataset (YOLO bounding boxes)
    download_yolo_dataset()


if __name__ == "__main__":
    main()

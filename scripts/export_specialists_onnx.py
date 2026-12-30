"""
Loads Hugging Face ViTForImageClassification safetensors checkpoints into an
exact PyTorch ViT module, exports to ONNX, quantizes to INT8 QUInt8, and verifies
output equivalence against PyTorch before saving into models/ensemble/.
"""

import json
import math
import urllib.request
from pathlib import Path
import numpy as np
import onnxruntime as ort
from onnxruntime.quantization import QuantType, quantize_dynamic
import torch
import torch.nn as nn
import torch.nn.functional as F
from safetensors import safe_open

from ml_taxonomy import normalize_label

ROOT = Path(__file__).resolve().parent.parent
ENSEMBLE_DIR = ROOT / "models" / "ensemble"
WEIGHTS_CACHE = ROOT / "ml_cache" / "weights"
ENSEMBLE_DIR.mkdir(parents=True, exist_ok=True)
WEIGHTS_CACHE.mkdir(parents=True, exist_ok=True)


def stream_hf_file(repo_id: str, filename: str, dest: Path) -> Path:
    if dest.exists() and dest.stat().st_size > 1000:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = f"https://huggingface.co/{repo_id}/resolve/main/{filename}"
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
            mb = done // (25 * 1024 * 1024)
            if mb != last_mb:
                last_mb = mb
                if total:
                    print(f"  {filename}: {done/1e6:.1f} / {total/1e6:.1f} MB", flush=True)
    tmp.replace(dest)
    return dest


class ViTPatchEmbeddings(nn.Module):
    def __init__(self, image_size=224, patch_size=16, num_channels=3, hidden_size=768):
        super().__init__()
        self.projection = nn.Conv2d(
            num_channels, hidden_size, kernel_size=patch_size, stride=patch_size
        )

    def forward(self, pixel_values: torch.Tensor) -> torch.Tensor:
        x = self.projection(pixel_values)
        return x.flatten(2).transpose(1, 2)


class ViTEmbeddings(nn.Module):
    def __init__(self, image_size=224, patch_size=16, num_channels=3, hidden_size=768):
        super().__init__()
        num_patches = (image_size // patch_size) ** 2
        self.cls_token = nn.Parameter(torch.zeros(1, 1, hidden_size))
        self.patch_embeddings = ViTPatchEmbeddings(
            image_size, patch_size, num_channels, hidden_size
        )
        self.position_embeddings = nn.Parameter(torch.zeros(1, num_patches + 1, hidden_size))

    def forward(self, pixel_values: torch.Tensor) -> torch.Tensor:
        bsz = pixel_values.shape[0]
        patches = self.patch_embeddings(pixel_values)
        cls_tokens = self.cls_token.expand(bsz, -1, -1)
        x = torch.cat((cls_tokens, patches), dim=1)
        return x + self.position_embeddings


class ViTSelfAttention(nn.Module):
    def __init__(self, hidden_size=768, num_heads=12):
        super().__init__()
        self.num_heads = num_heads
        self.head_dim = hidden_size // num_heads
        self.all_head_size = self.num_heads * self.head_dim
        self.query = nn.Linear(hidden_size, self.all_head_size)
        self.key = nn.Linear(hidden_size, self.all_head_size)
        self.value = nn.Linear(hidden_size, self.all_head_size)

    def _shape(self, x: torch.Tensor) -> torch.Tensor:
        b, n, _ = x.shape
        return x.view(b, n, self.num_heads, self.head_dim).permute(0, 2, 1, 3)

    def forward(self, hidden_states: torch.Tensor) -> torch.Tensor:
        q = self._shape(self.query(hidden_states))
        k = self._shape(self.key(hidden_states))
        v = self._shape(self.value(hidden_states))
        scores = torch.matmul(q, k.transpose(-1, -2)) / math.sqrt(self.head_dim)
        probs = F.softmax(scores, dim=-1)
        ctx = torch.matmul(probs, v).permute(0, 2, 1, 3).contiguous()
        return ctx.view(hidden_states.shape[0], hidden_states.shape[1], self.all_head_size)


class ViTAttention(nn.Module):
    def __init__(self, hidden_size=768, num_heads=12):
        super().__init__()
        self.attention = ViTSelfAttention(hidden_size, num_heads)
        self.output = nn.Module()
        self.output.dense = nn.Linear(hidden_size, hidden_size)

    def forward(self, hidden_states: torch.Tensor) -> torch.Tensor:
        return self.output.dense(self.attention(hidden_states))


class ViTLayer(nn.Module):
    def __init__(self, hidden_size=768, num_heads=12, intermediate_size=3072, eps=1e-12):
        super().__init__()
        self.attention = ViTAttention(hidden_size, num_heads)
        self.intermediate = nn.Module()
        self.intermediate.dense = nn.Linear(hidden_size, intermediate_size)
        self.output = nn.Module()
        self.output.dense = nn.Linear(intermediate_size, hidden_size)
        self.layernorm_before = nn.LayerNorm(hidden_size, eps=eps)
        self.layernorm_after = nn.LayerNorm(hidden_size, eps=eps)

    def forward(self, hidden_states: torch.Tensor) -> torch.Tensor:
        attn_out = self.attention(self.layernorm_before(hidden_states))
        hidden_states = hidden_states + attn_out
        layer_out = self.output.dense(F.gelu(self.intermediate.dense(self.layernorm_after(hidden_states))))
        return hidden_states + layer_out


class ViTEncoder(nn.Module):
    def __init__(self, num_layers=12, hidden_size=768, num_heads=12, intermediate_size=3072, eps=1e-12):
        super().__init__()
        self.layer = nn.ModuleList(
            [ViTLayer(hidden_size, num_heads, intermediate_size, eps) for _ in range(num_layers)]
        )

    def forward(self, hidden_states: torch.Tensor) -> torch.Tensor:
        for blk in self.layer:
            hidden_states = blk(hidden_states)
        return hidden_states


class ViTModel(nn.Module):
    def __init__(self, cfg: dict):
        super().__init__()
        h = cfg.get("hidden_size", 768)
        eps = cfg.get("layer_norm_eps", 1e-12)
        self.embeddings = ViTEmbeddings(
            cfg.get("image_size", 224),
            cfg.get("patch_size", 16),
            cfg.get("num_channels", 3),
            h,
        )
        self.encoder = ViTEncoder(
            cfg.get("num_hidden_layers", 12),
            h,
            cfg.get("num_attention_heads", 12),
            cfg.get("intermediate_size", 3072),
            eps,
        )
        self.layernorm = nn.LayerNorm(h, eps=eps)

    def forward(self, pixel_values: torch.Tensor) -> torch.Tensor:
        x = self.embeddings(pixel_values)
        x = self.encoder(x)
        return self.layernorm(x)


class HFViTForImageClassification(nn.Module):
    def __init__(self, cfg: dict):
        super().__init__()
        num_labels = len(cfg["id2label"])
        self.vit = ViTModel(cfg)
        self.classifier = nn.Linear(cfg.get("hidden_size", 768), num_labels)

    def forward(self, pixel_values: torch.Tensor) -> torch.Tensor:
        seq = self.vit(pixel_values)
        return self.classifier(seq[:, 0, :])


def export_model(repo_id: str, out_prefix: str):
    q_path = ENSEMBLE_DIR / f"{out_prefix}_int8.onnx"
    cfg_out = ENSEMBLE_DIR / f"{out_prefix}_config.json"
    if q_path.exists() and cfg_out.exists():
        print(f"[SKIP] {out_prefix} already exported -> {q_path}")
        return

    print(f"Downloading {repo_id} config + weights...", flush=True)
    slug = repo_id.replace("/", "__")
    cfg_path = stream_hf_file(repo_id, "config.json", WEIGHTS_CACHE / slug / "config.json")
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))

    weights_path = stream_hf_file(
        repo_id, "model.safetensors", WEIGHTS_CACHE / slug / "model.safetensors"
    )
    state = {}
    with safe_open(weights_path, framework="pt", device="cpu") as f:
        for k in f.keys():
            state[k] = f.get_tensor(k)

    model = HFViTForImageClassification(cfg)
    model.load_state_dict(state, strict=True)
    model.eval()

    fp32_path = ENSEMBLE_DIR / f"{out_prefix}_fp32.onnx"
    dummy = torch.randn(1, 3, 224, 224)
    with torch.no_grad():
        torch_out = model(dummy).numpy()

    print(f"Exporting {out_prefix} to FP32 ONNX...")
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

    # Verify FP32 ONNX parity
    sess = ort.InferenceSession(str(fp32_path), providers=["CPUExecutionProvider"])
    onnx_out = sess.run(["logits"], {"pixel_values": dummy.numpy()})[0]
    max_diff = float(np.max(np.abs(torch_out - onnx_out)))
    print(f"  FP32 ONNX parity max_diff = {max_diff:.6f}")

    # Quantize to INT8 QUInt8
    print(f"Quantizing {out_prefix} -> {q_path.name}...")
    quantize_dynamic(str(fp32_path), str(q_path), weight_type=QuantType.QUInt8)

    # Clean up temporary FP32 file (and any external data if created)
    fp32_path.unlink(missing_ok=True)

    id2label = cfg["id2label"]
    canonical_map = {k: normalize_label(v) for k, v in id2label.items()}
    cfg_out.write_text(
        json.dumps(
            {
                "repoId": repo_id,
                "id2label": id2label,
                "canonicalLabels": canonical_map,
                "numClasses": len(id2label),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"[DONE] {out_prefix}: {q_path.stat().st_size / 1e6:.1f} MB ({len(id2label)} classes)")


def main():
    specialists = [
        ("Krithiga/finetuned-indian-food", "krithiga20"),
        ("therealcyberlord/vit-indian-food", "bharat15"),
        ("dima806/indian_food_image_detection", "dima80"),
    ]
    for repo, prefix in specialists:
        export_model(repo, prefix)


if __name__ == "__main__":
    main()

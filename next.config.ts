import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["onnxruntime-web", "sharp"],
  images: {
    unoptimized: true,
  },
  outputFileTracingIncludes: {
    "/": [
      "./models/ensemble/mobilenetv3_custom*",
      "./models/ensemble/ensemble_manifest.json",
      "./models/yolo-indian-food/**",
    ],
    "/api/health": [
      "./models/ensemble/mobilenetv3_custom*",
      "./models/ensemble/ensemble_manifest.json",
      "./models/yolo-indian-food/**",
    ],
    "/api/analyze-food": [
      "./models/ensemble/mobilenetv3_custom_int8.onnx",
      "./models/ensemble/mobilenetv3_custom_config.json",
      "./models/ensemble/ensemble_manifest.json",
      "./models/yolo-indian-food/**",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs",
    ],
  },
  outputFileTracingExcludes: {
    "/*": [
      "./ml_cache/**",
      "./scripts/**",
      "./models/vit-indian-food-46/*.onnx",
      "./models/ensemble/bharat15_int8.onnx",
      "./models/ensemble/dima80_int8.onnx",
      "./models/ensemble/krithiga20_int8.onnx",
      "./node_modules/onnxruntime-web/dist/*.asyncify.*",
      "./node_modules/onnxruntime-web/dist/*.jsep.*",
      "./node_modules/onnxruntime-web/dist/*.jspi.*",
      "./node_modules/onnxruntime-web/dist/*.webgl.*",
      "./node_modules/onnxruntime-web/dist/*.webgpu.*",
      "./node_modules/onnxruntime-web/dist/*.map",
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

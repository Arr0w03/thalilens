import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["onnxruntime-node", "sharp"],
  images: {
    unoptimized: true,
  },
  outputFileTracingExcludes: {
    "/*": [
      "./ml_cache/**",
      "./models/vit-indian-food-46/*.onnx",
      "./models/ensemble/bharat15_int8.onnx",
      "./models/ensemble/dima80_int8.onnx",
      "./models/ensemble/krithiga20_int8.onnx",
      "./scripts/**",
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

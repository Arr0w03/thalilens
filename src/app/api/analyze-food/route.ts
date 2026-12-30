import { NextResponse } from "next/server";
import { analyzeImageWithGemini } from "@/lib/vision-gemini";
import { analyzeImageWithOnnx } from "@/lib/vision-onnx";
import type { PreparationStyle } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let imageBuffer: Buffer;
    let mimeType = "image/jpeg";
    let engine: "auto" | "onnx" | "ensemble" | "gemini" = "ensemble";
    let prepStyle: PreparationStyle = "home";
    let boxes: Array<[number, number, number, number]> | undefined;
    let userApiKey = "";
    let autoDetectYolo = false;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("image");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Missing image file in form field 'image'." },
          { status: 400 }
        );
      }
      imageBuffer = Buffer.from(await file.arrayBuffer());
      mimeType = file.type || "image/jpeg";
      engine = ((form.get("engine") as string) || "ensemble") as
        | "auto"
        | "onnx"
        | "ensemble"
        | "gemini";
      prepStyle = ((form.get("prepStyle") as string) || "home") as PreparationStyle;
      userApiKey = ((form.get("apiKey") as string) || "").trim();
      autoDetectYolo = form.get("autoDetectYolo") === "true";
      const boxesRaw = form.get("boxes") as string | null;
      if (boxesRaw) {
        boxes = JSON.parse(boxesRaw) as Array<[number, number, number, number]>;
      }
    } else {
      const body = (await request.json()) as {
        imageBase64?: string;
        mimeType?: string;
        engine?: "auto" | "onnx" | "ensemble" | "gemini";
        prepStyle?: PreparationStyle;
        boxes?: Array<[number, number, number, number]>;
        apiKey?: string;
        autoDetectYolo?: boolean;
      };
      if (!body.imageBase64) {
        return NextResponse.json(
          { error: "Missing imageBase64 payload." },
          { status: 400 }
        );
      }
      const cleanBase64 = body.imageBase64.replace(/^data:image\/\w+;base64,/, "");
      imageBuffer = Buffer.from(cleanBase64, "base64");
      mimeType = body.mimeType || "image/jpeg";
      engine = body.engine || "ensemble";
      prepStyle = body.prepStyle || "home";
      boxes = body.boxes;
      userApiKey = (body.apiKey || "").trim();
      autoDetectYolo = Boolean(body.autoDetectYolo);
    }

    const effectiveKey = userApiKey || process.env.GEMINI_API_KEY || "";
    const shouldUseGemini =
      (engine === "gemini" || engine === "auto") && effectiveKey.length > 10;

    if (engine === "gemini" && !effectiveKey) {
      return NextResponse.json(
        {
          error:
            "Gemini API key is required for Full Thali AI Vision mode. Add it in Settings or switch to Local Ensemble ONNX mode.",
        },
        { status: 400 }
      );
    }

    if (shouldUseGemini) {
      try {
        const result = await analyzeImageWithGemini(
          imageBuffer.toString("base64"),
          mimeType,
          effectiveKey,
          prepStyle
        );
        return NextResponse.json(result);
      } catch (gemErr) {
        if (engine === "gemini") {
          return NextResponse.json(
            {
              error:
                gemErr instanceof Error
                  ? `Gemini analysis failed: ${gemErr.message}`
                  : "Gemini analysis failed.",
            },
            { status: 502 }
          );
        }
      }
    }

    const result = await analyzeImageWithOnnx(imageBuffer, {
      prepStyle,
      boxes,
      singleModelOnly: engine === "onnx",
      autoDetectYolo,
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error("/api/analyze-food error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to analyze food image.",
      },
      { status: 500 }
    );
  }
}

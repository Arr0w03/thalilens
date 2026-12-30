import { NextResponse } from "next/server";
import { parseDesiMealText } from "@/lib/meal-parser";
import type { DietPreference } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      text?: string;
      diet?: DietPreference;
    };

    if (!body.text || !body.text.trim()) {
      return NextResponse.json(
        { error: "Please enter a meal description, e.g. '2 chapati + 1 katori dal tadka'." },
        { status: 400 }
      );
    }

    const items = parseDesiMealText(body.text, body.diet || "all");
    return NextResponse.json({ items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to parse meal." },
      { status: 500 }
    );
  }
}

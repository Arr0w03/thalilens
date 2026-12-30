# ThaliLens — Indian Food Vision, Calorie & Fitness Studio

An open-source Indian food image-to-calorie tracker, anthropometric calorie & macro calculator, and MET workout tracker with a CadGen-inspired Swiss studio monochrome interface, quantized ONNX vision inference, and Supabase cloud synchronization.

## Highlights

- **CadGen Studio Workspace UI**: Manrope + JetBrains Mono typography, studio light/dark surfaces, frosted pill controls, dotted editorial cards, `⌘K` Command Palette, and mobile-first floating task dock switching cleanly between **Food**, **Fitness**, and **Profile & Progress**.
- **Indian Food Vision (Zero-API-Key ONNX + Optional Gemini Vision)**:
  - Trained & calibrated 5-model support-normalized INT8 ONNX ensemble (`121` Indian dish classes locally via `models/ensemble/`, plus lightweight `mobilenetv3_custom_int8.onnx` 60-class & `yolov8n_indian_20.onnx` 20-class box detector tracked for cloud serverless inference).
  - Held-out test accuracy: **95.4% Top-1** on `bharat-raghunathan/indian-foods-dataset`, **92.1% Top-1** on `SohlHealth/enhanced-indian-food-classification`, **94.8% Top-1 / 98.7% Top-3** on `rajistics/indian_food_images`.
  - Optional whole-thali multi-dish estimation via Gemini `gemini-helium`.
- **Open-Source Nutrition & Recipe Corpus**:
  - **6,671 Indian foods** compiled from Anuvaad INDB 2024, IFCT 2017, Katori Home/Restaurant/Dhaba macros, Sangat portions, and Indian Food Nutrition 5K.
  - **6,871 cleaned Indian recipes** from Cleaned Indian Food Recipes Dataset.
- **Open-Source Fitness Tracker (`yuhonas/free-exercise-db`)**:
  - **915 total exercises** (897 public-domain exercises + 18 Indian/Cardio Compendium MET presets like *Surya Namaskar*, *Dand & Baithak*, *Cricket*, *Badminton*, and *Brisk Walk*) updating live **Active Burn** and **Net Calorie Balance**.
- **Supabase Cloud Backend**:
  - Relational schema ([supabase/migrations/20261230000000_init_thalilens_schema.sql](supabase/migrations/20261230000000_init_thalilens_schema.sql)) with `profiles`, `food_logs`, `workout_logs`, `weight_checkins`, `water_logs`, and `vision_scan_history`, all protected by user-scoped Postgres Row Level Security (`(select auth.uid()) = user_id`).

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
GEMINI_API_KEY= # optional
```

## Development

```bash
npm install
npm run build
npm start
```

from __future__ import annotations

import json
import os
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE_FILE = ROOT / "ml_cache" / "raw" / "free-exercise-db.json"
OUT_FILE = ROOT / "src" / "data" / "exercise_db.json"
FREE_EXERCISE_URL = (
    "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json"
)


def download_free_exercise_db() -> list[dict]:
    CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
    if CACHE_FILE.exists() and CACHE_FILE.stat().st_size > 100_000:
        with CACHE_FILE.open("r", encoding="utf-8") as f:
            return json.load(f)

    part_path = CACHE_FILE.with_suffix(".json.part")
    req = urllib.request.Request(
        FREE_EXERCISE_URL,
        headers={"User-Agent": "ThaliLens-ExerciseDB-Builder/1.0"},
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        raw = resp.read()
    part_path.write_bytes(raw)
    os.replace(part_path, CACHE_FILE)
    return json.loads(raw.decode("utf-8"))


def infer_met(ex: dict) -> float:
    cat = (ex.get("category") or "strength").lower()
    name = (ex.get("name") or "").lower()
    level = (ex.get("level") or "intermediate").lower()
    mechanic = (ex.get("mechanic") or "").lower()

    if cat == "cardio":
        if any(k in name for k in ["rope", "sprint", "burpee"]):
            return 10.5
        if any(k in name for k in ["run", "jog"]):
            return 9.2
        if any(k in name for k in ["stair", "stepmill"]):
            return 8.5
        if any(k in name for k in ["row", "cycling", "bicycling", "bike"]):
            return 7.2
        if any(k in name for k in ["walk", "treadmill"]):
            return 4.3
        return 6.8

    if cat == "plyometrics":
        return 8.2 if level == "expert" else 7.2

    if cat in ("olympic weightlifting", "strongman"):
        return 6.0

    if cat == "powerlifting":
        return 5.5

    if cat == "stretching":
        return 2.5

    # Strength training MET by compound vs isolation + intensity level
    base = 5.0 if mechanic == "compound" else 3.8
    if level == "expert":
        base += 0.6
    elif level == "beginner":
        base -= 0.4
    return round(max(2.5, min(11.0, base)), 1)


def normalize_exercise(ex: dict) -> dict:
    cat = (ex.get("category") or "strength").lower()
    ex_id = str(ex.get("id") or "").strip()
    is_timed_default = cat in ("cardio", "stretching")

    return {
        "id": f"fedb-{ex_id}",
        "name": str(ex.get("name") or ex_id).strip(),
        "category": cat,
        "level": (ex.get("level") or "intermediate").lower(),
        "equipment": (ex.get("equipment") or "body only").lower(),
        "force": ex.get("force"),
        "mechanic": ex.get("mechanic"),
        "primaryMuscles": [m.lower() for m in (ex.get("primaryMuscles") or [])],
        "secondaryMuscles": [m.lower() for m in (ex.get("secondaryMuscles") or [])],
        "instructions": [s.strip() for s in (ex.get("instructions") or []) if s and s.strip()][:6],
        "images": (ex.get("images") or [])[:2],
        "met": infer_met(ex),
        "defaultMinutes": 20 if is_timed_default else 15,
        "defaultSets": 1 if is_timed_default else 3,
        "defaultReps": 0 if is_timed_default else 12,
        "source": "yuhonas/free-exercise-db",
    }


CURATED_INDIAN_AND_CARDIO = [
    {
        "id": "custom-surya-namaskar",
        "name": "Surya Namaskar (Sun Salutations)",
        "category": "indian_traditional",
        "level": "beginner",
        "equipment": "body only",
        "force": "compound",
        "mechanic": "compound",
        "primaryMuscles": ["shoulders", "hamstrings", "abdominals", "lower back"],
        "secondaryMuscles": ["chest", "quadriceps", "glutes"],
        "instructions": [
            "Perform continuous 12-posture rounds coordinating deep nasal inhales and exhales.",
            "Flow smoothly from Pranamasana through Ashtanga Namaskara, Bhujangasana, and Adho Mukha Svanasana.",
            "Log active minutes (typically 12 rounds take ~10-12 minutes at a steady pace).",
        ],
        "images": [],
        "met": 3.8,
        "defaultMinutes": 15,
        "defaultSets": 1,
        "defaultReps": 12,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-morning-brisk-walk",
        "name": "Brisk Walk (Outdoor / Post-Meal Walk)",
        "category": "cardio",
        "level": "beginner",
        "equipment": "body only",
        "force": None,
        "mechanic": None,
        "primaryMuscles": ["quadriceps", "calves", "glutes"],
        "secondaryMuscles": ["hamstrings"],
        "instructions": [
            "Maintain a purposeful 5.0-6.0 km/h walking stride with upright posture and relaxed arm swing.",
            "Ideal after heavy Indian meals to improve glycemic control and add steady NEAT burn.",
        ],
        "images": [],
        "met": 3.8,
        "defaultMinutes": 30,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-cricket-session",
        "name": "Cricket (Batting, Bowling & Fielding)",
        "category": "sports",
        "level": "intermediate",
        "equipment": "other",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["shoulders", "quadriceps", "forearms"],
        "secondaryMuscles": ["abdominals", "calves", "hamstrings"],
        "instructions": [
            "Include active overs bowled, wickets sprint intervals, and outfield chasing.",
            "Adjust duration to active play minutes excluding long dugout breaks.",
        ],
        "images": [],
        "met": 5.0,
        "defaultMinutes": 45,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-badminton-singles",
        "name": "Badminton (Court Match / Rally)",
        "category": "sports",
        "level": "intermediate",
        "equipment": "other",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["quadriceps", "calves", "shoulders"],
        "secondaryMuscles": ["forearms", "glutes", "abdominals"],
        "instructions": [
            "Explosive court lunges, split-steps, and overhead smashes drive sustained aerobic burn.",
            "Log total continuous match duration.",
        ],
        "images": [],
        "met": 5.5,
        "defaultMinutes": 30,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-running-8kmh",
        "name": "Jogging / Running (8 km/h Moderate)",
        "category": "cardio",
        "level": "intermediate",
        "equipment": "body only",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["quadriceps", "hamstrings", "calves"],
        "secondaryMuscles": ["glutes", "abdominals"],
        "instructions": [
            "Steady conversational-to-tempo pace (~7:30/km).",
            "Land softly beneath your center of mass with high cadence.",
        ],
        "images": [],
        "met": 8.3,
        "defaultMinutes": 25,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-incline-treadmill-walk",
        "name": "Incline Treadmill Walk (12% @ 5 km/h)",
        "category": "cardio",
        "level": "beginner",
        "equipment": "machine",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["glutes", "calves", "hamstrings"],
        "secondaryMuscles": ["quadriceps"],
        "instructions": [
            "Walk without holding the front console so your posterior chain carries full incline load.",
            "High fat-loss calorie burn with minimal joint impact.",
        ],
        "images": [],
        "met": 6.3,
        "defaultMinutes": 25,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-power-vinyasa-yoga",
        "name": "Power Vinyasa Yoga / Ashtanga Flow",
        "category": "indian_traditional",
        "level": "intermediate",
        "equipment": "body only",
        "force": "static",
        "mechanic": "compound",
        "primaryMuscles": ["abdominals", "shoulders", "quadriceps"],
        "secondaryMuscles": ["lower back", "hamstrings", "glutes"],
        "instructions": [
            "Dynamic breath-linked holds, Chaturanga transitions, and Warrior sequences.",
        ],
        "images": [],
        "met": 4.0,
        "defaultMinutes": 30,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-hatha-yoga-pranayama",
        "name": "Hatha Yoga & Pranayama",
        "category": "indian_traditional",
        "level": "beginner",
        "equipment": "body only",
        "force": "static",
        "mechanic": "compound",
        "primaryMuscles": ["lower back", "hamstrings", "abdominals"],
        "secondaryMuscles": ["shoulders"],
        "instructions": [
            "Gentle restorative asanas combined with Kapalbhati / Anulom Vilom breathwork.",
        ],
        "images": [],
        "met": 2.5,
        "defaultMinutes": 30,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-jump-rope-skipping",
        "name": "Skipping / Jump Rope",
        "category": "cardio",
        "level": "intermediate",
        "equipment": "other",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["calves", "shoulders"],
        "secondaryMuscles": ["quadriceps", "forearms", "abdominals"],
        "instructions": [
            "Bounce lightly on the balls of your feet using crisp wrist turns.",
            "Rest 20-30s between 1-minute bouts if fatigued.",
        ],
        "images": [],
        "met": 11.8,
        "defaultMinutes": 10,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-cycling-moderate",
        "name": "Cycling (Road / Stationary Bike)",
        "category": "cardio",
        "level": "beginner",
        "equipment": "machine",
        "force": "push",
        "mechanic": "compound",
        "primaryMuscles": ["quadriceps", "glutes"],
        "secondaryMuscles": ["hamstrings", "calves"],
        "instructions": [
            "Maintain 75-90 RPM cadence with moderate resistance.",
        ],
        "images": [],
        "met": 7.5,
        "defaultMinutes": 30,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-bhangra-dance-cardio",
        "name": "Bhangra / Garba Dance Cardio",
        "category": "indian_traditional",
        "level": "beginner",
        "equipment": "body only",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["calves", "shoulders", "quadriceps"],
        "secondaryMuscles": ["glutes", "abdominals"],
        "instructions": [
            "High-energy rhythmic choreography keeping heart rate in Zone 2-3.",
        ],
        "images": [],
        "met": 6.5,
        "defaultMinutes": 25,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-kabaddi-futsal",
        "name": "Football / Futsal / Kabaddi Court Play",
        "category": "sports",
        "level": "intermediate",
        "equipment": "body only",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["quadriceps", "hamstrings", "calves"],
        "secondaryMuscles": ["glutes", "abdominals"],
        "instructions": [
            "High-intensity intermittent sprints, agility cuts, and grappling/kicking drills.",
        ],
        "images": [],
        "met": 7.5,
        "defaultMinutes": 35,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-swimming-freestyle",
        "name": "Swimming (Freestyle Moderate Laps)",
        "category": "cardio",
        "level": "intermediate",
        "equipment": "body only",
        "force": "pull",
        "mechanic": "compound",
        "primaryMuscles": ["lats", "shoulders"],
        "secondaryMuscles": ["chest", "triceps", "abdominals"],
        "instructions": [
            "Continuous pool laps with controlled bilateral breathing.",
        ],
        "images": [],
        "met": 5.8,
        "defaultMinutes": 25,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-hiit-circuit",
        "name": "HIIT / Tabata Bodyweight Circuit",
        "category": "cardio",
        "level": "expert",
        "equipment": "body only",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["quadriceps", "abdominals", "shoulders"],
        "secondaryMuscles": ["chest", "glutes", "hamstrings"],
        "instructions": [
            "Alternate 30-40s hard effort (burpees, squat jumps, mountain climbers) with 20s recovery.",
        ],
        "images": [],
        "met": 8.5,
        "defaultMinutes": 15,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-stair-climbing",
        "name": "Stair Climbing / Stepper",
        "category": "cardio",
        "level": "intermediate",
        "equipment": "body only",
        "force": "push",
        "mechanic": "compound",
        "primaryMuscles": ["quadriceps", "glutes", "calves"],
        "secondaryMuscles": ["hamstrings"],
        "instructions": [
            "Climb stairs steadily without skipping more than 1 step to keep tension high.",
        ],
        "images": [],
        "met": 8.0,
        "defaultMinutes": 15,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-dand-baithak",
        "name": "Indian Dand & Baithak (Hindu Push-ups & Squats)",
        "category": "indian_traditional",
        "level": "intermediate",
        "equipment": "body only",
        "force": "push",
        "mechanic": "compound",
        "primaryMuscles": ["chest", "quadriceps", "shoulders"],
        "secondaryMuscles": ["triceps", "lower back", "calves"],
        "instructions": [
            "Traditional akhada conditioning pairing diving Dand push-ups with deep rhythmic Baithaks.",
        ],
        "images": [],
        "met": 6.2,
        "defaultMinutes": 15,
        "defaultSets": 4,
        "defaultReps": 20,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-squash-tennis",
        "name": "Tennis / Squash Singles",
        "category": "sports",
        "level": "intermediate",
        "equipment": "other",
        "force": None,
        "mechanic": "compound",
        "primaryMuscles": ["shoulders", "quadriceps", "calves"],
        "secondaryMuscles": ["forearms", "abdominals"],
        "instructions": [
            "High-tempo lateral movement, split steps, and explosive swings.",
        ],
        "images": [],
        "met": 7.3,
        "defaultMinutes": 35,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
    {
        "id": "custom-table-tennis",
        "name": "Table Tennis (Active Match)",
        "category": "sports",
        "level": "beginner",
        "equipment": "other",
        "force": None,
        "mechanic": None,
        "primaryMuscles": ["forearms", "calves"],
        "secondaryMuscles": ["shoulders", "abdominals"],
        "instructions": [
            "Quick footwork pivots and continuous rally exchanges.",
        ],
        "images": [],
        "met": 4.0,
        "defaultMinutes": 25,
        "defaultSets": 1,
        "defaultReps": 0,
        "source": "Compendium of Physical Activities",
    },
]


def main() -> None:
    raw_items = download_free_exercise_db()
    normalized = [normalize_exercise(item) for item in raw_items]
    combined = CURATED_INDIAN_AND_CARDIO + normalized

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    part_out = OUT_FILE.with_suffix(".json.part")
    with part_out.open("w", encoding="utf-8") as f:
        json.dump(combined, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(part_out, OUT_FILE)

    cats: dict[str, int] = {}
    for item in combined:
        c = item["category"]
        cats[c] = cats.get(c, 0) + 1

    size_kb = OUT_FILE.stat().st_size / 1024
    print(f"Built {len(combined)} exercises ({len(raw_items)} from yuhonas/free-exercise-db + {len(CURATED_INDIAN_AND_CARDIO)} Indian/Cardio MET presets)")
    print(f"Output: {OUT_FILE} ({size_kb:.1f} KB)")
    print(f"Categories: {json.dumps(cats, sort_keys=True)}")


if __name__ == "__main__":
    main()

"""
Compile verified open-source Indian food nutrition databases from GitHub into
structured JSON files for the Indian Food Calorie Tracker app.

Sources:
1. Anuvaad INDB 2024 (lindsayjaacks/Indian-Nutrient-Databank-INDB-)
   - 1,014 authentic Indian cooked recipes + household serving weights + micronutrients
2. Katori Indian Food Dataset (Vshivam01/indian-food-nutrition-dataset, CC BY 4.0)
   - Home / Restaurant / Dhaba preparation style variants + katori/plate macros
3. Indian Nutrition Data / IFCT 2017 (prabhubng/indian-nutrition-data, CC0-1.0)
   - 620 raw/staple Indian ingredients with Hindi names
4. Sangat Food DB Portion Standards (akashthawaitcc/sangat-food-db, CC BY-SA 4.0)
   - Katori, Roti, Rice Cup, Glass, Spoon standard Indian kitchen conversions
"""

import csv
import io
import json
import os
import re
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "src" / "data"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def fetch_bytes(url: str) -> bytes:
    print(f"Downloading {url} ...")
    req = urllib.request.Request(url, headers={"User-Agent": "IndianCalorieTracker/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read()


def parse_xlsx(xlsx_bytes: bytes) -> list[list[str]]:
    zf = zipfile.ZipFile(io.BytesIO(xlsx_bytes))
    strings: list[str] = []
    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    if "xl/sharedStrings.xml" in zf.namelist():
        root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
        for si in root.findall("s:si", ns):
            texts = [
                t.text or ""
                for t in si.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t")
            ]
            strings.append("".join(texts))

    sheet = ET.fromstring(zf.read("xl/worksheets/sheet1.xml"))
    rows = sheet.findall(".//s:sheetData/s:row", ns)

    def col_idx(ref: str) -> int:
        col = "".join(ch for ch in ref if ch.isalpha())
        idx = 0
        for ch in col:
            idx = idx * 26 + (ord(ch.upper()) - 64)
        return idx - 1

    out: list[list[str]] = []
    for row in rows:
        cells: dict[int, str] = {}
        max_c = 0
        for c in row.findall("s:c", ns):
            idx = col_idx(c.attrib.get("r", "A1"))
            max_c = max(max_c, idx)
            t = c.attrib.get("t")
            v = c.find("s:v", ns)
            if v is None or v.text is None:
                val = ""
            elif t == "s":
                val = strings[int(v.text)]
            else:
                val = v.text
            cells[idx] = val
        out.append([cells.get(i, "") for i in range(max_c + 1)])
    return out


def to_float(v: str | float | int | None, default: float = 0.0) -> float:
    if v is None or v == "":
        return default
    try:
        return float(v)
    except (ValueError, TypeError):
        return default


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s


def infer_diet(name: str) -> str:
    n = name.lower()
    non_veg_kw = [
        "chicken", "mutton", "lamb", "goat", "fish", "prawn", "shrimp", "crab",
        "keema", "meat", "pork", "beef", "bacon", "sausage", "salami", "ham",
        "maach", "rohu", "hilsa", "pomfret", "sardine", "tuna", "mackerel",
        "duck", "turkey", "murgh", "gosht", "kebab", "nihari", "haleem",
    ]
    egg_kw = ["egg", "omelette", "omlette", "anda", "bhurji", "frittata", "mayonnaise"]
    if any(re.search(rf"\b{k}\b", n) or k in n for k in non_veg_kw):
        # avoid false positives like 'eggplant'
        if "eggplant" not in n:
            return "non_veg"
    if any(re.search(rf"\b{k}\b", n) for k in egg_kw) and "eggplant" not in n:
        return "egg"
    return "veg"


def infer_category(name: str, default_cat: str = "Cooked Dishes") -> str:
    n = name.lower()
    if any(k in n for k in ["roti", "chapati", "naan", "paratha", "parantha", "bhature", "poori", "puri", "kulcha", "thepla", "bhakri", "makki"]):
        return "Breads & Rotis"
    if any(k in n for k in ["dosa", "idli", "uttapam", "vada", "sambar", "rasam", "pongal", "upma", "appam", "paniyaram", "pesarattu", "avial", "puttu", "idiyappam"]):
        return "South Indian"
    if any(k in n for k in ["biryani", "biriyani", "pulao", "pulav", "khichdi", "rice", "chawal", "jeera rice", "curd rice", "lemon rice"]):
        return "Rice & Biryani"
    if any(k in n for k in ["dal", "daal", "rajma", "chole", "chana", "kadhi", "sambhar", "lobia", "moong", "toor", "urad", "masoor"]):
        return "Dals & Legumes"
    if any(k in n for k in ["paneer", "kofta", "korma", "tikka", "butter chicken", "curry", "masala", "sabzi", "bhindi", "gobi", "aloo", "palak", "baingan", "bharta", "soya chaap", "karela", "matar", "malai"]):
        return "Curries & Sabzi"
    if any(k in n for k in ["samosa", "pakora", "pakoda", "chaat", "pani puri", "paani puri", "vada pav", "dabeli", "pav bhaji", "poha", "kachori", "tikki", "dhokla", "momos", "roll", "cutlet", "bhel", "sev"]):
        return "Snacks & Street Food"
    if any(k in n for k in ["gulab jamun", "jalebi", "kheer", "halwa", "ladoo", "laddu", "barfi", "burfi", "rasmalai", "ras malai", "rasgulla", "kulfi", "sandesh", "payasam", "modak", "ghevar", "imarti", "kalakand", "shrikhand", "rabri", "mysore pak", "basundi", "double ka meetha", "phirni", "sheera", "peda", "pedha", "chikki", "kaju katli", "mithai"]):
        return "Sweets & Mithai"
    if any(k in n for k in ["chai", "tea", "coffee", "lassi", "chaas", "buttermilk", "milk", "juice", "shake", "sharbat", "nimbu", "jaljeera", "thandai", "badam milk"]):
        return "Beverages"
    if any(k in n for k in ["raita", "chutney", "curd", "dahi", "yogurt", "pickle", "achar", "papad", "poppadom", "salad"]):
        return "Sides & Chutneys"
    return default_cat


HINDI_ALIAS_MAP = {
    "chapati": "रोटी / चपाती (Roti)",
    "roti": "रोटी (Roti)",
    "dal tadka": "दाल तड़का",
    "dal makhani": "दाल मखनी",
    "palak paneer": "पालक पनीर",
    "paneer butter masala": "पनीर बटर मसाला",
    "masala dosa": "मसाला डोसा",
    "idli": "इडली",
    "samosa": "समोसा",
    "poha": "पोहा",
    "biryani": "बिरयानी",
    "chole bhature": "छोले भटूरे",
    "rajma chawal": "राजमा चावल",
    "pav bhaji": "पाव भाजी",
    "aloo paratha": "आलू पराठा",
    "butter chicken": "बटर चिकन",
    "gulab jamun": "गुलाब जामुन",
    "jalebi": "जलेबी",
    "chai": "मसाला चाय",
    "hot tea": "गरम चाय",
    "lassi": "लस्सी",
    "dhokla": "ढोकला",
    "vada pav": "वड़ा पाव",
    "pani puri": "पानी पूरी / गोलगप्पा",
    "aloo gobi": "आलू गोभी",
    "bhindi masala": "भिंडी मसाला",
    "kheer": "खीर",
    "rasmalai": "रसमलाई",
    "upma": "उपमा",
    "sambar": "सांभर",
    "curd": "दही (Dahi)",
}


def normalize_unit(unit: str) -> str:
    u = unit.strip().lower()
    if not u:
        return "serving"
    if "small bowl" in u:
        return "small katori"
    if "soup bowl" in u or u == "bowl":
        return "katori"
    if "tea cup" in u:
        return "cup"
    if "tall glass" in u:
        return "tall glass"
    return u


def main():
    # 1. Fetch Katori Dataset (Home / Restaurant / Dhaba variants)
    katori_raw = fetch_bytes(
        "https://raw.githubusercontent.com/Vshivam01/indian-food-nutrition-dataset/main/katori-indian-food-dataset.csv"
    ).decode("utf-8", errors="replace")
    katori_rows = list(csv.DictReader(io.StringIO(katori_raw)))

    katori_grouped: dict[str, list[dict]] = defaultdict(list)
    for row in katori_rows:
        katori_grouped[row["slug"].strip()].append(row)

    # 2. Fetch Anuvaad INDB 2024
    indb_bytes = fetch_bytes(
        "https://raw.githubusercontent.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-/main/INDB.xlsx"
    )
    indb_table = parse_xlsx(indb_bytes)
    indb_headers = indb_table[0]
    idx = {h: i for i, h in enumerate(indb_headers)}

    # 3. Fetch prabhubng IFCT raw foods
    ifct_raw = json.loads(
        fetch_bytes(
            "https://raw.githubusercontent.com/prabhubng/indian-nutrition-data/main/foods-simple.json"
        ).decode("utf-8", errors="replace")
    )

    # 4. Fetch sangat-food-db portions
    portions_json = json.loads(
        fetch_bytes(
            "https://raw.githubusercontent.com/akashthawaitcc/sangat-food-db/main/schema/portions.json"
        ).decode("utf-8", errors="replace")
    )

    items: list[dict] = []
    seen_slugs: set[str] = set()

    # Build Katori curated dishes FIRST (highest accuracy for common Indian meals with Home/Restaurant/Dhaba variants!)
    for slug, rows in katori_grouped.items():
        home_row = next((r for r in rows if r["preparation"].lower() == "home"), rows[0])
        variants = {}
        for r in rows:
            prep = r["preparation"].strip().lower()
            variants[prep] = {
                "servingLabel": r["serving"].strip(),
                "servingGrams": round(to_float(r["serving_g"]) or to_float(r["serving_ml"]) or 150.0, 1),
                "kcal": round(to_float(r["kcal"]), 1),
                "proteinG": round(to_float(r["protein_g"]), 1),
                "carbsG": round(to_float(r["carbs_g"]), 1),
                "fatG": round(to_float(r["fat_g"]), 1),
                "kcalPer100g": round(to_float(r["kcal_per_100g"]), 1),
                "proteinPer100g": round(to_float(r["protein_g_per_100g"]), 1),
                "carbsPer100g": round(to_float(r["carbs_g_per_100g"]), 1),
                "fatPer100g": round(to_float(r["fat_g_per_100g"]), 1),
            }

        serving_g = round(to_float(home_row["serving_g"]) or to_float(home_row["serving_ml"]) or 150.0, 1)
        serving_text = home_row["serving"].strip()
        unit_name = "katori"
        if "plate" in serving_text.lower():
            unit_name = "plate"
        elif "cup" in serving_text.lower():
            unit_name = "cup"
        elif "glass" in serving_text.lower():
            unit_name = "glass"
        elif "piece" in serving_text.lower() or any(
            w in home_row["dish"].lower()
            for w in ["roti", "naan", "paratha", "dosa", "idli", "samosa", "jamun", "ladoo", "barfi", "katli", "rasmalai", "poppadom", "jalebi"]
        ):
            unit_name = "piece"

        name = home_row["dish"].strip()
        hindi = next((v for k, v in HINDI_ALIAS_MAP.items() if k in name.lower()), "")
        item_id = f"katori-{slug}"
        seen_slugs.add(slug)
        items.append(
            {
                "id": item_id,
                "name": name,
                "hindiName": hindi,
                "category": infer_category(name),
                "diet": infer_diet(name),
                "source": "Katori / USDA-IFCT",
                "servingUnit": unit_name,
                "servingLabel": serving_text,
                "servingGrams": serving_g,
                "per100g": {
                    "kcal": round(to_float(home_row["kcal_per_100g"]), 1),
                    "proteinG": round(to_float(home_row["protein_g_per_100g"]), 1),
                    "carbsG": round(to_float(home_row["carbs_g_per_100g"]), 1),
                    "fatG": round(to_float(home_row["fat_g_per_100g"]), 1),
                    "fiberG": 0.0,
                },
                "perServing": {
                    "kcal": round(to_float(home_row["kcal"]), 1),
                    "proteinG": round(to_float(home_row["protein_g"]), 1),
                    "carbsG": round(to_float(home_row["carbs_g"]), 1),
                    "fatG": round(to_float(home_row["fat_g"]), 1),
                    "fiberG": 0.0,
                },
                "variants": variants,
                "micronutrients": {},
            }
        )

    # Map to merge INDB micronutrients/fiber onto Katori items by fuzzy name match
    katori_by_norm = {re.sub(r"[^a-z0-9]", "", it["name"].lower()): it for it in items}

    # Add all 1,014 Anuvaad INDB recipes
    for row in indb_table[1:]:
        if len(row) < 48:
            continue
        code = row[idx["food_code"]].strip()
        name = row[idx["food_name"]].strip()
        if not name:
            continue

        kcal_100 = to_float(row[idx["energy_kcal"]])
        carb_100 = to_float(row[idx["carb_g"]])
        pro_100 = to_float(row[idx["protein_g"]])
        fat_100 = to_float(row[idx["fat_g"]])
        fiber_100 = to_float(row[idx["fibre_g"]])
        sugar_100 = to_float(row[idx["freesugar_g"]])

        srv_unit = normalize_unit(row[idx["servings_unit"]])
        srv_kcal = to_float(row[idx["unit_serving_energy_kcal"]])
        srv_carb = to_float(row[idx["unit_serving_carb_g"]])
        srv_pro = to_float(row[idx["unit_serving_protein_g"]])
        srv_fat = to_float(row[idx["unit_serving_fat_g"]])
        srv_fiber = to_float(row[idx["unit_serving_fibre_g"]])

        if kcal_100 <= 0 and srv_kcal <= 0:
            continue

        if srv_kcal > 0 and kcal_100 > 0:
            srv_grams = round((srv_kcal / kcal_100) * 100.0, 0)
        elif srv_unit in ("katori", "bowl"):
            srv_grams = 150.0
        elif srv_unit == "small katori":
            srv_grams = 100.0
        elif srv_unit in ("cup", "glass"):
            srv_grams = 200.0
        else:
            srv_grams = 100.0

        srv_grams = max(10.0, min(800.0, srv_grams))

        if srv_kcal <= 0:
            factor = srv_grams / 100.0
            srv_kcal = kcal_100 * factor
            srv_carb = carb_100 * factor
            srv_pro = pro_100 * factor
            srv_fat = fat_100 * factor
            srv_fiber = fiber_100 * factor

        micros = {
            "calciumMg": round(to_float(row[idx["unit_serving_calcium_mg"]]), 1),
            "ironMg": round(to_float(row[idx["unit_serving_iron_mg"]]), 2),
            "sodiumMg": round(to_float(row[idx["unit_serving_sodium_mg"]]), 1),
            "potassiumMg": round(to_float(row[idx["unit_serving_potassium_mg"]]), 1),
            "sugarG": round(to_float(row[idx["unit_serving_freesugar_g"]]), 1),
            "vitCMg": round(to_float(row[idx["unit_serving_vitc_mg"]]), 1),
        }

        norm = re.sub(r"[^a-z0-9]", "", name.lower())
        if norm in katori_by_norm:
            # Enrich Katori entry with INDB fiber & micronutrients
            katori_by_norm[norm]["per100g"]["fiberG"] = round(fiber_100, 1)
            katori_by_norm[norm]["perServing"]["fiberG"] = round(
                fiber_100 * katori_by_norm[norm]["servingGrams"] / 100.0, 1
            )
            katori_by_norm[norm]["micronutrients"] = micros
            katori_by_norm[norm]["indbCode"] = code
            continue

        hindi = next((v for k, v in HINDI_ALIAS_MAP.items() if k in name.lower()), "")
        items.append(
            {
                "id": f"indb-{code.lower()}",
                "indbCode": code,
                "name": name,
                "hindiName": hindi,
                "category": infer_category(name),
                "diet": infer_diet(name),
                "source": "Anuvaad INDB 2024",
                "servingUnit": srv_unit,
                "servingLabel": f"1 {srv_unit} ({int(srv_grams)} g)",
                "servingGrams": srv_grams,
                "per100g": {
                    "kcal": round(kcal_100, 1),
                    "proteinG": round(pro_100, 1),
                    "carbsG": round(carb_100, 1),
                    "fatG": round(fat_100, 1),
                    "fiberG": round(fiber_100, 1),
                    "sugarG": round(sugar_100, 1),
                },
                "perServing": {
                    "kcal": round(srv_kcal, 1),
                    "proteinG": round(srv_pro, 1),
                    "carbsG": round(srv_carb, 1),
                    "fatG": round(srv_fat, 1),
                    "fiberG": round(srv_fiber, 1),
                },
                "micronutrients": micros,
            }
        )

    # Add 620 IFCT 2017 raw ingredients/staples from prabhubng/indian-nutrition-data
    for i, f in enumerate(ifct_raw):
        name = f.get("name", "").strip()
        if not name:
            continue
        kcal = to_float(f.get("cal"))
        pro = to_float(f.get("pro"))
        fat = to_float(f.get("fat"))
        carb = to_float(f.get("carb"))
        if kcal <= 0:
            continue
        hindi = (f.get("hindi") or "").strip()
        items.append(
            {
                "id": f"ifct-{i+1:03d}-{slugify(name)[:28]}",
                "name": name,
                "hindiName": hindi,
                "category": "Ingredients & Raw (IFCT)",
                "diet": infer_diet(name),
                "source": "IFCT 2017 (ICMR-NIN)",
                "servingUnit": "100g",
                "servingLabel": "100 g",
                "servingGrams": 100.0,
                "per100g": {
                    "kcal": round(kcal, 1),
                    "proteinG": round(pro, 1),
                    "carbsG": round(carb, 1),
                    "fatG": round(fat, 1),
                    "fiberG": 0.0,
                },
                "perServing": {
                    "kcal": round(kcal, 1),
                    "proteinG": round(pro, 1),
                    "carbsG": round(carb, 1),
                    "fatG": round(fat, 1),
                    "fiberG": 0.0,
                },
                "micronutrients": {},
            }
        )

    # Curated IFCT-aligned Indian street & festive dishes missing from INDB/Katori
    curated_extras = [
        {
            "id": "curated-vada-pav",
            "name": "Vada Pav",
            "hindiName": "वड़ा पाव",
            "category": "Snacks & Street Food",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (125 g)",
            "servingGrams": 125.0,
            "per100g": {"kcal": 236.0, "proteinG": 5.4, "carbsG": 34.8, "fatG": 8.4, "fiberG": 2.9},
            "perServing": {"kcal": 295.0, "proteinG": 6.8, "carbsG": 43.5, "fatG": 10.5, "fiberG": 3.6},
            "micronutrients": {},
        },
        {
            "id": "curated-dabeli",
            "name": "Kutch Dabeli",
            "hindiName": "दाबेली",
            "category": "Snacks & Street Food",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (130 g)",
            "servingGrams": 130.0,
            "per100g": {"kcal": 223.0, "proteinG": 4.9, "carbsG": 34.0, "fatG": 7.6, "fiberG": 2.8},
            "perServing": {"kcal": 290.0, "proteinG": 6.4, "carbsG": 44.2, "fatG": 9.9, "fiberG": 3.6},
            "micronutrients": {},
        },
        {
            "id": "curated-momos",
            "name": "Steamed Veg Momos",
            "hindiName": "वेज मोमोज",
            "category": "Snacks & Street Food",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "plate",
            "servingLabel": "1 plate (6 pieces, 180 g)",
            "servingGrams": 180.0,
            "per100g": {"kcal": 152.0, "proteinG": 4.8, "carbsG": 26.2, "fatG": 3.1, "fiberG": 2.2},
            "perServing": {"kcal": 274.0, "proteinG": 8.6, "carbsG": 47.2, "fatG": 5.6, "fiberG": 4.0},
            "micronutrients": {},
        },
        {
            "id": "curated-kathi-roll",
            "name": "Paneer Kathi Roll",
            "hindiName": "पनीर काठी रोल",
            "category": "Snacks & Street Food",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 roll (200 g)",
            "servingGrams": 200.0,
            "per100g": {"kcal": 218.0, "proteinG": 7.8, "carbsG": 24.5, "fatG": 9.8, "fiberG": 2.1},
            "perServing": {"kcal": 436.0, "proteinG": 15.6, "carbsG": 49.0, "fatG": 19.6, "fiberG": 4.2},
            "micronutrients": {},
        },
        {
            "id": "curated-modak",
            "name": "Ukadiche Modak (Steamed Modak)",
            "hindiName": "मोदक",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (45 g)",
            "servingGrams": 45.0,
            "per100g": {"kcal": 244.0, "proteinG": 3.2, "carbsG": 42.0, "fatG": 7.2, "fiberG": 2.5},
            "perServing": {"kcal": 110.0, "proteinG": 1.4, "carbsG": 18.9, "fatG": 3.2, "fiberG": 1.1},
            "micronutrients": {},
        },
        {
            "id": "curated-ghevar",
            "name": "Malai Ghevar",
            "hindiName": "घेवर",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (100 g)",
            "servingGrams": 100.0,
            "per100g": {"kcal": 412.0, "proteinG": 5.8, "carbsG": 52.0, "fatG": 20.1, "fiberG": 0.8},
            "perServing": {"kcal": 412.0, "proteinG": 5.8, "carbsG": 52.0, "fatG": 20.1, "fiberG": 0.8},
            "micronutrients": {},
        },
        {
            "id": "curated-aloo-tikki",
            "name": "Aloo Tikki",
            "hindiName": "आलू टिक्की",
            "category": "Snacks & Street Food",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "2 pieces (120 g)",
            "servingGrams": 120.0,
            "per100g": {"kcal": 198.0, "proteinG": 3.4, "carbsG": 27.5, "fatG": 8.4, "fiberG": 2.6},
            "perServing": {"kcal": 238.0, "proteinG": 4.1, "carbsG": 33.0, "fatG": 10.1, "fiberG": 3.1},
            "micronutrients": {},
        },
        {
            "id": "curated-litti-chokha",
            "name": "Litti Chokha",
            "hindiName": "लिट्टी चोखा",
            "category": "Breads & Rotis",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "plate",
            "servingLabel": "2 litti + chokha (220 g)",
            "servingGrams": 220.0,
            "per100g": {"kcal": 215.0, "proteinG": 6.4, "carbsG": 31.0, "fatG": 7.2, "fiberG": 4.5},
            "perServing": {"kcal": 473.0, "proteinG": 14.1, "carbsG": 68.2, "fatG": 15.8, "fiberG": 9.9},
            "micronutrients": {},
        },
        {
            "id": "curated-daal-baati-churma",
            "name": "Dal Baati Churma",
            "hindiName": "दाल बाटी चूरमा",
            "category": "Curries & Sabzi",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "plate",
            "servingLabel": "1 plate (320 g)",
            "servingGrams": 320.0,
            "per100g": {"kcal": 258.0, "proteinG": 6.8, "carbsG": 34.5, "fatG": 10.2, "fiberG": 3.9},
            "perServing": {"kcal": 826.0, "proteinG": 21.8, "carbsG": 110.4, "fatG": 32.6, "fiberG": 12.5},
            "micronutrients": {},
        },
        {
            "id": "curated-misi-roti",
            "name": "Missi Roti (Besan Whole Wheat)",
            "hindiName": "मिस्सी रोटी",
            "category": "Breads & Rotis",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (45 g)",
            "servingGrams": 45.0,
            "per100g": {"kcal": 252.0, "proteinG": 9.6, "carbsG": 43.0, "fatG": 4.6, "fiberG": 6.2},
            "perServing": {"kcal": 113.0, "proteinG": 4.3, "carbsG": 19.4, "fatG": 2.1, "fiberG": 2.8},
            "micronutrients": {},
        },
        {
            "id": "curated-kuzhi-paniyaram",
            "name": "Kuzhi Paniyaram",
            "hindiName": "पनियारम / अप्पे",
            "category": "South Indian",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "plate",
            "servingLabel": "4 pieces (140 g)",
            "servingGrams": 140.0,
            "per100g": {"kcal": 168.0, "proteinG": 4.5, "carbsG": 28.0, "fatG": 4.2, "fiberG": 2.1},
            "perServing": {"kcal": 235.0, "proteinG": 6.3, "carbsG": 39.2, "fatG": 5.9, "fiberG": 2.9},
            "micronutrients": {},
        },
        {
            "id": "curated-misti-doi",
            "name": "Mishti Doi (Sweetened Yogurt)",
            "hindiName": "मिष्टी दोई",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "katori",
            "servingLabel": "1 cup (120 g)",
            "servingGrams": 120.0,
            "per100g": {"kcal": 148.0, "proteinG": 4.1, "carbsG": 21.5, "fatG": 5.0, "fiberG": 0.0},
            "perServing": {"kcal": 178.0, "proteinG": 4.9, "carbsG": 25.8, "fatG": 6.0, "fiberG": 0.0},
            "micronutrients": {},
        },
        {
            "id": "curated-sandesh",
            "name": "Bengali Sandesh",
            "hindiName": "संदेश",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (40 g)",
            "servingGrams": 40.0,
            "per100g": {"kcal": 275.0, "proteinG": 9.8, "carbsG": 34.0, "fatG": 11.2, "fiberG": 0.0},
            "perServing": {"kcal": 110.0, "proteinG": 3.9, "carbsG": 13.6, "fatG": 4.5, "fiberG": 0.0},
            "micronutrients": {},
        },
        {
            "id": "curated-kalakand",
            "name": "Kalakand (Milk Cake)",
            "hindiName": "कलाकंद",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (45 g)",
            "servingGrams": 45.0,
            "per100g": {"kcal": 346.0, "proteinG": 9.2, "carbsG": 42.5, "fatG": 15.5, "fiberG": 0.0},
            "perServing": {"kcal": 156.0, "proteinG": 4.1, "carbsG": 19.1, "fatG": 7.0, "fiberG": 0.0},
            "micronutrients": {},
        },
        {
            "id": "curated-basundi",
            "name": "Basundi",
            "hindiName": "बासुंदी",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "katori",
            "servingLabel": "1 small katori (100 g)",
            "servingGrams": 100.0,
            "per100g": {"kcal": 184.0, "proteinG": 5.6, "carbsG": 22.0, "fatG": 8.2, "fiberG": 0.2},
            "perServing": {"kcal": 184.0, "proteinG": 5.6, "carbsG": 22.0, "fatG": 8.2, "fiberG": 0.2},
            "micronutrients": {},
        },
        {
            "id": "curated-sohan-papdi",
            "name": "Soan Papdi",
            "hindiName": "सोन पापड़ी",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (30 g)",
            "servingGrams": 30.0,
            "per100g": {"kcal": 488.0, "proteinG": 5.5, "carbsG": 64.0, "fatG": 23.2, "fiberG": 1.2},
            "perServing": {"kcal": 146.0, "proteinG": 1.7, "carbsG": 19.2, "fatG": 7.0, "fiberG": 0.4},
            "micronutrients": {},
        },
        {
            "id": "curated-cham-cham",
            "name": "Cham Cham (Chum Chum)",
            "hindiName": "चमचम",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (50 g)",
            "servingGrams": 50.0,
            "per100g": {"kcal": 248.0, "proteinG": 5.2, "carbsG": 44.0, "fatG": 5.8, "fiberG": 0.0},
            "perServing": {"kcal": 124.0, "proteinG": 2.6, "carbsG": 22.0, "fatG": 2.9, "fiberG": 0.0},
            "micronutrients": {},
        },
        {
            "id": "curated-sheera",
            "name": "Suji Halwa / Sheera",
            "hindiName": "सूजी का हलवा / शीरा",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "katori",
            "servingLabel": "1 small katori (100 g)",
            "servingGrams": 100.0,
            "per100g": {"kcal": 292.0, "proteinG": 3.8, "carbsG": 41.0, "fatG": 12.6, "fiberG": 1.1},
            "perServing": {"kcal": 292.0, "proteinG": 3.8, "carbsG": 41.0, "fatG": 12.6, "fiberG": 1.1},
            "micronutrients": {},
        },
        {
            "id": "curated-sheer-korma",
            "name": "Sheer Khurma (Vermicelli Milk)",
            "hindiName": "शीर खुरमा",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "katori",
            "servingLabel": "1 katori (150 g)",
            "servingGrams": 150.0,
            "per100g": {"kcal": 168.0, "proteinG": 4.2, "carbsG": 23.0, "fatG": 6.6, "fiberG": 0.8},
            "perServing": {"kcal": 252.0, "proteinG": 6.3, "carbsG": 34.5, "fatG": 9.9, "fiberG": 1.2},
            "micronutrients": {},
        },
        {
            "id": "curated-double-ka-meetha",
            "name": "Double Ka Meetha (Shahi Tukda)",
            "hindiName": "डबल का मीठा",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 serving (110 g)",
            "servingGrams": 110.0,
            "per100g": {"kcal": 318.0, "proteinG": 5.4, "carbsG": 44.0, "fatG": 13.5, "fiberG": 1.0},
            "perServing": {"kcal": 350.0, "proteinG": 5.9, "carbsG": 48.4, "fatG": 14.9, "fiberG": 1.1},
            "micronutrients": {},
        },
        {
            "id": "curated-imarti",
            "name": "Imarti / Jangiri",
            "hindiName": "इमरती",
            "category": "Sweets & Mithai",
            "diet": "veg",
            "source": "Curated IFCT-Recipe",
            "servingUnit": "piece",
            "servingLabel": "1 piece (45 g)",
            "servingGrams": 45.0,
            "per100g": {"kcal": 365.0, "proteinG": 3.8, "carbsG": 56.0, "fatG": 14.2, "fiberG": 1.0},
            "perServing": {"kcal": 164.0, "proteinG": 1.7, "carbsG": 25.2, "fatG": 6.4, "fiberG": 0.5},
            "micronutrients": {},
        },
    ]
    items.extend(curated_extras)

    # 5. Merge thebarbellcrew/indian-food-nutrition-5k (5,020 Indian dishes + multi-servings + aliases)
    n5k_raw = json.loads(
        fetch_bytes(
            "https://huggingface.co/datasets/thebarbellcrew/indian-food-nutrition-5k/resolve/main/indian_foods_5000.json"
        ).decode("utf-8", errors="replace")
    )
    existing_norm = {re.sub(r"[^a-z0-9]", "", it["name"].lower()): it for it in items}
    n5k_added = 0
    for row in n5k_raw:
        name = (row.get("name") or "").strip()
        if not name:
            continue
        kcal_100 = to_float(row.get("calories"))
        if kcal_100 <= 0:
            continue
        pro_100 = to_float(row.get("protein"))
        carb_100 = to_float(row.get("carbs"))
        fat_100 = to_float(row.get("fat"))
        fiber_100 = to_float(row.get("fiber"))
        servings = row.get("servings") or []
        hindi = (row.get("hindiName") or "").strip()
        aliases = [a.strip() for a in (row.get("aliases") or []) if isinstance(a, str) and a.strip()]

        norm = re.sub(r"[^a-z0-9]", "", name.lower())
        if norm in existing_norm:
            target_it = existing_norm[norm]
            if not target_it.get("hindiName") and hindi:
                target_it["hindiName"] = hindi
            if aliases:
                target_it["aliases"] = aliases
            if servings:
                target_it["multiServings"] = servings[:6]
            continue

        default_srv = servings[0] if servings else {"label": "1 serving (100 g)", "amount": 100}
        srv_g = max(10.0, to_float(default_srv.get("amount"), 100.0))
        srv_lbl = (default_srv.get("label") or f"1 serving ({int(srv_g)} g)").strip()
        unit = "katori" if ("katori" in srv_lbl.lower() or "bowl" in srv_lbl.lower()) else (
            "cup" if "cup" in srv_lbl.lower() else (
                "plate" if "plate" in srv_lbl.lower() else (
                    "piece" if any(w in srv_lbl.lower() for w in ["piece", "pc", "roti", "dosa", "idli", "paratha", "samosa"]) else "serving"
                )
            )
        )
        factor = srv_g / 100.0
        diet_raw = (row.get("diet") or "").lower()
        diet_val = "non_veg" if "non" in diet_raw else ("egg" if "egg" in diet_raw else infer_diet(name))

        new_item = {
            "id": f"n5k-{slugify(row.get('id') or name)[:40]}",
            "name": name,
            "hindiName": hindi,
            "aliases": aliases,
            "category": infer_category(name),
            "diet": diet_val,
            "source": "Indian Food Nutrition 5K",
            "servingUnit": unit,
            "servingLabel": srv_lbl,
            "servingGrams": round(srv_g, 1),
            "multiServings": servings[:6],
            "per100g": {
                "kcal": round(kcal_100, 1),
                "proteinG": round(pro_100, 1),
                "carbsG": round(carb_100, 1),
                "fatG": round(fat_100, 1),
                "fiberG": round(fiber_100, 1),
            },
            "perServing": {
                "kcal": round(kcal_100 * factor, 1),
                "proteinG": round(pro_100 * factor, 1),
                "carbsG": round(carb_100 * factor, 1),
                "fatG": round(fat_100 * factor, 1),
                "fiberG": round(fiber_100 * factor, 1),
            },
            "micronutrients": {},
        }
        items.append(new_item)
        existing_norm[norm] = new_item
        n5k_added += 1

    # 6. Fetch Cleaned Indian Food Recipes Dataset (6,000+ Archana's Kitchen / Kaggle sooryaprakash12)
    recipes_csv_bytes = fetch_bytes(
        "https://raw.githubusercontent.com/kanishk307/IndianFoodDatasetGeneration/main/Dataset/IndianFoodDatasetCSV.csv"
    )
    recipes_text = recipes_csv_bytes.decode("utf-8-sig", errors="replace")
    recipes = []
    for idx_r, r in enumerate(csv.DictReader(io.StringIO(recipes_text))):
        rname = (r.get("TranslatedRecipeName") or r.get("RecipeName") or "").strip()
        if not rname:
            continue
        clean_name = re.sub(r"\s*Recipe\s*$", "", rname, flags=re.IGNORECASE).strip()
        ing_raw = (r.get("TranslatedIngredients") or r.get("Ingredients") or "").strip()
        ing_list = [
            re.sub(r"\s+", " ", part).strip()
            for part in ing_raw.split(",")
            if part.strip()
        ][:20]
        instr = re.sub(r"\s+", " ", (r.get("TranslatedInstructions") or r.get("Instructions") or "")).strip()
        recipes.append(
            {
                "id": f"rcp-{idx_r+1}",
                "name": clean_name,
                "cuisine": (r.get("Cuisine") or "Indian").strip(),
                "course": (r.get("Course") or "Main Course").strip(),
                "diet": (r.get("Diet") or "Vegetarian").strip(),
                "prepMins": int(to_float(r.get("PrepTimeInMins"), 15)),
                "cookMins": int(to_float(r.get("CookTimeInMins"), 25)),
                "servings": int(to_float(r.get("Servings"), 4)),
                "ingredients": ing_list,
                "instructions": instr[:900],
            }
        )

    recipes_path = OUT_DIR / "indian_recipes_db.json"
    with open(recipes_path, "w", encoding="utf-8") as rfp:
        json.dump(
            {
                "meta": {
                    "totalRecipes": len(recipes),
                    "source": "Cleaned Indian Food Recipes (Archana's Kitchen / Kaggle sooryaprakash12)",
                    "repo": "kanishk307/IndianFoodDatasetGeneration",
                },
                "recipes": recipes,
            },
            rfp,
            ensure_ascii=False,
        )
    print(f"Compiled {len(recipes)} recipes -> {recipes_path} ({recipes_path.stat().st_size / 1024:.1f} KB)")

    # Save compiled nutrition database
    db_path = OUT_DIR / "indian_nutrition_db.json"
    with open(db_path, "w", encoding="utf-8") as fp:
        json.dump(
            {
                "meta": {
                    "totalItems": len(items),
                    "totalRecipes": len(recipes),
                    "sources": [
                        {
                            "name": "Anuvaad Indian Nutrient Databank (INDB 2024)",
                            "repo": "lindsayjaacks/Indian-Nutrient-Databank-INDB-",
                            "count": sum(1 for x in items if x["source"] == "Anuvaad INDB 2024"),
                        },
                        {
                            "name": "Indian Food Nutrition 5K",
                            "repo": "thebarbellcrew/indian-food-nutrition-5k",
                            "license": "MIT",
                            "count": n5k_added,
                        },
                        {
                            "name": "Katori Indian Food Nutrition Dataset",
                            "repo": "Vshivam01/indian-food-nutrition-dataset",
                            "license": "CC BY 4.0",
                            "count": sum(1 for x in items if x["source"] == "Katori / USDA-IFCT"),
                        },
                        {
                            "name": "IFCT 2017 Raw Ingredients & Hindi Names",
                            "repo": "prabhubng/indian-nutrition-data",
                            "license": "CC0-1.0",
                            "count": sum(1 for x in items if x["source"] == "IFCT 2017 (ICMR-NIN)"),
                        },
                        {
                            "name": "Cleaned Indian Food Recipes Dataset",
                            "repo": "kanishk307/IndianFoodDatasetGeneration",
                            "count": len(recipes),
                        },
                        {
                            "name": "Sangat Kitchen Portion Standards",
                            "repo": "akashthawaitcc/sangat-food-db",
                            "license": "CC BY-SA 4.0",
                        },
                    ],
                },
                "portions": portions_json,
                "items": items,
            },
            fp,
            ensure_ascii=False,
        )

    print(f"Compiled {len(items)} items -> {db_path} ({db_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()

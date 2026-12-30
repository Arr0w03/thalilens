"""
Canonical Indian food taxonomy mapping across Hugging Face datasets and
specialist vision models.
"""

CANONICAL_SYNONYMS = {
    "cholebhature": "chole_bhature",
    "kathiroll": "kathi_roll",
    "kaathi_rolls": "kathi_roll",
    "panipuri": "pani_puri",
    "paani_puri": "pani_puri",
    "pavbhaji": "pav_bhaji",
    "vadapav": "vada_pav",
    "pakode": "pakora",
    "chapati": "chapati_roti",
    "masala_dosa": "dosa",
    "dosai": "dosa",
    "butter_naan": "naan",
    "paneer": "paneer_curry",
    "paneer_butter_masala": "paneer_curry",
    "kadai_paneer": "paneer_curry",
    "dal_makhani": "dal_makhani",
    "dal_tadka": "dal",
    "spinach_paneer": "palak_paneer",
    "mutton_biryani": "biryani",
    "plain_omelette": "omelette",
    "rice_puttu": "puttu",
    "banana_chips": "banana_chips",
    "masala_vada": "vada",
}

# Coarse parent mapping used when evaluating datasets with broad super-classes
# like bharat-raghunathan/indian-foods-dataset (dal, paneer, naan, dosa, etc.)
COARSE_PARENT = {
    "dal_makhani": "dal",
    "dal_tadka": "dal",
    "palak_paneer": "paneer_curry",
    "shahi_paneer": "paneer_curry",
    "kadai_paneer": "paneer_curry",
    "paneer_butter_masala": "paneer_curry",
    "butter_naan": "naan",
    "masala_dosa": "dosa",
}


def normalize_label(label: str) -> str:
    s = label.strip().lower().replace(" ", "_").replace("-", "_")
    return CANONICAL_SYNONYMS.get(s, s)


def to_coarse(label: str) -> str:
    n = normalize_label(label)
    return COARSE_PARENT.get(n, n)

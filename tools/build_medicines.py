"""Build medicines.json from BDDrugBank (https://zenodo.org/records/20749707).

    python3 tools/build_medicines.py path/to/medex_merged.csv medicines.json

Keeps names, forms, generics, manufacturers and strengths only. No label text, prices or images.
Each output row: [brand, app type, form label, generic, manufacturer, [strengths]]
"""
import collections, csv, json, re, sys

csv.field_size_limit(10**9)
SKIP = re.compile(r"BP Monitor|Glucometer|Test strip|Suture|Condom|Insulin Device|Pen Needle|Lancet|Hand Rub|Soap|Medicated Bar|"
                  r"Dialysis|Irrigation|Surgical|Viscoelastic|Intracameral|Intravitreal|Intraocular|Intratracheal|Intraspinal|"
                  r"IV Infusion|^IV Injection|Emulsion for infusion")   # devices, and drips given only in hospital
RULES = [  # (pattern, app type, label shown)
    (r"Inhalation Capsule", "inhaler", "Inhalation capsule"), (r"Nasal Inhaler|Metered-Dose|MDPI", "inhaler", "Inhaler"),
    (r"Nebuliser|Solution for Inhalation", "other", "Nebuliser solution"),
    (r"Vaginal|Pessary", "other", "Vaginal"), (r"Rectal|Suppository", "other", "Suppository"),
    (r"Pediatric Drops", "drops", "Pediatric drops"), (r"Nasal Drop", "drops", "Nasal drops"), (r"Ear Drop", "drops", "Ear drops"),
    (r"Ophthalmic (Ointment|Gel)", "cream", "Eye ointment"), (r"Ophthalmic|Eye Drop|Ocular", "drops", "Eye drops"),
    (r"Nasal Ointment", "cream", "Ointment"), (r"Nasal Spray", "other", "Nasal spray"),
    (r"Tablet|MUPS", "tablet", "Tablet"), (r"Injection|Injectable", "injection", "Injection"), (r"Capsule", "capsule", "Capsule"),
    (r"Suspension(?!.*Topical)|Powder for S", "syrup", "Suspension"), (r"^Syrup", "syrup", "Syrup"),
    (r"^Oral Solution|^Liquid$|^Emulsion$", "syrup", "Oral solution"),
    (r"Ointment", "cream", "Ointment"), (r"Oral Gel|Oral Paste", "cream", "Oral gel"), (r"Gel", "cream", "Gel"),
    (r"Lotion", "cream", "Lotion"), (r"Cream|Serum", "cream", "Cream"),
    (r"Mouthwash", "other", "Mouthwash"), (r"Shampoo", "other", "Shampoo"), (r"Spray", "other", "Spray"),
    (r"Powder|Granules", "other", "Powder"), (r"Patch", "other", "Patch"), (r".", "other", "Other"),
]
# Strengths that are plainly wrong in the source (mg written for mcg and similar). Left out so nobody picks them.
WRONG = {("Thyrox", "12.5 mg"), ("Laxana", "8 mg"), ("Laxana", "24 mg"), ("Vomigotrip", "150 mg"), ("Vomigotrip", "300 mg"),
         ("Glysup", "1 mg"), ("Glysup", "2 mg")}

def clean(s):
    return re.sub(r"\s+", " ", (s or "").replace("\xa0", " ")).strip()

def form(f):
    if f.startswith("Topical Suspension"):
        return "cream", "Lotion"
    return next((t, l) for p, t, l in RULES if re.search(p, f))

def size(s):
    m = re.match(r"([\d.,]+)\s*(mcg|mg|gm|g|IU)?", s)
    return (float(m[1].replace(",", "").strip(".") or 0) * {"mcg": .001, "gm": 1000, "g": 1000}.get(m[2], 1)) if m else 0

groups = collections.OrderedDict()
for r in csv.DictReader(open(sys.argv[1], encoding="utf-8")):
    f = clean(r["dosage_form"])
    if SKIP.search(f):
        continue
    name, s = clean(r["name"]), clean(r["strength"])
    t, label = form(f)
    g = groups.setdefault((name, t, label, clean(r["generic_name"]), re.sub(r"^\(Mfg\. by:(.*)\)$", r"\1", clean(r["manufacturer"]))), set())
    if s and re.search(r"\d", s) and len(s) <= 40 and (name, s) not in WRONG:
        g.add(s)
rows = [[*k, sorted(v, key=size)] for k, v in sorted(groups.items(), key=lambda i: (i[0][0].lower(), i[0][1:]))]
with open(sys.argv[2], "w", encoding="utf-8") as out:
    out.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n")
print(len(rows), "entries,", len({r[0] for r in rows}), "brands", collections.Counter(r[2] for r in rows))

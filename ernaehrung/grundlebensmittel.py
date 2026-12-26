"""Baut grundlebensmittel.json aus dem Bundeslebensmittelschlüssel 4.0 (Max Rubner-Institut, CC BY 4.0).

Datei von https://blsdb.de/download laden, dann: python -X utf8 ernaehrung/grundlebensmittel.py BLS_4_0_2025_DE.zip
Je Lebensmittel eine Zeile: Code, Name, kcal, Fett, gesättigte Fettsäuren, Kohlenhydrate, Zucker, Ballaststoffe, Eiweiß, Salz, je 100 g.
"""
import io, json, pathlib, re, sys, zipfile
import xml.etree.ElementTree as xml

COLUMNS = ["ENERCC", "FAT", "FASAT", "CHO", "SUGAR", "FIBT", "PROT625", "NACL"]
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"

outer = zipfile.ZipFile(sys.argv[1])
book = zipfile.ZipFile(io.BytesIO(outer.read(next(name for name in outer.namelist() if name.endswith("Daten_2025_DE.xlsx")))))
strings = ["".join(part.text or "" for part in item.iter(NS + "t")) for item in xml.parse(book.open("xl/sharedStrings.xml")).getroot()]


def cells(row):
    for cell in row:
        value = cell.find(NS + "v")
        text = "" if value is None else value.text or ""
        yield re.sub(r"\d", "", cell.get("r")), strings[int(text)] if cell.get("t") == "s" else text


def number(text, digits):
    try:
        value = round(float(text), digits)
    except ValueError:
        return None  # Fehlt oder liegt unter der Messgrenze: unbekannt, nie 0.
    return int(value) if value == int(value) else value


foods, header = [], None
for _, row in xml.iterparse(book.open("xl/worksheets/sheet1.xml")):
    if row.tag != NS + "row":
        continue
    data = dict(cells(row))
    row.clear()
    if header is None:
        header = {key: next(column for column, title in data.items() if title.startswith(key + " ")) for key in COLUMNS}
        continue
    name = " ".join(data.get("B", "").split())
    if not name:
        continue
    kcal, *grams = [number(data.get(header[key], ""), 0 if key == "ENERCC" else 2) for key in COLUMNS]
    if kcal is not None and not 0 <= kcal <= 900:
        kcal = None
    grams = [value if value is not None and 0 <= value <= 100 else None for value in grams]
    # Ein Teil größer als das Ganze: Welcher Wert falsch ist, lässt sich nicht sagen. Wie in naehrwerte.ts.
    for whole, part in ((0, 1), (2, 3)):
        if None not in (grams[whole], grams[part]) and grams[part] > grams[whole]:
            grams[whole] = grams[part] = None
    foods.append([data["A"], name, kcal, *grams])

target = pathlib.Path(__file__).with_name("grundlebensmittel.json")
target.write_text("[\n" + ",\n".join(json.dumps(food, ensure_ascii=False, separators=(",", ":")) for food in foods) + "\n]\n", encoding="utf-8", newline="\n")
print(len(foods), "Lebensmittel,", target.stat().st_size // 1024, "KB,", sum(None in food for food in foods), "mit Lücken,", sum(food[2] is None for food in foods), "ohne kcal,", max(len(food[1]) for food in foods), "Zeichen längster Name,", len({food[0] for food in foods}), "Codes")

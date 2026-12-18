"""Build the reviewed browser snapshot. Run with Python 3, GDAL and requests."""
import argparse
import csv
import json
import math
from collections import defaultdict
from pathlib import Path
from osgeo import ogr
import requests

HERE = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument("cache", type=Path)
parser.add_argument("--refresh", action="store_true")
args = parser.parse_args()
args.cache.mkdir(exist_ok=True, parents=True)

series = {
    "net": "IT.NET.USER.ZS", "read": "SE.ADT.LITR.ZS", "cell": "IT.CEL.SETS.P2",
    "pc": "IT.PC.HOUS.ZS", "speed": "IT.NET.BNDW", "piaac": "LO.PIAAC.LIT"
}
urls = {v: f"https://api.worldbank.org/v2/country/all/indicator/{v}?date=2001:2026&format=json&per_page=30000" for v in series.values()}
urls.update({
    "country": "https://api.worldbank.org/v2/country?format=json&per_page=500",
    "findex.csv": "https://thedocs.worldbank.org/en/doc/be6615202d1f08a25855c8ac2d615122-0050012025/related/GlobalFindexDatabase2025.csv",
    "map": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
    "values": "https://raw.githubusercontent.com/glottolog/glottolog-cldf/master/cldf/values.csv",
    "codes": "https://raw.githubusercontent.com/glottolog/glottolog-cldf/master/cldf/codes.csv",
    "languages": "https://raw.githubusercontent.com/glottolog/glottolog-cldf/master/cldf/languages.csv",
    "metadata": "https://raw.githubusercontent.com/glottolog/glottolog-cldf/master/cldf/cldf-metadata.json"
})
for key, url in urls.items():
    path = args.cache / key
    if args.refresh or not path.exists():
        response = requests.get(url, timeout=120)
        response.raise_for_status()
        path.write_bytes(response.content)

def load(key):
    return json.loads((args.cache / key).read_bytes())

def bank(key):
    meta, rows = load(key)
    assert meta["pages"] == 1 and meta["total"] == len(rows)
    return rows

countries = {r["id"]: r["name"] for r in bank("country") if r["region"]["id"] != "NA"}
countries["TWN"] = "Taiwan"
country_ids = {r["iso2Code"]: r["id"] for r in bank("country") if r["id"] in countries}
country_ids.update(TW="TWN", GG="CHI", JE="CHI")
assert country_ids["GQ"] == "GNQ" and country_ids["PG"] == "PNG"
assert country_ids["CD"] == "COD" and country_ids["CG"] == "COG"

values = {code: defaultdict(dict) for code in countries}
def put(code, key, date, value):
    if code not in values or value in (None, "", "NA"):
        return
    value = float(value)
    date = int(date)
    assert math.isfinite(value) and value >= 0 and date not in values[code][key]
    if key not in {"cell", "speed", "piaac"}:
        assert value <= 100
    values[code][key][date] = round(value, 6)

for key, indicator in series.items():
    for r in bank(indicator):
        assert r["indicator"]["id"] == indicator
        # The legacy Africa series uses the three-letter ID in country.id.
        put(r["countryiso3code"] or r["country"]["id"], key, r["date"], r["value"])

old = {"Access to a mobile": "access", "Access to internet": "web17",
       "Individuals using": "net", "Literacy rate": "read", "Homes with": "pc"}
for r in csv.DictReader((HERE / "archived.csv").open()):
    key = next(k for label, k in old.items() if r["vars"].startswith(label))
    if key in ("web17", "access") or not values.get(r["iso3c"], {}).get(key):
        put(r["iso3c"], key, r["year"], r["value"])

for r in csv.DictReader((args.cache / "findex.csv").open(encoding="latin1")):
    if r["group"] == r["group2"] == "all" and r["year"] == "2024":
        for key, col in [("mobile", "con1"), ("smart", "con9a"), ("adult", "internet")]:
            if r[col] != "NA":
                put(r["codewb"], key, r["year"], 100 * float(r[col]))

# Each language may be recorded in multiple countries. Never infer a country
# from a centroid. Keep only language-level records and deduplicate per area.
assert "Glottolog 5.4" in load("metadata")["dc:bibliographicCitation"]
languages = defaultdict(dict)
for row in csv.DictReader((args.cache / "languages").open()):
    if row["Level"] == "language":
        for iso in row["Countries"].split(";"):
            if iso in country_ids:
                languages[country_ids[iso]][row["Glottocode"]] = row["Name"]

# Join the global Agglomerated Endangerment Status by Glottocode. A missing
# assessment stays unknown. Country and documentation year cannot supply it.
ids = set().union(*languages.values())
labels = {r["ID"]: r["Name"] for r in csv.DictReader((args.cache / "codes").open())
          if r["Parameter_ID"] == "aes"}
assert labels["aes-extinct"] == "extinct" and labels["aes-nearly_extinct"] == "nearly extinct"
csv.field_size_limit(5000000)  # The CLDF table also contains long classification trees.
aes = {}
for row in csv.DictReader((args.cache / "values").open()):
    code = row["Language_ID"]
    if row["Parameter_ID"] == "aes" and code in ids:
        assert code not in aes
        aes[code] = labels[row["Code_ID"]]
assert aes["midd1321"] == "extinct" and aes["taga1270"] == "not endangered"

# Compact equirectangular coordinates. Preserve topology when simplifying
# small islands and boundaries. Fit to the inhabited latitudes on screen.
def point(x, y):
    return [round((180+x)*3, 1), round((85-y)*3, 1)]

def polygon_path(coords):
    path = ""
    for ring in coords:
        pts = []
        for lon, lat in ring:
            pt = point(lon, lat)
            if not pts or pts[-1] != pt:
                pts.append(pt)
        if len(pts) > 3:
            path += "M" + " ".join(f"{x:g},{y:g}" for x,y in pts[:-1]) + "Z"
    return path

areas = defaultdict(str)
crosswalk = {"SDS":"SSD","KOS":"XKX","PSX":"PSE","GGY":"CHI","JEY":"CHI"}
for f in load("map")["features"]:
    code = f["properties"]["ADM0_A3"]
    code = crosswalk.get(code, code)
    if code == "ATA":
        continue
    if code not in countries:
        code = "other"
    base = ogr.CreateGeometryFromJson(json.dumps(f["geometry"]))
    g = base.SimplifyPreserveTopology(0.13)
    geo = json.loads(g.ExportToJson())
    polys = geo["coordinates"] if geo["type"] == "MultiPolygon" else [geo["coordinates"]]
    areas[code] += "".join(polygon_path(poly) for poly in polys)
    del g, base

# Mark tiny areas with a point so they can still be located on the world map.
points = {r["id"]: point(float(r["longitude"]),float(r["latitude"])) for r in bank("country")
          if r["id"] in countries and r["longitude"] and r["latitude"]}
for code, coords in {"GIB":(-5.35,36.14),"CHI":(-2.4,49.4),"CUW":(-68.95,12.12),
                     "MAF":(-63.06,18.08),"SXM":(-63.06,18.03),"PSE":(35.2,31.9),
                     "TWN":(121,24)}.items():
    points[code] = point(*coords)
assert all(areas[k] or points.get(k) for k in countries)
assert all(k in countries for k in languages)
assert 200 <= len(countries) <= 250 and len(languages["PHL"]) > 100
assert "Tagalog" in languages["PHL"].values()
assert values["PHL"]["mobile"][2024] > 70 and values["PHL"]["access"][2017] > 70
assert all(sum(bool(row.get(k)) for row in values.values()) > 20 for k in series)
out = dict(names=countries, series=values, languages=languages, aes=aes, areas=areas, points=points)
(HERE / "snapshot.json").write_text(json.dumps(out, ensure_ascii=False, sort_keys=True, separators=(",",":")))
print(len(countries), "economies,", sum(len(v) for d in values.values() for v in d.values()), "observations")
print({k:sum(bool(row.get(k)) for row in values.values()) for k in values["PHL"]})

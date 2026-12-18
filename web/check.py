"""Check the assembled offline document and its data without external packages."""
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
page = (root / "docs/index.html").read_text()
raw = re.search(r'<script id="snapshot" type="application/json">(.*?)</script>', page, re.S)
data = json.loads(raw[1])
assert data == json.loads((root / "web/snapshot.json").read_text())
for source in ["style.css", "app.js"]:
    assert (root / "web" / source).read_text() in page
assert not re.search(r'<(?:img|script|iframe)\b[^>]*\bsrc=', page)
names, series = data["names"], data["series"]
assert len(names) == 218 and sorted(names) == sorted(series)
assert all(data["areas"].get(c) or data["points"].get(c) for c in names)
assert names["GNQ"] == "Equatorial Guinea" and names["PNG"] == "Papua New Guinea"
assert names["COD"] != names["COG"] and data["areas"]["COD"] != data["areas"]["COG"]
assert all(c in names for c in data["languages"])
assert "Tagalog" in data["languages"]["PHL"].values()
aes = data["aes"]
ids = set().union(*data["languages"].values())
assert set(aes) <= ids
assert len(ids) == 8516 and sum(v == "extinct" for v in aes.values()) == 1225
assert aes["midd1321"] == "extinct" and aes["taga1270"] == "not endangered"
assert "nearly extinct" in aes.values() and ids.difference(aes)
for code, expected in [("PHL", 173), ("IDN", 731), ("NLD", 20)]:
    assert sum(aes.get(i) != "extinct" for i in data["languages"][code]) == expected
assert "English" in data["languages"]["GBR"].values()
assert data["languages"]["GNQ"] != data["languages"]["PNG"]
assert "WLD" not in series and "HIC" not in series
assert len({k for row in series.values() for k in row}) == 11
assert all(1970 <= int(y) <= 2026 and v >= 0 for row in series.values()
           for item in row.values() for y, v in item.items())
philippines = series["PHL"]
assert round(philippines["net"]["2024"], 1) == 67.3
assert round(philippines["smart"]["2024"], 1) == 69.0
assert round(philippines["access"]["2017"], 1) == 77.3
assert "2024" not in philippines["access"]
assert round(philippines["web17"]["2017"], 1) == 52.7
assert len(list((root / "docs").iterdir())) == 2
print("Checked the self-contained app, records, indicators and geography.")

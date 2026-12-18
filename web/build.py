"""Assemble an offline, single-file app from local sources."""
from pathlib import Path

here = Path(__file__).resolve().parent
html = (here / "page.html").read_text()
for marker, path in [("/* STYLE */", "style.css"), ("/* LOGIC */", "app.js"), ("DATASET", "snapshot.json")]:
    assert html.count(marker) == 1
    text = (here / path).read_text()
    if path.endswith(".json"):
        text = text.replace("<", r"\u003c")
    html = html.replace(marker, text)
out = here.parent / "docs"
out.mkdir(exist_ok=True)
(out / "index.html").write_text(html)
(out / ".nojekyll").touch()

"""Refresh data/showtimes.json from each theater's Veezi ticketing page."""
import html, json, re, sys, urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE = "https://ticketing.uswest.veezi.com/sessions/?siteToken="
THEATERS = {
    "balboa": ("Balboa", "52wkfzmjpwjjfpz3ye7tz8wscg"),
    "4star": ("4 Star", "d2atbcege5knqsavntt91g1250"),
}
OUT = Path(__file__).resolve().parent.parent / "data" / "showtimes.json"


def parse(page):
    """Return sorted (title, start) pairs from the page's JSON-LD blocks."""
    found = set()
    for block in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        data = json.loads(block, strict=False)
        for item in data if isinstance(data, list) else [data]:
            if item.get("@type") == "VisualArtsEvent":
                found.add((html.unescape(item["name"]).strip(), item["startDate"][:16]))
    return sorted(found, key=lambda x: (x[1], x[0]))


def main():
    shows, theaters = [], {}
    for key, (name, token) in THEATERS.items():
        req = urllib.request.Request(BASE + token, headers={"User-Agent": "movie-stubs showtimes"})
        with urllib.request.urlopen(req, timeout=30) as res:
            found = parse(res.read().decode("utf-8", "replace"))
        if not found:  # keep the old file rather than publish an empty one
            sys.exit(f"No showtimes found for {name}")
        theaters[key] = {"name": name, "url": BASE + token}
        shows += [{"theater": key, "title": t, "start": s} for t, s in found]
    OUT.write_text(json.dumps({
        "updated": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "theaters": theaters, "shows": shows}, indent=1) + "\n")
    print(f"Wrote {len(shows)} showtimes")


if __name__ == "__main__":
    main()

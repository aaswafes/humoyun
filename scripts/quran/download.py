"""
Downloads the Quran text the reader is built from, once, into a cache folder.

Source: Quran.com's public content API (served from api.qurancdn.com).
  - qpc_uthmani_hafs     the King Fahd Complex (KFGQPC) Hafs text, which the
                         UthmanicHafs font is drawn for
  - text_uthmani_tajweed the same words with tajweed rules marked up
  - line_number          the 15-line Madinah layout (mushaf 5 = KFGQPC Hafs)

Nothing here is typed by hand. Run build.py afterwards to turn the cache into
the files the app serves.

    python3 scripts/quran/download.py <cache-dir>
"""
import json, os, sys, time, urllib.request

API = "https://api.qurancdn.com/api/qdc"
cache = sys.argv[1]
os.makedirs(os.path.join(cache, "pages"), exist_ok=True)


def get(url, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "quran-reader-build/1.0"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.load(r)
        except Exception as e:  # network hiccup: back off and retry
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


chapters = get(f"{API}/chapters?language=en")
json.dump(chapters, open(os.path.join(cache, "chapters.json"), "w"), ensure_ascii=False)

for p in range(1, 605):
    out = os.path.join(cache, "pages", f"{p:03d}.json")
    if os.path.exists(out):
        continue
    d = get(
        f"{API}/verses/by_page/{p}?words=true&mushaf=5&per_page=60"
        "&word_fields=qpc_uthmani_hafs,text_uthmani_tajweed,line_number,location"
        "&fields=qpc_uthmani_hafs,page_number,juz_number,hizb_number,sajdah_number"
    )
    if d["pagination"]["total_pages"] != 1:
        sys.exit(f"page {p} came back paginated")
    json.dump(d, open(out, "w"), ensure_ascii=False)
    time.sleep(0.15)
    if p % 50 == 0:
        print("page", p, flush=True)
print("done")

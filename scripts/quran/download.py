"""
Downloads the Quran the reader is built from, once, into a cache folder.

Source: Quran.com's public content API (served from api.qurancdn.com; the
api.quran.com host times out from some networks) and Quran.com's open-source
frontend repository for the fonts.

  - code_v2             each word as a glyph of the King Fahd Complex's QCF
                        page fonts. The V4 tajweed fonts draw those glyphs
                        with the Complex's own tajweed colours baked in — the
                        printed tajweed mushaf, not a recolouring.
  - v2_page             which page's font holds the word's glyph
  - qpc_uthmani_hafs    the same words as text, for copying, for screen
                        readers, for "colours off" and while a font loads
  - mushaf 19           Quran.com's id for the V4 tajweed mushaf layout

Nothing here is typed by hand. Run build.py afterwards.

    python3 -I scripts/quran/download.py <cache-dir>
"""
import json, os, sys, time, urllib.request

API = "https://api.qurancdn.com/api/qdc"
FONTS = ("https://raw.githubusercontent.com/quran/quran.com-frontend-next/production/"
         "public/fonts/quran/hafs/v4/colrv1/woff2/p{}.woff2")
cache = sys.argv[1]
os.makedirs(os.path.join(cache, "v4"), exist_ok=True)
os.makedirs(os.path.join(cache, "fonts"), exist_ok=True)


def fetch(url, tries=5):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "quran-reader-build/2.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception:  # network hiccup: back off and retry
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


chapters = os.path.join(cache, "chapters.json")
if not os.path.exists(chapters):
    open(chapters, "wb").write(fetch(f"{API}/chapters?language=en"))

for p in range(1, 605):
    out = os.path.join(cache, "v4", f"{p:03d}.json")
    if not os.path.exists(out):
        raw = fetch(
            f"{API}/verses/by_page/{p}?words=true&mushaf=19&per_page=60"
            "&word_fields=code_v2,v2_page,qpc_uthmani_hafs,line_number,page_number"
            "&fields=qpc_uthmani_hafs,page_number,juz_number,hizb_number,sajdah_number"
        )
        d = json.loads(raw)
        if d["pagination"]["total_pages"] != 1:
            sys.exit(f"page {p} came back paginated")
        open(out, "wb").write(raw)
        time.sleep(0.12)
    font = os.path.join(cache, "fonts", f"p{p}.woff2")
    if not os.path.exists(font):
        open(font, "wb").write(fetch(FONTS.format(p)))
    if p % 50 == 0:
        print("page", p, flush=True)
print("done")

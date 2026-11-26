"""
Turns the cache download.py filled into what the reader serves:

  public/quran/p/<page>.json        one file per Madinah page, 1-604
  src/components/quran/surahs.ts     the 114 surahs, the juz starts, the basmala

    python3 -I scripts/quran/build.py <cache-dir>

Why two texts are merged
------------------------
The UthmanicHafs font is drawn for the KFGQPC Hafs text (`qpc_uthmani_hafs`):
its sukun is the Madinah head-of-kha, its tanween the stacked form. The
tajweed markup is published on a slightly different spelling of the same
words — ى where the Hafs text has ي, a plain fathatan where it has the open
one, a tatweel carrying a dagger alif. Drawing the tajweed text in this font
would put round sukuns and stray tatweels on the page.

So the page shows the Hafs text, and each tajweed rule is carried over onto
it: both words are cut into clusters (a letter and the marks riding on it),
the clusters are lined up by their letters, and a cluster takes the rule its
counterpart had. A rule always colours a whole cluster — browsers paint a
mark in its letter's colour anyway — which is also why a rule that sat only
on a madd sign colours the letter under it.

Nothing is typed by hand: every character on the page comes from the source.
"""
import difflib, json, os, re, sys, unicodedata

cache = sys.argv[1]
ROOT = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_PAGES = os.path.join(ROOT, "public", "quran", "p")
OUT_TS = os.path.join(ROOT, "src", "components", "quran", "surahs.ts")
os.makedirs(OUT_PAGES, exist_ok=True)

TATWEEL = "ـ"
# Same letter, two spellings: the tajweed source writes alef maksura where the
# Hafs text writes yeh in words like فِي. Folded only for lining up.
FOLD = {"ى": "ي", "ی": "ي", "ک": "ك"}

RULE_RE = re.compile(r"<(?:rule|tajweed) class=([a-z_]+)>(.*?)</(?:rule|tajweed)>", re.S)
TAG_RE = re.compile(r"<[^>]+>")


def is_base(ch):
    cat = unicodedata.category(ch)
    if ch == TATWEEL:
        return False
    return cat in ("Lo", "Nd") or cat == "Lm"


def clusters(chars):
    """[(char, rule)] -> [[(char, rule), ...]] — a letter plus what rides on it."""
    out = []
    for ch, rule in chars:
        if is_base(ch) or not out:
            out.append([(ch, rule)])
        else:
            out[-1].append((ch, rule))
    return out


def parse_tajweed(html):
    chars, pos = [], 0
    for m in RULE_RE.finditer(html):
        for ch in TAG_RE.sub("", html[pos:m.start()]):
            chars.append((ch, None))
        for ch in TAG_RE.sub("", m.group(2)):
            chars.append((ch, m.group(1)))
        pos = m.end()
    for ch in TAG_RE.sub("", html[pos:]):
        chars.append((ch, None))
    return chars


def key(cluster):
    ch = cluster[0][0]
    return FOLD.get(ch, ch)


def cluster_rule(cluster):
    base_rule = cluster[0][1] if is_base(cluster[0][0]) else None
    if base_rule:
        return base_rule
    for _, r in cluster[1:]:
        if r:
            return r
    return None


stats = {"words": 0, "ruled": 0, "aligned_clusters": 0, "lost_rules": 0, "unmatched_words": []}


def carry(qpc, tajweed_html):
    """Hafs text + tajweed markup -> a word: a plain string, or [text | [text, rule]]."""
    stats["words"] += 1
    src = clusters(parse_tajweed(tajweed_html or ""))
    if not any(r for c in src for _, r in c):
        return qpc
    stats["ruled"] += 1
    dst = clusters([(ch, None) for ch in qpc])
    a, b = [key(c) for c in src], [key(c) for c in dst]
    rules = [None] * len(dst)
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                rules[j1 + k] = cluster_rule(src[i1 + k])
                stats["aligned_clusters"] += 1
        elif tag == "replace" and (i2 - i1) == (j2 - j1):
            # Same length, different letter (a hamza seat spelled two ways):
            # still the same position in the word.
            for k in range(i2 - i1):
                rules[j1 + k] = cluster_rule(src[i1 + k])
        else:
            lost = [cluster_rule(c) for c in src[i1:i2] if cluster_rule(c)]
            if lost:
                stats["lost_rules"] += len(lost)
                stats["unmatched_words"].append((qpc, tajweed_html))

    segs = []
    for c, r in zip(dst, rules):
        text = "".join(ch for ch, _ in c)
        if segs and segs[-1][1] == r:
            segs[-1][0] += text
        else:
            segs.append([text, r])
    if len(segs) == 1 and segs[0][1] is None:
        return qpc
    return [s[0] if s[1] is None else s for s in segs]


chapters = json.load(open(os.path.join(cache, "chapters.json")))["chapters"]
rule_names = set()
juz_start = {}
basmala = None
verse_page = {}

for p in range(1, 605):
    d = json.load(open(os.path.join(cache, "pages", f"{p:03d}.json")))
    verses = d["verses"]
    blocks = []
    for v in verses:
        ch, num = map(int, v["verse_key"].split(":"))
        if num == 1:
            blocks.append({"h": ch})
        if not blocks or "a" not in blocks[-1]:
            blocks.append({"a": []})
        words, end = [], None
        for w in v["words"]:
            # 2:181's number comes tagged as a word; a "word" that is only
            # Arabic-Indic digits is an ayah number whatever it is tagged.
            if w["char_type_name"] == "end" or re.fullmatch("[\u0660-\u0669]+", w["qpc_uthmani_hafs"]):
                end = w["qpc_uthmani_hafs"]
                continue
            word = carry(w["qpc_uthmani_hafs"], w.get("text_uthmani_tajweed"))
            for s in word if isinstance(word, list) else []:
                if isinstance(s, list):
                    rule_names.add(s[1])
            words.append(word)
        ayah = {"k": v["verse_key"], "w": words, "e": end}
        if v.get("sajdah_number"):
            ayah["s"] = 1
        blocks[-1]["a"].append(ayah)
        juz_start.setdefault(v["juz_number"], p)
        verse_page[v["verse_key"]] = p
        if v["verse_key"] == "1:1":
            basmala = words
    first = verses[0]
    page = {
        "p": p,
        "juz": first["juz_number"],
        "hizb": first["hizb_number"],
        "s": int(first["verse_key"].split(":")[0]),
        "b": blocks,
    }
    with open(os.path.join(OUT_PAGES, f"{p}.json"), "w") as f:
        json.dump(page, f, ensure_ascii=False, separators=(",", ":"))

# ------------------------------------------------------------------ surahs.ts
surahs = []
for c in chapters:
    surahs.append({
        "n": c["id"],
        "ar": c["name_arabic"],
        "en": c["name_simple"],
        "meaning": c["translated_name"]["name"],
        "ayahs": c["verses_count"],
        "place": c["revelation_place"],
        "pages": c["pages"],
    })

ts = f"""// Generated by scripts/quran/build.py from Quran.com's chapter list — do not edit.
// Run it again rather than changing a number here by hand.

export interface SurahInfo {{
  /** 1-114 */
  n: number;
  /** The name as the mushaf writes it. */
  ar: string;
  /** Transliterated, as Quran.com spells it. */
  en: string;
  meaning: string;
  ayahs: number;
  place: "makkah" | "madinah";
  /** First and last Madinah page. */
  pages: [number, number];
}}

export const SURAHS: SurahInfo[] = {json.dumps(surahs, ensure_ascii=False, indent=2)};

/** The page each juz opens on, 1-30. */
export const JUZ_START: number[] = {json.dumps([juz_start[j] for j in range(1, 31)])};

/** Al-Fatiha 1:1, coloured, shown above every surah but the first and the ninth. */
export const BASMALA: (string | (string | [string, string])[])[] = {json.dumps(basmala, ensure_ascii=False)};

/** Every tajweed rule that occurs in the text. */
export const RULES_IN_TEXT = {json.dumps(sorted(rule_names))} as const;
"""
with open(OUT_TS, "w") as f:
    f.write(ts)

print(json.dumps({k: v for k, v in stats.items() if k != "unmatched_words"}))
print("rules:", sorted(rule_names))
print("unmatched examples:")
for q, t in stats["unmatched_words"][:15]:
    print(" ", q, "|", t)

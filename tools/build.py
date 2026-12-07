"""Merge every story file into docs/data/stories.json and write meta for the site.

Sources of stories:
  data/news-*.json        research batches (Jan-Dec 2026)
  data/daily/YYYY-MM-DD.json   written each morning by the daily refresh job
Each file is {"stories":[...]} in the shared schema.
"""
import json, re, datetime as dt
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA, OUT = ROOT / "data", ROOT / "docs" / "data"
OUT.mkdir(parents=True, exist_ok=True)

CATS = {"economy", "business", "banking", "polity", "schemes", "international", "defence", "scitech",
        "environment", "sports", "awards", "appointments", "books", "indices", "places"}
EXAMS = {"snap", "xat", "interview", "upsc"}

# Rough coordinates for the globe arcs. Matched on headline + summary, first hit wins.
GEO = [
    ("United States|U.S.|US |Washington|Trump|Fed ", 38.9, -77.0), ("China|Beijing|Xi ", 39.9, 116.4),
    ("Russia|Moscow|Putin", 55.8, 37.6), ("Ukraine|Kyiv", 50.4, 30.5), ("Israel|Gaza|Hamas", 31.5, 34.5),
    ("Iran|Tehran", 35.7, 51.4), ("Pakistan|Islamabad", 33.7, 73.0), ("Bangladesh|Dhaka", 23.8, 90.4),
    ("Nepal|Kathmandu", 27.7, 85.3), ("Sri Lanka|Colombo", 6.9, 79.9), ("Maldives", 4.2, 73.5),
    ("Bhutan", 27.5, 89.6), ("Myanmar", 19.8, 96.1), ("Afghanistan|Kabul|Taliban", 34.5, 69.2),
    ("Japan|Tokyo|Nagoya|Aichi", 35.7, 139.7), ("Korea|Seoul", 37.6, 127.0), ("Australia|Canberra|Sydney", -35.3, 149.1),
    ("United Kingdom|UK |Britain|London|Glasgow", 51.5, -0.1), ("European Union|EU |Brussels", 50.8, 4.4),
    ("France|Paris", 48.9, 2.4), ("Germany|Berlin", 52.5, 13.4), ("Italy|Milan|Rome|Cortina", 45.5, 9.2),
    ("Brazil|Belem|Belém", -15.8, -47.9), ("Canada|Ottawa", 45.4, -75.7), ("Mexico", 19.4, -99.1),
    ("Saudi|Riyadh", 24.7, 46.7), ("UAE|Dubai|Abu Dhabi", 24.5, 54.4), ("Qatar|Doha", 25.3, 51.5),
    ("Turkey|Türkiye|Antalya|Ankara", 39.9, 32.9), ("Egypt|Cairo", 30.0, 31.2), ("South Africa|Johannesburg", -26.2, 28.0),
    ("Singapore", 1.35, 103.8), ("Indonesia|Jakarta", -6.2, 106.8), ("Vietnam|Hanoi", 21.0, 105.8),
    ("Switzerland|Geneva|Davos", 46.2, 6.1), ("Norway|Oslo", 59.9, 10.8), ("Sweden|Stockholm", 59.3, 18.1),
    ("New York|UNGA|United Nations", 40.7, -74.0), ("Argentina", -34.6, -58.4), ("Spain|Madrid", 40.4, -3.7),
    ("Netherlands|Hague", 52.1, 4.3), ("Kenya|Nairobi", -1.3, 36.8), ("Nigeria", 9.1, 7.5),
]


def norm(s):
    return re.sub(r"[^a-z0-9]+", "", (s or "").lower())


def clean_story(s, origin):
    s = dict(s)
    s["category"] = s.get("category") if s.get("category") in CATS else "economy"
    s["exams"] = [e for e in (s.get("exams") or []) if e in EXAMS] or ["interview"]
    try:
        s["importance"] = max(1, min(3, int(s.get("importance", 2))))
    except Exception:
        s["importance"] = 2
    s["pointers"] = [p for p in (s.get("pointers") or []) if p][:6]
    s["sources"] = [x for x in (s.get("sources") or []) if str(x.get("url", "")).startswith("http")][:5]
    q = s.get("quiz")
    if not (isinstance(q, dict) and len(q.get("options", [])) == 4 and isinstance(q.get("answer"), int) and 0 <= q["answer"] < 4):
        s["quiz"] = None
    s["origin"] = origin
    if s["category"] in ("international", "sports", "awards", "appointments") or "international" in s.get("tags", []):
        text = " " + s.get("headline", "") + " " + s.get("summary", "") + " "
        for pat, la, lo in GEO:
            if re.search(pat, text):
                s["geo"] = [la, lo]
                break
    return s


STOP = set("the a an of to in on for and with by at from as is are was be after over into its it new says say said india india's indian than more up out will has have not but this that who".split())


def words(t):
    return {w for w in re.findall(r"[a-z0-9]+", (t or "").lower()) if len(w) > 2 and w not in STOP}


def match_wire(stories):
    """Add the big papers' own links to recent stories when their RSS headline is clearly the same story."""
    wf = OUT / "wire.json"
    if not wf.exists():
        return
    items = json.load(open(wf)).get("items", [])
    added = 0
    for s in stories:
        sd = dt.date.fromisoformat(s["date"])
        sw = words(s["headline"]) | words(" ".join(s.get("pointers", [])[:2]))
        hw = words(s["headline"])
        have = {x["name"] for x in s["sources"]} | {x["url"] for x in s["sources"]}
        for it in items:
            if not it.get("time") or len(s["sources"]) >= 5:
                continue
            if abs((dt.date.fromisoformat(it["time"][:10]) - sd).days) > 2:
                continue
            iw = words(it["title"])
            if len(iw) < 4:
                continue
            hit = len(iw & hw) / len(iw | hw)
            cover = len(iw & sw) / len(iw)
            if (hit >= 0.34 or (cover >= 0.6 and len(iw & hw) >= 3)) and it["source"] not in have and it["url"] not in have:
                s["sources"].append({"name": it["source"], "url": it["url"], "wire": True})
                have |= {it["source"], it["url"]}
                added += 1
    print("wire matches added:", added)


def main():
    files = sorted(DATA.glob("news-*.json")) + sorted((DATA / "daily").glob("*.json"))
    stories, seen = [], {}
    for f in files:
        try:
            batch = json.load(open(f))["stories"]
        except Exception as e:
            print("skip", f.name, e)
            continue
        origin = "daily" if f.parent.name == "daily" else "research"
        for raw in batch:
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", str(raw.get("date", ""))) or not raw.get("headline"):
                continue
            if str(raw["date"]) > dt.date.today().isoformat():
                print("  future date clamped:", raw["headline"])
                raw = dict(raw, date=dt.date.today().isoformat())
            s = clean_story(raw, origin)
            s["id"] = f"{f.stem}-{raw.get('id', len(stories))}"
            key = norm(s["headline"])[:48]
            if key not in seen:  # fuzzy: same story, different headline, within a day
                hw = words(s["headline"])
                for j, o in enumerate(stories):
                    if abs((dt.date.fromisoformat(o["date"]) - dt.date.fromisoformat(s["date"])).days) <= 1:
                        ow = words(o["headline"])
                        sim = len(hw & ow) / len(hw | ow) if hw else 0
                        if sim >= 0.3 and o["category"] == s["category"] or sim >= 0.4:
                            key = norm(o["headline"])[:48]
                            print("  merge:", s["headline"], "<=>", o["headline"])
                            break
            if key in seen:  # same story in two files: keep the newer write-up, pool the sources
                old = stories[seen[key]]
                urls = {x["url"] for x in s["sources"]}
                s["sources"] = (s["sources"] + [x for x in old["sources"] if x["url"] not in urls])[:5]
                s["aliases"] = old.get("aliases", []) + [old["headline"]]
                stories[seen[key]] = s
                continue
            seen[key] = len(stories)
            stories.append(s)
    stories.sort(key=lambda s: (s["date"], s["importance"]), reverse=True)
    match_wire(stories)

    # timelines: groups of linked stories from data/threads.json, matched on headline or alias
    tf = DATA / "threads.json"
    n_threads = 0
    if tf.exists():
        byh = {norm(h)[:48]: s for s in stories for h in [s["headline"]] + s.get("aliases", [])}
        for t in json.load(open(tf)).get("threads", []):
            members, ids = [], set()
            for h in t.get("headlines", []):
                st = byh.get(norm(h)[:48])
                if st and st["id"] not in ids:
                    ids.add(st["id"])
                    members.append(st)
            if len(members) < 2:
                continue
            members.sort(key=lambda x: x["date"])
            thread = {"title": t.get("title") or members[-1]["headline"], "ids": [m["id"] for m in members]}
            n_threads += 1
            for m in members:
                if len(thread["ids"]) > len(m.get("thread", {}).get("ids", [])):
                    m["thread"] = thread

    year_ids = []
    yf = DATA / "year.json"
    if yf.exists():
        picks = json.load(open(yf))
        want = [norm(h)[:48] for k, v in picks.items() if k.startswith("headlines") for h in v]
        idx = {norm(h)[:48]: s["id"] for s in stories for h in [s["headline"]] + s.get("aliases", [])}
        year_ids = [idx[w] for w in want if w in idx]
    if len(year_ids) < 12:  # fallback: best two per month by importance and exam reach
        by_month = {}
        for s in stories:
            by_month.setdefault(s["date"][:7], []).append(s)
        for m, lst in by_month.items():
            lst.sort(key=lambda s: (s["importance"], len(s["exams"])), reverse=True)
            year_ids += [s["id"] for s in lst[:2] if s["id"] not in year_ids]

    meta = {
        "built": dt.datetime.now().astimezone().isoformat(timespec="minutes"),
        "latest": stories[0]["date"] if stories else None,
        "count": len(stories),
        "dailyFiles": sorted(p.stem for p in (DATA / "daily").glob("*.json")),
        "year": year_ids,
    }
    json.dump({"meta": meta, "stories": stories}, open(OUT / "stories.json", "w"), ensure_ascii=False, separators=(",", ":"))
    if (DATA / "exams.json").exists():
        (OUT / "exams.json").write_text(re.sub(r"\bCA\b", "current affairs", (DATA / "exams.json").read_text()))
    idx = ROOT / "docs" / "index.html"
    v = dt.datetime.now().strftime("%Y%m%d%H%M")
    idx.write_text(re.sub(r'(style\.css|app\.js)\?v=[0-9]+', lambda m: f"{m.group(1)}?v={v}", idx.read_text()))
    print(f"{len(stories)} stories, latest {meta['latest']}, year picks {len(year_ids)}, timelines {n_threads}")


if __name__ == "__main__":
    (DATA / "daily").mkdir(exist_ok=True)
    main()

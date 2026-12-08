"""Write today's Prep Wire stories with a free AI model, inside GitHub Actions.

Runs after tools/fetch_wire.py:
  1. one call picks 10-16 stories from the last ~30 hours of wire headlines,
     grouping items from different papers that report the same event;
  2. for each story, read its articles (tools/read_article.py) and one call
     writes it in the site's schema, citing every paper used.
Output: data/daily/<IST date>.json (merged with the file if it already exists).

Provider, both free and both OpenAI-style chat APIs called with urllib:
  - GEMINI_API_KEY set  -> Google Gemini (free AI Studio key)
  - otherwise           -> GitHub Models, using the Actions GITHUB_TOKEN
Requests are kept under ~8k input tokens to fit GitHub Models' free tier.
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from read_article import read  # noqa: E402

IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
NOW = dt.datetime.now(IST)
TODAY = NOW.date().isoformat()
OUT = ROOT / "data" / "daily" / f"{TODAY}.json"

if os.environ.get("GEMINI_API_KEY"):
    API = "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    KEY = os.environ["GEMINI_API_KEY"]
    MODELS = []                   # filled by gemini_models() at start-up
    GAP = 7                       # Flash free tier: about 10 requests a minute (13 s is used while on a Pro model)
    ARTICLE_CHARS = 60000         # Gemini takes long inputs: read whole articles
    OUT_TOKENS = 16000            # Pro models think before answering; leave room for it
    BIG = True
else:
    API = "https://models.github.ai/inference/chat/completions"
    KEY = os.environ.get("GITHUB_TOKEN", "")
    MODELS = [os.environ.get("PREPWIRE_MODEL", "openai/gpt-4.1"), "openai/gpt-4.1-mini"]
    GAP = 7
    ARTICLE_CHARS = 11000         # free tier caps input near 8k tokens
    OUT_TOKENS = 3500
    BIG = False
CATEGORIES = ["economy", "business", "banking", "polity", "schemes", "international", "defence",
              "scitech", "environment", "sports", "awards", "appointments", "books", "indices", "places"]
EXAMS = ["snap", "xat", "interview", "upsc"]

AUDIENCE = (
    "Prep Wire is a news study site for Indian students preparing for SNAP (only the Symbiosis GE-PI "
    "uses news), XAT (about 20 GK questions, ~60% current affairs), MBA interviews and GD-PI-WAT at "
    "IIMs and XLRI, and UPSC (12-16 current affairs questions in Prelims, plus Mains GS papers)."
)

PICK_RULES = """Pick 20 to 30 stories: every major story a SNAP GE-PI, XAT, MBA interview or UPSC candidate could be asked
about, plus a few smaller ones you judge likely to be asked (static-GK hooks: firsts, ranks, appointments, awards, places).
Cover three kinds, roughly half Indian news and half global:
  1. Indian news: economy and RBI, budget, inflation, GDP, trade deals and tariffs; big business (M&A,
     IPOs, CEO changes, SEBI/RBI regulation); polity (Parliament, Supreme Court rulings, elections);
     government schemes; defence, science, space and AI; environment; reports and indices with India's
     rank; awards, appointments and sport results.
  2. Big global news involving India: bilateral visits and deals, trade pacts and tariffs, summits
     (G20, BRICS, SCO, Quad, UN, COP), India's stand on wars and disputes, diaspora and visa rules.
  3. Major world news without India: wars and ceasefires, big elections and changes of leader, US Fed /
     ECB / China policy moves, oil and OPEC, global trade rules, landmark tech and AI news, big climate
     and disaster events, major sports results. Only stories that would be on every front page.
     Ongoing wars and conflicts are always covered: Israel and Palestine (Gaza, West Bank, hostages,
     ceasefire talks), Russia-Ukraine, the US-Iran war and Strait of Hormuz, Sudan, and any other active
     war or crisis. Pick each significant new development (an offensive, a ceasefire or its breakdown, a
     major strike, talks, sanctions, a UN vote, a humanitarian milestone), not routine casualty updates.
Skip crime and accidents, local civic news, celebrity news, gadget launches, market tick-by-tick and
opinion pieces with no news in them. Skip anything already covered (list below) unless something new
happened; then pick it as the new development.
Group wire items from different papers that report the same event into one story (often 2-5 items).
Only use items published in the last ~30 hours as the main item; older items may join a group as
extra sources. Put the most informative item first in each group.
Weigh sources by reliability. For facts and numbers, trust official releases (PIB, RBI) first, then
Reuters, The Hindu, Indian Express, Business Standard, Mint, Economic Times and BBC. Treat a story carried
only by a single less established outlet with care, and prefer groups where two or more of these agree.
Include Reuters, BBC, Al Jazeera or The Guardian items in groups about world events so each story has
an international source alongside the Indian papers."""

WRITE_RULES = f"""Write one story per group, using only facts the articles (or, where an article failed to load,
the wire headline and blurb) support. Where papers differ on a number or detail, add one pointer that
says so, e.g. "Mint puts the deal at Rs 2,100 crore; ET reports Rs 2,140 crore".

Fields:
- date: YYYY-MM-DD when it happened or was reported, never later than {TODAY}. An upcoming event is dated the day it was announced.
- headline: sentence-case newspaper headline, at most ~12 words.
- category: one of {", ".join(CATEGORIES)}.
- exams: the subset of snap, xat, interview, upsc where the story is genuinely useful.
- importance: 1 to 3; 3 means must know.
- summary: 2-3 plain sentences: what happened and why it matters.
- pointers: 4-6 crisp facts: numbers, names, dates, places.
- examAngle: one sentence on how it could be asked.
- interviewQ: a likely interview or GD question, or null.
- upsc: GS paper and syllabus link, e.g. "GS3: Indian economy - monetary policy", or null.
- keyTerms: 0-2 terms with a short meaning.
- quiz: one MCQ with 4 options, answer index 0-3 and a one-line explanation. Vary the answer position.
- sources: list the papers you drew on (the script fills in the links).
- yearDefining: true only if this is clearly one of the biggest stories of the whole year (a war, a major election, a budget, a landmark law, a big RBI move, a World Cup win).

Write like a sharp human editor: plain verbs, concrete numbers, Indian number style (Rs, crore, lakh).
Never use "pivotal", "crucial", "landscape", "underscores", "testament", "delve", "boasts", or
"not just X but Y". No emoji. Never write the abbreviation "CA"; say "current affairs"."""

STORY_KEYS = ["date", "headline", "category", "exams", "importance", "summary", "pointers",
              "examAngle", "interviewQ", "upsc", "keyTerms", "quiz", "sources", "yearDefining"]
STORY_SHAPE = (
    '{"date":"YYYY-MM-DD","headline":"...","category":"...","exams":["..."],"importance":2,'
    '"summary":"...","pointers":["..."],"examAngle":"...","interviewQ":"... or null",'
    '"upsc":"... or null","keyTerms":[{"term":"...","meaning":"..."}],'
    '"quiz":{"q":"...","options":["a","b","c","d"],"answer":0,"explain":"..."},'
    '"sources":[{"name":"paper","url":"https://..."}],"yearDefining":false}'
)

def gemini_models():
    """Ask Google which models this key can use; prefer the newest Pro, then Flash, then Flash-Lite."""
    import re as _r
    url = f"https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key={KEY}"
    try:
        with urllib.request.urlopen(url, timeout=30) as r:
            models = json.loads(r.read()).get("models", [])
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Gemini key rejected when listing models: HTTP {e.code} {e.read()[:300]!r}")
    names = [m["name"].removeprefix("models/") for m in models
             if "generateContent" in m.get("supportedGenerationMethods", [])]
    names = [n for n in names if n.startswith("gemini") and not _r.search(
        r"image|tts|audio|live|embed|vision|thinking-exp|learnlm|computer|robotics|nano", n)]

    def ver(n):
        m = _r.search(r"gemini-(\d+(?:\.\d+)?)", n)
        return float(m.group(1)) if m else 0

    def rank(n):
        kind = 0 if "pro" in n else 1 if "flash" in n and "lite" not in n else 2
        stable = 0 if not _r.search(r"preview|exp|-\d{2}-\d{2}|\d{3}$", n) else 1
        latest = 0 if n.endswith("-latest") else 1
        return (kind, -ver(n), stable, latest, n)

    names = [n for n in names if "customtools" not in n]
    names.sort(key=rank)
    pros = [n for n in names if "pro" in n]
    flashes = [n for n in names if "flash" in n and "lite" not in n]
    lites = [n for n in names if "lite" in n]
    want = os.environ.get("PREPWIRE_MODEL")
    # Pro first if the key has quota for it (the free tier usually has none), then the newest Flash models.
    picks = ([want] if want else []) + pros[:1] + flashes[:3] + lites[:1]
    picks = list(dict.fromkeys(picks))
    print(f"  Gemini models to try: {', '.join(picks)}")
    return picks


_last = [0.0]
_model = [0]


def ask(system, prompt, max_out=None):
    """One chat call returning parsed JSON. Paces requests and falls back to the smaller model."""
    busy = [0]
    for attempt in range(8):
        gap = 13 if "pro" in MODELS[_model[0]] else GAP
        wait = _last[0] + gap - time.time()
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        model = MODELS[_model[0]]
        body = {"model": model, "max_tokens": max_out or OUT_TOKENS, "temperature": 0.4,
                "response_format": {"type": "json_object"},
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}]}
        req = urllib.request.Request(API, json.dumps(body).encode(), {
            "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                raw = r.read()
                ctype = r.headers.get("Content-Type", "")
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                print(f"  {model}: non-JSON reply ({ctype}): {raw[:200]!r}")
                raise
            choice = data["choices"][0]
            text = (choice["message"].get("content") or "").strip()
            if choice.get("finish_reason") == "length":
                print(f"  {model}: reply cut off at the length limit")
            a, b = text.find("{"), text.rfind("}")
            if a < 0 or b <= a:
                raise json.JSONDecodeError("no JSON object", text, 0)
            return json.loads(text[a:b + 1])
        except urllib.error.HTTPError as e:
            detail = e.read()[:600].decode("utf8", "ignore")
            print(f"  {model}: HTTP {e.code} {detail}")
            if e.code in (401, 403) and attempt == 0 and "GITHUB_TOKEN" not in os.environ and not os.environ.get("GEMINI_API_KEY"):
                raise SystemExit("No GITHUB_TOKEN or GEMINI_API_KEY in the environment")
            if e.code in (404, 429, 413):
                if _model[0] + 1 < len(MODELS):
                    _model[0] += 1
                    print(f"  switching to {MODELS[_model[0]]}")
                else:
                    time.sleep(30)
            elif e.code >= 500:
                busy[0] += 1
                if busy[0] >= 2 and _model[0] + 1 < len(MODELS):
                    _model[0] += 1
                    busy[0] = 0
                    print(f"  switching to {MODELS[_model[0]]}")
                else:
                    time.sleep(20)
            else:
                raise
        except (json.JSONDecodeError, KeyError, IndexError) as e:
            print(f"  {model}: unreadable reply ({e}), retrying")
        except Exception as e:
            print(f"  {model}: {e}, retrying")
            time.sleep(5)
    return None


def clean_story(s):
    """Coerce one model reply into the site's schema, or return None."""
    if not isinstance(s, dict) or "story" in s and isinstance(s["story"], dict):
        s = s.get("story", s) if isinstance(s, dict) else None
    if not isinstance(s, dict) or not s.get("headline") or not s.get("summary"):
        return None
    q = s.get("quiz") or {}
    opts = [str(o) for o in (q.get("options") or [])][:4]
    try:
        ans = int(q.get("answer", 0))
    except Exception:
        ans = 0
    quiz = {"q": str(q.get("q", "")), "options": opts, "answer": min(max(ans, 0), 3),
            "explain": str(q.get("explain", ""))} if len(opts) == 4 and q.get("q") else None
    try:
        imp = min(max(int(s.get("importance", 2)), 1), 3)
    except Exception:
        imp = 2
    cat = s.get("category") if s.get("category") in CATEGORIES else "economy"
    nul = lambda v: None if v in (None, "", "null", "None") else str(v)
    out = {
        "date": min(str(s.get("date") or TODAY)[:10], TODAY),
        "headline": str(s["headline"]).strip(),
        "category": cat,
        "exams": [e for e in (s.get("exams") or []) if e in EXAMS] or ["interview"],
        "importance": imp,
        "summary": str(s["summary"]).strip(),
        "pointers": [str(p) for p in (s.get("pointers") or [])][:6],
        "examAngle": str(s.get("examAngle") or ""),
        "interviewQ": nul(s.get("interviewQ")),
        "upsc": nul(s.get("upsc")),
        "keyTerms": [{"term": str(k.get("term", "")), "meaning": str(k.get("meaning", ""))}
                     for k in (s.get("keyTerms") or []) if isinstance(k, dict) and k.get("term")][:2],
        "quiz": quiz,
        "sources": [],
        "yearDefining": bool(s.get("yearDefining")),
    }
    if len(out["pointers"]) < 3 or not quiz:
        return None
    return out


def parse_time(s):
    try:
        t = dt.datetime.fromisoformat(s)
        return t if t.tzinfo else t.replace(tzinfo=IST)
    except Exception:
        return None


def covered_headlines(days=10):
    """Headlines already on the site from the last few days, so they aren't repeated."""
    cutoff = (NOW.date() - dt.timedelta(days=days)).isoformat()
    seen = []
    for f in sorted((ROOT / "data").glob("news-*.json")) + sorted((ROOT / "data" / "daily").glob("*.json")):
        try:
            for s in json.load(open(f)).get("stories", []):
                if s.get("date", "") >= cutoff:
                    seen.append(f'{s["date"]}: {s["headline"]}')
        except Exception as e:
            print(f"  skipped {f.name}: {e}")
    return seen


# ---------- no-AI backup: built from the papers' own words ----------
import re as _re

STOP = set("the a an of to in on for and or is are was were be by with at from as that this it its after over into new says said will has have india indian".split())
SKIP_WORDS = ("murder", "killed", "rape", "arrested", "accident", "dies", "dead", "police", "fire breaks",
              "horoscope", "bollywood", "actor", "actress", "smartphone", "launched in india", "price in india",
              "sensex", "nifty", "stock market today", "stocks to buy", "share price")
CAT_WORDS = [
    ("banking", ("rbi", "repo", "bank", "nbfc", "upi", "loan")),
    ("economy", ("gdp", "inflation", "gst", "fiscal", "budget", "tariff", "trade", "export", "import", "economy", "rupee", "tax")),
    ("business", ("ipo", "merger", "acquisition", "sebi", "ceo", "startup", "company", "deal", "revenue", "profit")),
    ("polity", ("supreme court", "high court", "parliament", "lok sabha", "rajya sabha", "bill", "election", "minister", "governor")),
    ("schemes", ("scheme", "yojana", "mission")),
    ("international", ("us ", "china", "pakistan", "russia", "ukraine", "iran", "israel", "summit", "un ", "g20", "visit")),
    ("defence", ("army", "navy", "air force", "defence", "missile", "drdo")),
    ("scitech", ("isro", "space", " ai ", "artificial intelligence", "satellite", "research", "chip", "semiconductor")),
    ("environment", ("climate", "pollution", "forest", "tiger", "cop3", "emission", "heatwave", "monsoon")),
    ("sports", ("cricket", "match", "world cup", "olympic", "medal", "tournament", "test series", "fifa")),
    ("appointments", ("appointed", "takes charge", "named as", "new chief")),
    ("indices", ("index", "ranking", "ranked", "report")),
]
EXAMS_FOR = {"economy": ["xat", "interview", "upsc"], "banking": ["xat", "interview", "upsc"],
             "business": ["snap", "xat", "interview"], "polity": ["interview", "upsc"],
             "schemes": ["upsc", "interview"], "international": ["xat", "interview", "upsc"],
             "defence": ["upsc", "xat"], "scitech": ["xat", "upsc", "interview"],
             "environment": ["upsc", "interview"], "sports": ["snap", "xat"],
             "appointments": ["snap", "xat"], "indices": ["upsc", "xat"]}


def _words(t):
    return {w for w in _re.findall(r"[a-z0-9]+", t.lower()) if w not in STOP and len(w) > 2}


def _cat(text, beat):
    t = f" {text.lower()} "
    for cat, words in CAT_WORDS:
        if any(w in t for w in words):
            return cat
    return {"economy": "economy", "business": "business", "companies": "business", "markets": "business",
            "policy": "economy", "world": "international", "science": "scitech", "environment": "environment",
            "sports": "sports", "government": "schemes"}.get(beat, "polity")


def _sentences(text):
    text = _re.sub(r"\((Reporting|Bloomberg|With assistance)[^)]*\)", " ", text or "")
    return [x.strip() for x in _re.split(r"(?<=[.!?])\s+(?=[A-Z\"'])", text or "") if 40 <= len(x.strip()) <= 320]


INDIA_WORDS = ("india", "indian", "rbi", "sebi", "centre", "union", "modi", "lok sabha", "rajya sabha",
               "supreme court", "isro", "drdo", "rupee", "crore", "lakh", "delhi", "mumbai", "state", "gst",
               "ministry", "minister", "pib", "niti", "iit", "iim")


GLOBAL_WORDS = ("war", "ceasefire", "summit", "election", "president", "prime minister", "nato", "g20",
                "g7", "brics", "sco", "quad", "united nations", " un ", "fed ", "federal reserve", "ecb",
                "opec", "oil", "imf", "world bank", "wto", "tariff", "sanction", "treaty", "climate", "cop3",
                "earthquake", "missile", "nuclear", "china", "russia", "ukraine", "iran", "israel", "gaza",
                "pakistan", "trump", "xi ", "putin", "world cup", "olympic", "openai", " ai ")


def auto_groups(pool):
    """Cluster headlines from different papers about the same event; rank by coverage and topic."""
    clusters = []
    for i, it in enumerate(pool):
        title = it["title"].lower()
        text = f'{title} {it.get("desc", "").lower()}'
        if any(w in title for w in SKIP_WORDS) or it.get("beat") == "markets" or "(bloomberg)" in text:
            continue
        if not any(w in text for w in INDIA_WORDS + GLOBAL_WORDS):
            continue
        w = _words(it["title"] + " " + it.get("desc", "")[:120])
        for c in clusters:
            if len(w & c["w"]) / max(1, len(w | c["w"])) >= 0.22:
                c["items"].append(i)
                c["w"] |= w
                break
        else:
            clusters.append({"items": [i], "w": w})
    pri = {"banking": 9, "economy": 9, "business": 7, "polity": 7, "schemes": 6, "international": 6,
           "defence": 5, "scitech": 5, "environment": 4, "indices": 4, "appointments": 3, "sports": 3}

    def score(c):
        papers = {pool[i]["source"] for i in c["items"]}
        it = pool[c["items"][0]]
        text = f' {it["title"]} {it.get("desc", "")} '.lower()
        india = 4 if any(w in text for w in INDIA_WORDS) else 0
        world = 3 if any(w in text for w in GLOBAL_WORDS) else 0
        return len(papers) * 10 + pri.get(_cat(it["title"], it.get("beat", "")), 2) + india + world

    clusters.sort(key=score, reverse=True)
    out, n_india, n_world = [], 0, 0
    for c in clusters:
        it = pool[c["items"][0]]
        text = f' {it["title"]} {it.get("desc", "")} '.lower()
        is_world = any(w in text for w in GLOBAL_WORDS) or it.get("beat") in ("world", "international")
        if is_world and n_world >= 9 or not is_world and n_india >= 11:
            continue
        n_world += is_world
        n_india += not is_world
        papers, idx = set(), []
        for i in c["items"]:
            if pool[i]["source"] not in papers:
                papers.add(pool[i]["source"])
                idx.append(i)
        if idx:
            out.append(idx[:4])
        if len(out) >= 20:
            break
    return out


def auto_story(g, pool, texts):
    """A plain story made from the papers' headlines and opening paragraphs, no AI."""
    main = pool[g[0]]
    body = texts.get(g[0], ("", ""))[1]
    sents = _sentences(body) or _sentences(main.get("desc", "")) or [main.get("desc", "") or main["title"]]
    summary = " ".join(sents[:2])[:420]
    pts = []
    for i in g[1:]:
        other = _sentences(texts.get(i, ("", ""))[1])[:1] or ([pool[i]["desc"]] if pool[i].get("desc") else [])
        if other:
            pts.append(f'{pool[i]["source"]}: {other[0][:260]}')
    rest = [x for x in sents[2:] if any(ch.isdigit() for ch in x)] + sents[2:]
    for x in rest:
        if len(pts) >= 5:
            break
        if x not in pts:
            pts.append(x[:260])
    cat = _cat(main["title"] + " " + main.get("desc", ""), main.get("beat", ""))
    return {
        "date": min((parse_time(main.get("time", "")) or NOW).date().isoformat(), TODAY),
        "headline": main["title"].strip()[:140],
        "category": cat,
        "exams": EXAMS_FOR.get(cat, ["interview"]),
        "importance": 3 if len(g) >= 3 else 2 if len(g) == 2 else 1,
        "summary": summary,
        "pointers": pts[:5] or [main.get("desc", "")[:260]],
        "examAngle": "",
        "interviewQ": None,
        "upsc": None,
        "keyTerms": [],
        "quiz": None,
        "sources": [{"name": pool[i]["source"], "url": pool[i]["url"]} for i in g][:5],
        "yearDefining": False,
        "auto": True,
    }


SKIP_BEATS = ("editorials", "opinion")

LINK_RULES = """Below is every story on the site from the last few months, one per line as number|date|headline.
Group stories that are part of the same developing story, where a later story is a direct continuation,
follow-up or consequence of an earlier one: each step of a trade deal, successive RBI policy moves,
stages of a war and its ceasefire, a bill moving through Parliament, an election from campaign to result,
a court case from hearing to verdict. Only link stories that are directly connected, not ones that just
share a topic. Each group needs at least 2 stories; a story belongs to at most one group. Give each group
a short title (3-7 words) naming the thread, e.g. "India-US trade pact" or "RBI rate cycle 2026".
Long-running conflicts each get one thread that collects every story about them, using these exact
titles when they apply: "Israel-Gaza war", "Russia-Ukraine war", "US-Iran war and Hormuz",
"Sudan civil war". Add a similar thread for any other war or crisis that runs over several weeks.
Reply with JSON: {"threads":[{"title":"...","items":[numbers]}]}"""


def link_threads():
    """Ask the AI which stories continue each other; write data/threads.json (headlines, not ids)."""
    cutoff = (NOW.date() - dt.timedelta(days=400)).isoformat()
    rows = []
    for f in sorted((ROOT / "data").glob("news-*.json")) + sorted((ROOT / "data" / "daily").glob("*.json")):
        try:
            for s in json.load(open(f)).get("stories", []):
                if s.get("headline") and s.get("date", "") >= cutoff and not s.get("auto"):
                    rows.append((s["date"], s["headline"]))
        except Exception:
            pass
    rows = sorted(set(rows))[-400:]
    if len(rows) < 4:
        return
    tf = ROOT / "data" / "threads.json"
    old = json.load(open(tf)).get("threads", []) if tf.exists() else []
    inwin = {h for _, h in rows}
    keep = [t for t in old if not any(h in inwin for h in t.get("headlines", []))]  # threads now out of the window
    print(f"Linking {len(rows)} stories into timelines...")
    res = ask(AUDIENCE, LINK_RULES + "\n\n" + "\n".join(f"{i}|{d}|{h}" for i, (d, h) in enumerate(rows)))
    if not res or not isinstance(res.get("threads"), list):
        print("  no timeline reply; keeping the old timelines")
        return
    new, used = [], set()
    for t in res["threads"]:
        idx = []
        for i in (t.get("items") or []) if isinstance(t, dict) else []:
            try:
                i = int(i)
            except Exception:
                continue
            if 0 <= i < len(rows) and i not in used and i not in idx:
                idx.append(i)
        if len(idx) >= 2:
            used.update(idx)
            new.append({"title": str(t.get("title") or "")[:60], "headlines": [rows[i][1] for i in sorted(idx)]})
    tf.write_text(json.dumps({"threads": keep + new}, ensure_ascii=False, indent=1))
    print(f"  {len(new)} timelines linking {len(used)} stories")


def main():
    if os.environ.get("SKIP_IF_DONE") and OUT.exists():
        try:
            done = [x for x in json.load(open(OUT)).get("stories", []) if not x.get("auto")]
        except Exception:
            done = []
        if len(done) >= 12:
            print(f"Today's stories are already written ({len(done)}); this backup run only refreshes the wire")
            return
    wire = json.load(open(ROOT / "docs" / "data" / "wire.json"))
    items = [it for it in wire.get("items", []) if it.get("beat") not in SKIP_BEATS]
    window = NOW - dt.timedelta(hours=36)
    pool = [it for it in items if (parse_time(it.get("time", "")) or NOW) >= window][:420 if BIG else 260]
    if len(pool) < 15:
        raise SystemExit(f"Only {len(pool)} recent wire items; the RSS fetch probably failed")
    if os.environ.get("GEMINI_API_KEY"):
        MODELS[:] = gemini_models()
        if not MODELS:
            raise SystemExit("No usable Gemini model for this key")
    print(f"{len(pool)} wire items from the last 36 h; AI: {MODELS[0]}")

    lines = [f'{i}|{it["source"]}|{it["title"][:120]}'
             + (f' — {it["desc"][:160]}' if BIG and it.get("desc") else "") for i, it in enumerate(pool)]
    seen = covered_headlines(days=4)[-60:]

    print("Picking stories...")
    picked = ask(
        AUDIENCE,
        f"Now: {NOW:%Y-%m-%d %H:%M} IST.\n\n{PICK_RULES}\n\n"
        'Reply with JSON: {"groups":[{"topic":"short label","items":[item numbers]}]}\n\n'
        "Already covered:\n" + ("\n".join(h[:90] for h in seen) or "(nothing)")
        + "\n\nWire items (number|paper|headline):\n" + "\n".join(lines),
        max_out=None if BIG else 1500,
    )
    ai = bool(picked and isinstance(picked.get("groups"), list))
    if not ai:
        print("  No AI available: building today's stories from the papers' own text")
        picked = {"groups": [{"items": g} for g in auto_groups(pool)]}
    groups = []
    for g in picked["groups"]:
        idx = []
        for i in (g.get("items") or []) if isinstance(g, dict) else []:
            try:
                i = int(i)
            except Exception:
                continue
            if 0 <= i < len(pool) and i not in idx:
                idx.append(i)
        if idx:
            groups.append(idx[:5 if BIG else 4])
    groups = groups[:30 if BIG else 16]
    print(f"  {len(groups)} stories picked")

    need = sorted({i for g in groups for i in g})

    def fetch(i):
        try:
            _, published, body = read(pool[i]["url"])
            return i, published, body
        except Exception:
            return i, "", ""

    with ThreadPoolExecutor(8) as ex:
        texts = {i: (p, b) for i, p, b in ex.map(fetch, need)}
    print(f"  read {sum(1 for p, b in texts.values() if b)}/{len(need)} articles")

    existing = []
    if OUT.exists():
        try:
            existing = json.load(open(OUT)).get("stories", [])
        except Exception:
            pass
    if ai:
        dropped = [s for s in existing if s.get("auto")]
        existing = [s for s in existing if not s.get("auto")]
        if dropped:
            print(f"  replacing {len(dropped)} auto-built stories from an earlier run")
    else:
        existing = [s for s in existing if not s.get("auto")] if not any(not s.get("auto") for s in existing) else existing
    have = {s["headline"].lower() for s in existing}
    stories = list(existing)
    year_new = []

    print("Writing stories...")
    # Free Gemini allows ~20 requests a day per model, so stories are written and
    # fact-checked BATCH at a time; that keeps a whole day on the strongest model.
    BATCH = 5 if BIG else 1

    def parts_for(g, chars):
        share = chars // len(g)
        out = []
        for i in g:
            it = pool[i]
            published, body = texts[i]
            out.append(f'--- {it["source"]} | {published[:10] or it.get("time", "")[:10]}\n'
                       f'Headline: {it["title"]}\nBlurb: {it.get("desc", "")[:300]}\n'
                       f'Article: {body[:share] or "(not available; use the headline and blurb only)"}')
        return "\n\n".join(out)

    EDITOR = ("You are the desk editor. Check every fact, number, name and date in each draft against its articles. "
              "Remove or correct anything the articles do not support. Make sure each quiz has exactly one correct option "
              "and that 'answer' points to it. Make headlines sharp and specific, keep pointers to concrete facts, and cut "
              "filler and AI-sounding phrases. Keep the same JSON shape and keys.")

    def by_group(reply, keys):
        """Map a batch reply {"stories":[...]} back to group numbers."""
        got = (reply or {}).get("stories") if isinstance(reply, dict) else None
        if not isinstance(got, list):
            return {}
        out = {}
        for pos, st_ in enumerate(got):
            if not isinstance(st_, dict):
                continue
            k = st_.pop("group", None)
            try:
                k = int(k)
            except Exception:
                k = keys[pos] if len(got) == len(keys) and pos < len(keys) else None
            if k in keys and k not in out:
                c = clean_story(st_)
                if c:
                    out[k] = c
        return out

    def write_one(g):
        return clean_story(ask(
            AUDIENCE,
            f"Today is {TODAY} (IST).\n\n{WRITE_RULES}\n\n"
            f"Reply with one JSON object in exactly this shape:\n{STORY_SHAPE}\n\n"
            "Reports of the same event from different papers:\n\n" + parts_for(g, ARTICLE_CHARS),
        ))

    def write_batch(batch):
        if len(batch) == 1:
            n, g = batch[0]
            st_ = write_one(g)
            return {n: st_} if st_ else {}
        keys = [n for n, _ in batch]
        chars = max(8000, min(ARTICLE_CHARS, 110000 // len(batch)))
        blocks = "\n\n".join(f"=== Group {n} ===\n{parts_for(g, chars)}" for n, g in batch)
        reply = ask(
            AUDIENCE,
            f"Today is {TODAY} (IST).\n\n{WRITE_RULES}\n\n"
            f"There are {len(batch)} groups below, each covering one event. Write one story per group, using only that "
            "group's articles. Reply with JSON: {\"stories\":[...]} holding one object per group, in group order, each in "
            f"exactly this shape plus a \"group\" key with the group number:\n{STORY_SHAPE}\n\n" + blocks,
            max_out=min(8000 * len(batch), 32000),
        )
        return by_group(reply, keys)

    def edit_batch(batch, drafts):
        todo = [(n, g) for n, g in batch if n in drafts]
        if not todo or not BIG:
            return {}
        keys = [n for n, _ in todo]
        chars = max(8000, min(ARTICLE_CHARS, 110000 // len(todo)))
        blocks = "\n\n".join(
            f"=== Group {n} ===\nDraft:\n{json.dumps(drafts[n], ensure_ascii=False)}\n\nArticles:\n{parts_for(g, chars)}"
            for n, g in todo)
        reply = ask(
            AUDIENCE,
            f"Today is {TODAY} (IST). {EDITOR}\n\n{WRITE_RULES}\n\n"
            "Reply with JSON: {\"stories\":[...]} holding the corrected story for every group, in group order, each with a "
            "\"group\" key with the group number.\n\n" + blocks,
            max_out=min(8000 * len(todo), 32000),
        )
        return by_group(reply, keys)

    numbered = list(enumerate(groups, 1))
    for b0 in range(0, len(numbered), BATCH):
        batch = numbered[b0:b0 + BATCH]
        drafts = write_batch(batch) if ai else {}
        missing = [n for n, _ in batch if n not in drafts]
        if ai and missing and len(batch) > 1:
            print(f"  batch {b0 // BATCH + 1}: {len(missing)} stories missing, writing them one by one")
            for n, g in batch:
                if n in missing:
                    st_ = write_one(g)
                    if st_:
                        drafts[n] = st_
        checked = edit_batch(batch, drafts)
        if drafts and BIG and len(checked) < len(drafts):
            print(f"  batch {b0 // BATCH + 1}: editor checked {len(checked)}/{len(drafts)}, keeping drafts for the rest")
        for n, g in batch:
            story = drafts.get(n)
            if story and n in checked:
                checked[n]["yearDefining"] = story.get("yearDefining", False) or checked[n].get("yearDefining", False)
                story = checked[n]
            if not story:
                story = auto_story(g, pool, texts)
            if not story["summary"] or story["headline"].lower() in have:
                print(f"  story {n}: skipped")
                continue
            story["sources"] = [{"name": pool[i]["source"], "url": pool[i]["url"]}
                                for i in g if texts[i][1] or len(g) == 1 or "news.google.com" in pool[i]["url"]][:6] or \
                               [{"name": pool[g[0]]["source"], "url": pool[g[0]]["url"]}]
            if story.pop("yearDefining", False):
                year_new.append(story["headline"])
            story["id"] = f"d{TODAY.replace('-', '')}-{len(stories) + 1:03d}"
            stories.append(story)
            have.add(story["headline"].lower())
            print(f"  story {n}{'' if n in checked else ' (unchecked)'}: {story['headline']}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"stories": stories}, ensure_ascii=False, indent=1))
    added = len(stories) - len(existing)
    print(f"Wrote {OUT.relative_to(ROOT)}: {added} new, {len(stories)} total")

    if year_new:
        yp = ROOT / "data" / "year.json"
        year = json.load(open(yp))
        key = "headlines" if TODAY[:4] == "2026" else f"headlines-{TODAY[:4]}"  # 30 picks per year
        heads = year.setdefault(key, [])
        for h in year_new[:2]:
            if h not in heads and len(heads) < 30:
                heads.append(h)
                print(f"  added to year list: {h}")
        yp.write_text(json.dumps(year, ensure_ascii=False, indent=1))

    if ai or BIG:
        try:
            link_threads()
        except Exception as e:
            print(f"  timeline linking failed: {e}")

    if added == 0:
        raise SystemExit("No new stories were written")


if __name__ == "__main__":
    main()

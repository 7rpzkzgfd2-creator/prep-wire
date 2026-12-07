"""Pull the latest headlines from public RSS feeds into docs/data/wire.json.
No summaries here: this is the raw wire. Summaries come from the daily digest."""
import json, re, sys, html, urllib.request, urllib.error, datetime as dt
from email.utils import parsedate_to_datetime
import xml.etree.ElementTree as ET
from pathlib import Path

FEEDS = [
    ("The Hindu", "national", "https://www.thehindu.com/news/national/feeder/default.rss"),
    ("The Hindu", "economy", "https://www.thehindu.com/business/Economy/feeder/default.rss"),
    ("The Hindu", "scitech", "https://www.thehindu.com/sci-tech/feeder/default.rss"),
    ("The Hindu", "sports", "https://www.thehindu.com/sport/feeder/default.rss"),
    ("Indian Express", "explained", "https://indianexpress.com/section/explained/feed/"),
    ("Indian Express", "national", "https://indianexpress.com/section/india/feed/"),
    ("Mint", "economy", "https://www.livemint.com/rss/economy"),
    ("Economic Times", "business", "https://economictimes.indiatimes.com/rssfeedsdefault.cms"),
    ("PIB", "government", "https://www.pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3"),
    ("BBC", "international", "https://feeds.bbci.co.uk/news/world/rss.xml"),
]
_cfg = Path(__file__).resolve().parent.parent / "data" / "feeds.json"
if _cfg.exists():
    try:
        FEEDS = [(f["source"], f["beat"], f["url"]) for f in json.load(open(_cfg))["feeds"]]
    except Exception:
        pass
TAG = re.compile(r"<[^>]+>")

def clean(s):
    return re.sub(r"\s+", " ", html.unescape(TAG.sub("", s or ""))).strip()

def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (news study site wire)"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read()

IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
FETCHED = dt.datetime.now(IST).isoformat(timespec="minutes")
GN_TAIL = re.compile(r"\s+-\s+[^-]{2,60}$")  # Google News adds " - Paper name" to titles

import threading, time
_gn_lock = threading.Lock()

def fetch_gnews(url):
    """Google News throttles bursts, so its feeds go one at a time, spaced out, with retries."""
    with _gn_lock:
        for attempt in range(4):
            time.sleep(2 + attempt * 6)
            try:
                return fetch(url)
            except urllib.error.HTTPError as e:
                if e.code != 429 or attempt == 3:
                    raise

def read_feed(feed):
    src, beat, url = feed
    out = []
    gnews = "news.google.com" in url
    root = ET.fromstring(fetch_gnews(url) if gnews else fetch(url))
    for it in root.iter("item"):
        title = clean(it.findtext("title"))
        if gnews:
            title = GN_TAIL.sub("", title)
        link = (it.findtext("link") or "").strip()
        pub = (it.findtext("pubDate") or "").strip()
        try:
            try:
                when = parsedate_to_datetime(pub)
            except Exception:
                when = dt.datetime.fromisoformat(pub)  # Times of India uses ISO 8601
            if when.tzinfo is None:  # RBI and some Indian feeds give IST without a zone
                when = when.replace(tzinfo=IST)
            when_s = when.astimezone(IST).isoformat(timespec="minutes")
        except Exception:
            when_s = FETCHED  # PIB gives no dates; its feed only carries the latest releases
        desc = "" if gnews else clean(it.findtext("description"))[:240]
        if title and link.startswith("http"):
            out.append({"source": src, "beat": beat, "title": title, "url": link, "time": when_s, "desc": desc})
        if len(out) >= 12:
            break
    return out

items, ok, failed = [], [], []
from concurrent.futures import ThreadPoolExecutor
def _safe(feed):
    try:
        return feed, read_feed(feed), None
    except Exception as e:
        return feed, [], e
with ThreadPoolExecutor(12) as ex:
    for (src, beat, url), got, err in ex.map(_safe, FEEDS):
        if err is None:
            items += got
            ok.append(src + " " + beat)
        else:
            failed.append(f"{src} {beat}: {type(err).__name__}")

seen, uniq = set(), []
newest = sorted(items, key=lambda x: x["time"] or "", reverse=True)
# every feed keeps its 3 latest items, so slower sources (RBI, LiveLaw, Mongabay) are never squeezed out
keep, per = [], {}
for it in newest:
    f = (it["source"], it["beat"])
    if per.get(f, 0) < 3:
        per[f] = per.get(f, 0) + 1
        keep.append(it)
for it in keep + newest:
    k = re.sub(r"\W+", "", it["title"].lower())[:60]
    if k not in seen:
        seen.add(k); uniq.append(it)
uniq = sorted(uniq[:450], key=lambda x: x["time"] or "", reverse=True)

out = Path(__file__).resolve().parent.parent / "docs" / "data" / "wire.json"
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).isoformat(timespec="minutes")
json.dump({"fetched": now, "feeds_ok": ok, "feeds_failed": failed, "items": uniq[:450]}, open(out, "w"), ensure_ascii=False, indent=0)
print(f"{len(uniq[:450])} headlines, ok={len(ok)}, failed={failed}")

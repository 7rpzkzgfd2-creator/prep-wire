"""Pull the latest headlines from public RSS feeds into docs/data/wire.json.
No summaries here: this is the raw wire. Summaries come from the daily digest."""
import json, re, sys, html, urllib.request, datetime as dt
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

items, ok, failed = [], [], []
for src, beat, url in FEEDS:
    try:
        root = ET.fromstring(fetch(url))
        n = 0
        for it in root.iter("item"):
            title = clean(it.findtext("title"))
            link = (it.findtext("link") or "").strip()
            pub = it.findtext("pubDate")
            try:
                when = parsedate_to_datetime(pub).astimezone(dt.timezone(dt.timedelta(hours=5, minutes=30)))
                when_s = when.isoformat(timespec="minutes")
            except Exception:
                when_s = None
            desc = clean(it.findtext("description"))[:240]
            if title and link.startswith("http"):
                items.append({"source": src, "beat": beat, "title": title, "url": link, "time": when_s, "desc": desc})
                n += 1
            if n >= 12:
                break
        ok.append(src + " " + beat)
    except Exception as e:
        failed.append(f"{src} {beat}: {type(e).__name__}")

seen, uniq = set(), []
for it in sorted(items, key=lambda x: x["time"] or "", reverse=True):
    k = re.sub(r"\W+", "", it["title"].lower())[:60]
    if k not in seen:
        seen.add(k); uniq.append(it)

out = Path(__file__).resolve().parent.parent / "docs" / "data" / "wire.json"
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).isoformat(timespec="minutes")
json.dump({"fetched": now, "feeds_ok": ok, "feeds_failed": failed, "items": uniq[:260]}, open(out, "w"), ensure_ascii=False, indent=0)
print(f"{len(uniq[:260])} headlines, ok={len(ok)}, failed={failed}")

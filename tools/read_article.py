"""Print the headline, date and body text of a news article URL (The Hindu, IE, TOI, Mint, ET, PIB...).
Uses the page's NewsArticle JSON-LD when present, else falls back to long <p> blocks.
Usage: python3 tools/read_article.py URL [URL ...]"""
import json, re, sys, html, urllib.request

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36"

def grab(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en-IN,en;q=0.9"})
    return urllib.request.urlopen(req, timeout=20).read().decode("utf8", "ignore")

def ld_items(page):
    for blob in re.findall(r'<script[^>]+application/ld\+json[^>]*>(.*?)</script>', page, re.S):
        try:
            data = json.loads(blob.strip())
        except Exception:
            continue
        stack = data if isinstance(data, list) else [data]
        while stack:
            d = stack.pop()
            if isinstance(d, dict):
                if "@graph" in d:
                    stack.extend(d["@graph"])
                yield d

def read(url):
    page = grab(url)
    for d in ld_items(page):
        t = d.get("@type")
        t = t if isinstance(t, list) else [t]
        if any(x in ("NewsArticle", "Article", "ReportageNewsArticle", "AnalysisNewsArticle") for x in t) and d.get("articleBody"):
            body = html.unescape(re.sub(r"<[^>]+>", " ", d["articleBody"]))
            return d.get("headline", ""), d.get("datePublished", ""), re.sub(r"\s+", " ", body).strip()
    paras = [html.unescape(re.sub(r"<[^>]+>", "", p)).strip() for p in re.findall(r"<p[^>]*>(.*?)</p>", page, re.S)]
    paras = [p for p in paras if len(p) > 90 and "{" not in p and "subscription" not in p.lower()]
    title = html.unescape(re.sub(r"<[^>]+>", "", (re.search(r"<title>(.*?)</title>", page, re.S) or [None, ""])[1])).strip()
    return title, "", " ".join(paras)

if __name__ == "__main__":
  for u in sys.argv[1:]:
    try:
        h, d, b = read(u)
        print(f"== {h}\n   {d}\n   {u}\n{b[:4000]}\n")
    except Exception as e:
        print(f"== FAILED {u}: {e}\n")

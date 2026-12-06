# Prep Wire daily refresh (cloud)

You are refreshing **Prep Wire**, a news study site for Indian students preparing for SNAP (Symbiosis GE-PI), XAT, MBA interviews (IIM/XLRI GD-PI-WAT) and UPSC.

- This repository is the whole project.
- `docs/` is the website. GitHub Pages deploys it automatically on every push to `main`: https://7rpzkzgfd2-creator.github.io/prep-wire/
- Nobody is watching this run, so work without asking questions.
- Run every command from the repository root.
- "Today" means today's date in India: `TZ=Asia/Kolkata date +%F`.

## 1. Pull the wire

```bash
python3 tools/fetch_wire.py
```

This writes `docs/data/wire.json`: fresh headlines with links from about 33 RSS feeds. The feeds come from The Hindu, Indian Express, Times of India, Mint, Economic Times, Hindu BusinessLine and PIB, and these papers are the only primary sources.

Check the result before going on:

- **If it reports most feeds failed:** retry once.
- **If it still fails:** go to step 4 and report it. The network is probably blocked.

Web search and fetch tools are often blocked by these papers, so read articles with the helper:

```bash
python3 tools/read_article.py URL1 URL2 ...
```

It prints each article's headline, publish time and body text.

## 2. Choose the day's stories

From wire items published in the last ~30 hours (older items can be second sources), pick **10 to 16 stories** that a SNAP GE-PI, XAT, interview or UPSC candidate could be asked about. Favour, in this order:

- Economy and RBI, budget, inflation, GDP, trade deals and tariffs
- Big business: M&A, IPOs, CEO changes, SEBI/RBI regulation
- Polity: Parliament, Supreme Court rulings, elections
- Government schemes
- International relations and summits
- Defence, science, space and AI
- Environment
- Reports and indices with India's rank
- Awards, appointments and sport results

Skip:

- Crime and accidents
- Local civic news
- Celebrity news
- Gadget launches
- Market tick-by-tick
- Opinion pieces with no news in them

Don't repeat a story already in `data/news-*.json` or `data/daily/*.json` unless something new happened. If something did, write it as the new development.

**Same story, several papers:** group wire items that report the same event, often 2 to 5 papers. Read the articles from at least two of them where they exist. Write one combined story from all of them and list every paper in `sources`. Where papers differ on a number or detail, always add one pointer that says so, e.g. "Mint puts the deal at Rs 2,100 crore; ET reports Rs 2,140 crore".

## 3. Write `data/daily/<today>.json`

```json
{"stories":[{
 "id": "d-001",
 "date": "YYYY-MM-DD",
 "headline": "sentence-case newspaper headline, max ~12 words",
 "category": "economy",
 "exams": ["interview","upsc"],
 "importance": 2,
 "summary": "2-3 plain sentences: what happened and why it matters",
 "pointers": ["4-6 crisp facts: numbers, names, dates, places"],
 "examAngle": "one sentence on how it could be asked",
 "interviewQ": "a likely interview or GD question, or null",
 "upsc": "GS paper + syllabus link, e.g. 'GS3: Indian economy - monetary policy', or null",
 "keyTerms": [{"term":"...","meaning":"short definition"}],
 "quiz": {"q":"MCQ","options":["a","b","c","d"],"answer":0,"explain":"one line"},
 "sources": [{"name":"The Hindu","url":"https://..."},{"name":"Mint","url":"https://..."}]
}]}
```

Field rules:

| Field | Rule |
|---|---|
| `date` | When it happened or was reported. Never later than today; an upcoming hearing is dated the day it was announced. |
| `category` | One of: economy, business, banking, polity, schemes, international, defence, scitech, environment, sports, awards, appointments, books, indices, places |
| `exams` | A subset of snap, xat, interview, upsc, chosen where genuinely useful |
| `importance` | Integer from 1 to 3; 3 means must know |
| `quiz.answer` | Integer from 0 to 3 |
| `keyTerms` | 0 to 2 items |
| `sources` | Up to 5 papers |

Write like a sharp human editor:

- Use plain verbs and concrete numbers.
- Don't use "pivotal", "crucial", "landscape", "underscores", "testament", "delve" or "boasts".
- No "not just X but Y" constructions.
- No emoji.
- Never write the abbreviation "CA"; say "current affairs".
- Only state facts the articles support.

If today's file already exists, add to it rather than replacing good stories. Then validate it:

```bash
python3 -c "import json;json.load(open('data/daily/'+__import__('subprocess').check_output(['date','+%F'],env={'TZ':'Asia/Kolkata'}).decode().strip()+'.json'))"
```

If a story is clearly one of the biggest of the year (a war, a major election, a budget, a landmark law, a big RBI move, a World Cup), add its exact headline to `data/year.json` under `"headlines"`. Keep that list under 30 entries.

## 4. Build

```bash
python3 tools/build.py
```

It merges everything into `docs/data/stories.json`, attaches matching wire links as extra sources and bumps the cache version in `docs/index.html`. Fix any file it reports as skipped.

## 5. Commit and push to main

```bash
git add -A
git -c user.name="Prep Wire bot" -c user.email="prepwire@users.noreply.github.com" commit -m "Daily refresh $(TZ=Asia/Kolkata date +%F)"
git push origin HEAD:main
```

Push straight to `main`: the Pages deploy only runs from `main`.

- **If the push is rejected because main moved:** run `git pull --rebase origin main`, then push again.
- **If pushing to main is not allowed at all:** say so plainly in the report. Don't open a pull request as a workaround.

## 6. Report

End with three lines:

1. How many stories were added, with the top three headlines.
2. Which papers were used.
3. Anything that failed: wire, articles, build or push.

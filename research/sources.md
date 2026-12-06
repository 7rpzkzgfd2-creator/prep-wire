# Sources for a current affairs site (SNAP, XAT, IIM/XLRI GD-PI-WAT, UPSC)

Researched and feed-tested on 6 December 2026.

## What the prep world actually recommends

UPSC guidance is close to unanimous. Coaching blogs (Vajiram & Ravi, Career Launcher, Physics Wallah, Testbook, Byju's) name The Hindu and The Indian Express as the two papers to read, and most of them add that picking one and sticking with it matters more than which one you pick. Career Launcher calls them "the two best and most recommended newspapers" for UPSC. Vajiram & Ravi singles out The Hindu's editorial, business and science pages and credits the Indian Express for investigative work and policy analysis. It also names the Economic Times for fiscal and monetary policy, the Budget and the Economic Survey.

The usual UPSC supplements are PIB, for scheme details and official figures straight from ministries, and Down To Earth, the Centre for Science and Environment's fortnightly, for environment and ecology. Drishti IAS runs a whole PIB current affairs product, and Byju's describes PIB as one of the most important sources for the exam because it carries the government's own account of policies and schemes. Sanskriti IAS notes that a lot of prelims questions come straight from PIB, Down To Earth or the newspaper.

MBA prep sources lean harder on business papers. 2IIM's current affairs guide lists Indian Express, Economic Times, The Hindu and Mint as its newspapers, with Reuters and Moneycontrol for breaking news. Career Launcher's XAT GK guide points to The Hindu, Indian Express, Economic Times, Business Standard and Frontline, and says to read the editorials for depth. Careers360 says economy, business and corporate news and Indian politics are the areas MBA interviews keep returning to, and that XAT GK is roughly 12 current affairs questions out of 20. One candidate account on Board Infinity suggests Mint plus any one general daily. InsideIIM's resource guide also points to Mint's weekly editors' podcast. One of these MBA guides adds that IIM B, C, K and S are known for pressing hard on current affairs in interviews.

So in practice the split looks like this. A general daily (The Hindu or IE) covers polity, IR, society and the editorial thinking that GD, WAT and Mains essays reward. A business paper (Mint or ET, with BS as an alternative) covers the economy, companies and markets that MBA panels ask about. PIB and Down To Earth fill specific gaps.

## Ranking

1. **The Hindu.** Best for editorials, national politics and polity, international relations, science and environment. It is the default UPSC paper, and its editorials are balanced enough to borrow both sides of an argument for a GD.
2. **The Indian Express.** Best for explainers, policy analysis, editorials and its daily UPSC section. The Explained section gives the background on why something matters, which is what a WAT or a PI follow-up question needs.
3. **Mint.** Best for the economy, companies and business opinion. Short, data-led and readable, and the business paper MBA guides most often pair with a general daily.
4. **The Economic Times.** Best for markets, corporate news, industry, RBI and Budget coverage. Strongest for business GK in SNAP and XAT and for "what do you think of company X" interview questions.
5. **PIB (Press Information Bureau).** Best for government schemes, ministry announcements and official data. It is a primary source rather than a newspaper, so it is dry, but the facts are authoritative.
6. **Business Standard.** Best for economy, banking and policy. Recommended by Career Launcher for XAT. Its RSS blocks automated requests, so the site cannot pull it.
7. **Times of India.** Best for breadth: national news, environment, science and quick GK facts. Fast and wide, thin on analysis. Useful for SNAP/XAT style static and current GK, less so for UPSC Mains.
8. **Down To Earth.** Best for environment, climate, agriculture and health. The standard UPSC environment supplement. Its RSS feed is currently empty, so it cannot be pulled automatically.

Worth keeping as extras: The Hindu BusinessLine (economy and agri-business, one feed included), Hindustan Times and ThePrint (feeds work, listed below).

## Feed testing

Every feed was fetched with `curl -sL -m 15 -A "Mozilla/5.0"`, items were counted, and the newest pubDate was checked so that feeds which respond but stopped updating years ago were caught. 33 feeds made the core list in `data/feeds.json`, all updated within the last few days except where noted.

| Source | Beats in feeds.json | Items per fetch |
|---|---|---|
| The Hindu | national, world, economy, editorials, opinion (lead), science, environment, sports | 60 each |
| Indian Express | national, world, economy, editorials, explainers, environment (Explained Climate), UPSC current affairs | 200 each |
| Times of India | national, world, business, science, environment | 20 each |
| Mint | economy, companies, markets, opinion, technology | 35 each |
| Economic Times | economy, economic policy, markets, companies, world, editorials | 48 to 50 |
| PIB | government releases (English) | 20 |
| The Hindu BusinessLine | economy | 60 |

Other feeds that tested fine but were left out of the core list to keep it focused. Any of them can be added later:

- The Hindu: business, markets, technology, agri-business (`/business/agri-business/feeder/default.rss`)
- Indian Express: business, opinion columns, technology, sports, Explained Economics (`/section/explained/explained-economics/feed/`), Explained Sci-Tech (newest item 25 Nov)
- Times of India: top stories, education, sports
- Mint: news, politics, industry, science, sports
- Economic Times: top stories, industry, politics and nation, opinion, tech, science
- The Hindu BusinessLine: markets, companies, opinion
- Hindustan Times: india-news, world-news (100 items each), opinion (10)
- ThePrint: india, economy, opinion category feeds (20 each)

Notes on URL quirks: PIB's English feed needs `Reg=3&Lang=1` (`https://pib.gov.in/RssMain.aspx?ModId=6&Reg=3&Lang=1`). With `Regid=` or no region it serves Hindi. The Hindu has no working explainer feed, so IE's Explained covers that beat.

## Excluded or broken

- **Business Standard:** every `/rss/*.rss` feed returns HTTP 403.
- **Down To Earth:** `stories.rss` returns a valid channel with zero items; older URLs return 404.
- **Financial Express:** `/feed/` returns 410 and section feeds return an HTML page.
- **Reuters India:** reuters.com RSS returns 401 and the old feeds.reuters.com host no longer resolves.
- **Moneycontrol:** feeds respond, but the newest item is from April 2024.
- **Times of India opinion and Times Top10:** feeds respond with items last dated 2014 and 2022. TOI technology last updated 7 October 2026. All dropped.
- **ThePrint site-wide feed:** 403 (the category feeds work).

For the two papers without feeds (Business Standard, Down To Earth), the site could link out to their section pages instead of pulling headlines.

## Citations

- Vajiram & Ravi, best newspaper for UPSC: https://vajiramandravi.com/upsc-exam/best-newspaper-for-upsc/
- Career Launcher, how to read newspapers for UPSC: https://careerlauncher.com/upsc/how-to-read-newspapers-for-upsc
- Career Launcher, XAT GK preparation: https://careerlauncher.com/center/blog/how-to-prepare-for-xavier-aptitude-test-(xat)-general-knowledge-section-12834
- 2IIM, ways to prepare for current affairs: https://online.2iim.com/cat-exam/blogs/uncategorized/5-ways-to-prepare-for-current-affairs/
- Physics Wallah, best newspaper for UPSC: https://www.pw.live/upsc/exams/best-newspaper-for-upsc-exam
- Drishti IAS, PIB current affairs: https://www.drishtiias.com/pib-current-affairs
- Byju's, Best of PIB: https://byjus.com/free-ias-prep/best-of-pib/page/121
- Sanskriti IAS, government schemes (on PIB and Down To Earth as question sources): https://www.sanskritiias.com/current-affairs/category/government-schemes-40/2
- Adda247, Down To Earth for UPSC: https://www.adda247.com/upsc-exam/down-to-earth-magazine-july-2022-part-1-important-environmental-current-affairs-for-upsc/
- InsideIIM, GK and current affairs resource guide: https://insideiim.com/ultimate-resource-guide-gk-current-affair
- Careers360, current affairs for MBA exams: https://bschool.careers360.com/articles/current-affairs-for-mba-exam
- Careers360, XAT GK preparation: https://www.careers360.com/mba/articles/xat-gk-preparation-2027-1
- Board Infinity, current affairs for interview preparation: https://discuss.boardinfinity.com/t/current-affairs-for-interview-preparation/15260
- Testbook, how to read newspaper for UPSC: https://testbook.com/ias-preparation/how-to-read-newspaper-for-upsc

Caveat: most of these are coaching or test-prep sites with something to sell, and none of them published a measured comparison. I found no IMS, TIME, Vision IAS or InsightsIAS page that names specific papers. The agreement across the rest is still strong enough to rank on.

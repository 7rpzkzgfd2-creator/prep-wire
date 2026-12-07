{
/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const nice = s => { const d = parse(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TODAY = ymd(new Date());

const GROUP = {
  money: { l: 'Money', c: '--c-money' }, india: { l: 'India', c: '--c-india' }, world: { l: 'World', c: '--c-world' },
  sci: { l: 'Science and tech', c: '--c-sci' }, earth: { l: 'Environment', c: '--c-earth' }, sport: { l: 'Sport', c: '--c-sport' },
  people: { l: 'People and awards', c: '--c-people' }, num: { l: 'Reports and indices', c: '--c-num' }
};
const CAT = {
  economy: ['Economy', 'money'], business: ['Business', 'money'], banking: ['Banking', 'money'],
  polity: ['Polity', 'india'], schemes: ['Schemes', 'india'], defence: ['Defence', 'india'],
  international: ['World', 'world'], scitech: ['Science and tech', 'sci'], environment: ['Environment', 'earth'],
  places: ['Places in news', 'earth'], sports: ['Sport', 'sport'], awards: ['Awards', 'people'],
  appointments: ['Appointments', 'people'], books: ['Books', 'people'], indices: ['Reports and indices', 'num']
};
const EXN = { snap: 'SNAP GE-PI', xat: 'XAT', interview: 'Interview', upsc: 'UPSC' };
const catOf = s => CAT[s.category] || ['News', 'money'];
const colOf = s => `var(${GROUP[catOf(s)[1]].c})`;

/* ---------- saved progress (this browser only) ---------- */
const store = (() => {
  let d = {};
  try { d = JSON.parse(localStorage.getItem('prepwire') || '{}'); } catch (e) { }
  d.rev = d.rev || {}; d.xp = d.xp || 0; d.streak = d.streak || { last: null, n: 0 }; d.best = d.best || 0;
  const save = () => { try { localStorage.setItem('prepwire', JSON.stringify(d)); } catch (e) { } };
  return { d, save };
})();
const isRev = s => !!store.d.rev[s.headline];
function touchStreak() {
  const st = store.d.streak;
  if (st.last === TODAY) return;
  st.n = st.last === ymd(addDays(new Date(), -1)) ? st.n + 1 : 1;
  st.last = TODAY;
}
function addXP(n, msg) { store.d.xp += n; touchStreak(); store.save(); updateProgress(); if (msg) toast(msg); }

/* ---------- state ---------- */
let ALL = [], META = {}, EXAMS = null, WIRE = null;
const st = { view: 'today', exam: 'all', list: [], idx: -1, sel: -1 };
const VIEWS = ['today', 'week', 'month', 'year', 'upsc', 'exams', 'quiz'];
const YEAR = new Date().getFullYear();
document.querySelectorAll('a[data-v="year"]').forEach(a => a.textContent = YEAR);
const pool = () => st.exam === 'all' ? ALL : ALL.filter(s => s.exams.includes(st.exam));
const byRank = (a, b) => b.importance - a.importance || b.exams.length - a.exams.length;

/* edition = today's stories, or the latest day that has any */
function edition() {
  const p = pool().filter(s => s.date <= TODAY);
  if (!p.length) return { date: null, list: [] };
  const date = p.some(s => s.date === TODAY) ? TODAY : p.reduce((m, s) => s.date > m ? s.date : m, '0');
  return { date, list: p.filter(s => s.date === date).sort(byRank) };
}
const inRange = days => { const from = ymd(addDays(new Date(), -(days - 1))); return pool().filter(s => s.date >= from && s.date <= TODAY); };

/* ---------- small renderers ---------- */
const exDots = s => `<span class="exdots" title="${esc(s.exams.map(e => EXN[e]).join(', '))}">${s.exams.map(e => `<i class="dot ${esc(e)}"></i>`).join('')}</span>`;
const srcLine = s => { const n = [...new Set(s.sources.map(x => x.name))]; return n.length ? `<span>${esc(n.slice(0, 2).join(', '))}${n.length > 2 ? ` +${n.length - 2}` : ''}</span>` : ''; };
const BYID = {};
const tlChip = s => s.thread ? `<span class="tlchip">Timeline · ${s.thread.ids.length}</span>` : '';
const tlItems = s => s.thread ? s.thread.ids.map(id => BYID[id]).filter(Boolean) : [];
const tlBlock = s => {
  const items = tlItems(s);
  if (items.length < 2) return '';
  return `<div class="tl"><h4>Timeline: ${esc(s.thread.title)}</h4><ol>${items.map(x => `<li class="${x === s ? 'now' : ''}"><button type="button" data-tl="${esc(x.id)}"${x === s ? ' aria-current="true"' : ''}><time>${esc(nice(x.date))}</time><span>${esc(x.headline)}</span></button></li>`).join('')}</ol></div>`;
};
const chip = s => `<span class="chip" style="--cc:${colOf(s)}">${esc(catOf(s)[0])}</span>`;
function storyCard(s, i, big) {
  const pts = (s.pointers || []).slice(0, big ? 4 : 2);
  return `<article class="story${big ? ' big' : ''}${isRev(s) ? ' done' : ''}" tabindex="0" data-i="${i}">
    <div class="meta">${s.importance === 3 ? '<span class="chip must">Must know</span>' : ''}${chip(s)}${exDots(s)}<span>${esc(nice(s.date))}</span>${srcLine(s)}${tlChip(s)}</div>
    <h3>${esc(s.headline)}</h3>
    ${big ? `<p>${esc(s.summary)}</p>` : ''}
    ${pts.length ? `<ul>${pts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    <button class="tick" type="button" data-tick="${i}" aria-label="Mark as revised">&#10003;</button>
  </article>`;
}
function paper(list) {
  if (!list.length) return emptyMsg();
  return `<div class="paper${list.length === 1 ? ' single' : ''}">${list.map((s, i) => storyCard(s, i, i === 0)).join('')}</div>`;
}
const emptyMsg = () => `<div class="empty">Nothing here for ${st.exam === 'all' ? 'this period' : esc(EXN[st.exam])} yet. Try another exam filter, or check back after tomorrow morning's refresh.</div>`;
function bars(list) {
  const c = {};
  list.forEach(s => { const g = catOf(s)[1]; c[g] = (c[g] || 0) + 1; });
  const rows = Object.entries(c).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(r => r[1]));
  return `<div class="bars">${rows.map(([g, n]) => `<div class="barrow"><span>${esc(GROUP[g].l)}</span><div class="track"><div class="fill" style="width:${(n / max) * 100}%;--cc:var(${GROUP[g].c})"></div></div><span>${n}</span></div>`).join('')}</div>`;
}

/* ---------- views ---------- */
function vToday() {
  const ed = edition();
  st.list = ed.list;
  const label = !ed.date ? 'No stories yet' : ed.date === TODAY ? "Today's edition" : `Latest edition, ${nice(ed.date)}`;
  const note = ed.date && ed.date !== TODAY ? `Today's write-up isn't in yet. The morning refresh adds it; until then here's ${nice(ed.date)}.` : 'Ranked by how likely each story is to come up. Tick a story once you can explain it without looking.';
  $('#v-today').innerHTML = `<div class="vh"><div><h2>${esc(label)}</h2><p>${esc(note)}</p></div></div>${paper(ed.list)}
    ${ed.list.length < 6 ? `<div class="vh" style="margin-top:40px"><div><h2>Earlier this week</h2></div></div>${paper(inRange(7).filter(s => s.date !== ed.date).sort(byRank).slice(0, 8))}` : ''}`;
  $('#v-today').insertAdjacentHTML('beforeend', threadsStrip());
  if (ed.list.length < 6) st.list = st.list.concat(inRange(7).filter(s => s.date !== ed.date).sort(byRank).slice(0, 8));
}
function vWeek() {
  const list = inRange(7);
  st.list = [];
  const days = [];
  for (let k = 6; k >= 0; k--) {
    const d = addDays(new Date(), -k), key = ymd(d);
    const items = list.filter(s => s.date === key).sort(byRank);
    days.push(`<div class="day${key === TODAY ? ' today' : ''}"><div class="day-h"><span>${WD[d.getDay()].slice(0, 3)}</span><b>${d.getDate()}</b></div>
      ${items.length ? items.map(s => { st.list.push(s); return `<div class="mini story-lite" tabindex="0" data-i="${st.list.length - 1}"><div class="meta">${chip(s)}${exDots(s)}</div>${esc(s.headline)}</div>`; }).join('') : '<span class="mute" style="font-size:14px">Nothing filed</span>'}</div>`);
  }
  const top = [...list].sort(byRank).slice(0, 6);
  const base = st.list.length;
  st.list = st.list.concat(top);
  $('#v-week').innerHTML = `<div class="vh"><div><h2>The last seven days</h2><p>${list.length} stories from ${nice(ymd(addDays(new Date(), -6)))} to ${nice(TODAY)}. On smaller screens the days scroll sideways.</p></div></div>
    <div class="days">${days.join('')}</div>
    <div class="vh" style="margin-top:44px"><div><h2>What the week was about</h2></div></div>${bars(list)}
    <div class="vh"><div><h2>Six to know cold</h2></div></div>${top.length ? `<div class="paper">${top.map((s, i) => storyCard(s, base + i, false)).join('')}</div>` : emptyMsg()}`;
}
let monthDay = null, monthGroup = 'all';
function vMonth() {
  const list = inRange(30);
  const start = addDays(new Date(), -29);
  const counts = {};
  list.forEach(s => counts[s.date] = (counts[s.date] || 0) + 1);
  const max = Math.max(1, ...Object.values(counts));
  let cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(w => `<div class="wd">${w}</div>`).join('');
  const lead = (start.getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) cells += '<div></div>';
  for (let k = 0; k < 30; k++) {
    const d = addDays(start, k), key = ymd(d), n = counts[key] || 0;
    cells += `<button type="button" class="cell${monthDay === key ? ' on' : ''}" data-day="${key}" data-n="${n}" style="background:color-mix(in oklab,var(--sec) ${n ? 28 + (n / max) * 72 : 0}%,var(--bg2));${n / max > .55 ? 'color:#14110a' : ''}" aria-label="${nice(key)}, ${n} stories">${d.getDate()}${n ? `<small>${n}</small>` : ''}</button>`;
  }
  let shown = monthDay ? list.filter(s => s.date === monthDay) : list;
  if (monthGroup !== 'all') shown = shown.filter(s => catOf(s)[1] === monthGroup);
  shown = [...shown].sort(monthDay ? byRank : (a, b) => b.importance - a.importance || (b.date > a.date ? 1 : -1)).slice(0, monthDay ? 40 : 24);
  st.list = shown;
  const groups = [...new Set(list.map(s => catOf(s)[1]))];
  const must = list.filter(s => s.importance === 3).length;
  $('#v-month').innerHTML = `<div class="vh"><div><h2>Thirty days at a glance</h2><p>${nice(ymd(start))} to ${nice(TODAY)}. Darker days had more worth knowing. Tap a day to see just that day.</p></div></div>
    <div class="month-wrap"><div class="cal">${cells}</div>
      <div class="month-side"><div class="stat"><b>${list.length}</b><span class="mute">stories filed in 30 days</span></div><div class="stat"><b>${must}</b><span class="mute">marked must know</span></div><div class="stat"><b>${list.filter(isRev).length}</b><span class="mute">of them revised by you</span></div></div></div>
    <div class="vh"><div><h2>${monthDay ? `Stories from ${nice(monthDay)}` : 'Biggest of the month'}</h2></div>
      <div class="seg" id="mseg"><button type="button" data-g="all" class="${monthGroup === 'all' ? 'on' : ''}">All</button>${groups.map(g => `<button type="button" data-g="${g}" class="${monthGroup === g ? 'on' : ''}">${esc(GROUP[g].l)}</button>`).join('')}${monthDay ? '<button type="button" data-clear="1">Whole month</button>' : ''}</div></div>
    ${paper(shown)}`;
}
function vYear() {
  const yr = pool().filter(s => s.date.startsWith(String(YEAR)));
  const ids = new Set(META.year || []);
  let big = yr.filter(s => ids.has(s.id));
  if (big.length < 8) big = big.concat([...yr].sort(byRank).filter(s => !ids.has(s.id)).slice(0, 12 - big.length));
  big.sort((a, b) => a.date < b.date ? -1 : 1);
  st.list = big.slice();
  const byM = {};
  yr.forEach(s => (byM[+s.date.slice(5, 7) - 1] ||= []).push(s));
  const months = Object.keys(byM).map(Number).sort((a, b) => b - a).map(m => {
    const top = byM[m].sort(byRank).slice(0, 7);
    return `<div class="mcol"><h4>${MONTHS[m]}</h4>${top.map(s => { st.list.push(s); return `<div class="mline" tabindex="0" data-i="${st.list.length - 1}"><time>${parse(s.date).getDate()}</time><span>${esc(s.headline)}</span></div>`; }).join('')}</div>`;
  }).join('');
  $('#v-year').innerHTML = `<div class="vh"><div><h2>${YEAR}, the stories that defined it</h2><p>${yr.length} stories plotted across the year. Each dot is one story, bigger means more likely to be asked. Hover to read, click to open.</p></div></div>
    <div class="timeline" id="tl"><svg id="tlsvg"></svg></div>
    <div class="vh"><div><h2>The big ones</h2><p>If you only revise one list before the exam, make it this.</p></div><div class="reel-nav"><button class="icon-btn" type="button" id="reelPrev" aria-label="Previous">&#8592;</button><button class="icon-btn" type="button" id="reelNext" aria-label="Next">&#8594;</button></div></div>
    <div class="big-reel" id="reel">${big.map((s, i) => `<article class="big-card" style="--cc:${colOf(s)}" tabindex="0" data-i="${i}"><div><div class="num">${i + 1}</div></div><div style="display:grid;gap:10px"><div class="meta">${chip(s)}${exDots(s)}<span>${esc(nice(s.date))}</span></div><h3>${esc(s.headline)}</h3><p>${esc((s.pointers || [])[0] || s.summary)}</p></div></article>`).join('')}</div>
    <div class="months">${months}</div>`;
  drawTimeline(yr);
}
let tlRO;
function drawTimeline(yr) {
  const box = $('#tl'), svg = $('#tlsvg');
  const groups = Object.keys(GROUP);
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight, L = W < 520 ? 12 : 150, R = 16, T = 18, B = 30;
    const x = d => { const t = parse(d); return L + ((t - new Date(YEAR, 0, 1)) / (new Date(YEAR + 1, 0, 1) - new Date(YEAR, 0, 1))) * (W - L - R); };
    const lane = (H - T - B) / groups.length;
    let out = '';
    groups.forEach((g, i) => {
      const y = T + lane * (i + .5);
      out += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="var(--line)"/>`;
      if (W >= 520) out += `<text x="12" y="${y + 4}">${esc(GROUP[g].l)}</text>`;
    });
    MON.forEach((m, i) => { if (W < 520 && i % 2) return; const xx = x(`${YEAR}-${pad(i + 1)}-01`); out += `<text x="${xx + 2}" y="${H - 10}">${m}</text><line x1="${xx}" x2="${xx}" y1="${T}" y2="${H - B}" stroke="var(--line)" stroke-dasharray="2 4"/>`; });
    const tx = x(TODAY);
    out += `<line x1="${tx}" x2="${tx}" y1="${T - 8}" y2="${H - B}" stroke="var(--sec)" stroke-width="2"/>`;
    const seen = {};
    yr.forEach(s => {
      const g = catOf(s)[1], gi = groups.indexOf(g), k = g + s.date.slice(0, 8) + Math.round(parse(s.date).getDate() / 4);
      const j = (seen[k] = (seen[k] || 0) + 1) - 1;
      const y = T + lane * (gi + .5) + (j % 2 ? 1 : -1) * Math.min(lane * .3, j * 5);
      const r = W < 520 ? 2 + s.importance * 1.4 : 3 + s.importance * 2.2;
      const i = ALL.indexOf(s);
      out += `<circle class="tl-dot" data-g="${i}" cx="${x(s.date)}" cy="${y}" r="${r}" fill="var(${GROUP[g].c})" fill-opacity="${.45 + s.importance * .18}"><title>${esc(nice(s.date) + ': ' + s.headline)}</title></circle>`;
    });
    svg.innerHTML = out;
  };
  tlRO?.disconnect();
  tlRO = new ResizeObserver(draw); tlRO.observe(box);
}
let gsTab = 'all';
function gsOf(s) {
  const u = (s.upsc || '').toUpperCase();
  if (/GS ?-?(4|IV)|ETHIC|ESSAY/.test(u)) return 'gs4';
  if (/GS ?-?(3|III)/.test(u)) return 'gs3';
  if (/GS ?-?(2|II)\b/.test(u)) return 'gs2';
  if (/GS ?-?(1|I)\b/.test(u)) return 'gs1';
  return 'pre';
}
function vUpsc() {
  const up = ALL.filter(s => s.exams.includes('upsc') || s.upsc);
  const ex = EXAMS?.exams?.find(e => e.id === 'upsc');
  const tabs = { all: 'Everything', pre: 'Prelims facts', gs1: 'GS1 society, history, geography', gs2: 'GS2 polity and IR', gs3: 'GS3 economy, environment, S&T', gs4: 'GS4 ethics and essay' };
  const counts = {}; up.forEach(s => counts[gsOf(s)] = (counts[gsOf(s)] || 0) + 1);
  const shown = (gsTab === 'all' ? up : up.filter(s => gsOf(s) === gsTab)).sort((a, b) => b.importance - a.importance || (b.date > a.date ? 1 : -1)).slice(0, 40);
  st.list = shown;
  $('#v-upsc').innerHTML = `<div class="vh"><div><h2>UPSC: news, mapped to the syllabus</h2><p>${esc(ex ? ex.caWeight.replace(/\bCA\b/g, 'current affairs') : 'Current affairs feeds both Prelims and Mains.')}</p></div></div>
    <div class="facts">
      <div class="fact"><b>12-16</b><span>pure current affairs questions in each Prelims paper, 2022 to 2025 (Testbook count)</span></div>
      <div class="fact"><b>~1/3</b><span>of Prelims 2026 linked to the news in some way, by Vision IAS's reading</span></div>
      <div class="fact"><b>${up.length}</b><span>stories here tagged for UPSC, each with its GS paper</span></div>
      <div class="fact"><b>12-18</b><span>months of news worth covering before Prelims; Mains rewards the issue, not the date</span></div>
    </div>
    ${ex ? `<div class="exam-grid"><div class="exam" style="--cc:var(--upsc)"><h4>What gets asked</h4><ul>${ex.whatGetsAsked.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="exam" style="--cc:var(--upsc)"><h4>How to use this section</h4><ul>${ex.strategy.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>` : ''}
    <div class="vh"><div><h2>By paper</h2></div><div class="seg" id="gseg">${Object.entries(tabs).map(([k, v]) => `<button type="button" data-gs="${k}" class="${gsTab === k ? 'on' : ''}">${esc(v)}${k !== 'all' ? ` (${counts[k] || 0})` : ''}</button>`).join('')}</div></div>
    ${shown.length ? `<div class="paper">${shown.map((s, k) => upCard(s, k)).join('')}</div>` : emptyMsg()}`;
}
const upCard = (s, i) => storyCard(s, i, false).replace('</h3>', `</h3>${s.upsc ? `<p style="color:var(--upsc);font-weight:600;font-size:14px">${esc(s.upsc)}</p>` : ''}`);
function vExams() {
  st.list = [];
  if (!EXAMS) { $('#v-exams').innerHTML = '<div class="empty">The exam guide failed to load.</div>'; return; }
  const col = { snap: '--snap', xat: '--xat', interview: '--interview', upsc: '--upsc' };
  const cats = Object.keys(EXAMS.priority);
  const lab = { economy: 'Economy', business: 'Business', banking: 'Banking and finance', polity: 'Polity', schemes: 'Schemes', international: 'International', defence: 'Defence', scitech: 'Science and tech', environment: 'Environment', sports: 'Sport', awards: 'Awards', appointments: 'Appointments', books: 'Books and authors', indices: 'Reports and indices', places: 'Places in news', static: 'Static GK' };
  const fix = t => String(t).replace(/\bCA\b/g, 'current affairs');
  $('#v-exams').innerHTML = `<div class="vh"><div><h2>What each exam actually asks</h2><p>Researched from official notices, past papers and coaching analyses. The short version: SNAP's written test has no GK at all, XAT has a 20-question GK section, interviews test whether you can reason about the news, and UPSC leans on it hardest.</p></div></div>
    <div class="exam-grid">${EXAMS.exams.map(e => `<div class="exam" style="--cc:var(${col[e.id]})">
      <div class="exam-top"><h3>${esc(e.id === 'interview' ? 'Interviews' : e.id.toUpperCase())}</h3>
      <div class="when">${esc(fix(e.date || ''))}</div>
      <p style="margin:0;font-size:15px">${esc(fix(e.pattern))}</p></div>
      <h4>How much the news counts</h4><p style="margin:0;font-size:15px">${esc(fix(e.caWeight))}</p>
      <h4>What gets asked</h4><ul>${e.whatGetsAsked.map(x => `<li>${esc(fix(x))}</li>`).join('')}</ul>
      <h4>Plan</h4><ul>${e.strategy.map(x => `<li>${esc(fix(x))}</li>`).join('')}</ul>
      ${e.sampleQuestions?.length ? `<details><summary>Real past questions (${e.sampleQuestions.length})</summary><ul style="margin-top:8px">${e.sampleQuestions.map(q => `<li>${esc(fix(q.q))} <span class="mute">${esc([q.year, fix(q.note || '')].filter(Boolean).join(', '))}</span></li>`).join('')}</ul></details>` : ''}
    </div>`).join('')}</div>
    <div class="vh"><div><h2>Where to spend your time</h2><p>0 means skip it for that exam, 3 means it comes up every year.</p></div></div>
    <div class="matrix"><table><thead><tr><th>Topic</th><th>SNAP GE-PI</th><th>XAT</th><th>Interview</th><th>UPSC</th></tr></thead><tbody>
      ${cats.map(c => `<tr><td>${esc(lab[c] || c)}</td>${['snap', 'xat', 'interview', 'upsc'].map(x => `<td style="--cc:var(${col[x]});--v:${EXAMS.priority[c][x]}">${EXAMS.priority[c][x]}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <p class="mute" style="margin-top:20px;font-size:14px">Sources: ${EXAMS.sources.slice(0, 14).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>`).join(', ')}${EXAMS.sources.length > 14 ? ` and ${EXAMS.sources.length - 14} more` : ''}.</p>`;
}

/* ---------- quiz + flashcards ---------- */
const qs = { mode: 'mcq', range: 'week', deck: [], i: 0, right: 0, done: 0, combo: 0, answered: false };
function quizPool() {
  const p = qs.range === 'today' ? edition().list : qs.range === 'week' ? inRange(7) : qs.range === 'month' ? inRange(30) : pool();
  return qs.mode === 'mcq' ? p.filter(s => s.quiz) : p;
}
function newDeck() {
  const p = quizPool().slice();
  for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  if (qs.mode === 'flash') p.sort((a, b) => isRev(a) - isRev(b));
  Object.assign(qs, { deck: p, i: 0, right: 0, done: 0, combo: 0, answered: false });
}
function vQuiz() {
  if (!qs.deck.length) newDeck();
  st.list = qs.deck;
  const s = qs.deck[qs.i];
  const ranges = { today: 'Today', week: 'This week', month: 'This month', all: 'All stories' };
  const head = `<div class="vh"><div><h2>${qs.mode === 'mcq' ? 'Rapid fire' : 'Flashcards'}</h2><p>${qs.mode === 'mcq' ? 'Every question comes from a story on this site. Streaks of right answers build a combo.' : 'Tap the card to flip it. Swipe right if you knew it (it gets marked revised), left to see it again later.'}</p></div>
    <div class="qctl"><div class="seg" id="qmode"><button type="button" data-m="mcq" class="${qs.mode === 'mcq' ? 'on' : ''}">Rapid fire</button><button type="button" data-m="flash" class="${qs.mode === 'flash' ? 'on' : ''}">Flashcards</button></div>
    <div class="seg" id="qrange">${Object.entries(ranges).map(([k, v]) => `<button type="button" data-r="${k}" class="${qs.range === k ? 'on' : ''}">${v}</button>`).join('')}</div></div></div>`;
  const side = `<div class="qside"><div class="qstats"><div class="stat"><b>${qs.right}/${qs.done}</b><span class="mute">this round</span></div><div class="stat"><b>${store.d.best}</b><span class="mute">best combo</span></div><div class="stat"><b>${store.d.xp}</b><span class="mute">XP earned</span></div><div class="stat"><b>${store.d.streak.n}</b><span class="mute">day streak</span></div></div>
    <p class="mute" style="margin:0;font-size:14px">${qs.deck.length} ${qs.mode === 'mcq' ? 'questions' : 'cards'} in this deck. XP and streaks are saved in this browser only.</p></div>`;
  let card;
  if (!s) card = `<div class="qcard"><h3>${qs.done ? `Round done: ${qs.right} out of ${qs.done}.` : 'No questions for this range yet.'}</h3><p class="mute" style="margin:0">${qs.done ? 'Shuffle a new deck or widen the range.' : 'Pick a wider range above.'}</p><div><button class="btn primary" type="button" id="qnew">New deck</button></div></div>`;
  else if (qs.mode === 'mcq') {
    const q = s.quiz;
    card = `<div class="qcard" id="qcard"><div class="meta">${chip(s)}${exDots(s)}<span>Question ${qs.i + 1} of ${qs.deck.length}</span></div><h3>${esc(q.q)}</h3>
      <div class="opts">${q.options.map((o, k) => `<button type="button" class="opt" data-o="${k}">${esc(o)}</button>`).join('')}</div>
      <div id="qexp"></div>
      <div class="qfoot"><span class="combo" id="combo">${qs.combo > 1 ? `Combo x${qs.combo}` : ''}</span><button class="btn ghost" type="button" id="qskip">${qs.answered ? 'Next' : 'Skip'}</button></div></div>`;
  } else {
    card = `<div class="flash" id="flash"><div class="flip" id="flip">
      <div class="face"><div class="meta">${chip(s)}${exDots(s)}<span>${esc(nice(s.date))}</span><span>Card ${qs.i + 1} of ${qs.deck.length}</span></div><h3>${esc(s.headline)}</h3><p class="mute" style="margin:0">What do you remember? Tap to check.</p></div>
      <div class="face b"><h3 style="font-size:26px">${esc(s.headline)}</h3><ul>${(s.pointers || []).map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
    </div></div>
    <div class="qfoot" style="margin-top:14px"><button class="btn ghost" type="button" id="fAgain">See again</button><button class="btn ghost" type="button" id="fOpen">Full story</button><button class="btn primary" type="button" id="fKnew">Knew it</button></div>`;
  }
  $('#v-quiz').innerHTML = `${head}<div class="quiz"><div>${card}</div>${side}</div>`;
}
function answer(k) {
  const s = qs.deck[qs.i]; if (!s || qs.answered) return;
  qs.answered = true; qs.done++;
  const ok = k === s.quiz.answer;
  $$('#qcard .opt').forEach((b, j) => { b.disabled = true; if (j === s.quiz.answer) b.classList.add('right'); else if (j === k) b.classList.add('wrong'); });
  if (ok) { qs.right++; qs.combo++; store.d.best = Math.max(store.d.best, qs.combo); addXP(10 + (qs.combo > 1 ? qs.combo * 2 : 0)); burst($$('#qcard .opt')[k]); }
  else { qs.combo = 0; touchStreak(); store.save(); }
  $('#qexp').innerHTML = `<div class="box"><p>${ok ? 'Right. ' : 'Not quite. '}${esc(s.quiz.explain || '')} <a href="#" data-openq="1">Read the story</a></p></div>`;
  $('#combo').textContent = qs.combo > 1 ? `Combo x${qs.combo}` : '';
  $('#qskip').textContent = 'Next';
  const stat = $('.qstats .stat b'); if (stat) stat.textContent = `${qs.right}/${qs.done}`;
}
function nextCard(knew) {
  const s = qs.deck[qs.i];
  if (qs.mode === 'flash' && s) {
    if (knew) { if (!isRev(s)) { store.d.rev[s.headline] = TODAY; addXP(5); } qs.right++; }
    else qs.deck.push(s);
    qs.done++;
  }
  qs.i++; qs.answered = false;
  const go = () => { vQuiz(); bindQuiz(); };
  const el = $('#flip') || $('#qcard');
  if (el && !reduce && window.gsap) gsap.to(el, { x: knew === false ? -260 : 260, rotate: knew === false ? -8 : 8, opacity: 0, duration: .32, ease: 'power2.in', onComplete: go });
  else go();
}
function bindQuiz() {
  const flash = $('#flash');
  if (!flash) return;
  let x0 = null, dx = 0;
  const flip = $('#flip');
  flash.addEventListener('pointerdown', e => { x0 = e.clientX; dx = 0; flash.setPointerCapture(e.pointerId); });
  flash.addEventListener('pointermove', e => { if (x0 === null) return; dx = e.clientX - x0; flip.style.transition = 'none'; flip.style.translate = `${dx}px 0`; flip.style.rotate = `${dx / 30}deg`; });
  flash.addEventListener('pointerup', () => {
    flip.style.transition = ''; flip.style.translate = ''; flip.style.rotate = '';
    if (Math.abs(dx) > 90) nextCard(dx > 0); else if (Math.abs(dx) < 6) flip.classList.toggle('back');
    x0 = null;
  });
}
function burst(el) {
  if (reduce || !el) return;
  const r = el.getBoundingClientRect();
  const cols = ['--snap', '--xat', '--interview', '--upsc', '--c-sport'];
  for (let i = 0; i < 18; i++) {
    const b = document.createElement('i');
    b.className = 'burst';
    b.style.cssText = `left:${r.left + r.width * Math.random()}px;top:${r.top + r.height / 2}px;background:var(${cols[i % 5]})`;
    document.body.appendChild(b);
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 90;
    b.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 40}px) rotate(${Math.random() * 540}deg)`, opacity: 0 }], { duration: 700 + Math.random() * 400, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => b.remove();
  }
}

/* ---------- hero ---------- */
function heroSet() {
  const v = st.view, ed = edition();
  if (v === 'week') { const l = inRange(7).sort(byRank); return { list: l, label: `${l.length} stories this week` }; }
  if (v === 'month') { const l = inRange(30).sort(byRank); return { list: l, label: `${l.length} stories in 30 days` }; }
  if (v === 'year') { const ids = new Set(META.year || []); const yr = pool().filter(s => s.date.startsWith(String(YEAR))); const l = yr.filter(s => ids.has(s.id)).sort(byRank); return { list: l.length ? l : yr.slice().sort(byRank), label: `Biggest of ${YEAR}` }; }
  if (v === 'upsc') { const l = ALL.filter(s => s.exams.includes('upsc')).sort((a, b) => b.importance - a.importance || (b.date > a.date ? 1 : -1)); return { list: l, label: `${l.length} UPSC stories` }; }
  return { list: ed.list.concat(inRange(7).filter(s => s.date !== ed.date).sort(byRank).slice(0, 10)), label: ed.date ? `${ed.list.length} ${ed.list.length === 1 ? 'story' : 'stories'}${ed.date !== TODAY ? ` from ${nice(ed.date)}` : ' today'}` : '' };
}
function renderHero() {
  const ed = edition(), hs = heroSet();
  const lead = hs.list[0];
  const d = new Date();
  const must = ed.list.filter(s => s.importance === 3).length;
  const streak = store.d.streak.n && store.d.streak.last >= ymd(addDays(d, -1)) ? `<span class="chip" style="--cc:var(--ink)">${store.d.streak.n}-day streak</span>` : '';
  $('#dateline').innerHTML = `<span>${WD[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}</span>${hs.label ? `<span class="chip" style="--cc:var(--ink)">${esc(hs.label)}</span>` : ''}${must && st.view === 'today' ? `<span class="chip must">${must} must know</span>` : ''}${streak}`;
  if (!lead) { $('#leadH').textContent = 'No stories match this filter yet.'; $('#leadPts').innerHTML = ''; return; }
  $('#leadH').textContent = lead.headline;
  $('#leadPts').innerHTML = (lead.pointers || []).slice(0, 3).map(p => `<li>${esc(p)}</li>`).join('');
  globe?.setArcs(inRange(7).filter(s => s.geo));
}
function updateProgress() {
  const total = ALL.length, n = ALL.filter(isRev).length;
  $('#progressText').innerHTML = `<b>${n}</b>/${total} revised`;
  $('#ringFill').style.strokeDashoffset = 94.25 * (1 - (total ? n / total : 0));
}
function renderWire() {
  const tr = $('#wireTrack');
  if (!WIRE?.items?.length) { $('#wireLabel').textContent = 'Wire offline'; $('.pulse').classList.add('stale'); tr.innerHTML = '<span class="mute">Headlines could not be loaded.</span>'; return; }
  const t = new Date(WIRE.fetched), hrs = (Date.now() - t) / 36e5;
  const time = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  $('#wireLabel').textContent = hrs < 30 ? `Wire, ${time}` : `Wire, ${t.getDate()} ${MON[t.getMonth()]}`;
  if (hrs >= 30) $('.pulse').classList.add('stale');
  const items = WIRE.items.slice(0, 60).map(it => `<a href="${esc(it.url)}" target="_blank" rel="noopener"><span class="ws">${esc(it.source)}</span><span class="wt">${esc(it.title)}</span></a>`).join('');
  tr.innerHTML = items + items;
  tr.style.setProperty('--dur', `${Math.max(120, WIRE.items.slice(0, 60).length * 5)}s`);
}

/* ---------- reading sheet ---------- */
let lastFocus = null;
function detailHTML(s, inline) {
  const q = s.quiz;
  return `<div class="dt" data-sid="${esc(s.id)}">
    ${inline ? `<div class="meta">${s.exams.map(e => `<span class="chip" style="--cc:var(--${esc(e)})">${esc(EXN[e])}</span>`).join('')}</div>` : ''}
    ${inline && s.summary ? `<p class="sum">${esc(s.summary)}</p>` : ''}
    ${s.pointers?.length ? `<div><h4>Pointers to remember</h4><ol class="ptlist">${s.pointers.map(p => `<li>${esc(p)}</li>`).join('')}</ol></div>` : ''}
    ${tlBlock(s)}
    ${s.examAngle ? `<div class="box"><h4>How it could be asked</h4><p>${esc(s.examAngle)}</p></div>` : ''}
    ${s.interviewQ ? `<div class="box ask"><h4>Interview or GD question</h4><p>${esc(s.interviewQ)}</p></div>` : ''}
    ${s.upsc ? `<div class="box up"><h4>UPSC link</h4><p>${esc(s.upsc)}</p></div>` : ''}
    ${s.keyTerms?.length ? `<div><h4>Terms</h4><div class="terms">${s.keyTerms.map(t => `<div><b>${esc(t.term)}</b>: ${esc(t.meaning)}</div>`).join('')}</div></div>` : ''}
    ${q ? `<div><h4>Check yourself</h4><p style="margin:0 0 10px;font-weight:600">${esc(q.q)}</p><div class="opts sq">${q.options.map((o, k) => `<button type="button" class="opt" data-so="${k}">${esc(o)}</button>`).join('')}</div><p class="mute sqx" style="margin:10px 0 0"></p></div>` : ''}
    <div><h4>${s.sources.length > 1 ? `Reported by ${s.sources.length} sources` : 'Source'}</h4><div class="srcs">${s.sources.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)} &#8599;</a>`).join('') || '<span class="mute">No link saved</span>'}</div></div>
    <div class="dt-act"><button class="btn ${isRev(s) ? 'ghost' : 'primary'} srev" type="button"${inline ? '' : ' id="sRev"'}>${isRev(s) ? 'Revised. Undo' : 'Mark as revised (+5 XP)'}</button>${inline ? '<button class="btn ghost dt-close" type="button">Close</button>' : ''}</div>
  </div>`;
}
/* open a story inside its own card; the page stays where it is */
function expandCard(card) {
  const s = st.list[+card.dataset.i]; if (!s) return;
  // too narrow to read in place (week columns): use the reader instead
  if (card.closest('.day')) { openSheet(st.list, +card.dataset.i); return; }
  const was = card.classList.contains('open');
  $$('#main .story.open').forEach(collapseCard);
  if (was) return;
  card.classList.add('open'); card.setAttribute('aria-expanded', 'true');
  card.style.setProperty('--cc', colOf(s));
  card.insertAdjacentHTML('beforeend', detailHTML(s, true));
  const d = $('.dt', card);
  if (!reduce && window.gsap) gsap.fromTo(d, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: .5, ease: 'expo.out', clearProps: 'height' });
  requestAnimationFrame(() => { const top = card.getBoundingClientRect().top; if (top < 80 || top > innerHeight * .35) card.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); });
  if (s.geo) globe?.focus(s.geo[0], s.geo[1], s);
}
function collapseCard(card) {
  card.classList.remove('open'); card.removeAttribute('aria-expanded');
  const d = $('.dt', card); if (d) d.outerHTML = '';
}
const pop = { list: [], idx: 0 };
function openSheet(list, i) {
  if (!list[i]) return;
  pop.list = list; pop.idx = i; lastFocus = document.activeElement;
  const s = list[i];
  const q = s.quiz;
  $('#sheet').style.setProperty('--cc', colOf(s));
  $('#sheetPos').textContent = `${i + 1} of ${list.length}`;
  $('#sheetBody').innerHTML = `<div class="meta">${s.importance === 3 ? '<span class="chip must">Must know</span>' : ''}${chip(s)}<span>${esc(nice(s.date))}</span>${s.exams.map(e => `<span class="chip" style="--cc:var(--${esc(e)})">${esc(EXN[e])}</span>`).join('')}</div>
    <h2 id="sheetH">${esc(s.headline)}</h2>
    <p class="sum">${esc(s.summary)}</p>
    ${detailHTML(s, false)}`;
  const sh = $('#sheet'), sc = $('#scrim');
  if (sh.hidden) { sh.hidden = false; sc.hidden = false; requestAnimationFrame(() => { sh.classList.add('on'); sc.classList.add('on'); }); }
  $('#sheetBody').scrollTop = 0;
  $('#sheetClose').focus({ preventScroll: true });
  if (s.geo) globe?.focus(s.geo[0], s.geo[1], s);
}
function closeSheet() {
  const sh = $('#sheet'), sc = $('#scrim');
  sh.classList.remove('on'); sc.classList.remove('on');
  setTimeout(() => { sh.hidden = true; sc.hidden = true; }, reduce ? 0 : 450);
  lastFocus?.focus?.({ preventScroll: true });
}
function toggleRev(s) {
  if (isRev(s)) { delete store.d.rev[s.headline]; store.save(); updateProgress(); }
  else { store.d.rev[s.headline] = TODAY; addXP(5, `Revised. +5 XP`); }
}
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 1800); }

/* ---------- routing ---------- */
const RENDER = { today: vToday, week: vWeek, month: vMonth, year: vYear, upsc: vUpsc, exams: vExams, quiz: () => { vQuiz(); bindQuiz(); } };
function show(v, scroll) {
  if (!VIEWS.includes(v)) v = 'today';
  st.view = v; st.sel = -1;
  document.documentElement.dataset.v = v;
  VIEWS.forEach(k => $('#v-' + k).hidden = k !== v);
  $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  $('#tabs a.on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduce ? 'auto' : 'smooth' });
  RENDER[v](); reveal();
  if (ALL.length) renderHero();
  globe?.recolor();
  if (scroll) $('#main').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
}
function rerender() { renderHero(); RENDER[st.view](); updateProgress(); reveal(); }

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target;
  const tick = t.closest('[data-tick]');
  if (tick) { e.stopPropagation(); const s = st.list[+tick.dataset.tick]; if (s) { toggleRev(s); tick.closest('.story').classList.toggle('done', isRev(s)); } return; }
  const card = t.closest('#main [data-i]');
  if (card && !t.closest('a') && !t.closest('.dt')) { expandCard(card); return; }
  const dot = t.closest('.tl-dot');
  if (dot) { const s = ALL[+dot.dataset.g]; openSheet([s], 0); return; }
  if (t.closest('#leadOpen')) { openBrief(heroSet().list, 0); return; }
  if (t.closest('#leadH')) { openSheet(heroSet().list, 0); return; }
  const fb = t.closest('#filters button');
  if (fb) { st.exam = fb.dataset.x; $$('#filters button').forEach(b => b.classList.toggle('on', b === fb)); qs.deck = []; rerender(); return; }
  const day = t.closest('.cell[data-day]');
  if (day && day.dataset.n !== '0') { monthDay = monthDay === day.dataset.day ? null : day.dataset.day; vMonth(); return; }
  const mg = t.closest('#mseg button');
  if (mg) { if (mg.dataset.clear) monthDay = null; else monthGroup = mg.dataset.g; vMonth(); return; }
  const gs = t.closest('#gseg button');
  if (gs) { gsTab = gs.dataset.gs; vUpsc(); return; }
  if (t.closest('#reelPrev') || t.closest('#reelNext')) { const r = $('#reel'); r.scrollBy({ left: (t.closest('#reelNext') ? 1 : -1) * Math.min(436, r.clientWidth * .85), behavior: reduce ? 'auto' : 'smooth' }); return; }
  const qm = t.closest('#qmode button'); if (qm) { qs.mode = qm.dataset.m; qs.deck = []; RENDER.quiz(); return; }
  const qr = t.closest('#qrange button'); if (qr) { qs.range = qr.dataset.r; qs.deck = []; RENDER.quiz(); return; }
  const op = t.closest('#qcard .opt'); if (op) { answer(+op.dataset.o); return; }
  if (t.closest('#qskip')) { if (!qs.answered) { qs.combo = 0; } nextCard(); return; }
  if (t.closest('#qnew')) { qs.deck = []; RENDER.quiz(); return; }
  if (t.closest('[data-openq]')) { e.preventDefault(); openSheet([qs.deck[qs.i]], 0); return; }
  if (t.closest('#fKnew')) { nextCard(true); return; }
  if (t.closest('#fAgain')) { nextCard(false); return; }
  if (t.closest('#fOpen')) { openSheet([qs.deck[qs.i]], 0); return; }
  if (t.closest('#sheetClose') || t === $('#scrim')) { closeSheet(); return; }
  const tl = t.closest('[data-tl]');
  if (tl) { const cur = BYID[tl.closest('[data-sid]')?.dataset.sid] || pop.list[pop.idx]; const items = tlItems(cur); const k = items.findIndex(x => x.id === tl.dataset.tl); if (k >= 0) openSheet(items, k); return; }
  if (t.closest('#sheetNext')) { openSheet(pop.list, Math.min(pop.list.length - 1, pop.idx + 1)); return; }
  if (t.closest('#sheetPrev')) { openSheet(pop.list, Math.max(0, pop.idx - 1)); return; }
  const rv = t.closest('.srev');
  if (rv) {
    const s = BYID[rv.closest('[data-sid]').dataset.sid]; toggleRev(s);
    rv.textContent = isRev(s) ? 'Revised. Undo' : 'Mark as revised (+5 XP)'; rv.classList.toggle('primary', !isRev(s)); rv.classList.toggle('ghost', isRev(s));
    $$('#main .story[data-i]').forEach(c => { if (st.list[+c.dataset.i] === s) c.classList.toggle('done', isRev(s)); });
    return;
  }
  if (t.closest('.dt-close')) { const c = t.closest('.story'); collapseCard(c); c.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); return; }
  const so = t.closest('.sq .opt');
  if (so) {
    const box = so.closest('[data-sid]'), s = BYID[box.dataset.sid], k = +so.dataset.so, ok = k === s.quiz.answer;
    $$('.sq .opt', box).forEach((b, j) => { b.disabled = true; if (j === s.quiz.answer) b.classList.add('right'); else if (j === k) b.classList.add('wrong'); });
    $('.sqx', box).textContent = (ok ? 'Right. ' : 'Not quite. ') + (s.quiz.explain || '');
    if (ok) { addXP(10, '+10 XP'); burst(so); }
  }
});
document.addEventListener('mouseover', e => {
  const c = e.target.closest('#main [data-i]');
  if (!c || c === hoverEl) return;
  hoverEl = c;
  const s = st.list[+c.dataset.i];
  if (s?.geo) globe?.focus(s.geo[0], s.geo[1], s);
});
let hoverEl = null;
document.addEventListener('keydown', e => {
  if (e.target.matches('input,textarea')) return;
  const open = !$('#sheet').hidden;
  if (e.key === 'Escape' && open) { closeSheet(); return; }
  if (open) {
    if (e.key === 'ArrowRight') openSheet(pop.list, Math.min(pop.list.length - 1, pop.idx + 1));
    if (e.key === 'ArrowLeft') openSheet(pop.list, Math.max(0, pop.idx - 1));
    if (e.key === 'Tab') { const f = $$('#sheet button, #sheet a'); if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } }
    if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) $('#sRev')?.click();
    return;
  }
  if (st.view === 'quiz' && qs.mode === 'mcq' && /^[1-4]$/.test(e.key)) { answer(+e.key - 1); return; }
  const cards = $$(`#v-${st.view} [data-i]`);
  if (!cards.length) return;
  if (e.key === 'j' || e.key === 'k') {
    st.sel = Math.max(0, Math.min(cards.length - 1, st.sel + (e.key === 'j' ? 1 : -1)));
    cards.forEach((c, i) => c.classList.toggle('sel', i === st.sel));
    cards[st.sel].focus({ preventScroll: true });
    cards[st.sel].scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }
  if (e.key === 'Enter' && document.activeElement?.matches?.('.story[data-i]')) expandCard(document.activeElement);
  if (e.key.toLowerCase() === 'r' && document.activeElement?.dataset?.i !== undefined) { const c = document.activeElement, s = st.list[+c.dataset.i]; toggleRev(s); c.classList.toggle('done', isRev(s)); }
});
addEventListener('hashchange', () => show(location.hash.slice(1), true));

/* ---------- globe ---------- */
let globe = null;
function makeGlobe(points) {
  if (!window.THREE || !points?.length) return null;
  const wrap = $('#globeWrap'), canvas = $('#globe');
  let renderer;
  // phones and tablets: lighter globe so the page holds 60 fps (dots are drawn round by the shader, so no MSAA needed)
  const touch = matchMedia('(pointer: coarse)').matches;
  const PR = Math.min(devicePixelRatio, touch ? 1.5 : 2);
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch, alpha: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  renderer.setPixelRatio(PR);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, .1, 50);
  cam.position.z = 4.3;
  const world = new THREE.Group();
  scene.add(world);
  const probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe);
  const css = v => { probe.style.color = `var(${v})`; return new THREE.Color(getComputedStyle(probe).color); };
  const xyz = (lat, lon, r = 1) => { const p = (90 - lat) * Math.PI / 180, t = (lon + 180) * Math.PI / 180; return new THREE.Vector3(-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)); };

  const n = points.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), india = new Uint8Array(n);
  points.forEach(([la, lo], i) => {
    const v = xyz(la, lo); pos.set([v.x, v.y, v.z], i * 3);
    india[i] = (la > 7 && la < 36 && lo > 68 && lo < 97.5 && !(la > 28 && lo > 81 && lo < 88.5 && la > 27.5) && !(lo > 92 && la < 21) && !(lo < 74 && la > 32) && !(lo > 88.5 && lo < 92 && la < 25.5 && la > 21)) ? 1 : 0;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uSize: { value: 9 }, uPix: { value: 1 } },
    vertexShader: `uniform float uSize;uniform float uPix;varying vec3 vC;varying float vF;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vec3 nn=normalize(normalMatrix*position);vF=dot(nn,normalize(-mv.xyz));vC=color;gl_PointSize=uSize*uPix/-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec3 vC;varying float vF;void main(){vec2 c=gl_PointCoord-.5;if(length(c)>.5)discard;float a=smoothstep(-.1,.45,vF);gl_FragColor=vec4(vC,.07+a*.88);}`,
    vertexColors: true
  });
  world.add(new THREE.Points(geo, mat));
  const ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: .12, side: THREE.DoubleSide });
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.005, 1.02, 128), ringMat);
  scene.add(halo);

  const arcs = new THREE.Group(); world.add(arcs);
  let tokens = [];
  const HOME = [28.6, 77.2];
  function setArcs(list) {
    arcs.clear(); tokens = [];
    const seen = new Set();
    list.forEach(s => {
      const k = s.geo.join(','); if (seen.has(k) || seen.size > 10) return; seen.add(k);
      const a = xyz(...HOME), b = xyz(...s.geo);
      const mid = a.clone().add(b).multiplyScalar(.5);
      const lift = 1 + a.distanceTo(b) * .42;
      mid.normalize().multiplyScalar(lift);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const c = css(GROUP[catOf(s)[1]].c);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, .0045, 6, false), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .85 }));
      const tok = new THREE.Mesh(new THREE.SphereGeometry(.017, 12, 12), new THREE.MeshBasicMaterial({ color: c }));
      const pin = new THREE.Mesh(new THREE.RingGeometry(.018, .03, 24), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true }));
      pin.position.copy(b.clone().multiplyScalar(1.002)); pin.lookAt(b.clone().multiplyScalar(2));
      arcs.add(tube, tok, pin);
      tokens.push({ curve, tok, pin, off: Math.random() });
    });
    draw();
  }
  function recolor() {
    const ink = css('--ink'), sec = css('--sec');
    for (let i = 0; i < n; i++) { const c = india[i] ? sec : ink; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    geo.attributes.color.needsUpdate = true;
    ringMat.color = ink;
    draw();
  }
  // rotation state: start facing India
  let rx = 20 * Math.PI / 180, ry = 0, vx = 0, vy = 0, drag = null, target = null;
  const faceRy = (lat, lon) => { const v = xyz(lat, lon); return -Math.atan2(v.x, v.z); };
  ry = faceRy(...HOME) - .35;
  function focus(lat, lon, s) {
    let t = faceRy(lat, lon);
    while (t - ry > Math.PI) t -= Math.PI * 2;
    while (t - ry < -Math.PI) t += Math.PI * 2;
    target = { rx: Math.max(-.6, Math.min(.8, lat * Math.PI / 180)), ry: t };
    const pl = $('#placeline');
    if (s) { pl.textContent = `${s.headline.slice(0, 70)}${s.headline.length > 70 ? '...' : ''}`; pl.classList.add('on'); clearTimeout(focus.t); focus.t = setTimeout(() => pl.classList.remove('on'), 2600); }
    wake();
  }
  wrap.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; target = null; wrap.setPointerCapture(e.pointerId); wake(); });
  wrap.addEventListener('pointermove', e => { if (!drag) return; vy = (e.clientX - drag.x) * .005; vx = (e.clientY - drag.y) * .005; ry += vy; rx = Math.max(-1, Math.min(1, rx + vx)); drag = { x: e.clientX, y: e.clientY }; });
  const end = () => drag = null;
  wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);

  function size() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    mat.uniforms.uPix.value = PR * (h / 800);
    mat.uniforms.uSize.value = 9 * Math.max(.8, Math.min(1.3, 900 / h));
    draw();
  }
  new ResizeObserver(size).observe(wrap);
  let visible = true, raf = 0, t0 = performance.now();
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) wake(); }).observe(wrap);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  function draw() { world.rotation.set(rx, ry, 0); renderer.render(scene, cam); }
  function frame(now) {
    raf = 0;
    const dt = Math.min(50, now - t0) / 1000; t0 = now;
    if (target) {
      rx += (target.rx - rx) * Math.min(1, dt * 4); ry += (target.ry - ry) * Math.min(1, dt * 4);
      if (Math.abs(target.ry - ry) < .001 && Math.abs(target.rx - rx) < .001) target = null;
    } else if (!drag) {
      const k = Math.pow(.94, dt * 60); vx *= k; vy *= k; ry += vy * dt * 60; rx = Math.max(-1, Math.min(1, rx + vx * dt * 60));
      if (!reduce) ry += dt * .06;
    }
    const tt = now / 2600;
    tokens.forEach(k => { const p = (tt + k.off) % 1; k.tok.position.copy(k.curve.getPoint(p)); const s = 1 + ((tt * 1.3 + k.off) % 1) * 1.6; k.pin.scale.set(s, s, s); k.pin.material.opacity = 1 - ((tt * 1.3 + k.off) % 1); });
    draw();
    if (visible && !document.hidden && (!reduce || target || drag || Math.abs(vy) > 1e-4)) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) { t0 = performance.now(); raf = requestAnimationFrame(frame); } }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(recolor, 50));
  new MutationObserver(() => setTimeout(recolor, 50)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  recolor(); size(); wake();
  return { setArcs, recolor, focus };
}

/* ---------- brief: full-screen story player ---------- */
const br = { list: [], i: 0, seen: new Set() };
function openBrief(list, i = 0) {
  if (!list.length) return;
  br.list = list.slice(0, 40); br.i = i; br.seen = new Set();
  $('#briefBars').innerHTML = br.list.map(() => '<i><b></b></i>').join('') + '<i><b></b></i>';
  const b = $('#brief'); b.hidden = false; document.body.classList.add('lock');
  requestAnimationFrame(() => b.classList.add('on'));
  drawBrief(0);
  $('#briefClose').focus({ preventScroll: true });
}
function closeBrief() {
  const b = $('#brief'); b.classList.remove('on'); document.body.classList.remove('lock');
  setTimeout(() => { b.hidden = true; }, reduce ? 0 : 380);
}
function drawBrief(dir) {
  const n = br.list.length, end = br.i >= n, s = br.list[br.i];
  $$('#briefBars i').forEach((el, k) => el.classList.toggle('done', k < br.i) || el.classList.toggle('now', k === br.i));
  $$('#briefBars i').forEach((el, k) => el.classList.toggle('now', k === br.i));
  $('#briefCount').textContent = end ? 'Done' : `${br.i + 1} of ${n}`;
  const b = $('#brief');
  if (end) {
    const must = br.list.filter(x => x.importance === 3).length;
    b.style.setProperty('--cc', 'var(--sec)');
    $('#briefStage').innerHTML = `<div class="bcard end"><p class="bk">Brief finished</p>
      <h2 class="bh">${n} stories, ${must} must know.</h2>
      <p class="bsum">Lock them in: a quick quiz on these stories is the fastest way to remember them.</p>
      <div class="bact"><a class="btn primary" href="#quiz" id="briefQuiz">Quiz me now</a><button class="btn ghost" type="button" id="briefAgain">Start over</button></div></div>`;
    if (!br.done) { br.done = true; addXP(20, 'Brief finished. +20 XP'); }
  } else {
    br.seen.add(s.id);
    b.style.setProperty('--cc', colOf(s));
    const srcs = [...new Set(s.sources.map(x => x.name))];
    $('#briefStage').innerHTML = `<article class="bcard">
      <p class="bk">${s.importance === 3 ? '<span class="chip must">Must know</span>' : ''}<span>${esc(catOf(s)[0])}</span><span>${esc(nice(s.date))}</span>${s.thread ? `<span>Timeline · ${s.thread.ids.length}</span>` : ''}</p>
      <h2 class="bh">${esc(s.headline)}</h2>
      ${s.summary ? `<p class="bsum">${esc(s.summary)}</p>` : ''}
      <ol class="bpts">${(s.pointers || []).slice(0, 4).map(p => `<li>${esc(p)}</li>`).join('')}</ol>
      <p class="bsrc">${srcs.length > 1 ? `Reported by ${esc(srcs.join(', '))}` : `Source: ${esc(srcs[0] || 'not saved')}`}</p>
      <div class="bact"><button class="btn primary" type="button" id="briefRead">Full story</button>
        <button class="btn ghost" type="button" id="briefGot">${isRev(s) ? 'Revised ✓' : 'Got it'}</button>
        ${s.sources[0] ? `<a class="btn ghost" href="${esc(s.sources[0].url)}" target="_blank" rel="noopener">Read in ${esc(s.sources[0].name)} ↗</a>` : ''}</div>
    </article>`;
  }
  if (!reduce && window.gsap) {
    const card = $('#briefStage .bcard');
    gsap.fromTo(card, { x: dir * 60, opacity: 0 }, { x: 0, opacity: 1, duration: .45, ease: 'expo.out' });
    gsap.fromTo($$('#briefStage .bh, #briefStage .bsum, #briefStage .bpts li, #briefStage .bsrc, #briefStage .bact'), { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: .5, ease: 'power3.out', stagger: .045, delay: .05 });
  }
}
function briefGo(d) {
  const ni = Math.max(0, Math.min(br.list.length, br.i + d));
  if (ni === br.i) { if (d > 0) closeBrief(); return; }
  br.i = ni; drawBrief(d);
}
(() => {
  let x0 = null, y0 = 0, t0 = 0;
  const b = $('#brief');
  b.addEventListener('pointerdown', e => { if (e.target.closest('a,button:not(.brief-hit)')) return; x0 = e.clientX; y0 = e.clientY; t0 = Date.now(); });
  b.addEventListener('pointerup', e => {
    if (x0 === null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { briefGo(dx < 0 ? 1 : -1); e.preventDefault(); }
    else if (dy > 120 && Math.abs(dy) > Math.abs(dx) * 1.5) closeBrief();
  });
})();

/* ---------- search ---------- */
function openSearch() {
  const s = $('#search'); s.hidden = false; document.body.classList.add('lock');
  requestAnimationFrame(() => s.classList.add('on'));
  const i = $('#searchIn'); i.value = ''; runSearch(''); setTimeout(() => i.focus(), 30);
}
function closeSearch() { const s = $('#search'); s.classList.remove('on'); document.body.classList.remove('lock'); setTimeout(() => s.hidden = true, reduce ? 0 : 250); }
let found = [];
function runSearch(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    found = edition().list.concat(inRange(7)).filter((s, i, a) => a.indexOf(s) === i).slice(0, 12);
    $('#searchRes').innerHTML = `<p class="sr-h">Latest stories</p>` + found.map(srItem).join('');
    return;
  }
  const scored = [];
  for (const s of ALL) {
    const h = s.headline.toLowerCase();
    const body = [s.summary, ...(s.pointers || []), s.upsc, s.examAngle, ...(s.keyTerms || []).map(k => k.term + ' ' + k.meaning), catOf(s)[0], s.thread?.title].join(' ').toLowerCase();
    let sc = 0, all = true;
    for (const t of terms) { const inH = h.includes(t), inB = body.includes(t); if (!inH && !inB) { all = false; break; } sc += inH ? 5 : 1; }
    if (all) scored.push([sc + s.importance + (s.date >= ymd(addDays(new Date(), -30)) ? 2 : 0), s]);
  }
  scored.sort((a, b) => b[0] - a[0] || (b[1].date > a[1].date ? 1 : -1));
  found = scored.slice(0, 40).map(x => x[1]);
  $('#searchRes').innerHTML = found.length ? `<p class="sr-h">${scored.length} ${scored.length === 1 ? 'story' : 'stories'}</p>` + found.map(srItem).join('') : `<p class="sr-h">Nothing matches "${esc(q)}". Try one word, like a name or a scheme.</p>`;
}
const srItem = (s, i) => `<button type="button" class="sr" data-sr="${i ?? found.indexOf(s)}" style="--cc:${colOf(s)}"><span class="sr-m"><i></i>${esc(catOf(s)[0])} · ${esc(nice(s.date))}${s.thread ? ' · Timeline' : ''}</span><span class="sr-t">${esc(s.headline)}</span></button>`;
$('#searchIn').addEventListener('input', e => runSearch(e.target.value.trim()));
$('#searchIn').addEventListener('keydown', e => { if (e.key === 'Enter' && found[0]) { closeSearch(); openSheet(found, 0); } if (e.key === 'Escape') closeSearch(); if (e.key === 'ArrowDown') { e.preventDefault(); $('#searchRes .sr')?.focus(); } });

/* ---------- developing stories (timelines) ---------- */
function threadsStrip() {
  const seen = new Set(), out = [];
  for (const s of ALL) {
    if (!s.thread || seen.has(s.thread.title)) continue;
    seen.add(s.thread.title);
    const items = tlItems(s); if (items.length < 2) continue;
    if (st.exam !== 'all' && !items.some(x => x.exams.includes(st.exam))) continue;
    out.push({ t: s.thread.title, items, last: items.at(-1) });
  }
  out.sort((a, b) => (b.last.date > a.last.date ? 1 : -1));
  if (!out.length) return '';
  THREADS = out;
  return `<div class="vh" style="margin-top:56px"><div><h2>Developing stories</h2><p>Each one follows a story as it unfolds. Open it to walk through every step in order.</p></div></div>
  <div class="threads scroll">${out.slice(0, 12).map((th, k) => `<button type="button" class="thread" data-thread="${k}" style="--cc:${colOf(th.last)}">
    <span class="th-t">${esc(th.t)}</span>
    <span class="th-line">${th.items.map(x => `<i title="${esc(nice(x.date))}"></i>`).join('')}</span>
    <span class="th-m">${th.items.length} updates · latest ${esc(nice(th.last.date))}</span>
    <span class="th-h">${esc(th.last.headline)}</span></button>`).join('')}</div>`;
}
let THREADS = [];

/* ---------- scroll reveal: cards ease in as they reach the screen; anything already passed shows at once ---------- */
let rvPending = [], rvTick = 0;
function rvCheck() {
  rvTick = 0;
  const lim = innerHeight * .94;
  rvPending = rvPending.filter(el => { if (!el.isConnected) return false; if (el.getBoundingClientRect().top < lim) { el.classList.add('in'); return false; } return true; });
}
function reveal() {
  if (reduce) return;
  rvPending = $$('#main .story:not(.in), #main .thread:not(.in)');
  rvPending.forEach((el, k) => el.style.transitionDelay = `${Math.min(k % 6, 5) * 45}ms`);
  requestAnimationFrame(rvCheck);
}
if (!reduce) {
  document.documentElement.classList.add('rv');
  addEventListener('scroll', () => { if (!rvTick && rvPending.length) rvTick = requestAnimationFrame(rvCheck); }, { passive: true });
  addEventListener('resize', () => requestAnimationFrame(rvCheck));
}

document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('#searchOpen')) { openSearch(); return; }
  if (t.closest('#searchClose') || t === $('#search')) { closeSearch(); return; }
  const sr = t.closest('[data-sr]'); if (sr) { closeSearch(); openSheet(found, +sr.dataset.sr); return; }
  const th = t.closest('[data-thread]'); if (th) { const x = THREADS[+th.dataset.thread]; if (x) openSheet(x.items, x.items.length - 1); return; }
  if (t.closest('#briefClose')) { closeBrief(); return; }
  if (t.closest('#briefNext')) { briefGo(1); return; }
  if (t.closest('#briefPrev')) { briefGo(-1); return; }
  if (t.closest('#briefAgain')) { br.done = false; openBrief(br.list, 0); return; }
  if (t.closest('#briefQuiz')) { closeBrief(); return; }
  if (t.closest('#briefGot')) { const s = br.list[br.i]; if (s && !isRev(s)) toggleRev(s); briefGo(1); return; }
  if (t.closest('#briefRead')) { const l = br.list, i = br.i; closeBrief(); openSheet(l, i); return; }
}, true);
document.addEventListener('keydown', e => {
  if ($('#brief').classList.contains('on')) {
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); briefGo(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopImmediatePropagation(); briefGo(-1); }
    else if (e.key === 'Escape') { e.stopImmediatePropagation(); closeBrief(); }
    return;
  }
  if ($('#search').classList.contains('on')) { if (e.key === 'Escape') closeSearch(); return; }
  if (e.target.matches('input,textarea')) return;
  if ((e.key === '/' || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) && $('#sheet').hidden) { e.preventDefault(); openSearch(); }
}, true);

/* ---------- boot ---------- */
const load = u => fetch(u, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
Promise.allSettled([load('data/stories.json'), load('data/exams.json'), load('data/wire.json'), load('data/globe.json')]).then(([a, b, c, d]) => {
  if (a.status === 'fulfilled') { ALL = a.value.stories; META = a.value.meta; ALL.forEach(s => BYID[s.id] = s); }
  if (b.status === 'fulfilled') EXAMS = b.value;
  if (c.status === 'fulfilled') WIRE = c.value;
  try { globe = makeGlobe(d.status === 'fulfilled' ? d.value : null); } catch (e) { console.warn('globe off', e); }
  if (!globe) $('#globeWrap').style.display = 'none';
  if (a.status !== 'fulfilled') { $('#leadH').textContent = 'The stories file did not load.'; $('#dateline').textContent = 'Try reloading the page.'; }
  const built = META.built ? new Date(META.built) : null;
  $('#footBuilt').textContent = built ? `${built.getDate()} ${MONTHS[built.getMonth()]} at ${built.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. ${ALL.length} stories on file, newest from ${META.latest ? nice(META.latest) : 'unknown'}.` : 'Unknown';
  if (WIRE?.feeds_ok) $('#footSources').textContent = `Wire reads ${WIRE.feeds_ok.length} feeds from ${[...new Set(WIRE.items.map(i => i.source))].join(', ')}.`;
  renderWire(); renderHero(); updateProgress();
  show(location.hash.slice(1) || 'today', false);
});
}


if (/[?&]fps\b/.test(location.search)) {
  const m = document.createElement('div');
  m.style.cssText = 'position:fixed;left:8px;top:calc(8px + env(safe-area-inset-top));z-index:9999;padding:4px 8px;border-radius:8px;background:#000c;color:#0f0;font:600 13px ui-monospace,monospace;pointer-events:none';
  document.body.appendChild(m);
  let n = 0, t0 = performance.now(), worst = 0, last = t0;
  (function tick(t) { n++; worst = Math.max(worst, t - last); last = t;
    if (t - t0 >= 1000) { m.textContent = `${Math.round(n * 1000 / (t - t0))} fps · worst ${Math.round(worst)} ms`; n = 0; worst = 0; t0 = t; }
    requestAnimationFrame(tick); })(t0);
}

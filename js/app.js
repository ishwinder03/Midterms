{
const E = window.FathomEngine;
const THEMES = window.FathomData.THEMES;
const ALL = THEMES.concat([{ key: 'mix', name: 'Mixed Depths', blurb: 'A bit of everything' }]);
const ROUND_SECONDS = 45;
// Public home of the game. Used for challenge links whenever the page runs
// somewhere a friend can't open (inside Claude's artifact frame, or from disk).
const PUBLIC_URL = 'https://ishwinder03.github.io/Midterms/';
const shareBase = () => {
  const h = location.hostname;
  const local = !/^https?:$/.test(location.protocol) || h.endsWith('claudeusercontent.com') || h === 'localhost' || h === '127.0.0.1';
  return local ? PUBLIC_URL : location.href.split('#')[0];
};

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const pct = p => (p >= 10 ? p.toFixed(0) : p >= 1 ? p.toFixed(1) : p >= 0.01 ? p.toFixed(2) : '<0.01') + '%';
const yOf = d => Math.sqrt(Math.min(d, E.MAX_DEPTH) / E.MAX_DEPTH) * 100;
const store = {
  get(k) { try { return localStorage.getItem('fathom-' + k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('fathom-' + k, v); } catch (e) { /* storage unavailable */ } }
};
const SUB = '<svg viewBox="0 0 54 26" aria-hidden="true"><path d="M6 14c0-6 9-9 21-9s21 3 21 9-9 9-21 9S6 20 6 14z" fill="#ffd166"/><rect x="22" y="1" width="10" height="6" rx="2" fill="#ffd166"/><circle cx="36" cy="13" r="4" fill="#0a5876" stroke="#fff3c4" stroke-width="1.5"/><path d="M6 14H1M3 10v8" stroke="#ffd166" stroke-width="2.4" stroke-linecap="round"/></svg>';

let theme = store.get('theme') || 'geo';
let game = null;          // { theme, seed, questions, picks:[{raw, res}], round, opp }
let pending = null;       // decoded challenge waiting on the home screen
let timer = null, deadline = 0, ignoreHash = false;

/* ---------- static decoration ---------- */
function paintHero() {
  const bottoms = E.ZONES.map((z, i) => (E.ZONES[i + 1] ? E.ZONES[i + 1].top : E.MAX_DEPTH));
  $('#heroZones').innerHTML = E.ZONES.map((z, i) =>
    `<li style="top:${(14 + yOf(z.top) * 0.62).toFixed(1)}%">${esc(z.name)}<span>${fmt(z.top)}–${fmt(bottoms[i])} m</span></li>`).join('');
  const sub = document.createElement('div');
  sub.className = 'sub'; sub.innerHTML = SUB;
  document.querySelector('.hero').appendChild(sub);

  $('#zoneRows').innerHTML = E.ZONES.map((z, i) => {
    const lo = E.shareAt(bottoms[i]), hi = E.shareAt(z.top);
    const share = i === 0 ? `more than ${pct(lo)}` : i === E.ZONES.length - 1 ? `less than ${pct(hi)}` : `${pct(lo)} to ${pct(hi)}`;
    return `<tr><td><i class="sw z${i}"></i>${esc(z.name.replace(' Zone', ''))}</td><td>${fmt(z.top)}–${fmt(bottoms[i])} m</td><td>${share}</td></tr>`;
  }).join('');
}

function paintThemes() {
  $('#themeGrid').innerHTML = ALL.map(t =>
    `<button type="button" class="theme" data-key="${t.key}" aria-pressed="${t.key === theme}"><b>${esc(t.name)}</b><span>${esc(t.blurb)}</span></button>`).join('');
  const best = store.get('best-' + theme);
  $('#bestLine').textContent = best ? `Your deepest ${themeName(theme)} total: ${fmt(+best)} m` : '';
}
const themeName = k => (ALL.find(t => t.key === k) || ALL[0]).name;

/* ---------- screens ---------- */
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  window.scrollTo(0, 0);
}

function goHome() {
  stopTimer();
  game = null;
  $('#hud').textContent = '';
  paintThemes();
  show('home');
}

/* ---------- challenge from link / code ---------- */
function loadChallenge(code) {
  const c = E.decodeChallenge(THEMES, code);
  if (!c) return false;
  pending = c;
  theme = c.theme;
  paintThemes();
  const b = $('#challengeBanner');
  b.hidden = false;
  b.innerHTML = `<b>${esc(c.name)}</b> dove <b>${fmt(c.total)} m</b> on ${esc(themeName(c.theme))}. Same seven questions, can you go deeper? ` +
    `<button class="link" type="button" id="dropChallenge">Play my own game instead</button>`;
  $('#dropChallenge').onclick = () => { pending = null; b.hidden = true; clearHash(); };
  return true;
}
function clearHash() {
  ignoreHash = true;
  history.replaceState(null, '', location.pathname + location.search);
  setTimeout(() => { ignoreHash = false; }, 0);
}

/* ---------- game flow ---------- */
function start() {
  const name = $('#playerName').value.replace(/[^A-Za-z0-9 ]/g, '').trim();
  if (!name) { $('#playerName').focus(); return; }
  store.set('name', name);
  const seed = pending ? pending.seed : E.newSeed();
  const key = pending ? pending.theme : theme;
  game = { theme: key, seed, name, questions: E.pickQuestions(THEMES, key, seed), picks: [], round: 0, opp: pending };
  pending = null;
  $('#challengeBanner').hidden = true;
  show('play');
  paintGauge();
  askRound();
}

function paintGauge() {
  const g = $('#gauge');
  g.innerHTML = E.ZONES.map((z, i) => {
    const top = yOf(z.top), bot = E.ZONES[i + 1] ? yOf(E.ZONES[i + 1].top) : 100;
    return `<div class="gz z${i}" style="top:${top}%;height:${bot - top}%"><em>${esc(z.name.replace(' Zone', ''))}</em><small>${fmt(z.top)}</small></div>`;
  }).join('') + game.picks.map((p, i) => {
    const me = `<span class="mark me" style="top:${Math.max(3, yOf(p.res.depth))}%">${i + 1}</span>`;
    const o = game.opp && game.opp.answers[i];
    return me + (game.opp ? `<span class="mark opp" style="top:${Math.max(3, yOf(o ? o.depth : 0))}%">${i + 1}</span>` : '');
  }).join('') + `<div class="diver" id="diver" style="top:4%">${SUB}</div>`;
}

function hud() {
  const total = game.picks.reduce((t, p) => t + p.res.depth, 0);
  $('#hud').textContent = `${fmt(total)} m`;
}

function askRound() {
  const q = game.questions[game.round];
  $('#roundLabel').textContent = `Dive ${game.round + 1} of ${E.ROUNDS} · ${themeName(game.theme)}`;
  $('#questionText').textContent = q.q;
  const vs = $('#vsLine');
  vs.hidden = !game.opp;
  if (game.opp) {
    const sofar = game.opp.answers.slice(0, game.round).reduce((t, e) => t + (e ? e.depth : 0), 0);
    vs.textContent = game.round === 0
      ? `You're chasing ${game.opp.name}'s ${fmt(game.opp.total)} m. Their answer shows after each dive.`
      : `${game.opp.name} is at ${fmt(sofar)} m after ${game.round} dive${game.round === 1 ? '' : 's'}.`;
  }
  $('#answerForm').hidden = false;
  $('#skipBtn').hidden = false;
  $('#timer').hidden = false;
  $('#reveal').hidden = true;
  const input = $('#answerInput');
  input.value = '';
  input.disabled = false;
  input.focus();
  hud();
  startTimer();
}

function startTimer() {
  stopTimer();
  deadline = Date.now() + ROUND_SECONDS * 1000;
  const tick = () => {
    const left = Math.max(0, deadline - Date.now());
    $('#timerBar').style.width = (left / (ROUND_SECONDS * 10)) + '%';
    $('#timerText').textContent = Math.ceil(left / 1000) + 's';
    $('#timer').classList.toggle('low', left < 10000);
    if (left <= 0) submit($('#answerInput').value);
  };
  tick();
  timer = setInterval(tick, 200);
}
function stopTimer() { if (timer) clearInterval(timer); timer = null; }

function submit(raw) {
  if (!game || !$('#reveal').hidden) return;
  stopTimer();
  const q = game.questions[game.round];
  const res = E.score(q, raw);
  game.picks.push({ raw: String(raw || '').trim(), res });
  $('#answerInput').disabled = true;
  reveal(q, game.picks[game.picks.length - 1]);
}

function reveal(q, pick) {
  const { res, raw } = pick;
  $('#answerForm').hidden = true;
  $('#skipBtn').hidden = true;
  $('#timer').hidden = true;
  $('#reveal').hidden = false;

  const diver = $('#diver');
  requestAnimationFrame(() => { diver.style.top = Math.max(3, yOf(res.depth)) + '%'; });
  countUp($('#depthNum'), res.depth);

  if (res.valid) {
    $('#zoneName').textContent = res.zone.name;
    const said = normalizeShow(raw, res.entry.name);
    $('#verdict').textContent = `${said}About ${pct(res.p)} of players would say ${res.entry.name}. ${res.zone.note}.`;
  } else {
    $('#zoneName').textContent = raw ? 'Washed up on the beach' : 'You stayed ashore';
    $('#verdict').textContent = raw
      ? `"${raw}" isn't on our chart for this question, so it scores 0 m. It's either not a correct answer or too obscure for us to check.`
      : 'No answer, no dive. 0 m this round.';
  }

  const opp = $('#oppLine');
  opp.hidden = !game.opp;
  if (game.opp) {
    const o = game.opp.answers[game.round];
    opp.textContent = o ? `${game.opp.name} said ${o.name} and reached ${fmt(o.depth)} m.` : `${game.opp.name} didn't score on this one.`;
  }

  const c = E.compile(q);
  const sorted = [...c.entries].sort((a, b) => b.w - a.w);
  const maxP = sorted[0].p;
  const row = e => `<li class="${res.entry && res.entry.index === e.index ? 'you' : ''}" style="--w:${Math.max(4, (e.p / maxP) * 100)}%"><span>${esc(e.name)}</span><span>${fmt(e.depth)} m</span></li>`;
  $('#topList').innerHTML = sorted.slice(0, 5).map(row).join('');
  const tail = sorted.slice(Math.max(5, Math.floor(sorted.length * 0.6)));
  const r = mulberry(game.seed + game.round);
  const deep = tail.slice().sort(() => r() - 0.5).slice(0, 4).sort((a, b) => b.w - a.w);
  $('#deepList').innerHTML = deep.map(row).join('') || '<li><span>Every answer here is fairly well known.</span></li>';

  $('#nextBtn').textContent = game.round + 1 >= E.ROUNDS ? 'See my dive log' : 'Next dive';
  $('#nextBtn').focus({ preventScroll: true });
  hud();
}

function normalizeShow(raw, name) {
  return E.normalize(raw) === E.normalize(name) ? '' : `Counted as ${name}. `;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function countUp(el, to) {
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || to === 0) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), dur = 1500;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    el.textContent = fmt(to * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function next() {
  game.round++;
  if (game.round >= E.ROUNDS) return finish();
  paintGauge();
  askRound();
}

/* ---------- results ---------- */
function finish() {
  const total = game.picks.reduce((t, p) => t + p.res.depth, 0);
  const prev = +(store.get('best-' + game.theme) || 0);
  if (total > prev) store.set('best-' + game.theme, total);

  $('#resTheme').textContent = `${game.name} · ${themeName(game.theme)}${total > prev && prev ? ' · new personal best' : ''}`;
  $('#resTotal').textContent = fmt(total);
  $('#resRank').textContent = E.rankFor(total);
  const vs = $('#resVersus');
  vs.hidden = !game.opp;
  if (game.opp) {
    const d = total - game.opp.total;
    vs.textContent = d > 0 ? `You beat ${game.opp.name} by ${fmt(d)} m.` : d < 0 ? `${game.opp.name} went ${fmt(-d)} m deeper than you.` : `Dead level with ${game.opp.name}.`;
  }

  const head = `<thead><tr><th>#</th><th class="q">Question</th><th>Your answer</th><th class="num">Depth</th>${game.opp ? `<th>${esc(game.opp.name)}</th><th class="num">Depth</th>` : ''}</tr></thead>`;
  const rows = game.picks.map((p, i) => {
    const o = game.opp && game.opp.answers[i];
    const mine = p.res.valid ? esc(p.res.entry.name) : `<span class="miss">${p.raw ? esc(p.raw) + ' (not counted)' : 'no answer'}</span>`;
    const win = game.opp && p.res.depth > (o ? o.depth : 0) ? ' win' : '';
    return `<tr><td>${i + 1}</td><td class="q">${esc(game.questions[i].q)}</td><td>${mine}</td><td class="num${win}">${fmt(p.res.depth)} m</td>` +
      (game.opp ? `<td>${o ? esc(o.name) : '<span class="miss">no answer</span>'}</td><td class="num">${fmt(o ? o.depth : 0)} m</td>` : '') + '</tr>';
  }).join('');
  $('#resTable').innerHTML = head + '<tbody>' + rows + '</tbody>';

  const code = E.encodeChallenge(game.theme, game.seed, game.name, game.picks.map(p => (p.res.valid ? p.res.entry.index : -1)));
  ignoreHash = true;
  location.hash = code;
  setTimeout(() => { ignoreHash = false; }, 0);
  $('#shareLink').value = shareBase() + '#' + code;
  $('#shareCode').textContent = code;
  $('#copyMsg').textContent = '';
  stopTimer();
  show('results');
}

async function copyLink() {
  const link = $('#shareLink').value;
  try {
    await navigator.clipboard.writeText(link);
    $('#copyMsg').textContent = 'Link copied. Paste it to a friend.';
  } catch (e) {
    $('#shareLink').select();
    $('#copyMsg').textContent = 'Your browser blocked copying, so the link is selected. Copy it by hand.';
  }
}

/* ---------- wiring ---------- */
$('#themeGrid').addEventListener('click', e => {
  const b = e.target.closest('.theme');
  if (!b) return;
  theme = b.dataset.key;
  store.set('theme', theme);
  if (pending && pending.theme !== theme) { pending = null; $('#challengeBanner').hidden = true; clearHash(); }
  paintThemes();
});
$('#setupForm').addEventListener('submit', e => { e.preventDefault(); start(); });
$('#answerForm').addEventListener('submit', e => { e.preventDefault(); submit($('#answerInput').value); });
$('#skipBtn').addEventListener('click', () => submit(''));
$('#nextBtn').addEventListener('click', next);
$('#copyBtn').addEventListener('click', copyLink);
$('#againBtn').addEventListener('click', () => { const t = game.theme; clearHash(); theme = t; pending = null; goHome(); start(); });
$('#menuBtn').addEventListener('click', () => { clearHash(); goHome(); });
$('#homeLink').addEventListener('click', e => { e.preventDefault(); clearHash(); goHome(); });
$('#codeForm').addEventListener('submit', e => {
  e.preventDefault();
  const ok = loadChallenge($('#codeInput').value);
  $('#codeErr').hidden = ok;
  if (ok) { $('#challengeBanner').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#playerName').focus({ preventScroll: true }); }
});
window.addEventListener('hashchange', () => {
  if (ignoreHash) return;
  if (loadChallenge(location.hash)) goHomeKeepingChallenge();
});
function goHomeKeepingChallenge() { stopTimer(); game = null; $('#hud').textContent = ''; show('home'); }

paintHero();
$('#playerName').value = store.get('name') || '';
paintThemes();
if (location.hash.length > 1) loadChallenge(location.hash);
}

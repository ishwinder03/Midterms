/*
 * Fathom engine: answer matching, rarity scoring, seeded games and
 * challenge codes. No DOM here, so it also runs under Node for tests.
 */
(function (root) {
const MAX_DEPTH = 10994;          // Challenger Deep, metres
const RAREST_P = 0.01;            // % share that reaches the very bottom
const ROUNDS = 7;

const ZONES = [
  { top: 0,    name: 'Sunlight Zone',  note: 'Everyone swims here' },
  { top: 200,  name: 'Twilight Zone',  note: 'Light starts to fade' },
  { top: 1000, name: 'Midnight Zone',  note: 'Only the curious go this deep' },
  { top: 4000, name: 'Abyssal Zone',   note: 'Hardly anyone said this' },
  { top: 6000, name: 'Hadal Zone',     note: 'Trench-level rarity' }
];

const RANKS = [
  [0, 'Beachcomber'], [5000, 'Snorkeler'], [12000, 'Reef Diver'],
  [20000, 'Twilight Diver'], [30000, 'Midnight Explorer'],
  [42000, 'Abyss Walker'], [55000, 'Trench Legend']
];

/* ---------- text matching ---------- */
function normalize(s) {
  return String(s || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/\bst\.?\s+/g, 'saint ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '')
    .replace(/ /g, '');
}

function lev(a, b, cap) {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return prev[b.length];
}

/* ---------- question compilation ---------- */
const cache = new Map();
function compile(question) {
  if (cache.has(question)) return cache.get(question);
  const def = question.d || 0.3;
  const entries = question.a.split('|').map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/^(.*?)(?::\s*([\d.]+))?$/);
    const names = m[1].split('/').map(x => x.trim()).filter(Boolean);
    return { name: names[0], names, w: m[2] ? parseFloat(m[2]) : def };
  });
  const total = entries.reduce((t, e) => t + e.w, 0);
  const keys = new Map();
  entries.forEach((e, i) => {
    e.index = i;
    e.p = (100 * e.w) / total;
    e.depth = depthFor(e.p);
    e.names.forEach(n => { const k = normalize(n); if (k && !keys.has(k)) keys.set(k, i); });
  });
  const c = { question, entries, keys };
  cache.set(question, c);
  return c;
}

/* Rarity (share of players, in %) -> depth in metres. */
function depthFor(p) {
  const span = Math.log10(100 / RAREST_P);
  const r = Math.min(1, Math.max(0, Math.log10(100 / Math.max(p, 1e-9)) / span));
  return Math.round(MAX_DEPTH * Math.pow(r, 2.4));
}

/* Inverse of depthFor: the share (in %) that lands at a given depth. */
function shareAt(depth) {
  const r = Math.pow(Math.min(1, depth / MAX_DEPTH), 1 / 2.4);
  return 100 / Math.pow(10, r * Math.log10(100 / RAREST_P));
}

function zoneFor(depth) {
  let z = ZONES[0];
  for (const zone of ZONES) if (depth >= zone.top) z = zone;
  return z;
}

function rankFor(total) {
  let r = RANKS[0][1];
  for (const [min, name] of RANKS) if (total >= min) r = name;
  return r;
}

/* Returns the matched entry or null. */
function match(question, raw) {
  const c = compile(question);
  const k = normalize(raw);
  if (!k) return null;
  const tries = [k, k.replace(/es$/, ''), k.replace(/s$/, ''), k + 's'];
  for (const t of tries) if (c.keys.has(t)) return c.entries[c.keys.get(t)];
  if (k.length < 5) return null;
  const cap = k.length >= 10 ? 2 : 1;
  let best = null, bestD = cap + 1, tie = false;
  for (const [key, i] of c.keys) {
    if (key[0] !== k[0]) continue;
    const d = lev(k, key, cap);
    if (d < bestD) { best = i; bestD = d; tie = false; }
    else if (d === bestD && best !== i) tie = true;
  }
  return best !== null && !tie ? c.entries[best] : null;
}

function score(question, raw) {
  const e = match(question, raw);
  if (!e) return { valid: false, depth: 0, entry: null, zone: null };
  return { valid: true, depth: e.depth, entry: e, zone: zoneFor(e.depth), p: e.p };
}

/* ---------- seeded games ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pool(themes, key) {
  if (key === 'mix') return themes.flatMap(t => t.questions.map(q => ({ ...q, theme: t.name, _q: q })));
  const t = themes.find(x => x.key === key);
  return t ? t.questions.map(q => ({ ...q, theme: t.name, _q: q })) : [];
}

function pickQuestions(themes, key, seed) {
  const list = pool(themes, key);
  const r = rng(seed);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, ROUNDS).map(x => x._q);
}

function newSeed() { return Math.floor(Math.random() * 60466175) + 1; }

/* ---------- challenge codes: vs1-geo-ab12c-Name-4-0-1a-... ---------- */
function encodeChallenge(theme, seed, name, answerIdx) {
  const n = String(name || 'Diver').replace(/[^A-Za-z0-9]/g, '').slice(0, 14) || 'Diver';
  const a = answerIdx.map(i => (i == null || i < 0 ? '0' : (i + 1).toString(36)));
  return ['vs1', theme, seed.toString(36), n].concat(a).join('-');
}

function decodeChallenge(themes, code) {
  const parts = String(code || '').trim().replace(/^#/, '').split('-');
  if (parts.length !== 4 + ROUNDS || parts[0] !== 'vs1') return null;
  const [, theme, s, name] = parts;
  if (theme !== 'mix' && !themes.some(t => t.key === theme)) return null;
  const seed = parseInt(s, 36);
  if (!Number.isFinite(seed) || seed <= 0) return null;
  const questions = pickQuestions(themes, theme, seed);
  const answers = parts.slice(4).map((x, r) => {
    const i = parseInt(x, 36) - 1;
    const c = questions[r] && compile(questions[r]);
    return c && i >= 0 && i < c.entries.length ? c.entries[i] : null;
  });
  return { theme, seed, name, answers, total: answers.reduce((t, e) => t + (e ? e.depth : 0), 0) };
}

const api = {
  MAX_DEPTH, ROUNDS, ZONES, normalize, shareAt, compile, match, score, depthFor, zoneFor,
  rankFor, pickQuestions, newSeed, encodeChallenge, decodeChallenge
};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.FathomEngine = api;
})(this);

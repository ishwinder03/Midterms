// Run with: node tests/engine.test.js
const assert = require('assert');
const E = require('../js/engine.js');
const { THEMES } = require('../js/data.js');

let failures = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failures++; console.log('FAIL ' + name + '\n     ' + e.message); }
}

const find = (theme, text) => THEMES.find(t => t.key === theme).questions.find(q => q.q.includes(text));

test('every question has at least 7 answers and no alias collisions', () => {
  for (const t of THEMES) for (const q of t.questions) {
    const c = E.compile(q);
    assert(c.entries.length >= 7, q.q + ' has too few answers');
    const seen = new Map();
    for (const e of c.entries) for (const n of e.names) {
      const k = E.normalize(n);
      if (seen.has(k) && seen.get(k) !== e.index)
        throw new Error(`${q.q}: "${n}" collides with "${c.entries[seen.get(k)].name}"`);
      seen.set(k, e.index);
    }
  }
});

test('each theme has at least 7 questions', () => {
  for (const t of THEMES) assert(t.questions.length >= 7, t.name);
});

test('list sizes for closed sets', () => {
  assert.strictEqual(E.compile(find('geo', 'Africa')).entries.length, 54);
  assert.strictEqual(E.compile(find('geo', 'US state')).entries.length, 50);
  assert.strictEqual(E.compile(find('sci', 'chemical element')).entries.length, 118);
  assert.strictEqual(E.compile(find('sci', 'constellation')).entries.length, 88);
  assert.strictEqual(E.compile(find('sport', 'NBA')).entries.length, 30);
  assert.strictEqual(E.compile(find('sport', 'NFL')).entries.length, 32);
  assert.strictEqual(E.compile(find('geo', 'land border with China')).entries.length, 14);
  assert.strictEqual(E.compile(find('geo', 'Canadian')).entries.length, 13);
});

test('matching is forgiving but not sloppy', () => {
  const africa = find('geo', 'Africa');
  assert.strictEqual(E.match(africa, "côte d'ivoire").name, 'Ivory Coast');
  assert.strictEqual(E.match(africa, 'the gambia').name, 'Gambia');
  assert.strictEqual(E.match(africa, 'Madagasgar').name, 'Madagascar');
  assert.strictEqual(E.match(africa, 'Niger').name, 'Niger');
  assert.strictEqual(E.match(africa, 'France'), null);
  const europe = find('geo', 'country in Europe');
  assert.strictEqual(E.match(europe, 'Australia'), null);
  assert.strictEqual(E.match(europe, 'holland').name, 'Netherlands');
  const s = find('geo', 'starts with S');
  assert.strictEqual(E.match(s, 'St. Lucia').name, 'Saint Lucia');
  const veg = find('food', 'vegetable');
  assert.strictEqual(E.match(veg, 'carrots').name, 'Carrot');
  const insect = find('ani', 'insect');
  assert.strictEqual(E.match(insect, 'spider'), null);
  const pixar = find('screen', 'Pixar');
  assert.strictEqual(E.match(pixar, 'Cars 2').name, 'Cars 2');
  assert.strictEqual(E.match(pixar, 'wall-e').name, 'WALL-E');
});

test('rarer answers dive deeper', () => {
  const q = find('geo', 'Africa');
  const egypt = E.score(q, 'Egypt'), comoros = E.score(q, 'Comoros');
  assert(egypt.depth < 1000, 'Egypt should be shallow: ' + egypt.depth);
  assert(comoros.depth > 4000, 'Comoros should be abyssal or deeper: ' + comoros.depth);
  assert.strictEqual(E.score(q, 'Atlantis').depth, 0);
});

test('seeded games and challenge codes round-trip', () => {
  const a = E.pickQuestions(THEMES, 'geo', 12345), b = E.pickQuestions(THEMES, 'geo', 12345);
  assert.deepStrictEqual(a.map(q => q.q), b.map(q => q.q));
  assert.strictEqual(a.length, 7);
  const idx = a.map((q, i) => (i === 2 ? -1 : 0));
  const code = E.encodeChallenge('geo', 12345, 'Ish u!', idx);
  assert(/^[A-Za-z0-9-]+$/.test(code));
  const d = E.decodeChallenge(THEMES, code);
  assert.strictEqual(d.name, 'Ishu');
  assert.strictEqual(d.answers[2], null);
  assert.strictEqual(d.answers[0].name, E.compile(a[0]).entries[0].name);
  const mix = E.pickQuestions(THEMES, 'mix', 99);
  assert.strictEqual(mix.length, 7);
  assert(E.decodeChallenge(THEMES, 'vs1-nope-1-x-0-0-0-0-0-0-0') === null);
});

if (failures) { console.log(`\n${failures} failing`); process.exit(1); }
console.log('\nall passing');

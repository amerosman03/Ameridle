import assert from "node:assert/strict";
import {
  day,
  resetAt,
  schedule,
  fresh,
  solved,
  won,
  count,
  guess,
  catalog,
  stats,
  heat,
  norm,
  measure,
} from "../game.js";
import states from "../states.json" with { type: "json" };
const db = catalog(states),
  pool = schedule(states);
assert.equal(db.names.length, 50);
assert.equal(pool.length, 150);
assert.deepEqual(pool, schedule(states));
assert.equal(new Set(pool.map(String)).size, 150);
for (const [i, [c, id]] of pool.entries()) {
  const s = states[c];
  assert.notEqual(c, pool[(i + 1) % 150][0]);
  assert.equal(new Set(s.answers).size, 3);
  assert.equal(Object.keys(s.miles).length, 49);
  for (const [k, d] of Object.entries(s.miles)) {
    assert(d >= 0 && d === states[k].miles[c]);
  }
  const city = db.byState[c].find((x) => x.id === id);
  assert.equal(
    db.byState[c].filter((x) => x.keys.includes(norm(city.name))).length,
    1,
  );
  const g = fresh([c, id]);
  assert(!guess(g, null));
  assert(guess(g, c));
  assert(solved(g));
  assert(guess(g, id));
  assert(won(g));
  assert(!guess(g, id));
  assert.equal(count(g), 2);
}
for (const [a, b] of [
  "AZCO",
  "MIIL",
  "MIMN",
  "MIOH",
  "CTNY",
  "NYRI",
  "GATN",
].map((x) => [x.slice(0, 2), x.slice(2)]))
  assert.equal(states[a].miles[b], 0);
assert(Math.abs(states.AK.miles.WA - 505) < 2);
assert(Math.abs(states.HI.miles.CA - 2283) < 2);
assert(states.MI.miles.PA > 100 && states.MI.miles.PA < 120);
for (const [city, limits] of [
  [true, [15, 40, 100, 200]],
  [false, [25, 150, 400, 800]],
]) {
  for (const [i, d] of limits.entries()) {
    assert.equal(heat(d, city, false), i);
    assert.equal(heat(d + 0.001, city, false), i + 1);
  }
  assert.equal(heat(0, city, true), 5);
  assert.equal(heat(0, city, false), 0);
}
for (const [when, n] of [
  ["2026-03-08T05:00Z", 23],
  ["2026-11-01T04:00Z", 25],
]) {
  let t = Date.parse(when);
  assert.equal(day(t - 1) + 1, day(t));
  assert.equal(resetAt(day(t)), t + n * 3600000);
}
for (let i = 1; i < 1500; i++) {
  assert.equal(day(resetAt(i)), i + 1);
  assert.equal(day(resetAt(i) - 1), i);
}
const h = {};
for (let i of [1, 2, 4]) {
  let g = (h[i] = fresh(pool[i]));
  if (i === 4) {
    guess(g, pool[i - 1][0]);
    assert(!guess(g, pool[i - 1][0]));
  }
  guess(g, g.code);
  guess(g, g.id);
}
let s = stats(h, 4);
assert.deepEqual(
  [s.run, s.longest, s.avg, s.state, s.city, s.best, s.dist],
  [1, 2, "2.3", "1.3", "1.0", 2, { 2: 2, 3: 1 }],
);
assert.equal(stats(h, 6).run, 0);
assert.equal(norm("Saint Louis"), norm("St. Louis"));
assert.equal(norm("San José"), norm("san jose"));
const [dear, det, lansing, grand] = [
  "Dearborn",
  "Detroit",
  "Lansing",
  "Grand Rapids",
].map((n) => db.byState.MI.find((x) => x.name === n).p);
assert(measure(dear, det).d < 15);
assert.equal(measure(grand, det).dir, "E");
assert.equal(measure(lansing, det).dir, "E");
console.log(
  "Passed 150 puzzles, 50 state tables, proximity, direction, aliases, scoring, statistics and 1,499 Eastern midnights",
);

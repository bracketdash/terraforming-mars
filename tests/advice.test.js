// Run with: npm test, or node tests/advice.test.js
'use strict';
var M = require('../tracker.js'), A = require('../advice.js');
const { check, eq, done } = require('./check.js').suite();

var seed = 5;
function rand(k) { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % k; }
function copy(s) { return JSON.parse(JSON.stringify(s)); }
// A game somewhere in the middle, further along in later generations.
function middle(gen) {
  var s = M.newGame(), p = gen / 14 * 0.8;
  s.gen = gen; s.temp = -30 + 2 * rand(Math.ceil(19 * p) + 1); s.oxygen = rand(Math.ceil(14 * p) + 1); s.oceans = rand(Math.ceil(11 * p) + 1);
  s.greeneryCost = 7 + rand(2);
  s.res = { mc: rand(50), steel: rand(4), titanium: rand(4), plants: rand(8), energy: rand(4), heat: rand(10) };
  s.prod = { mc: rand(12) - 1, steel: rand(3), titanium: rand(3), plants: rand(5), energy: rand(4), heat: rand(5) };
  return M.normalize(s);
}

// ---- every plan follows the real rules and ends where it says
var DO = { greeneryPlants: M.greenery, heat: M.heatToTemp }, wrong = 0;
for (var i = 0; i < 300; i++) {
  var s = middle(1 + rand(14)), f = A.forecast(s), k = 0;
  for (;;) {
    while (k < f.steps.length && f.steps[k][0] === s.gen) {
      var id = f.steps[k++][1], r = DO[id] ? DO[id](s) : M.project(s, id);
      if (!r) { wrong++; break; }
      s = r.state;
    }
    if (M.terraformed(s) || s.gen >= 14) break;
    s = M.production(s).state;
  }
  if (M.stepsLeft(s) !== f.short || s.gen !== f.gen) wrong++;
}
eq('300 plans replayed through the rules', wrong, 0);

// ---- against a full search of the last generations
function full(start) {
  var memo = new Map();
  function go(s, from) {
    var key = JSON.stringify(s) + from;
    if (memo.has(key)) return memo.get(key);
    var c = s, x;
    while (c.oxygen < 14 && (x = M.greenery(c))) c = x.state;
    while ((x = M.heatToTemp(c))) c = x.state;
    var b = M.stepsLeft(c);
    ['powerPlant', 'asteroid', 'aquifer', 'greenery'].forEach(function (id, n) {
      if (!b || n < from || (id === 'powerPlant' && c.gen > 12) || (id === 'greenery' && c.oxygen >= 14)) return;
      var r = M.project(c, id);
      if (r) b = Math.min(b, go(r.state, n));
    });
    if (b && c.gen < 14) b = Math.min(b, go(M.production(c).state, 0));
    memo.set(key, b);
    return b;
  }
  return go(start, 0);
}
var same = 0, far = 0, N = 120;
for (i = 0; i < N; i++) {
  s = middle(11 + rand(4));
  var off = A.forecast(s).short - full(s);
  if (off === 0) same++;
  if (off < 0 || off > 1) far++;
}
check('the best ending at least 95% of the time', same >= N * 0.95, same);
eq('never better than possible, or more than a step off', far, 0);

// ---- "this much more each generation" is just enough
var near = 0;
for (i = 0; i < 60; i++) {
  s = middle(1 + rand(14)); f = A.forecast(s);
  if (f.short ? A.best(s, f.need).short || !A.best(s, f.need - 1).short : f.need) near++;
}
eq('the money needed', near, 0);

// ---- card values against playing ahead: how much money now would do the same?
function reach(s) {
  return Math.min.apply(null, A.WAYS.map(function (w) { return A.gap(A.play(A.flat(s), s.greeneryCost, w, 0), s.greeneryCost); }));
}
[[4, 0.35], [7, 0.15], [10, 0.15]].forEach(function (g) {
  ['mc', 'plants', 'energy', 'heat'].forEach(function (res) {
    var played = 0, said = 0;
    for (var i = 0; i < 40; i++) {
      var s = middle(g[0]), more = copy(s), rich = copy(s), was = reach(s);
      more.prod[res] += 3; rich.res.mc += 20;
      var each = (was - reach(rich)) / 20;
      if (each < 0.3) continue;
      played += (was - reach(more)) / each; said += A.value(more) - A.value(s);
    }
    check('+3 ' + res + ' production in generation ' + g[0], Math.abs(said / played - 1) < g[1], [played, said]);
  });
});

// ---- values that are easy to see
function at(over, res, prod) { var s = Object.assign(M.newGame(), over); Object.assign(s.res, res || {}); Object.assign(s.prod, prod || {}); return M.normalize(s); }
function card(over) { return M.normalizeCard(over); }
var mid = at({ gen: 6 }, { mc: 40 });
eq('an ocean is worth an aquifer', A.judge(mid, card({ cost: 10, oceans: 1 })).worth, 18);
eq('a temperature step, an asteroid', A.judge(mid, card({ cost: 10, temp: 1 })).worth, 14);
eq('MC is MC', A.judge(mid, card({ cost: 10, res: { mc: 7 } })).worth, 7);
eq('8 plants, a greenery', A.judge(mid, card({ res: { plants: 8 } })).worth, 23);
var last = at({ gen: 14 }, { mc: 40 });
eq('production is worth nothing at the end', A.judge(last, card({ cost: 5, prod: { mc: 5, plants: 3, heat: 3, energy: 3, steel: 3 } })).worth, 0);
eq('nor energy in generation 13', Math.round(A.worthOfProduction(at({ gen: 13 })).energy), 0);
var warm = at({ gen: 6, temp: 8 }, { mc: 40 });
eq('heat is worth nothing once it is warm', A.judge(warm, card({ res: { heat: 9 }, prod: { heat: 4 }, temp: 1 })).worth, 0);
eq('verdicts', [30, 18, 5].map(function (c) { return A.judge(at({ gen: 6 }, { mc: 90 }), card({ cost: c, oceans: 1 })).verdict; }), ['poor', 'even', 'good']);
eq('buying it first adds 3', A.judge(mid, card({ cost: 10, buy: true })).price, 13);
check('a card you can not pay for still gets a value', A.judge(at({ gen: 6 }), card({ cost: 10, oceans: 1 })).worth === 18 && !!A.judge(at({ gen: 6 }), card({ cost: 10, oceans: 1 })).problem);

// ---- focus
eq('bare start: oxygen is the dear gap', A.focus(at({})).title, 'Look for plant production');
check('covered oxygen turns to heat', /heat/.test(A.focus(at({ gen: 4 }, {}, { plants: 12 })).title));
check('all covered but oceans', /oceans/.test(A.focus(at({ gen: 4 }, {}, { plants: 12, heat: 16 })).title));
check('late: no new production', /raising Mars/.test(A.focus(at({ gen: 12 })).title));
check('last: no production at all', /everything/.test(A.focus(at({ gen: 14 })).title));
eq('no advice once it is over', [A.focus(at({ ended: true, gen: 14 })), A.forecast(at({ ended: true, gen: 14 }))], [null, null]);

done();

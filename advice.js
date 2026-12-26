/* Terraforming Mars Helper: the advice. The rules live in tracker.js.
 * It can't see your cards or the map, so everything here is "if you play no
 * more cards": only the conversions and the standard projects.
 */
(function (root) {
  'use strict';
  var M = typeof module !== 'undefined' && module.exports ? require('./tracker.js') : root.Mars;

  var LAST = M.LAST_GEN;
  var COST = {};
  M.PROJECTS.forEach(function (p) { COST[p.id] = p.cost; });
  var PRICE = { temp: COST.asteroid, oxygen: COST.greenery, oceans: COST.aquifer };   // one step, bought outright
  var PROJECT = { temp: 'asteroid', oxygen: 'greenery', oceans: 'aquifer' };
  var PARAMS = ['temp', 'oxygen', 'oceans'];

  function left(s) {
    return { temp: (M.TEMP.max - s.temp) / M.TEMP.step, oxygen: M.OXYGEN.max - s.oxygen, oceans: M.OCEANS.max - s.oceans };
  }

  /* ---------- playing the rest of the game ---------- */

  // The numbers in one flat object: thousands of games are played for each answer.
  function flat(s) {
    var l = left(s);
    return { gen: s.gen, t: l.temp, o: l.oxygen, w: l.oceans, tr: s.tr, mc: s.res.mc, plants: s.res.plants,
      energy: s.res.energy, heat: s.res.heat, pmc: s.prod.mc, pplants: s.prod.plants, penergy: s.prod.energy, pheat: s.prod.heat };
  }
  var T24 = (M.TEMP.max + 24) / 2, T20 = (M.TEMP.max + 20) / 2, T0 = M.TEMP.max / 2;   // steps left at −24, −20 and 0 °C
  function ocean(f) { if (f.w > 0) { f.w--; f.tr++; } }
  function warm(f) {
    if (f.t <= 0) return;
    f.t--; f.tr++;
    if (f.t === T24 || f.t === T20) f.pheat++;
    if (f.t === T0) ocean(f);
  }
  function air(f) { if (f.o > 0) { f.o--; f.tr++; if (f.o === M.OXYGEN.max - 8) warm(f); } }

  // Heat still to come in time to be spent, and plants. Energy takes a generation longer.
  function heatToCome(f) {
    var n = LAST - f.gen;
    return f.heat + (n > 0 ? f.energy + n * f.pheat + (n - 1) * f.penergy : 0);
  }
  function plantsToCome(f) { return f.plants + (LAST - f.gen) * f.pplants; }

  // Play to the end one way: how many power plants to buy first, which number
  // to buy first after that, and whether to leave steps that heat and plants
  // will cover anyway.
  function play(f, cost, way, extra, log) {
    var plants = way.plants;
    for (;;) {
      f.mc += extra;
      while (f.plants >= cost && f.o > 0) { f.plants -= cost; air(f); if (log) log.push([f.gen, 'greeneryPlants']); }
      while (f.heat >= M.HEAT_FOR_TEMP && f.t > 0) { f.heat -= M.HEAT_FOR_TEMP; warm(f); if (log) log.push([f.gen, 'heat']); }
      while (plants > 0 && f.gen < LAST - 1 && f.mc >= COST.powerPlant) {
        f.mc -= COST.powerPlant; f.penergy++; plants--;
        if (log) log.push([f.gen, 'powerPlant']);
      }
      for (var i = 0; i < 3; i++) {
        var p = way.order[i];
        for (;;) {
          if (f.mc < PRICE[p]) break;
          var need = p === 'temp' ? f.t : p === 'oxygen' ? f.o : f.w;
          if (way.leave) {
            if (p === 'temp') need -= Math.floor(heatToCome(f) / M.HEAT_FOR_TEMP) + (f.o > M.OXYGEN.max - 8 ? 1 : 0);
            else if (p === 'oxygen') need -= Math.floor(plantsToCome(f) / cost);
            else need -= f.t > T0 ? 1 : 0;
          }
          if (need <= 0) break;
          f.mc -= PRICE[p];
          if (p === 'temp') warm(f); else if (p === 'oxygen') air(f); else ocean(f);
          if (log) log.push([f.gen, PROJECT[p]]);
        }
      }
      if (f.t + f.o + f.w === 0 || f.gen >= LAST) return f;
      f.heat += f.energy + f.pheat; f.energy = f.penergy;
      f.mc += f.tr + f.pmc; f.plants += f.pplants;
      f.gen++;
    }
  }

  var ORDERS = [['temp', 'oceans', 'oxygen'], ['temp', 'oxygen', 'oceans'], ['oceans', 'temp', 'oxygen'],
    ['oceans', 'oxygen', 'temp'], ['oxygen', 'temp', 'oceans'], ['oxygen', 'oceans', 'temp']];
  var WAYS = [];
  [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15].forEach(function (plants) {
    ORDERS.forEach(function (order) { [true, false].forEach(function (leave) { WAYS.push({ plants: plants, order: order, leave: leave }); }); });
  });

  // What finishing from here would still cost, less what's in hand.
  function gap(f, cost) {
    return Math.max(0, f.t * PRICE.temp - f.heat * PRICE.temp / M.HEAT_FOR_TEMP) + Math.max(0, f.o * PRICE.oxygen - f.plants * PRICE.oxygen / cost) +
      f.w * PRICE.oceans - f.mc;
  }

  // The best of those ways: fewest steps short, then soonest, then nearest.
  function best(s, extra) {
    var top = null;
    WAYS.forEach(function (way) {
      if (way.plants && s.gen >= LAST - 1) return;
      var f = play(flat(s), s.greeneryCost, way, extra || 0);
      var short = f.t + f.o + f.w, g = gap(f, s.greeneryCost);
      if (!top || short < top.short || (short === top.short && (f.gen < top.gen || (f.gen === top.gen && g < top.gap)))) {
        top = { short: short, gen: f.gen, gap: g, way: way, end: f };
      }
    });
    return top;
  }

  // How the game ends from here with no more cards, the first thing to do about
  // it, and how much more money each generation would be enough to win.
  function forecast(s) {
    if (s.ended) return null;
    var top = best(s), log = [], need = 0;
    play(flat(s), s.greeneryCost, top.way, 0, log);
    if (top.short) {
      var lo = 0, hi = 800;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (best(s, mid).short) lo = mid; else hi = mid; }
      need = hi;
    }
    var now = log.filter(function (a) { return a[0] === s.gen; });
    return { short: top.short, gen: top.gen, need: need, steps: log, next: now.length ? now[0][1] : 'production',
      left: { temp: top.end.t, oxygen: top.end.o, oceans: top.end.w } };
  }

  /* ---------- what things are worth, in MegaCredits today ---------- */

  // A 14 MC asteroid pays back 1 MC every generation after it, so money now is
  // worth more than money later: about one part in 14 for each generation.
  var GROWTH = 1 + 1 / COST.asteroid;
  // One of something produced from now on: how many arrive in time, and what
  // they come to in today's terms. Energy is a generation late.
  function stream(s, late) {
    var n = Math.max(0, LAST - s.gen - (late || 0)), sum = 0;
    for (var k = 1; k <= n; k++) sum += Math.pow(GROWTH, -(k + (late || 0)));
    return sum;
  }

  // What this board is worth: money coming, less what's left to pay for. Heat
  // and plants count only for steps Mars still needs.
  function value(s) {
    var l = left(s), f = flat(s), n = stream(s);
    var heat = f.heat + (s.gen < LAST ? f.energy / GROWTH : 0) + n * f.pheat + stream(s, 1) * f.penergy;
    var plants = f.plants + n * f.pplants;
    var heatAll = heatToCome(f), plantsAll = plantsToCome(f);
    var heatRoom = l.temp * M.HEAT_FOR_TEMP, plantRoom = l.oxygen * s.greeneryCost;
    if (heatAll > heatRoom) heat *= heatRoom / heatAll;
    if (plantsAll > plantRoom) plants *= plantRoom / plantsAll;
    return f.mc + n * (f.pmc + f.tr - M.trFloor(s)) +
      s.steelValue * (s.res.steel + n * s.prod.steel) + s.titaniumValue * (s.res.titanium + n * s.prod.titanium) +
      (heat - heatRoom) * PRICE.temp / M.HEAT_FOR_TEMP + (plants - plantRoom) * PRICE.oxygen / s.greeneryCost -
      l.oceans * PRICE.oceans;
  }

  // What one more of each production is worth.
  function worthOfProduction(s) {
    var out = {}, was = value(s);
    M.RES.forEach(function (r) { var c = JSON.parse(JSON.stringify(s)); c.prod[r]++; out[r] = value(c) - was; });
    return out;
  }

  /* ---------- checking a card ---------- */

  function price(card) { return card.cost + (card.buy ? M.CARD_COST : 0); }

  // What a card is worth against its price, and what playing it does to the pace.
  function judge(s, card) {
    var c = M.applyCard(s, card).state, gain = Math.round(value(c) - value(s)), pay = price(card);
    var played = M.playCard(s, card), out = { worth: gain, price: pay, problem: played.problem || '', pay: played.pay };
    out.verdict = gain >= pay * 1.15 && gain - pay >= 2 ? 'good' : gain >= pay * 0.85 && gain > 0 ? 'even' : 'poor';
    if (!played.problem) {
      var before = best(s), after = best(played.state);
      out.short = [before.short, after.short]; out.gen = [before.gen, after.gen];
    }
    return out;
  }

  /* ---------- what to focus on ---------- */

  // The number with the dearest gap: what heat and plants on the way won't cover.
  function gaps(s) {
    var l = left(s), f = flat(s);
    var temp = Math.max(0, l.temp - Math.floor(heatToCome(f) / M.HEAT_FOR_TEMP));
    var oxygen = Math.max(0, l.oxygen - Math.floor(plantsToCome(f) / s.greeneryCost));
    return { temp: temp, oxygen: oxygen, oceans: l.oceans };
  }
  function steps(n, what) { return n + ' ' + what + ' step' + (n === 1 ? '' : 's'); }

  function focus(s) {
    if (s.ended || M.terraformed(s)) return null;
    var g = gaps(s), n = LAST - s.gen, l = left(s);
    var what = { temp: g.temp * PRICE.temp, oxygen: g.oxygen * PRICE.oxygen };
    if (n === 0) return { title: 'Turn everything into steps', why: 'This is the last generation, so production is worth nothing now.' };
    if (n <= 2) return { title: 'Spend it all on raising Mars', why: 'New production has too little time left to pay you back.' };
    if (!what.temp && !what.oxygen) {
      return g.oceans
        ? { title: 'Look for money and oceans', why: (l.temp + l.oxygen ? 'Your heat and plants will cover the rest. ' : '') + 'Only ' + g.oceans + ' ocean' + (g.oceans === 1 ? ' is' : 's are') + ' left to pay for.' }
        : { title: 'Raise Mars early', why: 'Heat and plants will cover every step left. Sooner means more income.' };
    }
    var p = what.oxygen >= what.temp ? 'oxygen' : 'temp', thing = p === 'oxygen' ? 'plants' : 'heat';
    var word = p === 'oxygen' ? 'oxygen' : 'temperature';
    var cover = l[p] - g[p];
    var why = (cover ? 'Your ' + thing + ' will cover ' + cover + ' of the ' + steps(l[p], word) + ' left.' : 'Nothing covers the ' + steps(l[p], word) + ' left.');
    if (n <= 5) return { title: 'Raise Mars first, then ' + thing, why: why + ' Only cheap production pays now.' };
    return { title: thing === 'plants' ? 'Look for plant production' : 'Look for heat and energy production', why: why + ' They cost ' + PRICE[p] + ' MC each.' };
  }

  var api = { judge: judge, price: price, focus: focus, gaps: gaps, best: best, play: play, flat: flat, WAYS: WAYS, forecast: forecast, value: value, gap: gap, left: left,
    worthOfProduction: worthOfProduction, stream: stream, PRICE: PRICE, PARAMS: PARAMS, heatToCome: heatToCome, plantsToCome: plantsToCome };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MarsAdvice = api;
})(this);

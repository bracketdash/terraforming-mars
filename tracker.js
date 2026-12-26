/* Terraforming Mars Helper: the rules of the numbers.
 * Every function takes a state and returns a new state (or null when the
 * move isn't allowed in a base-game solo game), plus a short log of what changed.
 */
(function (root) {
  'use strict';

  var RES = ['mc', 'steel', 'titanium', 'plants', 'energy', 'heat'];
  var NAMES = { mc: 'MegaCredits', steel: 'Steel', titanium: 'Titanium', plants: 'Plants', energy: 'Energy', heat: 'Heat' };

  var LAST_GEN = 14;          // a solo game lasts 14 generations
  var START_TR = 14;          // solo games start at TR 14
  var TEMP = { min: -30, max: 8, step: 2 };
  var OXYGEN = { min: 0, max: 14 };
  var OCEANS = { min: 0, max: 9 };
  var HEAT_FOR_TEMP = 8;
  var CARD_COST = 3;

  // What the player can set, and the only values a base game allows.
  var LIMITS = {
    gen: [1, LAST_GEN],
    tr: [START_TR, 99],
    stock: [0, 999],
    prod: [0, 99],
    mcProd: [-5, 99],             // MegaCredit production may drop to -5
    steelValue: [2, 3],           // 2, or 3 with Advanced Alloys
    titaniumValue: [3, 5],        // 3, +1 for Advanced Alloys, +1 for Phobolog
    greeneryCost: [7, 8]          // 8, or 7 for Ecoline
  };

  var PROJECTS = [
    { id: 'powerPlant', name: 'Power plant', cost: 11, does: '+1 energy production' },
    { id: 'asteroid', name: 'Asteroid', cost: 14, does: '+1 temperature step' },
    { id: 'aquifer', name: 'Aquifer', cost: 18, does: '+1 ocean' },
    { id: 'greenery', name: 'Greenery', cost: 23, does: '+1% oxygen' },
    { id: 'city', name: 'City', cost: 25, does: '+1 MegaCredit production' }
  ];

  function blankRes() { var o = {}; RES.forEach(function (r) { o[r] = 0; }); return o; }

  function newGame() {
    return {
      gen: 1, temp: TEMP.min, oxygen: OXYGEN.min, oceans: OCEANS.min, tr: START_TR,
      res: blankRes(), prod: blankRes(),
      steelValue: 2, titaniumValue: 3, greeneryCost: 8,
      ended: false
    };
  }

  function copy(s) { return JSON.parse(JSON.stringify(s)); }
  function clampInt(v, lo, hi) {
    v = Math.round(Number(v));
    if (!isFinite(v)) v = lo;
    return Math.min(hi, Math.max(lo, v));
  }

  // Each step of a global parameter came with 1 TR, and TR never drops in a
  // base solo game, so TR can't be lower than 14 plus every step so far.
  function trFloor(s) {
    return START_TR + (s.temp - TEMP.min) / TEMP.step + (s.oxygen - OXYGEN.min) + (s.oceans - OCEANS.min);
  }
  function stepsLeft(s) {
    return (TEMP.max - s.temp) / TEMP.step + (OXYGEN.max - s.oxygen) + (OCEANS.max - s.oceans);
  }
  function terraformed(s) { return stepsLeft(s) === 0; }

  // Bring any state (saved, or typed in) back inside the rules.
  function normalize(input) {
    var s = newGame();
    var i = input || {};
    s.gen = clampInt(i.gen != null ? i.gen : 1, LIMITS.gen[0], LIMITS.gen[1]);
    var t = clampInt(i.temp != null ? i.temp : TEMP.min, TEMP.min, TEMP.max);
    s.temp = t - ((t - TEMP.min) % TEMP.step);              // even steps only
    s.oxygen = clampInt(i.oxygen != null ? i.oxygen : 0, OXYGEN.min, OXYGEN.max);
    s.oceans = clampInt(i.oceans != null ? i.oceans : 0, OCEANS.min, OCEANS.max);
    s.tr = clampInt(i.tr != null ? i.tr : START_TR, Math.max(LIMITS.tr[0], trFloor(s)), LIMITS.tr[1]);
    RES.forEach(function (r) {
      s.res[r] = clampInt(i.res ? i.res[r] || 0 : 0, LIMITS.stock[0], LIMITS.stock[1]);
      var pl = r === 'mc' ? LIMITS.mcProd : LIMITS.prod;
      s.prod[r] = clampInt(i.prod ? i.prod[r] || 0 : 0, pl[0], pl[1]);
    });
    s.steelValue = clampInt(i.steelValue || 2, LIMITS.steelValue[0], LIMITS.steelValue[1]);
    s.titaniumValue = clampInt(i.titaniumValue || 3, LIMITS.titaniumValue[0], LIMITS.titaniumValue[1]);
    s.greeneryCost = clampInt(i.greeneryCost || 8, LIMITS.greeneryCost[0], LIMITS.greeneryCost[1]);
    s.ended = i.ended === true;
    return s;
  }

  function fmtTemp(t) { return (t < 0 ? '−' + -t : String(t)) + ' °C'; }

  /* ---------- global parameters, with TR and the board's bonuses ---------- */

  function raiseTemp(s, log) {
    if (s.temp >= TEMP.max) return false;
    s.temp += TEMP.step; s.tr++;
    log.push('Temperature ' + fmtTemp(s.temp) + ' (+1 TR)');
    if (s.temp === -24 || s.temp === -20) {
      s.prod.heat = Math.min(LIMITS.prod[1], s.prod.heat + 1);
      log.push('Bonus: +1 heat production');
    }
    if (s.temp === 0 && s.oceans < OCEANS.max) {
      log.push('Bonus: place an ocean tile');
      raiseOceans(s, log);
    }
    return true;
  }
  function raiseOxygen(s, log) {
    if (s.oxygen >= OXYGEN.max) return false;
    s.oxygen++; s.tr++;
    log.push('Oxygen ' + s.oxygen + '% (+1 TR)');
    if (s.oxygen === 8 && s.temp < TEMP.max) {
      log.push('Bonus: raise the temperature');
      raiseTemp(s, log);
    }
    return true;
  }
  function raiseOceans(s, log) {
    if (s.oceans >= OCEANS.max) return false;
    s.oceans++; s.tr++;
    log.push('Oceans ' + s.oceans + ' of ' + OCEANS.max + ' (+1 TR)');
    return true;
  }
  var RAISE = { temp: raiseTemp, oxygen: raiseOxygen, oceans: raiseOceans };

  function maxed(s, param) {
    return param === 'temp' ? s.temp >= TEMP.max : param === 'oxygen' ? s.oxygen >= OXYGEN.max : s.oceans >= OCEANS.max;
  }

  /* ---------- quick actions ---------- */

  function result(s, log) { s.tr = Math.min(LIMITS.tr[1], s.tr); return { state: s, log: log }; }

  // The game is over after the last production phase; only the final
  // plants-to-greenery conversion is still allowed then, and in a solo game
  // those last greeneries score but don't raise the oxygen.
  function raise(state, param) {
    if (state.ended || !RAISE[param] || maxed(state, param)) return null;
    var s = copy(state), log = [];
    RAISE[param](s, log);
    return result(s, log);
  }

  function greenery(state) {
    if (state.res.plants < state.greeneryCost) return null;
    var s = copy(state), log = [];
    s.res.plants -= s.greeneryCost;
    log.push('Greenery for ' + s.greeneryCost + ' plants');
    if (s.ended) log.push('Final greeneries score but don’t raise the oxygen');
    else if (!raiseOxygen(s, log)) log.push('Oxygen is already at its maximum');
    return result(s, log);
  }

  function heatToTemp(state) {
    if (state.ended || state.res.heat < HEAT_FOR_TEMP || maxed(state, 'temp')) return null;
    var s = copy(state), log = [];
    s.res.heat -= HEAT_FOR_TEMP;
    log.push(HEAT_FOR_TEMP + ' heat spent');
    raiseTemp(s, log);
    return result(s, log);
  }

  function project(state, id) {
    var p = PROJECTS.filter(function (x) { return x.id === id; })[0];
    if (!p || !canProject(state, id)) return null;
    var s = copy(state), log = [];
    s.res.mc -= p.cost;
    log.push(p.name + ' for ' + p.cost + ' MC');
    if (id === 'powerPlant') { s.prod.energy = Math.min(LIMITS.prod[1], s.prod.energy + 1); log.push('+1 energy production'); }
    if (id === 'asteroid') raiseTemp(s, log);
    if (id === 'aquifer') raiseOceans(s, log);
    if (id === 'greenery' && !raiseOxygen(s, log)) log.push('Oxygen is already at its maximum');
    if (id === 'city') { s.prod.mc = Math.min(LIMITS.mcProd[1], s.prod.mc + 1); log.push('+1 MegaCredit production'); }
    return result(s, log);
  }
  function canProject(state, id) {
    var p = PROJECTS.filter(function (x) { return x.id === id; })[0];
    if (!p || state.ended || state.res.mc < p.cost) return false;
    if (id === 'asteroid') return !maxed(state, 'temp');
    if (id === 'aquifer') return !maxed(state, 'oceans');
    return true;
  }

  function buyCard(state) {
    if (state.ended || state.res.mc < CARD_COST) return null;
    var s = copy(state);
    s.res.mc -= CARD_COST;
    return result(s, ['Bought a card for ' + CARD_COST + ' MC']);
  }

  /* ---------- playing a card ---------- */

  function blankCard() {
    return { cost: 0, kind: 'other', buy: false, res: blankRes(), prod: blankRes(), temp: 0, oxygen: 0, oceans: 0, tr: 0 };
  }
  function normalizeCard(input) {
    var c = blankCard(), i = input || {};
    c.cost = clampInt(i.cost || 0, 0, 99);
    c.kind = i.kind === 'building' || i.kind === 'space' ? i.kind : 'other';
    c.buy = i.buy === true;
    RES.forEach(function (r) {
      c.res[r] = clampInt(i.res ? i.res[r] || 0 : 0, -99, 99);
      c.prod[r] = clampInt(i.prod ? i.prod[r] || 0 : 0, -20, 20);
    });
    ['temp', 'oxygen', 'oceans', 'tr'].forEach(function (p) { c[p] = clampInt(i[p] || 0, 0, 9); });
    return c;
  }

  // What a card does, before paying for it. Raises give the board's bonuses.
  function applyCard(state, card) {
    var s = copy(state), log = [];
    RES.forEach(function (r) {
      s.res[r] += card.res[r]; s.prod[r] += card.prod[r];
    });
    s.tr += card.tr;
    ['temp', 'oxygen', 'oceans'].forEach(function (p) {
      for (var k = 0; k < card[p]; k++) RAISE[p](s, log);
    });
    return result(s, log);
  }

  // Steel pays for building cards and titanium for space cards, without giving
  // any away unless the MegaCredits run short.
  function payment(state, card) {
    var metal = card.kind === 'building' ? 'steel' : card.kind === 'space' ? 'titanium' : null;
    var each = metal === 'steel' ? state.steelValue : state.titaniumValue, buy = card.buy ? CARD_COST : 0, n = 0;
    if (metal) {
      n = Math.min(state.res[metal], Math.floor(card.cost / each));
      if (card.cost - n * each + buy > state.res.mc && n * each < card.cost && n < state.res[metal]) n++;
    }
    return { metal: n ? metal : null, count: n, mc: Math.max(0, card.cost - n * each) + buy };
  }

  // Pay for a card and take what it gives, or say what's in the way.
  function playCard(state, card) {
    if (state.ended) return { problem: 'The game is over.' };
    var pay = payment(state, card);
    if (pay.mc > state.res.mc) return { problem: 'You need ' + (pay.mc - state.res.mc) + ' more MC to play it.', pay: pay };
    var paid = copy(state);
    paid.res.mc -= pay.mc;
    if (pay.metal) paid.res[pay.metal] -= pay.count;
    var r = applyCard(paid, card);
    for (var i = 0; i < RES.length; i++) {
      var k = RES[i], name = k === 'mc' ? 'MC' : NAMES[k].toLowerCase();
      if (r.state.res[k] < 0) return { problem: 'You don’t have enough ' + name + ' to give up.', pay: pay };
      if (r.state.prod[k] < (k === 'mc' ? LIMITS.mcProd : LIMITS.prod)[0]) return { problem: 'You don’t have enough ' + name + ' production to give up.', pay: pay };
    }
    var cost = (pay.metal ? pay.count + ' ' + pay.metal + ' and ' : '') + pay.mc + ' MC';
    return { state: normalize(r.state), log: ['Played a card for ' + cost].concat(r.log), pay: pay };
  }

  function income(s) { return s.prod.mc + s.tr; }

  // Energy turns into heat, then everything produces. After the last
  // generation, or once Mars is terraformed, the game is over.
  function production(state) {
    if (state.ended) return null;
    var s = copy(state), log = [];
    if (s.res.energy) log.push(s.res.energy + ' energy became heat');
    s.res.heat += s.res.energy; s.res.energy = 0;
    s.res.mc += income(s);
    log.push('+' + income(s) + ' MC (TR ' + s.tr + (s.prod.mc < 0 ? ' − ' + -s.prod.mc : ' + ' + s.prod.mc) + ')');
    RES.forEach(function (r) {
      if (r !== 'mc') s.res[r] += s.prod[r];
      s.res[r] = Math.min(LIMITS.stock[1], s.res[r]);
    });
    if (s.gen >= LAST_GEN || terraformed(s)) {
      s.ended = true;
      log.push('Game over: convert any last plants into greeneries for points');
    } else {
      s.gen++;
      log.push('Generation ' + s.gen + ' begins');
    }
    return result(s, log);
  }

  // A direct correction of one value, kept inside the rules. Setting the
  // generation reopens a finished game.
  function set(state, key, value) {
    var s = copy(state);
    var parts = key.split('.');
    if (parts.length === 2) s[parts[0]][parts[1]] = value; else s[key] = value;
    if (key === 'gen') s.ended = false;
    return normalize(s);
  }

  function outcome(s) {
    if (!s.ended) return null;
    return terraformed(s)
      ? { won: true, text: 'Mars is terraformed. You win with a TR of ' + s.tr + '!' }
      : { won: false, text: 'Mars still needs ' + stepsLeft(s) + ' more step' + (stepsLeft(s) === 1 ? '' : 's') + ', so this game is lost.' };
  }

  var api = {
    RES: RES, NAMES: NAMES, LIMITS: LIMITS, PROJECTS: PROJECTS, TEMP: TEMP, OXYGEN: OXYGEN, OCEANS: OCEANS,
    LAST_GEN: LAST_GEN, START_TR: START_TR, HEAT_FOR_TEMP: HEAT_FOR_TEMP, CARD_COST: CARD_COST,
    newGame: newGame, normalize: normalize, set: set, trFloor: trFloor, stepsLeft: stepsLeft, terraformed: terraformed,
    raise: raise, maxed: maxed, greenery: greenery, heatToTemp: heatToTemp, project: project, canProject: canProject,
    buyCard: buyCard, blankCard: blankCard, normalizeCard: normalizeCard, applyCard: applyCard, payment: payment, playCard: playCard, production: production, income: income, outcome: outcome, fmtTemp: fmtTemp
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Mars = api;
})(this);

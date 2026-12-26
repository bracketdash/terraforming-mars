// Run with: npm test, or node tests/tracker.test.js
'use strict';
var M = require('../tracker.js');
const { check, eq, done } = require("./check.js").suite();
function game(over) { return M.normalize(Object.assign(M.newGame(), over || {})); }
function withRes(over, res, prod) {
  var s = game(over);
  Object.assign(s.res, res || {}); Object.assign(s.prod, prod || {});
  return M.normalize(s);
}

// ---- setup
var g = M.newGame();
eq('solo start', [g.gen, g.temp, g.oxygen, g.oceans, g.tr], [1, -30, 0, 0, 14]);
eq('card values start', [g.steelValue, g.titaniumValue, g.greeneryCost], [2, 3, 8]);
eq('steps to terraform', M.stepsLeft(g), 19 + 14 + 9);
check('not terraformed', !M.terraformed(g));

// ---- normalize keeps values inside a base solo game
var n = M.normalize({ gen: 20, temp: -29, oxygen: 30, oceans: -3, tr: 2, steelValue: 9, titaniumValue: 1, greeneryCost: 6,
  res: { mc: -4, heat: 5000 }, prod: { mc: -9, plants: -1 } });
eq('gen capped', n.gen, 14);
eq('odd temperature snaps down to a step', n.temp, -30);
eq('oxygen capped', n.oxygen, 14);
eq('oceans floored', n.oceans, 0);
eq('TR floor counts the steps already taken', n.tr, 14 + 14);
eq('steel value 2..3', n.steelValue, 3);
eq('titanium value 3..5', n.titaniumValue, 3);
eq('greenery cost 7..8', n.greeneryCost, 7);
eq('stock floor and cap', [n.res.mc, n.res.heat], [0, 999]);
eq('MC production floor -5', n.prod.mc, -5);
eq('other production floor 0', n.prod.plants, 0);
eq('garbage in', M.normalize({ gen: 'x', temp: null, res: { mc: 'abc' } }).gen, 1);
eq('temperature -1 snaps to -2', M.normalize({ temp: -1 }).temp, -2);
eq('ended only when true', M.normalize({ ended: 'yes' }).ended, false);
eq('empty normalize is a new game', M.normalize(null), M.newGame());

// ---- set
var s = M.set(g, 'res.mc', 42);
eq('set stock', s.res.mc, 42);
check('set copies', g.res.mc === 0);
eq('set temp raises TR to the floor', M.set(g, 'temp', -20).tr, 19);
eq('set temp down keeps TR', M.set(M.set(g, 'temp', -20), 'temp', -30).tr, 19);
eq('set TR below floor is refused', M.set(M.set(g, 'oceans', 3), 'tr', 14).tr, 17);
eq('set greenery cost 6 -> 7', M.set(g, 'greeneryCost', 6).greeneryCost, 7);
eq('set titanium 5', M.set(g, 'titaniumValue', 5).titaniumValue, 5);
eq('set titanium 6 capped', M.set(g, 'titaniumValue', 6).titaniumValue, 5);
eq('set gen reopens a finished game', M.set(game({ gen: 14, ended: true }), 'gen', 13).ended, false);
eq('set prod.mc -6', M.set(g, 'prod.mc', -6).prod.mc, -5);

// ---- raising parameters
var r = M.raise(g, 'temp');
eq('temp +2 and TR', [r.state.temp, r.state.tr], [-28, 15]);
r = M.raise(game({ temp: -26 }), 'temp');
eq('-24 gives heat production', [r.state.temp, r.state.prod.heat], [-24, 1]);
r = M.raise(game({ temp: -22 }), 'temp');
eq('-20 gives heat production', r.state.prod.heat, 1);
r = M.raise(game({ temp: -20 }), 'temp');
eq('-18 gives nothing', r.state.prod.heat, 0);
r = M.raise(game({ temp: -2, oceans: 4 }), 'temp');
eq('0 C places an ocean', [r.state.temp, r.state.oceans, r.state.tr], [0, 5, 14 + 14 + 4 + 2]);
r = M.raise(game({ temp: -2, oceans: 9 }), 'temp');
eq('0 C with oceans full', [r.state.oceans, r.state.tr], [9, 14 + 14 + 9 + 1]);
eq('temp at max refused', M.raise(game({ temp: 8 }), 'temp'), null);
r = M.raise(game({ oxygen: 7, temp: -10 }), 'oxygen');
eq('oxygen 8% raises temperature', [r.state.oxygen, r.state.temp, r.state.tr], [8, -8, 14 + 10 + 8 + 1]);
r = M.raise(game({ oxygen: 7, temp: 8 }), 'oxygen');
eq('oxygen 8% with temperature maxed', [r.state.temp, r.state.tr], [8, 14 + 19 + 8]);
r = M.raise(game({ oxygen: 7, temp: -22 }), 'oxygen');
eq('oxygen bonus chains into the -20 bonus', [r.state.temp, r.state.prod.heat], [-20, 1]);
r = M.raise(game({ oxygen: 7, temp: -2, oceans: 2 }), 'oxygen');
eq('oxygen bonus chains into the ocean bonus', [r.state.temp, r.state.oceans, r.state.tr], [0, 3, 14 + 14 + 7 + 2 + 3]);
eq('oxygen at max refused', M.raise(game({ oxygen: 14 }), 'oxygen'), null);
r = M.raise(g, 'oceans');
eq('ocean +1 and TR', [r.state.oceans, r.state.tr], [1, 15]);
eq('oceans at max refused', M.raise(game({ oceans: 9 }), 'oceans'), null);
eq('unknown parameter', M.raise(g, 'venus'), null);
eq('no raises after the game', M.raise(game({ ended: true }), 'temp'), null);
check('raise logs', r.log.length === 1 && /Oceans 1/.test(r.log[0]), r.log);
check('raise leaves input alone', g.oceans === 0);

// ---- greenery
eq('greenery needs 8 plants', M.greenery(withRes({}, { plants: 7 })), null);
r = M.greenery(withRes({}, { plants: 9 }));
eq('greenery', [r.state.res.plants, r.state.oxygen, r.state.tr], [1, 1, 15]);
r = M.greenery(withRes({ greeneryCost: 7 }, { plants: 7 }));
eq('Ecoline greenery for 7', [r.state.res.plants, r.state.oxygen], [0, 1]);
r = M.greenery(withRes({ oxygen: 14 }, { plants: 8 }));
eq('greenery with oxygen maxed still spends plants', [r.state.res.plants, r.state.oxygen, r.state.tr], [0, 14, 28]);
check('maxed greenery says so', /maximum/.test(r.log.join()), r.log);
r = M.greenery(withRes({ ended: true, gen: 14, oxygen: 13 }, { plants: 17 }));
check('final greenery allowed after the game ends', r && r.state.res.plants === 9);
eq('final greenery does not raise oxygen or TR in solo', [r.state.oxygen, r.state.tr], [13, 14 + 13]);
check('final greenery says why', /don.t raise the oxygen/.test(r.log.join()), r.log);
check('a final greenery can not turn a loss into a win', !M.outcome(r.state).won);

// ---- heat
eq('heat needs 8', M.heatToTemp(withRes({}, { heat: 7 })), null);
r = M.heatToTemp(withRes({}, { heat: 10 }));
eq('heat to temperature', [r.state.res.heat, r.state.temp, r.state.tr], [2, -28, 15]);
eq('heat refused at max temperature', M.heatToTemp(withRes({ temp: 8 }, { heat: 8 })), null);
eq('heat refused after the game', M.heatToTemp(withRes({ ended: true }, { heat: 8 })), null);

// ---- standard projects and cards
var rich = withRes({}, { mc: 100 });
r = M.project(rich, 'powerPlant');
eq('power plant', [r.state.res.mc, r.state.prod.energy], [89, 1]);
r = M.project(rich, 'asteroid');
eq('asteroid', [r.state.res.mc, r.state.temp, r.state.tr], [86, -28, 15]);
r = M.project(rich, 'aquifer');
eq('aquifer', [r.state.res.mc, r.state.oceans, r.state.tr], [82, 1, 15]);
r = M.project(rich, 'greenery');
eq('greenery project', [r.state.res.mc, r.state.oxygen, r.state.tr], [77, 1, 15]);
r = M.project(rich, 'city');
eq('city', [r.state.res.mc, r.state.prod.mc], [75, 1]);
eq('project too expensive', M.project(withRes({}, { mc: 10 }), 'powerPlant'), null);
eq('exact money is enough', M.project(withRes({}, { mc: 11 }), 'powerPlant').state.res.mc, 0);
eq('asteroid refused at max', M.project(withRes({ temp: 8 }, { mc: 99 }), 'asteroid'), null);
eq('aquifer refused at max', M.project(withRes({ oceans: 9 }, { mc: 99 }), 'aquifer'), null);
check('greenery project allowed at max oxygen', M.project(withRes({ oxygen: 14 }, { mc: 99 }), 'greenery') !== null);
eq('unknown project', M.project(rich, 'colony'), null);
eq('no projects after the game', M.project(withRes({ ended: true }, { mc: 99 }), 'city'), null);
check('canProject matches project', M.PROJECTS.every(function (p) {
  return [rich, withRes({ temp: 8, oceans: 9 }, { mc: 20 })].every(function (st) {
    return M.canProject(st, p.id) === (M.project(st, p.id) !== null);
  });
}));
r = M.buyCard(withRes({}, { mc: 3 }));
eq('buy a card', r.state.res.mc, 0);
eq('card needs 3', M.buyCard(withRes({}, { mc: 2 })), null);
eq('no cards after the game', M.buyCard(withRes({ ended: true }, { mc: 9 })), null);

// ---- production
var p = withRes({ tr: 20 }, { mc: 5, steel: 1, titanium: 2, plants: 3, energy: 4, heat: 5 },
  { mc: -2, steel: 1, titanium: 1, plants: 2, energy: 3, heat: 1 });
eq('income is TR + MC production', M.income(p), 18);
r = M.production(p);
eq('production', r.state.res, { mc: 5 + 18, steel: 2, titanium: 3, plants: 5, energy: 3, heat: 5 + 4 + 1 });
eq('next generation', [r.state.gen, r.state.ended], [2, false]);
check('production log mentions income', /\+18 MC/.test(r.log.join()), r.log);
r = M.production(game({ gen: 13 }));
eq('13 -> 14', [r.state.gen, r.state.ended], [14, false]);
r = M.production(game({ gen: 14 }));
eq('production after 14 ends the game', [r.state.gen, r.state.ended], [14, true]);
eq('no production after the end', M.production(r.state), null);
var finished = game({ gen: 9, temp: 8, oxygen: 14, oceans: 9 });
r = M.production(finished);
eq('terraforming early ends the game', [r.state.gen, r.state.ended], [9, true]);
eq('stock capped by production', M.production(withRes({}, { heat: 999 }, { heat: 5 })).state.res.heat, 999);
eq('lowest income stays positive', M.income(withRes({}, {}, { mc: -5 })), 9);

// ---- outcome
eq('no outcome mid-game', M.outcome(g), null);
check('win', M.outcome(Object.assign({}, finished, { ended: true })).won);
var lost = M.outcome(game({ gen: 14, ended: true, temp: 8, oxygen: 13, oceans: 9 }));
check('loss by one step', !lost.won && /1 more step,/.test(lost.text), lost);
check('loss by several steps', /42 more steps,/.test(M.outcome(game({ ended: true })).text));

// ---- formatting
eq('temp format', [M.fmtTemp(-30), M.fmtTemp(0), M.fmtTemp(8)], ['−30 °C', '0 °C', '8 °C']);

// ---- a whole game: TR always equals 14 + the steps taken when only quick actions raise it
var st = withRes({}, { mc: 0 }, { mc: 10, plants: 4, energy: 2, heat: 3 }), rng = 7;
function rand(k) { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % k; }
for (var gen = 0; gen < 30 && !st.ended; gen++) {
  for (var a = 0; a < 6; a++) {
    var choice = rand(6), out = null;
    if (choice === 0) out = M.greenery(st);
    if (choice === 1) out = M.heatToTemp(st);
    if (choice === 2) out = M.project(st, M.PROJECTS[rand(5)].id);
    if (choice === 3) out = M.raise(st, ['temp', 'oxygen', 'oceans'][rand(3)]);
    if (choice === 4) out = M.buyCard(st);
    if (out) st = out.state;
    if (st.tr !== M.trFloor(st)) { check('TR tracks the board', false, st); break; }
  }
  st = M.production(st).state;
}
check('a long game ends', st.ended && st.gen <= 14, st.gen);
check('state stays normal', JSON.stringify(M.normalize(st)) === JSON.stringify(st));

// ---- playing a card
function card(over) { return M.normalizeCard(Object.assign({ cost: 10 }, over)); }
r = M.playCard(withRes({}, { mc: 20 }, { energy: 1 }), card({ prod: { energy: -1, mc: 3 }, res: { plants: 2 }, tr: 1 }));
eq('card pays and gives', [r.state.res.mc, r.state.res.plants, r.state.prod.mc, r.state.prod.energy, r.state.tr], [10, 2, 3, 0, 15]);
eq('card with buying', M.playCard(withRes({}, { mc: 13 }), card({ buy: true })).state.res.mc, 0);
eq('too dear', M.playCard(withRes({}, { mc: 7 }), card()).problem, 'You need 3 more MC to play it.');
check('production it takes must be there', /energy production/.test(M.playCard(withRes({}, { mc: 20 }), card({ prod: { energy: -1 } })).problem));
check('resources it takes must be there', /plants/.test(M.playCard(withRes({}, { mc: 20 }), card({ res: { plants: -1 } })).problem));
check('MC production can go to -5', !!M.playCard(withRes({}, { mc: 20 }), card({ prod: { mc: -5 } })).state);
check('but not -6', !M.playCard(withRes({}, { mc: 20 }), card({ prod: { mc: -6 } })).state);
r = M.playCard(withRes({ temp: -26 }, { mc: 20 }), card({ temp: 1, oceans: 2 }));
eq('card raises give bonuses', [r.state.temp, r.state.prod.heat, r.state.oceans, r.state.tr], [-24, 1, 2, 14 + 3 + 2]);
eq('raising a full number does nothing', M.playCard(withRes({ oceans: 9 }, { mc: 20 }), card({ oceans: 1 })).state.tr, 23);
eq('steel pays, none given away', M.payment(withRes({}, { mc: 20, steel: 9 }), card({ cost: 9, kind: 'building' })), { metal: 'steel', count: 4, mc: 1 });
eq('unless money is short', M.payment(withRes({}, { mc: 0, steel: 9 }), card({ cost: 9, kind: 'building' })), { metal: 'steel', count: 5, mc: 0 });
eq('titanium only for space', M.payment(withRes({}, { mc: 20, titanium: 9 }), card({ cost: 9 })), { metal: null, count: 0, mc: 9 });
eq('titanium', M.payment(withRes({}, { mc: 20, titanium: 2 }), card({ cost: 9, kind: 'space' })), { metal: 'titanium', count: 2, mc: 3 });
check('no cards after the end', !M.playCard(withRes({ ended: true }, { mc: 50 }), card()).state);
eq('a saved card is cleaned up', M.normalizeCard({ cost: 'x', kind: 'odd', temp: 99, prod: { heat: -99 } }).prod.heat, -20);

done();

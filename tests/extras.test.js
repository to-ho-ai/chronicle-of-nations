var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, AI: g.AI, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function seaTile(t) {
  var E = t.E, S = t.S;
  for (var i = 0; i < S.tiles.length; i++) { var x = E.xOf(i), y = E.yOf(i); if (S.tiles[i].t === 'ocean' && !S.tiles[i].pole && !E.unitsAt(x, y).length) return [x, y]; }
  return null;
}

test('sea battles raise a Great Admiral, who strengthens and heals nearby ships', function () {
  var t = settled(), E = t.E, S = t.S, R = t.R;
  var at = seaTile(t); ok(at, 'open sea');
  ['bronze', 'alphabet', 'mapmaking', 'navigation', 'magnetism'].forEach(function (k) { if (E.TECH[k]) t.me.techs[k] = 1; });
  var ship = E.addUnit(0, 'trireme', at[0], at[1]);
  E.gainXp(ship, E.gaNeed(t.me) + 1, 1);
  var adm = S.units.filter(function (u) { return u.type === 'gadmiral' && u.civ === 0; })[0];
  ok(adm, 'an admiral is born');
  ok(/^Admiral /.test(adm.nick), 'with a name: ' + adm.nick);
  ok(!t.me.ggp, 'sea experience does not count toward Great Generals');
  ok(E.admiralNear(ship), 'the ship is under the admiral\u2019s command');
  var a1 = E.atkStrength(ship, null, at[0], at[1]);
  adm.x += 9;
  var a0 = E.atkStrength(ship, null, at[0], at[1]);
  ok(a1 > a0, 'ships near the admiral fight harder (' + a0.toFixed(2) + ' -> ' + a1.toFixed(2) + ')');
  adm.x -= 9;
  ok(E.greatActs(adm).indexOf('fleet') >= 0 && E.greatActs(adm).indexOf('voyage') >= 0, 'an admiral can raise a fleet or make a voyage');
  var k = E.bestWarship(0); ok(k, 'a warship to build: ' + k);
  var n0 = E.unitsOf(0).filter(function (u) { return u.type === k; }).length;
  var r = E.greatAct(adm, 'fleet'); ok(r.ok, r.err || 'fleet raised');
  eq(E.unitsOf(0).filter(function (u) { return u.type === k; }).length, n0 + R.GA.fleet, 'new ships join');
  ok(!E.unitById(adm.id), 'the admiral is spent');
  // a second admiral's voyage
  E.gainXp(ship, E.gaNeed(t.me) + 1, 1);
  var adm2 = S.units.filter(function (u) { return u.type === 'gadmiral' && u.civ === 0; })[0]; ok(adm2, 'another admiral');
  var g0 = t.me.gold; r = E.greatAct(adm2, 'voyage'); ok(r.ok); ok(t.me.gold > g0, 'the voyage brings gold');
});

test('a long fight in one place becomes a famous battle with a name', function () {
  var t = settled({ rivals: 3 }), E = t.E, S = t.S;
  var foe = S.civs.filter(function (o) { return E.isNation(o) && !o.human; })[0];
  var x = t.c.x + 2, y = t.c.y;
  for (var i = 0; i < t.R.BATTLES.clashes; i++) E.battleFromEvent({ type: 'combat', civ: i % 2 ? 0 : foe.id, other: i % 2 ? foe.id : 0, win: i % 3 === 0, x: x + (i % 2), y: y });
  eq((S.famous || []).length, 1, 'one battle is remembered');
  var f = S.famous[0];
  ok(/^Battle of /.test(f.name), f.name);
  ok(E.famousAt(f.x, f.y) === f, 'found where it was fought');
  var rep = E.famousReport(f);
  eq(rep.clashes, t.R.BATTLES.clashes); eq(rep.sides.length, 2);
  // a few clashes far apart are not a battle
  E.battleFromEvent({ type: 'combat', civ: 0, other: foe.id, win: true, x: x + 15, y: y });
  eq(S.famous.length, 1);
});

test('leaders age over their reign, and a new ruler starts young', function () {
  var t = settled(), E = t.E, S = t.S;
  eq(E.leaderAge(0), 0, 'young at the start');
  S.turn = Math.round((S.maxTurns || t.R.MAX_TURNS) * 0.6);
  eq(E.leaderAge(0), 3, 'old after a long reign');
  t.me.reignAt = S.turn - 2;
  eq(E.leaderAge(0), 0, 'an heir is young');
  eq(E.leaderAgeByName(t.me.name), 0);
});

test('a refused offer gets a counter-offer the leader would accept', function () {
  var t = settled({ rivals: 3 }), E = t.E, S = t.S, AI = t.AI;
  var o = S.civs.filter(function (k) { return E.isNation(k) && !k.human; })[0];
  o.met[0] = t.me.met[o.id] = 1; o.gold = 300; t.me.gold = 300;
  var mine = E.TECH.alphabet ? 'alphabet' : Object.keys(E.TECH)[0];
  t.me.techs[mine] = 1; delete o.techs[mine];
  var give = { tech: mine }, ask = { gold: 300 };
  var co = AI.counterOffer(o, 0, give, ask);
  if (AI.considerTrade(o, 0, give, ask)) { ok(true, 'they accepted outright'); return; }
  ok(co, 'there is a counter-offer');
  ok(AI.considerTrade(o, 0, co.give, co.ask), 'and they would accept it');
  ok((co.ask.gold || 0) < 300 || co.give !== give, 'it asks less of them or more of you');
});

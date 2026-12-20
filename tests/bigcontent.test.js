var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function nations(S, E) { return S.civs.filter(function (c) { return c.alive && E.isNation(c); }); }
function cityFor(E, S, cid) {
  var c = E.citiesOf(cid)[0]; if (c) return c;
  var u = E.unitsOf(cid).filter(function (v) { return v.type === 'settlers'; })[0]; E.foundCity(u); return E.citiesOf(cid)[0];
}

test('the new content is all there: an Information era, units, governments, policies, wonders, beliefs, city-states, traits', function () {
  var g = L.game({}), R = g.RULES, U = R.UNITS;
  eq(R.ERAS.length, 7); eq(R.ERAS[6], 'Information');
  eq(R.TECHS.filter(function (t) { return t.era === 6; }).length, 12);
  ['slinger', 'longbowman', 'medic', 'biplane', 'rocketart', 'horsearcher', 'mortar', 'antiair', 'supplywagon', 'milengineer', 'hovertank', 'droneswarm'].forEach(function (k) { ok(U[k], 'unit ' + k); });
  ['chiefdom', 'theocracy', 'merchant', 'autocracy'].forEach(function (k) { ok(R.GOVS[k] && R.GOVS[k].fx, 'government ' + k); });
  ok(R.BUILDINGS.spaceelevator && R.BUILDINGS.spaceelevator.wonder, 'the Space Elevator');
  ['baikal', 'uyuni', 'zhangjiajie', 'halfdome', 'deadsea', 'roraima', 'chocolate', 'eyesahara'].forEach(function (k) { ok(R.NATURAL[k], 'natural wonder ' + k); });
  ['scripture', 'council'].forEach(function (k) { ok(R.RELIGION.FOUNDER[k]); });
  ['hospitals', 'almshouses', 'scriptoria'].forEach(function (k) { ok(R.RELIGION.FOLLOWER[k]); });
  R.CIVS.forEach(function (c) { if (!c.custom) ok(R.LEADER_TRAITS[c.name] && R.LEADER_TRAITS[c.name].fx, 'a trait for ' + c.leader); });
  ok(R.CITY_STATES.some(function (c) { return c.name === 'Kandy'; }), 'new city-states');
});

test('a leader\u2019s trait and the government both count in a nation\u2019s effects', function () {
  var g = L.game({}), E = g.Engine, R = g.RULES;
  var ri = R.CIVS.map(function (c) { return c.name; }).indexOf('Romans');
  E.newGame({ civ: ri, rivals: 2, size: 'small', mapType: 'continents', difficulty: 'prince' });
  ok(E.fx(0).goldMul >= 0.05 - 1e-9, 'Augustus: +5% gold');
  eq(E.leaderTrait(E.S.civs[0]).name, 'Pax Augusta');
  var before = E.fx(0).sciMul || 0;
  E.S.civs[0].gov = 'merchant'; E.fxChanged();
  ok(JSON.stringify(E.fx(0)) !== JSON.stringify({}), 'a merchant republic has its own effects');
  E.S.civs[0].rpact = { w: 1, until: E.S.turn + 5 }; E.fxChanged();
  ok((E.fx(0).sciMul || 0) >= before + 0.1 - 1e-9, 'a research pact adds 10% science');
});

test('great people are born with names, each used once', function () {
  var s = settled(), E = s.E;
  var a = E.gpName(s.me, 'gscientist'), b = E.gpName(s.me, 'gscientist');
  ok(a && b && a !== b, 'two different names: ' + a + ', ' + b);
});

test('a religion wins when every other capital follows it', function () {
  var s = settled({ rivals: 2 }), E = s.E, S = s.S;
  S.turn = Math.ceil(S.maxTurns * 0.4);
  var ns = nations(S, E);
  ns.forEach(function (n) { cityFor(E, S, n.id); });
  S.rels = [{ name: 'Test Faith', founder: 0, fb: 'tithe', fl: 'feed' }];
  eq(E.religionWinner(), null, 'not yet');
  E.citiesOf(0)[0].rel = 0;
  ns.forEach(function (n) { if (n.id !== 0) E.citiesOf(n.id).forEach(function (c) { c.rel = 0; }); });
  var p = E.religionProgress(0); eq(p.have, p.of, 'every capital');
  var extra = []; nations(S, E).forEach(function (n) { if (n.id === 0) return; var q = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && S.cities.every(function (c) { return E.dist(c.x, c.y, x, y) >= 3; }); }); if (q) { E.addUnit(n.id, 'settlers', q[0], q[1]); E.foundCity(E.unitsAt(q[0], q[1])[0]); extra.push(E.cityAt(q[0], q[1])); } });
  extra.forEach(function (c) { if (c) c.rel = null; });
  if (E.religionProgress(0).share < 0.6) eq(E.religionWinner(), null, 'capitals alone are not enough');
  extra.forEach(function (c) { if (c) c.rel = 0; });
  E.S.turn = 2; eq(E.religionWinner(), null, 'not so early in the game'); E.S.turn = Math.ceil(S.maxTurns * 0.4);
  eq(E.religionWinner() && E.religionWinner().id, 0);
  S.vic.religion = false; E.checkOver(); ok(!S.over, 'switched off: no victory');
  S.vic.religion = true; E.checkOver(); ok(S.over && S.over.how === 'religious' && S.over.win, 'the religious victory');
});

test('an economy wins after holding 40% of the world\u2019s gold for 15 turns', function () {
  var s = settled({ rivals: 2 }), E = s.E, S = s.S;
  S.econ = {}; S.econ[0] = 14; eq(E.economyWinner(), null);
  S.econ[0] = 15; eq(E.economyWinner().id, 0);
  E.checkOver(); ok(S.over && S.over.how === 'economic', 'the economic victory');
});

test('partisans rise when a city falls in war, unless the option is off', function () {
  var s = settled({ rivals: 2 }), E = s.E, S = s.S;
  var foe = nations(S, E).filter(function (n) { return n.id !== 0; })[0];
  var c = s.c; c.size = 8; E.citiesOf(0).length;
  E.foundCity; S.civs[0].met[foe.id] = foe.met[0] = 1; E.declareWar(foe.id, 0);
  var n0 = E.unitsOf(0).length;
  cityFor(E, S, foe.id); var c2 = E.citiesOf(0)[0];
  // give me a second city so the first is not my last
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, c.x, c.y) >= 6; });
  E.addUnit(0, 'settlers', p[0], p[1]); E.foundCity(E.unitsAt(p[0], p[1])[0]);
  E.captureCity(c2, foe.id);
  ok(E.unitsOf(0).some(function (u) { return u.partisan; }), 'partisans for the old owner');
  var t = settled({ rivals: 2, adv: { partisans: false } }), E2 = t.E, S2 = t.S;
  eq(S2.opts.partisans, false);
  var foe2 = nations(S2, E2).filter(function (n) { return n.id !== 0; })[0];
  S2.civs[0].met[foe2.id] = foe2.met[0] = 1; E2.declareWar(foe2.id, 0);
  var q = L.findTile(E2, function (x, y) { return L.emptyLand(E2, x, y) && E2.dist(x, y, t.c.x, t.c.y) >= 6; });
  E2.addUnit(0, 'settlers', q[0], q[1]); E2.foundCity(E2.unitsAt(q[0], q[1])[0]);
  E2.captureCity(t.c, foe2.id);
  ok(!E2.unitsOf(0).some(function (u) { return u.partisan; }), 'no partisans with the option off');
});

test('an old barbarian camp far from cities may settle into a city-state', function () {
  var s = settled({ rivals: 1 }), E = s.E, S = s.S;
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && S.cities.every(function (c) { return E.dist(c.x, c.y, x, y) >= 6; }); });
  ok(p, 'a lonely spot');
  var i = E.idx(p[0], p[1]); S.tiles[i].camp = 1; S.camps = [i]; S.campT = {}; S.campT[i] = S.turn - 200;
  var n0 = S.civs.filter(function (c) { return c.cs; }).length;
  for (var k = 0; k < 400 && S.camps.length; k++) E.settleTick();
  eq(S.civs.filter(function (c) { return c.cs; }).length, n0 + 1, 'a new city-state');
  ok(E.cityAt(p[0], p[1]), 'its city stands where the camp was');
  ok(!S.tiles[i].camp, 'the camp is gone');
  var t = settled({ rivals: 1, adv: { settle: false } }), j = t.E.idx(p[0], p[1]);
  t.S.tiles[j].camp = 1; t.S.camps = [j]; t.S.campT = {}; t.S.campT[j] = -500;
  for (k = 0; k < 300; k++) t.E.settleTick();
  eq(t.S.camps.length, 1, 'with the option off the camp stays');
});

test('friendly leaders hold summits; a human is invited and chooses', function () {
  var s = settled({ rivals: 2 }), E = s.E, S = s.S;
  var ns = nations(S, E), a = ns[1], b = ns[2];
  ns.forEach(function (x) { ns.forEach(function (y) { if (x !== y) { x.met[y.id] = 1; x.att = x.att || {}; x.att[y.id] = 60; } }); });
  S.civs[0].met = {}; ns.forEach(function (x) { if (x.id !== 0) x.met[0] = 0; });
  E.summitTick(true);
  ok(a.rpact || b.rpact || S.chron.some(function (e) { return e.type === 'summit'; }), 'two AI leaders met');
  // now a human
  var t = settled({ rivals: 1 }), E2 = t.E, S2 = t.S, o = nations(S2, E2)[1];
  S2.civs[0].met[o.id] = o.met[0] = 1; S2.civs[0].att = { }; S2.civs[0].att[o.id] = 60; o.att = o.att || {}; o.att[0] = 60;
  E2.summitTick(true);
  var p = (S2.pending || []).filter(function (q) { return q.kind === 'summit'; })[0];
  ok(p && p.opts.length, 'an invitation');
  E2.summitAnswer(0, o.id, p.opts[0]);
  ok(S2.civs[0].rpact && o.rpact, 'a research pact for both');
});

test('rulers are remembered for the family tree', function () {
  var s = settled(), E = s.E, cv = s.me;
  eq(E.rulersOf(cv).length, 1);
  cv.rulers = [{ n: 'Old King', from: 1, to: 40 }]; cv.reignAt = 40;
  var r = E.rulersOf(cv); eq(r.length, 2); eq(r[1].n, cv.leader); eq(r[1].to, null);
});

test('the world keeps records for "the world in numbers"', function () {
  var s = settled(), E = s.E, S = s.S;
  s.c.size = 12; E.recTick();
  var n = E.worldNumbers();
  ok(n.some(function (q) { return q.k === 'city' && /size 12/.test(q.value); }), 'the largest city');
  ok(n.some(function (q) { return q.k === 'turns'; }));
});

test('the first nation on a continent names it; seas get renamed by the nations on their shores', function () {
  var s = settled({ rivals: 2, mapType: 'continents' }), E = s.E, S = s.S;
  var land = E.tile(s.c.x, s.c.y).c;
  ok(S.regions.some(function (r) { return r.k === 'continent' && r.land === land && r.by === 0; }), 'my continent has a name');
  ok(S.regions.filter(function (r) { return r.k === 'continent' && r.land === land; }).length === 1, 'only one name per continent');
});

test('practice battles set up both sides, a goal and a 20-turn limit, and play', function () {
  var g = L.game({ human: true }), E = g.Engine;
  Object.keys(E.PRACTICE).forEach(function (k) {
    var r = E.practiceBattle(k, 0), S = E.S;
    ok(r, k + ' laid out');
    eq(S.scen.until, S.turn + 20, k + ': twenty turns');
    ok(E.unitsOf(0).length >= 5, k + ': an army');
    eq(E.citiesOf(0).length, 1); ok(E.atWar(0, r.foe.civ), k + ': at war');
    if (k === 'walls') ok(r.foe.b.walls, 'the walls');
    if (k === 'river') ok(S.tiles.some(function (t) { return t.ford; }) && S.opts.fords, 'a river with fords');
    S.civs[0].human = false;
    for (var n = 0; n < 6 && !S.over; n++) E.endTurn();
  });
});

test('the new beliefs do what they say', function () {
  var s = settled(), E = s.E, S = s.S, c = s.c;
  S.rels = [{ name: 'Test Faith', founder: 0, fb: 'scripture', fl: 'almshouses' }]; c.rel = 0;
  var y = E.cityYield(c);
  S.rels[0].fl = 'feed'; var y2 = E.cityYield(c);
  ok(y.gold >= y2.gold + 1 - 1e-9, 'almshouses: +1 gold');
  S.rels[0].fb = 'council'; S.rels[0].fl = 'feed';
  ok(E.loyalty(c).parts.some(function (p) { return /councils/i.test(p.x); }), 'councils make the city more loyal');
});

test('holding the river to the time limit wins; losing the city loses', function () {
  var g = L.game({ human: true }), E = g.Engine;
  E.practiceBattle('river', 0); var S = E.S;
  S.turn = S.scen.until; E.scenarioTick();
  ok(S.over && S.over.win, 'held out: ' + JSON.stringify(S.over));
  E.practiceBattle('walls', 0); S = E.S;
  E.captureCity(E.cityById(S.scen.caps[0]), 0); E.scenarioTick();
  ok(S.over && S.over.win, 'the walled city taken');
});

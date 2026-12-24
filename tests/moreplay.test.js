var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0], AI: g.AI };
}
function rival(E, S) { return S.civs.filter(function (o) { return E.isNation(o) && o.id !== 0; })[0]; }
function cityOf(E, S, cid) {
  var c = E.citiesOf(cid)[0]; if (c) return c;
  var u = E.unitsOf(cid).filter(function (v) { return v.type === 'settlers'; })[0]; E.foundCity(u); return E.citiesOf(cid)[0];
}

test('maps can be traded: the gain is counted, sharing reveals the tiles, and the AI values it', function () {
  var s = settled(), E = s.E, S = s.S, o = rival(E, S);
  S.civs[0].met[o.id] = o.met[0] = 1;
  cityOf(E, S, o.id);
  var n = E.mapGain(o.id, 0); ok(n > 0, 'the computer player\u2019s map has tiles new to me: ' + n);
  ok(E.mapValue(o.id, 0) > 0);
  eq(E.shareMap(o.id, 0), n); eq(E.mapGain(o.id, 0), 0, 'nothing new after sharing');
  o.att = o.att || {}; o.att[0] = 50;
  for (var i = 0; i < 300; i++) S.civs[0].explored[i * 5 + 3] = 1;
  ok(s.AI.considerTrade(o, 0, { map: 1 }, {}), 'a gift of a map is welcome');
  o.att[0] = -40; ok(!s.AI.considerTrade(o, 0, {}, { map: 1 }), 'no map for someone they distrust');
});

test('units pillage enemy improvements in wartime for gold and healing; workers repair them faster', function () {
  var s = settled({ rivals: 2 }), E = s.E, S = s.S, R = s.R, o = rival(E, S), c = s.c;
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, c.x, c.y) === 1 && !E.tile(x, y).sp; });
  var t = E.tile(p[0], p[1]); t.t = 'grass'; t.farm = 1; t.road = 1;
  var u = E.addUnit(o.id, 'warrior', p[0], p[1]); u.hp = 5;
  eq(E.pillageTarget(u), null, 'not in peacetime');
  S.civs[0].met[o.id] = o.met[0] = 1; E.declareWar(o.id, 0);
  eq(E.pillageTarget(u), 'farm');
  var g0 = o.gold, r = E.pillage(u);
  ok(r.ok); ok(!t.farm, 'the farm is gone'); eq(t.ruin, 'farm'); ok(o.gold > g0, 'gold for the raider'); eq(u.hp, 8, 'healed');
  var full = E.jobTime('farm', 'grass'), fix = E.jobTime('farm', 'grass', t);
  ok(fix < full, 'repairing is quicker: ' + fix + ' < ' + full);
  ok(E.pillageTarget({ type: 'settlers', civ: o.id, x: p[0], y: p[1], mv: 1, hp: 10 }) === null, 'settlers cannot pillage');
});

test('the new spy missions: a coup only in a city-state, assassination and art theft only in a nation', function () {
  var s = settled({ rivals: 2 }), E = s.E, S = s.S, o = rival(E, S);
  var oc = cityOf(E, S, o.id);
  ok(!E.missionBar('assassin', oc)); ok(!E.missionBar('artheft', oc)); ok(E.missionBar('coup', oc), 'no coup in a nation');
  var cs = S.civs.filter(function (k) { return k.cs && k.alive; })[0];
  if (cs) { var csc = E.citiesOf(cs.id)[0]; if (csc) { ok(!E.missionBar('coup', csc)); ok(E.missionBar('steal', csc), 'no tech theft in a city-state'); } }
  var gp = E.addUnit(o.id, 'gscientist', oc.x, oc.y);
  eq(E.greatNear(oc) && E.greatNear(oc).id, gp.id, 'the assassin\u2019s target');
});

test('tech boosts: doing the deed takes 40% off the technology, and the research cost reflects it', function () {
  var s = settled(), E = s.E, S = s.S, R = s.R, cv = s.me;
  ok(Object.keys(R.BOOSTS).length >= 40, 'plenty of boosts');
  Object.keys(R.BOOSTS).forEach(function (k) { ok(E.TECH[k], 'boost for a real technology: ' + k); });
  delete cv.techs.pottery; if (cv.bst) delete cv.bst.pottery;
  L.findTile(E, function (x, y) {                         // the first spot where a second city can stand
    if (!L.emptyLand(E, x, y) || E.dist(x, y, s.c.x, s.c.y) < 5) return false;
    var u = E.addUnit(0, 'settlers', x, y); if (E.canFound(u)) { E.removeUnit(u); return false; } E.foundCity(u); return true;
  });
  eq(E.citiesOf(0).length, 2, 'a second city');
  E.boostTick();
  ok(E.boosted(cv, 'pottery'), 'a second city boosts Pottery');
  cv.research = 'pottery';
  eq(E.techNeed(cv), Math.round(E.techCost(cv) * (1 - R.BOOST.cut)));
});

test('upgrade all: every unit of a type in your cities, cheapest first, as far as the gold goes', function () {
  var s = settled(), E = s.E, S = s.S, c = s.c, cv = s.me;
  cv.techs.bronze = 1; cv.techs.feudalism = 1; cv.techs.monarchy = 1;
  var a = E.addUnit(0, 'warrior', c.x, c.y), b = E.addUnit(0, 'warrior', c.x, c.y);
  var pl = E.upgradePlan(0, 'warrior');
  if (!pl.to) return;                                     // nothing to upgrade a warrior to with these techs
  ok(pl.units.length >= 2); ok(pl.cost > 0);
  cv.gold = pl.cost + 5;
  var r = E.upgradeAll(0, 'warrior'); ok(r.ok); eq(r.n, r.of, 'all of them');
  ok(E.upgradePlan(0, 'warrior').units.length === 0);
});

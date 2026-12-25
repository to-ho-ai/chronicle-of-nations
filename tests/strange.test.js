var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function scen(id) {
  var g = L.game({}), E = g.Engine, R = g.RULES, sc = R.SCENARIOS.filter(function (s) { return s.id === id; })[0];
  E.newGame({ civ: R.CIVS.map(function (c) { return c.name; }).indexOf(sc.you[0]), rivals: sc.civs.length - 1, size: sc.size, difficulty: 'prince', mapType: sc.map || 'earth', civs: sc.civs, scenario: sc, adv: { era: sc.era } });
  return { E: E, S: E.S, R: R, sc: sc, me: E.S.civs[0] };
}
test('every strange world sets up its twist and has the whole scenario to play', function () {
  var R = L.game({}).RULES;
  R.SCENARIOS.filter(function (s) { return s.strange; }).forEach(function (sc) {
    var w = scen(sc.id); ok(w.S.twist && w.S.twist.k === sc.twist, sc.id + ' twist');
    eq(w.S.scen.until - w.S.turn, sc.turns, sc.id + ': the full length');
  });
});
test('the falling star: defence counts, and it strikes when the world falls short', function () {
  var w = scen('asteroid'), E = w.E, S = w.S, tw = S.twist, c = E.citiesOf(0)[0];
  ok(E.canBuild(c, 'pdefence'), 'Planetary Defence can be built');
  c.size = 1; E.assign(c); c.build = 'pdefence'; c.shields = 999; E.endTurn();
  ok((tw.pool[0] || 0) >= 120, 'our shields count');
  var hx = tw.hit[0], hy = tw.hit[1], near = S.cities.filter(function (k) { return E.dist(k.x, k.y, hx, hy) <= 4 && E.dist(k.x, k.y, hx, hy) > 1; })[0];
  var sz = near ? near.size : 0; S.turn = tw.at; tw.pool = {}; E.twistTick();
  eq(tw.done, 'hit'); if (near && E.cityById(near.id)) ok(near.size < sz || sz <= 1, 'cities near the impact shrink');
});
test('the dead walk: a truce, barrows that spawn the dead, and kills that count', function () {
  var w = scen('undead'), E = w.E, S = w.S, ns = S.civs.filter(function (k) { return E.isNation(k); });
  ok(S.twist.truce && E.worldTruce(), 'a truce'); E.declareWar(ns[0].id, ns[1].id); ok(!E.atWar(ns[0].id, ns[1].id), 'no wars');
  ok(S.tiles.filter(function (t) { return t.barrow; }).length >= 3, 'barrows');
  S.turn += 3 - (S.turn % 3); E.twistTick(); ok(S.units.some(function (u) { return u.type === 'zombie'; }), 'the dead rise');
  var z = S.units.filter(function (u) { return u.type === 'zombie'; })[0];
  var p = L.findTile(E, function (x, y) { return E.dist(x, y, z.x, z.y) === 1 && L.emptyLand(E, x, y); });
  var k = E.addUnit(0, 'knight', p[0], p[1]); k.mv = 3; z.hp = 1;
  var r = E.step(k, z.x, z.y); ok(r.combat, 'a fight');
  if (r.win) eq(S.twist.kills[0], 1, 'the kill counts');
  var q = null, bx, by, b;
  S.tiles.forEach(function (t, i) { if (q || !t.barrow) return; var x0 = E.xOf(i), y0 = E.yOf(i); E.unitsAt(x0, y0).forEach(E.removeUnit); var n = L.findTile(E, function (x, y) { return E.dist(x, y, x0, y0) === 1 && L.emptyLand(E, x, y); }); if (n) { q = n; bx = x0; by = y0; b = i; } });
  var g0 = w.me.gold; var k2 = E.addUnit(0, 'spearman', q[0], q[1]); k2.mv = 3; E.step(k2, bx, by);
  ok(!S.tiles[b].barrow && w.me.gold > g0, 'standing on a barrow seals it');
});
test('the age of myth: a patron god, called for faith', function () {
  var w = scen('myth'), E = w.E, S = w.S;
  ok(S.twist.pick, 'the player picks a patron'); E.choosePatron(0, 'hermes'); eq(E.godOf(0), 'hermes');
  w.me.faith = 0; ok(/faith/.test(E.favourBlock(0)), 'needs faith');
  w.me.faith = 500; var g0 = w.me.gold, p0 = E.favourPrice(0), r = E.callGod(0); ok(r.ok, JSON.stringify(r)); ok(w.me.gold > g0, 'Hermes brings gold');
  ok(E.favourPrice(0) > p0, 'the price rises'); eq(S.twist.used[0], 1);
  ok(w.R.UNITS.minotaur && S.twist.beasts.indexOf('minotaur') >= 0, 'monsters in the wild');
});
test('the last invention: science, then a Core if it breaks free, and a truce until it falls', function () {
  var w = scen('machine'), E = w.E, S = w.S, c = E.citiesOf(0)[0], tw = S.twist;
  ok(E.canBuild(c, 'superai'), 'can build the mind');
  var s0 = E.fx(0).sciMul || 0; c.size = 1; E.assign(c); c.build = 'superai'; c.shields = 5000; E.endTurn();
  if (tw.owner === 0 && !tw.core) ok((E.fx(0).sciMul || 0) > s0, 'science leaps');
  if (!tw.core) { tw.risk = 1; S.civs[tw.owner].gold = 999; E.twistTick(); }
  ok(tw.core, 'it broke free'); ok(E.worldTruce(), 'a truce');
  var core = E.unitById(tw.core); tw.hit = 0; E.removeUnit(core);
  ok(!tw.core && tw.fell === 0 && !E.worldTruce(), 'the Core falls');
});
test('the long winter freezes the land and thaws it again', function () {
  var w = scen('iceage'), E = w.E, S = w.S, st = S.scen.start;
  var g0 = S.tiles.filter(function (t) { return t.t === 'glacier'; }).length;
  S.turn = st + w.R.TWIST.ice.peak; E.twistTick();
  var g1 = S.tiles.filter(function (t) { return t.t === 'glacier'; }).length; ok(g1 > g0, 'ice spreads: ' + g0 + ' -> ' + g1);
  S.turn = st + w.R.TWIST.ice.thaw + w.R.TWIST.ice.peak + w.R.TWIST.ice.step * 2; S.turn -= (S.turn - st) % w.R.TWIST.ice.step; E.twistTick();
  var g2 = S.tiles.filter(function (t) { return t.t === 'glacier'; }).length; ok(g2 < g1, 'and retreats: ' + g2);
});
test('empires of glass shatter when their capital falls', function () {
  var w = scen('shatter'), E = w.E, S = w.S;
  var o = S.civs.filter(function (k) { return E.isNation(k) && k.id !== 0 && E.citiesOf(k.id).length >= 4; })[0];
  var cap = E.citiesOf(o.id).filter(function (c) { return c.b.palace; })[0], n0 = S.civs.length;
  E.declareWar(0, o.id); E.captureCity(cap, 0);
  ok(S.civs.length > n0, 'a new nation broke away');
});
test('the sleeping giant erupts, buries the land in ash and raises an island', function () {
  var w = scen('volcano'), E = w.E, S = w.S, tw = S.twist;
  ok(tw.site && S.tiles[E.idx(tw.site[0], tw.site[1])].caldera, 'a caldera');
  S.turn = tw.at; E.twistTick();
  ok(tw.blown && tw.winter > S.turn, 'it erupted');
  ok(S.tiles.some(function (t) { return t.blight > S.turn; }), 'ash');
  if (tw.island) ok(S.tiles.some(function (t) { return t.newland; }), 'a new island');
  var c = E.citiesOf(0)[0]; ok(E.cityYield(c).f >= 0);
});
test('the war of the worlds lands an invasion at once', function () {
  var w = scen('invasion'), E = w.E, S = w.S;
  ok(S.aliens && S.alienMood === 'invade');
  E.endTurn(); E.endTurn();
  ok(S.aliens.ship != null || S.aliens.gone, 'the ship has landed');
});
test('the red planet: domes, barren land and terraformers', function () {
  var w = scen('mars'), E = w.E, S = w.S;
  var land = S.tiles.filter(function (t) { return !w.R.TERRAIN[t.t].water; }).length; ok(land > S.tiles.length * 0.8, 'mostly land');
  ok(!S.tiles.some(function (t) { return t.forest || t.river; }), 'no forests or rivers');
  var u = E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]; E.foundCity(u); var c = E.citiesOf(0)[0];
  ok(E.canBuild(c, 'terraformer'), 'terraformers');
  c.b.terraformer = 1; S.turn += w.R.TWIST.mars.every - ((S.turn - S.scen.start) % w.R.TWIST.mars.every); E.twistTick();
  ok((S.twist.green[0] || 0) >= 1, 'a tile turned green');
});

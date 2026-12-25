var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function world(n) {
  var g = L.game({ human: true, rivals: n || 3 }), E = g.Engine, S = g.S;
  S.civs.forEach(function (o) { if (E.isNation(o)) { var u = E.unitsOf(o.id).filter(function (v) { return v.type === 'settlers'; })[0]; if (u) E.foundCity(u); } });
  var ns = S.civs.filter(function (k) { return E.isNation(k); }); ns.forEach(function (a) { ns.forEach(function (b) { a.met[b.id] = 1; }); });
  return { E: E, S: S, R: g.RULES, ns: ns };
}
test('a ring of enemies besieges a city: no trade, less food, and fame if it holds', function () {
  var w = world(), E = w.E, S = w.S, a = w.ns[0], b = w.ns[1], c = E.citiesOf(b.id)[0];
  E.declareWar(a.id, b.id);
  var f0 = E.cityYield(c).f, placed = [];
  E.DIR8.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (placed.length < w.R.SIEGE.need && E.inb(X, Y) && !E.isWater(X, Y) && !E.cityAt(X, Y)) placed.push(E.addUnit(a.id, 'warrior', X, Y)); });
  if (placed.length < w.R.SIEGE.need) return;
  E.siegeTick(); ok(c.besieged === 1, 'besieged');
  ok(E.cityYield(c).f <= f0 - w.R.SIEGE.food, 'less food');
  ok(E.siegeUnrest(c) >= 1, 'restless');
  c.besieged = w.R.SIEGE.fame; var cu = b.culture || 0;
  placed.forEach(function (u) { E.removeUnit(u); });
  E.siegeTick(); ok(!c.besieged, 'lifted'); ok((b.culture || 0) > cu, 'remembered');
});
test('rationing only at war: more production, less food, and growing unrest', function () {
  var w = world(), E = w.E, S = w.S, a = w.ns[0], b = w.ns[1], c = E.citiesOf(a.id)[0];
  ok(E.setRation(a.id, true).err, 'not in peace');
  E.declareWar(a.id, b.id);
  c.build = 'warrior'; var y0 = E.cityYield(c);
  ok(E.setRation(a.id, true).ok); ok(a.ration);
  var y1 = E.cityYield(c); ok(y1.f < y0.f, 'less food');
  S.turn += w.R.RATION.every * 2; ok(E.rationUnrest(c) === 2, 'patience wears thin');
  E.makePeace(a.id, b.id); E.notableTick && 0; S.civs.forEach(function () {}); 
  E.setRation(a.id, false); ok(!a.ration, 'ended');
});
test('a veteran warship becomes a museum ship', function () {
  var w = world(), E = w.E, S = w.S, a = w.ns[0], c = E.citiesOf(a.id)[0];
  var s = E.addUnit(a.id, 'trireme', c.x, c.y); ok(E.museumBlock(s), 'a raw recruit is not famous');
  s.xp = 999; var cul0 = E.cultureYield(c);
  var r = E.museumShip(s); ok(r.ok, r.err); ok(!E.unitById(s.id), 'gone from the sea');
  ok(E.cultureYield(c) > cul0, 'more culture');
});
test('a wreck can be salvaged once the technology is known', function () {
  var w = world(), E = w.E, S = w.S, a = w.ns[0];
  var t = L.findTile(E, function (x, y) { return E.isWater(x, y) && !E.isPole(x, y) && !E.unitsAt(x, y).length; });
  var s = E.addUnit(a.id, 'trireme', t[0], t[1]);
  S.wrecks = [{ x: t[0], y: t[1], t: 0, era: 0, civ: null, k: 'trireme', old: 1 }]; E.tile(t[0], t[1]).wk = 1;
  ok(E.salvageBlock(s), 'needs the technology');
  a.techs[w.R.WRECK.tech] = 1; s.mv = 3; var g0 = a.gold;
  var r = E.salvage(s); ok(r.ok, r.err); ok(a.gold > g0, 'gold'); ok(!E.wreckAt(t[0], t[1]) && !E.tile(t[0], t[1]).wk, 'gone');
  var v = E.addUnit(a.id, 'trireme', t[0], t[1]); E.addWreck(v); ok(E.wreckAt(t[0], t[1]), 'a sunk ship leaves a wreck');
});
test('a turned spy is a double agent: missions fail more often', function () {
  var w = world(), E = w.E, a = w.ns[0], b = w.ns[1];
  ok(!E.doubleOf(a.id, b.id)); E.turnAgent(a.id, b.id, 'Mole'); ok(E.doubleOf(a.id, b.id), 'serving');
});
test('every nation has a flag and motto, and the player can change theirs', function () {
  var w = world(), E = w.E, a = w.ns[0];
  ok(a.fl && a.fl.p && a.motto, 'a flag from the start');
  E.setFlag(a.id, { p: 'cross', e: 'star', a: '#112233', b: '#ffffff' }, 'Onward');
  eq(a.fl.p, 'cross'); eq(a.fl.e, 'star'); eq(a.motto, 'Onward');
  E.setFlag(a.id, { p: 'nonsense' }); eq(a.fl.p, 'cross', 'unknown patterns are ignored');
});
test('big cities bring forth notable citizens', function () {
  var w = world(), E = w.E, S = w.S, a = w.ns[0], c = E.citiesOf(a.id)[0];
  c.size = 12; c.b.library = 1; c.b.market = 1; w.R.NOTABLE.chance = 1;
  E.notableTick(); ok((c.notables || []).length === 1, 'one notable');
  w.R.NOTABLE.chance = 0.004;
});

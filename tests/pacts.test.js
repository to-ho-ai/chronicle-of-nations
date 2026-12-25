var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function world(n) {
  var g = L.game({ human: true, rivals: n || 3 }), E = g.Engine, S = g.S;
  S.civs.forEach(function (o) { if (E.isNation(o)) { var u = E.unitsOf(o.id).filter(function (v) { return v.type === 'settlers'; })[0]; if (u) E.foundCity(u); } });
  var ns = S.civs.filter(function (k) { return E.isNation(k); }); ns.forEach(function (a) { ns.forEach(function (b) { a.met[b.id] = 1; }); });
  return { E: E, S: S, R: g.RULES, ns: ns };
}
test('a non-aggression pact holds, and breaking it costs trust everywhere', function () {
  var w = world(), E = w.E, a = w.ns[0].id, b = w.ns[1].id, c = w.ns[2].id;
  ok(E.signNap(a, b).ok); ok(E.napWith(a, b) && E.napWith(b, a), 'both bound');
  ok(E.opinionMods(b, a).some(function (m) { return m.k === 'nap'; }), 'they think better of us');
  ok(E.warCost(a, b).some(function (l) { return /non-aggression/.test(l); }), 'the war screen warns');
  var oc = E.att(c, a); E.declareWar(a, b);
  ok(E.atWar(a, b) && !E.napWith(a, b), 'war, and the pact is broken');
  ok(E.att(c, a) < oc, 'a bystander thinks less of us');
  ok(E.grievances(b, a) > 0, 'the victim holds a grievance');
});
test('missiles built under the Non-Proliferation ban are a breach, and spies find them out', function () {
  var w = world(), E = w.E, S = w.S, me = w.ns[0].id, c = E.citiesOf(me)[0];
  S.wc = S.wc || {}; S.wc.active = [{ id: 'nonprolif' }]; ok(E.nukeBanned());
  var nu = E.addUnit(me, 'nuke', c.x, c.y); nu.breach = 1;
  for (var i = 0; i < 400 && nu.breach; i++) E.armsTick();
  ok(!nu.breach, 'found out in the end');
  ok(E.condemned(me), 'and condemned');
});
test('cities take their later historic names as their owner reaches new eras', function () {
  var w = world(), E = w.E, S = w.S, cv = w.ns[0], c = E.citiesOf(cv.id)[0];
  eq(E.eraName('Byzantium', 0), 'Byzantium'); eq(E.eraName('Byzantium', 1), 'Constantinople'); eq(E.eraName('Byzantium', 6), 'Istanbul');
  c.name = 'Edo'; delete c.hBase; E.cityNameTick(); eq(c.name, 'Edo');
  w.R.TECHS.forEach(function (t) { if (t.era <= 4) cv.techs[t.id] = 1; });
  E.cityNameTick(); eq(c.name, 'Tokyo', 'Edo becomes Tokyo'); eq(c.names[0].n, 'Edo', 'the old name is kept');
  c.name = 'My Town'; w.R.TECHS.forEach(function (t) { cv.techs[t.id] = 1; }); E.cityNameTick(); eq(c.name, 'My Town', 'a hand-picked name stays');
});
test('resorts go on beaches and snowy mountains, and bring trade and tourism', function () {
  var w = world(), E = w.E, S = w.S, cv = w.ns[0], c = E.citiesOf(cv.id)[0];
  var b = L.findTile(E, function (x, y) { return E.resortSpot(x, y) === 'beach' && !E.cityAt(x, y); });
  ok(b, 'a beach somewhere');
  var t = S.tiles[E.idx(b[0], b[1])]; t.resort = 1;
  var y0 = E.tileYield(b[0], b[1], null, cv.id).t; t.resort = 0; var y1 = E.tileYield(b[0], b[1], null, cv.id).t; eq(y0, y1 + 1, '+1 trade');
  t.resort = 1; c.worked = [E.idx(b[0], b[1])]; ok(E.resortTour(c) >= w.R.RESORT.tour, 'tourism');
  var inl = L.findTile(E, function (x, y) { return S.tiles[E.idx(x, y)].t === 'grass' && !E.resortSpot(x, y); });
  if (inl) ok(!E.resortSpot(inl[0], inl[1]));
});

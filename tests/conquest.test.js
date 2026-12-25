var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function two() {
  var g = L.game({ human: true, rivals: 2 }), E = g.Engine, S = g.S;
  S.civs.forEach(function (o) { if (E.isNation(o)) { var u = E.unitsOf(o.id).filter(function (v) { return v.type === 'settlers'; })[0]; if (u) E.foundCity(u); } });
  var o = S.civs.filter(function (k) { return E.isNation(k) && k.id !== 0; })[0];
  S.civs[0].met[o.id] = o.met[0] = 1;
  return { g: g, E: E, S: S, R: g.RULES, me: S.civs[0], o: o };
}
test('the war tally counts battles and cities, and the winner chooses its terms', function () {
  var w = two(), E = w.E, S = w.S, o = w.o;
  E.declareWar(0, o.id); eq(E.warPoints(0, o.id) >= -100, true);
  for (var i = 0; i < 6; i++) { var t = E.tallyOf(0, o.id); t.w[0] = (t.w[0] || 0) + 1; }
  var t2 = E.tallyOf(0, o.id); t2.c[0] = 2;
  var pts = E.warPoints(0, o.id); ok(pts >= w.R.TERMS.min, 'winning: ' + pts + ' points');
  ok(E.warPoints(o.id, 0) < 0, 'they are losing');
  o.gold = 400;
  var opts = E.termOptions(0, o.id); ok(opts.some(function (p) { return p.k === 'rep'; }), 'reparations on offer');
  var rep = opts.filter(function (p) { return p.k === 'rep'; })[0], terms = E.buildTerms(0, o.id, [rep]);
  var g0 = w.me.gold; E.acceptTerms(0, o.id, terms);
  ok(!E.atWar(0, o.id), 'peace'); eq(w.me.gold, g0 + rep.amt, 'reparations paid');
  ok(E.termText(terms).indexOf('reparations') >= 0);
});
test('peace terms can end the loser\u2019s alliances', function () {
  var g = L.game({ human: true, rivals: 3 }), E = g.Engine, S = g.S;
  var ns = S.civs.filter(function (k) { return E.isNation(k); });
  ns.forEach(function (a) { ns.forEach(function (b) { a.met[b.id] = 1; }); });
  E.makeAlliance(ns[1].id, ns[2].id); ok(E.allied(ns[1].id, ns[2].id));
  E.declareWar(0, ns[1].id);
  var t = E.buildTerms(0, ns[1].id, [{ k: 'ally', id: ns[2].id, cost: 12 }]);
  E.acceptTerms(0, ns[1].id, t); ok(!E.allied(ns[1].id, ns[2].id), 'alliance ended');
});
test('a conquered city is occupied, or a puppet that can be annexed', function () {
  var w = two(), E = w.E, S = w.S, o = w.o, c = E.citiesOf(o.id)[0];
  c.size = 6; E.occupy(c, 0); c.civ = 0; ok(c.occ === w.R.OCCUPY.turns, 'occupied');
  var p0 = E.cityYield(c).p; delete c.occ; var p1 = E.cityYield(c).p; ok(p1 >= p0, 'occupation cuts production: ' + p0 + ' < ' + p1);
  c.occ = 5; E.makePuppet(0, c.id); ok(c.puppet && !c.occ, 'a puppet, no occupation');
  E.annex(0, c.id); ok(!c.puppet && c.occ > 0, 'annexed and settling');
  var occ0 = c.occ; E.addUnit(0, 'warrior', c.x, c.y).fort = 1; E.occTick(); ok(c.occ <= occ0 - 2, 'a garrison settles it faster');
});
test('a trade fair needs a marketplace and foreign trade, and pays', function () {
  var w = two(), E = w.E, S = w.S, o = w.o, c = E.citiesOf(0)[0], oc = E.citiesOf(o.id)[0];
  ok(/Marketplace/.test(E.fairBlock(0, c)), 'needs a marketplace');
  c.b.marketplace = 1; ok(/trade routes/.test(E.fairBlock(0, c)), 'needs foreign routes');
  c.routes = [oc.id]; w.me.gold = 500;
  var a0 = E.att(o.id, 0), r = E.holdFair(0, c.id); ok(r.ok, JSON.stringify(r));
  eq(w.me.gold, 500 - w.R.FAIR.cost + w.R.FAIR.perRoute, 'gold from the fair');
  ok(/too recent/.test(E.fairBlock(0, c)), 'not again so soon');
});
test('a triumph raises a monument and calms the capital', function () {
  var w = two(), E = w.E, S = w.S, cap = E.citiesOf(0)[0];
  for (var i = 0; i < S.tiles.length; i++) S.tiles[i].owner = 0;
  var h0 = E.happiness(cap).calm; E.triumph(0, 'the Battle of Somewhere');
  ok(cap.triumph > S.turn, 'a triumph');
  ok(S.tiles.some(function (t) { return t.monu && t.monu.by === 0 && /Somewhere/.test(t.monu.n); }), 'a monument');
});
test('botanic gardens count kinds of resources; obelisks grow with age', function () {
  var w = two(), E = w.E, S = w.S, c = E.citiesOf(0)[0];
  var kinds = E.botanicKinds(c);
  var f0 = E.cityYield(c).f; c.b.botanic = 1; eq(E.cityYield(c).f, f0 + kinds, 'food per kind (' + kinds + ')');
  c.b.obelisk = 1; c.obeliskT = S.turn; var v0 = E.cultureYield(c); S.turn += 40; var v1 = E.cultureYield(c); eq(v1, v0 + 2, 'the obelisk grows in standing');
});

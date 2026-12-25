var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function world(n) {
  var g = L.game({ human: true, rivals: n || 3 }), E = g.Engine, S = g.S;
  S.civs.forEach(function (o) { if (E.isNation(o)) { var u = E.unitsOf(o.id).filter(function (v) { return v.type === 'settlers'; })[0]; if (u) E.foundCity(u); } });
  var ns = S.civs.filter(function (k) { return E.isNation(k); }); ns.forEach(function (a) { ns.forEach(function (b) { a.met[b.id] = 1; }); });
  return { E: E, S: S, R: g.RULES, ns: ns };
}
test('a conqueror earns an epithet, which goes into the list of rulers', function () {
  var w = world(), E = w.E, cv = w.ns[0];
  E.reignAdd(cv.id, 'c'); E.reignAdd(cv.id, 'c'); E.reignAdd(cv.id, 'c');
  ok(!cv.ep, 'not yet');
  E.reignAdd(cv.id, 'c'); eq(cv.ep, 'the Great');
  eq(E.leaderTitle(cv), cv.leader + ' the Great');
  E.reignAdd(cv.id, 'r', 5); eq(cv.ep, 'the Great', 'the first title sticks');
  ok(E.rulersOf(cv).some(function (r) { return r.ep === 'the Great'; }), 'in the list of rulers');
});
test('a nation\'s name on the map follows its government', function () {
  var w = world(), E = w.E, cv = w.ns[0], land = w.R.CIVS[cv.ci].land;
  cv.gov = 'monarchy'; eq(E.realmName(cv.id), 'Kingdom of ' + land);
  cv.gov = 'republic'; eq(E.realmName(cv.id), 'Republic of ' + land);
});
test('a New Palace moves the capital', function () {
  var w = world(), E = w.E, S = w.S, cv = w.ns[0], c1 = E.citiesOf(cv.id)[0];
  var u = E.addUnit(cv.id, 'settlers', c1.x, c1.y);
  L.findTile(E, function (x, y) { var d = E.dist(x, y, c1.x, c1.y); if (d < 4 || d > 8 || !L.emptyLand(E, x, y)) return false; u.x = x; u.y = y; return !E.canFound(u); });
  E.foundCity(u);
  var c2 = E.citiesOf(cv.id).filter(function (c) { return c !== c1; })[0];
  ok(c1.b.palace && !c2.b.palace);
  cv.techs.masonry = 1;
  ok(!E.canBuild(c1, 'newpalace'), 'not in the capital'); ok(E.canBuild(c2, 'newpalace'), 'elsewhere, yes');
  E.movePalace(c2); ok(c2.b.palace && !c1.b.palace, 'moved');
});
test('a great work lent abroad earns a fee and comes home', function () {
  var w = world(), E = w.E, S = w.S, a = w.ns[0], b = w.ns[1], ca = E.citiesOf(a.id)[0], cb = E.citiesOf(b.id)[0];
  cb.b.library = 1; S.works = [{ id: 1, k: 'writing', title: 'An Epic', by: 'Homer', civ: a.id, t: 1, c: ca.id, era: 0 }];
  b.gold = 500; var g0 = a.gold;
  var r = E.lendWork(a.id, 1, b.id); ok(r.ok, r.err);
  eq(S.works[0].c, cb.id, 'it sits in their city'); ok(a.gold > g0, 'paid');
  ok(E.loanBlock(a.id, 1, b.id), 'cannot lend it twice');
  S.turn += w.R.LOAN.turns; E.loanTick();
  eq(S.works[0].c, ca.id, 'home again'); ok(!S.works[0].loan);
});
test('sister cities gain culture and gold, and war ends the twinning', function () {
  var w = world(), E = w.E, a = w.ns[0], b = w.ns[1], ca = E.citiesOf(a.id)[0], cb = E.citiesOf(b.id)[0];
  var c0 = E.cultureYield(ca);
  ok(E.twinCities(ca.id, cb.id).ok); eq(ca.twin, cb.id); eq(cb.twin, ca.id);
  ok(E.cultureYield(ca) > c0, 'more culture');
  ok(E.twinsBetween(a.id, b.id) === 1);
  ok(E.opinionMods(b.id, a.id).some(function (m) { return m.k === 'twin'; }), 'goodwill');
  E.declareWar(a.id, b.id); ok(ca.twin == null && cb.twin == null, 'war ends it');
});
test('a time capsule opens a hundred turns later', function () {
  var w = world(), E = w.E, S = w.S, c = E.citiesOf(w.ns[0].id)[0];
  E.buryCapsule(c); ok(c.capsule);
  w.ns[0].techs.printing = 1; ok(!E.canBuild(c, 'capsule'), 'one per city');
  var got = null; S.turn += w.R.CAPSULE.turns; E.capsuleTick();
  got = S.log.filter(function (e) { return e.type === 'capsule'; })[0];
  ok(got && got.snap && got.snap.city === c.name, 'opened, with a look back');
});

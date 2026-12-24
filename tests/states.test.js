var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function learn(cv, R, id) { (function need(t) { if (cv.techs[t]) return; R.TECHS.filter(function (x) { return x.id === t; })[0].req.forEach(need); cv.techs[t] = 1; })(id); }
function fresh(E) { E.S.fxGen = (E.S.fxGen || 0) + 1; }

test('new techs sit in the tree and unlock what they promise', function () {
  var s = settled(), E = s.E, R = s.R, cv = s.me, c = s.c;
  ['archery', 'optics', 'rifling', 'ballistics', 'telegraph', 'vaccines', 'radar'].forEach(function (t) { ok(R.TECHS.some(function (x) { return x.id === t; }), t); ok(R.TECH_DESC[t], t + ' described'); });
  ok(!E.canBuild(c, 'archer'), 'no archers before Archery'); cv.techs.archery = 1; ok(E.canBuild(c, E.ownU(0, 'archer')), 'archers with Archery');
  eq(R.UNITS.rifleman.tech, 'rifling');
  // ballistics: a cannon reaches 2 tiles
  var can = E.addUnit(0, 'cannon', c.x, c.y); eq(E.rangeOf(can), 1); learn(cv, R, 'ballistics'); fresh(E); eq(E.rangeOf(can), 2, 'cannon range with Ballistics');
  // radar: the city sees 4 tiles around
  var v0 = E.visibility(0).vis.reduce(function (a, b) { return a + b; }, 0); learn(cv, R, 'radar'); fresh(E);
  var v1 = E.visibility(0).vis.reduce(function (a, b) { return a + b; }, 0); ok(v1 > v0, 'radar sees further: ' + v0 + ' -> ' + v1);
  learn(cv, R, 'vaccines'); fresh(E); ok(E.fx(0).noPlague, 'vaccines end plague');
});

test('the four new governments can be chosen and change the nation', function () {
  var s = settled(), E = s.E, R = s.R, cv = s.me, c = s.c;
  ['communism', 'fascism', 'technocracy', 'federation'].forEach(function (g) {
    ok(R.GOVS[g] && R.POLICY_SLOTS[g], g);
    learn(cv, R, R.GOVS[g].tech); ok(E.canGov(cv, g), 'can choose ' + g);
  });
  cv.techs.masonry = 1; cv.techs.bronze = 1;
  var cost0 = E.itemCost('library', 0, c); cv.gov = 'communism'; fresh(E);
  ok(E.itemCost('library', 0, c) < cost0, 'communism: cheaper buildings');
  cv.gov = 'federation'; fresh(E); ok(E.loyalty(c).parts.some(function (p) { return /Federation/.test(p.x); }), 'federation loyalty');
  var o = s.S.civs.filter(function (k) { return E.isNation(k) && k.id !== 0; })[0];
  cv.gov = 'fascism'; fresh(E); s.S.turn++;
  ok(E.opinionMods(o.id, 0).some(function (m) { return m.k === 'gov'; }), 'rivals distrust fascism');
});

test('new policies, buildings and wonders do their work', function () {
  var s = settled(), E = s.E, R = s.R, cv = s.me, c = s.c;
  ['censorship', 'welfare', 'secretpolice', 'tariffs', 'rationing', 'autarky'].forEach(function (p) { ok(R.POLICIES[p], p); });
  ['hospital', 'police', 'windmill', 'watermill', 'caravanserai', 'subway', 'pisa', 'montstmichel', 'djenne', 'suez', 'goldengate', 'threegorges', 'hubble', 'burj'].forEach(function (b) { ok(R.BUILDINGS[b], b); });
  // welfare costs gold per city; autarky stops resource trade
  var up0 = E.cityYield(c).upkeep; cv.pol = { civic: ['welfare'] }; fresh(E); eq(E.cityYield(c).upkeep, up0 + 2, 'welfare upkeep');
  var o = s.S.civs.filter(function (k) { return E.isNation(k) && k.id !== 0; })[0];
  cv.pol = { economic: ['autarky'] }; fresh(E); eq(E.resOnlyA(0, o.id).length, 0, 'autarky: nothing to trade'); cv.pol = {}; fresh(E);
  // watermill only on a river
  learn(cv, R, 'engineering'); var t = s.S.tiles[E.idx(c.x, c.y)];
  t.river = 0; ok(!E.canBuild(c, 'watermill'), 'no watermill away from a river'); t.river = 1; ok(E.canBuild(c, 'watermill'), 'a watermill on a river');
  var p0 = E.cityYield(c).rawP; c.b.watermill = 1; ok(E.cityYield(c).rawP === p0 + 2, 'watermill +2 shields');
});

test('hovercraft cross coastal water; giant robots and zeppelins exist', function () {
  var s = settled(), E = s.E, R = s.R;
  ok(R.UNITS.zeppelin.kind === 'air' && R.UNITS.zeppelin.fuel === 3);
  ok(R.UNITS.spyplane.a === 0 && R.UNITS.spyplane.sight === 6);
  ok(R.UNITS.giantrobot.a > R.UNITS.combatrobot.a);
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.DIR8.some(function (d) { var X = x + d[0], Y = y + d[1]; return E.inb(X, Y) && E.isWater(X, Y) && !s.S.tiles[E.idx(X, Y)].deep && !E.unitsAt(X, Y).length; }); });
  var h = E.addUnit(0, 'hovercraft', p[0], p[1]);
  var w = E.DIR8.map(function (d) { return [p[0] + d[0], p[1] + d[1]]; }).filter(function (q) { return E.inb(q[0], q[1]) && E.isWater(q[0], q[1]) && !s.S.tiles[E.idx(q[0], q[1])].deep && !E.unitsAt(q[0], q[1]).length; })[0];
  var r = E.step(h, w[0], w[1]); ok(r.moved, 'onto the water: ' + JSON.stringify(r));
  eq(h.x, w[0]); ok(!h.on, 'no ship needed');
});

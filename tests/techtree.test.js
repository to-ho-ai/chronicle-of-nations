var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('the tech tree is whole: every prerequisite exists, comes no later in history, and there are no loops', function () {
  var g = L.game({ rivals: 1 }), R = g.RULES, T = {};
  R.TECHS.forEach(function (t) { T[t.id] = t; });
  R.TECHS.forEach(function (t) { t.req.forEach(function (q) { ok(T[q], t.id + ' needs ' + q); ok(T[q].era <= t.era, q + ' before ' + t.id); }); });
  var seen = {}, stack = {};
  function walk(id) { if (stack[id]) throw new Error('loop at ' + id); if (seen[id]) return; stack[id] = seen[id] = 1; T[id].req.forEach(walk); delete stack[id]; }
  R.TECHS.forEach(function (t) { walk(t.id); });
  Object.keys(R.BUILDINGS).forEach(function (k) { var b = R.BUILDINGS[k]; if (b.wonder) { ok(T[b.tech], k + ' has a real technology'); if (b.obs) ok(T[b.obs], k + ' obsolete tech'); } });
  R.TECHS.forEach(function (t) { ok(R.TECH_DESC[t.id], t.id + ' has a description'); });
});

test('a wonder with a nation-wide bonus gives it to its owner, until it is outgrown', function () {
  var g = L.game({ human: true, rivals: 2 }), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  var c = E.citiesOf(0)[0];
  eq(E.fx(0).attackMul || 0, 0, 'no bonus yet');
  c.b.zeus = 1; S.wonders.zeus = c.id; E.fxChanged();
  ok(Math.abs(E.fx(0).attackMul - 0.05) < 1e-9, 'Statue of Zeus: +5% attack');
  S.civs[0].techs.gunpowder = S.turn; E.fxChanged();
  eq(E.fx(0).attackMul || 0, 0, 'gone with Gunpowder');
  c.b.forbidden = 1; S.wonders.forbidden = c.id; E.fxChanged();
  eq(E.fx(0).empireFree, 4, 'Forbidden Palace');
  eq(E.fx(1).empireFree || 0, (g.RULES.CIVS[S.civs[1].ci].ability.fx || {}).empireFree || 0, 'not for anyone else (beyond its own ability)');
});

test('a bigger tree spreads the same research over more steps', function () {
  var g = L.game({ rivals: 1 }), R = g.RULES, k = R.TECH_COST, N = R.TECHS.length, sc = k.ref / N, tot = 0, ref = 0;
  for (var n = 0; n < N; n++) { var m = n * sc; tot += (k.base + k.per * m + k.sq * m * m) * sc; }
  for (n = 0; n < k.ref; n++) ref += k.base + k.per * n + k.sq * n * n;
  ok(Math.abs(tot / ref - 1) < 0.01, 'the whole tree costs the same (' + Math.round(tot) + ' vs ' + Math.round(ref) + ')');
});

test('on the easier levels rival wonders are capped by era and cost more', function () {
  var g = L.game({ human: true, rivals: 2, difficulty: 'settler' }), E = g.Engine, S = g.S, R = g.RULES;
  ok(R.DIFFICULTY.settler.wonders < R.DIFFICULTY.prince.wonders, 'less keen');
  var ai = S.civs[1]; ai.techs.bronze = S.turn;
  var c = E.citiesOf(1)[0] || (E.foundCity(E.unitsOf(1).filter(function (v) { return v.type === 'settlers'; })[0]), E.citiesOf(1)[0]);
  var me = S.civs[0]; E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  ok(E.itemCost('pyramids', 1, c) > E.itemCost('pyramids', 0, E.citiesOf(0)[0]), 'a wonder costs a rival more than you');
});

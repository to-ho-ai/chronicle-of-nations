var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('victory progress is reported for every nation and path', function () {
  var g = L.game({ human: true, rivals: 3 }), E = g.Engine, S = g.S;
  for (var t = 0; t < 10; t++) E.endTurn();
  var st = E.victoryStatus();
  eq(st.length, S.civs.filter(function (c) { return c.alive && E.isNation(c); }).length);
  st.forEach(function (r) { ['conquest', 'space', 'culture', 'diplo', 'score'].forEach(function (k) { ok(r.v[k] && r.v[k].p >= 0 && r.v[k].p <= 1, k + ' in range'); ok(typeof r.v[k].note === 'string', k + ' note'); }); });
  var cv = S.civs[1], p0 = E.victoryOf(cv).space.p;
  cv.ship = { s: 4, c: 2, m: 0 };
  ok(E.victoryOf(cv).space.p > p0, 'spaceship parts count');
  // a rival with spaceship parts triggers a warning for the player
  for (t = 0; t < 2; t++) E.endTurn();
  ok(S.log.some(function (e) { return e.type === 'vicwarn' && e.other === cv.id; }), 'warned about the spaceship');
});

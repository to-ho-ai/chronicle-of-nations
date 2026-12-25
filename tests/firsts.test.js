var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function world(adv) {
  var g = L.game({ human: true, rivals: 2, adv: adv }), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { E: E, S: S, R: g.RULES, me: S.civs[0] };
}
function moveTo(E, u, x, y) { E.unitsAt(x, y).forEach(E.removeUnit); var q = L.findTile(E, function (a, b) { return E.dist(a, b, x, y) === 1 && !E.unitsAt(a, b).length && !E.cityAt(a, b); }); u.x = q[0]; u.y = q[1]; u.mv = 9; return E.step(u, x, y); }
test('a new game has five open feats and a highest peak', function () {
  var w = world(), F = w.S.firsts;
  eq(F.open, w.S.firsts.peak ? 5 : 4);
  if (F.peak) ok(w.S.tiles[w.E.idx(F.peak[0], F.peak[1])].peak, 'the peak is marked');
});
test('reaching a pole, the peak and flying are firsts, once each', function () {
  var w = world(), E = w.E, S = w.S, F = S.firsts;
  var n = L.findTile(E, function (x, y) { var t = S.tiles[E.idx(x, y)]; return (t.pole || t.t === 'glacier') && E.latOf(x, y) <= -0.9; });
  if (n) {
    var u = E.addUnit(0, 'warrior', n[0], n[1]); E.firstsMove(u, n[0], n[1]);
    eq(F.got.north && F.got.north.civ, 0, 'first to the North Pole'); eq(S.tiles[E.idx(n[0], n[1])].flag, 0, 'a flag planted');
  }
  var c0 = (S.civs[0].culture || 0), o = S.civs.filter(function (k) { return E.isNation(k) && k.id !== 0; })[0];
  var pl = E.addUnit(0, 'fighter', S.cities[0].x, S.cities[0].y); E.firstsMove(pl, pl.x, pl.y);
  eq(F.got.flight.civ, 0, 'first flight'); ok((S.civs[0].culture || 0) > c0, 'culture for it');
  var pl2 = E.addUnit(o.id, 'fighter', E.citiesOf(0)[0].x, E.citiesOf(0)[0].y); E.firstsMove(pl2, pl2.x, pl2.y);
  eq(F.got.flight.civ, 0, 'only the first counts');
  if (F.peak) { var wk = E.addUnit(0, 'workers', F.peak[0], F.peak[1]); E.firstsMove(wk, F.peak[0], F.peak[1]); eq(F.got.peak.civ, 0, 'the peak climbed'); }
});
test('one ship through every eighth of the map sails around the world', function () {
  var w = world(), E = w.E, S = w.S;
  var sh = E.addUnit(0, 'trireme', 0, 0);
  var r = Math.floor(S.h / 2); for (var col = 0; col < S.w; col++) { var i = r * S.w + col; E.firstsMove(sh, E.xOf(i), E.yOf(i)); }
  ok(S.firsts.got.circum && S.firsts.got.circum.civ === 0, 'around the world');
});
test('a game started in a later era counts old feats as done', function () {
  var w = world({ era: 5 }); var F = w.S.firsts;
  ok(F.got.circum.pre && F.got.flight.pre, 'already done'); eq(F.open, 0);
});

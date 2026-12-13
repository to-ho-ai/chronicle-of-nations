var L = require('./lib'), test = L.test, eq = L.eq, ok = L.ok;

/* a warrior of nation A next to the land of nation B, at peace */
function setup(adv) {
  for (var tries = 0; tries < 6; tries++) { var k = setup1(adv); if (k.spot) return k; }
  throw new Error('no border to test on six maps');
}
function setup1(adv) {
  var g = L.game({ rivals: 3, adv: adv || {} }), E = g.Engine, S = g.S;
  for (var t = 0; t < 25; t++) E.endTurn();
  var nations = S.civs.filter(function (c) { return E.isNation(c) && c.alive && E.citiesOf(c.id).length; });
  var A = nations[0], B = nations[1];
  if (A.war[B.id]) E.makePeace(A.id, B.id);
  var spot = null, from = null;
  for (var i = 0; i < S.tiles.length && !spot; i++) {
    var x = E.xOf(i), y = E.yOf(i); if (E.tileOwner(x, y) !== B.id || !L.emptyLand(E, x, y)) continue;
    for (var d = 0; d < 8; d++) { var X = x + E.DIR8[d][0], Y = y + E.DIR8[d][1]; if (E.inb(X, Y) && L.emptyLand(E, X, Y) && E.tileOwner(X, Y) !== B.id) { spot = [x, y]; from = E.canon(X, Y); break; } }
  }
  return { g: g, E: E, S: S, A: A, B: B, spot: spot, from: from };
}

test('units may not enter the land of a nation at peace without open borders', function () {
  var k = setup();
  var w = k.E.addUnit(k.A.id, 'warrior', k.from[0], k.from[1]); w.mv = 3;
  eq(k.E.closedTo(w, k.spot[0], k.spot[1]), k.B.id);
  var r = k.E.step(w, k.spot[0], k.spot[1]); ok(r.err && r.closed === k.B.id, 'blocked');
  ok(!k.E.findPath(w, k.spot[0], k.spot[1]), 'no route either');
});

test('explorers may always pass', function () {
  var k = setup();
  var u = k.E.addUnit(k.A.id, 'explorer', k.from[0], k.from[1]); u.mv = 9;
  ok(!k.E.step(u, k.spot[0], k.spot[1]).err);
});

test('open borders let units in, and when they end the units are sent home', function () {
  var k = setup();
  var w = k.E.addUnit(k.A.id, 'warrior', k.from[0], k.from[1]); w.mv = 3;
  k.E.signOB(k.A.id, k.B.id);
  ok(k.E.hasOB(k.A.id, k.B.id));
  ok(k.E.step(w, k.spot[0], k.spot[1]).moved, 'can enter');
  k.E.endOB(k.A.id, k.B.id); k.E.endTurn();
  ok(!k.E.unitById(w.id) || k.E.tileOwner(w.x, w.y) !== k.B.id, 'expelled');
});

test('with the optional rule off, borders are open', function () {
  var k = setup({ borders: false });
  var w = k.E.addUnit(k.A.id, 'warrior', k.from[0], k.from[1]); w.mv = 3;
  eq(k.E.closedTo(w, k.spot[0], k.spot[1]), -1);
});

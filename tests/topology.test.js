var L = require('./lib'), test = L.test, eq = L.eq, ok = L.ok;

test('globe: every tile index survives a round trip through coordinates', function () {
  var g = L.game({ size: 'small' }), E = g.Engine, S = g.S;
  eq(S.topo, 'band', 'new worlds are globes');
  for (var i = 0; i < S.tiles.length; i++) eq(E.idx(E.xOf(i), E.yOf(i)), i, 'tile ' + i);
});

test('globe: the east and west edges are neighbours', function () {
  var g = L.game({ size: 'small' }), E = g.Engine, P = g.S.w;
  for (var r = 2; r < g.S.h - 2; r++) {
    var a = r * P + P - 1, b = r * P;
    eq(E.dist(E.xOf(a), E.yOf(a), E.xOf(b), E.yOf(b)), 1, 'row ' + r);
  }
});

test('globe: the same place written two ways is one tile, and canon picks one form', function () {
  var g = L.game({ size: 'small' }), E = g.Engine, P = g.S.w;
  var x = E.xOf(5 * P + 3), y = E.yOf(5 * P + 3);
  eq(E.idx(x + P, y - P), E.idx(x, y));
  var c = E.canon(x + P, y - P); eq(c[0], x); eq(c[1], y);
  eq(E.dist(x, y, x + P, y - P), 0);
});

test('globe: the top and bottom rows are polar ice', function () {
  var g = L.game({ size: 'small' }), E = g.Engine, S = g.S;
  for (var c = 0; c < S.w; c++) {
    ok(S.tiles[c].pole && S.tiles[c].t === 'glacier', 'top row');
    ok(S.tiles[(S.h - 1) * S.w + c].pole, 'bottom row');
  }
  ok(E.isPole(E.xOf(0), E.yOf(0)));
});

test('globe: no unit may step onto the polar ice', function () {
  var g = L.game({ size: 'small' }), E = g.Engine, S = g.S;
  var land = L.findTile(E, function (x, y, t) { return x + y === 1 && !E.cityAt(x, y) && !E.unitsAt(x, y).length; });
  S.tiles[E.idx(land[0], land[1])].t = 'grassland' in g.RULES.TERRAIN ? 'grassland' : 'grass';   // make sure there is ground beside the ice
  var u = E.addUnit(S.civs[0].id, 'warrior', land[0], land[1]); u.mv = 3;
  var r = E.step(u, land[0] - 1, land[1]);
  ok(r.err, 'blocked: ' + JSON.stringify(r));
});

test('flat worlds keep the old square layout', function () {
  var g = L.game({ size: 'small', adv: { shape: 'flat' } }), E = g.Engine, S = g.S;
  ok(!S.topo, 'no topo on a flat world');
  eq(E.idx(3, 2), 2 * S.w + 3);
  ok(!E.inb(-1, 0) && !E.inb(S.w, 0), 'edges are edges');
  eq(E.dist(0, 5, S.w - 1, 5), S.w - 1, 'no wrapping');
});

test('Earth is north-up with true proportions', function () {
  var g = L.game({ mapType: 'earth', rivals: 5 }), S = g.S;
  eq(S.h, S.w * 2, 'as far round as from pole to pole');
  ok(S.civs.filter(function (c) { return c.start; }).length >= 6, 'every nation has a start');
});

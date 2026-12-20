var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('the unit index kept up in place matches the units after many turns', function () {
  var g = L.game({ rivals: 6, size: 'standard' }), E = g.Engine, S = g.S;
  for (var t = 0; t < 60; t++) {
    E.endTurn();
    if (t % 10) continue;
    var seen = 0, tiles = {};
    E.S.units.forEach(function (u) { ok(E.unitsAt(u.x, u.y).indexOf(u) >= 0, 'unit #' + u.id + ' is found where it stands'); tiles[E.idx(u.x, u.y)] = 1; });
    Object.keys(tiles).forEach(function (k) { var x = E.xOf(+k), y = E.yOf(+k); E.unitsAt(x, y).forEach(function (u) { eq(E.idx(u.x, u.y), +k, 'no unit is listed on a tile it left'); seen++; }); });
    eq(seen, E.S.units.length, 'every unit listed exactly once');
  }
});

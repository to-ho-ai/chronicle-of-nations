var L = require('./lib'), test = L.test, eq = L.eq, ok = L.ok;

test('a game saves and loads to the same state', function () {
  var g = L.game({ rivals: 4 }), E = g.Engine;
  for (var t = 0; t < 30; t++) E.endTurn();
  var a = E.save(), S0 = JSON.parse(a);
  E.load(a); var b = E.save();          // loading may fill in defaults (city loyalty and the like) once
  E.load(b); eq(E.save(), b, 'identical from then on');
  eq(E.S.turn, S0.turn); eq(E.S.cities.length, S0.cities.length); eq(E.S.units.length, S0.units.length);
});

test('a flat world saved and loaded stays flat', function () {
  var g = L.game({ adv: { shape: 'flat' } }), E = g.Engine;
  for (var t = 0; t < 10; t++) E.endTurn();
  var w = E.S.w; E.load(E.save());
  ok(!E.S.topo); eq(E.S.w, w); eq(E.idx(1, 1), w + 1);
});

test('a globe loads back as a globe', function () {
  var g = L.game(), E = g.Engine;
  E.load(E.save());
  eq(E.S.topo, 'band'); eq(E.idx(E.xOf(7), E.yOf(7)), 7);
});

test('tile owners, continents and variants survive a save', function () {
  var g = L.game({ rivals: 3 }), E = g.Engine;
  for (var t = 0; t < 25; t++) E.endTurn();
  var before = E.S.tiles.map(function (t) { return [t.own, t.c, t.v | 0].join(','); }).join(';');
  E.load(E.save());
  eq(E.S.tiles.map(function (t) { return [t.own, t.c, t.v | 0].join(','); }).join(';'), before, 'tiles identical');
});

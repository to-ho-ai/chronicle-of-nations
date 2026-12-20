var L = require('./lib'), test = L.test, eq = L.eq, ok = L.ok;

function settle(g) {
  var E = g.Engine, S = g.S, me = S.civs[0];
  var u = E.unitsOf(me.id).filter(function (v) { return v.type === 'settlers'; })[0];
  var r = E.foundCity(u); ok(!r || !r.err, 'founded');
  return E.citiesOf(me.id)[0];
}

test('a new city claims the tiles it can work', function () {
  var g = L.game({ human: true }), E = g.Engine, c = settle(g);
  var own = g.S.tiles.filter(function (t) { return t.own === c.id; }).length;
  ok(own >= 9, own + ' tiles');
  var nb = L.findTile(E, function (x, y) { return !E.isWater(x, y) && E.dist(x, y, c.x, c.y) === 1; });
  if (nb) eq(E.canFound({ type: 'settlers', civ: c.civ, x: nb[0], y: nb[1] }), 'Too close to another city.');
});

test('a city grows when its food store fills', function () {
  var g = L.game({ human: true }), E = g.Engine, c = settle(g);
  var s0 = c.size;
  for (var t = 0; t < 40 && c.size === s0; t++) { c.pick = 0; E.endTurn(); }
  ok(c.size > s0, 'grew to ' + c.size);
});

test('Repeat keeps building the same unit', function () {
  var g = L.game({ human: true }), E = g.Engine, c = settle(g);
  c.build = 'warrior'; c.queue = []; c.repeat = 1;
  var n0 = E.unitsOf(c.civ).length;
  for (var t = 0; t < 30; t++) { c.shields = 999; E.endTurn(); if (E.unitsOf(c.civ).length >= n0 + 2) break; }
  ok(E.unitsOf(c.civ).length >= n0 + 2, 'two more units');
  eq(c.build, 'warrior'); ok(!c.pick, 'no prompt');
});

test('borders grow one tile at a time as culture builds up', function () {
  var g = L.game({ human: true }), E = g.Engine, R = g.RULES, c = settle(g);
  var own0 = g.S.tiles.filter(function (t) { return t.own === c.id; }).length;
  c.cul = 0; c.bp = R.CULTURE.tileBase - 0.5;
  for (var t = 0; t < 3; t++) { c.pick = 0; E.endTurn(); }
  var own1 = g.S.tiles.filter(function (t) { return t.own === c.id; }).length;
  ok(own1 > own0 && own1 <= own0 + 3, 'grew by a little: ' + own0 + ' -> ' + own1);
});

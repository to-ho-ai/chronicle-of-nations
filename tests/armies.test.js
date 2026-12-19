var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('two units of a type form a corps, a third makes an army', function () {
  var g = L.game({ human: true }), E = g.Engine, S = g.S, me = S.civs[0].id;
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y); });
  var a = E.addUnit(me, 'swordsman', p[0], p[1]);
  ok(E.corpsMate(a).err, 'needs Feudalism first');
  S.civs[0].techs.feudalism = 1;
  ok(E.corpsMate(a).err, 'needs a second unit');
  var b = E.addUnit(me, 'swordsman', p[0], p[1]); b.xp = 7;
  var r = E.formCorps(a); ok(r.ok, 'formed');
  eq(a.corps, 1); ok(!E.unitById(b.id), 'the other unit joined it'); eq(a.xp, 7, 'keeps the best experience');
  E.addUnit(me, 'swordsman', p[0], p[1]);
  ok(E.corpsMate(a).err, 'an army needs Leadership');
  S.civs[0].techs.leadership = 1;
  ok(E.formCorps(a).ok, 'army formed'); eq(a.corps, 2);
  ok(E.corpsMate(a).err, 'an army is full');
  ok(E.corpsMul(a) > 1.5, 'army is much stronger');
});

test('a corps fights better than a single unit', function () {
  var g = L.game({ human: true }), E = g.Engine, S = g.S, me = S.civs[0].id, foe = S.civs[1].id;
  var p = L.findTile(E, function (x, y) { var c = E.canon(x + 1, y); return c[0] === x + 1 && L.emptyLand(E, x, y) && L.emptyLand(E, x + 1, y); });
  S.civs[0].techs.feudalism = 1;
  E.declareWar(me, foe);
  var a = E.addUnit(me, 'warrior', p[0], p[1]), d = E.addUnit(foe, 'warrior', p[0] + 1, p[1]);
  var o1 = E.odds(a, p[0] + 1, p[1]);
  E.addUnit(me, 'warrior', p[0], p[1]); E.formCorps(a);
  ok(E.odds(a, p[0] + 1, p[1]) > o1 + 0.05, 'better odds as a corps');
});

test('troops deep in enemy land run out of supply', function () {
  var g = L.game({ human: true, rivals: 3 }), E = g.Engine, S = g.S, me = S.civs[0].id;
  for (var t = 0; t < 25; t++) E.endTurn();
  var foe = S.civs.filter(function (c) { return c.id !== me && E.isNation(c) && E.citiesOf(c.id).length; })[0];
  ok(foe, 'a rival with a city');
  var tc = E.citiesOf(foe.id)[0], spot = null;
  for (var dy = -2; dy <= 2 && !spot; dy++) for (var dx = -2; dx <= 2 && !spot; dx++) { var x = tc.x + dx, y = tc.y + dy; if (E.inb(x, y) && E.tileOwner(x, y) === foe.id && !E.cityAt(x, y) && !E.isWater(x, y) && !E.unitsAt(x, y).length) spot = [x, y]; }
  ok(spot, 'a tile in their land');
  E.declareWar(me, foe.id);
  var u = E.addUnit(me, 'warrior', spot[0], spot[1]); u.hp = 8;
  var far = E.citiesOf(me).every(function (c) { return E.dist(c.x, c.y, u.x, u.y) > E.SUPPLY; });
  eq(E.outOfSupply(u), far, 'out of supply when far from home');
  if (far) { E.endTurn(); var v = E.unitById(u.id); if (v) ok(v.hp <= 8, 'did not heal'); }
});

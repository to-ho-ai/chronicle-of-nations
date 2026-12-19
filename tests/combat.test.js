var L = require('./lib'), test = L.test, eq = L.eq, ok = L.ok;

function pair(E) { return L.findTile(E, function (x, y) { var c = E.canon(x + 1, y); return c[0] === x + 1 && c[1] === y && !E.S.tiles[E.idx(x + 1, y)].hut && L.emptyLand(E, x, y) && E.inb(x + 1, y) && L.emptyLand(E, x + 1, y) && E.S.tiles[E.idx(x, y)].t === E.S.tiles[E.idx(x + 1, y)].t; }); }

test('unit classes', function () {
  var E = L.game().Engine;
  eq(E.unitClass('warrior'), 'melee'); eq(E.unitClass('archer'), 'ranged'); eq(E.unitClass('horseman'), 'mounted');
  eq(E.unitClass('catapult'), 'siege'); eq(E.unitClass('frigate'), 'naval ranged'); eq(E.unitClass('settlers'), 'civilian');
});

test('a stronger attacker has better odds', function () {
  var g = L.game(), E = g.Engine, S = g.S, p = pair(E);
  var foe = E.addUnit(S.barb, 'warrior', p[0] + 1, p[1]);
  var w = E.addUnit(S.civs[0].id, 'warrior', p[0], p[1]); w.mv = 3;
  var a = E.odds(w, p[0] + 1, p[1]); E.removeUnit(w);
  var s = E.addUnit(S.civs[0].id, 'swordsman', p[0], p[1]); s.mv = 3;
  var b = E.odds(s, p[0] + 1, p[1]);
  ok(b > a, 'swordsman ' + b + ' > warrior ' + a);
  ok(foe.hp === 10, 'looking at the odds does not fight');
});

test('a ranged attack does no damage to the shooter, who stays put', function () {
  var g = L.game(), E = g.Engine, S = g.S, p = pair(E);
  var foe = E.addUnit(S.barb, 'warrior', p[0] + 1, p[1]);
  var ar = E.addUnit(S.civs[0].id, 'archer', p[0], p[1]); ar.mv = 3;
  var pv = E.combatPreview(ar, p[0] + 1, p[1]);
  ok(pv.ranged && pv.taken === 0, 'preview says ranged with nothing taken');
  var r = E.step(ar, p[0] + 1, p[1]);
  ok(r.ranged, 'stepping onto an enemy shoots');
  eq(ar.hp, 10); eq(ar.x, p[0]); eq(ar.y, p[1]);
  ok(!E.unitById(foe.id) || foe.hp === 10 - r.dLoss, 'damage matches');
});

test('the combat preview lists its modifiers', function () {
  var g = L.game(), E = g.Engine, S = g.S, p = pair(E);
  var foe = E.addUnit(S.barb, 'warrior', p[0] + 1, p[1]); foe.fort = 1; foe.hp = 6;
  var w = E.addUnit(S.civs[0].id, 'swordsman', p[0], p[1]); w.mv = 3;
  var pv = E.combatPreview(w, p[0] + 1, p[1]);
  ok(pv.win > 0 && pv.win < 1, 'a probability');
  ok(pv.mods.some(function (m) { return /Fortified/.test(m[0]); }), 'fortified listed');
  ok(pv.mods.some(function (m) { return /Defender wounded/.test(m[0]); }), 'wounds listed');
});

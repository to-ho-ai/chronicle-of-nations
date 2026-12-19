var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('nuclear missiles need the Manhattan Project and can be banned', function () {
  var g = L.game({ human: true }), E = g.Engine, S = g.S, me = S.civs[0].id;
  var st = E.unitsOf(me).filter(function (u) { return u.type === 'settlers'; })[0]; E.foundCity(st);
  var c = E.citiesOf(me)[0];
  ['rocketry', 'nuclearfission'].forEach(function (t) { S.civs[0].techs[t] = 1; });
  E.resFree = E.resFree || null;
  var canRes = E.canBuild(c, 'nuke');
  ok(!canRes, 'not before the Manhattan Project (or without uranium)');
  S.wonders.manhattan = c.id;
  // the missile itself: launched at a rival's land
  var foe = S.civs[1].id, p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, c.x, c.y) >= 5 && E.dist(x, y, c.x, c.y) <= 9; });
  var n = E.addUnit(me, 'nuke', c.x, c.y), v = E.addUnit(foe, 'warrior', p[0], p[1]), v2 = E.addUnit(foe, 'warrior', p[0] + 1, p[1]);
  ok(E.canLaunch(n, c.x + 20, c.y), 'out of range is refused');
  var pv = E.nukePreview(n, p[0], p[1]); ok(pv.units >= 1, 'preview counts units');
  var r = E.launchNuke(n, p[0], p[1]);
  ok(r.ok, 'launched'); ok(!E.unitById(v.id), 'target destroyed'); ok(!E.unitById(n.id), 'the missile is spent');
  ok(E.atWar(me, foe), 'at war with the victim');
  ok(E.tile(p[0], p[1]).pol, 'fallout');
  ok(S.log.some(function (e) { return e.type === 'nuke'; }), 'the world hears of it');
  // Non-Proliferation
  S.wc = S.wc || { next: S.turn + 10, active: [], hist: [], n: 0 };
  S.wc.active.push({ id: 'nonprolif' });
  var n2 = E.addUnit(me, 'nuke', c.x, c.y);
  ok(E.canLaunch(n2, p[0], p[1]), 'banned');
  ok(!E.canBuild(c, 'nuke'), 'cannot be built while banned');
});

test('carbon capture lowers carbon and lets the climate recover a stage', function () {
  var g = L.game({ human: true }), E = g.Engine, S = g.S, me = S.civs[0].id;
  var st = E.unitsOf(me).filter(function (u) { return u.type === 'settlers'; })[0]; E.foundCity(st);
  var c = E.citiesOf(me)[0];
  var CL = g.RULES.CLIMATE;
  S.cstage = 2; S.co2 = CL.stages[2] * CL.recover + 5; c.b.carboncap = 1;
  for (var t = 0; t < 10; t++) E.endTurn();
  ok(S.cstage <= 1, 'stage eased back: ' + S.cstage);
});

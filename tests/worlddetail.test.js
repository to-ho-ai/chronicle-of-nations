var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function nearWater(E, c) { return L.findTile(E, function (x, y) { return E.isWater(x, y) && E.dist(x, y, c.x, c.y) <= 2; }); }

test('there are 21 luxuries, each with a monopoly bonus, and more food, production and strategic resources', function () {
  var R = L.load().RULES, SP = R.SPECIALS;
  var lux = Object.keys(SP).filter(function (k) { return SP[k].kind === 'luxury'; });
  eq(lux.length, 21, 'luxuries: ' + lux.join(','));
  lux.forEach(function (k) { ok(R.MONOPOLY[k] && R.MONOPOLY[k].fx, 'a monopoly for ' + k); });
  ['rice', 'maize', 'cattle', 'sheep', 'deer', 'stone', 'copper', 'bananas', 'turtles', 'kelp', 'salmon', 'amber', 'rubber'].forEach(function (k) { ok(SP[k], k); });
  eq(R.UNITS.mechinf.res, 'rubber', 'Mechanized Infantry run on rubber');
});

test('maps keep about the same density of strategic resources, and a few more luxuries', function () {
  var tot = { food: 0, luxury: 0, strategic: 0 }, types = {};
  for (var s = 1; s <= 3; s++) {
    var g = L.game({ rivals: 5, size: 'standard', seed: s }), R = g.RULES;
    g.S.tiles.forEach(function (t) { if (t.sp) { tot[R.SPECIALS[t.sp].kind]++; types[t.sp] = 1; } });
  }
  ok(tot.strategic / 3 > 25, 'strategic per map: ' + tot.strategic / 3);
  ok(tot.luxury / 3 > 20 && tot.luxury / 3 < 50, 'luxuries per map: ' + tot.luxury / 3);
  ok(Object.keys(types).length >= 35, 'most types appear: ' + Object.keys(types).length);
});

test('luxuries make citizens content with diminishing returns after the first four', function () {
  var E = L.game({}).Engine;
  eq(E.luxContent(0), 0); eq(E.luxContent(4), 4); eq(E.luxContent(5), 4); eq(E.luxContent(6), 5); eq(E.luxContent(10), 7);
});

test('a Work Boat builds fishing boats on a sea resource in its borders and is used up', function () {
  var s = settled(), E = s.E, S = s.S, c = s.c, w = nearWater(E, c);
  if (!w) return;                                         // a city with no sea nearby: nothing to test on this map
  var t = E.tile(w[0], w[1]); t.sp = 'fish'; t.own = c.id;
  var y0 = E.tileYield(w[0], w[1], c).f;
  var u = E.addUnit(0, 'workboat', w[0], w[1]);
  eq(E.canBuildBoats(u), null);
  ok(E.buildBoats(u).ok); ok(t.boats, 'boats built'); ok(!E.unitById(u.id), 'the work boat is used up');
  eq(E.tileYield(w[0], w[1], c).f, y0 + 1, '+1 food');
  var u2 = E.addUnit(0, 'workboat', w[0], w[1]); ok(E.canBuildBoats(u2), 'not twice');
});

test('a walled city fires at an enemy next to it once a turn; better defences fire harder and further', function () {
  var s = settled({ rivals: 2 }), E = s.E, S = s.S, c = s.c;
  var foe = S.civs.filter(function (o) { return E.isNation(o) && o.id !== 0; })[0];
  S.civs[0].met[foe.id] = foe.met[0] = 1; E.declareWar(foe.id, 0);
  eq(E.cityStrikeOf(c), null, 'no walls, no fire');
  c.b.walls = 1; eq(E.cityStrikeOf(c).r, 1);
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, c.x, c.y) === 1; });
  var u = E.addUnit(foe.id, 'warrior', p[0], p[1]);
  var tot = 0; for (var i = 0; i < 6; i++) { u.hp = 10; S.turn++; var r = E.cityStrike(c); ok(r, 'fired'); tot += r.hits; }
  ok(tot > 0, 'some hits');
  ok(!E.cityStrike(c), 'only once a turn');
  var a1 = E.cityStrikeOf(c).a; c.b.castle = 1; ok(E.cityStrikeOf(c).a > a1, 'a castle fires harder');
  c.b.starfort = 1; eq(E.cityStrikeOf(c).r, 2, 'a star fort reaches two tiles');
});

test('the defence chain: castle needs walls, star fort a castle, and a star fort stops siege weapons ignoring the walls', function () {
  var s = settled(), E = s.E, S = s.S, c = s.c, R = s.R;
  ['feudalism', 'metallurgy', 'rocketry', 'masonry'].forEach(function (t) { S.civs[0].techs[t] = 1; });
  ok(!E.canBuild(c, 'castle'), 'a castle needs walls'); c.b.walls = 1; ok(E.canBuild(c, 'castle'));
  ok(!E.canBuild(c, 'starfort')); c.b.castle = 1; ok(E.canBuild(c, 'starfort'));
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, c.x, c.y) === 1; });
  var d = E.addUnit(0, 'spearman', c.x, c.y), ram = E.addUnit(1, 'ram', p[0], p[1]);
  var before = E.defStrength(d, ram); c.b.starfort = 1;
  ok(E.defStrength(d, ram) > before * 2, 'the star fort holds against the ram');
});

test('great people make their real works; others fall back to invented titles; finds are named by place', function () {
  var s = settled(), E = s.E, S = s.S, c = s.c;
  c.b.amphitheatre = 1; c.b.library = 1;
  var u = E.addUnit(0, 'gwriter', c.x, c.y); u.nick = 'Homer';
  var r = E.createWork(u, c); ok(r.ok, JSON.stringify(r));
  eq(r.work.title, 'The Iliad'); eq(r.work.person, 'Homer');
  ok(/Homer, of the/.test(E.workBy(r.work)), E.workBy(r.work));
  eq(E.realWorkTitle('Homer'), 'The Odyssey', 'the next of his works');
  eq(E.realWorkTitle('Homer'), null, 'then none left');
  eq(E.realWorkTitle('Someone Unknown'), null);
});

test('the path window can show a city\u2019s yields and what each path would add, without changing the city', function () {
  var s = settled(), E = s.E, c = s.c, R = s.R;
  c.size = 10; c.b.library = 1; c.b.temple = 1;
  var y = E.pathYields(c);
  ['sci', 'p', 'cul', 'gold', 'faith'].forEach(function (k) { ok(typeof y[k] === 'number', k); });
  var sch = E.pathPreview(c, 'scholar');
  ok(sch.diff.cul >= 2, 'a university town adds culture: ' + JSON.stringify(sch.diff));
  ok(E.pathPreview(c, 'holy').diff.faith >= 3, 'a holy city adds faith');
  eq(c.path, undefined, 'still no path'); ok(!Object.keys(c.b).some(function (k) { return k.indexOf('path_') === 0; }), 'no path building left behind');
  eq(JSON.stringify(E.pathYields(c)), JSON.stringify(y), 'yields unchanged');
});

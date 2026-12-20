var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
var NEW = ['Maya', 'Carthaginians', 'Vietnamese', 'Polynesians', 'Swahili', 'Hungarians', 'Swedes', 'Mapuche', 'Hittites', 'Venetians', 'Kush', 'Brazilians'];

test('the twelve new nations are complete: units, buildings, looks, agendas, personalities, moments and Earth homelands', function () {
  var g = L.game({}), R = g.RULES, U = R.UNITS, B = R.BUILDINGS;
  global.window = global; eval(require('fs').readFileSync(__dirname + '/../js/earth.js', 'utf8'));
  NEW.forEach(function (n) {
    var t = R.CIVS.filter(function (c) { return c.name === n; })[0];
    ok(t, n);
    var u = U[t.uu], b = B[t.ub];
    ok(u && u.civ === n && U[u.replaces] && u.tech === U[u.replaces].tech && u.kind && u.art, n + ' unique unit ' + t.uu);
    ok(b && b.civ === n && B[b.replaces] && b.tech === B[b.replaces].tech && b.cost > 0, n + ' unique building ' + t.ub);
    ok(t.cities.length >= 16 && new Set(t.cities).size === t.cities.length, n + ' city names');
    ok(R.AGENDA_OF[n] && R.AGENDAS[R.AGENDA_OF[n][0]], n + ' agenda');
    ok(R.PERSONALITY[n] && R.PERSONALITY[n].length === 8, n + ' personality');
    ok(R.HISTORIC[n], n + ' historic moment');
    ok(EARTH.small.starts[n] && EARTH.large.starts[n], n + ' Earth homeland');
  });
  var all = {}; R.CIVS.forEach(function (c) { c.cities.forEach(function (x) { ok(!all[x], 'city name used twice: ' + x + ' (' + all[x] + ', ' + c.name + ')'); all[x] = c.name; }); });
  var cols = {}; R.CIVS.forEach(function (c) { ok(!cols[c.color], 'colour used twice: ' + c.color); cols[c.color] = 1; });
});

test('each new nation can be played and lasts a while without errors', function () {
  NEW.forEach(function (n) {
    var g = L.game({}), E = g.Engine, R = g.RULES, k = R.CIVS.map(function (c) { return c.name; }).indexOf(n);
    E.newGame({ civ: k, rivals: 3, size: 'small', mapType: n.length % 2 ? 'earth' : 'continents', difficulty: 'prince' });
    eq(E.S.civs[0].name, n);
    for (var i = 0; i < 6; i++) E.endTurn();
    ok(E.S.civs[0].alive, n + ' plays');
  });
});

test('their abilities work', function () {
  var g = L.game({ human: true, rivals: 2 }), E = g.Engine, S = g.S, R = g.RULES;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  var c = E.citiesOf(0)[0], me = S.civs[0], tpl = function (n) { return R.CIVS.filter(function (t) { return t.name === n; })[0]; };
  function become(n) { var t = tpl(n); me.name = n; me.ci = R.CIVS.indexOf(t); E.fxChanged(); }
  // Maya: the long count
  become('Maya'); S.turn = 41; var a = E.cityYield(c).sci; S.turn = 50; var b2 = E.cityYield(c).sci; ok(E.fx(0).calendar, 'calendar'); ok(a >= b2, 'more science in the long count');
  // Carthaginians: cheap harbours
  me.techs.seafaring = 1; become('Romans'); var h0 = E.itemCost('harbour', 0, c); become('Carthaginians'); ok(E.itemCost('cothon', 0, c) < h0, 'half-price harbour: ' + E.itemCost('cothon', 0, c) + ' vs ' + h0);
  // Vietnamese: defence in the forest
  become('Vietnamese');
  var p = L.findTile(E, function (x, y, t) { return t.t === 'forest' && !E.cityAt(x, y); });
  if (p) { var v = E.addUnit(0, 'warrior', p[0], p[1]), d1 = E.defStrength(v); become('Romans'); var d0 = E.defStrength(v); ok(d1 > d0 * 1.2, 'wild defence'); }
  // Kush: archers
  become('Kush'); var arc = E.addUnit(0, 'archer', c.x, c.y), a1 = E.atkStrength(arc); become('Romans'); ok(a1 > E.atkStrength(arc) * 1.2, 'bow attack');
  // Venetians: the capital's gold
  become('Venetians'); ok(E.fx(0).capitalGold === 0.5, 'capital gold');
  // Mapuche: against a golden age
  become('Mapuche'); var foe = E.addUnit(1, 'warrior', c.x + 1, c.y); var w = E.addUnit(0, 'warrior', c.x, c.y);
  var x0 = E.atkStrength(w, foe); S.civs[1].golden = 5; ok(E.atkStrength(w, foe) > x0 * 1.2, 'stronger against a golden age');
  // Polynesians: the Waka sails the ocean
  ok(!R.UNITS.waka.coast && R.UNITS.trireme.coast, 'the Waka is no coast-hugger');
});

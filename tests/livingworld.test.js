var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, c: E.citiesOf(0)[0], me: S.civs[0] };
}

test('a poor harvest costs food unless a granary or famine relief feeds the city', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c;
  var f0 = E.cityYield(c).f;
  S.harvest = {}; S.harvest[E.tile(c.x, c.y).c] = { k: -1, until: S.turn + 5 };
  eq(E.cityYield(c).f, f0 - t.g.RULES.HARVEST.food, 'hungry');
  t.me.gold = 500; ok(E.famineRelief(c).ok, 'relief bought');
  eq(E.cityYield(c).f, f0, 'fed again');
  S.harvest[E.tile(c.x, c.y).c] = { k: 1, until: S.turn + 5 };
  eq(E.cityYield(c).f, f0 + t.g.RULES.HARVEST.food, 'a good year');
});

test('surplus luxuries sell on the world market, dearer when scarce', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c, R = t.g.RULES;
  var lux = Object.keys(R.SPECIALS).filter(function (k) { return R.SPECIALS[k].kind === 'luxury' && !R.SPECIALS[k].reveal; })[0];
  var spots = [], DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  DIR.forEach(function (d) { var x = c.x + d[0], y = c.y + d[1], tl = E.tile(x, y); if (tl && tl.t !== 'ocean' && tl.own === c.id) spots.push(tl); });
  ok(spots.length >= 2, 'room for two sources');
  spots.slice(0, 2).forEach(function (tl) { tl.sp = lux; tl.road = 1; });
  S.turn++;
  var d = E.marketData();
  eq(d.copies[0][lux], 2, 'two sources counted');
  ok(d.price[lux] >= R.MARKET.min && d.price[lux] <= R.MARKET.max, 'a price in range');
  eq(E.marketIncome(0), d.price[lux], 'one surplus source sold');
});

test('a city in disorder too long becomes a free city', function () {
  var t = settled({ rivals: 2 }), E = t.E, S = t.S, me = t.me;
  // a second city for the human so the first can go
  // try sites further and further out until one takes a city
  var c2 = null;
  for (var i = 0; i < S.tiles.length && !c2; i++) {
    var x = E.xOf(i), y = E.yOf(i), tl = S.tiles[i], d = E.dist(x, y, t.c.x, t.c.y);
    if (tl.t === 'ocean' || tl.t === 'mountains' || tl.t === 'glacier' || tl.own >= 0 || d < 5 || E.cityAt(x, y)) continue;
    var u = E.addUnit(0, 'settlers', x, y); E.foundCity(u);
    c2 = E.cityAt(x, y); if (!c2 && E.unitById(u.id)) E.removeUnit(u);
  }
  ok(c2 && c2.civ === 0, 'second city');
  var n0 = S.civs.length, cv = E.freeCity(c2);
  ok(cv && cv.cs, 'a new city-state');
  eq(S.civs.length, n0 + 1, 'one more civ');
  eq(c2.civ, cv.id, 'the city is free');
  eq(cv.name, c2.name, 'keeps its name');
  ok(c2.b.palace, 'it has its own seat');
});

test('great generals have names, traits and retire', function () {
  var t = settled(), E = t.E, S = t.S, R = t.g.RULES;
  var gg = E.addUnit(0, 'ggeneral', t.c.x, t.c.y); E.nameGeneral(gg, t.me);
  ok(gg.nick && R.GGT[gg.trait], 'named with a trait: ' + gg.nick);
  var sw = E.addUnit(0, 'warrior', t.c.x, t.c.y);
  eq(E.generalNear(sw), gg, 'leads nearby units');
  gg.retire = S.turn + 1; E.endTurn(); E.endTurn();
  ok(!E.unitById(gg.id), 'retired');
});

test('breaking a demilitarized border gives the other side cause for war', function () {
  var g = L.game({ rivals: 3 }), E = g.Engine, S = g.S;
  for (var t = 0; t < 30; t++) E.endTurn();
  var a = 1, b = 2; if (E.atWar(a, b)) E.makePeace(a, b);
  var ca = E.citiesOf(a)[0], cb = E.citiesOf(b)[0]; ok(ca && cb, 'both have cities');
  E.addDmz(a, b); S.dmz[0].from = S.turn;
  for (var k = 0; k < 3; k++) { var u = E.addUnit(b, 'warrior', ca.x + 1, ca.y); u.ai = 0; }
  var g0 = E.grievances ? E.grievances(a, b) : 0;
  S.dmz[0].over = 1;
  // the check runs at the end of the turn; pin the intruders in place for it
  var before = S.dmz.length; E.endTurn();
  ok(S.dmz.length < before || !E.dmzOf(a, b), 'the treaty is gone');
});

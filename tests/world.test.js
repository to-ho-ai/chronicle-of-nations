var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, AI: g.AI, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function openSea(t) {
  var E = t.E, S = t.S;
  for (var i = 0; i < S.tiles.length; i++) { var x = E.xOf(i), y = E.yOf(i); if (S.tiles[i].t === 'ocean' && !S.tiles[i].pole && !E.cityAt(x, y) && !E.unitsAt(x, y).length) return [x, y]; }
  return null;
}

test('the weather is decided by the game: storms batter ships at sea, blizzards slow troops, and both can be turned off', function () {
  var t = settled(), E = t.E, S = t.S;
  var f1 = E.weatherFronts(S.turn), f2 = E.weatherFronts(S.turn);
  ok(f1.length >= 3 && JSON.stringify(f1) === JSON.stringify(f2), 'the same forecast every time for a turn');
  var at = openSea(t), ship = E.addUnit(0, 'trireme', at[0], at[1]);
  // put a storm right on the ship
  S.turn = 40; var fs = E.weatherFronts(S.turn); fs.length = 0; fs.push({ x: at[0], y: at[1], kind: 'storm', rx: 3, ry: 2, ph: 0, wind: [1, 0] });
  E.weatherTick();
  ok(ship.hp < 10, 'the ship took damage: ' + ship.hp);
  ok(ship.hp >= 1, 'but is not sunk');
  // a blizzard over a land unit
  var w = E.unitsOf(0).filter(function (u) { return !E.isShip(u) && !E.cityAt(u.x, u.y); })[0] || E.addUnit(0, 'warrior', t.c.x + 1, t.c.y);
  var m0 = E.fullMv(w); fs.length = 0; fs.push({ x: w.x, y: w.y, kind: 'snow', rx: 3, ry: 2, ph: 0, wind: [1, 0] });
  E.weatherTick();
  if (m0 > 3) ok(E.fullMv(w) === m0 - 3, 'one move less in the blizzard'); else eq(E.fullMv(w), m0, 'a unit with one move keeps it');
  ok(w.chill === S.turn, 'the unit is caught in the snow');
  // off
  ship.hp = 10; S.opts.weather = false; fs.length = 0; fs.push({ x: at[0], y: at[1], kind: 'storm', rx: 3, ry: 2, ph: 0, wind: [1, 0] });
  E.weatherTick(); eq(ship.hp, 10, 'no damage with the rule off');
});

test('pirate coves appear on lonely coasts, send out ships, and pay well when taken', function () {
  var t = settled({ rivals: 3 }), E = t.E, S = t.S, R = t.R;
  t.me.techs.mapmaking = 1; S.turn = R.PIRATES.start + (R.PIRATES.every - R.PIRATES.start % R.PIRATES.every);
  E.pirateTick();
  var coves = (S.camps || []).filter(function (i) { return S.tiles[i].cove; });
  ok(coves.length >= 1, 'a pirate cove');
  var ci = coves[0], cx = E.xOf(ci), cy = E.yOf(ci);
  ok(!S.cities.some(function (c) { return E.dist(c.x, c.y, cx, cy) < R.PIRATES.minDist; }), 'far from cities');
  S.tiles[ci].cn = 0; E.pirateTick();
  var ships = S.units.filter(function (u) { return u.pirate && u.from === ci; });
  ok(ships.length >= 1, 'a pirate ship puts to sea');
  ok(E.isShip(ships[0]) && E.isWater(ships[0].x, ships[0].y));
  // pirates can be turned off
  var t2 = settled({ rivals: 3 }); t2.me.techs.mapmaking = 1; t2.S.opts.pirates = false; t2.S.turn = 60; t2.E.pirateTick();
  eq((t2.S.camps || []).filter(function (i) { return t2.S.tiles[i].cove; }).length, 0, 'no coves with the rule off');
  // a raid burns a farm on the shore and takes gold
  var loot = null;
  for (var dy = -2; dy <= 2 && !loot; dy++) for (var dx = -2; dx <= 2 && !loot; dx++) {
    var x = t.c.x + dx, y = t.c.y + dy; if (!E.inb(x, y) || E.isWater(x, y) || E.cityAt(x, y)) continue;
    if (E.DIR8.some(function (d) { return E.inb(x + d[0], y + d[1]) && E.isWater(x + d[0], y + d[1]); })) loot = [x, y];
  }
  if (loot) {
    var tl = E.tile(loot[0], loot[1]); tl.farm = 1; tl.own = t.c.id; t.me.gold = 100;
    var sea = E.DIR8.map(function (d) { return [loot[0] + d[0], loot[1] + d[1]]; }).filter(function (p) { return E.inb(p[0], p[1]) && E.isWater(p[0], p[1]); })[0];
    var p0 = E.addUnit(S.barb, 'trireme', sea[0], sea[1]); p0.pirate = 1;
    ok(E.pirateRaid(p0, loot[0], loot[1]), 'the raid happens');
    ok(!tl.farm && t.me.gold < 100, 'the farm burns and gold is taken');
  }
});

test('what a building would change, and wonders grow dearer for a nation that holds many', function () {
  var t = settled(), E = t.E, S = t.S, R = t.R;
  t.c.size = 6; ['alphabet', 'writing', 'bronze', 'ceremonial', 'masonry'].forEach(function (k) { if (E.TECH[k]) t.me.techs[k] = 1; });
  var w = E.whatIf(t.c, 'library');
  ok(w && w.after.sci >= w.before.sci, 'a library adds science (' + w.before.sci + ' -> ' + w.after.sci + ')');
  ok(!t.c.b.library, 'and the city is left as it was');
  var base = E.itemCost('pyramids', 0, t.c);
  var ws = Object.keys(R.BUILDINGS).filter(function (k) { return R.BUILDINGS[k].wonder && k !== 'pyramids'; }).slice(0, R.WONDER_FREE + 4);
  ws.forEach(function (k) { S.wonders[k] = t.c.id; t.c.b[k] = 1; });
  S.turn++;                                    // wonder counts are cached for the turn
  var dear = E.itemCost('pyramids', 0, t.c);
  ok(dear > base, 'holding ' + ws.length + ' wonders makes the next dearer (' + base + ' -> ' + dear + ')');
});

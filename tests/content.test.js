var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function moreCities(t, n) {
  var E = t.E, S = t.S;
  for (var i = 0; i < S.tiles.length && E.citiesOf(0).length < n; i++) {
    var x = E.xOf(i), y = E.yOf(i), tl = S.tiles[i];
    if (tl.t === 'ocean' || tl.t === 'mountains' || tl.t === 'glacier' || tl.own >= 0 || E.cityAt(x, y)) continue;
    var u = E.addUnit(0, 'settlers', x, y); E.foundCity(u); if (!E.cityAt(x, y) && E.unitById(u.id)) E.removeUnit(u);
  }
}

test('every nation is complete: unique unit and building, a portrait style, a start on both Earth maps', function () {
  var g = L.game({ rivals: 1 }), R = g.RULES, EARTH = g.EARTH;
  ok(R.CIVS.length >= 30, '30 nations');
  R.CIVS.forEach(function (c) {
    ok(R.UNITS[c.uu] && R.UNITS[c.uu].civ === c.name, c.name + ' unique unit');
    ok(R.BUILDINGS[c.ub] && R.BUILDINGS[c.ub].civ === c.name, c.name + ' unique building');
    ok(R.PERSONALITY[c.name] && R.AGENDA_OF[c.name], c.name + ' personality and agenda');
    ok(EARTH.small.starts[c.name] && EARTH.large.starts[c.name], c.name + ' has Earth starts');
  });
  Object.keys(R.UNITS).forEach(function (k) { var u = R.UNITS[k]; if (u.up) ok(R.UNITS[u.up], k + ' upgrades to a real unit'); });
});

test('national wonders: one per nation, need their building and enough cities, and are lost with the city', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c, me = t.me;
  me.techs.philosophy = me.techs.writing = S.turn;
  ok(!E.canBuild(c, 'natcollege'), 'needs a Library and 3 cities');
  c.b.library = 1; ok(!E.canBuild(c, 'natcollege'), 'still needs 3 cities');
  moreCities(t, 3);
  ok(E.citiesOf(0).length >= 3, 'three cities');
  ok(E.canBuild(c, 'natcollege'), 'now it can');
  var c2 = E.citiesOf(0).filter(function (k) { return k !== c; })[0]; c2.b.library = 1;
  c.build = 'natcollege'; ok(!E.canBuild(c2, 'natcollege'), 'not while another city builds it');
  c.build = null; c.b.natcollege = 1; ok(!E.canBuild(c2, 'natcollege'), 'only one per nation');
  E.flipCity(c, 1); ok(!c.b.natcollege, 'lost when the city changes hands');
});

test('a canal tile lets ships through; the Great Wall keeps barbarians out', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c;
  // a land tile next to the sea becomes a canal: a ship there may move onto it
  var spot = null;
  for (var i = 0; i < S.tiles.length && !spot; i++) {
    var x = E.xOf(i), y = E.yOf(i), tl = S.tiles[i]; if (tl.t !== 'ocean' || tl.pole || tl.deep || E.cityAt(x, y) || E.unitsAt(x, y).length) continue;
    E.DIR8.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (!spot && E.inb(X, Y) && E.tile(X, Y).t !== 'ocean' && !E.tile(X, Y).pole && !E.cityAt(X, Y) && !E.unitsAt(X, Y).length && E.tile(X, Y).own < 0) spot = [x, y, X, Y]; });
  }
  ok(spot, 'a shore');
  var sh = E.addUnit(0, 'trireme', spot[0], spot[1]);
  ok(E.step(sh, spot[2], spot[3]).err, 'no sailing over dry land');
  E.tile(spot[2], spot[3]).canal = 1; sh.mv = 3;
  var r = E.step(sh, spot[2], spot[3]); ok(r.moved, 'through the canal');
  // the Great Wall
  S.wonders.greatwall = c.id;
  eq(E.gwOwner(), 0, 'its owner');
  var own = null; E.DIR8.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (!own && E.inb(X, Y) && E.tile(X, Y).t !== 'ocean' && E.tileOwner(X, Y) === 0 && !E.unitsAt(X, Y).length) own = [X, Y]; });
  var out = null; E.DIR8.forEach(function (d) { if (out || !own) return; var X = own[0] + d[0] * 2, Y = own[1] + d[1] * 2; if (E.inb(X, Y) && E.tile(X, Y).t !== 'ocean' && E.tileOwner(X, Y) !== 0) out = [X, Y]; });
  if (own) {
    var b = E.addUnit(S.barb, 'warrior', c.x, c.y); b.x = own[0] + (own[0] > c.x ? 1 : own[0] < c.x ? -1 : 0); b.y = own[1]; E.touchUnits();
    if (E.tileOwner(b.x, b.y) !== 0 && E.tile(b.x, b.y).t !== 'ocean') { b.mv = 3; ok(E.step(b, own[0], own[1]).err, 'barbarians are stopped at the wall'); }
  }
  S.civs[0].techs.metallurgy = S.turn; eq(E.gwOwner(), -1, 'until Metallurgy');
});

test('Machu Picchu needs a mountain beside the city', function () {
  var t = settled(), E = t.E, c = t.c, me = t.me;
  me.techs.architecture = 1;
  var mtn = E.mountainBeside(c) >= 0;
  eq(E.canBuild(c, 'machupicchu'), mtn, 'buildable only next to a mountain');
});

test('leaders remember gifts and help, and it shows in their opinion', function () {
  var g = L.game({ rivals: 3 }), E = g.Engine, S = g.S;
  S.civs.forEach(function (a) { S.civs.forEach(function (b) { if (a !== b) a.met[b.id] = 1; }); });
  var before = E.att(1, 2);
  S.civs[2].gold = 500; E.giveGold(2, 1, 300);
  ok(E.memoryOf(1, 2).length === 1, 'the gift is remembered');
  ok(E.att(1, 2) > before, 'and liked');
  ok(E.opinionMods(1, 2).some(function (m) { return m.k === 'memory' && /gave us gold/.test(m.x); }), 'listed as a reason');
});

test('named regions, wonder races and scars', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c, me = t.me;
  ok(S.regions && S.regions.length > 3, 'the world has named regions (' + (S.regions || []).length + ')');
  ok(S.regions.every(function (r) { return r.n && r.k && S.tiles[r.i]; }), 'each with a name, a kind and an anchor');
  me.techs.bronze = 1; c.build = 'pyramids';
  var wr = E.wonderRaces(); ok(wr.some(function (r) { return r.civ === 0 && r.w === 'pyramids' && r.left > 0; }), 'our wonder is in the race list');
  E.emit({ type: 'combat', civ: 0, other: 1, x: c.x + 1, y: c.y, win: true });
  ok((S.scars || []).some(function (q) { return q.k === 'battle'; }), 'a battlefield scar');
});

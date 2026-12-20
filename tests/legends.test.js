var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}

test('a ship that sails through every slice of the world and comes home has sailed round it; the first wins most', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c, me = t.me, R = t.R;
  var u = E.addUnit(0, 'trireme', c.x, c.y);
  var miss = (E.voySector(c.x, c.y) + 6) % R.VOYAGE.sectors; u.voy = ((1 << R.VOYAGE.sectors) - 1) & ~(1 << miss);          // every slice but one, away from home
  E.voyageStep(u); ok(!S.voyages, 'not yet: one slice is missing');
  u.voy |= 1 << miss; var g0 = me.gold;
  E.voyageStep(u);
  ok(S.voyages && S.voyages.length === 1, 'home again: the voyage is done');
  ok(me.gold > g0, 'gold for the first voyage');
  ok(S.chron.some(function (e) { return e.type === 'voyage'; }), 'written into the chronicle');
  eq(E.voyageOf(u).n, 0, 'the ship can set out again');
  // away from home it does not count
  var p = L.findTile(E, function (x, y) { return E.isWater(x, y); });
  var v = E.addUnit(0, 'trireme', p[0], p[1]); v.voy = (1 << R.VOYAGE.sectors) - 1; E.voyageStep(v);
  eq(S.voyages.length, 1, 'only in a home port');
});

test('great people are remembered with memorials that give culture', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c, R = t.R;
  var cul0 = E.cultureYield(c);
  var g = E.addUnit(0, 'ggeneral', c.x, c.y); g.nick = 'Aldric the Bold';
  E.removeUnit(g);
  ok(c.mems && c.mems.length === 1 && c.mems[0].n === 'Aldric the Bold', 'a memorial to the general');
  ok(E.cultureYield(c) >= cul0 + R.MEMORIAL.cul, 'and culture from it');
  var s = E.addUnit(0, 'gscientist', c.x, c.y); E.removeUnit(s);
  ok(/Great Scientist/.test(c.mems[1].n), 'unnamed great people too');
  var w = E.addUnit(0, 'warrior', c.x, c.y); E.removeUnit(w);
  eq(c.mems.length, 2, 'but not ordinary units');
});

test('a fallen nation gets an obituary, and a declaration of war is written down', function () {
  var t = settled({ rivals: 3 }), E = t.E, S = t.S, me = t.me;
  var o = S.civs[1]; o.met[0] = me.met[1] = 1;
  E.declareWar(1, 0);
  var L0 = (S.letters || []).filter(function (l) { return l.war && l.from === 1; })[0];
  ok(L0 && L0.body.length > 10 && !/undefined/.test(L0.body), 'the declaration: ' + (L0 && L0.body));
  // the rival loses everything
  E.citiesOf(1).forEach(function (c) { E.captureCity ? E.captureCity(c, 0) : null; });
  S.units.filter(function (u) { return u.civ === 1; }).forEach(function (u) { E.removeUnit(u); });
  S.cities.filter(function (c) { return c.civ === 1; }).forEach(function (c) { c.civ = 0; });
  E.checkElim(1);
  ok(!o.alive, 'gone');
  var ob = (S.obits || [])[0]; ok(ob && ob.name === o.name && ob.t === S.turn, 'an obituary');
});

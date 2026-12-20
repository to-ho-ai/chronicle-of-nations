var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}
var LYR = { name: 'Lyrians', land: 'Lyria', leader: 'Queen Ama', color: '#3a8a9a', style: 'classical', earthAs: 'Greeks',
  ability: { name: 'Sea Lords', desc: 'borrowed', fx: { roadSpeed: 2 } }, uu: 'legion', ub: null, cities: ['Amara', 'Belos', 'Corin'], look: { hat: 'laurel', robe: '#225566', trim: '#ddcc88', skin: '#c09068' } };

test('a nation of your own: plays with a borrowed unique unit, never as a random rival, and comes back with a saved game', function () {
  var g = L.game({}), E = g.Engine, R = g.RULES;
  var k = E.registerNation(LYR);
  ok(k >= E.BASE_CIVS, 'added after the nations of the game');
  eq(E.registerNation({ name: 'Romans' }), -1, 'a name of the game cannot be taken');
  E.newGame({ civ: k, rivals: 4, size: 'small', mapType: 'continents', difficulty: 'prince' });
  var S = E.S, me = S.civs[0];
  eq(me.name, 'Lyrians'); eq(me.cust, 'Lyrians'); eq(S.custom.length, 1, 'the game keeps the template');
  ok(E.uniqName('Lyrians', 'legion') && !E.uniqName('Greeks', 'legion') && E.uniqName('Romans', 'legion'), 'the Legion belongs to the Romans and the Lyrians');
  ok(E.fx(0).roadSpeed === 2, 'the borrowed ability works');
  // never a random rival
  for (var i = 0; i < 5; i++) { E.newGame({ civ: 0, rivals: 6, size: 'small', mapType: 'continents', difficulty: 'prince' }); ok(!E.S.civs.some(function (c) { return c.name === 'Lyrians'; }), 'not picked as a rival'); }
  // a save carries the nation to a browser that has never seen it
  E.newGame({ civ: k, rivals: 3, size: 'small', mapType: 'continents', difficulty: 'prince' });
  var txt = E.save(); E.unregisterNation('Lyrians');
  ok(!R.CIVS.some(function (c) { return c.name === 'Lyrians'; }), 'gone from this browser');
  E.load(txt);
  var t = R.CIVS[E.S.civs[0].ci]; ok(t && t.name === 'Lyrians' && t.custom, 'restored from the save');
  // on the Earth map it starts in the homeland it borrowed
  E.newGame({ civ: E.registerNation(LYR), rivals: 3, size: 'small', mapType: 'earth', difficulty: 'prince' });
  ok(E.S.civs[0].name === 'Lyrians' && E.unitsOf(0).length > 0, 'an Earth start');
});

test('the space age: satellites, a telescope and the race to the Moon need the Apollo Program', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c, me = t.me;
  ['spaceflight', 'computers', 'globalization', 'plastics', 'superconductor', 'rocketry'].forEach(function (k) { me.techs[k] = 1; });
  ok(!E.canBuild(c, 'spysat'), 'not before the Apollo Program');
  S.wonders.apollo = c.id;
  ok(E.canBuild(c, 'spysat') && E.canBuild(c, 'moonland'), 'then they can be built');
  var before = E.visibility(0).vis.reduce(function (a, b) { return a + b; }, 0);
  c.b.spysat = 1; E.notify({ type: 'x' });
  S.fxGen = (S.fxGen || 0) + 1;
  var after = E.visibility(0).vis.reduce(function (a, b) { return a + b; }, 0);
  ok(after === S.w * S.h && after > before, 'Spy Satellites see the whole world');
  c.b.weathersat = 1; S.fxGen++;
  ok(E.fx(0).weatherProof, 'Weather Satellites');
  // the Moon: the first to land starts a golden age
  c.build = 'moonland'; c.shields = 5000; var cul0 = c.cul || 0;
  E.endTurn();
  ok(c.b.moonland, 'landed'); ok(S.moon && S.moon.civ === 0, 'first on the Moon');
  ok(me.golden > 0, 'a golden age'); ok((c.cul || 0) >= cul0 + 300, 'culture for the landing');
  ok(!E.canBuild(c, 'moonland'), 'one per nation');
});

test('national parks: only on unspoiled land of your own, and they give culture and content citizens', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c, me = t.me, R = t.R;
  me.techs.naturalhistory = 1;
  var p = L.findTile(E, function (x, y, tl) { return tl.own === c.id && !E.cityAt(x, y) && ['forest', 'hills', 'jungle', 'swamp', 'tundra', 'desert', 'mountains'].indexOf(tl.t) >= 0 && !tl.nw; });
  if (!p) { p = L.findTile(E, function (x, y, tl) { return tl.own === c.id && !E.cityAt(x, y) && !E.isWater(x, y); }); E.S.tiles[E.idx(p[0], p[1])].t = 'forest'; }
  var tl = S.tiles[E.idx(p[0], p[1])]; tl.road = 0; tl.mine = 0; tl.farm = 0;
  eq(E.canImproveAt(0, p[0], p[1], 'park'), null, 'unspoiled forest can become a park');
  tl.road = 1; ok(E.canImproveAt(0, p[0], p[1], 'park'), 'not with a road on it'); tl.road = 0;
  var cul0 = E.cultureYield(c);
  tl.park = 1; S.turn++;
  ok(E.cultureYield(c) >= cul0 + R.PARKS.cul, 'culture from the park');
  eq(E.parkContent(c), 1, 'a content citizen');
  ok(E.canImproveAt(0, p[0], p[1], 'mine') && E.canImproveAt(0, p[0], p[1], 'road'), 'nothing may be built in a park');
  var u = E.addUnit(0, 'settlers', p[0], p[1]); ok(E.canFound(u), 'and no city');
});

test('what a rival thinks of you, in their own words, with what would change their mind', function () {
  var t = settled({ rivals: 3 }), E = t.E, S = t.S, o = S.civs[1];
  o.met[0] = t.me.met[1] = 1;
  var v = E.rivalView(1, 0);
  ok(v && v.says.length >= 1 && v.would.length >= 1, JSON.stringify(v));
  E.declareWar(1, 0);
  v = E.rivalView(1, 0);
  ok(v.would.some(function (s) { return /peace/i.test(s); }), 'at war: make peace');
  ok(v.says.every(function (s) { return !/undefined|NaN/.test(s); }), 'no gaps');
});

test('ambassadors write about what you did, and cities earn nicknames', function () {
  var t = settled({ rivals: 3 }), E = t.E, S = t.S, R = t.R, me = t.me, c = t.c;
  S.civs.forEach(function (o) { if (E.isNation(o) && o.id) { o.met[0] = me.met[o.id] = 1; } });
  E.notify({ type: 'wonder', civ: 0, w: 'pyramids', city: c.id, text: 'built' });
  ok(me.deedsL && me.deedsL.length === 1, 'the deed is noted');
  R.LETTERS.chance = 1; me.letterAt = -99;
  E.letterTick();
  var ls = E.lettersFor(0); eq(ls.length, 1, 'a letter arrives');
  ok(/Pyramids/.test(ls[0].body), ls[0].body);
  // every agenda's words read well when spoken to you
  Object.keys(R.AGENDAS).forEach(function (k) { S.civs[1].agh = k; S.civs[1].att = {}; ['wonder', 'war', 'peace', 'golden', 'captured', 'nickname', 'moon'].forEach(function (kind) {
    var b = E.letterBody(S.civs[1], me, { k: kind, me: 1, o: 2, w: 'pyramids', city: c.id, nk: 'scholars' }); if (b) ok(!/undefined|NaN/.test(b), b); }); });
  // a metropolis earns its title
  c.size = 20; E.nickTick(true);
  eq(E.nickOf(c), 'the Great Metropolis');
  ok(S.chron.some(function (e) { return e.type === 'nickname'; }), 'written into the chronicle');
});

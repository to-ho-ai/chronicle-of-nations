var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function addWork(S, c, k, era, civ) { S.works = S.works || []; S.wkN = (S.wkN || 0) + 1; var w = { id: S.wkN, k: k, title: 'Work ' + S.wkN, civ: civ, t: S.turn, c: c.id, era: era }; S.works.push(w); return w; }

test('a census is taken as the nation enters each new era', function () {
  var s = settled(), E = s.E, S = s.S, cv = s.me;
  E.censusTick(); eq(cv.census.length, 1, 'the first census, at the start');
  var c0 = cv.census[0]; ok(c0.people === s.c.size * 50000, 'people as on Demographics'); eq(c0.cities, 1);
  ok(c0.work.farmers + c0.work.makers + c0.work.traders + c0.work.fishers + c0.work.specialists >= 0);
  E.censusTick(); eq(cv.census.length, 1, 'nothing new in the same era');
  ['bronze', 'iron', 'currency', 'math', 'literacy', 'writing', 'alphabet', 'codeoflaws', 'ceremonial', 'masonry', 'warriorcode', 'horse', 'pottery', 'philosophy', 'mysticism', 'monarchy'].forEach(function (t) { cv.techs[t] = 1; });
  if (E.eraOf(cv) > 0) { E.censusTick(); eq(cv.census.length, 2, 'a new era, a new census'); ok(S.log.some(function (e) { return e.type === 'census'; })); }
});

test('museum themes: three works of one era or one nation make a themed collection', function () {
  var s = settled(), E = s.E, S = s.S, c = s.c, R = s.R;
  var cul0 = E.cultureYield(c), tour0 = E.cityTourism(c);
  addWork(S, c, 'writing', 1, 0); addWork(S, c, 'art', 1, 2);
  eq(E.themesIn(c).length, 0, 'two are not enough');
  addWork(S, c, 'music', 1, 3);
  eq(E.themesIn(c).length, 1, 'three of the Classical era');
  ok(/Classical/.test(E.themeName(E.themesIn(c)[0])));
  var cul1 = E.cultureYield(c), tour1 = E.cityTourism(c);
  ok(tour1 - tour0 >= R.THEME.tour, 'theme tourism: ' + tour0 + ' -> ' + tour1);
  ok(cul1 - cul0 >= R.THEME.cul, 'theme culture');
});

test('the World Games: a host pays, medals go to the best, and the history is kept', function () {
  var s = settled({ rivals: 3, human: false }), E = s.E, S = s.S, R = s.R;
  S.civs.forEach(function (o) { if (E.isNation(o)) { o.gold = 1000; var u = E.unitsOf(o.id).filter(function (v) { return v.type === 'settlers'; })[0]; if (u) E.foundCity(u); } });
  S.civs.forEach(function (o) { if (E.isNation(o) && E.citiesOf(o.id).length < 2) { var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && S.cities.every(function (c) { return E.dist(c.x, c.y, x, y) >= 4; }); }); if (p) { E.addUnit(o.id, 'settlers', p[0], p[1]); E.foundCity(E.unitsAt(p[0], p[1])[0]); } } });
  S.civs[0].human = false;
  S.turn = R.GAMES.from;
  E.gamesTick(true);
  ok(S.games && S.games.length === 1, 'the first games were held');
  var g = S.games[0]; eq(g.medals.length, 3, 'three medals');
  ok(E.civ(g.host).gold < 1000, 'the host paid');
  ok(E.cityById(g.city).gamesTour > S.turn, 'visitors come to the host city');
  eq(S.gamesNext, S.turn + R.GAMES.every);
  ok(E.medalTable()[0].m[0] >= 1);
});

test('a human host is asked first, and a host who does not answer is passed over', function () {
  var s = settled({ rivals: 2 }), E = s.E, S = s.S, R = s.R;
  S.civs.forEach(function (o) { if (E.isNation(o)) o.gold = 10; });
  S.civs[0].gold = 5000; S.civs[0].culture = 99999;
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, s.c.x, s.c.y) >= 5; });
  L.findTile(E, function (x, y) { if (!L.emptyLand(E, x, y) || E.dist(x, y, s.c.x, s.c.y) < 5) return false; var u = E.addUnit(0, 'settlers', x, y); if (E.canFound(u)) { E.removeUnit(u); return false; } E.foundCity(u); return true; });
  S.turn = R.GAMES.from; E.gamesTick();
  ok(S.gamesAsk && S.gamesAsk.civ === 0, 'the player is invited');
  ok((S.pending || []).some(function (q) { return q.kind === 'gameshost'; }));
  var r = E.gamesAnswer(0, true); ok(r && r.ok && r.host === 0, 'the player hosts');
  S.civs.forEach(function (o) {
    if (!E.isNation(o) || o.id === 0) return; o.gold = 2000;
    var u0 = E.unitsOf(o.id).filter(function (v) { return v.type === 'settlers'; })[0]; if (u0) E.foundCity(u0);
    while (E.citiesOf(o.id).length < 2 && L.findTile(E, function (x, y) { if (!L.emptyLand(E, x, y) || S.cities.some(function (c) { return E.dist(c.x, c.y, x, y) < 4; })) return false; var u = E.addUnit(o.id, 'settlers', x, y); if (E.canFound(u)) { E.removeUnit(u); return false; } E.foundCity(u); return true; })) {}
  });
  S.gamesAsk = { civ: 0, t: S.turn - 3 }; var n0 = S.games.length;
  E.gamesTick(true);
  ok(!S.gamesAsk, 'an invitation left unanswered for two turns lapses');
  ok(S.games.length === n0 + 1 && S.games[S.games.length - 1].host !== 0, 'another nation hosts instead');
});

var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('every scenario starts with its nations, era, goals and time limit, and plays', function () {
  var R = L.game({}).RULES;
  R.SCENARIOS.forEach(function (sc) {
    var g = L.game({}), E = g.Engine, civ = R.CIVS.map(function (c) { return c.name; }).indexOf(sc.you[0]);
    E.newGame({ civ: civ, rivals: sc.civs.length - 1, size: sc.size, difficulty: 'prince', mapType: 'earth', civs: sc.civs, scenario: sc, adv: { era: sc.era } });
    var S = E.S, names = S.civs.filter(function (c) { return E.isNation(c); }).map(function (c) { return c.name; });
    eq(names.slice().sort().join(), sc.civs.slice().sort().join(), sc.id + ': the scenario\u2019s nations');
    eq(names[0], sc.you[0], sc.id + ': you lead the chosen nation');
    var st = E.scenarioStatus(0);
    eq(st.goals.length, sc.goals.length); ok(st.left > 0 && st.left <= sc.turns, sc.id + ': a time limit');
    if (sc.cities) ok(E.citiesOf(0).length >= sc.cities - 1, sc.id + ': cities from the start');
    for (var i = 0; i < 3; i++) E.endTurn();
    ok(!S.over, sc.id + ': still going after a few turns');
  });
});

test('a scenario is won when its goals are met, and lost when time runs out', function () {
  var g = L.game({}), E = g.Engine, R = g.RULES, sc = R.SCENARIOS.filter(function (s) { return s.id === 'silkroad'; })[0];
  E.newGame({ civ: R.CIVS.map(function (c) { return c.name; }).indexOf('Chinese'), rivals: sc.civs.length - 1, size: 'small', difficulty: 'prince', mapType: 'earth', civs: sc.civs, scenario: sc, adv: { era: sc.era } });
  var S = E.S;
  S.scen.goals = [{ k: 'gold', n: 500, text: 'Hold 500 gold' }];
  S.civs[0].gold = 10; E.scenarioTick(); ok(!S.over, 'not yet');
  S.civs[0].gold = 600; E.scenarioTick(); ok(S.over && S.over.win && S.over.how === 'scenario', 'won');
  S.over = null; S.civs[0].gold = 10; S.turn = S.scen.until; E.scenarioTick();
  ok(S.over && !S.over.win, 'lost on time');
});

test('the daily challenge is the same for everyone on a day, and different the next', function () {
  var E0 = L.game({}).Engine, a = E0.dailySetup('2026-12-20'), b = E0.dailySetup('2026-12-20'), c = E0.dailySetup('2026-12-21');
  eq(JSON.stringify(a), JSON.stringify(b)); ok(JSON.stringify(a) !== JSON.stringify(c), 'a new day, a new world');
  function mk() { var g = L.game({}), E = g.Engine; E.withSeededRandom(a.seed, function () { E.newGame({ civ: a.civ, rivals: a.rivals, size: a.size, difficulty: 'prince', mapType: a.mapType, seed: a.seed, adv: { turns: 250 }, daily: '2026-12-20' }); }); return E; }
  var e1 = mk(), e2 = mk();
  eq(e1.S.tiles.map(function (t) { return t.t[0] + (t.sp || ''); }).join(''), e2.S.tiles.map(function (t) { return t.t[0] + (t.sp || ''); }).join(''), 'the same map and resources');
  eq(JSON.stringify(e1.S.civs.map(function (c) { return [c.name, c.start]; })), JSON.stringify(e2.S.civs.map(function (c) { return [c.name, c.start]; })), 'the same nations and starts');
  e1.S.turn = e1.S.daily.until; e1.endTurn ? 0 : 0;
  e1.S.daily.until = e1.S.turn + 1; e1.endTurn();
  ok(e1.S.over && e1.S.over.how === 'daily', 'it ends after its turns');
});

test('a map from the editor plays: its terrain, rivers, resources and start positions', function () {
  var g = L.game({}), E = g.Engine;
  var w = 30, h = 20, t = '', r = '', starts = [];
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var land = x > 3 && x < 26 && y > 3 && y < 16; t += land ? (x % 7 === 0 ? 'h' : 'g') : 'o'; r += land && y === 10 ? '1' : '0'; }
  starts = [[6, 6], [22, 6], [6, 14], [22, 14]];
  var m = { v: 1, name: 'Square', w: w, h: h, t: t, r: r, sp: { 205: 'wheat', 260: 'iron' }, starts: starts };
  E.newGame({ civ: 0, rivals: 3, size: 'small', map: m });
  var S = E.S;
  eq(S.mapType, 'custom'); eq(S.w + 'x' + S.h, '30x20'); eq(S.mapName, 'Square');
  ok(S.tiles[E.idx(10, 10)].river, 'a river where it was painted');
  eq(S.tiles[205].sp, 'wheat'); eq(S.tiles[260].sp, 'iron');
  S.civs.filter(function (c) { return E.isNation(c); }).forEach(function (c) { ok(starts.some(function (p) { return p[0] === c.start[0] && p[1] === c.start[1]; }), c.name + ' starts on a placed start'); });
  for (var i = 0; i < 4; i++) E.endTurn();
  var back = E.mapFromState('Square');
  eq(back.t, t, 'the map round-trips');
});

test('an editor map can place cities, city-states, camps and natural wonders, set the nations and carry a scenario', function () {
  var g = L.game({}), E = g.Engine, R = g.RULES;
  var w = 30, h = 20, t = '';
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) t += x > 2 && x < 27 && y > 2 && y < 17 ? 'g' : 'o';
  var nwKey = Object.keys(R.NATURAL).filter(function (k) { return R.NATURAL[k].kind !== 'water'; })[0];
  var m = { v: 1, name: 'Isle', w: w, h: h, t: t, r: new Array(w * h + 1).join('0'), sp: { 0: 'none' },
    starts: [[6, 6], [22, 6], [6, 14]], startCivs: ['Romans', 'Greeks', null],
    cities: [{ x: 6, y: 6, slot: 0, size: 5, name: 'Roma' }, { x: 9, y: 8, slot: 0, size: 3 }, { x: 22, y: 6, slot: 1, size: 4 }],
    cs: [[14, 12]], camps: [12 * w + 20], nw: {} };
  m.nw[15 * w + 12] = nwKey;
  var civStarts = { Romans: [6, 6], Greeks: [22, 6] };
  E.newGame({ civ: R.CIVS.map(function (c) { return c.name; }).indexOf('Romans'), rivals: 2, size: 'small', map: Object.assign({}, m, { civStarts: civStarts }), civs: ['Romans', 'Greeks'],
    scenario: { id: 'custom', name: 'Isle', turns: 80, goals: [{ k: 'cities', n: 5, text: 'Rule 5 cities' }], you: ['Romans', 'Greeks'] } });
  var S = E.S, rom = S.civs[0], gre = S.civs.filter(function (c) { return c.name === 'Greeks'; })[0];
  eq(rom.name, 'Romans'); ok(gre, 'the Greeks are in the game');
  eq(rom.start.join(), '6,6', 'the Romans take their start'); eq(gre.start.join(), '22,6', 'and the Greeks theirs');
  var roma = E.cityAt(6, 6); ok(roma && roma.civ === rom.id && roma.name === 'Roma' && roma.size === 5 && roma.b.palace, 'Roma, the capital, size 5');
  ok(E.cityAt(9, 8) && E.cityAt(9, 8).civ === rom.id, 'a second Roman city');
  ok(E.cityAt(22, 6) && E.cityAt(22, 6).civ === gre.id, 'a Greek city');
  ok(E.cityAt(14, 12) && E.civ(E.cityAt(14, 12).civ).cs, 'a city-state');
  ok(E.tile(20, 12).camp, 'a barbarian camp');
  eq(E.tile(12, 15).nw, nwKey, 'a natural wonder');
  ok(E.scenarioStatus(0) && E.scenarioStatus(0).goals[0].have === 2, 'the scenario counts the cities');
  for (var i = 0; i < 3; i++) E.endTurn();
});

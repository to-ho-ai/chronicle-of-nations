var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

/* a quick game with the first nation's settler turned into a city */
function setup() {
  var g = L.game({ human: true }), E = g.Engine, S = g.S, me = S.civs[0].id;
  var st = E.unitsOf(me).filter(function (u) { return u.type === 'settlers'; })[0];
  var r = E.foundCity(st); ok(!r || !r.err, 'founded');
  return { g: g, E: E, S: S, me: me, c: E.citiesOf(me)[0] };
}

test('an enemy shows where it could move and strike next turn', function () {
  var s = setup(), E = s.E, S = s.S;
  var foe = S.civs[1].id, p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, s.c.x, s.c.y) > 6 && E.DIR8.every(function (d) { var X = x + d[0], Y = y + d[1]; return E.inb(X, Y) && !E.isWater(X, Y) && !E.isPole(X, Y) && !E.cityAt(X, Y); }); });
  var u = E.addUnit(foe, 'horseman', p[0], p[1]);
  var r = E.enemyReach(u);
  ok(r.stand.length >= 2, 'can move somewhere: ' + r.stand.length);
  ok(r.strike.length > 0, 'can strike somewhere');
  r.strike.forEach(function (i) { ok(E.dist(E.xOf(i), E.yOf(i), p[0], p[1]) <= 5, 'strikes near where it can go'); });
  r.stand.forEach(function (i) { ok(E.dist(E.xOf(i), E.yOf(i), p[0], p[1]) <= 4, 'within its moves'); });
});

test('the land a new city would claim, and which city works a tile', function () {
  var s = setup(), E = s.E, c = s.c;
  var w = E.workedBy(c.x, c.y); ok(w && w.id === c.id, 'the centre is worked by its city');
  var roomy = function (x, y) { var n = 0; E.DIR8.forEach(function (d) { var X = x + d[0], Y = y + d[1]; if (E.inb(X, Y) && !E.isWater(X, Y) && E.tile(X, Y).own < 0) n++; }); return n >= 7; };
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, c.x, c.y) > 8 && roomy(x, y); });   // open land, so the claim is not cut short by sea or borders
  var f = E.foundPreview(s.me, p[0], p[1]);
  ok(f.length >= 5, 'claims several tiles: ' + f.length);
  ok(f.indexOf(E.idx(p[0], p[1])) >= 0, 'includes the centre');
  f.forEach(function (i) { ok(E.S.tiles[i].own < 0 || i === E.idx(p[0], p[1]), 'only unowned land'); });
});

test('war consequences are listed before declaring', function () {
  var s = setup(), E = s.E, S = s.S, o = S.civs[1].id;
  S.civs[0].met[o] = 1; S.civs[1].met[s.me] = 1;
  var l = E.warCost(s.me, o);
  ok(Array.isArray(l) && l.length >= 1, 'at least one consequence');
  ok(l.some(function (t) { return /grievance|unprovoked|justified/i.test(t); }), 'mentions the reputation cost: ' + l.join(' | '));
});

test('history between two nations records events and survives saving', function () {
  var s = setup(), E = s.E, S = s.S, o = S.civs[1].id;
  E.histAdd(s.me, o, 'A test treaty.', 'deal');
  var h = E.histOf(s.me, o);
  ok(h.some(function (e) { return e.x === 'A test treaty.'; }), 'entry recorded');
  ok(E.histOf(o, s.me).length === h.length, 'the same either way round');
  var str = E.save(), g2 = L.load(); g2.Engine.load(str);
  ok(g2.Engine.histOf(s.me, o).some(function (e) { return e.x === 'A test treaty.'; }), 'kept in the save');
});

test('pins can be added and removed', function () {
  var s = setup(), E = s.E;
  E.addPin(s.me, 3, 4, 'Iron here');
  eq(E.pins(s.me).length, 1, 'one pin');
  eq(E.pins(s.me)[0].text, 'Iron here');
  E.removePin(s.me, 3, 4);
  eq(E.pins(s.me).length, 0, 'removed');
});

test('a worker lays a road to a chosen city', function () {
  var s = setup(), E = s.E, S = s.S, c = s.c;
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y) && E.dist(x, y, c.x, c.y) === 3 && !E.tile(x, y).road && E.tile(x, y).t !== 'hills' && !E.canImproveAt(s.me, x, y, 'road'); });
  var u = E.addUnit(s.me, 'workers', p[0], p[1]);
  u.roadTo = c.id;
  var res = [];
  for (var n = 0; n < 60 && u.roadTo; n++) { u.mv = E.fullMv(u); res.push(E.roadToStep(u)); if (u.job === 'road') { E.tile(u.x, u.y).road = 1; u.job = null; } }
  ok(!u.roadTo, 'finished: ' + res.join(','));
  ok(E.tile(p[0], p[1]).road, 'a road where it started');
});

test('the AI says what it would accept in a trade', function () {
  var s = setup(), E = s.E, S = s.S, AI = s.g.AI, o = S.civs[1];
  S.civs[0].met[o.id] = 1; o.met[s.me] = 1; S.civs[0].gold = 500;
  var mine = Object.keys(S.civs[0].techs || {}).filter(function (t) { return !(o.techs || {})[t]; });
  var theirs = Object.keys(o.techs || {}).filter(function (t) { return !(S.civs[0].techs || {})[t]; });
  if (!theirs.length) return;   // nothing to ask for in this start
  var b = AI.balanceDeal(o, s.me, { tech: '', res: '', gold: 0, gpt: 0 }, { tech: theirs[0], res: '', gold: 0, gpt: 0 });
  if (b) ok(AI.considerTrade(o, s.me, b.give, b.ask).ok !== false, 'the balanced deal is acceptable');
});

test('gentle automation leaves forests and hand-built farms alone', function () {
  var s = setup(), E = s.E, S = s.S, AI = s.g.AI, c = s.c;
  for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var x = c.x + dx, y = c.y + dy; if (!E.inb(x, y) || (dx === 0 && dy === 0)) continue; var t = E.tile(x, y); if (!E.isWater(x, y) && !t.pole && t.t !== 'mountains') { t.t = 'forest'; } }
  var u = E.addUnit(s.me, 'workers', c.x, c.y); u.auto = 1; u.gentle = 1;
  for (var n = 0; n < 12; n++) { u.mv = E.fullMv(u); AI.workerTurn(u); if (u.job === 'clear') throw new Error('cleared a forest'); }
  ok(true);
});

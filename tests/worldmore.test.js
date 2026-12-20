var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function idxOf(R, n) { return R.CIVS.map(function (c) { return c.name; }).indexOf(n); }

test('an alternative leader brings a trait, another agenda and personality', function () {
  var g = L.game({}), E = g.Engine, R = g.RULES;
  E.newGame({ civ: idxOf(R, 'Romans'), alt: true, rivals: 3, size: 'small', mapType: 'continents', difficulty: 'prince' });
  var me = E.S.civs[0];
  eq(me.leader, 'Julius Caesar'); ok(me.alt, 'the alternative leader');
  ok(Math.abs((E.fx(0).attackMul || 0) - 0.1) < 1e-9, 'his trait');
  eq(me.agh, 'army'); eq(E.agendaName(me, 'h'), 'Crossing the Rubicon');
  E.newGame({ civ: idxOf(R, 'Romans'), rivals: 3, size: 'small', mapType: 'continents', difficulty: 'prince' });
  eq(E.S.civs[0].leader, 'Augustus', 'the usual leader by default');
  Object.keys(R.ALT_LEADERS).forEach(function (n) { var A = R.ALT_LEADERS[n]; ok(R.CIVS.some(function (c) { return c.name === n && c.leader !== A.leader; }) && R.AGENDAS[A.agenda[0]] && A.pers.length === 8 && A.look.length >= 3, n); });
});

test('city paths: chosen at size 10, once, with their effects; the computer chooses for its cities', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c, R = t.R;
  ok(E.canChoosePath(c, 'scholar'), 'too small');
  c.size = 10;
  ok(!E.canChoosePath(c, 'scholar'), 'big enough');
  var s0 = E.cityYield(c).sci;
  ok(E.choosePath(c, 'scholar').ok, 'chosen'); S.turn++;
  ok(E.cityYield(c).sci >= s0, 'science'); eq(E.pathOf(c), 'scholar');
  ok(E.canChoosePath(c, 'holy'), 'only once');
  var o = E.citiesOf(1)[0] || null;
  if (o) { o.size = 11; E.pathTick(); ok(E.pathOf(o), 'the computer chooses'); }
  S.opts.paths = false; ok(E.canChoosePath(E.citiesOf(0)[0], 'holy'), 'off when the option is off');
});

test('trade goods: foreign goods you do not have come into fashion and count as luxuries', function () {
  var t = settled(), E = t.E, S = t.S, c = t.c;
  var o = E.citiesOf(1)[0]; if (!o) return;
  ok(E.goodOf(c).name && E.goodOf(o).name, 'every city has a good');
  var l0 = E.nLux(0);
  c.routes = [o.id]; o.routes = [c.id]; S.turn++;
  var fa = E.fashionsOf(0);
  if (E.goodOf(o).name !== E.goodOf(c).name) { ok(fa.length === 1 && fa[0].from === 1, 'in fashion: ' + JSON.stringify(fa)); eq(E.nLux(0), l0 + 1, 'one more luxury'); }
});

test('rivers crossed at fords and bridges, when the option is on', function () {
  var t = settled(), E = t.E, S = t.S;
  var p = L.findTile(E, function (x, y, tl) { if (!tl.river || E.isWater(x, y) || tl.road || E.cityAt(x, y)) return false; return E.DIR8.some(function (d) { var X = x + d[0], Y = y + d[1]; return E.inb(X, Y) && !E.isWater(X, Y) && !E.tile(X, Y).river; }); });
  if (!p) return;
  var d = E.DIR8.filter(function (d) { var X = p[0] + d[0], Y = p[1] + d[1]; return E.inb(X, Y) && !E.isWater(X, Y) && !E.tile(X, Y).river; })[0], from = [p[0] + d[0], p[1] + d[1]];
  var u = E.addUnit(0, 'warrior', from[0], from[1]);
  var c0 = E.moveCost(from[0], from[1], p[0], p[1], u);
  S.opts.fords = true; E.tile(p[0], p[1]).ford = 0;
  eq(E.moveCost(from[0], from[1], p[0], p[1], u), 99, 'a river with no ford');
  E.tile(p[0], p[1]).ford = 1; eq(E.moveCost(from[0], from[1], p[0], p[1], u), c0, 'a ford');
  S.opts.fords = false; E.tile(p[0], p[1]).ford = 0; eq(E.moveCost(from[0], from[1], p[0], p[1], u), c0, 'option off');
});

test('a peace conference ends several wars at once, and cities taken go back to the side that lost fewer', function () {
  var g = L.game({ rivals: 4 }), E = g.Engine, S = g.S, R = g.RULES;
  var ns = S.civs.filter(function (c) { return E.isNation(c); }).slice(0, 4);
  ns.forEach(function (a) { ns.forEach(function (b) { if (a !== b) a.met[b.id] = 1; }); });
  E.declareWar(ns[0].id, ns[1].id); E.declareWar(ns[2].id, ns[3].id);
  var c1 = E.citiesOf(ns[1].id)[0];
  if (c1) { c1.civ = ns[0].id; c1.takenFrom = ns[1].id; c1.takenT = S.turn; }
  var terms = E.conferenceTerms(E.warsNow());
  if (c1) ok(!terms.some(function (q) { return q.city === c1.id; }), 'the winner keeps what it took');
  S.turn += 30; S.confAt = -999;
  E.conferenceTick(true);
  ok(!E.atWar(ns[0].id, ns[1].id) && !E.atWar(ns[2].id, ns[3].id), 'every war ended');
  ok(S.chron.some(function (e) { return e.type === 'conference'; }), 'written into the chronicle');
});

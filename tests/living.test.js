var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function settled(opts) {
  var g = L.game(Object.assign({ human: true, rivals: 3 }, opts || {})), E = g.Engine, S = g.S;
  E.foundCity(E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0]);
  return { g: g, E: E, S: S, R: g.RULES, c: E.citiesOf(0)[0], me: S.civs[0] };
}
function nearTile(t, test0) {
  var E = t.E, c = t.c;
  for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
    var x = c.x + dx, y = c.y + dy; if ((dx || dy) && E.inb(x, y) && test0(E.tile(x, y))) return E.idx(x, y);
  }
  return -1;
}

test('worked iron runs out, with a warning first, and turns up somewhere else later', function () {
  var t = settled(), E = t.E, S = t.S, R = t.R;
  var i = nearTile(t, function (tl) { return !R.TERRAIN[tl.t].water; }); ok(i >= 0, 'a land tile near the city');
  S.tiles[i].sp = 'iron'; t.c.worked = [i];
  var life = E.depleteLife('iron'); ok(life >= 30, 'iron lasts a while: ' + life);
  S.tiles[i].use = Math.round(life * R.DEPLETE.warn) - 1; E.depleteTick();
  ok(S.log.some(function (e) { return /running low/.test(e.text || ''); }), 'a warning comes first');
  S.tiles[i].use = life - 1; t.c.worked = [i]; E.depleteTick();
  eq(S.tiles[i].sp, null, 'the iron is gone');
  ok(S.log.some(function (e) { return e.type === 'depleted'; }), 'and the owner is told');
  eq(S.redep.length, 1, 'prospectors are looking');
  var before = S.tiles.filter(function (tl) { return tl.sp === 'iron'; }).length;
  S.turn = S.redep[0].at; t.c.worked = []; E.depleteTick();
  eq(S.tiles.filter(function (tl) { return tl.sp === 'iron'; }).length, before + 1, 'a new deposit is found');
});

test('a spring flood waters the river fields (+1 food), and a flood barrier keeps the farms', function () {
  var t = settled(), E = t.E, S = t.S, R = t.R;
  R.FLOODS.chance = 1; R.FLOODS.damage = 1;
  var riv = [];
  for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
    var x = t.c.x + dx, y = t.c.y + dy; if (!(dx || dy) || !E.inb(x, y)) continue;
    var tl = E.tile(x, y); if (R.TERRAIN[tl.t].water || tl.t === 'mountains' || tl.t === 'hills') continue;
    tl.t = 'grass'; tl.river = 1; tl.farm = 1; riv.push([x, y]); if (riv.length >= 3) break;
  }
  ok(riv.length >= 2, 'river tiles near the city');
  var f0 = E.tileYield(riv[0][0], riv[0][1], t.c).f;
  for (var turn = 40; turn < 48; turn += 2) { S.turn = turn; if (E.seasonAt(t.c.x, t.c.y) === 0) break; }
  eq(E.seasonAt(t.c.x, t.c.y), 0, 'it is spring');
  E.floodTick();
  ok(E.flooded(E.tile(riv[0][0], riv[0][1])), 'the fields are flooded');
  var y0 = E.tileYield(riv[0][0], riv[0][1], t.c).f;
  ok(y0 >= f0, 'food holds or rises even where the farm was lost (' + f0 + ' -> ' + y0 + ')');
  ok(riv.every(function (p) { return !E.tile(p[0], p[1]).farm; }), 'with damage at 100% every farm is washed away');
  // with a flood barrier the farms stay
  riv.forEach(function (p) { var tl = E.tile(p[0], p[1]); tl.farm = 1; tl.flood = 0; });
  t.c.b.floodbarrier = 1; E.floodTick();
  ok(riv.every(function (p) { return E.tile(p[0], p[1]).farm; }), 'the barrier saves the farms');
  ok(E.tileYield(riv[0][0], riv[0][1], t.c).f > f0 - 1, 'and the flood still feeds the fields');
});

test('each nation has a historic moment that starts a golden age once', function () {
  var t = settled(), E = t.E, S = t.S, R = t.R;
  R.CIVS.forEach(function (c) { ok(R.HISTORIC[c.name], 'a historic moment for the ' + c.name); });
  var h = R.HISTORIC[t.me.name]; R.HISTORIC[t.me.name] = { name: 'Test Age', cond: 'gold', n: 1, text: 'Hooray.' };
  t.me.gold = 50; E.historicTick();
  ok(t.me.hist0 === S.turn, 'the moment is reached');
  ok(t.me.golden > 0, 'a golden age begins');
  ok(S.log.some(function (e) { return e.type === 'historic'; }), 'and history records it');
  var g0 = t.me.golden; E.historicTick(); eq(t.me.golden, g0, 'only once');
  var ho = E.historicOf(0); eq(ho.name, 'Test Age'); ok(ho.done != null);
  R.HISTORIC[t.me.name] = h;
});

test('rivals have reasons for war and peace, and a hidden agenda stays hidden', function () {
  var t = settled({ rivals: 4 }), E = t.E, S = t.S;
  var ais = S.civs.filter(function (o) { return E.isNation(o) && !o.human; });
  var a = ais[0], b = ais[1];
  a.met[b.id] = b.met[a.id] = 1; t.me.met[a.id] = a.met[0] = 1; t.me.met[b.id] = b.met[0] = 1;
  a.wp = null;
  E.whyHint('they wanted the coast'); E.declareWar(a.id, b.id);
  var w = S.why[S.why.length - 1];
  eq(w.act, 'war'); eq(w.a, a.id); ok(w.r.some(function (q) { return q.x === 'they wanted the coast'; }), 'the given reason is kept');
  var seen = E.whyFor(0, 5); ok(seen.length && seen[0].act === 'war', 'you see it when you know both');
  E.makePeace(a.id, b.id);
  eq(S.why[S.why.length - 1].act, 'peace');
  // a reason from a hidden agenda is masked until it is known
  S.why.push({ t: S.turn, a: a.id, b: 0, act: 'war', r: [{ x: 'secret plan', h: 1 }] });
  t.me.metT = t.me.metT || {}; t.me.metT[a.id] = S.turn; t.me.emb = {};
  eq(E.whyFor(0, 1)[0].r[0], 'a reason they keep to themselves');
  t.me.emb[a.id] = 1;
  eq(E.whyFor(0, 1)[0].r[0], 'secret plan');
});

test('the Global Ceasefire holds back the AI and condemns those who break it', function () {
  var t = settled({ rivals: 4 }), E = t.E, S = t.S;
  var ais = S.civs.filter(function (o) { return E.isNation(o) && !o.human; }), a = ais[0], b = ais[1];
  S.wc = { next: S.turn + 30, active: [{ id: 'ceasefire' }], hist: [], n: 1 };
  ok(E.ceasefireOn()); ok(E.ceasefireBlocks(a.id, b.id), 'an unprovoked war is blocked');
  ais.forEach(function (o) { ais.forEach(function (o2) { o.met[o2.id] = 1; }); });
  var att0 = E.att(ais[2].id, a.id);
  E.declareWar(a.id, b.id);
  ok(S.log.some(function (e) { return /broke the Global Ceasefire/.test(e.text || ''); }), 'the world is told');
  ok(E.att(ais[2].id, a.id) < att0, 'and the others think less of them');
});

test('lobbying wins a delegation over, and the relief fund moves gold from rich to poor', function () {
  var t = settled({ rivals: 4 }), E = t.E, S = t.S;
  var ais = S.civs.filter(function (o) { return E.isNation(o) && !o.human; });
  ais.forEach(function (o) { t.me.met[o.id] = o.met[0] = 1; });
  S.wc = { next: S.turn + 30, active: [], hist: [], n: 1, sess: { turn: S.turn, res: [{ id: 'science', by: 0 }] } };
  var f = E.congressForecast(0); eq(f.length, ais.length, 'a forecast for every rival');
  var target = f.filter(function (q) { return q.v !== 'no'; })[0] || f[0], want = target.v === 'yes' ? 'no' : 'yes';
  var lc = E.lobbyCost(0, target.civ, want, 0);
  if (lc.err) { ok(/strongly|dislike|enemy/.test(lc.err), 'a reason when they will not be lobbied'); return; }
  ok(lc.cost > 0, 'lobbying costs gold');
  t.me.gold = lc.cost - 1; ok(E.lobby(0, target.civ, want, 0).err, 'not without the gold');
  t.me.gold = lc.cost + 5; var r = E.lobby(0, target.civ, want, 0); ok(r.ok, 'paid');
  eq(t.me.gold, 5, 'the gold is spent');
  var out = E.finishCongress([want]);
  eq(out[0].votes[target.civ], want, 'they voted as asked');
  // relief fund
  S.wc.active = [{ id: 'relief' }];
  var ns = S.civs.filter(function (o) { return E.isNation(o) && o.alive; });
  ns.forEach(function (o, i) { o.gold = 100 * i; });
  var total = ns.reduce(function (s0, o) { return s0 + o.gold; }, 0), poorest = ns[0];
  E.reliefTick();
  eq(ns.reduce(function (s0, o) { return s0 + o.gold; }, 0), total, 'no gold is made or lost');
  ok(poorest.gold > 0, 'the poorest gets some');
});

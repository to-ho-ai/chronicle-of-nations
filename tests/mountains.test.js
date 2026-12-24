var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('every landmass stays in one piece through mountain passes, on every kind of map', function () {
  ['continents', 'pangaea', 'fractal', 'archipelago', 'earth'].forEach(function (mt) {
    var g = L.game({ rivals: 5, size: 'standard', mapType: mt }), E = g.Engine, S = g.S, N = S.tiles.length;
    function open(i) { var t = S.tiles[i]; return t.t !== 'ocean' && !t.pole && (t.t !== 'mountains' || t.tunnel); }
    var comp = new Int32Array(N).fill(-1), size = [], mass = [], n = 0;
    for (var i = 0; i < N; i++) {
      if (!open(i) || comp[i] >= 0) continue; var st = [i], k = 0; comp[i] = n;
      while (st.length) { var c0 = st.pop(); k++; var x = E.xOf(c0), y = E.yOf(c0); for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { if (!E.inb(x + dx, y + dy)) continue; var j = E.idx(x + dx, y + dy); if (open(j) && comp[j] < 0) { comp[j] = n; st.push(j); } } }
      size.push(k); mass.push(S.tiles[i].c); n++;
    }
    var byMass = {}; for (var q = 0; q < n; q++) if (size[q] >= 3) byMass[mass[q]] = (byMass[mass[q]] || 0) + 1;
    for (var m in byMass) eq(byMass[m], 1, mt + ': landmass ' + m + ' is in one piece');
  });
});

test('mountains block land units, but workers may climb them and tunnels open them', function () {
  var g = L.game({ human: true, rivals: 2 }), E = g.Engine, S = g.S;
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y); });
  var q = null; for (var d = 0; d < 8 && !q; d++) { var X = p[0] + [1, 0, -1, 0, 1, 1, -1, -1][d], Y = p[1] + [0, 1, 0, -1, 1, -1, 1, -1][d]; if (E.inb(X, Y) && !E.isWater(X, Y) && !E.cityAt(X, Y) && !E.unitsAt(X, Y).length) q = [X, Y]; }
  var t = E.tile(q[0], q[1]); t.t = 'mountains'; delete t.hut; delete t.camp; t.road = 0;
  var w = E.addUnit(0, 'warrior', p[0], p[1]);
  var r = E.step(w, q[0], q[1]); ok(r.err && /Mountains cannot be crossed/.test(r.err), 'a warrior is stopped: ' + JSON.stringify(r));
  eq(E.findPath(w, q[0], q[1]), null, 'no path onto the mountain');
  var wk = E.addUnit(0, 'workers', p[0], p[1]); wk.mv = 3;
  ok(E.step(wk, q[0], q[1]).moved, 'a worker climbs up');
  ok(/tunnel/.test(E.canImproveAt(0, q[0], q[1], 'road')), 'no road over a mountain');
  S.civs[0].techs.explosives = 1;
  eq(E.canImproveAt(0, q[0], q[1], 'tunnel'), null, 'a tunnel can be dug');
  t.tunnel = 1; t.road = 1; w.mv = 3;
  ok(E.step(w, q[0], q[1]).moved, 'through the tunnel');
});

test('with the option off, mountains can be crossed as before', function () {
  var g = L.game({ human: true, rivals: 2, adv: { mountains: false } }), E = g.Engine, S = g.S;
  eq(S.opts.mountains, false);
  var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y); });
  var q = null; for (var d = 0; d < 8 && !q; d++) { var X = p[0] + [1, 0, -1, 0, 1, 1, -1, -1][d], Y = p[1] + [0, 1, 0, -1, 1, -1, 1, -1][d]; if (E.inb(X, Y) && !E.isWater(X, Y) && !E.cityAt(X, Y) && !E.unitsAt(X, Y).length) q = [X, Y]; }
  var t = E.tile(q[0], q[1]); t.t = 'mountains'; delete t.hut; delete t.camp;
  var w = E.addUnit(0, 'warrior', p[0], p[1]); w.mv = 3;
  ok(E.step(w, q[0], q[1]).moved);
});

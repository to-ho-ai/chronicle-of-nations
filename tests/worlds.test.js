var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function nations(g) { return g.S.civs.filter(function (c) { return g.Engine.isNation(c); }); }
function onLand(g) { var E = g.Engine; return nations(g).every(function (c) { var t = E.tile(c.start[0], c.start[1]); return t && t.t !== 'ocean' && t.t !== 'mountains'; }); }

test('the new world types generate, flat and as a globe, with every nation on land', function () {
  ['lakes', 'serpent', 'shattered', 'mirror'].forEach(function (mt) {
    [true, false].forEach(function (globe) {
      var g = L.load(); g.Engine.newGame({ civ: 0, rivals: 5, size: 'standard', mapType: mt, seed: 7, adv: { shape: globe ? 'globe' : 'flat' } }); g.S = g.Engine.S;
      eq(g.S.mapType, mt, 'kept the type');
      eq(nations(g).length, 6, mt + ': all nations placed');
      ok(onLand(g), mt + ': every start is on land');
      var land = g.S.tiles.filter(function (t) { return t.t !== 'ocean'; }).length / g.S.tiles.length;
      ok(land > 0.25 && land < 0.65, mt + ': a sensible share of land (' + land.toFixed(2) + ')');
    });
  });
});

test('a mirrored world matches east and west around each pair of starts', function () {
  var g = L.load(), E = g.Engine;
  E.newGame({ civ: 0, rivals: 3, size: 'standard', mapType: 'mirror', seed: 4, adv: { shape: 'flat', nw: 'none' } });
  var st = nations({ S: E.S, Engine: E }).map(function (c) { return c.start; });
  for (var p = 0; p + 1 < st.length; p += 2) {
    var a = st[p], b = st[p + 1];
    eq(a[1], b[1], 'twins share a row');
    eq(a[0], E.S.w - 1 - b[0], 'twins mirror each other');
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
      var ta = E.tile(a[0] + dx, a[1] + dy), tb = E.tile(b[0] - dx, b[1] + dy);
      if (ta && tb) { eq(ta.t, tb.t, 'same terrain'); eq(ta.sp || null, tb.sp || null, 'same resource'); }
    }
  }
});

test('nations start about the chosen distance apart', function () {
  [5, 10, 14].forEach(function (gap) {
    var g = L.load(), E = g.Engine;
    E.newGame({ civ: 0, rivals: 4, size: 'large', mapType: 'pangaea', seed: 3, adv: { gap: gap } });
    eq(E.S.startGap, gap, 'nearest pair is exactly the gap when there is room');
  });
});

test('colossal and titanic worlds fit every nation', function () {
  var g = L.load(), E = g.Engine;
  E.newGame({ civ: 0, rivals: 23, size: 'titanic', mapType: 'continents', seed: 2, adv: {} });
  ok(E.S.tiles.length > 24000, 'titanic is about 25,600 tiles');
  eq(nations({ S: E.S, Engine: E }).length, 24, 'all 24 nations');
  E.endTurn(); E.endTurn();
  E.newGame({ civ: 0, rivals: 19, size: 'colossal', mapType: 'earth', adv: {} });
  ok(E.S.civs.length > 10, 'Earth works at colossal size');
});

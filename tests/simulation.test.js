var L = require('./lib'), test = L.test, ok = L.ok;

/* whole games played by the computer: nothing may break, and the world must stay consistent */
['continents', 'pangaea', 'archipelago', 'earth'].forEach(function (mt) {
  test('80 turns on ' + mt + ' without errors or broken state', function () {
    var g = L.game({ mapType: mt, rivals: mt === 'earth' ? 5 : 3 }), E = g.Engine, S = g.S;
    for (var t = 0; t < 80 && !S.over; t++) {
      E.endTurn();
      if (t === 40) { E.load(E.save()); S = E.S; }
    }
    S.units.forEach(function (u) {
      var c = E.canon(u.x, u.y);
      ok(c[0] === u.x && c[1] === u.y, 'unit in canonical form');
      ok(!E.isPole(u.x, u.y) || E.isAir(u), 'no unit on the ice');
      if (E.isWater(u.x, u.y) && !E.isShip(u) && !E.isAir(u)) ok(u.on, 'a land unit at sea must be aboard');
    });
    S.cities.forEach(function (c) { ok(!E.isWater(c.x, c.y) && !E.isPole(c.x, c.y), 'cities on land'); });
    ok(S.cities.length >= 4, S.cities.length + ' cities');
  });
});

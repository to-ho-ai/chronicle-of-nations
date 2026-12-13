var L = require('./lib'), test = L.test, ok = L.ok;

test('villages give many different rewards and disappear once visited', function () {
  var g = L.game({ human: true }), E = g.Engine, S = g.S, me = S.civs[0].id, kinds = {};
  for (var n = 0; n < 160; n++) {
    var p = L.findTile(E, function (x, y) { return L.emptyLand(E, x, y); });
    S.tiles[E.idx(p[0], p[1])].hut = 1;
    var u = E.addUnit(me, 'warrior', p[0], p[1]);
    var text = E.enterVillage(u);
    ok(typeof text === 'string' && text.length, 'a reward is described');
    ok(!S.tiles[E.idx(p[0], p[1])].hut, 'village gone');
    kinds[text.split(' ').slice(0, 3).join(' ')] = 1;
    if (E.unitById(u.id)) E.removeUnit(u);
  }
  ok(Object.keys(kinds).length >= 6, Object.keys(kinds).length + ' kinds of reward');
});

var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('war weariness grows at war and the winner sets terms for peace', function () {
  var g = L.game({ human: true, rivals: 3 }), E = g.Engine, S = g.S;
  for (var t = 0; t < 40; t++) E.endTurn();
  var a = S.civs[1].id, b = S.civs[2].id;
  if (E.atWar(a, b)) E.makePeace(a, b);
  S.civs[a].peaceAt = {}; S.civs[b].peaceAt = {};
  E.declareWar(a, b);
  ok(S.civs[a].lastDecl === S.turn, 'the declaration is remembered');
  // make a clearly stronger: a pile of troops
  var ca = E.citiesOf(a)[0];
  for (var n = 0; n < 12; n++) E.addUnit(a, 'swordsman', ca.x, ca.y);
  for (t = 0; t < 4; t++) E.endTurn();
  if (!E.atWar(a, b)) return;          // the AI may already have made peace on its own
  ok(E.weary(a, b) > 0 && E.weary(b, a) > 0, 'both sides tire of the war');
  ok(E.warScore(a, b) > 1, 'the stronger side is winning');
  var terms = E.peaceTerms(a, b);
  ok(terms, 'the winner can set terms');
  ok(!E.peaceTerms(b, a), 'the loser cannot');
  var gold0 = (S.deals || []).length;
  var r = E.acceptTerms(a, b, terms);
  ok(r.ok && !E.atWar(a, b), 'peace made on terms');
  if (terms.gpt) ok((S.deals || []).length > gold0, 'a tribute deal was set up');
  if (terms.cede) eq(E.cityById(terms.cede).civ, a, 'the city changed hands');
});

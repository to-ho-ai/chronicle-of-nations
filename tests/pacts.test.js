var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function meetAll(S) { S.civs.forEach(function (a) { S.civs.forEach(function (b) { if (a !== b) a.met[b.id] = 1; }); }); }
function calm(E, S, ids) { ids.forEach(function (a) { ids.forEach(function (b) { if (a !== b && E.atWar(a, b)) E.makePeace(a, b); }); }); }

test('a defensive pact brings the partner into a war against the attacker', function () {
  var g = L.game({ rivals: 3 }), E = g.Engine, S = g.S;
  meetAll(S); var a = 0, b = 1, c = 2; calm(E, S, [a, b, c]);
  ok(E.signPact(b, c).ok, 'pact signed');
  ok(E.hasPact(c, b), 'the pact runs both ways');
  ok(E.signPact(b, c).err, 'no second pact with the same nation');
  E.declareWar(a, b);
  ok(E.atWar(c, a), 'the partner comes to the defence');
});

test('attacking your own pact partner breaks the pact and is remembered', function () {
  var g = L.game({ rivals: 3 }), E = g.Engine, S = g.S;
  meetAll(S); calm(E, S, [0, 1, 2]);
  E.signPact(0, 1);
  var before = E.att(1, 0);
  E.declareWar(0, 1);
  ok(!E.hasPact(0, 1), 'the pact is gone');
  ok(E.att(1, 0) < before - 20, 'the betrayed side is furious');
});

test('a pact runs out after its term', function () {
  var g = L.game({ rivals: 3 }), E = g.Engine, S = g.S;
  meetAll(S); calm(E, S, [0, 1]);
  E.signPact(0, 1); S.pacts[0].until = S.turn + 1;
  E.endTurn(); E.endTurn();
  ok(!E.hasPact(0, 1), 'expired');
});

test('a coalition refuses the leader trade and defends its members', function () {
  var g = L.game({ rivals: 4 }), E = g.Engine, S = g.S, AI = g.AI;
  meetAll(S); calm(E, S, [0, 1, 2, 3]);
  S.coalition = { vs: 0, members: [1, 2], since: S.turn };
  ok(E.inCoalition(1) && !E.inCoalition(0), 'membership');
  S.civs[1].gold = 500; E.adjAtt(1, 0, 60);
  ok(!AI.considerTrade(S.civs[1], 0, { gold: 400 }, {}), 'no deals with the leader, however generous');
  E.declareWar(0, 1);
  ok(E.atWar(2, 0), 'another member joins the defence');
  E.joinCoalition(3); ok(E.inCoalition(3), 'others may join');
});

test('a coalition breaks up once nobody is running away with the game', function () {
  var g = L.game({ rivals: 4 }), E = g.Engine, S = g.S;
  meetAll(S);
  S.coalition = { vs: 0, members: [1, 2], since: S.turn };
  for (var t = 0; t < 6; t++) E.endTurn();
  ok(!S.coalition, 'dissolved (it is far too early for anyone to be near victory)');
  eq(E.runaway(), null, 'no runaway leader this early');
});

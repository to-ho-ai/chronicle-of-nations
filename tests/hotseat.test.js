var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

test('hotseat: two to four players each lead a nation, and rivals move only after the last of them', function () {
  var g = L.game({}), E = g.Engine;
  E.newGame({ civ: 0, rivals: 3, size: 'small', mapType: 'continents', difficulty: 'prince', hot: [1, 2] });
  var S = E.S, hs = E.humans();
  ok(E.hotseat(), 'a hotseat game');
  eq(hs.length, 3, 'three players');
  eq(hs.map(function (c) { return c.ci; }).join(), '0,1,2', 'the chosen nations');
  ok(hs.every(function (c) { return c.explored && c.explored.length === S.w * S.h; }), 'each player has their own map');
  ok(S.civs.some(function (c) { return E.isNation(c) && !c.human; }), 'at least one rival led by the computer');
  eq(E.hotNext(hs[0].id), hs[1].id); eq(E.hotNext(hs[1].id), hs[2].id); eq(E.hotNext(hs[2].id), null, 'the last player ends the round');
  eq(E.hotFirst(), hs[0].id);
  var t0 = S.turn; for (var i = 0; i < 8; i++) E.endTurn();
  eq(S.turn, t0 + 8);
  ok(!S.over, 'still going');
});

test('hotseat: requests from rivals are addressed, and the World Congress waits for every player', function () {
  var g = L.game({}), E = g.Engine;
  E.newGame({ civ: 0, rivals: 3, size: 'small', mapType: 'continents', difficulty: 'prince', hot: [1] });
  var S = E.S, a = E.humans()[0].id, b = E.humans()[1].id;
  ok(E.pendingFor({ from: 3, kind: 'trade', to: a }, a) && !E.pendingFor({ from: 3, kind: 'trade', to: a }, b), 'a request is for one player');
  ok(E.pendingFor({ from: 3, kind: 'trade' }, b), 'old saves: a request without an address is for whoever plays');
  S.wc = { next: S.turn + 30, active: [], hist: [], n: 1, sess: { turn: S.turn, res: [{ id: 'science', by: 2 }] } };
  eq(E.congressVote(a, ['yes']), null, 'the session waits for the second player');
  ok(E.congressWaiting(a) && !E.congressWaiting(b) && S.wc.sess, 'one vote in');
  var out = E.congressVote(b, ['no']);
  ok(out && out.length === 1 && !S.wc.sess, 'decided once both have voted');
  eq(out[0].votes[a], 'yes'); eq(out[0].votes[b], 'no');
});

test('hotseat: the game goes on when one player falls, and ends when one rules the world', function () {
  var g = L.game({}), E = g.Engine;
  E.newGame({ civ: 0, rivals: 2, size: 'small', mapType: 'continents', difficulty: 'prince', hot: [1] });
  var S = E.S, a = E.humans()[0], b = E.humans()[1];
  b.alive = false; E.checkOver && E.checkOver();
  ok(!S.over, 'one player is left, and rivals remain');
  S.civs.forEach(function (c) { if (E.isNation(c) && c.id !== a.id) c.alive = false; });
  E.checkOver && E.checkOver();
  ok(S.over && S.over.win && S.over.leader === a.id && S.over.how === 'conquest', 'the last player standing wins: ' + JSON.stringify(S.over));
});


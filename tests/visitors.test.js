var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
/* a game with every nation settled, late enough for the Visitors, who are sure to come */
function world(adv, mood) {
  var g = L.game({ human: true, rivals: 3, adv: adv }), E = g.Engine, S = g.S, R = g.RULES;
  S.civs.forEach(function (o) { if (E.isNation(o)) { var u = E.unitsOf(o.id).filter(function (v) { return v.type === 'settlers'; })[0]; if (u) E.foundCity(u); } });
  S.turn = Math.ceil((S.maxTurns || R.MAX_TURNS) * R.ALIENS.late) + 1;
  R.ALIENS.chance = 1; S.alienMood = mood;
  return { g: g, E: E, S: S, R: R, me: S.civs[0] };
}
function land(w) { w.E.alienTick(); w.E.alienTick(); return w.E.unitById(w.S.aliens.ship); }

test('first contact is a game option, off unless chosen', function () {
  var w = world({}, 'trade');
  w.E.alienTick(); w.E.alienTick();
  ok(!w.S.aliens, 'no Visitors without the option');
});

test('the Visitors give warning, land away from cities, and trade knowledge for gold', function () {
  var w = world({ aliens: true }, 'trade'), E = w.E, S = w.S;
  E.alienTick(); ok(S.aliens && S.aliens.ship == null, 'a warning first');
  ok(S.log.some(function (e) { return e.type === 'aliens' && e.k === 'warn'; }));
  var ship = (E.alienTick(), E.unitById(S.aliens.ship));
  ok(ship && ship.type === 'mothership', 'the ship landed');
  ok(S.cities.every(function (c) { return E.dist(c.x, c.y, ship.x, ship.y) >= 3; }), 'away from every city');
  // a warrior next to the shielded ship cannot hurt it
  var p = L.findTile(E, function (x, y) { return E.dist(x, y, ship.x, ship.y) === 1 && L.emptyLand(E, x, y); });
  var war = E.addUnit(0, 'warrior', p[0], p[1]);
  eq(E.odds(war, ship.x, ship.y), 0, 'no odds against a shield');
  ok(/shielded/.test(E.step(war, ship.x, ship.y).err || ''), 'the step is refused');
  // the offers
  S.aliens.next = S.turn; w.me.gold = 2000; E.alienTick();
  var q = S.pending.filter(function (x) { return x.kind === 'aliens'; })[0];
  ok(q && q.k === 'trade' && q.tech && q.price > 0, 'the player is offered a technology');
  var r = E.alienAnswer(0, true);
  ok(r.ok && w.me.techs[q.tech], 'bought'); eq(w.me.gold, 2000 - q.price, 'paid for');
  for (var i = 0; i < 40 && !S.aliens.gone; i++) { S.turn++; E.alienTick(); Object.keys(S.aliens.ask || {}).forEach(function (k) { E.alienAnswer(+k, false); }); }
  ok(S.aliens.gone, 'they leave after their rounds');
  ok(!S.units.some(E.isAlien), 'and take their ship');
});

test('refusing tribute brings saucers down on your land', function () {
  var w = world({ aliens: true }, 'tribute'), E = w.E, S = w.S;
  land(w); S.aliens.next = S.turn; w.me.gold = 400; E.alienTick();
  var q = S.pending.filter(function (x) { return x.kind === 'aliens'; })[0];
  ok(q && q.k === 'tribute' && q.amount >= w.R.ALIENS.tributeMin, 'a demand');
  var r = E.alienAnswer(0, false);
  ok(!r.ok && r.raid > 0, 'refused: a raid of ' + r.raid);
  var home = E.citiesOf(0)[0];
  ok(S.units.filter(function (u) { return u.type === 'saucer' && u.prey === 0; }).every(function (u) { return E.dist(u.x, u.y, home.x, home.y) <= 3; }), 'the saucers land near the city');
});

test('an invasion ends every war, and whoever downs the ship is rewarded', function () {
  var w = world({ aliens: true }, 'invade'), E = w.E, S = w.S;
  var ns = S.civs.filter(function (o) { return E.isNation(o); });
  E.declareWar(ns[1].id, ns[2].id); ok(E.atWar(ns[1].id, ns[2].id));
  var ship = land(w);
  ok(!E.atWar(ns[1].id, ns[2].id), 'the war ended');
  ok(E.alienTruce(), 'a truce');
  E.declareWar(ns[1].id, ns[2].id); ok(!E.atWar(ns[1].id, ns[2].id), 'no new wars');
  ok(S.units.some(function (u) { return u.type === 'saucer'; }), 'saucers');
  ok(!E.alienShielded(ship), 'no shield on an invader');
  var techs0 = Object.keys(w.me.techs).length, gold0 = w.me.gold;
  S.aliens.hit = 0; E.removeUnit(ship);
  ok(S.aliens.gone && S.aliens.fell === 0, 'the ship fell to us');
  ok(!S.units.some(E.isAlien), 'the saucers fled');
  eq(Object.keys(w.me.techs).length, techs0 + w.R.ALIENS.reward.techs, 'learned from the wreck');
  eq(w.me.gold, gold0 + w.R.ALIENS.reward.gold);
  E.declareWar(ns[1].id, ns[2].id); ok(E.atWar(ns[1].id, ns[2].id), 'wars may begin again');
});

test('saucers cross mountains and the AI plays on with them', function () {
  var w = world({ aliens: true }, 'invade'), E = w.E, S = w.S;
  var ship = land(w), s = S.units.filter(function (u) { return u.type === 'saucer'; })[0];
  var t = S.tiles[E.idx(s.x, s.y)], tt = t.t; t.t = 'mountains'; ok(!E.mountainShut(s, s.x, s.y), 'hover over mountains'); t.t = tt;
  S.civs[0].human = false;
  for (var i = 0; i < 12; i++) E.endTurn();
  ok(true, 'twelve turns without a crash');
});

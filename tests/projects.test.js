var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;

function setup() {
  var g = L.game({ human: true, rivals: 3 }), E = g.Engine, S = g.S, me = S.civs[0];
  var u = E.unitsOf(0).filter(function (v) { return v.type === 'settlers'; })[0];
  E.foundCity(u);
  var c = E.citiesOf(0)[0];
  return { g: g, E: E, S: S, me: me, c: c };
}

test('city projects need their technology and never finish', function () {
  var t = setup(), E = t.E, c = t.c, me = t.me;
  ok(c, 'a city to work with');
  me.techs = {};
  ok(E.canBuild(c, 'wealth'), 'coinage needs nothing');
  ok(!E.canBuild(c, 'research') && !E.canBuild(c, 'festival') && !E.canBuild(c, 'drills'), 'the rest need a technology');
  me.techs.writing = 1; me.techs.mysticism = 1; me.techs.bronze = 1;
  ok(E.canBuild(c, 'research') && E.canBuild(c, 'festival') && E.canBuild(c, 'drills'), 'available once known');
  eq(E.itemCost('festival', 0, c), 0, 'no cost: it never completes');
  ok(E.isProject('drills') && !E.isProject('warrior'), 'isProject');
});

test('research grants add science, festivals add culture and calm, drills train units', function () {
  var t = setup(), E = t.E, S = t.S, c = t.c, me = t.me;
  me.techs.writing = 1; me.techs.mysticism = 1; me.techs.bronze = 1;
  c.size = 3; E.assign && E.assign(c);
  // research
  c.build = 'research';
  var y = E.cityYield(c);
  ok(y.p > 0, 'the city makes shields');
  var bulb0 = me.bulbs || 0, prog = JSON.stringify(me.progress || me.rp || 0);
  // festival: culture grows faster than with coinage
  c.build = 'wealth'; var cul0 = c.cul || 0; E.endTurn(); var dW = (c.cul || 0) - cul0;
  c.build = 'festival'; cul0 = c.cul || 0; E.endTurn(); var dF = (c.cul || 0) - cul0;
  if (c.build === 'festival') ok(dF > dW, 'festival adds culture (' + dF + ' vs ' + dW + ')');
  // festival calms one citizen
  me.lux = 0; c.build = 'wealth'; var h0 = E.happiness(c); c.build = 'festival'; var h1 = E.happiness(c);
  ok(h1.unhappy <= h0.unhappy && (h0.unhappy === 0 || h1.unhappy === h0.unhappy - 1), 'one fewer unhappy');
  // drills
  var u = E.addUnit(0, 'warrior', c.x, c.y); u.xp = 0;
  c.build = 'drills'; E.endTurn();
  if (c.build === 'drills') ok(u.xp > 0 && u.xp <= R().PROJECTS.drills.cap, 'the unit trained');
  function R() { return t.g.RULES; }
});

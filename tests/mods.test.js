var L = require('./lib'), test = L.test, ok = L.ok, eq = L.eq;
var fs = require('fs'), path = require('path'), vm = require('vm'), root = path.join(__dirname, '..');

/* loads the rules and the mod loader with a saved mod, then the engine, as the page does */
function withMod(mod) {
  var store = { 'con.mod': JSON.stringify(mod) };
  var ctx = { console: console, performance: require('perf_hooks').performance, setTimeout: setTimeout, localStorage: { getItem: function (k) { return store[k] || null; }, setItem: function (k, v) { store[k] = v; } } };
  ctx.window = ctx; vm.createContext(ctx);
  ['rules', 'mod-loader', 'earth', 'engine', 'ai'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx); });
  return { Engine: vm.runInContext('Engine', ctx), RULES: vm.runInContext('RULES', ctx), mods: vm.runInContext('chronicleMods()', ctx) };
}

test('a mod changes units, buildings, techs and research speed', function () {
  var g = withMod({ name: 'Test mod', UNITS: { warrior: { cost: 7, a: 2 } }, BUILDINGS: { temple: { calm: 4 } }, TECHS: { bronze: { name: 'Bronze Casting' } }, TECH_COST: { base: 8 } });
  eq(g.RULES.UNITS.warrior.cost, 7); eq(g.RULES.UNITS.warrior.a, 2); eq(g.RULES.UNITS.warrior.d, 1, 'other fields kept');
  eq(g.RULES.BUILDINGS.temple.calm, 4);
  eq(g.RULES.TECHS.filter(function (t) { return t.id === 'bronze'; })[0].name, 'Bronze Casting');
  eq(g.RULES.TECH_COST.base, 8); eq(g.RULES.TECH_COST.per, 10, 'unchanged parts stay');
  eq(g.mods.length, 1); eq(g.mods[0].name, 'Test mod');
  g.Engine.newGame({ civ: 0, rivals: 2, size: 'small', mapType: 'continents', allAI: true, adv: {} });
  for (var t = 0; t < 5; t++) g.Engine.endTurn();
  ok(g.Engine.S.turn > 5, 'a modded game runs');
});

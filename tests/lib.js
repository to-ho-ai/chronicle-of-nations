/* Chronicle of Nations — tests/lib.js
   Loads the game (rules, engine, AI: no page, no drawing) into a fresh sandbox for each test file,
   and gives tests a tiny assert library. */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var root = path.join(__dirname, '..');

function load() {
  var ctx = { console: console, performance: require('perf_hooks').performance, setTimeout: setTimeout };
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  ['rules', 'earth', 'engine', 'ai'].forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8'), ctx, { filename: 'js/' + f + '.js' });
  });
  return { Engine: vm.runInContext('Engine', ctx), AI: vm.runInContext('AI', ctx), RULES: vm.runInContext('RULES', ctx), EARTH: vm.runInContext('typeof EARTH !== "undefined" ? EARTH : null', ctx) };
}

/* a new game: every nation run by the computer unless human is true */
function game(opt) {
  var g = load(); opt = opt || {};
  g.Engine.newGame({ civ: opt.civ || 0, rivals: opt.rivals || 3, size: opt.size || 'small', mapType: opt.mapType || 'continents', allAI: !opt.human, difficulty: opt.difficulty || 'prince', adv: opt.adv || {} });
  g.S = g.Engine.S;
  return g;
}

/* find a tile matching fn (x, y, tile) */
function findTile(E, fn) {
  var S = E.S;
  for (var i = 0; i < S.tiles.length; i++) { var x = E.xOf(i), y = E.yOf(i); if (fn(x, y, S.tiles[i])) return [x, y]; }
  return null;
}
function emptyLand(E, x, y) { return !E.isWater(x, y) && !E.isPole(x, y) && !E.cityAt(x, y) && !E.unitsAt(x, y).length && E.S.tiles[E.idx(x, y)].t !== 'mountains'; }

var tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }
function short(v) { var s = JSON.stringify(v); return s && s.length > 120 ? s.slice(0, 120) + '...' : s; }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'expected equal') + ': got ' + short(a) + ', expected ' + short(b)); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'expected equal') + ': got ' + short(a) + ', expected ' + short(b)); }
function ok(c, msg) { if (!c) throw new Error(msg || 'expected true'); }

module.exports = { load: load, game: game, findTile: findTile, emptyLand: emptyLand, test: test, eq: eq, ok: ok, tests: tests };

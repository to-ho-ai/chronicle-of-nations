#!/usr/bin/env node
/* Difficulty check: does each level feel the way its description says?

     node tools/difficulty.js [--games 2] [--turns 220] [--size standard] [--rivals 5] [--seed 1] [--levels settler,prince,deity]

   A "benchmark player" stands in for you: it is the human nation (so the level's handicaps apply to its rivals),
   but the computer plays its turns with the same rules of thumb as every other leader. For each level it plays a
   few games and measures how the benchmark does against its rivals: score rank, its share of the world's
   wonders, how many cities and technologies it has next to the best rival, and how many wars were declared on it.
   Easier levels should treat the benchmark better. The script fails (exit code 1) if they do not, measured by
   average score rank and wonder share, and warns when Settler is not comfortably won or Deity is not hard.
   The report is printed, and also written to $GITHUB_STEP_SUMMARY when that is set. */
var fs = require('fs'), path = require('path');
var D = path.join(__dirname, '..', 'js');
var args = {}; process.argv.slice(2).forEach(function (a, i, all) { if (a.slice(0, 2) === '--') args[a.slice(2)] = all[i + 1]; });
var GAMES = +(args.games || 2), TURNS = +(args.turns || 220), SIZE = args.size || 'standard', RIVALS = +(args.rivals || 5), SEED0 = +(args.seed || 1);
global.window = global;
['rules', 'earth', 'engine', 'ai'].forEach(function (f) { var p = path.join(D, f + '.js'); if (fs.existsSync(p)) (0, eval)(fs.readFileSync(p, 'utf8')); });
var Engine = global.Engine, AI = global.AI, R = global.RULES;
var LEVELS = (args.levels || R.DIFFICULTY.order.join(',')).split(',');

function seeded(seed) { var x = seed * 7919 + 17; return function () { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }; }

function play(level, seed) {
  var rnd = Math.random; Math.random = seeded(seed);
  try {
    Engine.newGame({ civ: seed % R.CIVS.length, rivals: RIVALS, size: SIZE, mapType: ['continents', 'pangaea', 'fractal'][seed % 3], difficulty: level, adv: {} });
    var S = Engine.S, me = S.civs.filter(function (c) { return c.human; })[0], wars = 0;
    Engine.on(function (e) { if (e.type === 'war' && e.other === me.id && e.civ !== me.id && Engine.isNation(Engine.civ(e.civ))) wars++; });
    for (var t = 0; t < TURNS && !Engine.S.over; t++) {
      S = Engine.S; S.pending = [];                              // the benchmark turns down every proposal
      if (me.alive) AI.takeTurn(me);
      Engine.citiesOf(me.id).forEach(function (c) { if (c.pick || !c.build) { c.build = AI.chooseBuild(c); c.pick = 0; } });
      Engine.endTurn();
    }
    S = Engine.S;
    var nat = S.civs.filter(function (c) { return Engine.isNation(c); }), sc = nat.map(function (c) { return [c.id, c.alive ? Engine.score(c.id) : 0]; }).sort(function (a, b) { return b[1] - a[1]; });
    var rank = 1 + sc.findIndex(function (q) { return q[0] === me.id; });
    var wTot = 0, wMe = 0; for (var w in S.wonders) { var wc = S.wonders[w] >= 0 ? Engine.cityById(S.wonders[w]) : null; if (wc) { wTot++; if (wc.civ === me.id) wMe++; } }
    var rivals = nat.filter(function (c) { return c.id !== me.id && c.alive; });
    var bestCities = Math.max.apply(null, rivals.map(function (c) { return Engine.citiesOf(c.id).length; }).concat([0]));
    var bestTech = Math.max.apply(null, rivals.map(function (c) { return Object.keys(c.techs).length; }).concat([0]));
    return { rank: me.alive ? rank : nat.length, of: nat.length, alive: me.alive, wonders: wTot ? wMe / wTot : 0, cities: Engine.citiesOf(me.id).length / Math.max(1, bestCities), techs: Object.keys(me.techs).length / Math.max(1, bestTech), wars: wars };
  } finally { Math.random = rnd; }
}

var rows = [];
LEVELS.forEach(function (lv) {
  var gs = []; for (var g = 0; g < GAMES; g++) gs.push(play(lv, SEED0 + g));
  var avg = function (k) { return gs.reduce(function (a, q) { return a + (typeof q[k] === 'boolean' ? (q[k] ? 1 : 0) : q[k]); }, 0) / gs.length; };
  var r = { level: lv, rank: avg('rank'), wonders: avg('wonders'), cities: avg('cities'), techs: avg('techs'), wars: avg('wars'), alive: avg('alive') };
  rows.push(r);
  console.log(R.DIFFICULTY[lv].name + ': rank ' + r.rank.toFixed(1) + ', wonders ' + Math.round(r.wonders * 100) + '%, cities ' + r.cities.toFixed(2) + '\u00d7, techs ' + r.techs.toFixed(2) + '\u00d7, wars on it ' + r.wars.toFixed(1) + (r.alive < 1 ? ', survived ' + Math.round(r.alive * 100) + '%' : ''));
});

// easier should mean better: compare each level with the next harder one, allowing for noise
var errors = [], warns = [];
for (var i = 0; i + 1 < rows.length; i++) {
  var a = rows[i], b = rows[i + 1];
  var better = (b.rank - a.rank) + (a.wonders - b.wonders) * 4 + (a.techs - b.techs) * 2 + (a.cities - b.cities) * 2;
  if (better < -1.2) errors.push(R.DIFFICULTY[a.level].name + ' was harder than ' + R.DIFFICULTY[b.level].name + ' for the benchmark player');
}
var first = rows[0], last = rows[rows.length - 1];
if (first && first.level === 'settler' && first.rank > 1.6) warns.push('Settler is not comfortably won (average rank ' + first.rank.toFixed(1) + ')');
if (first && first.level === 'settler' && first.wonders < 0.3) warns.push('on Settler the benchmark builds only ' + Math.round(first.wonders * 100) + '% of wonders');
if (last && last.level === 'deity' && last.rank < 2.5 && last.alive >= 1) warns.push('Deity is not hard enough (average rank ' + last.rank.toFixed(1) + ')');

var md = ['## Chronicle of Nations: difficulty check', '', GAMES + ' game(s) per level, ' + SIZE + ' maps, ' + RIVALS + ' rivals, ' + TURNS + ' turns. The benchmark player is played by the computer as if it were you.', '',
  '| Level | Score rank | Wonders | Cities vs best rival | Techs vs best rival | Wars on it |', '|---|---|---|---|---|---|'];
rows.forEach(function (r) { md.push('| ' + R.DIFFICULTY[r.level].name + ' | ' + r.rank.toFixed(1) + ' | ' + Math.round(r.wonders * 100) + '% | ' + r.cities.toFixed(2) + '\u00d7 | ' + r.techs.toFixed(2) + '\u00d7 | ' + r.wars.toFixed(1) + ' |'); });
errors.forEach(function (e) { md.push('', '- \u274c ' + e); if (process.env.GITHUB_ACTIONS) console.log('::error::' + e); });
warns.forEach(function (w) { md.push('- \u26a0\ufe0f ' + w); if (process.env.GITHUB_ACTIONS) console.log('::warning::' + w); });
if (!errors.length && !warns.length) md.push('', 'Every level is easier than the one above it.');
var text = md.join('\n'); console.log('\n' + text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
process.exit(errors.length ? 1 : 0);

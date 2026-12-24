#!/usr/bin/env node
/* Health check: plays whole games with only computer leaders and reports anything that looks wrong.

     node tools/health.js [--games 4] [--size small] [--pace 300] [--rivals 6] [--seed 1]

   Each game uses its own seed and map type, so a run can be repeated exactly. The script fails (exit code 1) on
     - an exception thrown during a turn,
     - a broken invariant (a unit off the map, NaN gold, two cities on one tile, a city of a dead nation, ...),
     - a game that does not end within its turn limit.
   It warns (but does not fail) on
     - a collapse: almost every nation wiped out early, or a nation losing most of its cities within 20 turns,
     - a stall: no nation learning anything for 60 turns, or a turn taking far too long,
     - a victory type that no game came close to.
   The report is printed, and also written to $GITHUB_STEP_SUMMARY when that is set (GitHub Actions). */
var fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..'), D = path.join(ROOT, 'js');

var args = {}; process.argv.slice(2).forEach(function (a, i, all) { if (a.slice(0, 2) === '--') args[a.slice(2)] = all[i + 1]; });
var GAMES = +(args.games || 4), SIZE = args.size || 'small', PACE = +(args.pace || 300), RIVALS = +(args.rivals || 6), SEED0 = +(args.seed || 1);
var MAPS = ['continents', 'pangaea', 'fractal', 'archipelago', 'inland', 'lakes', 'serpent', 'shattered', 'mirror', 'smallcont', 'terra', 'highlands'];
var VICTORIES = ['space', 'culture', 'diplomatic', 'conquest', 'score'];

/* load the game once; each game gets fresh state from newGame */
global.window = global;
['rules', 'earth', 'engine', 'ai'].forEach(function (f) { var p = path.join(D, f + '.js'); if (fs.existsSync(p)) (0, eval)(fs.readFileSync(p, 'utf8')); });
var Engine = global.Engine;

function seeded(seed) { var x = seed * 7919 + 17; return function () { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }; }

function invariants(S) {
  var bad = [], seen = {}, N = S.tiles.length;
  function onMap(x, y) { var i = Engine.idx(x, y); return i >= 0 && i < N && Engine.xOf(i) === x && Engine.yOf(i) === y; }   // on the map, in canonical form
  S.civs.forEach(function (c) {
    if (!isFinite(c.gold)) bad.push('civ ' + c.name + ' has gold ' + c.gold);
    if (c.culture != null && !isFinite(c.culture)) bad.push('civ ' + c.name + ' has culture ' + c.culture);
  });
  S.units.forEach(function (u) {
    if (!onMap(u.x, u.y)) bad.push('unit ' + u.type + ' #' + u.id + ' is off the map at ' + u.x + ',' + u.y);
    if (!S.civs[u.civ] || !S.civs[u.civ].alive) bad.push('unit ' + u.type + ' #' + u.id + ' belongs to a dead or missing nation');
    if (u.hp != null && !(u.hp > 0 && isFinite(u.hp))) bad.push('unit ' + u.type + ' #' + u.id + ' has hp ' + u.hp);
    if (Engine.unitsAt(u.x, u.y).indexOf(u) < 0) bad.push('unit ' + u.type + ' #' + u.id + ' is missing from the unit index at ' + u.x + ',' + u.y);
  });
  S.cities.forEach(function (c) {
    var k = c.x + ',' + c.y;
    if (!onMap(c.x, c.y)) bad.push('city ' + c.name + ' is off the map at ' + k);
    if (seen[k]) bad.push('two cities on ' + k + ': ' + seen[k] + ' and ' + c.name); seen[k] = c.name;
    if (!S.civs[c.civ] || !S.civs[c.civ].alive) bad.push('city ' + c.name + ' belongs to a dead nation');
    if (!(c.size >= 1) || !isFinite(c.size)) bad.push('city ' + c.name + ' has size ' + c.size);
    if (!isFinite(c.shields) || !isFinite(c.food)) bad.push('city ' + c.name + ' has shields ' + c.shields + ', food ' + c.food);
  });
  return bad;
}

function playOne(n) {
  var seed = SEED0 + n, map = MAPS[n % MAPS.length], rnd = Math.random;
  Math.random = seeded(seed);
  var out = { seed: seed, map: map, errors: [], warnings: [], best: {} };
  var t0 = Date.now(), slow = 0, lastTech = 0, techCount = -1, cityHist = {};
  try {
    Engine.newGame({ civ: 0, rivals: RIVALS, size: SIZE, mapType: map, allAI: true, difficulty: 'prince', adv: { barbs: 'normal', era: 0, turns: PACE, aliens: !!process.env.ALIENS } });
    var S = Engine.S, limit = (S.maxTurns || PACE) + 3;
    while (!S.over && S.turn < limit) {
      var ts = Date.now();
      try { Engine.endTurn(); }
      catch (e) { out.errors.push('turn ' + S.turn + ': ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e)); break; }
      S = Engine.S;
      if (Date.now() - ts > 4000) slow++;
      if (S.turn % 10 === 0) {
        var bad = invariants(S);
        if (bad.length) { out.errors.push('turn ' + S.turn + ': ' + bad.slice(0, 5).join('; ') + (bad.length > 5 ? ' (+' + (bad.length - 5) + ' more)' : '')); break; }
        var nat = S.civs.filter(function (c) { return c.alive && Engine.isNation(c); });
        var tc = nat.reduce(function (a, c) { return a + Object.keys(c.techs).length; }, 0);
        if (tc !== techCount) { techCount = tc; lastTech = S.turn; }
        else if (S.turn - lastTech >= 60 && S.turn < limit - 30) { out.warnings.push('stall: no nation learned anything between turns ' + lastTech + ' and ' + S.turn); lastTech = S.turn; }
        if (nat.length <= 1 && S.turn < 150) out.warnings.push('collapse: only ' + nat.length + ' nation left at turn ' + S.turn);
        S.civs.forEach(function (c) {
          if (!Engine.isNation(c)) return;
          var h = cityHist[c.id] = cityHist[c.id] || [], k = Engine.citiesOf(c.id).length;
          h.push(k); if (h.length > 3) h.shift();
          if (h.length === 3 && h[0] >= 5 && k <= h[0] * 0.35) out.warnings.push('collapse: the ' + c.name + ' fell from ' + h[0] + ' cities to ' + k + ' by turn ' + S.turn);
        });
      }
      Engine.victoryStatus().forEach(function (r) { Object.keys(r.v).forEach(function (k) { if (r.v[k].on) out.best[k] = Math.max(out.best[k] || 0, r.v[k].p); }); });
    }
    if (!S.over && !out.errors.length) out.errors.push('the game did not end: still running at turn ' + S.turn + ' (limit ' + (limit - 3) + ')');
    if (slow) out.warnings.push('slow: ' + slow + ' turns took over 4 seconds');
    out.turn = S.turn; out.over = S.over ? S.over.how : null;
    out.leader = S.over && S.over.leader != null ? S.civs[S.over.leader].name : null;
    out.alive = S.civs.filter(function (c) { return c.alive && Engine.isNation(c); }).length;
  } catch (e) { out.errors.push('setup: ' + (e && e.stack || e)); }
  out.secs = Math.round((Date.now() - t0) / 1000);
  Math.random = rnd;
  return out;
}

var results = [];
for (var i = 0; i < GAMES; i++) {
  var r = playOne(i); results.push(r);
  console.log('game ' + (i + 1) + '/' + GAMES + ' (seed ' + r.seed + ', ' + r.map + '): ' + (r.over ? r.over + ' win' + (r.leader ? ' by the ' + r.leader : '') + ' on turn ' + r.turn : 'no result') +
    ', ' + r.alive + ' nations left, ' + r.secs + ' s' + (r.errors.length ? ', ' + r.errors.length + ' error(s)' : '') + (r.warnings.length ? ', ' + r.warnings.length + ' warning(s)' : ''));
}

/* victory types nobody came near */
var seenWin = {}, nearest = {};
results.forEach(function (r) { if (r.over) seenWin[r.over] = 1; Object.keys(r.best).forEach(function (k) { nearest[k] = Math.max(nearest[k] || 0, r.best[k]); }); });
var missing = Object.keys(nearest).filter(function (k) { return nearest[k] < 0.5 && !seenWin[k] && !seenWin[k === 'diplo' ? 'diplomatic' : k]; });

var errs = results.reduce(function (a, r) { return a + r.errors.length; }, 0), warns = results.reduce(function (a, r) { return a + r.warnings.length; }, 0) + missing.length;
var md = ['## Chronicle of Nations: health check', '',
  GAMES + ' games, ' + SIZE + ' maps, ' + RIVALS + ' rivals, pace ' + PACE + ' turns. ' + (errs ? '**' + errs + ' error(s)**' : 'No errors') + ', ' + warns + ' warning(s).', '',
  '| Seed | Map | Result | Turn | Nations left | Time |', '|---|---|---|---|---|---|'];
results.forEach(function (r) { md.push('| ' + r.seed + ' | ' + r.map + ' | ' + (r.over ? r.over + (r.leader ? ' (' + r.leader + ')' : '') : '—') + ' | ' + r.turn + ' | ' + r.alive + ' | ' + r.secs + ' s |'); });
md.push('', 'Closest any nation came to each victory: ' + Object.keys(nearest).map(function (k) { return k + ' ' + Math.round(nearest[k] * 100) + '%'; }).join(', ') + '.');
var winsSeen = Object.keys(seenWin); md.push('Victories won: ' + (winsSeen.length ? winsSeen.join(', ') : 'none') + '.');
if (missing.length) md.push('', '**Never came close:** ' + missing.join(', ') + '.');
results.forEach(function (r) {
  r.errors.forEach(function (e) { md.push('', '- ❌ seed ' + r.seed + ': ' + e); if (process.env.GITHUB_ACTIONS) console.log('::error::seed ' + r.seed + ': ' + e.replace(/\n/g, ' ')); });
  r.warnings.forEach(function (w) { md.push('- ⚠️ seed ' + r.seed + ': ' + w); if (process.env.GITHUB_ACTIONS) console.log('::warning::seed ' + r.seed + ': ' + w); });
});
if (missing.length && process.env.GITHUB_ACTIONS) console.log('::warning::no game came close to: ' + missing.join(', '));
var text = md.join('\n');
console.log('\n' + text);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + '\n');
process.exit(errs ? 1 : 0);

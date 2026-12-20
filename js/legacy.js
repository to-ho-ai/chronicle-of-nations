/* Chronicle of Nations — the Hall of Fame, achievements and the end-of-game story.
   Kept in this browser's localStorage: con.hof (finished games, newest first) and con.ach (achievements earned). */
var Legacy = (function () {
  var HOF = 'con.hof', ACH = 'con.ach', MAX = 60;
  var R = RULES, B = R.BUILDINGS;

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function hof() { return load(HOF, []); }
  function earned() { return load(ACH, {}); }
  function human(S) { for (var i = 0; i < S.civs.length; i++) if (S.civs[i].human) return S.civs[i]; return null; }
  function wondersOf(E, cid) { var n = 0; for (var w in E.S.wonders) if (E.hasWonder(cid, w)) n++; return n; }
  function wonderEra(w) { var t = B[w].tech; return t ? E0().TECH[t].era : 0; }
  function E0() { return Engine; }
  function asN(E, me, n) { var c = E.civ(me); return !!c && c.name === n; }
  function nB(E, me, k) { return E.citiesOf(me).filter(function (c) { return c.b[k]; }).length; }
  function nRoutes(E, me) { var n = 0; E.citiesOf(me).forEach(function (c) { n += (c.routes || []).length; }); return n; }

  /* achievements: `now` ones can be earned during play, the rest when a game ends (o = S.over) */
  var LIST = [
    { id: 'win', name: 'Victorious', desc: 'Win a game.', end: function (E, me, o) { return o.win; } },
    { id: 'conquest', name: 'Conqueror', desc: 'Win a conquest victory.', end: function (E, me, o) { return o.win && o.how === 'conquest'; } },
    { id: 'culture', name: 'Light of the World', desc: 'Win a culture victory.', end: function (E, me, o) { return o.win && o.how === 'culture'; } },
    { id: 'space', name: 'To the Stars', desc: 'Win a space victory.', end: function (E, me, o) { return o.win && o.how === 'space'; } },
    { id: 'diplomatic', name: 'World Leader', desc: 'Win a diplomatic victory.', end: function (E, me, o) { return o.win && o.how === 'diplomatic'; } },
    { id: 'score', name: 'Last Nation Standing Tall', desc: 'Win on score when the final turn arrives.', end: function (E, me, o) { return o.win && o.how === 'score'; } },
    { id: 'king', name: 'Crowned', desc: 'Win on King or harder.', end: function (E, me, o) { return o.win && ['king', 'emperor', 'deity'].indexOf(E.diffKey()) >= 0; } },
    { id: 'emperor', name: 'Imperial', desc: 'Win on Emperor or harder.', end: function (E, me, o) { return o.win && ['emperor', 'deity'].indexOf(E.diffKey()) >= 0; } },
    { id: 'deity', name: 'Godlike', desc: 'Win on Deity.', end: function (E, me, o) { return o.win && E.diffKey() === 'deity'; } },
    { id: 'earth', name: 'The Real World', desc: 'Win on the Earth map.', end: function (E, me, o) { return o.win && E.S.mapType === 'earth'; } },
    { id: 'pacifist', name: 'Peacemaker', desc: 'Win without ever declaring war on another nation.', end: function (E, me, o) { return o.win && !E.civ(me).warsStarted; } },
    { id: 'maps3', name: 'Cartographer', desc: 'Win on three different kinds of world.', end: function (E, me, o, H) { var k = {}; H.forEach(function (g) { if (g.win) k[g.map] = 1; }); return Object.keys(k).length >= 3; } },
    { id: 'games10', name: 'Old Hand', desc: 'Finish ten games.', end: function (E, me, o, H) { return H.length >= 10; } },
    { id: 'wonders5', name: 'Master Builder', desc: 'Own five wonders at once.', now: function (E, me) { return wondersOf(E, me) >= 5; } },
    { id: 'wonders12', name: 'Wonder of the World', desc: 'Own twelve wonders at once.', now: function (E, me) { return wondersOf(E, me) >= 12; } },
    { id: 'ancients', name: 'Keeper of Antiquity', desc: 'Own every Ancient and Classical wonder.', now: function (E, me) { var ws = Object.keys(B).filter(function (w) { return B[w].wonder && wonderEra(w) <= 1; }); return ws.every(function (w) { return E.hasWonder(me, w); }); } },
    { id: 'cities15', name: 'Empire Builder', desc: 'Hold fifteen cities at once.', now: function (E, me) { return E.citiesOf(me).length >= 15; } },
    { id: 'size20', name: 'Metropolis', desc: 'Grow a city to size 20.', now: function (E, me) { return E.citiesOf(me).some(function (c) { return c.size >= 20; }); } },
    { id: 'vassals2', name: 'Overlord', desc: 'Have two vassals at once.', now: function (E, me) { return E.vassalsOf(me).length >= 2; } },
    { id: 'monopoly2', name: 'Monopolist', desc: 'Hold two luxury monopolies at once.', now: function (E, me) { var n = 0, m = E.S.mono || {}; for (var r in m) if (m[r] === me) n++; return n >= 2; } },
    { id: 'artifacts4', name: 'Curator', desc: 'Display four artifacts.', now: function (E, me) { return (E.S.works || []).filter(function (w) { return w.k === 'artifact' && E.cityById(w.c) && E.cityById(w.c).civ === me; }).length >= 4; } },
    { id: 'religion', name: 'Prophet', desc: 'Found a religion.', now: function (E, me) { return (E.S.rels || []).some(function (r) { return r && r.founder === me; }); } },
    // one for each of the newest nations
    { id: 'n_maya', name: 'The Long Count Turns', desc: 'As the Maya, have six E-Groups.', now: function (E, me) { return asN(E, me, 'Maya') && nB(E, me, 'egroup') >= 6; } },
    { id: 'n_carthage', name: 'Mistress of the Western Sea', desc: 'As the Carthaginians, run six trade routes at once.', now: function (E, me) { return asN(E, me, 'Carthaginians') && nRoutes(E, me) >= 6; } },
    { id: 'n_vietnam', name: 'The Delta Holds', desc: 'Win as the Vietnamese without ever losing a city.', end: function (E, me, o) { return o.win && asN(E, me, 'Vietnamese') && !E.civ(me).lostC; } },
    { id: 'n_polynesia', name: 'Wayfinders', desc: 'As the Polynesians, have cities on four different landmasses.', now: function (E, me) { if (!asN(E, me, 'Polynesians')) return false; var k = {}; E.citiesOf(me).forEach(function (c) { k[E.tile(c.x, c.y).c] = 1; }); return Object.keys(k).length >= 4; } },
    { id: 'n_swahili', name: 'Lords of the Monsoon', desc: 'As the Swahili, run eight trade routes at once.', now: function (E, me) { return asN(E, me, 'Swahili') && nRoutes(E, me) >= 8; } },
    { id: 'n_hungary', name: 'The Raven King', desc: 'As the Hungarians, have three river cities of size 10 or more.', now: function (E, me) { return asN(E, me, 'Hungarians') && E.citiesOf(me).filter(function (c) { return c.size >= 10 && E.tile(c.x, c.y).river; }).length >= 3; } },
    { id: 'n_sweden', name: 'Nobel Laureates', desc: 'As the Swedes, gain six great people in one game.', now: function (E, me) { return asN(E, me, 'Swedes') && (E.S.chron || []).filter(function (e) { return e.type === 'great' && e.civ === me; }).length >= 6; } },
    { id: 'n_mapuche', name: 'Toqui of the Mal\u00f3n', desc: 'As the Mapuche, capture three cities.', now: function (E, me) { return asN(E, me, 'Mapuche') && (E.civ(me).tookC || 0) >= 3; } },
    { id: 'n_hittites', name: 'Great Kingdom of Hatti', desc: 'As the Hittites, rule ten cities.', now: function (E, me) { return asN(E, me, 'Hittites') && E.citiesOf(me).length >= 10; } },
    { id: 'n_venice', name: 'Queen of the Adriatic', desc: 'As the Venetians, hold 2,000 gold.', now: function (E, me) { return asN(E, me, 'Venetians') && E.civ(me).gold >= 2000; } },
    { id: 'n_kush', name: 'Pyramids of Mero\u00eb', desc: 'As the Kush, build five Nubian Pyramids.', now: function (E, me) { return asN(E, me, 'Kush') && nB(E, me, 'nubianpyramid') >= 5; } },
    { id: 'n_brazil', name: 'Carnival', desc: 'As the Brazilians, enjoy a golden age with four Samba Schools.', now: function (E, me) { return asN(E, me, 'Brazilians') && E.civ(me).golden > 0 && nB(E, me, 'sambaschool') >= 4; } },
    { id: 'meetall', name: 'Known World', desc: 'Meet every other nation in a game.', now: function (E, me) { var c = E.civ(me); return E.S.civs.filter(function (o) { return E.isNation(o) && o.id !== me; }).every(function (o) { return c.met[o.id]; }) && E.S.civs.filter(E.isNation).length > 2; } },
    { id: 'golden', name: 'Golden Age', desc: 'Enter a Golden Age.', now: function (E, me) { return E.civ(me).age === 'golden' || E.civ(me).age === 'heroic'; } },
    { id: 'unbowed', name: 'Unbowed', desc: 'Win without ever losing a city.', end: function (E, me, o) { return o.win && !E.civ(me).lostC; } },
    { id: 'blitz', name: 'Blitz', desc: 'Capture ten cities in one game.', now: function (E, me) { return (E.civ(me).tookC || 0) >= 10; } },
    { id: 'army', name: 'Grand Army', desc: 'Form a full army from three units.', now: function (E, me) { return E.unitsOf(me).some(function (u) { return u.corps === 2; }); } },
    { id: 'green', name: 'Green World', desc: 'Win a game that lasts past turn 250 with the climate no worse than its first stage.', end: function (E, me, o) { return o.win && E.S.turn > 250 && (E.S.cstage || 0) <= 1; } },
    { id: 'titanic', name: 'Titan', desc: 'Win on a Titanic world.', end: function (E, me, o) { return o.win && E.S.size === 'titanic'; } },
    { id: 'bigworld', name: 'Wide World', desc: 'Win on a Colossal or Titanic world.', end: function (E, me, o) { return o.win && (E.S.size === 'colossal' || E.S.size === 'titanic'); } },
    { id: 'fullhouse', name: 'Full House', desc: 'Win against 19 or more rivals.', end: function (E, me, o) { return o.win && E.S.civs.filter(function (k) { return E.isNation(k) && k.id !== me && !k.rebelOf; }).length >= 19; } },
    { id: 'mirror', name: 'Even Ground', desc: 'Win on a Mirrored world.', end: function (E, me, o) { return o.win && E.S.mapType === 'mirror'; } },
    { id: 'serpent', name: 'Head of the Serpent', desc: 'Win on a Serpent world.', end: function (E, me, o) { return o.win && E.S.mapType === 'serpent'; } },
    { id: 'iceage', name: 'Through the Ice', desc: 'Win on an Ice age world.', end: function (E, me, o) { return o.win && E.S.mapType === 'iceage'; } },
    { id: 'newworlds', name: 'New Horizons', desc: 'Win on four of the newer kinds of world (Lakeland, Serpent, Shattered lands, Mirrored, Hemispheres, Ice age, Islands and a continent).', end: function (E, me, o, H) { var nw = { lakes: 1, serpent: 1, shattered: 1, mirror: 1, hemispheres: 1, iceage: 1, islandcont: 1 }, k = {}; H.forEach(function (g) { if (g.win && nw[g.map]) k[g.map] = 1; }); return Object.keys(k).length >= 4; } },
    { id: 'elbows', name: 'Elbow Room', desc: 'Win a game where nations started 7 or fewer tiles apart.', end: function (E, me, o) { return o.win && E.S.gap && E.S.gap <= 7; } },
    { id: 'coalition', name: 'The World Against You', desc: 'Win after a coalition formed against you.', end: function (E, me, o) { return o.win && !!E.civ(me).coalVs; } },
    { id: 'word', name: 'True to Your Word', desc: 'Honour a defensive pact when your partner is attacked.', now: function (E, me) { return !!E.civ(me).honoured; } },
    { id: 'merchant', name: 'Merchant Prince', desc: 'Earn the most the world market will pay for your luxuries.', now: function (E, me) { return E.marketIncome && E.marketIncome(me) >= E.RULES_MARKET_CAP; } },
    { id: 'oldsoldier', name: 'Old Soldiers Never Die', desc: 'See one of your Great Generals retire.', now: function (E, me) { return (E.civ(me).ggRet || 0) >= 1; } },
    { id: 'launch', name: 'Liftoff', desc: 'Launch a spaceship.', now: function (E, me) { var sp = E.civ(me).ship; return !!(sp && sp.launched); } }
  ];
  var BY = {}; LIST.forEach(function (a) { BY[a.id] = a; });

  function unlock(id, nation) { var got = earned(); if (got[id]) return false; got[id] = { d: new Date().toISOString().slice(0, 10), n: nation }; save(ACH, got); return true; }
  /* during play: returns the achievements newly earned */
  function checkNow() {
    var E = Engine, S = E.S, cv = S && human(S); if (!cv || S.over || S.allAI) return [];
    var got = earned(), out = [];
    LIST.forEach(function (a) { if (a.now && !got[a.id]) { var ok = false; try { ok = a.now(E, cv.id); } catch (e) { } if (ok && unlock(a.id, cv.name)) out.push(a); } });
    return out;
  }
  /* when the game ends: record it in the Hall of Fame (once) and award end-of-game achievements */
  function finish() {
    var E = Engine, S = E.S, o = S.over, cv = human(S); if (!o || !cv) return { entry: null, fresh: [] };
    if (S.hofDone) return { entry: S.hofDone, fresh: [] };
    var nations = S.civs.filter(function (k) { return E.isNation(k); }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); });
    var entry = { d: new Date().toISOString().slice(0, 10), nation: cv.name, leader: cv.leader, color: cv.color, diff: E.diff().name, map: S.mapType, size: S.size || '', turn: S.turn, year: E.yearOf(S.turn),
      how: o.how, win: !!o.win, score: E.score(cv.id), rank: nations.indexOf(cv) + 1, of: nations.length, cities: E.citiesOf(cv.id).length, wonders: wondersOf(E, cv.id), seed: S.seed, mod: window.chronicleMods && chronicleMods().length ? chronicleMods().map(function (m) { return m.name; }).join(', ') : '' };
    try { entry.rid = keepReplay(E, S); } catch (e) { }
    var H = hof(); H.unshift(entry); if (H.length > MAX) H.length = MAX; save(HOF, H);
    S.hofDone = entry;
    var got = earned(), fresh = [];
    LIST.forEach(function (a) {
      if (got[a.id]) return; var ok = false;
      try { ok = a.end ? a.end(E, cv.id, o, H) : a.now(E, cv.id); } catch (e) { }
      if (ok && unlock(a.id, cv.name)) fresh.push(a);
    });
    return { entry: entry, fresh: fresh };
  }

  /* a finished game's world history (who owned what, every few turns), kept for the latest RP_MAX games */
  var RP = 'con.hofrp.', RP_MAX = 5;
  function keepReplay(E, S) {
    var snaps = (S.snaps || []).slice(); snaps.push({ t: S.turn, m: E.snapOwners() });
    while (snaps.length > 70) snaps = snaps.filter(function (s, i) { return i % 2 === 0 || i === snaps.length - 1; });
    var news = (S.chron || []).filter(function (e) { return /^(wonder|captured|elim|war|flip|space|religion|congress|moon|voyage)$/.test(e.type); }).map(function (e) { return [e.t, e.text]; }).slice(-160);
    var hu = S.civs.filter(function (k) { return k.human; })[0];
    var data = { title: hu ? 'The history of the ' + hu.name : null, w: S.w, h: S.h, band: S.topo === 'band', cols: S.civs.map(function (k) { return k.color; }), snaps: snaps.map(function (s) { return [s.t, s.m, E.yearOf(s.t)]; }), news: news };
    var str = JSON.stringify(data); if (str.length > 600000) return null;
    var rid = String(Date.now()); localStorage.setItem(RP + rid, str);
    // keep only the newest few replays
    var ks = []; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(RP) === 0) ks.push(k); }
    ks.sort().reverse().slice(RP_MAX).forEach(function (k) { localStorage.removeItem(k); });
    return rid;
  }
  function replayOf(rid) { try { return JSON.parse(localStorage.getItem(RP + rid) || 'null'); } catch (e) { return null; } }
  var MAPN = { continents: 'Continents', pangaea: 'One landmass', smallcont: 'Small continents', archipelago: 'Archipelago', terra: 'Old & New World', inland: 'Inland sea', highlands: 'Highlands', fractal: 'Fractal', earth: 'Earth', islands: 'Islands', lakes: 'Lakeland', serpent: 'Serpent', shattered: 'Shattered lands', mirror: 'Mirrored', hemispheres: 'Hemispheres', iceage: 'Ice age', islandcont: 'Islands and a continent' };
  var HOWN = { conquest: 'Conquest', culture: 'Culture', space: 'Space', diplomatic: 'Diplomatic', score: 'Score', defeat: 'Defeated' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function hofHtml(hl) {
    var H = hof();
    if (!H.length) return '<p style="color:var(--mute)">No games finished yet. Every game you finish, won or lost, is recorded here.</p>';
    var wins = H.filter(function (g) { return g.win; }).length, best = H.slice().sort(function (a, b) { return b.score - a.score; })[0];
    var h = '<div class="hofsum"><div><b>' + H.length + '</b><small>games</small></div><div><b>' + wins + '</b><small>victories</small></div><div><b>' + best.score + '</b><small>best score (' + esc(best.nation) + ')</small></div></div>';
    h += '<table class="hof"><thead><tr><th></th><th>Nation</th><th>Result</th><th>Difficulty</th><th>World</th><th class="r">Turn</th><th class="r">Score</th><th>Played</th><th></th></tr></thead><tbody>';
    H.forEach(function (g, i) {
      h += '<tr' + (hl && i === 0 ? ' class="hl"' : '') + '><td>' + (g === best ? '★' : '') + '</td><td><span class="sw" style="background:' + esc(g.color) + '"></span>' + esc(g.nation) + (g.mod ? ' <small style="color:var(--mute)" title="' + esc(g.mod) + '">(modded)</small>' : '') + '</td><td>' + (g.win ? '<b style="color:var(--gold)">' + esc(HOWN[g.how] || g.how) + ' victory</b>' : g.how === 'defeat' ? '<span style="color:#ff8a70">Defeated</span>' : esc(HOWN[g.how] || g.how) + ' (' + g.rank + ' of ' + g.of + ')') + '</td><td>' + esc(g.diff) + '</td><td>' + esc(MAPN[g.map] || g.map) + '</td><td class="r num">' + g.turn + ' <small style="color:var(--mute)">' + esc(g.year) + '</small></td><td class="r num">' + g.score + '</td><td style="color:var(--mute);font-size:13px">' + esc(g.d) + '</td><td>' + (g.rid && replayOf(g.rid) ? '<button class="btn" data-hofrp="' + esc(g.rid) + '" title="Watch how the world changed in this game">Watch</button>' : '') + '</td></tr>';
    });
    return h + '</tbody></table>';
  }
  function achHtml(fresh) {
    var got = earned(), n = Object.keys(got).filter(function (k) { return BY[k]; }).length, isNew = {};
    (fresh || []).forEach(function (a) { isNew[a.id] = 1; });
    return '<p style="margin:0 0 8px;color:var(--mute)">' + n + ' of ' + LIST.length + ' earned.</p><div class="achgrid">' + LIST.map(function (a) {
      var g = got[a.id];
      return '<div class="ach' + (g ? ' got' : '') + (isNew[a.id] ? ' new' : '') + '"><div class="medal">' + (g ? '★' : '☆') + '</div><div><b>' + esc(a.name) + '</b><small>' + esc(a.desc) + '</small>' + (g ? '<small class="when">' + esc(g.d) + (g.n ? ' · ' + esc(g.n) : '') + '</small>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  /* the player's story as a timeline */
  var DOT = { city: '#7ad07a', wonder: '#f0c860', war: '#ff7a5a', peace: '#8ac8ff', captured: '#ffb060', razed: '#ff5a4a', age: '#d8a0ff', golden: '#f0d070', great: '#ffd890', religion: '#c8a0ff', gov: '#a0c0d0', vassal: '#e0c080', artifact: '#d0b080', monopoly: '#e0a0d8', alliance: '#80d0c0', contact: '#a0a8b0', elim: '#909090', nwfound: '#80d090', space: '#a0d0ff', era: '#ffffff' };
  var LABEL = { city: 'City', wonder: 'Wonder', war: 'War', peace: 'Peace', captured: 'Conquest', razed: 'Ruin', age: 'Age', golden: 'Celebration', great: 'Great Person', religion: 'Faith', gov: 'Government', vassal: 'Vassals', artifact: 'Discovery', monopoly: 'Trade', alliance: 'Alliance', contact: 'First contact', elim: 'A nation falls', nwfound: 'Natural wonder', space: 'Space', era: 'New era' };
  function storyHtml(E) {
    var S = E.S, st = (S.story || []).slice();
    if (!st.length) return '<p style="color:var(--mute)">This game kept no story (it was started in an older version).</p>';
    // keep the story readable: every major moment, and a sample of the rest
    var major = { wonder: 1, war: 1, peace: 1, captured: 1, razed: 1, age: 1, religion: 1, vassal: 1, era: 1, elim: 1, space: 1, gov: 1, golden: 1 };
    if (st.length > 70) st = st.filter(function (e, i) { return major[e.type] || i % 3 === 0; });
    var h = '<div class="story">', lastEra = '';
    st.forEach(function (e) {
      if (e.type === 'era') lastEra = e.text;
      h += '<div class="sto' + (e.type === 'era' ? ' era' : '') + '"><span class="yr">' + esc(E.yearOf(e.t)) + '</span><i style="background:' + (DOT[e.type] || '#888') + '"></i><div><small>' + esc(LABEL[e.type] || e.type) + '</small>' + esc(e.text) + '</div></div>';
    });
    var o = S.over;
    if (o) h += '<div class="sto end"><span class="yr">' + esc(E.yearOf(S.turn)) + '</span><i style="background:' + (o.win ? '#f0c860' : '#ff7a5a') + '"></i><div><small>The end</small>' + (o.win ? 'Victory' : o.how === 'defeat' ? 'Defeat' : 'The age ended') + '.</div></div>';
    return h + '</div>';
  }
  return { LIST: LIST, checkNow: checkNow, finish: finish, replayOf: replayOf, hof: hof, earned: earned, hofHtml: hofHtml, achHtml: achHtml, storyHtml: storyHtml };
})();

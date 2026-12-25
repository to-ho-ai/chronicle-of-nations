  /* ---------- starting a prepared game (scenario, daily challenge, a map of yours) ---------- */
  function startPrepared(o, hello) {
    if (window.Sound) Sound.init();
    me = 0; sel = null;
    E.newGame(o);
    try { localStorage.setItem('con.played', '1'); } catch (e) { }
    enterGame();
    toast(hello || ('The ' + myCiv().name + ' begin their story in ' + E.yearOf(E.S.turn) + '.'), 'good');
    startHumanTurn();
  }
  function civIndex(name) { return R.CIVS.map(function (c) { return c.name; }).indexOf(name); }

  /* ---------- scenarios ---------- */
  function openScenarios() {
    function card(sc, i) {
        return '<div class="sccard"><b style="font-size:17px">' + esc(sc.name) + '</b><div style="color:var(--mute);font-size:13px">' + esc(R.ERAS[Math.min(R.ERAS.length - 1, sc.techEra != null ? sc.techEra : sc.era)]) + ' era \u00b7 ' + sc.turns + ' turns \u00b7 ' + sc.civs.length + ' nations</div>' +
          '<p style="margin:6px 0">' + esc(sc.blurb) + '</p><div class="lbl" style="margin-top:4px">Goals</div><ul style="margin:2px 0 8px;padding-left:18px">' + sc.goals.map(function (g) { return '<li>' + esc(g.text) + '</li>'; }).join('') + '</ul>' +
          '<div class="row" style="gap:8px;justify-content:flex-start;flex-wrap:wrap"><label>Lead <select data-scciv="' + i + '">' + sc.you.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select></label>' +
          '<button class="btn primary" data-scgo="' + i + '">Begin</button></div></div>';
    }
    var h = '<p style="margin-top:0;font-size:15px">Set starts, each with its own goals and a time limit. Meet every goal before time runs out to win.</p><div class="lbl">History</div><div class="scgrid">' +
      R.SCENARIOS.map(function (sc, i) { return sc.strange ? '' : card(sc, i); }).join('') + '</div><div class="lbl" style="margin-top:14px">Strange worlds</div><p style="margin:2px 0 8px;color:var(--mute)">Worlds with a twist: falling stars, walking dead, angry gods and rogue machines.</p><div class="scgrid">' +
      R.SCENARIOS.map(function (sc, i) { return sc.strange ? card(sc, i) : ''; }).join('') + '</div><p style="color:var(--mute);font-size:13px">The difficulty is the one chosen on the start screen (' + esc(R.DIFFICULTY[opt.difficulty] ? R.DIFFICULTY[opt.difficulty].name || opt.difficulty : opt.difficulty) + ').</p>';
    showModal('Scenarios', h);
    $('mbody').querySelectorAll('[data-scgo]').forEach(function (b) { b.onclick = function () {
      var sc = R.SCENARIOS[+b.dataset.scgo], who = $('mbody').querySelector('[data-scciv="' + b.dataset.scgo + '"]').value;
      closeModal();
      startPrepared({ civ: civIndex(who), rivals: sc.civs.length - 1, size: sc.size, difficulty: opt.difficulty, mapType: sc.map || 'earth', civs: sc.civs, scenario: sc, adv: { era: sc.era, cs: sc.twist === 'mars' ? 0 : 4 } },
        sc.name + ': ' + sc.goals.map(function (g) { return g.text.toLowerCase(); }).join(', ') + ', within ' + sc.turns + ' turns. Press Goals at the top to see how you are doing.');
      if (E.S.twist && E.S.twist.pick) choosePatronModal();
    }; });
  }
  /* the goals of the scenario or the standing in the daily challenge */
  function openGoals() {
    var S = E.S;
    if (S.scen) {
      var st = E.scenarioStatus(me);
      showModal(st.name, '<p style="margin-top:0;font-size:15px">' + st.left + ' turn' + (st.left === 1 ? '' : 's') + ' left (until ' + E.yearOf(st.until) + ').</p>' + st.goals.map(function (g) {
        var pct = Math.min(100, Math.round(g.have / g.n * 100));
        return '<div style="margin:8px 0"><div class="row"><span>' + (g.done ? '<b style="color:var(--food)">\u2713</b> ' : '') + esc(g.text) + '</span><span class="num">' + (g.k === 'keepcap' || g.k === 'wonder' || g.k === 'tech' || g.k === 'score' ? (g.done ? 'yes' : 'not yet') : g.have + ' / ' + g.n) + '</span></div><div class="pbar"><i style="width:' + pct + '%;background:' + (g.done ? 'var(--food)' : 'var(--gold)') + '"></i></div></div>';
      }).join('') + twistGoalsHtml() + '<div class="go"><button class="btn primary" data-close>Back to the game</button></div>');
      bindTwistGoals();
      return;
    }
    if (S.daily) {
      var rows = S.civs.filter(function (o) { return E.isNation(o) && o.alive; }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); });
      var rank = rows.map(function (o) { return o.id; }).indexOf(me) + 1;
      showModal('Daily challenge, ' + S.daily.date, '<p style="margin-top:0;font-size:15px">' + Math.max(0, S.daily.until - S.turn) + ' turns left. You are <b>' + ordinal(rank) + '</b> of ' + rows.length + ' with a score of <b>' + E.score(me) + '</b>.</p><table><tbody>' +
        rows.map(function (o, i) { return '<tr><td>' + (i + 1) + '</td><td><span class="sw" style="background:' + o.color + '"></span>' + (o.id === me ? '<b>You</b>' : esc(myCiv().met[o.id] ? o.name : 'An unknown nation')) + '</td><td class="r num">' + E.score(o.id) + '</td></tr>'; }).join('') + '</tbody></table><div class="go"><button class="btn primary" data-close>Back to the game</button></div>');
    }
  }

  /* ---------- world events ---------- */
  function openWorldEvent() {
    var w = E.wevStatus(me); if (!w) { toast('No contest is under way.'); return; }
    var rows = w.table.map(function (q, i) { var o = E.civ(q.civ); return '<tr><td>' + (i + 1) + '</td><td><span class="sw" style="background:' + o.color + '"></span>' + (q.civ === me ? '<b>You</b>' : q.known ? esc(o.name) : 'An unknown nation') + '</td><td class="r num">' + q.pts + '</td><td class="r num" style="color:var(--mute)">' + q.now + ' a turn</td></tr>'; }).join('');
    var h = '<p style="margin-top:0;font-size:15px">' + esc(w.name) + ': ' + esc(w.desc) + '</p><p>' + (w.open ? 'Opens in ' + (w.start - E.S.turn) + ' turns' : w.running ? 'Under way: ' + (w.end - E.S.turn) + ' turns left' : 'Closing') + '. The winner takes ' + esc(w.prize) + '; second place half the gold.</p>' +
      (rows ? '<table><thead><tr><th></th><th>Entrant</th><th class="r">Points</th><th class="r">Now</th></tr></thead><tbody>' + rows + '</tbody></table>' : '<p style="color:var(--mute)">No entrants yet.</p>') +
      '<div class="go">' + (w.entered ? '<span style="color:var(--food)">You have entered.</span>' : w.open ? '<button class="btn primary" id="weGo"' + (myCiv().gold < w.fee ? ' disabled title="Not enough gold"' : '') + '>Enter (' + w.fee + ' gold)</button>' : '<span style="color:var(--mute)">Entries have closed.</span>') + '<button class="btn" data-close>Close</button></div>';
    showModal(w.name, h);
    if ($('weGo')) $('weGo').onclick = function () { var r0 = E.enterEvent(me); if (r0.err) toast(r0.err, 'alert'); else { Sound.play('coin'); toast('You have entered ' + w.name + '.', 'good'); renderTop(); } openWorldEvent(); };
  }
  function wevAnnounce(e) {
    if (e.type !== 'wevent' || e.done || E.S.watch) return false;
    modalQueue.push(function () { openWorldEvent(); });
    return true;
  }
  /* ---------- the daily challenge ---------- */
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dailyLog() { try { return JSON.parse(localStorage.getItem('con.daily') || '{}') || {}; } catch (e) { return {}; } }
  function openDaily() {
    var day = todayStr(), d = E.dailySetup(day), log = dailyLog(), mine = log[day];
    var past = Object.keys(log).sort().reverse().slice(0, 10);
    var h = '<p style="margin-top:0;font-size:15px">Everyone gets the same world today: the same map, the same nations, the same start. The game runs ' + R.DAILY.turns + ' turns at the quick pace; then your score and your rank among the nations are your result.</p>' +
      '<div class="sccard"><b style="font-size:17px">' + esc(day) + '</b><div style="margin:6px 0">You lead the <b>' + esc(R.CIVS[d.civ].name) + '</b> under ' + esc(R.CIVS[d.civ].leader) + ' on a ' + esc(d.size) + ' ' + esc(d.mapType) + ' world, with ' + d.rivals + ' rivals, at Prince.</div>' +
      (mine ? '<div>Your best today: <b>' + mine.score + '</b> (' + ordinal(mine.rank) + ' of ' + mine.of + (mine.tries > 1 ? ', ' + mine.tries + ' tries' : '') + ').</div>' : '<div style="color:var(--mute)">You have not played today\u2019s challenge yet.</div>') +
      '<div class="go" style="justify-content:flex-start"><button class="btn primary" id="dlGo">' + (mine ? 'Try again' : 'Begin') + '</button></div></div>' +
      (past.length ? '<div class="lbl" style="margin-top:12px">Your recent results</div><table><thead><tr><th>Day</th><th>Nation</th><th class="r">Score</th><th class="r">Rank</th></tr></thead><tbody>' + past.map(function (k) { var r = log[k]; return '<tr><td>' + esc(k) + '</td><td>' + esc(r.civ) + '</td><td class="r num">' + r.score + '</td><td class="r num">' + ordinal(r.rank) + ' of ' + r.of + '</td></tr>'; }).join('') + '</tbody></table>' : '');
    showModal('Challenges', h.replace('<div class="sccard">', '<div class="lbl">Today</div><div class="sccard">') + weeklyCard() + practiceCards());
    wirePractice();
    $('wkGo').onclick = startWeekly;
    $('dlGo').onclick = function () {
      closeModal();
      if (window.Sound) Sound.init();
      me = 0; sel = null;
      E.withSeededRandom(d.seed, function () { E.newGame({ civ: d.civ, rivals: d.rivals, size: d.size, difficulty: d.difficulty, mapType: d.mapType, seed: d.seed, adv: { turns: R.DAILY.pace }, daily: day }); });
      enterGame();
      toast('Daily challenge ' + day + ': lead the ' + myCiv().name + ' for ' + R.DAILY.turns + ' turns and finish with the highest score you can.', 'good');
      startHumanTurn();
    };
  }
  /* the weekly challenge: a full game on a world shared by everyone that week */
  function weeklyLog() { try { return JSON.parse(localStorage.getItem('con.weekly') || '{}') || {}; } catch (e) { return {}; } }
  function weeklyCard() {
    var wk = E.weekKey(new Date()), d = E.weeklySetup(wk), mine = weeklyLog()[wk];
    return '<div class="sccard" style="margin-top:12px"><b style="font-size:17px">This week: ' + esc(wk) + '</b><div style="margin:6px 0">A full game: the <b>' + esc(R.CIVS[d.civ].name) + '</b> on a ' + esc(d.size) + ' ' + esc(d.mapType) + ' world with ' + d.rivals + ' rivals, at ' + esc((R.DIFFICULTY[d.difficulty] || {}).name || d.difficulty) + '. Play it to the end; your best result of the week is kept.</div>' +
      (mine ? '<div>Your best this week: <b>' + mine.score + '</b>' + (mine.won ? ', a ' + esc(mine.how) + ' victory' : '') + ' in ' + esc(mine.year) + '.</div>' : '<div style="color:var(--mute)">Not played yet this week.</div>') +
      '<div class="go" style="justify-content:flex-start"><button class="btn primary" id="wkGo">' + (mine ? 'Play again' : 'Begin') + '</button></div></div>';
  }
  function startWeekly() {
    var wk = E.weekKey(new Date()), d = E.weeklySetup(wk);
    closeModal(); if (window.Sound) Sound.init(); me = 0; sel = null;
    E.withSeededRandom(d.seed, function () { E.newGame({ civ: d.civ, rivals: d.rivals, size: d.size, difficulty: d.difficulty, mapType: d.mapType, seed: d.seed, adv: { turns: R.WEEKLY.pace }, weekly: wk }); });
    enterGame(); toast('Weekly challenge ' + wk + ': lead the ' + myCiv().name + ' to victory.', 'good'); startHumanTurn();
  }
  function recordWeekly() {
    var S = E.S; if (!S.weekly) return null;
    var o = S.over || {}, res = { score: E.score(me), won: !!o.win, how: o.how || 'unfinished', year: E.yearOf(S.turn), civ: myCiv().name };
    var log = weeklyLog(), old = log[S.weekly.week];
    if (!old || (res.won && !old.won) || (res.won === old.won && res.score > old.score)) log[S.weekly.week] = res;
    try { localStorage.setItem('con.weekly', JSON.stringify(log)); } catch (e) { }
    return log[S.weekly.week];
  }
  /* called when a daily game ends: keep the best result of the day */
  function recordDaily() {
    var S = E.S; if (!S.daily) return null;
    var rows = S.civs.filter(function (o) { return E.isNation(o); }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); });
    var res = { score: E.score(me), rank: rows.map(function (o) { return o.id; }).indexOf(me) + 1, of: rows.length, civ: myCiv().name, turn: S.turn };
    var log = dailyLog(), old = log[S.daily.date];
    res.tries = (old ? old.tries || 1 : 0) + 1;
    if (!old || res.score > old.score) log[S.daily.date] = res; else old.tries = res.tries;
    try { localStorage.setItem('con.daily', JSON.stringify(log)); } catch (e) { }
    return log[S.daily.date];
  }

  /* ---------- the map editor ----------
     Paint terrain, rivers and resources, place starting positions, then save the map, export it as a file, or play
     it. Left button paints, right button (or the arrow keys) moves the map, the wheel zooms. */
  var ED = { tool: 'grass', size: 1, res: 'wheat', undo: [], name: 'My map', stroke: null, slot: 0, csize: 3, nw: Object.keys(R.NATURAL)[0] };
  var ED_TERRAIN = ['ocean', 'grass', 'plains', 'desert', 'tundra', 'forest', 'jungle', 'swamp', 'hills', 'mountains', 'glacier'];
  function savedMaps() { try { return JSON.parse(localStorage.getItem('con.maps') || '[]') || []; } catch (e) { return []; } }
  function storeMaps(l) { try { localStorage.setItem('con.maps', JSON.stringify(l)); return true; } catch (e) { toast('Browser storage is full: export the map as a file instead.', 'alert'); return false; } }
  function blankMap(w, h, fill) { return { v: 1, name: 'My map', w: w, h: h, t: new Array(w * h + 1).join(fill === 'grass' ? 'g' : 'o'), r: new Array(w * h + 1).join('0'), sp: { 0: '' }, starts: [] }; }
  function openEditorMenu() {
    var maps = savedMaps();
    var h = '<div class="sccard"><b>A new map</b><div class="row" style="gap:8px;justify-content:flex-start;flex-wrap:wrap;margin-top:6px">' +
      '<label>Size <select id="edSize"><option value="44x30">Small (44 \u00d7 30)</option><option value="58x38" selected>Standard (58 \u00d7 38)</option><option value="72x46">Large (72 \u00d7 46)</option><option value="96x62">Huge (96 \u00d7 62)</option></select></label>' +
      '<label>Start from <select id="edFrom"><option value="ocean">Open ocean</option><option value="grass">All grassland</option><option value="continents">A random world: continents</option><option value="pangaea">A random world: pangaea</option><option value="archipelago">A random world: archipelago</option><option value="fractal">A random world: fractal</option></select></label>' +
      '<button class="btn primary" id="edNew">Create</button></div></div>' +
      '<div class="lbl" style="margin-top:12px">Your maps</div>' + (maps.length ? '<table><tbody>' + maps.map(function (m, i) { return '<tr><td><b>' + esc(m.name) + '</b> <span style="color:var(--mute)">' + m.w + ' \u00d7 ' + m.h + ', ' + (m.starts || []).length + ' starts</span></td><td style="text-align:right;white-space:nowrap"><button class="btn" data-edplay="' + i + '">Play</button> <button class="btn" data-edopen="' + i + '">Edit</button> <button class="btn" data-eddel="' + i + '">Delete</button></td></tr>'; }).join('') + '</tbody></table>' : '<p style="color:var(--mute)">None yet.</p>') +
      '<div class="go" style="justify-content:flex-start"><button class="btn" id="edImport">Open a map file\u2026</button></div>';
    showModal('Map editor', h);
    $('edNew').onclick = function () {
      var wh = $('edSize').value.split('x').map(Number), from = $('edFrom').value, m;
      if (from === 'ocean' || from === 'grass') m = blankMap(wh[0], wh[1], from);
      else {
        var key = { 44: 'small', 58: 'standard', 72: 'large', 96: 'huge' }[wh[0]] || 'standard';
        E.newGame({ civ: 0, rivals: 1, size: key, mapType: from, allAI: true, adv: { shape: 'flat', nw: 'none', huts: 'none' } });
        m = E.mapFromState('My map'); m.starts = [];
      }
      closeModal(); editMap(m);
    };
    $('mbody').querySelectorAll('[data-edopen]').forEach(function (b) { b.onclick = function () { closeModal(); editMap(savedMaps()[+b.dataset.edopen]); }; });
    $('mbody').querySelectorAll('[data-edplay]').forEach(function (b) { b.onclick = function () { closeModal(); playMapDialog(savedMaps()[+b.dataset.edplay]); }; });
    $('mbody').querySelectorAll('[data-eddel]').forEach(function (b) { b.onclick = function () { var l = savedMaps(); l.splice(+b.dataset.eddel, 1); storeMaps(l); openEditorMenu(); }; });
    $('edImport').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.chronmap,.json';
      inp.onchange = function () { var f = inp.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { try { var m = JSON.parse(rd.result); if (!m.t || !m.w || !m.h || m.t.length !== m.w * m.h) throw new Error('not a map'); closeModal(); editMap(m); } catch (e) { toast('That file is not a Chronicle of Nations map.', 'alert'); } }; rd.readAsText(f); };
      inp.click();
    };
  }
  function editMap(m) {
    if (window.Sound) Sound.init();
    ED.name = m.name || 'My map'; ED.undo = []; ED.map0 = m;
    var mm = JSON.parse(JSON.stringify(m)); if (mm.sp && mm.sp[0] === '') delete mm.sp[0];
    var extras = { cities: mm.cities || [], cs: mm.cs || [], camps: mm.camps || [], nw: mm.nw || {}, startCivs: mm.startCivs || [], scen: mm.scen || null };
    delete mm.cities; delete mm.cs; delete mm.camps; delete mm.nw; delete mm.startCivs; delete mm.scen;
    mm.sp = mm.sp || {};
    var hasRes = Object.keys(mm.sp).length > 0;
    // two placeholder nations (needed by the game, never shown) stand on fixed spots so even an all-ocean map works
    E.newGame({ civ: 0, rivals: 1, size: 'small', map: Object.assign({}, mm, { sp: hasRes ? mm.sp : { 0: 'none' }, starts: [[0, 0], [1, 0]], keepOrder: true }), allAI: true, adv: { nw: 'none', huts: 'none', cs: 0, barbs: 'none' } });
    var S = E.S;
    S.units = []; S.cities = []; S.camps = []; S.digs = {}; S.nws = []; S.edit = 1; S.edStarts = (m.starts || []).map(function (p) { return p.slice(); });
    S.tiles.forEach(function (t) { t.own = -1; t.hut = 0; t.camp = 0; delete t.cove; delete t.nw; if (!hasRes) t.sp = null; });
    S.civs.forEach(function (c) { if (c.explored) c.explored = null; });
    S.edCities = extras.cities; S.edCS = extras.cs; S.edStartCivs = extras.startCivs; S.edScen = extras.scen;
    Object.keys(extras.nw).forEach(function (i) { var t0 = S.tiles[E.idx(+i % m.w, Math.floor(+i / m.w))]; if (t0) { t0.nw = extras.nw[i]; S.nws.push({ k: t0.nw, x: +i % m.w, y: Math.floor(+i / m.w) }); } });
    extras.camps.forEach(function (i) { var t0 = S.tiles[E.idx(i % m.w, Math.floor(i / m.w))]; if (t0) t0.camp = 1; });
    if (E.reindex) E.reindex();
    me = 0; sel = null; started = true; overShown = false; queue = []; modalQueue = [];
    $('start').hidden = true; $('top').hidden = true; $('panel').hidden = true; $('right').hidden = true; $('toasts').innerHTML = '';
    document.body.classList.add('editing');
    view.z = 0.9; centerOn(Math.floor(S.w / 2), Math.floor(S.h / 2), true);
    updateVis(); Render.setGroundCache(true); renderEditor(); dirty = miniDirty = true;
  }
  function editing() { return !!(E.S && E.S.edit && started); }
  function renderEditor() {
    var p = $('edPanel'); if (!editing()) { p.hidden = true; return; }
    p.hidden = false;
    var land = E.S.tiles.filter(function (t) { return t.t !== 'ocean'; }).length, n = E.S.tiles.length;
    var resKeys = Object.keys(R.SPECIALS).sort(function (a, b) { return R.SPECIALS[a].name.localeCompare(R.SPECIALS[b].name); });
    p.innerHTML = '<div class="row" style="gap:6px"><input id="edName" value="' + esc(ED.name) + '" style="flex:1;font:600 15px inherit;background:#151a18;color:var(--ink);border:1px solid var(--line);border-radius:7px;padding:4px 7px"></div>' +
      '<div class="lbl">Terrain</div><div class="edgrid">' + ED_TERRAIN.map(function (k) { return '<button class="edtool' + (ED.tool === k ? ' on' : '') + '" data-edt="' + k + '"><i style="background:' + edColor(k) + '"></i>' + R.TERRAIN[k].name + '</button>'; }).join('') + '</div>' +
      '<div class="lbl">Features</div><div class="edgrid">' +
      [['river', 'River'], ['unriver', 'Remove river'], ['res', 'Resource'], ['unres', 'Remove resource']].map(function (q) { return '<button class="edtool' + (ED.tool === q[0] ? ' on' : '') + '" data-edt="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' +
      '<div class="lbl">Places</div><div class="edgrid">' +
      [['start', 'Start position'], ['city', 'City'], ['citystate', 'City-state'], ['camp', 'Barbarian camp'], ['nwonder', 'Natural wonder'], ['erase', 'Remove a place']].map(function (q) { return '<button class="edtool' + (ED.tool === q[0] ? ' on' : '') + '" data-edt="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' +
      (ED.tool === 'city' ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px"><label>For <select id="edSlot">' + (E.S.edStarts.length ? E.S.edStarts.map(function (p0, i) { return '<option value="' + i + '"' + (ED.slot === i ? ' selected' : '') + '>start ' + (i + 1) + (E.S.edStartCivs[i] ? ' (' + esc(E.S.edStartCivs[i]) + ')' : '') + '</option>'; }).join('') : '<option value="">place a start first</option>') + '</select></label><label>Size <select id="edCSize">' + [1, 3, 5, 8, 12].map(function (n0) { return '<option' + (ED.csize === n0 ? ' selected' : '') + '>' + n0 + '</option>'; }).join('') + '</select></label></div>' : '') +
      (ED.tool === 'nwonder' ? '<label style="display:flex;gap:6px;margin-top:5px">Wonder <select id="edNw">' + Object.keys(R.NATURAL).map(function (k) { return '<option value="' + k + '"' + (ED.nw === k ? ' selected' : '') + '>' + esc(R.NATURAL[k].name) + '</option>'; }).join('') + '</select></label>' : '') +
      edStartsHtml() + edScenHtml() +
      '<label style="display:flex;gap:6px;align-items:center;margin-top:4px">Resource <select id="edRes">' + resKeys.map(function (k) { return '<option value="' + k + '"' + (ED.res === k ? ' selected' : '') + '>' + esc(R.SPECIALS[k].name) + '</option>'; }).join('') + '</select></label>' +
      '<div class="lbl">Brush</div><div class="seg">' + [1, 2, 3].map(function (s) { return '<button data-eds="' + s + '"' + (ED.size === s ? ' class="on"' : '') + '>' + (s * 2 - 1) + '\u00d7' + (s * 2 - 1) + '</button>'; }).join('') + '</div>' +
      '<div style="font-size:12.5px;color:var(--mute);margin:8px 0">' + E.S.w + ' \u00d7 ' + E.S.h + ' \u00b7 ' + Math.round(land / n * 100) + '% land \u00b7 ' + (E.S.edStarts || []).length + ' start positions' + ((E.S.edStarts || []).length < 2 ? ' (place at least 2, or the game chooses)' : '') + '<br>Left button paints \u00b7 right button drags the map \u00b7 Ctrl+Z undoes</div>' +
      '<div class="go" style="margin:0;justify-content:flex-start;flex-wrap:wrap;gap:6px"><button class="btn" id="edUndo"' + (ED.undo.length ? '' : ' disabled') + '>Undo</button><button class="btn primary" id="edSave">Save</button><button class="btn" id="edExport">Export file</button><button class="btn" id="edPlay">Play this map</button><button class="btn" id="edQuit">Leave</button></div>';
    p.querySelectorAll('[data-edt]').forEach(function (b) { b.onclick = function () { ED.tool = b.dataset.edt; renderEditor(); }; });
    p.querySelectorAll('[data-eds]').forEach(function (b) { b.onclick = function () { ED.size = +b.dataset.eds; renderEditor(); }; });
    $('edRes').onchange = function () { ED.res = this.value; ED.tool = 'res'; renderEditor(); };
    if ($('edSlot')) $('edSlot').onchange = function () { ED.slot = +this.value; };
    if ($('edCSize')) $('edCSize').onchange = function () { ED.csize = +this.value; };
    if ($('edNw')) $('edNw').onchange = function () { ED.nw = this.value; };
    p.querySelectorAll('[data-edsc]').forEach(function (s0) { s0.onchange = function () { E.S.edStartCivs[+s0.dataset.edsc] = s0.value || null; renderEditor(); }; });
    bindScenEditor(p);
    $('edName').oninput = function () { ED.name = this.value || 'My map'; };
    $('edUndo').onclick = edUndo;
    $('edSave').onclick = function () {
      var m = E.mapFromState(ED.name); var l = savedMaps(), at = -1;
      l.forEach(function (q, i) { if (q.name === m.name) at = i; });
      if (at >= 0) l[at] = m; else l.push(m);
      if (storeMaps(l)) toast('Saved \u201c' + m.name + '\u201d. Find it under Map editor on the start screen.', 'good');
    };
    $('edExport').onclick = function () {
      var m = E.mapFromState(ED.name), blob = new Blob([JSON.stringify(m)], { type: 'application/json' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = (ED.name.replace(/[^A-Za-z0-9 _-]/g, '') || 'map') + '.chronmap'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };
    $('edPlay').onclick = function () { playMapDialog(E.mapFromState(ED.name)); };
    $('edQuit').onclick = function () { leaveEditor(); };
  }
  function edStartsHtml() {
    var st = E.S.edStarts || []; if (!st.length) return '';
    return '<div class="lbl">Nations at the starts</div>' + st.map(function (p0, i) {
      return '<label style="display:flex;gap:6px;align-items:center;margin:2px 0">Start ' + (i + 1) + ' <select data-edsc="' + i + '" style="flex:1"><option value="">any nation</option>' + R.CIVS.map(function (c) { return '<option' + (E.S.edStartCivs[i] === c.name ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>';
    }).join('');
  }
  var GOAL_KINDS = { cities: 'Rule N cities', wonders: 'Build N world wonders', wonder: 'Build a wonder', routes: 'Run N trade routes', gold: 'Hold N gold', capitals: 'Hold N enemy capitals', overseas: 'Hold N cities overseas', allies: 'Have N allies', tech: 'Discover a technology', keepcap: 'Keep your capital', score: 'Lead the world at the end' };
  function goalText(g) {
    var n = g.n || 1;
    return g.k === 'cities' ? 'Rule ' + n + ' cities' : g.k === 'wonders' ? 'Build ' + n + ' world wonders' : g.k === 'wonder' ? 'Build ' + ((B[g.w] || {}).name || 'a wonder') : g.k === 'routes' ? 'Run ' + n + ' trade routes' :
      g.k === 'gold' ? 'Hold ' + n + ' gold' : g.k === 'capitals' ? 'Hold ' + n + ' enemy capital' + (n > 1 ? 's' : '') : g.k === 'overseas' ? 'Hold ' + n + ' cities beyond your home continent' : g.k === 'allies' ? 'Have ' + n + ' allies (nations or city-states)' :
      g.k === 'tech' ? 'Discover ' + ((E.TECH[g.w] || {}).name || 'a technology') : g.k === 'keepcap' ? 'Keep your own capital' : 'Lead the world when time runs out';
  }
  function edScenHtml() {
    var sc = E.S.edScen;
    var h = '<div class="lbl">Scenario</div><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="edScOn"' + (sc ? ' checked' : '') + '> Give this map goals and a time limit</label>';
    if (!sc) return h;
    var wonders = Object.keys(B).filter(function (k) { return B[k].wonder; }), techs = R.TECHS;
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:5px 0"><label>Turns <input id="edScT" type="number" min="20" max="400" value="' + sc.turns + '" style="width:62px"></label><label>Starting era <select id="edScE">' + [0, 1, 2, 3].map(function (e0) { return '<option value="' + e0 + '"' + (sc.era === e0 ? ' selected' : '') + '>' + esc(R.ERAS[e0]) + '</option>'; }).join('') + '</select></label></div>' +
      '<textarea id="edScB" rows="2" placeholder="A line to set the scene" style="width:100%;font:13px inherit;background:#151a18;color:var(--ink);border:1px solid var(--line);border-radius:6px">' + esc(sc.blurb || '') + '</textarea>';
    h += sc.goals.map(function (g, i) {
      var needN = ['cities', 'wonders', 'routes', 'gold', 'capitals', 'overseas', 'allies'].indexOf(g.k) >= 0;
      return '<div style="display:flex;gap:4px;align-items:center;margin:3px 0"><select data-gk="' + i + '" style="flex:1">' + Object.keys(GOAL_KINDS).map(function (k) { return '<option value="' + k + '"' + (g.k === k ? ' selected' : '') + '>' + GOAL_KINDS[k] + '</option>'; }).join('') + '</select>' +
        (needN ? '<input data-gn="' + i + '" type="number" min="1" max="5000" value="' + (g.n || 1) + '" style="width:56px">' : '') +
        (g.k === 'wonder' ? '<select data-gw="' + i + '" style="max-width:110px">' + wonders.map(function (k) { return '<option value="' + k + '"' + (g.w === k ? ' selected' : '') + '>' + esc(B[k].name) + '</option>'; }).join('') + '</select>' : '') +
        (g.k === 'tech' ? '<select data-gw="' + i + '" style="max-width:110px">' + techs.map(function (t) { return '<option value="' + t.id + '"' + (g.w === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select>' : '') +
        '<button class="btn" data-gx="' + i + '" style="min-height:26px;padding:0 7px">\u00d7</button></div>';
    }).join('') + '<button class="btn" id="edScAdd" style="margin-top:3px">Add a goal</button>';
    return h;
  }
  function bindScenEditor(p) {
    var S = E.S;
    $('edScOn').onchange = function () { S.edScen = this.checked ? { turns: 150, era: 0, blurb: '', goals: [{ k: 'cities', n: 8, text: 'Rule 8 cities' }] } : null; renderEditor(); };
    if (!S.edScen) return;
    var sc = S.edScen, fix = function () { sc.goals.forEach(function (g) { g.text = goalText(g); }); };
    $('edScT').onchange = function () { sc.turns = Math.max(20, Math.min(400, +this.value || 150)); };
    $('edScE').onchange = function () { sc.era = +this.value; };
    $('edScB').oninput = function () { sc.blurb = this.value; };
    p.querySelectorAll('[data-gk]').forEach(function (s0) { s0.onchange = function () { var g = sc.goals[+s0.dataset.gk]; g.k = s0.value; g.n = g.n || 1; if (g.k === 'wonder') g.w = 'pyramids'; if (g.k === 'tech') g.w = R.TECHS[R.TECHS.length - 1].id; fix(); renderEditor(); }; });
    p.querySelectorAll('[data-gn]').forEach(function (s0) { s0.onchange = function () { sc.goals[+s0.dataset.gn].n = Math.max(1, +s0.value || 1); fix(); }; });
    p.querySelectorAll('[data-gw]').forEach(function (s0) { s0.onchange = function () { sc.goals[+s0.dataset.gw].w = s0.value; fix(); }; });
    p.querySelectorAll('[data-gx]').forEach(function (b0) { b0.onclick = function () { sc.goals.splice(+b0.dataset.gx, 1); renderEditor(); }; });
    $('edScAdd').onclick = function () { sc.goals.push({ k: 'wonders', n: 2 }); fix(); renderEditor(); };
  }
  function edColor(k) { return ({ ocean: '#2d6a9a', grass: '#5d9a3a', plains: '#a8a048', desert: '#e0c888', tundra: '#a0a890', forest: '#2f6a2f', jungle: '#2f7a40', swamp: '#4a6a50', hills: '#8a7a4a', mountains: '#8a8a8a', glacier: '#e8f0f4' })[k] || '#888'; }
  function leaveEditor() { if (E.S) E.S.edit = 0; document.body.classList.remove('editing'); $('edPanel').hidden = true; backToStart(); }
  function edTiles(x, y) {
    var out = [], r = ED.size - 1;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) if (E.inb(x + dx, y + dy)) out.push([x + dx, y + dy]);
    return out;
  }
  function edPaint(t) {
    var S = E.S, x = t[0], y = t[1]; if (!E.inb(x, y)) return;
    var st = ED.stroke; if (!st) return;
    function keep(i) { if (!(i in st.before)) st.before[i] = JSON.stringify(S.tiles[i]); }
    if (['city', 'citystate', 'camp', 'nwonder', 'erase'].indexOf(ED.tool) >= 0) {
      if (st.didPlace) return; st.didPlace = 1;
      st.places0 = st.places0 || JSON.stringify({ c: S.edCities, cs: S.edCS }); var i0 = E.idx(x, y); keep(i0);
      var tl = S.tiles[i0], land = tl.t !== 'ocean';
      var rmPlace = function () {
        S.edCities = S.edCities.filter(function (q) { return q.x !== x || q.y !== y; }); S.edCS = S.edCS.filter(function (q) { return q[0] !== x || q[1] !== y; });
        tl.camp = 0; if (tl.nw) { S.nws = S.nws.filter(function (w) { return w.x !== x || w.y !== y; }); delete tl.nw; }
      };
      if (ED.tool === 'erase') { rmPlace(); }
      else if (ED.tool === 'nwonder') { var N = R.NATURAL[ED.nw || Object.keys(R.NATURAL)[0]]; if ((N.kind === 'water') !== !land) { toast(N.name + (N.kind === 'water' ? ' goes in the sea.' : ' goes on land.'), 'alert'); return; } rmPlace(); tl.nw = ED.nw || Object.keys(R.NATURAL)[0]; S.nws.push({ k: tl.nw, x: x, y: y }); }
      else if (!land) { toast('That goes on land.', 'alert'); return; }
      else if (ED.tool === 'camp') { rmPlace(); tl.camp = 1; }
      else if (ED.tool === 'citystate') { rmPlace(); S.edCS.push([x, y]); }
      else if (ED.tool === 'city') {
        if (!S.edStarts.length || ED.slot == null || !S.edStarts[ED.slot]) { toast('Place a start position first: a city belongs to the nation at one of the starts.', 'alert'); return; }
        rmPlace(); S.edCities.push({ x: x, y: y, slot: ED.slot, size: ED.csize || 3 });
      }
      st.dirty = true; dirty = miniDirty = true; return;
    }
    if (ED.tool === 'start') {
      if (st.didStart) return; st.didStart = 1;
      st.starts0 = st.starts0 || JSON.stringify(S.edStarts); st.places0 = st.places0 || JSON.stringify({ c: S.edCities, cs: S.edCS, sc: S.edStartCivs });
      var k = S.edStarts.findIndex(function (p) { return p[0] === x && p[1] === y; });
      if (k >= 0) {
        S.edStarts.splice(k, 1); S.edStartCivs.splice(k, 1);
        S.edCities = S.edCities.filter(function (q) { return q.slot !== k; }).map(function (q) { if (q.slot > k) q.slot--; return q; });
      }
      else if (E.tile(x, y).t === 'ocean') toast('A start must be on land.', 'alert');
      else if (S.edStarts.length >= 16) toast('Sixteen starts at most.', 'alert');
      else S.edStarts.push([x, y]);
    } else edTiles(x, y).forEach(function (p) {
      var i = E.idx(p[0], p[1]), tl = S.tiles[i]; keep(i);
      if (ED_TERRAIN.indexOf(ED.tool) >= 0) { tl.t = ED.tool; if (ED.tool === 'ocean') { tl.river = 0; tl.sp = null; } else if (tl.sp && R.SPECIALS[tl.sp] && R.SPECIALS[tl.sp].on && R.SPECIALS[tl.sp].on.indexOf(tl.t) < 0) tl.sp = null; }
      else if (ED.tool === 'river') { if (tl.t !== 'ocean') tl.river = 1; }
      else if (ED.tool === 'unriver') tl.river = 0;
      else if (ED.tool === 'res') { if (p[0] === x && p[1] === y) tl.sp = ED.res; }
      else if (ED.tool === 'unres') tl.sp = null;
    });
    st.dirty = true; dirty = miniDirty = true;
  }
  function edStrokeStart(t) { ED.stroke = { before: {} }; edPaint(t); }
  function edStrokeEnd() {
    var st = ED.stroke; ED.stroke = null; if (!st) return;
    if (Object.keys(st.before).length || st.starts0 || st.places0) { ED.undo.push(st); if (ED.undo.length > 40) ED.undo.shift(); }
    if (E.editRefresh) E.editRefresh();
    Render.setGroundCache(true); dirty = miniDirty = true; renderEditor();
  }
  function edUndo() {
    var st = ED.undo.pop(); if (!st) return;
    for (var i in st.before) E.S.tiles[+i] = JSON.parse(st.before[i]);
    if (st.starts0) E.S.edStarts = JSON.parse(st.starts0);
    if (st.places0) { var pl = JSON.parse(st.places0); E.S.edCities = pl.c; E.S.edCS = pl.cs; if (pl.sc) E.S.edStartCivs = pl.sc; E.S.nws = []; E.S.tiles.forEach(function (t0, i) { if (t0.nw) E.S.nws.push({ k: t0.nw, x: E.xOf(i), y: E.yOf(i) }); }); }
    if (E.editRefresh) E.editRefresh();
    Render.setGroundCache(true); dirty = miniDirty = true; renderEditor();
  }
  function playMapDialog(m) {
    var n = (m.starts || []).length, maxR = Math.max(1, Math.min(11, (n || 8) - 1));
    var set = (m.startCivs || []).filter(function (x0) { return x0; }), choices = set.length ? set : R.CIVS.map(function (c) { return c.name; });
    showModal('Play \u201c' + (m.name || 'this map') + '\u201d', '<p style="margin-top:0">' + (n >= 2 ? 'The map has ' + n + ' start positions; nations are placed on them at random.' : 'The map has no start positions, so the game chooses good sites.') + '</p>' +
      (m.scen ? '<div class="sccard" style="margin-bottom:8px"><b>A scenario</b>' + (m.scen.blurb ? '<div style="margin:4px 0">' + esc(m.scen.blurb) + '</div>' : '') + '<div style="color:var(--mute)">' + m.scen.turns + ' turns, from the ' + esc(R.ERAS[m.scen.era || 0]) + ' era. Goals:</div><ul style="margin:2px 0;padding-left:18px">' + m.scen.goals.map(function (g) { return '<li>' + esc(g.text || goalText(g)) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="row" style="gap:10px;justify-content:flex-start;flex-wrap:wrap"><label>Nation <select id="pmCiv">' + choices.map(function (nm0) { var i = civIndex(nm0); return '<option value="' + i + '"' + (i === opt.civ ? ' selected' : '') + '>' + esc(nm0) + '</option>'; }).join('') + '</select></label>' +
      '<label>Rivals <select id="pmRiv">' + Array.from({ length: maxR }, function (_, i) { return '<option' + (i + 1 === Math.min(maxR, 4) ? ' selected' : '') + '>' + (i + 1) + '</option>'; }).join('') + '</select></label>' +
      '<label>Difficulty <select id="pmDif">' + Object.keys(R.DIFFICULTY).map(function (k) { return '<option value="' + k + '"' + (k === opt.difficulty ? ' selected' : '') + '>' + esc(R.DIFFICULTY[k].name || k) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="go"><button class="btn primary" id="pmGo">Begin</button><button class="btn" data-close>Cancel</button></div>');
    $('pmGo').onclick = function () {
      var civ0 = +$('pmCiv').value, riv = +$('pmRiv').value, dif = $('pmDif').value, area = m.w * m.h;
      var size = area < 1600 ? 'small' : area < 2600 ? 'standard' : area < 3800 ? 'large' : 'huge';
      closeModal(); document.body.classList.remove('editing'); $('edPanel').hidden = true;
      var civStarts = {}; (m.startCivs || []).forEach(function (nm0, i) { if (nm0 && m.starts[i]) civStarts[nm0] = m.starts[i]; });
      var mm = Object.assign({}, m, { civStarts: civStarts });
      if (set.length) riv = Math.max(riv, Math.min(maxR, set.length - 1));
      var o = { civ: civ0, rivals: riv, size: size, difficulty: dif, map: mm, civs: set.length ? set : null };
      if (m.scen) { o.scenario = { id: 'custom', name: m.name || 'Your scenario', turns: m.scen.turns, goals: m.scen.goals.map(function (g) { return { k: g.k, n: g.n, w: g.w, text: g.text || goalText(g) }; }), you: set }; o.adv = { era: m.scen.era || 0 }; }
      startPrepared(o, m.scen ? (m.name || 'Your scenario') + ': ' + o.scenario.goals.map(function (g) { return g.text.toLowerCase(); }).join(', ') + ', within ' + m.scen.turns + ' turns.' : 'The ' + R.CIVS[civ0].name + ' begin their story on \u201c' + (m.name || 'your map') + '\u201d.');
    };
  }
  $('scenBtn').onclick = openScenarios;
  $('dailyBtn').onclick = openDaily;
  $('editBtn').onclick = openEditorMenu;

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
    var h = '<p style="margin-top:0;font-size:15px">Set starts on the map of the real world, each with its own goals and a time limit. Meet every goal before time runs out to win.</p><div class="scgrid">' +
      R.SCENARIOS.map(function (sc, i) {
        return '<div class="sccard"><b style="font-size:17px">' + esc(sc.name) + '</b><div style="color:var(--mute);font-size:13px">' + esc(R.ERAS[Math.min(R.ERAS.length - 1, sc.techEra != null ? sc.techEra : sc.era)]) + ' era \u00b7 ' + sc.turns + ' turns \u00b7 ' + sc.civs.length + ' nations</div>' +
          '<p style="margin:6px 0">' + esc(sc.blurb) + '</p><div class="lbl" style="margin-top:4px">Goals</div><ul style="margin:2px 0 8px;padding-left:18px">' + sc.goals.map(function (g) { return '<li>' + esc(g.text) + '</li>'; }).join('') + '</ul>' +
          '<div class="row" style="gap:8px;justify-content:flex-start;flex-wrap:wrap"><label>Lead <select data-scciv="' + i + '">' + sc.you.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</select></label>' +
          '<button class="btn primary" data-scgo="' + i + '">Begin</button></div></div>';
      }).join('') + '</div><p style="color:var(--mute);font-size:13px">The difficulty is the one chosen on the start screen (' + esc(R.DIFFICULTY[opt.difficulty] ? R.DIFFICULTY[opt.difficulty].name || opt.difficulty : opt.difficulty) + ').</p>';
    showModal('Scenarios', h);
    $('mbody').querySelectorAll('[data-scgo]').forEach(function (b) { b.onclick = function () {
      var sc = R.SCENARIOS[+b.dataset.scgo], who = $('mbody').querySelector('[data-scciv="' + b.dataset.scgo + '"]').value;
      closeModal();
      startPrepared({ civ: civIndex(who), rivals: sc.civs.length - 1, size: sc.size, difficulty: opt.difficulty, mapType: 'earth', civs: sc.civs, scenario: sc, adv: { era: sc.era, cs: 4 } },
        sc.name + ': ' + sc.goals.map(function (g) { return g.text.toLowerCase(); }).join(', ') + ', within ' + sc.turns + ' turns. Press Goals at the top to see how you are doing.');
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
      }).join('') + '<div class="go"><button class="btn primary" data-close>Back to the game</button></div>');
      return;
    }
    if (S.daily) {
      var rows = S.civs.filter(function (o) { return E.isNation(o) && o.alive; }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); });
      var rank = rows.map(function (o) { return o.id; }).indexOf(me) + 1;
      showModal('Daily challenge, ' + S.daily.date, '<p style="margin-top:0;font-size:15px">' + Math.max(0, S.daily.until - S.turn) + ' turns left. You are <b>' + ordinal(rank) + '</b> of ' + rows.length + ' with a score of <b>' + E.score(me) + '</b>.</p><table><tbody>' +
        rows.map(function (o, i) { return '<tr><td>' + (i + 1) + '</td><td><span class="sw" style="background:' + o.color + '"></span>' + (o.id === me ? '<b>You</b>' : esc(myCiv().met[o.id] ? o.name : 'An unknown nation')) + '</td><td class="r num">' + E.score(o.id) + '</td></tr>'; }).join('') + '</tbody></table><div class="go"><button class="btn primary" data-close>Back to the game</button></div>');
    }
  }
  function ordinal(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }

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
    showModal('Daily challenge', h);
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
  var ED = { tool: 'grass', size: 1, res: 'wheat', undo: [], name: 'My map', stroke: null };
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
    mm.sp = mm.sp || {};
    var hasRes = Object.keys(mm.sp).length > 0;
    // two placeholder nations (needed by the game, never shown) stand on fixed spots so even an all-ocean map works
    E.newGame({ civ: 0, rivals: 1, size: 'small', map: Object.assign({}, mm, { sp: hasRes ? mm.sp : { 0: 'none' }, starts: [[0, 0], [1, 0]], keepOrder: true }), allAI: true, adv: { nw: 'none', huts: 'none', cs: 0, barbs: 'none' } });
    var S = E.S;
    S.units = []; S.cities = []; S.camps = []; S.digs = {}; S.nws = []; S.edit = 1; S.edStarts = (m.starts || []).map(function (p) { return p.slice(); });
    S.tiles.forEach(function (t) { t.own = -1; t.hut = 0; t.camp = 0; delete t.cove; delete t.nw; if (!hasRes) t.sp = null; });
    S.civs.forEach(function (c) { if (c.explored) c.explored = null; });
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
      [['river', 'River'], ['unriver', 'Remove river'], ['res', 'Resource'], ['unres', 'Remove resource'], ['start', 'Start position']].map(function (q) { return '<button class="edtool' + (ED.tool === q[0] ? ' on' : '') + '" data-edt="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' +
      '<label style="display:flex;gap:6px;align-items:center;margin-top:4px">Resource <select id="edRes">' + resKeys.map(function (k) { return '<option value="' + k + '"' + (ED.res === k ? ' selected' : '') + '>' + esc(R.SPECIALS[k].name) + '</option>'; }).join('') + '</select></label>' +
      '<div class="lbl">Brush</div><div class="seg">' + [1, 2, 3].map(function (s) { return '<button data-eds="' + s + '"' + (ED.size === s ? ' class="on"' : '') + '>' + (s * 2 - 1) + '\u00d7' + (s * 2 - 1) + '</button>'; }).join('') + '</div>' +
      '<div style="font-size:12.5px;color:var(--mute);margin:8px 0">' + E.S.w + ' \u00d7 ' + E.S.h + ' \u00b7 ' + Math.round(land / n * 100) + '% land \u00b7 ' + (E.S.edStarts || []).length + ' start positions' + ((E.S.edStarts || []).length < 2 ? ' (place at least 2, or the game chooses)' : '') + '<br>Left button paints \u00b7 right button drags the map \u00b7 Ctrl+Z undoes</div>' +
      '<div class="go" style="margin:0;justify-content:flex-start;flex-wrap:wrap;gap:6px"><button class="btn" id="edUndo"' + (ED.undo.length ? '' : ' disabled') + '>Undo</button><button class="btn primary" id="edSave">Save</button><button class="btn" id="edExport">Export file</button><button class="btn" id="edPlay">Play this map</button><button class="btn" id="edQuit">Leave</button></div>';
    p.querySelectorAll('[data-edt]').forEach(function (b) { b.onclick = function () { ED.tool = b.dataset.edt; renderEditor(); }; });
    p.querySelectorAll('[data-eds]').forEach(function (b) { b.onclick = function () { ED.size = +b.dataset.eds; renderEditor(); }; });
    $('edRes').onchange = function () { ED.res = this.value; ED.tool = 'res'; renderEditor(); };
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
    if (ED.tool === 'start') {
      if (st.didStart) return; st.didStart = 1;
      st.starts0 = st.starts0 || JSON.stringify(S.edStarts);
      var k = S.edStarts.findIndex(function (p) { return p[0] === x && p[1] === y; });
      if (k >= 0) S.edStarts.splice(k, 1);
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
    if (Object.keys(st.before).length || st.starts0) { ED.undo.push(st); if (ED.undo.length > 40) ED.undo.shift(); }
    if (E.editRefresh) E.editRefresh();
    Render.setGroundCache(true); dirty = miniDirty = true; renderEditor();
  }
  function edUndo() {
    var st = ED.undo.pop(); if (!st) return;
    for (var i in st.before) E.S.tiles[+i] = JSON.parse(st.before[i]);
    if (st.starts0) E.S.edStarts = JSON.parse(st.starts0);
    if (E.editRefresh) E.editRefresh();
    Render.setGroundCache(true); dirty = miniDirty = true; renderEditor();
  }
  function playMapDialog(m) {
    var n = (m.starts || []).length, maxR = Math.max(1, Math.min(11, (n || 8) - 1));
    showModal('Play \u201c' + (m.name || 'this map') + '\u201d', '<p style="margin-top:0">' + (n >= 2 ? 'The map has ' + n + ' start positions; nations are placed on them at random.' : 'The map has no start positions, so the game chooses good sites.') + '</p>' +
      '<div class="row" style="gap:10px;justify-content:flex-start;flex-wrap:wrap"><label>Nation <select id="pmCiv">' + R.CIVS.map(function (c, i) { return '<option value="' + i + '"' + (i === opt.civ ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Rivals <select id="pmRiv">' + Array.from({ length: maxR }, function (_, i) { return '<option' + (i + 1 === Math.min(maxR, 4) ? ' selected' : '') + '>' + (i + 1) + '</option>'; }).join('') + '</select></label>' +
      '<label>Difficulty <select id="pmDif">' + Object.keys(R.DIFFICULTY).map(function (k) { return '<option value="' + k + '"' + (k === opt.difficulty ? ' selected' : '') + '>' + esc(R.DIFFICULTY[k].name || k) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="go"><button class="btn primary" id="pmGo">Begin</button><button class="btn" data-close>Cancel</button></div>');
    $('pmGo').onclick = function () {
      var civ0 = +$('pmCiv').value, riv = +$('pmRiv').value, dif = $('pmDif').value, area = m.w * m.h;
      var size = area < 1600 ? 'small' : area < 2600 ? 'standard' : area < 3800 ? 'large' : 'huge';
      closeModal(); document.body.classList.remove('editing'); $('edPanel').hidden = true;
      startPrepared({ civ: civ0, rivals: riv, size: size, difficulty: dif, map: m }, 'The ' + R.CIVS[civ0].name + ' begin their story on \u201c' + (m.name || 'your map') + '\u201d.');
    };
  }
  $('scenBtn').onclick = openScenarios;
  $('dailyBtn').onclick = openDaily;
  $('editBtn').onclick = openEditorMenu;

  /* ---------- first contact and the turn report ---------- */
  var turnNews = [];
  function firstContact(o) {
    if (!o.cs && window.Sound && Sound.anthem) Sound.anthem(o.name, styleOf(o), false);
    if (o.cs) {
      var ty = R.CS.TYPES[o.cs.type];
      showModal('A city-state', '<div class="talkhead"><canvas id="fcPortrait" width="192" height="192"></canvas><div>' +
        '<p style="font-size:17px;margin:0">You have found <b>' + esc(o.name) + '</b>, an independent ' + esc(ty.name.toLowerCase()) + ' city-state.</p>' +
        '<p class="greet">\u201c' + esc(csGreeting(o)) + '\u201d</p></div></div>' +
        '<p style="font-size:14.5px;margin:12px 0 0">' + esc(ty.desc) + ' <b style="color:var(--gold)">Ally bonus:</b> ' + esc(R.CITY_STATES[o.cs.t].bonus) + '</p>' +
        '<p style="font-size:14px;color:var(--mute)">City-states never expand. Win their favour with gifts of gold or units, by completing their quests and by protecting them. Reach ' + R.CS.friend + ' influence to become a friend, and ' + R.CS.ally + ' (more than any rival) to become their ally: the ally also gets their resources and their United Nations vote.</p>' +
        '<div class="go"><button class="btn primary" id="fcTalk">Visit ' + esc(o.name) + '</button><button class="btn" data-close>Close</button></div>');
      $('fcPortrait').getContext('2d').drawImage(Render.csEmblem(o.cs.type, o.color, 96), 0, 0, 192, 192);
      $('fcTalk').onclick = function () { closeModal(); openCS(o); };
      return;
    }
    var t = R.CIVS[o.ci] || {};
    var h = '<div class="talkhead"><canvas id="fcPortrait" width="288" height="288"></canvas><div>' +
      '<p style="font-size:17px;margin:0">You have met the <b>' + esc(o.name) + '</b> of ' + esc(o.land) + ', led by ' + esc(o.leader) + '.</p>' +
      '<p class="greet">\u201c' + esc(greeting(o)) + '\u201d</p></div></div>' +
      (t.ability ? '<p style="font-size:14.5px;margin:12px 0 0"><b>' + esc(t.ability.name) + ':</b> ' + esc(t.ability.desc) + ' Their unique unit is the ' + esc(U[t.uu].name) + ' and their unique building the ' + esc(R.BUILDINGS[t.ub].name) + '.</p>' : '') +
      '<p style="font-size:14px;color:var(--mute)">Their cities and units are shown in <span class="sw" style="background:' + o.color + '"></span>this colour. You can talk to them from the Nations screen.</p>' +
      '<div class="go"><button class="btn primary" id="fcTalk">Talk to the ' + esc(o.name) + '</button><button class="btn" data-close>Close</button></div>';
    showModal('First contact', h);
    Render.liveLeader($('fcPortrait'), o.name, o.color, E.eraOf(o), leaderMood(o), { talk: 2200 });
    $('fcTalk').onclick = function () { closeModal(); openTalk(o); };
  }
  /* the turn digest: shown as a panel at the side (the default), as a window, or not at all (Menu) */
  function digestMode() { try { return localStorage.getItem('con.digest') || 'panel'; } catch (e) { return 'panel'; } }
  var digestOpen = true;
  function hideDigest() { var d = $('digest'); if (d) d.hidden = true; }
  function showDigest(o) {
    var d = $('digest'); if (!d) return;
    var cities = [], places = [], h = '', n = 0;
    function sect(title, list, col, isCity) {
      if (!list.length) return;
      n += list.length;
      h += '<div class="dg-h" style="color:' + col + '">' + title + ' <span>' + list.length + '</span></div>';
      list.forEach(function (r) {
        if (isCity) { cities.push(r[0]); h += '<div class="dg-r" data-dgc="' + (cities.length - 1) + '"><b>' + esc(r[0].name) + '</b> ' + esc(r[1]) + '</div>'; }
        else if (r && r.t) { places.push(r); h += '<div class="dg-r dg-t" data-dgp="' + (places.length - 1) + '" style="cursor:pointer" title="Show on the map">' + esc(r.t) + ' \u2192</div>'; }
        else h += '<div class="dg-r dg-t">' + (typeof r === 'string' && r.indexOf('<') >= 0 ? r : esc(r)) + '</div>';
      });
    }
    sect('Under threat', o.danger, '#ff8a70', true);
    sect('Need attention', o.rows.map(function (r) { return [r[0], r[2]]; }), '#e0b050', true);
    sect('Finished', o.done, '#7ed36b', true);
    sect('Growth', o.grew, '#6fb0d8', true);
    sect('Research', o.sci, '#9ab8ff');
    sect('Rivals', o.rivals.slice(0, 12), '#ffb49e');
    sect('The world', o.world.slice(0, 10), '#e6c87a');
    sect('Also', o.news, 'var(--mute)');
    var sum = [o.danger.length ? o.danger.length + ' threat' + (o.danger.length > 1 ? 's' : '') : '', o.done.length ? o.done.length + ' finished' : '', o.grew.length ? o.grew.length + (o.grew.every(function (g) { return /grew/.test(g[1]); }) ? ' grew' : ' changed size') : '', o.sci.length ? o.sci.length + ' discovered' : '', o.rivals.length ? o.rivals.length + ' from rivals' : ''].filter(Boolean).join(' \u00b7 ');
    d.innerHTML = '<div class="dg-top"><button id="dgTog" title="Show or hide the digest">' + (digestOpen ? '\u25be' : '\u25b8') + ' <b>' + esc(E.yearOf(E.S.turn)) + '</b> <span>' + esc(sum || n + ' items') + '</span></button><button id="dgX" title="Close until next turn">\u00d7</button></div>' +
      '<div class="dg-body"' + (digestOpen ? '' : ' hidden') + '>' + h + '</div>';
    d.hidden = false; d.classList.toggle('alert', o.danger.length > 0);
    $('dgTog').onclick = function () { digestOpen = !digestOpen; d.querySelector('.dg-body').hidden = !digestOpen; this.innerHTML = this.innerHTML.replace(digestOpen ? '\u25b8' : '\u25be', digestOpen ? '\u25be' : '\u25b8'); };
    $('dgX').onclick = hideDigest;
    d.querySelectorAll('[data-dgp]').forEach(function (r) { r.onclick = function () { var q = places[+r.dataset.dgp]; if (q) centerOn(q.x, q.y); }; });
    d.querySelectorAll('[data-dgc]').forEach(function (r) { r.onclick = function () { var c = cities[+r.dataset.dgc]; if (c && E.cityById(c.id)) { centerOn(c.x, c.y); if (c.civ === me) openCity(c); } }; });
  }
  /* a summary at the start of each turn of anything that needs attention */
  function turnReport() {
    var cs = E.citiesOf(me), rows = [], done = [], grew = [], danger = [];
    cs.forEach(function (c) {
      var y = E.cityYield(c), h = E.happiness(c, y);
      if (c.riot) rows.push([c, '#c8432b', 'In disorder for ' + c.riot + (c.riot > 1 ? ' turns' : ' turn') + ': producing nothing. ' + h.unhappy + ' unhappy, ' + h.happy + ' happy.']);
      else if (h.disorder) rows.push([c, '#c98a1e', 'Will riot next turn: ' + h.unhappy + ' unhappy, ' + h.happy + ' happy.']);
      if (y.surplus < 0 && c.food + y.surplus * 3 < 0) rows.push([c, '#c98a1e', 'Starving: ' + y.surplus + ' food a turn' + (c.food + y.surplus < 0 ? ', will shrink next turn.' : '.')]);
      var pol = 0; E.RAD.forEach(function (d) { var X = c.x + d[0], Y = c.y + d[1]; if (E.inb(X, Y) && E.tile(X, Y).pol) pol++; });
      if (pol >= 2) rows.push([c, '#a08a5a', pol + ' polluted tiles nearby: send Workers to clean them (P).']);
      if (sizesBefore && sizesBefore[c.id] != null && c.size > sizesBefore[c.id]) grew.push([c, 'grew to size ' + c.size]);
      else if (sizesBefore && sizesBefore[c.id] != null && c.size < sizesBefore[c.id]) grew.push([c, 'shrank to size ' + c.size]);
      var foes = E.S.units.filter(function (v) { return E.atWar(me, v.civ) && E.isMil(v) && !v.on && vis && vis[idx(v.x, v.y)] && E.dist(v.x, v.y, c.x, c.y) <= 3; });
      if (foes.length) danger.push([c, foes.length + ' enemy unit' + (foes.length > 1 ? 's' : '') + ' within 3 tiles' + (E.unitsAt(c.x, c.y).some(function (v) { return v.civ === me && E.isMil(v); }) ? '' : ' — no defender!')]);
    });
    var sci = [], rivals = [], world = [], seenE = {};
    E.S.log.forEach(function (e) {
      if (e.turn !== E.S.turn - 1 && e.turn !== E.S.turn) return;
      if ((e.type === 'built' || (e.type === 'wonder' && e.civ === me)) && e.civ === me && e.city && E.cityById(e.city)) done.push([E.cityById(e.city), e.text.replace(E.cityById(e.city).name + ' ', '')]);
      var tx = e.you || e.text; if (!tx || seenE[tx] || e.quiet) return; seenE[tx] = 1;
      var known = function (id) { return id == null || id === me || myCiv().met[id]; };
      var item = e.x != null && vis && myCiv().explored && myCiv().explored[idx(e.x, e.y)] ? { t: tx, x: e.x, y: e.y } : tx;     // news with a place you know can take you there
      if (e.type === 'tech' && e.civ === me) sci.push(tx);
      else if (/^(war|peace|alliance|pact|captured|razed|deal|denounce|vassal|coalition|congress|games)$/.test(e.type) && known(e.civ) && known(e.other) && (e.civ !== -1)) rivals.push(item);
      else if (/^(wonder|historic|wevent|battle|elim|religion|space|age|games)$/.test(e.type) && e.civ !== me && known(e.civ)) world.push(item);
    });
    sizesBefore = null;
    var news = turnNews; turnNews = [];
    var rep = lastReport = { turn: E.S.turn, danger: danger, rows: rows, done: done, grew: grew, sci: sci, rivals: rivals, world: world, news: news };
    var dmode = digestMode();
    if (dmode === 'off') return;
    if (!rows.length && !news.length && !done.length && !danger.length && !grew.length && !sci.length && !rivals.length && !world.length) { hideDigest(); return; }
    if (dmode === 'panel') { showDigest(rep); runModalQueue(); return; }
    reportModal(rep);
  }
  /* the report as a window: at the start of a turn, or any time with Shift O */
  var lastReport = null;
  function reportModal(o) {
    var danger = o.danger, rows = o.rows, done = o.done, grew = o.grew, sci = o.sci, rivals = o.rivals, world = o.world, news = o.news;
    var all = [], h = '', places = [];
    function newsRow(n) { if (typeof n === 'string') return '<div style="font-size:15px;margin:3px 0">' + esc(n) + '</div>'; places.push(n); return '<div class="trow" data-rp="' + (places.length - 1) + '" style="font-size:15px;margin:3px 0;cursor:pointer;padding:2px 4px;border-radius:6px" title="Show on the map">' + esc(n.t) + ' <span style="color:var(--mute)">\u2192</span></div>'; }
    function sect(title, list, col) {
      if (!list.length) return;
      h += '<div class="lbl">' + title + '</div>';
      list.forEach(function (r) { all.push(r[0]); h += '<div class="row trow" data-rc="' + (all.length - 1) + '" style="font-size:14.5px;align-items:center;cursor:pointer;padding:2px 4px;border-radius:7px"><span>' + (col ? '<span class="sw" style="background:' + (r[2] || col) + '"></span>' : '') + '<b>' + esc(r[0].name) + '</b> — ' + esc(r[1]) + '</span><span style="color:var(--mute);font-size:12.5px">open ›</span></div>'; });
    }
    sect('Under threat', danger, '#e0573a');
    sect('Cities that need attention', rows.map(function (r) { return [r[0], r[2], r[1]]; }), '#c98a1e');
    sect('Finished', done, '#7ed36b');
    sect('Growth', grew, '#6fb0d8');
    if (sci.length) h += '<div class="lbl">Research</div>' + sci.map(function (n) { return '<div style="font-size:15px;margin:3px 0">' + esc(n) + '</div>'; }).join('');
    if (rivals.length) h += '<div class="lbl">Rivals</div>' + rivals.slice(0, 12).map(newsRow).join('');
    if (world.length) h += '<div class="lbl">The world</div>' + world.slice(0, 10).map(newsRow).join('');
    if (news.length) h += '<div class="lbl">Since your last turn</div>' + news.map(function (n) { return '<div style="font-size:15px;margin:3px 0">' + n + '</div>'; }).join('');
    if (rows.length) h += '<p style="font-size:13px;color:var(--mute);margin-top:8px">Tips: raise the Luxury rate in the top bar, build Temples, station troops (under Despotism or Monarchy), or tick “Keep order automatically” in the city.</p>';
    h += '<div class="go"><button class="btn primary" data-close>Continue</button></div>';
    showModal('Report for ' + E.yearOf(o.turn), '<style>.trow:hover{background:#26302b}</style>' + h);
    $('mbody').querySelectorAll('[data-rp]').forEach(function (b) { b.onclick = function () { var q = places[+b.dataset.rp]; closeModal(); centerOn(q.x, q.y); }; });
    $('mbody').querySelectorAll('[data-rc]').forEach(function (b) { b.onclick = function () { var c = all[+b.dataset.rc]; closeModal(); if (E.cityById(c.id)) { centerOn(c.x, c.y); openCity(c); } }; });
  }

  /* ---------- keys sheet ---------- */
  function openKeys() {
    var K = [
      ['Units', [['Q W E A D Z X C / number pad', 'Move the selected unit'], ['Click / right-click', 'Move, attack or march to a tile'], ['Shift-click', 'Add units to a group; then click a destination'], ['K', 'Move every unit on the tile together'], ['G', 'Go to'], ['Space', 'Skip this turn'], ['N or Tab', 'Next unit'], ['H', 'Centre on the unit'], ['F', 'Fortify / wake'], ['Shift F', 'Heal until fully healed'], ['S', 'Sentry'], ['Shift S', 'Guard: fortify, wake when enemies come'], ['Shift E', 'Explore automatically'], ['B', 'Found a city'], ['L', 'Board / leave a ship'], ['Shift U', 'Upgrade'], ['Ctrl Z', 'Undo the last move']]],
      ['Workers', [['R', 'Road / railroad'], ['I', 'Farm'], ['M', 'Mine'], ['O', 'Clear forest'], ['J', 'Transform terrain'], ['Y', 'Fortress'], ['P', 'Clean pollution'], ['U', 'Work automatically']]],
      ['Map overlays', [['1', 'Tile yields'], ['2', 'Resources'], ['3', 'Borders (political map)'], ['4', 'Units at risk'], ['5', 'Good city sites'], ['6', 'Pollution and warming'], ['7', 'Religion'], ['8', 'Loyalty'], ['9', 'Happiness'], ['Shift T', 'Trade routes'], ['0 or Esc', 'Overlay off'], ['Shift G', 'Grid lines'], ['Shift V', 'Flat map view']]],
      ['Finding things', [['Shift W', 'The race to victory'], ['Ctrl F', 'Find a city'], ['Shift A', 'All your units'], ['Shift P', 'Put a pin on the tile under the mouse'], ['Shift M', 'Your pins and notes'], [', and .', 'Previous / next city on the city screen'], ['Hover an enemy', 'See how far it can move and strike']]],
      ['Screens', [['T', 'Research'], ['V', 'Government'], ['Shift C', 'Cities'], ['Shift D', 'Nations'], ['Shift R', 'Reports'], ['Shift L', 'Chronicle log'], ['Shift O', 'This turn\u2019s report again'], ['Shift N', 'Next city with nothing to build'], ['F1', 'Civilopedia'], ['?', 'This sheet'], ['Enter', 'End turn'], ['Arrows / + / −', 'Pan and zoom']]]
    ];
    K[0][1].push(['F2', 'Map cursor: arrows move it, Enter acts on the tile']);
    K[0][1].push(['F3', 'Strategic map (also: zoom far out)']);
    K[4][1].push(['Enter (in a window)', 'Press the main button'], ['Tab', 'Move between buttons']);
    KEY_ACTIONS = []; K.forEach(function (g) { g[1].forEach(function (r) { var c = labelCombo(r[0]); if (c) KEY_ACTIONS.push(c); }); });
    var kmap = keyRemap(), changed = Object.keys(kmap).length > 0;
    function keyCell(r) {
      var c = labelCombo(r[0]); if (!c) return '<kbd style="font:700 12px monospace;background:#20282';
      var b = boundTo(c);
      return '<button class="btn" data-rebind="' + c + '" title="Click, then press the new key (Esc to cancel)" style="min-height:24px;padding:0 8px;font:700 12px monospace' + (b !== c ? ';color:var(--gold)' : '') + '">' + (b ? esc(comboLabel(b)) : 'none') + '</button><kbd hidden style="font:700 12px monospace;background:#20282';
    }
    showModal('Keyboard shortcuts', '<p style="margin-top:0;font-size:14px;color:var(--mute)">Click a key to change it, then press the new key. ' + (changed ? '<button class="btn" id="keysReset" style="min-height:26px">Put every key back</button>' : '') + '</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:4px 22px">' + K.map(function (g) {
      return '<div><div class="lbl">' + g[0] + '</div>' + g[1].map(function (r) { return '<div class="row" style="font-size:14px;padding:2px 0"><span>' + esc(r[1]) + '</span>' + keyCell(r) + '4;border:1px solid var(--line);border-radius:6px;padding:1px 6px;white-space:nowrap">' + esc(r[0]) + '</kbd></div>'; }).join('') + '</div>';
    }).join('') + '</div>');
    $('mbody').querySelectorAll('[data-rebind]').forEach(function (b) {
      b.onclick = function () {
        b.textContent = 'press a key\u2026';
        captureKey(b.dataset.rebind, function (ok, nk) { if (ok) toast(comboLabel(nk) + ' now does that.', 'good'); openKeys(); });
      };
    });
    if ($('keysReset')) $('keysReset').onclick = function () { try { localStorage.removeItem('con.keys'); } catch (e) { } openKeys(); };
  }

  /* ---------- map overlays ---------- */
  var OV_NAMES = { yields: 'Tile yields', res: 'Resources', borders: 'Borders', risk: 'Units at risk', sites: 'City sites', pollution: 'Pollution', religion: 'Religion', loyalty: 'Loyalty', mood: 'Happiness', routes: 'Trade routes' };
  function climateNote() {
    var st = E.climateStage(), eta = E.climateEta(), n = E.S.tiles.filter(function (t) { return t.pol; }).length;
    return n + ' polluted tile' + (n === 1 ? '' : 's') + ' in the world. Climate: stage ' + st + ' of ' + (R.CLIMATE ? R.CLIMATE.stages.length - 1 : 7) + (eta != null ? ', the next stage in about ' + eta + ' turns' : '') + '.';
  }
  function setOverlay(m) {
    overlay = overlay === m ? null : m; ovCache = null;
    var bar = $('lenses'); if (bar) bar.querySelectorAll('[data-lens]').forEach(function (b) { b.classList.toggle('on', b.dataset.lens === overlay); });
    if (overlay) toast(OV_NAMES[overlay] + ' overlay on' + (overlay === 'sites' ? ': the best places for new cities near your settlers and cities, with their scores.' : overlay === 'pollution' ? ': ' + climateNote() : '') + ' (0 or Esc to turn it off).');
    dirty = true;
  }
  function overlayData() {
    var autoSites = !overlay && sel && U[sel.type].kind === 'settler' && sel.civ === me;
    if (!overlay && !autoSites) return null;
    if (autoSites) {
      var key = 'auto:' + sel.id + ':' + sel.x + ',' + sel.y;
      if (!(ovCache && ovCache.sel === key && ovCache.t === E.S.turn && ovCache.ev === evCount)) ovCache = { m: null, t: E.S.turn, ev: evCount, sel: key, d: { mode: 'sites', sites: E.citySites(me, sel) } };
      return ovCache.d;
    }
    if (ovCache && ovCache.m === overlay && ovCache.t === E.S.turn && ovCache.ev === evCount && ovCache.sel === (sel && sel.id + ':' + sel.x + ',' + sel.y)) return ovCache.d;
    var d = { mode: overlay };
    if (overlay === 'sites') d.sites = E.citySites(me, sel && U[sel.type].kind === 'settler' ? sel : null);
    if (overlay === 'risk') d.risk = E.unitsAtRisk(me, vis);
    ovCache = { m: overlay, t: E.S.turn, ev: evCount, sel: sel && sel.id + ':' + sel.x + ',' + sel.y, d: d };
    return d;
  }


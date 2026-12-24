  /* ---------- start screen ---------- */
  var MAP_ORDER = ['continents', 'pangaea', 'smallcont', 'archipelago', 'terra', 'inland', 'highlands', 'lakes', 'serpent', 'shattered', 'mirror', 'hemispheres', 'iceage', 'islandcont', 'fractal', 'earth', 'random'];
  var MAP_NAME = { continents: 'Continents', pangaea: 'One landmass', smallcont: 'Small continents', archipelago: 'Archipelago', terra: 'Old & New World', inland: 'Inland sea', highlands: 'Highlands', fractal: 'Fractal', lakes: 'Lakeland', serpent: 'Serpent', shattered: 'Shattered lands', mirror: 'Mirrored', hemispheres: 'Hemispheres', iceage: 'Ice age', islandcont: 'Islands and a continent', earth: 'Earth', random: 'Random' };
  var SIZE_ORDER = ['small', 'standard', 'large', 'huge', 'gigantic', 'colossal', 'titanic', 'custom'];
  var SIZE_NAME = { small: 'Small', standard: 'Standard', large: 'Large', huge: 'Huge', gigantic: 'Gigantic', colossal: 'Colossal', titanic: 'Titanic', custom: 'Custom\u2026' };
  var SIZE_NOTE = { gigantic: 'About 10,000 tiles, up to 15 rivals.', colossal: 'About 16,600 tiles, up to 19 rivals. Late-game turns take a second or two.', titanic: 'About 25,600 tiles, up to 23 rivals: every nation in the game. Late-game turns can take a few seconds; the map stays live meanwhile.' };
  var MAP_DESC = {
    hemispheres: 'Two great continents, east and west, with a wide ocean between them scattered with islands. Nations are split between the two; crossing over takes ships.',
    iceage: 'A cold world with low seas: wide lands joined by narrow land bridges, broad ice caps and tundra, and little warm farmland. Every good river valley is worth fighting for.',
    islandcont: 'One great continent in the middle of an ocean full of islands. Most nations share the continent; a few begin on the larger islands.',
    lakes: 'A broad land riddled with lakes, large and small, and more rivers than anywhere else: rich farmland, and short sea trips between lakeside cities.',
    serpent: 'One long, winding continent from one side of the world to the other. Nations line up along it, so most have only two neighbours, and the ends are far apart.',
    shattered: 'One great land broken into many pieces by narrow straits. Neighbours are close but across the water: early boats matter, and every strait is a border.',
    mirror: 'Two matching halves: the west is made at random and the east is its mirror image, so both sides have the same land to work with. Good for fair games.',
    continents: 'Two to four large continents (more on big maps), each with its own shape, plus scattered islands. Nations share continents.',
    pangaea: 'One great lobed landmass with a few islands offshore. Everyone can walk to everyone.',
    smallcont: 'Five to nine mid-sized lands. Most nations get a land of their own; boats matter early.',
    archipelago: 'A scatter of islands large and small. Nations start on islands of their own and must take to the sea.',
    terra: 'Every nation starts in the Old World. Across the deep ocean lies an empty New World waiting for whoever can cross it first.',
    inland: 'A ring of land around a great inland sea, with a strait or two to the outer ocean.',
    highlands: 'One rugged landmass of hills, mountain chains and many lakes: good for production and defence, hard going for armies.',
    fractal: 'No plan at all: coasts, bays, peninsulas and islands straight from the noise. Anything can happen.',
    random: 'One of the generated kinds above, chosen at random (not Earth). You find out which when the game begins.'
  };
  var opt = { civ: Math.floor(Math.random() * R.CIVS.length), rivals: 4, size: 'standard', difficulty: 'prince', mapType: 'continents', players: 1, hot: [] };
  var adv = { era: 0, fords: false, turns: 400, barbs: 'normal', huts: 'normal', nw: 'normal', events: 'normal', cs: 'auto', aggr: 'normal', sea: 'normal', temp: 'normal', rain: 'normal', age: 'normal', space: true, culture: true, diplo: true, score: true, spy: true, succession: true, borders: true, supply: true, weather: true, pirates: true, startDist: 'normal', gap: 'auto', shape: 'globe' };
  function csSuggested() { var nt = opt.size === 'custom' ? (adv.cw || 60) * (adv.ch || 40) : 0, big = opt.size === 'custom' ? nt > 2600 : opt.size !== 'small' && opt.size !== 'standard'; return opt.mapType === 'earth' ? R.CS.earthCount[big ? 'large' : 'small'] : opt.size === 'custom' ? Math.max(2, Math.min(18, Math.round(nt / 900))) : R.CS.count[opt.size] || 6; }
  function renderCS() {
    var sug = csSuggested(), n = adv.cs === 'auto' ? sug : adv.cs;
    $('aCS').value = n;
    $('aCSv').innerHTML = (n ? n + ' city-state' + (n > 1 ? 's' : '') : 'None') + (adv.cs === 'auto' ? ' <small>(suggested)</small>' : '');
    $('aCSauto').hidden = adv.cs === 'auto' || n === sug;
  }
  $('aCS').oninput = function () { adv.cs = +this.value; renderCS(); };
  $('aCSauto').onclick = function () { adv.cs = 'auto'; renderCS(); };
  function advSeg(id, vals, key, labels) {
    var el = $(id);
    el.innerHTML = vals.map(function (v, i) { return '<button data-v="' + v + '"' + (adv[key] === v ? ' class="on"' : '') + '>' + (labels ? labels[i] : v) + '</button>'; }).join('');
    el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; adv[key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; renderAdv(); };
  }
  function renderAdv() {
    advSeg('aEra', [0, 1, 2, 3], 'era', ['Ancient', 'Classical', 'Medieval', 'Renaissance']);
    advSeg('aTurns', [250, 400, 550, 800], 'turns', ['Quick (250)', 'Standard (400)', 'Epic (550)', 'Marathon (800)']);
    advSeg('aBarbs', ['none', 'rare', 'normal', 'raging'], 'barbs', ['None', 'Rare', 'Normal', 'Raging']);
    advSeg('aHuts', ['none', 'few', 'normal', 'many'], 'huts', ['None', 'Few', 'Normal', 'Many']);
    advSeg('aNW', ['none', 'few', 'normal', 'many'], 'nw', ['None', 'Few', 'Normal', 'Many']);
    advSeg('aEv', ['off', 'few', 'normal', 'many'], 'events', ['Off', 'Few', 'Normal', 'Many']);
    renderCS();
    advSeg('aAggr', ['peaceful', 'normal', 'aggressive'], 'aggr', ['Peaceful', 'Normal', 'Aggressive']);
    advSeg('aSea', ['low', 'normal', 'high'], 'sea', ['Low', 'Normal', 'High']);
    advSeg('aTemp', ['cold', 'normal', 'hot'], 'temp', ['Cold', 'Temperate', 'Hot']);
    advSeg('aRain', ['arid', 'normal', 'wet'], 'rain', ['Arid', 'Normal', 'Wet']);
    advSeg('aAge', ['young', 'normal', 'old'], 'age', ['Young (rugged)', 'Normal', 'Old (flat)']);
    advSeg('aStart', ['close', 'normal', 'far', 'isolated'], 'startDist', ['Close', 'Normal', 'Far', 'Isolated']);
    advSeg('aGap', ['auto', 5, 7, 10, 14, 18, 24], 'gap', ['Auto', '5', '7', '10', '14', '18', '24 tiles']);
    advSeg('aShape', ['globe', 'flat'], 'shape', ['Globe (wraps east\u2013west)', 'Flat']);
    $('aVic').innerHTML = [['space', 'Space race'], ['culture', 'Culture'], ['diplo', 'United Nations'], ['score', 'Score at the end of time'], ['religion', 'Religion (most cities of every nation follow your faith)'], ['economy', 'Economy (half the world\u2019s gold for 20 turns)']].map(function (q) { return '<label><input type="checkbox" data-vic="' + q[0] + '"' + (adv[q[0]] ? ' checked' : '') + '> ' + q[1] + '</label>'; }).join('');
    $('aVic').querySelectorAll('[data-vic]').forEach(function (cb) { cb.onchange = function () { adv[cb.dataset.vic] = cb.checked; }; });
    $('aRules').innerHTML = [['spy', 'Espionage missions', 'Station spies in rival cities for long missions'], ['succession', 'Leader succession', 'Leaders die and heirs take over'], ['borders', 'Closed borders', 'Units cannot enter the land of a nation at peace without an open-borders agreement'], ['supply', 'Supply lines', 'Troops deep in enemy land, far from your cities, lose health and cannot heal'], ['weather', 'Weather that matters', 'Storms at sea damage ships in open water; blizzards slow land units. You are warned a turn ahead.'], ['pirates', 'Pirates', 'Pirate coves send out ships that rob sea trade routes and raid the shore; take a cove for a rich reward'], ['paths', 'City paths', 'At size 10 each city chooses what it will be known for: a university town, port, holy city, fortress, market or industrial town'], ['fords', 'Rivers crossed at fords and bridges', 'A land unit that steps onto a river with no ford, road or bridge needs all its moves for it; rivers become real borders'], ['partisans', 'Partisans', 'When a city falls in war, fighters rise around it for its old owner'], ['mountains', 'Impassable mountains', 'Only workers can climb mountains until a tunnel (Explosives) is dug through; every range keeps a pass'], ['games', 'World Games', 'Every 40 turns a nation hosts the games of the world, for culture, tourism and admiration'], ['settle', 'Barbarians settle down', 'An old barbarian camp far from any city may found a city and become a city-state'], ['aliens', 'First contact (off unless ticked)', 'Late in the game a ship from another world lands. Its crew may trade, demand tribute, or invade, uniting the world against them', 1]].map(function (q) { return '<label title="' + q[2] + '"><input type="checkbox" data-rule="' + q[0] + '"' + ((q[3] ? adv[q[0]] === true : adv[q[0]] !== false) ? ' checked' : '') + '> ' + q[1] + '</label>'; }).join('');
    $('aRules').querySelectorAll('[data-rule]').forEach(function (cb) { cb.onchange = function () { adv[cb.dataset.rule] = cb.checked; }; });
    var notes = [];
    if (adv.era) notes.push('Every nation starts with the earlier eras\u2019 technologies, ' + (adv.era + 1) + ' settlers, workers, defenders and gold, in ' + E.yearOf(Math.round([1, 70, 135, 195][adv.era] * adv.turns / 400) || 1) + '.');
    if (opt.mapType === 'earth' && (adv.sea !== 'normal' || adv.temp !== 'normal' || adv.rain !== 'normal' || adv.age !== 'normal')) notes.push('Sea level, climate, rainfall and world age do not change the Earth map.');
    if (adv.turns !== 400) notes.push('Research pace is scaled to the game length.');
    if (adv.gap !== 'auto') notes.push('Nations start about ' + adv.gap + ' tiles apart (never nearer), if the map has room; the Menu shows the distance you got.' + (adv.startDist === 'close' ? ' With Close, they gather around one spot.' : adv.startDist === 'far' || adv.startDist === 'isolated' ? ' Far and Isolated still move you away from the rest.' : '') + (opt.mapType === 'earth' ? ' (Not on the Earth map: nations start in their homelands.)' : ''));
    if (adv.startDist !== 'normal') notes.push({ close: 'Rivals start near you: expect early neighbours.', far: 'Rivals start as far from you as the map allows.', isolated: 'You start on a land of your own where the map has room; otherwise as far away as possible.' }[adv.startDist] + (opt.mapType === 'earth' ? ' (Not on the Earth map: nations start in their homelands.)' : ''));
    $('advnote').textContent = notes.join(' ');
  }
  function seg(id, vals, key, labels) {
    var el = $(id);
    el.innerHTML = vals.map(function (v, i) { return '<button data-v="' + v + '" class="' + (opt[key] == v ? 'on' : '') + '">' + (labels ? labels[i] : v) + '</button>'; }).join('');
    el.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; opt[key] = isNaN(+b.dataset.v) ? b.dataset.v : +b.dataset.v; if (key === 'size' || key === 'mapType' || key === 'players') renderStart(); else seg(id, vals, key, labels); };
  }
  function renderStart() {
    renderAdv();
    $('civpick').innerHTML = R.CIVS.map(function (c, i) { return '<button class="civ' + (opt.civ === i ? ' on' : '') + '" data-civ="' + i + '"><i style="background:' + c.color + '"></i><span><b>' + esc(c.name) + '</b><small>' + esc(c.leader) + (c.custom ? ' \u00b7 your own' : '') + '</small></span></button>'; }).join('') +
      '<button class="civ" id="nmNew" title="Make a nation of your own: its name, leader, colours, ability and unique unit"><i style="background:transparent;border:1px dashed var(--mute)"></i><span><b>Your own\u2026</b><small>Make a nation</small></span></button>';
    $('nmNew').onclick = function (e) { e.stopPropagation(); openNationMaker(null); };
    var pc = R.CIVS[opt.civ];
    if (!pc) { opt.civ = 0; pc = R.CIVS[0]; }
    $('civinfo').innerHTML = (pc.custom ? '<button class="btn" id="nmEdit" style="min-height:28px;padding:0 10px;font-size:13px;float:right">Edit the ' + esc(pc.name) + '\u2026</button>' : '') + '<b>' + esc(pc.ability.name) + '</b>: ' + esc(pc.ability.desc) + '<br><span style="color:var(--mute)">Unique unit</span> <b>' + esc(U[pc.uu].name) + '</b> (replaces ' + esc(U[U[pc.uu].replaces].name) + ') \u00b7 <span style="color:var(--mute)">Unique building</span> <b>' + esc(B[pc.ub].name) + '</b> (replaces ' + esc(B[B[pc.ub].replaces].name) + ')';
    if ($('nmEdit')) $('nmEdit').onclick = function () { openNationMaker(R.CIVS[opt.civ]); };
    var AL = R.ALT_LEADERS[pc.name];
    if (AL && !pc.custom) {
      $('civinfo').innerHTML += '<div class="leadpick"><span style="color:var(--mute)">Leader</span> <label><input type="radio" name="leadr" value="0"' + (opt.alt ? '' : ' checked') + '> ' + esc(pc.leader) + (R.LEADER_TRAITS[pc.name] ? ' <small style="color:var(--mute)">(' + esc(R.LEADER_TRAITS[pc.name].name) + ': ' + esc(R.LEADER_TRAITS[pc.name].desc) + ')</small>' : '') + '</label> <label title="' + esc(AL.trait.desc) + '"><input type="radio" name="leadr" value="1"' + (opt.alt ? ' checked' : '') + '> ' + esc(AL.leader) + ' <small style="color:var(--mute)">(' + esc(AL.trait.name) + ': ' + esc(AL.trait.desc) + ')</small></label></div>';
      document.querySelectorAll('input[name=leadr]').forEach(function (r) { r.onchange = function () { opt.alt = this.value === '1'; }; });
    } else { opt.alt = false; if (!pc.custom && R.LEADER_TRAITS[pc.name]) $('civinfo').innerHTML += '<div class="leadpick"><span style="color:var(--mute)">Leader</span> ' + esc(pc.leader) + ' <small style="color:var(--mute)">(' + esc(R.LEADER_TRAITS[pc.name].name) + ': ' + esc(R.LEADER_TRAITS[pc.name].desc) + ')</small></div>'; }
    var maxR = { small: 4, standard: 6, large: 9, huge: 12, gigantic: 15, colossal: 19, titanic: 23 }[opt.size];
    if (opt.size === 'custom') { var ntl = (adv.cw || 60) * (adv.ch || 40); maxR = ntl < 1500 ? 4 : ntl < 2400 ? 6 : ntl < 3600 ? 9 : ntl < 6500 ? 12 : ntl < 11500 ? 15 : ntl < 18000 ? 19 : 23; }
    var bigEarth = opt.size === 'custom' ? (adv.cw || 60) * (adv.ch || 40) > 2600 : opt.size !== 'small' && opt.size !== 'standard';
    if (opt.mapType === 'earth') maxR = bigEarth ? 15 : 9;
    $('earthnote').textContent = opt.mapType === 'earth' ? 'The real world, ' + (bigEarth ? '160×90' : '80×50') + ' tiles (map size ' + (bigEarth ? 'Large or bigger' : 'Standard or smaller') + '). Every nation starts in its historical homeland, and city-states sit in their real places; nations crowded too close together sit this one out.' : MAP_DESC[opt.mapType] || '';
    if (opt.rivals > maxR) opt.rivals = maxR;
    seg('segR', [2, 3, 4, 5, 6, 7, 9, 11, 13, 15, 19, 23].filter(function (n) { return n <= maxR; }), 'rivals');
    seg('segS', SIZE_ORDER, 'size', SIZE_ORDER.map(function (k) { return SIZE_NAME[k]; }));
    if (opt.size === 'custom') {
      $('sizenote').innerHTML = '<label>Width <input type="number" id="cW" min="30" max="240" value="' + (adv.cw || 60) + '" style="width:70px"></label> <label>Height <input type="number" id="cH" min="20" max="160" value="' + (adv.ch || 40) + '" style="width:70px"></label> tiles <span id="cInfo" style="color:var(--mute)"></span>';
      var cinfo = function () { var n = (adv.cw || 60) * (adv.ch || 40); $('cInfo').textContent = '\u00b7 ' + n.toLocaleString() + ' tiles (30\u2013240 wide, 20\u2013160 high). A globe keeps the same number of tiles in its own shape.'; };
      cinfo();
      ['cW', 'cH'].forEach(function (id) { $(id).onchange = function () { var lo = id === 'cW' ? 30 : 20, hi = id === 'cW' ? 240 : 160, v = Math.max(lo, Math.min(hi, Math.round(+this.value || lo))); this.value = v; adv[id === 'cW' ? 'cw' : 'ch'] = v; renderStart(); }; $(id).onkeydown = function (e) { e.stopPropagation(); }; });
    } else $('sizenote').textContent = SIZE_NOTE[opt.size] || '';
    var DF = R.DIFFICULTY;
    seg('segD', DF.order, 'difficulty', DF.order.map(function (k) { return DF[k].name; }));
    $('diffnote').textContent = (DF[opt.difficulty] || DF.prince).desc;
    seg('segM', MAP_ORDER, 'mapType', MAP_ORDER.map(function (k) { return MAP_NAME[k]; }));
    renderHot(maxR);
    var has = false; try { has = !!localStorage.getItem(SAVE); } catch (e) { }
    $('cont').hidden = !has;
    var played = true; try { played = !!localStorage.getItem('con.played'); } catch (e) { }
    $('firstGame').hidden = played; $('firstGame').style.display = played ? 'none' : 'flex';
  }
  try { $('tutOn').checked = !localStorage.getItem('con.played'); } catch (e) { $('tutOn').checked = true; }
  $('civpick').onclick = function (e) { var b = e.target.closest('[data-civ]'); if (!b) return; opt.civ = +b.dataset.civ; opt.alt = false; renderStart(); };
  /* hotseat: how many people play on this computer, and the other players' nations */
  function renderHot(maxR) {
    opt.players = Math.max(1, Math.min(4, opt.players || 1));
    var most = Math.min(4, maxR); if (opt.players > most) opt.players = most;
    seg('segP', [1, 2, 3, 4].filter(function (n) { return n <= most; }), 'players', ['Just me', '2', '3', '4']);
    var hot = (opt.hot || []).filter(function (k, i, a) { return k !== opt.civ && R.CIVS[k] && a.indexOf(k) === i; });
    for (var k = 0; hot.length < opt.players - 1 && k < R.CIVS.length; k++) if (k !== opt.civ && hot.indexOf(k) < 0) hot.push(k);
    opt.hot = hot.slice(0, opt.players - 1);
    if (opt.players > 1 && opt.rivals < opt.players) opt.rivals = Math.min(maxR, opt.players);
    var h = '';
    if (opt.players > 1) {
      h = '<div style="font-size:14.5px"><b>Player 1</b>: the ' + esc(R.CIVS[opt.civ].name) + ' (chosen above)</div>';
      opt.hot.forEach(function (ci, n) {
        h += '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin-top:6px"><b>Player ' + (n + 2) + '</b> <select data-hot="' + n + '">' +
          R.CIVS.map(function (c, i) { return i === opt.civ || (opt.hot.indexOf(i) >= 0 && i !== ci) ? '' : '<option value="' + i + '"' + (i === ci ? ' selected' : '') + '>' + esc(c.name) + ' (' + esc(c.leader) + ')</option>'; }).join('') + '</select></label>';
      });
      h += '<div class="setnote">Players take turns on this computer; a screen hides the map while the next one takes over. The other players count among the rivals, and at least one nation is led by the computer. Scenarios and challenges are for one player.</div>';
    }
    $('hotpick').innerHTML = h;
    $('hotpick').querySelectorAll('[data-hot]').forEach(function (s) { s.onchange = function () { opt.hot[+s.dataset.hot] = +this.value; renderStart(); }; s.onkeydown = function (e) { e.stopPropagation(); }; });
  }
  function opt0civ() { return opt.civ; }
  function setStartCiv(k) { if (k >= 0 && R.CIVS[k]) opt.civ = k; }
  function enterGame() {
    syncLooks();
    Render.leaderLooks(E.S.civs.filter(function (c) { return c.alt && R.ALT_LEADERS[c.name]; }).map(function (c) { return { name: c.name, look: R.ALT_LEADERS[c.name].look }; }));
    started = true; overShown = false; queue = []; modalQueue = [];
    applyPalette();
    $('start').hidden = true; $('top').hidden = false; $('panel').hidden = false; $('right').hidden = false;
    $('toasts').innerHTML = '';
    var u = E.unitsOf(me)[0], c = E.citiesOf(me)[0];
    view.z = Render.art.ready && Render.art.on ? 1.5 : 1.15;
    if (c) centerOn(c.x, c.y, true); else if (u) centerOn(u.x, u.y, true);
    updateVis(); renderTop(); renderPanel(); advIdx = 0; advHidden = false; renderAdvisor();
  }
  // a first game: a gentle setup chosen for learning
  $('firstGo').onclick = function () {
    var ri = 0; R.CIVS.forEach(function (c, i) { if (c.name === 'Romans') ri = i; });
    opt.civ = ri; opt.rivals = 3; opt.size = 'small'; opt.difficulty = 'chieftain'; opt.mapType = 'pangaea';
    adv.turns = 400; adv.barbs = 'rare'; adv.aggr = 'peaceful'; adv.era = 0;
    $('tutOn').checked = true; renderStart(); $('begin').click();
  };
  /* saved setups: name the current settings, then start a new game with them in one click */
  function setupList() { try { return JSON.parse(localStorage.getItem('con.setups') || '[]'); } catch (e) { return []; } }
  function setupSave(l) { try { localStorage.setItem('con.setups', JSON.stringify(l)); } catch (e) { } }
  function useSetup(st) {
    Object.keys(st.opt).forEach(function (k) { opt[k] = st.opt[k]; });
    Object.keys(st.adv).forEach(function (k) { adv[k] = st.adv[k]; });
    if (opt.civ >= R.CIVS.length) opt.civ = 0;
    renderStart();
  }
  function renderSetups() {
    var l = setupList(), h = '<span class="lbl">Saved setups</span>';
    l.forEach(function (st, i) { h += '<span class="chipbtn" title="' + esc(setupDesc(st)) + '"><button data-su="' + i + '">' + esc(st.name) + '</button><button class="go1" data-sgo="' + i + '" title="Start a new game with this setup">Play \u25b6</button><button data-sdel="' + i + '" title="Forget this setup">\u00d7</button></span>'; });
    h += '<button class="btn" id="setupAdd" style="min-height:30px">Save this setup\u2026</button>';
    $('setups').innerHTML = h;
    $('setups').querySelectorAll('[data-su]').forEach(function (b) { b.onclick = function () { useSetup(setupList()[+b.dataset.su]); toast('Setup \u201c' + setupList()[+b.dataset.su].name + '\u201d loaded.'); }; });
    $('setups').querySelectorAll('[data-sgo]').forEach(function (b) { b.onclick = function () { useSetup(setupList()[+b.dataset.sgo]); $('begin').click(); }; });
    $('setups').querySelectorAll('[data-sdel]').forEach(function (b) { b.onclick = function () { var l2 = setupList(); l2.splice(+b.dataset.sdel, 1); setupSave(l2); renderSetups(); }; });
    $('setupAdd').onclick = function () {
      var name = (window.prompt('A name for this setup:', R.CIVS[opt.civ].name + ', ' + (MAP_NAME[opt.mapType] || opt.mapType) + ', ' + R.DIFFICULTY[opt.difficulty].name) || '').trim();
      if (!name) return;
      var l2 = setupList().filter(function (st) { return st.name !== name; });
      l2.push({ name: name.slice(0, 40), opt: JSON.parse(JSON.stringify(opt)), adv: JSON.parse(JSON.stringify(adv)) }); if (l2.length > 12) l2.shift();
      setupSave(l2); renderSetups();
    };
  }
  function setupDesc(st) { var o = st.opt; return (R.CIVS[o.civ] ? R.CIVS[o.civ].name : '?') + ' \u00b7 ' + (MAP_NAME[o.mapType] || o.mapType) + ' \u00b7 ' + (SIZE_NAME[o.size] || o.size) + ' \u00b7 ' + o.rivals + ' rivals \u00b7 ' + (R.DIFFICULTY[o.difficulty] || {}).name; }
  renderSetups();
  $('begin').onclick = function () {
    if (window.Sound) Sound.init();
    me = 0; sel = null;
    var sd = parseInt(($('aSeed').value || '').replace(/[^0-9]/g, ''), 10);
    var hotGame = opt.players > 1 && opt.hot.length;
    hotQ = {}; hotSizes = {};
    E.newGame({ alt: !!opt.alt, civ: opt.civ, rivals: opt.rivals, size: opt.size, difficulty: opt.difficulty, mapType: opt.mapType, seed: sd || undefined, adv: adv, hot: hotGame ? opt.hot.slice(0, opt.players - 1) : undefined });
    E.S.tutOn = !!($('tutOn') && $('tutOn').checked); if (E.S.tutOn) E.S.tutF = { startTurn: E.S.turn };
    try { localStorage.setItem('con.played', '1'); } catch (e) { }
    enterGame();
    var cvm = myCiv();
    if (hotGame) { hotHandTo(me, function () { toast('The ' + myCiv().name + ' begin their story. Choose a site and found your ' + (E.S.era ? 'first cities' : 'first city') + '.', 'good'); startHumanTurn(); }); return; }
    toast('The ' + cvm.name + ' begin their story in ' + E.yearOf(E.S.turn) + '. Choose a site and found your ' + (E.S.era ? 'first cities' : 'first city') + '.', 'good');
    startHumanTurn();
  };
  function loadSaved() {
    if (window.Sound) Sound.init();
    var d;
    try { d = JSON.parse(localStorage.getItem(SAVE)); } catch (err) { d = null; }
    if (!d) { toast('Could not load the saved game.', 'alert'); return; }
    unpack(d.data).then(function (txt) {
      E.load(txt); me = E.S.hot ? loadMe() : d.me; sel = null;
      enterGame(); startHumanTurn(); toast('Welcome back. It is ' + E.yearOf(E.S.turn) + '.', 'good');
    }).catch(function (err) { console.error(err); toast('Could not load the saved game.', 'alert'); });
  }
  $('cont').onclick = loadSaved;
  $('loadFile').onclick = function () { pickSaveFile(); };
  // drop a save file anywhere on the page to load it
  document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault(); });
  document.addEventListener('drop', function (e) {
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (!f || !/\.(chron|json|txt)$/i.test(f.name)) return;
    e.preventDefault(); if (modalOpen && started) return;
    var rd = new FileReader(); rd.onload = function () {
      if (!started || !E.S || E.S.over) { loadSaveText(rd.result); return; }
      showModal('Load this save?', '<p>Load ' + esc(f.name) + '? The game you are playing now will be left without saving.</p><div class="go"><button class="btn" data-close>Keep playing</button><button class="btn primary" id="dropGo">Load it</button></div>');
      $('dropGo').onclick = function () { loadSaveText(rd.result); };
    }; rd.readAsText(f);
  });
  $('hallBtn').onclick = function () { openHall(); };
  $('installBtn').onclick = function () { installApp(); };
  /* the Hall of Fame and achievements, from the start screen or the menu */
  function openHall(t) {
    function render(t0) {
      $('mbody').innerHTML = '<div class="tabs"><button class="tab' + (t0 !== 'ach' ? ' on' : '') + '" data-ht="hof">Hall of Fame</button><button class="tab' + (t0 === 'ach' ? ' on' : '') + '" data-ht="ach">Achievements</button></div>' +
        (t0 === 'ach' ? Legacy.achHtml() : Legacy.hofHtml()) + '<p style="font-size:12.5px;color:var(--mute);margin:10px 0 0">Kept in this browser only.</p><div class="go"><button class="btn primary" data-close>Close</button></div>';
      $('mbody').querySelectorAll('[data-ht]').forEach(function (b) { b.onclick = function () { render(b.dataset.ht); }; });
    }
    showModal('Hall of Fame', ''); render(t || 'hof');
  }
  document.addEventListener('click', function (e) { if (window.Sound && e.target.closest && e.target.closest('.btn, .tab, .chip, .opt[data-pr], .opt[data-ded]')) Sound.play('click'); }, true);
  function backToStart() {
    document.body.classList.remove('editing'); if ($('edPanel')) $('edPanel').hidden = true;
    started = false; sel = null; $('top').hidden = true; $('panel').hidden = true; $('right').hidden = true; $('toasts').innerHTML = '';
    demoWorld(); renderStart(); $('start').hidden = false;
  }
  function demoWorld() {
    E.newGame({ civ: 0, rivals: 3, size: 'small', allAI: true });
    for (var i = 0; i < 70; i++) E.endTurn();
    var cs = E.S.cities.slice().sort(function (a, b) { return b.size - a.size; });
    view.z = 1.25;
    if (cs[0]) centerOn(cs[0].x - 3, cs[0].y, true);
    dirty = true;
  }

  window.addEventListener('resize', function () { resize(); clampCam(); if (started) renderTop(); });
  var ART = 'chronicle-art-style';
  try { if (localStorage.getItem(ART) === 'drawn') Render.setArt(false); } catch (e) { }
  Render.loadArt(function (ok) { dirty = miniDirty = true; if (ok && started && view.z < 1.3) zoomAt(1.5 / view.z); if (sel) renderPanel(); });
  window.ChronicleUI = { select: function (u) { select(u); }, state: function () { return drawState(); }, view: view, screenOf: function (x, y) { var w = Render.worldOf(x, y); return [(w[0] - view.cx) * view.z + view.W / 2, (w[1] - view.cy) * view.z + view.H / 2]; } };
  window.__chronicleAutosave = function () { return autosave(); };
  resize();
  try { demoWorld(); } catch (err) { console.error(err); }
  renderStart();
  requestAnimationFrame(frame);
})();

  /* ---------- log, menu, game over ---------- */
  var logF = 'all', logN = '';
  var WAR_T = { war: 1, peace: 1, combat: 1, capture: 1, captured: 1, razed: 1, cityLost: 1, lost: 1, nuke: 1, ally: 1, alliance: 1, surrender: 1, vassal: 1, grievance: 1 };
  function logMatch(e) {
    if (logF === 'war') return !!WAR_T[e.type] || /\bwar\b|captur|razed|attack|siege|invad/i.test(e.text || '');
    if (logF === 'wonders') return /^wonder/.test(e.type) || /\bwonder\b/i.test(e.text || '');
    if (logF === 'mine') { if (e.city != null) { var c = E.cityById(e.city); if (c && c.civ === me) return true; } return e.x != null && E.inb(e.x, e.y) && E.tileOwner(e.x, e.y) === me && e.civ === me; }
    if (logF === 'nation') return logN !== '' && (e.civ === +logN || e.other === +logN);
    return true;
  }
  function openLog() {
    markUnread(0);
    var all = E.S.log.filter(function (e) { return relevant(e) && e.type !== 'over' && !(e.type === 'combat' && e.civ !== me && e.other !== me); });
    var items = all.filter(logMatch).slice(-120).reverse();
    var met = E.S.civs.filter(function (o) { return o.id !== me && (myCiv().met || {})[o.id]; });
    var seg = '<div class="seg" style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:10px">' + [['all', 'Everything'], ['war', 'War'], ['wonders', 'Wonders'], ['mine', 'Your cities']].map(function (f) { return '<button class="btn' + (logF === f[0] ? ' primary' : '') + '" data-lf="' + f[0] + '">' + f[1] + '</button>'; }).join('') +
      '<select id="logN"><option value="">A nation\u2026</option>' + met.map(function (o) { return '<option value="' + o.id + '"' + (logF === 'nation' && +logN === o.id ? ' selected' : '') + '>' + esc(o.name) + '</option>'; }).join('') + '</select></div>';
    var h = seg + (items.length ? items.map(function (e, n) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line);cursor:' + (e.x != null ? 'pointer' : 'default') + '" data-log="' + n + '"><span>' + esc(e.text) + '</span><span class="num" style="color:var(--mute);font-size:13px">' + esc(E.yearOf(e.turn)) + '</span></div>'; }).join('') : '<p style="color:var(--mute)">' + (logF === 'all' ? 'Nothing yet. History is waiting to be written.' : 'Nothing of that kind yet.') + '</p>');
    showModal('Chronicle', h);
    $('mbody').querySelectorAll('[data-lf]').forEach(function (b) { b.onclick = function () { logF = b.dataset.lf; openLog(); }; });
    $('logN').onchange = function () { logN = this.value; logF = logN === '' ? 'all' : 'nation'; openLog(); };
    $('mbody').querySelectorAll('[data-log]').forEach(function (r) { r.onclick = function () { var e = items[+r.dataset.log]; if (e.x != null) { closeModal(); centerOn(e.x, e.y); } }; });
  }
  function autoList() {
    var l = [];
    for (var k = 0; k < AUTO_N; k++) { var m = autoMeta(k); if (m) l.push([k, m]); }
    if (!l.length) return '';
    l.sort(function (a, b) { return b[1].at - a[1].at; });
    return '<div class="lbl">Recent autosaves</div>' + l.map(function (q) { return '<div class="row" style="padding:5px 0;border-bottom:1px solid var(--line)"><span>' + esc(q[1].civ) + ', ' + esc(q[1].year) + ' (turn ' + q[1].turn + ')</span><button class="btn" data-aload="' + q[0] + '" style="min-height:30px">Load</button></div>'; }).join('');
  }
  function openMenu() {
    var slots = [1, 2, 3, 4, 5, 6].map(function (n) {
      var meta = null; try { meta = JSON.parse(localStorage.getItem(SAVE + '-meta-' + n) || 'null'); } catch (e) { }
      return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>Slot ' + n + ': ' + (meta ? esc(meta.civ) + ', ' + esc(meta.year) + ' (turn ' + meta.turn + ')' : '<span style="color:var(--mute)">empty</span>') + '</span><span style="display:flex;gap:6px"><button class="btn" data-save="' + n + '" style="min-height:32px">Save</button>' + (meta ? '<button class="btn" data-load="' + n + '" style="min-height:32px">Load</button><button class="btn" data-sdel="' + n + '" style="min-height:32px" title="Empty this slot">\u00d7</button>' : '') + '</span></div>';
    }).join('');
    var artOn = Render.art.on;
    var h = '<div class="row" style="margin-bottom:10px;font-size:15px"><span>Graphics: <b>' + (artOn ? 'Freeciv Amplio2 artwork' : 'Hand-drawn') + '</b></span><button class="btn" id="mArt">' + (artOn ? 'Use hand-drawn art' : 'Use Freeciv artwork') + '</button></div>' +
      '<div class="go" style="margin-top:0"><button class="btn" id="mPhoto" title="Hide the interface, choose the light and the season, and save a picture">Photo mode</button><button class="btn" id="mSaves">Saved games\u2026</button><button class="btn" id="mSave">Quick save</button><button class="btn" id="mLoad">Load autosave</button><button class="btn" id="mFileSave" title="Download this game as a file you can keep or move to another browser">Download save file</button><button class="btn" id="mFileLoad" title="Load a game from a .chron save file">Load save file</button><button class="btn" id="mExport">Export save</button><button class="btn" id="mImport">Import save</button><button class="btn primary" id="mNew">New game</button></div>' +
      '<div class="lbl">Save slots</div>' + slots + autoList() + '<div id="mIO"></div>' +
      '<div class="lbl">Sound</div><div class="audrow"><label><input type="checkbox" id="auM"' + (Sound.prefs.music ? ' checked' : '') + '> Music</label><input type="range" id="auMv" min="0" max="1" step="0.05" value="' + Sound.prefs.mv + '" aria-label="Music volume">' +
      '<label><input type="checkbox" id="auS"' + (Sound.prefs.sfx ? ' checked' : '') + '> Sound effects</label><input type="range" id="auSv" min="0" max="1" step="0.05" value="' + Sound.prefs.sv + '" aria-label="Effects volume">' +
        '<label><input type="checkbox" id="auA"' + (Sound.prefs.amb !== false ? ' checked' : '') + '> Sounds of the world</label><input type="range" id="auAv" min="0" max="1" step="0.05" value="' + (Sound.prefs.av == null ? 0.5 : Sound.prefs.av) + '" aria-label="Volume of the sounds of the world"></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:4px 0 6px"><input type="checkbox" id="auAnthem"' + (Sound.prefs.anthem !== false ? ' checked' : '') + '> National anthems: when you meet a nation, at the start of your golden ages, for great deeds and when a nation falls</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:4px 0 10px"><input type="checkbox" id="auCrier"' + (crierOn() ? ' checked' : '') + (window.speechSynthesis ? '' : ' disabled') + '> Town crier: the great news read aloud' + (window.speechSynthesis ? '' : ' (this browser has no voice)') + '</label>' +
      '<div class="lbl">Notifications</div><div class="go" style="margin:0 0 10px;justify-content:flex-start"><button class="btn" id="mNotify">Choose which messages pop up\u2026</button></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mSeasons"' + (seasonsOn() ? ' checked' : '') + '> Seasons on the map (snow, blossom, autumn woods, sea ice)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mWeather"' + (prefOn('con.weather') ? ' checked' : '') + '> Weather: rain, snow, storms at sea, sandstorms and morning fog</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mLetters"' + (prefOn('con.letters') ? ' checked' : '') + '> Ambassadors\u2019 letters open as they arrive (otherwise read them in the Nations screen)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mWild"' + (prefOn('con.wildlife') ? ' checked' : '') + '> Wildlife, caravans and merchant ships on trade routes, region names, and smoke over battlefields and burning cities</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mWater"' + (prefOn('con.water') ? ' checked' : '') + '> Moving water, surf and idle units (turn off if the map feels slow)</label>' +
      a11yHtml() + '<div class="lbl">Pace and view</div><div class="row" style="font-size:14.5px;margin:0 0 10px;justify-content:flex-start;gap:8px">Animation speed <select id="mSpeed">' + [['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant (no animation)']].map(function (o) { return '<option value="' + o[0] + '"' + (prefGet('speed', 'normal') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="row" style="font-size:14.5px;margin:0 0 10px;justify-content:flex-start;gap:8px">Map sharpness <select id="mQuality">' + [['auto', 'Auto (sharp, softer when the map is slow)'], ['sharp', 'Always sharp'], ['fast', 'Fast (normal density)']].map(function (o) { return '<option value="' + o[0] + '"' + (prefGet('quality', 'auto') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mQuick"' + (quickTurns() ? ' checked' : '') + '> Quick rival turns: redraw the map only now and then while rivals move (much faster on big maps)</label>' +
      '<div class="row" style="font-size:14.5px;margin:0 0 10px;justify-content:flex-start;gap:8px">At the start of each turn <select id="mDigest">' + [['panel', 'a digest panel at the side'], ['window', 'a report window'], ['off', 'nothing']].map(function (o) { return '<option value="' + o[0] + '"' + (digestMode() === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mReplay"' + (prefGet('replay', 'on') === 'on' ? ' checked' : '') + '> Replay the moves of foreign units you can see at the start of each turn</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mAutoEnd"' + (prefGet('autoend', 'off') === 'on' ? ' checked' : '') + '> End the turn by itself when no unit or city needs orders</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mTechCard"' + (prefGet('techcard', 'on') === 'on' ? ' checked' : '') + '> Show a card of what each new technology unlocks</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mFlat"' + (Render.isFlat() ? ' checked' : '') + '> Flat map view: plain colours, no scenery (Shift V)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mGrid"' + (Render.isGrid() ? ' checked' : '') + '> Grid lines (Shift G)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:-6px 0 10px"><input type="checkbox" id="mRealm"' + (Render.isRealms() ? ' checked' : '') + '> Names of nations across their land (zoomed out)</label>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:14.5px;margin:0 0 10px"><input type="checkbox" id="mDay"' + (prefOn('con.daynight') ? ' checked' : '') + '> Day and night (a gentle dusk and night every few turns, with lamps in the cities)</label>' +
      '<div class="lbl">Wonder announcements</div><div class="seg" id="wfxSeg" style="margin-bottom:10px">' + [['all', 'Every wonder'], ['mine', 'Mine and lost races'], ['off', 'Short notes only']].map(function (o) { return '<button data-v="' + o[0] + '"' + (wfxMode() === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>'; }).join('') + '</div>' +
      '<div class="go" style="margin:0 0 10px"><button class="btn" id="mAdv">Advisors and tutorial</button><button class="btn" id="mMods">Rules and mods</button>' + (installed() ? '' : '<button class="btn" id="mInstall">Install as an app</button>') + '<button class="btn" id="mPedia">Open the Civilopedia (F1)</button><button class="btn" id="mReports">Reports and world replay</button><button class="btn" id="mHall">Hall of Fame</button></div>' +
      '<div class="lbl">How to play</div><div style="font-size:14.5px;line-height:1.6">' +
      '<p style="margin:0 0 8px">Found cities with Settlers on grassland or plains near food. Cities grow, work the land around them (food, shields, trade), and build units, buildings and wonders. Trade becomes science and gold; set the split in the top bar.</p>' +
      '<p style="margin:0 0 8px"><b>Map:</b> drag to pan, scroll to zoom, click the minimap to jump. <b>Units:</b> click a unit, then click a neighbouring tile to move or attack, or a distant tile to march there. Right-click sends the selected unit. Hovering shows routes and battle odds.</p>' +
      '<p style="margin:0 0 8px"><b>Keys</b> (press <b>?</b> in game for the full list)<b>:</b> Q W E A D Z X C or the number pad move the selected unit; B found city; F fortify; Space skip; N next unit; G go to; T research; H centre; Enter end turn; arrow keys pan; + and \u2212 zoom. Workers: R road or railroad, I farm, M mine, O clear forest, J transform, Y fortress, P clean pollution, U automate. Shift+U upgrade. L boards or leaves a ship in port. S sentry; K group move (all units on the tile move together); V government. Shift-click a build option to queue it.</p>' +
      '<p style="margin:0 0 8px"><b>Governments</b> (V): Despotism cuts tiles producing more than 2; Monarchy removes that and keeps strong martial law; Republic and Democracy add +1 trade on tiles with trade but make citizens unhappy for every military unit outside your borders. Changing government costs ' + R.REVOLUTION_TURNS + ' turns of anarchy.</p>' +
      '<p style="margin:0 0 8px"><b>Diplomacy:</b> in Nations, Talk to a leader to trade technologies and gold, give gifts, form or end alliances and demand tribute. Attitude reflects how they feel about you. <b>Caravans</b> (Trade) open a lasting trade route between cities at least ' + R.TRADE.minDist + ' tiles apart (more for foreign or overseas cities) or add their shields to a wonder. <b>Tribal villages</b> may give gold, technology, units or maps, or hide barbarians. <b>Barbarians</b> raid from camps on land, and by sea, and sack cities they reach. March a military unit into a camp (after defeating its guard) to destroy it for gold.</p>' +
      '<p style="margin:0 0 8px"><b>Ages:</b> historic moments (wonders, discoveries, firsts, great people, conquests) earn era score. When the world enters a new era, a high score brings a <b>Golden Age</b> and a low one a <b>Dark Age</b>. Click the age beside the turn counter to see your score and pick a dedication.</p>' +
      '<p style="margin:0 0 8px"><b>Districts:</b> Campus, Holy Site, Commercial Hub, Port, Industrial Zone, Theater Square and Encampment are built like buildings but stand on a tile of the city. What lies next to them decides what they yield: mountains for a Campus, rivers for a Commercial Hub, mines for an Industrial Zone. Use Choose site in the city screen.</p>' +
      '<p style="margin:0 0 8px"><b>Culture and climate:</b> Great Writers, Artists and Musicians create Great Works for slots in your buildings; works, wonders and natural wonders bring tourism, and dominating every nation\u2019s culture wins the game (Reports \u2192 Culture and tourism). Industry warms the world: rising seas drown coastal lowlands unless a Flood Barrier protects them (Reports \u2192 Climate). Trade routes show on the map; keep raiders off them. <b>Sound:</b> music and effects can be set under Menu.</p>' +
      '<p style="margin:0 0 8px"><b>Advisors:</b> the card beside the minimap shows your advisors\u2019 most urgent advice; Show me takes you there, All lists everything. Turn it, or the tutorial, on and off under Menu \u2192 Advisors and tutorial.</p>' +
      '<p style="margin:0 0 8px"><b>Loyalty and governors:</b> big foreign cities nearby pull your border cities away; a city at 0 loyalty rebels. Garrisons, happiness and <b>governors</b> (Cities \u2192 Governors) keep them loyal. Units earn <b>experience</b> and promotions in battle (a green arrow over the unit), and battles bring <b>Great Generals</b>.</p>' +
      '<p style="margin:0 0 8px"><b>Leaders</b> have temperaments and agendas, and remember grievances: wars you start, cities you take, alliances you break. Talk to a leader to see why they feel as they do. From the Medieval era the <b>World Congress</b> votes on resolutions every so often; city-state allies give you more delegates.</p>' +
      '<p style="margin:0 0 8px"><b>Religion:</b> temples, cathedrals and holy places make <b>faith</b>. Adopt a pantheon at ' + R.RELIGION.pantheon + ' faith; later a <b>Great Prophet</b> appears who can found a religion in one of your cities. Religions spread from city to city by themselves; buy <b>Missionaries</b> with faith to spread yours faster. Open <b>Religion</b> in the top bar.</p>' +
      '<p style="margin:0 0 8px"><b>City-states</b> are small independent cities. Visit them from Nations (or click their city) to give gold; give them a military unit standing in their land; complete their quests; protect them from barbarians and attackers. Friends (' + R.CS.friend + ' influence) and the one ally (' + R.CS.ally + '+, more than anyone) get food, gold, culture or units depending on the city-state, and the ally gets its resources and UN vote. Each has a unique ally bonus, and allies fight at your side. With an army nearby you can demand tribute, but the others will think less of you. Conquering one angers all the others.</p>' +
      '<p style="margin:0 0 8px"><b>Workers</b> build roads (moving along a road costs a third of a move, and roads add trade on grassland, plains and desert), farms (+1 food, need water next to them) and mines (+2 shields on hills). <b>Ships</b> are built in coastal cities after Map Making. Move a land unit onto a ship next to it (or press L in port) to board, sail, then move it onto land to go ashore. A Harbour adds food on ocean tiles.</p>' +
      '<p style="margin:0">Defence improves on hills (+50%), forest (+25%), mountains (+100%) and rivers (+25%), when fortified or in a city (+50%), inside a Fortress (×2), and behind City Walls (×2; Coastal Fortresses against ships, SAM Batteries against aircraft). Pikemen are twice as strong against mounted units. Units that win battles may become veterans (+50%). Old units can be upgraded for gold inside your cities (Shift+U).</p>' +
      '<p style="margin:8px 0 0"><b>Later ages:</b> Railroads (R on a road, after Railroad) make movement free and add a shield. Engineers work twice as fast and can transform terrain (J); Workers can also clear forest (O), build Fortresses (Y) and Airbases, and clean pollution (P). Factories, power plants and big cities pollute; polluted tiles yield half, and too much pollution brings global warming. Mass Transit and Recycling Centers help. Aircraft fly over anything but must end their turn in a city, on an Airbase or aboard a Carrier within their fuel limit; only fighters can shoot down planes. Diplomats and Spies walk into a foreign city to open an embassy, steal a technology, sabotage, or buy the city with a revolt. Every nation has a unique ability, unit and building: see the start screen.</p>' +
      '<p style="margin:8px 0 0"><b>Resources:</b> strategic resources unlock units: Horses for mounted units, Iron for swordsmen and early warships, Saltpeter for cannon and artillery, Coal for ironclads and transports, Oil for tanks, modern ships and aircraft, Aluminium for stealth aircraft and spaceship frames, Uranium for nuclear plants. Most only appear once you know the right technology. Each different luxury (gold, silk, tea, marble and many more) makes citizens content in every city, with diminishing returns after the first ' + R.LUX_CONTENT.full + '. A resource counts once it is inside your borders with a road, mine or farm on it; you can also trade for one in Nations. <b>Terrain:</b> jungle and swamp are poor until cleared (O); glaciers are nearly worthless. Triremes and Longships must stay within two tiles of land.</p>' +
      '<p style="margin:8px 0 0"><b>Culture:</b> temples, libraries, cathedrals, wonders and more give each city culture every turn. As a city\u2019s culture grows (Fledgling, Developing, Refined, Influential, Legendary) its borders reach further, claiming land and resources. Nearby foreign cities pull on a city\u2019s loyalty. Culture and wonders also earn <b>Great People</b>: Scientists (discover a technology or found an Academy), Artists (a masterpiece of culture), Merchants (a fortune in gold), Engineers (finish a wonder) and Generals (inspire troops or found a Military Academy). Any of them can instead start a <b>celebration</b>: +1 shield and +1 trade on productive tiles and +50% culture for ' + R.GOLDEN_TURNS + ' turns.</p>' +
      '<p style="margin:8px 0 0"><b>Winning:</b> conquer every rival, or be first to land a spaceship on Alpha Centauri: once anyone builds the Apollo Program, nations with Space Flight build Structurals, Components and Modules and launch from the Nations screen. Otherwise the highest score in 2000 AD wins.</p>' +
      '<p style="margin:8px 0 0"><b>Happiness:</b> each city has a few content citizens (4 on Normal, fewer as your empire grows); the rest are unhappy. When unhappy citizens outnumber happy ones the city falls into civil disorder and produces nothing. Temples, Amphitheatres and Cathedrals calm citizens, up to two garrisoned units each calm one, luxuries (set in the top bar, 2 per citizen) make citizens happy, and entertainers trade a worked tile for 2 luxuries.</p></div>' +
      '<p style="color:var(--mute);font-size:13px;margin-top:14px">Artwork: the Amplio2 tileset and nation flags from <a href="https://www.freeciv.org/" style="color:var(--acc2)">Freeciv</a>, by Hogne H\u00e5skjold, Peter Arbor, CapTVK, Eleazar and many other artists (full list in art/CREDITS.txt); the Earth maps come from Freeciv\u2019s scenarios by Daniel Gudlat and Daniel Markstedt, used under the GNU General Public License v2. Chronicle of Nations is likewise free software under the GNU GPL, version 2 or later.</p>' +
      '<p style="color:var(--mute);font-size:13px;margin-top:6px">Saves live in this browser only. World ' + (E.S.topo === 'band' ? 'globe, ' + E.S.w + ' tiles round × ' + E.S.h + ' rows' : E.S.w + '×' + E.S.h) + ' · ' + esc(MAP_NAME[E.S.mapType] || E.S.mapType) + (E.S.size ? ' · ' + (E.S.size === 'custom' ? 'custom size' : esc(SIZE_NAME[E.S.size] || E.S.size)) : '') + (E.S.startGap && E.S.startGap < 999 ? ' · nations started ' + E.S.startGap + '+ tiles apart' + (E.S.gap && E.S.startGap < E.S.gap ? ' (you asked for ' + E.S.gap + '; the map had no more room)' : '') : '') + ' · difficulty ' + esc(E.diff().name) + '.</p>';
    showModal('Menu', h);
    $('mSave').onclick = function () { autosave(); toast('Game saved.'); closeModal(); };
    $('mSaves').onclick = function () { closeModal(); openSaves(); };
    $('mPhoto').onclick = function () { closeModal(); photoMode(); };
    $('mPedia').onclick = function () { closeModal(); setTimeout(openPedia, 80); };
    $('mAdv').onclick = function () { closeModal(); setTimeout(openAdvisors, 80); };
    $('mMods').onclick = function () { closeModal(); setTimeout(openMods, 80); };
    if ($('mInstall')) $('mInstall').onclick = function () { closeModal(); setTimeout(installApp, 80); };
    $('mHall').onclick = function () { closeModal(); setTimeout(function () { openHall(); }, 80); };
    $('auM').onchange = function () { Sound.init(); Sound.set('music', this.checked); };
    $('mSpeed').onchange = function () { prefSet('speed', this.value); applySpeed(); };
    bindA11y();
    $('mQuality').onchange = function () { prefSet('quality', this.value); lowRes = false; resize(); };
    $('mReplay').onchange = function () { prefSet('replay', this.checked ? 'on' : 'off'); };
    $('mAutoEnd').onchange = function () { prefSet('autoend', this.checked ? 'on' : 'off'); };
    $('mTechCard').onchange = function () { prefSet('techcard', this.checked ? 'on' : 'off'); };
    $('mFlat').onchange = function () { Render.setFlat(this.checked); prefSet('flat', this.checked ? 'on' : 'off'); dirty = miniDirty = true; };
    $('mRealm').onchange = function () { Render.setRealms(this.checked); prefSet('realms', this.checked ? 'on' : 'off'); dirty = true; };
    $('mGrid').onchange = function () { Render.setGrid(this.checked); prefSet('grid', this.checked ? 'on' : 'off'); dirty = true; };
    $('mDay').onchange = function () { try { localStorage.setItem('con.daynight', this.checked ? 'on' : 'off'); } catch (e) { } Render.setDayNight(this.checked); dirty = true; };
    $('mQuick').onchange = function () { try { localStorage.setItem('con.quick', this.checked ? 'on' : 'off'); } catch (e) { } };
    $('mDigest').onchange = function () { try { localStorage.setItem('con.digest', this.value); } catch (e) { } if (this.value !== 'panel') hideDigest(); };
    $('mLetters').onchange = function () { try { localStorage.setItem('con.letters', this.checked ? 'on' : 'off'); } catch (e) { } };
    $('mWild').onchange = function () { try { localStorage.setItem('con.wildlife', this.checked ? 'on' : 'off'); } catch (e) { } Render.setWildlife(this.checked); dirty = true; };
    $('mWeather').onchange = function () { try { localStorage.setItem('con.weather', this.checked ? 'on' : 'off'); } catch (e) { } Render.setWeather(this.checked); dirty = true; };
    $('mWater').onchange = function () { try { localStorage.setItem('con.water', this.checked ? 'on' : 'off'); } catch (e) { } Render.setWaterAnim(this.checked); dirty = true; };
    $('mSeasons').onchange = function () { try { localStorage.setItem('con.seasons', this.checked ? 'on' : 'off'); } catch (e) { } Render.setSeasons(this.checked); dirty = true; renderTop(); };
    $('wfxSeg').onclick = function (ev) { var b = ev.target.closest('button'); if (!b) return; try { localStorage.setItem(WFX_KEY, b.dataset.v); } catch (e) { } this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); };
    $('auS').onchange = function () { Sound.init(); Sound.set('sfx', this.checked); Sound.play('click'); };
    $('auMv').oninput = function () { Sound.set('mv', +this.value); };
    $('auSv').oninput = function () { Sound.set('sv', +this.value); };
    $('auAnthem').onchange = function () { Sound.init(); Sound.set('anthem', this.checked); if (this.checked) Sound.anthem(myCiv().name, styleOf(myCiv()), false); };
    $('auA').onchange = function () { Sound.init(); Sound.set('amb', this.checked); };
    $('auAv').oninput = function () { Sound.set('av', +this.value); };
    $('auCrier').onchange = function () { try { localStorage.setItem('con.crier', this.checked ? 'on' : 'off'); } catch (e) { } if (this.checked) { cryQ = []; cryQ.push(crierLine({ text: 'The town crier is at your service.' })); crierNext(); } else if (window.speechSynthesis) window.speechSynthesis.cancel(); };
    $('mNotify').onclick = function () { closeModal(); openNotifySettings(); };
    $('auSv').onchange = function () { Sound.play('coin'); };
    $('mReports').onclick = function () { closeModal(); setTimeout(function () { openReports('demo'); }, 80); };
    $('mArt').onclick = function () {
      var on = !Render.art.on; Render.setArt(on);
      try { localStorage.setItem(ART, on ? 'freeciv' : 'drawn'); } catch (e) { }
      if (on && !Render.art.ready) toast('The artwork is still loading or could not be loaded.', 'alert');
      dirty = true; renderPanel(); closeModal();
    };
    $('mbody').querySelectorAll('[data-save]').forEach(function (b) { b.onclick = function () {
      var n = b.dataset.save;
      var meta = JSON.stringify(saveMeta());
      pack(E.save()).then(function (z) {
        if (storeSafe(SAVE + '-slot-' + n, z) && storeSafe(SAVE + '-meta-' + n, meta)) toast('Saved to slot ' + n + '.', 'good');
      });
      closeModal(); }; });
    $('mbody').querySelectorAll('[data-load]').forEach(function (b) { b.onclick = function () {
      var slot = b.dataset.load;
      unpack(localStorage.getItem(SAVE + '-slot-' + slot)).then(function (txt) {
        E.load(txt); me = loadMe(); sel = null; closeModal(); enterGame(); startHumanTurn(); toast('Loaded slot ' + slot + '.', 'good');
      }).catch(function (e) { console.error(e); toast('Could not load that slot.', 'alert'); }); }; });
    $('mbody').querySelectorAll('[data-aload]').forEach(function (b) { b.onclick = function () {
      var raw = null; try { raw = JSON.parse(localStorage.getItem(SAVE + '-auto-' + b.dataset.aload)); } catch (e) { }
      if (!raw) { toast('That autosave is gone.', 'alert'); return; }
      unpack(raw.data).then(function (txt) { E.load(txt); me = loadMe(); sel = null; closeModal(); enterGame(); startHumanTurn(); toast('Loaded the autosave from turn ' + E.S.turn + '.', 'good'); })
        .catch(function (e) { console.error(e); toast('Could not load that autosave.', 'alert'); }); }; });
    $('mExport').onclick = function () { pack(E.save()).then(showExport); };
    $('mFileSave').onclick = function () { downloadSave(); };
    $('mFileLoad').onclick = function () { pickSaveFile(); };
    $('mbody').querySelectorAll('[data-sdel]').forEach(function (b) { b.onclick = function () { var n = b.dataset.sdel; try { localStorage.removeItem(SAVE + '-slot-' + n); localStorage.removeItem(SAVE + '-meta-' + n); } catch (e) { } toast('Slot ' + n + ' emptied.'); openMenu(); }; });
    function showExport(txt) {
      $('mIO').innerHTML = '<div class="lbl">Your save (' + Math.round(txt.length / 1024) + ' KB)</div><textarea id="ioText" readonly style="width:100%;height:120px;background:#0f1412;color:var(--ink);border:1px solid var(--line);border-radius:8px;font:12px monospace"></textarea><div class="go" style="margin-top:6px"><button class="btn primary" id="ioCopy">Copy to clipboard</button></div>';
      $('ioText').value = txt;
      $('ioCopy').onclick = function () { try { navigator.clipboard.writeText(txt).then(function () { toast('Save copied. Paste it into a text file to keep it.', 'good'); }, function () { $('ioText').select(); toast('Select the text and copy it with Ctrl+C.'); }); } catch (e) { $('ioText').select(); } };
    }
    $('mImport').onclick = function () {
      $('mIO').innerHTML = '<div class="lbl">Paste a save</div><textarea id="ioText" style="width:100%;height:120px;background:#0f1412;color:var(--ink);border:1px solid var(--line);border-radius:8px;font:12px monospace"></textarea><div class="go" style="margin-top:6px"><button class="btn primary" id="ioLoad">Load this save</button></div>';
      $('ioLoad').onclick = function () {
        unpack($('ioText').value.trim()).then(function (txt) {
          E.load(txt); me = loadMe(); sel = null; closeModal(); enterGame(); startHumanTurn(); toast('Save imported.', 'good');
        }).catch(function () { toast('That does not look like a Chronicle of Nations save.', 'alert'); });
      };
    };
    $('mLoad').onclick = function () { closeModal(); loadSaved(); };
    $('mNew').onclick = function () { closeModal(); backToStart(); };
  }
  function showGameOver() {
    if (overShown) return; overShown = true;
    var o = E.S.over;
    if (o.hot && o.win && o.leader != null) me = o.leader;     // hotseat: the winning player's view
    if (o.win && window.Sound && Sound.anthem) setTimeout(function () { Sound.anthem(myCiv().name, styleOf(myCiv()), true); }, 600);
    var c = myCiv();
    var title = o.win ? (o.hot ? 'Victory for the ' + c.name : 'Victory') : o.how === 'defeat' ? 'Defeat' : 'The age has ended';
    var dres = o.how === 'daily' ? recordDaily() : null;
    var wres = E.S.weekly ? recordWeekly() : null;
    if (o.how === 'scenario') title = o.win ? 'Scenario won' : 'Scenario lost';
    if (o.how === 'daily') title = 'Daily challenge, ' + E.S.daily.date;
    var why = o.how === 'scenario' ? (o.win ? 'You have met every goal of ' + E.S.scen.name + '.' : o.why === 'lostcap' ? 'Your capital has fallen, and with it your hopes in ' + E.S.scen.name + '.' : 'Time ran out before every goal of ' + E.S.scen.name + ' was met.') :
      o.how === 'daily' ? 'Your score is ' + E.score(me) + (dres ? ', ' + ordinal(dres.rank) + ' of ' + dres.of + ' nations. Your best today is ' + dres.score + '.' : '.') + ' Come back tomorrow for a new world.' :
      o.how === 'conquest' ? 'Every rival has fallen. The world is yours.' :
      o.how === 'defeat' ? 'Your last city has fallen and your people are scattered.' :
      o.how === 'culture' ? (o.win ? 'Your culture dominates every nation on Earth. The works and wonders of the ' + c.name + ' are the envy of every people.' : 'The culture of the ' + E.civ(o.leader).name + ' has become the world\u2019s own.') :
      o.how === 'diplomatic' ? (o.win ? 'The United Nations has elected you World Leader.' : 'The United Nations has elected the ' + E.civ(o.leader).name + ' World Leader.') :
      o.how === 'religious' ? (o.win ? 'Most cities of every nation now follow your faith. The ' + c.name + ' have won the world\u2019s heart.' : 'The faith of the ' + E.civ(o.leader).name + ' is now followed in most cities of every nation.') :
      o.how === 'economic' ? (o.win ? 'For twenty years your merchants have earned half of all the world\u2019s gold. The world runs on the ' + c.name + '\u2019s money.' : 'The ' + E.civ(o.leader).name + ' have taken the world\u2019s purse: their merchants earn half of all its gold.') :
      o.how === 'space' ? (o.win ? 'Your spaceship has reached Alpha Centauri. The ' + c.name + ' carry humanity to the stars.' : 'The ' + E.civ(o.leader).name + ' spaceship reached Alpha Centauri first.') :
      (o.win ? 'You hold the highest score as the millennium closes.' : 'The ' + E.civ(o.leader).name + ' lead the world as the millennium closes.');
    if (wres) why += ' Weekly challenge ' + E.S.weekly.week + ': your best result this week is a score of ' + wres.score + (wres.won ? ' with a victory' : '') + '.';
    var rows = E.S.civs.filter(function (k) { return E.isNation(k); }).sort(function (a, b) { return E.score(b.id) - E.score(a.id); }).map(function (k) {
      return '<tr><td><span class="sw" style="background:' + k.color + '"></span>' + esc(k.name) + (k.id === me ? ' (you)' : '') + (k.alive ? '' : ' — destroyed') + '</td><td class="r num">' + E.score(k.id) + '</td></tr>';
    }).join('');
    var fin = Legacy.finish(), fresh = fin.fresh;
    var tabs = [['sum', 'Result'], ['verdict', 'The historians\u2019 verdict'], ['stats', 'Statistics'], ['nums', 'The world in numbers'], ['story', 'Your story'], ['ach', 'Achievements' + (fresh.length ? ' (+' + fresh.length + ')' : '')], ['hof', 'Hall of Fame']];
    function body(t) {
      if (t === 'stats') return statsHtml();
      if (t === 'nums') return worldNumbersHtml();
      if (t === 'verdict') return verdictHtml();
      if (t === 'story') return '<p style="margin:0 0 8px;color:var(--mute)">The ' + esc(c.name) + ' from their first city to the end.</p>' + Legacy.storyHtml(E);
      if (t === 'ach') return (fresh.length ? '<p style="margin:0 0 8px"><b style="color:var(--gold)">New this game:</b> ' + fresh.map(function (a) { return esc(a.name); }).join(', ') + '</p>' : '') + Legacy.achHtml(fresh);
      if (t === 'hof') return Legacy.hofHtml(true);
      return '<p style="font-size:18px;margin-top:0">' + esc(why) + '</p><table><thead><tr><th>Nation</th><th class="r">Score</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    function render(t) {
      $('mbody').innerHTML = '<div class="tabs">' + tabs.map(function (q) { return '<button class="tab' + (q[0] === t ? ' on' : '') + '" data-gt="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>' + body(t) +
        '<div class="go"><button class="btn primary" id="goNew">New game</button><button class="btn" id="goReplay">Watch the world\u2019s history</button><button class="btn" data-close>Look at the map</button></div>';
      $('mbody').querySelectorAll('[data-gt]').forEach(function (b) { b.onclick = function () { render(b.dataset.gt); }; });
      if (t === 'stats') bindStats();
      $('goReplay').onclick = function () { openReports('replay'); };
      $('goNew').onclick = function () { closeModal(); backToStart(); };
    }
    showModal(title, ''); render('sum');
    if (fresh.length) toast('Achievement' + (fresh.length > 1 ? 's' : '') + ' earned: ' + fresh.map(function (a) { return a.name; }).join(', ') + '.', 'good');
    try { localStorage.removeItem(SAVE); } catch (e) { }
  }


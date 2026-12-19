
  /* ---------- quality of life, second round: unit list, reach, replays, pins, finding cities, the cost of war,
     new technologies, history with each nation, speed, filters ---------- */
  function prefGet(k, def) { try { var v = localStorage.getItem('con.' + k); return v == null ? def : v; } catch (e) { return def; } }
  function prefSet(k, v) { try { localStorage.setItem('con.' + k, v); } catch (e) { } }
  var reachFor = null, replayBusy = false, autoEndArmed = false;

  /* units: one table of everything you command */
  function unitName(u) { return u.nick ? u.nick + ' (' + U[u.type].name + ')' : U[u.type].name; }
  function unitStatus(u) {
    return u.heal ? 'Healing' : u.guard ? 'On guard' : u.explore ? 'Exploring' : u.roadTo ? 'Road to ' + ((E.cityById(u.roadTo) || {}).name || '?') : u.sentry ? 'Sentry' : u.auto ? 'Automated' : u.job ? R.IMPROVE[u.job].name + ' (' + E.jobLeft(u) + ')' :
      u.on ? 'Aboard' : u.fort ? 'Fortified' : u.path && u.path.length ? 'Marching' : needsOrders(u) ? 'Needs orders' : u.mv > 0 ? 'Ready' : 'Done';
  }
  function openUnits(filter) {
    filter = filter || 'all';
    var all = E.unitsOf(me).slice(), cities = E.citiesOf(me);
    function near(u) { var b = null, bd = 99; cities.forEach(function (c) { var d = E.dist(c.x, c.y, u.x, u.y); if (d < bd) { bd = d; b = c; } }); return b ? (bd === 0 ? 'in ' + b.name : bd + ' from ' + b.name) : '\u2014'; }
    var F = {
      all: ['All', function () { return true; }],
      idle: ['Need orders', function (u) { return needsOrders(u); }],
      fort: ['Fortified', function (u) { return u.fort || u.guard || u.sentry; }],
      hurt: ['Wounded', function (u) { return u.hp < 10; }],
      up: ['Can upgrade', function (u) { return !!E.upgradeOf(u); }],
      mil: ['Military', function (u) { return E.isMil(u); }],
      civ: ['Civilian', function (u) { return !E.isMil(u); }]
    };
    var list = all.filter(F[filter][1]).sort(function (a, b) { return E.unitClass(a.type).localeCompare(E.unitClass(b.type)) || U[a.type].name.localeCompare(U[b.type].name); });
    var h = '<div class="seg" id="uFilt" style="margin-bottom:10px">' + Object.keys(F).map(function (k) { return '<button data-f="' + k + '"' + (k === filter ? ' class="on"' : '') + '>' + F[k][0] + ' (' + all.filter(F[k][1]).length + ')</button>'; }).join('') + '</div>';
    var upTypes = {};
    all.forEach(function (u) { var to = E.upgradeOf(u); if (to && !E.canUpgrade(u)) { var k = u.type; upTypes[k] = upTypes[k] || { to: to, n: 0, cost: 0 }; upTypes[k].n++; upTypes[k].cost += E.upgradeCost(u); } });
    var ups = Object.keys(upTypes);
    if (ups.length) h += '<div class="go" style="margin:0 0 10px">' + ups.map(function (k) { var q = upTypes[k]; return '<button class="btn" data-upall="' + k + '" title="Every ' + esc(U[k].name) + ' standing in one of your cities"' + (q.cost > myCiv().gold ? ' disabled' : '') + '>Upgrade ' + q.n + ' ' + esc(U[k].name) + ' to ' + esc(U[q.to].name) + ' (' + q.cost + ' gold)</button>'; }).join('') + '</div>';
    h += '<div class="scroll"><table><thead><tr><th>Unit</th><th>Class</th><th>Where</th><th class="r">Health</th><th class="r">Moves</th><th>Promotions</th><th>Orders</th></tr></thead><tbody>' +
      (list.length ? list.map(function (u) {
        var pr = (u.pr || []).map(function (p) { return R.PROMOS[p].name; }).join(', ');
        return '<tr data-unit="' + u.id + '" style="cursor:pointer"><td><b>' + esc(unitName(u)) + '</b>' + (u.vet ? ' \u2605' : '') + '</td><td style="text-transform:capitalize;color:var(--mute)">' + E.unitClass(u.type) + '</td><td>' + esc(near(u)) + '</td>' +
          '<td class="r num" style="color:' + (u.hp < 4 ? '#ff8a70' : u.hp < 10 ? '#f0c060' : 'inherit') + '">' + u.hp + '/10</td><td class="r num">' + fmtMv(u.mv) + '/' + U[u.type].m + '</td><td style="font-size:13px;color:var(--gold)">' + esc(pr) + '</td><td>' + esc(unitStatus(u)) + '</td></tr>';
      }).join('') : '<tr><td colspan="7" style="color:var(--mute)">No units here.</td></tr>') + '</tbody></table></div>';
    showModal('Units (' + all.length + ')', h);
    $('mbody').querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { openUnits(b.dataset.f); }; });
    $('mbody').querySelectorAll('[data-unit]').forEach(function (r) { r.onclick = function () { var u = E.unitById(+r.dataset.unit); closeModal(); if (u) { select(u); centerOn(u.x, u.y); } }; });
    $('mbody').querySelectorAll('[data-upall]').forEach(function (b) { b.onclick = function () {
      var n = 0, spent = 0;
      E.unitsOf(me).filter(function (u) { return u.type === b.dataset.upall && !E.canUpgrade(u); }).forEach(function (u) { if (E.upgradeCost(u) > myCiv().gold) return; var r = E.upgrade(u); if (!r.err) { n++; spent += r.cost; } });
      toast(n + ' unit' + (n === 1 ? '' : 's') + ' upgraded for ' + spent + ' gold.', 'good'); renderTop(); openUnits(filter);
    }; });
  }

  /* hovering a foreign military unit shows where it could go and strike next turn */
  function updateReach(t) {
    var id = null;
    if (t && E.inb(t[0], t[1]) && vis && vis[idx(t[0], t[1])]) {
      var foe = E.unitsAt(t[0], t[1]).filter(function (v) { return v.civ !== me && !v.on && U[v.type].a > 0; })[0];
      if (foe) id = foe.id;
    }
    if ((reachFor && reachFor.id) === id) return;
    reachFor = id ? { id: id, data: E.enemyReach(E.unitById(id)) } : null;
  }

  /* the moves of foreign units you could see, played back at the start of your turn */
  function startRecording() { if (!E.S) return; E.S.recMoves = prefGet('replay', 'on') === 'on' && prefGet('speed', 'normal') !== 'instant'; E.S.units.forEach(function (u) { delete u.trail; }); }
  function playReplay() {
    var S = E.S; S.recMoves = false;
    var on = prefGet('replay', 'on') === 'on' && prefGet('speed', 'normal') !== 'instant';
    var seen = S.units.filter(function (u) { return u.trail && u.trail.length > 1 && u.trail.some(function (p) { return vis && vis[idx(p[0], p[1])]; }); });
    if (on) {
      var per = prefGet('speed', 'normal') === 'fast' ? 110 : 220;
      seen.slice(0, 40).forEach(function (u) { Render.animPath(u.id, u.trail, per * (u.trail.length - 1)); });
      if (seen.length) dirty = true;
    }
    S.units.forEach(function (u) { delete u.trail; });
  }

  /* map pins */
  function pinAt(x, y) {
    if (!E.inb(x, y)) return;
    var c = E.canon(x, y), old = E.pins(me).filter(function (p) { return p.x === c[0] && p.y === c[1]; })[0];
    showModal(old ? 'Edit map pin' : 'New map pin', '<p style="margin-top:0;font-size:14.5px;color:var(--mute)">A note for yourself on this tile. Only you can see it.</p><input id="pinTxt" maxlength="60" style="width:100%;font-size:16px;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:#151a18;color:var(--ink)" value="' + esc(old ? old.text : '') + '" placeholder="e.g. Invade here, Good city site">' +
      '<div class="go"><button class="btn primary" id="pinOk">Save pin</button>' + (old ? '<button class="btn" id="pinDel">Remove</button>' : '') + '<button class="btn" data-close>Cancel</button></div>');
    var inp = $('pinTxt'); inp.focus(); inp.onkeydown = function (e) { if (e.key === 'Enter') $('pinOk').click(); e.stopPropagation(); };
    $('pinOk').onclick = function () { var v = inp.value.trim(); if (!v) { E.removePin(me, x, y); } else E.addPin(me, x, y, v); closeModal(); dirty = true; };
    if ($('pinDel')) $('pinDel').onclick = function () { E.removePin(me, x, y); closeModal(); dirty = true; };
  }
  function openPins() {
    var l = E.pins(me);
    showModal('Map pins', (l.length ? l.map(function (p, i) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line)"><span>\u{1F4CD} <b>' + esc(p.text) + '</b> <span style="color:var(--mute);font-size:13px">(placed ' + esc(E.yearOf(p.t)) + ')</span></span><span><button class="btn" data-pgo="' + i + '" style="min-height:30px">Go</button> <button class="btn" data-pdel="' + i + '" style="min-height:30px">Remove</button></span></div>'; }).join('') :
      '<p style="color:var(--mute)">No pins yet. Point at a tile and press <b>Shift P</b> to pin a note there.</p>'));
    $('mbody').querySelectorAll('[data-pgo]').forEach(function (b) { b.onclick = function () { var p = l[+b.dataset.pgo]; closeModal(); centerOn(p.x, p.y); }; });
    $('mbody').querySelectorAll('[data-pdel]').forEach(function (b) { b.onclick = function () { var p = l[+b.dataset.pdel]; E.removePin(me, p.x, p.y); dirty = true; openPins(); }; });
  }

  /* find a city by name (Ctrl F) */
  function openFind() {
    var known = E.S.cities.filter(function (c) { return c.civ === me || myCiv().explored[idx(c.x, c.y)]; });
    showModal('Find a city', '<input id="fcTxt" style="width:100%;font-size:17px;padding:9px 11px;border-radius:9px;border:1px solid var(--line);background:#151a18;color:var(--ink)" placeholder="Type part of a name\u2026" autocomplete="off"><div id="fcList" class="scroll" style="margin-top:10px;max-height:52vh"></div>');
    var inp = $('fcTxt'), pick = 0, cur = [];
    function draw() {
      var q = inp.value.trim().toLowerCase();
      cur = known.filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return (a.civ === me ? 0 : 1) - (b.civ === me ? 0 : 1) || a.name.localeCompare(b.name); }).slice(0, 40);
      pick = Math.min(pick, Math.max(0, cur.length - 1));
      $('fcList').innerHTML = cur.length ? cur.map(function (c, i) { var o = E.civ(c.civ); return '<div class="row" data-fc="' + i + '" style="padding:6px 8px;border-radius:8px;cursor:pointer;' + (i === pick ? 'background:#26302b' : '') + '"><span><span class="sw" style="background:' + o.color + '"></span><b>' + esc(c.name) + '</b> <span style="color:var(--mute)">' + (c.civ === me ? 'yours' : esc(o.name)) + ', size ' + c.size + '</span></span><span style="color:var(--mute);font-size:12.5px">Enter</span></div>'; }).join('') : '<p style="color:var(--mute)">No city you know of by that name.</p>';
      $('fcList').querySelectorAll('[data-fc]').forEach(function (r) { r.onclick = function () { go(cur[+r.dataset.fc]); }; });
    }
    function go(c) { if (!c) return; closeModal(); centerOn(c.x, c.y); info = [c.x, c.y]; renderTileInfo([c.x, c.y]); if (c.civ === me) openCity(c); }
    inp.oninput = function () { pick = 0; draw(); };
    inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'ArrowDown') { pick++; draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { pick = Math.max(0, pick - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter') go(cur[pick]); else if (e.key === 'Escape') closeModal(); };
    draw(); inp.focus();
  }

  /* declaring war: say first what it will cost */
  function confirmWar(oid, then) {
    var o = E.civ(oid), lines = E.warCost(me, oid);
    showModal('Declare war on the ' + o.name + '?', '<p style="font-size:16px;margin-top:0">Before you decide, this is what war will bring:</p><ul style="font-size:15px;line-height:1.55;margin:0 0 6px;padding-left:20px">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>' +
      '<div class="go"><button class="btn primary" id="cwYes" style="background:#8a2f22;border-color:#c0503c">Declare war</button><button class="btn" data-close>Not now</button></div>');
    $('cwYes').onclick = function () { closeModal(); E.declareWar(me, oid); E.histAdd(me, oid, 'You declared war on them.', 'war'); flushEvents(); renderTop(); if (then) then(); };
  }

  /* a short card for a new technology, with a way to build what it brings */
  function techCard(t) {
    if (prefGet('techcard', 'on') !== 'on') return;
    var o = E.techInfo(t, me), items = o.units.map(function (u) { return { id: u.id, name: u.name, kind: 'Unit' }; })
      .concat(o.buildings.map(function (b) { return { id: b.id, name: b.name, kind: 'Building' }; }), o.districts.map(function (b) { return { id: b.id, name: b.name, kind: 'District' }; }), o.wonders.map(function (b) { return { id: b.id, name: b.name, kind: 'Wonder' }; }));
    var extra = [];
    if (o.bonus) extra.push('\u2605 ' + o.bonus);
    o.govs.forEach(function (g) { extra.push('Government: ' + g.name); });
    o.improve.forEach(function (p) { extra.push('Workers can build: ' + p.name); });
    o.policies.forEach(function (p) { extra.push('Policy card: ' + p.name); });
    if (o.reveals.length) extra.push('Reveals ' + o.reveals.join(', ') + ' on the map');
    if (!items.length && !extra.length) return;
    modalQueue.push(function () {
      showModal(E.TECH[t].name, '<p style="font-size:16px;margin-top:0;color:var(--mute)">' + esc(o.desc || 'Your scholars have made a discovery.') + '</p>' +
        (items.length ? '<div class="lbl">Now you can build</div>' + items.map(function (it, i) { return '<div class="row" style="padding:5px 0;border-bottom:1px solid var(--line);align-items:center"><span><b>' + esc(it.name) + '</b> <span style="color:var(--mute);font-size:13px">' + it.kind + '</span></span><button class="btn" data-tb="' + i + '" style="min-height:30px">Build\u2026</button></div>'; }).join('') : '') +
        (extra.length ? '<div class="lbl">Also</div>' + extra.map(function (x) { return '<div style="font-size:14.5px;margin:3px 0">' + esc(x) + '</div>'; }).join('') : '') +
        '<label style="display:flex;gap:8px;align-items:center;font-size:13px;color:var(--mute);margin-top:10px"><input type="checkbox" id="tcOff"> Don\u2019t show these cards (Menu brings them back)</label><div class="go"><button class="btn primary" data-close>Continue</button></div>');
      $('tcOff').onchange = function () { prefSet('techcard', this.checked ? 'off' : 'on'); };
      $('mbody').querySelectorAll('[data-tb]').forEach(function (b) { b.onclick = function () { pickCityFor(items[+b.dataset.tb].id); }; });
    });
  }
  /* choose which city should build something */
  function pickCityFor(item) {
    var cs = E.citiesOf(me).filter(function (c) { return E.canBuild(c, item); });
    if (!cs.length) { toast('None of your cities can build ' + E.itemName(item) + ' yet.', 'alert'); return; }
    var rows = cs.map(function (c) { var y = E.cityYield(c), n = Math.max(1, Math.ceil(E.itemCost(item, me, c) / Math.max(1, y.p))); return { c: c, n: n }; }).sort(function (a, b) { return a.n - b.n; });
    showModal('Build ' + E.itemName(item) + ' where?', rows.map(function (r, i) { return '<div class="row" style="padding:6px 0;border-bottom:1px solid var(--line);align-items:center"><span><b>' + esc(r.c.name) + '</b> <span style="color:var(--mute)">about ' + r.n + ' turn' + (r.n === 1 ? '' : 's') + (r.c.build ? ' \u00b7 now building ' + esc(E.itemName(r.c.build)) : '') + '</span></span><span><button class="btn primary" data-pc="' + i + '" style="min-height:30px">Build now</button> <button class="btn" data-pq="' + i + '" style="min-height:30px">Add to queue</button></span></div>'; }).join(''));
    $('mbody').querySelectorAll('[data-pc]').forEach(function (b) { b.onclick = function () { var c = rows[+b.dataset.pc].c; E.setBuild(c, item); closeModal(); toast(c.name + ' is building ' + E.itemName(item) + '.', 'good'); }; });
    $('mbody').querySelectorAll('[data-pq]').forEach(function (b) { b.onclick = function () { var c = rows[+b.dataset.pq].c; c.queue = (c.queue || []).concat([item]); closeModal(); toast(E.itemName(item) + ' is queued in ' + c.name + '.', 'good'); }; });
  }

  /* the story between you and another nation */
  function historyHtml(o) {
    var l = E.histOf(me, o.id).slice(-40).reverse();
    if (!l.length) return '<p style="color:var(--mute);font-size:14px">Nothing has passed between you yet.</p>';
    var col = { war: '#ff8a70', grievance: '#f0b050', peace: '#9fd468', alliance: '#7fb8e8', deal: '#e6c35c' };
    return '<div class="scroll" style="max-height:260px">' + l.map(function (h) { return '<div style="display:flex;gap:10px;font-size:14px;padding:3px 0;border-bottom:1px solid var(--line)"><span style="flex:0 0 74px;color:var(--mute)">' + esc(E.yearOf(h.t)) + '</span><span style="color:' + (col[h.k] || 'inherit') + '">' + esc(h.x) + '</span></div>'; }).join('') + '</div>';
  }

  /* caravans: every route they could open, best first */
  function openRoutes(u) {
    var l = E.routeOptions(u), home = E.cityById(u.home);
    showModal('Trade routes from ' + (home ? home.name : 'home'), '<p style="margin-top:0;font-size:14px;color:var(--mute)">Trade each turn for both cities, and gold and science when the route opens. Foreign and overseas cities pay more.</p><div class="scroll"><table><thead><tr><th>City</th><th class="r">Trade a turn</th><th class="r">On arrival</th><th class="r">Distance</th><th></th></tr></thead><tbody>' +
      (l.length ? l.map(function (r, i) { var o = E.civ(r.city.civ); return '<tr><td><span class="sw" style="background:' + o.color + '"></span><b>' + esc(r.city.name) + '</b>' + (r.foreign ? ' <span style="color:var(--mute)">(' + esc(o.name) + ')</span>' : '') + (r.sea ? ' <span title="Across the sea">\u2693</span>' : '') + '</td><td class="r num">+' + r.value + '</td><td class="r num">' + r.bonus + '</td><td class="r num">' + r.dist + '</td><td>' + (r.why ? '<span style="font-size:12.5px;color:var(--mute)">' + esc(r.why) + '</span>' : '<button class="btn primary" data-rgo="' + i + '" style="min-height:30px">Go</button>') + '</td></tr>'; }).join('') : '<tr><td colspan="5" style="color:var(--mute)">No city you know of to trade with yet.</td></tr>') + '</tbody></table></div>');
    $('mbody').querySelectorAll('[data-rgo]').forEach(function (b) { b.onclick = function () { var c = l[+b.dataset.rgo].city; closeModal(); select(u); moveSel(c.x, c.y); }; });
  }
  /* workers: a road all the way to a city */
  function pickRoadTo(u) {
    var cs = E.citiesOf(me).filter(function (c) { return c.x !== u.x || c.y !== u.y; }).sort(function (a, b) { return E.dist(a.x, a.y, u.x, u.y) - E.dist(b.x, b.y, u.x, u.y); });
    if (!cs.length) { toast('You need another city to build a road to.', 'alert'); return; }
    showModal('Build a road to\u2026', cs.map(function (c, i) { return '<div class="row" style="padding:5px 0;border-bottom:1px solid var(--line);align-items:center"><span><b>' + esc(c.name) + '</b> <span style="color:var(--mute)">' + E.dist(c.x, c.y, u.x, u.y) + ' tiles</span></span><button class="btn primary" data-rt="' + i + '" style="min-height:30px">Choose</button></div>'; }).join(''));
    $('mbody').querySelectorAll('[data-rt]').forEach(function (b) { b.onclick = function () {
      var c = cs[+b.dataset.rt]; closeModal(); u.roadTo = c.id; u.auto = 0; u.path = null;
      var r = E.roadToStep(u); if (r === 'blocked') toast('No way for the worker to reach ' + c.name + '.', 'alert'); else toast('The worker will lay a road to ' + c.name + ', a tile at a time.', 'good');
      updateVis(); afterAction();
    }; });
  }
  function runRoadWorkers() { E.unitsOf(me).slice().forEach(function (u) { if (u.roadTo && E.unitById(u.id) && !u.job) { var dest = E.cityById(u.roadTo), r = E.roadToStep(u); if (r === 'done') toast('The road to ' + (dest ? dest.name : 'the city') + ' is finished.', 'good', { x: u.x, y: u.y }); if (r === 'blocked') toast('A worker could not reach the end of its road.', 'alert', { x: u.x, y: u.y }); } }); }

  /* rename a city or a unit */
  function renameThing(kind, obj, after) {
    var cur = kind === 'city' ? obj.name : (obj.nick || '');
    showModal(kind === 'city' ? 'Rename ' + obj.name : 'Name this ' + U[obj.type].name, '<input id="rnTxt" maxlength="28" style="width:100%;font-size:17px;padding:8px 10px;border-radius:9px;border:1px solid var(--line);background:#151a18;color:var(--ink)" value="' + esc(cur) + '"' + (kind === 'unit' ? ' placeholder="e.g. The Iron Legion"' : '') + '><div class="go"><button class="btn primary" id="rnOk">Save</button><button class="btn" data-close>Cancel</button></div>');
    var inp = $('rnTxt'); inp.focus(); inp.select(); inp.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') $('rnOk').click(); };
    $('rnOk').onclick = function () { var v = inp.value.trim().slice(0, 28); if (kind === 'city') { if (v) obj.name = v; } else obj.nick = v || undefined; closeModal(); dirty = true; renderPanel(); if (after) after(); };
  }

  /* the golden / dark age meter in the top bar */
  function ageMeter(c) {
    var th = E.ageThresh(c), es = c.es || 0, max = Math.max(th.golden + 4, es + 1), w = 64;
    var col = es >= th.golden ? '#ffd34d' : es >= th.dark ? '#c9c4b5' : '#8a7ac8';
    return '<span class="agemeter" title="Era score ' + es + ': a Dark Age below ' + th.dark + ', a Golden Age at ' + th.golden + ' or more." style="display:inline-block;vertical-align:middle;width:' + w + 'px;height:6px;margin-left:6px;border-radius:3px;background:#2a2f2c;position:relative;overflow:hidden">' +
      '<span style="position:absolute;left:0;top:0;bottom:0;width:' + Math.min(100, es / max * 100) + '%;background:' + col + '"></span>' +
      '<span style="position:absolute;top:0;bottom:0;width:1px;left:' + th.dark / max * 100 + '%;background:#8a7ac8"></span><span style="position:absolute;top:0;bottom:0;width:1px;left:' + th.golden / max * 100 + '%;background:#ffd34d"></span></span>';
  }

  /* if nothing needs orders, end the turn on its own (when chosen in the Menu) */
  function maybeAutoEnd() {
    if (prefGet('autoend', 'off') !== 'on' || !started || modalOpen || inputLock || E.S.over || modalQueue.length) return;
    if (E.unitsOf(me).some(needsOrders) || idleCities().length) return;
    setTimeout(function () { if (!modalOpen && !inputLock && !E.unitsOf(me).some(needsOrders)) { toast('Nothing needs orders: ending the turn.'); endTurn(); } }, 700);
  }

  /* animation speed, flat map and grid, from the Menu (kept in this browser) */
  function applySpeed() { var sp = prefGet('speed', 'normal'); Render.setSpeed(sp === 'instant' ? 0 : sp === 'fast' ? 0.5 : 1); }
  applySpeed(); Render.setFlat(prefGet('flat', 'off') === 'on'); Render.setGrid(prefGet('grid', 'off') === 'on');

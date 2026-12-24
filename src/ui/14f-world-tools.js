  /* ---------- where gold and science come from ----------
     Hovering over gold or the research line in the top bar opens a breakdown: every city, trade with city-states and
     the world market, deals, unit upkeep, and what goes on wealth or research projects. */
  function econDetail() {
    var cs = E.citiesOf(me), rows = [], g = { city: [], units: 0, cs: 0, market: 0, dealsIn: 0, dealsOut: 0, wealth: 0, riot: 0 }, s = { city: [], research: 0 };
    cs.forEach(function (k) {
      var y = E.cityYield(k);
      if (unrest(k)) { g.riot -= y.upkeep; g.city.push([k.name, -y.upkeep, 'in disorder']); s.city.push([k.name, 0, 'in disorder']); return; }
      g.city.push([k.name, y.gold - y.upkeep, y.upkeep ? y.gold + ' less ' + y.upkeep + ' upkeep' : '']);
      s.city.push([k.name, y.sci, '']);
      if (k.build === 'wealth') g.wealth += y.p; else if (k.build === 'research') s.research += y.p;
    });
    g.units = -Math.max(0, E.unitsOf(me).length - (cs.length * 2 + 2));
    g.cs = E.csBonus(me).gold; g.market = E.marketIncome(me);
    E.dealsOf(me).forEach(function (d) { if (d.k !== 'gpt') return; if (d.a === me) g.dealsOut -= d.amt; else g.dealsIn += d.amt; });
    return { g: g, s: s };
  }
  function brkRows(list, n) {
    list = list.slice().sort(function (a, b) { return Math.abs(b[1]) - Math.abs(a[1]); });
    var top = list.slice(0, n), rest = list.slice(n), h = top.map(function (r) { return brkRow(r[0], r[1], r[2]); }).join('');
    if (rest.length) { var sum = rest.reduce(function (a, r) { return a + r[1]; }, 0); h += brkRow(rest.length + ' other cities', sum, ''); }
    return h;
  }
  function brkRow(label, v, note) {
    return '<tr><td>' + esc(label) + (note ? ' <span style="color:var(--mute);font-size:12px">' + esc(note) + '</span>' : '') + '</td><td class="r num" style="color:' + (v > 0 ? 'var(--food)' : v < 0 ? '#ff8a70' : 'var(--mute)') + '">' + (v > 0 ? '+' : '') + v + '</td></tr>';
  }
  function showBreakdown(kind, anchor) {
    var d = econDetail(), box = $('ecoPop'), h;
    if (kind === 'gold') {
      var g = d.g, tot = g.city.reduce(function (a, r) { return a + r[1]; }, 0) + g.units + g.cs + g.market + g.dealsIn + g.dealsOut + g.wealth;
      h = '<b>Gold each turn</b><table>' + brkRows(g.city, 6) +
        (g.wealth ? brkRow('Cities making Wealth', g.wealth) : '') + (g.cs ? brkRow('City-state allies', g.cs) : '') + (g.market ? brkRow('World market sales', g.market) : '') +
        (g.dealsIn ? brkRow('Deals: paid to you', g.dealsIn) : '') + (g.dealsOut ? brkRow('Deals: you pay', g.dealsOut) : '') +
        (g.units ? brkRow('Upkeep of units beyond the free ' + (E.citiesOf(me).length * 2 + 2), g.units) : '') +
        '<tr style="border-top:1px solid var(--line)"><td><b>In all</b></td><td class="r num"><b>' + (tot >= 0 ? '+' : '') + tot + '</b></td></tr></table>';
    } else {
      var s = d.s, st = s.city.reduce(function (a, r) { return a + r[1]; }, 0) + s.research;
      h = '<b>Science each turn</b><table>' + brkRows(s.city, 7) + (s.research ? brkRow('Cities making Research', s.research) : '') +
        '<tr style="border-top:1px solid var(--line)"><td><b>In all</b></td><td class="r num"><b>+' + st + '</b></td></tr></table>' +
        '<span style="color:var(--mute);font-size:12px">Science is ' + myCiv().sci + '% of trade; change it with the slider.</span>';
    }
    box.innerHTML = h; box.hidden = false;
    var r = anchor.getBoundingClientRect(); box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + 'px'; box.style.top = (r.bottom + 6) + 'px';
  }
  function hideBreakdown() { var b = $('ecoPop'); if (b) b.hidden = true; }
  (function () {
    var gb = $('gold') && $('gold').parentNode, rb = $('resname') && $('resname').parentNode;
    if (gb) { gb.style.cursor = 'help'; gb.onmouseenter = function () { if (started) showBreakdown('gold', gb); }; gb.onmouseleave = hideBreakdown; }
    if (rb) { rb.onmouseenter = function () { if (started && myCiv().research) showBreakdown('sci', rb); }; rb.addEventListener('mouseleave', hideBreakdown); }
  })();

  /* ---------- the save browser ----------
     Every save slot and autosave as a card: a little map, the year, the nation, its score and cities, and the last
     great events before the save. */
  function saveThumb() {
    try { var c = document.createElement('canvas'); c.width = 176; c.height = 104; Render.drawMini(c, view, { explored: myCiv().explored, vis: null }); return c.toDataURL('image/jpeg', 0.7); } catch (e) { return null; }
  }
  function saveMeta() {
    var c0 = myCiv(), news = (E.S.chron || []).filter(function (e) { return e.civ === me || e.type === 'wonder' || e.type === 'war'; }).slice(-2).map(function (e) { return e.text; });
    return { civ: c0.name, leader: c0.leader, color: c0.color, year: E.yearOf(E.S.turn), turn: E.S.turn, at: Date.now(), seed: E.S.seed, score: E.score(me), cities: E.citiesOf(me).length, era: R.ERAS[E.eraOf(c0)], news: news, thumb: saveThumb() };
  }
  function slotMeta(n) { try { return JSON.parse(localStorage.getItem(SAVE + '-meta-' + n) || 'null'); } catch (e) { return null; } }
  function saveCard(m, act) {
    var when = m.at ? new Date(m.at) : null;
    return '<div class="savecard">' + (m.thumb ? '<img src="' + m.thumb + '" alt="">' : '<div class="nothumb">' + esc((m.civ || '?')[0]) + '</div>') +
      '<div class="sc-body"><b>' + esc(m.civ) + '</b>' + (m.leader ? ' <span style="color:var(--mute)">under ' + esc(m.leader) + '</span>' : '') +
      '<div>' + esc(m.year) + ' \u00b7 turn ' + m.turn + (m.era ? ' \u00b7 ' + esc(m.era) + ' era' : '') + '</div>' +
      (m.score != null ? '<div style="color:var(--mute)">Score ' + m.score + ' \u00b7 ' + m.cities + ' cit' + (m.cities === 1 ? 'y' : 'ies') + (when ? ' \u00b7 saved ' + when.toLocaleDateString() + ' ' + when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '') + '</div>' : '') +
      (m.news && m.news.length ? '<div class="sc-news">' + m.news.map(esc).join('<br>') + '</div>' : '') +
      '<div class="go" style="margin:6px 0 0;justify-content:flex-start">' + act + '</div></div></div>';
  }
  function openSaves() {
    var h = '<div class="lbl">Save slots</div><div class="savegrid">';
    for (var n = 1; n <= 6; n++) {
      var m = slotMeta(n);
      if (m) h += saveCard(m, '<button class="btn primary" data-sv-load="' + n + '">Load</button>' + (started && E.S && !E.S.watch ? '<button class="btn" data-sv-save="' + n + '">Save over</button>' : '') + '<button class="btn" data-sv-del="' + n + '">Delete</button>');
      else h += '<div class="savecard empty"><div class="nothumb">' + n + '</div><div class="sc-body"><b>Slot ' + n + '</b><div style="color:var(--mute)">empty</div><div class="go" style="margin:6px 0 0;justify-content:flex-start">' + (started && E.S && !E.S.watch ? '<button class="btn" data-sv-save="' + n + '">Save here</button>' : '') + '</div></div></div>';
    }
    h += '</div>';
    var autos = []; for (var k = 0; k < AUTO_N; k++) { var am = autoMeta(k); if (am) autos.push([k, am]); }
    autos.sort(function (a, b) { return b[1].at - a[1].at; });
    if (autos.length) h += '<div class="lbl" style="margin-top:12px">Autosaves</div><div class="savegrid">' + autos.map(function (q) { return saveCard(q[1], '<button class="btn" data-sv-auto="' + q[0] + '">Load</button>'); }).join('') + '</div>';
    showModal('Saved games', h);
    function loadText(raw, label) {
      unpack(raw).then(function (txt) { E.load(txt); me = loadMe(); sel = null; closeModal(); enterGame(); startHumanTurn(); toast('Loaded ' + label + ': ' + E.yearOf(E.S.turn) + '.', 'good'); })
        .catch(function (e) { console.error(e); toast('Could not load that save.', 'alert'); });
    }
    $('mbody').querySelectorAll('[data-sv-load]').forEach(function (b) { b.onclick = function () { var raw = localStorage.getItem(SAVE + '-slot-' + b.dataset.svLoad); if (raw) loadText(raw, 'slot ' + b.dataset.svLoad); }; });
    $('mbody').querySelectorAll('[data-sv-auto]').forEach(function (b) { b.onclick = function () { var raw = null; try { raw = JSON.parse(localStorage.getItem(SAVE + '-auto-' + b.dataset.svAuto)); } catch (e) { } if (raw) loadText(raw.data, 'the autosave'); }; });
    $('mbody').querySelectorAll('[data-sv-save]').forEach(function (b) { b.onclick = function () {
      var n0 = b.dataset.svSave, meta = JSON.stringify(saveMeta());
      pack(E.save()).then(function (z) { if (storeSafe(SAVE + '-slot-' + n0, z) && storeSafe(SAVE + '-meta-' + n0, meta)) { toast('Saved to slot ' + n0 + '.', 'good'); openSaves(); } });
    }; });
    $('mbody').querySelectorAll('[data-sv-del]').forEach(function (b) { b.onclick = function () { var n0 = b.dataset.svDel; try { localStorage.removeItem(SAVE + '-slot-' + n0); localStorage.removeItem(SAVE + '-meta-' + n0); } catch (e) { } openSaves(); }; });
  }

  /* ---------- the diplomacy web ----------
     Every nation you know as a circle (sized by score) round a ring, joined by lines: red for war, gold for alliance,
     blue for a defensive pact, green dashes for trade or gold deals. Click a nation to talk to it. */
  function openDiploWeb() {
    var S = E.S, c0 = myCiv(), ns = S.civs.filter(function (o) { return E.isNation(o) && o.alive && (o.id === me || c0.met[o.id]); });
    showModal('The web of nations', '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start"><canvas id="dwCv" width="620" height="520" style="max-width:100%;border-radius:12px;background:rgba(0,0,0,.25);cursor:pointer"></canvas>' +
      '<div style="font-size:14px;line-height:1.9;min-width:180px"><div class="lbl">Key</div>' +
      '<div><span class="dwk" style="background:' + Render.cbc('bad', '#e0543e') + '"></span>At war</div><div><span class="dwk" style="background:' + Render.cbc('trade', '#ffd34d') + '"></span>Allied</div><div><span class="dwk" style="background:' + Render.cbc('good', '#6aa8ff') + '"></span>Defensive pact</div><div><span class="dwk dash" style="border-color:' + Render.cbc('food', '#7ed36b') + '"></span>Trade route or gold deal</div><div><span class="dwk" style="background:' + Render.cbc('lux', '#b070e0') + '"></span>Master and vassal</div>' +
      '<p style="color:var(--mute);font-size:13px;max-width:200px">Circle size is score. Hover over a nation to see only its ties; click to talk.</p><div id="dwInfo" style="font-size:14px"></div></div></div>');
    var cv = $('dwCv'), x = cv.getContext('2d'), W = cv.width, H = cv.height, n = ns.length, pos = {}, hover = null;
    var maxS = Math.max.apply(null, ns.map(function (o) { return E.score(o.id); }).concat([1]));
    ns.forEach(function (o, i) { var a = -Math.PI / 2 + i / n * Math.PI * 2, r = Math.min(W, H) * 0.36; pos[o.id] = [W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, 14 + 18 * Math.sqrt(E.score(o.id) / maxS)]; });
    var trade = {}; S.cities.forEach(function (c) { (c.routes || []).forEach(function (id) { var o = E.cityById(id); if (o && o.civ !== c.civ) trade[Math.min(c.civ, o.civ) + ':' + Math.max(c.civ, o.civ)] = 1; }); });
    (S.deals || []).forEach(function (d) { trade[Math.min(d.a, d.b) + ':' + Math.max(d.a, d.b)] = 1; });
    function ties() {
      var out = [];
      for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
        var a = ns[i], b = ns[j], k = Math.min(a.id, b.id) + ':' + Math.max(a.id, b.id);
        if (E.atWar(a.id, b.id)) out.push([a.id, b.id, 'war']);
        else if (a.master === b.id || b.master === a.id) out.push([a.id, b.id, 'vassal']);
        else if (E.allied(a.id, b.id)) out.push([a.id, b.id, 'ally']);
        else if (E.hasPact && E.hasPact(a.id, b.id)) out.push([a.id, b.id, 'pact']);
        if (trade[k] && !E.atWar(a.id, b.id)) out.push([a.id, b.id, 'trade']);
      }
      return out;
    }
    var T0 = ties(), COL = { war: Render.cbc('bad', '#e0543e'), ally: Render.cbc('trade', '#ffd34d'), pact: Render.cbc('good', '#6aa8ff'), trade: Render.cbc('food', '#7ed36b'), vassal: Render.cbc('lux', '#b070e0') };
    function draw() {
      x.clearRect(0, 0, W, H);
      T0.forEach(function (t) {
        var on = hover == null || t[0] === hover || t[1] === hover, p = pos[t[0]], q = pos[t[1]], off = t[2] === 'trade' ? 5 : 0;
        x.globalAlpha = on ? 0.95 : 0.12; x.strokeStyle = COL[t[2]]; x.lineWidth = t[2] === 'war' ? 3.5 : t[2] === 'trade' ? 1.6 : 2.6;
        x.setLineDash(t[2] === 'trade' ? [5, 5] : []);
        var dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, ox = -dy / L * off, oy = dx / L * off;
        x.beginPath(); x.moveTo(p[0] + ox, p[1] + oy); x.lineTo(q[0] + ox, q[1] + oy); x.stroke();
      });
      x.setLineDash([]); x.globalAlpha = 1;
      ns.forEach(function (o) {
        var p = pos[o.id], dim = hover != null && hover !== o.id && !T0.some(function (t) { return (t[0] === hover && t[1] === o.id) || (t[1] === hover && t[0] === o.id); });
        x.globalAlpha = dim ? 0.35 : 1;
        x.fillStyle = o.color; x.beginPath(); x.arc(p[0], p[1], p[2], 0, 7); x.fill();
        x.lineWidth = o.id === me ? 3.5 : 1.5; x.strokeStyle = o.id === me ? '#ffd34d' : 'rgba(255,255,255,.6)'; x.stroke();
        x.fillStyle = Render.lum(o.color) > 0.6 ? '#1d1a16' : '#fff'; x.font = '700 ' + Math.round(p[2] * 0.75) + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(o.name[0], p[0], p[1] + 1);
        x.fillStyle = '#f2e6c8'; x.font = '600 13px sans-serif'; x.fillText(o.id === me ? 'You' : o.name, p[0], p[1] + p[2] + 12);
      });
      x.globalAlpha = 1;
    }
    function at(ev) { var r = cv.getBoundingClientRect(), mx = (ev.clientX - r.left) * W / r.width, my = (ev.clientY - r.top) * H / r.height, hit = null; ns.forEach(function (o) { var p = pos[o.id]; if (Math.hypot(mx - p[0], my - p[1]) <= p[2] + 4) hit = o.id; }); return hit; }
    cv.onmousemove = function (ev) {
      var h0 = at(ev); if (h0 === hover) return; hover = h0; draw();
      if (hover == null) { $('dwInfo').innerHTML = ''; return; }
      var o = E.civ(hover), l = T0.filter(function (t) { return t[0] === hover || t[1] === hover; }).map(function (t) { var other = E.civ(t[0] === hover ? t[1] : t[0]); return ({ war: 'at war with', ally: 'allied with', pact: 'a pact with', trade: 'trades with', vassal: 'master or vassal of' })[t[2]] + ' ' + (other.id === me ? 'you' : 'the ' + other.name); });
      $('dwInfo').innerHTML = '<b>' + (o.id === me ? 'You' : 'The ' + esc(o.name)) + '</b><br>' + (l.length ? l.map(esc).join('<br>') : '<span style="color:var(--mute)">no ties</span>');
    };
    cv.onmouseleave = function () { hover = null; draw(); };
    cv.onclick = function (ev) { var h0 = at(ev); if (h0 != null && h0 !== me) { closeModal(); openTalk(E.civ(h0)); } };
    draw();
  }
  $('savesBtn').onclick = function () { openSaves(); };

  /* ---------- "what would this change?" in the city screen ---------- */
  var WI_ROWS = [['f', 'Food surplus', 'y-f'], ['p', 'Production', 'y-p'], ['t', 'Trade', 'y-t'], ['gold', 'Gold (after upkeep)', ''], ['sci', 'Science', 'y-s'], ['cul', 'Culture', ''], ['happy', 'Happy citizens', ''], ['unhappy', 'Unhappy citizens', '']];
  function whatIfHtml(c, id) {
    var w = E.whatIf(c, id); if (!w) return null;
    var rows = WI_ROWS.map(function (r) {
      var a = w.before[r[0]], b = w.after[r[0]], d = b - a; if (!d) return '';
      var good = r[0] === 'unhappy' ? d < 0 : d > 0;
      return '<tr><td>' + r[1] + '</td><td class="r num">' + a + '</td><td style="color:var(--mute)">\u2192</td><td class="r num"><b>' + b + '</b></td><td class="r num" style="color:' + (good ? 'var(--food)' : '#ff8a70') + '">' + (d > 0 ? '+' : '') + d + '</td></tr>';
    }).join('');
    var mood = w.before.disorder !== w.after.disorder ? '<div style="color:' + (w.after.disorder ? '#ff8a70' : 'var(--food)') + ';margin-top:3px">' + (w.after.disorder ? 'The city would fall into disorder.' : 'It would end the disorder.') + '</div>' : '';
    return '<b>' + esc(B[id].name) + ' in ' + esc(c.name) + '</b>' + (rows ? '<table>' + rows + '</table>' : '<div style="color:var(--mute);margin-top:3px">No change to what the city makes now.</div>') + mood +
      '<div style="color:var(--mute);font-size:12px;margin-top:4px;max-width:300px">' + esc(B[id].desc || '') + '</div>';
  }
  function bindWhatIf(c) {
    $('mbody').querySelectorAll('[data-build]').forEach(function (btn) {
      var id = btn.dataset.build; if (!B[id] || B[id].district || B[id].space) return;
      btn.addEventListener('mouseenter', function () {
        var h = whatIfHtml(c, id); if (!h) return;
        var box = $('ecoPop'); box.innerHTML = h; box.hidden = false;
        var r = btn.getBoundingClientRect(), left = r.right + 8; if (left + box.offsetWidth > innerWidth - 8) left = r.left - box.offsetWidth - 8;
        box.style.left = Math.max(8, left) + 'px'; box.style.top = Math.max(8, Math.min(r.top, innerHeight - box.offsetHeight - 8)) + 'px';
      });
      btn.addEventListener('mouseleave', hideBreakdown);
      btn.addEventListener('click', hideBreakdown);
    });
  }

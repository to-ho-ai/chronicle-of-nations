  /* ---------- cities list ---------- */
  function openCities() {
    var cs = E.citiesOf(me);
    if (!cs.length) { showModal('Cities', '<p>You have no cities yet. Move your Settlers to good land (grassland, plains, rivers of food nearby) and press <b>Found city</b>.</p>'); return; }
    var t0 = myCiv().gtitles || 0;
    var h = '<div class="row" style="margin-bottom:8px"><span style="font-size:14px;color:var(--mute)">Click a city to open it.</span><button class="btn" id="cPlan" title="Every city\u2019s queue on one screen">Queue planner</button><button class="btn' + (t0 ? ' primary' : '') + '" id="cGovs">Governors' + (t0 ? ' (' + t0 + ' title' + (t0 > 1 ? 's' : '') + ' to spend)' : '') + '</button></div>';
    h += '<div class="scroll"><table><thead><tr><th style="width:24px"><input type="checkbox" id="cAll" title="Tick every city"></th><th>City</th><th class="r">Size</th><th class="r">Food</th><th class="r">Shields</th><th class="r">Trade</th><th class="r">Science</th><th class="r">Gold</th><th>Mood</th><th class="r">Loyalty</th><th>Building</th></tr></thead><tbody>';
    var tot = { sci: 0, gold: 0 };
    cs.forEach(function (c) {
      var y = E.cityYield(c);
      h += '<tr data-city="' + c.id + '" style="cursor:pointer"><td><input type="checkbox" data-tick="' + c.id + '"></td><td><b>' + esc(c.name) + '</b>' + (c.b.palace ? ' ★' : '') + '</td><td class="r num">' + c.size + '</td><td class="r num y-f">' + (y.surplus >= 0 ? '+' : '') + y.surplus + '</td><td class="r num y-p">' + y.p + '</td><td class="r num y-t">' + y.t + '</td><td class="r num y-s">' + y.sci + '</td><td class="r num" style="color:var(--gold)">' + y.gold + '</td><td>' + mood(c) + '</td><td class="r num" style="color:' + ((c.loy || 100) < 30 ? '#ff8a70' : (c.loy || 100) < 60 ? '#f0b040' : 'inherit') + '">' + Math.round(c.loy == null ? 100 : c.loy) + ((c.ld || 0) < 0 ? ' \u2193' : '') + (E.gvrAt(c) ? ' <span style="color:' + R.GOVERNORS[E.gvrAt(c)].color + '" title="' + esc(R.GOVERNORS[E.gvrAt(c)].name) + '">' + R.GOVERNORS[E.gvrAt(c)].icon + '</span>' : '') + '</td><td>' + esc(c.build ? E.itemName(c.build) : '') + ' <span style="color:var(--mute)">' + turnsFor(c) + '</span></td></tr>';
    });
    cs.forEach(function (c) { var y = E.cityYield(c); tot.sci += y.sci; tot.gold += y.gold; });
    h += '</tbody><tfoot><tr><td></td><td><b>All cities</b></td><td></td><td></td><td></td><td></td><td class="r num y-s"><b>' + tot.sci + '</b></td><td class="r num" style="color:var(--gold)"><b>' + tot.gold + '</b></td><td colspan="3" style="font-size:12.5px;color:var(--mute)">science and gold per turn, before upkeep</td></tr></tfoot></table></div>';
    var items = {}; cs.forEach(function (c) { E.buildOptions ? E.buildOptions(c).forEach(function (k) { items[k] = 1; }) : null; });
    h += '<div class="row" id="cMultiBar" style="flex-wrap:wrap;gap:6px;margin-top:10px;align-items:center;justify-content:flex-start"><span style="font-size:13.5px;color:var(--mute)">Ticked cities:</span><select id="cMultiItem"><option value="">Choose something to build\u2026</option>' +
      Object.keys(items).sort(function (a, b) { return E.itemName(a) < E.itemName(b) ? -1 : 1; }).map(function (k) { return '<option value="' + k + '">' + esc(E.itemName(k)) + '</option>'; }).join('') + '</select><button class="btn" id="cMultiNow">Build now</button><button class="btn" id="cMultiQ">Add to queue</button>' +
      (tplList().length ? '<select id="cMultiTpl"><option value="">Template\u2026</option>' + tplList().map(function (t, ti) { return '<option value="' + ti + '">' + esc(t.name) + '</option>'; }).join('') + '</select><button class="btn" id="cMultiTplGo">Apply template</button>' : '') + '<span id="cMultiNote" style="font-size:13px;color:var(--gold)"></span></div>';
    showModal('Cities', h);
    function ticked() { return Array.prototype.slice.call($('mbody').querySelectorAll('[data-tick]:checked')).map(function (b) { return E.cityById(+b.dataset.tick); }).filter(Boolean); }
    function multiNote(t) { $('cMultiNote').textContent = t; }
    $('mbody').querySelectorAll('[data-tick]').forEach(function (b) { b.onclick = function (ev) { ev.stopPropagation(); }; });
    $('cAll').onchange = function () { var on = this.checked; $('mbody').querySelectorAll('[data-tick]').forEach(function (b) { b.checked = on; }); };
    function multi(q) {
      var k = $('cMultiItem').value, l = ticked(); if (!k) { multiNote('Choose what to build first.'); return; } if (!l.length) { multiNote('Tick some cities first.'); return; }
      var n = 0, skip = 0; l.forEach(function (c) { if (!E.canBuild(c, k)) { skip++; return; } if (q && c.build && !R.PROJECTS[c.build]) c.queue.push(k); else { E.setBuild(c, k); c.pick = 0; } n++; });
      multiNote(E.itemName(k) + (q ? ' queued in ' : ' set in ') + n + ' cit' + (n === 1 ? 'y' : 'ies') + (skip ? '; ' + skip + ' cannot build it' : '') + '.');
    }
    $('cMultiNow').onclick = function () { multi(false); };
    $('cMultiQ').onclick = function () { multi(true); };
    if ($('cMultiTplGo')) $('cMultiTplGo').onclick = function () { var t = tplList()[+$('cMultiTpl').value], l = ticked(); if (!t || !l.length) { multiNote('Tick some cities and choose a template.'); return; } var n = 0; l.forEach(function (c) { n += applyTpl(c, t); }); multiNote(n + ' items added across ' + l.length + ' cities.'); };
    $('mbody').querySelectorAll('[data-city]').forEach(function (r) { r.onclick = function () { closeModal(); openCity(E.cityById(+r.dataset.city)); }; });
    $('cGovs').onclick = function () { closeModal(); openGovernors(); };
    $('cPlan').onclick = function () { closeModal(); openQueuePlanner(); };
  }

  /* the queue planner: every city's build and queue on one screen. Drag items to reorder a city's queue (or onto
     another city to add them there), \u00d7 removes one, and a city's whole queue can be copied to the ticked cities. */
  function openQueuePlanner() {
    var cs = E.citiesOf(me), drag = null;
    function chip(c, id, qi) {
      return '<span class="qchip" draggable="true" data-c="' + c.id + '" data-q="' + qi + '" title="Drag to reorder, or onto another city to add it there">' + esc(E.itemName(id)) + '<b data-rm="' + c.id + ':' + qi + '" title="Remove">\u00d7</b></span>';
    }
    function render() {
      var h = '<p style="margin-top:0;font-size:14.5px;color:var(--mute)">Each row is a city: what it is building now, then its queue. Drag an item to move it within the queue, or onto another city\u2019s row to add it there. Tick cities, then use a city\u2019s \u201cCopy to ticked\u201d to give them the same queue.</p><div class="scroll"><table class="qplan"><tbody>';
      cs.forEach(function (c) {
        c.queue = c.queue || [];
        h += '<tr data-row="' + c.id + '"><td style="width:22px"><input type="checkbox" data-qt="' + c.id + '"></td><td style="white-space:nowrap"><b>' + esc(c.name) + '</b><br><span style="font-size:12.5px;color:var(--mute)">size ' + c.size + ' \u00b7 ' + E.cityYield(c).p + ' shields</span></td>' +
          '<td><span class="qnow">' + (c.build ? esc(E.itemName(c.build)) + ' <span style="color:var(--mute)">' + turnsFor(c) + '</span>' : '<i>nothing</i>') + '</span>' + c.queue.map(function (id, qi) { return chip(c, id, qi); }).join('') + '<span class="qdrop" data-c="' + c.id + '" data-q="' + c.queue.length + '">drop here</span></td>' +
          '<td style="white-space:nowrap"><button class="btn" data-copy="' + c.id + '"' + (c.queue.length ? '' : ' disabled') + '>Copy to ticked</button> <button class="btn" data-open="' + c.id + '">Open</button></td></tr>';
      });
      h += '</tbody></table></div><p id="qNote" style="font-size:13.5px;color:var(--mute);min-height:1.2em"></p>';
      $('mbody').innerHTML = h;
      var mb = $('mbody');
      mb.querySelectorAll('.qchip').forEach(function (el) {
        el.ondragstart = function (e) { drag = { c: +el.dataset.c, q: +el.dataset.q }; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', 'q'); } catch (x) { } };
      });
      mb.querySelectorAll('.qchip, .qdrop').forEach(function (el) {
        el.ondragover = function (e) { e.preventDefault(); el.classList.add('over'); };
        el.ondragleave = function () { el.classList.remove('over'); };
        el.ondrop = function (e) {
          e.preventDefault(); if (!drag) return;
          var from = E.cityById(drag.c), to = E.cityById(+el.dataset.c), at = +el.dataset.q, id = from.queue[drag.q];
          if (from === to) { from.queue.splice(drag.q, 1); if (at > drag.q) at--; from.queue.splice(at, 0, id); }
          else if (E.canBuild(to, id) || R.UNITS[id]) to.queue.splice(at, 0, id);
          else { $('qNote').textContent = to.name + ' cannot build ' + E.itemName(id) + '.'; drag = null; return; }
          drag = null; render();
        };
      });
      mb.querySelectorAll('[data-rm]').forEach(function (el) { el.onclick = function (e) { e.stopPropagation(); var p = el.dataset.rm.split(':'), c = E.cityById(+p[0]); c.queue.splice(+p[1], 1); render(); }; });
      mb.querySelectorAll('[data-open]').forEach(function (el) { el.onclick = function () { closeModal(); openCity(E.cityById(+el.dataset.open)); }; });
      mb.querySelectorAll('[data-copy]').forEach(function (el) {
        el.onclick = function () {
          var src = E.cityById(+el.dataset.copy), n = 0, skipped = 0;
          mb.querySelectorAll('[data-qt]:checked').forEach(function (b) {
            var c = E.cityById(+b.dataset.qt); if (!c || c === src) return;
            c.queue = src.queue.filter(function (id) { var ok = E.canBuild(c, id) || (R.UNITS[id] && E.canBuild(c, id)); if (!ok) skipped++; return ok; }).slice();
            if (!c.build || R.PROJECTS[c.build]) { var nx = c.queue.shift(); if (nx) { E.setBuild(c, nx); c.pick = 0; } }
            n++;
          });
          render();
          $('qNote').textContent = n ? 'Copied ' + src.name + '\u2019s queue to ' + n + ' cit' + (n === 1 ? 'y' : 'ies') + (skipped ? ' (' + skipped + ' item' + (skipped > 1 ? 's' : '') + ' they cannot build were left out)' : '') + '.' : 'Tick the cities to copy it to first.';
        };
      });
    }
    showModal('Queue planner', '', function () { $('modal').classList.remove('wide'); }); $('modal').classList.add('wide'); render();
  }

  function mood(c) {
    var hp = E.happiness(c);
    if (c.riot) return '<b style="color:#ff8a70">Disorder</b>';
    if (hp.disorder && !c.autoOrder) return '<b style="color:#f0b050">Riots next turn</b>';
    return '<span style="color:var(--mute)">' + hp.happy + ' happy · ' + hp.unhappy + ' unhappy' + (hp.ent ? ' · ' + hp.ent + ' ent.' : '') + '</span>';
  }
  function face(kind, n) {
    var col = { happy: '#e6c35c', content: '#cfc6b3', unhappy: '#e0684c', ent: '#a98be0' }[kind], out = '';
    var mouth = kind === 'happy' ? 'M7 12.5q4 3.5 8 0' : kind === 'unhappy' ? 'M7 14.5q4-3.5 8 0' : kind === 'ent' ? 'M7 12.5q4 4 8 0z' : 'M7.5 13.5h7';
    for (var i = 0; i < n; i++) out += '<svg width="22" height="22" viewBox="0 0 22 22" aria-label="' + kind + '"><circle cx="11" cy="11" r="10" fill="' + col + '"/><circle cx="7.8" cy="8.6" r="1.3" fill="#1d1a16"/><circle cx="14.2" cy="8.6" r="1.3" fill="#1d1a16"/><path d="' + mouth + '" stroke="#1d1a16" stroke-width="1.6" fill="' + (kind === 'ent' ? '#1d1a16' : 'none') + '" stroke-linecap="round"/>' + (kind === 'ent' ? '<path d="M3 5l3 2M19 5l-3 2" stroke="#1d1a16" stroke-width="1.4"/>' : '') + '</svg>';
    return out;
  }

  /* ---------- nations ---------- */
  function openNations() {
    tutFlag('nationsOpened');
    function render() {
      var c = myCiv(), myP = E.militaryPower(me);
      var h = '<div class="go" style="margin:0 0 8px;justify-content:flex-start"><button class="btn" id="nWeb">The web of nations: who is at war, allied or trading</button></div><table><thead><tr><th>Nation</th><th>Relations</th><th>Attitude</th><th class="r">Cities</th><th>Army vs yours</th><th class="r">Score</th><th></th></tr></thead><tbody>';
      h += '<tr><td><span class="sw" style="background:' + c.color + '"></span><b>' + esc(c.name) + '</b> <span style="color:var(--mute)">(you)</span></td><td></td><td>' + esc(E.govOf(c).name) + '</td><td class="r num">' + E.citiesOf(me).length + '</td><td></td><td class="r num">' + E.score(me) + '</td><td class="r">' + '<button class="btn" data-ftree="' + me + '" title="Rulers and the leader\u2019s trait" style="min-width:38px">\u265b</button> ' + '</td></tr>';
      h += '<tr><td colspan="7" style="font-size:13px;color:var(--mute);padding-top:0">Culture ' + (c.culture || 0) + ' \u00b7 Great People ' + Math.floor(c.gpp || 0) + ' / ' + E.gpNeed(c) + ' points to the next' + (c.golden > 0 ? ' \u00b7 <b style="color:var(--gold)">celebrating, ' + c.golden + ' turns left</b>' : '') + '</td></tr>';
      E.S.civs.forEach(function (o) {
        if (o.id === me || o.barb || o.cs) return;
        if (!c.met[o.id]) { h += '<tr><td style="color:var(--mute)">Unknown nation</td><td colspan="6" style="color:var(--mute)">Not yet met</td></tr>'; return; }
        if (!o.alive) { h += '<tr><td><span class="sw" style="background:' + o.color + ';opacity:.4"></span><s>' + esc(o.name) + '</s></td><td colspan="6" style="color:var(--mute)">Destroyed</td></tr>'; return; }
        var war = E.atWar(me, o.id), ratio = E.militaryPower(o.id) / Math.max(1, myP);
        var arm = ratio > 1.4 ? 'Much stronger' : ratio > 1.1 ? 'Stronger' : ratio > 0.8 ? 'Similar' : ratio > 0.5 ? 'Weaker' : 'Much weaker';
        var emb = (c.emb || {})[o.id] || E.hasWonder(me, 'marcopolo');
        var extra = emb ? '<br><span style="color:var(--mute);font-size:12px">' + o.gold + ' gold · ' + Object.keys(o.techs).length + ' techs · culture ' + (o.culture || 0) + (o.ship ? ' · ' + esc(shipLine(o)) : '') + '</span>' : (o.ship && o.ship.launched ? '<br><span style="color:#ff8a70;font-size:12px">' + esc(shipLine(o)) + '</span>' : '');
        h += '<tr><td><span class="sw" style="background:' + o.color + '"></span><b>' + esc(o.name) + '</b>' + (emb ? ' <span title="Embassy" style="color:var(--gold)">\u2691</span>' : '') + '<br><span style="color:var(--mute);font-size:13px">' + esc(o.leader) + ' \u00b7 ' + esc(E.temperament(o).join(', ')) + '</span><br><span style="font-size:12px;color:var(--mute)">' + esc(E.agendaName(o, 'h')) + (E.agendaKnown(o.id, me) ? ' \u00b7 ' + esc(R.AGENDAS[o.agx].name) : ' \u00b7 ?') + ' \u00b7 ' + ageChip(E.ageKind(o)) + '</span>' + extra + '</td>' +
          '<td>' + (war ? '<span class="war">At war</span>' : o.master === me ? '<span class="peace" style="color:var(--gold)">Your vassal</span>' : myCiv().master === o.id ? '<span class="war" style="color:#f0b050">Your master</span>' : E.allied(me, o.id) ? '<span class="peace" style="color:var(--gold)">Allied</span>' : '<span class="peace">Peace</span>') + (E.masterOf(o.id) != null && o.master !== me ? '<br><span style="color:var(--mute);font-size:12.5px">vassal of the ' + esc(E.civ(o.master).name) + '</span>' : '') + '<br><span style="color:var(--mute);font-size:12.5px">' + esc(E.govOf(o).name) + '</span></td><td title="' + esc(opinionTip(o)) + '" style="cursor:help">' + mood2(E.att(o.id, me)) + (E.grievances(o.id, me) ? '<br><span style="font-size:12px;color:#f0b050">' + E.grievances(o.id, me) + ' grievances</span>' : '') + (E.grievances(me, o.id) >= R.GRIEVANCE.justify || E.condemned(o.id) ? '<br><span style="font-size:12px;color:var(--gold)">war justified</span>' : '') + '</td><td class="r num">' + E.citiesOf(o.id).length + '</td><td>' + arm + '</td><td class="r num">' + E.score(o.id) + '</td>' +
          '<td class="r" style="white-space:nowrap">' + '<button class="btn" data-ftree="' + o.id + '" title="Rulers and the leader\u2019s trait" style="min-width:38px">\u265b</button> ' + '<button class="btn" data-anthem="' + o.id + '" title="Hear the anthem of the ' + esc(o.name) + '" style="min-width:38px">\u266a</button> <button class="btn primary" data-talk="' + o.id + '">Talk</button> ' + (war ? '<button class="btn" data-peace="' + o.id + '">Propose peace</button>' : '<button class="btn" data-war="' + o.id + '">Declare war</button>') + '</td></tr>';
      });
      h += '</tbody></table>';
      if (E.opt('spy')) h += '<div class="go" style="margin:8px 0 0"><button class="btn" id="nEsp">Espionage (' + E.agentsOf(me).length + ' agent' + (E.agentsOf(me).length === 1 ? '' : 's') + ')</button><button class="btn" id="nNews">World news</button></div>';
      else h += '<div class="go" style="margin:8px 0 0"><button class="btn" id="nNews">World news</button></div>';
      h += congressHtml();
      h += csTable();
      var myRes = E.resOf(me), rkeys = Object.keys(myRes);
      h += '<div class="lbl">Your resources</div><div style="font-size:14.5px;line-height:1.7">' + (rkeys.length ? rkeys.sort().map(function (k) {
        var sp = R.SPECIALS[k], imp = myRes[k] === 'import';
        return '<span class="restag ' + sp.kind + '">' + esc(sp.name) + (imp ? ' <small>traded, ' + (c.imp[k].until - E.S.turn) + 't</small>' : myRes[k] === 'cs' ? ' <small>from a city-state</small>' : '') + '</span>';
      }).join(' ') : '<span style="color:var(--mute)">None connected yet. Strategic resources (horses, iron, coal, oil...) let you build certain units; each luxury (gold, silk, tea, marble and many more) makes citizens content in every city, with diminishing returns after the first ' + R.LUX_CONTENT.full + '. Build roads or mines on them inside your borders.</span>') + '</div>';
      if (E.S.wonders.apollo != null || c.ship) {
        var sp = c.ship || { s: 0, c: 0, m: 0 };
        h += '<div class="lbl">Your spaceship</div><div class="row" style="font-size:15px"><span>' + (sp.launched ? esc(shipLine(c)) : sp.s + ' / ' + R.SPACE.minS + '+ structurals \u00b7 ' + sp.c + ' / ' + R.SPACE.minC + '+ components \u00b7 ' + sp.m + ' / ' + R.SPACE.minM + '+ modules' + (E.spaceReady(c) ? ' \u00b7 flight time ' + E.spaceTravel(c) + ' turns' : '')) + '</span>' +
          (!sp.launched ? '<button class="btn primary" id="launch"' + (E.spaceReady(c) ? '' : ' disabled title="Build parts in your cities: Space Structurals (Space Flight), Components (Plastics), Modules (Superconductors)."') + '>Launch</button>' : '') + '</div>' +
          '<p style="color:var(--mute);font-size:13px;margin-top:4px">More components make the flight faster. If your capital falls while the ship is in flight, it is lost.</p>';
      }
      h += '<p style="color:var(--mute);font-size:13px">Nations you meet start at peace. Attacking a nation at peace declares war. Rivals may sue for peace when a war goes badly for them. Each leader judges you by their agendas and by the grievances they hold: declaring war, conquering, breaking alliances, spying and settling too close all leave grievances, and other nations see it too. Hover over a mood to see why; Talk shows it in full.</p>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      if ($('nWeb')) $('nWeb').onclick = function () { closeModal(); openDiploWeb(); };
      if ($('launch')) $('launch').onclick = function () { var r = E.launch(myCiv()); if (r.err) toast(r.err, 'alert'); flushEvents(); render(); };
      if ($('nEsp')) $('nEsp').onclick = function () { openEspionage(); };
      if ($('nNews')) $('nNews').onclick = function () { openNews(); };
      $('mbody').querySelectorAll('[data-war]').forEach(function (b) { b.onclick = function () { confirmWar(+b.dataset.war, function () { openNations(); }); return; E.declareWar(me, +b.dataset.war); flushEvents(); render(); }; });
      $('mbody').querySelectorAll('[data-talk]').forEach(function (b) { b.onclick = function () { openTalk(E.civ(+b.dataset.talk)); }; });
      $('mbody').querySelectorAll('[data-ftree]').forEach(function (b) { b.onclick = function () { var k = E.civ(+b.dataset.ftree); showModal('The ' + k.name, traitLine(k) + familyTreeHtml(k) + '<div class="go"><button class="btn" id="ftBack">Back to Nations</button></div>'); $('ftBack').onclick = openNations; }; });
      $('mbody').querySelectorAll('[data-anthem]').forEach(function (b) { b.onclick = function () { var k = E.civ(+b.dataset.anthem); if (window.Sound) { Sound.init(); if (Sound.prefs.anthem === false) toast('Anthems are turned off in the Menu.'); else if (!Sound.prefs.sfx) toast('Sound effects are turned off in the Menu.'); else Sound.anthem(k.name, styleOf(k), true); } }; });
      $('mbody').querySelectorAll('[data-emj]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.emj, e = E.S.wc.em[i]; E.joinEmergency(me, i, true); if (e) E.grieve(e.target, me, 10, 'joined an emergency against them', true); openNations(); }; });
      $('mbody').querySelectorAll('[data-cs]').forEach(function (b) { b.onclick = function () { openCS(E.civ(+b.dataset.cs)); }; });
      $('mbody').querySelectorAll('[data-peace]').forEach(function (b) {
        b.onclick = function () {
          var o = E.civ(+b.dataset.peace);
          if (AI.considerPeace(o, me)) { E.makePeace(me, o.id); flushEvents(); }
          else { o.war[me] = o.war[me]; toast(o.leader + ' refuses. The ' + o.name + ' will fight on.', 'alert'); }
          render();
        };
      });
    }
    showModal('Nations', ''); render();
  }

  /* ---------- ages and era score ---------- */
  var AGR = R.AGES;
  function ageChip(k) { var K = AGR.KINDS[k || 'normal']; return '<b style="color:' + K.color + '">' + K.name + '</b>'; }
  function openAges(msg) {
    tutFlag('agesOpened');
    var c = myCiv(), sel = [], dark = null;
    function render() {
      var S = E.S, k = E.ageKind(c), th = E.ageThresh(c), es = c.es || 0, slots = E.dedSlots(c), picking = !!c.agePick, golden = E.isGoldenAge(c);
      var sc = E.maxTurns() / 400, minT = S.age.start + Math.round(AGR.minLen * sc), maxT = S.age.start + Math.round(AGR.maxLen * sc);
      var h = msg ? '<p style="font-size:15.5px;margin:0 0 10px;padding:8px 12px;border-radius:10px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>' : '';
      h += '<div class="row" style="font-size:17px"><span>The <b>' + esc(E.ageName()) + '</b> · ' + ageChip(k) + '</span><span style="color:var(--mute);font-size:14px">began on turn ' + S.age.start + '</span></div>';
      h += '<p style="margin:4px 0 0;font-size:14.5px">' + esc(AGR.KINDS[k].desc) + '</p>';
      var max = Math.max(th.golden + 8, es + 3), pct = function (v) { return Math.min(100, v / max * 100); };
      var col = es >= th.golden ? 'var(--gold)' : es >= th.dark ? 'var(--food)' : '#a99bd6';
      h += '<div class="lbl">Era score this age: <span class="num">' + es + '</span></div>' +
        '<div class="agebar" title="Dark below ' + th.dark + ', golden at ' + th.golden + '"><i style="width:' + pct(es) + '%;background:' + col + '"></i><u style="left:' + pct(th.dark) + '%"></u><u class="g" style="left:' + pct(th.golden) + '%"></u></div>' +
        '<div style="font-size:13.5px;color:var(--mute);margin-top:4px">Below <b>' + th.dark + '</b>: your next age is a Dark Age. <b>' + th.golden + '</b> or more: a ' + (k === 'dark' ? 'Heroic Age (a comeback from a dark one)' : 'Golden Age') + '. In between: a Normal Age. ' +
        'The next age begins when the world moves into a new era, at the earliest on turn ' + minT + ' and at the latest on turn ' + maxT + '. Historic moments earn era score: founding cities, building wonders, discoveries, firsts in the world, great people, religion, conquest and more.</div>';
      // dedications
      h += '<div class="lbl">' + (slots > 1 ? 'Dedications' : 'Dedication') + (picking ? ' · <span style="color:var(--gold)">choose ' + slots + '</span>' : '') + '</div>';
      if (!golden) h += '<p style="margin:0 0 6px;font-size:13.5px;color:var(--mute)">Outside a golden age a dedication only earns extra era score; in a golden or heroic age you also get its golden bonus.</p>';
      h += '<div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">';
      Object.keys(AGR.DEDICATIONS).forEach(function (d) {
        var D = AGR.DEDICATIONS[d], on = picking ? sel.indexOf(d) >= 0 : (c.ded || []).indexOf(d) >= 0;
        if (!picking && !on) return;
        h += '<div class="opt' + (on ? ' on' : '') + '"' + (picking ? ' data-ded="' + d + '" style="cursor:pointer"' : '') + '><span><b>' + esc(D.name) + '</b><small>' + esc(D.scoreDesc) + '</small><small style="color:' + (golden ? 'var(--gold)' : 'var(--mute)') + '">Golden: ' + esc(D.golden) + '</small></span></div>';
      });
      if (!picking && !(c.ded || []).length) h += '<div style="color:var(--mute);font-size:14px">None.</div>';
      h += '</div>';
      if (k === 'dark') {
        h += '<div class="lbl">Dark Age policy' + (picking ? ' · <span style="color:var(--gold)">choose one</span>' : '') + '</div><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">';
        Object.keys(AGR.DARK).forEach(function (d) {
          var D = AGR.DARK[d], on = picking ? dark === d : c.darkCard === d;
          if (!picking && !on) return;
          h += '<div class="opt' + (on ? ' on' : '') + '"' + (picking ? ' data-dark="' + d + '" style="cursor:pointer"' : '') + '><span><b>' + esc(D.name) + '</b><small>' + esc(D.desc) + '</small></span></div>';
        });
        h += '</div>';
      }
      if (picking) h += '<div class="go"><button class="btn primary" id="agePick"' + (sel.length === slots && (k !== 'dark' || dark) ? '' : ' disabled') + '>Confirm</button></div>';
      // moments
      var ms = (c.moms || []).filter(function (m) { return m.a === S.age.n; }).slice().reverse();
      h += '<div class="lbl">Historic moments this age</div>';
      h += ms.length ? '<div style="max-height:190px;overflow:auto;font-size:14px;line-height:1.65">' + ms.map(function (m) { return '<div><span style="color:var(--mute)">' + esc(E.yearOf(m.t)) + '</span> · ' + esc(m.x) + (m.n > 1 ? ' ×' + m.n : '') + ' <b style="color:var(--gold)">+' + m.p + '</b></div>'; }).join('') + '</div>'
        : '<p style="margin:0;color:var(--mute);font-size:14px">None yet.</p>';
      // past ages and the world
      var hist = c.ageHist || [];
      if (hist.length) {
        h += '<div class="lbl">Your past ages</div><div style="font-size:14px;line-height:1.65">' + hist.map(function (a) {
          return '<div>' + esc(E.ageName(a)) + ': ' + ageChip(a.k) + ' — ' + a.es + ' era score (dark below ' + a.dark + ', golden at ' + a.golden + ') led to a ' + ageChip(a.next) + '</div>';
        }).join('') + '</div>';
      }
      var others = S.civs.filter(function (o) { return o.id !== me && E.isNation(o) && o.alive && c.met[o.id]; });
      if (others.length) h += '<div class="lbl">The world</div><div style="font-size:14px;line-height:1.7">' + others.map(function (o) { return '<span style="white-space:nowrap;margin-right:14px"><span class="sw" style="background:' + o.color + '"></span>' + esc(o.name) + ': ' + ageChip(E.ageKind(o)) + '</span>'; }).join('') + '</div>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      $('mbody').querySelectorAll('[data-ded]').forEach(function (b) { b.onclick = function () {
        var d = b.dataset.ded, i = sel.indexOf(d);
        if (i >= 0) sel.splice(i, 1); else { sel.push(d); if (sel.length > slots) sel.shift(); }
        render();
      }; });
      $('mbody').querySelectorAll('[data-dark]').forEach(function (b) { b.onclick = function () { dark = b.dataset.dark; render(); }; });
      if ($('agePick')) $('agePick').onclick = function () {
        var r = E.setDedications(me, sel, dark);
        msg = r.err ? esc(r.err) : 'Dedicated. ' + (golden ? 'Your golden bonuses are in force.' : 'Each matching moment now earns extra era score.');
        renderTop(); render();
      };
    }
    showModal('Ages and era score', ''); render();
  }

  /* ---------- opinion: agendas and grievances ---------- */
  function agendaLines(o) {
    var known = E.agendaKnown(o.id, me), a = R.AGENDAS;
    return '<b>' + esc(E.agendaName(o, 'h')) + '</b> <span style="color:var(--mute)">(' + esc(a[o.agh].desc) + ')</span><br>' +
      (known ? '<b>' + esc(a[o.agx].name) + '</b> <span style="color:var(--mute)">(hidden agenda: ' + esc(a[o.agx].desc) + ')</span>'
             : '<span style="color:var(--mute)">Hidden agenda: unknown. An embassy, or ' + R.AGENDA_REVEAL + ' turns of contact, will reveal it.</span>');
  }
  function opinionRows(o) {
    var mods = E.opinionMods(o.id, me), known = E.agendaKnown(o.id, me), rows = [];
    var m = E.mem(o.id, me);
    rows.push([m, m ? 'Your history together: deals, gifts, wars and alliances' : 'Your history together']);
    mods.forEach(function (x) { rows.push([x.v, x.k === 'hidden' && !known ? 'Something about you (a hidden agenda)' : x.x]); });
    return rows;
  }
  function opinionTip(o) { return 'What ' + o.leader + ' thinks of you: ' + opinionRows(o).map(function (r) { return (r[0] > 0 ? '+' : '') + r[0] + ' ' + r[1]; }).join('; '); }
  function opinionHtml(o) {
    var rv = E.rivalView(o.id, me), ls = E.lettersFor(me, o.id).slice(-3).reverse();
    var h = rv ? '<div class="lbl">In ' + esc(o.leader) + '\u2019s own words</div><blockquote class="rview">\u201c' + esc(rv.says.join(' ')) + '\u201d</blockquote>' +
      (rv.would.length ? '<div class="rwould"><b>What would change their mind</b><ul>' + rv.would.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>' : '') : '';
    if (ls.length) h += '<div class="lbl">Letters from the ' + esc(o.name) + '</div>' + ls.map(function (L) { return '<div class="lline"><span>' + esc(E.yearOf(L.t)) + '</span> ' + esc(L.body.length > 90 ? L.body.slice(0, 88) + '\u2026' : L.body) + ' <a href="#" onclick="return false" data-letter="' + E.S.letters.indexOf(L) + '">Read</a></div>'; }).join('');
    h += '<div class="lbl">What ' + esc(o.leader) + ' thinks of you</div><table class="optab"><tbody>';
    opinionRows(o).forEach(function (r) { h += '<tr><td class="r num" style="width:48px;color:' + (r[0] > 0 ? 'var(--food)' : r[0] < 0 ? '#ff8a70' : 'var(--mute)') + '">' + (r[0] > 0 ? '+' : '') + r[0] + '</td><td>' + esc(r[1]) + '</td></tr>'; });
    h += '<tr><td class="r num" style="border-top:1px solid var(--line)"><b>' + E.att(o.id, me) + '</b></td><td style="border-top:1px solid var(--line)">' + mood2(E.att(o.id, me)) + '</td></tr></tbody></table>';
    var gl = (o.grLog || []).filter(function (g) { return g.by === me; }).slice(-4).reverse();
    if (E.grievances(o.id, me)) h += '<p style="margin:4px 0 0;font-size:13.5px;color:var(--mute)">They hold ' + E.grievances(o.id, me) + ' grievances against you' + (gl.length ? ': you ' + gl.map(function (g) { return esc(g.x) + ' (' + esc(E.yearOf(g.t)) + ')'; }).join(', ') : '') + '. Grievances fade with time, faster in peace.</p>';
    var mine = E.grievances(me, o.id);
    if (mine) h += '<p style="margin:4px 0 0;font-size:13.5px">You hold <b>' + mine + '</b> grievances against them' + (E.justified(me, o.id) ? ': <b style="color:var(--gold)">a war on them would be justified</b> and the world would not hold it against you.' : '.') + '</p>';
    else if (E.condemned(o.id)) h += '<p style="margin:4px 0 0;font-size:13.5px">The World Congress has condemned them: <b style="color:var(--gold)">a war on them would be justified</b>.</p>';
    h += '<p style="margin:6px 0 0;font-size:14px"><span style="color:var(--mute)">Temperament:</span> ' + esc(E.temperament(o).join(', ')) + '<br><span style="color:var(--mute)">Agendas:</span> ' + agendaLines(o) + '</p>' + traitLine(o) + familyTreeHtml(o);
    return h;
  }

  /* ---------- the World Congress ---------- */
  function congressHtml() {
    var S = E.S, c = myCiv();
    if (!S.wc) return '<div class="lbl">World Congress</div><p style="margin:0;font-size:14px;color:var(--mute)">The World Congress will be founded when the first nation reaches the ' + R.ERAS[R.CONGRESS.era] + ' era.</p>';
    var h = '<div class="lbl">World Congress</div><p style="margin:0 0 6px;font-size:14.5px">You have <b>' + E.delegates(me) + '</b> delegate' + (E.delegates(me) === 1 ? '' : 's') + ' (1, plus 1 for each city-state you are the ally of, plus 1 in a golden or heroic age). ' +
      (S.wc.sess ? 'A session is meeting now.' : 'Next session: turn ' + S.wc.next + ' (' + Math.max(0, S.wc.next - S.turn) + ' turns).') + '</p>';
    var act = S.wc.active || [];
    h += act.length ? '<div style="font-size:14.5px;line-height:1.6">In force until the next session: ' + act.map(function (r) { return '<div>• <b>' + esc(E.resTitle(r)) + '</b> — ' + esc(E.resText(r)) + '</div>'; }).join('') + '</div>'
      : '<p style="margin:0;font-size:14px;color:var(--mute)">No resolutions are in force.</p>';
    var EM = R.EMERGENCIES, ems = E.activeEmergencies();
    ems.forEach(function (e) {
      var i = S.wc.em.indexOf(e), T0 = E.civ(e.target), mine = e.members.indexOf(me) >= 0, vs = e.target === me;
      h += '<div style="margin-top:8px;padding:8px 10px;border-radius:10px;border:1px solid ' + (vs ? '#ec5a3c' : 'var(--line)') + ';font-size:14.5px"><b style="color:#ff9f80">' + esc(EM.KINDS[e.k].name) + '</b> against the ' + (vs ? '<b>you</b>' : esc(T0.name)) + ' \u00b7 ' + Math.max(0, e.end - S.turn) + ' turns left. ' +
        (e.k === 'conquest' ? 'Goal: retake ' + esc((E.cityById(e.city) || { name: 'the city' }).name) + '.' : 'Goal: take any city from them.') + ' Members: ' + esc(e.members.map(function (m) { return m === me ? 'you' : E.civ(m).name; }).join(', ') || 'none') + '.' +
        (!vs && !mine && e.declined.indexOf(me) < 0 && myCiv().met[e.target] ? ' <button class="btn" data-emj="' + i + '" style="min-height:28px;padding:0 9px;font-size:12.5px">Join</button>' : '') + '</div>';
    });
    if (S.wc.comp) {
      var CK = R.COMPETITIONS.KINDS[S.wc.comp.k], stn = E.compStandings();
      h += '<div style="margin-top:8px;font-size:14.5px"><b style="color:var(--gold)">' + esc(CK.name) + '</b> \u00b7 ' + Math.max(0, S.wc.comp.end - S.turn) + ' turns left. ' + esc(CK.desc) + ' The winner gets ' + R.COMPETITIONS.es1 + ' era score and gold, the runner-up ' + R.COMPETITIONS.es2 + ' era score.<br><span style="color:var(--mute);font-size:13.5px">' +
        stn.slice(0, 5).map(function (q, n) { var k0 = E.civ(q[0]); return (n + 1) + '. ' + (q[0] === me ? '<b>you</b>' : myCiv().met[q[0]] ? esc(k0.name) : 'unknown') + ' ' + q[1].toLocaleString() + ' ' + CK.unit; }).join(' \u00b7 ') + (stn.findIndex(function (q) { return q[0] === me; }) >= 5 ? ' \u00b7 you: ' + (stn.findIndex(function (q) { return q[0] === me; }) + 1) + 'th' : '') + '</span></div>';
    } else if (S.wc.nextComp && S.wc.nextComp > S.turn) h += '<p style="margin:6px 0 0;font-size:13.5px;color:var(--mute)">Next competition in ' + (S.wc.nextComp - S.turn) + ' turns.' + (S.wc.lastComp ? ' Last: the ' + esc(R.COMPETITIONS.KINDS[S.wc.lastComp.k].name) + ', won by ' + (S.wc.lastComp.res[0] ? (S.wc.lastComp.res[0][0] === me ? 'you' : 'the ' + esc(E.civ(S.wc.lastComp.res[0][0]).name)) : 'no one') + '.' : '') + '</p>';
    var last = (S.wc.hist || [])[S.wc.hist.length - 1];
    if (last) h += '<p style="margin:6px 0 0;font-size:13.5px;color:var(--mute)">Last session (' + esc(E.yearOf(last.t)) + '): ' + last.r.map(function (r) { return esc(E.resTitle(r)) + ' ' + (r.pass ? 'passed' : 'failed') + ' ' + r.yes + '–' + r.no; }).join('; ') + '.</p>';
    return h;
  }
  function emergencyModal(i) {
    var e = E.S.wc && E.S.wc.em && E.S.wc.em[i]; if (!e || e.done) return runModalQueue();
    var T0 = E.civ(e.target), EM = R.EMERGENCIES, K = EM.KINDS[e.k];
    var goal = e.k === 'conquest' ? 'take ' + esc((E.cityById(e.city) || { name: 'the city' }).name) + ' back from them' : 'take any city from them';
    showModal(K.name, '<p style="font-size:16px;margin-top:0">The World Congress declares a <b>' + esc(K.name) + '</b> against the <b>' + esc(T0.name) + '</b>: ' + esc(e.why) + '</p>' +
      '<p style="font-size:15px">Members fight the ' + esc(T0.name) + ' with <b>+' + Math.round(EM.bonus * 100) + '%</b> strength, and their wars on them are justified. If the members ' + goal + ' by turn ' + e.end + ', each gets ' + EM.reward.es + ' era score and gold. If they fail, the ' + esc(T0.name) + ' are rewarded instead.</p>' +
      '<p style="font-size:14px;color:var(--mute)">Joined so far: ' + esc(e.members.map(function (m) { return E.civ(m).name; }).join(', ') || 'no one') + '. Joining does not declare war by itself, but the ' + esc(T0.name) + ' will remember it.</p>' +
      '<div class="go"><button class="btn primary" id="emJoin">Join the emergency</button><button class="btn" id="emNo">Stay out</button></div>');
    $('emJoin').onclick = function () { E.joinEmergency(me, i, true); E.grieve(e.target, me, 10, 'joined an emergency against them', true); closeModal(); renderTop(); };
    $('emNo').onclick = function () { E.joinEmergency(me, i, false); closeModal(); };
  }
  function congressModal() {
    var S = E.S, sess = S.wc && S.wc.sess;
    if (!sess) return runModalQueue();
    var votes = sess.res.map(function () { return null; });
    /* how each delegation is expected to vote, and what it would cost to win them over to your side */
    function forecastHtml(i) {
      var f = E.congressForecast(i), want = votes[i], yes = want === 'yes' ? E.delegates(me) : 0, no = want === 'no' ? E.delegates(me) : 0;
      f.forEach(function (q) { if (q.v === 'yes') yes += q.d; else if (q.v === 'no') no += q.d; });
      var h = '<div style="font-size:13.5px;border-top:1px solid var(--line);padding-top:6px"><span style="color:var(--mute)">Expected: <b style="color:' + (yes > no ? 'var(--food)' : '#ff8a70') + '">' + yes + ' for, ' + no + ' against</b>' + (want ? ' with your vote' : '') + '.</span>';
      h += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:5px">' + f.map(function (q) {
        var o = E.civ(q.civ), lab = q.v === 'yes' ? 'for' : q.v === 'no' ? 'against' : 'undecided', col = q.v === 'yes' ? 'var(--food)' : q.v === 'no' ? '#ff8a70' : 'var(--mute)';
        var chip = '<span class="chip" style="display:inline-flex;gap:6px;align-items:center;padding:3px 8px;border:1px solid var(--line);border-radius:8px"><span class="sw" style="background:' + o.color + '"></span>' + esc(o.name) + ' (' + q.d + ') <b style="color:' + col + '">' + lab + '</b>' + (q.lobbied ? ' <span title="You lobbied them">\u2713</span>' : '');
        if (want && q.v !== want && !q.lobbied) {
          var lc = E.lobbyCost(i, q.civ, want, me);
          chip += lc.err ? ' <span style="color:var(--mute)" title="' + esc(lc.err) + '">\u2014</span>' : ' <button class="btn" style="min-height:24px;padding:1px 8px;font-size:12.5px" data-lob="' + i + ':' + q.civ + ':' + want + '"' + (myCiv().gold < lc.cost ? ' disabled title="Not enough gold"' : ' title="Pay their envoys to vote with you"') + '>Lobby ' + lc.cost + 'g</button>';
        }
        return chip + '</span>';
      }).join('') + '</div>' + (want ? '' : '<span style="color:var(--mute)">Choose your vote to lobby others to join you.</span>') + '</div>';
      return h;
    }
    function render() {
      var h = '<p style="font-size:16px;margin-top:0">The World Congress is in session. You have <b>' + E.delegates(me) + '</b> delegate' + (E.delegates(me) === 1 ? '' : 's') + '; every nation votes with all of its delegates. A resolution passes with more votes for than against and lasts until the next session, in ' + E.wcEvery() + ' turns.</p>';
      sess.res.forEach(function (r, i) {
        var by = E.civ(r.by);
        h += '<div class="opt" style="flex-direction:column;align-items:stretch;margin-bottom:8px;gap:6px"><span><b style="font-size:16px">' + esc(E.resTitle(r)) + '</b><small>' + esc(E.resText(r)) + '</small><small>Proposed by ' + (r.by === me ? 'you' : 'the ' + esc(by.name)) + '.</small></span>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' + [['yes', 'Vote for'], ['no', 'Vote against'], ['', 'Abstain']].map(function (q) {
            var on = (votes[i] || '') === q[0];
            return '<button class="btn' + (on ? ' primary' : '') + '" data-v="' + i + ':' + q[0] + '">' + q[1] + '</button>';
          }).join('') + '</div>' + forecastHtml(i) + '</div>';
      });
      h += '<div class="go"><button class="btn primary" id="wcCast">Cast your votes</button></div>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      $('mbody').querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { var p = b.dataset.v.split(':'); votes[+p[0]] = p[1] || null; render(); }; });
      $('mbody').querySelectorAll('[data-lob]').forEach(function (b) { b.onclick = function () {
        var p = b.dataset.lob.split(':'), r0 = E.lobby(+p[0], +p[1], p[2], me);
        if (r0.err) toast(r0.err, 'bad'); else { if (window.Sound) Sound.play('coin'); toast('The ' + E.civ(+p[1]).name + ' will vote ' + (p[2] === 'yes' ? 'for' : 'against') + ' (' + r0.cost + ' gold).', 'good'); renderTop(); }
        render();
      }; });
      $('wcCast').onclick = function () {
        var out = E.congressVote(me, votes) || [];
        closeModal(); flushEvents(); renderTop();
        if (!out.length && E.S.wc && E.S.wc.sess) toast('Your votes are cast. The World Congress decides once every player has voted.', 'good');
        if (out.length) showModal('The World Congress decides', '<div style="font-size:15.5px;line-height:1.6">' + out.map(function (o) {
          var yes = [], no = [];
          for (var k in o.votes) { var nm0 = +k === me ? 'you' : E.civ(+k).name; if (o.votes[k] === 'yes') yes.push(nm0); else if (o.votes[k] === 'no') no.push(nm0); }
          return '<p style="margin:0 0 10px"><b>' + esc(E.resTitle(o.res)) + '</b> ' + (o.pass ? '<b style="color:var(--food)">passes</b>' : '<b style="color:#ff8a70">fails</b>') + ', ' + o.yes + ' to ' + o.no + '.<br><span style="color:var(--mute);font-size:13.5px">For: ' + esc(yes.join(', ') || 'no one') + '. Against: ' + esc(no.join(', ') || 'no one') + '.</span></p>';
        }).join('') + '</div><div class="go"><button class="btn primary" data-close>Close</button></div>');
      };
    }
    showModal('The World Congress', ''); render();
  }

  /* ---------- city-states ---------- */
  var CS_STATUS = { ally: ['Ally', 'var(--gold)'], friend: ['Friend', 'var(--food)'], neutral: ['Neutral', 'var(--mute)'], angry: ['Angry', '#f0b050'], war: ['At war', '#ff8a70'] };
  function csStatusTag(o) { var st = CS_STATUS[E.csStatus(o, me)]; return '<b style="color:' + st[1] + '">' + st[0] + '</b>'; }
  /* influence bar from -60 to 120, with marks at 0, Friend and Ally, and the current ally's standing */
  function infBar(o) {
    var lo = -60, hi = R.CS.max, v = E.csInf(o, me), pct = function (n) { return Math.max(0, Math.min(100, (n - lo) / (hi - lo) * 100)); };
    var col = v >= R.CS.ally ? 'var(--gold)' : v >= R.CS.friend ? 'var(--food)' : v >= 0 ? 'var(--acc2)' : '#e0684c';
    var h = '<div class="infbar" title="Your influence: ' + v + '. Friend at ' + R.CS.friend + ', ally at ' + R.CS.ally + ' (and more than anyone else).">';
    h += v >= 0 ? '<i style="left:' + pct(0) + '%;width:' + (pct(v) - pct(0)) + '%;background:' + col + '"></i>' : '<i style="left:' + pct(v) + '%;width:' + (pct(0) - pct(v)) + '%;background:' + col + '"></i>';
    h += '<u style="left:' + pct(0) + '%"></u><u style="left:' + pct(R.CS.friend) + '%"></u><u style="left:' + pct(R.CS.ally) + '%"></u>';
    if (o.csAlly >= 0 && o.csAlly !== me && myCiv().met[o.csAlly]) h += '<s style="left:' + pct(E.csInf(o, o.csAlly)) + '%;background:' + E.civ(o.csAlly).color + '" title="' + esc(E.civ(o.csAlly).name) + ': ' + E.csInf(o, o.csAlly) + '"></s>';
    return h + '</div>';
  }
  function csAllyLine(o) {
    if (o.csAlly === me) return 'Your ally';
    if (o.csAlly >= 0) return myCiv().met[o.csAlly] ? 'Allied with the ' + esc(E.civ(o.csAlly).name) + ' (' + E.csInf(o, o.csAlly) + ')' : 'Allied with a nation you have not met';
    return 'No ally';
  }
  function csQuestLine(o) {
    var out = [];
    if (o.q) {
      var mine = o.q.k !== 'res' || (o.q.who && o.q.who[me]);
      out.push((mine ? '' : '<span style="color:var(--mute)">') + 'Quest: ' + esc(E.questText(o.q, o)) + ' <span style="color:var(--mute)">(+' + R.CS.quest + ', ' + Math.max(0, o.q.until - E.S.turn) + ' turns left' + (mine ? '' : '; you already have it') + ')</span>' + (mine ? '' : '</span>'));
    }
    if (o.help && o.help.vs !== me) {
      var hv = E.civ(o.help.vs), n = (o.help.kills || {})[me] || 0;
      out.push('<span style="color:#ff8a70">Help: defeat ' + R.CS.helpKills + ' units of the ' + esc(hv.name) + '</span> <span style="color:var(--mute)">(' + ((o.help.done || {})[me] ? 'done' : n + ' / ' + R.CS.helpKills) + ', +' + R.CS.help + ')</span>');
    }
    return out.join('<br>');
  }
  function csTable() {
    var all = E.S.civs.filter(function (o) { return o.cs; }), met = all.filter(function (o) { return myCiv().met[o.id]; });
    if (!all.length) return '';
    var h = '<div class="lbl">City-states</div>';
    if (!met.length) return h + '<p style="color:var(--mute);font-size:14px;margin:0">There ' + (all.length === 1 ? 'is one city-state' : 'are ' + all.length + ' city-states') + ' in the world. Explore to find them.</p>';
    h += '<table><thead><tr><th>City-state</th><th>Standing</th><th>Influence</th><th>Quest</th><th></th></tr></thead><tbody>';
    met.forEach(function (o) {
      if (!o.alive) { h += '<tr><td><span class="sw" style="background:' + o.color + ';opacity:.4"></span><s>' + esc(o.name) + '</s></td><td colspan="4" style="color:var(--mute)">Conquered</td></tr>'; return; }
      var ty = R.CS.TYPES[o.cs.type];
      h += '<tr class="csrow"><td><span class="sw" style="background:' + o.color + '"></span><b>' + esc(o.name) + '</b><br><span class="cstag">' + ty.name + '</span><div style="font-size:12px;color:var(--mute);max-width:190px" title="Only their ally gets this">Ally: ' + esc(R.CITY_STATES[o.cs.t].bonus) + '</div></td>' +
        '<td>' + csStatusTag(o) + '<br><span style="color:var(--mute);font-size:12.5px">' + csAllyLine(o) + '</span></td>' +
        '<td style="min-width:150px"><span class="num">' + E.csInf(o, me) + '</span>' + infBar(o) + '</td>' +
        '<td style="font-size:13.5px">' + (csQuestLine(o) || '<span style="color:var(--mute)">None right now</span>') + '</td>' +
        '<td class="r"><button class="btn primary" data-cs="' + o.id + '">Visit</button></td></tr>';
    });
    h += '</tbody></table>';
    if (met.length < all.length) h += '<p style="color:var(--mute);font-size:13px;margin:4px 0 0">' + (all.length - met.length) + ' more city-state' + (all.length - met.length > 1 ? 's' : '') + ' not yet met.</p>';
    var b = E.csBonus(me), parts = [];
    if (b.food) parts.push('+' + b.food + ' food in your capital');
    if (b.foodAll) parts.push('+' + b.foodAll + ' food in other cities');
    if (b.gold) parts.push('+' + b.gold + ' gold a turn');
    if (b.cult) parts.push('+' + b.cult + ' culture a turn');
    if (b.units) parts.push('gift units from ' + b.units + ' militaristic friend' + (b.units > 1 ? 's' : ''));
    b.unique.forEach(function (id) { parts.push(E.civ(id).name + '\u2019s ally bonus (' + R.CITY_STATES[E.civ(id).cs.t].bonus.replace(/\.$/, '').toLowerCase() + ')'); });
    if (parts.length) h += '<p style="font-size:14px;margin:6px 0 0">Your city-state friends give you ' + parts.join(', ') + '.</p>';
    return h;
  }
  function csGreeting(o) {
    var st = E.csStatus(o, me), n = (o.id * 7 + E.S.turn) % 3;
    if (st === 'war') return ['Leave our walls, or be driven from them.', 'We will never bow to you.', 'Our people defend their freedom.'][n];
    if (st === 'ally') return ['Our dear ally! ' + o.name + ' stands with you.', 'Whatever you need, ' + o.name + ' is yours to call on.', 'Friend and protector, welcome.'][n];
    if (st === 'friend') return ['Welcome, friend of ' + o.name + '.', 'It is always good to see you.', 'Our gates are open to you.'][n];
    if (st === 'angry') return ['We remember what you did.', 'What do you want from us now?', 'You are not welcome here.'][n];
    return ['Welcome to ' + o.name + '. We are a small people, but a free one.', 'What brings an envoy of the ' + myCiv().name + ' to ' + o.name + '?', o.name + ' trades with all and bows to none.'][n];
  }
  function openCS(o) {
    var msg = '';
    function render() {
      var c = myCiv(), ty = R.CS.TYPES[o.cs.type], war = E.atWar(me, o.id), st = E.csStatus(o, me), city = E.csCity(o);
      var h = '<div class="talkhead"><canvas id="tPortrait" width="192" height="192"></canvas><div><div class="row" style="font-size:16px"><span>' + esc(o.leader.charAt(0).toUpperCase() + o.leader.slice(1)) + (o.leader.indexOf(' of ') >= 0 ? '' : ' of ' + esc(o.name)) + ' \u00b7 <span class="cstag">' + ty.name + ' city-state</span></span><span>' + csStatusTag(o) + '</span></div>' +
        '<p class="greet">\u201c' + esc(csGreeting(o)) + '\u201d</p></div></div>';
      if (msg) h += '<p style="font-size:15.5px;margin:10px 0 0;padding:8px 12px;border-radius:10px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>';
      h += '<div class="lbl">Influence</div><div class="row" style="font-size:15px;align-items:center;gap:14px"><span class="num" style="font-size:20px;min-width:44px">' + E.csInf(o, me) + '</span><div style="flex:1">' + infBar(o) + '</div></div>' +
        '<p style="font-size:13.5px;color:var(--mute);margin:6px 0 0">' + csAllyLine(o) + '. Friend at ' + R.CS.friend + ', ally at ' + R.CS.ally + ' if no one has more. Influence slips back toward zero by a point every other turn.</p>';
      var tpl = R.CITY_STATES[o.cs.t];
      h += '<div class="lbl">What they give</div><p style="font-size:14.5px;margin:0">' + esc(ty.desc) + (o.cs.lux ? ' Their luxury is <b>' + esc(R.SPECIALS[o.cs.lux].name) + '</b>.' : '') + '</p>' +
        '<p style="font-size:14.5px;margin:6px 0 0"><b style="color:var(--gold)">Ally bonus:</b> ' + esc(tpl.bonus) + ' Their ally also shares every resource they have, gets their vote in the United Nations, and has them fight at its side in its wars.</p>';
      var jw = Object.keys(o.joined || {}).filter(function (k) { return E.atWar(o.id, +k); });
      if (jw.length) h += '<p style="font-size:14px;margin:6px 0 0;color:#ff8a70">At war alongside ' + esc(E.nm(E.civ(o.joined[jw[0]]))) + ' against ' + jw.map(function (k) { return esc(E.nm(E.civ(+k))); }).join(', ') + '.</p>';
      var res = Object.keys(E.resOf(o.id)).filter(function (k) { return E.resOf(o.id)[k] === 'own'; });
      if (res.length) h += '<p style="font-size:13.5px;margin:6px 0 0;color:var(--mute)">Resources: ' + res.map(function (k) { return '<span class="restag ' + R.SPECIALS[k].kind + '">' + esc(R.SPECIALS[k].name) + '</span>'; }).join(' ') + '</p>';
      var ql = csQuestLine(o);
      h += '<div class="lbl">What they ask</div><p style="font-size:14.5px;margin:0">' + (ql || '<span style="color:var(--mute)">Nothing right now. City-states also reward you for defeating barbarians and their enemies near the city, for trade routes (+' + R.CS.route + ') and for gifts.</span>') + '</p>';
      if (!war) {
        var gifts = [50, 100, 250, 500].filter(function (g) { return g <= Math.max(50, c.gold); });
        h += '<div class="lbl">Gifts</div><div class="go" style="margin-top:0">' + gifts.map(function (g) { return '<button class="btn" data-gift="' + g + '"' + (c.gold < g ? ' disabled' : '') + '>' + g + ' gold <small style="color:var(--mute)">+' + E.giftValue(me, g) + '</small></button>'; }).join('') + '</div>' +
          '<p style="font-size:13px;color:var(--mute);margin:6px 0 0">You have ' + c.gold + ' gold. You can also give a military unit (or a Great Person, +' + R.CS.greatGift + ' influence): move it into ' + esc(o.name) + '\u2019s land and choose <b>Give</b>.</p>';
        var bw = E.canBully(me, o.id), bp = E.bullyPower(me, o);
        h += '<div class="lbl">Demand tribute</div><div class="go" style="margin-top:0"><button class="btn" id="csBullyG"' + (bw ? ' disabled' : '') + '>' + E.bullyTribute(me) + ' gold <small style="color:var(--mute)">' + R.CS.bullyGold + '</small></button><button class="btn" id="csBullyW"' + (bw ? ' disabled' : '') + '>Workers <small style="color:var(--mute)">' + R.CS.bullyWorker + '</small></button></div>' +
          '<p style="font-size:13px;color:var(--mute);margin:6px 0 0">' + (bw ? esc(bw) : 'They fear your army (' + bp.near + ' strength nearby against their ' + bp.theirs + '). Every other city-state you know will think less of you (' + R.CS.bullyOthers + ').') + '</p>';
        h += '<div class="go"><button class="btn" id="csWar">Declare war</button>' + (city ? '<button class="btn" id="csShow">Show on map</button>' : '') + '</div>';
      } else h += '<div class="go"><button class="btn primary" id="csPeace">Propose peace</button>' + (city ? '<button class="btn" id="csShow">Show on map</button>' : '') + '</div>';
      $('mtitle').textContent = o.name; $('mbody').innerHTML = h;
      $('tPortrait').getContext('2d').drawImage(Render.csEmblem(o.cs.type, o.color, 96), 0, 0, 192, 192);
      $('mbody').querySelectorAll('[data-gift]').forEach(function (b) { b.onclick = function () {
        var r = E.giftGold(me, o.id, +b.dataset.gift); if (r.err) msg = esc(r.err); else msg = esc(o.name) + ' gratefully accepts your gift (+' + r.inf + ' influence).';
        flushEvents(); renderTop(); render();
      }; });
      ['G', 'W'].forEach(function (k) { if ($('csBully' + k)) $('csBully' + k).onclick = function () {
        var r = E.bully(me, o.id, k === 'W' ? 'worker' : 'gold'); msg = esc(r.err || o.name + ' gives in and hands over ' + r.got + '.'); flushEvents(); renderTop(); render(); dirty = true;
      }; });
      if ($('csWar')) $('csWar').onclick = function () {
        showModal('War on ' + o.name + '?', '<p style="font-size:17px">Attacking ' + esc(o.name) + ' drops your influence there to ' + R.CS.war + ', and conquering it will anger every other city-state (' + R.CS.capture + ' influence with each).</p><div class="go"><button class="btn primary" id="dwy">Declare war</button><button class="btn" data-close>Stay at peace</button></div>');
        $('dwy').onclick = function () { closeModal(); confirmWar(o.id); };
      };
      if ($('csPeace')) $('csPeace').onclick = function () {
        if (AI.csPeace(o, me)) { E.makePeace(me, o.id); flushEvents(); msg = esc(o.name) + ' accepts peace.'; }
        else msg = (o.joined || {})[me] != null ? esc(o.name) + ' fights at the side of ' + esc(E.nm(E.civ(o.joined[me]))) + ' and will make peace only when they do.' : esc(o.name) + ' will not make peace so soon. Try again in a few turns.';
        render();
      };
      if ($('csShow')) $('csShow').onclick = function () { closeModal(); centerOn(city.x, city.y); };
    }
    showModal(o.name, ''); render();
  }

  function mood2(a) {
    var w = a >= 40 ? ['Friendly', 'var(--food)'] : a >= 10 ? ['Cordial', 'var(--acc2)'] : a > -20 ? ['Neutral', 'var(--mute)'] : a > -50 ? ['Wary', '#f0b050'] : ['Hostile', '#ff8a70'];
    return '<span style="color:' + w[1] + ';font-weight:700">' + w[0] + '</span>';
  }

  /* ---------- build-queue templates, kept in this browser ---------- */
  var cityNav = null;
  function tplList() { try { return JSON.parse(localStorage.getItem('con.qtpl') || '[]'); } catch (e) { return []; } }
  function tplSave(l) { try { localStorage.setItem('con.qtpl', JSON.stringify(l)); } catch (e) { } }
  /* adds what this city can build from a template: the first becomes the build if the city has none */
  function applyTpl(c, t) {
    var n = 0;
    t.items.forEach(function (q) {
      if (!E.canBuild(c, q)) return;
      if (c.build === q || c.queue.indexOf(q) >= 0) { if (!U[q]) return; }
      if (!c.build || R.PROJECTS[c.build] || c.pick) { E.setBuild(c, q); c.pick = 0; } else c.queue.push(q);
      n++;
    });
    return n;
  }
  /* the template a newly founded city starts with: one kept for coastal cities, inland cities, or every city */
  var TPL_AUTO = { '': 'not for new cities', all: 'start every new city with it', coastal: 'start new coastal cities with it', inland: 'start new inland cities with it' };
  function autoTplFor(c) {
    var l = tplList(), coast = E.coastal(c);
    return l.filter(function (t) { return t.auto === (coast ? 'coastal' : 'inland'); })[0] || l.filter(function (t) { return t.auto === 'all'; })[0] || null;
  }
  function startFromTemplate(c) {
    var t = autoTplFor(c); if (!t) return null;
    c.queue = []; c.pick = 1; var n = applyTpl(c, t); if (!n) return null;
    return t;
  }
  /* ---------- modal plumbing ---------- */
  function showModal(title, html, onClose) {
    $('mtitle').textContent = title; $('mbody').innerHTML = explainHtml(title) + html; cityNav = null;
    $('modal').hidden = false; modalOpen = true; modalOnClose = onClose || null; hideTip();
    $('mbody').scrollTop = 0; $('modal').querySelector('.sheet').scrollTop = 0;
  }
  function closeModal() {
    $('modal').hidden = true; modalOpen = false; cityNav = null; if ($('ecoPop')) $('ecoPop').hidden = true;
    var f = modalOnClose; modalOnClose = null; if (f) f();
    renderTop(); renderPanel(); dirty = miniDirty = true;
    setTimeout(runModalQueue, 50);
  }
  function runModalQueue() {
    if (!modalOpen && modalQueue.length) { modalQueue.shift()(); return; }
    if (!modalOpen && sel && E.unitById(sel.id) && started) centerOn(sel.x, sel.y);   // back to the unit awaiting orders
    if (!modalOpen && autoEndArmed) { autoEndArmed = false; maybeAutoEnd(); }
  }
  $('mclose').onclick = closeModal;
  $('modal').addEventListener('click', function (e) { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });

  /* ---------- city screen ---------- */
  function openCity(c) {
    tutFlag('cityOpened');
    var cs = E.citiesOf(me);
    var picking = !!(c.pick || c.justFounded);
    var note = c.justFounded ? 'Welcome to ' + c.name + '! ' + (c.tplStart ? 'It starts with your \u201c' + c.tplStart + '\u201d template; change it if you like.' : 'Choose what it should build first.') : c.pick ? (c.lastBuilt ? c.lastBuilt + ' is finished in ' + c.name + '. ' : '') + 'Choose what to build next.' : '';
    c.pick = 0; c.justFounded = 0; c.tplStart = null;
    function render() {
      if (!E.cityById(c.id) || c.civ !== me) { closeModal(); return; }
      E.assign(c);
      var y = E.cityYield(c), grow = E.growCost(c.size, c.civ), cost = c.build ? E.itemCost(c.build, c.civ, c) : 0, buy = E.buyCost(c);
      var foodTurns = y.surplus > 0 ? Math.ceil((grow - c.food) / y.surplus) : 0;
      var units = E.unitsAt(c.x, c.y).filter(function (u) { return u.civ === me; });
      var h = (note ? '<div class="picknote">' + esc(note) + ' <span>Pick from \u201cChange production\u201d; shift-click adds to the queue instead.</span></div>' : '') + '<canvas id="cSky" width="1792" height="400" style="width:100%;height:auto;aspect-ratio:896/200;border-radius:12px;display:block;margin:0 0 10px" title="' + esc(c.name) + ': its houses, buildings and wonders"></canvas><div class="grid2"><div><canvas id="cityview" width="896" height="560"></canvas>';
      h += '<div class="lbl">Buildings</div><div class="tags">' + (Object.keys(c.b).length ? Object.keys(c.b).map(function (k) { return k === 'palace' ? '<span class="tag w">Palace (capital)</span>' : '<span class="tag' + (B[k].wonder ? ' w' : '') + '">' + esc(B[k].name) + '</span>'; }).join('') : '<span style="color:var(--mute);font-size:14px">None yet</span>') + '</div>';
      h += '<div class="lbl">Defences</div><div style="font-size:13.5px;margin-bottom:4px">' + strikeLine(c) + '</div>';
      h += cityStatusHtml(c);
      h += '<div class="lbl">Units in the city</div><div class="tags">' + (units.length ? units.map(function (u) { return '<button class="chip" data-sel="' + u.id + '">' + esc(U[u.type].name) + (u.fort ? ' · fortified' : '') + '</button>'; }).join('') : '<span style="color:#ff8a70;font-size:14px">No defenders</span>') + '</div></div>';
      h += '<div>';
      h += '<div class="row"><span>Population</span><b class="num">' + c.size + ' <span style="color:var(--mute);font-weight:500">/ ' + E.sizeCap(c) + ' max</span></b></div>';
      h += '<div class="lbl">Food</div><div class="row"><span class="y-f">' + y.f + ' grown, ' + (c.size * 2) + ' eaten</span><b class="num ' + (y.surplus >= 0 ? 'y-f' : '') + '" style="' + (y.surplus < 0 ? 'color:#ff8a70' : '') + '">' + (y.surplus >= 0 ? '+' : '') + y.surplus + '</b></div>';
      h += '<div class="bar" style="margin:5px 0"><i style="width:' + Math.min(100, c.food / grow * 100) + '%;background:var(--food)"></i></div>';
      h += '<div style="font-size:13px;color:var(--mute)">' + (c.size >= E.sizeCap(c) ? (c.size >= 16 ? 'Needs a Sewer System to grow.' : 'Needs an Aqueduct to grow.') : y.surplus > 0 ? 'Grows in ' + foodTurns + ' turns' : y.surplus < 0 ? 'Starving' : 'Not growing') + ' · store ' + c.food + '/' + grow + '</div>';
      var hv = E.harvestOf(c);
      if (hv) {
        var hf = E.harvestFood(c), hl = hv.until - E.S.turn;
        h += '<div style="font-size:13px;margin-top:3px;color:' + (hv.k > 0 ? '#9fdc7a' : hf < 0 ? '#ff9f80' : 'var(--mute)') + '">' + (hv.k > 0 ? '\u{1F33E} A bountiful harvest: +' + hf + ' food for ' + hl + ' more turns.' :
          hf < 0 ? '\u{1F940} The harvest failed: ' + hf + ' food for ' + hl + ' more turns. <button class="btn" id="cRelief" style="min-height:28px;padding:2px 10px"' + (myCiv().gold < E.reliefCost(c) ? ' disabled' : '') + '>Famine relief: ' + E.reliefCost(c) + ' gold</button>' :
          'The harvest failed on this land, but ' + (E.hasB(c, 'granary') ? 'the Granary' : 'famine relief') + ' keeps ' + esc(c.name) + ' fed.') + '</div>';
      }
      h += '<div class="lbl">Production</div><div class="row"><span>' + esc(c.build ? E.itemName(c.build) : 'Nothing') + '</span><b class="num y-p">' + y.p + ' shields/turn</b></div>';
      if (!R.PROJECTS[c.build]) {
        h += '<div class="bar" style="margin:5px 0"><i style="width:' + Math.min(100, c.shields / cost * 100) + '%;background:var(--prod)"></i></div>';
        h += '<div class="row" style="font-size:13px;color:var(--mute)"><span>' + c.shields + '/' + cost + ' · ' + (turnsFor(c) || '') + '</span>' +
          (buy ? '<button class="btn" id="cbuy" style="min-height:34px"' + (myCiv().gold < buy || c.bought ? ' disabled' : '') + '>Buy for ' + buy + ' gold</button>' : '') + '</div>';
      } else h += '<div style="font-size:13px;color:var(--mute)">' + projectNote(c, y) + '</div>';
      h += '<div class="lbl">Trade</div><div class="row"><span class="y-t">' + y.t + ' trade</span><span class="num"><span class="y-s">' + y.sci + ' science</span> · <span class="y-t">' + y.gold + ' gold</span> · <span class="y-l">' + y.lux + ' luxury</span></span></div>';
      var hp = E.happiness(c, y);
      h += '<div class="lbl">Citizens</div><div class="faces">' + face('happy', hp.happy) + face('content', hp.content) + face('unhappy', hp.unhappy) + face('ent', hp.ent) + '</div>';
      h += '<div style="font-size:13px;color:var(--mute);margin-top:4px">' + hp.base + ' content by nature' + (hp.pen ? ' (empire size −' + hp.pen + ')' : '') +
        (hp.fromLux ? ' · luxuries cheered ' + hp.fromLux : '') + (hp.calm ? ' · buildings' + (hp.luxRes ? ' and luxury goods' : '') + ' calmed ' + hp.calm : '') + (hp.martial ? ' · troops calmed ' + hp.martial : '') + (hp.ent ? ' · ' + hp.ent + ' entertainer' + (hp.ent > 1 ? 's' : '') + ' (2 luxury each)' : '') + '</div>';
      h += '<div class="row" style="margin-top:6px;font-size:14.5px">' + (hp.disorder ? '<b style="color:#ff8a70">' + (c.riot ? 'In civil disorder: no shields, trade or growth' : 'Will riot at the end of this turn') + '</b>' : '<span style="color:var(--food)">In order</span>') +
        '<span class="num" style="display:flex;gap:6px;align-items:center">Entertainers <button class="btn" id="entDn" style="min-height:30px;padding:0 10px">−</button><b>' + hp.ent + '</b><button class="btn" id="entUp" style="min-height:30px;padding:0 10px">+</button></span></div>';
      h += '<label style="display:flex;gap:8px;align-items:center;font-size:14px;margin-top:6px;cursor:pointer"><input type="checkbox" id="autoOrd"' + (c.autoOrder ? ' checked' : '') + '> Keep order automatically (uses the fewest entertainers needed)</label>';
      if (y.upkeep) h += '<div class="row" style="font-size:13px;color:var(--mute)"><span>Building upkeep</span><span class="num">−' + y.upkeep + ' gold</span></div>';
      var pc = E.pollutionChance(c, y);
      if (pc > 0) h += '<div class="row" style="font-size:13px"><span style="color:#d9a45a">Pollution risk</span><span class="num" style="color:#d9a45a">' + pc + '% a turn</span></div>';
      c.queue = (c.queue || []).filter(function (q) { return E.canBuild(c, q) || U[q]; });
      h += '<div class="lbl">Queue</div><div class="tags">' + (c.queue.length ? c.queue.map(function (q, qi) { return '<button class="chip" draggable="true" data-unq="' + qi + '" title="Drag to reorder; click to remove">' + (qi + 1) + '. ' + esc(E.itemName(q)) + ' \u00d7</button>'; }).join('') : '<span style="color:var(--mute);font-size:13.5px">Empty. Use + on an item to queue it after the current build.</span>') + '</div>';
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;align-items:center"><select id="cTpl" style="max-width:190px"><option value="">Queue templates\u2026</option>' + tplList().map(function (t, ti) { return '<option value="' + ti + '">' + esc(t.name) + ' (' + t.items.length + ')</option>'; }).join('') + '</select>' +
        '<button class="btn" id="cTplUse" title="Add the template\u2019s items this city can build to its queue">Use</button><button class="btn" id="cTplSave" title="Save the current build and queue as a template"' + (c.queue.length || c.build ? '' : ' disabled') + '>Save queue as template</button><button class="btn" id="cTplDel" title="Delete the chosen template">Delete</button>' +
          '<select id="cTplAuto" title="Have newly founded cities start with the chosen template" style="max-width:250px"><option value="">\u2014 choose a template first \u2014</option></select></div>' +
          (tplList().some(function (t) { return t.auto; }) ? '<div style="font-size:12.5px;color:var(--mute);margin-top:3px">New cities start with: ' + tplList().filter(function (t) { return t.auto; }).map(function (t) { return '\u201c' + esc(t.name) + '\u201d (' + ({ all: 'every city', coastal: 'coastal', inland: 'inland' })[t.auto] + ')'; }).join(', ') + '</div>' : '');
      if (U[c.build]) h += '<label style="display:flex;gap:8px;align-items:center;font-size:14px;margin-top:6px;cursor:pointer"><input type="checkbox" id="cRepeat"' + (c.repeat ? ' checked' : '') + '> Repeat: keep building ' + esc(U[c.build].name) + ' (and the queue) over and over</label>';
      h += '<div class="row" style="margin-top:8px;font-size:14px"><span>Rally point: ' + (c.rally ? '<b>set</b>' : 'none') + '</span><span style="display:flex;gap:6px"><button class="btn" id="cRally" style="min-height:32px">' + (c.rally ? 'Move' : 'Set') + ' rally point</button>' + (c.rally ? '<button class="btn" id="cRallyX" style="min-height:32px">Clear</button>' : '') + '</span></div>';
      h += districtRows(c) + worksRow(c);
      var routes = (c.routes || []).map(function (id) { var o = E.cityById(id); return o ? esc(o.name) + (E.plundered(c, o) ? ' <b style="color:#ff8a70">(raided)</b>' : ' (+' + E.routeValue(c, o) + ')') + ' <small style="color:var(--mute)" title="What the route carries each way">' + esc(E.goodOf(c).name) + ' \u21c4 ' + esc(E.goodOf(o).name) + '</small>' : null; }).filter(Boolean);
      var lvC = E.cultureLevel(c), nextC = R.CULTURE.levels[lvC + 1];
      h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Culture</span><span class="num" style="color:#e0a0d8">' + R.CULTURE.names[lvC] + ' \u00b7 ' + (c.cul || 0) + (nextC ? ' / ' + nextC : '') + ' (+' + E.cultureYield(c) + ' a turn) \u00b7 border ' + E.borderR(c) + ' tiles</span></div>';
      var crel = c.rel != null ? E.S.rels[c.rel] : null, mcost = E.missionaryCost(myCiv()), fbc = E.faithBuyCost(c);
      var press = Object.keys(c.fp || {}).filter(function (k) { return (c.fp[k] || 0) >= 1; }).sort(function (a, b) { return c.fp[b] - c.fp[a]; }).map(function (k) { return esc(E.S.rels[k].name) + ' ' + Math.round(c.fp[k]); });
      h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Religion</span><span style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end"><span class="num">' + (crel ? '<b style="color:' + crel.color + '">' + esc(crel.name) + '</b>' + (E.S.rels.some(function (r) { return r.holy === c.id; }) ? ' (holy city)' : '') : '<span style="color:var(--mute)">none</span>') + (press.length ? ' <span style="color:var(--mute)" title="Religious pressure on this city">\u00b7 ' + press.join(', ') + '</span>' : '') + ' \u00b7 faith +' + E.faithYield(c) + '</span>' +
        (crel ? '<button class="btn" id="cMiss" style="min-height:32px"' + ((myCiv().faith || 0) < mcost ? ' disabled' : '') + '>Missionary (' + mcost + ' faith)</button>' : '') +
        (fbc ? '<button class="btn" id="cFbuy" style="min-height:32px"' + ((myCiv().faith || 0) < fbc ? ' disabled' : '') + '>Buy with faith (' + fbc + ')</button>' : '') + '</span></div>';
      h += loyRow(c) + govRow(c) + focusRow(c) + corpRow(c);
      h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Trade routes</span><span class="num y-t">' + (routes.length ? routes.join(', ') : '<span style="color:var(--mute)">none</span>') + '</span></div>';
      h += '<div class="lbl">Change production</div><div class="opts">';
      var opts = E.buildOptions(c);
      var blocked = [];
      for (var bu in U) {
        var ub = U[bu]; if (!ub.res || E.resFree(c.civ, ub.res) || !E.knows(myCiv(), ub.tech)) continue;
        if (ub.civ ? ub.civ !== myCiv().name : E.ownU(c.civ, bu) !== bu) continue;
        if (ub.up && E.knows(myCiv(), U[E.ownU(c.civ, ub.up)].tech) && E.resFree(c.civ, U[E.ownU(c.civ, ub.up)].res)) continue;
        if (ub.kind === 'ship' && !E.coastal(c)) continue;
        var full = E.haveRes(c.civ, ub.res);
        blocked.push(ub.name + ' (' + R.SPECIALS[ub.res].name + (full ? ': all ' + (E.stratSupply(c.civ)[ub.res] || 0) + ' in use' : '') + ')');
      }
      for (var bb in B) { var bd = B[bb]; if (bd.res && !E.haveRes(c.civ, bd.res) && E.knows(myCiv(), bd.tech) && !E.hasB(c, bb) && (!bd.space || E.S.wonders.apollo != null)) blocked.push(bd.name + ' (' + R.SPECIALS[bd.res].name + ')'); }
      var group = function (id) { return U[id] ? 0 : R.PROJECTS[id] ? 4 : B[id].space ? 3 : B[id].wonder ? 2 : 1; };
      opts.sort(function (a, b) { return group(a) - group(b); });
      opts.forEach(function (id) {
        var nm = E.itemName(id), sub, cst = E.itemCost(id, c.civ, c), turns = '';
        if (U[id]) sub = unitBlurb(id);
        else if (R.PROJECTS[id]) sub = R.PROJECTS[id].sub + ' (a city project: it never finishes)';
        else sub = (B[id].civ ? 'Unique to the ' + B[id].civ + ': ' : '') + B[id].desc + (B[id].up ? ' Upkeep ' + B[id].up + '.' : '');
        if (cst) turns = y.p > 0 ? Math.max(1, Math.ceil((cst - (c.build === id ? c.shields : Math.min(c.shields, cst))) / y.p)) + 't' : '—';
        h += '<div class="optw"><button class="opt' + (c.build === id ? ' on' : '') + (B[id] && B[id].wonder ? ' wonder' : '') + '" data-build="' + id + '"><span>' + (id.indexOf('d_') === 0 && R.DISTRICTS[id.slice(2)] ? dIconHtml(id.slice(2)) + ' ' : '') + esc(nm) + '<small>' + esc(sub) + '</small></span><span class="num">' + (cst ? cst + ' \u00b7 ' + turns : '') + '</span></button>' + (id !== 'wealth' ? '<button class="qadd" data-queue="' + id + '" title="Add to queue">+</button>' : '') + '</div>';
      });
      h += '</div>';
      if (typeof blocked !== 'undefined' && blocked.length) h += '<div style="font-size:13px;color:var(--mute);margin:-2px 0 6px">Needs resources you lack: ' + esc(blocked.join(', ')) + '. Connect them with roads or mines, or trade for them in Nations.</div>';
      h += '</div></div>';
      var i = cs.indexOf(c);
      var nks = E.nicksOf(c), mems = c.mems || [];
      var cpath = E.pathOf(c);
      $('mtitle').innerHTML = esc(c.name) + (c.b.palace ? ' ★' : '') + (cpath ? ' <span class="memo" title="' + esc(R.CITYPATH.kinds[cpath].desc) + '">' + esc(R.CITYPATH.kinds[cpath].name) + '</span>' : E.pathsOn() && c.size >= R.CITYPATH.size && c.civ === me ? ' <button class="btn" id="cPath" style="min-height:26px;padding:0 9px;font-size:13px">Choose its path\u2026</button>' : '') + (nks.length ? ' <i class="nick" title="' + esc(nks.map(function (n) { return n.name + ': ' + n.why; }).join('\n')) + '">' + esc(nks.map(function (n) { return n.name; }).join(', ')) + '</i>' : '') +
        (mems.length ? ' <span class="memo" title="' + esc('Memorials in ' + c.name + ' (+' + E.memorialCulture(c) + ' culture):\n' + mems.map(function (m) { return m.n + ', ' + E.yearOf(m.t) + (m.w ? ' (' + m.w + ')' : ''); }).join('\n')) + '">' + mems.length + ' memorial' + (mems.length > 1 ? 's' : '') + '</span>' : '') + ' <button class="btn" id="cRen" style="font:600 12.5px sans-serif;padding:2px 10px;min-height:26px;vertical-align:middle;margin-left:6px" title="Rename this city">Rename</button>';
      $('cRen').onclick = function () { renameThing('city', c, function () { openCity(c); }); };
      if ($('cPath')) $('cPath').onclick = function () { closeModal(); showPathChooser(c); };
      cityNav = cs.length > 1 ? function (d) { c = cs[(cs.indexOf(c) + d + cs.length) % cs.length]; render(); } : null;
      $('mbody').innerHTML = explainHtml('city') + (cs.length > 1 ? '<div style="display:flex;gap:6px;margin-bottom:12px"><button class="btn" id="cprev">← ' + esc(cs[(i - 1 + cs.length) % cs.length].name) + '</button><button class="btn" id="cnext">' + esc(cs[(i + 1) % cs.length].name) + ' →</button></div>' : '') + h;
      drawCityView(c);
      var sky = $('cSky'); if (sky) sky.getContext('2d').drawImage(Render.skyline(c, 448, 100), 0, 0, 1792, 400);
      bindWhatIf(c);
      $('mbody').querySelectorAll('[data-build]').forEach(function (b) { b.onclick = function (ev) { if (ev.shiftKey) { c.queue.push(b.dataset.build); } else { E.setBuild(c, b.dataset.build); if (picking) { toast(c.name + ' will build ' + E.itemName(b.dataset.build) + '.', 'good'); closeModal(); return; } } note = ''; render(); }; });
      $('mbody').querySelectorAll('[data-queue]').forEach(function (b) { b.onclick = function () { c.queue.push(b.dataset.queue); render(); }; });
      $('mbody').querySelectorAll('[data-unq]').forEach(function (b) {
        b.onclick = function () { c.queue.splice(+b.dataset.unq, 1); render(); };
        b.ondragstart = function (ev) { ev.dataTransfer.setData('text/plain', b.dataset.unq); ev.dataTransfer.effectAllowed = 'move'; b.style.opacity = '.4'; };
        b.ondragend = function () { b.style.opacity = ''; };
        b.ondragover = function (ev) { ev.preventDefault(); b.style.outline = '2px solid var(--gold)'; };
        b.ondragleave = function () { b.style.outline = ''; };
        b.ondrop = function (ev) { ev.preventDefault(); var from = +ev.dataTransfer.getData('text/plain'), to = +b.dataset.unq; if (isNaN(from) || from === to) return; var it = c.queue.splice(from, 1)[0]; c.queue.splice(to, 0, it); render(); };
      });
      if ($('cTplSave')) $('cTplSave').onclick = function () {
        var items = (c.build && !R.PROJECTS[c.build] ? [c.build] : []).concat(c.queue);
        showModal('Save queue template', '<p>Name this list of ' + items.length + ' items (' + esc(items.map(E.itemName).join(', ')) + '):</p><input id="tplName" style="width:100%" maxlength="30" value="Template ' + (tplList().length + 1) + '"><div class="go"><button class="btn" id="tplBack">Back</button><button class="btn primary" id="tplOk">Save</button></div>');
        $('tplName').focus(); $('tplName').select();
        $('tplBack').onclick = function () { openCity(c); };
        $('tplOk').onclick = function () { var l = tplList(); l.push({ name: $('tplName').value.trim() || 'Template', items: items }); tplSave(l); toast('Template saved. Use it from any city\u2019s screen, or set it for several cities at once in the Cities list.', 'good'); openCity(c); };
      };
      if ($('cTplUse')) $('cTplUse').onclick = function () { var t = tplList()[+$('cTpl').value]; if (!t) return; var n = applyTpl(c, t); note = n ? n + ' item' + (n === 1 ? '' : 's') + ' added from \u201c' + t.name + '\u201d.' : 'Nothing in that template can be built here now.'; render(); };
      if ($('cTpl')) {
        var fillAuto = function () {
          var t = tplList()[+$('cTpl').value], s0 = $('cTplAuto');
          s0.innerHTML = t ? Object.keys(TPL_AUTO).map(function (k) { return '<option value="' + k + '"' + ((t.auto || '') === k ? ' selected' : '') + '>' + TPL_AUTO[k] + '</option>'; }).join('') : '<option value="">\u2014 choose a template first \u2014</option>';
          s0.disabled = !t;
        };
        $('cTpl').addEventListener('change', fillAuto); fillAuto();
        $('cTplAuto').onchange = function () {
          var v = $('cTpl').value; if (v === '') return; var l = tplList(), k = this.value;
          l.forEach(function (t, i) { if (i === +v) t.auto = k || undefined; else if (k && (t.auto === k)) t.auto = undefined; });     // one template per kind of city
          tplSave(l); note = k ? 'New ' + (k === 'all' ? '' : k + ' ') + 'cities will start with \u201c' + l[+v].name + '\u201d.' : '\u201c' + l[+v].name + '\u201d is no longer used for new cities.'; render();
        };
      }
      if ($('cTplDel')) $('cTplDel').onclick = function () { var v = $('cTpl').value; if (v === '') return; var l = tplList(); l.splice(+v, 1); tplSave(l); render(); };
      $('cRally').onclick = function () { rallyFor = c.id; closeModal(); toast('Click a land tile to set the rally point for ' + c.name + '.'); };
      if ($('cRallyX')) $('cRallyX').onclick = function () { c.rally = null; render(); };
      if ($('cRepeat')) $('cRepeat').onchange = function () { c.repeat = this.checked ? 1 : 0; };
      $('mbody').querySelectorAll('[data-sel]').forEach(function (b) { b.onclick = function () { closeModal(); select(E.unitById(+b.dataset.sel)); }; });
      $('entUp').onclick = function () { c.autoOrder = 0; c.ent = Math.min(c.size, (c.ent || 0) + 1); E.assign(c); render(); };
      $('entDn').onclick = function () { c.autoOrder = 0; c.ent = Math.max(0, (c.ent || 0) - 1); E.assign(c); render(); };
      $('autoOrd').onchange = function () { c.autoOrder = this.checked ? 1 : 0; if (c.autoOrder) E.fixOrder(c); render(); };
      $('mbody').querySelectorAll('[data-focus]').forEach(function (b) { b.onclick = function () { var r = E.setFocus(c, b.dataset.focus); if (r.err) toast(r.err, 'alert'); render(); }; });
      if ($('cCorp')) $('cCorp').onclick = function () { var r = E.foundCorp(c, $('cCorpR').value); if (r.err) toast(r.err, 'alert'); else { toast('The ' + r.corp.name + ' is founded. It will open branches in nearby cities.', 'good'); flushEvents(); } renderTop(); render(); };
      if ($('cRelief')) $('cRelief').onclick = function () { var r = E.famineRelief(c); if (r.err) toast(r.err, 'alert'); else { if (window.Sound) Sound.play('coin'); toast('Grain is on its way to ' + c.name + '.', 'good'); renderTop(); } render(); };
      $('mbody').querySelectorAll('[data-twin]').forEach(function (b) { b.onclick = function () {
        var oc = E.cityById(+b.dataset.twin), oo = oc && E.civ(oc.civ);
        if (!oo.human && E.att(oo.id, me) < 0) { toast('The ' + oo.name + ' are not friendly enough to twin their cities with yours.', 'alert'); return; }
        var r = E.twinCities(c.id, oc.id); flushEvents(); if (r && r.err) toast(r.err, 'alert'); render();
      }; });
      if ($('cTwinPick')) $('cTwinPick').onclick = function () { $('cTwinList').hidden = !$('cTwinList').hidden; };
      if ($('cAnnex')) $('cAnnex').onclick = function () { E.annex(me, c.id); flushEvents(); renderTop(); render(); };
      if ($('cFair')) $('cFair').onclick = function () { var r = E.holdFair(me, c.id); flushEvents(); if (r.err) toast(r.err, 'alert'); renderTop(); render(); };
      if ($('cbuy')) $('cbuy').onclick = function () { if (E.buy(c)) { if (window.Sound) Sound.play('coin'); renderTop(); render(); } };
      if ($('cMiss')) $('cMiss').onclick = function () { var mr = E.buyMissionary(c); if (mr.err) toast(mr.err, 'alert'); else toast('A missionary sets out from ' + c.name + '.', 'good'); renderTop(); render(); dirty = true; };
      if ($('cGov')) $('cGov').onclick = function () { closeModal(); openGovernors(c); };
      if ($('cSite')) $('cSite').onclick = function () { startDistrictPick(c, B[c.build].district); };
      if ($('cFbuy')) $('cFbuy').onclick = function () { var fr = E.buyWithFaith(c); if (fr.err) toast(fr.err, 'alert'); renderTop(); render(); };
      if ($('cprev')) { $('cprev').onclick = function () { c = cs[(i - 1 + cs.length) % cs.length]; render(); }; $('cnext').onclick = function () { c = cs[(i + 1) % cs.length]; render(); }; }
    }
    showModal(c.name, '');
    render();
  }
  function drawCityView(c) {
    var cvs = $('cityview'); if (!cvs) return;
    var x = cvs.getContext('2d'), w = Render.worldOf(c.x, c.y);
    var v = { cx: w[0], cy: w[1] - 6, z: 1.45, W: 448, H: 280, dpr: 2 };
    Render.draw(x, v, { me: me, explored: myCiv().explored, vis: vis, sel: null, hover: null, path: null, showBuild: false });
    x.setTransform(v.dpr * v.z, 0, 0, v.dpr * v.z, v.dpr * (v.W / 2 - v.cx * v.z), v.dpr * (v.H / 2 - v.cy * v.z));
    E.RAD.forEach(function (d) {
      var X = c.x + d[0], Y = c.y + d[1]; if (!E.inb(X, Y)) return;
      var p = Render.worldOf(X, Y);
      x.strokeStyle = 'rgba(255,243,196,.28)'; x.lineWidth = 0.7; x.setLineDash([2, 2]);
      x.beginPath(); x.moveTo(p[0], p[1] - 16); x.lineTo(p[0] + 32, p[1]); x.lineTo(p[0], p[1] + 16); x.lineTo(p[0] - 32, p[1]); x.closePath(); x.stroke(); x.setLineDash([]);
    });
    [[c.x, c.y]].concat(c.worked.map(function (i) { return [E.xOf(i), E.yOf(i)]; })).forEach(function (t, n) {
      var yy = E.tileYield(t[0], t[1], c), p = Render.worldOf(t[0], t[1]);
      var parts = [[yy.f, '#9fd468'], [yy.p, '#e0a35a'], [yy.t, '#e6c35c']].filter(function (q) { return q[0] > 0; });
      var wdt = parts.length * 9 + 4, X0 = p[0] - wdt / 2, Y0 = n === 0 ? p[1] - 30 : p[1] - 6;
      x.fillStyle = 'rgba(12,16,20,.82)'; x.beginPath(); x.roundRect ? x.roundRect(X0, Y0, wdt, 11, 5) : x.rect(X0, Y0, wdt, 11); x.fill();
      x.font = '800 8.5px "Alegreya Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      parts.forEach(function (q, k) { x.fillStyle = q[1]; x.fillText(q[0], X0 + 6.5 + k * 9, Y0 + 6); });
    });
  }


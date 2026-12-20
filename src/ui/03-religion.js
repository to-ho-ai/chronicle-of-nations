  /* ---------- religion ---------- */
  function relBadge(r, px) { return '<canvas class="relg" data-rg="' + r.id + '" width="' + px * 2 + '" height="' + px * 2 + '" style="width:' + px + 'px;height:' + px + 'px;vertical-align:middle;margin-right:6px"></canvas>'; }
  function paintBadges() { document.querySelectorAll('canvas.relg').forEach(function (cv0) { var r = E.S.rels[+cv0.dataset.rg]; if (r) cv0.getContext('2d').drawImage(Render.relGlyph(r.glyph, r.color, 64), 0, 0, cv0.width, cv0.height); }); }
  function beliefLine(r) {
    var RL = R.RELIGION;
    return '<b>' + esc(RL.FOUNDER[r.fb].name) + '</b> <span style="color:var(--mute)">(founder: ' + esc(RL.FOUNDER[r.fb].desc) + ')</span>' +
      r.fl.map(function (b) { return '<br><b>' + esc(RL.FOLLOWER[b].name) + '</b> <span style="color:var(--mute)">(' + esc(RL.FOLLOWER[b].desc) + ')</span>'; }).join('');
  }
  function openReligion(msg) {
    var c = myCiv(), RL = R.RELIGION, S = E.S, fy = 0; E.citiesOf(me).forEach(function (k) { fy += E.faithYield(k); });
    var h = '<div class="row" style="font-size:16px"><span>Faith <b style="color:#f0d68a">' + Math.floor(c.faith || 0) + '</b> <span style="color:var(--mute)">(+' + fy + ' a turn from temples, cathedrals, religious wonders, holy cities and natural wonders in your borders)</span></span></div>';
    if (msg) h += '<p style="font-size:15px;margin:8px 0 0;padding:6px 10px;border-radius:9px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>';
    // pantheon
    h += '<div class="lbl">Pantheon</div>';
    if (c.pantheon) h += '<p style="margin:0;font-size:15px"><b>' + esc(RL.PANTHEONS[c.pantheon].name) + '</b>: ' + esc(RL.PANTHEONS[c.pantheon].desc) + '</p>';
    else {
      var can = (c.faith || 0) >= RL.pantheon;
      h += '<p style="margin:0 0 6px;font-size:14.5px">' + (can ? 'Choose the gods your people worship (' + RL.pantheon + ' faith). Each belongs to one nation only.' : 'At ' + RL.pantheon + ' faith your people can adopt one of these. Each belongs to one nation only.') + '</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">';
      Object.keys(RL.PANTHEONS).forEach(function (k) {
        var P = RL.PANTHEONS[k], own = S.panTaken[k], ok = can && own == null;
        h += '<div class="opt"' + (ok ? ' data-pan="' + k + '" style="cursor:pointer"' : ' style="opacity:.5"') + '><span><b>' + esc(P.name) + '</b><small>' + esc(P.desc) + '</small>' + (own != null ? '<small>Taken by ' + (c.met[own] ? 'the ' + esc(E.civ(own).name) : 'another nation') + '</small>' : '') + '</span></div>';
      });
      h += '</div>';
    }
    // religions
    var max = E.relMax(), mine = c.rel != null ? S.rels[c.rel] : null;
    h += '<div class="lbl">Religions \u00b7 ' + S.rels.length + ' of ' + max + ' founded</div>';
    if (mine && mine.founder === me) h += '<p style="margin:0 0 8px;font-size:15px">' + relBadge(mine, 26) + 'You founded <b>' + esc(mine.name) + '</b>, followed by ' + mine.n + ' cit' + (mine.n === 1 ? 'y' : 'ies') + ' (' + mine.nf + ' abroad).<br>' + beliefLine(mine) + '</p><p style="margin:0 0 8px;font-size:14px;color:var(--mute)">Next Great Prophet at ' + E.prophetCost(c) + ' faith' + (mine.fl.length < 2 ? ': it can enhance ' + esc(mine.name) + ' with a second follower belief.' : ': it can preach powerfully or start a celebration.') + '</p>';
    else if (S.rels.length < max) h += '<p style="margin:0 0 8px;font-size:15px">A Great Prophet will appear when you reach <b>' + E.prophetCost(c) + ' faith</b>. Bring them into one of your cities to found a religion. Only ' + max + ' religions can be founded in this world.</p>';
    else h += '<p style="margin:0 0 8px;font-size:15px">Every religion this world will have has been founded. Your faith can still buy missionaries for whatever religion your cities follow, temples and cathedrals, and festivals.</p>';
    if (S.rels.length) {
      h += '<table><thead><tr><th>Religion</th><th>Founder</th><th>Holy city</th><th>Cities</th><th>Beliefs</th></tr></thead><tbody>';
      S.rels.forEach(function (r) {
        var holy = E.cityById(r.holy);
        h += '<tr><td style="white-space:nowrap">' + relBadge(r, 22) + '<b>' + esc(r.name) + '</b></td><td>' + (r.founder === me ? 'You' : c.met[r.founder] ? esc(E.civ(r.founder).name) : 'Unknown') + '</td><td>' + (holy ? esc(holy.name) : '<span style="color:var(--mute)">lost</span>') + '</td><td class="num">' + r.n + '</td><td style="font-size:13px">' + esc(RL.FOUNDER[r.fb].name) + ', ' + r.fl.map(function (b) { return esc(RL.FOLLOWER[b].name); }).join(', ') + '</td></tr>';
      });
      h += '</tbody></table>';
    }
    // your cities
    var cs = E.citiesOf(me), counts = {};
    cs.forEach(function (k) { var key = k.rel == null ? 'none' : k.rel; counts[key] = (counts[key] || 0) + 1; });
    h += '<div class="lbl">Your cities</div><p style="margin:0;font-size:14.5px">' + Object.keys(counts).map(function (k) { return (k === 'none' ? 'no religion' : esc(S.rels[k].name)) + ': ' + counts[k]; }).join(' \u00b7 ') + '. Follower beliefs help every city that follows a religion, whoever founded it.</p>';
    var sources = cs.filter(function (k) { return k.rel != null; }).sort(function (a, b) { return b.size - a.size; }).slice(0, 6), mc = E.missionaryCost(c);
    if (sources.length) h += '<div class="go" style="margin-top:6px">' + sources.map(function (k) { return '<button class="btn" data-miss="' + k.id + '"' + ((c.faith || 0) < mc ? ' disabled' : '') + '>Missionary from ' + esc(k.name) + ' <small style="color:var(--mute)">' + esc(S.rels[k.rel].name) + ', ' + mc + '</small></button>'; }).join('') + '</div>';
    var fw = E.canFestival(me);
    h += '<div class="lbl">Religious festival</div><p style="margin:0;font-size:14.5px">Spend ' + E.festivalCost(c) + ' faith on a great festival: a ' + RL.festivalTurns + '-turn celebration (+1 shield and +1 trade on productive tiles, +50% culture), once every ' + RL.festivalEvery + ' turns.</p><div class="go" style="margin-top:6px"><button class="btn" id="relFest"' + (fw ? ' disabled title="' + esc(fw) + '"' : '') + '>Hold a festival</button>' + (fw ? '<span style="color:var(--mute);font-size:13.5px;align-self:center">' + esc(fw) + '</span>' : '') + '</div>';
    showModal('Religion', h); paintBadges();
    $('mbody').querySelectorAll('[data-pan]').forEach(function (b) { b.onclick = function () { var r = E.choosePantheon(me, b.dataset.pan); flushEvents(); renderTop(); openReligion(r.err ? esc(r.err) : null); }; });
    $('mbody').querySelectorAll('[data-miss]').forEach(function (b) { b.onclick = function () { var r = E.buyMissionary(E.cityById(+b.dataset.miss)); renderTop(); dirty = true; openReligion(r.err ? esc(r.err) : 'A missionary sets out from ' + esc(E.cityById(+b.dataset.miss).name) + '.'); }; });
    $('relFest').onclick = function () { var r = E.holyFestival(me); flushEvents(); renderTop(); openReligion(r.err ? esc(r.err) : 'The festival begins: a celebration!'); };
  }
  function foundModal(u) {
    var RL = R.RELIGION, names = E.freeNames(), pick = { name: names[0] ? names[0].name : '', fb: null, fl: null, custom: '' };
    function render(msg) {
      var h = '<p style="font-size:16px;margin-top:0">Your Great Prophet will found a religion in <b>' + esc(E.cityAt(u.x, u.y).name) + '</b>, which becomes its holy city.</p>';
      if (msg) h += '<p style="color:#ff8a70">' + esc(msg) + '</p>';
      h += '<div class="lbl">Name</div><div class="go" style="margin-top:0">' + names.map(function (n) { return '<button class="btn' + (pick.name === n.name && !pick.custom ? ' primary' : '') + '" data-rn="' + esc(n.name) + '">' + esc(n.name) + '</button>'; }).join('') + '</div>' +
        '<div style="margin-top:6px;font-size:14px">or your own name: <input id="relCustom" maxlength="28" value="' + esc(pick.custom) + '" style="background:#171c1a;border:1px solid var(--line);color:inherit;border-radius:8px;padding:6px 8px;font:inherit"></div>';
      ['fb', 'fl'].forEach(function (kind) {
        var all = RL[kind === 'fb' ? 'FOUNDER' : 'FOLLOWER'], free = E.freeBeliefs(kind);
        h += '<div class="lbl">' + (kind === 'fb' ? 'Founder belief (helps you, by how far it spreads)' : 'Follower belief (helps every city that follows it)') + '</div><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">';
        Object.keys(all).forEach(function (k) { var ok = free.indexOf(k) >= 0; h += '<div class="opt' + (pick[kind] === k ? ' on' : '') + '"' + (ok ? ' data-' + kind + '="' + k + '" style="cursor:pointer"' : ' style="opacity:.45"') + '><span><b>' + esc(all[k].name) + '</b><small>' + esc(all[k].desc) + (ok ? '' : ' (taken)') + '</small></span></div>'; });
        h += '</div>';
      });
      h += '<div class="go"><button class="btn primary" id="relFound"' + (pick.fb && pick.fl ? '' : ' disabled') + '>Found the religion</button><button class="btn" data-close>Not yet</button></div>';
      $('mbody').innerHTML = h;
      $('mbody').querySelectorAll('[data-rn]').forEach(function (b) { b.onclick = function () { pick.name = b.dataset.rn; pick.custom = ''; render(); }; });
      $('relCustom').oninput = function () { pick.custom = this.value; };
      $('relCustom').onchange = function () { render(); };
      ['fb', 'fl'].forEach(function (kind) { $('mbody').querySelectorAll('[data-' + kind + ']').forEach(function (b) { b.onclick = function () { pick[kind] = b.dataset[kind]; render(); }; }); });
      $('relFound').onclick = function () {
        var r = E.foundReligion(u, { name: pick.name, custom: pick.custom, look: names.length ? RL.NAMES.indexOf(names[0]) : 0, fb: pick.fb, fl: pick.fl });
        if (r.err) { render(r.err); return; }
        closeModal(); sel = null; flushEvents(); renderTop(); afterAction();
      };
    }
    showModal('Found a religion', ''); render();
  }
  function enhanceModal(u) {
    var RL = R.RELIGION, free = E.freeBeliefs('fl'), r = E.S.rels[myCiv().rel];
    showModal('Enhance ' + r.name, '<p style="font-size:16px;margin-top:0">Choose a second follower belief for ' + esc(r.name) + '.</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">' +
      free.map(function (k) { return '<div class="opt" data-enh="' + k + '" style="cursor:pointer"><span><b>' + esc(RL.FOLLOWER[k].name) + '</b><small>' + esc(RL.FOLLOWER[k].desc) + '</small></span></div>'; }).join('') + '</div>');
    $('mbody').querySelectorAll('[data-enh]').forEach(function (b) { b.onclick = function () { var er = E.enhanceReligion(u, b.dataset.enh); closeModal(); if (er.err) toast(er.err, 'alert'); else toast(r.name + ' now teaches ' + RL.FOLLOWER[b.dataset.enh].name + '.', 'good'); sel = null; afterAction(); }; });
  }
  /* a random event that needs the player's decision */
  function eventModal() {
    var pe = myCiv().pendingEv; if (!pe) return runModalQueue();
    var c = E.cityById(pe.city);
    showModal('News from ' + (c ? c.name : 'your lands'), '<p style="font-size:17px">' + esc(pe.text) + '</p><div class="go">' +
      pe.opts.map(function (o, i) { return '<button class="btn' + (i ? '' : ' primary') + '" data-evo="' + i + '">' + esc(o) + '</button>'; }).join('') + (c ? '<button class="btn" id="evShow">Show ' + esc(c.name) + '</button>' : '') + '</div>');
    $('mbody').querySelectorAll('[data-evo]').forEach(function (b) { b.onclick = function () { E.resolveEvent(me, +b.dataset.evo); closeModal(); afterAction(); }; });
    if ($('evShow')) $('evShow').onclick = function () { centerOn(c.x, c.y); };
  }
  function nwModal(k, text, at) {
    var N = R.NATURAL[k];
    showModal(N.name, '<div class="talkhead"><canvas id="nwPic" width="128" height="112" style="width:128px;height:112px;box-shadow:none"></canvas><div><p style="font-size:17px;margin:0">' + esc(text) + '</p>' +
      '<p style="font-size:15px;color:var(--mute);margin:8px 0 0">' + esc(N.desc) + '</p>' +
      '<p style="font-size:14.5px;margin:8px 0 0">' + nwYieldText(N) + '</p></div></div>' +
      '<div class="go"><button class="btn primary" id="nwGo">Show me</button><button class="btn" data-close>Close</button></div>');
    $('nwPic').getContext('2d').drawImage(Render.nwSprite(k), 0, 0, 128, 112);
    $('nwGo').onclick = function () { closeModal(); centerOn(at.x, at.y); };
  }
  function nwYieldText(N) {
    var y = []; if (N.f) y.push('+' + N.f + ' food'); if (N.p) y.push('+' + N.p + ' shields'); if (N.t) y.push('+' + N.t + ' trade');
    return 'Worked by a city: ' + y.join(', ') + '. Inside your borders: +' + N.cult + ' culture a turn' + (N.power ? '. ' + N.power : '.') + ' Nothing can be built on it.';
  }
  function csEvent(e) {
    var met = myCiv().met, t = e.type;
    if (t === 'war' && e.join != null) {       // a city-state joined its ally's war
      if (e.join === me) { toast(e.civ != null ? E.civ(e.civ).name + ' joins your war against the ' + E.civ(e.other).name + '.' : e.text, 'good', e); turnNews.push(esc(e.text)); }
      else if (e.other === me) { toast(e.text.replace('against the ' + E.civ(me).name, 'against you'), 'alert', e); turnNews.push('<b style="color:#ff8a70">' + esc(e.text) + '</b>'); }
      else if (met[e.civ] && met[e.join]) turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'religion') {
      if (e.civ === me) { toast(e.you, 'good', e); turnNews.push(esc(e.you)); }
      else if (met[e.civ]) { toast(e.text, '', e); turnNews.push(esc(e.text)); }
      return true;
    }
    if (t === 'pantheon') { if (e.civ === me) modalQueue.push(function () { showModal('A pantheon', '<p style="font-size:17px">Your people have gathered ' + R.RELIGION.pantheon + ' faith and are ready to worship gods of their own. Each pantheon can belong to only one nation, so choose before your rivals do.</p><div class="go"><button class="btn primary" id="panGo">Choose a pantheon</button><button class="btn" data-close>Later</button></div>'); $('panGo').onclick = function () { closeModal(); openReligion(); }; }); return true; }
    if (t === 'pantheonfound') { if (e.civ === me) toast(e.you, 'good', e); else if (met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (t === 'convert') {
      if (e.civ === me) { turnNews.push(esc(e.text)); if (E.S.rels[e.rel].founder !== me || myCiv().rel == null) toast(e.text, '', e); }
      else if (e.other === me) turnNews.push('Your faith, ' + esc(E.S.rels[e.rel].name) + ', has spread to ' + esc((E.cityById(e.city) || {}).name || 'a foreign city') + '.');
      return true;
    }
    if (t === 'eventchoice') { if (e.civ === me) modalQueue.push(eventModal); return true; }
    if (t === 'age') {
      if (e.civ === me) { turnNews.push('<b>' + esc(e.you) + '</b>'); modalQueue.push(function () { openAges(esc(e.you) + ' Choose your dedication' + (E.dedSlots(myCiv()) > 1 ? 's' : '') + (e.kind === 'dark' ? ' and a Dark Age policy' : '') + ' below.'); }); }
      else if (met[e.civ] && e.kind !== 'normal') turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'agestart') { turnNews.push(esc(e.text)); return true; }
    if (t === 'emergency') { if (e.civ === me || met[e.civ] || e.other === me) { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, e.civ === me ? 'alert' : '', e); } return true; }
    if (t === 'competition') { turnNews.push(esc(e.text)); if (!e.done || e.civ === me) toast(e.text, e.civ === me ? 'good' : ''); return true; }
    if (t === 'plunder') { if (e.civ === me) { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, 'alert', e); } return true; }
    if (t === 'climate') { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, 'alert'); return true; }
    if (t === 'flood') { if (e.civ === me) { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, 'alert'); } return true; }
    if (t === 'dominance') { if (e.civ === me) { turnNews.push('<b>' + esc(e.text) + '</b>'); toast(e.text, 'good'); } else if (e.other === me) { turnNews.push('<b>' + esc(e.text) + '</b> Your people are drawn to foreign culture.'); toast(e.text, 'alert'); } return true; }
    if (t === 'govtitle') { if (e.civ === me) { turnNews.push('<b>You can appoint or promote a governor.</b> Open Cities \u2192 Governors.'); toast('A governor title is ready: open Cities \u2192 Governors.', 'good'); } return true; }
    if (t === 'loyalty') { if (e.civ === me) { turnNews.push('<b>' + esc(e.text) + '</b> Garrison it, appoint a governor or keep its people happy.'); toast(e.text, 'alert', e); } return true; }
    if (t === 'revolt') { if (e.civ === me || met[e.civ]) turnNews.push(esc(e.text)); if (e.civ === me) toast(e.text, 'alert', e); return true; }
    if (t === 'congress') { if (!e.quiet) { turnNews.push(esc(e.text)); if (!e.res) toast(e.text, '', e); } return true; }
    if (t === 'event' || t === 'disaster') {
      if (e.civ === me || (e.kind === 'comet' && e.you)) { toast(e.you, e.good ? 'good' : 'alert', e); turnNews.push((e.good ? '' : '<b style="color:#f0b050">') + esc(e.you) + (e.good ? '' : '</b>')); }
      else if (t === 'disaster' && myCiv().met[e.civ]) turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'nwfound' || t === 'nwseen') {
      if (e.civ === me) {
        if (e.first) modalQueue.push(function () { nwModal(e.nw, e.you, { x: e.x, y: e.y }); });
        else toast(e.you, 'good', e);
        turnNews.push(esc(e.you));
      } else if (e.first && myCiv().nwSeen && myCiv().nwSeen[e.nw]) turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'csbully') { if (e.civ === me) toast(e.you, '', e); else if (met[e.other] && met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (t === 'csally') {
      if (e.civ === me) { toast(e.you, 'good', e); turnNews.push(esc(e.you)); }
      else if (e.prev === me && e.lost) { toast(e.lost, 'alert', e); turnNews.push('<b style="color:#f0b050">' + esc(e.lost) + '</b>'); }
      else if (met[e.other] && e.civ >= 0 && met[e.civ]) turnNews.push(esc(e.text));
      return true;
    }
    if (t === 'csfriend') { if (e.civ === me) { toast(e.you, e.up ? 'good' : 'alert', e); turnNews.push(esc(e.you)); } return true; }
    if (t === 'csquest') { if (met[e.civ]) { toast(e.text, '', e); turnNews.push(esc(e.text)); } return true; }
    if (t === 'csdone') { if (e.civ === me) toast(e.you, 'good', e); else if (met[e.other] && met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (t === 'cshelp') { if (met[e.civ] && e.other !== me) { toast(e.text, 'alert', e); turnNews.push(esc(e.text)); } return true; }
    if (t === 'csgift' || t === 'csinf' || t === 'camp') { if (e.civ === me && e.you) toast(e.you, 'good', e); return true; }
    if (t === 'csangry') { if (e.civ === me) toast(e.you, 'alert', e); else if (met[e.other] || met[e.civ]) turnNews.push(esc(e.text)); return true; }
    if (t === 'liberated') { if (e.civ === me) toast(e.you, 'good', e); else if (met[e.other] || met[e.civ]) toast(e.text, '', e); return true; }
    return false;
  }
  /* ---------- notifications ----------
     Each message from the world belongs to a kind (war, cities, science...). For each kind the player chooses:
     pop up (default), keep until clicked, or log only (counted on the Log button). Messages from the interface
     itself (no event) always pop up. */
  var NOTE_KINDS = {
    war: ['War and battles', '\u2694', /^(war|peace|captured|razed|combat|landing|fleet|barbs|sacked|nuke|battle|coalition|dmzbroken|civilwar|retire|corps)$/],
    cities: ['Your cities', '\u2302', /^(city|growth|famine|unrest|order|built|starve|pollution|flood|depleted|plague|refugees|disorder|harvest|focus|district|governor|route|hut|loyalty|free)$/],
    science: ['Science and eras', '\u2697', /^(tech|era|age|agestart|research)$/],
    wonders: ['Wonders', '\u2605', /^(wonder|wonderrace|nwfound|artifact)$/],
    diplomacy: ['Diplomacy and the Congress', '\u2696', /^(alliance|pact|deal|congress|vassal|independence|cs|liberated|elim|contact|monopoly|corp|unvote|emergency)$/],
    religion: ['Religion', '\u271a', /^(religion|pantheon|convert|prophet|belief)$/],
    great: ['Great people and golden ages', '\u2726', /^(great|golden|historic|gw)$/],
    other: ['Everything else', '\u2022', null]
  };
  var NOTE_MODES = { show: 'Pop up', pin: 'Keep until clicked', log: 'Log only' };
  function notePrefs() { try { return JSON.parse(localStorage.getItem('con.notify') || '{}') || {}; } catch (x) { return {}; } }
  function noteKind(e) {
    if (!e || !e.type) return null;
    for (var k in NOTE_KINDS) if (NOTE_KINDS[k][2] && NOTE_KINDS[k][2].test(e.type)) return k;
    return 'other';
  }
  var unreadNotes = 0;
  function markUnread(n) {
    unreadNotes = n == null ? unreadNotes + 1 : n;
    var b = $('bLog'); if (!b) return;
    var bd = b.querySelector('.nbadge');
    if (!unreadNotes) { if (bd) bd.remove(); return; }
    if (!bd) { bd = document.createElement('span'); bd.className = 'nbadge'; b.appendChild(bd); }
    bd.textContent = unreadNotes > 99 ? '99+' : unreadNotes;
  }
  function toast(text, kind, e) {
    var nk = noteKind(e), mode = nk ? (notePrefs()[nk] || 'show') : 'show';
    if (mode === 'log') { markUnread(); return; }
    var box = $('toasts'), d = document.createElement('div');
    d.className = 'toast ' + (kind || '') + (mode === 'pin' ? ' pin' : '');
    var ic = document.createElement('b'); ic.className = 'tic'; ic.textContent = nk ? NOTE_KINDS[nk][1] : kind === 'alert' ? '!' : kind === 'good' ? '\u2713' : 'i';
    var tx = document.createElement('span'); tx.className = 'ttx'; tx.textContent = text;
    var x0 = document.createElement('i'); x0.className = 'tx'; x0.textContent = '\u00d7'; x0.title = 'Dismiss';
    d.appendChild(ic); d.appendChild(tx); d.appendChild(x0);
    var life = mode === 'pin' ? 0 : kind === 'alert' ? 12000 : 8000;
    if (life) { var bar = document.createElement('u'); bar.className = 'tbar'; bar.style.animationDuration = life + 'ms'; d.appendChild(bar); }
    x0.onclick = function (ev) { ev.stopPropagation(); gone(); };
    d.onclick = function () {
      if (e && e.city && E.cityById(e.city) && E.cityById(e.city).civ === me) openCity(E.cityById(e.city));
      else if (e && e.x != null) centerOn(e.x, e.y);
      gone();
    };
    var left = life, t0 = performance.now(), timer = null;
    function gone() { clearTimeout(timer); d.style.opacity = '0'; d.style.transform = 'translateX(-14px)'; setTimeout(function () { d.remove(); }, 400); }
    function arm() { if (!life) return; t0 = performance.now(); timer = setTimeout(gone, left); }
    d.onmouseenter = function () { if (!life) return; clearTimeout(timer); left -= performance.now() - t0; d.classList.add('held'); };
    d.onmouseleave = function () { if (!life) return; d.classList.remove('held'); arm(); };
    box.prepend(d);
    var pinned = box.querySelectorAll('.toast.pin').length;
    while (box.children.length > 6 + Math.min(4, pinned)) box.lastChild.remove();
    arm();
  }
  function openNotifySettings() {
    var p = notePrefs();
    var h = '<p style="margin-top:0;font-size:15px">Choose how each kind of message reaches you. \u201cLog only\u201d messages are counted on the Log button.</p><table><thead><tr><th>Kind</th>' + Object.keys(NOTE_MODES).map(function (m) { return '<th style="text-align:center">' + NOTE_MODES[m] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      Object.keys(NOTE_KINDS).map(function (k) {
        return '<tr><td><b style="display:inline-block;width:22px;text-align:center">' + NOTE_KINDS[k][1] + '</b>' + NOTE_KINDS[k][0] + '</td>' + Object.keys(NOTE_MODES).map(function (m) {
          return '<td style="text-align:center"><input type="radio" name="nk_' + k + '" value="' + m + '"' + ((p[k] || 'show') === m ? ' checked' : '') + '></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table><div class="go"><button class="btn" id="ntTest">Show an example</button><button class="btn primary" data-close>Done</button></div>';
    showModal('Notifications', h);
    $('mbody').querySelectorAll('input[type=radio]').forEach(function (r) { r.onchange = function () { var q = notePrefs(); q[r.name.slice(3)] = r.value; try { localStorage.setItem('con.notify', JSON.stringify(q)); } catch (x) { } }; });
    $('ntTest').onclick = function () { toast('The Greeks declared war on the Persians!', 'alert', { type: 'war' }); toast('Your scholars discovered Writing.', 'good', { type: 'tech' }); };
  }


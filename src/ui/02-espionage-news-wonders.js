  /* ---------- espionage ---------- */
  function openEspionage() {
    function render() {
      var ag = E.agentsOf(me), M = R.SPY.MISSIONS, RANK = ['Recruit', 'Agent', 'Special Agent', 'Master Spy'];
      var h = '<p style="margin:0 0 8px;color:var(--mute);font-size:14px">Agents are Diplomats or Spies stationed in a city: move one next to a foreign city and choose <b>Station as an agent</b>, or station one in your own city as a counter-agent to catch enemy spies within ' + R.SPY.counterRange + ' tiles. Missions in a nation at peace with you risk a diplomatic incident if the agent is caught.</p>';
      if (!ag.length) h += '<p>You have no agents yet.</p>';
      ag.forEach(function (a) {
        var c = E.cityById(a.city); if (!c) return;
        var mine = c.civ === me, rep = E.agentReport(me, a), cur = M[a.m];
        h += '<div class="agent"><div class="row"><b>' + esc(a.name) + '</b> <span style="color:var(--mute)">' + RANK[a.rank] + '</span><span>' + (mine ? 'Counter-agent in ' + esc(c.name) : 'In ' + esc(c.name) + ' (' + esc(E.civ(c.civ).name) + ')') + '</span><button class="btn" data-recall="' + a.id + '" style="min-height:30px">Recall</button></div>';
        if (!mine) {
          h += '<div style="font-size:13px;color:var(--mute);margin:2px 0 6px">Size ' + rep.size + ' · building ' + esc(rep.build) + ' (' + rep.shields + ' shields, +' + rep.prod + '/turn) · ' + rep.units + ' units inside · their research: ' + esc(rep.research) + ' · their gold: ' + rep.gold + '</div>';
          h += '<div class="seg missions">' + Object.keys(M).filter(function (k) { return !E.missionBar(k, c) || a.m === k; }).map(function (k) { return '<button data-mis="' + a.id + ':' + k + '"' + (a.m === k ? ' class="on"' : '') + ' title="' + esc(M[k].desc) + '">' + esc(M[k].name) + '</button>'; }).join('') + '</div>';
          if (a.m === 'assassin') { var gpn = E.greatNear(c); h += '<div style="font-size:13px;color:var(--mute)">' + (gpn ? 'Target in sight: ' + esc((gpn.nick ? gpn.nick + ', ' : '') + 'a ' + U[gpn.type].name) + '.' : 'No great person of theirs is near the city right now.') + '</div>'; }
          h += '<div style="font-size:13px;margin-top:4px">' + esc(cur.desc) + (cur.turns ? ' · progress ' + a.p + '/' + cur.turns + ' turns · success chance ' + Math.round(E.missionChance(me, a, c) * 100) + '%' : '') + '</div>';
        } else h += '<div style="font-size:13px;color:var(--mute)">Catches enemy agents in your cities within ' + R.SPY.counterRange + ' tiles of ' + esc(c.name) + '.</div>';
        h += '</div>';
      });
      h += '<div class="go"><button class="btn primary" data-close>Close</button></div>';
      $('mbody').innerHTML = h;
      $('mbody').querySelectorAll('[data-mis]').forEach(function (b) { b.onclick = function () { var q = b.dataset.mis.split(':'); E.setMission(me, +q[0], q[1]); render(); }; });
      $('mbody').querySelectorAll('[data-recall]').forEach(function (b) { b.onclick = function () { var u = E.recallAgent(me, +b.dataset.recall); toast(u ? 'Your agent is back home.' : 'Your agent could not get home.', ''); render(); dirty = true; }; });
    }
    showModal('Espionage', ''); render();
  }
  /* a new leader for the player: pick the heir's strength */
  function heirModal(p) {
    var H = R.SUCCESSION.HEIRS, c = myCiv();
    showModal('The ' + c.name + ' mourn', '<div class="talkhead"><canvas id="hPortrait" width="288" height="288"></canvas><div><p style="font-size:17px;margin:0">' + esc(p.old) + ' has died after a long reign. <b>' + esc(c.leader) + '</b> takes the throne.</p><p style="color:var(--mute);margin:6px 0 0">The new ruler was raised for a purpose. Choose their strength: it helps for ' + R.SUCCESSION.heirTurns + ' turns.</p></div></div>' +
      '<div class="opts">' + Object.keys(H).map(function (k) { return '<button class="opt" data-heir="' + k + '"><span>' + esc(H[k].name) + '<small>' + esc(H[k].desc) + '</small></span></button>'; }).join('') + '</div>');
    var pc = $('hPortrait'); if (pc) Render.liveLeader(pc, c.name, c.color, E.eraOf(c), 'neutral', { talk: 1500 });
    $('mbody').querySelectorAll('[data-heir]').forEach(function (b) { b.onclick = function () { E.chooseHeir(me, b.dataset.heir); closeModal(); toast(c.leader + ', ' + H[b.dataset.heir].name + ', rules the ' + c.name + '.', 'good'); }; });
  }
  /* ---------- the world news: a newspaper in the style of its era ---------- */
  var PAPER = [
    { name: 'The Proclamation', motto: 'Carved and cried in every marketplace', cls: 'p0' },
    { name: 'The Herald of the Known World', motto: 'Copied by hand for the courts of kings', cls: 'p1' },
    { name: 'The Town Crier', motto: 'News from every realm under heaven', cls: 'p2' },
    { name: 'The Gazette of Nations', motto: 'Printed by royal licence', cls: 'p3' },
    { name: 'The Daily Courier', motto: 'All the news of the world, by telegraph', cls: 'p4' },
    { name: 'World News Network', motto: 'Live from every capital', cls: 'p5' }
  ];
  function headline(it) {
    var t = it.text || '';
    var H = { wonder: 'WONDER COMPLETED', war: 'WAR!', elim: 'A NATION FALLS', captured: 'CITY TAKEN', religion: 'NEW FAITH', vassal: 'SURRENDER', civilwar: 'CIVIL WAR', succession: 'A NEW RULER', peace: 'PEACE', alliance: 'ALLIANCE', congress: 'CONGRESS', unvote: 'WORLD LEADER', space: 'TO THE STARS', disaster: 'DISASTER', corp: 'BUSINESS', monopoly: 'TRADE', age: 'A NEW AGE', nwfound: 'DISCOVERY', flip: 'REVOLT', liberated: 'LIBERATION', golden: 'CELEBRATIONS' }[it.type] || 'NEWS';
    return { kick: H, text: t };
  }
  function openNews(i, fresh) {
    var S = E.S, list = S.news || [];
    if (!list.length) { showModal('World news', '<p>No edition has been printed yet. The first appears once the world has a little history.</p>'); return; }
    i = i == null ? list.length - 1 : Math.max(0, Math.min(list.length - 1, i));
    var ed = list[i], P = PAPER[Math.min(5, ed.era)], c = myCiv();
    var known = ed.items.filter(function (it) { return it.civ == null || it.civ < 0 || it.civ === me || c.met[it.civ] || it.type === 'wonder' || it.type === 'unvote' || it.type === 'space'; });
    var lead = known[0], rest = known.slice(1, 9);
    var nations = S.civs.filter(function (k) { return E.isNation(k) && k.alive && (k.id === me || c.met[k.id]); });
    var big = nations.slice().sort(function (a, b) { return E.citiesOf(b.id).length - E.citiesOf(a.id).length; })[0];
    var sci = nations.slice().sort(function (a, b) { return Object.keys(b.techs).length - Object.keys(a.techs).length; })[0];
    var rich = nations.slice().sort(function (a, b) { return b.gold - a.gold; })[0];
    var h = '<div class="paper ' + P.cls + '"><div class="mast"><small>' + esc(P.motto) + '</small><h1>' + esc(P.name) + '</h1><div class="dateline"><span>' + esc(E.yearOf(ed.t)) + '</span><span>' + esc(R.ERAS[Math.min(5, ed.era)]) + ' era</span><span>Edition ' + (i + 1) + '</span></div></div>';
    if (lead) { var hl = headline(lead); h += '<div class="lead"><small>' + hl.kick + '</small><h2>' + esc(hl.text) + '</h2></div>'; }
    else h += '<div class="lead"><h2>A quiet age: the known world holds its breath.</h2></div>';
    h += '<div class="cols"><div>' + (rest.length ? rest.map(function (it) { var q = headline(it); return '<div class="item"><small>' + q.kick + ' · ' + esc(E.yearOf(it.t)) + '</small>' + esc(q.text) + '</div>'; }).join('') : '<div class="item">Little else of note reached our correspondents.</div>') + '</div>' +
      '<div class="side"><div class="box"><small>THE GREAT POWERS</small>' + (big ? '<div>Largest realm: <b>' + esc(big.name) + '</b> (' + E.citiesOf(big.id).length + ' cities)</div>' : '') + (sci ? '<div>Most learned: <b>' + esc(sci.name) + '</b></div>' : '') + (rich ? '<div>Richest treasury: <b>' + esc(rich.name) + '</b></div>' : '') + '</div>' +
      '<div class="box"><small>FROM OUR OWN LAND</small><div>The ' + esc(c.name) + ' under ' + esc(c.leader) + ' hold ' + E.citiesOf(me).length + ' cities and know ' + Object.keys(c.techs).length + ' technologies.</div></div></div></div></div>';
    h += '<div class="go">' + (i > 0 ? '<button class="btn" id="npPrev">← Earlier edition</button>' : '') + (i < list.length - 1 ? '<button class="btn" id="npNext">Later edition →</button>' : '') + '<button class="btn primary" data-close>' + (fresh ? 'Back to the world' : 'Close') + '</button></div>';
    showModal('World news', h);
    if ($('npPrev')) $('npPrev').onclick = function () { openNews(i - 1); };
    if ($('npNext')) $('npNext').onclick = function () { openNews(i + 1); };
  }
  /* ---------- wonders: the big announcement, the camera visit, lost races and early warnings ---------- */
  var WFX_KEY = 'con.wfx';
  function seasonsOn() { try { return localStorage.getItem('con.seasons') !== 'off'; } catch (e) { return true; } }
  Render.setSeasons(seasonsOn());
  function wfxMode() { try { return localStorage.getItem(WFX_KEY) || 'all'; } catch (e) { return 'all'; } }   // all | mine | off
  function wonderEvent(e, q) {
    var cvm = myCiv();
    if (e.type === 'wonderrace') {
      if (e.civ !== me) return true;
      toast(e.text, 'alert', e); turnNews.push('<b style="color:#f0c36a">' + esc(e.text) + '</b>');
      if (window.Sound) Sound.play('alert');
      return true;
    }
    if (e.type === 'wonderlost') {
      if (e.civ !== me) return true;
      var hasCard = q.some(function (z) { return z.type === 'wonder' && z.w === e.w; }) && wfxMode() !== 'off';
      if (!hasCard) { toast(e.text + (e.shields ? ' Its ' + e.shields + ' shields carry over to its next build.' : ''), 'alert', e); turnNews.push(esc(e.text)); }
      return true;
    }
    if (e.type !== 'wonder') return false;
    var mine = e.civ === me, met = mine || !!cvm.met[e.civ];
    var lost = q.filter(function (z) { return z.type === 'wonderlost' && z.civ === me && z.w === e.w; })[0] || null;
    turnNews.push(mine ? '<b style="color:#f0d68a">You completed the ' + esc(R.BUILDINGS[e.w].name) + '!</b>' : esc(wonderHeadline(e.w, e.civ, met)));
    var mode = wfxMode();
    if (mode === 'off' || (mode === 'mine' && !mine && !lost)) { toast(mine ? 'You completed the ' + R.BUILDINGS[e.w].name + '!' : wonderHeadline(e.w, e.civ, met), mine ? 'good' : lost ? 'alert' : '', e); if (window.Sound && mine) Sound.play('wonder'); return true; }
    modalQueue.unshift(function () { wonderMoment(e, lost); });
    return true;
  }
  function wonderHeadline(w, cid, met) { return (met ? 'The ' + E.civ(cid).name : 'An unknown civilization') + ' ha' + (met ? 've' : 's') + ' completed the ' + R.BUILDINGS[w].name + '.'; }
  /* who built wonder w, where and when (from the record kept since this version, else from the chronicle) */
  function wonderInfo(w) {
    var S = E.S, rec = (S.wonderT || {})[w], ct = S.wonders[w] != null ? E.cityById(S.wonders[w]) : null, info = { built: S.wonders[w] != null, city: ct };
    if (rec) { info.t = rec.t; info.civ = rec.civ; info.cityName = rec.city; }
    else {
      var nm = R.BUILDINGS[w].name, ch = (S.chron || []).filter(function (z) { return z.type === 'wonder' && z.text.indexOf(' the ' + nm + ' in ') >= 0; })[0];
      if (ch) { info.t = ch.t; info.civ = ch.civ; info.cityName = (ch.text.split(' in ')[1] || '').replace(/\.$/, ''); }
      else if (ct) { info.civ = ct.civ; info.cityName = ct.name; }
    }
    return info;
  }
  function wonderCardHtml(w, info, lost, replay) {
    var B0 = R.BUILDINGS[w], lore = WonderArt.LORE[w] || {}, cvm = myCiv(), mine = info.civ === me, met = mine || (info.civ != null && cvm.met[info.civ]);
    var by = mine ? 'You completed it in ' + esc(info.cityName || 'your city') : met ? 'Completed by the ' + esc(E.civ(info.civ).name) + ' in ' + esc(info.cityName || 'a distant city') : 'Completed by an unknown civilization in a land you have not found';
    var kick = lost ? 'The race is lost' : mine ? 'A wonder of the world is yours' : 'A wonder of the world';
    var h = '<div class="wcard' + (mine ? ' mine' : lost ? ' lost' : '') + '"><div class="wkick">' + kick + '</div>' +
      '<canvas id="wPic" width="960" height="540"></canvas>' +
      '<h2>' + (mine || replay ? 'The ' : met ? 'The ' + esc(E.civ(info.civ).name) + ' have completed the ' : 'An unknown civilization has completed the ') + esc(B0.name) + '</h2>' +
      '<div class="wby">' + by + (info.t ? ', ' + esc(E.yearOf(info.t)) : '') + '.</div>';
    if (lore.q) h += '<blockquote class="wq">“' + esc(lore.q) + '”<cite>— ' + esc(lore.by) + '</cite><span class="wtag">' + (lore.real ? 'Historical quotation' : 'From the chronicle of this game') + '</span></blockquote>';
    h += '<p class="weff"><b>' + (mine ? 'Its gift to you' : 'What it gives its owner') + ':</b> ' + esc(B0.desc) + '</p>';
    if (lost) {
      var lc = E.cityById(lost.city);
      h += '<p class="wlost">' + esc(lc ? lc.name : 'Your city') + ' had <b>' + lost.shields + ' shields</b> toward it. They carry over to whatever it builds next' + (lost.shields > 0 ? ', or you can melt them down for gold now.' : '.') + '</p>';
    }
    h += '<div class="go">' + (lost && lost.shields > 0 ? '<button class="btn" id="wGold">Take ' + lost.shields + ' gold</button>' : '') + '<button class="btn primary" id="wOk">Continue</button></div></div>';
    return h;
  }
  /* the full announcement: if the player can see the city, the camera flies there first and the city lights up */
  function wonderMoment(e, lost) {
    var cvm = myCiv(), mine = e.civ === me, met = mine || !!cvm.met[e.civ];
    var seen = met && cvm.explored && cvm.explored[idx(e.x, e.y)];
    modalOpen = true;
    if (seen) { centerOn(e.x, e.y); Render.glory(e.x, e.y); setTimeout(show, 1600); } else show();
    function show() {
      var info = wonderInfo(e.w); if (info.civ == null) info.civ = e.civ;
      var ov = document.createElement('div'); ov.id = 'wfx'; ov.innerHTML = wonderCardHtml(e.w, info, lost);
      document.body.appendChild(ov);
      WonderArt.draw($('wPic'), e.w, mine ? 'gold' : lost ? 'dark' : '');
      if (window.Sound) Sound.play(mine ? 'fanfare' : lost ? 'wonderlost' : 'wonder');
      requestAnimationFrame(function () { ov.classList.add('on'); });
      function done() { window.removeEventListener('keydown', key, true); ov.remove(); modalOpen = false; renderTop(); renderPanel(); dirty = miniDirty = true; setTimeout(runModalQueue, 50); }
      function key(ev) { if (ev.key === 'Enter' || ev.key === 'Escape' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); done(); } }
      window.addEventListener('keydown', key, true);
      $('wOk').onclick = done;
      if ($('wGold')) $('wGold').onclick = function () { var g = E.lostWonderGold(lost.city); if (g && window.Sound) Sound.play('coin'); this.disabled = true; this.textContent = g ? '+' + g + ' gold' : 'Too late'; renderTop(); };
      $('wOk').focus();
    }
  }
  /* city-state and camp news: what you did gets a toast, what rivals did goes into the turn report */

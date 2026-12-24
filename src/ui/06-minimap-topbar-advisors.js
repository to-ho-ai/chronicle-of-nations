  /* ---------- minimap ---------- */
  var miniDrag = false;
  function miniGo(e) {
    var r = mini.getBoundingClientRect(), k = mini.width / r.width;
    var w = Render.miniToWorld(mini, (e.clientX - r.left) * k, (e.clientY - r.top) * k);
    view.cx = w[0]; view.cy = w[1]; camT = null; clampCam(); dirty = miniDirty = true;
  }
  mini.addEventListener('pointerdown', function (e) { miniDrag = true; mini.setPointerCapture(e.pointerId); miniGo(e); });
  mini.addEventListener('pointermove', function (e) { if (miniDrag) miniGo(e); });
  mini.addEventListener('pointerup', function () { miniDrag = false; });

  /* ---------- top bar ---------- */
  function econ() {
    var c = myCiv(), sci = 0, gold = 0, cs = E.citiesOf(me);
    cs.forEach(function (k) { var y = E.cityYield(k); if (unrest(k)) { gold -= y.upkeep; return; } sci += y.sci; gold += y.gold - y.upkeep; if (k.build === 'wealth') gold += y.p; else if (k.build === 'research') sci += Math.floor(y.p * R.PROJECTS.research.rate); });
    gold -= Math.max(0, E.unitsOf(me).length - (cs.length * 2 + 2));
    gold += E.csBonus(me).gold + E.marketIncome(me);
    return { sci: sci, gold: gold };
  }
  function unrest(c) { if (c.autoOrder) return false; return E.happiness(c).disorder; }
  function renderTop() {
    var c = myCiv(), S = E.S, ec = econ();
    if (window.Sound) { Sound.setCulture((R.CIVS[c.ci] || {}).style); Sound.setEra(E.eraOf(c)); }
    var eraNow = E.eraOf(c), look = eraNow < 2 ? 'ancient' : eraNow < 4 ? 'medieval' : eraNow < 5 ? 'industrial' : 'modern';    // the screens take on the look of the age
    if (document.body.dataset.era !== look) document.body.dataset.era = look;
    if (!document.body.style.getPropertyValue('--parch') && Render.parchmentURL) document.body.style.setProperty('--parch', 'url(' + Render.parchmentURL() + ')');
    $('crest').style.background = c.color; $('crest').style.color = Render.lum(c.color) > 0.62 ? '#1d1a16' : '#fff';
    $('crest').textContent = c.name[0];
    $('civname').textContent = c.name; $('leader').textContent = c.leader;
    var ak = E.ageKind(c), AK = R.AGES.KINDS[ak];
    $('date').innerHTML = esc(E.yearOf(S.turn)) + (seasonsOn() ? ' <span class="season" title="The season (north of the equator)">' + ['\u273f Spring', '\u2600 Summer', '\u2766 Autumn', '\u2744 Winter'][Render.seasonOf(S.turn)] + '</span>' : '') + '<small title="Turn ' + S.turn + ' of ' + E.maxTurns() + '"><span class="tn">Turn ' + S.turn + ' \u00b7 </span><span id="ageTag" role="button" tabindex="0" title="' + esc(E.ageName()) + ': ' + AK.name + '. Era score ' + (c.es || 0) + ' (dark below ' + E.ageThresh(c).dark + ', golden at ' + E.ageThresh(c).golden + '). Click for ages and era score." style="color:' + AK.color + ';cursor:pointer;' + (c.agePick ? 'text-decoration:underline' : '') + '">' + AK.name.replace(' Age', '') + ' ' + (c.es || 0) + '</span>' + ageMeter(c) + '</small>';
    $('ageTag').onclick = function (ev) { ev.stopPropagation(); openAges(); };
    $('gold').textContent = c.gold;
    var eb = $('bEvent');
    if (eb) { var ws0 = E.wevStatus ? E.wevStatus(me) : null; eb.hidden = !ws0; if (ws0) { eb.textContent = ws0.name.replace(/^The /, '') + (ws0.entered ? ' \u2713' : '') + ' \u00b7 ' + (ws0.open ? 'opens ' + (ws0.start - S.turn) + 't' : (ws0.end - S.turn) + 't'); eb.onclick = openWorldEvent; } }
    var gb = $('bGoals');
    if (gb) { var sc0 = S.scen ? E.scenarioStatus(me) : null; gb.hidden = !(sc0 || S.daily); if (sc0) { gb.textContent = 'Goals ' + sc0.goals.filter(function (g) { return g.done; }).length + '/' + sc0.goals.length + ' \u00b7 ' + sc0.left + 't'; } else if (S.daily) gb.textContent = 'Daily \u00b7 ' + Math.max(0, S.daily.until - S.turn) + 't'; gb.onclick = openGoals; }
    var fy = 0; E.citiesOf(me).forEach(function (k) { fy += E.faithYield(k); });
    $('faith').textContent = Math.floor(c.faith || 0); $('fnet').textContent = '+' + fy;
    var panReady = !c.pantheon && (c.faith || 0) >= R.RELIGION.pantheon && E.freePantheons().length;
    $('bReligion').classList.toggle('attn', !!panReady);
    $('bReligion').title = panReady ? 'You can adopt a pantheon' : 'Faith, pantheons and religions';
    $('net').innerHTML = '<span style="color:' + (ec.gold >= 0 ? 'var(--food)' : '#ff8a70') + '">' + (ec.gold >= 0 ? '+' : '') + ec.gold + '</span>';
    $('treasury').innerHTML = '· ' + E.citiesOf(me).length + ' cit' + (E.citiesOf(me).length === 1 ? 'y' : 'ies');
    $('goldenTag').innerHTML = c.golden > 0 ? '· <b style="color:var(--gold)" title="Celebration: +1 shield and +1 trade on productive tiles, +50% culture">celebrating ' + c.golden + 't</b>' : '';
    var cost = E.techNeed(c);
    if (c.research) {
      var tl = Math.max(1, Math.ceil((cost - c.beakers) / Math.max(1, ec.sci)));
      $('resname').innerHTML = '<span class="y-s">' + esc(E.TECH[c.research].name) + '</span> · ' + (ec.sci > 0 ? tl + ' turns' : 'stalled');
    } else $('resname').innerHTML = E.researchOptions(c).length ? '<b style="color:var(--gold)">Choose research</b>' : 'All known';
    $('resbar').style.width = Math.min(100, c.beakers / cost * 100) + '%';
    var gvn = E.govOf(c);
    $('bGov').textContent = c.gov === 'anarchy' ? 'Anarchy (' + c.anarchy + ')' : gvn.name;
    var polIdle = c.gov !== 'anarchy' && E.polCanChange(c) && Object.keys(R.POLICY_KINDS).some(function (k) { return ((c.pol || {})[k] || []).length < E.polSlots(c)[k] && E.polAvailable(c).some(function (id) { return R.POLICIES[id].slot === k && ((c.pol || {})[k] || []).indexOf(id) < 0; }); });
    $('bGov').classList.toggle('attn', c.gov === 'anarchy' || polIdle);
    $('bGov').title = polIdle ? 'You have empty policy slots' : '';
    $('rate').title = 'Under ' + gvn.name + ' neither science nor luxury can go above ' + gvn.rate + '%.';
    $('ratev').textContent = Math.min(c.sci, gvn.rate) + '%'; $('luxv').textContent = (c.lux || 0) + '%'; $('taxv').textContent = (c.gov === 'anarchy' ? 0 : Math.max(0, 100 - Math.min(c.sci, gvn.rate) - Math.min(c.lux || 0, gvn.rate))) + '%';
    $('bCities').classList.toggle('attn', (c.gtitles || 0) > 0);
    renderAdvisor();
    $('bResearch').classList.toggle('attn', !c.research && E.researchOptions(c).length > 0);
    $('toasts').style.top = ($('top').offsetHeight + 10) + 'px';
  }
  $('rdown').onclick = function () { myCiv().sci = Math.max(0, myCiv().sci - 10); renderTop(); dirty = true; };
  function maxRate() { return E.govOf(myCiv()).rate || 0; }
  $('rup').onclick = function () { var c = myCiv(); c.sci = Math.min(maxRate(), 100 - (c.lux || 0), c.sci + 10); renderTop(); dirty = true; };
  $('ldown').onclick = function () { var c = myCiv(); c.lux = Math.max(0, (c.lux || 0) - 10); renderTop(); dirty = true; };
  $('lup').onclick = function () { var c = myCiv(); c.lux = Math.min(maxRate(), 100 - c.sci, (c.lux || 0) + 10); renderTop(); dirty = true; };
  $('bGov').onclick = function () { openGov(); };
  $('resbox').onclick = function () { openResearch(); };
  $('bResearch').onclick = function () { openResearch(); };
  $('bReligion').onclick = function () { openReligion(); }; $('faithbox').onclick = function () { openReligion(); };
  $('bUnits').onclick = function () { openUnits(); }; $('bCities').onclick = openCities; $('bNations').onclick = openNations; $('bLog').onclick = openLog; $('bMenu').onclick = openMenu; $('bReports').onclick = function () { openReports('demo'); };
  $('endturn').onclick = endTurn;
  if ($('lenses')) $('lenses').onclick = function (e) { var b = e.target.closest('[data-lens]'); if (!b) return; if (b.dataset.lens === 'keys') openKeys(); else setOverlay(b.dataset.lens); };

  /* ---------- districts ---------- */
  var DYN = { sci: ['science', 'y-s'], gold: ['gold', 'y-t'], prod: ['shields', 'y-p'], faith: ['faith', ''], cul: ['culture', ''] };
  function districtRows(c) {
    var D = R.DISTRICTS, have = Object.keys(c.d || {}), h = '<div class="lbl">Districts \u00b7 ' + have.length + ' of ' + E.districtSlots(c) + '</div>';
    if (have.length) h += '<div style="font-size:14px;line-height:1.6">' + have.map(function (k) {
      var i = c.d[k], x = E.xOf(i), y = E.yOf(i), v = E.districtValue(c, k, x, y), a = E.districtAdj(c, k, x, y);
      return '<div>' + dIconHtml(k) + ' <b>' + esc(D[k].name) + '</b> ' + (D[k].y ? '<span class="' + DYN[D[k].y][1] + '">+' + v + ' ' + DYN[D[k].y][0] + '</span>' : '<span style="color:var(--mute)">' + esc(D[k].desc) + '</span>') +
        (a.parts.length ? ' <span style="color:var(--mute);font-size:12.5px">(' + a.parts.map(function (p) { return esc(p[0]) + ' +' + p[1]; }).join(', ') + ')</span>' : '') + '</div>';
    }).join('') + '</div>';
    else h += '<div style="font-size:13.5px;color:var(--mute)">None yet. Districts appear in the build list; each stands on one of the city\u2019s tiles and earns more from what is next to it. A new slot opens every ' + R.DISTRICT_RULES.per + ' citizens.</div>';
    var bk = B[c.build] && B[c.build].district;
    if (bk) {
      var plan = c.dplan && E.districtSiteOK(c, bk, c.dplan[0], c.dplan[1]) ? c.dplan : E.bestDistrictSite(c, bk);
      var pv = plan ? E.districtValue(c, bk, plan[0], plan[1]) : 0;
      h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Site for the ' + esc(D[bk].name) + ': ' + (plan ? (c.dplan ? 'chosen' : 'best found') + (D[bk].y ? ', <b class="' + DYN[D[bk].y][1] + '">+' + pv + ' ' + DYN[D[bk].y][0] + '</b>' : '') : 'none') + '</span><button class="btn" id="cSite" style="min-height:32px">Choose site</button></div>';
    }
    return h;
  }
  function worksRow(c) {
    var ws = E.worksIn(c), tot = E.totalSlots(c), tp = E.cityTourism(c);
    if (!tot && !ws.length && !tp) return '';
    var sl = E.slotsOf(c), kinds = ['writing', 'art', 'music', 'artifact', 'any'].filter(function (k) { return sl[k]; }).map(function (k) { return sl[k] + ' ' + (k === 'any' ? 'any kind' : k === 'artifact' ? 'artifacts' : k); }).join(', ');
    return '<div class="lbl">Great Works \u00b7 ' + ws.length + ' of ' + tot + ' slots' + (kinds ? ' (' + kinds + ')' : '') + ' \u00b7 tourism ' + tp + '</div>' +
      (ws.length ? '<div style="font-size:13.5px;line-height:1.55">' + ws.map(function (w) { return '<div>\u201c' + esc(w.title) + '\u201d <span style="color:var(--mute)">' + esc(R.WORKS[w.k].name) + ' by ' + esc(E.workBy(w)) + ', +' + R.WORKS[w.k].cul + ' culture, +' + R.WORKS[w.k].tour + ' tourism' + (w.era != null ? ', ' + esc(R.ERAS[w.era]) : '') + '</span></div>'; }).join('') + '</div>' : '<div style="font-size:13px;color:var(--mute)">Empty. Bring a Great Writer, Artist or Musician here.</div>') +
      themeLine(c, ws);
  }
  /* museum themes: what this city has, or how close it is to one */
  function themeLine(c, ws) {
    var th = E.themesIn(c), n = R.THEME.n;
    if (th.length) return '<div style="font-size:13.5px;margin-top:4px;color:var(--gold)">\u2726 ' + th.map(function (t) { return esc(E.themeName(t)); }).join('; ') + ': a themed collection, +' + th.length * R.THEME.cul + ' culture and +' + th.length * R.THEME.tour + ' tourism.</div>';
    if (ws.length < 2) return '';
    var best = 0; var byE = {}, byN = {}; ws.forEach(function (w) { if (w.era != null) best = Math.max(best, byE[w.era] = (byE[w.era] || 0) + 1); best = Math.max(best, byN[w.civ] = (byN[w.civ] || 0) + 1); });
    return '<div style="font-size:13px;margin-top:4px;color:var(--mute)">Themes: ' + n + ' works from the same era, or by the same nation, make a themed collection (+' + R.THEME.cul + ' culture, +' + R.THEME.tour + ' tourism)' + (best >= 2 ? '. You have ' + best + ' that match.' : '.') + '</div>';
  }
  function startDistrictPick(c, k) {
    var list = E.districtSites(c, k).map(function (p) { return [p[0], p[1], E.districtValue(c, k, p[0], p[1])]; });
    if (!list.length) { toast('No free site for this district.', 'alert'); return; }
    distPick = { c: c.id, k: k, list: list, best: E.bestDistrictSite(c, k) || list[0] };
    closeModal(); centerOn(c.x, c.y); dirty = true;
    toast('Choose a site for the ' + R.DISTRICTS[k].name + ' of ' + c.name + '. The numbers show what each site would yield; the gold one is the best.', 'good');
  }

  /* ---------- advisors and the tutorial ---------- */
  var advIdx = 0, advHidden = false;
  function advOn() { try { return localStorage.getItem('con.adv') !== '0'; } catch (e) { return true; } }
  function tutF() { var S = E.S; S.tutF = S.tutF || { startTurn: S.turn }; return S.tutF; }
  function tutFlag(k) { if (E.S && E.S.tutOn) { tutF()[k] = 1; } }
  function advGo(go) {
    if (!go) return;
    if (go.city != null) { var c = E.cityById(go.city); if (c) { centerOn(c.x, c.y); openCity(c); } }
    else if (go.unit != null) { var u = E.unitById(go.unit); if (u) { select(u); centerOn(u.x, u.y); } }
    else if (go.tile) centerOn(go.tile[0], go.tile[1]);
    else if (go.screen === 'research') openResearch();
    else if (go.screen === 'nations') openNations();
    else if (go.screen === 'governors') openGovernors();
    else if (go.screen === 'religion') openReligion();
    else if (go.screen === 'ages') openAges();
    else if (go.screen === 'gov') openGov();
    else if (go.screen === 'cities') openCities();
    dirty = true;
  }
  function advList() { return Advisor.advice(me, { netGold: econ().gold }); }
  function renderAdvisor() {
    var box = $('advisor'); if (!box || !started || !E.S) return;
    var S = E.S, step = S.tutOn ? Advisor.tutorial(me, tutF()) : null;
    if (S.tutOn && !step) S.tutOn = false;
    if (!step && renderHint(box)) return;
    if (!step && !advOn()) { box.hidden = true; return; }
    box.hidden = false;
    if (advHidden && !step) { var n0 = advList().length; box.innerHTML = '<button class="btn advmin" id="advShow">Advisors' + (n0 ? ' (' + n0 + ')' : '') + '</button>'; $('advShow').onclick = function () { advHidden = false; renderAdvisor(); }; return; }
    var h;
    if (step) {
      var ack = step.id === 'happy' || step.id === 'advisors' || step.id === 'explore';
      h = '<div class="advhead"><span class="advic" style="background:#3a3222;color:var(--gold)">?</span><b>Tutorial ' + step.n + '/' + step.of + '</b><button class="advx" id="advSkip" title="Stop the tutorial">×</button></div>' +
        '<div class="advt"><b>' + esc(step.title) + '.</b> ' + esc(step.text) + '</div><div class="advb">' +
        (step.go ? '<button class="btn" id="advGo">Show me</button>' : '') + (ack ? '<button class="btn primary" id="advAck">Got it</button>' : '') + '</div>';
      box.innerHTML = h;
      if ($('advGo')) $('advGo').onclick = function () { advGo(step.go); };
      if ($('advAck')) $('advAck').onclick = function () { var f = tutF(); if (step.id === 'happy') f.seenHappy = 1; if (step.id === 'explore') f.moved = 1; if (step.id === 'advisors') { f.tutDoneSeen = 1; E.S.tutOn = false; } renderAdvisor(); };
      $('advSkip').onclick = function () { E.S.tutOn = false; renderAdvisor(); };
      return;
    }
    var list = advList();
    if (!list.length) { box.innerHTML = '<div class="advhead"><span class="advic" style="background:#22302a;color:var(--food)">✓</span><b>Advisors</b><button class="advx" id="advHide" title="Hide">–</button></div><div class="advt" style="color:var(--mute)">Nothing urgent. All is well in the realm.</div><div class="advb"><button class="btn" id="advAll">All advisors</button></div>'; }
    else {
      var it = list[advIdx % list.length], A = Advisor.ADVISORS[it.who];
      box.innerHTML = '<div class="advhead"><span class="advic" style="color:' + A.color + '">' + A.icon + '</span><b>' + esc(A.name) + '</b><span class="advn">' + (advIdx % list.length + 1) + '/' + list.length + '</span><button class="advx" id="advHide" title="Hide">–</button></div>' +
        '<div class="advt"' + (it.pri >= 80 ? ' style="color:#ffb59e"' : '') + '>' + esc(it.text) + '</div><div class="advb">' +
        (it.go ? '<button class="btn" id="advGo">Show me</button>' : '') + (list.length > 1 ? '<button class="btn" id="advNext">Next</button>' : '') + '<button class="btn" id="advAll">All</button></div>';
      if ($('advGo')) $('advGo').onclick = function () { advGo(it.go); };
      if ($('advNext')) $('advNext').onclick = function () { advIdx++; renderAdvisor(); };
    }
    if ($('advAll')) $('advAll').onclick = openAdvisors;
    if ($('advHide')) $('advHide').onclick = function () { advHidden = true; renderAdvisor(); };
  }
  function openAdvisors() {
    var list = advList(), h = '<p style="margin:0 0 10px;font-size:14.5px;color:var(--mute)">Your advisors look over the realm every turn. The most urgent matters come first.</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">';
    Object.keys(Advisor.ADVISORS).forEach(function (k) {
      var A = Advisor.ADVISORS[k], mine = list.filter(function (x) { return x.who === k; });
      h += '<div class="opt" style="flex-direction:column;align-items:stretch;gap:6px;cursor:default"><b style="font-size:16px"><span style="color:' + A.color + '">' + A.icon + '</span> ' + esc(A.name) + '</b>' +
        (mine.length ? mine.map(function (x) { var i = list.indexOf(x); return '<div style="font-size:14px;line-height:1.45' + (x.pri >= 80 ? ';color:#ffb59e' : '') + '">' + esc(x.text) + (x.go ? ' <button class="btn" style="min-height:26px;padding:0 8px;font-size:12.5px" data-ag="' + i + '">Show</button>' : '') + '</div>'; }).join('')
          : '<div style="font-size:14px;color:var(--mute)">Nothing to report.</div>') + '</div>';
    });
    h += '</div><div class="row" style="margin-top:12px;font-size:14px;gap:14px;justify-content:flex-start;flex-wrap:wrap"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="advTog"' + (advOn() ? ' checked' : '') + '> Show advisor tips beside the minimap</label>' +
      '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="tutTog"' + (E.S.tutOn ? ' checked' : '') + '> Tutorial</label>' +
      '<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="hintTog"' + (prefGet('hints', 'on') === 'on' ? ' checked' : '') + '> Hints when new systems appear</label><button class="btn" id="hintReset" title="Show every hint again, in this and later games">Show all hints again</button></div>';
    showModal('Advisors', '<div class="scroll">' + h + '</div>');
    $('mbody').querySelectorAll('[data-ag]').forEach(function (b) { b.onclick = function () { closeModal(); advGo(list[+b.dataset.ag].go); }; });
    $('advTog').onchange = function () { try { localStorage.setItem('con.adv', this.checked ? '1' : '0'); } catch (e) { } advHidden = false; renderAdvisor(); };
    $('hintTog').onchange = function () { prefSet('hints', this.checked ? 'on' : 'off'); renderAdvisor(); };
    $('hintReset').onclick = function () { resetHints(); prefSet('hints', 'on'); $('hintTog').checked = true; toast('Hints will show again as each system comes up.'); renderAdvisor(); };
    $('tutTog').onchange = function () { E.S.tutOn = this.checked; if (this.checked) { var f = tutF(); f.tutDoneSeen = 0; } renderAdvisor(); };
  }


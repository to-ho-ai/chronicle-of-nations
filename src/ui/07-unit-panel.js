  /* ---------- loyalty and governors ---------- */
  var GVR = R.GOVERNORS;
  function focusRow(c) {
    var F = R.FOCUS, cur = c.focus || 'none', wait = c.focusAt != null && cur !== 'none' ? Math.max(0, F.wait - (E.S.turn - c.focusAt)) : 0;
    return '<div class="row" style="margin-top:6px;font-size:14px;align-items:flex-start"><span>Focus</span><span class="seg focusseg">' + Object.keys(F).filter(function (k) { return F[k] && F[k].name; }).map(function (k) {
      return '<button data-focus="' + k + '"' + (k === cur ? ' class="on"' : '') + ' title="' + esc(F[k].desc) + '">' + esc(F[k].name) + '</button>'; }).join('') + '</span></div>' +
      '<div style="font-size:12.5px;color:var(--mute);text-align:right">' + esc(F[cur].desc) + (wait ? ' Can change in ' + wait + ' turns.' : '') + '</div>';
  }
  function corpRow(c) {
    var here = E.corpsIn(c), can = E.corpFoundable(me), h = '';
    if (!here.length && !can.length) return '';
    h += '<div class="row" style="margin-top:6px;font-size:14px"><span>Corporations</span><span class="num">' + (here.length ? here.map(function (k) { return esc(k.name) + (k.hq === c.id ? ' (headquarters, ' + k.br.length + ' branches, +' + (k.lastGold || 0) + ' gold)' : ' (branch, +' + R.CORP.host + ' trade)'); }).join('; ') : '<span style="color:var(--mute)">none</span>') + '</span></div>';
    if (can.length && here.length < R.CORP.perCity) h += '<div class="row" style="font-size:13.5px"><span style="color:var(--mute)">Found a corporation here on a resource you hold</span><span style="display:flex;gap:6px"><select id="cCorpR">' + can.map(function (r) { return '<option value="' + r + '">' + esc(R.SPECIALS[r].name) + '</option>'; }).join('') + '</select><button class="btn" id="cCorp" style="min-height:32px"' + (myCiv().gold < R.CORP.cost ? ' disabled' : '') + '>Found (' + R.CORP.cost + ' gold)</button></span></div>';
    return h;
  }
  function loyRow(c) {
    var L = E.loyalty(c), v = Math.round(c.loy == null ? 100 : c.loy), col = v < 30 ? '#ff8a70' : v < 60 ? '#f0b040' : 'var(--food)';
    var tip = L.parts.map(function (q) { return (q.v > 0 ? '+' : '') + q.v + ' ' + q.x; }).join('\n');
    return '<div class="row" style="margin-top:6px;font-size:14px" title="' + esc(tip) + '"><span>Loyalty</span><span class="num" style="color:' + col + ';cursor:help">' + v + ' / 100 (' + (L.v >= 0 ? '+' : '') + L.v + ' a turn)</span></div>' +
      '<div style="font-size:12.5px;color:var(--mute);margin-top:2px;display:flex;flex-wrap:wrap;column-gap:10px;white-space:normal">' + L.parts.map(function (q) { return '<span style="white-space:nowrap"><b style="color:' + (q.v > 0 ? 'var(--food)' : q.v < 0 ? '#ff8a70' : 'var(--mute)') + '">' + (q.v > 0 ? '+' : '') + q.v + '</b> ' + esc(q.x) + '</span>'; }).join('') + (v < 100 ? '<span>At 0 the city rebels.</span>' : '') + '</div>';
  }
  function govRow(c) {
    var k = E.gvrAt(c), cv = myCiv(), g = k ? cv.gvr[k] : null;
    var txt = k ? '<b style="color:' + GVR[k].color + '">' + GVR[k].icon + ' ' + esc(GVR[k].name) + '</b>' + (g.at > E.S.turn ? ' <span style="color:var(--mute)">(settling in: ' + (g.at - E.S.turn) + ' turns)</span>' : '') : '<span style="color:var(--mute)">none</span>';
    return '<div class="row" style="margin-top:6px;font-size:14px"><span>Governor</span><span style="display:flex;gap:6px;align-items:center">' + txt + '<button class="btn" id="cGov" style="min-height:32px">Governors' + ((cv.gtitles || 0) > 0 ? ' (' + cv.gtitles + ' title' + (cv.gtitles > 1 ? 's' : '') + ')' : '') + '</button></span></div>';
  }
  function openGovernors(city, msg) {
    var cv = myCiv();
    function render() {
      var cs = E.citiesOf(me), t = cv.gtitles || 0;
      var h = msg ? '<p style="font-size:15px;margin:0 0 10px;padding:8px 12px;border-radius:10px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>' : '';
      h += '<p style="margin:0 0 10px;font-size:14.5px">Governor titles to spend: <b style="color:var(--gold)">' + t + '</b>. Spend one to appoint a governor or to give one a promotion. You earn titles from ' + R.GOV_TITLE_TECHS.length + ' technologies (' + esc(R.GOV_TITLE_TECHS.map(function (k) { return E.TECH[k].name; }).join(', ')) + ') and from every golden or heroic age. A governor needs ' + R.GOV_ESTABLISH + ' turns to settle into a new city; once there it adds +' + R.LOYALTY.governor + ' loyalty a turn.</p>';
      h += '<div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">';
      Object.keys(GVR).forEach(function (k) {
        var G = GVR[k], g = (cv.gvr || {})[k], c = g && g.c >= 0 ? E.cityById(g.c) : null;
        h += '<div class="opt' + (g ? ' on' : '') + '" style="flex-direction:column;align-items:stretch;gap:6px"><span><b style="font-size:16px"><span style="color:' + G.color + '">' + G.icon + '</span> ' + esc(G.name) + '</b> <span style="color:var(--mute);font-size:13px">' + esc(G.role) + '</span><small>' + esc(G.base) + '</small></span>';
        h += '<div style="font-size:13.5px">' + (g ? (c ? 'Serves in <b>' + esc(c.name) + '</b>' + (g.at > E.S.turn ? ' (settling in, ' + (g.at - E.S.turn) + ' turns)' : '') : '<span style="color:#f0b050">Not assigned to a city</span>') : '<span style="color:var(--mute)">Not appointed</span>') + '</div>';
        h += '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><select data-gc="' + k + '" style="max-width:150px">' + cs.map(function (x) { return '<option value="' + x.id + '"' + ((city ? x.id === city.id : c ? x.id === c.id : x.b.palace) ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select>' +
          '<button class="btn' + (g ? '' : ' primary') + '" data-ga="' + k + '"' + (!g && t < 1 ? ' disabled title="Needs a governor title"' : '') + '>' + (g ? (c ? 'Move' : 'Assign') : 'Appoint (1 title)') + '</button></div>';
        h += '<div style="display:flex;flex-direction:column;gap:4px">' + Object.keys(G.titles).map(function (tk) {
          var T0 = G.titles[tk], has = g && g.t.indexOf(tk) >= 0;
          return '<div style="display:flex;gap:8px;align-items:center;font-size:13px">' + (has ? '<b style="color:var(--gold);min-width:16px">✓</b>' : '<button class="btn" style="min-height:26px;padding:0 8px;font-size:12.5px" data-gp="' + k + ':' + tk + '"' + (!g || t < 1 ? ' disabled' : '') + '>+</button>') + '<span><b>' + esc(T0.name) + '</b> <span style="color:var(--mute)">' + esc(T0.desc) + '</span></span></div>';
        }).join('') + '</div></div>';
      });
      h += '</div>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      $('mbody').querySelectorAll('[data-ga]').forEach(function (b) { b.onclick = function () {
        var k = b.dataset.ga, sel0 = $('mbody').querySelector('[data-gc="' + k + '"]'), r = E.appointGov(me, k, +sel0.value);
        msg = r.err ? esc(r.err) : esc(GVR[k].name) + ' sets out for ' + esc(E.cityById(+sel0.value).name) + ', and will be settled in ' + R.GOV_ESTABLISH + ' turns.';
        renderTop(); dirty = true; render();
      }; });
      $('mbody').querySelectorAll('[data-gp]').forEach(function (b) { b.onclick = function () {
        var p = b.dataset.gp.split(':'), r = E.promoteGov(me, p[0], p[1]);
        msg = r.err ? esc(r.err) : esc(GVR[p[0]].name) + ' learns ' + esc(GVR[p[0]].titles[p[1]].name) + '.';
        renderTop(); render();
      }; });
    }
    showModal('Governors', ''); render();
  }

  /* ---------- experience and promotions ---------- */
  function xpLine(u) {
    if (U[u.type].type === 'ggeneral' || u.type === 'ggeneral') return '<p style="color:var(--gold)">Land units within ' + R.GG.auraR + ' tiles: +' + Math.round(R.GG.aura * 100) + '% attack and defence, +' + R.XP.gg + ' XP per fight.</p>';
    if (!E.unitDom(u) || !E.isMil(u)) return '';
    var nx = E.nextXp(u), lv = E.unitLevel(u), pr = (u.pr || []).map(function (p) { return R.PROMOS[p].name; });
    var h = '<p style="font-size:13.5px">Level ' + lv + ' \u00b7 XP ' + (u.xp || 0) + (nx ? '/' + nx : '') + (pr.length ? ' \u00b7 <span style="color:var(--gold)">' + esc(pr.join(', ')) + '</span>' : '') + '</p>';
    if (E.ggNear(u)) h += '<p style="font-size:13px;color:var(--gold)">Led by a Great General: +' + Math.round(R.GG.aura * 100) + '%</p>';
    return h;
  }
  function promoModal(u) {
    function render() {
      var ch = E.promoChoices(u), n = E.promoPending(u);
      var h = '<p style="font-size:15.5px;margin-top:0">' + esc(U[u.type].name) + ' has reached level ' + E.unitLevel(u) + '. Choose ' + (n > 1 ? n + ' promotions' : 'a promotion') + '; it also heals the unit a little. Promotions stay with the unit when it is upgraded.</p>';
      h += '<div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">' + ch.map(function (p) {
        var P = R.PROMOS[p];
        return '<div class="opt" data-pr="' + p + '" style="cursor:pointer"><span><b>' + esc(P.name) + '</b><small>' + esc(P.desc) + '</small>' + (P.req ? '<small style="color:var(--mute)">After ' + esc(P.req.map(function (r) { return R.PROMOS[r].name; }).join(' or ')) + '</small>' : '') + '</span></div>';
      }).join('') + '</div>';
      if ((u.pr || []).length) h += '<p style="font-size:13.5px;color:var(--mute)">Already has: ' + esc(u.pr.map(function (p) { return R.PROMOS[p].name; }).join(', ')) + '.</p>';
      $('mbody').innerHTML = '<div class="scroll">' + h + '</div>';
      $('mbody').querySelectorAll('[data-pr]').forEach(function (b) { b.onclick = function () {
        var r = E.promote(u, b.dataset.pr); if (r.err) { toast(r.err, 'alert'); return; }
        if (window.Sound) Sound.play('promote');
        if (E.promoPending(u)) render(); else { closeModal(); renderPanel(); dirty = true; }
      }; });
    }
    showModal('Promotion', ''); render();
  }

  /* ---------- unit panel ---------- */
  function renderPanel() {
    renderGroups();
    var p = $('panel'), u = sel && E.unitById(sel.id) ? sel : null;
    if (!started) return;
    var h = '';
    if (u) {
      var ut = U[u.type], here = E.unitsAt(u.x, u.y).filter(function (v) { return v.civ === me; });
      var status = u.heal ? 'Healing until full strength' : u.guard ? 'On guard (wakes if enemies come)' : u.explore ? 'Exploring automatically' : u.sentry ? 'On sentry duty' : u.auto ? 'Working automatically' : u.job ? 'Building ' + R.IMPROVE[u.job].name.toLowerCase() + ' \u00b7 ' + E.jobLeft(u) + ' turn' + (E.jobLeft(u) > 1 ? 's' : '') + ' left' :
        u.on ? 'Aboard ship' : u.fort ? 'Fortified' : u.path ? 'On the march' : u.mv > 0 ? fmtMv(u.mv) + ' of ' + ut.m + ' moves left' : 'No moves left';
      if (E.isShip(u) && ut.cap) status += ' \u00b7 cargo ' + E.cargoOf(u).filter(function (v) { return !E.isAir(v); }).length + '/' + ut.cap;
      if (ut.aircap) status += ' \u00b7 aircraft ' + E.cargoOf(u).filter(E.isAir).length + '/' + ut.aircap;
      if (ut.fuel) status += ' \u00b7 ' + (E.canRefuel(u) ? 'refuelled' : '<b style="color:' + (u.fl <= 1 ? '#ff8a70' : 'var(--gold)') + '">must land ' + (u.fl <= 1 ? 'this turn' : 'within ' + u.fl + ' turns') + '</b>');
      var ucl = E.unitClass(u.type), rng = E.rangeOf(u);
      if (multi.length > 1) h += '<div style="font-size:14px;margin-bottom:8px;padding:6px 9px;border-radius:9px;background:#28322d;border:1px solid var(--gold)"><b>' + multi.length + ' units selected.</b> Click or right-click a destination to send them all. Shift-click units to add or remove; Esc clears.</div>';
      h += '<div class="ucard"><canvas id="ucv" width="128" height="128"></canvas><div><h3>' + (u.nick ? '\u201c' + esc(u.nick) + '\u201d ' : '') + esc(E.corpsName(u)) + (u.vet ? ' <span style="color:#ffd34d">★</span>' : '') + (ucl !== 'civilian' ? ' <span style="font:600 12px var(--sans,sans-serif);color:var(--mute);text-transform:capitalize">' + ucl + (rng ? ', range ' + rng : '') + '</span>' : '') + '</h3>' +
        '<p>Attack ' + +(ut.a * E.corpsMul(u)).toFixed(1) + ' · Defence ' + +(ut.d * E.corpsMul(u)).toFixed(1) + ' · Moves ' + ut.m + (ut.civ ? ' · <span style="color:var(--gold)">unique</span>' : '') + '</p><p>Health ' + u.hp + '/10 · ' + status + '</p>' + (u.trait && R.GGT[u.trait] ? '<p style="color:var(--gold)">' + esc(R.GGT[u.trait].desc) + ' \u00b7 age ' + E.generalAge(u) + ' \u00b7 ' + (u.wins || 0) + ' battle' + (u.wins === 1 ? '' : 's') + (u.retire ? ' \u00b7 retires in about ' + Math.max(1, u.retire - E.S.turn) + ' turns' : '') + '</p>' : '') + (u.nosup ? '<p style="color:#f07a5a">Out of supply: loses 1 health a turn and cannot heal. Bring it within ' + E.SUPPLY + ' tiles of your cities, or near a Great General.</p>' : '') + xpLine(u) + '</div></div>';
      if (E.isShip(u) && u.voy) { var vg = E.voyageOf(u); if (vg.n >= 2) h += '<p class="voy" title="A ship that sails through every slice of the world\u2019s longitude and comes home to one of your cities has ' + (vg.round ? 'sailed round the world' : 'crossed the world and come back') + '.">Voyage: ' + vg.n + ' of ' + vg.of + ' slices of the world' + (vg.n >= vg.of ? ' \u00b7 <b style="color:var(--gold)">now sail home to one of your cities</b>' : '') + '</p>'; }
      h += '<div class="acts">';
      if (E.promoPending(u)) h += '<button class="btn primary" data-act="promote" title="This unit has earned a promotion">Promote \u2191</button>';
      if (ut.kind === 'diplomat' && E.opt('spy')) { var oc = E.cityAt(u.x, u.y); if (oc && oc.civ === me && !E.agentsOf(me).some(function (a) { return a.city === oc.id; })) h += '<button class="btn" data-act="counter" title="Stay in ' + esc(oc.name) + ' to catch enemy agents in nearby cities">Station as counter-agent</button>'; }
      var plk = E.pillageTarget(u); if (plk) h += '<button class="btn" data-act="pillage" title="Wreck the ' + esc(E.pillageName(plk)) + ' here: gold for you, 3 health back, and a grievance from the owner.">Pillage ' + esc(E.pillageName(plk)) + '</button>';
      if (ut.boat) { var bw = E.canBuildBoats(u); h += !bw ? '<button class="btn primary" data-act="boats" title="Build fishing boats here: ' + esc(boatText(E.tile(u.x, u.y).sp)) + '. The Work Boat is used up.">Build fishing boats</button>' : '<span style="font-size:13px;color:var(--mute)">Sail to a sea resource inside your borders to build fishing boats.</span>'; }
      if (E.isShip(u)) {
        if (E.wreckAt(u.x, u.y)) { var sb = E.salvageBlock(u); h += '<button class="btn primary" data-act="salvage"' + (sb ? ' disabled title="' + esc(sb) + '"' : ' title="Send divers down: gold, and perhaps a treasure for a museum"') + '>Salvage the wreck</button>'; }
        if (ut.a && E.unitLevel(u) >= R.MSHIP.lvl) { var mb = E.museumBlock(u); h += '<button class="btn" data-act="mship"' + (mb ? ' disabled title="' + esc(mb) + '"' : ' title="Lay this famous ship up in the harbour as a museum: +' + R.MSHIP.cul + ' culture and +' + R.MSHIP.tour + ' tourism for ever"') + '>Make a museum ship</button>'; }
      }
      if (ut.kind === 'archaeologist') { var dg = E.digAt(u.x, u.y); h += dg ? '<button class="btn primary" data-act="excavate" title="Dig up an Artifact for one of your cities with room">Excavate</button>' : '<span style="font-size:13px;color:var(--mute);align-self:center">Move onto a dig site (\u26cf on the map) to excavate \u00b7 ' + (u.digs == null ? ut.digs : u.digs) + ' digs left</span>'; }
      if (ut.kind === 'settler') { var why = E.canFound(u); h += '<button class="btn primary" data-act="found"' + (why ? ' disabled title="' + esc(why) + '"' : '') + '>Found city<kbd>B</kbd></button>'; }
      if (ut.kind === 'worker') {
        if (u.auto) h += '<button class="btn primary" data-act="stopauto">Stop automating' + (u.gentle ? ' (gentle)' : '') + '</button>';
        else if (u.roadTo) h += '<button class="btn primary" data-act="stoproad">Stop the road to ' + esc((E.cityById(u.roadTo) || {}).name || '?') + '</button>';
        else {
          var tl0 = E.tile(u.x, u.y), jobs = [tl0.road && E.knows(myCiv(), 'railroad') ? 'rail' : 'road', 'farm', 'mine'];
          ['clean', 'clear', 'transform', 'polder', 'plant', 'park', 'tunnel', 'resort', 'fortress', 'airbase'].forEach(function (k) { if (!E.canImprove(u, k)) jobs.push(k); });
          jobs.forEach(function (k) { var I = R.IMPROVE[k], why = E.canImprove(u, k); h += '<button class="btn' + (u.job === k ? ' primary' : '') + '" data-act="' + k + '"' + (why ? ' disabled title="' + esc(why) + '"' : ' title="' + esc(E.tile(u.x, u.y).ruin === k ? 'Repair the pillaged ' + I.name.toLowerCase() + ': a third of the usual time.' : I.desc) + '"') + '>' + (E.tile(u.x, u.y).ruin === k ? 'Repair ' + I.name.toLowerCase() : I.name) + (I.key ? '<kbd>' + I.key + '</kbd>' : '') + '</button>'; });
          h += '<button class="btn" data-act="auto" title="Let the worker improve your land on its own">Auto<kbd>U</kbd></button>';
          h += '<button class="btn" data-act="autogentle" title="Work on its own, but never fell forests or change land you improved yourself">Auto (leave my work)</button>';
          h += '<button class="btn" data-act="autoprefs" title="How automated workers and explorers behave">Automation settings\u2026</button>';
          h += '<button class="btn" data-act="roadto" title="Lay a road all the way to one of your cities">Road to\u2026</button>';
          if (u.job) h += '<button class="btn" data-act="stopjob">Stop work</button>';
        }
      }
      if (!E.isShip(u) && !E.isAir(u) && !u.on && E.shipWithRoom(me, u.x, u.y)) h += '<button class="btn" data-act="board">Board ship<kbd>L</kbd></button>';
      var upTo = E.upgradeOf(u), upC = E.cityAt(u.x, u.y);
      var alC = E.cityAt(u.x, u.y);
      if (alC && alC.civ === me && alC.b.airport && !E.isShip(u) && !E.isAir(u) && E.airliftTargets) { var whyA = E.canAirlift(u), tg = whyA ? [] : E.airliftTargets(u); h += '<button class="btn" data-act="airlift"' + (whyA || !tg.length ? ' disabled title="' + esc(whyA || 'You need a second city with an Airport.') + '"' : ' title="Fly this unit to another of your cities with an Airport"') + '>Airlift\u2026</button>'; }
      if (upTo && upC && upC.civ === me) { var whyU = E.canUpgrade(u); h += '<button class="btn" data-act="upgrade"' + (whyU ? ' disabled title="' + esc(whyU) + '"' : ' title="Become ' + esc(U[upTo].name) + '"') + '>Upgrade to ' + esc(U[upTo].name) + ' (' + E.upgradeCost(u) + 'g)</button>'; var upl = E.upgradePlan(me, u.type); if (upl.units.length > 1) h += '<button class="btn" data-act="upgradeall" title="Upgrade every ' + esc(U[u.type].name) + ' standing in your cities (' + upl.units.length + ' units) for ' + upl.cost + ' gold in all' + (myCiv().gold < upl.cost ? '; you can afford some of them' : '') + '">Upgrade all ' + upl.units.length + ' (' + upl.cost + 'g)</button>'; }
      if (u.on && !E.isWater(u.x, u.y)) h += '<button class="btn" data-act="unload">Disembark<kbd>L</kbd></button>';
      if (ut.kind === 'great' || ut.admiral) {
        E.greatActs(u).forEach(function (k) { var ga = E.GREAT_ACT[k]; h += '<button class="btn' + (k !== 'golden' ? ' primary' : '') + '" data-act="gp:' + k + '" title="' + esc(ga[1]) + '">' + esc(ga[0]) + '</button>'; });
      }
      if (ut.kind === 'caravan') {
        h += '<button class="btn" data-act="routes" title="Every trade route this caravan could open, best first">Find a route</button>';
        var hc = E.cityAt(u.x, u.y);
        if (hc && hc.civ === me) {
          var why2 = E.canRoute(u, hc);
          h += '<button class="btn primary" data-act="route"' + (why2 ? ' disabled title="' + esc(why2) + '"' : '') + '>Trade route</button>';
          if (B[hc.build] && B[hc.build].wonder) h += '<button class="btn" data-act="wonder">Help build ' + esc(B[hc.build].name) + '</button>';
        }
      }
      if (ut.kind === 'missionary' && u.rel != null && E.S.rels[u.rel]) {
        h += '<div style="font-size:13.5px;margin:2px 0 6px;color:var(--mute)">Preaches ' + esc(E.S.rels[u.rel].name) + ' \u00b7 ' + (u.ch || 2) + ' sermon' + ((u.ch || 2) === 1 ? '' : 's') + ' left. Stand next to a city (or in your own) to preach.</div>';
        E.spreadTargets(u).forEach(function (tc) { h += '<button class="btn primary" data-act="preach:' + tc.id + '">Preach in ' + esc(tc.name) + '</button>'; });
      }
      var giftTo = E.giftUnitTo(u);
      if (giftTo != null) h += '<button class="btn" data-act="giftunit" title="Hand these ' + esc(ut.name) + ' over to ' + esc(E.civ(giftTo).name) + ' for +' + E.unitGiftValue(u) + ' influence">Give to ' + esc(E.civ(giftTo).name) + '</button>';
      var sameTile = E.unitsAt(u.x, u.y).filter(function (v) { return v.civ === me && !v.on && E.isShip(v) === E.isShip(u); });
      if (sameTile.length > 1) h += '<button class="btn' + (group ? ' primary' : '') + '" data-act="group" title="Move every unit on this tile together">' + (group ? 'Moving as group' : 'Group move') + '<kbd>K</kbd></button>';
      h += u.sentry ? '<button class="btn" data-act="wake">Wake</button>' : '<button class="btn" data-act="sentry" title="Wait until an enemy comes near">Sentry<kbd>S</kbd></button>';
      if (u.hp < 10 && !u.heal) h += '<button class="btn" data-act="heal" title="Rest (fortified if it can) until fully healed, then wait for orders">Heal<kbd>\u21e7F</kbd></button>';
      if (ut.a > 0 && ut.kind !== 'air' && !u.guard) h += '<button class="btn" data-act="guard" title="Fortify, and wake up when enemies come near">Guard<kbd>\u21e7S</kbd></button>';
      if ((ut.kind === 'explorer' || (ut.a > 0 && ut.kind !== 'air' && ut.kind !== 'siege')) && !u.explore) h += '<button class="btn" data-act="explore" title="Explore unseen land (or sea) on its own, turn after turn">Explore<kbd>\u21e7E</kbd></button>';
      if (ut.kind === 'explorer') h += '<button class="btn" data-act="autoprefs" title="How automated workers and explorers behave">Automation settings\u2026</button>';
      if (u.explore || u.heal || u.guard) h += '<button class="btn primary" data-act="wake">Wake</button>';
      if (canUndo()) h += '<button class="btn" data-act="undo" title="Take back your moves this turn, newest first (each only if it revealed nothing and nothing happened)">Undo move' + (undoStack.length > 1 ? ' (' + undoStack.length + ')' : '') + '<kbd>Ctrl Z</kbd></button>';
      if (ut.a > 0 && ut.kind !== 'air') h += u.fort ? '<button class="btn" data-act="wake">Wake<kbd>F</kbd></button>' : '<button class="btn" data-act="fort">Fortify<kbd>F</kbd></button>';
      if (ut.kind === 'missile') h += '<button class="btn primary" data-act="launch"' + (E.nukeBanned() ? ' disabled title="The World Congress has banned nuclear weapons"' : ' title="Choose a target within ' + (ut.range || 12) + ' tiles"') + '>\u2622 Launch</button>';
      h += '<button class="btn" data-act="skip">Skip<kbd>Space</kbd></button><button class="btn" data-act="goto">Go to<kbd>G</kbd></button>' + (E.isMil(u) && !E.isShip(u) && !E.isAir(u) && (u.corps | 0) < 2 && myCiv().techs.feudalism ? (function () { var cm = E.corpsMate(u), nm = (u.corps | 0) ? 'army' : 'corps'; return '<button class="btn" data-act="corps"' + (cm.err ? ' disabled' : '') + ' title="' + esc(cm.err || 'Join the other ' + ut.name + ' here into one ' + nm + ': ' + ((u.corps | 0) ? '+55%' : '+30%') + ' strength, one unit on the map') + '">Form ' + nm + '</button>'; })() : '') + '<button class="btn" data-act="name" title="Give this unit a name of its own">Name</button><button class="btn" data-act="disband">Disband</button></div>';
      if (ut.kind === 'settler' && E.canFound(u)) h += '<div id="tileinfo" style="margin-top:6px">' + esc(E.canFound(u)) + '</div>';
      if (u.on && E.isWater(u.x, u.y)) h += '<div id="tileinfo" style="margin-top:6px">Aboard ship. Move onto a neighbouring land tile to go ashore.</div>';
      if (here.length > 1) {
        h += '<div class="stack">' + here.map(function (v) { return '<button class="chip' + (v === u ? ' on' : '') + '" data-unit="' + v.id + '">' + esc(U[v.type].name) + (v.on ? ' \u00b7 aboard' : v.job ? ' \u00b7 working' : v.fort ? ' \u00b7 F' : '') + '</button>'; }).join('') + '</div>';
      }
    } else {
      h += '<div style="font-size:14px;color:var(--mute)">' + (E.unitsOf(me).some(needsOrders) ? 'Click a unit or city. <b style="color:var(--ink)">N</b> selects the next unit.' : 'All units have orders. Press <b style="color:var(--ink)">End turn</b> when ready.') + '</div>';
    }
    h += '<div id="tileinfo"></div>';
    p.innerHTML = h;
    if (u) Render.paintUnit($('ucv'), u.type, myCiv().color);
    renderTileInfo(hover || info || (u ? [u.x, u.y] : null));
  }
  var DIG_KIND = { battle: 'a battlefield', ruins: 'the ruins of a city', camp: 'an old barbarian camp', village: 'an abandoned village', ancient: 'remains from before history' };
  function renderTileInfo(t) {
    var el = $('tileinfo'); if (!el) return;
    if (!t || !E.inb(t[0], t[1]) || !myCiv().explored[idx(t[0], t[1])]) { el.innerHTML = ''; return; }
    var tl = E.tile(t[0], t[1]), tt = R.TERRAIN[tl.t], y = E.tileYield(t[0], t[1], null, me), ow = E.tileOwner(t[0], t[1]);
    var spv = E.spSeen(tl, me), spk = spv && R.SPECIALS[spv].kind, spTxt = '';
    if (spv) {
      spTxt = ' with <b>' + R.SPECIALS[spv].name + '</b>';
      if (R.BOATS[spv] && E.isWater(t[0], t[1])) spTxt += tl.boats ? ' and fishing boats' : (ow === me ? ' <span style="color:var(--mute)">(a Work Boat could add ' + esc(boatText(spv)) + ')</span>' : '');
      if (spk !== 'food') {
        var hookd = tl.road || tl.mine || tl.farm || E.cityAt(t[0], t[1]) || E.isWater(t[0], t[1]);
        spTxt += ' <span style="color:' + (spk === 'luxury' ? '#e0a0d8' : '#9ec7ff') + '">(' + spk + (ow === me ? (hookd ? ', connected' : ', not connected: build a road or mine') : '') + ')</span>';
      }
    }
    var s = '<b>' + tt.name + '</b>' + spTxt +
      ' · <span class="y-f">' + y.f + ' food</span> <span class="y-p">' + y.p + ' shields</span> <span class="y-t">' + y.t + ' trade</span>';
    if (tt.water && tl.deep) s += ' · deep ocean';
    if (!tt.water) s += ' · move ' + tt.move + (tt.def > 1 ? ', defence +' + Math.round((tt.def - 1) * 100) + '%' : '');
    var imp = ['rail', 'farm', 'mine', 'tunnel', 'resort', 'fortress', 'airbase'].filter(function (k) { return tl[k]; }).map(function (k) { return R.IMPROVE[k].name; });
    if (tl.road && !tl.rail) imp.unshift('Road');
    if (tl.wk) imp.push('A shipwreck lies here' + (E.knows(myCiv(), R.WRECK.tech) ? ' (a ship can salvage it)' : ' (salvage needs ' + E.TECH[R.WRECK.tech].name + ')'));
    if (tl.ruin && R.IMPROVE[tl.ruin]) imp.push('Pillaged ' + R.IMPROVE[tl.ruin].name.toLowerCase() + ' (a worker can repair it quickly)');
    if (tl.river) imp.unshift('River (+1 trade, +25% defence)');
    if (imp.length) s += ' \u00b7 <b>' + imp.join(', ') + '</b>';
    var dg = E.canSeeDigs(me) && E.digAt(t[0], t[1]);
    if (dg) s += ' \u00b7 <b style="color:#e0c08a">\u26cf Dig site: ' + esc(DIG_KIND[dg.k] || 'old remains') + (dg.k !== 'ancient' ? ' (' + esc(E.yearOf(dg.t)) + ')' : '') + '</b>';
    if (tl.pol) s += ' \u00b7 <b style="color:#d9a45a">Polluted (half output)</b>';
    if (tl.camp) s += ' \u00b7 <b style="color:#ff8a70">Barbarian camp</b> (raiders come from here; clear it for gold)';
    if (tl.nw) s = '<b style="color:#ffd34d">' + esc(R.NATURAL[tl.nw].name) + '</b> \u00b7 natural wonder: ' + nwYieldText(R.NATURAL[tl.nw]) + '<br>' + s;
    if (tl.jp) s += ' \u00b7 ' + R.IMPROVE[tl.jp.k].name.toLowerCase() + ' under way';
    var rts = E.routeTiles()[E.idx(t[0], t[1])];
    if (rts) s += ' \u00b7 <span style="color:var(--gold)">Trade route ' + rts.map(function (r) { return esc(r.a.name) + '\u2013' + esc(r.b.name); }).join(', ') + '</span>';
    if (tl.dk) s += ' \u00b7 <b style="color:' + R.DISTRICTS[tl.dk].color + '">' + esc(R.DISTRICTS[tl.dk].name) + '</b>' + (E.cityById(tl.dc) ? ' of ' + esc(E.cityById(tl.dc).name) : '');
    if (tl.low && E.climateStage() >= 1) s += ' \u00b7 <span style="color:#7fc4e8">Coastal lowland: the sea reaches it at climate stage ' + E.floodStage(tl.low) + '</span>';
    if (ow >= 0) s += ' \u00b7 ' + esc(E.civ(ow).name) + ' land';
    var wt = whoTip(t[0], t[1]); if (wt && wt.indexOf('city') < 0) s += ' \u00b7 <b>' + esc(wt) + '</b>';
    el.innerHTML = s;
  }
  $('panel').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (b) { act(b.dataset.act); return; }
    var c = e.target.closest('[data-unit]'); if (c) select(E.unitById(+c.dataset.unit));
  });
  function act(a) {
    var u = sel; if (!u || inputLock || !E.unitById(u.id)) return;
    if (a === 'found') {
      var r = E.foundCity(u); if (r.err) { toast(r.err, 'alert'); return; }
      sel = null; afterAction();
      var nc = E.cityAt(u.x, u.y);
      if (nc) {
        var tp = startFromTemplate(nc);
        nc.pick = 0; nc.justFounded = 1; nc.tplStart = tp ? tp.name : null;
        if (tp) toast(nc.name + ' starts with your \u201c' + tp.name + '\u201d template: ' + E.itemName(nc.build) + (nc.queue.length ? ', then ' + nc.queue.length + ' more' : '') + '.', 'good', { x: nc.x, y: nc.y, city: nc.id });
        openCity(nc);
      }
      return;
    }
    if (a === 'fort') { u.fort = 1; u.path = null; afterAction(); return; }
    if (a === 'wake') { u.fort = 0; u.sentry = 0; u.heal = 0; u.guard = 0; u.explore = 0; renderPanel(); return; }
    if (a === 'heal') { if (u.hp >= 10) { toast('This unit is already at full strength.'); return; } u.heal = 1; u.fort = 1; u.sentry = 0; u.path = null; u.explore = 0; afterAction(); return; }
    if (a === 'guard') { if (!U[u.type].a) return; u.guard = 1; u.fort = 1; u.sentry = 0; u.path = null; u.explore = 0; afterAction(); return; }
    if (a === 'explore') { u.explore = 1; u.fort = 0; u.sentry = 0; u.heal = 0; u.guard = 0; E.exploreStep(u); updateVis(); if (!u.explore) toast('Nothing left to explore that this unit can reach.'); afterAction(); return; }
    if (a === 'undo') { undoMove(); return; }
    if (a === 'skip') { skipped[u.id] = 1; nextUnit(); return; }
    if (R.IMPROVE[a]) { var j = E.startJob(u, a); if (j.err) { toast(j.err, 'alert'); return; } afterAction(); return; }
    if (a.indexOf('preach:') === 0) {
      var pc = E.cityById(+a.slice(7)), pr = pc ? E.spreadReligion(u, pc) : { err: 'No city.' };
      if (pr.err) toast(pr.err, 'alert'); else toast(pr.converted ? pc.name + ' now follows ' + pr.name + '!' : 'Your preaching moves the people of ' + pc.name + ' toward ' + pr.name + '.', 'good');
      if (!E.unitById(u.id)) sel = null; flushEvents(); renderTop(); afterAction(); return;
    }
    if (a === 'promote') { promoModal(u); return; }
    if (a === 'gp:found') { foundModal(u); return; }
    if (a === 'gp:enhance') { enhanceModal(u); return; }
    if (a === 'gp:spread') {
      var tg = E.spreadTargets(u);
      if (tg.length === 1) { var sr = E.spreadReligion(u, tg[0]); toast(sr.err || (sr.converted ? tg[0].name + ' now follows ' + sr.name + '!' : 'The prophet preaches in ' + tg[0].name + '.'), sr.err ? 'alert' : 'good'); sel = null; afterAction(); return; }
      showModal('Where should the prophet preach?', '<div class="go">' + tg.map(function (k) { return '<button class="btn" data-sp="' + k.id + '">' + esc(k.name) + '</button>'; }).join('') + '</div>');
      $('mbody').querySelectorAll('[data-sp]').forEach(function (b) { b.onclick = function () { var k = E.cityById(+b.dataset.sp), sr2 = E.spreadReligion(u, k); closeModal(); toast(sr2.err || k.name + (sr2.converted ? ' now follows ' + sr2.name + '!' : ' hears the prophet.'), sr2.err ? 'alert' : 'good'); sel = null; afterAction(); }; });
      return;
    }
    if (a.indexOf('gp:') === 0) { var gr = E.greatAct(u, a.slice(3)); if (gr.err) { toast(gr.err, 'alert'); return; } toast(gr.text, 'good'); sel = null; flushEvents(); renderTop(); afterAction(); return; }
    if (a === 'airlift') {
      var tg2 = E.airliftTargets(u);
      showModal('Airlift ' + unitName(u), '<p style="margin-top:0">Fly to one of your cities with an Airport. The unit cannot move again this turn.</p>' + tg2.map(function (c) { return '<button class="btn" style="margin:3px" data-alto="' + c.id + '">' + esc(c.name) + ' <span style="color:var(--mute)">(' + E.dist(c.x, c.y, u.x, u.y) + ' tiles)</span></button>'; }).join(''));
      $('mbody').querySelectorAll('[data-alto]').forEach(function (b) { b.onclick = function () { var r0 = E.airlift(u, +b.dataset.alto); closeModal(); if (r0.err) { toast(r0.err, 'alert'); return; } Sound.play('move'); toast(unitName(u) + ' flew from ' + r0.from + ' to ' + r0.to + '.', 'good'); centerOn(u.x, u.y); updateVis(); renderPanel(); dirty = true; }; });
      return;
    }
    if (a === 'upgradeall') { var ua = E.upgradeAll(me, u.type); if (ua.err) { toast(ua.err, 'alert'); return; } toast('Upgraded ' + ua.n + (ua.n < ua.of ? ' of ' + ua.of : '') + ' units to ' + U[ua.to].name + ' for ' + ua.cost + ' gold' + (ua.n < ua.of ? ' (the gold ran out)' : '') + '.', 'good'); renderTop(); afterAction(); return; }
    if (a === 'upgrade') { var ug = E.upgrade(u); if (ug.err) { toast(ug.err, 'alert'); return; } toast('Upgraded to ' + U[ug.to].name + ' for ' + ug.cost + ' gold.', 'good'); renderTop(); afterAction(); return; }
    if (a === 'auto') { if (U[u.type].kind !== 'worker') return; u.auto = 1; u.gentle = 0; u.job = null; u.roadTo = null; AI.workerTurn(u); afterAction(); return; }
    if (a === 'autoprefs') { openAutoPrefs(); return; }
    if (a === 'stopauto') { u.auto = 0; u.gentle = 0; u.wt = null; renderPanel(); return; }
    if (a === 'stopjob') { u.job = null; renderPanel(); return; }
    if (a === 'sentry') { u.sentry = 1; u.fort = 0; u.heal = 0; u.guard = 0; u.explore = 0; u.path = null; afterAction(); return; }
    if (a === 'group') { group = !group; renderPanel(); return; }
    if (a === 'route') { var rr = E.establishRoute(u, E.cityAt(u.x, u.y)); if (rr.err) { toast(rr.err, 'alert'); return; } sel = null; afterAction(); return; }
    if (a === 'wonder') { var hw = E.helpWonder(u, E.cityAt(u.x, u.y)); if (hw.err) { toast(hw.err, 'alert'); return; } sel = null; afterAction(); return; }
    if (a === 'board') { var bd = E.board(u); if (bd.err) { toast(bd.err, 'alert'); return; } toast(U[u.type].name + ' boarded the ' + U[bd.ship.type].name + '.'); afterAction(); return; }
    if (a === 'unload') { var ud = E.unload(u); if (ud.err) { toast(ud.err, 'alert'); return; } renderPanel(); dirty = true; return; }
    if (a === 'goto') { gotoMode = true; toast('Choose a destination on the map.'); return; }
    if (a === 'counter') {
      var occ = E.cityAt(u.x, u.y), sr = occ && E.stationAgent(u, occ); if (!sr || sr.err) { toast(sr ? sr.err : 'Go to one of your cities.', 'alert'); return; }
      toast(sr.text, 'good'); sel = null; afterAction(); return;
    }
    if (a === 'salvage') { var sv = E.salvage(u); if (sv.err) { toast(sv.err, 'alert'); return; } flushEvents(); renderTop(); dirty = miniDirty = true; renderPanel(); return; }
    if (a === 'mship') { var mr = E.museumShip(u); if (mr.err) { toast(mr.err, 'alert'); return; } sel = null; flushEvents(); renderTop(); dirty = true; afterAction(); return; }
    if (a === 'pillage') {
      var pr = E.pillage(u); if (pr.err) { toast(pr.err, 'alert'); return; }
      if (window.Sound) Sound.play('combat');
      toast('Pillaged the ' + E.pillageName(pr.k) + ': +' + pr.gold + ' gold.', 'good'); flushEvents(); renderTop(); dirty = miniDirty = true; renderPanel(); return;
    }
    if (a === 'boats') {
      var br = E.buildBoats(u); if (br.err) { toast(br.err, 'alert'); return; }
      flushEvents(); sel = null; dirty = miniDirty = true; afterAction(); return;
    }
    if (a === 'excavate') {
      var xr = E.excavate(u); if (xr.err) { toast(xr.err, 'alert'); return; }
      flushEvents(); if (!E.unitById(u.id)) sel = null; afterAction(); return;
    }
    if (a === 'giftunit') {
      var gto = E.giftUnitTo(u); if (gto == null) return;
      var gcs = E.civ(gto);
      showModal('Give to ' + gcs.name + '?', '<p style="font-size:17px">Hand these ' + esc(U[u.type].name) + ' over to ' + esc(gcs.name) + '? They will defend the city-state, and you gain <b>+' + E.unitGiftValue(u) + ' influence</b>.</p><div class="go"><button class="btn primary" id="gok">Give them</button><button class="btn" data-close>Keep them</button></div>');
      $('gok').onclick = function () { var gr = E.giftUnit(u); closeModal(); if (gr.err) { toast(gr.err, 'alert'); return; } toast(gcs.name + ' accepts your gift (+' + gr.inf + ' influence).', 'good'); sel = null; afterAction(); };
      return;
    }
    if (a === 'autogentle') { if (U[u.type].kind !== 'worker') return; u.auto = 1; u.gentle = 1; u.job = null; u.roadTo = null; AI.workerTurn(u); afterAction(); return; }
    if (a === 'roadto') { pickRoadTo(u); return; }
    if (a === 'stoproad') { u.roadTo = null; renderPanel(); return; }
    if (a === 'routes') { openRoutes(u); return; }
    if (a === 'name') { renameThing('unit', u); return; }
    if (a === 'launch') { nukeAim = u; dirty = true; toast('Choose the target: any tile within ' + (U[u.type].range || 12) + ' tiles (inside the ring). Esc calls it off.', 'alert'); return; }
    if (a === 'corps') { var rc = E.formCorps(u); if (rc.err) toast(rc.err, 'bad'); else { Sound.play('promote'); toast(E.corpsName(u) + ' formed: ' + (u.corps === 2 ? '+55%' : '+30%') + ' strength.', 'good'); } flushEvents(); dirty = true; renderPanel(); return; }
    if (a === 'disband') {
      var dw = [];
      if ((u.pr || []).length) dw.push('its promotions (' + u.pr.map(function (p) { return R.PROMOS[p].name; }).join(', ') + ')');
      if (u.xp) dw.push(u.xp + ' experience');
      if (E.upgradeOf(u)) dw.push('the chance to upgrade it to ' + U[E.upgradeOf(u)].name + ' for ' + E.upgradeCost(u) + ' gold');
      if (U[u.type].cost) dw.push('the ' + U[u.type].cost + ' shields it cost');
      showModal('Disband unit?', '<p style="font-size:17px">Disband ' + (u.nick ? '\u201c' + esc(u.nick) + '\u201d, ' : '') + 'these ' + esc(U[u.type].name) + '? This cannot be undone.' + (dw.length ? '</p><p style="font-size:15px;color:#f0b050">You would lose ' + esc(dw.join(', ')) + '.' : '') + '</p><div class="go"><button class="btn primary" id="dok">Disband</button><button class="btn" data-close>Keep</button></div>');
      $('dok').onclick = function () { E.removeUnit(u); sel = null; closeModal(); afterAction(); };
    }
  }

  function unitBlurb(id) {
    var u = U[id];
    if (u.kind === 'settler') return 'Founds a new city (−1 pop)';
    var t = u.civ ? 'Unique to the ' + u.civ + '. ' : '';
    if (u.kind === 'worker') return t + 'Builds roads, farms and mines' + (u.work ? ' twice as fast, and transforms terrain' : '');
    if (u.kind === 'caravan') return t + 'Opens trade routes and helps build wonders · Moves ' + u.m;
    if (u.kind === 'explorer') return t + 'Moves 3 through any terrain to scout';
    if (u.boat) return 'Builds fishing boats on a sea resource in your borders (used up) · Moves ' + u.m;
    if (u.kind === 'archaeologist') return 'Excavates dig sites for Artifacts (' + u.digs + ' digs) · Moves ' + u.m;
    if (u.kind === 'diplomat') return t + (u.spy ? 'Spy: ' : '') + 'Embassies, stealing technology, sabotage, revolts · Moves ' + u.m;
    t += 'Attack ' + u.a + ' · Defence ' + u.d + ' · Moves ' + u.m;
    if (u.cap) t += ' · carries ' + u.cap;
    if (u.aircap) t += ' · carries ' + u.aircap + ' aircraft';
    if (u.fuel) t += ' · must land every ' + (u.fuel > 1 ? u.fuel + ' turns' : 'turn');
    if (u.amphibious) t += ' · attacks from ships';
    if (u.anti) t += ' · ×2 vs horse';
    if (u.a2a) t += ' · shoots down aircraft';
    if (u.antiAir) t += ' · ×' + u.antiAir + ' vs aircraft';
    if (u.allTerrain) t += ' · any terrain costs 1';
    if (u.ignoreWalls) t += ' · ignores walls';
    return t;
  }
  function openDiplomat(u, c) {
    var o = E.civ(c.civ), opts = E.diploOptions(u, c), spy = U[u.type].spy, war = E.atWar(me, c.civ);
    var lbl = { embassy: ['Establish embassy', 'See their treasury, technologies and spaceship. ' + (spy ? 'Your spy stays.' : 'Uses up the diplomat.')],
      steal: ['Steal technology', 'Take one technology they know and you lack. Once per city.'],
      sabotage: ['Sabotage', 'Destroy a building or the city\u2019s production.'],
      incite: ['Incite a revolt', 'The city and its garrison join you for ' + E.inciteCost(c, me) + ' gold (you have ' + myCiv().gold + ').'],
      station: ['Station as an agent', 'Stay undercover in ' + c.name + ' and run longer missions from the Espionage screen: steal technology, sabotage, stir unrest, rig Congress votes.'] };
    var h = '<p style="font-size:16px;margin-top:0">Your ' + esc(U[u.type].name) + ' has reached ' + esc(c.name) + ' of the ' + esc(o.name) + '.' + (war ? '' : ' <span style="color:#f0b050">You are at peace: anything but an embassy will anger them and may start a war.</span>') + '</p><div class="opts">';
    opts.forEach(function (k) { h += '<button class="opt" data-dip="' + k + '"' + (k === 'incite' && myCiv().gold < E.inciteCost(c, me) ? ' disabled' : '') + '><span>' + lbl[k][0] + '<small>' + esc(lbl[k][1]) + '</small></span></button>'; });
    h += '</div><div class="go"><button class="btn" data-close>Cancel</button></div>';
    showModal('Diplomat at ' + c.name, h);
    $('mbody').querySelectorAll('[data-dip]').forEach(function (b) {
      b.onclick = function () {
        var r = E.diploAction(u, c, b.dataset.dip);
        closeModal();
        if (r.err) toast(r.err, 'alert'); else toast(r.text, r.ok ? 'good' : 'alert');
        if (!E.unitById(u.id)) sel = null;
        flushEvents(); afterAction();
      };
    });
  }
  function shipLine(o) {
    var sp = o.ship; if (!sp) return '';
    if (sp.lost) return 'Spaceship lost';
    if (sp.launched) return 'Spaceship in flight, arrives ' + E.yearOf(sp.arrive);
    return 'Building a spaceship: ' + sp.s + ' structurals, ' + sp.c + ' components, ' + sp.m + ' modules';
  }


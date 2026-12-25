  function dealText(d) {
    var p = [];
    if (d.tech) p.push(E.TECH[d.tech].name); if (d.res) p.push(R.SPECIALS[d.res].name); if (d.gold) p.push(d.gold + ' gold'); if (d.gpt) p.push(d.gpt + ' gold a turn'); if (d.map) p.push('a world map');
    return p.length ? p.join(', ') : 'nothing';
  }
  /* ---------- talking to another leader ---------- */
  function openTalk(o) {
    if (o.cs) { openCS(o); return; }
    var msg = '', histOpen = false, preset = null, firstDraw = true;
    function techOpts(list) { return '<option value="">Nothing</option>' + list.map(function (t) { return '<option value="' + t + '">' + esc(E.TECH[t].name) + '</option>'; }).join(''); }
    function resOpts(list) { return '<option value="">No resource</option>' + list.map(function (r) { return '<option value="' + r + '">' + esc(R.SPECIALS[r].name) + ' (' + R.SPECIALS[r].kind + ')</option>'; }).join(''); }
    function gptOpts(lbl) { return '<option value="0">' + lbl + ': nothing</option>' + R.DEALS.gpt.map(function (g) { return '<option value="' + g + '">' + lbl + ' ' + g + '/turn</option>'; }).join(''); }
    function goldOpts(max) { return [0, 25, 50, 100, 200, 400].filter(function (g) { return g <= max; }).map(function (g) { return '<option value="' + g + '">' + g + ' gold</option>'; }).join(''); }
    function render() {
      var c = myCiv(), war = E.atWar(me, o.id), ally = E.allied(me, o.id);
      var mine = E.techsOnlyA(me, o.id), theirs = E.techsOnlyA(o.id, me);
      var rMine = E.resOnlyA(me, o.id), rTheirs = E.resOnlyA(o.id, me);
      var h = '<div class="talkhead"><canvas id="tPortrait" width="96" height="96"></canvas><div><div class="row" style="font-size:16px"><span>' + esc(E.leaderTitle(o)) + ' of the ' + esc(E.realmName(o.id)) + ' \u00b7 ' + esc(E.govOf(o).name) + '</span><span>' + mood2(E.att(o.id, me)) + '</span></div>' +
        '<p class="greet">\u201c' + esc(greeting(o)) + '\u201d</p>' + (o.motto ? '<div style="font-size:13px;color:var(--mute);display:flex;gap:6px;align-items:center"><canvas id="tFlag" width="44" height="28" style="width:22px;height:14px"></canvas><i>\u201c' + esc(o.motto) + '\u201d</i></div>' : '') + '</div></div>';
      var dbl = E.doubleOf(me, o.id);
      if (dbl) h += '<div class="picknote" style="font-size:14px">Our double agent ' + esc(dbl.name) + ' reports: they are researching <b>' + esc(o.research ? E.TECH[o.research].name : 'nothing') + '</b> and hold <b>' + Math.floor(o.gold) + '</b> gold. Their spies against us fail more often. (' + (dbl.until - E.S.turn) + ' more turns, unless found out.)</div>';
      var vas = o.master === me, mymaster = c.master === o.id;
      h += '<p style="color:var(--mute);margin:4px 0 0;font-size:14px">' + (war ? 'You are at war.' : vas ? 'They are your vassal: they pay you ' + E.tributeOf(o.id) + ' gold a turn and fight your wars.' : mymaster ? 'You are their vassal: you pay them ' + E.tributeOf(me) + ' gold a turn and fight their wars.' : ally ? 'You are allies: each will be asked to join the other\u2019s wars.' : 'You are at peace.') + (E.masterOf(o.id) != null && !vas ? ' They are vassals of the ' + esc(E.civ(o.master).name) + '.' : '') + ' They have ' + o.gold + ' gold and know ' + theirs.length + ' technolog' + (theirs.length === 1 ? 'y' : 'ies') + ' you lack.' + (E.nukesOf(o.id) || E.nukesOf(me) ? ' <b style="color:#ffb070">\u2622 Nuclear missiles: they have ' + E.nukesOf(o.id) + ', you have ' + E.nukesOf(me) + '.</b>' + (E.nukesOf(me) && !E.nukesOf(o.id) ? ' They are much less willing to cross you.' : '') : '') + '</p>';
      if (msg) h += '<p style="font-size:15.5px;margin:10px 0 0;padding:8px 12px;border-radius:10px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>';
      h += opinionHtml(o);
      if (E.embargoed(me, o.id)) h += '<p style="margin:8px 0 0;font-size:14px;color:#f0b050">A World Congress embargo is in force: no technologies or resources can change hands with them.</p>';
      if (!war) {
        h += '<div class="lbl">Exchange</div><div class="talk"><label>You give <select id="tGiveT">' + techOpts(mine) + '</select> <select id="tGiveR">' + resOpts(rMine) + '</select> <select id="tGiveG">' + goldOpts(c.gold) + '</select></label>' +
          '<label>You ask for <select id="tGetT">' + techOpts(theirs) + '</select> <select id="tGetR">' + resOpts(rTheirs) + '</select> <select id="tGetG">' + goldOpts(o.gold) + '</select></label>' +
          '<label>Gold every turn <select id="tGiveP">' + gptOpts('you pay') + '</select> <select id="tGetP">' + gptOpts('they pay') + '</select></label>' +
          '<label>World maps <span style="white-space:nowrap"><input type="checkbox" id="tGiveM"> give yours <small style="color:var(--mute)">(' + E.mapGain(me, o.id) + ' tiles new to them)</small></span> <span style="white-space:nowrap"><input type="checkbox" id="tGetM"> get theirs <small style="color:var(--mute)">(' + E.mapGain(o.id, me) + ' tiles new to you)</small></span></label>' +
          '<div style="font-size:12.5px;color:var(--mute)">Resources are shared for ' + R.RES_TRADE_TURNS + ' turns; the giver keeps theirs. Gold every turn runs for ' + R.DEALS.turns + ' turns.</div>' +
          '<div class="go" style="margin-top:6px"><button class="btn primary" id="tProp">Propose exchange</button><button class="btn" id="tGift" title="Give what is in the first line and ask nothing back">Give as a gift</button><button class="btn" id="tBal" title="Fill in a deal this leader would accept, changing as little as possible">What would they accept?</button></div></div>';
        h += '<div class="lbl">Relations</div><div class="go" style="margin-top:0">' +
          (vas ? '<button class="btn" id="tRelease" title="Set them free; they will remember it kindly">Release from vassalage</button>' : mymaster ? '<button class="btn" id="tIndep" title="Stop paying tribute. They may go to war to keep you.">Declare independence</button>' :
          (ally ? '<button class="btn" id="tUnally">End alliance</button>' : '<button class="btn" id="tAlly">Propose alliance</button>') +
          '<button class="btn" id="tTrib">Demand tribute</button><button class="btn" id="tWar">Declare war</button>') + '</div>';
        if (E.opt('borders') && !o.cs) {
          var obOpen = E.hasOB(me, o.id), obFree = !obOpen && E.bordersOpen(me, o.id);
          h += '<div class="lbl">Borders</div><div class="row" style="font-size:14.5px;align-items:center;margin-top:0"><span>' + (obOpen ? 'Open borders: ' + E.obLeft(me, o.id) + ' turns left. Your units may cross each other\u2019s land.' : obFree ? 'Your units may cross each other\u2019s land (' + (ally ? 'allies' : 'vassal ties') + ').' : 'Closed: neither side\u2019s units may enter the other\u2019s land (except diplomats, explorers, caravans, missionaries and Great People).') + '</span>' +
            (obOpen ? '<button class="btn" id="tOBx" style="min-height:32px" title="Close the borders now. Their units leave your land, and they will not be pleased.">Close borders</button>' : obFree ? '' : '<button class="btn" id="tOB" style="min-height:32px">Propose open borders (' + R.OB.turns + ' turns)</button>') + '</div>';
        }
        if (!o.cs) {
          var pact = E.pactsOf(me).filter(function (p) { return p.a === o.id || p.b === o.id; })[0], ally0 = E.allied(me, o.id);
          h += '<div class="lbl">Defensive pact</div><div class="row" style="font-size:14.5px;align-items:center;margin-top:0"><span>' + (pact ? 'Pact in force: ' + (pact.until - E.S.turn) + ' turns left. If either of you is attacked, the other comes to their defence.' : ally0 ? 'Your alliance already covers defence.' : 'A pact for ' + R.PACT.turns + ' turns: each side defends the other if attacked, and nothing more.') + '</span>' +
            (pact ? '<button class="btn" id="tPactX" style="min-height:32px" title="Ending it early will anger them">End the pact</button>' : ally0 ? '' : '<button class="btn" id="tPact" style="min-height:32px">Propose a defensive pact</button>') + '</div>';
          var nap = E.napWith(me, o.id);
          h += loanTalkHtml(o);
          if (!E.atWar(me, o.id)) h += '<div class="lbl">Non-aggression pact</div><div class="row" style="font-size:14.5px;align-items:center;margin-top:0"><span>' + (nap ? 'In force for ' + (myCiv().nap[o.id] - E.S.turn) + ' more turns. Declaring war would break it, and every nation would think less of you.' : 'A promise for ' + R.NAP.turns + ' turns that neither of you will attack the other. Breaking it costs you the trust of the world.') + '</span>' + (nap || ally0 ? '' : '<button class="btn" id="tNap" style="min-height:32px">Propose a non-aggression pact</button>') + '</div>';
          var dzA = E.dmzOf(me, o.id), dzB = E.dmzOf(o.id, me);
          if (dzA) h += '<p style="font-size:14px;margin:6px 0 0">\u{1F6E1} Demilitarized border: the ' + esc(o.name) + ' must keep their armies ' + R.DMZ.range + '+ tiles from your cities for ' + (dzA.until - E.S.turn) + ' more turns' + (E.dmzIntruders(dzA).length >= R.DMZ.units ? ' \u2014 <b style="color:#ff9f80">their troops are inside the zone now</b>' : '') + '.</p>';
          if (dzB) h += '<p style="font-size:14px;margin:6px 0 0">\u{1F6E1} Demilitarized border: you must keep your armies ' + R.DMZ.range + '+ tiles from their cities for ' + (dzB.until - E.S.turn) + ' more turns' + (E.dmzIntruders(dzB).length >= R.DMZ.units ? ' \u2014 <b style="color:#ff9f80">your troops are inside the zone now</b>' : '') + '.</p>';
          var cov = E.coalitionVs();
          if (cov === o.id) h += '<p style="font-size:14px;color:#ffb070;margin:6px 0 0">A coalition of nations has formed against the ' + esc(o.name) + (E.inCoalition(me) ? ', and you are part of it.' : '.') + '</p>';
          else if (cov != null && E.inCoalition(o.id)) h += '<p style="font-size:14px;color:var(--mute);margin:6px 0 0">The ' + esc(o.name) + ' belong to the coalition against the ' + esc(cov === me ? 'you' : E.civ(cov).name) + '.</p>';
        }
        var rc = Math.max(E.researchCost(me), E.researchCost(o.id)), myDeals = E.dealsOf(me).filter(function (d) { return d.a === o.id || d.b === o.id; });
        h += '<div class="lbl">Agreements</div><div class="go" style="margin-top:0"><button class="btn" id="tRes"' + (c.gold < rc || myDeals.some(function (d) { return d.k === 'research'; }) ? ' disabled' : '') + ' title="Each side pays ' + rc + ' gold; in ' + R.DEALS.research.turns + ' turns each learns a technology">Research agreement (' + rc + ' gold each)</button></div>' +
          (myDeals.length ? '<div style="font-size:14px;margin-top:6px">' + myDeals.map(function (d) {
            var txt = d.k === 'research' ? 'Research agreement: both learn a technology in ' + (d.until - E.S.turn) + ' turns' : (d.a === me ? 'You pay them ' : 'They pay you ') + d.amt + ' gold a turn for ' + (d.until - E.S.turn) + ' more turns';
            return '<div class="row"><span>' + txt + '</span><button class="btn" data-cancel="' + d.id + '" style="min-height:30px" title="Ending a deal early angers them">Cancel</button></div>';
          }).join('') + '</div>' : '');
      } else {
        var sb = E.surrenderBlock(me, o.id);
        var myTerms = E.peaceTerms(me, o.id), wp = E.warPoints(me, o.id), tl = E.tallyOf(me, o.id);
        h += '<p style="font-size:14px;margin:6px 0 0"><b>War score: ' + (wp > 0 ? '+' : '') + wp + '</b> <span style="color:var(--mute)">(battles won ' + (tl.w[me] || 0) + '\u2013' + (tl.w[o.id] || 0) + ', cities taken ' + (tl.c[me] || 0) + '\u2013' + (tl.c[o.id] || 0) + '). With ' + RULES.TERMS.min + ' or more you can set terms.</span></p>';
        h += '<p style="font-size:13.5px;color:var(--mute);margin:6px 0 0">War weariness: yours ' + Math.round(E.weary(me, o.id)) + ', theirs ' + Math.round(E.weary(o.id, me)) + '. ' + (myTerms ? 'You are winning: you can demand ' + esc(E.termText(myTerms).replace(/^giving up /, '')) + '.' : E.peaceTerms(o.id, me) ? 'They are winning and will want terms.' : 'Neither side is clearly winning.') + '</p>';
        h += '<div class="go">' + (myTerms ? '<button class="btn primary" id="tTerms">Set your terms of peace</button>' : '') + '<button class="btn' + (myTerms ? '' : ' primary') + '" id="tPeace">Propose peace</button><button class="btn" id="tSurr"' + (sb ? ' disabled title="' + esc(sb) + '"' : ' title="They become your vassal: tribute every turn, and they fight your wars"') + '>Demand surrender</button></div>' +
          (sb ? '<p style="font-size:13px;color:var(--mute);margin:6px 0 0">Surrender: ' + esc(sb) + '</p>' : '');
      }
      h += '<details style="margin-top:12px"' + (histOpen ? ' open' : '') + ' id="tHistD"><summary style="cursor:pointer;font-weight:700">History between you</summary>' + historyHtml(o) + '</details>';
      $('mtitle').textContent = 'Talks with the ' + o.name; $('mbody').innerHTML = explainHtml('Talks') + h;
      if ($('tHistD')) $('tHistD').ontoggle = function () { histOpen = this.open; };
      var fcv = $('tFlag'); if (fcv) { var fx0 = fcv.getContext('2d'); fx0.scale(2, 2); Render.drawFlag(fx0, 0, 0, 22, 14, o.fl, o.color); }
      var pc = $('tPortrait'); if (pc) { pc.width = 288; pc.height = 288; Render.liveLeader(pc, o.name, o.color, E.eraOf(o), E.atWar(me, o.id) ? 'war' : leaderMood(o), { talk: firstDraw ? 2000 : msg ? 1300 : 0 }); firstDraw = false; }
      function val(id) { var e = $(id); return e ? e.value : ''; }
      function chk(id) { var e = $(id); return e && e.checked ? 1 : 0; }
      if ($('tProp')) $('tProp').onclick = function () {
        var give = { tech: val('tGiveT'), res: val('tGiveR'), gold: +val('tGiveG') || 0, gpt: +val('tGiveP') || 0, map: chk('tGiveM') }, get = { tech: val('tGetT'), res: val('tGetR'), gold: +val('tGetG') || 0, gpt: +val('tGetP') || 0, map: chk('tGetM') };
        if (!give.tech && !give.gold && !give.res && !give.gpt && !give.map && !get.tech && !get.gold && !get.res && !get.gpt && !get.map) { msg = 'Choose something to give or ask for.'; render(); return; }
        if (E.embargoed(me, o.id) && (give.tech || give.res || get.tech || get.res)) { msg = 'The embargo forbids trading technologies or resources with them. Gold is still allowed.'; render(); return; }
        if (AI.considerTrade(o, me, give, get)) {
          if (give.tech) E.giveTech(me, o.id, give.tech); if (get.tech) E.giveTech(o.id, me, get.tech);
          if (give.res) E.giveRes(me, o.id, give.res); if (get.res) E.giveRes(o.id, me, get.res);
          E.giveGold(me, o.id, give.gold); E.giveGold(o.id, me, get.gold);
          var mapN = 0; if (give.map) E.shareMap(me, o.id); if (get.map) { mapN = E.shareMap(o.id, me); dirty = miniDirty = true; }
          if (give.gpt) E.addDeal({ a: me, b: o.id, k: 'gpt', amt: give.gpt, until: E.S.turn + R.DEALS.turns });
          if (get.gpt) E.addDeal({ a: o.id, b: me, k: 'gpt', amt: get.gpt, until: E.S.turn + R.DEALS.turns });
          E.histAdd(me, o.id, 'Trade: you gave ' + dealText(give) + ' for ' + dealText(get) + '.', 'deal');
          E.adjAtt(o.id, me, 5); msg = esc(o.leader) + ' agrees.' + (get.tech ? ' Your scholars learn ' + esc(E.TECH[get.tech].name) + '.' : '') + (get.map ? ' Their map shows you ' + mapN + ' new tiles.' : '');
          renderTop();
        } else {
          var co = AI.counterOffer(o, me, give, get);
          if (co) {
            preset = co;
            msg = esc(o.leader) + ' declines, but makes a counter-offer: you give <b>' + esc(dealText(co.give) || 'nothing') + '</b> for <b>' + esc(dealText(co.ask) || 'nothing') + '</b>.' +
              ' <button class="btn primary" id="tCoAcc" style="min-height:30px">Accept the counter-offer</button>';
          } else msg = esc(o.leader) + ' declines, and has no counter-offer. Ask for something smaller, or improve relations first.';
        }
        render();
        if ($('tCoAcc')) $('tCoAcc').onclick = function () { $('tProp').click(); };
      };
      if (preset) { if ($('tGiveM')) $('tGiveM').checked = !!preset.give.map; if ($('tGetM')) $('tGetM').checked = !!preset.ask.map; }
      if (preset) { [['tGiveT', preset.give.tech], ['tGiveR', preset.give.res], ['tGiveG', preset.give.gold], ['tGiveP', preset.give.gpt], ['tGetT', preset.ask.tech], ['tGetR', preset.ask.res], ['tGetG', preset.ask.gold], ['tGetP', preset.ask.gpt]].forEach(function (q) { var el = $(q[0]); if (el && q[1] != null && q[1] !== '' && q[1] !== 0) el.value = String(q[1]); }); preset = null; }
      if ($('tBal')) $('tBal').onclick = function () {
        var give = { tech: val('tGiveT'), res: val('tGiveR'), gold: +val('tGiveG') || 0, gpt: +val('tGiveP') || 0, map: chk('tGiveM') }, get = { tech: val('tGetT'), res: val('tGetR'), gold: +val('tGetG') || 0, gpt: +val('tGetP') || 0, map: chk('tGetM') };
        if (!give.tech && !give.res && !give.gold && !give.gpt && !give.map && !get.tech && !get.res && !get.gold && !get.gpt && !get.map) { msg = 'Choose something to offer or to ask for first, then press this to see what ' + esc(o.leader) + ' would want for it.'; render(); return; }
        var b = AI.balanceDeal(o, me, give, get);
        if (!b) { msg = esc(o.leader) + ' would not take any deal for that: ask for something smaller, or improve relations first.'; render(); return; }
        if (!b.ask.tech && !b.ask.gold && !b.ask.res && !b.ask.gpt && !b.ask.map && !(get.tech || get.gold || get.res || get.gpt || get.map)) { msg = esc(o.leader) + ' would gladly accept that as a gift, but has nothing to give back for it.'; preset = b; render(); return; }
        preset = b; msg = esc(o.leader) + ' would accept this. Press Propose exchange to make the deal.'; render();
      };
      if ($('tGift')) $('tGift').onclick = function () {
        var t = val('tGiveT'), g = +val('tGiveG') || 0, rg = val('tGiveR');
        if (!t && !g && !rg) { msg = 'Pick a technology, resource or gold to give in the first line.'; render(); return; }
        if ((t || rg) && E.embargoed(me, o.id)) { msg = 'The embargo forbids giving them technologies or resources.'; render(); return; }
        if (t) { E.giveTech(me, o.id, t); E.adjAtt(o.id, me, 15); }
        if (rg) { E.giveRes(me, o.id, rg); E.adjAtt(o.id, me, 10); }
        if (g) { E.giveGold(me, o.id, g); E.adjAtt(o.id, me, Math.min(25, Math.round(g / 5))); }
        E.histAdd(me, o.id, 'You gave them ' + dealText({ tech: t, res: rg, gold: g }) + ' as a gift.', 'deal');
        msg = esc(o.leader) + ' gratefully accepts your gift.'; renderTop(); render();
      };
      if ($('tPact')) $('tPact').onclick = function () {
        if (AI.considerPact(o, me)) { E.signPact(me, o.id); flushEvents(); msg = esc(o.leader) + ' agrees: for ' + R.PACT.turns + ' turns, an attack on one of you is an attack on both.'; }
        else msg = esc(o.leader) + ' sees no need for a pact' + (E.att(o.id, me) < 12 ? ' with you, yet.' : ': they fear no one enough to promise you their army.');
        render();
      };
      $('mbody').querySelectorAll('[data-lend]').forEach(function (b) { b.onclick = function () {
        var wid = +b.dataset.lend, w = (E.S.works || []).filter(function (x) { return x.id === wid; })[0];
        var ok = w && (o.human || E.att(o.id, me) >= -5) && o.gold >= E.loanFee(w) + 40;
        if (!ok) { msg = esc(o.leader) + ' declines: \u201cWe cannot spare the gold for it now.\u201d'; render(); return; }
        var r = E.lendWork(me, wid, o.id); flushEvents(); msg = r.err ? esc(r.err) : esc(o.leader) + ' gladly takes it, and pays ' + r.fee + ' gold.'; renderTop(); render();
      }; });
      if ($('tNap')) $('tNap').onclick = function () {
        if (AI.considerNap(o, me)) { E.signNap(me, o.id); flushEvents(); msg = esc(o.leader) + ' agrees: for ' + R.NAP.turns + ' turns, neither of you will attack the other.'; }
        else msg = esc(o.leader) + ' will make no such promise' + (E.att(o.id, me) < -5 ? ' to you.' : ', not now.');
        render();
      };
      if ($('tPactX')) $('tPactX').onclick = function () { E.endPact(me, o.id, false); E.adjAtt(o.id, me, -10); msg = 'The pact is over. ' + esc(o.leader) + ' is not pleased.'; render(); };
      if ($('tOB')) $('tOB').onclick = function () {
        if (!AI.considerOpenBorders(o, me)) { msg = esc(o.leader) + ' will not open the borders: \u201cWe do not trust your soldiers on our land.\u201d Better relations, or a gift, may change that.'; render(); return; }
        E.signOB(me, o.id); flushEvents(); E.adjAtt(o.id, me, 2); msg = 'Open borders are agreed for ' + R.OB.turns + ' turns.'; render();
      };
      if ($('tOBx')) $('tOBx').onclick = function () { E.endOB(me, o.id); E.adjAtt(o.id, me, -8); msg = 'You have closed your borders to the ' + esc(o.name) + '.'; render(); };
      if ($('tRes')) $('tRes').onclick = function () {
        if (!AI.considerResearchDeal(o, me)) { msg = esc(o.leader) + ' is not interested in a research agreement now.'; render(); return; }
        var r = E.startResearchDeal(me, o.id); msg = r.err ? esc(r.err) : 'A research agreement is signed: each side paid ' + r.cost + ' gold, and in ' + R.DEALS.research.turns + ' turns your scholars will share a discovery.'; renderTop(); render();
      };
      $('mbody').querySelectorAll('[data-cancel]').forEach(function (b) { b.onclick = function () { E.cancelDeal(+b.dataset.cancel, me); flushEvents(); msg = 'The deal is cancelled. ' + esc(o.leader) + ' is not pleased.'; render(); }; });
      if ($('tAlly')) $('tAlly').onclick = function () {
        if (AI.considerAlliance(o, me)) { E.makeAlliance(me, o.id); flushEvents(); msg = 'An alliance is sealed.'; }
        else msg = esc(o.leader) + ' is not ready for an alliance. Shared enemies and gifts help.';
        render();
      };
      if ($('tUnally')) $('tUnally').onclick = function () { E.breakAlliance(me, o.id); flushEvents(); msg = 'The alliance is over.'; render(); };
      if ($('tTrib')) $('tTrib').onclick = function () {
        var amt = Math.max(20, Math.round(o.gold * 0.4));
        if (o.gold >= 20 && AI.considerTribute(o, me, amt)) { E.giveGold(o.id, me, amt); msg = esc(o.leader) + ' pays ' + amt + ' gold to avoid war.'; renderTop(); }
        else msg = esc(o.leader) + ' refuses' + (E.atWar(me, o.id) ? ' and declares war!' : '.');
        flushEvents(); render();
      };
      if ($('tWar')) $('tWar').onclick = function () { confirmWar(o.id, function () { openTalk(o); }); };
      if ($('tSurr')) $('tSurr').onclick = function () {
        if (AI.considerSurrender(o, me)) { E.makeVassal(o.id, me); flushEvents(); msg = esc(o.leader) + ' lays down arms. The ' + esc(o.name) + ' are now your vassals.'; renderTop(); }
        else msg = esc(o.leader) + ' refuses to surrender. Press them harder.';
        render();
      };
      if ($('tRelease')) $('tRelease').onclick = function () { E.freeVassal(o.id, 'released'); flushEvents(); msg = 'The ' + esc(o.name) + ' are free.'; render(); };
      if ($('tIndep')) $('tIndep').onclick = function () { E.freeVassal(me, 'revolt'); flushEvents(); msg = E.atWar(me, o.id) ? 'You are free, but the ' + esc(o.name) + ' march to bring you back!' : 'You are free of the ' + esc(o.name) + '.'; render(); renderTop(); };
      if ($('tTerms')) $('tTerms').onclick = function () { termPicker(o, function (t) {
        if (!t) return;
        if (AI.considerTerms(o, me, t)) { E.acceptTerms(me, o.id, t); flushEvents(); msg = esc(o.leader) + ' accepts your terms: ' + esc(E.termText(t)) + '. The war is over.'; }
        else { msg = esc(o.leader) + ' refuses: \u201cWe are not beaten yet.\u201d'; E.adjAtt(o.id, me, -2); }
        renderTop(); render();
      }); };
      if ($('tPeace')) $('tPeace').onclick = function () {
        var their = E.peaceTerms(o.id, me);
        if (their) { msg = esc(o.leader) + ' will make peace only on terms: you give ' + esc(E.termText(their).replace(/^giving up /, '')) + '. <button class="btn" id="tTakeTerms">Accept their terms</button>'; render(); $('tTakeTerms').onclick = function () { E.acceptTerms(o.id, me, their); flushEvents(); msg = 'Peace is made, on their terms.'; renderTop(); render(); }; return; }
        if (AI.considerPeace(o, me)) { E.makePeace(me, o.id); flushEvents(); msg = 'Peace is agreed.'; }
        else msg = esc(o.leader) + ' refuses. The ' + esc(o.name) + ' will fight on.';
        render();
      };
    }
    showModal('Talks', ''); render();
  }
  /* how a leader looks at you: angry at war or when hostile, sad as your vassal, glad when friendly */
  function leaderMood(o) {
    var a = E.att(o.id, me);
    if (E.atWar(me, o.id) || a <= -30) return 'angry';
    if (o.master === me) return 'sad';
    if (a >= 30 || E.allied(me, o.id)) return 'happy';
    return 'neutral';
  }
  /* lines in keeping with a leader's strongest trait, for when nothing more pressing is on their mind */
  var TRAIT_LINES = {
    war: ['Our generals ask why your envoy is not a soldier.', 'Speak plainly. We respect strength, not flattery.', 'You come unarmed. Bold, or foolish?'],
    expand: ['Our settlers are already looking past your borders. Talk quickly.', 'There is so much land, and so few who know how to use it.', 'Every year our map grows. How is yours?'],
    wonder: ['Have you seen what our masons are raising? The world will remember it.', 'We build for eternity. What do the {you} build?', 'Our architects could teach yours a thing or two.'],
    science: ['Our scholars have been expecting you. They have questions.', 'Knowledge shared is knowledge doubled. What have you learned?', 'We measure the stars. What do the {you} measure?'],
    faith: ['The gods smiled on this meeting. Let us not disappoint them.', 'Peace be with you, envoy of the {you}.', 'Our priests have prayed for your arrival.'],
    trade: ['Every meeting is a market. What are you selling?', 'Gold opens every door in {land}.', 'Our merchants are eager to know your prices.'],
    navy: ['Our captains have seen your coasts. Fine harbours.', 'The sea joins us more than any road.', 'Our fleets carry news faster than your horses.'],
    loyal: ['A promise made in {land} is a promise kept.', 'We value old friends above new riches.', 'Speak honestly with us and you will find us honest in return.']
  };
  function greeting(o) {
    var a = E.att(o.id, me), war = E.atWar(me, o.id), ally = E.allied(me, o.id), you = myCiv().name;
    var n = (o.id * 7 + E.S.turn) % 3;
    if (o.master === me) return ['The ' + o.name + ' are at your service, as we swore.', 'Your tribute has been sent. What more do you ask?', 'We serve. For now.'][n];
    if (myCiv().master === o.id) return ['Our loyal vassals! Your tribute is welcome.', 'Remember who protects the ' + you + '.', 'You serve us well. See that it continues.'][n];
    var gl = (o.grLog || []).filter(function (g) { return g.by === me; }).slice(-1)[0];
    if (!war && gl && E.grievances(o.id, me) >= 20 && n === 0) return 'We have not forgotten that you ' + gl.x + '.';
    if (!war && a > -30 && a < 30 && !ally && n !== 2) {
      var P = E.persOf(o), top = R.FLAVORS.slice().sort(function (x, y) { return P[y] - P[x]; })[0];
      if (TRAIT_LINES[top] && P[top] >= 7) return TRAIT_LINES[top][n].replace('{you}', you).replace('{land}', o.land);
    }
    if (war) return ['The ' + o.name + ' will not forget what the ' + you + ' have done.', 'Have you come to beg for peace?', 'Speak quickly. Our armies are on the march.'][n];
    if (ally) return ['Welcome, ally. Together ' + o.land + ' and your people stand firm.', 'Our friendship is the envy of the world.', 'What does our ally need?'][n];
    if (a >= 30) return ['Greetings, friend of ' + o.land + '. What brings you to us?', 'The ' + o.name + ' are always glad to see the ' + you + '.', 'Welcome. Let us talk as friends.'][n];
    if (a <= -30) return ['What do the ' + you + ' want now?', 'We are watching you closely.', 'Our patience with the ' + you + ' wears thin.'][n];
    return ['Greetings from ' + o.land + '.', 'We receive the envoys of the ' + you + '.', 'Speak. The court of the ' + o.name + ' is listening.'][n];
  }
  /* proposals that rivals bring to you */
  function proposal(o, p) {
    var h, act0, mood0 = null;
    if (p.kind === 'congress') return congressModal();
    if (p.kind === 'emergency') return emergencyModal(p.em);
    if (p.kind === 'heir') { return heirModal(p); }
    if (p.kind === 'surrender') {
      if (!E.atWar(me, o.id) || E.surrenderBlock(o.id, me)) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' demands your surrender: \u201cLay down your arms and serve us, and your cities will be spared.\u201d</p>' +
          '<p style="font-size:14.5px;color:var(--mute)">As their vassal the war ends, you pay them ' + (R.VASSAL.base + R.VASSAL.perCity * E.citiesOf(me).length) + ' gold a turn (at most a quarter of your treasury), and you join their wars. You can declare independence later, from the Nations screen.</p>' +
          '<div class="go"><button class="btn" id="pYes">Surrender</button><button class="btn primary" id="pNo">Fight on</button></div>';
      act0 = function (yes) { if (yes) E.makeVassal(me, o.id); else E.adjAtt(o.id, me, -5); };
    } else if (p.kind === 'peaceterms' || p.kind === 'peaceoffer') {
      // peace with terms: they are winning and set terms (peaceterms), or losing and offer them (peaceoffer)
      if (!E.atWar(me, o.id)) return runModalQueue();
      var t = p.terms, theyWin = p.kind === 'peaceterms', cc = t.cede ? E.cityById(t.cede) : null;
      if (t.cede && (!cc || cc.civ !== (theyWin ? me : o.id))) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">' + (theyWin ? '\u201cYou have lost this war. Accept our terms, and we will leave you in peace.\u201d' : '\u201cWe have bled enough. Let there be peace, and we will pay for it.\u201d') + '</p>' +
        '<p style="font-size:16px">' + (theyWin ? 'You would give them ' : 'They would give you ') + esc(E.termText(t).replace(/^giving up /, '')) + '.</p>' +
        '<p style="font-size:13.5px;color:var(--mute)">Your war weariness: ' + Math.round(E.weary(me, o.id)) + '; theirs: ' + Math.round(E.weary(o.id, me)) + '.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">' + (theyWin ? 'Accept their terms' : 'Accept') + '</button><button class="btn" id="pNo">' + (theyWin ? 'Fight on' : 'Refuse') + '</button></div>';
      act0 = function (yes) { if (yes) { if (theyWin) E.acceptTerms(o.id, me, t); else E.acceptTerms(me, o.id, t); } else E.adjAtt(o.id, me, -3); };
    } else if (p.kind === 'settlecomplaint') {
      var sc0 = E.cityById(p.city); if (!sc0 || sc0.civ !== me || E.atWar(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cYou have built ' + esc(sc0.name) + ' in the shadow of our cities. This land was ours to settle.\u201d</p>' +
        '<p style="font-size:14.5px;color:var(--mute)">If you promise to keep your distance, founding another city within 6 tiles of theirs in the next 40 turns will anger them far more.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">We will keep our distance</button><button class="btn" id="pNo">We settle where we please</button></div>';
      act0 = function (yes) { if (yes) { o.promise = o.promise || {}; o.promise.settle = { until: E.S.turn + 40 }; E.adjAtt(o.id, me, 6); E.histAdd(me, o.id, 'You promised the ' + o.name + ' to keep your new cities away from theirs.', 'deal'); } else { E.adjAtt(o.id, me, -10); E.grieve(o.id, me, 6, 'settled close to us and would not back down'); } };
      mood0 = 'angry';
    } else if (p.kind === 'troopscomplaint') {
      if (E.atWar(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201c' + p.n + ' of your regiments stand at our border. Is this how a neighbour behaves?\u201d</p>' +
        '<p style="font-size:14.5px;color:var(--mute)">If you promise to pull back, keep fewer than 3 military units within 3 tiles of their cities in 5 turns\u2019 time.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">We will pull back</button><button class="btn" id="pNo">Our troops go where we send them</button></div>';
      act0 = function (yes) { if (yes) { o.promise = o.promise || {}; o.promise.troops = { until: E.S.turn + 5 }; E.adjAtt(o.id, me, 5); } else { E.adjAtt(o.id, me, -12); E.grieve(o.id, me, 8, 'massed troops on our border'); } };
      mood0 = 'angry';
    } else if (p.kind === 'gift') {
      if (E.atWar(me, o.id) || o.gold < p.amount) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cFriends should not only meet in hard times. Accept this, with our good wishes.\u201d</p><p style="font-size:16px">' + p.amount + ' gold.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Accept with thanks</button><button class="btn" id="pNo">Politely decline</button></div>';
      act0 = function (yes) { if (yes) { E.giveGold(o.id, me, p.amount); E.adjAtt(o.id, me, 4); } };
      mood0 = 'happy';
    } else if (p.kind === 'joinwar') {
      var vs = E.civ(p.vs); if (!vs || !vs.alive || !E.atWar(o.id, p.vs) || E.atWar(me, p.vs) || E.atWar(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThe ' + esc(vs.name) + ' threaten us both. Stand with us, and we will pay for your trouble.\u201d</p><p style="font-size:16px">They offer ' + Math.min(p.amount, o.gold) + ' gold if you declare war on the ' + esc(vs.name) + '.</p>' +
        '<div class="go"><button class="btn" id="pYes">Declare war on the ' + esc(vs.name) + '</button><button class="btn primary" id="pNo">Stay out of it</button></div>';
      act0 = function (yes) { if (yes) setTimeout(function () { confirmWar(p.vs, function () { E.giveGold(o.id, me, Math.min(p.amount, o.gold)); E.adjAtt(o.id, me, 15); renderTop(); }); }, 80); else E.adjAtt(o.id, me, -3); };
    } else if (p.kind === 'helpplea') {
      var vs2 = E.civ(p.vs); if (!vs2 || !E.atWar(o.id, p.vs) || E.atWar(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThe ' + esc(vs2.name) + ' are overrunning us. We beg you: help us pay for our defence.\u201d</p><p style="font-size:16px">They ask for ' + p.amount + ' gold. You have ' + myCiv().gold + '.</p>' +
        '<div class="go"><button class="btn primary" id="pYes"' + (myCiv().gold < p.amount ? ' disabled' : '') + '>Send ' + p.amount + ' gold</button><button class="btn" id="pNo">We cannot</button></div>';
      act0 = function (yes) { if (yes) { E.giveGold(me, o.id, p.amount); E.adjAtt(o.id, me, 14); E.histAdd(me, o.id, 'You sent the ' + o.name + ' ' + p.amount + ' gold in their war with the ' + vs2.name + '.', 'deal'); } else E.adjAtt(o.id, me, -2); };
      mood0 = 'sad';
    } else if (p.kind === 'warning') {
      if (E.atWar(me, o.id) || !o.wp) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cWe know what you have done to us. Our patience is at an end, and our soldiers are ready. Perhaps a gift could still change our minds.\u201d</p>' +
        '<p style="font-size:14.5px;color:var(--mute)">' + p.amount + ' gold might buy peace for now; it might not. You have ' + myCiv().gold + ' gold.</p>' +
        '<div class="go"><button class="btn" id="pYes"' + (myCiv().gold < p.amount ? ' disabled' : '') + '>Send ' + p.amount + ' gold</button><button class="btn primary" id="pNo">We are not afraid</button></div>';
      act0 = function (yes) {
        if (yes) { E.giveGold(me, o.id, p.amount); E.adjAtt(o.id, me, 12); var off = Math.random() < 0.6 && AI.cancelPlan(o); setTimeout(function () { toast(off ? o.leader + ' accepts your gift, and their army stands down.' : o.leader + ' takes your gold, but their army stays where it is.', off ? 'good' : 'alert'); }, 100); }
        else E.adjAtt(o.id, me, -4);
      };
      mood0 = 'war';
    } else if (p.kind === 'pact') {
      if (E.atWar(me, o.id) || E.hasPact(me, o.id) || E.allied(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThere are those who would swallow us both. Let us promise each other this much: if one is attacked, the other will come.\u201d</p><p style="font-size:14.5px;color:var(--mute)">A defensive pact for ' + R.PACT.turns + ' turns. Nothing more is asked.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Sign the pact</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) E.signPact(me, o.id); else E.adjAtt(o.id, me, -2); };
    } else if (p.kind === 'nap') {
      if (E.napBlock(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cWe have no quarrel with you. Let us promise not to raise our swords against each other.\u201d</p><p style="font-size:14.5px;color:var(--mute)">A non-aggression pact for ' + R.NAP.turns + ' turns. Declaring war on them while it holds would break it, and every nation would think less of you.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Sign the pact</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) E.signNap(me, o.id); else E.adjAtt(o.id, me, -2); };
    } else if (p.kind === 'pactcall') {
      var ag = E.civ(p.vs); if (!ag || !ag.alive || E.atWar(me, p.vs) || !E.hasPact(me, o.id)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThe ' + esc(ag.name) + ' have attacked us. You gave your word. Will you keep it?\u201d</p><p style="font-size:14.5px;color:var(--mute)">Honouring the pact means war with the ' + esc(ag.name) + '. Refusing breaks the pact, and the ' + esc(o.name) + ' will not forget.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Honour the pact</button><button class="btn" id="pNo">Break the pact</button></div>';
      act0 = function (yes) { if (yes) { E.declareWar(me, p.vs, o.id); E.adjAtt(o.id, me, 15); myCiv().honoured = (myCiv().honoured || 0) + 1; } else E.endPact(me, o.id, true); };
      mood0 = 'war';
    } else if (p.kind === 'coalition') {
      var Lc = E.civ(p.vs); if (!Lc || !Lc.alive || E.coalitionVs() !== p.vs || E.inCoalition(me)) return runModalQueue();
      h = '<p class="greet" style="font-size:17px;margin-top:0">\u201cThe ' + esc(Lc.name) + ' grow too strong. If no one stands in their way, they will rule us all. Stand with us.\u201d</p><p style="font-size:14.5px;color:var(--mute)">Members of the coalition defend each other against the ' + esc(Lc.name) + ' and refuse them trade. Joining does not declare war.</p>' +
        '<div class="go"><button class="btn primary" id="pYes">Join the coalition</button><button class="btn" id="pNo">Stay apart</button></div>';
      act0 = function (yes) { if (yes) E.joinCoalition(me); };
    } else if (p.kind === 'tribute') {
      if (E.atWar(me, o.id)) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' demands ' + p.amount + ' gold in tribute, \u201cor we will take it ourselves.\u201d You have ' + myCiv().gold + ' gold.</p>' +
          '<div class="go"><button class="btn primary" id="pYes"' + (myCiv().gold < p.amount ? ' disabled' : '') + '>Pay ' + p.amount + ' gold</button><button class="btn" id="pNo">Refuse</button></div>';
      act0 = function (yes) { if (yes) { E.giveGold(me, o.id, p.amount); E.adjAtt(o.id, me, 10); } else AI.tributeRefused(o, me); };
    } else if (p.kind === 'trade') {
      if (E.atWar(me, o.id) || !E.civ(o.id).techs[p.give] || E.civ(me).techs[p.give] || !myCiv().techs[p.get]) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' offers to teach you <b>' + esc(E.TECH[p.give].name) + '</b> in exchange for <b>' + esc(E.TECH[p.get].name) + '</b>.</p>' +
          '<div class="go"><button class="btn primary" id="pYes">Accept</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) { E.giveTech(o.id, me, p.give); E.giveTech(me, o.id, p.get); E.adjAtt(o.id, me, 8); } else E.adjAtt(o.id, me, -3); };
    } else if (p.kind === 'restrade') {
      if (E.atWar(me, o.id) || E.resOnlyA(o.id, me).indexOf(p.give) < 0 || E.resOnlyA(me, o.id).indexOf(p.get) < 0) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' offers to share <b>' + esc(R.SPECIALS[p.give].name) + '</b> with you for ' + R.RES_TRADE_TURNS + ' turns in exchange for your <b>' + esc(R.SPECIALS[p.get].name) + '</b>.</p>' +
          '<div class="go"><button class="btn primary" id="pYes">Accept</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) { E.giveRes(o.id, me, p.give); E.giveRes(me, o.id, p.get); E.adjAtt(o.id, me, 6); } else E.adjAtt(o.id, me, -2); };
    } else if (p.kind === 'borders') {
      if (E.atWar(me, o.id) || E.bordersOpen(me, o.id)) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' proposes to open the borders between your peoples for ' + R.OB.turns + ' turns, so that the units of each may cross the other\u2019s land.</p>' +
          '<div class="go"><button class="btn primary" id="pYes">Open the borders</button><button class="btn" id="pNo">Keep them closed</button></div>';
      act0 = function (yes) { if (yes) { E.signOB(me, o.id); E.adjAtt(o.id, me, 4); } else E.adjAtt(o.id, me, -2); };
    } else if (p.kind === 'alliance') {
      var foe = E.civ(p.vs);
      if (E.atWar(me, o.id) || E.allied(me, o.id)) return runModalQueue();
      h = '<p style="font-size:17px;margin-top:0">' + esc(o.leader) + ' of the ' + esc(o.name) + ' proposes an alliance against the ' + esc(foe ? foe.name : 'common enemy') + '. Allies come to each other\u2019s defence.</p>' +
          '<div class="go"><button class="btn primary" id="pYes">Form alliance</button><button class="btn" id="pNo">Decline</button></div>';
      act0 = function (yes) { if (yes) E.makeAlliance(me, o.id); else E.adjAtt(o.id, me, -5); };
    } else if (p.kind === 'unvote') {
      if (!E.S.unVote) return runModalQueue();
      var ca = E.civ(p.cands[0]), cb = E.civ(p.cands[1]);
      h = '<p style="font-size:17px;margin-top:0">The United Nations meets to elect a World Leader. The candidates are the <b>' + esc(ca.name) + '</b> (who built the UN) and the <b>' + esc(cb.name) + '</b> (the most populous rival). Every nation votes with the weight of its population, and each city-state votes as its ally does; whoever wins two thirds of the world\u2019s people wins the game.</p>' +
        '<div class="go"><button class="btn" id="vA">Vote for the ' + esc(ca.name) + '</button><button class="btn" id="vB">Vote for the ' + esc(cb.name) + '</button><button class="btn primary" id="vX">Abstain</button></div>';
      showModal('The United Nations', h);
      [['vA', p.cands[0]], ['vB', p.cands[1]], ['vX', -1]].forEach(function (q) { $(q[0]).onclick = function () { closeModal(); E.unVoteCast(me, q[1]); flushEvents(); renderTop(); if (E.S.over) setTimeout(showGameOver, 300); }; });
      return;
    } else return runModalQueue();
    // the leader appears, speaking their message
    showModal('An envoy from the ' + o.name, '<div class="talkhead"><canvas id="envPortrait" width="288" height="288"></canvas><div><b style="font-size:16px">' + esc(o.leader) + '</b> <span style="color:var(--mute)">of the ' + esc(o.name) + '</span>' + h + '</div></div>');
    Render.liveLeader($('envPortrait'), o.name, o.color, E.eraOf(o), mood0 || (E.atWar(me, o.id) ? 'war' : leaderMood(o)), { talk: 2200 });
    $('pYes').onclick = function () { act0(true); closeModal(); flushEvents(); renderTop(); };
    $('pNo').onclick = function () { act0(false); closeModal(); flushEvents(); };
  }
  /* ---------- government ---------- */
  function openGov() {
    polDraft = null;
    var c = myCiv();
    var h = '<p style="margin-top:0;font-size:15.5px">' + (c.gov === 'anarchy' ? 'Your people are in anarchy for ' + c.anarchy + ' more turn' + (c.anarchy > 1 ? 's' : '') + ', then ' + esc(R.GOVS[c.nextGov].name) + ' begins.' : 'You rule under <b>' + esc(E.govOf(c).name) + '</b>. Changing government brings ' + R.REVOLUTION_TURNS + ' turns of anarchy: no science, no taxes.') + '</p><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">';
    Object.keys(R.GOVS).filter(function (g) { return g !== 'anarchy'; }).forEach(function (g) {
      var G = R.GOVS[g], ok = E.canGov(c, g), cur = c.gov === g || (c.gov === 'anarchy' && c.nextGov === g);
      h += '<div class="opt' + (cur ? ' on' : '') + '" style="flex-direction:column;align-items:stretch;gap:6px"><span><b style="font-size:16px">' + G.name + '</b><small>' + esc(G.desc) + '</small><small>Max rate ' + G.rate + '% \u00b7 ' + G.free + ' free unit' + (G.free > 1 ? 's' : '') + ' per city' + (G.martial ? ' \u00b7 martial law ' + G.martial : '') + (G.weary ? ' \u00b7 war weariness' : '') + '</small></span>' +
        (cur ? '<span style="color:var(--gold);font-weight:700;font-size:13.5px">' + (c.gov === 'anarchy' ? 'Coming' : 'Current') + '</span>' : ok && c.gov !== 'anarchy' ? '<button class="btn" data-gov="' + g + '">Start revolution</button>' : '<span style="color:var(--mute);font-size:13px">' + (G.tech ? 'Needs ' + esc(E.TECH[G.tech].name) : '') + '</span>') + '</div>';
    });
    h += '</div><div id="polBox"></div>';
    var rb = E.rationBlock(c);
    h = '<div class="row" style="align-items:center;gap:12px;margin:0 0 10px"><span style="display:flex;gap:10px;align-items:center"><canvas id="gFlag" width="96" height="64" style="width:48px;height:32px;border-radius:2px"></canvas><span><b>' + esc(E.realmName(me)) + '</b><br><i style="color:var(--mute);font-size:14px">\u201c' + esc(c.motto || '') + '\u201d</i></span></span><button class="btn" id="gFlagEd">Flag and motto\u2026</button></div>' +
      '<div class="row" style="font-size:14.5px;margin:0 0 12px;align-items:center"><span><b>Rationing</b>: ' + (c.ration ? 'in force for ' + (E.S.turn - c.ration) + ' turns. +' + Math.round(R.RATION.prod * 100) + '% production, \u2212' + R.RATION.food + ' food and \u2212' + Math.round(R.RATION.lux * 100) + '% luxury in every city; ' + (E.citiesOf(me)[0] ? E.rationUnrest(E.citiesOf(me)[0]) : 0) + ' unhappy per city, rising every ' + R.RATION.every + ' turns.' : 'a war economy: +' + Math.round(R.RATION.prod * 100) + '% production in every city, but less food and luxury, and the people\u2019s patience wears thin the longer it lasts. Only at war.') + '</span>' +
      '<button class="btn" id="gRation"' + (!c.ration && rb ? ' disabled title="' + esc(rb) + '"' : '') + '>' + (c.ration ? 'End rationing' : 'Bring in rationing') + '</button></div>' + h;
    showModal('Government and policies', h);
    var gfc = $('gFlag'); if (gfc) { var gx = gfc.getContext('2d'); gx.scale(2, 2); Render.drawFlag(gx, 0, 0, 48, 32, c.fl, c.color); }
    $('gFlagEd').onclick = function () { openFlagEditor(); };
    $('gRation').onclick = function () { var r = E.setRation(me, !c.ration); if (r.err) toast(r.err, 'alert'); flushEvents(); renderTop(); openGov(); };
    $('mbody').querySelectorAll('[data-gov]').forEach(function (b) { b.onclick = function () { E.revolution(c, b.dataset.gov); flushEvents(); closeModal(); renderTop(); }; });
    renderPolicies();
  }
  /* policy cards: click a card to put it in a free slot or take it out, then adopt the set */
  var polDraft = null;
  function renderPolicies(msg) {
    var c = myCiv(), sl = E.polSlots(c), can = E.polCanChange(c), avail = E.polAvailable(c);
    if (!polDraft) { polDraft = {}; Object.keys(R.POLICY_KINDS).forEach(function (k) { polDraft[k] = ((c.pol || {})[k] || []).slice(); }); }
    var changed = Object.keys(R.POLICY_KINDS).some(function (k) { return polDraft[k].join() !== ((c.pol || {})[k] || []).join(); });
    var h = '<div class="lbl">Policies</div><p style="font-size:14.5px;margin:0 0 8px">' + (c.gov === 'anarchy' ? 'No policies can be in force during anarchy.' :
      'Your government has ' + Object.keys(R.POLICY_KINDS).map(function (k) { return sl[k] + ' ' + R.POLICY_KINDS[k].toLowerCase(); }).join(', ') + ' slots. ' +
      (can ? (c.polFree ? '<b style="color:var(--gold)">Your new government may choose its policies now.</b>' : 'You can rearrange them now; after that, not for ' + R.POLICY_EVERY + ' turns.') : 'You can rearrange them again in ' + E.polWait(c) + ' turn' + (E.polWait(c) === 1 ? '' : 's') + '.')) + '</p>';
    if (msg) h += '<p style="font-size:14.5px;margin:0 0 8px;padding:6px 10px;border-radius:9px;background:#222a26;border:1px solid var(--line)">' + msg + '</p>';
    Object.keys(R.POLICY_KINDS).forEach(function (k) {
      var cards = Object.keys(R.POLICIES).filter(function (id) { return R.POLICIES[id].slot === k; });
      h += '<div style="font-weight:700;margin:10px 0 4px">' + R.POLICY_KINDS[k] + ' <span style="color:var(--mute);font-weight:500">\u00b7 ' + polDraft[k].length + ' of ' + sl[k] + ' slot' + (sl[k] === 1 ? '' : 's') + ' used</span></div><div class="opts" style="grid-template-columns:repeat(auto-fill,minmax(210px,1fr))">';
      cards.forEach(function (id) {
        var P = R.POLICIES[id], have = avail.indexOf(id) >= 0, on = polDraft[k].indexOf(id) >= 0;
        var clickable = have && can && c.gov !== 'anarchy' && (on || polDraft[k].length < sl[k]);
        h += '<div class="opt' + (on ? ' on' : '') + '" ' + (clickable ? 'data-pol="' + id + '" style="cursor:pointer"' : 'style="opacity:' + (have ? '.75' : '.4') + '"') + '><span><b>' + esc(P.name) + '</b><small>' + esc(P.desc) + '</small>' + (have ? '' : '<small>Needs ' + esc(E.TECH[P.tech].name) + '</small>') + '</span></div>';
      });
      h += '</div>';
    });
    if (can && c.gov !== 'anarchy') h += '<div class="go"><button class="btn primary" id="polAdopt"' + (changed ? '' : ' disabled') + '>Adopt these policies</button>' + (changed ? '<button class="btn" id="polReset">Undo changes</button>' : '') + '</div>';
    $('polBox').innerHTML = h;
    $('polBox').querySelectorAll('[data-pol]').forEach(function (b) { b.onclick = function () {
      var id = b.dataset.pol, k = R.POLICIES[id].slot, i = polDraft[k].indexOf(id);
      if (i >= 0) polDraft[k].splice(i, 1); else polDraft[k].push(id);
      renderPolicies();
    }; });
    if ($('polAdopt')) $('polAdopt').onclick = function () {
      var r = E.setPolicies(me, polDraft); polDraft = null;
      renderPolicies(r.err ? esc(r.err) : 'The new policies are in force.'); renderTop(); dirty = true;
    };
    if ($('polReset')) $('polReset').onclick = function () { polDraft = null; renderPolicies(); };
  }


  /* choose the terms of peace, spending war points; done(terms) or done(null) */
  function termPicker(o, done) {
    var pts = E.warPoints(me, o.id), opts = E.termOptions(me, o.id), pick = {};
    var box = document.createElement('div'); box.className = 'termpick';
    function cost() { var c = 0; opts.forEach(function (p, i) { if (pick[i]) c += p.cost; }); return c; }
    function draw() {
      var c = cost();
      box.innerHTML = '<div class="lbl" style="margin-top:10px">Your terms (' + c + ' of ' + pts + ' war points)</div>' + opts.map(function (p, i) {
        var dis = !pick[i] && (c + p.cost > pts || (p.k === 'cede' && opts.some(function (q, j) { return pick[j] && q.k === 'cede'; })));
        return '<label class="row" style="justify-content:flex-start;gap:8px;font-size:14px;opacity:' + (dis ? 0.5 : 1) + '"><input type="checkbox" data-tp="' + i + '"' + (pick[i] ? ' checked' : '') + (dis ? ' disabled' : '') + '> ' + esc(p.text) + ' <span style="color:var(--mute)">(' + p.cost + ')</span></label>';
      }).join('') + '<p style="font-size:13px;color:var(--mute);margin:4px 0">Terms within your war score are likely to be accepted; asking for more needs an exhausted enemy.</p><div class="go"><button class="btn primary" id="tpGo"' + (c ? '' : ' disabled') + '>Offer peace on these terms</button><button class="btn" id="tpNo">Cancel</button></div>';
      box.querySelectorAll('[data-tp]').forEach(function (b) { b.onchange = function () { pick[+b.dataset.tp] = b.checked; draw(); }; });
      box.querySelector('#tpGo').onclick = function () { var sel = opts.filter(function (p, i) { return pick[i]; }); box.remove(); done(E.buildTerms(me, o.id, sel)); };
      box.querySelector('#tpNo').onclick = function () { box.remove(); done(null); };
    }
    draw();
    var go = $('mbody').querySelector('#tTerms'); (go && go.parentNode ? go.parentNode.parentNode : $('mbody')).insertBefore(box, go ? go.parentNode.nextSibling : null);
  }

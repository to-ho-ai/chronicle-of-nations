/* Chronicle of Nations — advisors and the tutorial.
   Advisor.advice(me, ctx) looks at the player's situation and returns advice, most urgent first:
   [{ who, pri, text, go }] where who is one of ADVISORS, pri 0-100, and go says where "Show me" leads:
   { city: id } | { unit: id } | { tile: [x, y] } | { screen: 'research' | 'nations' | 'governors' | 'religion' | 'ages' | 'gov' | 'cities' }.
   ctx: { netGold } from the interface.
   Advisor.tutorial(me, flags) returns the current tutorial step { id, title, text, go } or null when finished;
   flags are things only the interface knows (screens opened). */
var Advisor = (function () {
  var R = RULES, U = R.UNITS, B = R.BUILDINGS;
  var ADVISORS = {
    domestic: { name: 'Domestic Advisor', icon: '⌂', color: '#7ed36b' },
    military: { name: 'Military Advisor', icon: '⚔', color: '#ec7a5c' },
    science: { name: 'Science Advisor', icon: '✦', color: '#7fb6ff' },
    foreign: { name: 'Foreign Advisor', icon: '⚑', color: '#f0c040' }
  };
  function E() { return Engine; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  function advice(me, ctx) {
    var En = E(), S = En.S, cv = S.civs[me], out = [], cs = En.citiesOf(me);
    if (!cv || !cv.alive) return out;
    function add(who, pri, text, go) { out.push({ who: who, pri: pri, text: text, go: go || null }); }
    var mil = S.units.filter(function (u) { return u.civ === me && En.isMil(u); });
    var foes = Object.keys(cv.war).filter(function (k) { return cv.war[k] && S.civs[k].alive; }).map(Number);
    var nationFoes = foes.filter(function (k) { return En.isNation(S.civs[k]); });

    /* ---------- domestic ---------- */
    if (!cs.length) {
      var st = S.units.filter(function (u) { return u.civ === me && U[u.type].kind === 'settler'; })[0];
      if (st) add('domestic', 95, 'Found your capital: select your Settlers and press B (Found city). Grassland or plains by a river is ideal.', { unit: st.id });
    }
    cs.forEach(function (c) {
      var y = En.cityYield(c), h = En.happiness(c, y);
      if (h.disorder) add('domestic', 90, c.name + ' is in civil disorder and produces nothing. Turn a worker into an entertainer, raise the luxury rate or build a temple.', { city: c.id });
      else if (h.unhappy >= h.happy + h.content && c.size >= 3 && h.unhappy > 0) add('domestic', 45, c.name + ' is close to disorder: ' + h.unhappy + ' unhappy citizens. A temple, a luxury resource or entertainers would help.', { city: c.id });
      if (y.surplus < 0) add('domestic', 70, c.name + ' is starving (' + y.surplus + ' food a turn). Work more food tiles or build farms.', { city: c.id });
      if (c.size >= En.sizeCap(c) && y.surplus > 0) add('domestic', 40, c.name + ' cannot grow past size ' + c.size + ' without ' + (c.size < 16 ? 'an Aqueduct' : 'a Sewer System') + '.', { city: c.id });
      if (c.loy != null && c.loy < 50 && (c.ld || 0) < 0) add('domestic', c.loy < 25 ? 88 : 60, c.name + ' is losing loyalty (' + Math.round(c.loy) + ', ' + c.ld + ' a turn). A garrison, a governor or happier citizens would steady it; at 0 it rebels.', { city: c.id });
      if (c.build === 'wealth' && En.citiesOf(me).length) add('domestic', 15, c.name + ' is only making gold. Is there nothing better to build?', { city: c.id });
    });
    var settlers = S.units.filter(function (u) { return u.civ === me && U[u.type].kind === 'settler'; }).length + cs.filter(function (c) { return U[c.build] && U[c.build].kind === 'settler'; }).length;
    if (cs.length && cs.length < 4 && S.turn < 150 && !settlers) add('domestic', 55, 'You have ' + plural(cs.length, 'city') .replace('citys', 'cities') + '. Build Settlers to claim more land before your rivals do.', { city: cs[0].id });
    var workers = S.units.filter(function (u) { return u.civ === me && U[u.type].kind === 'worker'; }).length + cs.filter(function (c) { return U[c.build] && U[c.build].kind === 'worker'; }).length;
    if (cs.length >= 2 && !workers) add('domestic', 50, 'You have no Workers. They build the farms, mines and roads that make your cities grow.', { city: cs[0].id });
    var idleW = S.units.filter(function (u) { return u.civ === me && U[u.type].kind === 'worker' && !u.job && !u.auto && !u.path && !u.sentry && u.mv > 0; });
    if (idleW.length) add('domestic', 30, 'A Worker is idle. Give it a job, or press U to let it work on its own.', { unit: idleW[0].id });
    if (ctx && ctx.netGold < 0) add('domestic', cv.gold + ctx.netGold * 5 < 0 ? 85 : 50, 'The treasury is losing ' + (-ctx.netGold) + ' gold a turn' + (cv.gold < -ctx.netGold * 5 ? ' and will soon be empty: buildings will be sold' : '') + '. Raise the tax rate, build markets or open trade routes.', null);
    if ((cv.gtitles || 0) > 0) add('domestic', 42, 'You have ' + plural(cv.gtitles, 'governor title') + ' to spend. Appoint a governor or give one a promotion.', { screen: 'governors' });
    if (cv.agePick) add('domestic', 48, 'Choose your dedication for the ' + En.ageName() + '.', { screen: 'ages' });
    var cst = En.climateStage(), nextFlood = [3, 5, 7].filter(function (q) { return q > cst; })[0];
    if (cst >= 1 && nextFlood) cs.forEach(function (c) {
      if (c.b.floodbarrier || !E().canBuild(c, 'floodbarrier') && !E().knows(cv, 'sanitation')) return;
      var fr = En.cityFloodRisk(c), lvl = R.CLIMATE.flood[nextFlood], n = 0; for (var q = 1; q <= lvl; q++) n += fr[q];
      if (n >= 2 || (fr.center && fr.center <= lvl)) add('domestic', nextFlood - cst <= 1 ? 66 : 36, 'When the climate reaches stage ' + nextFlood + ', the sea will take ' + n + ' tile' + (n === 1 ? '' : 's') + ' around ' + c.name + (fr.center && fr.center <= lvl ? ' and drive out a quarter of its people' : '') + '. A Flood Barrier would protect it.', { city: c.id });
    });
    var polT = S.tiles.filter(function (t) { return t.pol && t.own >= 0 && En.cityById(t.own) && En.cityById(t.own).civ === me; }).length;
    if (polT >= 3) add('domestic', 35, plural(polT, 'tile') + ' in your land are polluted. Workers can clean them; Mass Transit and factories’ cleaner successors help.', null);

    /* ---------- wonders: which are still free, which rivals are racing for, which suit you ---------- */
    if (cs.length && En.wonderRaces) {
      var races = En.wonderRaces(), mine = races.filter(function (r) { return r.civ === me; });
      // a race you are losing
      mine.forEach(function (m) {
        var rival = races.filter(function (r) { return r.w === m.w && r.civ !== me && cv.met[r.civ] && r.left < m.left; })[0];
        if (rival) add('domestic', 58, 'The ' + S.civs[rival.civ].name + ' are building the ' + B[m.w].name + ' too, and should finish in about ' + plural(rival.left, 'turn') + ', before ' + S.cities.filter(function (k) { return k.id === m.city; })[0].name + ' (' + plural(m.left, 'turn') + '). Buy it, send a caravan or a Great Engineer, or switch to something else.', { city: m.city });
      });
      if (!mine.length) {
        var best = cs.slice().sort(function (a, b) { return En.cityYield(b).p - En.cityYield(a).p; })[0];
        var taken = {}; races.forEach(function (r) { if (r.civ !== me) taken[r.w] = (taken[r.w] || 0) + 1; });
        var free = Object.keys(B).filter(function (id) { return B[id].wonder && En.canBuild(best, id); });
        if (free.length) {
          // what suits this nation now: calm for restless cities, science for scholars, gold when short, faith for the devout
          var restless = cs.some(function (c) { var h = En.happiness(c); return h.unhappy > h.happy; });
          var score = function (id) {
            var b = B[id], v = (b.cult || 0) * 0.3 - (taken[id] || 0) * 3;
            if (restless && (b.calm || /content/.test(b.desc))) v += 4;
            if (b.sm || (b.fx && b.fx.sciMul)) v += 2 + (cv.sci >= 60 ? 1 : 0);
            if ((b.gm || (b.fx && b.fx.goldMul)) && (ctx && ctx.netGold < 3)) v += 3;
            if (b.faith || (b.fx && (b.fx.cityFaith || b.fx.templeFaith))) v += 1;
            if (b.pm || (b.fx && b.fx.prodMul)) v += 2;
            return v - En.itemCost(id, me, best) / 300;
          };
          free.sort(function (a, b) { return score(b) - score(a); });
          var pick = free[0], turns = Math.ceil(En.itemCost(pick, me, best) / Math.max(1, En.cityYield(best).p));
          add('domestic', 22, (free.length === 1 ? 'One wonder is open to you' : free.length + ' wonders are open to you') + '. The ' + B[pick].name + ' would suit you now: ' + B[pick].desc + ' ' + best.name + ' could build it in about ' + plural(turns, 'turn') + (taken[pick] ? ', though ' + plural(taken[pick], 'rival') + ' already started it' : ', and no rival has started it') + '.', { city: best.id });
        }
      }
    }

    /* ---------- military ---------- */
    cs.forEach(function (c) {
      var def = mil.filter(function (u) { return u.x === c.x && u.y === c.y; }).length;
      var threat = S.units.filter(function (u) { return foes.indexOf(u.civ) >= 0 && En.isMil(u) && !En.isShip(u) && En.dist(u.x, u.y, c.x, c.y) <= 3; }).length;
      if (threat && threat >= def) add('military', 92, c.name + ' is threatened by ' + plural(threat, 'enemy unit') + ' and has ' + (def ? 'only ' + def : 'no') + ' defender' + (def === 1 ? '' : 's') + '.', { city: c.id });
      else if (!def && (nationFoes.length || S.turn > 30)) add('military', nationFoes.length ? 65 : 38, c.name + ' has no defenders. Barbarians and rivals look for undefended cities.', { city: c.id });
    });
    (S.camps || []).forEach(function (k) {
      var x = Engine.xOf(k), y = Engine.yOf(k);
      if (!S.tiles[k] || !S.tiles[k].camp || !cv.explored || !cv.explored[k]) return;
      var near = cs.some(function (c) { return En.dist(c.x, c.y, x, y) <= 7; });
      if (near) add('military', 40, 'A barbarian camp lies close to your cities. Destroy it before its raiders come: clearing it pays gold and earns era score.', { tile: [x, y] });
    });
    En.routePairs().forEach(function (rt) {
      if ((rt.a.civ === me || rt.b.civ === me) && En.plundered(rt.a, rt.b)) {
        var raider = S.units.filter(function (u) { return rt.path.indexOf(En.idx(u.x, u.y)) >= 0 && (En.atWar(me, u.civ)); })[0];
        add('military', 58, 'Raiders are holding the trade route between ' + rt.a.name + ' and ' + rt.b.name + '. Drive them off to restore its trade.', raider ? { tile: [raider.x, raider.y] } : { city: rt.a.id });
      }
    });
    var pend = mil.filter(function (u) { return En.promoPending(u); });
    if (pend.length) add('military', 34, plural(pend.length, 'unit') + ' earned a promotion. Select ' + (pend.length > 1 ? 'them' : 'it') + ' and press Promote.', { unit: pend[0].id });
    var upg = mil.filter(function (u) { var c = En.cityAt(u.x, u.y); return c && c.civ === me && En.upgradeOf(u) && !En.canUpgrade(u); });
    if (upg.length && cv.gold > 150) add('military', 20, plural(upg.length, 'unit') + ' in your cities can be upgraded to stronger types.', { unit: upg[0].id });
    var mp = En.militaryPower(me);
    S.civs.forEach(function (o) {
      if (!En.isNation(o) || !o.alive || o.id === me || !cv.met[o.id] || En.atWar(me, o.id)) return;
      var a = En.att(o.id, me), op = En.militaryPower(o.id);
      if (a < -30 && op > mp * 1.3) add('military', 62, 'The ' + o.name + ' are hostile and their army is ' + (op > mp * 2 ? 'more than twice' : 'much bigger than') + ' yours. Strengthen your defences.', { screen: 'nations' });
    });
    var gens = S.units.filter(function (u) { return u.civ === me && u.type === 'ggeneral'; });
    gens.forEach(function (g) {
      var nearArmy = mil.some(function (u) { return u !== g && En.dist(u.x, u.y, g.x, g.y) <= R.GG.auraR && En.unitDom(u) === 'land'; });
      if (!nearArmy) add('military', 25, 'Your Great General is alone. Keep it with your army: it gives nearby land units +' + Math.round(R.GG.aura * 100) + '%.', { unit: g.id });
    });

    /* ---------- science ---------- */
    if (!cv.research && En.researchOptions(cv).length) add('science', 80, 'Choose what to research next.', { screen: 'research' });
    if (cs.length && cv.sci < 40 && (!ctx || ctx.netGold > 5)) add('science', 30, 'Only ' + cv.sci + '% of your trade goes to science. With a healthy treasury you could raise it.', null);
    cs.forEach(function (c) {
      if (c.size >= 5 && !En.hasB(c, 'library') && En.canBuild(c, 'library') && c.build !== 'library') add('science', 28, c.name + ' has no Library. It would add 50% science there.', { city: c.id });
    });
    var wonderNow = Object.keys(B).filter(function (k) { return B[k].wonder && S.wonders[k] == null && cs.some(function (c) { return En.canBuild(c, k); }); });
    var building = cs.some(function (c) { return B[c.build] && B[c.build].wonder; });
    if (wonderNow.length && !building && cs.length) add('science', 32, 'No one has built ' + (wonderNow.length > 1 ? wonderNow.length + ' wonders you can build now, such as ' : '') + 'the ' + B[wonderNow[0]].name + ' yet. Start it in your most productive city before a rival does.', { city: cs.slice().sort(function (a, b) { return En.cityYield(b).p - En.cityYield(a).p; })[0].id });
    var trade = S.civs.filter(function (o) { return En.isNation(o) && o.alive && o.id !== me && cv.met[o.id] && !En.atWar(me, o.id) && En.att(o.id, me) > 0 && !En.embargoed(me, o.id) && Object.keys(o.techs).some(function (t) { return !cv.techs[t]; }); });
    if (trade.length) add('science', 22, 'The ' + trade[0].name + ' know technologies you do not and are friendly. Talk to them about a trade.', { screen: 'nations' });
    var panReady = !cv.pantheon && (cv.faith || 0) >= R.RELIGION.pantheon && En.freePantheons().length;
    if (panReady) add('science', 52, 'You have enough faith to adopt a pantheon.', { screen: 'religion' });

    /* ---------- foreign ---------- */
    S.civs.forEach(function (o) {
      if (!En.isNation(o) || !o.alive || o.id === me || !cv.met[o.id]) return;
      var a = En.att(o.id, me), g = En.grievances(o.id, me);
      if (En.atWar(me, o.id)) {
        var since = S.turn - (cv.war[o.id] || S.turn), op = En.militaryPower(o.id);
        if (since > 15 && op > mp) add('foreign', 55, 'The war with the ' + o.name + ' has gone on for ' + since + ' turns and their army is bigger. Peace might be wise.', { screen: 'nations' });
        return;
      }
      if (g >= 20 && a < 0) add('foreign', 46, 'The ' + o.name + ' hold ' + g + ' grievances against you. Gifts or time will mend this; another wrong may mean war.', { screen: 'nations' });
      else if (a >= 50 && !En.allied(me, o.id)) add('foreign', 24, o.leader + ' of the ' + o.name + ' thinks highly of you. An alliance or a trade may be possible.', { screen: 'nations' });
      if (En.justified(me, o.id) && mp > En.militaryPower(o.id) * 1.5) add('foreign', 18, 'You hold grievances against the ' + o.name + ': a war on them would be justified and cost you nothing in the eyes of the world.', { screen: 'nations' });
      var m = En.opinionMods(o.id, me).filter(function (x) { return x.k === 'agenda' && x.v <= -6; })[0];
      if (m && a < 10) add('foreign', 16, o.leader + ' dislikes you: ' + m.x + '.', { screen: 'nations' });
    });
    S.civs.forEach(function (o) {
      if (!o.cs || !o.alive || !cv.met[o.id] || !o.q) return;
      var c = En.csCity(o); if (!c || !cs.some(function (k) { return En.dist(k.x, k.y, c.x, c.y) <= 12; })) return;
      add('foreign', 20, o.name + ' has a quest for you. Completing it wins their friendship.', { screen: 'nations' });
    });
    En.activeEmergencies().forEach(function (e) {
      if (e.target === me) add('foreign', 78, 'The world has called a ' + R.EMERGENCIES.KINDS[e.k].name + ' against you, joined by ' + plural(e.members.length, 'nation') + '. Hold out until turn ' + e.end + ' and you will be rewarded.', { screen: 'nations' });
      else if (e.members.indexOf(me) >= 0) add('foreign', 30, 'You are part of the ' + R.EMERGENCIES.KINDS[e.k].name + ' against the ' + S.civs[e.target].name + ' (' + (e.end - S.turn) + ' turns left). ' + (e.k === 'conquest' ? 'Retake ' + ((En.cityById(e.city) || {}).name || 'the city') + ' to win.' : 'Take one of their cities to win.'), { screen: 'nations' });
    });
    if (S.wc && S.wc.comp) { var stn = En.compStandings(), pos = stn.findIndex(function (q) { return q[0] === me; }); if (pos > 0 && pos <= 2) add('foreign', 18, 'You are ' + (pos + 1) + (pos === 1 ? 'nd' : 'rd') + ' in the ' + R.COMPETITIONS.KINDS[S.wc.comp.k].name + ', with ' + (S.wc.comp.end - S.turn) + ' turns to go.', { screen: 'nations' }); }
    if (S.wc && !S.wc.sess && S.wc.next - S.turn <= 3 && S.wc.next >= S.turn) add('foreign', 26, 'The World Congress meets in ' + plural(S.wc.next - S.turn, 'turn') + '. City-state allies give you more delegates.', { screen: 'nations' });

    out.sort(function (a, b) { return b.pri - a.pri; });
    // no more than 3 items per advisor, so one problem in many cities does not drown the rest
    var per = {};
    return out.filter(function (x) { per[x.who] = (per[x.who] || 0) + 1; return per[x.who] <= 3; });
  }

  /* ---------- tutorial ---------- */
  var STEPS = [
    { id: 'found', title: 'Found your first city', text: 'Your Settlers are selected. Press B, or the Found city button, to build your capital right here. A river or the coast nearby is a fine start.',
      done: function (En, me) { return En.citiesOf(me).length > 0; }, go: function (En, me) { var u = En.S.units.filter(function (v) { return v.civ === me && U[v.type].kind === 'settler'; })[0]; return u ? { unit: u.id } : null; } },
    { id: 'research', title: 'Choose research', text: 'Press T (or Research in the top bar) and pick a technology. Bronze Working, Pottery and Alphabet are all good starts.',
      done: function (En, me) { return !!En.S.civs[me].research; }, go: function () { return { screen: 'research' }; } },
    { id: 'city', title: 'Look inside your city', text: 'Click your city to open it. You can see what it is building, choose something else, and see the land it works. Warriors to explore, then Settlers, are a strong opening.',
      done: function (En, me, f) { return f.cityOpened; }, go: function (En, me) { var c = En.citiesOf(me)[0]; return c ? { city: c.id } : null; } },
    { id: 'explore', title: 'Explore', text: 'Select a unit and click a tile to move there (or press G to go somewhere far). Exploring finds tribal villages, natural wonders and your neighbours.',
      done: function (En, me, f) { return f.moved || En.S.turn > 8; } },
    { id: 'endturn', title: 'End the turn', text: 'When your units have moved, press End turn (or Enter). Everyone else then takes their turn.',
      done: function (En, me, f) { return En.S.turn >= (f.startTurn || 1) + 2; } },
    { id: 'expand', title: 'Expand', text: 'More cities mean more of everything. When your capital reaches size 2 or 3, build Settlers and found new cities a few tiles apart.',
      done: function (En, me) { return En.citiesOf(me).length >= 2 || En.S.turn > 60; } },
    { id: 'workers', title: 'Improve the land', text: 'Build Workers to add farms (more food), mines (more shields) and roads (faster movement, more trade). Press U on a Worker to let it work on its own.',
      done: function (En, me) { return En.S.units.some(function (u) { return u.civ === me && U[u.type].kind === 'worker'; }) || En.S.turn > 80; } },
    { id: 'happy', title: 'Keep your people happy', text: 'Bigger cities have unhappy citizens. If unhappy outnumber happy, the city riots. Temples, luxuries (the Luxury slider in the top bar) and luxury resources keep order.',
      done: function (En, me, f) { return f.seenHappy || En.S.turn > 100; }, when: function (En, me) { return En.citiesOf(me).some(function (c) { return c.size >= 4; }); } },
    { id: 'nations', title: 'Meet the world', text: 'You have met another nation. Open Nations to see who they are, how they feel about you and why, and talk to them to trade or make alliances.',
      done: function (En, me, f) { return f.nationsOpened; }, when: function (En, me) { var cv = En.S.civs[me]; return En.S.civs.some(function (o) { return En.isNation(o) && o.id !== me && cv.met[o.id]; }); }, go: function () { return { screen: 'nations' }; } },
    { id: 'gov', title: 'A better government', text: 'Despotism holds you back. Once you know Monarchy (or later The Republic), open the government button at the left of the top bar and start a revolution.',
      done: function (En, me) { var g = En.S.civs[me].gov; return g !== 'despotism' && g !== 'anarchy' || En.S.turn > 200; }, when: function (En, me) { var t = En.S.civs[me].techs; return t.monarchy || t.republic; }, go: function () { return { screen: 'gov' }; } },
    { id: 'ages', title: 'Ages and era score', text: 'Wonders, discoveries and other historic moments earn era score. When the world enters a new era, a high score brings a Golden Age. Click the age next to the year to see yours.',
      done: function (En, me, f) { return f.agesOpened || En.S.turn > 150; }, when: function (En) { return En.S.turn >= 25; }, go: function () { return { screen: 'ages' }; } },
    { id: 'advisors', title: 'Your advisors', text: 'That is the tutorial done. From now on your advisors will point out problems and chances here. Press F1 at any time for the Civilopedia. Good luck!',
      done: function (En, me, f) { return f.tutDoneSeen; } }
  ];
  function tutorial(me, flags) {
    var En = E();
    for (var i = 0; i < STEPS.length; i++) {
      var s = STEPS[i];
      if (s.done(En, me, flags)) continue;
      if (s.when && !s.when(En, me, flags)) continue;
      return { id: s.id, n: i + 1, of: STEPS.length, title: s.title, text: s.text, go: s.go ? s.go(En, me, flags) : null };
    }
    return null;
  }
  return { ADVISORS: ADVISORS, advice: advice, tutorial: tutorial, STEPS: STEPS };
})();
if (typeof window !== 'undefined') window.Advisor = Advisor;

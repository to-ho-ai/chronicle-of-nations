  /* ---------- the town crier ----------
     Optional (Menu > Sound): the browser's own voice reads out the great news, in the manner of the age: a crier's
     "Hear ye!" in the early eras, a newsboy's "Extra!" in the industrial age, a newsreader later. At most a few items a
     turn, and only news you would hear of. */
  var CRY_TYPES = { wonder: 1, war: 1, peace: 1, captured: 1, elim: 1, historic: 1, battle: 1, golden: 1, religion: 1, age: 1, space: 1, nuke: 1, great: 1 };
  var cryQ = [], crySaid = 0, cryTurn = -1;
  function crierOn() { try { return localStorage.getItem('con.crier') === 'on'; } catch (e) { return false; } }
  function crierLine(e) {
    var era = E.eraOf(myCiv()), t = String(e.text || '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    if (era <= 2) return 'Hear ye, hear ye! ' + t;
    if (era <= 4) return 'Extra! Extra! ' + t;
    return 'And now the news. ' + t;
  }
  function crierNews(e) {
    if (!crierOn() || !window.speechSynthesis || !CRY_TYPES[e.type] || e.quiet) return;
    if (e.type === 'golden' && (e.civ !== me || !/begins/.test(e.text || ''))) return;
    if (e.type === 'great' && e.civ !== me) return;
    if (e.type === 'war' || e.type === 'peace' || e.type === 'captured') { if (e.civ !== me && e.other !== me && !(myCiv().met[e.civ] && myCiv().met[e.other])) return; }
    if (E.S.turn !== cryTurn) { cryTurn = E.S.turn; crySaid = 0; }
    if (crySaid >= 3) return;
    crySaid++; cryQ.push(crierLine(e)); crierNext();
  }
  function crierVoice() {
    var vs = window.speechSynthesis.getVoices() || [];
    return vs.filter(function (v) { return /^en(-GB)?/i.test(v.lang) && /male|daniel|george|arthur|uk/i.test(v.name); })[0] || vs.filter(function (v) { return /^en/i.test(v.lang); })[0] || null;
  }
  function crierNext() {
    var ss = window.speechSynthesis; if (!ss || ss.speaking || !cryQ.length) return;
    var u = new SpeechSynthesisUtterance(cryQ.shift()), era = E.eraOf(myCiv()), v = crierVoice();
    if (v) u.voice = v;
    u.rate = era <= 2 ? 0.92 : era <= 4 ? 1.08 : 1; u.pitch = era <= 2 ? 0.85 : era <= 4 ? 1.1 : 1;
    u.volume = Math.min(1, (window.Sound && Sound.prefs.sv != null ? Sound.prefs.sv : 0.7) + 0.2);
    u.onend = function () { setTimeout(crierNext, 350); };
    if (window.Sound && Sound.duck) Sound.duck(6);
    ss.speak(u);
  }

  /* ---------- great moments ----------
     A short animated scene when your capital falls or you take an enemy capital, and when a famous battle you fought
     in comes to an end. Drawn on a canvas, it plays until the window is closed. */
  function playScene(kind, o) {
    var title = kind === 'capital' ? (o.lost ? 'Your capital has fallen' : 'A capital falls') : kind === 'moon' ? 'Footsteps on the Moon' : o.name;
    showModal(title, '<canvas id="scCv" width="640" height="270" style="width:100%;max-width:640px;border-radius:12px;display:block;margin:0 auto 10px"></canvas><p style="font-size:16px;margin:0">' + esc(o.text) + '</p><div class="go"><button class="btn primary" data-close>Continue</button></div>');
    var cv = $('scCv'), x = cv.getContext('2d'), W = cv.width, H = cv.height, t0 = performance.now();
    var A = o.a ? E.civ(o.a) : null, Bc = o.b ? E.civ(o.b) : null, colA = A ? A.color : '#c84a3a', colB = Bc ? Bc.color : '#3a6ac8';
    var rnd = (function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(7 + (o.seed || 1));
    var soldiers = []; for (var i = 0; i < 26; i++) soldiers.push({ side: i % 2, row: Math.floor(i / 2) % 3, k: Math.floor(i / 6), j: rnd() });
    var smoke = []; for (i = 0; i < 40; i++) smoke.push({ x: rnd(), y: rnd(), s: 0.5 + rnd(), p: rnd() * 6 });
    function sky(g0, g1) { var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, g0); g.addColorStop(1, g1); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    function banner(px, py, col, h, wave) {
      x.strokeStyle = '#3a2a1a'; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py); x.lineTo(px, py - h); x.stroke();
      x.fillStyle = col; x.beginPath(); x.moveTo(px, py - h); for (var q = 0; q <= 8; q++) x.lineTo(px + q * 3.5, py - h + Math.sin(wave + q * 0.7) * 2); x.lineTo(px + 28, py - h + 16 + Math.sin(wave + 5) * 2); x.lineTo(px, py - h + 16); x.closePath(); x.fill();
    }
    var calm = Render.calm && Render.calm();
    function frame(now) {
      if (!cv.isConnected) return;
      var t = calm ? 6 : (now - t0) / 1000;           // calmer effects: one still picture of the moment
      if (kind === 'capital') {
        sky('#3a1c14', '#a8502a');
        // the city: walls and towers in silhouette, fires behind
        x.fillStyle = '#1c120c';
        x.fillRect(80, 150, 480, 90);
        [[90, 95], [160, 120], [230, 80], [320, 60], [410, 90], [480, 110], [530, 100]].forEach(function (tw, q) { x.fillRect(tw[0], tw[1], 34, 160); for (var m = 0; m < 3; m++) x.fillRect(tw[0] + m * 13, tw[1] - 8, 8, 8); });
        // flames licking up over the walls: many small tongues that flicker
        x.globalCompositeOperation = 'lighter';
        for (var f = 0; f < 34; f++) {
          var fx0 = 90 + (f * 137 % 460), base = 152 + (f % 3) * 4, fl = 10 + (f * 53 % 14) + Math.sin(t * (8 + f % 5) + f) * 5;
          var g = x.createLinearGradient(fx0, base, fx0, base - fl * 2.4); g.addColorStop(0, 'rgba(255,90,20,.55)'); g.addColorStop(0.5, 'rgba(255,170,60,.45)'); g.addColorStop(1, 'rgba(255,230,140,0)');
          x.fillStyle = g; x.beginPath(); x.moveTo(fx0 - fl * 0.45, base); x.quadraticCurveTo(fx0 - fl * 0.3 + Math.sin(t * 7 + f) * 3, base - fl * 1.4, fx0 + Math.sin(t * 9 + f) * 4, base - fl * 2.4); x.quadraticCurveTo(fx0 + fl * 0.3, base - fl * 1.2, fx0 + fl * 0.45, base); x.closePath(); x.fill();
        }
        x.globalCompositeOperation = 'source-over';
        smoke.forEach(function (s) { var yy = H - ((t * 25 * s.s + s.y * H) % (H + 60)), xx = 80 + s.x * 480 + Math.sin(t + s.p) * 12; x.fillStyle = 'rgba(40,30,28,' + (0.25 * Math.min(1, yy / H + 0.2)) + ')'; x.beginPath(); x.arc(xx, yy, 18 * s.s + (H - yy) * 0.08, 0, 7); x.fill(); });
        // the conqueror's banner is raised over the highest tower
        var up = Math.min(1, t / 2.5); banner(337, 60, colA, 12 + 36 * up, t * 4);
        x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, H - 30, W, 30);
      } else if (kind === 'moon') {
        x.fillStyle = '#05060c'; x.fillRect(0, 0, W, H);
        for (var st = 0; st < 90; st++) { var sx = (st * 97) % W, sy = (st * 53) % 170, tw = calm ? 0.7 : 0.5 + 0.5 * Math.sin(t * 2 + st); x.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.5 * tw) + ')'; x.fillRect(sx, sy, st % 7 ? 1 : 2, st % 7 ? 1 : 2); }
        // the Earth hangs in the black sky
        var ex = 520, ey = 62, er = 34, eg = x.createRadialGradient(ex - 10, ey - 10, 4, ex, ey, er); eg.addColorStop(0, '#8fc4ff'); eg.addColorStop(1, '#1d4f9a');
        x.fillStyle = eg; x.beginPath(); x.arc(ex, ey, er, 0, 7); x.fill();
        x.fillStyle = 'rgba(70,140,70,.85)'; x.beginPath(); x.ellipse(ex - 8, ey - 4, 12, 8, 0.6, 0, 7); x.fill(); x.beginPath(); x.ellipse(ex + 12, ey + 10, 8, 6, -0.4, 0, 7); x.fill();
        x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(ex + 4, ey - 18, 14, 3, 0.2, 0, 7); x.fill();
        x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.arc(ex + 14, ey, er, -1.4, 1.4); x.fill();
        // the grey ground, with craters
        x.fillStyle = '#8d8d8a'; x.beginPath(); x.moveTo(0, 200); x.quadraticCurveTo(200, 184, 380, 196); x.quadraticCurveTo(520, 204, W, 190); x.lineTo(W, H); x.lineTo(0, H); x.fill();
        [[90, 225, 30], [250, 240, 18], [470, 232, 24], [590, 250, 14], [360, 255, 10]].forEach(function (c) { x.fillStyle = '#767672'; x.beginPath(); x.ellipse(c[0], c[1], c[2], c[2] * 0.3, 0, 0, 7); x.fill(); x.fillStyle = '#a2a29e'; x.beginPath(); x.ellipse(c[0] + 2, c[1] - 1, c[2] * 0.8, c[2] * 0.2, 0, Math.PI, 0); x.fill(); });
        // the lander comes down, then someone steps out and plants the flag
        var down = Math.min(1, t / 3), lx = 300, ly = 205 - (1 - down) * 150;
        if (down < 1 && !calm) { x.fillStyle = 'rgba(255,200,120,' + (0.5 + 0.3 * Math.sin(t * 30)) + ')'; x.beginPath(); x.moveTo(lx - 6, ly); x.lineTo(lx, ly + 18 + Math.sin(t * 40) * 3); x.lineTo(lx + 6, ly); x.fill(); }
        x.strokeStyle = '#c9c9c9'; x.lineWidth = 2; x.beginPath(); x.moveTo(lx - 14, ly - 8); x.lineTo(lx - 24, ly + 2); x.moveTo(lx + 14, ly - 8); x.lineTo(lx + 24, ly + 2); x.stroke();
        x.fillStyle = '#d6a93a'; x.fillRect(lx - 16, ly - 22, 32, 16); x.fillStyle = '#c4c4c4'; x.beginPath(); x.moveTo(lx - 12, ly - 22); x.lineTo(lx - 8, ly - 38); x.lineTo(lx + 8, ly - 38); x.lineTo(lx + 12, ly - 22); x.fill();
        x.fillStyle = '#20242c'; x.fillRect(lx - 4, ly - 33, 8, 5);
        if (down >= 1) {
          var walk = Math.min(1, Math.max(0, (t - 3.3) / 1.6)), ax = lx + 30 + walk * 70, bob = calm ? 0 : Math.abs(Math.sin(t * 5)) * 2 * (walk < 1 ? 1 : 0), ay = 212 - bob;
          x.fillStyle = '#f2f2ee'; x.fillRect(ax - 5, ay - 18, 10, 13); x.beginPath(); x.arc(ax, ay - 22, 5.5, 0, 7); x.fill();
          x.fillStyle = '#c9a040'; x.beginPath(); x.arc(ax + 1, ay - 22, 3.2, -1, 1.6); x.fill();
          x.fillStyle = '#e2e2dc'; x.fillRect(ax - 4, ay - 5, 3, 6); x.fillRect(ax + 1, ay - 5, 3, 6);
          if (t > 5) { var fh = Math.min(1, (t - 5) / 0.8); x.strokeStyle = '#d0d0d0'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(ax + 14, 214); x.lineTo(ax + 14, 214 - 40 * fh); x.stroke(); if (fh >= 1) { x.fillStyle = colA; x.fillRect(ax + 15, 175, 24, 15); } }
        }
      } else {
        sky('#6a7a88', '#c8b890');
        x.fillStyle = '#6a7a4a'; x.fillRect(0, 170, W, H - 170);
        x.fillStyle = 'rgba(80,90,60,.6)'; x.beginPath(); x.moveTo(0, 170); x.quadraticCurveTo(200, 140, 360, 168); x.quadraticCurveTo(520, 150, W, 172); x.lineTo(W, 175); x.lineTo(0, 175); x.fill();
        // two lines of soldiers close in, clash in the middle, and the smoke of battle rises
        var close = Math.min(1, t / 3);
        soldiers.forEach(function (s) {
          var dir = s.side ? -1 : 1, base = s.side ? W - 70 : 70, xx = base + dir * (close * 210 + s.k * -26 + s.j * 10) + Math.sin(t * 6 + s.j * 9) * (close > 0.95 ? 3 : 0.6);
          var yy = 190 + s.row * 22 + s.j * 6, col = s.side ? colB : colA;
          x.fillStyle = col; x.fillRect(xx - 3, yy - 14, 6, 10);
          x.fillStyle = '#e0b896'; x.beginPath(); x.arc(xx, yy - 17, 3, 0, 7); x.fill();
          x.fillStyle = '#2a2016'; x.fillRect(xx - 3, yy - 4, 2, 6); x.fillRect(xx + 1, yy - 4, 2, 6);
          x.strokeStyle = '#ccc'; x.lineWidth = 1; x.beginPath(); x.moveTo(xx + dir * 3, yy - 12); x.lineTo(xx + dir * 10, yy - 22 - (close > 0.95 ? Math.abs(Math.sin(t * 8 + s.j * 5)) * 5 : 0)); x.stroke();
        });
        if (close > 0.9) {
          for (var fl2 = 0; fl2 < 5; fl2++) { var ph = (t * 3 + fl2 * 1.3) % 1.2; if (ph < 0.18) { var gx = W / 2 + (fl2 - 2) * 40, gy = 190 + (fl2 % 3) * 18; x.fillStyle = 'rgba(255,240,180,' + (0.9 - ph * 4) + ')'; x.beginPath(); x.arc(gx, gy, 10 + ph * 40, 0, 7); x.fill(); } }
          smoke.forEach(function (s) { var a = Math.min(1, (t - 2.7) / 2); var yy = 210 - ((t * 14 * s.s + s.y * 120) % 160), xx = W / 2 - 160 + s.x * 320; x.fillStyle = 'rgba(220,214,200,' + (0.18 * a) + ')'; x.beginPath(); x.arc(xx, yy, 16 * s.s + (210 - yy) * 0.1, 0, 7); x.fill(); });
        }
        banner(70 - 30 + close * 180, 180, colA, 70, t * 4); banner(W - 70 + 2 - close * 180, 180, colB, 70, t * 4 + 1);
        if (t > 4.5 && o.victor != null) { var vc = E.civ(o.victor); var a2 = Math.min(1, (t - 4.5) / 1.2); x.globalAlpha = a2; banner(W / 2 - 14, 168, vc.color, 110, t * 4); x.globalAlpha = 1; }
      }
      // a slow fade in from black
      if (t < 0.8) { x.fillStyle = 'rgba(0,0,0,' + (1 - t / 0.8) + ')'; x.fillRect(0, 0, W, H); }
      if (!calm) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    if (window.Sound) Sound.play(kind === 'capital' ? (o.lost ? 'lose' : 'war') : kind === 'moon' ? 'great' : 'war');
  }
  function sceneFromEvent(e) {
    if (e.type === 'captured' && e.capital && (e.civ === me || e.other === me)) {
      var lost = e.other === me;
      modalQueue.push(function () { playScene('capital', { a: e.civ, b: e.other, lost: lost, seed: e.turn, text: e.text + (lost ? ' Your government must move to another city.' : ' The fall of their capital will shake the ' + E.civ(e.other).name + '.') }); });
      return true;
    }
    if (e.type === 'moon' && e.civ === me) {
      modalQueue.push(function () { playScene('moon', { a: e.civ, seed: e.turn, text: e.you || e.text }); if (e.first && window.Sound && Sound.anthem) setTimeout(function () { Sound.anthem(myCiv().name, styleOf(myCiv()), true); }, 2500); });
      return true;
    }
    if (e.type === 'battle' && (e.civ === me || e.other === me)) {
      var f = E.famousAt(e.x, e.y), rep = f ? E.famousReport(f) : null;
      modalQueue.push(function () { playScene('battle', { name: f ? f.name : 'A great battle', a: e.civ, b: e.other, seed: e.turn, victor: rep && rep.victor ? rep.victor.civ : null, text: e.text + (rep ? ' ' + rep.clashes + ' clashes so far.' : '') }); });
      return true;
    }
    return false;
  }

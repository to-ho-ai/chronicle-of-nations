
  /* ---------- living leader portraits ----------
     liveLeader(canvas, civName, color, era, mood, opt) animates a leader on a canvas until the canvas leaves
     the page: the torch light flickers, the leader breathes, blinks and speaks a greeting, and the mood shows
     in the light: warm motes when pleased, a red glow when angry, embers and a war-red sky at war.
     opt: { talk: ms of speaking at the start (default 1800), war: true } */
  var live = [], liveRaf = 0;
  function liveLeader(canvas, civName, color, era, mood, opt) {
    opt = opt || {};
    var w = canvas.width, h = canvas.height, s = Math.round(h * 0.92), war = !!opt.war;
    var m = mood === 'war' ? 'angry' : mood;
    var L = { cv: canvas, w: w, h: h, s: s, t0: performance.now(), talk: opt.talk == null ? 1800 : opt.talk, war: war || mood === 'war', mood: m,
      bg: audience(civName, color, era, m, w, h, true), bust: portrait(civName, color, s, m), skin: skinOf(civName),
      seed: Math.random() * 100, blinkAt: 900 + Math.random() * 2000, motes: [] };
    for (var i = 0; i < 14; i++) L.motes.push([Math.random(), Math.random(), 0.4 + Math.random() * 0.8, Math.random() * 6.3]);
    live = live.filter(function (l) { return l.cv !== canvas; }); live.push(L);
    drawLive(performance.now(), L);
    if (!liveRaf) liveRaf = requestAnimationFrame(liveTick);
    return L;
  }
  /* make an already-running portrait speak again (a new line of dialogue) */
  function leaderSpeak(canvas, ms) { live.forEach(function (l) { if (l.cv === canvas) { l.talk = (performance.now() - l.t0) + (ms || 1400); } }); }
  function liveTick(now) {
    live = live.filter(function (l) { return l.cv.isConnected; });
    live.forEach(function (l) { drawLive(now, l); });
    liveRaf = live.length ? requestAnimationFrame(liveTick) : 0;
  }
  function drawLive(now, L) {
    var x = L.cv.getContext('2d'), w = L.w, h = L.h, s = L.s, t = (now - L.t0) / 1000, ms = now - L.t0;
    x.clearRect(0, 0, w, h);
    x.drawImage(L.bg, 0, 0);
    if (L.war) {   // the sky beyond the columns burns
      var wg = x.createLinearGradient(0, 0, 0, h); wg.addColorStop(0, 'rgba(200,50,20,' + (0.28 + 0.08 * Math.sin(t * 2.1)) + ')'); wg.addColorStop(1, 'rgba(60,10,0,0)');
      x.fillStyle = wg; x.fillRect(0, 0, w, h);
    }
    // torch light: flickers, coloured by mood
    var fl = 0.82 + 0.1 * Math.sin(t * 7.3 + L.seed) + 0.06 * Math.sin(t * 13.7 + L.seed * 2);
    var col = L.war ? '255,110,60' : L.mood === 'angry' ? '255,90,60' : L.mood === 'happy' ? '255,214,140' : '255,232,200';
    var lg = x.createRadialGradient(w * 0.5, h * 0.45, 4, w * 0.5, h * 0.5, w * 0.62);
    lg.addColorStop(0, 'rgba(' + col + ',' + (0.22 * fl).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lg; x.fillRect(0, 0, w, h);
    // the bust: breathing, a slight sway, blinking and speaking
    var breath = Math.sin(t * 1.7) * 0.012, sway = Math.sin(t * 0.6 + L.seed) * s * 0.006;
    var cx = w / 2, cy = h * 0.52, rx = h * 0.42, ry = h * 0.46;
    x.save(); x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.clip();
    var ox = w / 2 - s / 2 + sway, oy = h * 0.06 - s * breath * 0.5;
    x.translate(ox, oy); x.scale(1, 1 + breath); x.drawImage(L.bust, 0, 0, s, s);
    var k = s / 96;
    // blink every few seconds (a quick double blink now and then)
    if (ms > L.blinkAt) { L.blinkEnd = ms + 130; L.blinkAt = ms + 2200 + Math.random() * 3200; if (Math.random() < 0.2) L.blinkAt = ms + 260; }
    if (L.blinkEnd && ms < L.blinkEnd) {
      x.fillStyle = L.skin;
      [42.5, 53.5].forEach(function (ex) { x.beginPath(); x.ellipse(ex * k, 40 * k, 2.7 * k, 2 * k, 0, 0, 7); x.fill(); });
      x.strokeStyle = 'rgba(40,24,16,.6)'; x.lineWidth = 0.8 * k;
      [42.5, 53.5].forEach(function (ex) { x.beginPath(); x.moveTo((ex - 2.2) * k, 40.4 * k); x.lineTo((ex + 2.2) * k, 40.4 * k); x.stroke(); });
    }
    // speaking: the mouth opens and closes in syllables
    if (ms < L.talk) {
      var open = Math.max(0, Math.sin(t * 15) * 0.6 + Math.sin(t * 6.1) * 0.5);
      if (open > 0.05) {
        x.fillStyle = L.skin; x.beginPath(); x.ellipse(48 * k, 50.2 * k, 4.2 * k, 2 * k, 0, 0, 7); x.fill();
        x.fillStyle = 'rgba(60,20,16,.85)'; x.beginPath(); x.ellipse(48 * k, 50.4 * k, 2.8 * k, (0.5 + open * 1.4) * k, 0, 0, 7); x.fill();
      }
    }
    x.restore();
    // drifting motes: golden when pleased, embers at war
    if (L.war || L.mood === 'happy') {
      L.motes.forEach(function (p) {
        var py = (p[1] - t * 0.05 * p[2]) % 1; if (py < 0) py += 1;
        var px = p[0] + Math.sin(t * p[2] + p[3]) * 0.02;
        x.globalAlpha = (L.war ? 0.75 : 0.5) * Math.sin(py * Math.PI);
        x.fillStyle = L.war ? (p[2] > 0.8 ? '#ffcf6a' : '#ff6a2a') : '#ffe7a0';
        x.beginPath(); x.arc(px * w, py * h, (L.war ? 1.6 : 1.3) * (w / 140), 0, 7); x.fill();
      });
      x.globalAlpha = 1;
    }
    x.strokeStyle = L.war ? '#c9502a' : '#c9a24a'; x.lineWidth = Math.max(2, w / 50);
    x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, 7); x.stroke();
  }

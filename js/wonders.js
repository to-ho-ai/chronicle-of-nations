/* Chronicle of Nations — wonder pictures and lore.
   WonderArt.draw(canvas, id) paints an original picture of a wonder, drawn entirely in code, on a 480x270 scene
   scaled to the canvas. WonderArt.LORE[id] = { q: quote, by: who said or wrote it, real: true for a genuine
   historical quotation (public-domain sources only), false for a line written for this game }. */
var WonderArt = (function () {
  var W = 480, H = 270;

  var LORE = {
    pyramids: { q: 'Man fears Time, yet Time fears the Pyramids.', by: 'Arab proverb', real: true },
    colossus: { q: 'Few men can clasp the thumb in their arms, and the fingers are larger than most statues.', by: 'Pliny the Elder, Natural History (trans. Bostock and Riley, 1855)', real: true },
    gardens: { q: 'A mountain of green raised on a plain of dust, so that a queen far from home might see her hills again.', by: 'The Chronicle', real: false },
    lighthouse: { q: 'Its fire is the first thing a sailor sees of the city, and the last thing he forgets.', by: 'The Chronicle', real: false },
    greatwall: { q: 'Stone laid across mountains by a million hands, so that the fields behind it might sleep.', by: 'The Chronicle', real: false },
    greatlib: { q: 'Every ship that came to harbour gave up its books to be copied; the city kept the copies, and the knowledge of the world.', by: 'The Chronicle', real: false },
    artemis: { q: 'Lo, apart from Olympus, the Sun never looked on aught so grand.', by: 'Antipater of Sidon, Greek Anthology (trans. W. R. Paton, 1917)', real: true },
    marcopolo: { q: 'I have not told half of what I saw.', by: 'Marco Polo, on his deathbed, as reported by Jacopo d’Acqui', real: true },
    observatory: { q: 'They moved the Earth from the centre of everything, and found the heavens made more sense without it there.', by: 'The Chronicle', real: false },
    suntzu: { q: 'All warfare is based on deception.', by: 'Sun Tzu, The Art of War (trans. Lionel Giles, 1910)', real: true },
    kingrichard: { q: 'Every mason, smith and carpenter in the land was called to the work, and the walls rose faster than the songs about them.', by: 'The Chronicle', real: false },
    michelangelo: { q: 'He lay on his back beneath the ceiling for four years, and when the scaffolds came down the city fell silent.', by: 'The Chronicle', real: false },
    magellan: { q: 'Five ships sailed west to find the edge of the world. One came home, having gone all the way around it.', by: 'The Chronicle', real: false },
    leonardo: { q: 'His notebooks held flying machines, diving suits and a hundred engines no one would build for centuries.', by: 'The Chronicle', real: false },
    shakespeare: { q: 'All the world’s a stage, and all the men and women merely players.', by: 'William Shakespeare, As You Like It (1599)', real: true },
    bach: { q: 'Soli Deo gloria. (To God alone the glory.)', by: 'J. S. Bach, written at the end of his scores', real: true },
    newton: { q: 'If I have seen further it is by standing on the shoulders of Giants.', by: 'Isaac Newton, letter to Robert Hooke (1675)', real: true },
    smith: { q: 'It is not from the benevolence of the butcher, the brewer, or the baker that we expect our dinner, but from their regard to their own interest.', by: 'Adam Smith, The Wealth of Nations (1776)', real: true },
    darwin: { q: 'From so simple a beginning endless forms most beautiful and most wonderful have been, and are being, evolved.', by: 'Charles Darwin, On the Origin of Species (1859)', real: true },
    liberty: { q: 'Give me your tired, your poor, your huddled masses yearning to breathe free.', by: 'Emma Lazarus, The New Colossus (1883)', real: true },
    eiffel: { q: 'Seven thousand tonnes of iron, raised for a fair and meant to come down in twenty years. It never did.', by: 'The Chronicle', real: false },
    suffrage: { q: 'Failure is impossible.', by: 'Susan B. Anthony (1906)', real: true },
    hoover: { q: 'This morning I came, I saw and I was conquered, as everyone would be who sees for the first time this great feat of mankind.', by: 'Franklin D. Roosevelt, at the dedication of Boulder Dam (1935)', real: true },
    apollo: { q: 'That’s one small step for man, one giant leap for mankind.', by: 'Neil Armstrong, on the Moon (1969)', real: true },
    internet: { q: 'A library with no walls, a market with no closing hour, a town square the size of the world.', by: 'The Chronicle', real: false },
    un: { q: 'To save succeeding generations from the scourge of war.', by: 'Charter of the United Nations, preamble (1945)', real: true },
    cancer: { q: 'For the first time in history, the word that every family feared became a word for something that could be cured.', by: 'The Chronicle', real: false }
  };

  /* ---------- drawing helpers ---------- */
  function rng(seed) { var s = 0; for (var i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function P(x, pts, fill) { x.beginPath(); x.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } }
  function Rc(x, a, b, w, h, fill) { x.fillStyle = fill; x.fillRect(a, b, w, h); }
  function C(x, a, b, r, fill) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fillStyle = fill; x.fill(); }
  function E(x, a, b, rx, ry, fill) { x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, Math.PI * 2); x.fillStyle = fill; x.fill(); }
  function L(x, a, b, c, d, col, w) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.strokeStyle = col; x.lineWidth = w || 1; x.stroke(); }
  function lin(x, y0, y1, stops) { var g = x.createLinearGradient(0, y0, 0, y1); stops.forEach(function (s, i) { g.addColorStop(i / (stops.length - 1), s); }); return g; }
  function sky(x, stops, h) { x.fillStyle = lin(x, 0, h || H, stops); x.fillRect(0, 0, W, H); }
  function sun(x, a, b, r, col, glow) {
    var g = x.createRadialGradient(a, b, r * 0.4, a, b, r * (glow || 4)); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H); C(x, a, b, r, col);
  }
  function stars(x, n, maxY, r) { for (var i = 0; i < n; i++) { x.globalAlpha = 0.35 + r() * 0.65; C(x, r() * W, r() * maxY, r() < 0.1 ? 1.4 : 0.8, '#fff'); } x.globalAlpha = 1; }
  function hills(x, base, amp, col, r, step) {
    x.beginPath(); x.moveTo(0, H); x.lineTo(0, base);
    var ph = r() * 6, ph2 = r() * 6;
    for (var X = 0; X <= W; X += step || 8) x.lineTo(X, base - amp * (0.55 + 0.3 * Math.sin(X / 70 + ph) + 0.15 * Math.sin(X / 23 + ph2)));
    x.lineTo(W, H); x.closePath(); x.fillStyle = col; x.fill();
  }
  function sea(x, y0, top, bottom, r) {
    x.fillStyle = lin(x, y0, H, [top, bottom]); x.fillRect(0, y0, W, H - y0);
    x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = 1;
    for (var i = 0; i < 40; i++) { var yy = y0 + 4 + r() * (H - y0 - 4), xx = r() * W, ww = 6 + r() * 18 * (yy - y0) / (H - y0 + 1); L(x, xx, yy, xx + ww, yy, 'rgba(255,255,255,' + (0.08 + r() * 0.18) + ')', 1); }
  }
  function cloud(x, a, b, s, col) { x.fillStyle = col || 'rgba(255,255,255,.75)'; [[0, 0, 18], [16, -6, 14], [30, 2, 15], [-14, 4, 11], [44, 6, 10]].forEach(function (c) { x.beginPath(); x.arc(a + c[0] * s, b + c[1] * s, c[2] * s, 0, 7); x.fill(); }); }
  function birds(x, n, r, col) { x.strokeStyle = col || 'rgba(30,30,40,.7)'; x.lineWidth = 1.3; for (var i = 0; i < n; i++) { var a = 60 + r() * 360, b = 30 + r() * 60, s = 3 + r() * 3; x.beginPath(); x.moveTo(a - s, b); x.quadraticCurveTo(a - s / 2, b - s / 2, a, b); x.quadraticCurveTo(a + s / 2, b - s / 2, a + s, b); x.stroke(); } }
  function columns(x, x0, y0, n, gap, cw, ch, lit, dark) {
    for (var i = 0; i < n; i++) { var cx = x0 + i * gap; Rc(x, cx, y0, cw, ch, lit); Rc(x, cx + cw * 0.62, y0, cw * 0.38, ch, dark); Rc(x, cx - 1.5, y0 - 3, cw + 3, 3, lit); Rc(x, cx - 1.5, y0 + ch, cw + 3, 3, lit); }
  }
  function flag(x, a, b, h, col, wave) { L(x, a, b, a, b - h, '#3a3026', 1.6); x.beginPath(); x.moveTo(a, b - h); x.quadraticCurveTo(a + 9, b - h - 3 + (wave || 0), a + 18, b - h + 1); x.lineTo(a + 18, b - h + 11); x.quadraticCurveTo(a + 9, b - h + 8 + (wave || 0), a, b - h + 10); x.closePath(); x.fillStyle = col; x.fill(); }
  function person(x, a, b, s, col) { C(x, a, b - 11 * s, 2.4 * s, col); P(x, [a - 3 * s, b, a - 2.4 * s, b - 8.5 * s, a + 2.4 * s, b - 8.5 * s, a + 3 * s, b], col); }
  function crenel(x, a, b, w, h, col) { for (var X = a; X < a + w - 1; X += h * 2) Rc(x, X, b - h, h, h, col); }

  /* ---------- the scenes ---------- */
  var SC = {
    pyramids: function (x, r) {
      sky(x, ['#f6b46a', '#f9d79a', '#fbe7bf'], 190); sun(x, 380, 120, 20, '#fff1c4', 5);
      hills(x, 196, 10, '#e2b36d', r, 12);
      [[300, 200, 82, 118], [170, 206, 118, 162], [72, 212, 44, 64]].forEach(function (p) {
        P(x, [p[0] - p[2], p[1], p[0], p[1] - p[3], p[0] + p[2], p[1]], '#d9a75a');
        P(x, [p[0], p[1] - p[3], p[0] + p[2], p[1], p[0] + p[2] * 0.18, p[1]], '#a8763a');
        x.strokeStyle = 'rgba(120,80,40,.25)'; for (var k = 1; k < 9; k++) { var yy = p[1] - p[3] * k / 9, ww = p[2] * (1 - k / 9); L(x, p[0] - ww, yy, p[0] + ww * 0.2, yy, 'rgba(120,80,40,.22)', 1); }
      });
      Rc(x, 0, 205, W, 65, '#e7bf7c'); x.fillStyle = lin(x, 205, 270, ['#e7bf7c', '#c99551']); x.fillRect(0, 205, W, 65);
      [[400, 236], [418, 238], [436, 235]].forEach(function (c, i) { E(x, c[0], c[1] - 9, 7, 5, '#5a3d22'); Rc(x, c[0] - 5, c[1] - 6, 2, 8, '#5a3d22'); Rc(x, c[0] + 3, c[1] - 6, 2, 8, '#5a3d22'); C(x, c[0] + 8, c[1] - 15, 2.5, '#5a3d22'); L(x, c[0] + 5, c[1] - 10, c[0] + 8, c[1] - 15, '#5a3d22', 2); });
      birds(x, 3, r);
    },
    colossus: function (x, r) {
      sky(x, ['#6fb6e8', '#b9def5', '#f2efe0'], 180); cloud(x, 90, 60, 1); cloud(x, 360, 40, 0.8);
      sea(x, 180, '#3a8cc0', '#1f5a86', r);
      Rc(x, 120, 170, 60, 40, '#cfc3a5'); Rc(x, 300, 170, 60, 40, '#cfc3a5'); Rc(x, 150, 170, 30, 40, '#ab9f82'); Rc(x, 330, 170, 30, 40, '#ab9f82');
      var bz = '#b87a3a', bd = '#8c5726';
      P(x, [146, 170, 162, 170, 226, 112, 210, 104], bz); P(x, [334, 170, 318, 170, 254, 112, 270, 104], bd);     // legs astride the harbour
      P(x, [204, 116, 276, 116, 268, 96, 212, 96], bd);                                                          // kilt
      P(x, [212, 98, 268, 98, 278, 52, 202, 52], bz); P(x, [240, 52, 278, 52, 268, 98, 240, 98], bd);            // torso
      Rc(x, 234, 40, 12, 14, bz); C(x, 240, 32, 11, bz); C(x, 244, 32, 9, bd);                                   // neck and head
      for (var k = 0; k < 7; k++) { var ang = -Math.PI / 2 + (k - 3) * 0.32; L(x, 240 + Math.cos(ang) * 11, 32 + Math.sin(ang) * 11, 240 + Math.cos(ang) * 18, 32 + Math.sin(ang) * 18, '#e8b25a', 2.5); }
      P(x, [270, 54, 280, 58, 304, 14, 296, 10], bz);                                                            // raised arm with the torch
      Rc(x, 294, 2, 10, 10, '#8c5726'); sun(x, 299, 0, 6, '#ffd36a', 5);
      P(x, [206, 54, 198, 58, 192, 100, 200, 102], bd);                                                          // the other arm
      // a ship sailing between the legs
      P(x, [212, 198, 268, 198, 260, 208, 220, 208], '#6b3d1f'); L(x, 240, 198, 240, 160, '#4a2a14', 2); P(x, [241, 164, 262, 168, 241, 194], '#f2e6c8');
    },
    gardens: function (x, r) {
      sky(x, ['#79b7e0', '#bfe0f2', '#f4ead2'], 200); sun(x, 80, 50, 14, '#fff6d6', 4);
      Rc(x, 0, 220, W, 50, '#d8b57a');
      var tiers = [[90, 216, 300, 34], [120, 182, 240, 34], [150, 148, 180, 34], [180, 114, 120, 34]];
      tiers.forEach(function (t, i) {
        Rc(x, t[0], t[1] - t[3], t[2], t[3], '#c99a5e'); Rc(x, t[0], t[1] - t[3], t[2], 5, '#e2bd83');
        for (var a = t[0] + 10; a < t[0] + t[2] - 6; a += 22) { x.fillStyle = '#7a5532'; x.beginPath(); x.moveTo(a, t[1]); x.lineTo(a, t[1] - t[3] + 9); x.arc(a + 7, t[1] - t[3] + 9, 7, Math.PI, 0); x.lineTo(a + 14, t[1]); x.fill(); }
        for (var g = 0; g < t[2] / 9; g++) { var gx = t[0] + 4 + g * 9 + r() * 4; C(x, gx, t[1] - t[3] + 1, 6 + r() * 3, ['#3f8a3a', '#4e9e3e', '#2f7231'][g % 3]); x.strokeStyle = '#3c7d34'; x.lineWidth = 2; x.beginPath(); x.moveTo(gx, t[1] - t[3] + 3); x.quadraticCurveTo(gx + 3, t[1] - t[3] + 14, gx - 1, t[1] - t[3] + 14 + r() * 12); x.stroke(); }
        if (i % 2 === 0) for (var f = 0; f < 6; f++) C(x, t[0] + 10 + r() * (t[2] - 20), t[1] - t[3] + 3 + r() * 8, 1.8, ['#ff8fb1', '#ffd34d', '#ffffff'][f % 3]);
      });
      [[50, 220], [420, 220], [440, 224]].forEach(function (p) { L(x, p[0], p[1], p[0] + 4, p[1] - 60, '#7a5a35', 4); for (var k = 0; k < 6; k++) { var ang = k / 6 * Math.PI * 2; x.strokeStyle = '#3f8a3a'; x.lineWidth = 4; x.beginPath(); x.moveTo(p[0] + 4, p[1] - 60); x.quadraticCurveTo(p[0] + 4 + Math.cos(ang) * 14, p[1] - 70, p[0] + 4 + Math.cos(ang) * 24, p[1] - 54 + Math.abs(Math.sin(ang)) * 6); x.stroke(); } });
      Rc(x, 200, 232, 80, 8, '#4f9fd6');
    },
    lighthouse: function (x, r) {
      sky(x, ['#0d1838', '#263a6a', '#6a5a7a'], 200); stars(x, 80, 150, r);
      sea(x, 200, '#22365e', '#0d1a33', r);
      P(x, [140, 210, 180, 190, 320, 190, 350, 210], '#3d3a36');
      Rc(x, 196, 130, 88, 62, '#d9d0bd'); Rc(x, 252, 130, 32, 62, '#a89f8c');
      Rc(x, 210, 80, 60, 52, '#e2dac8'); Rc(x, 250, 80, 20, 52, '#b3aa96');
      Rc(x, 222, 46, 36, 36, '#e9e2d2'); Rc(x, 246, 46, 12, 36, '#bdb4a0');
      crenel(x, 196, 130, 88, 5, '#d9d0bd'); crenel(x, 210, 80, 60, 5, '#e2dac8');
      var g = x.createRadialGradient(240, 36, 2, 240, 36, 120); g.addColorStop(0, 'rgba(255,214,120,.9)'); g.addColorStop(1, 'rgba(255,190,90,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(255,220,140,.16)'; P(x, [240, 36, 0, 0, 0, 70]); x.fill(); P(x, [240, 36, W, 10, W, 80]); x.fill();
      C(x, 240, 36, 9, '#fff0b8'); P(x, [232, 40, 240, 22, 248, 40], '#ffb347');
      for (var i = 0; i < 6; i++) Rc(x, 220 + i * 8, 140 + (i % 2) * 18, 4, 8, '#5a4a30');
      P(x, [60, 232, 110, 232, 104, 240, 66, 240], '#2a1a10'); L(x, 85, 232, 85, 200, '#2a1a10', 2); P(x, [86, 204, 102, 208, 86, 228], '#c9b98f');
    },
    greatwall: function (x, r) {
      sky(x, ['#9cc8e6', '#d5e8f2', '#eef0e4'], 180); cloud(x, 380, 50, 0.9);
      hills(x, 120, 50, '#8aa0a6', r, 10); hills(x, 170, 60, '#5f8a52', r, 8); hills(x, 230, 40, '#4a7a40', r, 8);
      var pts = []; for (var X = -10; X <= W + 10; X += 6) pts.push([X, 158 - 34 * Math.sin(X / 90 + 0.6) - 10 * Math.sin(X / 31)]);
      x.lineCap = 'round';
      for (var i = 1; i < pts.length; i++) { L(x, pts[i - 1][0], pts[i - 1][1] + 6, pts[i][0], pts[i][1] + 6, '#8d7c64', 14); }
      for (i = 1; i < pts.length; i++) { L(x, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], '#c9b896', 12); }
      for (i = 0; i < pts.length; i += 2) Rc(x, pts[i][0] - 2, pts[i][1] - 10, 4, 5, '#b3a07c');
      x.lineCap = 'butt';
      [8, 26, 46, 66].forEach(function (k) { var p = pts[Math.min(k, pts.length - 1)]; Rc(x, p[0] - 11, p[1] - 30, 22, 30, '#bba985'); Rc(x, p[0] + 3, p[1] - 30, 8, 30, '#96845f'); crenel(x, p[0] - 12, p[1] - 30, 24, 4, '#bba985'); Rc(x, p[0] - 3, p[1] - 22, 5, 8, '#4a3a2a'); });
      birds(x, 4, r);
    },
    greatlib: function (x, r) {
      sky(x, ['#e6c28a', '#f1dcb2', '#f6ead0'], 200); sun(x, 410, 60, 12, '#fff3d0', 4);
      Rc(x, 0, 226, W, 44, '#cbb48c');
      for (var s = 0; s < 4; s++) Rc(x, 70 + s * 6, 226 - s * 6, 340 - s * 12, 6, s % 2 ? '#e8dcc2' : '#d8cbae');
      Rc(x, 94, 110, 292, 94, '#6a4a2e');
      for (var sh = 0; sh < 4; sh++) for (var b = 0; b < 30; b++) { var bx = 100 + b * 9.5 + r() * 2; E(x, bx, 128 + sh * 20, 3.2, 6, ['#efe2c0', '#e3d1a6', '#f7edd5'][b % 3]); E(x, bx, 122 + sh * 20, 3.2, 1.6, '#b58b4c'); }
      columns(x, 96, 112, 9, 34, 14, 92, '#f1e8d4', '#cdbfa2');
      Rc(x, 86, 98, 308, 14, '#e9dfc8'); Rc(x, 86, 96, 308, 3, '#cdbfa2');
      P(x, [80, 96, 240, 50, 400, 96], '#efe5cf'); P(x, [104, 90, 240, 60, 376, 90], '#d9ccb0');
      C(x, 240, 78, 8, '#c9a24a');
      person(x, 150, 222, 1.2, '#6b3a3a'); person(x, 320, 222, 1.2, '#3a4a6b'); Rc(x, 155, 205, 10, 3, '#efe2c0');
    },
    artemis: function (x, r) {
      sky(x, ['#8ec5ea', '#cfe6f3', '#f3efe2'], 200); cloud(x, 70, 40, 0.8); cloud(x, 390, 70, 0.7);
      hills(x, 190, 30, '#9fb08a', r, 10);
      Rc(x, 0, 228, W, 42, '#b9a982');
      for (var s = 0; s < 3; s++) Rc(x, 40 + s * 8, 228 - s * 7, 400 - s * 16, 7, s % 2 ? '#ece4d2' : '#d9cfba');
      Rc(x, 70, 104, 340, 103, '#a89c84');
      columns(x, 66, 104, 13, 27.5, 12, 103, '#f6f0e3', '#d6ccb8');
      for (var k = 0; k < 13; k++) { C(x, 66 + k * 27.5 + 1, 101, 3, '#f6f0e3'); C(x, 66 + k * 27.5 + 11, 101, 3, '#f6f0e3'); }
      Rc(x, 56, 86, 368, 14, '#efe8d8'); Rc(x, 56, 92, 368, 3, '#c99a4a');
      P(x, [50, 86, 240, 40, 430, 86], '#f3ede0'); P(x, [76, 80, 240, 50, 404, 80], '#ddd2bd');
      for (k = 0; k < 7; k++) person(x, 160 + k * 26, 78, 0.9, '#c4b79c');
    },
    marcopolo: function (x, r) {
      sky(x, ['#3b2a5a', '#c4646a', '#f4a95e', '#f9d48a'], 200); sun(x, 240, 178, 30, '#ffd98a', 3);
      hills(x, 196, 14, '#b06a3c', r, 12);
      x.fillStyle = '#d8955a'; x.beginPath(); x.moveTo(0, H); x.lineTo(0, 214); x.quadraticCurveTo(120, 188, 250, 214); x.quadraticCurveTo(370, 236, W, 206); x.lineTo(W, H); x.fill();
      x.fillStyle = '#c27c46'; x.beginPath(); x.moveTo(0, H); x.lineTo(0, 246); x.quadraticCurveTo(200, 228, W, 252); x.lineTo(W, H); x.fill();
      // a far city of domes and towers
      [[60, 192], [90, 190]].forEach(function (p) { Rc(x, p[0] - 9, p[1] - 14, 18, 14, '#8a4a3a'); C(x, p[0], p[1] - 14, 9, '#8a4a3a'); });
      Rc(x, 76, 160, 5, 32, '#8a4a3a');
      for (var k = 0; k < 4; k++) {
        var cx = 200 + k * 58, cy = 222 + Math.sin(k) * 4, c = '#2b1a14';
        E(x, cx, cy - 18, 16, 8, c); C(x, cx - 3, cy - 28, 6, c); C(x, cx + 6, cy - 26, 5, c);
        Rc(x, cx - 12, cy - 14, 3, 16, c); Rc(x, cx - 5, cy - 14, 3, 16, c); Rc(x, cx + 5, cy - 14, 3, 16, c); Rc(x, cx + 11, cy - 14, 3, 16, c);
        L(x, cx + 14, cy - 22, cx + 22, cy - 34, c, 5); E(x, cx + 25, cy - 35, 6, 3.5, c);
        if (k === 1) person(x, cx - 2, cy - 26, 0.9, c);
        if (k) L(x, cx - 16, cy - 20, cx - 34, cy - 30, 'rgba(43,26,20,.6)', 1);
      }
    },
    observatory: function (x, r) {
      sky(x, ['#06081a', '#141c44', '#2c3a6e'], 220); stars(x, 140, 200, r);
      x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1; for (var o = 0; o < 4; o++) { x.beginPath(); x.ellipse(240, 300, 160 + o * 50, 160 + o * 50, 0, Math.PI * 1.15, Math.PI * 1.85); x.stroke(); }
      C(x, 400, 50, 16, '#f2edd8'); C(x, 407, 46, 14, '#06081a');
      hills(x, 230, 18, '#1a2030', r, 10);
      Rc(x, 196, 120, 88, 110, '#5a5048'); Rc(x, 250, 120, 34, 110, '#433b35');
      x.beginPath(); x.arc(240, 120, 48, Math.PI, 0); x.fillStyle = '#8a8f96'; x.fill();
      x.beginPath(); x.arc(240, 120, 48, Math.PI * 1.5, 0); x.lineTo(240, 120); x.fillStyle = '#6a6f76'; x.fill();
      P(x, [236, 74, 246, 74, 246, 120, 236, 120], '#22283a');
      L(x, 240, 98, 290, 52, '#c99a4a', 7); L(x, 240, 98, 290, 52, '#e2b866', 3);
      [[214, 150], [214, 190], [262, 150], [262, 190]].forEach(function (w) { Rc(x, w[0], w[1], 8, 14, '#ffd27a'); });
      Rc(x, 226, 206, 28, 24, '#2a2420');
    },
    suntzu: function (x, r) {
      sky(x, ['#e8d6b0', '#f2e6cc', '#f6eedc'], 200); sun(x, 90, 60, 16, '#e05a3a', 2.4);
      hills(x, 150, 50, '#b8b4a2', r, 10); hills(x, 190, 40, '#8a9a82', r, 10);
      Rc(x, 0, 214, W, 56, '#cdb98e');
      Rc(x, 170, 130, 140, 70, '#8a2a20'); for (var k = 0; k < 6; k++) Rc(x, 176 + k * 24, 140, 8, 60, '#6a1c16');
      x.fillStyle = '#2a2a2a'; x.beginPath(); x.moveTo(140, 132); x.quadraticCurveTo(180, 126, 190, 100); x.lineTo(290, 100); x.quadraticCurveTo(300, 126, 340, 132); x.lineTo(320, 136); x.lineTo(160, 136); x.fill();
      x.beginPath(); x.moveTo(168, 102); x.quadraticCurveTo(200, 96, 206, 76); x.lineTo(274, 76); x.quadraticCurveTo(280, 96, 312, 102); x.fill();
      Rc(x, 196, 102, 88, 10, '#8a2a20');
      Rc(x, 150, 200, 180, 14, '#b0a080');
      for (var row = 0; row < 2; row++) for (var s = 0; s < 14; s++) { var sx = 40 + s * 30 + row * 15, sy = 240 + row * 16; if (sx > 140 && sx < 340 && row === 0) continue; person(x, sx, sy, 0.9, '#3a2a20'); L(x, sx + 4, sy - 4, sx + 4, sy - 24, '#3a2a20', 1); }
      flag(x, 140, 214, 60, '#c0392b', 2); flag(x, 330, 214, 60, '#c0392b', -2); flag(x, 60, 240, 54, '#2a2a2a', 1);
    },
    kingrichard: function (x, r) {
      sky(x, ['#7fb0d8', '#c4ddee', '#eeeadc'], 200); cloud(x, 120, 50, 1); cloud(x, 400, 80, 0.7);
      hills(x, 200, 40, '#7a9a5a', r, 10);
      Rc(x, 0, 230, W, 40, '#6f8f4a');
      var st = '#b5aa94', sd = '#8f856f';
      Rc(x, 110, 130, 260, 90, st); Rc(x, 300, 130, 70, 90, sd); crenel(x, 110, 130, 260, 7, st);
      [[100, 90, 40], [340, 90, 40], [210, 60, 60]].forEach(function (t) { Rc(x, t[0], t[1], t[2], 220 - t[1], st); Rc(x, t[0] + t[2] * 0.65, t[1], t[2] * 0.35, 220 - t[1], sd); crenel(x, t[0] - 2, t[1], t[2] + 4, 7, st); });
      x.fillStyle = '#3a2a1a'; x.beginPath(); x.moveTo(222, 220); x.lineTo(222, 186); x.arc(240, 186, 18, Math.PI, 0); x.lineTo(258, 220); x.fill();
      for (var k = 0; k < 6; k++) L(x, 226 + k * 6, 172, 226 + k * 6, 220, '#6a5a40', 1.5);
      [[118, 120], [358, 120], [236, 90]].forEach(function (w) { Rc(x, w[0], w[1], 6, 14, '#2a2018'); });
      flag(x, 240, 60, 30, '#f2f0e8', 1); P(x, [248, 32, 252, 32, 252, 40, 248, 40], '#c0392b'); P(x, [244, 35, 256, 35, 256, 37, 244, 37], '#c0392b');
      flag(x, 120, 90, 24, '#c0392b', -1); flag(x, 360, 90, 24, '#2a4a8a', 2);
      P(x, [60, 230, 70, 200, 80, 230], '#6a5a40'); P(x, [400, 230, 410, 205, 420, 230], '#6a5a40');
    },
    michelangelo: function (x, r) {
      sky(x, ['#f0b87a', '#f6d8a8', '#f9ecd4'], 200); sun(x, 70, 150, 18, '#fff0c8', 4);
      Rc(x, 0, 228, W, 42, '#c9b48a');
      Rc(x, 120, 150, 240, 78, '#e6d6b6'); Rc(x, 300, 150, 60, 78, '#c7b593');
      columns(x, 140, 160, 8, 28, 10, 66, '#f6ecd6', '#d9c7a4');
      P(x, [110, 150, 240, 118, 370, 150], '#efe2c6');
      Rc(x, 186, 100, 108, 30, '#e6d6b6'); columns(x, 192, 102, 8, 13.5, 6, 26, '#f6ecd6', '#d9c7a4');
      x.beginPath(); x.moveTo(178, 100); x.bezierCurveTo(178, 30, 302, 30, 302, 100); x.fillStyle = '#8a9aa8'; x.fill();
      x.beginPath(); x.moveTo(240, 46); x.bezierCurveTo(290, 46, 302, 70, 302, 100); x.lineTo(240, 100); x.fillStyle = '#6d7d8c'; x.fill();
      x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1.5; for (var k = -3; k <= 3; k++) { x.beginPath(); x.moveTo(240 + k * 18, 100); x.quadraticCurveTo(240 + k * 10, 54, 240, 46); x.stroke(); }
      Rc(x, 230, 28, 20, 18, '#efe2c6'); P(x, [228, 28, 240, 16, 252, 28], '#8a9aa8'); L(x, 240, 16, 240, 4, '#c99a4a', 2); L(x, 235, 9, 245, 9, '#c99a4a', 2);
      for (var p = 0; p < 9; p++) person(x, 60 + p * 44 + r() * 10, 252, 1, ['#5a3a2a', '#3a4a6a', '#6a2a2a'][p % 3]);
    },
    magellan: function (x, r) {
      sky(x, ['#5aa0d8', '#a8d2ee', '#e6f0f0'], 160); cloud(x, 80, 50, 1.1); cloud(x, 330, 34, 0.8); cloud(x, 430, 90, 0.6);
      sea(x, 160, '#2f7fb4', '#164a73', r);
      function ship(a, b, s) {
        x.fillStyle = '#5a3418'; x.beginPath(); x.moveTo(a - 44 * s, b - 14 * s); x.lineTo(a + 46 * s, b - 18 * s); x.quadraticCurveTo(a + 36 * s, b + 4 * s, a + 20 * s, b + 6 * s); x.lineTo(a - 26 * s, b + 6 * s); x.quadraticCurveTo(a - 40 * s, b, a - 44 * s, b - 14 * s); x.fill();
        Rc(x, a - 44 * s, b - 24 * s, 16 * s, 10 * s, '#6a4020');
        [[-20, 60], [6, 74], [30, 50]].forEach(function (m) {
          L(x, a + m[0] * s, b - 14 * s, a + m[0] * s, b - (14 + m[1]) * s, '#3a2410', 2 * s);
          for (var k = 0; k < 2; k++) { var top = b - (14 + m[1] - 6 - k * m[1] * 0.45) * s, hh = m[1] * 0.38 * s; x.fillStyle = '#f4ecd6'; x.beginPath(); x.moveTo(a + (m[0] - 14 + k * 2) * s, top); x.quadraticCurveTo(a + (m[0] + 4) * s, top + hh * 0.5, a + (m[0] - 14 + k * 2) * s, top + hh); x.lineTo(a + (m[0] + 14 - k * 2) * s, top + hh); x.quadraticCurveTo(a + (m[0] + 22) * s, top + hh * 0.5, a + (m[0] + 14 - k * 2) * s, top); x.fill(); }
        });
        P(x, [a + 46 * s, b - 18 * s, a + 70 * s, b - 30 * s, a + 46 * s, b - 22 * s], '#3a2410');
        flag(x, a + 6 * s, b - 88 * s, 10 * s, '#c0392b', 1);
      }
      ship(360, 190, 0.55); ship(110, 204, 0.7); ship(250, 236, 1);
      birds(x, 3, r, 'rgba(255,255,255,.8)');
    },
    leonardo: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#efe0bc', '#e2cd9e']); x.fillRect(0, 0, W, H);
      for (var k = 0; k < 900; k++) { x.globalAlpha = 0.05; C(x, r() * W, r() * H, r() * 2, '#7a5a2a'); } x.globalAlpha = 1;
      var ink = 'rgba(70,45,20,.85)';
      x.strokeStyle = ink; x.lineWidth = 1.4;
      // a flying machine: two great ribbed wings
      [[-1], [1]].forEach(function (sd) {
        var s0 = sd[0];
        x.beginPath(); x.moveTo(240, 110); x.quadraticCurveTo(240 + s0 * 90, 40, 240 + s0 * 190, 70); x.quadraticCurveTo(240 + s0 * 120, 110, 240 + s0 * 150, 150); x.quadraticCurveTo(240 + s0 * 80, 120, 240, 120); x.stroke();
        for (var i = 1; i < 7; i++) { x.beginPath(); x.moveTo(240, 112); x.quadraticCurveTo(240 + s0 * (20 + i * 16), 60 + i * 2, 240 + s0 * (60 + i * 20), 74 + i * 10); x.stroke(); }
      });
      x.beginPath(); x.ellipse(240, 118, 14, 8, 0, 0, 7); x.stroke(); L(x, 240, 126, 240, 160, ink, 1.4); L(x, 226, 160, 254, 160, ink, 1.4);
      // a gear train
      function gear(a, b, rad, n) { x.beginPath(); for (var i = 0; i <= n * 2; i++) { var ang = i / (n * 2) * Math.PI * 2, rr = i % 2 ? rad : rad * 0.82; x.lineTo(a + Math.cos(ang) * rr, b + Math.sin(ang) * rr); } x.stroke(); x.beginPath(); x.arc(a, b, rad * 0.25, 0, 7); x.stroke(); for (i = 0; i < 4; i++) L(x, a, b, a + Math.cos(i * 1.57) * rad * 0.7, b + Math.sin(i * 1.57) * rad * 0.7, ink, 1); }
      gear(90, 210, 30, 12); gear(138, 222, 20, 8); gear(380, 212, 26, 10);
      // a screw (the aerial screw)
      x.beginPath(); for (var t = 0; t < 40; t++) { var yy = 190 + t * 1.6, ww = 30 - t * 0.4; x.lineTo(300 + Math.cos(t * 0.6) * ww, yy - Math.sin(t * 0.6) * 4); } x.stroke(); L(x, 300, 186, 300, 258, ink, 1.4);
      // mirror-writing scribbles
      for (var ln = 0; ln < 5; ln++) { x.beginPath(); var sx = 340 + r() * 20; for (var j = 0; j < 22; j++) x.lineTo(sx + j * 5, 20 + ln * 10 + Math.sin(j * 2.1 + ln) * 2); x.stroke(); }
      for (ln = 0; ln < 4; ln++) { x.beginPath(); for (j = 0; j < 18; j++) x.lineTo(20 + j * 5, 24 + ln * 10 + Math.sin(j * 1.7 + ln) * 2); x.stroke(); }
    },
    shakespeare: function (x, r) {
      sky(x, ['#8fb4d6', '#c8dbe8', '#ece6d6'], 200); cloud(x, 380, 50, 1, 'rgba(255,255,255,.7)'); cloud(x, 60, 80, 0.7);
      Rc(x, 0, 226, W, 44, '#7f8f5a');
      // a round timber playhouse
      x.fillStyle = '#efe6d2'; x.fillRect(110, 110, 260, 116);
      x.fillStyle = '#d8ccb2'; x.fillRect(290, 110, 80, 116);
      x.strokeStyle = '#4a3220'; x.lineWidth = 3;
      for (var k = 0; k <= 10; k++) L(x, 110 + k * 26, 110, 110 + k * 26, 226, '#4a3220', 3);
      [110, 150, 188, 226].forEach(function (yy) { L(x, 108, yy, 372, yy, '#4a3220', 3); });
      for (k = 0; k < 10; k++) { L(x, 110 + k * 26, 150, 136 + k * 26, 188, '#4a3220', 2); }
      x.fillStyle = '#c9a85a'; x.beginPath(); x.moveTo(98, 112); x.quadraticCurveTo(240, 84, 382, 112); x.lineTo(372, 98); x.quadraticCurveTo(240, 70, 108, 98); x.fill();
      x.strokeStyle = 'rgba(120,90,40,.6)'; x.lineWidth = 1; for (k = 0; k < 30; k++) L(x, 108 + k * 9, 98 + Math.abs(k - 15) * 0.5, 110 + k * 9, 110 + Math.abs(k - 15) * 0.4, 'rgba(120,90,40,.5)', 1);
      Rc(x, 218, 60, 44, 40, '#efe6d2'); P(x, [212, 62, 240, 40, 268, 62], '#c9a85a');
      flag(x, 240, 40, 30, '#e8e2d0', 2); C(x, 249, 15, 3, '#c0392b');
      x.fillStyle = '#3a2618'; x.beginPath(); x.moveTo(226, 226); x.lineTo(226, 198); x.arc(240, 198, 14, Math.PI, 0); x.lineTo(254, 226); x.fill();
      for (var p = 0; p < 8; p++) person(x, 40 + p * 58 + r() * 8, 254, 1, ['#6a2a2a', '#2a3a5a', '#4a5a2a', '#5a3a1a'][p % 4]);
    },
    bach: function (x, r) {
      sky(x, ['#2a2a4a', '#5a4a6e', '#b58a7a'], 210); stars(x, 40, 90, r);
      Rc(x, 0, 230, W, 40, '#3a3640');
      var st = '#8a8298', sd = '#6a6278';
      Rc(x, 110, 130, 260, 100, st); Rc(x, 300, 130, 70, 100, sd);
      [[120, 40], [320, 40]].forEach(function (t) { Rc(x, t[0], 70, t[1], 160, st); Rc(x, t[0] + 26, 70, 14, 160, sd); P(x, [t[0] - 4, 72, t[0] + t[1] / 2, 0, t[0] + t[1] + 4, 72], sd); });
      P(x, [104, 132, 240, 76, 376, 132], st);
      x.fillStyle = '#ffcf7a'; x.beginPath(); x.arc(240, 160, 26, 0, 7); x.fill();
      x.strokeStyle = sd; x.lineWidth = 2.5; for (var k = 0; k < 8; k++) L(x, 240, 160, 240 + Math.cos(k * Math.PI / 4) * 26, 160 + Math.sin(k * Math.PI / 4) * 26, sd, 2.5);
      for (k = 0; k < 4; k++) { x.fillStyle = '#ffcf7a'; x.beginPath(); x.moveTo(158 + k * 50 - (k > 1 ? -30 : 0), 230); x.lineTo(158 + k * 50 - (k > 1 ? -30 : 0), 200); x.arc(164 + k * 50 - (k > 1 ? -30 : 0), 200, 6, Math.PI, 0); x.lineTo(170 + k * 50 - (k > 1 ? -30 : 0), 230); x.fill(); }
      Rc(x, 126, 100, 6, 16, '#ffcf7a'); Rc(x, 334, 100, 6, 16, '#ffcf7a');
      // music rising from the doors
      x.fillStyle = '#f6e7b8'; x.strokeStyle = '#f6e7b8'; x.lineWidth = 1.6;
      [[60, 120], [84, 90], [404, 110], [428, 80], [380, 60], [96, 56]].forEach(function (n, i) { x.beginPath(); x.ellipse(n[0], n[1], 5, 3.5, -0.4, 0, 7); x.fill(); L(x, n[0] + 4.5, n[1] - 1, n[0] + 4.5, n[1] - 20, '#f6e7b8', 1.6); if (i % 2) L(x, n[0] + 4.5, n[1] - 20, n[0] + 12, n[1] - 14, '#f6e7b8', 1.6); });
    },
    newton: function (x, r) {
      sky(x, ['#8cc0e6', '#cbe3f2', '#eef0e4'], 200); cloud(x, 360, 40, 0.9);
      Rc(x, 0, 214, W, 56, '#6f9a4a');
      var br = '#c8a882', bd = '#a88a64';
      Rc(x, 40, 110, 300, 104, br); Rc(x, 260, 110, 80, 104, bd); crenel(x, 40, 110, 300, 6, br);
      for (var k = 0; k < 9; k++) { x.fillStyle = '#5a6a7a'; x.beginPath(); x.moveTo(56 + k * 32, 196); x.lineTo(56 + k * 32, 136); x.arc(64 + k * 32, 136, 8, Math.PI, 0); x.lineTo(72 + k * 32, 196); x.fill(); }
      Rc(x, 160, 50, 60, 164, br); Rc(x, 200, 50, 20, 164, bd); crenel(x, 156, 50, 68, 7, br);
      C(x, 190, 82, 14, '#efe6d2'); L(x, 190, 82, 190, 72, '#3a2a1a', 2); L(x, 190, 82, 198, 86, '#3a2a1a', 2);
      // the apple tree
      Rc(x, 392, 150, 12, 70, '#6a4a2a');
      [[398, 120, 46], [370, 140, 30], [428, 138, 32], [398, 96, 30]].forEach(function (c) { C(x, c[0], c[1], c[2], '#3f7a32'); });
      [[380, 120], [410, 104], [424, 140], [372, 146], [400, 134]].forEach(function (a) { C(x, a[0], a[1], 4, '#d23a2a'); });
      C(x, 370, 196, 4.5, '#d23a2a'); L(x, 370, 190, 370, 172, 'rgba(60,60,60,.35)', 1); L(x, 366, 186, 366, 176, 'rgba(60,60,60,.25)', 1);
      person(x, 360, 226, 1.3, '#2a2a3a');
    },
    smith: function (x, r) {
      sky(x, ['#9ec3e0', '#d6e6ef', '#efece2'], 170); cloud(x, 100, 40, 0.9); cloud(x, 340, 60, 1);
      sea(x, 178, '#4a7fa6', '#2a5476', r);
      Rc(x, 0, 196, W, 74, '#8a7a62');
      [[30, 120, 90], [130, 104, 110], [250, 126, 80]].forEach(function (b, i) {
        Rc(x, b[0], b[1], b[2], 196 - b[1], ['#a45a3a', '#c98a5a', '#8a5a4a'][i]); P(x, [b[0] - 4, b[1], b[0] + b[2] / 2, b[1] - 24, b[0] + b[2] + 4, b[1]], '#4a3a32');
        for (var w = 0; w < Math.floor(b[2] / 22); w++) for (var h = 0; h < 3; h++) Rc(x, b[0] + 8 + w * 22, b[1] + 10 + h * 22, 9, 12, '#2a3a4a');
        Rc(x, b[0] + b[2] / 2 - 10, 170, 20, 26, '#3a2a1a');
      });
      // crates, barrels and a merchant ship
      [[60, 214], [76, 214], [68, 202], [300, 216], [316, 216]].forEach(function (c) { Rc(x, c[0], c[1] - 12, 14, 12, '#b08a52'); L(x, c[0], c[1] - 12, c[0] + 14, c[1], '#7a5a32', 1); });
      [[200, 218], [214, 218], [228, 218]].forEach(function (b) { E(x, b[0], b[1] - 7, 6, 8, '#7a4a2a'); Rc(x, b[0] - 6, b[1] - 10, 12, 2, '#3a2a1a'); });
      x.fillStyle = '#3a2418'; x.beginPath(); x.moveTo(350, 180); x.lineTo(460, 176); x.quadraticCurveTo(450, 196, 430, 198); x.lineTo(370, 198); x.quadraticCurveTo(356, 194, 350, 180); x.fill();
      [380, 410, 436].forEach(function (m, i) { L(x, m, 180, m, 100 + i * 8, '#2a1a10', 2); Rc(x, m - 16, 110 + i * 8, 32, 22, '#efe6d0'); Rc(x, m - 13, 136 + i * 6, 26, 18, '#efe6d0'); });
      for (var p = 0; p < 6; p++) person(x, 110 + p * 34, 240 + (p % 2) * 6, 1.1, ['#2a2a3a', '#5a2a2a', '#3a4a2a'][p % 3]);
      C(x, 420, 232, 6, '#e8c04a'); C(x, 432, 236, 6, '#d9ae38'); C(x, 426, 228, 6, '#f2d264');
    },
    darwin: function (x, r) {
      sky(x, ['#5fb0e0', '#a9d6ef', '#ecf2e6'], 170); cloud(x, 120, 44, 0.9); cloud(x, 380, 30, 0.7);
      sea(x, 168, '#2a90b8', '#16577a', r);
      x.fillStyle = '#5a4a3a'; x.beginPath(); x.moveTo(0, H); x.lineTo(0, 190); x.quadraticCurveTo(80, 150, 170, 170); x.quadraticCurveTo(220, 186, 240, H); x.fill();
      x.fillStyle = '#7a6a4a'; x.beginPath(); x.moveTo(0, H); x.lineTo(0, 214); x.quadraticCurveTo(120, 200, 230, H); x.fill();
      [[40, 176], [90, 164], [140, 172]].forEach(function (c) { L(x, c[0], c[1], c[0], c[1] - 20, '#5a7a3a', 3); for (var k = 0; k < 4; k++) E(x, c[0] + (k - 1.5) * 5, c[1] - 22 - (k % 2) * 4, 4, 6, '#6a9a3a'); });
      // a giant tortoise
      x.fillStyle = '#4a4232'; x.beginPath(); x.ellipse(120, 236, 34, 20, 0, Math.PI, 0); x.fill();
      x.strokeStyle = '#6a604a'; x.lineWidth = 1.5; for (var k = 0; k < 3; k++) { x.beginPath(); x.ellipse(98 + k * 22, 228, 9, 6, 0, 0, 7); x.stroke(); }
      E(x, 160, 228, 9, 6, '#5a5240'); Rc(x, 96, 236, 8, 10, '#5a5240'); Rc(x, 136, 236, 8, 10, '#5a5240'); C(x, 164, 226, 1.4, '#111');
      // the ship at anchor
      x.fillStyle = '#2a1a12'; x.beginPath(); x.moveTo(300, 196); x.lineTo(420, 192); x.quadraticCurveTo(410, 210, 392, 212); x.lineTo(320, 212); x.quadraticCurveTo(306, 208, 300, 196); x.fill();
      [330, 362, 394].forEach(function (m, i) { L(x, m, 196, m, 120 + i * 4, '#2a1a10', 2); for (var y = 0; y < 3; y++) L(x, m - 12, 130 + y * 20 + i * 4, m + 12, 130 + y * 20 + i * 4, '#2a1a10', 1.5); });
      flag(x, 394, 124, 8, '#2a4a8a', 1);
      birds(x, 4, r);
    },
    liberty: function (x, r) {
      sky(x, ['#e9a07a', '#f3c79a', '#f8e2bf'], 190); sun(x, 90, 150, 22, '#fff0c8', 4);
      sea(x, 190, '#5a7f9a', '#2f4f66', r);
      P(x, [150, 196, 330, 196, 312, 186, 168, 186], '#8a8270');
      Rc(x, 196, 120, 88, 70, '#b8ad94'); Rc(x, 256, 120, 28, 70, '#9a8f78'); Rc(x, 190, 116, 100, 8, '#c8bea6');
      for (var k = 0; k < 3; k++) Rc(x, 206 + k * 26, 134, 10, 20, '#7a7058');
      var g = '#6fae9a', gd = '#4f8a78';
      P(x, [212, 118, 268, 118, 258, 60, 222, 60], g); P(x, [240, 60, 258, 60, 268, 118, 244, 118], gd);
      x.strokeStyle = gd; x.lineWidth = 1.2; for (k = 0; k < 5; k++) L(x, 224 + k * 7, 66, 220 + k * 9, 116, gd, 1.2);
      C(x, 240, 50, 10, g); C(x, 243, 50, 8, gd);
      for (k = 0; k < 7; k++) { var ang = -Math.PI / 2 + (k - 3) * 0.3; P(x, [240 + Math.cos(ang - 0.08) * 9, 50 + Math.sin(ang - 0.08) * 9, 240 + Math.cos(ang) * 20, 50 + Math.sin(ang) * 20, 240 + Math.cos(ang + 0.08) * 9, 50 + Math.sin(ang + 0.08) * 9], g); }
      P(x, [252, 64, 260, 62, 270, 16, 264, 14], g); P(x, [262, 18, 272, 18, 270, 10, 264, 10], '#c9a24a');
      var fg = x.createRadialGradient(267, 4, 1, 267, 4, 30); fg.addColorStop(0, 'rgba(255,220,120,.95)'); fg.addColorStop(1, 'rgba(255,200,100,0)'); x.fillStyle = fg; x.fillRect(230, -26, 74, 60);
      P(x, [262, 10, 267, -4, 272, 10], '#ffb347');
      P(x, [218, 72, 210, 76, 214, 98, 222, 96], gd); Rc(x, 206, 84, 10, 14, '#5a9a86');
      P(x, [40, 214, 90, 214, 84, 222, 46, 222], '#3a2a20'); L(x, 64, 214, 64, 184, '#3a2a20', 2); P(x, [65, 188, 80, 192, 65, 210], '#efe6d0');
    },
    eiffel: function (x, r) {
      sky(x, ['#3a4a7a', '#a878a0', '#f2b48a'], 220); sun(x, 380, 200, 20, '#ffd8a0', 3);
      for (var b = 0; b < 30; b++) { var bx = b * 16 + r() * 6, bh = 14 + r() * 26; Rc(x, bx, 236 - bh, 14, bh + 34, '#4a3a52'); P(x, [bx - 1, 236 - bh, bx + 7, 236 - bh - 8, bx + 15, 236 - bh], '#3e3046'); }
      Rc(x, 0, 236, W, 34, '#2e2438');
      var c = '#3a2a2a';
      x.fillStyle = c; x.beginPath(); x.moveTo(150, 236); x.quadraticCurveTo(210, 150, 226, 20); x.lineTo(254, 20); x.quadraticCurveTo(270, 150, 330, 236); x.lineTo(296, 236); x.quadraticCurveTo(240, 168, 184, 236); x.closePath(); x.fill();
      Rc(x, 184, 160, 112, 8, c); Rc(x, 210, 100, 60, 6, c); Rc(x, 236, 6, 8, 16, c);
      x.strokeStyle = 'rgba(255,200,150,.35)'; x.lineWidth = 0.8; for (var k = 0; k < 22; k++) { var yy = 30 + k * 9.5; var hw = 8 + Math.pow(k / 21, 2.2) * 80; L(x, 240 - hw, yy, 240 + hw, yy + 9, 'rgba(255,200,150,.3)', 0.8); L(x, 240 + hw, yy, 240 - hw, yy + 9, 'rgba(255,200,150,.3)', 0.8); }
      C(x, 240, 6, 2.5, '#ffd27a');
      x.fillStyle = 'rgba(255,220,150,.6)'; for (k = 0; k < 40; k++) C(x, r() * W, 220 + r() * 14, 1, 'rgba(255,220,150,.7)');
    },
    suffrage: function (x, r) {
      sky(x, ['#9ab8d4', '#d2dfe8', '#efece2'], 200); cloud(x, 400, 46, 0.8);
      Rc(x, 0, 212, W, 58, '#8a8478');
      var st = '#cfc6b0', sd = '#aaa08a';
      Rc(x, 60, 110, 360, 100, st); Rc(x, 330, 110, 90, 100, sd);
      columns(x, 170, 120, 6, 26, 10, 90, '#efe8d8', '#d0c6b0');
      P(x, [160, 116, 240, 82, 320, 116], '#e6dcc6');
      x.beginPath(); x.moveTo(200, 82); x.bezierCurveTo(200, 30, 280, 30, 280, 82); x.fillStyle = '#9aa6a8'; x.fill();
      for (var w = 0; w < 4; w++) { Rc(x, 76 + w * 22, 140, 10, 18, '#5a6a7a'); Rc(x, 340 + w * 20, 140, 10, 18, '#4a5a6a'); }
      // a crowd with banners and sashes
      for (var p = 0; p < 22; p++) { var px = 20 + p * 20 + r() * 8, py = 236 + (p % 3) * 10; person(x, px, py, 1.2, ['#2a2a3a', '#5a4a5a', '#3a3a4a', '#6a5a4a'][p % 4]); L(x, px - 3, py - 9, px + 3, py - 3, ['#7a3a8a', '#e8e0c8', '#3a8a4a'][p % 3], 2); }
      [[90, 200, 60], [300, 196, 70]].forEach(function (b) { L(x, b[0], b[1] + 26, b[0], b[1] - 8, '#3a2a1a', 2); L(x, b[0] + b[2], b[1] + 26, b[0] + b[2], b[1] - 8, '#3a2a1a', 2); Rc(x, b[0], b[1] - 8, b[2], 18, '#efe6cc'); Rc(x, b[0], b[1] - 8, b[2], 4, '#7a3a8a'); Rc(x, b[0], b[1] + 6, b[2], 4, '#3a8a4a'); x.fillStyle = '#3a2a3a'; x.font = 'bold 9px sans-serif'; x.textAlign = 'center'; x.fillText('VOTES', b[0] + b[2] / 2, b[1] + 4); });
    },
    hoover: function (x, r) {
      sky(x, ['#5a9ad0', '#a8cde6', '#e6eef0'], 160);
      x.fillStyle = '#4a8ab8'; x.fillRect(0, 96, W, 50);
      x.fillStyle = '#b4683a'; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, H); x.lineTo(150, H); x.lineTo(166, 150); x.lineTo(140, 90); x.lineTo(120, 40); x.lineTo(90, 0); x.fill();
      x.fillStyle = '#c47a48'; x.beginPath(); x.moveTo(W, 0); x.lineTo(W, H); x.lineTo(330, H); x.lineTo(314, 150); x.lineTo(340, 90); x.lineTo(362, 40); x.lineTo(392, 0); x.fill();
      x.strokeStyle = 'rgba(90,40,20,.35)'; x.lineWidth = 2; for (var k = 0; k < 8; k++) { L(x, 0, 30 + k * 30, 130 - k * 2, 40 + k * 28, 'rgba(90,40,20,.3)', 2); L(x, W, 30 + k * 30, 350 + k * 2, 40 + k * 28, 'rgba(90,40,20,.3)', 2); }
      x.fillStyle = '#dcd6c8'; x.beginPath(); x.moveTo(128, 100); x.quadraticCurveTo(240, 120, 352, 100); x.lineTo(320, H); x.lineTo(160, H); x.closePath(); x.fill();
      x.fillStyle = '#bdb6a6'; x.beginPath(); x.moveTo(240, 112); x.quadraticCurveTo(300, 110, 352, 100); x.lineTo(320, H); x.lineTo(240, H); x.fill();
      x.fillStyle = '#efe9dc'; x.beginPath(); x.moveTo(124, 96); x.quadraticCurveTo(240, 116, 356, 96); x.lineTo(356, 102); x.quadraticCurveTo(240, 122, 124, 102); x.fill();
      [[190, 92], [290, 92]].forEach(function (t) { Rc(x, t[0] - 6, t[1] - 24, 12, 26, '#efe9dc'); });
      Rc(x, 170, 236, 140, 34, '#8a8478'); for (k = 0; k < 6; k++) Rc(x, 180 + k * 22, 244, 12, 18, '#5a5a62');
      x.fillStyle = 'rgba(240,248,255,.7)'; for (k = 0; k < 20; k++) C(x, 200 + r() * 80, 262 + r() * 10, 3 + r() * 4, 'rgba(240,248,255,.6)');
      [[60, 30], [420, 26]].forEach(function (p) { L(x, p[0], p[1] + 60, p[0], p[1], '#4a4a52', 2); L(x, p[0] - 10, p[1] + 6, p[0] + 10, p[1] + 6, '#4a4a52', 2); });
      x.strokeStyle = 'rgba(40,40,50,.6)'; x.lineWidth = 1; x.beginPath(); x.moveTo(50, 36); x.quadraticCurveTo(240, 70, 430, 32); x.stroke();
    },
    apollo: function (x, r) {
      sky(x, ['#0a1030', '#28407a', '#e8906a', '#f8d6a0'], 230); stars(x, 70, 120, r);
      Rc(x, 0, 230, W, 40, '#3a3a3e');
      // the launch tower
      Rc(x, 270, 40, 22, 190, 'rgba(200,60,40,.0)'); x.strokeStyle = '#c0442c'; x.lineWidth = 2;
      L(x, 272, 230, 272, 40, '#c0442c', 3); L(x, 290, 230, 290, 40, '#c0442c', 3); for (var k = 0; k < 19; k++) { L(x, 272, 230 - k * 10, 290, 220 - k * 10, '#c0442c', 1.2); L(x, 272, 50 + k * 10, 262, 50 + k * 10, '#c0442c', 1.5); }
      // the rocket
      var w0 = '#f2f0ea', dk = '#2a2a2e';
      Rc(x, 228, 80, 32, 140, w0); Rc(x, 228, 110, 32, 10, dk); Rc(x, 228, 160, 32, 10, dk); Rc(x, 228, 196, 32, 6, dk);
      Rc(x, 232, 50, 24, 30, w0); P(x, [232, 50, 244, 26, 256, 50], w0); L(x, 244, 26, 244, 10, '#c9c4b8', 2);
      Rc(x, 250, 80, 10, 140, '#d2cfc6');
      P(x, [228, 210, 216, 228, 228, 220], dk); P(x, [260, 210, 272, 228, 260, 220], dk);
      // fire and smoke
      var fg = x.createLinearGradient(0, 220, 0, 270); fg.addColorStop(0, '#fff6c8'); fg.addColorStop(0.4, '#ffb347'); fg.addColorStop(1, 'rgba(255,90,40,0)');
      x.fillStyle = fg; P(x, [230, 220, 258, 220, 266, 270, 222, 270]); x.fill();
      for (k = 0; k < 24; k++) { var sx = 244 + (r() - 0.5) * 220, sy = 238 + r() * 30, rad = 10 + r() * 20; C(x, sx, sy, rad, 'rgba(235,230,225,' + (0.5 + r() * 0.4) + ')'); }
      C(x, 400, 60, 14, '#eae6d8'); C(x, 396, 56, 3, '#cfcab8'); C(x, 404, 64, 2, '#cfcab8');
    },
    internet: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#050a1a', '#0c1a3a', '#10234a']); x.fillRect(0, 0, W, H); stars(x, 50, H, r);
      var cx = 240, cy = 140, R0 = 100;
      var g = x.createRadialGradient(cx - 30, cy - 30, 10, cx, cy, R0); g.addColorStop(0, '#2a6aa8'); g.addColorStop(1, '#0a2a52'); C(x, cx, cy, R0, g);
      x.strokeStyle = 'rgba(120,200,255,.25)'; x.lineWidth = 1;
      for (var k = -3; k <= 3; k++) { x.beginPath(); x.ellipse(cx, cy, Math.abs(Math.cos(k * 0.4)) * R0, R0, 0, 0, 7); x.stroke(); x.beginPath(); x.ellipse(cx, cy + k * 28, Math.sqrt(Math.max(0, R0 * R0 - k * k * 784)), 6, 0, 0, 7); x.stroke(); }
      x.fillStyle = 'rgba(80,170,110,.55)';
      [[cx - 40, cy - 30, 30, 22], [cx + 20, cy - 10, 26, 34], [cx - 10, cy + 40, 18, 14], [cx + 50, cy + 44, 16, 12]].forEach(function (c) { x.beginPath(); x.ellipse(c[0], c[1], c[2], c[3], 0.4, 0, 7); x.fill(); });
      var nodes = []; for (k = 0; k < 26; k++) { var a = r() * Math.PI * 2, d = Math.sqrt(r()) * (R0 + 70); nodes.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.9]); }
      for (k = 0; k < nodes.length; k++) for (var j = k + 1; j < nodes.length; j++) { var dx = nodes[k][0] - nodes[j][0], dy = nodes[k][1] - nodes[j][1]; if (dx * dx + dy * dy < 5200) { x.strokeStyle = 'rgba(120,230,255,.45)'; x.beginPath(); x.moveTo(nodes[k][0], nodes[k][1]); x.quadraticCurveTo((nodes[k][0] + nodes[j][0]) / 2, (nodes[k][1] + nodes[j][1]) / 2 - 12, nodes[j][0], nodes[j][1]); x.stroke(); } }
      nodes.forEach(function (n) { var ng = x.createRadialGradient(n[0], n[1], 0, n[0], n[1], 8); ng.addColorStop(0, 'rgba(180,250,255,1)'); ng.addColorStop(1, 'rgba(120,230,255,0)'); x.fillStyle = ng; x.fillRect(n[0] - 8, n[1] - 8, 16, 16); C(x, n[0], n[1], 1.8, '#dffbff'); });
    },
    un: function (x, r) {
      sky(x, ['#7ab0e0', '#bcd8ee', '#eaf0ee'], 200); cloud(x, 90, 50, 0.9); cloud(x, 410, 40, 0.8);
      sea(x, 200, '#4a7fa6', '#2a5476', r);
      Rc(x, 0, 186, W, 18, '#8a8a86');
      Rc(x, 200, 20, 80, 170, '#7fa8c0'); Rc(x, 200, 20, 6, 170, '#dcdcd6'); Rc(x, 274, 20, 6, 170, '#c4c4be');
      for (var k = 0; k < 32; k++) L(x, 206, 26 + k * 5, 274, 26 + k * 5, 'rgba(30,50,70,.35)', 1);
      Rc(x, 300, 150, 120, 40, '#dcdcd6'); x.beginPath(); x.moveTo(300, 150); x.quadraticCurveTo(360, 132, 420, 150); x.fillStyle = '#c4c4be'; x.fill();
      var cols = ['#c0392b', '#2a5aa8', '#f2c230', '#2a8a4a', '#ffffff', '#8a2aa8', '#e67e22', '#16a085', '#34495e', '#d35400'];
      for (k = 0; k < 10; k++) flag(x, 30 + k * 16 + (k > 4 ? 0 : 0), 188, 34 + (k % 2) * 2, cols[k], (k % 3) - 1);
      // the emblem: a world map framed by olive branches
      C(x, 110, 80, 26, '#4a8ad8'); x.strokeStyle = '#ffffff'; x.lineWidth = 1.2; [10, 18, 26].forEach(function (rr) { x.beginPath(); x.arc(110, 80, rr, 0, 7); x.stroke(); }); for (k = 0; k < 8; k++) L(x, 110, 80, 110 + Math.cos(k * Math.PI / 4) * 26, 80 + Math.sin(k * Math.PI / 4) * 26, '#fff', 1);
      [-1, 1].forEach(function (s) { for (var l = 0; l < 7; l++) { var ang = Math.PI / 2 + s * (0.4 + l * 0.33); E(x, 110 + Math.cos(ang) * 33, 80 + Math.sin(ang) * 33, 5, 2.4, '#ffffff'); } });
    },
    cancer: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#0e2a3a', '#164a5a', '#2a7a7a']); x.fillRect(0, 0, W, H);
      for (var k = 0; k < 60; k++) C(x, r() * W, r() * H, 1 + r() * 3, 'rgba(180,255,240,' + (0.05 + r() * 0.12) + ')');
      // a double helix
      for (var t = 0; t < 60; t++) {
        var yy = 10 + t * 4.2, ph = t * 0.32, a1 = 240 + Math.sin(ph) * 60, a2 = 240 + Math.sin(ph + Math.PI) * 60, front = Math.cos(ph) > 0;
        if (t % 2 === 0) L(x, a1, yy, a2, yy, 'rgba(200,255,240,.35)', 2);
        C(x, a1, yy, front ? 5 : 3.5, front ? '#7af0d0' : '#3aa090'); C(x, a2, yy, front ? 3.5 : 5, front ? '#2a8aa0' : '#6ad0f0');
      }
      var g = x.createRadialGradient(240, 135, 10, 240, 135, 200); g.addColorStop(0, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      // flasks
      [[90, 230, '#f2c230'], [390, 232, '#e2627a']].forEach(function (f) { x.fillStyle = 'rgba(220,240,250,.3)'; P(x, [f[0] - 6, f[1] - 50, f[0] + 6, f[1] - 50, f[0] + 6, f[1] - 30, f[0] + 26, f[1], f[0] - 26, f[1], f[0] - 6, f[1] - 30]); x.fill(); P(x, [f[0] - 14, f[1] - 14, f[0] + 14, f[1] - 14, f[0] + 26, f[1], f[0] - 26, f[1]], f[2]); });
    }
  };

  /* paint wonder `id` on `cv`; tone 'gold' (your wonder) or 'dark' (a wonder lost to a rival) tints the frame */
  function draw(cv, id, tone) {
    var x = cv.getContext('2d'), r = rng(id);
    x.save(); x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
    x.clearRect(0, 0, W, H);
    if (SC[id]) SC[id](x, r);
    else { sky(x, ['#3a4a5a', '#7a8a9a']); x.fillStyle = '#efe6d0'; x.font = 'bold 40px serif'; x.textAlign = 'center'; x.fillText('★', W / 2, H / 2 + 14); }
    var v = x.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, tone === 'dark' ? 'rgba(20,0,0,.65)' : tone === 'gold' ? 'rgba(60,40,0,.35)' : 'rgba(0,0,0,.35)');
    x.fillStyle = v; x.fillRect(0, 0, W, H);
    if (tone === 'dark') { x.globalCompositeOperation = 'saturation'; x.fillStyle = 'rgba(128,128,128,.55)'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; }
    x.restore();
  }
  return { draw: draw, LORE: LORE, W: W, H: H, has: function (id) { return !!SC[id]; } };
})();
if (typeof module !== 'undefined') module.exports = WonderArt;

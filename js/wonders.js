/* Chronicle of Nations — wonder pictures and lore.
   WonderArt.draw(canvas, id) paints an original picture of a wonder, drawn entirely in code, on a 480x270 scene
   scaled to the canvas. WonderArt.LORE[id] = { q: quote, by: who said or wrote it, real: true for a genuine
   historical quotation (public-domain sources only), false for a line written for this game }. */
var WonderArt = (function () {
  var W = 480, H = 270;

  var LORE = {
    greatzimbabwe: { q: 'Walls of fitted granite with no mortar, raised by the kings who traded gold to the coast.', by: 'The Chronicle', real: false },
    chichenitza: { q: 'At the equinox the setting sun draws a serpent of light down the steps of the pyramid.', by: 'The Chronicle', real: false },
    moai: { q: 'Nearly a thousand stone faces, their backs to the sea, watching over the people of the island.', by: 'The Chronicle', real: false },
    borobudur: { q: 'A pilgrim climbs it in a spiral, past two thousand carved panels, from the world of desire to the empty sky.', by: 'The Chronicle', real: false },
    alhambra: { q: 'A red fortress on the hill outside, and inside, courts of water, light and carved plaster lace.', by: 'The Chronicle', real: false },
    kilwa: { q: 'Coral-stone mosques and palaces on an island where the gold of the interior met the ships of the monsoon.', by: 'The Chronicle', real: false },
    potala: { q: 'A thousand rooms climbing a red hill on the roof of the world.', by: 'The Chronicle', real: false },
    tajmahal: { q: 'White marble that turns rose at dawn and gold at dusk, raised by an emperor in memory of his wife.', by: 'The Chronicle', real: false },
    bigben: { q: 'The great bell under the clock has struck the hours over the river since the age of steam.', by: 'The Chronicle', real: false },
    neuschwanstein: { q: 'A fairy-tale castle built by a king who dreamed in music and stone.', by: 'The Chronicle', real: false },
    redeemer: { q: 'Arms open wide on the mountain top, above the bay, the beaches and the whole city.', by: 'The Chronicle', real: false },
    sydney: { q: 'Shells of white tile, like sails filled with wind, on a point of land in the harbour.', by: 'The Chronicle', real: false },
    spaceelevator: { q: 'A ribbon thinner than paper and stronger than any steel, reaching from the equator to the stars.', by: 'The Chronicle', real: false },
    machupicchu: { q: 'A city of stone on a ridge between two peaks, so high that the clouds pass below its terraces.', by: 'The Chronicle', real: false },
    stonehenge: { q: 'They raised the stones to catch the midsummer sunrise, and the sun has kept the appointment ever since.', by: 'The Chronicle', real: false },
    mausoleum: { q: 'The tomb was so splendid that his name became the word for every great tomb after it.', by: 'The Chronicle', real: false },
    zeus: { q: 'Seated on his throne, the god all but touched the roof; had he stood, he would have broken through it.', by: 'The Chronicle', real: false },
    oracle: { q: 'Know thyself.', by: 'Inscription at the temple of Apollo at Delphi', real: true },
    colosseum: { q: 'While stands the Coliseum, Rome shall stand; when falls the Coliseum, Rome shall fall.', by: 'Lord Byron, Childe Harold\u2019s Pilgrimage (1818)', real: true },
    terracotta: { q: 'Eight thousand soldiers of clay, no two faces alike, standing guard over an emperor in the dark.', by: 'The Chronicle', real: false },
    petra: { q: 'A rose-red city half as old as time.', by: 'John William Burgon, Petra (1845)', real: true },
    angkor: { q: 'A temple mountain rising from the jungle, its towers the five peaks where the gods were said to live.', by: 'The Chronicle', real: false },
    forbidden: { q: 'Nine hundred and ninety-nine rooms, and no common man might enter one of them.', by: 'The Chronicle', real: false },
    notredame: { q: 'A vast symphony in stone.', by: 'Victor Hugo, Notre-Dame de Paris (1831)', real: true },
    bazaar: { q: 'Under one roof, sixty streets and four thousand shops; whatever the world makes is sold here by noon.', by: 'The Chronicle', real: false },
    hagiasophia: { q: 'Solomon, I have outdone thee!', by: 'Attributed to the Emperor Justinian, at its dedication (537)', real: true },
    porcelain: { q: 'Nine storeys of white porcelain that shone in the sun, and lamps in its windows that sailors steered by at night.', by: 'The Chronicle', real: false },
    uffizi: { q: 'Built as offices for the clerks of the state, it became a house for the finest paintings in the world.', by: 'The Chronicle', real: false },
    versailles: { q: 'L\u2019\u00c9tat, c\u2019est moi. (I am the state.)', by: 'Attributed to Louis XIV', real: true },
    brandenburg: { q: 'Armies marched through it in triumph and in defeat; in the end the city walked through it together.', by: 'The Chronicle', real: false },
    louvre: { q: 'A fortress became a palace, the palace became a museum, and the museum became the world\u2019s memory.', by: 'The Chronicle', real: false },
    panama: { q: 'The land divided, the world united.', by: 'Motto of the Panama Canal Zone', real: true },
    broadway: { q: 'Forty theatres on one street, and every night the lights go on and the city forgets its troubles.', by: 'The Chronicle', real: false },
    exchange: { q: 'A trade in one city at breakfast moves the price of bread on the far side of the world by lunch.', by: 'The Chronicle', real: false },
    cern: { q: 'Twenty-seven kilometres of tunnel, to look at things a billion times smaller than a grain of sand.', by: 'The Chronicle', real: false },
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
    // ---- wonders added with the wider tech tree ----
    machupicchu: function (x, r) {
      sky(x, ['#7aa8d0', '#bcd8ec', '#eef2f0'], 180);
      P(x, [0, 270, 0, 150, 60, 90, 120, 140, 180, 120, 230, 40, 300, 120, 360, 100, 420, 60, 480, 110, 480, 270], '#4a6a3a');
      P(x, [190, 270, 230, 40, 270, 270], '#3a5a2e'); P(x, [380, 270, 420, 60, 470, 270], '#3a5a2e');            // the two peaks
      for (var k = 0; k < 7; k++) { Rc(x, 100 + k * 8, 200 - k * 14, 200 - k * 16, 10, k % 2 ? '#6f9a46' : '#5f8a3c'); Rc(x, 100 + k * 8, 208 - k * 14, 200 - k * 16, 2, '#8a8070'); }
      [[140, 150], [170, 140], [200, 146], [230, 132], [260, 140], [180, 120], [220, 112]].forEach(function (h) { Rc(x, h[0], h[1], 22, 14, '#c8bca0'); P(x, [h[0] - 3, h[1], h[0] + 11, h[1] - 10, h[0] + 25, h[1]], '#7a6a4a'); });
      for (k = 0; k < 4; k++) cloud(x, 40 + k * 120, 200 + (k % 2) * 20, 1.2, 'rgba(255,255,255,.7)');
      birds(x, 2, r);
    },
    stonehenge: function (x, r) {
      sky(x, ['#3a2a4a', '#d07a4a', '#f8c070'], 200); sun(x, 240, 196, 16, '#ffe2a0', 6);
      Rc(x, 0, 196, W, 74, '#4a6a3a'); x.fillStyle = lin(x, 196, 270, ['#5a7a40', '#2e4a26']); x.fillRect(0, 196, W, 74);
      for (var k = 0; k < 9; k++) { var ang = Math.PI + k / 8 * Math.PI, sx = 240 + Math.cos(ang) * 170, sy = 214 + Math.sin(ang) * -30 * 0 + (k % 2) * 6, h = 54 + r() * 10;
        Rc(x, sx - 9, sy - h, 18, h, '#5a5650'); Rc(x, sx + 3, sy - h, 6, h, '#3a3834'); if (k % 2 === 0 && k < 8) Rc(x, sx - 10, sy - h - 8, 44, 9, '#4a4640'); }
      Rc(x, 222, 150, 14, 62, '#4e4a44'); Rc(x, 246, 150, 14, 62, '#4e4a44'); Rc(x, 218, 142, 46, 10, '#3e3a36');
      for (k = 0; k < 5; k++) person(x, 120 + k * 60, 240, 1.4, 'rgba(20,16,24,.85)');
    },
    mausoleum: function (x, r) {
      sky(x, ['#5aa0d8', '#a8d4f0', '#f0ead8'], 200); cloud(x, 380, 50, 0.9);
      sea(x, 210, '#3a8ac0', '#1e5a86', r);
      Rc(x, 150, 160, 180, 50, '#d8ccb0'); Rc(x, 150, 160, 180, 6, '#efe6d0');
      columns(x, 166, 104, 9, 18.5, 8, 56, '#efe6d0', '#c8bca0');
      Rc(x, 156, 96, 168, 10, '#efe6d0');
      for (var k = 0; k < 6; k++) Rc(x, 180 + k * 10, 90 - k * 10, 120 - k * 20, 10, k % 2 ? '#d8ccb0' : '#e6dcc4');
      Rc(x, 226, 14, 28, 18, '#c8a050'); C(x, 240, 12, 6, '#b88a3a');
    },
    zeus: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#2a1e14', '#4a3420', '#2a1e14']); x.fillRect(0, 0, W, H);
      columns(x, 30, 30, 3, 40, 16, 220, '#8a7a5a', '#5a4a34'); columns(x, 370, 30, 3, 40, 16, 220, '#8a7a5a', '#5a4a34');
      var g = x.createRadialGradient(240, 120, 20, 240, 120, 220); g.addColorStop(0, 'rgba(255,210,140,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      Rc(x, 170, 220, 140, 40, '#5a4630'); Rc(x, 180, 150, 120, 74, '#8a6a3a');                                  // throne
      P(x, [200, 220, 280, 220, 272, 120, 208, 120], '#e8d0a8');                                                   // robed body (ivory)
      P(x, [208, 120, 272, 120, 262, 150, 218, 150], '#c89a4a');                                                  // golden mantle
      C(x, 240, 98, 18, '#e8d0a8'); P(x, [222, 92, 258, 92, 252, 118, 228, 118], '#c89a4a');                       // head and beard
      for (var k = 0; k < 7; k++) E(x, 222 + k * 6, 80, 3, 5, '#5a8a3a');                                        // olive wreath
      Rc(x, 290, 40, 4, 180, '#d8b04a'); C(x, 292, 38, 6, '#d8b04a');                                             // sceptre
      C(x, 196, 160, 10, '#d8b04a'); person(x, 196, 156, 0.7, '#e8d0a8');                                        // Victory in his hand
    },
    oracle: function (x, r) {
      sky(x, ['#4a5a7a', '#8a9ab0', '#d8d0c0'], 170); hills(x, 120, 50, '#6a6a5a', r, 10); hills(x, 160, 40, '#5a5a48', r, 10);
      Rc(x, 0, 200, W, 70, '#8a7a5a');
      Rc(x, 140, 184, 200, 18, '#d8ccb0'); columns(x, 150, 110, 8, 25, 9, 74, '#efe6d0', '#c8bca0'); Rc(x, 142, 100, 196, 12, '#efe6d0');
      P(x, [142, 100, 240, 70, 338, 100], '#e6dcc4');
      for (var k = 0; k < 14; k++) { x.globalAlpha = 0.12 + r() * 0.12; E(x, 240 + (r() - 0.5) * 50, 170 - k * 10, 20 + k * 2, 8, '#e8e8f0'); } x.globalAlpha = 1;   // the sacred vapour
      person(x, 240, 196, 1.6, '#3a2a4a'); C(x, 240, 200, 10, '#7a6a5a');
    },
    colosseum: function (x, r) {
      sky(x, ['#f0a860', '#f8d0a0', '#fbe8c8'], 200); sun(x, 90, 60, 16, '#fff0c8', 4);
      Rc(x, 0, 220, W, 50, '#c8a878');
      x.fillStyle = '#c89a68'; x.beginPath(); x.ellipse(240, 150, 200, 70, 0, Math.PI, 0); x.lineTo(440, 220); x.lineTo(40, 220); x.closePath(); x.fill();
      x.fillStyle = '#a87a4a'; x.beginPath(); x.ellipse(240, 150, 200, 70, 0, Math.PI * 1.55, 0); x.lineTo(440, 220); x.lineTo(340, 220); x.closePath(); x.fill();     // the broken side
      for (var row = 0; row < 3; row++) for (var k = 0; k < 16; k++) {
        var ax = 60 + k * 24, ay = 210 - row * 34; if (row === 2 && k > 10) continue;
        x.fillStyle = '#4a2e1a'; x.beginPath(); x.moveTo(ax, ay); x.lineTo(ax, ay - 18); x.arc(ax + 7, ay - 18, 7, Math.PI, 0); x.lineTo(ax + 14, ay); x.fill();
      }
      for (k = 0; k < 6; k++) person(x, 60 + k * 70, 262, 1.2, 'rgba(60,40,30,.8)');
    },
    terracotta: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#2a1e16', '#5a3e2a', '#7a5a3e']); x.fillRect(0, 0, W, H);
      for (var row = 0; row < 5; row++) {
        var y0 = 90 + row * 36, sc = 0.55 + row * 0.18, n = 9 + row;
        for (var k = 0; k < n; k++) {
          var sx = 240 + (k - (n - 1) / 2) * (W / n) * (0.6 + row * 0.1), col = ['#9a6a4a', '#a87858', '#8a5a3a'][(k + row) % 3];
          P(x, [sx - 7 * sc, y0, sx + 7 * sc, y0, sx + 6 * sc, y0 - 24 * sc, sx - 6 * sc, y0 - 24 * sc], col);
          C(x, sx, y0 - 29 * sc, 5 * sc, col); Rc(x, sx - 3 * sc, y0 - 36 * sc, 6 * sc, 4 * sc, '#6a4a30');
        }
      }
      var g = x.createLinearGradient(0, 0, 0, 90); g.addColorStop(0, 'rgba(0,0,0,.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, 90);
    },
    petra: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#7a3a2a', '#c46a4a', '#e8a078']); x.fillRect(0, 0, W, H);
      P(x, [0, 0, 120, 0, 100, 270, 0, 270], '#6a2e22'); P(x, [360, 0, 480, 0, 480, 270, 380, 270], '#6a2e22');    // the gorge walls
      Rc(x, 140, 40, 200, 220, '#d88a64'); Rc(x, 140, 40, 200, 220, 'rgba(255,220,180,.15)');
      columns(x, 152, 170, 6, 36, 12, 80, '#f0b090', '#c47a5a'); Rc(x, 146, 160, 188, 12, '#f0b090');
      P(x, [146, 160, 240, 128, 334, 160], '#e8a080');
      columns(x, 170, 66, 2, 30, 10, 56, '#f0b090', '#c47a5a'); columns(x, 280, 66, 2, 30, 10, 56, '#f0b090', '#c47a5a');
      Rc(x, 222, 70, 36, 50, '#e8a080'); P(x, [218, 70, 240, 50, 262, 70], '#f0b090'); C(x, 240, 46, 6, '#f0b090');
      Rc(x, 226, 200, 28, 50, '#5a2a1a');
      person(x, 200, 262, 1.3, '#3a1e14');
    },
    angkor: function (x, r) {
      sky(x, ['#f07a4a', '#f8b07a', '#fbe0b0'], 170); sun(x, 240, 90, 22, '#ffe0a0', 5);
      hills(x, 150, 16, '#2a4a2a', r, 6);
      Rc(x, 0, 200, W, 70, '#3a6a8a'); for (var k = 0; k < 30; k++) L(x, r() * W, 204 + r() * 60, r() * W, 204 + r() * 60, 'rgba(255,220,160,.12)', 1);
      Rc(x, 80, 176, 320, 26, '#3a2a22');
      [[120, 40], [180, 60], [240, 96], [300, 60], [360, 40]].forEach(function (t) {
        x.fillStyle = '#2e221c'; x.beginPath(); x.moveTo(t[0] - 22, 178); x.quadraticCurveTo(t[0] - 20, 178 - t[1] * 0.7, t[0], 178 - t[1]); x.quadraticCurveTo(t[0] + 20, 178 - t[1] * 0.7, t[0] + 22, 178); x.fill();
      });
      x.globalAlpha = 0.45; x.scale(1, -1); x.translate(0, -404);                                               // its reflection in the moat
      [[120, 40], [180, 60], [240, 96], [300, 60], [360, 40]].forEach(function (t) { x.fillStyle = '#2e221c'; x.beginPath(); x.moveTo(t[0] - 22, 202); x.quadraticCurveTo(t[0] - 20, 202 - t[1] * 0.7, t[0], 202 - t[1]); x.quadraticCurveTo(t[0] + 20, 202 - t[1] * 0.7, t[0] + 22, 202); x.fill(); });
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    },
    forbidden: function (x, r) {
      sky(x, ['#8ab0d0', '#c8dcec', '#f0ead8'], 160);
      Rc(x, 0, 180, W, 90, '#c8b898');
      Rc(x, 0, 150, W, 34, '#a8302a'); Rc(x, 0, 144, W, 8, '#d8a83a');                                             // the outer wall
      Rc(x, 120, 96, 240, 64, '#b03a2a'); for (var k = 0; k < 11; k++) Rc(x, 130 + k * 21, 110, 8, 50, '#7a1e18');
      P(x, [96, 100, 140, 70, 340, 70, 384, 100], '#d8a83a'); P(x, [130, 70, 160, 46, 320, 46, 350, 70], '#c89a2a');
      L(x, 96, 100, 84, 92, '#c89a2a', 4); L(x, 384, 100, 396, 92, '#c89a2a', 4);
      Rc(x, 160, 196, 160, 10, '#e8e0c8'); Rc(x, 180, 214, 120, 10, '#e8e0c8'); Rc(x, 200, 232, 80, 10, '#e8e0c8');
      for (k = 0; k < 8; k++) person(x, 60 + k * 50 + (k > 3 ? 40 : 0), 262, 1.1, '#3a2a2a');
    },
    notredame: function (x, r) {
      sky(x, ['#9aa8c0', '#c8d0dc', '#ece6d8'], 200); cloud(x, 70, 50, 1, 'rgba(255,255,255,.6)');
      sea(x, 214, '#6a8aa0', '#3a5a72', r);
      Rc(x, 120, 70, 70, 150, '#b8ae98'); Rc(x, 290, 70, 70, 150, '#b8ae98'); Rc(x, 190, 110, 100, 110, '#aaa088');
      [120, 290].forEach(function (a) { for (var k = 0; k < 3; k++) { x.fillStyle = '#4a4438'; x.beginPath(); x.moveTo(a + 12 + k * 18, 150); x.lineTo(a + 12 + k * 18, 110); x.arc(a + 18 + k * 18, 110, 6, Math.PI, 0); x.lineTo(a + 24 + k * 18, 150); x.fill(); } });
      C(x, 240, 150, 26, '#4a4438'); C(x, 240, 150, 22, '#3a5a9a'); for (var k = 0; k < 12; k++) L(x, 240, 150, 240 + Math.cos(k / 12 * 7) * 22, 150 + Math.sin(k / 12 * 7) * 22, '#d8b04a', 1.2);
      for (k = 0; k < 3; k++) { x.fillStyle = '#4a4438'; x.beginPath(); x.moveTo(206 + k * 30, 220); x.lineTo(206 + k * 30, 192); x.arc(214 + k * 30, 192, 8, Math.PI, 0); x.lineTo(222 + k * 30, 220); x.fill(); }
      P(x, [236, 110, 240, 30, 244, 110], '#7a7060');
    },
    bazaar: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#3a2a1e', '#6a4a2e']); x.fillRect(0, 0, W, H);
      for (var k = 0; k < 5; k++) { x.fillStyle = '#c8a070'; x.beginPath(); x.arc(48 + k * 96, 70, 48, Math.PI, 0); x.fill(); x.fillStyle = '#a87a4a'; x.beginPath(); x.arc(48 + k * 96, 70, 48, Math.PI * 1.5, 0); x.fill(); }
      Rc(x, 0, 70, W, 20, '#8a6a4a');
      for (k = 0; k < 5; k++) { var a = 48 + k * 96; C(x, a, 56, 4, 'rgba(255,230,160,.9)'); var g = x.createRadialGradient(a, 120, 4, a, 120, 70); g.addColorStop(0, 'rgba(255,200,120,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(a - 70, 60, 140, 140); }
      var goods = ['#c0392b', '#e67e22', '#f2c230', '#2a8a4a', '#2a5aa8', '#8a2aa8'];
      for (k = 0; k < 8; k++) { var sx = 20 + k * 58; Rc(x, sx, 170, 44, 40, '#5a3a22'); for (var j = 0; j < 6; j++) Rc(x, sx + 3 + (j % 3) * 13, 150 + Math.floor(j / 3) * 10, 11, 9, goods[(j + k) % 6]); }
      for (k = 0; k < 9; k++) person(x, 30 + k * 52 + r() * 10, 258, 1.2, ['#7a2a2a', '#2a4a7a', '#4a3a2a'][k % 3]);
    },
    hagiasophia: function (x, r) {
      sky(x, ['#e8a060', '#f4c890', '#f8e4c0'], 200); sun(x, 410, 70, 14, '#fff0c8', 4);
      sea(x, 222, '#6a8aa0', '#3a5a72', r);
      Rc(x, 120, 140, 240, 84, '#c88a6a'); Rc(x, 120, 140, 240, 6, '#d8a080');
      x.fillStyle = '#9aa4ac'; x.beginPath(); x.arc(240, 140, 70, Math.PI, 0); x.fill(); Rc(x, 166, 132, 148, 10, '#c88a6a');
      x.fillStyle = '#b8c2ca'; x.beginPath(); x.arc(240, 140, 70, Math.PI * 1.5, Math.PI * 1.85); x.lineTo(240, 140); x.fill();
      for (var k = 0; k < 20; k++) C(x, 178 + k * 6.5, 132, 2, '#5a4a3a');
      [[150, 150], [190, 156], [290, 156], [330, 150]].forEach(function (d) { x.fillStyle = '#9aa4ac'; x.beginPath(); x.arc(d[0], d[1], 22, Math.PI, 0); x.fill(); });
      [80, 400].forEach(function (a) { Rc(x, a - 5, 50, 10, 174, '#e0c8a8'); P(x, [a - 5, 50, a, 24, a + 5, 50], '#8a8a8a'); Rc(x, a - 8, 100, 16, 5, '#c8b090'); });
      C(x, 240, 64, 4, '#d8b04a');
    },
    porcelain: function (x, r) {
      sky(x, ['#2a3a6a', '#4a6a9a', '#a8c0d8'], 200); stars(x, 40, 90, r); C(x, 380, 50, 12, '#f8f0d0');
      hills(x, 210, 20, '#2a3a3a', r, 8); Rc(x, 0, 226, W, 44, '#24342e');
      for (var k = 0; k < 9; k++) {
        var w = 80 - k * 6, y0 = 226 - k * 22;
        Rc(x, 240 - w / 2, y0 - 20, w, 20, '#f4f0e8'); Rc(x, 240 - w / 2 + w * 0.6, y0 - 20, w * 0.4, 20, '#d8d4cc');
        P(x, [240 - w / 2 - 12, y0 - 20, 240 + w / 2 + 12, y0 - 20, 240 + w / 2, y0 - 26, 240 - w / 2, y0 - 26], '#2a7a6a');
        for (var j = 0; j < 3; j++) { var lx = 240 - w / 2 + 8 + j * (w - 16) / 2; C(x, lx, y0 - 11, 3, 'rgba(255,220,140,.95)'); }
      }
      Rc(x, 236, 6, 8, 20, '#d8b04a'); C(x, 240, 6, 5, '#d8b04a');
      var g = x.createRadialGradient(240, 130, 20, 240, 130, 180); g.addColorStop(0, 'rgba(255,230,170,.18)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    },
    uffizi: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#3a2a20', '#5a4232']); x.fillRect(0, 0, W, H);
      P(x, [0, 270, 140, 150, 340, 150, 480, 270], '#7a5a42');                                                     // the long gallery floor
      P(x, [0, 0, 140, 70, 140, 150, 0, 270], '#e8dcc4'); P(x, [480, 0, 340, 70, 340, 150, 480, 270], '#d8ccb4');
      Rc(x, 140, 70, 200, 80, '#cfc2a8');
      var frames = [[18, 70, 70, 90], [100, 98, 30, 40], [372, 70, 70, 90], [348, 100, 26, 36], [210, 90, 60, 40]];
      var cols = [['#2a4a7a', '#d8a050'], ['#7a2a2a', '#e8c890'], ['#3a5a2a', '#c8a070'], ['#5a3a6a', '#e0c0a0'], ['#4a6a8a', '#f0d8a0']];
      frames.forEach(function (f, i) { Rc(x, f[0] - 4, f[1] - 4, f[2] + 8, f[3] + 8, '#b8903a'); Rc(x, f[0], f[1], f[2], f[3], cols[i][0]); C(x, f[0] + f[2] / 2, f[1] + f[3] * 0.45, Math.min(f[2], f[3]) * 0.22, cols[i][1]); });
      for (var k = 0; k < 4; k++) person(x, 180 + k * 40, 230 - k * 8, 1.3 - k * 0.12, '#2a1e18');
    },
    versailles: function (x, r) {
      sky(x, ['#7ab0e0', '#c0dcf0', '#f4ecd8'], 160); cloud(x, 90, 40, 0.8);
      Rc(x, 0, 150, W, 120, '#4a7a3a');
      Rc(x, 40, 90, 400, 64, '#e8dcbc'); Rc(x, 40, 84, 400, 8, '#5a6a8a'); Rc(x, 200, 70, 80, 20, '#e8dcbc'); Rc(x, 200, 64, 80, 8, '#5a6a8a');
      for (var k = 0; k < 24; k++) { Rc(x, 48 + k * 16.4, 104, 7, 22, '#4a5a7a'); Rc(x, 48 + k * 16.4, 132, 7, 16, '#4a5a7a'); }
      for (k = 0; k < 24; k++) C(x, 52 + k * 16.4, 82, 2.4, '#d8b04a');
      Rc(x, 200, 176, 80, 70, '#8ab0d0'); E(x, 240, 211, 30, 26, '#9ac0e0');                                          // the fountain basin
      for (k = 0; k < 10; k++) L(x, 240, 200, 240 + (k - 4.5) * 6, 176 - Math.abs(k - 4.5) * -2, 'rgba(255,255,255,.7)', 1.2);
      for (k = 0; k < 8; k++) { C(x, 30 + k * 60 - (k > 3 ? -60 : 0), 190, 10, '#2e5a26'); C(x, 30 + k * 60 - (k > 3 ? -60 : 0), 250, 12, '#2e5a26'); }
    },
    brandenburg: function (x, r) {
      sky(x, ['#4a5a7a', '#8a98b0', '#d8d4cc'], 200);
      Rc(x, 0, 230, W, 40, '#8a8478');
      Rc(x, 80, 100, 320, 26, '#d8d0b8'); Rc(x, 80, 96, 320, 6, '#e8e0c8'); P(x, [160, 96, 240, 80, 320, 96], '#e8e0c8');
      for (var k = 0; k < 6; k++) { Rc(x, 92 + k * 58, 126, 18, 104, '#e0d8c0'); Rc(x, 104 + k * 58, 126, 6, 104, '#b8b098'); }
      Rc(x, 196, 58, 88, 22, '#4a7a6a');                                                                             // the quadriga in green copper
      for (k = 0; k < 4; k++) { E(x, 206 + k * 20, 50, 8, 5, '#4a7a6a'); Rc(x, 202 + k * 20, 50, 2, 10, '#4a7a6a'); C(x, 212 + k * 20, 44, 3, '#4a7a6a'); }
      person(x, 240, 52, 1.2, '#4a7a6a'); flag(x, 240, 30, 16, '#d8b04a', 1);
      for (k = 0; k < 12; k++) person(x, 30 + k * 38, 262, 1.1, 'rgba(30,30,40,.8)');
    },
    louvre: function (x, r) {
      sky(x, ['#1a2a4a', '#3a4a7a', '#8a7a8a'], 200); stars(x, 30, 80, r);
      Rc(x, 0, 150, 160, 80, '#c8bca0'); Rc(x, 320, 150, 160, 80, '#c8bca0'); Rc(x, 0, 140, 160, 12, '#5a6a7a'); Rc(x, 320, 140, 160, 12, '#5a6a7a');
      for (var k = 0; k < 9; k++) { Rc(x, 10 + k * 17, 166, 8, 22, 'rgba(255,220,150,.85)'); Rc(x, 330 + k * 17, 166, 8, 22, 'rgba(255,220,150,.85)'); }
      Rc(x, 0, 230, W, 40, '#3a4a5a');
      x.fillStyle = 'rgba(160,210,240,.55)'; P(x, [160, 232, 240, 132, 320, 232]); x.fill();
      x.strokeStyle = 'rgba(220,240,255,.8)'; x.lineWidth = 1;
      for (k = 1; k < 6; k++) { var yy = 132 + k * 20, half = k * 16; L(x, 240 - half, yy, 240 + half, yy, 'rgba(220,240,255,.7)', 1); }
      for (k = 0; k < 7; k++) { L(x, 240, 132, 160 + k * 26.6, 232, 'rgba(220,240,255,.5)', 1); }
      var g = x.createRadialGradient(240, 200, 10, 240, 200, 120); g.addColorStop(0, 'rgba(255,230,170,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 100, W, 170);
    },
    panama: function (x, r) {
      sky(x, ['#5aa8e0', '#a8d8f0', '#eaf4ec'], 160); cloud(x, 360, 50, 1);
      hills(x, 140, 40, '#2a6a3a', r, 8);
      Rc(x, 0, 160, W, 110, '#3a7a3a');
      Rc(x, 0, 190, W, 60, '#9a9a94'); Rc(x, 20, 196, 200, 48, '#3a7aa8'); Rc(x, 260, 204, 200, 40, '#3a7aa8');     // two lock chambers, one higher
      Rc(x, 228, 190, 24, 60, '#6a6a64'); Rc(x, 230, 196, 20, 48, '#4a4a44');
      Rc(x, 70, 176, 110, 22, '#c04a3a'); Rc(x, 70, 166, 60, 12, '#f0ece4'); Rc(x, 140, 160, 10, 18, '#2a2a2a');      // a steamer in the lock
      L(x, 0, 190, W, 190, '#7a7a74', 2);
      for (var k = 0; k < 6; k++) Rc(x, 20 + k * 80, 182, 12, 8, '#5a5a54');
    },
    broadway: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#0a0a1a', '#1a1a3a']); x.fillRect(0, 0, W, H);
      var cols = ['#ff4a6a', '#ffd34d', '#4ad8ff', '#a8ff6a', '#ff8a3a'];
      for (var k = 0; k < 7; k++) { var bx = k * 70 - 10, bh = 120 + r() * 100; Rc(x, bx, H - bh, 64, bh, '#1e1a2a'); for (var j = 0; j < 14; j++) Rc(x, bx + 6 + (j % 4) * 14, H - bh + 10 + Math.floor(j / 4) * 16, 8, 8, r() < 0.6 ? 'rgba(255,220,140,.8)' : 'rgba(80,80,120,.6)'); }
      for (k = 0; k < 5; k++) { var sx = 30 + k * 92, sy = 60 + (k % 2) * 30, c = cols[k]; Rc(x, sx, sy, 70, 28, '#140c1a'); x.strokeStyle = c; x.lineWidth = 2; x.strokeRect(sx + 2, sy + 2, 66, 24); for (var d = 0; d < 9; d++) C(x, sx + 6 + d * 7.3, sy + 14, 1.6, c); var g = x.createRadialGradient(sx + 35, sy + 14, 4, sx + 35, sy + 14, 60); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(sx - 30, sy - 40, 130, 110); }
      Rc(x, 0, 236, W, 34, '#2a2a34'); for (k = 0; k < 11; k++) person(x, 20 + k * 44, 262, 1.1, '#0a0a12');
    },
    exchange: function (x, r) {
      sky(x, ['#3a5a8a', '#7aa0c8', '#d8e4f0'], 200);
      var bs = [[30, 120], [90, 180], [160, 230], [240, 250], [320, 200], [390, 150], [440, 110]];
      bs.forEach(function (b, i) { Rc(x, b[0], H - b[1], 50, b[1], i % 2 ? '#5a7a9a' : '#6a8aa8'); for (var y0 = H - b[1] + 6; y0 < H - 6; y0 += 8) Rc(x, b[0] + 4, y0, 42, 3, 'rgba(255,255,255,.3)'); });
      Rc(x, 0, 230, W, 40, '#2a3a4a');
      x.strokeStyle = '#7aff9a'; x.lineWidth = 3; x.beginPath(); var yy = 150; x.moveTo(20, yy); for (var k = 1; k <= 20; k++) { yy += (r() - 0.62) * 18; x.lineTo(20 + k * 22, yy); } x.stroke();
      Rc(x, 0, 236, W, 16, '#101820'); x.fillStyle = '#ffd34d'; x.font = 'bold 11px monospace'; x.fillText('GOLD +2.4  WINE +0.8  SILK -1.1  SPICES +3.0  GEMS +0.6  FURS -0.4', 8, 248);
    },
    cern: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#06101e', '#0e2238']); x.fillRect(0, 0, W, H);
      E(x, 240, 150, 220, 90, '#16324e'); E(x, 240, 150, 196, 72, '#06101e');                                        // the ring tunnel
      x.strokeStyle = '#4ad8ff'; x.lineWidth = 2; x.beginPath(); x.ellipse(240, 150, 208, 81, 0, 0, 7); x.stroke();
      for (var k = 0; k < 40; k++) { var ang = r() * Math.PI * 2, len = 20 + r() * 90; L(x, 240, 150, 240 + Math.cos(ang) * len, 150 + Math.sin(ang) * len * 0.6, ['rgba(255,210,90,.8)', 'rgba(120,220,255,.8)', 'rgba(255,120,160,.7)'][k % 3], 1 + r()); }
      var g = x.createRadialGradient(240, 150, 2, 240, 150, 60); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(180, 90, 120, 120);
      for (k = 0; k < 8; k++) Rc(x, 40 + k * 54, 240, 30, 22, '#2a3a4a');
    },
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
    },

    greatzimbabwe: function (x, r) {
      sky(x, ['#e8a85a', '#f4cf8a', '#f8e4b8'], 180); sun(x, 90, 70, 16, '#fff0c0', 4);
      hills(x, 180, 18, '#a8945a', r, 16); Rc(x, 0, 200, W, 70, '#b89a5a');
      x.fillStyle = '#8a7a62'; x.beginPath(); x.ellipse(250, 196, 170, 46, 0, Math.PI, 0); x.lineTo(420, 236); x.lineTo(80, 236); x.fill();
      for (var k = 0; k < 9; k++) L(x, 86, 200 - k * 7 + 20, 414, 200 - k * 7 + 20, 'rgba(60,50,40,.25)', 1);
      Rc(x, 80, 196, 340, 44, '#9a8a6e'); for (k = 0; k < 7; k++) L(x, 80, 202 + k * 6, 420, 202 + k * 6, 'rgba(60,50,40,.3)', 1);
      for (k = 0; k < 14; k++) { var zx = 92 + k * 23; P(x, [zx, 200, zx + 6, 194, zx + 12, 200], 'rgba(60,50,40,.45)'); }
      x.fillStyle = '#8a7a62'; x.beginPath(); x.moveTo(300, 196); x.lineTo(306, 130); x.quadraticCurveTo(316, 118, 326, 130); x.lineTo(332, 196); x.fill();     // the conical tower
      [[150, 230], [380, 232]].forEach(function (b) { E(x, b[0], b[1] - 12, 10, 14, '#4a6a2a'); Rc(x, b[0] - 2, b[1] - 4, 4, 8, '#5a3a22'); });
      birds(x, 3, r);
    },
    chichenitza: function (x, r) {
      sky(x, ['#5aa8d8', '#a8d8ee', '#eef2e0'], 190); cloud(x, 380, 50, 0.9);
      Rc(x, 0, 200, W, 70, '#7a9a4a'); hills(x, 204, 10, '#4f7a34', r, 10);
      for (var k = 0; k < 9; k++) { var w0 = 170 - k * 16, y0 = 214 - k * 15; Rc(x, 240 - w0, y0 - 15, w0 * 2, 15, k % 2 ? '#d8c8a0' : '#c8b890'); Rc(x, 240 - w0, y0 - 3, w0 * 2, 3, 'rgba(0,0,0,.12)'); }
      Rc(x, 222, 74, 36, 4, '#a89870'); P(x, [218, 214, 262, 214, 252, 86, 228, 86], '#b8a880');
      for (k = 0; k < 18; k++) Rc(x, 228 + (k % 2), 90 + k * 7, 24, 2, 'rgba(80,60,40,.35)');
      Rc(x, 222, 50, 36, 26, '#d8c8a0'); Rc(x, 234, 60, 12, 16, '#3a2a1a');
      x.strokeStyle = 'rgba(255,240,180,.9)'; x.lineWidth = 3; x.beginPath(); x.moveTo(262, 90); for (k = 0; k < 9; k++) x.lineTo(268 + (k % 2) * 6, 100 + k * 13); x.stroke();     // the serpent of light
      E(x, 264, 216, 8, 5, '#d8c8a0');
    },
    moai: function (x, r) {
      sky(x, ['#f0905a', '#f6c08a', '#fae0b8'], 170); sun(x, 360, 150, 26, '#fff0c0', 6);
      sea(x, 160, '#3a8cc0', '#1f5a86', r); Rc(x, 0, 196, W, 74, '#5a8a3a'); hills(x, 200, 8, '#4a7a2e', r, 12);
      Rc(x, 60, 214, 360, 14, '#7a6a5a');
      [80, 140, 200, 260, 320, 380].forEach(function (mx, i) {
        var h = 70 + (i % 3) * 8, top = 214 - h;
        P(x, [mx - 14, 214, mx - 16, top + 20, mx - 10, top, mx + 12, top, mx + 16, top + 20, mx + 14, 214], '#6a5a4e');
        Rc(x, mx - 12, top + 18, 24, 8, '#4a3e36'); Rc(x, mx - 3, top + 22, 6, 18, '#5a4c42'); Rc(x, mx - 10, top + 46, 20, 4, '#4a3e36');
        if (i % 2) Rc(x, mx - 12, top - 10, 24, 10, '#a8503a');
      });
    },
    borobudur: function (x, r) {
      sky(x, ['#e8a0a0', '#f4c8a8', '#f8e6c8'], 170); for (var m = 0; m < 3; m++) cloud(x, 60 + m * 160, 150 + (m % 2) * 10, 1.4, 'rgba(255,255,255,.55)');
      hills(x, 180, 26, '#6a8a6a', r, 24); Rc(x, 0, 220, W, 50, '#4a7a3a');
      for (var k = 0; k < 6; k++) { var w0 = 190 - k * 24, y0 = 226 - k * 16; Rc(x, 240 - w0, y0 - 16, w0 * 2, 16, k % 2 ? '#8a8478' : '#9a948a'); for (var q = 0; q < w0 * 2; q += 14) Rc(x, 240 - w0 + q, y0 - 20, 8, 4, '#7a746a'); }
      [[180, 110], [210, 104], [240, 100], [270, 104], [300, 110]].forEach(function (b) { E(x, b[0], b[1], 9, 8, '#8a8478'); Rc(x, b[0] - 1, b[1] - 16, 2, 8, '#7a746a'); });
      E(x, 240, 82, 16, 14, '#9a948a'); P(x, [236, 70, 244, 70, 240, 44], '#8a8478');
    },
    alhambra: function (x, r) {
      sky(x, ['#3a5a9a', '#9ab0d8', '#f0d8b0'], 160); sun(x, 410, 100, 14, '#fff0d0', 4);
      hills(x, 150, 30, '#7a8aa8', r, 30); hills(x, 190, 14, '#8a6a4a', r, 14);
      Rc(x, 60, 120, 360, 80, '#b8603a'); crenel(x, 60, 120, 360, 6, '#b8603a');
      [[80, 90], [210, 80], [360, 96]].forEach(function (t) { Rc(x, t[0], t[1], 34, 110, '#a8502e'); crenel(x, t[0], t[1], 34, 6, '#a8502e'); for (var k = 0; k < 3; k++) Rc(x, t[0] + 13, t[1] + 16 + k * 26, 8, 12, '#3a2a1e'); });
      Rc(x, 0, 200, W, 70, '#5a7a3a'); for (var k = 0; k < 8; k++) { var cx = 30 + k * 60; E(x, cx, 196, 8, 22, '#2a4a2a'); }
      Rc(x, 140, 230, 200, 12, '#7ab8d8');
    },
    kilwa: function (x, r) {
      sky(x, ['#4a9ad8', '#9ad0f0', '#eef6f0'], 170); cloud(x, 100, 50, 0.8);
      sea(x, 170, '#2a9ab0', '#16607a', r); Rc(x, 60, 176, 360, 40, '#e8dcc0');
      Rc(x, 120, 120, 160, 60, '#e2d6b8'); for (var k = 0; k < 6; k++) { E(x, 140 + k * 26, 120, 12, 10, '#d8ccae'); }
      Rc(x, 300, 110, 60, 70, '#e2d6b8'); E(x, 330, 110, 26, 18, '#d8ccae');
      for (k = 0; k < 5; k++) { Rc(x, 130 + k * 30, 146, 10, 18, '#7a6a52'); }
      P(x, [60, 232, 140, 232, 128, 246, 74, 246], '#6a4a2a'); L(x, 100, 232, 100, 186, '#4a3020', 2); P(x, [101, 190, 136, 226, 101, 226], '#f4ead0');     // a dhow
      E(x, 420, 186, 10, 16, '#3a6a3a'); Rc(x, 419, 196, 2, 14, '#5a3a22');
    },
    potala: function (x, r) {
      sky(x, ['#2a5aa8', '#6a9ad8', '#d8e6f0'], 170); P(x, [0, 150, 90, 60, 170, 140, 260, 50, 360, 130, 440, 70, 480, 120, 480, 170, 0, 170], '#e8eef4');
      hills(x, 210, 30, '#8a7a5a', r, 30);
      Rc(x, 110, 110, 260, 110, '#f2ece0'); Rc(x, 190, 80, 110, 60, '#a8302a'); Rc(x, 190, 70, 110, 12, '#c8a040');
      for (var row = 0; row < 4; row++) for (var k = 0; k < 10; k++) Rc(x, 124 + k * 25, 122 + row * 22, 8, 10, '#3a2a1e');
      for (k = 0; k < 4; k++) Rc(x, 205 + k * 24, 94, 8, 12, '#3a2a1e');
      P(x, [110, 220, 370, 220, 400, 240, 80, 240], '#9a8a6a');
    },
    tajmahal: function (x, r) {
      sky(x, ['#f0a8a0', '#f6d0b8', '#faeede'], 200);
      Rc(x, 0, 210, W, 60, '#8ab070'); Rc(x, 226, 210, 28, 60, '#7ab8d8');
      Rc(x, 150, 120, 180, 90, '#f6f2ea'); Rc(x, 222, 132, 36, 60, '#e2dccf'); x.fillStyle = '#d8d0c0'; x.beginPath(); x.ellipse(240, 150, 18, 30, 0, Math.PI, 0); x.fill();
      x.fillStyle = '#fbf8f2'; x.beginPath(); x.ellipse(240, 104, 46, 40, 0, Math.PI, 0); x.lineTo(286, 120); x.lineTo(194, 120); x.fill();
      P(x, [236, 64, 244, 64, 240, 44], '#e2c060');
      [[170, 100], [310, 100]].forEach(function (d) { E(x, d[0], d[1] + 12, 14, 10, '#fbf8f2'); Rc(x, d[0] - 12, d[1] + 12, 24, 10, '#f6f2ea'); });
      [100, 380].forEach(function (mx) { Rc(x, mx - 5, 90, 10, 120, '#f6f2ea'); E(x, mx, 90, 8, 6, '#fbf8f2'); });
      for (var k = 0; k < 6; k++) { E(x, 40 + k * 18, 200, 5, 14, '#3a5a2a'); E(x, 340 + k * 18, 200, 5, 14, '#3a5a2a'); }
    },
    bigben: function (x, r) {
      sky(x, ['#4a5a7a', '#8a9ab8', '#d8d8d8'], 190); cloud(x, 90, 50, 1, 'rgba(230,230,235,.8)'); cloud(x, 360, 70, 0.8, 'rgba(230,230,235,.8)');
      sea(x, 220, '#4a6a7a', '#2a4a5a', r);
      Rc(x, 60, 160, 300, 60, '#c8b080'); for (var k = 0; k < 14; k++) Rc(x, 70 + k * 21, 150, 4, 70, '#b89a6a');
      Rc(x, 360, 60, 40, 160, '#c8b080'); Rc(x, 354, 92, 52, 50, '#b89a6a');
      C(x, 380, 117, 18, '#f4ecd0'); L(x, 380, 117, 380, 104, '#2a2a2a', 2); L(x, 380, 117, 390, 120, '#2a2a2a', 2);
      P(x, [356, 60, 404, 60, 380, 14], '#4a5a4a'); Rc(x, 378, 6, 4, 10, '#c8a040');
      for (k = 0; k < 6; k++) Rc(x, 40 + k * 60, 222, 30, 4, '#6a5a4a');
    },
    neuschwanstein: function (x, r) {
      sky(x, ['#6a9ad0', '#aacbe8', '#eef0f2'], 160); cloud(x, 80, 60, 1);
      P(x, [0, 160, 120, 80, 220, 150, 330, 70, 480, 150, 480, 270, 0, 270], '#5a7a5a'); hills(x, 230, 20, '#3a5a3a', r, 18);
      Rc(x, 200, 120, 120, 80, '#f0ece4'); P(x, [196, 122, 324, 122, 260, 92], '#4a6aa8');
      [[180, 90, 22], [300, 70, 26], [250, 56, 18]].forEach(function (t) { Rc(x, t[0], t[1], t[2], 130, '#ece6dc'); P(x, [t[0] - 3, t[1], t[0] + t[2] + 3, t[1], t[0] + t[2] / 2, t[1] - 36], '#4a6aa8'); for (var k = 0; k < 3; k++) Rc(x, t[0] + t[2] / 2 - 2, t[1] + 14 + k * 22, 4, 8, '#3a3a4a'); });
      for (var k = 0; k < 5; k++) Rc(x, 210 + k * 22, 140, 8, 14, '#3a3a4a');
    },
    redeemer: function (x, r) {
      sky(x, ['#3a7ac8', '#8ac0ea', '#eef4f2'], 200); cloud(x, 360, 160, 1.4, 'rgba(255,255,255,.8)');
      sea(x, 210, '#2a8ab8', '#1a5a80', r); P(x, [380, 210, 420, 120, 450, 210], '#3a6a3a');
      P(x, [120, 270, 200, 110, 300, 270], '#4a7a3a'); Rc(x, 236, 116, 16, 22, '#bab4a8');
      P(x, [238, 116, 250, 116, 254, 60, 234, 60], '#eae6dc'); Rc(x, 196, 64, 96, 9, '#eae6dc'); C(x, 244, 54, 7, '#eae6dc');
      cloud(x, 60, 190, 1.2, 'rgba(255,255,255,.7)');
    },
    sydney: function (x, r) {
      sky(x, ['#3a8ad8', '#8ac8f0', '#f0f4f2'], 180);
      sea(x, 190, '#1a7ab0', '#0e4a78', r); Rc(x, 80, 190, 320, 20, '#d8c8a8');
      [[130, 60, 70], [190, 40, 80], [260, 56, 64], [320, 76, 56]].forEach(function (sh, i) {
        x.fillStyle = i % 2 ? '#f4f2ec' : '#ffffff'; x.beginPath(); x.moveTo(sh[0], 190); x.quadraticCurveTo(sh[0] + 6, sh[1] + 20, sh[0] + sh[2], sh[1]); x.quadraticCurveTo(sh[0] + sh[2] * 0.7, 120, sh[0] + sh[2] * 0.9, 190); x.fill();
        L(x, sh[0] + 10, 186, sh[0] + sh[2] - 4, sh[1] + 6, 'rgba(160,160,160,.5)', 1);
      });
      P(x, [20, 236, 90, 236, 82, 246, 28, 246], '#e8e0d0'); L(x, 54, 236, 54, 206, '#7a6a5a', 1.5); P(x, [55, 210, 74, 232, 55, 232], '#ffffff');
    },
    spaceelevator: function (x, r) {
      x.fillStyle = lin(x, 0, H, ['#020410', '#0a1a3a', '#3a6aa8']); x.fillRect(0, 0, W, H); stars(x, 90, 150, r);
      x.fillStyle = '#2a5a9a'; x.beginPath(); x.ellipse(240, 330, 380, 130, 0, 0, 7); x.fill();
      x.fillStyle = 'rgba(140,200,255,.25)'; x.beginPath(); x.ellipse(240, 330, 392, 138, 0, 0, 7); x.fill();
      L(x, 240, 210, 240, 0, '#c8d8e8', 2); L(x, 243, 210, 243, 0, 'rgba(200,220,240,.35)', 1);
      Rc(x, 228, 200, 24, 12, '#8a9aa8'); Rc(x, 234, 120, 12, 10, '#d8e0e8'); Rc(x, 236, 60, 8, 8, '#d8e0e8');
      Rc(x, 210, 14, 60, 8, '#a8b8c8'); Rc(x, 200, 22, 80, 4, '#7a8a9a'); C(x, 240, 18, 4, '#ffd06a');
      sun(x, 420, 40, 10, '#fff6d6', 6);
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

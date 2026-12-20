  /* ---------- the history of a game as a video ----------
     The replay of borders (Reports → History, or a game in the Hall of Fame) is drawn frame by frame onto a 1280×720
     canvas with the title, the year and the news of the moment, and recorded with the browser's MediaRecorder
     into a WebM (or MP4) file to keep or share. d = { title, w, h, band, cols, snaps: [{ t, m, year }], news: [[t, text]] } */
  function videoType() {
    if (!window.MediaRecorder) return null;
    var types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    for (var i = 0; i < types.length; i++) if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(types[i])) return types[i];
    return null;
  }
  function recordHistoryVideo(d) {
    var type = videoType(), probe = document.createElement('canvas');
    if (!type || !probe.captureStream) { toast('This browser cannot record video. Chrome, Edge and Firefox can.', 'alert'); return; }
    var W = 1280, H = 720, top = 92, bottom = 74, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H;
    var x = cvs.getContext('2d'), band = d.band, mw = W - 80, mh = H - top - bottom;
    var cell = band ? Math.min(mw / (d.w + 0.5), mh * 4 / d.h) : Math.min(mw / d.w, mh / d.h), chh = band ? cell / 4 : cell;
    var ox = (W - (band ? (d.w + 0.5) * cell : d.w * cell)) / 2, oy = top + (mh - d.h * chh) / 2;
    var ticker = '', frameMs = Math.max(90, Math.min(260, 26000 / Math.max(1, d.snaps.length))), i = 0, stopped = false;
    function draw(k) {
      var sn = d.snaps[k], m = sn.m;
      var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#141a20'); g.addColorStop(1, '#0a0d10'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (var q = 0; q < m.length; q++) {
        var ch = m[q], rk = (q / d.w) | 0, X = ox + (band ? ((q % d.w) + (rk & 1) * 0.5) * cell : (q % d.w) * cell), Y = oy + rk * chh;
        x.fillStyle = ch === '#' ? '#070a0e' : ch === '.' ? '#123247' : ch === '-' ? '#4c5b45' : d.cols[E.snapId(ch)] || '#888';
        x.fillRect(X, Y, cell + 0.6, (band ? chh : cell) + 0.6);
        if (ch !== '.' && ch !== '-' && ch !== '#' && E.snapCity(ch) && cell >= 3) { x.fillStyle = '#fff'; x.fillRect(X + cell * 0.2, Y + (band ? 0 : cell * 0.2), Math.max(1.5, cell * 0.6), Math.max(1.5, band ? chh : cell * 0.6)); }
      }
      x.fillStyle = '#e8dcbc'; x.font = '700 34px Cinzel, Georgia, serif'; x.textAlign = 'left'; x.fillText(d.title, 40, 56);
      x.textAlign = 'right'; x.font = '700 40px Georgia, serif'; x.fillStyle = '#f0d28a'; x.fillText(sn.year, W - 40, 58);
      var prev = k ? d.snaps[k - 1].t : -1, now0 = d.news.filter(function (n) { return n[0] > prev && n[0] <= sn.t; });
      if (now0.length) ticker = now0.map(function (n) { return n[1]; }).join('  \u00b7  ');
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, H - bottom + 10, W, bottom - 10);
      x.fillStyle = '#d8ccb0'; x.font = '20px Georgia, serif'; x.textAlign = 'center';
      var tk = ticker.length > 120 ? ticker.slice(0, 118) + '\u2026' : ticker; x.fillText(tk, W / 2, H - 28);
      x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, H - 4, W * (k + 1) / d.snaps.length, 4);
    }
    var stream = cvs.captureStream(30), rec, chunks = [];
    try { rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4000000 }); } catch (e) { toast('This browser could not start recording.', 'alert'); return; }
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () {
      if (stopped === 'cancel') return;
      var blob = new Blob(chunks, { type: type.split(';')[0] }), ext = /mp4/.test(type) ? 'mp4' : 'webm';
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (d.file || 'Chronicle of Nations history') + '.' + ext; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      if ($('hvP')) $('hvP').textContent = 'Done: the video (' + (blob.size / 1048576).toFixed(1) + ' MB) has been saved to your downloads.';
      if ($('hvX')) $('hvX').textContent = 'Close';
    };
    showModal('Saving the history as a video', '<p id="hvP" style="font-size:16px">Recording\u2026 0%</p><div id="hvPrev" style="text-align:center"></div><p style="color:var(--mute);font-size:13.5px">The video plays the history in about ' + Math.round(d.snaps.length * frameMs / 1000 + 3) + ' seconds and is recorded as it plays.</p><div class="go"><button class="btn" id="hvX">Cancel</button></div>',
      function () { if (rec.state !== 'inactive') { stopped = 'cancel'; rec.stop(); } });
    cvs.style.cssText = 'width:100%;max-width:640px;border-radius:8px'; $('hvPrev').appendChild(cvs);
    $('hvX').onclick = function () { closeModal(); };
    draw(0); rec.start(500);
    (function step() {
      if (stopped) return;
      if (i < d.snaps.length) { draw(i); if ($('hvP')) $('hvP').textContent = 'Recording\u2026 ' + Math.round(i / d.snaps.length * 100) + '%'; i++; setTimeout(step, frameMs); return; }
      setTimeout(function () { if (!stopped) { stopped = true; if ($('hvP')) $('hvP').textContent = 'Finishing\u2026'; rec.stop(); } }, 2500);     // hold the last picture
    })();
  }
  /* the history of the game in progress (fogged during play, like the replay) */
  function historyVideoNow() {
    var S = E.S, c = myCiv(), snaps = (S.snaps || []).slice(); snaps.push({ t: S.turn, m: E.snapOwners() });
    var fog = !S.over && c && c.explored ? c.explored : null, n = S.w * S.h;
    var list = snaps.map(function (sn) { var m = E.unRLE(sn.m); if (fog) { var a = m.split(''); for (var k = 0; k < n; k++) if (!fog[k]) a[k] = '#'; m = a.join(''); } return { t: sn.t, m: m, year: E.yearOf(sn.t) }; });
    var news = (S.chron || []).filter(function (e) { return (e.type === 'wonder' || e.type === 'captured' || e.type === 'elim' || e.type === 'war' || e.type === 'space' || e.type === 'moon' || e.type === 'voyage' || e.type === 'religion' || e.type === 'peace') && (e.civ == null || e.civ < 0 || e.civ === me || c.met[e.civ] || S.over); }).map(function (e) { return [e.t, e.text]; });
    recordHistoryVideo({ title: 'The history of the ' + c.name, file: 'History of the ' + c.name, w: S.w, h: S.h, band: S.topo === 'band', cols: S.civs.map(function (k) { return k.color; }), snaps: list, news: news });
  }

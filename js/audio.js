/* Chronicle of Nations — sound effects and music, synthesized with the Web Audio API (no audio files).
   Sound.init() must run from a click (browsers only start audio after a user gesture).
   Sound.play(name) plays an effect; Sound.setEra(n) picks the music for era n (0 Ancient ... 5 Modern).
   Settings (music and effects, on/off and volume) are remembered in localStorage under 'con.audio'. */
var Sound = (function () {
  var ac = null, master, sfxBus, musBus, ambBus, rev, revIn, meter;
  var prefs = { music: true, sfx: true, mv: 0.45, sv: 0.7, amb: true, av: 0.5 };
  try { var sp = JSON.parse(localStorage.getItem('con.audio') || 'null'); if (sp) for (var k in sp) prefs[k] = sp[k]; } catch (e) { }
  function save() { try { localStorage.setItem('con.audio', JSON.stringify(prefs)); } catch (e) { } }

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch (e) { ac = null; return; }
    master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
    meter = ac.createAnalyser(); meter.fftSize = 2048; master.connect(meter);
    var comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = prefs.sfx ? prefs.sv : 0; sfxBus.connect(comp);
    musBus = ac.createGain(); musBus.gain.value = prefs.music ? prefs.mv * 0.9 : 0; musBus.connect(comp);
    ambBus = ac.createGain(); ambBus.gain.value = prefs.amb !== false ? (prefs.av == null ? 0.5 : prefs.av) : 0; ambBus.connect(comp);
    // a soft hall: a convolver fed with decaying noise
    rev = ac.createConvolver(); var len = ac.sampleRate * 2.6, buf = ac.createBuffer(2, len, ac.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = buf.getChannelData(ch); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4); }
    rev.buffer = buf; revIn = ac.createGain(); revIn.gain.value = 0.5; var revOut = ac.createGain(); revOut.gain.value = 0.55;
    revIn.connect(rev); rev.connect(revOut); revOut.connect(comp);
    if (music.era != null) startMusic();
  }
  function now() { return ac.currentTime; }
  /* one note: an oscillator through an envelope (attack, decay to `sus`, release), with optional filter, vibrato and reverb send */
  function note(f, t, dur, o) {
    o = o || {};
    var osc = ac.createOscillator(), g = ac.createGain(), out = g;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(o.glide, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    if (o.vib) { var lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = o.vib; lg.gain.value = f * 0.006; lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + dur + 1); }
    var src = osc;
    if (o.lp) { var fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; fl.Q.value = o.q || 0.7; osc.connect(fl); src = fl; }
    src.connect(g);
    var a = o.a || 0.01, peak = o.gain || 0.2, sus = o.sus == null ? 0.6 : o.sus, rel = o.r || 0.25;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * sus), t + a + (o.d || dur * 0.4));
    g.gain.setValueAtTime(Math.max(0.0001, peak * sus), t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    out.connect(o.bus || sfxBus); if (o.wet && revIn) { var wg = ac.createGain(); wg.gain.value = o.wet; out.connect(wg); wg.connect(revIn); }
    osc.start(t); osc.stop(t + dur + rel + 0.05);
  }
  var noiseBuf = null;
  function noise(t, dur, o) {
    o = o || {};
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    var fl = ac.createBiquadFilter(); fl.type = o.ftype || 'bandpass'; fl.frequency.value = o.f || 1000; fl.Q.value = o.q || 1;
    if (o.fglide) fl.frequency.exponentialRampToValueAtTime(o.fglide, t + dur);
    var g = ac.createGain(), peak = o.gain || 0.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + (o.a || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(o.bus || sfxBus);
    if (o.wet && revIn) { var wg = ac.createGain(); wg.gain.value = o.wet; g.connect(wg); wg.connect(revIn); }
    s.start(t); s.stop(t + dur + 0.05);
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }   // MIDI note to frequency

  var last = {};
  var SFX = {
    click: function (t) { note(1320, t, 0.03, { type: 'sine', gain: 0.05, r: 0.04 }); },
    move: function (t) { noise(t, 0.09, { f: 500, q: 0.8, gain: 0.12, ftype: 'lowpass' }); noise(t + 0.11, 0.08, { f: 420, q: 0.8, gain: 0.09, ftype: 'lowpass' }); },
    attack: function (t) {
      noise(t, 0.35, { f: 2600, q: 0.6, gain: 0.35, ftype: 'highpass', wet: 0.3 });
      note(160, t, 0.12, { type: 'sawtooth', gain: 0.25, lp: 900, r: 0.15, glide: 70 });
      note(1460, t + 0.02, 0.05, { type: 'triangle', gain: 0.12, r: 0.5, wet: 0.4 }); note(2110, t + 0.03, 0.05, { type: 'sine', gain: 0.07, r: 0.6 });
    },
    win: function (t) { [67, 72, 76].forEach(function (m, i) { note(hz(m), t + 0.25 + i * 0.09, 0.18, { type: 'triangle', gain: 0.14, wet: 0.4, r: 0.4 }); }); },
    lose: function (t) { [64, 60, 55].forEach(function (m, i) { note(hz(m), t + 0.25 + i * 0.13, 0.2, { type: 'triangle', gain: 0.12, wet: 0.4, r: 0.4, lp: 1800 }); }); },
    city: function (t) { [60, 64, 67, 72, 76].forEach(function (m, i) { note(hz(m), t + i * 0.08, 0.3, { type: 'triangle', gain: 0.035, wet: 0.5, r: 0.6 }); }); note(hz(48), t, 1.2, { type: 'sine', gain: 0.05, a: 0.05, wet: 0.4 }); },
    wonder: function (t) {
      [48, 55, 60, 64, 67, 74].forEach(function (m, i) { note(hz(m), t + i * 0.04, 2.4, { type: i < 2 ? 'sawtooth' : 'triangle', lp: 2200, gain: 0.04, a: 0.35, sus: 0.8, r: 1.6, wet: 0.7 }); });
      [72, 76, 79, 84].forEach(function (m, i) { note(hz(m), t + 0.5 + i * 0.16, 0.35, { type: 'square', lp: 3000, gain: 0.04, wet: 0.6, r: 0.5 }); });
    },
    /* a wonder is finished: brass chords over timpani, rising to a held major chord (about 5 seconds) */
    fanfare: function (t) {
      duck(6);
      function brass(ms, at, dur, g) { ms.forEach(function (m, i) { note(hz(m), at, dur, { type: 'sawtooth', lp: 1600 + i * 300, q: 1.2, gain: g || 0.035, a: 0.06, d: 0.2, sus: 0.75, r: 0.5, wet: 0.55, detune: (i % 2 ? 6 : -6) }); }); }
      function timp(at, g) { note(65, at, 0.05, { type: 'sine', gain: g || 0.35, r: 0.9, glide: 55, sus: 1 }); noise(at, 0.4, { f: 160, ftype: 'lowpass', gain: (g || 0.35) * 0.4 }); }
      timp(t); timp(t + 0.18, 0.22); timp(t + 0.3, 0.26);
      brass([48, 55, 60, 64], t + 0.02, 0.32); brass([48, 55, 60, 64], t + 0.4, 0.14); brass([48, 55, 60, 64], t + 0.58, 0.14);
      brass([53, 57, 60, 65], t + 0.78, 0.55); timp(t + 0.78, 0.28);
      brass([55, 59, 62, 67], t + 1.4, 0.55); timp(t + 1.4, 0.3);
      [67, 72, 76, 79].forEach(function (m, i) { note(hz(m), t + 2.0 + i * 0.09, 0.3, { type: 'square', lp: 3200, gain: 0.03, wet: 0.6, r: 0.4 }); });
      for (var k = 0; k < 10; k++) timp(t + 2.0 + k * 0.05, 0.08 + k * 0.012);
      brass([48, 55, 60, 64, 67, 72], t + 2.55, 2.2, 0.04); timp(t + 2.55, 0.45);
      [84, 88, 91, 96].forEach(function (m, i) { note(hz(m), t + 2.6 + i * 0.05, 1.6, { type: 'sine', gain: 0.02, a: 0.4, r: 1.5, wet: 0.9 }); });
    },
    /* a rival beat you to a wonder: a falling minor phrase */
    wonderlost: function (t) {
      duck(4);
      [[57, 0], [53, 0.45], [52, 0.9], [45, 1.35]].forEach(function (n) { note(hz(n[0]), t + n[1], 0.5, { type: 'triangle', lp: 1400, gain: 0.09, a: 0.05, r: 0.7, wet: 0.6 }); note(hz(n[0] - 12), t + n[1], 0.5, { type: 'sawtooth', lp: 500, gain: 0.04, a: 0.05, r: 0.7 }); });
      note(55, t + 1.35, 0.05, { type: 'sine', gain: 0.3, r: 1.4, glide: 45, sus: 1 });
    },
    tech: function (t) { [79, 83, 86, 91].forEach(function (m, i) { note(hz(m), t + i * 0.06, 0.12, { type: 'sine', gain: 0.1, wet: 0.6, r: 0.5 }); }); },
    turn: function (t) { [1, 2.76, 5.4].forEach(function (p, i) { note(523 * p, t, 0.02, { type: 'sine', gain: [0.09, 0.03, 0.015][i], r: 1.6, sus: 1, wet: 0.5 }); }); },
    war: function (t) { for (var i = 0; i < 3; i++) { note(95, t + i * 0.26, 0.05, { type: 'sine', gain: 0.5, r: 0.35, glide: 42 }); noise(t + i * 0.26, 0.18, { f: 180, ftype: 'lowpass', gain: 0.25 }); } note(hz(45), t + 0.8, 1.2, { type: 'sawtooth', lp: 600, gain: 0.1, a: 0.2, wet: 0.5 }); },
    peace: function (t) { [60, 64, 67, 71].forEach(function (m, i) { note(hz(m), t + i * 0.05, 1.4, { type: 'sine', gain: 0.08, a: 0.25, r: 1.2, wet: 0.7 }); }); },
    age: function (t) { [110, 287, 413, 571, 768].forEach(function (f, i) { note(f, t, 0.02, { type: 'sine', gain: [0.25, 0.12, 0.08, 0.05, 0.03][i], r: 4.5, sus: 1, wet: 0.8 }); }); noise(t, 0.6, { f: 300, q: 0.5, gain: 0.08, wet: 0.6 }); },
    great: function (t) { for (var i = 0; i < 8; i++) note(hz(67 + [0, 2, 4, 7, 9, 12, 14, 16][i]), t + i * 0.045, 0.25, { type: 'triangle', gain: 0.08, r: 0.9, wet: 0.7 }); },
    disaster: function (t) { noise(t, 1.8, { f: 140, ftype: 'lowpass', q: 0.5, gain: 0.45, a: 0.2, fglide: 60, wet: 0.4 }); note(55, t, 1.4, { type: 'sine', gain: 0.25, a: 0.3, glide: 40 }); },
    alert: function (t) { note(988, t, 0.08, { type: 'triangle', gain: 0.1, r: 0.2 }); note(740, t + 0.12, 0.1, { type: 'triangle', gain: 0.1, r: 0.3 }); },
    coin: function (t) { note(1760, t, 0.04, { type: 'square', lp: 5000, gain: 0.05, r: 0.3 }); note(2637, t + 0.05, 0.04, { type: 'sine', gain: 0.07, r: 0.4, wet: 0.3 }); },
    build: function (t) { noise(t, 0.06, { f: 900, q: 3, gain: 0.18 }); noise(t + 0.13, 0.06, { f: 760, q: 3, gain: 0.14 }); note(hz(72), t + 0.25, 0.15, { type: 'triangle', gain: 0.07, r: 0.3 }); },
    promote: function (t) { [72, 79, 84].forEach(function (m, i) { note(hz(m), t + i * 0.07, 0.14, { type: 'triangle', gain: 0.1, wet: 0.4, r: 0.4 }); }); }
  };
  function play(name) {
    if (!ac || !prefs.sfx || !SFX[name]) return;
    var t = now();
    if (last[name] && t - last[name] < (name === 'move' || name === 'click' ? 0.07 : 0.35)) return;   // no machine-gun repeats
    last[name] = t;
    try { SFX[name](t + 0.01); } catch (e) { }
  }

  /* ---------- music: slow generative pieces, one mood per era ----------
     scale: semitones over the root; prog: chord roots as scale degrees; voice: the melody's instrument */
  var ERAS = [
    { root: 50, scale: [0, 3, 5, 7, 10], prog: [0, 0, 3, 4], bpm: 64, voice: { type: 'triangle', lp: 1800, sus: 0.15, r: 0.9 }, pad: 'drone' },
    { root: 57, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 6, 4], bpm: 68, voice: { type: 'triangle', lp: 2400, sus: 0.1, r: 0.8 }, pad: 'soft' },
    { root: 50, scale: [0, 2, 3, 5, 7, 9, 10], prog: [0, 6, 0, 3], bpm: 72, voice: { type: 'sine', vib: 5, sus: 0.7, r: 0.4 }, pad: 'fifths' },
    { root: 55, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 3, 4, 0], bpm: 84, voice: { type: 'square', lp: 2600, sus: 0.05, r: 0.35 }, pad: 'soft' },
    { root: 48, scale: [0, 2, 4, 5, 7, 9, 11], prog: [0, 5, 3, 4], bpm: 80, voice: { type: 'triangle', lp: 3200, sus: 0.25, r: 1.1 }, pad: 'strings' },
    { root: 53, scale: [0, 2, 4, 6, 7, 9, 11], prog: [0, 1, 5, 4], bpm: 76, voice: { type: 'sine', sus: 0.3, r: 1.4 }, pad: 'synth' }
  ];
  /* each culture colours the music of the early eras (Ancient to Renaissance): its own scale, a voice that sounds like
     its instruments and a drum pattern; from the Industrial era on, only the scale's colour remains */
  var CULT = {
    asian:      { scale: [0, 2, 4, 7, 9], voice: { type: 'triangle', lp: 3200, sus: 0, r: 0.7 }, drum: 'gong', bpm: -6 },
    babylonian: { scale: [0, 1, 4, 5, 7, 8, 10], voice: { type: 'sawtooth', lp: 1300, sus: 0.6, r: 0.4, vib: 6 }, drum: 'frame', bpm: 0 },
    tropical:   { scale: [0, 3, 5, 7, 10], voice: { type: 'sine', sus: 0, r: 0.35 }, drum: 'hand', bpm: 8 },
    celtic:     { scale: [0, 2, 3, 5, 7, 9, 10], voice: { type: 'square', lp: 1800, sus: 0.5, r: 0.3 }, drum: 'bodhran', bpm: 4 },
    classical:  { scale: [0, 2, 4, 5, 7, 9, 10], voice: { type: 'triangle', lp: 2600, sus: 0.05, r: 0.9 }, drum: null, bpm: 0 },
    european:   null
  };
  var music = { era: null, timer: null, next: 0, bar: 0, beat: 0, mel: 7, cult: null };
  function eraMusic() {
    var base = ERAS[Math.min(ERAS.length - 1, music.era)], C = CULT[music.cult];
    if (!C) return base;
    var early = music.era <= 3, o = {};
    for (var k in base) o[k] = base[k];
    o.scale = C.scale; o.prog = C.scale.length === 5 ? [0, 0, 3, 2] : base.prog;
    if (early) { o.voice = C.voice; o.drum = C.drum; o.bpm = base.bpm + (C.bpm || 0); if (music.cult === 'babylonian' || music.cult === 'celtic') o.pad = 'drone'; }
    return o;
  }
  function deg(E0, d, oct) { var sc = E0.scale, n = sc.length, o = Math.floor(d / n); return E0.root + sc[((d % n) + n) % n] + 12 * (o + (oct || 0)); }
  function scheduleBar(t) {
    var E0 = eraMusic(), beat = 60 / E0.bpm, bar = beat * 4, root = E0.prog[music.bar % E0.prog.length];
    var B = musBus;
    // pad
    var chord = [deg(E0, root, -1), deg(E0, root + 2, -1), deg(E0, root + 4, -1)];
    if (E0.pad === 'drone') chord = [E0.root - 12, E0.root - 5];
    if (E0.pad === 'fifths') chord = [deg(E0, root, -1), deg(E0, root, -1) + 7];
    chord.forEach(function (m, i) {
      note(hz(m), t, bar * 0.95, { bus: B, type: E0.pad === 'synth' ? 'sawtooth' : E0.pad === 'strings' ? 'sawtooth' : 'triangle', lp: E0.pad === 'synth' ? 900 : E0.pad === 'strings' ? 1400 : 1100,
        gain: 0.05, a: bar * 0.3, sus: 0.85, d: bar * 0.3, r: bar * 0.5, wet: 0.7, detune: E0.pad === 'strings' ? (i % 2 ? 6 : -6) : 0, vib: E0.pad === 'strings' ? 4.5 : 0 });
    });
    note(hz(deg(E0, root, -2)), t, bar * 0.6, { bus: B, type: 'sine', gain: 0.07, a: 0.05, sus: 0.5, r: 0.8, wet: 0.3 });
    // melody: a wandering line on the scale, with rests, always ending near home
    for (var b = 0; b < 8; b++) {
      if (Math.random() < (b % 2 ? 0.55 : 0.3)) continue;
      music.mel += [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)];
      if (music.mel < 4) music.mel = 5; if (music.mel > 13) music.mel = 11;
      var len = beat * (Math.random() < 0.3 ? 1 : 0.5);
      var vo = E0.voice, o = { bus: B, type: vo.type, lp: vo.lp, sus: vo.sus, r: vo.r, vib: vo.vib, gain: 0.07, a: 0.01, wet: 0.6 };
      note(hz(deg(E0, music.mel)), t + b * beat / 2, len, o);
    }
    // percussion in the culture's manner
    if (E0.drum === 'frame' || E0.drum === 'hand' || E0.drum === 'bodhran') {
      var pat = E0.drum === 'frame' ? [0, 1.5, 2, 3] : E0.drum === 'hand' ? [0, 0.75, 1.5, 2, 2.75, 3.5] : [0, 1, 1.5, 2, 3, 3.5];
      pat.forEach(function (p, i) { noise(t + p * beat, 0.08, { f: i === 0 ? 180 : E0.drum === 'hand' ? 520 : 320, ftype: 'lowpass', gain: (i === 0 ? 0.14 : 0.07), bus: B }); if (i === 0) note(E0.drum === 'hand' ? 140 : 90, t + p * beat, 0.04, { bus: B, type: 'sine', gain: 0.12, r: 0.25, glide: 55, sus: 1 }); });
    } else if (E0.drum === 'gong' && music.bar % 4 === 0) {
      [98, 147, 233, 311].forEach(function (f, i) { note(f, t, 0.02, { bus: B, type: 'sine', gain: [0.07, 0.04, 0.025, 0.015][i], r: 3.5, sus: 1, wet: 0.8 }); });
    }
    music.bar++;
    return bar;
  }
  function tick() {
    if (!ac || music.era == null || !prefs.music) return;
    while (music.next < now() + 1.2) {
      if (music.next < now()) music.next = now() + 0.1;
      music.next += scheduleBar(music.next);
    }
  }
  function startMusic() {
    if (!ac || music.timer) return;
    music.next = now() + 0.4; music.timer = setInterval(tick, 300);
  }
  /* hush the music for a few seconds under a big moment */
  function duck(sec) {
    if (!ac || !prefs.music) return;
    var v = prefs.mv * 0.9, n0 = now(); musBus.gain.cancelScheduledValues(n0); musBus.gain.setValueAtTime(musBus.gain.value, n0);
    musBus.gain.linearRampToValueAtTime(v * 0.15, n0 + 0.3); musBus.gain.setValueAtTime(v * 0.15, n0 + sec); musBus.gain.linearRampToValueAtTime(v, n0 + sec + 2);
  }
  function setCulture(style) { music.cult = style || null; }

  /* ---------- national anthems ----------
     Every nation has its own short anthem, made up from its name (so it never changes) in its culture's scale:
     a brass melody over chords and a bass line, opened by a timpani roll. A mournful version, slower and in a
     minor key, is played when a nation falls. */
  function nameHash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function anthemScore(name, style, mournful) {
    var h = nameHash(String(name || '')) || 1;
    function rnd() { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x6D2B79F5) >>> 0; return h / 4294967296; }
    var C = CULT[style], scale = mournful ? [0, 2, 3, 5, 7, 8, 10] : (C && C.scale) || [0, 2, 4, 5, 7, 9, 11];
    var five = scale.length === 5, root = 55 + Math.floor(rnd() * 6), bpm = (mournful ? 60 : 86) + Math.floor(rnd() * 16);
    var RH = [[1, 1, 1, 1], [1.5, 0.5, 1, 1], [2, 1, 1], [1, 1, 2], [0.5, 0.5, 1, 2], [1, 0.5, 0.5, 2], [1.5, 0.5, 2]];
    var prog = five ? [0, 2, 3, 0, 0, 3, 2, 0] : [0, 3, 4, 0, 0, 5, 3, 4];
    var steps = [-2, -1, -1, 0, 1, 1, 2, 3], bars = [], d = rnd() < 0.5 ? 0 : (five ? 2 : 4), motif = [];
    for (var b = 0; b < 8; b++) {
      var rh, notes = [];
      if (b >= 4 && b < 7 && rnd() < 0.7) { rh = motif[b - 4].rh; notes = motif[b - 4].notes.map(function (n) { return { d: n.d + (rnd() < 0.2 ? 1 : 0), dur: n.dur }; }); }
      else {
        rh = b === 3 || b === 7 ? (rnd() < 0.5 ? [2, 2] : [1, 1, 2]) : RH[Math.floor(rnd() * RH.length)];
        rh.forEach(function (dur, i) {
          d += steps[Math.floor(rnd() * steps.length)]; d = Math.max(-2, Math.min(scale.length + 3, d));
          if (i === rh.length - 1 && b === 3) d = five ? 3 : 4;              // a half cadence on the fifth
          if (i === rh.length - 1 && b === 7) d = scale.length;              // home, an octave up
          notes.push({ d: d, dur: dur });
        });
      }
      if (b < 4) motif.push({ rh: rh, notes: notes });
      bars.push({ chord: prog[b], notes: notes });
    }
    bars[7].notes[bars[7].notes.length - 1].d = scale.length;
    return { root: root, scale: scale, bpm: bpm, bars: bars };
  }
  function anthemPitch(sc, d) { var n = sc.scale.length, o = Math.floor(d / n); return sc.root + sc.scale[((d % n) + n) % n] + 12 * o; }
  function anthem(name, style, full, mournful) {
    if (!ac || !prefs.sfx || prefs.anthem === false) return 0;
    var sc = anthemScore(name, style, mournful), beat = 60 / sc.bpm, t = now() + 0.15;
    var bars = full ? sc.bars : sc.bars.slice(0, 3).concat([sc.bars[7]]);
    var total = bars.length * 4 * beat + 1.5;
    duck(total);
    for (var r = 0; r < 10; r++) noise(t + r * 0.045, 0.08, { f: 120, ftype: 'lowpass', gain: 0.12 + r * 0.02, wet: 0.3 });   // a timpani roll
    note(hz(sc.root - 24), t + 0.45, 0.4, { type: 'sine', gain: 0.4, r: 0.8, glide: hz(sc.root - 25) });
    t += 0.6;
    bars.forEach(function (bar, bi) {
      var tb = t + bi * 4 * beat;
      [0, 2, 4].forEach(function (k, i) { note(hz(anthemPitch(sc, bar.chord + k) - 12), tb, 4 * beat * 0.95, { type: 'triangle', lp: 1500, gain: 0.03, a: 0.08, sus: 0.8, r: 0.5, wet: 0.5, bus: musBus }); });
      note(hz(anthemPitch(sc, bar.chord) - 24), tb, 2 * beat * 0.9, { type: 'sawtooth', lp: 500, gain: 0.07, sus: 0.6, r: 0.2 });
      note(hz(anthemPitch(sc, bar.chord + 4) - 24), tb + 2 * beat, 2 * beat * 0.9, { type: 'sawtooth', lp: 500, gain: 0.06, sus: 0.6, r: 0.2 });
      var at = tb;
      bar.notes.forEach(function (n) {
        var f = hz(anthemPitch(sc, n.d) + (mournful ? 0 : 12)), last = bi === bars.length - 1 && n === bar.notes[bar.notes.length - 1];
        note(f, at, n.dur * beat * (last ? 1.6 : 0.9), { type: 'sawtooth', lp: mournful ? 1400 : 2300, q: 1.1, gain: 0.07, a: 0.03, sus: 0.7, r: last ? 1.2 : 0.18, wet: 0.45, vib: last ? 5 : 0 });
        note(f / 2, at, n.dur * beat * (last ? 1.6 : 0.9), { type: 'square', lp: 1200, gain: 0.025, a: 0.03, sus: 0.6, r: 0.2 });
        at += n.dur * beat;
      });
      if (!mournful && (bi === 0 || bi === bars.length - 1)) noise(tb, 0.5, { f: 4200, q: 0.6, gain: 0.05, wet: 0.5 });   // a cymbal
    });
    return total;
  }
  function setEra(n) {
    if (n === music.era) return;
    var first = music.era == null;
    music.era = n; music.bar = 0;
    if (!ac) return;
    if (first) startMusic();
    else { musBus.gain.cancelScheduledValues(now()); musBus.gain.setValueAtTime(musBus.gain.value, now()); musBus.gain.linearRampToValueAtTime(0.0001, now() + 1.5); musBus.gain.linearRampToValueAtTime(prefs.music ? prefs.mv * 0.9 : 0, now() + 4); }
  }
  function set(k, v) {
    prefs[k] = v; save();
    if (!ac) return;
    sfxBus.gain.setTargetAtTime(prefs.sfx ? prefs.sv : 0, now(), 0.05);
    musBus.gain.setTargetAtTime(prefs.music ? prefs.mv * 0.9 : 0, now(), 0.2);
    if (ambBus) ambBus.gain.setTargetAtTime(prefs.amb !== false ? (prefs.av == null ? 0.5 : prefs.av) : 0, now(), 0.3);
  }

  /* ---------- the sounds of the world ----------
     Beds of filtered noise for the sea (swelling with the surf), the wind, and the murmur of cities, faded to match
     what is on screen; birdsong over forests by day and crickets by night are short synthesized calls. */
  var amb = null;
  function ambBuild() {
    if (amb || !ac) return;
    var len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last * 1.6; }   // softened noise
    function bed(type, f, q, at) {
      var s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.94 + Math.random() * 0.12;
      var fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      var g = ac.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(ambBus); s.start(ac.currentTime, at || 0);
      return { f: fl, g: g };
    }
    amb = { sea: bed('lowpass', 520, 0.7, 0), wind: bed('bandpass', 380, 0.9, 1.3), city: bed('bandpass', 950, 0.5, 2.6), rain: bed('highpass', 2600, 0.5, 0.7), rainLo: bed('bandpass', 1100, 0.6, 3.1), lv: null, lastThunder: 0 };
    var sw = ac.createOscillator(), sg = ac.createGain(); sw.frequency.value = 0.11; sg.gain.value = 0; sw.connect(sg); sg.connect(amb.sea.g.gain); sw.start(); amb.surf = sg;
    var ww = ac.createOscillator(), wg = ac.createGain(); ww.frequency.value = 0.07; wg.gain.value = 170; ww.connect(wg); wg.connect(amb.wind.f.frequency); ww.start();
  }
  function chirp(t, f, k) {
    note(f, t, 0.05 + Math.random() * 0.05, { bus: ambBus, type: 'sine', gain: 0.012 + 0.02 * k, glide: f * (1.15 + Math.random() * 0.3), r: 0.04, sus: 0.4 });
  }
  /* lv: { sea, wind, forest, city, night } each 0-1 */
  function ambient(lv) {
    if (!ac || prefs.amb === false) return;
    ambBuild();
    var t = ac.currentTime;
    amb.sea.g.gain.setTargetAtTime(0.13 * lv.sea, t, 1.2); amb.surf.gain.setTargetAtTime(0.06 * lv.sea, t, 1.2);
    amb.wind.g.gain.setTargetAtTime(0.08 * lv.wind, t, 1.5);
    amb.city.g.gain.setTargetAtTime(0.05 * lv.city, t, 1.2);
    var rn = lv.rain || 0;
    amb.rain.g.gain.setTargetAtTime(0.09 * rn, t, 1.4); amb.rainLo.g.gain.setTargetAtTime(0.04 * rn, t, 1.4);
    // thunder under storm clouds: a crack, then a long low rumble
    if ((lv.storm || 0) > 0.05 && t - amb.lastThunder > 4 && Math.random() < 0.12 + lv.storm * 0.25) {
      amb.lastThunder = t; var d0 = t + Math.random() * 0.6, near = 0.4 + Math.random() * 0.6;
      noise(d0, 0.25, { bus: ambBus, f: 900 + Math.random() * 500, q: 0.7, gain: 0.08 * near * lv.storm, a: 0.004 });
      noise(d0 + 0.08, 2.6 + Math.random(), { bus: ambBus, f: 110 + Math.random() * 40, ftype: 'lowpass', q: 0.4, gain: 0.32 * near * Math.min(1, lv.storm * 1.5), a: 0.12, wet: 0.35 });
    }
    // calls for the next second or so
    if (!lv.night && lv.forest > 0.04 && (lv.rain || 0) < 0.4) {
      var n = Math.random() < lv.forest * 2 ? 1 + Math.floor(Math.random() * 3) : 0, f0 = 2400 + Math.random() * 1800;
      for (var i = 0; i < n; i++) chirp(t + Math.random() * 0.9 + i * 0.12, f0 * (0.9 + Math.random() * 0.25), lv.forest);
    }
    if (lv.night && lv.land > 0.2 && Math.random() < 0.8) {
      for (var j = 0; j < 3; j++) note(4300, t + 0.2 + j * 0.07, 0.03, { bus: ambBus, type: 'square', lp: 5200, gain: 0.006 + 0.008 * lv.land, r: 0.02, sus: 0.5 });
    }
    if (lv.city > 0.25 && Math.random() < lv.city * 0.5) note(1500 + Math.random() * 900, t + Math.random() * 0.8, 0.03, { bus: ambBus, type: 'triangle', gain: 0.012 * lv.city, r: 0.15, wet: 0.3 });
    amb.lv = lv;
  }
  function ambientLevels() { return amb && amb.lv; }
  /* the current output level (0-1), for testing */
  function level() { if (!meter) return 0; var d = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(d); var m = 0; for (var i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); return m; }
  return { anthem: anthem, anthemScore: anthemScore, duck: duck, ambient: ambient, ambientLevels: ambientLevels, init: init, play: play, setEra: setEra, setCulture: setCulture, set: set, prefs: prefs, level: level, ready: function () { return !!ac; } };
})();
if (typeof window !== 'undefined') window.Sound = Sound;

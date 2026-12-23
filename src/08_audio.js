/* =============================================================================
   08_audio.js : Web Audio synthesis. A lookahead step sequencer drives
   procedurally built breakbeat / jazz-fusion / DnB / boom-bap themes, plus a
   synthesized SFX kit (hits, parry chimes, whooshes) and a speech-synth
   announcer with a formant "vox" fallback. Nothing is sampled.
   ========================================================================== */

const midiHz = n => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = {
  m: [0, 3, 7], M: [0, 4, 7], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m9: [0, 3, 7, 10, 14], 9: [0, 4, 7, 10, 14],
  m11: [0, 3, 7, 10, 14, 17], '7s9': [0, 4, 7, 10, 15], dim: [0, 3, 6, 9], sus: [0, 5, 7, 10], mM7: [0, 3, 7, 11], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], b5: [0, 1, 6, 7],
};
const B36 = ch => parseInt(ch, 36);

const AudioSys = {
  ctx: null, ok: false, master: null, musicBus: null, sfxBus: null, voiceBus: null, noise: null, verb: null, verbSend: null,
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { return; }
      this.build();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.ok = true;
    if (Music.pending) { const p = Music.pending; Music.pending = null; Music.play(p); }
  },
  build() {
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.master.connect(comp); comp.connect(c.destination);
    this.musicBus = c.createGain(); this.sfxBus = c.createGain(); this.voiceBus = c.createGain();
    [this.musicBus, this.sfxBus, this.voiceBus].forEach(g => g.connect(this.master));
    // white noise buffer
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    // generated reverb impulse
    const il = Math.floor(c.sampleRate * 2.2), ib = c.createBuffer(2, il, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ib.getChannelData(ch); for (let i = 0; i < il; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / il, 3.2); }
    this.verb = c.createConvolver(); this.verb.buffer = ib;
    this.verbSend = c.createGain(); this.verbSend.gain.value = 0.32;
    this.verbSend.connect(this.verb); this.verb.connect(this.master);
    // tape-ish delay for stabs / leads
    this.delay = c.createDelay(1); this.delay.delayTime.value = 0.28;
    const fb = c.createGain(); fb.gain.value = 0.32; const dl = c.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2400;
    this.delay.connect(dl); dl.connect(fb); fb.connect(this.delay);
    this.delaySend = c.createGain(); this.delaySend.gain.value = 0.25; this.delaySend.connect(this.delay); dl.connect(this.musicBus);
    // distortion curve
    const n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i / n * 2 - 1; curve[i] = Math.tanh(x * 3.2); }
    this.curve = curve;
    this.setVolumes();
  },
  setVolumes() {
    if (!this.ctx) return;
    this.musicBus.gain.value = Options.musicVol * 0.55;
    this.sfxBus.gain.value = Options.sfxVol * 0.9;
    this.voiceBus.gain.value = Options.sfxVol;
  },
  now() { return this.ctx ? this.ctx.currentTime : 0; },
  /* ------------------------------------------------ low level node helpers */
  osc(type, f, t0, t1, dest) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0); o.connect(dest); o.start(t0); o.stop(t1 + 0.05); return o; },
  gain(v, dest) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(dest); return g; },
  filt(type, f, q, dest) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(dest); return b; },
  env(g, t, a, peak, d, sus = 0, rel = 0, hold = 0) {
    const p = g.gain; p.cancelScheduledValues(t); p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(peak, t + a);
    if (rel) { p.setTargetAtTime(Math.max(sus, 0.0001), t + a, Math.max(0.002, d / 3)); p.setValueAtTime(Math.max(sus, 0.0001), t + a + hold); p.exponentialRampToValueAtTime(0.0001, t + a + hold + rel); }
    else p.exponentialRampToValueAtTime(0.0001, t + a + d);
  },
  noiseSrc(t0, dur, dest, rate = 1) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = rate; s.connect(dest); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05); return s; },
  shaper(dest, amt = 1) { const w = this.ctx.createWaveShaper(); w.curve = this.curve; w.oversample = '2x'; w.connect(dest); return w; },
};

/* ============================================================ instruments */
const Inst = {
  kick(out, t, v = 1, tune = 1, long = 0.35) {
    const A = AudioSys, g = A.gain(0, out);
    const o = A.osc('sine', 160 * tune, t, t + long, g);
    o.frequency.exponentialRampToValueAtTime(42 * tune, t + 0.11);
    A.env(g, t, 0.002, v * 1.1, long);
    const cg = A.gain(0, out); A.env(cg, t, 0.001, v * 0.5, 0.015); A.noiseSrc(t, 0.02, A.filt('highpass', 2500, 0.7, cg));
  },
  snare(out, t, v = 1, tone = 1, verb = 0.3) {
    const A = AudioSys, g = A.gain(0, out);
    A.env(g, t, 0.001, v * 0.8, 0.17 * tone);
    A.noiseSrc(t, 0.25, A.filt('bandpass', 1900, 0.6, A.filt('highpass', 900, 0.7, g)));
    const bg = A.gain(0, out); A.env(bg, t, 0.001, v * 0.6, 0.08);
    const o = A.osc('triangle', 220, t, t + 0.1, bg); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
    if (verb) { const s = A.gain(verb * v, A.verbSend); g.connect(s); }
  },
  clap(out, t, v = 1) {
    const A = AudioSys, f = A.filt('bandpass', 1400, 1.2, out);
    for (let i = 0; i < 3; i++) { const g = A.gain(0, f); A.env(g, t + i * 0.011, 0.001, v * 0.9, i === 2 ? 0.16 : 0.02); A.noiseSrc(t + i * 0.011, 0.2, g); }
    const s = A.gain(0.25 * v, A.verbSend); f.connect(s);
  },
  hat(out, t, v = 1, open = false) {
    const A = AudioSys, g = A.gain(0, out);
    A.env(g, t, 0.001, v * 0.32, open ? 0.24 : 0.035);
    A.noiseSrc(t, open ? 0.3 : 0.06, A.filt('highpass', 7200, 0.7, A.filt('bandpass', 10000, 0.5, g)));
  },
  ride(out, t, v = 1) {
    const A = AudioSys, g = A.gain(0, out); A.env(g, t, 0.001, v * 0.12, 0.5);
    [1, 1.48, 2.13, 2.87].forEach(r => { const o = A.osc('square', 420 * r, t, t + 0.6, A.filt('highpass', 5000, 0.7, g)); });
    A.noiseSrc(t, 0.3, A.filt('highpass', 9000, 0.7, g));
  },
  perc(out, t, v = 1, f = 800) { // rim / woodblock / conga-ish
    const A = AudioSys, g = A.gain(0, out); A.env(g, t, 0.001, v * 0.5, 0.06);
    const o = A.osc('sine', f, t, t + 0.1, g); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.06);
  },
  bass(out, t, note, dur, v = 1, kind = 'funk') {
    const A = AudioSys, f = midiHz(note), g = A.gain(0, out);
    const lp = A.filt('lowpass', 400, kind === 'acid' ? 9 : 2, g);
    if (kind === 'reese') {
      A.osc('sawtooth', f * 0.995, t, t + dur, lp); A.osc('sawtooth', f * 1.007, t, t + dur, lp);
      lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(700, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(300, t + dur);
      A.env(g, t, 0.01, v * 0.5, 0, 0.42 * v, 0.06, dur);
    } else if (kind === 'dist') {
      const sh = A.shaper(lp); A.osc('sawtooth', f, t, t + dur, sh); A.osc('square', f * 0.5, t, t + dur, sh);
      lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(260, t + Math.min(dur, 0.25));
      A.env(g, t, 0.004, v * 0.42, 0, 0.3 * v, 0.05, dur);
    } else if (kind === 'upright') {
      A.osc('triangle', f, t, t + dur, lp); const o2 = A.osc('sine', f * 2, t, t + dur, A.gain(0.3, lp));
      lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(240, t + 0.2);
      A.env(g, t, 0.005, v * 0.9, Math.min(dur + 0.1, 0.6));
    } else {
      A.osc(kind === 'acid' ? 'sawtooth' : 'square', f, t, t + dur, lp);
      lp.frequency.setValueAtTime(kind === 'acid' ? 2200 : 1100, t); lp.frequency.exponentialRampToValueAtTime(220, t + 0.18);
      A.env(g, t, 0.004, v * 0.42, 0, 0.32 * v, 0.05, dur);
    }
    const sub = A.gain(0, out); A.osc('sine', f, t, t + dur, sub); A.env(sub, t, 0.005, v * 0.55, 0, 0.45 * v, 0.06, dur);
  },
  rhodes(out, t, notes, dur, v = 1) {
    const A = AudioSys;
    for (const n of notes) {
      const f = midiHz(n), g = A.gain(0, out);
      const car = A.osc('sine', f, t, t + dur + 0.6, g);
      const mg = A.ctx.createGain(); mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.5);
      const mod = A.ctx.createOscillator(); mod.frequency.value = f * 1.0; mod.connect(mg); mg.connect(car.frequency); mod.start(t); mod.stop(t + dur + 0.6);
      A.env(g, t, 0.004, v * 0.16, 0.6, 0.06 * v, 0.4, dur);
    }
  },
  stab(out, t, notes, dur, v = 1, bright = 1) { // brass section stab
    const A = AudioSys;
    const lp = A.filt('lowpass', 500, 1.5, out), g = A.gain(0, lp);
    lp.frequency.setValueAtTime(600 * bright, t); lp.frequency.linearRampToValueAtTime(3200 * bright, t + 0.03); lp.frequency.exponentialRampToValueAtTime(900, t + dur + 0.1);
    for (const n of notes) for (const d of [-7, 0, 8]) { const o = A.osc('sawtooth', midiHz(n), t, t + dur + 0.2, g); o.detune.value = d; }
    A.env(g, t, 0.012, v * 0.075, 0, 0.05 * v, 0.12, dur);
    const s = A.gain(0.3, A.delaySend); lp.connect(s);
    const r = A.gain(0.3, A.verbSend); lp.connect(r);
  },
  pad(out, t, notes, dur, v = 1, choir = false) {
    const A = AudioSys;
    const dest = choir ? A.filt('bandpass', 800, 1.4, out) : A.filt('lowpass', 1400, 0.8, out);
    if (choir) { const f2 = A.filt('bandpass', 1250, 2, out); dest.connect(f2); }
    const g = A.gain(0, dest);
    for (const n of notes) for (const d of [-10, 0, 11]) {
      const o = A.osc(choir ? 'sawtooth' : 'triangle', midiHz(n), t, t + dur + 0.8, g); o.detune.value = d;
      if (choir) { const l = A.ctx.createOscillator(), lg = A.ctx.createGain(); l.frequency.value = 5 + Math.random(); lg.gain.value = 9; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + dur + 0.8); }
    }
    A.env(g, t, Math.min(0.5, dur * 0.4), v * (choir ? 0.05 : 0.045), 0, v * 0.04, 0.6, dur * 0.6);
    const r = A.gain(0.6, A.verbSend); dest.connect(r);
  },
  lead(out, t, note, dur, v = 1, kind = 'square') {
    const A = AudioSys, f = midiHz(note);
    const lp = A.filt('lowpass', kind === 'sax' ? 1700 : kind === 'pluck' ? 3000 : 2400, kind === 'sax' ? 3 : 1, out), g = A.gain(0, lp);
    const o = A.osc(kind === 'sax' ? 'sawtooth' : kind === 'pluck' ? 'triangle' : kind === 'eerie' ? 'sine' : 'square', f, t, t + dur + 0.3, g);
    if (kind === 'sax' || kind === 'eerie') { o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.05); const l = A.ctx.createOscillator(), lg = A.ctx.createGain(); l.frequency.value = kind === 'eerie' ? 3 : 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(kind === 'eerie' ? 18 : 10, t + 0.25); l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + dur + 0.3); }
    if (kind === 'pluck') { lp.frequency.setValueAtTime(4000, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.25); A.env(g, t, 0.002, v * 0.22, 0.45); }
    else A.env(g, t, 0.015, v * (kind === 'eerie' ? 0.13 : 0.085), 0, v * 0.07, 0.09, dur);
    const s = A.gain(0.35, A.delaySend); lp.connect(s); const r = A.gain(0.25, A.verbSend); lp.connect(r);
  },
  scratch(out, t, dur = 0.25, v = 1) {
    const A = AudioSys, bp = A.filt('bandpass', 900, 4, out), g = A.gain(0, bp);
    const s = A.noiseSrc(t, dur, g, 0.5);
    bp.frequency.setValueAtTime(300, t); bp.frequency.linearRampToValueAtTime(2400, t + dur * 0.35); bp.frequency.linearRampToValueAtTime(500, t + dur * 0.6); bp.frequency.linearRampToValueAtTime(1800, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.6, t + 0.02); g.gain.setValueAtTime(v * 0.6, t + dur * 0.45); g.gain.linearRampToValueAtTime(0.0, t + dur * 0.5); g.gain.linearRampToValueAtTime(v * 0.5, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, t + dur);
  },
  crackle(out, t, dur) {
    const A = AudioSys, g = A.gain(0.05, A.filt('highpass', 3000, 0.7, out));
    for (let i = 0; i < 6; i++) { const tt = t + Math.random() * dur, gg = A.gain(0, g); A.env(gg, tt, 0.001, 0.5 + Math.random(), 0.004); A.noiseSrc(tt, 0.01, gg); }
  },
  riser(out, t, dur, v = 1) {
    const A = AudioSys, bp = A.filt('bandpass', 400, 2, out), g = A.gain(0, bp);
    A.noiseSrc(t, dur, g); bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(6000, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * 0.5, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
  },
  bell(out, t, note, v = 1) {
    const A = AudioSys;
    [1, 2.76, 5.4, 8.93].forEach((r, i) => { const g = A.gain(0, out); A.osc('sine', midiHz(note) * r, t, t + 1.6, g); A.env(g, t, 0.001, v * 0.18 / (i + 1), 1.4 / (i * 0.6 + 1)); const s = A.gain(0.4, A.verbSend); g.connect(s); });
  },
};

/* ============================================================ themes */
/* Each theme: bpm, swing, root (MIDI), progression of [chord-root-offset, type]
   (one chord per bar, phrase = prog length), drum strings (16 steps),
   bass string (base36 semitones from chord root, '.' rest, '-' tie),
   comp rhythm + instrument, optional lead phrases, arrangement of layers. */
const THEMES = {
  title: { bpm: 92, swing: 0.14, root: 45, prog: [[0, 'm9'], [5, 'm7'], [3, 'maj7'], [7, '7s9']],
    drums: { k: 'x.....x..x......|x.....x...x...x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '.......x.....x..' },
    bass: 'c..c..7.c...a.7.', bassKind: 'funk', comp: '..x...x...x..x..', compInst: 'stab', pad: true,
    lead: null, scratch: [14], arr: ['dbc', 'dbcp', 'dbcs', 'dbcps'] },
  select: { bpm: 104, swing: 0.16, root: 50, prog: [[0, 'm9'], [5, '9'], [0, 'm9'], [-2, 'maj7']],
    drums: { k: 'x......x.x......', s: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', gs: '..x.......x....x' },
    bass: 'c...7.a.c..c7...', bassKind: 'upright', comp: 'x..x...x..x.....', compInst: 'rhodes',
    lead: ['c..f.h..j.h.f...', 'h..f..c.....a.c.', 'c..f.h..j.m.j...', 'h.j.h.f.c.......'], leadKind: 'pluck', arr: ['dbc', 'dbcl'] },
  hayato: { bpm: 98, swing: 0.12, root: 50, prog: [[0, 'm9'], [5, '9'], [3, 'maj7'], [8, '7s9'], [0, 'm9'], [5, '9'], [10, '6'], [7, '7s9']],
    drums: { k: 'x.....x.x.....x.|x.x...x...x.....', s: '....x.......x...', h: 'x.x.x.xxx.x.x.xx', gs: '.x.....x.x....x.' },
    bass: 'c..c.7.ac..c..7a', bassKind: 'funk', comp: 'x..x..x...x..x..', compInst: 'rhodes', stab: '..............x.',
    lead: ['c...f.h.j...h.f.', 'h.....f.h.j.m...', 'o.m.j.h.j.......', 'h.f.c...a.c.....', 'c...f.h.j...h.f.', 'h.....f.h.j.m.o.', 'r.o.m.j.m.......', 'o...m...j...h...'], leadKind: 'sax',
    arr: ['dbc', 'dbcl', 'dbcsp', 'dbcls'] },
  volt: { bpm: 172, swing: 0, root: 45, prog: [[0, 'm7'], [0, 'm7'], [-4, 'maj7'], [-2, '7']],
    drums: { k: 'x.........x.....|x.........x..x..', s: '....x.......x...|....x..x....x.x.', h: 'x.xxx.xxx.xxx.xx', gs: '.......x.x......' },
    bass: 'c-------7---a---', bassKind: 'reese', comp: 'x-------x-------', compInst: 'pad', stab: 'x.....x.........',
    lead: ['c.....j...h.f...', 'h.....f...c.....', 'c.....j...m.o...', 'm.....j.........'], leadKind: 'square', arr: ['dbc', 'dbcs', 'dbcl', 'dbcls'] },
  grimm: { bpm: 86, swing: 0.1, root: 40, prog: [[0, '7s9'], [0, '7s9'], [5, '9'], [7, '7s9']],
    drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '..........x....x' },
    bass: 'c.cc..a.7.5.3...', bassKind: 'dist', comp: '', compInst: 'stab', stab: 'x..x......x..x..', pad: true,
    lead: null, arr: ['dbs', 'dbsp', 'dbsp', 'dbs'] },
  pim: { bpm: 126, swing: 0.06, root: 52, prog: [[0, 'm9'], [-2, 'maj7'], [-4, 'maj7'], [-5, '7s9']],
    drums: { k: 'x..x...x..x.....', s: '....x.......x..x', h: 'xxxxxxxxxxxxxxxx', gs: '..x.....x.x.....', p: '...x..x....x.x..' },
    bass: 'c..c.c7.a..c.7..', bassKind: 'funk', comp: 'x.x..x..x.x..x..', compInst: 'rhodes',
    lead: ['j.m.o.r.o.m.j...', 'm...j.h.j.......', 'h.j.m.o.m.j.h.f.', 'j.....h...f.....'], leadKind: 'square', arr: ['dbc', 'dbcl', 'dbclp', 'dbcl'] },
  shiki: { bpm: 82, swing: 0.18, root: 49, prog: [[0, 'm'], [1, 'M'], [0, 'm'], [-2, 'mM7']],
    drums: { k: 'x.......x..x....', s: '....x.......x...', h: '..x...x...x...x.', gs: '' },
    bass: 'c-------7-------', bassKind: 'upright', comp: 'x---------------', compInst: 'choir', lofi: true,
    lead: ['c..j..m...o.....', 'p..o..m.........', 'j..m..o...r.....', 'p..o..m..j......'], leadKind: 'pluck', eerie: 'c.......j.......', arr: ['bc', 'dbcl', 'dbclE', 'dbcl'] },
  deuce: { bpm: 93, swing: 0.16, root: 48, prog: [[0, 'm7'], [5, 'm7'], [-2, '7'], [3, 'maj7']],
    drums: { k: 'x.....x..x.x....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '..........x.....' },
    bass: 'c.....a.c..7.a..', bassKind: 'upright', comp: '..x.......x.....', compInst: 'rhodes', stab: 'x.......x.......', lofi: true, scratch: [6, 14],
    lead: ['c-..f-..h-..j---', 'h...f...c-------', 'c-..f-..h-..m---', 'j...h...f-------'], leadKind: 'sax', arr: ['dbc', 'dbcl', 'dbcs', 'dbcls'] },
  nova: { bpm: 106, swing: 0.12, root: 46, prog: [[0, 'm7'], [0, 'm7'], [3, 'maj7'], [5, '7s9']],
    drums: { k: 'x.x...x...x..x..|x.x...x.x....x..', s: '....x..x.x..x...|....x.......x.x.', h: 'x.xxx.xxx.xxx.xx', gs: '.x.....x.....x..' },
    bass: 'c.c...c.7..a.c..', bassKind: 'funk', comp: 'x...x.....x.x...', compInst: 'stab', stab: '..x.......x.....', scratch: [4, 12],
    lead: ['c...f.h...j.h...', 'm.j.h...f.......', 'c...f.h...m.o...', 'r.o.m.j.h.f.....'], leadKind: 'square', arr: ['dbc', 'dbcs', 'dbcl', 'dbcls'] },
  bao: { bpm: 96, swing: 0.08, root: 50, prog: [[0, 'maj7'], [-3, 'm7'], [5, '6'], [7, '9']],
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '..x.......x...x.', p: 'x..x..x...x..x..' },
    bass: 'c...7...a...7.c.', bassKind: 'upright', comp: 'x...x...x...x...', compInst: 'rhodes', lofi: true,
    lead: ['c.e.g...j.g.e...', 'l...j.g.e.......', 'o.l.j...g.j.l...', 'j.......g.e.c...'], leadKind: 'pluck', arr: ['dbc', 'dbcl', 'dbcl', 'dbcls'] },
  rook: { bpm: 134, swing: 0.04, root: 45, prog: [[0, 'M'], [5, 'M'], [7, '7'], [0, 'M'], [-3, 'm'], [5, 'M'], [7, '7'], [0, 'M']],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', gs: '..x...x...x...x.', p: 'x..x.x..x..x.x..' },
    bass: 'c...7...c...7...', bassKind: 'funk', comp: '..x...x...x...x.', compInst: 'stab', stab: 'x.......x.......',
    lead: ['c.e.g.l.j...g...', 'h.j.l.o.l...j...', 'g.j.l.o.q...o.l.', 'j...g...e...c...', 'c.c.e.g.j...g...', 'h.h.j.l.o...l...', 'q.o.l.j.l...j.g.', 'e...c...........'], leadKind: 'sax', arr: ['dbc', 'dbcl', 'dbcls', 'dbcl'] },
  intro: { bpm: 120, swing: 0.1, root: 45, prog: [[0, 'm9'], [-4, 'maj7']],
    drums: { k: 'x.....x.x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx', gs: '.......x.x......' },
    bass: 'c.....c.7...a.c.', bassKind: 'funk', comp: 'x.......x.......', compInst: 'rhodes', stab: 'x.....x.........', scratch: [3, 11],
    lead: ['o...m...j...h...', 'j.......f.h.....', 'o...q...r...o...', 'm...j...h.......'], leadKind: 'sax', arr: ['dc', 'dbc', 'dbcs', 'dbcls'] },
  tora: { bpm: 142, swing: 0, root: 43, prog: [[0, 'm'], [0, 'm'], [-2, 'M'], [-4, 'M'], [0, 'm'], [0, 'm'], [3, 'M'], [5, '7']],
    drums: { k: 'x...x..x..x.x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '..x.....x.....x.' },
    bass: 'c.c.c.cc.c.c.7.a', bassKind: 'dist', comp: 'x.......x.......', compInst: 'stab', stab: '..x...x...x...x.', stabLow: true,
    lead: ['c.f.h.j...h.f...', 'm...j.h.f.h.....', 'c.f.h.j.m.o.m.j.', 'h...f...c.......'], leadKind: 'square', arr: ['dbc', 'dbcl', 'dbcls', 'dbcl'] },
  iara: { bpm: 118, swing: 0.1, root: 45, prog: [[0, 'maj7'], [2, 'm7'], [0, 'maj7'], [-5, '7'], [5, 'maj7'], [4, 'm7'], [2, 'm7'], [-5, '9']],
    drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'x.xx.xx.x.xx.xx.', gs: '..x.....x.x.....', p: 'x.xx.x.xx.x.x.xx' },
    bass: 'c..7..c.c..7..a.', bassKind: 'upright', comp: 'x..x..x...x..x..', compInst: 'rhodes',
    lead: ['j.j.l.j.g...e...', 'g.g.j.g.e...c...', 'l.l.o.l.j.g.e...', 'c.......e.g.j...'], leadKind: 'pluck', arr: ['dbc', 'dbcl', 'dbcl', 'dbcl'] },
  moth: { bpm: 170, swing: 0, root: 41, prog: [[0, 'm7'], [0, 'm7'], [-4, 'maj7'], [-2, '7s9']],
    drums: { k: 'x.........x.....|x.....x...x.....', s: '....x.......x...|....x.......x..x', h: 'x.x.x.x.x.x.x.x.', gs: '.x..x.x.....x.x.' },
    bass: 'c-------c.7.c---', bassKind: 'reese', comp: 'x---------------', compInst: 'pad', scratch: [6, 14],
    lead: ['o...m...j.......', 'm...j...f.......', 'o...r...q...o...', 'm.......j.......'], leadKind: 'square', eerie: 'c-------f-------', arr: ['dbc', 'dbcE', 'dbclE', 'dbcl'] },
  matsuri: { bpm: 108, swing: 0.14, root: 50, prog: [[0, 'm7'], [-2, 'M'], [-4, 'maj7'], [-2, 'sus'], [0, 'm7'], [3, 'M'], [5, 'm7'], [-2, 'sus']],   // shrine festival: koto plucks over taiko
    drums: { k: 'x..x..x.x.....x.', s: '....x.......x...', h: 'x...x...x...x.x.', gs: '..........x.....', p: 'x.x...x.x.x...x.' },
    bass: 'c...c.7...a.c...', bassKind: 'upright', comp: 'x.......x.......', compInst: 'pad', lofi: true,
    lead: ['c.d.h...j.k.j.h.', 'k.....j.h.d.c...', 'o.p.o.k.j...h.j.', 'k.j.h.d.c.......', 'c.d.h...j.k.o...', 'p.o.k.j.k.......', 'o.p.r.p.o.k.j.h.', 'j...h...d...c...'], leadKind: 'pluck',
    arr: ['dbc', 'dbcl', 'dbcl', 'dbcls'], stab: '..x...........x.' },
  b3: { bpm: 134, swing: 0.2, root: 44, prog: [[0, 'm9'], [-4, 'maj7'], [-2, '9'], [-7, 'm7']],   // underground car meet: two-step and sub bass
    drums: { k: 'x.......x.x.....|x......x..x.....', s: '....x.......x...', h: '..x...x...x...xx', gs: '.x..x....x...x..' },
    bass: 'c---..c-7...a-c.', bassKind: 'reese', comp: '.x..x...x..x....', compInst: 'rhodes', stab: 'x.........x.....',
    lead: ['o...m.j...m.....', 'j...h...f.h.....', 'o...q.r...q.o...', 'm...j...h.......'], leadKind: 'square', scratch: [7, 15], arr: ['dbc', 'dbcs', 'dbcls', 'dbcl'] },
  scrap: { bpm: 84, swing: 0.12, root: 38, prog: [[0, '7s9'], [0, '7s9'], [3, 'M'], [5, '7']],   // junkyard boom bap: dirty bass and horn stabs
    drums: { k: 'x..x...x.xx.....', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.', gs: '.......x......x.' },
    bass: 'c.c..a.c..7.5.3.', bassKind: 'dist', comp: '', compInst: 'stab', stab: 'x.....x...x.....', stabLow: true, scratch: [4, 12], lofi: true,
    lead: ['c-..f-..h-......', 'j...h...f-......', 'c-..f-..j-..m---', 'j...h...c-------'], leadKind: 'sax', arr: ['dbs', 'dbsl', 'dbsl', 'dbs'] },
  sora: { bpm: 128, swing: 0, root: 47, prog: [[0, 'maj7'], [7, 'M'], [9, 'm7'], [5, 'maj7'], [2, 'm7'], [4, 'm7'], [5, 'maj7'], [7, 'sus']],   // dance-pop: four on the floor, offbeat hats, bright plucks
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', gs: '.......x......x.' },
    bass: 'c.o.c.o.c.o.c.oj', bassKind: 'funk', comp: '..x...x...x...x.', compInst: 'stab', stab: 'x.......x.......',
    lead: ['o.o.n.l.j...l.n.', 'o...q...s.q.o...', 'l.l.j.h.g...h.j.', 'h...g...e...c...', 'o.o.n.l.j...l.n.', 'q.o.q.s.v.s.q.o.', 'l.n.o.l.j.h.g.e.', 'g...e...c-------'], leadKind: 'pluck',
    arr: ['dbc', 'dbcl', 'dbcls', 'dbcl'] },
  dozer: { bpm: 88, swing: 0.08, root: 40, prog: [[0, 'm'], [0, 'm'], [1, 'M'], [0, 'm'], [5, 'm'], [3, 'M'], [1, 'M'], [0, 'sus']],   // taiko boom bap: heavy drums, koto plucks, distorted bass
    drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '..x.......x.....', p: 'x..x..x.x.x..x..' },
    bass: 'c..c..c.c.7..c..', bassKind: 'dist', comp: 'x.......x.......', compInst: 'stab', stab: 'x.....x.........', stabLow: true, scratch: [6, 14],
    lead: ['c.d.h...j.k.j.h.', 'o...k.j.h...d.c.', 'j.k.o...p.o.k.j.', 'h.....d.c.......'], leadKind: 'pluck', arr: ['dbs', 'dbcs', 'dbcls', 'dbcl'] },
  echo: { bpm: 104, swing: 0.1, root: 45, prog: [[0, 'm9'], [-4, 'maj7'], [-2, '9'], [5, 'm7']],   // afrobeats block party: shakers, log-drum bass, keys and a sax hook
    drums: { k: 'x.....x.x.....x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', gs: '..........x.....', p: 'x..x..x...x..x..' },
    bass: 'c..c..7.c...a.c.', bassKind: 'funk', comp: '..x..x....x..x..', compInst: 'rhodes', stab: 'x.........x.....', scratch: [7, 15],
    lead: ['j.m.o...m.j.h...', 'f...h.f.c.......', 'o.r.o.m.j...m.o.', 'm...j...h.f.c...'], leadKind: 'sax', arr: ['dbc', 'dbcl', 'dbcls', 'dbcl'] },
  braxton: { bpm: 140, swing: 0.04, root: 40, prog: [[0, 'm'], [0, 'm'], [3, 'M'], [-2, 'M'], [0, 'm'], [0, 'm'], [5, 'm'], [-2, '7']],   // fight-night walkout: heavy 808s, distorted bass, war-drum stabs
    drums: { k: 'x.....x...x.....|x.....x.x.x...x.', s: '....x.......x...|....x.......x.xx', h: 'x.x.x.x.x.x.xxx.', gs: '..x.......x.....' },
    bass: 'c...c.7.c...c.a.', bassKind: 'dist', comp: 'x.......x.......', compInst: 'stab', stab: 'x.....x.....x...', stabLow: true,
    lead: ['j...j.h.j...m...', 'o...m...j.......', 'j...j.h.j...m.o.', 'r...o...m...j...'], leadKind: 'square', arr: ['dbc', 'dbcl', 'dbcls', 'dbcl'] },
  lin: { bpm: 94, swing: 0.13, root: 49, prog: [[0, 'm9'], [5, 'm7'], [3, 'maj7'], [-2, '9'], [0, 'm9'], [5, 'm7'], [8, 'maj7'], [7, '7s9']],   // Chinatown boom-bap: dusty drums, upright bass, a plucked pentatonic hook like a guzheng
    drums: { k: 'x......x.x......|x......x..x..x..', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '.......x.....x..', p: '..............x.' },
    bass: 'c...7..ac...a.7.', bassKind: 'upright', comp: 'x...x.....x.....', compInst: 'rhodes', scratch: [14],
    lead: ['c.f.h...j.h.f.c.', 'm...j.h.f...h...', 'o.m.j...m.o.r...', 'o...m.j.h.f.c...', 'c.f.h...j.h.f.c.', 'm...j.h.f...h.j.', 'r.o.m.j.m.o.....', 'o.......m...j...'], leadKind: 'pluck',
    arr: ['dbc', 'dbcl', 'dbcls', 'dbcl'] },
  remy: { bpm: 88, swing: 0.2, root: 50, prog: [[0, 'm9'], [5, '7s9'], [-2, 'maj7'], [7, '7s9'], [0, 'm9'], [3, 'maj7'], [8, '9'], [7, '7s9']],   // Pigalle jazz-hop: brushed swing, walking bass, a squeezebox-ish lead
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.xx.xx.x.xx.xx.', gs: '..x.....x....x..' },
    bass: 'c.7.a.c.h.7.a.f.', bassKind: 'upright', comp: '..x...x...x...x.', compInst: 'rhodes', stab: '..............x.',
    lead: ['j.h.f.h.j...o...', 'm.j.h.j.m.......', 'o.m.j.m.o.r.o...', 'm...j...h...f...', 'j.h.f.h.j...o.r.', 't.r.o.m.o.......', 'r.o.m.j.m.o.m.j.', 'h.......f.......'], leadKind: 'square',
    arr: ['dbc', 'dbcl', 'dbcls', 'dbcl'] },
  tala: { bpm: 108, swing: 0.06, root: 45, prog: [[0, 'm'], [-4, 'M'], [-2, 'M'], [0, 'm'], [0, 'm'], [5, 'm'], [-4, 'M'], [-2, '7']],   // Manila street banger: kulintang-style gong hook, hard claps, rolling bass
    drums: { k: 'x.....x.x.....x.|x.....x...x.x...', s: '....x.......x...|....x.......x..x', h: 'x.x.xxx.x.x.xxx.', gs: '.x.....x.x.....x', p: 'x..x..x.x..x..x.' },
    bass: 'c..c..c.a..a..7.', bassKind: 'funk', comp: 'x.....x.....x...', compInst: 'stab', stab: '......x.......x.',
    lead: ['c.c.f.c.h.f.j...', 'm.j.h.f.h.j.....', 'o.o.m.j.m.o.r...', 'o.m.j.h.f.h.c...', 'c.c.f.c.h.f.j.m.', 'o.m.j.m.o.r.t...', 'r.o.m.j.h.j.m.o.', 'm...j...h...c...'], leadKind: 'pluck',
    arr: ['dbc', 'dbcls', 'dbcls', 'dbcl'] },
  custom: { bpm: 112, swing: 0.1, root: 47, prog: [[0, 'm7'], [3, 'maj7'], [5, 'm7'], [7, '7s9']],
    drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.xxx.x.x.', gs: '.......x........' },
    bass: 'c..c..7.a.c...7.', bassKind: 'funk', comp: 'x..x....x..x....', compInst: 'stab', lead: ['c...f...h...j...', 'm...j...h.......', 'c...f...h...m...', 'j.......h.......'], leadKind: 'square', arr: ['dbc', 'dbcl'] },
  boss: { bpm: 152, swing: 0, root: 38, prog: [[0, 'm'], [1, 'M'], [0, 'm'], [6, 'b5'], [0, 'm'], [1, 'M'], [-2, 'm'], [-1, 'dim']],
    drums: { k: 'x..x..x...x.x...|x.x...x..xx...x.', s: '....x.......x...|....x..x.x..x.xx', h: 'xxxxxxxxxxxxxxxx', gs: '.x.....x.x....x.' },
    bass: 'cccc.cc.cc.c.c1c', bassKind: 'dist', comp: 'x---------------', compInst: 'choir', stab: 'x.....x.....x...', stabLow: true,
    lead: null, eerie: 'c-------1-------', arr: ['dbcsE', 'dbcsE', 'dbcspE', 'dbcsE'] },
  magna: { bpm: 144, swing: 0, root: 41, prog: [[0, 'm'], [-4, 'M'], [1, 'M'], [-1, 'dim'], [0, 'm'], [-4, 'M'], [-2, 'M'], [-1, '7']],   // the true boss: industrial four-on-the-floor, a harmonic-minor brass line and a tower bell on the one
    drums: { k: 'x...x...x...x.x.|x...x...x..xx...', s: '....x.......x...|....x.......x.xx', h: '..x...x...x...x.', gs: '.......x......x.', p: 'x..x..x...x..x..' },
    bass: 'c.c.cc.cc.c.cc7c', bassKind: 'dist', comp: 'x-------x-------', compInst: 'choir', stab: 'x.....x...x.....', stabLow: true, pad: true,
    lead: ['o...n.o.r...o...', 'k...j...h...f...', 'e.f.h.j.k...j.h.', 'n.......o.......', 'o...n.o.r.t.r...', 'o...m.k.j...h...', 'f.h.j.k.n.k.j.h.', 'n...k...n...o...'], leadKind: 'square',
    bells: 'x.......x.......', arr: ['dbcsB', 'dbclsB', 'dbclspB', 'dbclB'] },
  zoraku: { bpm: 150, swing: 0, root: 37, prog: [[0, 'm'], [1, 'M'], [0, 'm'], [-2, 'm'], [0, 'm'], [1, 'M'], [3, 'dim'], [1, 'M']],   // the hidden boss: taiko-heavy kicks on a phrygian half-step, a drowned choir, a reese growling underneath and a cold sine floating over it
    drums: { k: 'x..x..x.x...x...|x..x..x.x..x.xx.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '..........x.....', p: 'x..x..x...x.x...' },
    bass: 'c..c..c.c...7.c.', bassKind: 'reese', comp: 'x-------x-------', compInst: 'choir', stab: 'x.....x.........', stabLow: true, pad: true,
    eerie: 'c-------k-------',
    lead: ['o...m...k...j...', 'k...j...h...f...', 'o.p.o.k.j...h...', 'f.h.f.d.c-------'], leadKind: 'square',
    arr: ['dbcpE', 'dbclsE', 'dbclsp', 'dbclspE'] },
  kirana: { bpm: 136, swing: 0.06, root: 44, prog: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M'], [0, 'm'], [1, 'M'], [-4, 'M'], [-5, 'sus']],   // night market: a gamelan figure in pelog over a broken breakbeat, a pluck lead, and a gong every four bars
    drums: { k: 'x.....x...x.....|x.....x.x.x....x', s: '....x..x.x..x...|....x.......x.x.', h: 'x.xxx.x.x.xxx.x.', gs: '.......x......x.', p: '..x..x....x..x..' },
    bass: 'c.....c...a.c.f.', bassKind: 'funk', comp: '', stab: 'x.........x.....',
    gamelan: ['c.f.j.k.o.k.j.f.', 'd.f.j.f.d.c.f.j.', 'k.j.f.d.c.d.f.j.', 'o.r.p.o.k.j.k.o.'], gong: 4,
    lead: ['o...p.o.k...j...', 'k.j.f.d.c.......', 'f.j.k.o.p.o.k.j.', 'o.......r...p...'], leadKind: 'pluck',
    arr: ['dbGO', 'dbGlO', 'dbGlsO', 'dbGlsO'] },
  tejas: { bpm: 126, swing: 0.04, root: 43, prog: [[0, 'M'], [1, 'M'], [0, 'M'], [-4, 'M'], [0, 'M'], [1, 'M'], [5, 'm'], [0, 'sus']],   // sunset at the nets: rolling chenda-style hand drums, a drone, and a pluck melody in a double-harmonic scale
    drums: { k: 'x.......x..x....', s: '....x.......x...', h: '..x...x...x...x.', gs: '.x.x...x.x.x....', p: 'x.xxx.xxx.xxx.xx' },
    bass: 'c.......c..c....', bassKind: 'upright', comp: 'x---------------', compInst: 'pad', pad: true,
    lead: ['o.n.o.p.s.p.o...', 'n.k.j.h.g.d.c...', 'c.d.g.h.j.k.n.o.', 'p.o.n.k.j.h.g.d.'], leadKind: 'pluck',
    arr: ['dpl', 'dbpl', 'dbcpl', 'dbcl'] },
  opening: { bpm: 96, swing: 0.12, root: 45, prog: [[0, 'm9'], [-2, '9']],   // the intro: a dusty boom-bap break with a sax hook and a scratch on every other bar; the bosses drop the drums, the abyss brings them back heavy
    drums: { k: 'x.....x...x.....|x.x...x...x..x..', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', gs: '.......x......x.' },
    bass: 'c..c..c.7.a.c...', bassKind: 'funk', comp: '..x.......x.....', compInst: 'rhodes', stab: 'x.........x.....', stabLow: true, pad: true, bells: 'x...............', lofi: true, scratch: [14],
    eerie: 'c-------a-------',
    lead: ['o.....m.o.r.o...', 'm...j.....h.j...', 'o.....m.o.r.t.r.', 'o-..m...j.......'], leadKind: 'sax',
    arr: ['dbp', 'dbcs', 'dbcls', 'dbclsB', 'bpEB', 'dbsE', 'dbclsB', 'dbcls'] },
  vs: { bpm: 120, swing: 0, root: 45, prog: [[0, 'm'], [1, 'M']],
    drums: { k: 'x...x...x...x...', s: '', h: '..x...x...x...x.', gs: '' }, bass: 'c...c...c...c...', bassKind: 'dist', comp: '', stab: 'x...............', arr: ['dbs'] },
};

const Music = {
  cur: null, id: null, timer: null, intensity: 0,
  play(id, o = {}) {
    const A = AudioSys;
    if (!A.ctx) { this.pending = id; return; }
    if (this.id === id && this.cur) return;
    this.stop(o.fade != null ? o.fade : 0.6);
    const def = THEMES[id] || THEMES.custom;
    const out = A.ctx.createGain(); out.connect(A.musicBus);
    out.gain.setValueAtTime(0.0001, A.now()); out.gain.exponentialRampToValueAtTime(1, A.now() + 0.4);
    this.cur = { def, out, step: 0, next: A.now() + 0.08, phrase: 0 };
    this.id = id;
    if (!this.timer) this.timer = setInterval(() => this.tick(), 25);
  },
  stop(fade = 0.5) {
    const A = AudioSys;
    if (this.cur && A.ctx) { const g = this.cur.out.gain; g.cancelScheduledValues(A.now()); g.setValueAtTime(g.value, A.now()); g.linearRampToValueAtTime(0, A.now() + fade); const o = this.cur.out; setTimeout(() => o.disconnect(), fade * 1000 + 300); }
    this.cur = null; this.id = null;
  },
  tick() {
    const A = AudioSys;
    if (!A.ctx) return;
    if (this.pending) { const p = this.pending; this.pending = null; this.play(p); }
    const C = this.cur; if (!C) return;
    if (C.next < A.now() - 0.5) C.next = A.now() + 0.05; // tab was hidden: resync
    while (C.next < A.now() + 0.14) {
      const sd = 60 / C.def.bpm / 4;
      const swing = (C.step % 2) ? C.def.swing * sd : 0;
      this.schedule(C, C.step, C.next + swing, sd);
      C.next += sd; C.step++;
    }
  },
  pat(str, bar) { if (!str) return ''; const parts = str.split('|'); return parts[bar % parts.length]; },
  schedule(C, step, t, sd) {
    const d = C.def, s = step % 16, bar = Math.floor(step / 16), pl = d.prog.length;
    const phraseIdx = Math.floor(bar / pl), layers = d.arr[phraseIdx % d.arr.length];
    const chord = d.prog[bar % pl], cRoot = d.root + chord[0], cTones = CHORDS[chord[1]];
    const out = C.out, lastBar = (bar % pl) === pl - 1, I = this.intensity;
    const has = ch => layers.indexOf(ch) >= 0;
    // drums
    if (has('d')) {
      const k = this.pat(d.drums.k, bar), sn = this.pat(d.drums.s, bar), h = this.pat(d.drums.h, bar), gs = this.pat(d.drums.gs, bar), p = this.pat(d.drums.p, bar);
      if (k[s] === 'x') Inst.kick(out, t, d.id === 'boss' || d.id === 'magna' || d.id === 'zoraku' ? 1.15 : 1);
      const fill = lastBar && s >= 12 && (phraseIdx % 2 === 1);
      if (sn[s] === 'x' || (fill && (s % 1 === 0) && (s % 2 === 0 || d.bpm > 120))) Inst.snare(out, t, fill ? 0.6 + (s - 12) * 0.1 : 0.9);
      else if (gs[s] === 'x') Inst.snare(out, t, 0.25, 0.6, 0);
      if (d.drums.s && !d.drums.s.includes('|') && sn[s] === 'x' && d.bpm < 110 && Math.random() < 0.3) Inst.clap(out, t, 0.5);
      if (h[s] === 'x') Inst.hat(out, t, (s % 4 === 2 ? 0.9 : 0.55) * (0.8 + Math.random() * 0.3), s === 14 && bar % 2 === 1);
      if (I > 0.5 && s % 2 === 1) Inst.hat(out, t, 0.35);
      if (I > 0.75 && s % 4 === 3) Inst.perc(out, t, 0.4, 620);
      if (p && p[s] === 'x') Inst.perc(out, t, 0.7, 340 + (s % 3) * 120);
      if (s === 0 && bar % 4 === 0 && d.bpm < 130) Inst.ride(out, t, 0.6);
      if (d.scratch && d.scratch.includes(s) && bar % 2 === 1) Inst.scratch(out, t, sd * 2, 0.6);
    }
    if (d.lofi && s === 0) Inst.crackle(out, t, sd * 16);
    // bass
    if (has('b') && d.bass) {
      const ch = d.bass[s];
      if (ch && ch !== '.' && ch !== '-') {
        let len = 1; while (d.bass[s + len] === '-') len++;
        Inst.bass(out, t, cRoot - 12 + B36(ch) - 12 + (d.bassKind === 'upright' ? 12 : 0) + (d.bassKind === 'reese' ? 0 : 0), sd * len * 0.92, 0.9, d.bassKind);
      }
    }
    // comp chords
    const voicing = cTones.map(x => cRoot + 12 + x + (x > 9 ? -12 : 0));
    if (has('c') && d.comp) {
      const ch = d.comp[s];
      if (ch === 'x') {
        let len = 1; while (d.comp[s + len] === '-') len++;
        if (d.compInst === 'rhodes') Inst.rhodes(out, t, voicing, sd * len, 0.9);
        else if (d.compInst === 'stab') Inst.stab(out, t, voicing, sd * 1.2, 0.9);
        else if (d.compInst === 'pad') Inst.pad(out, t, voicing, sd * len, 0.9, false);
        else if (d.compInst === 'choir') Inst.pad(out, t, voicing.map(n => n + 12), sd * len, 1, true);
      }
    }
    if (has('s') && d.stab && d.stab[s] === 'x') Inst.stab(out, t, d.stabLow ? voicing.map(n => n - 12) : voicing.map(n => n + 12), sd * 1.3, d.stabLow ? 1.2 : 0.8, d.stabLow ? 0.7 : 1);
    if (has('p') && d.pad && s === 0) Inst.pad(out, t, voicing, sd * 16, 0.7, d.id === 'boss');
    if (has('B') && d.bells && d.bells[s] === 'x' && bar % 2 === 0) Inst.bell(out, t, cRoot + 24, 0.55);   // a tower bell on the downbeat
    if (has('G') && d.gamelan) { const line = d.gamelan[bar % d.gamelan.length], ch = line[s]; if (ch && ch !== '.' && ch !== '-') Inst.bell(out, t, d.root + 12 + B36(ch), s % 4 === 0 ? 0.5 : 0.36); }   // metallophone figure
    if (has('O') && d.gong && s === 0 && bar % d.gong === 0) { Inst.bell(out, t, d.root - 12, 1.1); Inst.bell(out, t, d.root, 0.5); }   // the big gong closing each cycle
    if (has('E') && d.eerie) { const ch = d.eerie[s]; if (ch && ch !== '.' && ch !== '-') { let len = 1; while (d.eerie[s + len] === '-') len++; Inst.lead(out, t, d.root + 24 + B36(ch) - 12, sd * len, 0.9, 'eerie'); } }
    // lead melody (relative to key root)
    if (has('l') && d.lead) {
      const line = d.lead[bar % d.lead.length], ch = line[s];
      if (ch && ch !== '.' && ch !== '-') {
        let len = 1; while (line[s + len] === '-') len++;
        Inst.lead(out, t, d.root + 12 + B36(ch) - 12, sd * Math.max(len, 1.6), 0.9, d.leadKind || 'square');
      }
    }
    if (lastBar && s === 8 && phraseIdx % 2 === 1 && d.bpm > 100) Inst.riser(out, t, sd * 8, 0.35);
  },
};
THEMES.boss.id = 'boss'; THEMES.magna.id = 'magna'; THEMES.zoraku.id = 'zoraku';

/* ============================================================ SFX */
const SFX = {
  _last: {},
  play(name, o = {}) {
    const A = AudioSys; if (!A.ctx || !A.ok) return;
    const now = A.now();
    if (this._last[name] && now - this._last[name] < 0.025) return; // anti-stack
    this._last[name] = now;
    const f = this[name]; if (f && typeof f === 'function' && name !== 'play') f.call(this, A, now, o);
  },
  hit(A, t, o) {
    const lvl = o.lvl || 0, out = A.sfxBus;
    // body thump
    const g = A.gain(0, out); const ob = A.osc('sine', 180 - lvl * 30, t, t + 0.3, g); ob.frequency.exponentialRampToValueAtTime(45, t + 0.15 + lvl * 0.05);
    A.env(g, t, 0.002, 0.9 + lvl * 0.2, 0.18 + lvl * 0.08);
    // slap/crack
    const g2 = A.gain(0, out); A.env(g2, t, 0.001, 0.7 + lvl * 0.25, 0.06 + lvl * 0.05);
    A.noiseSrc(t, 0.2, A.filt('bandpass', 1800 - lvl * 400, 0.8, A.shaper(g2)));
    if (lvl >= 2) { const g3 = A.gain(0, out); A.env(g3, t, 0.002, 0.5, 0.35); A.noiseSrc(t, 0.4, A.filt('lowpass', 500, 1, g3)); const r = A.gain(0.35, A.verbSend); g3.connect(r); }
    if (o.counter) Inst.bell(out, t, 84, 0.6);
  },
  block(A, t, o) {
    const out = A.sfxBus, g = A.gain(0, out); A.env(g, t, 0.001, 0.5, 0.08);
    A.noiseSrc(t, 0.1, A.filt('bandpass', 3000, 2, g));
    const g2 = A.gain(0, out); A.env(g2, t, 0.001, 0.3, 0.12); const o2 = A.osc('square', 520, t, t + 0.15, A.filt('lowpass', 1800, 1, g2)); o2.frequency.exponentialRampToValueAtTime(300, t + 0.1);
  },
  parry(A, t, o) { // the iconic bright metallic chime + shimmer
    const out = A.sfxBus;
    [[88, 0.5], [95, 0.35], [100, 0.2]].forEach(([n, v], i) => { const g = A.gain(0, out); A.osc('sine', midiHz(n), t, t + 1.2, g); A.osc('triangle', midiHz(n) * 2.01, t, t + 0.6, A.gain(0.25, g)); A.env(g, t + i * 0.012, 0.001, v * (o.red ? 1.2 : 1), 0.9); const r = A.gain(0.5, A.verbSend); g.connect(r); });
    const ng = A.gain(0, out); A.env(ng, t, 0.001, 0.4, 0.15); A.noiseSrc(t, 0.2, A.filt('highpass', 6000, 0.7, ng));
    if (o.red) Inst.bell(out, t + 0.04, 79, 0.8);
  },
  whoosh(A, t, o) {
    const out = A.sfxBus, lvl = o.lvl || 0, d = 0.12 + lvl * 0.06;
    const bp = A.filt('bandpass', 600, 1.2, out), g = A.gain(0, bp);
    bp.frequency.setValueAtTime(400 + lvl * 100, t); bp.frequency.exponentialRampToValueAtTime(2200 - lvl * 400, t + d * 0.5); bp.frequency.exponentialRampToValueAtTime(500, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 + lvl * 0.1, t + d * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    A.noiseSrc(t, d + 0.05, g);
  },
  jump(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.002, 0.18, 0.1); A.noiseSrc(t, 0.12, A.filt('bandpass', 900, 1, g)); },
  land(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.4, 0.08); A.noiseSrc(t, 0.1, A.filt('lowpass', 700, 1, g)); },
  step(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.08, 0.04); A.noiseSrc(t, 0.05, A.filt('bandpass', 500, 1, g)); },
  dash(A, t) { this.whoosh(A, t, { lvl: 1 }); const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.3, 0.12); A.noiseSrc(t, 0.15, A.filt('lowpass', 1200, 1, g)); },
  fall(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.002, 1, 0.3); const o = A.osc('sine', 90, t, t + 0.4, g); o.frequency.exponentialRampToValueAtTime(35, t + 0.3); const g2 = A.gain(0, A.sfxBus); A.env(g2, t, 0.002, 0.6, 0.25); A.noiseSrc(t, 0.3, A.filt('lowpass', 900, 1, g2)); },
  throw(A, t) { this.whoosh(A, t, { lvl: 2 }); const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.4, 0.1); A.noiseSrc(t, 0.12, A.filt('bandpass', 400, 2, g)); },
  tech(A, t) { this.block(A, t, {}); this.block(A, t + 0.05, {}); },
  fireball(A, t, o) {
    const out = A.sfxBus, d = 0.45, bp = A.filt('bandpass', 500, 1, out), g = A.gain(0, bp);
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(1600, t + 0.1); bp.frequency.exponentialRampToValueAtTime(600, t + d);
    A.env(g, t, 0.01, 0.8, d); A.noiseSrc(t, d, A.shaper(g));
    const tg = A.gain(0, out); A.env(tg, t, 0.005, 0.25, 0.3); const ot = A.osc(o.dark ? 'sawtooth' : 'square', o.dark ? 110 : 220, t, t + 0.35, A.filt('lowpass', 1200, 1, tg)); ot.frequency.exponentialRampToValueAtTime(o.dark ? 70 : 440, t + 0.3);
  },
  projHit(A, t) { this.hit(A, t, { lvl: 1 }); const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.4, 0.3); A.noiseSrc(t, 0.3, A.filt('lowpass', 2000, 1, g)); },
  superFlash(A, t) {
    const out = A.sfxBus;
    Inst.riser(out, t, 0.45, 1.2);
    const g = A.gain(0, out); A.env(g, t, 0.005, 0.5, 0.9); [0, 7, 12].forEach(n => A.osc('sawtooth', midiHz(57 + n), t, t + 1, A.filt('lowpass', 2500, 1, g)));
    const r = A.gain(0.6, A.verbSend); g.connect(r);
    const k = A.gain(0, out); A.env(k, t, 0.002, 1, 0.6); const ok = A.osc('sine', 120, t, t + 0.7, k); ok.frequency.exponentialRampToValueAtTime(30, t + 0.5);
  },
  ultimate(A, t) { this.superFlash(A, t); Inst.bell(A.sfxBus, t + 0.1, 69, 1); Inst.pad(A.sfxBus, t, [57, 64, 69, 72], 1.5, 3, true); },
  ko(A, t) {
    const out = A.sfxBus;
    const g = A.gain(0, out); A.env(g, t, 0.002, 1.3, 1.2); const o = A.osc('sine', 110, t, t + 1.4, g); o.frequency.exponentialRampToValueAtTime(28, t + 1);
    const n = A.gain(0, out); A.env(n, t, 0.002, 1, 0.8); A.noiseSrc(t, 1, A.filt('lowpass', 1400, 1, A.shaper(n)));
    const r = A.gain(1, A.verbSend); n.connect(r);
  },
  bell(A, t) { Inst.bell(A.sfxBus, t, 76, 1.2); Inst.bell(A.sfxBus, t + 0.18, 76, 1); },
  cheer(A, t, o) {
    const v = o.v || 1, d = 1.6;
    for (let i = 0; i < 3; i++) { const bp = A.filt('bandpass', 700 + i * 500, 1.5, A.sfxBus), g = A.gain(0, bp); A.noiseSrc(t, d, g); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18 * v, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + d); }
    for (let i = 0; i < 8 * v; i++) { const tt = t + Math.random() * 0.8, g = A.gain(0, A.sfxBus); A.env(g, tt, 0.01, 0.05, 0.25); const o2 = A.osc('sawtooth', 300 + Math.random() * 500, tt, tt + 0.3, A.filt('bandpass', 1200, 3, g)); o2.frequency.linearRampToValueAtTime(500 + Math.random() * 700, tt + 0.25); }
  },
  aura(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.2, 0.25, 0.8); A.osc('sawtooth', 55, t, t + 1, A.filt('lowpass', 300, 4, g)); A.noiseSrc(t, 1, A.filt('bandpass', 200, 2, g)); },
  teleport(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.005, 0.4, 0.3); const o = A.osc('sine', 1800, t, t + 0.35, g); o.frequency.exponentialRampToValueAtTime(120, t + 0.3); this.whoosh(A, t, { lvl: 0 }); },
  gauge(A, t) { Inst.bell(A.sfxBus, t, 91, 0.5); },
  // UI
  move(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.18, 0.04); A.osc('square', 1320, t, t + 0.05, A.filt('lowpass', 3000, 1, g)); },
  confirm(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.25, 0.25); A.osc('square', 660, t, t + 0.08, A.filt('lowpass', 3000, 1, g)); A.osc('square', 990, t + 0.06, t + 0.3, A.filt('lowpass', 3000, 1, g)); this.hit(A, t, { lvl: 0 }); },
  cancel(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.2, 0.18); const o = A.osc('square', 500, t, t + 0.2, A.filt('lowpass', 2000, 1, g)); o.frequency.exponentialRampToValueAtTime(200, t + 0.15); },
  select(A, t) { this.hit(A, t, { lvl: 2 }); Inst.stab(A.sfxBus, t, [57, 64, 69, 73], 0.25, 2.2); },
  tick(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.001, 0.12, 0.03); A.osc('square', 2000, t, t + 0.04, g); },
  spray(A, t) { const g = A.gain(0, A.sfxBus); A.env(g, t, 0.02, 0.25, 0.3); A.noiseSrc(t, 0.35, A.filt('highpass', 3500, 0.7, g)); },
};

/* ============================================================ announcer */
const Announcer = {
  voice: null, last: 0,
  pickVoice() {
    if (!('speechSynthesis' in window)) return null;
    const vs = speechSynthesis.getVoices();
    if (!vs.length) return null;
    const en = vs.filter(v => /^en/i.test(v.lang));
    return en.find(v => /male|daniel|fred|alex|david|google uk english male/i.test(v.name)) || en[0] || vs[0];
  },
  say(text, o = {}) {
    if (!Options.voice) return;
    const A = AudioSys;
    // big hype impact layered under the voice
    if (A.ctx && o.hit !== false) { const t = A.now(); Inst.stab(A.sfxBus, t, [45, 52, 57], 0.35, 1.6, 0.8); Inst.kick(A.sfxBus, t, 0.9); }
    let spoke = false;
    try {
      if ('speechSynthesis' in window && window.SpeechSynthesisUtterance) {
        if (!this.voice) this.voice = this.pickVoice();
        if (o.interrupt !== false) speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        if (this.voice) u.voice = this.voice;
        u.rate = o.rate || 1.0; u.pitch = o.pitch != null ? o.pitch : 0.55; u.volume = Math.min(1, Options.sfxVol + 0.2);
        speechSynthesis.speak(u); spoke = !!this.voice;
      }
    } catch (e) { spoke = false; }
    if (!spoke) this.vox(text);
  },
  /** formant-synth fallback: one shouted syllable per word chunk */
  vox(text) {
    const A = AudioSys; if (!A.ctx) return;
    const words = text.replace(/[^a-z ]/gi, '').split(/\s+/).filter(Boolean);
    let t = A.now() + 0.02;
    const VOW = { a: [800, 1200], e: [500, 1900], i: [300, 2300], o: [500, 900], u: [350, 800] };
    for (const w of words) {
      const syl = w.match(/[^aeiou]*[aeiou]+[^aeiou]*/gi) || [w];
      for (const sy of syl) {
        const v = (sy.match(/[aeiou]/i) || ['a'])[0].toLowerCase(), fm = VOW[v] || VOW.a, d = 0.16;
        const g = A.gain(0, A.voiceBus); A.env(g, t, 0.01, 0.7, 0, 0.5, 0.06, d);
        const f1 = A.filt('bandpass', fm[0], 6, g), f2 = A.filt('bandpass', fm[1], 8, g);
        const o = A.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(120, t); o.frequency.linearRampToValueAtTime(95, t + d);
        const sh = A.shaper(f1); sh.connect(f2); o.connect(sh); o.start(t); o.stop(t + d + 0.1);
        if (/^[sfzkt]/i.test(sy)) { const ng = A.gain(0, A.voiceBus); A.env(ng, t - 0.03, 0.005, 0.3, 0.05); A.noiseSrc(t - 0.03, 0.06, A.filt('highpass', 4000, 1, ng)); }
        t += d + 0.03;
      }
      t += 0.06;
    }
  },
};
if ('speechSynthesis' in window) { try { speechSynthesis.onvoiceschanged = () => { Announcer.voice = Announcer.pickVoice(); }; } catch (e) {} }

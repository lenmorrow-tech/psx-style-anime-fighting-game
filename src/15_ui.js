/* =============================================================================
   15_ui.js : front end. Scene manager, title, main menu, character select
   (3rd-strike grid + SF6-style splash & 3D preview, costumes/palettes,
   classic/modern), stage select, VS splash, arcade ladder with boss warning,
   continue & ending, options, controls/remap and how-to-play.
   ========================================================================== */

const Game = {
  scene: null, t: 0,
  go(scene) { if (this.scene && this.scene.exit) this.scene.exit(); this.scene = scene; if (scene.enter) scene.enter(); },
};

/* ------------------------------------------------------------ 2D helpers */
const UI = {
  hit(m, x, y, w, h) { return m && m.x >= x && m.x <= x + w && m.y >= y && m.y <= y + h; },
  plate(ctx, x, y, w, h, fill, o = {}) {
    const sl = o.slant != null ? o.slant : 10;
    parallelogram(ctx, x - 3, y - 3, w + 6, h + 6, sl); ctx.fillStyle = o.ink || '#0b0710'; ctx.fill();
    parallelogram(ctx, x, y, w, h, sl); ctx.fillStyle = fill; ctx.fill();
  },
  /** vertical list; returns {sel, act, back} handling keys + mouse */
  list(ev, n, sel, rects, src = 'any') {
    const e = ev[src] || ev.any; let act = false, back = false;
    if (e.up) { sel = (sel + n - 1) % n; SFX.play('move'); }
    if (e.down) { sel = (sel + 1) % n; SFX.play('move'); }
    for (let i = 0; i < n; i++) {
      const r = rects(i);
      if (UI.hit(ev.mouse, r[0], r[1], r[2], r[3])) { if (ev.mouse.moved && sel !== i) { sel = i; SFX.play('move'); } if (ev.mouse.click) { sel = i; act = true; } }
    }
    if (e.confirm) act = true;
    if (e.cancel) back = true;
    return { sel, act, back };
  },
  backButton(ctx, ev) {
    const r = [8, UI_H - 26, 70, 18], h = UI.hit(ev && ev.mouse, ...r);
    UI.plate(ctx, r[0], r[1], r[2], r[3], h ? '#ff3fa4' : '#2a2238', { slant: 6 });
    inkText(ctx, '◀ BACK', r[0] + r[2] / 2 + 3, r[1] + 9, 10, '#fff', 'center', { lw: 2 });
    return h && ev.mouse.click;
  },
};
/* scrolling graffiti wall used behind 2D screens */
let _wallCanvas = null;
function streetWall() {
  if (_wallCanvas) return _wallCanvas;
  const c = makeCanvas(1280, 360), x = c.getContext('2d'), r = RNG(77);
  Paint.brick(x, 1280, 360, r, { base: '#3a2430', mortar: '#140c14' });
  x.fillStyle = 'rgba(10,6,14,0.55)'; x.fillRect(0, 0, 1280, 360);
  paintGraffiti(x, 0, 20, 1280, 320, r);
  for (let i = 0; i < 6; i++) graffitiText(x, pick(GRAFF_WORDS), 100 + i * 210, 80 + (i % 3) * 90, 40 + (i % 2) * 16, { fill: [pick(['#ff3fa4', '#5affff', '#ffd23a', '#7cff4a']), '#ffffff'], seed: i, rot: (i % 2 ? 0.08 : -0.06) });
  x.fillStyle = 'rgba(10,6,14,0.45)'; x.fillRect(0, 0, 1280, 360);
  _wallCanvas = c; return c;
}
function drawWallBG(ctx, t, tint) {
  const c = streetWall(), off = (t * 12) % 1280;
  ctx.drawImage(c, -off, 0); ctx.drawImage(c, 1280 - off, 0);
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, UI_W, UI_H); }
  // diagonal motion stripes
  ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = '#ffffff';
  for (let i = -4; i < 14; i++) { const x0 = i * 60 + (t * 40) % 60; ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 + 20, 0); ctx.lineTo(x0 - 100, UI_H); ctx.lineTo(x0 - 120, UI_H); ctx.fill(); }
  ctx.restore();
}

/* ------------------------------------------------------------ 3D showcase (menu backdrop) */
class Showcase {
  constructor(stageId, defs) {
    this.scene = new THREE.Scene();
    this.stageId = stageId;
    this.stage = buildStage(stageId); this.scene.add(this.stage.group);
    this.cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 150);
    this.models = defs.map((d, i) => {
      const look = fighterLook(d, 0, (i * 3) % d.palettes.length);
      const fm = buildFighterModel(look.spec, look.colors, 11 + i);
      const h = new THREE.Group(); h.add(fm.root); fm.root.rotation.y = YAW;
      h.position.set(i ? 1.2 : -1.2, 0, 0); h.scale.x = i ? -1 : 1;
      this.scene.add(h);
      return { fm, h, def: d, P: Pose.make() };
    });
  }
  update(t) {
    applyStageLight(STAGES[this.stageId]);
    this.stage.update(t);
    for (const m of this.models) {
      poseIdle(m.P, m.def.style, t * 60 + m.h.position.x * 40);
      solveLegIK(m.P, m.fm.dims); m.fm.applyPose(m.P);
      m.h.updateMatrixWorld(true); updateDangles(m.fm, null);
    }
    const a = Math.sin(t * 0.12) * 0.5;
    this.cam.position.set(Math.sin(a) * 6.2, 1.35 + Math.sin(t * 0.2) * 0.15, Math.cos(a) * 6.2);
    this.cam.lookAt(0, 1.15, 0);
  }
  render(time) { PSXU.uDarken.value = 0; R.frame(this.scene, this.cam, time); }
}
let MENU_SHOW = null;
function menuShowcase() {
  if (!MENU_SHOW) MENU_SHOW = new Showcase('rooftop', [ROSTER_BY_ID.hayato, ROSTER_BY_ID.volt]);
  return MENU_SHOW;
}

/* ------------------------------------------------------------ boot gate + intro */
/** Browsers only allow sound after an input, so the first screen asks for one, then rolls the intro with music. */
class IntroGate {
  enter() { this.t = 0; }
  update(ev) {
    this.t += 1 / 60;
    if (this.t > 0.3 && (Keys.hit.size || ev.mouse.click || ev.any.confirm || ev.any.start || ev.any.cancel)) {
      AudioSys.unlock(); Keys.hit.clear();
      const invite = Net.takeInvite();   // opened from a friend's #join-CODE link: straight to their match
      Game.go(invite ? new OnlineScene({ join: invite }) : new IntroScene());
    }
  }
  render(time) {
    R.bgCtx.clearRect(0, 0, UI_W, UI_H);
    const ctx = R.fgCtx; ctx.fillStyle = '#05030a'; ctx.fillRect(0, 0, UI_W, UI_H);
    ctx.save(); ctx.globalAlpha = 0.18; drawWallBG(ctx, this.t * 0.3); ctx.restore();
    ctx.fillStyle = 'rgba(5,3,10,0.6)'; ctx.fillRect(0, 0, UI_W, UI_H);
    if ((this.t * 1.6 | 0) % 2 === 0) inkText(ctx, 'PRESS ANY KEY  •  CLICK', UI_W / 2, UI_H / 2, 16, '#ffffff', 'center', { lw: 4 });
    inkText(ctx, 'sound on for the full experience', UI_W / 2, UI_H / 2 + 26, 9, '#a0a0b8', 'center', { lw: 2, italic: false, weight: 700 });
    R.frame(null, null, time);
  }
}
/* The intro, cut to the 'opening' track (96 bpm boom-bap, one bar = 2.5 s, one beat = 0.625 s):
   a cold open of words slammed on the beat over the city in black silhouette against flat colour (2 bars) ->
   eight fighters, half a bar each, every strike freezing into a silhouette on the hit (4 bars) ->
   eight more as slanted portrait panels, one a beat (2 bars) -> the bosses, shapes first then the reveal (2 bars) ->
   what woke up under the city (2 bars) -> the logo slammed into concrete */
const IBAR = 60 / 96 * 4, IBEAT = IBAR / 4, ICUT = IBAR / 2;
const INTRO_A = 2 * IBAR, INTRO_CUTS = 8, INTRO_P = INTRO_A + INTRO_CUTS * ICUT, INTRO_C = INTRO_P + 2 * IBAR, INTRO_Z = INTRO_C + 2 * IBAR, INTRO_LOGO = INTRO_Z + 2 * IBAR, INTRO_END = INTRO_LOGO + 6;
const INTRO_AK = (2 * 60 / 140 * 4) / (2 * IBAR);   // the abyss rise was choreographed to two bars at 140: play it at this pace over two of these
const INTRO_HIT = IBEAT, INTRO_FREEZE = 0.24;        // each fighter's strike lands on the second beat of their cut and holds there, in silhouette
const INTRO_SFX = ['WHAM!', 'CRACK!', 'BOOM!', 'SMASH!', 'KRAK!', 'THWACK!', 'BAM!', 'POW!'];
// the cold open, a word a beat: [word, x, y, size, rot, background, ink, echo, echo]
const INTRO_WORDS = [['THIS', 210, 118, 120, -0.07, '#ffd23a', '#0b0710', '#ff3a2a', '#ffffff'], ['CITY', 420, 196, 150, 0.05, '#ff3a2a', '#ffffff', '#0b0710', '#ffd23a'],
  ['NEVER', 300, 124, 124, -0.04, '#f4f0e8', '#0b0710', '#2a6aff', '#ff3a2a'], ['SLEEPS.', 352, 206, 128, 0.03, '#2a6aff', '#ffffff', '#0b0710', '#5affff'],
  ['NEITHER', 300, 118, 112, -0.05, '#ff3fa4', '#ffffff', '#0b0710', '#ffd23a'], ['DO', 400, 196, 196, 0.06, '#ffd23a', '#0b0710', '#ff3fa4', '#ffffff'],
  ['ITS', 220, 132, 150, -0.06, '#5affff', '#0b0710', '#ff3a2a', '#ffffff'], ['KINGS.', 322, 188, 176, 0, '#ff3a2a', '#ffffff', '#0b0710', '#ffd23a']];
const INTRO_CAPTIONS = [[INTRO_C + ICUT + 0.05, INTRO_C + IBAR - 0.04, 'THE BLACK SUN RULES THE UNDERGROUND.'], [INTRO_C + IBAR + ICUT + 0.05, INTRO_Z - 0.04, 'THE ARCHITECT OWNS THE GROUND IT STANDS ON.'],
  [INTRO_Z + 0.3, INTRO_LOGO - 0.2, 'BUT SOMETHING WOKE UP UNDER THE CITY.']];
let _introHT = null;
/** a sheet of halftone dots growing toward its edges, twice the screen so its clear middle can sit anywhere */
function introHalftone() {
  if (_introHT) return _introHT;
  const c = makeCanvas(UI_W * 2, UI_H * 2), g = c.getContext('2d'), S = 7; g.fillStyle = '#000';
  for (let y = 0; y < c.height; y += S) for (let x = (y / S) % 2 ? S / 2 : 0; x < c.width; x += S) {
    const r = clamp((Math.hypot((x - UI_W) / UI_W, (y - UI_H) / UI_H * 1.2) - 0.12) * 3.8, 0, S * 0.62);
    if (r > 0.3) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  }
  return _introHT = c;
}
/** kinetic type: a word slammed on from big, overshooting into place and creeping on, with echoes trailing it in other colours */
function introSlam(ctx, word, x, y, size, age, o = {}) {
  if (age < 0) return;
  const k = clamp(age / 0.08, 0, 1), from = o.from || 2.2, sc = from - (from - 1) * easeOut(k) + age * (o.drift != null ? o.drift : 0.06);
  ctx.save(); ctx.globalAlpha = o.alpha != null ? o.alpha : 1; ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.transform(1, 0, o.skew != null ? o.skew : -0.2, 1, 0, 0); ctx.scale(sc * (o.sx || 0.82), sc);
  ctx.font = `900 ${size}px Impact, "Arial Black", sans-serif`; ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const ech = o.echo || [], tr = 1 + (1 - k) * 3, dx = (o.dx != null ? o.dx : size * 0.05) * tr, dy = (o.dy != null ? o.dy : size * 0.035) * tr;
  for (let i = ech.length; i >= 1; i--) { ctx.fillStyle = ech[i - 1]; ctx.fillText(word, dx * i, dy * i); }
  if (o.lw !== 0) { ctx.strokeStyle = o.stroke || '#0b0710'; ctx.lineWidth = o.lw || size * 0.08; ctx.strokeText(word, 0, 0); }
  ctx.fillStyle = o.col || '#ffffff'; ctx.fillText(word, 0, 0);
  ctx.restore();
}
/** a fighter's name huge and on its side down one edge of the screen, an outline creeping up it */
function introVName(ctx, name, x, col, al, t, size = 92) {
  ctx.save(); ctx.globalAlpha = al; ctx.translate(x, UI_H / 2 + 40 - t * 40); ctx.rotate(-Math.PI / 2);
  ctx.font = `900 ${size}px Impact, "Arial Black", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.fillStyle = rgba(col, 0.2); ctx.fillText(name, 0, 0); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeText(name, 0, 0);
  ctx.restore();
}
class IntroScene {
  constructor(attract = false) {
    this.attract = attract; this.t = 0; this.shake = 0; this.t0 = null; this.inv = 0; this.silHidden = [];
    this.scene = new THREE.Scene(); this.stages = new Map();
    this.cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 150);
    // the two newest fighters always get a cut; six more are drawn from the rest of the roster, and eight after them get a panel
    const rest = ROSTER.filter(d => !d.boss && d.id !== 'kirana' && d.id !== 'tejas');
    for (let i = rest.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [rest[i], rest[j]] = [rest[j], rest[i]]; }
    this.cards = [ROSTER_BY_ID.kirana, rest[0], rest[1], ROSTER_BY_ID.tejas, rest[2], rest[3], rest[4], rest[5]].filter(Boolean);
    this.panels = rest.slice(6, 14); this.panelQ = this.panels.slice(); this.panelImg = new Map();
    this.bosses = ['vanta', 'magna', 'zoraku'].map(id => ROSTER_BY_ID[id]);
    this.models = new Map(); this.P = Pose.make(); this.A = Pose.make();
    this.drops = Array.from({ length: 70 }, (_, i) => ({ x: Math.random() * UI_W, y: Math.random() * UI_H, v: 0.6 + Math.random() * 2, c: PAINT_COLS[i % PAINT_COLS.length], r: 1 + Math.random() * 2.5 }));
    this.shards = []; this.lines = 0; this.imp = null; this.ht = introHalftone();
    // the fight posters slapped up round the logo, drawn a few frames at a time so the logo never stalls
    const pd = ROSTER.filter(d => !d.hiddenBoss); for (let i = pd.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pd[i], pd[j]] = [pd[j], pd[i]]; }
    this.posterQ = pd.slice(0, 20); this.posters = [];
    this.stage('tower'); this.prep(0);
    // the abyss aura for the last boss: blue flames, two eyes and the hole he climbs out of
    this.aura = [];
    for (let i = 0; i < 8; i++) { const sp = makeStripSprite(FXTex.flame, 4, { color: i % 3 === 0 ? '#7ac8ff' : i % 3 === 1 ? '#2a5aff' : '#1a2ad0', additive: true, depthTest: true }); sp.visible = false; this.scene.add(sp); this.aura.push(sp); }
    this.eyes = [0, 1].map(() => { const sp = makeStripSprite(FXTex.ball, 4, { color: '#9ae0ff', additive: true, depthTest: false }); sp.visible = false; sp.renderOrder = 8; this.scene.add(sp); return sp; });
    const hole = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 20), psxMat({ tint: '#000000', unlit: true, toon: 0 })); disc.rotation.x = -Math.PI / 2; hole.add(disc);
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.2, 20), psxMat({ tint: '#2a6aff', unlit: true, transparent: true, additive: true, opacity: 0.9, depthWrite: false })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.004; hole.add(rim);
    hole.position.y = 0.02; hole.visible = false; this.hole = hole; this.scene.add(hole);
  }
  enter() { Music.play('opening', { fade: 0.2 }); if (AudioSys.ctx) this.t0 = AudioSys.now() + 0.08; }
  exit() {
    this.sil(false);
    this.scene.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } });
    for (const [, m] of this.models) m.fm.tex.dispose();
    this.models.clear(); PSXU.uDarken.value = 0; R.flashWhite = 0; R.invert = 0;
  }
  /** silhouette frames: every PSX surface flat in one colour, and what would spoil the shape (the sky, glows, sprites, see-through bits) hidden */
  sil(on, col = '#07050c') {
    for (const o of this.silHidden) o.visible = true;
    this.silHidden.length = 0;
    if (!on) { PSXU.uSil.value.w = 0; return; }
    const c = new THREE.Color(col); PSXU.uSil.value.set(c.r, c.g, c.b, 1);
    this.scene.traverseVisible(o => {
      const m = o.material;
      if (o.isSprite || o.isPoints || o.isLine || o.name === 'sky' || (m && !Array.isArray(m) && (m.transparent || m.blending === THREE.AdditiveBlending))) { o.visible = false; this.silHidden.push(o); }
    });
  }
  stage(id) {
    let s = this.stages.get(id);
    if (!s) { s = buildStage(STAGES[id] ? id : 'railyard'); s.group.visible = false; this.scene.add(s.group); this.stages.set(id, s); }
    return s;
  }
  stageOf(def) { return def && STAGES[def.stage] && def.stage !== 'eclipse' ? def.stage : 'railyard'; }
  model(def) {
    let m = this.models.get(def.id);
    if (!m) {
      const look = fighterLook(def, 0, 0), fm = buildFighterModel(look.spec, look.colors, 41 + this.models.size);
      const h = new THREE.Group(); h.add(fm.root); fm.root.rotation.y = YAW; h.visible = false; this.scene.add(h);
      m = { fm, h, def, fake: { style: def.style || 'shoto', D: fm.dims } }; this.models.set(def.id, m);
    }
    return m;
  }
  /** build what cut i will need ahead of time, so the cut itself never stalls */
  prep(i) {
    if (i < this.cards.length) { this.model(this.cards[i]); this.stage(this.stageOf(this.cards[i])); }
    else { const b = this.bosses[i - this.cards.length]; if (b) { this.model(b); this.stage(b.stage); } }
  }
  /** the move a fighter throws in their cut: their super's animation unless it's a grab or a dash, else their first special's */
  sig(def) {
    const sup = SUPERS[def.super], sp = def.specials && SPECIALS[def.specials[0].id];
    if (sup && !['grab', 'rush'].includes(sup.anim) && ATK[sup.anim]) return sup.anim;
    return sp && ATK[sp.anim] ? sp.anim : 'straight';
  }
  skip() { SFX.play('confirm'); Game.go(new TitleScene(true)); }
  /** which part of the intro a time falls in */
  seg(t) {
    if (t < INTRO_A) return { kind: 'open', i: Math.floor(t / IBEAT), lt: t };
    if (t < INTRO_P) { const i = Math.floor((t - INTRO_A) / ICUT); return { kind: 'cut', i, lt: t - INTRO_A - i * ICUT }; }
    if (t < INTRO_C) { const i = Math.floor((t - INTRO_P) / IBEAT); return { kind: 'panels', i, lt: t - INTRO_P - i * IBEAT, pt: t - INTRO_P }; }
    if (t < INTRO_Z) { const i = Math.floor((t - INTRO_C) / IBAR); return { kind: 'boss', i, lt: t - INTRO_C - i * IBAR }; }
    if (t < INTRO_LOGO) return { kind: 'abyss', lt: (t - INTRO_Z) * INTRO_AK };
    return { kind: 'logo', lt: t - INTRO_LOGO };
  }
  /** a panel fighter's portrait and its solid black shape, drawn ahead of time */
  panelArt(def) {
    let p = this.panelImg.get(def.id);
    if (!p) {
      const img = getPortrait('ipan_' + def.id, fighterLook(def, 0, 0), 200, 'shout', 0, null), sil = makeCanvas(img.width, img.height), g = sil.getContext('2d');
      g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#07050c'; g.fillRect(0, 0, sil.width, sil.height);
      p = { img, sil }; this.panelImg.set(def.id, p);
    }
    return p;
  }
  update(ev) {
    const was = this.t;
    const running = AudioSys.ctx && AudioSys.ctx.state === 'running' && this.t0 != null;
    this.t = running ? Math.max(0, AudioSys.now() - this.t0) : this.t + 1 / 60;   // follow the music clock so every cut lands on its beat
    if (this.t - was > 0.25) this.t = was + 1 / 60;   // tab was hidden: don't skip whole cuts
    if (this.t > 0.4 && (Keys.hit.size || ev.mouse.click || ev.any.confirm || ev.any.start || ev.any.cancel)) { this.skip(); return; }
    if (this.t >= INTRO_END) { Game.go(new TitleScene(true)); return; }
    const t = this.t, a = this.seg(was), b = this.seg(t);
    if (b.kind !== a.kind || b.i !== a.i) {
      if (b.kind === 'open') { this.shake = b.i === 7 ? 9 : 4; if (b.i === 7) this.inv = 3; }   // a word on every beat; the last one flips the screen
      else if (b.kind === 'panels') { this.shake = 4; SFX.play('spray'); }
      else { R.flashWhite = b.kind === 'abyss' ? 0.2 : b.kind === 'boss' ? 0.15 : 0.45; this.shake = 4; SFX.play(b.kind === 'cut' ? 'spray' : 'whoosh'); }
      if (b.kind === 'cut') this.prep(b.i + 1); else if (b.kind === 'boss') this.prep(this.cards.length + b.i + 1);
    }
    if (b.kind === 'cut' && a.lt < INTRO_HIT && b.lt >= INTRO_HIT) { SFX.play('hit', { lvl: 2 }); this.shake = 10; this.inv = 2; }   // the strike lands: a negative flash, then the freeze
    if (b.kind === 'cut' && a.lt < INTRO_HIT + INTRO_FREEZE && b.lt >= INTRO_HIT + INTRO_FREEZE) { R.flashWhite = 0.3; this.lines = 0.2; this.shake = 6; }   // and the colour slams back
    if (b.kind === 'panels' && b.i % 4 === 3 && a.lt < IBEAT * 0.5 && b.lt >= IBEAT * 0.5) { SFX.play('hit', { lvl: 2 }); this.shake = 9; this.inv = 2; }   // NO ROPES. / NO REFS.
    if (b.kind === 'boss' && a.lt < ICUT && b.lt >= ICUT) { SFX.play('hit', { lvl: 2 }); SFX.play('whoosh'); this.shake = 10; this.inv = 2; R.flashWhite = 0.4; }   // shape, then the reveal
    if (b.kind === 'abyss' && a.lt < 1.95 && b.lt >= 1.95) { SFX.play('hit', { lvl: 2 }); SFX.play('whoosh'); this.shake = 12; R.flashWhite = 0.2; }   // 狂 burns up on his back
    if (b.kind === 'abyss' && a.lt < 2.6 && b.lt >= 2.6) { SFX.play('ko'); this.shake = 10; R.flashWhite = 0.3; }                                     // and he looks straight at you
    if (t > 1 && this.posterQ.length && ((t * 60) | 0) % 2 === 0) { const d = this.posterQ.shift(); this.posters.push({ def: d, img: getPortrait('ip_' + d.id, fighterLook(d, 0, 0), 64, 'neutral', 0, d.color), rot: (Math.random() - 0.5) * 0.14 }); }
    else if (t > INTRO_A && this.panelQ.length && ((t * 60) | 0) % 2 === 1) this.panelArt(this.panelQ.shift());
    for (const [k, col] of [[0.15, '#c8c0b0'], [0.65, '#9ab8ff']]) if (was < INTRO_LOGO + k && t >= INTRO_LOGO + k) {   // each half of the logo smashes into the wall
      SFX.play('hit', { lvl: 2 }); if (k > 0.5) SFX.play('ko'); this.shake = k > 0.5 ? 16 : 12; R.flashWhite = k > 0.5 ? 0.9 : 0.8;
      const cx = k > 0.5 ? UI_W / 2 + 90 : UI_W / 2 - 40, cy = k > 0.5 ? 192 : 132;
      for (let i = 0; i < 26; i++) { const a2 = Math.random() * TAU, sp = 2 + Math.random() * 6, n = 3 + ((Math.random() * 3) | 0), r = 3 + Math.random() * 9;
        this.shards.push({ x: cx + (Math.random() - 0.5) * 120, y: cy + (Math.random() - 0.5) * 30, vx: Math.cos(a2) * sp, vy: Math.sin(a2) * sp - 3, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.4, life: 1,
          col: Math.random() < 0.25 ? col : shade('#8a8478', (Math.random() - 0.5) * 0.4), pts: Array.from({ length: n }, (_, j) => { const aa = j / n * TAU + Math.random() * 0.6; return [Math.cos(aa) * r * (0.6 + Math.random() * 0.6), Math.sin(aa) * r * (0.6 + Math.random() * 0.6)]; }) }); }
    }
    if (was < INTRO_LOGO + 1.2 && t >= INTRO_LOGO + 1.2) SFX.play('spray');
    for (const s of this.shards) { s.x += s.vx; s.y += s.vy; s.vy += 0.32; s.vx *= 0.98; s.rot += s.vr; s.life -= 0.012; }
    this.shards = this.shards.filter(s => s.life > 0 && s.y < UI_H + 20);
    if (R.flashWhite > 0) R.flashWhite = Math.max(0, R.flashWhite - 0.05);
    R.invert = this.inv > 0 ? 1 : 0; if (this.inv > 0) this.inv--;
    this.shake *= 0.86; this.lines = Math.max(0, this.lines - 1 / 60);
    for (const d of this.drops) { d.y += d.v; if (d.y > UI_H + 4) { d.y = -4; d.x = Math.random() * UI_W; } }
  }
  /** pose a fighter model: idle, optionally blended into an attack or another pose, then IK and dangles */
  pose(m, P) { solveLegIK(P, m.fm.dims); m.fm.applyPose(P); m.h.updateMatrixWorld(true); updateDangles(m.fm, null); }
  /** the flat-colour backdrop behind a silhouette: the colour, halftone dots thickening away from (cx, cy), and dark rays bursting out from it */
  flatBg(col, cx, cy, rays = 0) {
    const g = R.bgCtx; g.fillStyle = col; g.fillRect(0, 0, UI_W, UI_H);
    g.save(); g.globalAlpha = 0.26; g.drawImage(this.ht, cx - UI_W, cy - UI_H); g.restore();
    if (rays) { g.save(); g.fillStyle = rgba(shade(col, -0.45), rays);
      for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + (i * 0.61) % 0.3, w = 0.04 + (i % 3) * 0.025, r0 = 40 + (i * 13) % 40;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a - w) * 800, cy + Math.sin(a - w) * 800); g.lineTo(cx + Math.cos(a + w) * 800, cy + Math.sin(a + w) * 800); g.fill(); }
      g.restore(); }
  }
  render(time) {
    const t = this.t, ctx = R.fgCtx, sg = this.seg(t);
    this.sil(false);
    R.bgCtx.clearRect(0, 0, UI_W, UI_H); ctx.clearRect(0, 0, UI_W, UI_H);
    for (const [, s] of this.stages) s.group.visible = false;
    for (const [, m] of this.models) m.h.visible = false;
    for (const s of this.aura) s.visible = false; for (const s of this.eyes) s.visible = false; this.hole.visible = false;
    let stId = 'tower', def = null, card = null, fov = 34, silCol = null, showStage = true, vname = null; this.kyoK = -1;
    if (sg.kind === 'open') {
      // 1. the city at night as a black cut-out against a flat colour that changes every beat: from high over the skyline, down onto the slab where the fights happen
      const k = easeInOut(clamp(sg.lt / INTRO_A, 0, 1)), W = INTRO_WORDS[Math.min(sg.i, 7)];
      this.cam.position.set(-12 + k * 15, 19 - k * 16.8, 15 - k * 9); this.cam.lookAt(-2 + k * 2, 13 - k * 11.6, -24 + k * 18);
      PSXU.uDarken.value = 0; silCol = '#07050c';
      this.flatBg(W[5], sg.i % 2 ? UI_W * 0.7 : UI_W * 0.3, 150);
    } else if (sg.kind === 'cut') {
      // 2. one fighter every half bar, each on their own home turf, each throwing their signature strike on the beat; the hit freezes into a silhouette
      def = this.cards[Math.min(sg.i, this.cards.length - 1)]; card = { def, lt: sg.lt / ICUT, ci: sg.i }; stId = this.stageOf(def);
      const m = this.model(def), lt0 = sg.lt, frozen = lt0 >= INTRO_HIT && lt0 < INTRO_HIT + INTRO_FREEZE, lt = frozen ? INTRO_HIT : lt0 >= INTRO_HIT ? lt0 - INTRO_FREEZE : lt0;
      const tp = t - (lt0 - lt), side = sg.i % 2 ? 1 : -1, style = m.fake.style, a0 = INTRO_HIT - 0.14;
      m.h.visible = true; m.h.position.set(0, 0, 0); m.h.scale.x = side;
      poseIdle(this.P, style, tp * 60);
      if (lt < 0.3) Pose.lerp(this.P, Pose.from((INTRO_POSES[style] || INTRO_POSES.shoto)[0], stanceBase(style)), this.P, easeInOut(clamp(lt / 0.3, 0, 1)));
      if (lt > a0) { atkPose(m.fake, this.sig(def), clamp((lt - a0) / 0.16, 0, 1), this.A); Pose.lerp(this.P, this.P, this.A, clamp((lt - a0) / 0.06, 0, 1)); }
      this.pose(m, this.P);
      const push = easeOut(clamp(lt / (ICUT - INTRO_FREEZE), 0, 1)), kick = lt >= INTRO_HIT ? Math.max(0, 1 - (lt - INTRO_HIT) * 5) : 0, type = sg.i % 3;
      if (type === 0) { this.cam.position.set(side * (2.5 - push * 0.6), 1.3, 3.2 - push * 0.8); this.cam.lookAt(side * -0.6, 1.15, 0); }   // push in from the side
      else if (type === 1) { this.cam.position.set(side * 1.5, 0.42, 2.9 - push * 0.5); this.cam.lookAt(side * -0.45, 1.4, 0); }   // low hero angle
      else { const a = lerp(-0.5, 0.25, push); this.cam.position.set(side * (Math.sin(a + 0.9) * 3.0), 1.9 - push * 0.5, Math.cos(a + 0.9) * 3.0 + 0.4); this.cam.lookAt(side * -0.55, 1.2, 0); }   // a swing round them
      fov = 34 - kick * 7;
      PSXU.uDarken.value = 0;
      if (lt0 >= INTRO_HIT && (!this.imp || this.imp.i !== sg.i)) { // where the strike lands on screen: the hand or foot reaching furthest from the chest
        this.cam.fov = fov; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(true); const c = new THREE.Vector3(), v = new THREE.Vector3(); m.fm.J.chest.getWorldPosition(c);
        let best = null, bd = -1; for (const j of ['lHand', 'rHand', 'lFoot', 'rFoot']) { m.fm.J[j].getWorldPosition(v); const d = v.distanceTo(c); if (d > bd) { bd = d; best = v.clone(); } }
        best.project(this.cam); this.imp = { i: sg.i, x: clamp((best.x + 1) / 2 * UI_W, 60, UI_W - 60), y: clamp((1 - best.y) / 2 * UI_H, 70, 172), word: INTRO_SFX[sg.i % INTRO_SFX.length], col: def.color || '#ffd23a' };
      }
      if (frozen && this.imp) { showStage = false; silCol = '#07050c'; this.flatBg(def.color || '#ffd23a', this.imp.x, this.imp.y, 0.55); }
      vname = { name: def.name, x: side > 0 ? 58 : UI_W - 58, col: frozen ? '#ffffff' : def.color || '#ffffff', k: lt0 / ICUT };
    } else if (sg.kind === 'panels') {
      // 3. eight more, a beat each: slanted strips slammed down across the screen, each a black shape for a moment before it fills in
      showStage = false; stId = null; this.drawPanels(sg);
    } else if (sg.kind === 'boss') {
      // 4. the bosses, darker, slower: a shape against their colour for half a bar, then the reveal
      def = this.bosses[sg.i]; stId = def.stage;
      const m = this.model(def), style = def.style, lt = sg.lt, k = easeInOut(clamp(lt / IBAR, 0, 1)), shape = lt < ICUT;
      m.h.visible = true; m.h.position.set(0, 0, 0); m.h.scale.x = sg.i ? 1 : -1;
      poseIdle(this.P, style, t * 60); Pose.lerp(this.P, Pose.from(INTRO_POSES[style][0], stanceBase(style)), this.P, easeInOut(clamp((lt - 0.5) / 0.8, 0, 1)));
      this.pose(m, this.P);
      const sd = sg.i ? 1 : -1;
      this.cam.position.set(sd * (1.6 - k * 0.3), 0.35 + k * 0.4, 3.4 - k * 0.9); this.cam.lookAt(sd * -0.4, 1.55, 0);
      PSXU.uDarken.value = 0.42;
      if (shape) { showStage = false; silCol = '#07050c'; this.flatBg(shade(def.color || '#ff3a2a', -0.25), sd > 0 ? UI_W * 0.4 : UI_W * 0.6, 150, 0.35); }
      else card = { def, lt: (lt - ICUT) / ICUT, ci: sg.i + 1, boss: true };
      vname = { name: def.name, x: sd > 0 ? 58 : UI_W - 58, col: shape ? '#0b0710' : def.color || '#ffffff', k: lt / IBAR };
    } else if (sg.kind === 'abyss') {
      // 5. under the city: the floor opens, and he climbs out of it with the blue fire already on him
      def = this.bosses[2]; stId = 'abyss';
      const m = this.model(def), lt = sg.lt;
      const ho = easeOut(clamp(lt / 0.45, 0, 1)), up = easeOut(clamp((lt - 0.4) / 1.25, 0, 1)), lift = easeInOut(clamp((lt - 2.6) / 0.3, 0, 1));
      this.hole.visible = true; this.hole.position.set(0, 0.02, 0.15); this.hole.scale.setScalar(Math.max(0.001, ho * 1.1 * (1 - clamp((lt - 1.6) / 0.5, 0, 1))));
      m.h.visible = up > 0; m.h.position.set(0, -2.6 * (1 - up), 0); m.h.scale.x = -1;
      poseIdle(this.P, 'abyss', t * 60); Pose.lerp(this.P, Pose.from(INTRO_POSES.abyss[0], stanceBase('abyss')), this.P, lift);
      this.pose(m, this.P);
      const ch = new THREE.Vector3(), hd = new THREE.Vector3(); m.fm.J.chest.getWorldPosition(ch); m.fm.J.head.getWorldPosition(hd);
      const S = m.fm.dims.H || 1.14, hot = 0.6 + up * 0.4 + lift * 0.4;
      this.aura.forEach((s, i) => {
        const n = this.aura.length, p = (t * 0.55 + i / n) % 1, ang = t * 1.4 + i * TAU / n, life = Math.sin(p * Math.PI);
        s.visible = up > 0.05; s.position.set(ch.x + Math.cos(ang) * 0.36 * S, m.h.position.y + (0.05 + p * 2.05) * S, ch.z + Math.sin(ang) * 0.25 * S);
        const sc = (0.26 + life * 0.3) * S * hot; s.scale.set(sc * 0.65, sc * 1.5, 1); s.material.opacity = 0.62 * life * hot; s.setFrame((t * 13 + i) % 4);
      });
      const ry = m.fm.root.rotation.y, fx = Math.sin(ry) * -1, fz = Math.cos(ry), back = lt >= 1.75 && lt < 2.55;
      this.eyes.forEach((s, i) => { const sd = i ? 1 : -1; s.visible = up > 0.6 && !back; s.position.set(hd.x + fx * 0.11 * S + fz * sd * 0.035 * S, hd.y + 0.035 * S, hd.z + fz * 0.11 * S - fx * sd * 0.035 * S + 0.02); s.scale.setScalar(0.1 * S * (1 - lift * 0.6)); s.material.opacity = 0.9 - lift * 0.5; s.setFrame((t * 20 + i) % 4); });
      // the 狂 on his back burns up while the camera is behind him
      const kg = m.fm.root.getObjectByName('kyoGlow'), burn = clamp((lt - 1.85) / 0.15, 0, 1) * (1 - clamp((lt - 2.5) / 0.4, 0, 1));
      if (kg) kg.material.uniforms.uOpacity.value = 0.85 + burn * (1.1 + 0.25 * Math.sin(t * 40));
      // low over the floor watching the hole and tilting up as he rises, a swing round behind him to his back, then a cut right into his face
      const af = Math.atan2(fx, fz);
      if (lt < 1.75) {
        const k = easeInOut(clamp((lt - 0.3) / 1.4, 0, 1));
        this.cam.position.set(lerp(1.6, 0.9, k), lerp(0.5, 1.3, k), lerp(3.4, 3.0, k)); this.cam.lookAt(lerp(0, -0.2, k), lerp(0.1, 1.5, k), 0);
      } else if (lt < 2.55) {
        const o = easeInOut(clamp((lt - 1.75) / 0.45, 0, 1)), a2 = Math.atan2(0.9, 3.0) + o * (Math.PI - 0.5), r2 = lerp(3.15, 2.5, o);
        this.cam.position.set(ch.x + Math.sin(a2) * r2, lerp(1.3, 1.2, o), ch.z + Math.cos(a2) * r2); this.cam.lookAt(ch.x, lerp(1.5, ch.y + 0.05, o), ch.z);
        this.kyoK = (lt - 1.95) / 0.6;
      } else {
        const z = easeOut(clamp((lt - 2.55) / 0.6, 0, 1)), d = lerp(1.9, 1.6, z), sd = Math.atan2(fx, fz) + 0.32;
        const ey = this.eyes[0].position.y;   // eye level
        this.cam.position.set(hd.x + Math.sin(sd) * d, ey - 0.02, hd.z + Math.cos(sd) * d); this.cam.lookAt(hd.x, ey - 0.09 - z * 0.01, hd.z);   // his face and the whole mane in the top of the frame, the name under it
      }
      PSXU.uDarken.value = lt >= 2.55 ? 0 : 0.12;
      if (lt > 2.55) card = { def, lt: (lt - 2.55) / 0.88, ci: 3, boss: true, abyss: true };
    } else {
      // 6. the logo, over the city from above
      const k = clamp(sg.lt / 5, 0, 1);
      this.cam.position.set(Math.sin(k * 0.8) * 9 - 4, 16 - k * 3, 16 - k * 2); this.cam.lookAt(0, 9, -30);
      PSXU.uDarken.value = Math.min(0.55, sg.lt * 0.8);
    }
    if (stId) { const st = this.stage(stId); st.group.visible = showStage; applyStageLight(STAGES[stId]); st.update(t); }
    if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    const sx = (Math.random() - 0.5) * this.shake * 0.02, sy = (Math.random() - 0.5) * this.shake * 0.02;
    this.cam.position.x += sx; this.cam.position.y += sy;
    ctx.save(); ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    if (vname) introVName(ctx, vname.name, vname.x, vname.col, 0.85, vname.k);
    if (this.lines > 0) this.drawLines(ctx, card && card.def.color);
    if (card && sg.kind === 'cut' && sg.lt < 0.12) this.drawWipe(ctx, card.def.color, sg.lt / 0.12, sg.i % 2 ? 1 : -1);
    if (sg.kind === 'cut' && this.imp && this.imp.i === sg.i && sg.lt >= INTRO_HIT) this.drawImpact(ctx, sg.lt - INTRO_HIT);
    if (sg.kind === 'open') { // the words: this beat's slammed on big, the last one left behind as a ghost
      const W = INTRO_WORDS[Math.min(sg.i, 7)], P = sg.i > 0 && INTRO_WORDS[sg.i - 1], age = sg.lt - sg.i * IBEAT;
      if (P) introSlam(ctx, P[0], P[1] + (P[1] < UI_W / 2 ? -60 : 60), P[2] + (P[2] < 160 ? -40 : 50), P[3] * 0.45, 1, { col: rgba(W[6], 0.0), stroke: rgba(W[6], 0.35), lw: 2, rot: P[4], drift: 0, from: 1 });
      introSlam(ctx, W[0], W[1], W[2], W[3], age, { col: W[6], echo: [W[7], W[8]], stroke: W[6] === '#ffffff' ? '#0b0710' : '#ffffff', rot: W[4] });
    }
    if (sg.kind === 'boss' && sg.lt < ICUT) introSlam(ctx, sg.i ? 'HAS AN OWNER.' : 'EVERY KING', UI_W / 2 + (sg.i ? 60 : -60), 150, 84, sg.lt - 0.15, { col: '#ffffff', echo: [def.color || '#ff3a2a', '#0b0710'], rot: sg.i ? 0.04 : -0.04 });
    if (this.kyoK >= 0 && this.kyoK < 1) this.drawKyoSlam(ctx, this.kyoK);
    if (card && card.abyss) this.drawAbyssCard(ctx, card.lt);
    else if (card) this.drawCard(ctx, card.def, card.lt, card.ci, card.boss);
    if (sg.kind === 'logo') this.drawLogo(ctx, sg.lt);
    ctx.restore();
    // letterbox, location tag and captions
    const bar = t < INTRO_LOGO ? 34 : Math.max(0, 34 - (t - INTRO_LOGO) * 60);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, UI_W, bar); ctx.fillRect(0, UI_H - bar, UI_W, bar);
    if (sg.kind !== 'logo' && stId) {
      const S2 = STAGES[stId], tagCol = sg.kind === 'open' ? '#ffc400' : sg.kind === 'abyss' ? '#5a9aff' : (def && def.color) || '#ffffff';
      const tag = sg.kind === 'open' ? 'MAGNA TOWER  •  FLOOR 88  •  03:12 AM' : sg.kind === 'abyss' ? '???  •  40 METRES UNDER MAGNA TOWER' : `${S2.name}  •  ${S2.sub.toUpperCase()}`;
      const al = sg.kind === 'open' ? clamp(t - 0.3, 0, 1) * clamp((INTRO_A - t) / 0.3, 0, 1) : clamp(((sg.kind === 'abyss' ? sg.lt : sg.lt) - 0.1) / 0.15, 0, 1);
      ctx.save(); ctx.globalAlpha = al; inkText(ctx, tag, UI_W - 14, 22, 9, tagCol, 'right', { lw: 3 }); ctx.restore();
    }
    for (const [a, b, txt] of INTRO_CAPTIONS) if (t >= a && t < b) {
      const n = Math.min(txt.length, Math.floor((t - a) * 48)), al = clamp((b - t) / 0.25, 0, 1);
      ctx.save(); ctx.globalAlpha = al; inkText(ctx, txt.slice(0, n), UI_W / 2, UI_H - 17, 14, sg.kind === 'abyss' ? '#9ae0ff' : '#ffffff', 'center', { lw: 3 }); ctx.restore();
    }
    if (t > 0.8) inkText(ctx, this.attract ? 'PRESS START' : 'ANY KEY TO SKIP', UI_W - 10, UI_H - 10, 8, '#a0a0b8', 'right', { lw: 2, italic: false, weight: 700 });
    if (silCol) this.sil(true, silCol);
    R.frame(this.scene, this.cam, time);
  }
  /** the panels: four slanted strips a bar, one slammed down (or up) every beat, each a black shape in its colour for a moment, then the fighter */
  drawPanels(sg) {
    const g = R.bgCtx, bar = sg.i >> 2, SL = 34, Wd = UI_W / 4;
    g.fillStyle = '#0b0710'; g.fillRect(0, 0, UI_W, UI_H);
    for (let slot = 0; slot <= (sg.i & 3); slot++) {
      const n = bar * 4 + slot, d = this.panels[n % this.panels.length]; if (!d) continue;
      const age = sg.pt - n * IBEAT, col = d.color || '#ffd23a', dy = (slot % 2 ? 1 : -1) * UI_H * (1 - easeOut(clamp(age / 0.12, 0, 1)));
      const x0 = slot * Wd - (slot === 0 ? SL + 4 : 0), x1 = (slot + 1) * Wd + (slot === 3 ? SL + 4 : 0), cx = (slot + 0.5) * Wd;
      const poly = [[x0 + SL, -4 + dy], [x1 + SL, -4 + dy], [x1 - SL, UI_H + 4 + dy], [x0 - SL, UI_H + 4 + dy]];
      g.save(); g.beginPath(); poly.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.clip();
      g.fillStyle = col; g.fillRect(-60, -60, UI_W + 120, UI_H + 120);
      g.globalAlpha = 0.3; g.drawImage(this.ht, cx - UI_W, UI_H * 0.42 - UI_H + dy); g.globalAlpha = 1;
      const art = this.panelArt(d), S = 250, shape = age < 0.17;
      g.drawImage(shape ? art.sil : art.img, cx - S / 2 + (slot % 2 ? 6 : -6), 70 + dy, S, S);
      if (age >= 0.17 && age < 0.24) { g.fillStyle = rgba('#ffffff', 0.7 * (1 - (age - 0.17) / 0.07)); g.fillRect(-60, -60, UI_W + 120, UI_H + 120); }   // the colour slams in
      g.restore();
      g.save(); g.strokeStyle = '#0b0710'; g.lineWidth = 5; g.beginPath(); g.moveTo(x1 + SL, -4 + dy); g.lineTo(x1 - SL, UI_H + 4 + dy); g.stroke(); g.restore();
      // the name up the strip, on its slant
      g.save(); g.translate(cx + Wd * 0.3, UI_H * 0.52 + dy); g.rotate(-Math.PI / 2 + Math.atan2(2 * SL, UI_H)); inkText(g, d.name, 0, 0, 26, shape ? '#0b0710' : '#ffffff', 'center', { lw: shape ? 0 : 5 }); g.restore();
    }
    const half = sg.i % 4 === 3 ? sg.lt - IBEAT * 0.5 : -1;
    if (half >= 0) introSlam(R.fgCtx, bar ? 'NO REFS.' : 'NO ROPES.', UI_W / 2, UI_H / 2 - 4, 110, half, { col: '#ffffff', echo: ['#ff3a2a', '#0b0710'], rot: bar ? 0.05 : -0.05 });
  }
  /** speed lines bursting out from the strike */
  drawLines(ctx, col) {
    const a = this.lines / 0.2; ctx.save(); ctx.globalAlpha = 0.7 * a; ctx.strokeStyle = col || '#ffffff';
    for (let i = 0; i < 28; i++) { const ang = i / 28 * TAU + i * 0.37, r0 = 90 + (i * 37) % 60, r1 = r0 + 60 + (i * 53) % 120; ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath(); ctx.moveTo(UI_W / 2 + Math.cos(ang) * r0, UI_H / 2 + Math.sin(ang) * r0 * 0.6); ctx.lineTo(UI_W / 2 + Math.cos(ang) * r1, UI_H / 2 + Math.sin(ang) * r1 * 0.6); ctx.stroke(); }
    ctx.restore();
  }
  /** the strike lands: two frames of an ink impact frame, then a comic sound word bursting off the fist */
  drawImpact(ctx, dt) {
    const I = this.imp, col = I.col;
    if (dt < 0) { // (the old one-frame impact flash: the silhouette freeze does this now)
      ctx.save(); ctx.fillStyle = rgba(col, 0.55); ctx.fillRect(0, 0, UI_W, UI_H); ctx.fillStyle = '#0b0710';
      for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + (i * 0.61) % 0.3, w = 0.05 + (i % 3) * 0.03, r0 = 26 + (i * 13) % 30;
        ctx.beginPath(); ctx.moveTo(I.x + Math.cos(a) * r0, I.y + Math.sin(a) * r0); ctx.lineTo(I.x + Math.cos(a - w) * 700, I.y + Math.sin(a - w) * 700); ctx.lineTo(I.x + Math.cos(a + w) * 700, I.y + Math.sin(a + w) * 700); ctx.fill(); }
      ctx.restore();
    }
    const k = clamp(dt / 0.08, 0, 1), out = clamp((dt - 0.5) / 0.2, 0, 1);
    if (out < 1) { // the starburst and the word
      ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(I.x, I.y); ctx.rotate(-0.12 + (I.i % 2) * 0.24); const r = 34 * (0.4 + 0.6 * easeOut(k));
      ctx.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, rr = i % 2 ? r * 0.5 : r * (1 + (i % 4 === 0 ? 0.35 : 0)); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); }
      ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#0b0710'; ctx.stroke(); ctx.restore();
      drawGraffiti(ctx, I.word, I.x, I.y - 2 - dt * 18, 30, { fill: ['#ffffff', col, shade(col, -0.4)], glow: col, rot: (I.i % 2 ? 0.12 : -0.12) }, dt < 0.08 ? 1.9 - k * 0.9 : 1, 1 - out);
    }
  }
  /** 狂, huge, slammed across the screen in burning blue while the camera is on his back */
  drawKyoSlam(ctx, k) {
    const pop = k < 0.12 ? 1.7 - easeOut(k / 0.12) * 0.7 : 1 + (k - 0.12) * 0.06, al = clamp(k / 0.06, 0, 1) * (1 - clamp((k - 0.8) / 0.2, 0, 1));
    const W = 210 * pop, H = 210 * pop, cx = UI_W / 2, cy = UI_H / 2 - 8;
    ctx.save(); ctx.globalAlpha = al * 0.9; ctx.globalCompositeOperation = 'lighter';
    drawKyo(ctx, (x, y) => [cx + (x - 0.5) * W, cy + (y - 0.5) * H], 13 * pop, [{ col: rgba('#1a4aff', 0.45), w: 2.4, blur: 28 }, { col: '#3a8aff', w: 1.25, blur: 12 }, { col: '#d8ecff', w: 0.45 }]);
    ctx.restore();
  }
  /** a slash of the next fighter's colour wiping across the cut */
  drawWipe(ctx, col, k, dir) {
    ctx.save(); ctx.globalAlpha = 0.9 * (1 - k); ctx.fillStyle = col || '#ffffff';
    const x = dir > 0 ? lerp(-200, UI_W + 200, k) : lerp(UI_W + 200, -200, k);
    ctx.beginPath(); ctx.moveTo(x - 60, 0); ctx.lineTo(x + 40, 0); ctx.lineTo(x - 40, UI_H); ctx.lineTo(x - 140, UI_H); ctx.fill(); ctx.restore();
  }
  /** fighter name card: color slash, slammed graffiti name, title + style */
  drawCard(ctx, def, lt, ci, boss) {
    const left = ci % 2 === 1, slide = easeOut(clamp(lt / 0.14, 0, 1)), out = clamp((lt - 0.88) / 0.12, 0, 1);
    const col = def.color || '#ffd23a';
    ctx.save();
    ctx.globalAlpha = (boss ? 0.6 : 0.85) * (1 - out);
    const bx = left ? -UI_W + slide * UI_W * 0.64 : UI_W - slide * UI_W * 0.64;
    ctx.fillStyle = boss ? '#0b0710' : col; ctx.beginPath(); ctx.moveTo(bx + (left ? UI_W - 120 : 120), 196); ctx.lineTo(bx + (left ? UI_W - 60 : 60), 300); ctx.lineTo(bx + (left ? 0 : UI_W), 300); ctx.lineTo(bx + (left ? 0 : UI_W), 196); ctx.fill();
    ctx.fillStyle = boss ? col : '#0b0710'; ctx.fillRect(left ? 0 : UI_W - slide * UI_W * 0.64, 290, slide * UI_W * 0.64, 4);
    ctx.restore();
    const nx = left ? 40 : UI_W - 40, al = left ? 'left' : 'right';
    const pop = lt < 0.1 ? 1.6 - lt / 0.1 * 0.6 : 1;
    drawGraffiti(ctx, def.name, nx + (left ? 120 : -120), 236, 54, { fill: ['#ffffff', col, shade(col, -0.4)], glow: col, drips: true }, pop, clamp(lt / 0.07, 0, 1) * (1 - out));
    ctx.save(); ctx.globalAlpha = clamp((lt - 0.12) / 0.1, 0, 1) * (1 - out);
    inkText(ctx, (def.title || '').toUpperCase(), nx, 274, 13, boss ? col : '#ffffff', al, { lw: 3 });
    inkText(ctx, (STYLE_NAMES[def.style] || '') + '  •  ' + (def.origin || ''), nx, 288, 9, boss ? '#d0d0e0' : '#0b0710', al, { lw: 0, italic: false, weight: 700 });
    ctx.restore();
    if (lt < 0.08) { ctx.fillStyle = rgba(col, 0.35 * (1 - lt / 0.08)); ctx.fillRect(0, 0, UI_W, UI_H); }
  }
  /** the last boss gets his name in cold blue across the middle, and nothing else */
  drawAbyssCard(ctx, lt) {
    const k = clamp(lt / 0.12, 0, 1), out = clamp((lt - 0.9) / 0.1, 0, 1);
    ctx.save(); ctx.globalAlpha = 0.55 * k * (1 - out); ctx.fillStyle = '#02040c'; ctx.fillRect(0, 196, UI_W, 92); ctx.fillStyle = '#2a6aff'; ctx.fillRect(0, 196, UI_W, 2); ctx.fillRect(0, 286, UI_W, 2); ctx.restore();
    drawGraffiti(ctx, 'ZORAKU', UI_W / 2, 236, 60, { fill: ['#ffffff', '#7ac8ff', '#1a3aff'], glow: '#2a6aff', drips: true }, lt < 0.1 ? 1.8 - lt / 0.1 * 0.8 : 1, k * (1 - out));
    ctx.save(); ctx.globalAlpha = clamp((lt - 0.15) / 0.12, 0, 1) * (1 - out);
    inkText(ctx, 'THE ABYSS', UI_W / 2, 276, 13, '#9ae0ff', 'center', { lw: 3 }); ctx.restore();
  }
  /** CONCRETE / KINGS smashed into a wall: cracks spread from each impact, chunks of concrete fly, paint drips */
  drawLogo(ctx, lt) {
    for (const d of this.drops) { ctx.fillStyle = rgba(d.c, 0.55 * clamp(lt - 0.6, 0, 1)); ctx.fillRect(d.x, d.y, d.r, d.r * 3); }
    this.posters.forEach((p, i) => { // fight posters slapped up along the top and bottom of the wall, one every few frames, framing the logo
      const t0 = 1.0 + i * 0.07, k = clamp((lt - t0) / 0.08, 0, 1); if (k <= 0) return;
      const row = i % 2, col2 = (i >> 1), x = 36 + col2 * 63 + (row ? 31 : 0), y = row ? UI_H - 40 : 40, sc = 1.25 - easeOut(k) * 0.25;
      ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.scale(sc, sc); ctx.globalAlpha = k * 0.92;
      ctx.fillStyle = '#ece6d8'; ctx.fillRect(-31, -31, 62, 62); ctx.drawImage(p.img, -28, -28, 56, 48);
      ctx.fillStyle = '#0b0710'; ctx.fillRect(-28, 20, 56, 9); inkText(ctx, p.def.name, 0, 28, 7, p.def.color || '#ffffff', 'center', { lw: 0, italic: false, weight: 800 });
      ctx.fillStyle = rgba('#000000', 0.25); ctx.fillRect(-31, -31, 62, 62);
      ctx.fillStyle = rgba('#f4f0e0', 0.8); ctx.fillRect(-36, -34, 14, 5); ctx.fillRect(22, 28, 14, 5);   // tape on the corners
      ctx.restore();
    });
    const crack = (cx, cy, k, seed, col) => { // jagged cracks radiating out of the impact, growing over a few frames
      if (k <= 0) return; const r = RNG(seed); ctx.save(); ctx.strokeStyle = col; ctx.lineCap = 'round';
      for (let i = 0; i < 11; i++) { let x = cx, y = cy, a = i / 11 * TAU + r() * 0.4; const len = (40 + r() * 90) * k; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x, y);
        for (let d = 0; d < len; d += 10) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 10; y += Math.sin(a) * 10 * 0.7; ctx.lineTo(x, y); ctx.lineWidth = Math.max(0.6, 2.4 - d / 40); } ctx.stroke(); }
      ctx.restore(); };
    const k1 = clamp((lt - 0.0) / 0.15, 0, 1), k2 = clamp((lt - 0.5) / 0.15, 0, 1);
    crack(UI_W / 2 - 40, 132, clamp((lt - 0.15) / 0.25, 0, 1), 7, 'rgba(8,6,12,0.85)');
    crack(UI_W / 2 + 90, 192, clamp((lt - 0.65) / 0.25, 0, 1), 19, 'rgba(8,6,20,0.85)');
    if (lt > 0.65) crack(UI_W / 2 + 90, 192, clamp((lt - 0.7) / 0.4, 0, 1) * 0.6, 23, rgba('#2a6aff', 0.6 * clamp(lt - 0.7, 0, 1)));
    if (k1 > 0) drawGraffiti(ctx, 'CONCRETE', UI_W / 2 - 40, 132, 64, { fill: ['#ffffff', '#ffe14a', '#ff7a1a'], glow: '#ff3fa4', drips: true }, 2.4 - easeOut(k1) * 1.4, k1);
    if (k2 > 0) drawGraffiti(ctx, 'KINGS', UI_W / 2 + 90, 192, 70, { fill: ['#ffffff', '#5affff', '#2a6aff'], glow: '#ffffff', drips: true, rot: -0.05 }, 2.4 - easeOut(k2) * 1.4, k2);
    for (const s of this.shards) { // flying chunks of the wall
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.globalAlpha = clamp(s.life * 2, 0, 1);
      ctx.fillStyle = s.col; ctx.strokeStyle = '#0b0710'; ctx.lineWidth = 1.2; ctx.beginPath(); s.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    const k3 = clamp((lt - 1.1) / 0.4, 0, 1);
    if (k3 > 0) { ctx.save(); ctx.globalAlpha = k3; inkText(ctx, 'UNDERGROUND FIGHTING CIRCUIT', UI_W / 2, 238, 12, '#ffd23a', 'center', { lw: 3 });
      inkText(ctx, `${ROSTER.length} FIGHTERS  •  ${STAGE_LIST.length} STAGES  •  NO RULES`, UI_W / 2, 256, 9, '#ffffff', 'center', { lw: 2, italic: false, weight: 700 }); ctx.restore(); }
    if (lt > 4.9) { ctx.fillStyle = rgba('#000000', clamp((lt - 4.9) / 0.9, 0, 1)); ctx.fillRect(0, 0, UI_W, UI_H); }
  }
}

/* ------------------------------------------------------------ title */
class TitleScene {
  constructor(fromIntro = false) { this.fromIntro = fromIntro; }
  enter() { this.t = 0; Music.play('title'); }
  update(ev) {
    this.t += 1 / 60;
    if (this.t > 0.25 && (ev.any.confirm || ev.any.start || ev.mouse.click)) { AudioSys.unlock(); Music.play('title'); SFX.play('select'); Game.go(new MainMenuScene()); return; }
    // arcade attract loop: replay the intro if nobody touches anything
    if (this.t > 32 && AudioSys.ok) Game.go(new IntroScene(true));
  }
  render(time) {
    const S = menuShowcase(); S.update(this.t);
    R.bgCtx.clearRect(0, 0, UI_W, UI_H);
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    // dark vignette band
    const g = ctx.createLinearGradient(0, 0, 0, UI_H); g.addColorStop(0, 'rgba(8,4,12,0.75)'); g.addColorStop(0.5, 'rgba(8,4,12,0.15)'); g.addColorStop(1, 'rgba(8,4,12,0.8)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, UI_W, UI_H);
    const k = easeOut(clamp(this.t / 0.8, 0, 1));
    drawGraffiti(ctx, 'CONCRETE', UI_W / 2 - 40, 92, 64, { fill: ['#ffffff', '#ffe14a', '#ff7a1a'], glow: '#ff3fa4', drips: true }, 0.6 + k * 0.4, k);
    drawGraffiti(ctx, 'KINGS', UI_W / 2 + 90, 150, 70, { fill: ['#ffffff', '#5affff', '#2a6aff'], glow: '#ffffff', drips: true, rot: -0.05 }, 0.6 + k * 0.4, k);
    inkText(ctx, 'UNDERGROUND FIGHTING CIRCUIT', UI_W / 2, 196, 12, '#ffd23a', 'center', { lw: 3 });
    if ((this.t * 2 | 0) % 2 === 0) inkText(ctx, 'PRESS START  •  CLICK  •  ENTER', UI_W / 2, 300, 14, '#ffffff', 'center', { lw: 4 });
    inkText(ctx, 'PSX-style 3D fighting prototype  —  all art, music and sound generated in code', UI_W / 2, 344, 8, '#a0a0b8', 'center', { lw: 2, italic: false, weight: 700 });
    if (this.fromIntro && this.t < 0.6) { ctx.fillStyle = rgba('#000000', 1 - this.t / 0.6); ctx.fillRect(0, 0, UI_W, UI_H); }
    S.render(time);
  }
}

/* ------------------------------------------------------------ main menu */
const MAIN_ITEMS = [
  { id: 'arcade', label: 'ARCADE', desc: '10 levels: rivals, a bonus round, your shadow, the Enforcer and the Black Sun. No continues = two secret bosses.' },
  { id: 'survival', label: 'SURVIVAL', desc: 'Endless fights. Health carries over with a small heal. How long can you last?' },
  { id: 'timeattack', label: 'TIME ATTACK', desc: 'Six one-round fights against the clock. Losing costs a 10 second penalty.' },
  { id: 'team', label: 'TEAM BATTLE', desc: 'Pick three fighters. 3 vs 3 elimination: the winner stays in with their health.' },
  { id: 'versus', label: 'VERSUS CPU', desc: 'One match against a CPU fighter of your choice.' },
  { id: 'versus2', label: 'VERSUS 2P', desc: 'Local head-to-head. P1: WASD + UIO/JKL   P2: Arrows + Numpad 7-9 / 4-6.' },
  { id: 'online', label: 'ONLINE', desc: 'Fight people who have this game open right now: host a match with a code, or join one.' },
  { id: 'training', label: 'TRAINING', desc: 'Hitboxes, frame data, dummy settings and infinite meter.' },
  { id: 'create', label: 'CREATE-A-FIGHTER', desc: 'Build a fighter from scratch: body, face, hair, outfits, moveset and combos.' },
  { id: 'options', label: 'OPTIONS', desc: 'Difficulty, rounds, timer, audio, CRT / dither / jitter visuals.' },
  { id: 'controls', label: 'HOW TO PLAY', desc: 'Controls, key remapping, parry, EX, Super Arts and Ultimates.' },
];
class MainMenuScene {
  constructor(sel = 0) { this.sel = sel; this.t = 0; }
  enter() { Music.play('title'); Net.prewarm(); }
  update(ev) {
    this.t += 1 / 60;
    const r = UI.list(ev, MAIN_ITEMS.length, this.sel, i => [40, 52 + i * 23, 230, 20]);
    this.sel = r.sel;
    if (r.back) { SFX.play('cancel'); Game.go(new TitleScene()); return; }
    if (r.act) {
      SFX.play('confirm');
      const id = MAIN_ITEMS[this.sel].id;
      if (['arcade', 'survival', 'timeattack', 'team'].includes(id)) Game.go(new SelectScene(id));
      else if (id === 'versus') Game.go(new SelectScene('versus'));
      else if (id === 'versus2') Game.go(new SelectScene('versus2'));
      else if (id === 'online') Game.go(new OnlineScene());
      else if (id === 'training') Game.go(new SelectScene('training'));
      else if (id === 'create') Game.go(new CreateScene());
      else if (id === 'options') Game.go(new OptionsScene());
      else if (id === 'controls') Game.go(new HowToScene());
    }
  }
  render(time) {
    const S = menuShowcase(); S.update(Game.t);
    R.bgCtx.clearRect(0, 0, UI_W, UI_H);
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    const g = ctx.createLinearGradient(0, 0, UI_W, 0); g.addColorStop(0, 'rgba(8,4,12,0.85)'); g.addColorStop(0.55, 'rgba(8,4,12,0.2)'); g.addColorStop(1, 'rgba(8,4,12,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, UI_W, UI_H);
    drawGraffiti(ctx, 'CONCRETE KINGS', 150, 36, 28, { fill: ['#ffffff', '#ffe14a', '#ff7a1a'], drips: false });
    MAIN_ITEMS.forEach((it, i) => {
      const y = 52 + i * 23, sel = i === this.sel;
      const x = 40 + (sel ? 10 + Math.sin(this.t * 6) * 2 : 0);
      UI.plate(ctx, x, y, 230, 20, sel ? '#ff3fa4' : 'rgba(30,24,44,0.92)', { slant: 9 });
      inkText(ctx, it.label, x + 18, y + 10, sel ? 15 : 13, sel ? '#ffffff' : '#c8c8d8', 'left', { lw: 3 });
      if (['online', 'arcade'].includes(it.id)) inkText(ctx, 'NEW', x + 222, y + 10, 8, '#5affff', 'right', { lw: 2 });
      if (sel) drawGraffiti(ctx, '▶', x - 14, y + 10, 14, { fill: ['#ffd23a', '#ff7a1a'], drips: false });
    });
    UI.plate(ctx, 30, UI_H - 46, 580, 28, 'rgba(11,7,16,0.9)', { slant: 8 });
    inkText(ctx, MAIN_ITEMS[this.sel].desc, 46, UI_H - 32, 10, '#ffffff', 'left', { lw: 0, italic: false, weight: 700, family: 'Verdana, sans-serif' });
    const cs = loadCustoms().length;
    inkText(ctx, `${ROSTER.length} FIGHTERS • ${cs} CUSTOM • ${STAGE_LIST.length} STAGES`, UI_W - 12, 18, 9, '#ffd23a', 'right', { lw: 2 });
    S.render(time);
  }
}

/* ------------------------------------------------------------ character select */
const RANDOM_DEF = { id: 'random', name: 'RANDOM', random: true };
const SOLO_MODES = ['arcade', 'survival', 'timeattack', 'team'];
const MODE_LABELS = { arcade: 'ARCADE', versus: 'VERSUS CPU', versus2: 'VERSUS 2P', training: 'TRAINING', survival: 'SURVIVAL', timeattack: 'TIME ATTACK', team: 'TEAM BATTLE • PICK 3', online: 'ONLINE' };
class SelectScene {
  constructor(mode, o = {}) {
    this.mode = mode; this.t = 0; this.o = o;
    this.defs = allFighters(true);
    if (SOLO_MODES.includes(mode)) this.defs = this.defs.filter(d => !d.boss);
    if (mode === 'online') { this.net = o.net; this.netN = o.n || 1; this.defs = ROSTER.slice(); }   // custom fighters stay on this machine
    this.team = [];
    this.cells = this.defs.concat([RANDOM_DEF]);
    this.cols = Math.min(11, Math.max(7, Math.ceil(this.cells.length / 2)));
    const two = mode === 'versus2' || mode === 'online', online = mode === 'online';
    const mk = (i, ctrl, cpu) => ({ cursor: Math.min(i, this.cells.length - 1), phase: 'char', costume: 0, palette: 0, modern: Options.control[i] === 'modern', ctrl, cpu, def: null, lookSel: 0 });
    this.slots = [mk(0, two && !online ? 'p1' : 'any', false)];
    if (!SOLO_MODES.includes(mode)) this.slots.push(mk(1, online ? 'net' : two ? 'p2' : 'any', !two));
    if (online) this.slots[1].remote = true;   // mirrored from the other player's presence
    if (o.preset != null) { const idx = this.cells.findIndex(c => c.id === o.preset); if (idx >= 0) this.slots[0].cursor = idx; }
    this.active = 0;           // for sequential (1-player) selection
    this.sequential = !two;
    this.phase = 'select'; this.stageIdx = 0;
    // 3D preview
    this.scene3 = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 50); this.cam.position.set(0, 1.05, 5.6); this.cam.lookAt(0, 0.98, 0);
    this.previews = [null, null]; this.cache = new Map();
    // zoom: 0 = both fighters full body, 1 = upper body, 2 = face of the focused fighter
    this.zoomT = 0; this.zoomZ = 0; this.zHover = null; this.zoomFocus = 0; this.camUp = null; this.camFace = null; this.slideX = [-0.62, 0.62];
    this.shadows = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.5), psxMat({ map: FXTex.shadow, transparent: true, unlit: true, tint: '#000', opacity: 0.6 })); m.rotation.x = -Math.PI / 2; this.scene3.add(m); return m; });
  }
  enter() { Music.play('select'); }
  exit() { for (const [, p] of this.cache) { p.fm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); p.fm.tex.dispose(); } this.cache.clear(); }
  hovered(s) { return this.cells[s.cursor]; }
  previewFor(i, def, costume, palette) {
    if (!def || def.random) { if (this.previews[i]) { this.scene3.remove(this.previews[i].h); this.previews[i] = null; } return; }
    const key = def.id + ':' + costume + ':' + palette;
    let p = this.cache.get(key);
    if (!p) {
      const look = fighterLook(def, costume, palette);
      const fm = buildFighterModel(look.spec, look.colors, 21 + palette);
      const h = new THREE.Group(); h.add(fm.root); fm.root.rotation.y = YAW + 0.25;
      p = { fm, h, def, P: Pose.make(), key, t0: Game.t };
      this.cache.set(key, p);
      if (this.cache.size > 24) { const k0 = this.cache.keys().next().value; const old = this.cache.get(k0); if (old !== this.previews[0] && old !== this.previews[1]) { old.fm.tex.dispose(); this.cache.delete(k0); } }
    }
    if (this.previews[i] !== p) {
      if (this.previews[i]) this.scene3.remove(this.previews[i].h);
      if (this.previews[1 - i] === p) { // same model both sides: clone not possible cheaply, rebuild
        const look = fighterLook(def, costume, palette); const fm = buildFighterModel(look.spec, look.colors, 31 + palette);
        const h = new THREE.Group(); h.add(fm.root); fm.root.rotation.y = YAW + 0.25; p = { fm, h, def, P: Pose.make(), key: key + 'b', t0: Game.t };
      }
      this.previews[i] = p; this.scene3.add(p.h); resetDangles(p.fm); p.t0 = Game.t;
    }
  }
  slotDone(s) { return s.phase === 'ready'; }
  /** online: publish our pick, mirror theirs into slot 2, and start once both are ready (the host deals the stage) */
  netUpdate(ev) {
    const m = this.net; m.poll();
    if (m.left) { Game.go(new OnlineNoticeScene('YOUR OPPONENT LEFT THE MATCH', m)); return true; }
    const s = this.slots[0], r = this.slots[1], cur = s.phase === 'char' ? this.hovered(s) : s.def;
    const sel = { n: this.netN, id: cur && !cur.random ? cur.id : 'random', ph: s.phase, c: s.costume, p: s.palette, m: !!s.modern };
    const key = JSON.stringify(sel);
    if (key !== this.selKey) { this.selKey = key; m.set({ sel, at: { s: 'select', n: this.netN } }); }
    const o = m.op && m.op.sel;
    if (o && o.n === this.netN) {
      const def = ROSTER_BY_ID[o.id] || null, ph = ['char', 'look', 'ready'].includes(o.ph) && def ? o.ph : 'char';
      const idx = def ? this.cells.indexOf(def) : this.cells.length - 1;
      if (idx >= 0) r.cursor = idx;
      if (ph !== 'char') { r.def = def; r.costume = clamp(o.c | 0, 0, def.costumes.length - 1); r.palette = clamp(o.p | 0, 0, def.palettes.length - 1); r.modern = !!o.m; }
      else r.def = null;
      if (ph !== r.phase) { if (ph === 'ready') SFX.play('confirm'); else if (ph === 'look' && r.phase === 'char') SFX.play('select'); r.phase = ph; }
    } else { r.phase = 'char'; r.def = null; }
    if (s.phase === 'ready' && r.phase === 'ready' && s.def && r.def) {
      if (m.host) {
        const p1 = { def: s.def, costume: s.costume, palette: s.palette, modern: s.modern };
        const p2 = { def: r.def, costume: r.costume, palette: r.palette, modern: r.modern };
        if (p1.def === p2.def && p1.costume === p2.costume && p1.palette === p2.palette) p2.palette = (p2.palette + 1) % p2.def.palettes.length;
        const pool = STAGE_LIST.filter(x => x !== 'eclipse' && x !== 'abyss'), home = [p1.def.stage, p2.def.stage].filter(x => STAGES[x]);
        const stage = home.length && Math.random() < 0.5 ? home[(Math.random() * home.length) | 0] : pool[(Math.random() * pool.length) | 0];
        m.start(m.postCfg(this.netN, p1, p2, stage));
        return true;
      }
      const c = m.remoteCfg();
      if (c && c.n === this.netN) { m.start(c); return true; }
    }
    return false;
  }
  update(ev) {
    this.t += 1 / 60;
    if (this.phase === 'stage') return this.updateStage(ev);
    if (this.net && this.netUpdate(ev)) return;
    const list = this.sequential ? [this.slots[this.active]] : this.slots;
    for (const s of list) if (!s.remote) this.updateSlot(s, ev, ev[s.ctrl] || ev.any);
    // mouse on grid (sequential / P1)
    const ms = this.sequential ? this.slots[this.active] : this.slots[0];
    if (ms && ms.phase === 'char') {
      for (let i = 0; i < this.cells.length; i++) { const r = this.cellRect(i); if (UI.hit(ev.mouse, ...r)) { if (ev.mouse.moved && ms.cursor !== i) { ms.cursor = i; SFX.play('move'); } if (ev.mouse.click) { ms.cursor = i; this.pickChar(ms); } } }
    } else if (ms && ms.phase === 'look' && ev.mouse.click) {
      const i = this.slots.indexOf(ms), px = i === 0 ? 24 : UI_W - 210, m = ev.mouse;
      if (UI.hit(m, ...this.okRect(i))) this.confirmLook(ms);
      else if (UI.hit(m, px, 190, 186, 14)) { ms.costume = (ms.costume + 1) % ms.def.costumes.length; SFX.play('spray'); }
      else if (UI.hit(m, px, 222, 186, 14) && !ms.cpu) { ms.modern = !ms.modern; SFX.play('move'); }
      else for (let k = 0, st = palStep(ms.def); k < ms.def.palettes.length; k++) if (UI.hit(m, px + 9 + k * st, 206, st - 2, 14)) { ms.palette = k; SFX.play('spray'); }
    }
    this.updateZoom(ev);
    if (UI.backButton(R.fgCtx, ev) && ev.mouse.click) this.back(this.sequential ? this.slots[this.active] : this.slots[0]);
    if (!this.net && this.slots.every(s => this.slotDone(s))) {
      if (this.mode === 'team') {
        const s = this.slots[0]; this.team.push({ def: s.def, costume: s.costume, palette: s.palette, modern: s.modern });
        if (this.team.length < 3) { s.phase = 'char'; s.def = null; Announcer.say(this.team.length === 1 ? 'Pick your second fighter' : 'Pick your anchor', { pitch: 0.6 }); }
        else Game.go(new TeamRun(this.team).next());
      } else if (this.mode === 'survival') { const s = this.slots[0]; Game.go(new SurvivalRun({ def: s.def, costume: s.costume, palette: s.palette, modern: s.modern }).next()); }
      else if (this.mode === 'timeattack') { const s = this.slots[0]; Game.go(new TimeAttackRun({ def: s.def, costume: s.costume, palette: s.palette, modern: s.modern }).next()); }
      else if (this.mode === 'arcade') this.startArcade();
      else { this.phase = 'stage'; const opp = this.slots[1].def; this.stageIdx = Math.max(0, STAGE_LIST.indexOf(opp.stage || 'alley')); SFX.play('confirm'); }
    }
  }
  back(s) {
    SFX.play('cancel');
    if (s.phase === 'look') { s.phase = 'char'; return; }
    if (s.phase === 'char') {
      if (this.mode === 'team' && this.team.length) { const p = this.team.pop(); s.def = p.def; s.costume = p.costume; s.palette = p.palette; s.phase = 'look'; return; }
      if (this.sequential && this.active > 0) { this.active--; this.slots[this.active].phase = 'look'; return; }
      if (this.net) { this.net.leave(); Game.go(new OnlineScene()); return; }
      Game.go(new MainMenuScene(0));
    }
  }
  updateSlot(s, ev, e) {
    const n = this.cells.length, cols = this.cols;
    if (s.phase === 'char') {
      if (e.left) { s.cursor = (s.cursor + n - 1) % n; SFX.play('move'); }
      if (e.right) { s.cursor = (s.cursor + 1) % n; SFX.play('move'); }
      const vert = dir => {   // jump to the nearest cell (by x) in the row above / below
        const row = Math.floor(s.cursor / cols) + dir, cx = this.cellRect(s.cursor)[0];
        if (row < 0 || row * cols >= n) return;
        let best = row * cols, bd = 1e9;
        for (let i = row * cols; i < Math.min(n, row * cols + cols); i++) { const d = Math.abs(this.cellRect(i)[0] - cx); if (d < bd) { bd = d; best = i; } }
        s.cursor = best; SFX.play('move');
      };
      if (e.up) vert(-1);
      if (e.down) vert(1);
      if (e.confirm) this.pickChar(s);
      else if (e.cancel) this.back(s);
    } else if (s.phase === 'look') {
      const d = s.def;
      if (e.left || e.right) { s.costume = (s.costume + 1) % d.costumes.length; SFX.play('spray'); }
      if (e.up) { s.palette = (s.palette + d.palettes.length - 1) % d.palettes.length; SFX.play('spray'); }
      if (e.down) { s.palette = (s.palette + 1) % d.palettes.length; SFX.play('spray'); }
      if (e.alt && !s.cpu) { s.modern = !s.modern; SFX.play('move'); }
      if (e.confirm) this.confirmLook(s);
      else if (e.cancel) this.back(s);
    } else if (s.phase === 'ready' && this.net && e.cancel) { s.phase = 'look'; SFX.play('cancel'); }
  }
  pickChar(s) {
    let d = this.cells[s.cursor];
    if (d.random) { const pool = this.defs.filter(x => !x.boss); d = pool[(Math.random() * pool.length) | 0]; }
    s.def = d; s.phase = 'look'; s.costume = 0;
    // avoid identical look in mirror matches
    const other = this.slots.find(o => o !== s && o.def === d && o.phase !== 'char');
    s.palette = other && other.palette === 0 ? 1 : 0;
    SFX.play('select'); Announcer.say(d.name, { hit: false, pitch: 0.6 });
  }
  confirmLook(s) {
    s.phase = 'ready'; SFX.play('confirm');
    const i = this.slots.indexOf(s);
    Options.control[i] = s.modern ? 'modern' : 'classic'; saveOptions();
    if (this.sequential && this.active < this.slots.length - 1) { this.active++; this.slots[this.active].phase = 'char'; }
  }
  updateStage(ev) {
    const e = ev.any;
    if (e.left) { this.stageIdx = (this.stageIdx + STAGE_LIST.length - 1) % STAGE_LIST.length; SFX.play('move'); this.stagePrev = null; }
    if (e.right) { this.stageIdx = (this.stageIdx + 1) % STAGE_LIST.length; SFX.play('move'); this.stagePrev = null; }
    if (ev.mouse.click && UI.hit(ev.mouse, 120, 300, 40, 30)) { this.stageIdx = (this.stageIdx + STAGE_LIST.length - 1) % STAGE_LIST.length; this.stagePrev = null; SFX.play('move'); }
    else if (ev.mouse.click && UI.hit(ev.mouse, 480, 300, 40, 30)) { this.stageIdx = (this.stageIdx + 1) % STAGE_LIST.length; this.stagePrev = null; SFX.play('move'); }
    else if (e.confirm || (ev.mouse.click && UI.hit(ev.mouse, 250, 296, 140, 34))) { SFX.play('select'); this.launch(); return; }
    if (e.cancel) { this.phase = 'select'; this.slots[this.slots.length - 1].phase = 'look'; if (this.sequential) this.active = this.slots.length - 1; SFX.play('cancel'); }
  }
  startArcade() {
    const s = this.slots[0];
    Game.go(new ArcadeRun({ def: s.def, costume: s.costume, palette: s.palette, modern: s.modern }).next());
  }
  launch() {
    const [a, b] = this.slots;
    const stage = STAGE_LIST[this.stageIdx];
    const cfg = {
      mode: this.mode === 'training' ? 'training' : 'versus', stage,
      p1: { def: a.def, costume: a.costume, palette: a.palette, modern: a.modern, cpu: false },
      p2: { def: b.def, costume: b.costume, palette: b.palette, modern: b.modern, cpu: this.mode !== 'versus2', level: Options.difficulty, bossAI: !!b.def.boss },
      music: STAGES[stage].music,
    };
    const again = () => Game.go(new SelectScene(this.mode, { preset: a.def.id }));
    if (this.mode === 'training') Game.go(new BattleScene(cfg, () => again()));
    else {
      const fight = () => new BattleScene(cfg, res => Game.go(new ResultScene(cfg, res, () => new VSScene(cfg, { label: 'REMATCH', next: fight }), again)));
      Game.go(new VSScene(cfg, { label: this.mode === 'versus2' ? 'P1 VS P2' : 'VERSUS', next: fight }));
    }
  }
  cellRect(i) {
    const cols = this.cols, w = 46, h = 46, gap = 4;
    const rows = Math.ceil(this.cells.length / cols);
    const row = Math.floor(i / cols), inRow = Math.min(cols, this.cells.length - row * cols);
    const x0 = UI_W / 2 - (inRow * (w + gap) - gap) / 2, y0 = UI_H - 12 - rows * (h + gap);
    return [x0 + (i % cols) * (w + gap), y0 + row * (h + gap), w, h];
  }
  /* ---------------- zoom on the 3D preview: + / - buttons, level pips, mouse wheel, +/- keys, RT / LT */
  zoomRects() {
    const x = UI_W - 124, y = 12;
    return { out: [x, y, 26, 20], in: [x + 82, y, 26, 20], pips: [0, 1, 2].map(i => [x + 29 + i * 14 + 2, y + 4, 14, 12]) };
  }
  zoomStep(d) {
    const cur = this.zoomT, nt = d > 0 ? Math.min(2, Math.floor(cur + 1e-3) + 1) : Math.max(0, Math.ceil(cur - 1e-3) - 1);
    if (nt === cur) return;
    this.zoomT = nt; SFX.play('move');
  }
  /** which slot's fighter the zoom frames: the one being picked, or (two players picking at once) whoever zoomed last */
  zoomSlot() { return this.sequential ? this.active : this.zoomFocus; }
  updateZoom(ev) {
    const m = ev.mouse, zr = this.zoomRects();
    this.zHover = UI.hit(m, ...zr.in) ? 'in' : UI.hit(m, ...zr.out) ? 'out' : null;
    const pip = zr.pips.findIndex(r => UI.hit(m, ...r));
    if (!this.sequential) {
      if (ev.p1.zoomIn || ev.p1.zoomOut) this.zoomFocus = 0;
      else if (ev.p2.zoomIn || ev.p2.zoomOut) this.zoomFocus = 1;
      else if (m.wheel) this.zoomFocus = m.x < UI_W / 2 ? 0 : 1;
    }
    if (m.click && this.zHover) this.zoomStep(this.zHover === 'in' ? 1 : -1);
    else if (m.click && pip >= 0 && pip !== this.zoomT) { this.zoomT = pip; SFX.play('move'); }
    if (ev.any.zoomIn) this.zoomStep(1);
    if (ev.any.zoomOut) this.zoomStep(-1);
    if (m.wheel) this.zoomT = clamp(this.zoomT - m.wheel * 0.25, 0, 2);
  }
  renderZoom(ctx) {
    const zr = this.zoomRects(), lv = Math.round(this.zoomT), names = ['FULL BODY', 'UPPER BODY', 'FACE'];
    inkText(ctx, 'ZOOM', zr.out[0] - 5, zr.out[1] + 10, 8, '#ffffff', 'right', { lw: 2, italic: false });
    const btn = (r, sign, on, hov) => {
      UI.plate(ctx, r[0], r[1], r[2], r[3], !on ? '#17121f' : hov ? '#ff3fa4' : '#2a2238', { slant: 4 });
      const cx = r[0] + r[2] / 2 - 1, cy = r[1] + r[3] / 2 - 2, col = on ? '#ffffff' : '#5a5468';
      ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round';
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + 4.5, cy + 4.5); ctx.lineTo(cx + 7.5, cy + 7.5); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillRect(cx - 3, cy - 1, 6, 2); if (sign > 0) ctx.fillRect(cx - 1, cy - 3, 2, 6);
      ctx.restore();
    };
    btn(zr.out, -1, this.zoomT > 0, this.zHover === 'out');
    btn(zr.in, 1, this.zoomT < 2, this.zHover === 'in');
    const py = zr.pips[0][1] + 6;
    ctx.fillStyle = '#0b0710'; ctx.fillRect(zr.pips[0][0] + 7, py - 1, 28, 2);
    zr.pips.forEach((r, i) => {
      const x = r[0] + 7, on = i === lv;
      ctx.fillStyle = '#0b0710'; ctx.fillRect(x - 4, py - 4, 8, 8);
      ctx.fillStyle = on ? '#ffd23a' : '#3a3050'; ctx.fillRect(x - 3, py - 3, 6, 6);
    });
    inkText(ctx, names[lv], zr.pips[1][0] + 7, zr.out[1] + 30, 7, '#ffd23a', 'center', { lw: 2, italic: false });
    inkText(ctx, 'WHEEL / + -', zr.out[0] - 5, zr.out[1] + 30, 7, '#9a9ab0', 'right', { lw: 2, italic: false });
  }
  okRect(i) { return i === 0 ? [34, 246, 110, 16] : [UI_W - 144, 246, 110, 16]; }
  render(time) {
    const bg = R.bgCtx, ctx = R.fgCtx;
    ctx.clearRect(0, 0, UI_W, UI_H);
    if (this.phase === 'stage') return this.renderStage(time);
    drawWallBG(bg, this.t, 'rgba(10,6,16,0.35)');
    // splash panels per slot (on the bg layer, behind the 3D preview)
    this.slots.forEach((s, i) => {
      const d = s.phase === 'char' ? this.hovered(s) : s.def;
      const L = i === 0;
      const showSlot = !this.sequential || i <= this.active || s.phase !== 'char';
      if (!showSlot) { this.previewFor(i, null); return; }
      this.drawSplash(bg, d, s, L);
      this.previewFor(i, d, s.phase === 'char' ? 0 : s.costume, s.phase === 'char' ? 0 : s.palette);
    });
    // header
    const label = this.net ? 'ONLINE • ' + Net.tag() + ' VS ' + this.net.oppTag() : MODE_LABELS[this.mode];
    if (this.mode === 'team') for (let k = 0; k < 3; k++) { // the team picked so far
      const x = UI_W - 134 + k * 40, y = 62, p = this.team[k];
      ctx.fillStyle = '#0b0710'; ctx.fillRect(x - 2, y - 2, 38, 38);
      if (p) ctx.drawImage(getPortrait(p.def.id + ':' + p.costume + ':' + p.palette, fighterLook(p.def, p.costume, p.palette), 46, 'neutral', 0, p.def.color), x, y, 34, 34);
      else { ctx.fillStyle = k === this.team.length ? '#3a2a4a' : '#1a1424'; ctx.fillRect(x, y, 34, 34); inkText(ctx, String(k + 1), x + 17, y + 17, 14, '#8a7aa0', 'center', { lw: 2 }); }
    }
    if (this.mode === 'team') inkText(ctx, 'YOUR TEAM', UI_W - 16, 54, 8, '#ffd23a', 'right', { lw: 2 });
    drawGraffiti(ctx, 'SELECT YOUR FIGHTER', UI_W / 2, 22, 22, { fill: ['#ffffff', '#ffe14a', '#ff7a1a'], drips: false });
    inkText(ctx, label, UI_W / 2, 44, 10, '#5affff', 'center', { lw: 3 });
    // grid
    this.cells.forEach((c, i) => {
      const [x, y, w, h] = this.cellRect(i);
      ctx.fillStyle = '#0b0710'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      if (c.random) { ctx.fillStyle = '#2a2238'; ctx.fillRect(x, y, w, h); drawGraffiti(ctx, '?', x + w / 2, y + h / 2, 30, { fill: ['#ffffff', '#ffd23a'], drips: false }); }
      else {
        const look = fighterLook(c, 0, 0);
        ctx.drawImage(getPortrait(c.id + ':0:0', look, 46, 'neutral', 0, c.color), x, y, w, h);
        if (c.boss) { ctx.strokeStyle = '#ff2a4a'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
        if (c.custom) inkText(ctx, 'CAF', x + w - 2, y + h - 5, 7, '#5affff', 'right', { lw: 2 });
      }
    });
    // cursors
    this.slots.forEach((s, i) => {
      if (s.phase !== 'char' || (this.sequential && i !== this.active)) return;
      const [x, y, w, h] = this.cellRect(s.cursor);
      const col = s.cpu ? '#9a9aa8' : i === 0 ? '#ff3a3a' : '#3a8cff', pulse = (Math.sin(this.t * 10) + 1) / 2;
      ctx.strokeStyle = col; ctx.lineWidth = 3 + pulse; ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
      UI.plate(ctx, x + (i ? w - 22 : -2), y - 14, 22, 10, col, { slant: 4 });
      inkText(ctx, s.cpu ? 'CPU' : this.net ? (s.remote ? 'OPP' : 'YOU') : (i ? '2P' : '1P'), x + (i ? w - 11 : 9) + 2, y - 9, 8, '#fff', 'center', { lw: 2 });
    });
    // per-slot info / look panel
    this.slots.forEach((s, i) => {
      const L = i === 0;
      if (this.sequential && i > this.active && s.phase === 'char') return;
      const d = s.phase === 'char' ? this.hovered(s) : s.def;
      const ax = L ? 16 : UI_W - 16, al = L ? 'left' : 'right';
      if (d && !d.random) {
        drawGraffiti(ctx, d.name, L ? 110 : UI_W - 110, 166, 34, { fill: ['#ffffff', d.color, shade(d.color, -0.3)], glow: d.color, drips: true }, 1, 1);
        inkText(ctx, (d.title || '').toUpperCase(), ax, 64, 10, '#ffd23a', al, { lw: 3 });
        inkText(ctx, STYLE_NAMES[d.style] || d.style, ax, 78, 9, '#ffffff', al, { lw: 2 });
        inkText(ctx, d.origin || '', ax, 90, 8, '#b0b0c8', al, { lw: 2, italic: false });
      } else if (d && d.random) drawGraffiti(ctx, 'RANDOM', L ? 110 : UI_W - 110, 166, 34, { fill: ['#ffffff', '#ffd23a'], drips: true });
      if (s.phase === 'look' || s.phase === 'ready') {
        const px = L ? 24 : UI_W - 210;
        UI.plate(ctx, px, 188, 186, 52, 'rgba(11,7,16,0.88)', { slant: 6 });
        const c = d.costumes[s.costume] || {};
        inkText(ctx, '◀ ' + (c.name || 'Costume ' + (s.costume + 1)).toUpperCase() + ' ▶', px + 10, 198, 10, '#ffffff', 'left', { lw: 2 });
        const keys = paletteKeys(d);
        for (let k = 0; k < d.palettes.length; k++) {
          const col = Object.assign({}, DEFAULT_COLORS, d.colors, d.palettes[k]);
          const st = palStep(d), sw = st - 4, sx = px + 10 + k * st, sy = 208, h1 = Math.ceil(sw / 2);
          ctx.fillStyle = '#0b0710'; ctx.fillRect(sx - 1, sy - 1, sw + 2, 12);
          ctx.fillStyle = col[keys[0]]; ctx.fillRect(sx, sy, h1, 10); ctx.fillStyle = col[keys[1]]; ctx.fillRect(sx + h1, sy, sw - h1, 10);
          if (k === s.palette) { ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 2; ctx.strokeRect(sx - 2, sy - 2, sw + 4, 14); }
        }
        if (s.remote) inkText(ctx, 'PLAYER: ' + this.net.oppTag(), px + 10, 230, 8, '#9ff0ff', 'left', { lw: 2, italic: false });
        else if (!s.cpu) inkText(ctx, 'CONTROLS: ' + (s.modern ? 'MODERN' : 'CLASSIC') + '  (HP / click to swap)', px + 10, 230, 8, s.modern ? '#ff9adf' : '#9ff0ff', 'left', { lw: 2, italic: false });
        else inkText(ctx, 'CPU LEVEL ' + Options.difficulty, px + 10, 230, 8, '#c0c0c0', 'left', { lw: 2 });
        if (s.phase === 'ready') drawGraffiti(ctx, 'READY!', px + 93, 214, 26, { fill: ['#ffffff', '#7cff4a'], drips: false, rot: -0.08 });
        else if (!s.remote && (!this.sequential || i === this.active)) {
          const r = this.okRect(i), hov = UI.hit(MenuInput.mouse, ...r);
          UI.plate(ctx, r[0], r[1], r[2], r[3], hov ? '#ffd23a' : '#ff3fa4', { slant: 6 });
          inkText(ctx, 'READY ▶', r[0] + r[2] / 2 + 2, r[1] + 8, 10, hov ? '#0b0710' : '#ffffff', 'center', { lw: hov ? 0 : 2 });
        }
      }
    });
    // hint bar
    const s = this.sequential ? this.slots[this.active] : null;
    let hint = 'ARROWS/WASD move • CONFIRM select • CANCEL back';
    if (s && s.phase === 'look') hint = '◀▶ costume • ▲▼ color • HP classic/modern • CONFIRM ready';
    if (s && s.cpu && s.phase === 'char') hint = 'Choose your opponent';
    if (this.net) {
      const a = this.slots[0], b = this.slots[1], ping = this.net.rtt ? '  •  PING ' + Math.round(this.net.rtt) + 'ms' : '';
      if (a.phase === 'look') hint = '◀▶ costume • ▲▼ color • HP classic/modern • CONFIRM ready';
      if (a.phase === 'ready') hint = b.phase === 'ready' ? 'STARTING...' : 'WAITING FOR ' + this.net.oppTag() + '...  (CANCEL to change)';
      hint += ping;
    }
    inkText(ctx, hint, UI_W / 2, 56, 8, '#c8c8d8', 'center', { lw: 2, italic: false });
    this.renderZoom(ctx);
    UI.backButton(ctx, null);
    // 3D previews. Zooming slides the framed fighter to the middle and the other one off its side,
    // and turns the framed fighter toward the camera for the close-ups.
    this.zoomZ += (this.zoomT - this.zoomZ) * 0.16;
    if (Math.abs(this.zoomT - this.zoomZ) < 1e-3) this.zoomZ = this.zoomT;
    const z = this.zoomZ, ez = k => k * k * (3 - 2 * k), k1 = ez(Math.min(1, z)), k2 = ez(clamp(z - 1, 0, 1)), focus = this.zoomSlot();
    for (let i = 0; i < 2; i++) {
      const p = this.previews[i], L = i === 0, base = L ? -0.62 : 0.62;
      const goal = base + ((i === focus ? 0 : L ? -2.6 : 2.6) - base) * k1;
      this.slideX[i] += (goal - this.slideX[i]) * 0.14;
      if (!p) { this.shadows[i].visible = false; continue; }
      const x = this.slideX[i];
      p.h.position.set(x, 0, 0); p.h.scale.x = L ? 1 : -1;
      p.fm.root.rotation.y = YAW + 0.25 + (i === focus ? (0.55 - YAW - 0.25) * (0.3 * k1 + 0.7 * k2) : 0);
      const s = this.slots[i], ready = s && s.phase === 'ready';
      if (ready) { P_from(p.P, Pose.from(WIN_POSES[p.def.style][0], stanceBase(p.def.style))); Pose.add(p.P, 'chest', Math.sin(Game.t * 2) * 2, 0, 0); }
      else poseIdle(p.P, p.def.style, (Game.t - p.t0) * 60);
      solveLegIK(p.P, p.fm.dims); p.fm.applyPose(p.P);
      p.h.updateMatrixWorld(true); updateDangles(p.fm, null);
      this.shadows[i].visible = true; this.shadows[i].position.set(x, 0.01, 0.1);
    }
    // camera: at zoom 0 exactly the classic two-fighter framing; then waist up and face of the framed fighter,
    // whose head and chest are tracked softly so the idle bob and a newly hovered fighter glide into place
    const fp = this.previews[focus];
    if (fp) {
      const D = fp.fm.dims, S = (D.H || 1) * (fp.fm.root.scale.y || 1), hd = D.hd || 1, J = fp.fm.J;
      const hp = J.head.getWorldPosition(new THREE.Vector3()), sp = J.spine.getWorldPosition(new THREE.Vector3()), top = hp.y + 0.27 * hd * S;
      const upNow = new THREE.Vector3((hp.x + sp.x) / 2, (sp.y + top) / 2 + 0.04 * S, (hp.z + sp.z) / 2);
      const faceNow = new THREE.Vector3(hp.x, hp.y + 0.11 * hd * S, hp.z);
      const dU = (D.abd + D.chestH + D.neckH + 0.3 * hd + 0.05) * S * 4.0, dF = 0.27 * hd * S * 6.8;
      if (!this.camUp) { this.camUp = upNow; this.camFace = faceNow; this.dU = dU; this.dF = dF; }
      this.camUp.lerp(upNow, 0.12); this.camFace.lerp(faceNow, 0.12); this.dU += (dU - this.dU) * 0.12; this.dF += (dF - this.dF) * 0.12;
    }
    const d0 = 5.6; let T = new THREE.Vector3(0, 0.98, 0), dist = d0;
    if (this.camUp && z > 0) {
      if (z <= 1) { T.lerp(this.camUp, k1); dist = d0 * Math.pow(this.dU / d0, k1); }
      else { T = this.camUp.clone().lerp(this.camFace, k2); dist = this.dU * Math.pow(this.dF / this.dU, k2); }
    }
    // the framed point sits in the window between the header and the grid, a little above screen centre
    const lift = this.camUp ? 0.045 * k1 : 0;
    this.cam.position.set(T.x, T.y + 0.0125 * dist, T.z + dist); this.cam.lookAt(T.x, T.y - lift * dist, T.z);
    PSXU.uDarken.value = 0;
    PSXU.uLightDir.value.set(0.4, 0.8, 0.6).normalize(); PSXU.uLightCol.value.set('#d8d0c8'); PSXU.uAmbient.value.set('#5a4a6a'); PSXU.uRimCol.value.set('#ff6a9a').multiplyScalar(0.6);
    PSXU.uFogNear.value = 50; PSXU.uFogFar.value = 100;
    R.frame(this.scene3, this.cam, time);
  }
  drawSplash(ctx, d, s, L) {
    const x0 = L ? 0 : UI_W - 250;
    ctx.save();
    ctx.beginPath();
    if (L) { ctx.moveTo(0, 54); ctx.lineTo(250, 54); ctx.lineTo(214, 250); ctx.lineTo(0, 250); }
    else { ctx.moveTo(UI_W, 54); ctx.lineTo(UI_W - 250, 54); ctx.lineTo(UI_W - 214, 250); ctx.lineTo(UI_W, 250); }
    ctx.closePath();
    ctx.fillStyle = '#0b0710'; ctx.fill();
    ctx.clip();
    if (d && !d.random) {
      const look = fighterLook(d, s.phase === 'char' ? 0 : s.costume, s.phase === 'char' ? 0 : s.palette);
      const key = d.id + ':' + (s.phase === 'char' ? 0 : s.costume) + ':' + (s.phase === 'char' ? 0 : s.palette);
      const por = getPortrait(key, look, 200, s.phase === 'ready' ? 'win' : 'neutral', 0, d.color);
      ctx.globalAlpha = 0.9;
      if (L) ctx.drawImage(por, x0 - 10, 50, 220, 220);
      else { ctx.translate(UI_W + 10, 50); ctx.scale(-1, 1); ctx.drawImage(por, 0, 0, 220, 220); }
    } else { ctx.fillStyle = '#2a2238'; ctx.fillRect(x0, 54, 250, 200); }
    ctx.restore();
  }
  renderStage(time) {
    const id = STAGE_LIST[this.stageIdx];
    if (!this.stagePrev || this.stagePrev.id !== id) {
      if (this.stagePrev) this.stagePrev.dispose();
      const sc = new THREE.Scene(), st = buildStage(id); sc.add(st.group);
      const cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 150);
      this.stagePrev = { id, sc, st, cam, dispose() { sc.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } };
    }
    const P = this.stagePrev, def = STAGES[id];
    applyStageLight(def);
    P.st.update(this.t);
    const a = Math.sin(this.t * 0.4) * 0.35;
    P.cam.position.set(Math.sin(a) * 7, 1.8, Math.cos(a) * 7); P.cam.lookAt(0, 1.4, -2);
    R.bgCtx.clearRect(0, 0, UI_W, UI_H);
    const ctx = R.fgCtx;
    drawGraffiti(ctx, 'SELECT STAGE', UI_W / 2, 28, 24, { fill: ['#ffffff', '#5affff'], drips: false });
    UI.plate(ctx, 150, 250, 340, 40, 'rgba(11,7,16,0.85)', { slant: 10 });
    drawGraffiti(ctx, def.name, UI_W / 2, 264, 20, { fill: ['#ffffff', '#ffd23a'], drips: false });
    inkText(ctx, def.sub, UI_W / 2, 282, 9, '#d0d0e0', 'center', { lw: 2 });
    drawGraffiti(ctx, '◀', 140, 315, 26, { fill: ['#ffffff', '#ff3fa4'], drips: false });
    drawGraffiti(ctx, '▶', 500, 315, 26, { fill: ['#ffffff', '#ff3fa4'], drips: false });
    UI.plate(ctx, 250, 300, 140, 26, '#ff3fa4', { slant: 8 });
    inkText(ctx, 'FIGHT HERE', 324, 313, 13, '#ffffff', 'center', { lw: 3 });
    inkText(ctx, (this.stageIdx + 1) + ' / ' + STAGE_LIST.length, UI_W / 2, 344, 9, '#c0c0d0', 'center', { lw: 2 });
    R.frame(P.sc, P.cam, time);
  }
}
function P_from(out, P) { out.set(P); return out; }
/** swatch spacing so every palette fits the 186px look plate */
const palStep = d => Math.min(21, Math.floor(170 / Math.max(1, d.palettes.length)));
/** the two colour slots that vary most across a fighter's palettes (for swatches) */
function paletteKeys(d) {
  if (d._palKeys) return d._palKeys;
  const n = {}; for (const p of d.palettes) for (const k in p) n[k] = (n[k] || 0) + 1;
  const ks = Object.keys(n).sort((a, b) => n[b] - n[a]);
  return (d._palKeys = [ks[0] || 'primary', ks[1] || 'accent']);
}

/* ------------------------------------------------------------ VS splash */
class VSScene {
  constructor(cfg, o = {}) { this.cfg = cfg; this.o = o; this.t = 0; }
  enter() { Music.play('vs'); SFX.play('select'); }
  update(ev) {
    this.t++;
    if (this.t === 40) Announcer.say(this.cfg.p1.def.name + ' versus ' + this.cfg.p2.def.name, { hit: true, pitch: 0.5 });
    if (this.t > 210 || (this.t > 30 && (ev.any.confirm || ev.any.start || ev.mouse.click))) Game.go(this.o.next());
  }
  render(time) {
    const ctx = R.fgCtx, bg = R.bgCtx, t = this.t;
    ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(bg, t / 60, 'rgba(10,6,16,0.5)');
    const k = easeOut(clamp(t / 20, 0, 1));
    [this.cfg.p1, this.cfg.p2].forEach((p, i) => {
      const L = i === 0, d = p.def, look = fighterLook(d, p.costume, p.palette);
      const por = getPortrait(d.id + ':' + p.costume + ':' + p.palette, look, 200, 'shout', 0, d.color);
      ctx.save(); ctx.beginPath();
      if (L) { ctx.moveTo(0, 0); ctx.lineTo(360 - (1 - k) * 380, 0); ctx.lineTo(280 - (1 - k) * 380, UI_H); ctx.lineTo(0, UI_H); }
      else { ctx.moveTo(UI_W, 0); ctx.lineTo(360 + (1 - k) * 380, 0); ctx.lineTo(280 + (1 - k) * 380, UI_H); ctx.lineTo(UI_W, UI_H); }
      ctx.closePath(); ctx.fillStyle = shade(d.color, -0.55); ctx.fill(); ctx.clip();
      const drift = (t * 0.15);
      if (L) ctx.drawImage(por, -30 - (1 - k) * 300 + drift, 20, 330, 330);
      else { ctx.translate(UI_W + 30 + (1 - k) * 300 - drift, 20); ctx.scale(-1, 1); ctx.drawImage(por, 0, 0, 330, 330); }
      ctx.restore();
      drawGraffiti(ctx, d.name, L ? 150 : UI_W - 150, L ? 300 : 60, 40, { fill: ['#ffffff', d.color], glow: d.color, drips: true }, 1, k);
      inkText(ctx, (d.title || '').toUpperCase(), L ? 150 : UI_W - 150, L ? 334 : 94, 10, '#ffffff', 'center', { lw: 3 });
    });
    ctx.fillStyle = '#0b0710'; ctx.beginPath(); ctx.moveTo(352, 0); ctx.lineTo(368, 0); ctx.lineTo(288, UI_H); ctx.lineTo(272, UI_H); ctx.fill();
    const vk = t < 18 ? 0 : easeOut(clamp((t - 18) / 10, 0, 1));
    drawGraffiti(ctx, 'VS', 322, 180, 90, { fill: ['#ffffff', '#ffe14a', '#ff3a1a'], glow: '#ffffff', drips: true }, 2.4 - vk * 1.4, vk);
    if (this.o.label) inkText(ctx, this.o.label, 322, 250, 12, '#5affff', 'center', { lw: 3 });
    inkText(ctx, STAGES[this.cfg.stage].name, 322, 266, 9, '#ffd23a', 'center', { lw: 2 });
    R.frame(null, null, time);
  }
}

/* ------------------------------------------------------------ battle wrapper */
class BattleScene {
  constructor(cfg, onEnd) { this.cfg = Object.assign({}, cfg); this.onEndCb = onEnd; }
  enter() {
    R.bgCtx.clearRect(0, 0, UI_W, UI_H);
    this.cfg.onEnd = res => { this.done = res; };
    this.B = new Battle(this.cfg);
  }
  exit() { if (this.B) this.B.dispose(); }
  update(ev) {
    this.B.update();
    if (this.done) {
      const res = this.done; this.done = null;
      if (res.quit) { Game.go(new MainMenuScene(0)); return; }
      if (this.onEndCb) this.onEndCb(res); else Game.go(new MainMenuScene(0));
    }
  }
  render(time) { this.B.render(time); }
}

/* ------------------------------------------------------------ versus results */
class ResultScene {
  constructor(cfg, res, rematch, reselect) { this.cfg = cfg; this.res = res; this.rematch = rematch; this.reselect = reselect; this.sel = 0; this.t = 0; }
  enter() { Music.play('select'); }
  update(ev) {
    this.t++;
    const items = ['REMATCH', 'CHARACTER SELECT', 'MAIN MENU'];
    const r = UI.list(ev, items.length, this.sel, i => [220, 210 + i * 30, 200, 24]);
    this.sel = r.sel;
    if (r.act) { SFX.play('confirm'); if (this.sel === 0) Game.go(this.rematch()); else if (this.sel === 1) this.reselect(); else Game.go(new MainMenuScene(0)); }
    if (r.back) { SFX.play('cancel'); Game.go(new MainMenuScene(0)); }
  }
  render(time) {
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, this.t / 60, 'rgba(10,6,16,0.55)');
    const w = this.res.winner;
    const p = w === 1 ? this.cfg.p2 : this.cfg.p1, d = p.def;
    if (w >= 0) {
      const look = fighterLook(d, p.costume, p.palette);
      ctx.drawImage(getPortrait(d.id + ':' + p.costume + ':' + p.palette, look, 160, 'win', 0, d.color), 30, 30);
      drawGraffiti(ctx, d.name + ' WINS', 400, 70, 36, { fill: ['#ffffff', d.color], drips: true, glow: d.color });
    } else drawGraffiti(ctx, 'DRAW', 320, 70, 40, {});
    const st = this.res.stats || { hits: [0, 0], parries: [0, 0], maxCombo: [0, 0], supers: [0, 0] };
    const rows = [['HITS', st.hits], ['PARRIES', st.parries], ['MAX COMBO', st.maxCombo], ['SUPERS', st.supers]];
    rows.forEach((r, i) => { inkText(ctx, String(r[1][0]), 260, 118 + i * 18, 12, '#ff8a8a', 'right', { lw: 3 }); inkText(ctx, r[0], 400, 118 + i * 18, 11, '#ffffff', 'center', { lw: 3 }); inkText(ctx, String(r[1][1]), 540, 118 + i * 18, 12, '#8ab8ff', 'left', { lw: 3 }); });
    ['REMATCH', 'CHARACTER SELECT', 'MAIN MENU'].forEach((it, i) => {
      const sel = i === this.sel; UI.plate(ctx, 220, 210 + i * 30, 200, 24, sel ? '#ff3fa4' : 'rgba(30,24,44,0.9)', { slant: 8 });
      inkText(ctx, it, 320, 222 + i * 30, 13, '#fff', 'center', { lw: 3 });
    });
    R.frame(null, null, time);
  }
}

/* ------------------------------------------------------------ arcade */
/** Arcade endings: three beats each. 1 plays over the fallen boss at the Eclipse, 2 at the fighter's home stage, 3 is the closing line on the end card. */
const ENDINGS = {
  hayato: { title: 'EMBERS AT DAWN', beats: [
    'The Black Sun hits the floor and does not get up. Hayato stands over him with his knuckles still smoking, and for once in his life he has nothing smart to say.',
    'Back in Osaka the alley is just an alley again. He buys two cans of coffee from the vending machine, drinks one, and leaves the other on the step for whoever comes looking for him next.',
    '"There is always a stronger fist somewhere. I will find it."'] },
  volt: { title: 'SIGNATURE REQUIRED', beats: [
    'Volt kept the stream running through the whole fight. When the Black Sun drops, the chat explodes: ten million viewers, and every one of them watched the king fall.',
    'By sunrise she is back on the bike, cutting through Bronx traffic with the championship belt strapped across her courier bag. Deliveries do not make themselves.',
    '"Package delivered. Sign here: on my belt."'] },
  grimm: { title: 'THE BEAR GOES HOME', beats: [
    'Grimm lifts the Black Sun over his head the way he once lifted a shipping container off his crew. Then he sets him down, gently. A champion deserves that much.',
    'He drags the broken throne to Pier 41 and drops it in the harbor. The circuit is free, and every dock worker in Murmansk drinks on his tab for a week.',
    '"Retirement is boring. Wake me when someone strong shows up."'] },
  pim: { title: 'NIGHT MARKET QUEEN', beats: [
    'Pim presses her gloves together and bows to the fallen king, the way her first trainer taught her. Respect first. Then she takes his mantle.',
    'The Black Sun\'s cape becomes the awning over her new gym in the night market. The morning it opens, the line of kids wraps all the way around the block.',
    '"Out there, no rules. In my gym, you bow first."'] },
  shiki: { title: 'THE SHADOW BOWS', beats: [
    'The eclipse cracks like old glass. The shadow inside Shiki rises to swallow the Black Sun\'s power, and for the first time, Shiki tells it no.',
    'Under the overpass he seals the eclipse inside a paper charm and burns it. The ashes drift up past the streetlights, and every shadow in the city lies still.',
    '"Rest now. The night belongs to the living again."'] },
  deuce: { title: 'THE LAST COUNT', beats: [
    'Deuce counts the Black Sun out himself, out loud, all the way to ten. Old habits from the golden-gloves days.',
    'He hangs the championship belt from the rooftop water tower where the whole block can see it, then spins records until the sun comes up over Atlanta.',
    '"Every king falls. The trick is getting back up faster."'] },
  nova: { title: 'FREEZE FRAME', beats: [
    'Nova plants one hand on the fallen king\'s throne and holds a freeze until the whole underground goes silent. Then she drops, grins, and points at the crowd.',
    'Next Saturday the court in South London is packed wall to wall. The cypher runs so long that the police give up and start nodding along.',
    '"Floor\'s open. Next cypher is at my place."'] },
  bao: { title: 'TWO CUPS OF TEA', beats: [
    'Bao helps the fallen king sit up and checks his breathing, the way he has for a hundred students. "Strength without grace is only noise."',
    'On the Kowloon rooftop at dawn he pours two cups of tea. One for himself. One for the new student who climbed the stairs before the sun.',
    '"Come back tomorrow. We begin again."'] },
  rook: { title: 'UNSCRIPTED', beats: [
    'Rook climbs the shattered throne like a top turnbuckle, salutes three generations of Reyes in the rafters, and flies.',
    'Back in Mexico City the promoters who scripted her losses call every night. She lets them ring. She runs her own shows now, in her own arena, and nobody knows the ending.',
    '"The title belongs to whoever takes it. Come take it."'] },
  tora: { title: 'AFTER CLASS', beats: [
    'Tora stands on the broken throne with his gakuran snapping in the wind. A crown would only get in the way. He walks back down the steps.',
    'At the riverbank he finds his old school crest painted fresh on the bridge pillar. Somebody new is wearing the uniform now. Tora almost smiles.',
    '"A bancho doesn\'t need a crown. Just a riverbank and a reason."'] },
  iara: { title: 'THE ROUND NEVER ENDS', beats: [
    'Iara pulls the fallen king back to his feet and starts clapping out a rhythm. One by one the whole underground joins the circle.',
    'On the hill in Salvador the berimbau plays until dawn. The kids who used to fight for money come to play the game instead.',
    '"Every kick is a question. Find the answer next time."'] },
  moth: { title: 'WINGS OPEN', beats: [
    'When the dust settles, the throne is already under a fresh coat of paint. Nobody saw her do it. Nobody ever does.',
    'By morning every train leaving Berlin carries the same piece: one moth, wings open, over three words. THE KING FELL.',
    '"You never have to see my face. You will always see my name."'] },
  sora: { title: 'ONE TAKE', beats: [
    'Sora films a single take on the throne-room steps: her whole routine, every kick clean, the Black Sun\'s mantle as her cape.',
    'In Hongdae the video plays on every screen in the noraebang. The label that cut her calls before it even finishes uploading. She lets it ring.',
    '"Debut cancelled? No. Debut complete."'] },
  dozer: { title: 'NEVER PUSHED OUT', beats: [
    'The Black Sun is lying outside the ring line. In Dozer\'s world, that ends the match. He bows once and stamps the dirt flat.',
    'He hauls the broken throne to his ring under the tracks and uses it to prop up the roof. After every last train, a line of challengers waits outside.',
    '"Eat more rice. Then come back."'] },
  echo: { title: 'THE REMIX', beats: [
    'Echo records the Black Sun\'s last groan on his sampler and drops it into the mix before the crowd has even finished cheering.',
    'At the block party in Jamestown the defeat plays on a loop, remixed. By sunrise the whole city is dancing, and the old king is just a sample in somebody else\'s song.',
    '"Read the crowd. Wait for the drop. Then hit everything at once."'] },
  braxton: { title: 'NO JUDGES NEEDED', beats: [
    'The Black Sun hits the canvas and does not get up. Braxton stands over him for a long second, then offers a wrapped hand. The old king does not take it.',
    'Back in Detroit the Iron Pit fills up every Friday. Kids from three neighborhoods train under Braxton for free: boxing on Mondays, Muay Thai on Wednesdays, wrestling until they can\'t stand.',
    '"Everybody wants the belt. Nobody wants the rounds that come before it."'] },
  lin: { title: 'THE SHORTEST ROAD', beats: [
    'The Black Sun swings wide one last time. Lin steps inside it, takes the centreline and does not stop punching until the throne room is quiet.',
    'Back on Spadina the herbal shop opens at nine like always. Her grandmother asks why her knuckles are taped. Lin says she was practising. It is not a lie.',
    '"Ten thousand punches. I only needed the last one."'] },
  remy: { title: 'LE DERNIER M\u00c9TRO', beats: [
    'The old king goes down and his crown rolls across the floor. R\u00e9my picks it up, weighs it in one hand, and leaves it on the throne with a single red rose.',
    'At dawn a cap is found on the railing of the Pont des Arts, folded around a note: THE UNDERGROUND IS FREE. SIGNED, LE CHAT NOIR. The police keep the cap. They never find the cat.',
    '"A gentleman never takes the crown. He only proves he could have."'] },
  tala: { title: 'LAST TRIP TO DIVISORIA', beats: [
    'Two rattan sticks, one rhythm, no gaps. When the Black Sun finally falls, Tala taps him once on the shoulder with the tip of her stick: lesson over.',
    'Next morning the jeepney runs its first trip with a new sign painted on the side: TWIN RATTAN EXPRESS. Lola rides up front for free, and tells every passenger how it happened. She gets it wrong on purpose.',
    '"Lola, your rules worked. All hundred of them."'] },
  kirana: { title: 'THE TIGER CLOSES SHOP', beats: [
    'The Black Sun reaches for her and finds nothing there. She was already under him, low in the old harimau stance, and the claw that ends it comes up from the floor.',
    'By the weekend the whole of Kali Besar knows. The collectors stop coming round. Her stall sells out of martabak by nine every night, and there is a queue of kids on the canal bank waiting for her to close up and teach them.',
    '"Lower. Lower. Now you look like a tiger."'] },
  tejas: { title: 'THE EIGHTH POINT', beats: [
    'Seven marma points, struck in order. The Black Sun is still standing after all of them, which Tejas has never seen before. The eighth puts him on the floor.',
    'He takes the night ferry back to Fort Kochi and walks into the kalari before sunrise. His gurukkal is already there, oiling the floor. Neither of them mentions the fight. They train until noon.',
    '"The old ways still work. They just needed someone to test them."'] },
  zoraku: { title: 'THE CITY GOES DOWN', beats: [
    'The Black Sun is the last one standing on top of the underground. Zoraku takes him by the face, and the floor of the throne room opens like water.',
    'Within a week the basements of the city start to flood. Then the subway lines. Nobody can find where the water is coming from, and every night the lights in the tunnels burn a little bluer.',
    '"Everyone goes down. Everyone."'] },
  vanta: { title: 'THE BLACK SUN RISES', beats: [
    'The last challenger falls. The Black Sun does not even look down.',
    'The throne waits, as it always has. The underground learns its oldest lesson one more time: nobody takes the crown.',
    '"The throne was never yours, challenger. It was always mine."'] },
};
ENDINGS.magna = { title: 'TOPPING OUT', beats: [
  'The Black Sun goes down twice and stays down. Magna steps over him without looking and checks her watch: forty seconds ahead of schedule. She was never his rival. She was his landlord.',
  'At dawn the final beam is lifted into place with the whole city watching. Her name goes on the top in steel letters six metres tall. Every fight in the underground now happens on her property, under her rules.',
  '"Everyone pays rent. Even legends."'] };
/** act one of the true ending: the champion over the fallen Architect, high above the city */
const TRUE_ENDING = d => d.id === 'vanta' ? 'The Black Sun stands on the 88th floor over the landlord who rented him his throne. For the first time, nobody above him. Below, the whole city is lit up and watching, and every building in it is his.'
  : `${d.full || d.name} stands on the 88th floor over the woman who owned the underground. The Black Sun was only ever her tenant, and tonight the lease ran out. Below, the whole city is lit up and watching.`;
/** act one of the last ending: the champion standing over Zoraku at the bottom of the Abyss */
const ABYSS_ENDING = d => `Forty metres under Magna Tower, ${d.full || d.name} stands over the thing that was down here before the city was. The blue fire gutters out one flame at a time. The water goes still. Somewhere far above, the lights of the city come back on.`;
const endingFor = d => ENDINGS[d.id] || { title: 'A NEW LEGEND', beats: [
  `${d.full || d.name} stands over the fallen Black Sun. Nobody built in a lab was supposed to make it this far.`,
  'By morning the word has spread through every alley, rooftop and rail yard in the city: the underground has a new king, and nobody had ever seen them fight before tonight.',
  '"Remember the name."'] };
const RIVALS = {
  hayato: 'shiki', shiki: 'hayato', volt: 'deuce', deuce: 'volt', grimm: 'dozer', dozer: 'grimm', pim: 'moth', moth: 'pim',
  nova: 'sora', sora: 'nova', bao: 'lin', lin: 'bao', rook: 'braxton', braxton: 'rook', tora: 'tala', tala: 'tora',
  iara: 'remy', remy: 'iara', echo: 'hayato', kirana: 'tejas', tejas: 'kirana',
};
const SHADOW_PAL = { skin: '#2a2238', hair: '#0b0710', eye: '#ff2a4a', primary: '#1a1424', secondary: '#120e1a', accent: '#7a3aff', outer: '#1a1424', metal: '#3a3050', glow: '#7a3aff', wrap: '#2a2238' };
/** a variant of a fighter: an extra palette slot so its portrait and model cache keys never collide with the original */
function variantDef(def, o) {
  const d = Object.assign({}, def, o.def || {});
  if (o.palette) d.palettes = def.palettes.concat([o.palette]);
  return d;
}
const ARCADE_KINDS = {
  fight: { tag: 'STREET FIGHT', col: '#ffffff', rule: 'Win the match to climb.' },
  rival: { tag: 'RIVAL MATCH', col: '#ff3fa4', rule: 'Someone with history. They have been waiting for this one.' },
  clock: { tag: 'BONUS: BEAT THE CLOCK', col: '#5affff', rule: 'One round, 30 seconds. K.O. them in time for a big bonus. Losing costs nothing.' },
  shadow: { tag: 'SHADOW SELF', col: '#a07aff', rule: 'The Black Sun casts your shadow. It knows every move you know.' },
  double: { tag: 'DOUBLE TROUBLE', col: '#ffd23a', rule: 'Two fighters back to back, one round each. Your health carries over.' },
  enforcer: { tag: 'THE ENFORCER', col: '#ff7a1a', rule: "The Black Sun's right hand. Tougher, meaner, more health." },
  boss: { tag: 'FINAL BOSS', col: '#ff2a4a', rule: 'Vanta, the Black Sun. Everything you have.' },
  secret: { tag: 'SECRET: THE ARCHITECT', col: '#ffc400', rule: 'No continues used. The Black Sun only rented his throne. Now the woman who owns the whole underground comes to collect. The true final boss.' },
  abyss: { tag: 'SECRET: THE ABYSS', col: '#3a7aff', rule: 'Still no continues. Something has been living under Magna Tower since before the tower. Tonight it climbed out. The last fight in the game.' },
  unbound: { tag: 'SECRET: BLACK SUN UNBOUND', col: '#ff2a4a', rule: 'No continues used. The Black Sun rises again, stronger. End it for good.' },
};
/* ------------------------------------------------------------ arcade: ten levels and a secret one */
class ArcadeRun {
  constructor(p1) {
    this.p1 = p1; this.idx = 0; this.continues = 0; this.score = 0; this.sub = 0; this.carryHp = null;
    const me = p1.def, pickBoss = !!me.boss;
    const free = shuffled(ROSTER.filter(d => !d.boss && d.id !== me.id));
    const take = id => { const i = free.findIndex(d => d.id === id); return i >= 0 ? free.splice(i, 1)[0] : null; };
    const rival = take(RIVALS[me.id]) || free.splice(hashStr(me.id || 'x') % free.length, 1)[0];
    const enforcer = take('braxton') || take('dozer') || take('grimm') || free.pop();
    const reg = () => free.pop();
    const away = STAGE_LIST.filter(s => s !== 'eclipse' && s !== 'tower'), rs = () => away[(Math.random() * away.length) | 0];
    const boss = pickBoss ? ROSTER_BY_ID.hayato : ROSTER_BY_ID.vanta;
    const shadow = variantDef(me, { def: { name: 'SHADOW ' + me.name, title: 'Your Shadow', aura: '#7a3aff', quotes: ['...', 'I am every bad habit you have.', 'Look closer.'] }, palette: SHADOW_PAL });
    const L = (kind, opps, stage, extra) => Object.assign({ kind, opps, stage: stage || opps[0].stage || 'alley' }, extra || {});
    const r1 = reg(), r2 = reg(), r3 = reg(), r4 = reg(), r5 = reg(), d1 = reg(), d2 = reg();
    this.levels = [
      L('fight', [r1], r1.stage), L('fight', [r2], rs()), L('fight', [r3], r3.stage),
      L('rival', [rival], rival.stage),
      L('clock', [r4], rs(), { rounds: 1, timer: 30, hpMul: 0.75 }),
      L('fight', [r5], rs()),
      L('shadow', [shadow], 'eclipse', { pal: shadow.palettes.length - 1 }),
      L('double', [d1, d2], rs(), { rounds: 1 }),
      L('enforcer', [variantDef(enforcer, { def: { title: 'The Enforcer', aura: '#ff7a1a' } })], enforcer.stage, { hpMul: 1.3, bump: 1 }),
      L('boss', [boss], 'eclipse', { bossAI: true }),
    ];
    // the true final boss: MAGNA, the Architect. If you are her, the Black Sun comes back unbound instead
    this.secret = me.id !== 'magna' && ROSTER_BY_ID.magna ? L('secret', [ROSTER_BY_ID.magna], 'tower', { bossAI: true, hpMul: 1.1, bump: 2 })
      : L('secret', [variantDef(ROSTER_BY_ID.vanta, { def: { title: 'Black Sun Unbound' } })], 'eclipse', { bossAI: true, hpMul: 1.35, bump: 2, unbound: true });
    // and under the tower, if they still haven't used a continue: Zoraku, the Abyss
    this.abyss = me.id !== 'zoraku' && ROSTER_BY_ID.zoraku ? L('abyss', [ROSTER_BY_ID.zoraku], 'abyss', { bossAI: true, hpMul: 1.1, bump: 3 }) : null;
    this.ladder = this.levels.map(l => l.opps[l.opps.length - 1]);   // the ending reads the last rung as the fallen boss
  }
  level(i = this.idx) { return i < this.levels.length ? this.levels[i] : i === this.levels.length || !this.abyss ? this.secret : this.abyss; }
  get total() { return this.levels.length; }
  cfgFor(i) {
    const lv = this.level(i), opp = lv.opps[this.sub], boss = !!opp.boss || lv.bossAI;
    const stage = lv.stage;
    const pal = lv.pal != null ? lv.pal : opp.id === this.p1.def.id && this.p1.palette === 0 ? 1 : 0;
    const lvl = clamp(Options.difficulty - 1 + Math.floor(Math.min(i, 9) * 0.4) + (lv.bump || 0), 1, 8);
    const cfg = {
      mode: 'arcade', stage, rounds: lv.rounds, timer: lv.timer,
      p1: p1Cfg(this.p1, lv.kind === 'double' && this.sub > 0 && this.carryHp != null ? { startHp: this.carryHp } : {}),
      p2: { def: opp, costume: 0, palette: pal, cpu: true, level: lv.kind === 'clock' ? clamp(Options.difficulty - 1, 1, 8) : lvl, bossAI: boss, hpMul: lv.hpMul },
      music: lv.kind === 'secret' || lv.kind === 'abyss' ? (opp.theme || 'boss') : boss ? 'boss' : STAGES[stage].music,
    };
    if (lv.kind === 'clock') cfg.hudExtra = ctx => hudBadge(ctx, 'BONUS', 'BEAT THE CLOCK', '#5affff');
    if (lv.kind === 'double') { const n = this.sub + 1; cfg.hudExtra = ctx => hudBadge(ctx, 'DOUBLE TROUBLE', n + ' / 2', '#ffd23a'); }
    if (lv.kind === 'abyss') cfg.hudExtra = ctx => hudBadge(ctx, 'SECRET', 'THE ABYSS', '#3a7aff');
    if (lv.kind === 'secret') cfg.hudExtra = lv.unbound ? ctx => hudBadge(ctx, 'SECRET', 'UNBOUND', '#ff2a4a') : ctx => hudBadge(ctx, 'SECRET', 'TRUE BOSS', '#ffc400');
    return cfg;
  }
  /** the ladder map, then the VS screen (and the warning for bosses), then the fight */
  next() {
    const i = this.idx, lv = this.level(i), cfg = this.cfgFor(i), boss = lv.kind === 'boss' || lv.kind === 'secret' || lv.kind === 'abyss';
    const fight = () => new BattleScene(cfg, res => this.onResult(res));
    const label = (i < this.total ? 'LEVEL ' + (i + 1) + ' / ' + this.total : lv.kind === 'abyss' ? 'FINAL SECRET' : 'SECRET LEVEL') + ' • ' + ARCADE_KINDS[lv.unbound ? 'unbound' : lv.kind].tag + (lv.kind === 'double' ? ' ' + (this.sub + 1) + '/2' : '');
    const vs = () => new VSScene(cfg, { label, next: fight });
    const go = () => boss ? new WarningScene(lv.opps[0], vs, lv.kind === 'secret') : vs();
    return this.sub > 0 ? go() : new ArcadeMapScene(this, go);
  }
  onResult(res) {
    const lv = this.level(), won = res.winner === 0;
    if (lv.kind === 'clock') {   // bonus level: a K.O. in time pays out, anything else just moves on
      const ko = won && res.hp[1] <= 0;
      if (ko) this.score += 20000 + Math.max(0, 1800 - res.fightFrames) * 10;
      this.lastBonus = ko ? 'BONUS CLEAR' : 'BONUS MISSED';
      return this.advance();
    }
    if (!won) { this.sub = 0; this.carryHp = null; Game.go(new ContinueScene(this)); return; }
    this.score += 10000 + (res.perfect ? 5000 : 0) + res.stats.maxCombo[0] * 500 + (lv.kind === 'abyss' ? 100000 : lv.kind === 'secret' ? 50000 : lv.kind === 'boss' ? 20000 : 0);
    if (lv.kind === 'double' && this.sub === 0) { this.sub = 1; this.carryHp = Math.min(res.maxHp[0], res.hp[0] + 120); Game.go(this.next()); return; }
    this.advance();
  }
  advance() {
    this.sub = 0; this.carryHp = null; this.idx++;
    if (this.idx === this.total && this.continues === 0) { this.secretOpen = true; Game.go(this.next()); return; }
    if (this.idx === this.total + 1 && this.continues === 0 && this.abyss) { this.abyssOpen = true; Game.go(new AbyssOpensScene(() => this.next())); return; }
    if (this.idx >= this.total) { Game.go(new EndingScene(this)); return; }
    Game.go(this.next());
  }
}
/** Between fights: the climb so far as a subway-style line of rungs, and a card for the next one. */
class ArcadeMapScene {
  constructor(run, next) { this.run = run; this.nextFn = next; this.t = 0; }
  enter() { Music.play('select'); if (this.run.idx > 0) SFX.play('select'); }
  nodes() {
    // rows wind upward: 1-4 left to right, 5-8 right to left, 9, 10 and the secret rung on top
    const N = [[58, 300], [138, 300], [218, 300], [298, 300], [318, 216], [238, 216], [158, 216], [78, 216], [88, 130], [172, 124], [260, 124], [348, 124]];
    return N.slice(0, this.run.abyss ? 12 : 11);
  }
  update(ev) {
    this.t++;
    if (this.t > 20 && (ev.any.confirm || ev.any.start || ev.mouse.click) || this.t > 420) { SFX.play('confirm'); Game.go(this.nextFn()); }
  }
  portrait(ctx, def, pal, x, y, s, o = {}) {
    const key = def.id + ':0:' + pal;
    const por = getPortrait(key, fighterLook(def, 0, pal), 64, o.expr || 'neutral', 0, def.color);
    ctx.fillStyle = '#0b0710'; ctx.fillRect(x - s / 2 - 2, y - s / 2 - 2, s + 4, s + 4);
    ctx.drawImage(por, x - s / 2, y - s / 2, s, s);
  }
  render(time) {
    const ctx = R.fgCtx, run = this.run, t = this.t, N = this.nodes(), cur = run.idx;
    ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, t / 60, 'rgba(10,6,16,0.62)');
    drawGraffiti(ctx, 'THE CLIMB', 120, 32, 30, { fill: ['#ffffff', '#ffe14a', '#ff7a1a'], drips: true });
    inkText(ctx, 'SCORE ' + run.score + '   CONTINUES ' + run.continues, 236, 60, 9, '#ffd23a', 'left', { lw: 2 });
    if (run.lastBonus) inkText(ctx, run.lastBonus, 236, 46, 9, run.lastBonus === 'BONUS CLEAR' ? '#5affff' : '#9a9ab0', 'left', { lw: 2 });
    // the line
    const shown = run.abyssOpen ? 12 : run.secretOpen ? 11 : 10;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [w, col] of [[11, '#0b0710'], [6, '#3a3050']]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
      N.slice(0, N.length).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    }
    ctx.strokeStyle = '#ff3fa4'; ctx.lineWidth = 6; ctx.beginPath();   // the part already climbed
    N.slice(0, cur + 1).forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    // rungs
    for (let i = 0; i < N.length; i++) {
      const [x, y] = N[i], lv = run.level(i), K = ARCADE_KINDS[lv.unbound ? 'unbound' : lv.kind], big = lv.kind === 'boss' || lv.kind === 'secret' || lv.kind === 'abyss';
      const s = big ? 46 : 36, done = i < cur, here = i === cur;
      if (i >= shown) {   // the secret rung stays locked until earned
        ctx.fillStyle = '#0b0710'; ctx.fillRect(x - 22, y - 22, 44, 44); ctx.fillStyle = '#1a1424'; ctx.fillRect(x - 20, y - 20, 40, 40);
        drawGraffiti(ctx, '?', x, y, 26, { fill: ['#5a5468', '#3a3050'], drips: false });
        inkText(ctx, 'NO CONTINUES', x, y - 29, 6, i > 10 ? '#3a5aaa' : '#7a7490', 'center', { lw: 2, italic: false });
        continue;
      }
      if (lv.kind === 'double') { this.portrait(ctx, lv.opps[0], 0, x - 7, y - 5, 28); this.portrait(ctx, lv.opps[1], 0, x + 7, y + 5, 28); }
      else this.portrait(ctx, lv.opps[0], lv.pal || 0, x, y, s, { expr: here ? 'shout' : 'neutral' });
      if (lv.kind === 'clock') { ctx.fillStyle = '#0b0710'; ctx.beginPath(); ctx.arc(x + 15, y - 15, 9, 0, TAU); ctx.fill(); inkText(ctx, '30', x + 15, y - 15, 8, '#5affff', 'center', { lw: 0 }); }
      if (done) {
        ctx.fillStyle = 'rgba(11,7,16,0.6)'; ctx.fillRect(x - s / 2, y - s / 2, s, s);
        ctx.strokeStyle = '#ff2a4a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - s / 2 + 5, y - s / 2 + 5); ctx.lineTo(x + s / 2 - 5, y + s / 2 - 5); ctx.moveTo(x + s / 2 - 5, y - s / 2 + 5); ctx.lineTo(x - s / 2 + 5, y + s / 2 - 5); ctx.stroke();
      }
      if (here) { const p = (Math.sin(t * 0.15) + 1) / 2; ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 2 + p * 2; ctx.strokeRect(x - s / 2 - 4, y - s / 2 - 4, s + 8, s + 8); }
      inkText(ctx, i < 10 ? String(i + 1) : i === 10 ? 'S' : 'X', x - s / 2 - 1, y - s / 2 - 1, 8, here ? '#ffd23a' : '#ffffff', 'center', { lw: 2 });
      if (lv.kind !== 'fight') inkText(ctx, K.tag.replace('BONUS: ', '').replace('SECRET: ', ''), x, y + s / 2 + 9, 6, K.col, 'center', { lw: 2, italic: false });
    }
    // you are here
    // you are here: riding the line just before the current stop (rows 5-8 run right to left)
    const ci = Math.min(cur, N.length - 1), [nx, hy] = N[ci], cs = ci >= 9 ? 46 : 36, side = ci >= 4 && ci <= 7 ? 1 : -1;
    const hx = nx + side * (cs / 2 + 19), bob = Math.sin(t * 0.12) * 2;
    const p = run.p1; this.portrait(ctx, p.def, p.palette, hx, hy + 4 + bob, 22);
    UI.plate(ctx, hx - 13, hy - 16 + bob, 26, 9, '#ff3a3a', { slant: 3 }); inkText(ctx, 'YOU', hx, hy - 12 + bob, 6, '#ffffff', 'center', { lw: 0 });
    // next fight card
    const lv = run.level(), K = ARCADE_KINDS[lv.unbound ? 'unbound' : lv.kind], opp = lv.opps[0];
    UI.plate(ctx, 388, 80, 240, 220, 'rgba(11,7,16,0.9)', { slant: 10 });
    inkText(ctx, cur < run.total ? 'LEVEL ' + (cur + 1) + ' / ' + run.total : lv.kind === 'abyss' ? 'FINAL SECRET' : 'SECRET LEVEL', 508, 96, 10, '#9a9ab0', 'center', { lw: 2 });
    drawGraffiti(ctx, K.tag.replace('BONUS: ', '').replace('SECRET: ', ''), 508, 118, K.tag.length > 16 ? 15 : 19, { fill: ['#ffffff', K.col], drips: false });
    if (lv.kind === 'double') { this.portrait(ctx, lv.opps[0], 0, 468, 176, 62); this.portrait(ctx, lv.opps[1], 0, 548, 176, 62); }
    else this.portrait(ctx, opp, lv.pal || 0, 508, 176, 72, { expr: 'shout' });
    const names = lv.opps.map(d => d.name).join(' + ');
    inkText(ctx, names, 508, 224, names.length > 16 ? 11 : 14, opp.color || '#ffffff', 'center', { lw: 3 });
    inkText(ctx, STAGES[lv.stage].name, 508, 240, 8, '#ffd23a', 'center', { lw: 2 });
    ctx.font = '700 8px Verdana, sans-serif'; ctx.fillStyle = '#d0d0e0'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    wrapText(ctx, K.rule, 404, 256, 210, 10);
    if (lv.kind === 'rival' && opp.quotes && opp.quotes.length) inkText(ctx, '"' + opp.quotes[0] + '"', 508, 290, 7, '#ff9adf', 'center', { lw: 2 });
    const pulse = (Math.sin(t * 0.2) + 1) / 2;
    inkText(ctx, 'CONFIRM ▶ FIGHT', 508, 316, 11, pulse > 0.5 ? '#ffffff' : '#ffd23a', 'center', { lw: 3 });
    R.frame(null, null, time);
  }
}
/* ------------------------------------------------------------ run modes: survival, time attack, team battle */
const fmtTime = s => { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2); };
const randomStage = () => { const l = STAGE_LIST.filter(s => s !== 'eclipse' && s !== 'tower' && s !== 'abyss'); return l[(Math.random() * l.length) | 0]; };
const shuffled = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** small two-line badge under the round timer */
function hudBadge(ctx, title, value, col) {
  UI.plate(ctx, UI_W / 2 - 52, 50, 104, 26, 'rgba(11,7,16,0.82)', { slant: 6 });
  inkText(ctx, title, UI_W / 2, 57, 7, col, 'center', { lw: 2 });
  inkText(ctx, value, UI_W / 2, 69, 11, '#ffffff', 'center', { lw: 3 });
}
const p1Cfg = (p, extra) => Object.assign({ def: p.def, costume: p.costume, palette: p.palette, modern: p.modern, cpu: false }, extra || {});

class SurvivalRun {
  constructor(p1) { this.kind = 'survival'; this.p1 = p1; this.wins = 0; this.hp = null; this.meter = 0; this.score = 0; this.pool = []; }
  nextOpp() {
    if ((this.wins + 1) % 30 === 0 && this.p1.def.id !== 'zoraku' && ROSTER_BY_ID.zoraku) return ROSTER_BY_ID.zoraku;   // and every 30th, the floor opens
    if ((this.wins + 1) % 25 === 0 && this.p1.def.id !== 'magna') return ROSTER_BY_ID.magna;   // the Architect comes to collect every 25th fight
    if ((this.wins + 1) % 10 === 0 && !this.p1.def.boss) return ROSTER_BY_ID.vanta;   // the Black Sun drops in every tenth fight
    if (!this.pool.length) this.pool = shuffled(ROSTER.filter(d => !d.boss && d.id !== this.p1.def.id));
    return this.pool.pop();
  }
  next() {
    const opp = this.nextOpp(), boss = !!opp.boss, stage = boss ? (STAGES[opp.stage] ? opp.stage : 'eclipse') : randomStage();
    const cfg = {
      mode: 'survival', stage, rounds: 1, music: STAGES[stage].music,
      p1: p1Cfg(this.p1, { startHp: this.hp, startMeter: this.meter }),
      p2: { def: opp, costume: Math.floor(this.wins / 5) % opp.costumes.length, palette: this.wins % opp.palettes.length, cpu: true, level: clamp(Options.difficulty - 1 + Math.floor(this.wins / 2), 1, 8), bossAI: boss },
      hudExtra: ctx => hudBadge(ctx, 'SURVIVAL', 'STREAK ' + this.wins, '#ff7a3a'),
    };
    const fight = () => new BattleScene(cfg, res => this.onResult(res));
    const vs = () => new VSScene(cfg, { label: 'SURVIVAL • FIGHT ' + (this.wins + 1), next: fight });
    return boss ? new WarningScene(opp, vs) : vs();
  }
  onResult(res) {
    if (res.winner === 0) {
      this.wins++;
      this.score += 5000 + Math.round(res.hp[0] / res.maxHp[0] * 5000) + (res.perfect ? 5000 : 0) + res.stats.maxCombo[0] * 300;
      const heal = Math.round(res.maxHp[0] * 0.2);
      this.hp = Math.min(res.maxHp[0], res.hp[0] + heal); this.meter = res.meter[0];
      Game.go(new RunBreakScene({ def: this.p1, title: 'STREAK ' + this.wins, col: '#ff7a3a', hp: this.hp / res.maxHp[0],
        lines: [res.perfect ? 'PERFECT! +5000' : 'SURVIVED', '+20% HEALTH RECOVERED', 'SCORE ' + this.score], next: () => this.next() }));
    } else Game.go(new RunResultScene(this));
  }
}
class TimeAttackRun {
  constructor(p1) {
    this.kind = 'timeattack'; this.p1 = p1; this.idx = 0; this.time = 0; this.penalty = 0; this.retries = 0;
    this.ladder = shuffled(ROSTER.filter(d => !d.boss && d.id !== p1.def.id)).slice(0, 5).concat([p1.def.boss ? ROSTER_BY_ID.hayato : ROSTER_BY_ID.vanta]);
    this.stages = this.ladder.map(d => d.boss ? (STAGES[d.stage] ? d.stage : 'eclipse') : randomStage());
  }
  get total() { return this.time + this.penalty; }
  next() {
    const i = this.idx, opp = this.ladder[i], boss = !!opp.boss, stage = this.stages[i];
    const cfg = {
      mode: 'timeattack', stage, rounds: 1, timer: 99, music: STAGES[stage].music,
      p1: p1Cfg(this.p1),
      p2: { def: opp, costume: 0, palette: opp.id === this.p1.def.id ? 1 : 0, cpu: true, level: clamp(Options.difficulty + Math.floor(i / 2), 1, 8), bossAI: boss },
      hudExtra: (ctx, B) => hudBadge(ctx, 'TIME ATTACK ' + (i + 1) + '/' + this.ladder.length, fmtTime(this.total + B.fightFrames / 60), '#5affff'),
    };
    const fight = () => new BattleScene(cfg, res => this.onResult(res));
    const vs = () => new VSScene(cfg, { label: 'TIME ATTACK • ' + (i + 1) + ' / ' + this.ladder.length, next: fight });
    return boss ? new WarningScene(opp, vs) : vs();
  }
  onResult(res) {
    const secs = res.fightFrames / 60;
    this.time += secs;
    if (res.winner === 0) {
      this.idx++;
      if (this.idx >= this.ladder.length) { Game.go(new RunResultScene(this)); return; }
      Game.go(new RunBreakScene({ def: this.p1, title: 'SPLIT ' + fmtTime(this.total), col: '#5affff',
        lines: ['FIGHT ' + this.idx + ' CLEARED IN ' + fmtTime(secs), (this.ladder.length - this.idx) + ' TO GO', res.perfect ? 'PERFECT!' : ''], next: () => this.next() }));
    } else {
      this.penalty += 10; this.retries++;
      Game.go(new RunBreakScene({ def: this.p1, title: 'RETRY', col: '#ff3a5a', expr: 'hurt', lines: ['+10.00 SECOND PENALTY', 'TOTAL ' + fmtTime(this.total), 'SAME OPPONENT, CLOCK KEEPS RUNNING'], next: () => this.next() }));
    }
  }
}
class TeamRun {
  constructor(team) {
    this.kind = 'team'; this.team = team; this.i = 0; this.j = 0; this.bout = 0; this.hp = [null, null]; this.meter = [0, 0];
    this.cpu = shuffled(ROSTER.filter(d => !d.boss && !team.some(t => t.def.id === d.id))).slice(0, 3).map(d => ({ def: d, costume: (Math.random() * d.costumes.length) | 0, palette: 0 }));
  }
  get won() { return this.j >= 3 && this.i < 3; }
  next() {
    const a = this.team[this.i], b = this.cpu[this.j], stage = STAGES[b.def.stage] ? b.def.stage : randomStage();
    const cfg = {
      mode: 'team', stage, rounds: 1, music: STAGES[stage].music,
      p1: p1Cfg(a, { startHp: this.hp[0], startMeter: this.meter[0] }),
      p2: { def: b.def, costume: b.costume, palette: b.def.id === a.def.id && a.palette === 0 ? 1 : 0, cpu: true, level: clamp(Options.difficulty + Math.floor(this.bout / 2), 1, 8), startHp: this.hp[1], startMeter: this.meter[1] },
      hudExtra: ctx => this.drawTeams(ctx),
    };
    const fight = () => new BattleScene(cfg, res => this.onResult(res));
    return new VSScene(cfg, { label: 'TEAM BATTLE • BOUT ' + (this.bout + 1), next: fight });
  }
  onResult(res) {
    this.bout++;
    const w = res.winner, heal = k => Math.min(res.maxHp[k], res.hp[k] + Math.round(res.maxHp[k] * 0.15));
    let out = null;
    if (w === 0) { out = this.cpu[this.j].def; this.hp[0] = heal(0); this.meter[0] = res.meter[0]; }
    if (w === 1) { out = this.team[this.i].def; this.hp[1] = heal(1); this.meter[1] = res.meter[1]; }
    if (w !== 1) { this.j++; this.hp[1] = null; this.meter[1] = 100; }   // a fresh fighter tags in with one bar of meter
    if (w !== 0) { this.i++; this.hp[0] = null; this.meter[0] = 100; }
    if (this.i >= 3 || this.j >= 3) { Game.go(new RunResultScene(this)); return; }
    const nextUp = w === 1 ? this.team[this.i].def : this.cpu[this.j].def;
    Game.go(new RunBreakScene({ def: this.team[this.i], title: (out ? out.name : 'BOTH') + ' IS OUT', col: w === 0 ? '#5affff' : '#ff3a5a', expr: w === 0 ? 'win' : 'hurt',
      lines: ['YOUR TEAM ' + (3 - this.i) + '   CPU TEAM ' + (3 - this.j), (w === 1 ? 'TAGGING IN: ' : 'NEXT CHALLENGER: ') + nextUp.name, w === 0 ? 'WINNER KEEPS HEALTH +15%' : ''], next: () => this.next() }));
  }
  drawTeams(ctx) {
    [[this.team, this.i, 1], [this.cpu, this.j, -1]].forEach(([list, cur, side]) => {
      list.forEach((m, k) => {
        const x = side > 0 ? 64 + k * 21 : UI_W - 82 - k * 21, y = 50;
        ctx.fillStyle = '#0b0710'; ctx.fillRect(x - 1, y - 1, 20, 20);
        ctx.globalAlpha = k < cur ? 0.35 : 1;
        ctx.drawImage(getPortrait(m.def.id + ':' + m.costume + ':' + m.palette, fighterLook(m.def, m.costume, m.palette), 46, k < cur ? 'ko' : 'neutral', 0, m.def.color), x, y, 18, 18);
        ctx.globalAlpha = 1;
        if (k === cur) { ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 1, y - 1, 20, 20); }
        if (k < cur) { ctx.strokeStyle = '#ff2a4a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 2, y + 2); ctx.lineTo(x + 16, y + 16); ctx.moveTo(x + 16, y + 2); ctx.lineTo(x + 2, y + 16); ctx.stroke(); }
      });
    });
  }
}
/** between-fight card for the run modes */
class RunBreakScene {
  constructor(o) { this.o = o; this.t = 0; }
  enter() { Music.play('select'); SFX.play('confirm'); }
  update(ev) { this.t++; if (this.t > 200 || (this.t > 30 && (ev.any.confirm || ev.any.start || ev.mouse.click))) { SFX.play('select'); Game.go(this.o.next()); } }
  render(time) {
    const ctx = R.fgCtx, o = this.o, p = o.def, d = p.def, k = easeOut(clamp(this.t / 18, 0, 1));
    ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, this.t / 60, 'rgba(10,6,16,0.6)');
    ctx.drawImage(getPortrait(d.id + ':' + p.costume + ':' + p.palette, fighterLook(d, p.costume, p.palette), 160, o.expr || 'win', 0, d.color), 40 - (1 - k) * 200, 100);
    drawGraffiti(ctx, o.title, 410, 100, 34, { fill: ['#ffffff', o.col], drips: true, glow: o.col }, 1, k);
    (o.lines || []).forEach((l, i) => inkText(ctx, l, 410, 160 + i * 22, 12, i ? '#ffffff' : o.col, 'center', { lw: 3 }));
    if (o.hp != null) { // carried health
      UI.plate(ctx, 300, 236, 220, 14, '#0b0710', { slant: 4 }); ctx.fillStyle = o.hp > 0.5 ? '#ffd23a' : '#ff3a3a'; ctx.fillRect(306, 239, 208 * o.hp, 8);
      inkText(ctx, 'HEALTH ' + Math.round(o.hp * 100) + '%', 410, 262, 9, '#ffffff', 'center', { lw: 2 });
    }
    if ((this.t >> 4) % 2) inkText(ctx, 'PRESS CONFIRM', 410, 300, 10, '#5affff', 'center', { lw: 3 });
    R.frame(null, null, time);
  }
}
/** run-mode results: records are kept per mode in local storage */
class RunResultScene {
  constructor(run) {
    this.run = run; this.t = 0; this.sel = 0; this.newRecord = false;
    const recs = Store.get('runRecords', { survival: {}, timeattack: {}, team: { wins: 0, played: 0 } });
    if (run.kind === 'survival') { const id = run.p1.def.id, old = recs.survival[id] || 0, all = recs.survival._best || 0; this.best = Math.max(old, run.wins); this.allBest = Math.max(all, run.wins); if (run.wins > old) { recs.survival[id] = run.wins; this.newRecord = run.wins > 0; } recs.survival._best = this.allBest; }
    if (run.kind === 'timeattack' && run.idx >= run.ladder.length) { const id = run.p1.def.id, old = recs.timeattack[id]; this.best = old == null ? run.total : Math.min(old, run.total); if (old == null || run.total < old) { recs.timeattack[id] = run.total; this.newRecord = true; } }
    if (run.kind === 'team') { recs.team.played++; if (run.won) recs.team.wins++; this.best = recs.team.wins; this.played = recs.team.played; }
    Store.set('runRecords', recs);
  }
  enter() { if (this.win()) { Music.play('select'); Announcer.say(this.newRecord ? 'New record!' : 'Congratulations', { pitch: 0.5 }); } else { Music.play('shiki'); Announcer.say('Game over', { pitch: 0.4 }); } }
  win() { const r = this.run; return r.kind === 'survival' ? r.wins > 0 : r.kind === 'timeattack' ? r.idx >= r.ladder.length : r.won; }
  update(ev) {
    this.t++;
    const items = ['TRY AGAIN', 'CHARACTER SELECT', 'MAIN MENU'];
    const r = UI.list(ev, items.length, this.sel, i => [220, 236 + i * 28, 200, 22]);
    this.sel = r.sel;
    if (r.act && this.t > 20) {
      SFX.play('confirm');
      const run = this.run;
      if (this.sel === 0) Game.go(run.kind === 'survival' ? new SurvivalRun(run.p1).next() : run.kind === 'timeattack' ? new TimeAttackRun(run.p1).next() : new TeamRun(run.team).next());
      else if (this.sel === 1) Game.go(new SelectScene(run.kind, { preset: (run.p1 || run.team[0]).def.id }));
      else Game.go(new MainMenuScene(0));
    }
    if (r.back) { SFX.play('cancel'); Game.go(new MainMenuScene(0)); }
  }
  render(time) {
    const ctx = R.fgCtx, run = this.run; ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, this.t / 60, 'rgba(10,6,16,0.6)');
    const win = this.win(), col = win ? '#ffd23a' : '#ff3a5a';
    const title = run.kind === 'survival' ? 'SURVIVAL OVER' : run.kind === 'timeattack' ? (win ? 'TIME ATTACK CLEAR' : 'TIME ATTACK') : (win ? 'TEAM VICTORY' : run.i >= 3 && run.j >= 3 ? 'TEAM DRAW' : 'TEAM DEFEATED');
    drawGraffiti(ctx, title, UI_W / 2, 40, 32, { fill: ['#ffffff', col], drips: true, glow: col }, 1, easeOut(clamp(this.t / 20, 0, 1)));
    const lines = [];
    if (run.kind === 'survival') lines.push(['WIN STREAK', String(run.wins)], ['SCORE', String(run.score)], [run.p1.def.name + ' BEST', String(this.best)], ['ALL-TIME BEST', String(this.allBest)]);
    if (run.kind === 'timeattack') { lines.push(['FIGHTS CLEARED', run.idx + ' / ' + run.ladder.length], ['CLEAR TIME', fmtTime(run.time)], ['PENALTIES', run.retries + ' × 10s'], ['TOTAL', fmtTime(run.total)]); if (this.best != null) lines.push([run.p1.def.name + ' RECORD', fmtTime(this.best)]); }
    if (run.kind === 'team') lines.push(['BOUTS', String(run.bout)], ['CPU FIGHTERS BEATEN', run.j + ' / 3'], ['TEAM RECORD', this.best + ' WINS / ' + this.played + ' PLAYED']);
    lines.forEach((l, i) => { inkText(ctx, l[0], 300, 84 + i * 22, 11, '#c8c8d8', 'right', { lw: 3 }); inkText(ctx, l[1], 320, 84 + i * 22, 13, '#ffffff', 'left', { lw: 3 }); });
    if (this.newRecord && (this.t >> 3) % 2) drawGraffiti(ctx, 'NEW RECORD!', UI_W / 2, 210, 20, { fill: ['#ffffff', '#5affff'], drips: false });
    const show = run.kind === 'team' ? run.team : [run.p1];
    show.forEach((p, k) => ctx.drawImage(getPortrait(p.def.id + ':' + p.costume + ':' + p.palette, fighterLook(p.def, p.costume, p.palette), 96, win ? 'win' : 'ko', win ? 0 : 2, p.def.color), 14 + k * 30, 120 + k * 34, 96, 96));
    ['TRY AGAIN', 'CHARACTER SELECT', 'MAIN MENU'].forEach((it, i) => {
      const sel = i === this.sel; UI.plate(ctx, 220, 236 + i * 28, 200, 22, sel ? '#ff3fa4' : 'rgba(30,24,44,0.9)', { slant: 8 });
      inkText(ctx, it, 320, 247 + i * 28, 12, '#fff', 'center', { lw: 3 });
    });
    R.frame(null, null, time);
  }
}
class WarningScene {
  constructor(boss, next, again) { this.boss = boss; this.nextFn = next; this.t = 0; this.again = !!again; this.magna = boss.id === 'magna'; this.abyss = boss.id === 'zoraku'; }
  enter() { Music.stop(0.3); SFX.play('aura'); }
  update(ev) {
    this.t++;
    if (this.t === 30) Announcer.say(this.abyss ? 'Warning. The abyss wakes.' : this.magna ? 'Warning. The owner has arrived.' : this.again ? 'Warning. The Black Sun rises again.' : 'Warning. The Black Sun approaches.', { pitch: this.abyss ? 0.22 : this.magna ? 0.45 : 0.3 });
    if (this.t % 40 === 1) SFX.play(this.magna && this.t % 80 === 1 ? 'bell' : 'aura');
    if (this.t > 240 || (this.t > 60 && (ev.any.confirm || ev.mouse.click))) Game.go(this.nextFn());
  }
  render(time) {
    const ctx = R.fgCtx, bg = R.bgCtx, t = this.t, M = this.magna, Z = this.abyss;
    const hot = Z ? '#3a7aff' : M ? '#ffc400' : '#ff2a4a', deep = Z ? ['#02040e', '#050a1c'] : M ? ['#1a1404', '#0c0a02'] : ['#2a0008', '#140004'];
    bg.fillStyle = (t >> 4) % 2 ? deep[0] : deep[1]; bg.fillRect(0, 0, UI_W, UI_H);
    if (Z) for (let i = 0; i < 46; i++) {   // blue embers rising off the floor
      const x = (i * 137.5) % UI_W + Math.sin(t * 0.03 + i) * 8, y = UI_H + 20 - ((t * (0.7 + (i % 5) * 0.35) + i * 53) % (UI_H + 40));
      bg.fillStyle = rgba(i % 4 ? '#2a5aff' : '#9ae0ff', 0.25 + (i % 3) * 0.15); bg.fillRect(x, y, 2 + (i % 3), 3 + (i % 4) * 2);
    }
    if (M) { bg.strokeStyle = 'rgba(255,196,0,0.12)'; bg.lineWidth = 1; for (let x = (t * 0.5) % 24; x < UI_W; x += 24) { bg.beginPath(); bg.moveTo(x, 0); bg.lineTo(x, UI_H); bg.stroke(); } for (let y = 0; y < UI_H; y += 24) { bg.beginPath(); bg.moveTo(0, y); bg.lineTo(UI_W, y); bg.stroke(); } }   // blueprint grid
    ctx.clearRect(0, 0, UI_W, UI_H);
    for (let i = 0; i < 2; i++) {
      const y = i ? 290 : 50;
      ctx.fillStyle = hot; ctx.fillRect(0, y, UI_W, 22);
      ctx.save(); ctx.beginPath(); ctx.rect(0, y, UI_W, 22); ctx.clip();
      const span = UI_W + 90;
      for (let k = 0; k < 8; k++) inkText(ctx, Z ? (k % 2 ? 'THE ABYSS' : 'WARNING') : M ? (k % 2 ? 'CONDEMNED' : 'WARNING') : 'WARNING', ((((k * span / 8 + t * (i ? -2 : 2)) % span) + span) % span) - 45, y + 11, 13, '#0b0710', 'center', { lw: 0 });
      ctx.restore();
    }
    const look = fighterLook(this.boss, 0, 0);
    const por = getPortrait(this.boss.id + ':0:0w', look, 180, 'shout', 0, null);
    ctx.globalAlpha = clamp((t - 20) / 30, 0, 1);
    ctx.drawImage(por, 230, 84, 180, 180);
    ctx.globalAlpha = 1;
    drawGraffiti(ctx, Z ? 'THE ABYSS WAKES' : M ? 'THE OWNER ARRIVES' : this.again ? 'IT RISES AGAIN' : 'HERE COMES', 320, 120, 26, { fill: ['#ffffff', hot], drips: false }, 1, clamp((t - 40) / 20, 0, 1));
    drawGraffiti(ctx, Z ? 'ZORAKU' : M ? 'THE ARCHITECT' : 'THE BLACK SUN', 320, 250, 40, { fill: ['#ffffff', hot, Z ? '#0a1a5a' : M ? '#4a3000' : '#5a0010'], glow: hot, drips: true }, 1, clamp((t - 60) / 20, 0, 1));
    R.frame(null, null, time);
  }
}
/** After the secret boss falls with no continues used: the floor of Magna Tower cracks, breaks and drops away into blue fire. */
class AbyssOpensScene {
  constructor(next) {
    this.nextFn = next; this.t = 0; this.shake = 0; const r = RNG(91);
    this.chunks = Array.from({ length: 40 }, (_, i) => ({ x: (i % 10) * 70 + 15 + (r() - 0.5) * 16, y: Math.floor(i / 10) * 100 + 40 + (r() - 0.5) * 16, vx: (r() - 0.5) * 1.5, vy: 0, rot: 0, vr: (r() - 0.5) * 0.06, s: 1,
      delay: Math.hypot((i % 10) - 4.5, Math.floor(i / 10) - 1.5) * 6 + r() * 10, col: shade('#5a5662', (r() - 0.5) * 0.3),
      pts: Array.from({ length: 6 }, (_, j) => { const a = j / 6 * TAU + r() * 0.5, rr = 56 + r() * 16; return [Math.cos(a) * rr, Math.sin(a) * rr]; }) }));
  }
  enter() { Music.stop(0.3); SFX.play('aura'); }
  update(ev) {
    this.t++; const t = this.t;
    if (t === 24 || t === 70 || t === 108) { SFX.play('hit', { lvl: 2 }); this.shake = 10 + t / 12; }
    if (t === 136) { SFX.play('ko'); SFX.play('fall'); this.shake = 20; R.flashWhite = 0.7; }
    if (t === 190) Announcer.say('Something is under the tower.', { pitch: 0.22 });
    if (t > 136) for (const c of this.chunks) if (t - 136 > c.delay) { c.vy += 0.35; c.y += c.vy; c.x += c.vx; c.rot += c.vr; c.s = Math.max(0, c.s - 0.014); }
    if (R.flashWhite > 0) R.flashWhite = Math.max(0, R.flashWhite - 0.03);
    this.shake *= 0.88;
    if (t > 330 || (t > 60 && (ev.any.confirm || ev.any.start || ev.mouse.click))) Game.go(this.nextFn());
  }
  render(time) {
    const ctx = R.fgCtx, bg = R.bgCtx, t = this.t, cx = UI_W / 2, cy = UI_H / 2;
    ctx.clearRect(0, 0, UI_W, UI_H);
    // the abyss under the floor: black, blue fire at the bottom of it
    const g = bg.createRadialGradient(cx, cy, 10, cx, cy, UI_W * 0.6);
    g.addColorStop(0, '#3a7aff'); g.addColorStop(0.18, '#0c1e6a'); g.addColorStop(0.55, '#02040e'); g.addColorStop(1, '#000000');
    bg.fillStyle = g; bg.fillRect(0, 0, UI_W, UI_H);
    for (let i = 0; i < 50; i++) { const a = i * 2.4 + t * 0.004, d = ((t * (1 + (i % 4) * 0.4) + i * 37) % 260) * (UI_W / 520);
      bg.fillStyle = rgba(i % 3 ? '#5a9aff' : '#cfefff', 0.5 * (1 - d / 320)); bg.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.6, 2, 2); }
    ctx.save(); ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    const crack = (k, seed, w, col) => { if (k <= 0) return; const r = RNG(seed); ctx.strokeStyle = col; ctx.lineCap = 'round';
      for (let i = 0; i < 9; i++) { let x = cx + (r() - 0.5) * 40, y = cy + (r() - 0.5) * 30, a = i / 9 * TAU + r() * 0.5; const len = (120 + r() * 200) * k; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y);
        for (let d = 0; d < len; d += 12) { a += (r() - 0.5) * 0.8; x += Math.cos(a) * 12; y += Math.sin(a) * 12 * 0.7; ctx.lineTo(x, y); } ctx.stroke(); } };
    if (t < 136) {   // the floor: concrete, cracking under every hit, blue light leaking through
      ctx.fillStyle = '#4a4652'; ctx.fillRect(-20, -20, UI_W + 40, UI_H + 40);
      const r = RNG(5); for (let i = 0; i < 160; i++) { ctx.fillStyle = rgba(r() < 0.5 ? '#2a2630' : '#6a6672', 0.4); ctx.fillRect(r() * UI_W, r() * UI_H, 2 + r() * 6, 2 + r() * 4); }
      ctx.fillStyle = '#ffc400'; for (let x = -40; x < UI_W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 30); ctx.lineTo(x + 30, 30); ctx.lineTo(x + 50, 44); ctx.lineTo(x + 20, 44); ctx.fill(); }
      for (const [s0, seed] of [[24, 3], [70, 8], [108, 13]]) { const k = clamp((t - s0) / 12, 0, 1); crack(k, seed, 7, rgba('#3a7aff', 0.35 + (t - s0) / 300)); crack(k, seed, 2.2, '#0b0710'); }
      if (t > 108) { ctx.fillStyle = rgba('#5a9aff', 0.2 * Math.sin((t - 108) * 0.5) ** 2); ctx.fillRect(0, 0, UI_W, UI_H); }
    } else for (const c of this.chunks) {   // and then it goes
      if (c.s <= 0) continue;
      ctx.save(); ctx.translate(cx + (c.x - cx) * (0.6 + c.s * 0.4), cy + (c.y - cy) * (0.6 + c.s * 0.4)); ctx.rotate(c.rot); ctx.scale(c.s, c.s);
      ctx.fillStyle = shade(c.col, -(1 - c.s) * 0.7); ctx.strokeStyle = '#0b0710'; ctx.lineWidth = 2; ctx.beginPath(); c.pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = rgba('#5a9aff', 0.6 * c.s); ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    if (t > 150) drawGraffiti(ctx, 'THE FLOOR GIVES WAY', cx, 120, 34, { fill: ['#ffffff', '#9ae0ff', '#2a5aff'], glow: '#3a7aff', drips: true }, t < 160 ? 1.6 - (t - 150) / 10 * 0.6 : 1, clamp((t - 150) / 8, 0, 1));
    if (t > 200) { ctx.save(); ctx.globalAlpha = clamp((t - 200) / 20, 0, 1);
      inkText(ctx, 'NO CONTINUES. NO WAY BACK UP.', cx, 232, 12, '#ffffff', 'center', { lw: 3 });
      inkText(ctx, 'FINAL SECRET  •  THE ABYSS', cx, 252, 10, '#5a9aff', 'center', { lw: 2 }); ctx.restore(); }
    R.frame(null, null, time);
  }
}
class ContinueScene {
  constructor(run) { this.run = run; this.t = 0; this.n = 9; }
  enter() { Music.play('shiki'); }
  update(ev) {
    this.t++;
    if (this.t % 60 === 0) { this.n--; SFX.play('tick'); if (this.n < 0) { Game.go(new GameOverScene()); return; } }
    if (this.t > 20 && (ev.any.confirm || ev.any.start || ev.mouse.click)) { SFX.play('select'); this.run.continues++; Game.go(this.run.next()); }
    if (ev.any.cancel && this.t > 20) { this.n = Math.max(0, this.n - 1); this.t = Math.floor(this.t / 60) * 60 + 59; }
  }
  render(time) {
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, this.t / 60, 'rgba(10,6,16,0.7)');
    const p = this.run.p1, look = fighterLook(p.def, p.costume, p.palette);
    ctx.drawImage(getPortrait(p.def.id + ':' + p.costume + ':' + p.palette, look, 160, this.n < 4 ? 'ko' : 'hurt', 3, null), 60, 90);
    drawGraffiti(ctx, 'CONTINUE?', 420, 110, 40, { fill: ['#ffffff', '#ffd23a'], drips: true });
    drawGraffiti(ctx, String(Math.max(0, this.n)), 420, 210, 90, { fill: ['#ffffff', '#ff3a3a'], drips: true }, 1 + Math.max(0, 0.3 - (this.t % 60) * 0.02));
    inkText(ctx, 'CONFIRM to continue', 420, 300, 11, '#ffffff', 'center', { lw: 3 });
    R.frame(null, null, time);
  }
}
class GameOverScene {
  constructor() { this.t = 0; }
  enter() { Music.stop(1); Announcer.say('Game over', { pitch: 0.4 }); }
  update(ev) { this.t++; if (this.t > 200 || (this.t > 40 && (ev.any.confirm || ev.mouse.click))) Game.go(new TitleScene()); }
  render(time) {
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    R.bgCtx.fillStyle = '#000'; R.bgCtx.fillRect(0, 0, UI_W, UI_H);
    drawGraffiti(ctx, 'GAME OVER', UI_W / 2, UI_H / 2, 56, { fill: ['#ffffff', '#ff3a3a', '#5a0010'], drips: true }, 1, clamp(this.t / 30, 0, 1));
    R.frame(null, null, time);
  }
}
/** Arcade ending: three acts. 1. the champion over the fallen boss at the Eclipse, 2. back home on their own stage, 3. the end card. */
class EndingScene {
  constructor(run) {
    this.run = run; this.t = 0; this.shake = 0;
    const p = run.p1, d = p.def;
    this.def = d; this.end = endingFor(d);
    this.trueEnd = run.idx > run.total && run.secret && run.secret.opps[0].id === 'magna';   // beat the Architect: the true ending
    this.abyssEnd = !!run.abyss && run.idx > run.total + 1;   // beat Zoraku too: the city is saved from what was under it
    if (this.abyssEnd) this.trueEnd = true;
    this.fallen = this.abyssEnd ? run.abyss.opps[0] : this.trueEnd ? run.secret.opps[0] : run.ladder[run.ladder.length - 1] || ROSTER_BY_ID.vanta;
    this.firstStage = this.abyssEnd ? 'abyss' : this.trueEnd ? 'tower' : 'eclipse';
    if (this.trueEnd) this.end = Object.assign({}, this.end, { beats: [this.abyssEnd ? ABYSS_ENDING(d) : TRUE_ENDING(d)].concat(this.end.beats.slice(1)) });
    this.homeId = STAGES[d.stage] ? d.stage : 'alley';
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 150);
    this.P = Pose.make(); this.P2 = Pose.make();
    this.look = fighterLook(d, p.costume, p.palette);
    this.hero = this.model(this.look, 61);
    this.foe = this.model(fighterLook(this.fallen, 0, this.fallen.id === d.id ? 1 : 0), 62);
    this.foe.fm.repaint(3);
    this.stage = null; this.stageId = null;
    this.setAct(0);
  }
  model(look, seed) {
    const fm = buildFighterModel(look.spec, look.colors, seed), h = new THREE.Group();
    h.add(fm.root); fm.root.rotation.y = YAW; this.scene.add(h);
    return { fm, h };
  }
  enter() {
    Music.play(this.def.theme || 'title', { fade: 0.4 });
    SFX.play('cheer', { v: 1.5 });
  }
  exit() {
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
    for (const m of [this.hero, this.foe]) m.fm.tex.dispose();
    PSXU.uDarken.value = 0; R.flashWhite = 0;
  }
  setAct(i) {
    this.act = i; this.at = 0; this.typed = 0;
    const want = i === 0 ? this.firstStage : i === 1 ? this.homeId : null;
    if (want && want !== this.stageId) {
      if (this.stage) { this.scene.remove(this.stage.group); this.stage.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); }
      this.stage = buildStage(want); this.stageId = want; this.scene.add(this.stage.group);
    }
    if (i > 0) { R.flashWhite = 0.6; SFX.play('spray'); }
  }
  actLen() { const b = this.end.beats[this.act] || ''; return this.act < 2 ? Math.max(420, b.length / 1.1 + 300) : Infinity; }
  update(ev) {
    this.t++; this.at++;
    if (R.flashWhite > 0) R.flashWhite = Math.max(0, R.flashWhite - 0.04);
    this.shake *= 0.86;
    const beat = this.end.beats[this.act] || '';
    this.typed = Math.min(beat.length, this.typed + 1.1);
    if (this.t > 30 && (ev.any.confirm || ev.any.start || ev.mouse.click)) {
      if (this.typed < beat.length) this.typed = beat.length;
      else if (this.act < 2) { this.setAct(this.act + 1); return; }
      else if (this.at > 100) { SFX.play('confirm'); Game.go(new TitleScene()); return; }
    }
    if (this.at >= this.actLen()) { this.setAct(this.act + 1); return; }
    const a = this.act, at = this.at;
    if (a === 0 && at === 40) Announcer.say(this.abyssEnd ? 'The abyss is sealed. The city is yours.' : this.def.boss ? 'The Black Sun remains.' : this.trueEnd ? 'The Architect has fallen. The city is yours.' : 'Congratulations! You are the new king of the underground.', { pitch: this.def.boss ? 0.3 : 0.55 });
    if (a < 2 && this.stage && at % 100 === 20) this.stage.hype(1);
    if (a === 1 && at === 30) SFX.play('cheer', { v: 1.2 });
    if (a === 2 && at === 150) { SFX.play('hit', { lvl: 2 }); SFX.play('ko'); this.shake = 12; }
  }
  /** pose a model, solve its legs and push it into the scene */
  place(m, P, x, facing) {
    solveLegIK(P, m.fm.dims); m.fm.applyPose(P);
    m.h.position.set(x, 0, 0); m.h.scale.x = facing; m.h.visible = true;
    m.h.updateMatrixWorld(true); updateDangles(m.fm, null);
  }
  render(time) {
    const ctx = R.fgCtx, a = this.act, at = this.at, t = this.t, d = this.def;
    R.bgCtx.clearRect(0, 0, UI_W, UI_H); ctx.clearRect(0, 0, UI_W, UI_H);
    if (a === 2) { this.renderCard(ctx, time); return; }
    const style = d.style || 'shoto', cam = this.cam;
    applyStageLight(STAGES[this.stageId]); this.stage.update(t / 60);
    PSXU.uDarken.value = 0;
    if (a === 0) {
      // the champion's win pose over the fallen boss
      this.P.set(Pose.from((WIN_POSES[style] || WIN_POSES.shoto)[0], stanceBase(style)));
      Pose.add(this.P, 'chest', Math.sin(t / 60 * 2) * 2, 0, 0);
      this.place(this.hero, this.P, -0.55, 1);
      const fs = this.fallen.style || 'shoto';
      Pose.copy(this.P2, genPose('lie', fs, this.foe.fm.dims));
      this.place(this.foe, this.P2, 0.55, -1);
      if (at < 170) {
        // low on the fallen king, drifting toward the champion's feet
        const k = easeInOut(at / 170);
        cam.position.set(2.6 - k * 0.9, 0.38, 1.9 + k * 0.3); cam.lookAt(1.3 - k * 0.4, 0.3, 0);
      } else {
        // low hero angle that orbits round the champion with the boss in the background
        const k = easeInOut(clamp((at - 170) / 330, 0, 1)), H = this.hero.fm.dims.H || 1;
        cam.position.set(-0.55 + lerp(-2.3, 1.9, k) * H, lerp(0.55, 1.05, k) * H, lerp(3.5, 4.1, k) * H); cam.lookAt(-0.55 + k * 0.55, lerp(1.2, 1.05, k) * H, 0);
      }
    } else {
      // home: idle, then settle into the signature pose while the camera cranes in
      this.foe.h.visible = false;
      poseIdle(this.P, style, t);
      const k2 = easeInOut(clamp((at - 220) / 40, 0, 1));
      if (k2 > 0) Pose.lerp(this.P, this.P, Pose.from((INTRO_POSES[style] || INTRO_POSES.shoto)[0], stanceBase(style)), k2);
      this.place(this.hero, this.P, 0, 1);
      const k = easeInOut(clamp(at / 420, 0, 1)), H = this.hero.fm.dims.H || 1;
      cam.position.set(lerp(-3.2, 1.4 * H, k), lerp(3.4, 1.25 * H, k), lerp(8.5, 3.1 * H, k)); cam.lookAt(lerp(0, -0.05, k), lerp(2.2, 1.15 * H, k), lerp(-3, 0, k));
    }
    cam.position.x += (Math.random() - 0.5) * this.shake * 0.02;
    // title slam at the start of act 1
    if (a === 0 && at < 160) {
      const al = clamp(at / 15, 0, 1) * clamp((160 - at) / 30, 0, 1);
      const sz = Math.min(40, 520 / (this.end.title.length * 0.62));
      drawGraffiti(ctx, this.end.title, UI_W / 2, 150, sz, { fill: ['#ffffff', d.color || '#ffd23a', shade(d.color || '#ffd23a', -0.45)], glow: d.color || '#ffd23a', drips: true }, at < 12 ? 1.6 - at / 12 * 0.6 : 1, al);
    }
    this.drawBars(ctx, at);
    R.frame(this.scene, cam, time);
  }
  /** letterbox, location tag and the typed caption */
  drawBars(ctx, at) {
    const top = 28, bot = 74, d = this.def, st = STAGES[this.stageId];
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, UI_W, top); ctx.fillRect(0, UI_H - bot, UI_W, bot);
    inkText(ctx, d.name + (this.abyssEnd ? '  •  THE LAST ENDING' : this.trueEnd ? '  •  TRUE ENDING' : '  •  ENDING'), 14, 15, 10, d.color || '#ffd23a', 'left', { lw: 2 });
    if (st) inkText(ctx, st.name + '  •  ' + (st.sub || ''), UI_W - 14, 15, 9, '#9ae000', 'right', { lw: 2, italic: false, weight: 700 });
    const beat = this.end.beats[this.act] || '';
    ctx.save(); ctx.fillStyle = '#fff'; ctx.font = 'italic 700 12px Georgia, serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    wrapText(ctx, beat.slice(0, Math.floor(this.typed)), 40, UI_H - bot + 16, UI_W - 80, 16);
    ctx.restore();
    if (this.typed >= beat.length && (this.t >> 4) % 2) inkText(ctx, '▶', UI_W - 24, UI_H - 14, 9, '#ffd23a', 'right', { lw: 2, italic: false });
    if (at < 20) { ctx.fillStyle = rgba('#000000', 1 - at / 20); ctx.fillRect(0, 0, UI_W, UI_H); }
  }
  /** act 3: portrait, title, closing line, THE END, score */
  renderCard(ctx, time) {
    const d = this.def, at = this.at, p = this.run.p1, col = d.color || '#ffd23a';
    PSXU.uDarken.value = 0;
    drawWallBG(R.bgCtx, this.t / 60, 'rgba(10,6,16,0.72)');
    ctx.save(); ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    const slide = easeOut(clamp(at / 24, 0, 1));
    ctx.fillStyle = rgba(col, 0.85); ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(250 * slide, 60); ctx.lineTo(190 * slide, 300); ctx.lineTo(0, 300); ctx.fill();
    ctx.drawImage(getPortrait(d.id + ':' + p.costume + ':' + p.palette, this.look, 200, 'win', 0, null), -200 + 220 * slide, 80);
    const sz = Math.min(34, 360 / (this.end.title.length * 0.62));
    drawGraffiti(ctx, this.end.title, 430, 62, sz, { fill: ['#ffffff', col, shade(col, -0.45)], glow: col, drips: true }, 1, clamp(at / 20, 0, 1));
    inkText(ctx, (d.full || d.name).toUpperCase(), 430, 96, 10, '#ffd23a', 'center', { lw: 2 });
    ctx.fillStyle = 'rgba(11,7,16,0.82)'; ctx.fillRect(250, 112, 360, 74);
    const beat = this.end.beats[2] || '';
    ctx.fillStyle = '#fff'; ctx.font = 'italic 700 14px Georgia, serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    wrapText(ctx, beat.slice(0, Math.floor(this.typed)), 430, 136, 330, 20);
    ctx.textAlign = 'left';
    if (at >= 150) drawGraffiti(ctx, 'THE END', 430, 232, 44, { fill: ['#ffffff', '#ffe14a', '#ff7a1a'], glow: '#ffffff', drips: true }, at < 160 ? 1.8 - (at - 150) / 10 * 0.8 : 1, clamp((at - 150) / 6, 0, 1));
    if (at >= 170) inkText(ctx, 'SCORE ' + this.run.score + '   CONTINUES ' + this.run.continues, 430, 286, 11, '#ffd23a', 'center', { lw: 3 });
    if (at >= 190 && this.trueEnd) inkText(ctx, this.abyssEnd ? '★ THE ABYSS SEALED: EVERY BOSS DEFEATED ★' : '★ TRUE ENDING: THE ARCHITECT DEFEATED ★', 430, 268, 9, this.abyssEnd ? '#5a9aff' : '#ffc400', 'center', { lw: 2 });
    ctx.restore();
    if (at > 100 && (this.t >> 4) % 2) inkText(ctx, 'PRESS CONFIRM', 430, 330, 11, '#ffffff', 'center', { lw: 3 });
    if (at < 12) { ctx.fillStyle = rgba('#ffffff', 0.6 * (1 - at / 12)); ctx.fillRect(0, 0, UI_W, UI_H); }
    R.frame(null, null, time);
  }
}

/* ------------------------------------------------------------ options */
const OPTION_ROWS = [
  { key: 'difficulty', label: 'CPU DIFFICULTY', vals: [1, 2, 3, 4, 5, 6, 7, 8] },
  { key: 'roundsToWin', label: 'ROUNDS TO WIN', vals: [1, 2, 3] },
  { key: 'timer', label: 'ROUND TIMER', vals: [30, 60, 99, 0], fmt: v => v ? String(v) : '∞' },
  { key: 'musicVol', label: 'MUSIC VOLUME', vals: [0, 0.2, 0.35, 0.55, 0.75, 1], fmt: v => Math.round(v * 100) + '%' },
  { key: 'sfxVol', label: 'SFX VOLUME', vals: [0, 0.2, 0.4, 0.6, 0.8, 1], fmt: v => Math.round(v * 100) + '%' },
  { key: 'voice', label: 'ANNOUNCER', vals: [true, false], fmt: v => v ? 'ON' : 'OFF' },
  { key: 'crt', label: 'CRT FILTER', vals: [true, false], fmt: v => v ? 'ON' : 'OFF' },
  { key: 'dither', label: '15-BIT DITHER', vals: [true, false], fmt: v => v ? 'ON' : 'OFF' },
  { key: 'jitter', label: 'VERTEX JITTER', vals: [0, 1, 2], fmt: v => ['OFF', 'PSX', 'HEAVY'][v] },
  { key: 'affine', label: 'AFFINE TEXTURES', vals: [true, false], fmt: v => v ? 'ON' : 'OFF' },
  { key: 'res', label: 'INTERNAL RES', vals: [0, 1, 2], fmt: v => RES_TABLE[v].join('x') },
  { key: 'touch', label: 'TOUCH CONTROLS', vals: ['auto', 'on', 'off'], fmt: v => v.toUpperCase() },
];
class OptionsScene {
  constructor() { this.sel = 0; this.t = 0; }
  enter() { }
  update(ev) {
    this.t += 1 / 60;
    const n = OPTION_ROWS.length + 1;
    const r = UI.list(ev, n, this.sel, i => [120, 50 + i * 22, 400, 19]);
    this.sel = r.sel;
    if (r.back || UI.backButton(R.fgCtx, ev) || (r.act && this.sel === n - 1)) { SFX.play('cancel'); saveOptions(); Game.go(new MainMenuScene(5)); return; }
    const row = OPTION_ROWS[this.sel];
    if (row && (ev.any.left || ev.any.right || r.act)) {
      const d = ev.any.left ? -1 : 1, i = row.vals.indexOf(Options[row.key]);
      Options[row.key] = row.vals[((i < 0 ? 0 : i) + d + row.vals.length) % row.vals.length];
      SFX.play('move'); this.apply();
    }
  }
  apply() { R.setRes(Options.res); R.applySnap(); PSXU.uAffine.value = Options.affine ? 1 : 0; AudioSys.setVolumes(); saveOptions(); }
  render(time) {
    const S = menuShowcase(); S.update(Game.t);
    R.bgCtx.clearRect(0, 0, UI_W, UI_H);
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    ctx.fillStyle = 'rgba(8,4,12,0.72)'; ctx.fillRect(0, 0, UI_W, UI_H);
    drawGraffiti(ctx, 'OPTIONS', UI_W / 2, 28, 30, { fill: ['#ffffff', '#5affff'], drips: false });
    OPTION_ROWS.concat([{ label: 'BACK' }]).forEach((o, i) => {
      const y = 50 + i * 22, sel = i === this.sel;
      UI.plate(ctx, 120, y, 400, 19, sel ? '#2a5aff' : 'rgba(30,24,44,0.85)', { slant: 6 });
      inkText(ctx, o.label, 136, y + 10, 11, '#ffffff', 'left', { lw: 2 });
      if (o.key) { const v = Options[o.key]; inkText(ctx, '◀ ' + (o.fmt ? o.fmt(v) : String(v)) + ' ▶', 506, y + 10, 11, sel ? '#ffd23a' : '#c8c8d8', 'right', { lw: 2 }); }
    });
    UI.backButton(ctx, null);
    S.render(time);
  }
}

/* ------------------------------------------------------------ how to play + remap */
const KEY_ACTIONS = ['up', 'down', 'left', 'right', 'LP', 'MP', 'HP', 'LK', 'MK', 'HK', 'SP', 'START', 'TAUNT'];
const HOWTO_PAGES = [
  { title: 'CONTROLS', lines: [
    'P1 keyboard:  WASD move  •  U I O = Light / Medium / Heavy PUNCH  •  J K L = Light / Medium / Heavy KICK',
    '              SPACE = SP (modern special button)  •  T = TAUNT  •  ENTER = start / pause',
    'P2 keyboard:  ARROWS move  •  Numpad 7 8 9 punches  •  Numpad 4 5 6 kicks  •  Numpad 0 = SP  •  Numpad . = TAUNT',
    '              (no numpad? Insert/Home/PageUp punches, Delete/End/PageDown kicks, \\ = taunt)',
    'Gamepad:  X Y RB = punches  •  A B RT = kicks  •  LB = SP  •  SELECT / VIEW = TAUNT  •  START = pause',
    'Phone / tablet: on-screen STICK + LP MP HP / LK MK HK + SP, TAUNT and ❚❚ pause. In menus LP = confirm, MP = back, or just tap.',
    'Menus: arrows/WASD + U/Enter to confirm, I/Esc to go back, or use the mouse.',
    'Press HP in this screen to REMAP keys for P1, HK for P2.' ] },
  { title: 'FUNDAMENTALS', lines: [
    'Hold BACK to block high and mid attacks. Hold DOWN-BACK to block lows. Overheads and jump-ins must be blocked standing.',
    'Double-tap forward / back to dash / backdash.  LP+LK together = throw (hold back for a back throw).',
    'Grabbed? Press LP+LK within 10 frames to TECH the throw.',
    'TAUNT: HP+HK together (or the taunt key). Hold a direction to pick one of four: neutral, forward, back or down. Every fighter has their own set and lines. A taunting fighter takes COUNTER hits, but a finished taunt builds a little meter.',
    'Chains: Light attacks chain into Light or Medium, Mediums into Heavies (L > M > H).',
    'Cancel a connecting normal into a special, and a special into a Super Art.',
    'Big hits cause hitstop, screen shake and knockdowns. Too much damage at once fills the STUN bar.',
    'Damage scales down the longer a combo runs - watch the live hit counter.' ] },
  { title: 'PARRY', lines: [
    'The heart of the game. Tap FORWARD just before a high/mid attack lands to PARRY it (blue flash).',
    'Tap DOWN just before a LOW attack lands to parry low.  Tap forward in the air to AIR PARRY.',
    'A parry takes no damage, freezes the attacker and leaves YOU free to act first: punish!',
    'Parry while blocking (a tighter 3-frame window) for a RED PARRY.',
    'Every hit of a multi-hit super can be parried, one tap per hit.',
    'Missing a parry locks you out of parrying for a moment - don\'t mash forward.' ] },
  { title: 'METER: EX, SUPER, ULTIMATE', lines: [
    'The 3-bar gauge fills by attacking, getting hit and parrying.',
    'EX SPECIAL (half bar): do a special with TWO punches or TWO kicks - faster, more hits, often invincible.',
    'SUPER ART (1 bar):  ↓↘→↓↘→ + P.  Stage darkens, portrait cut-in, big multi-hit damage.',
    'ULTIMATE (3 bars):  ↓↘→↓↘→ + K.  If it connects it becomes a full cinematic sequence.',
    'MODERN CONTROLS: SP alone / →+SP / ←+SP / ↓+SP perform specials (15% less damage).',
    'Modern: SP+HP = Super Art, SP+HK = Ultimate, SP + two buttons = EX.' ] },
  { title: 'BATTLE DAMAGE & MODES', lines: [
    'Fighters wear the fight: sweat and dust under 65% health, bruises, cuts and torn clothes under 30%.',
    'Lose a round and the damage carries into the next one - on the 3D model AND the HUD portrait.',
    'ARCADE: 10 levels - rivals, a bonus round, your shadow, the Enforcer and Vanta. Clear it with no continues and the true final boss, MAGNA the Architect, shows up on the 88th floor of her tower.',
    'SURVIVAL: endless one-round fights; health carries over (+20% heal). Vanta crashes every 10th fight.',
    'TIME ATTACK: six fights against the clock. A loss means a retry with a 10 second penalty.',
    'TEAM BATTLE: pick 3. The winner of each bout stays in with their health; first team wiped out loses.',
    'ONLINE: host a match and share its code, or join an open one. A short input delay is set from your ping.',
    'TRAINING: pause (Enter/Esc) for hitbox display, frame data, dummy guard / parry / CPU settings.',
    'CREATE-A-FIGHTER: design a fighter, pick a style, specials, Super and Ultimate, edit combo routes,',
    'then test it immediately in Training or Versus. Customs appear in every offline character select.' ] },
];
class HowToScene {
  constructor() { this.page = 0; this.t = 0; this.remap = null; }
  update(ev) {
    this.t += 1 / 60;
    if (this.remap) {
      const code = Keys.lastCode;
      if (code === 'Escape') { this.remap = null; SFX.play('cancel'); return; }
      if (code && this.wait > 6) {
        Options.keys[this.remap.p][KEY_ACTIONS[this.remap.i]] = code; SFX.play('confirm');
        this.remap.i++; this.wait = 0;
        if (this.remap.i >= KEY_ACTIONS.length) { this.remap = null; saveOptions(); refreshGameKeys(); }
      }
      this.wait++;
      return;
    }
    if (ev.any.left) { this.page = (this.page + HOWTO_PAGES.length - 1) % HOWTO_PAGES.length; SFX.play('move'); }
    if (ev.any.right || (ev.any.confirm && !ev.mouse.click)) { this.page = (this.page + 1) % HOWTO_PAGES.length; SFX.play('move'); }
    if (ev.mouse.click) { if (ev.mouse.x > UI_W / 2) this.page = (this.page + 1) % HOWTO_PAGES.length; else if (ev.mouse.y < UI_H - 30) this.page = (this.page + HOWTO_PAGES.length - 1) % HOWTO_PAGES.length; SFX.play('move'); }
    if (this.page === 0 && ev.p1.alt) { this.remap = { p: 'p1', i: 0 }; this.wait = 0; SFX.play('confirm'); }
    if (this.page === 0 && ev.p1.alt2) { this.remap = { p: 'p2', i: 0 }; this.wait = 0; SFX.play('confirm'); }
    if (ev.any.cancel || UI.backButton(R.fgCtx, ev)) { SFX.play('cancel'); Game.go(new MainMenuScene(6)); }
  }
  render(time) {
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    drawWallBG(R.bgCtx, this.t, 'rgba(10,6,16,0.72)');
    const pg = HOWTO_PAGES[this.page];
    drawGraffiti(ctx, pg.title, UI_W / 2, 30, 26, { fill: ['#ffffff', '#ffe14a', '#ff7a1a'], drips: false });
    ctx.fillStyle = 'rgba(11,7,16,0.85)'; ctx.fillRect(20, 58, 600, 250);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 10px Verdana, sans-serif'; ctx.textBaseline = 'middle';
    let y = 76;
    for (const l of pg.lines) { ctx.fillStyle = l.startsWith(' ') ? '#c0c0d0' : '#ffffff'; wrapText(ctx, l, 34, y, 572, 13); y += ctx.measureText(l).width > 572 ? 30 : 22; }
    if (this.page === 0) {
      const k1 = Options.keys.p1, k2 = Options.keys.p2;
      ctx.font = '700 8px monospace'; ctx.fillStyle = '#9ff0ff';
      ctx.fillText('P1: ' + KEY_ACTIONS.map(a => a + '=' + (k1[a] || '').replace('Key', '').replace('Numpad', 'Num')).join(' '), 34, 278);
      ctx.fillStyle = '#ff9adf';
      ctx.fillText('P2: ' + KEY_ACTIONS.map(a => a + '=' + (k2[a] || '').replace('Key', '').replace('Numpad', 'Num').replace('Arrow', '').replace('Decimal', '.')).join(' '), 34, 292);
    }
    if (this.remap) {
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(140, 120, 360, 90);
      inkText(ctx, 'REMAP ' + this.remap.p.toUpperCase(), UI_W / 2, 142, 16, '#ffd23a', 'center', { lw: 3 });
      inkText(ctx, 'Press a key for:  ' + KEY_ACTIONS[this.remap.i], UI_W / 2, 172, 14, '#ffffff', 'center', { lw: 3 });
      inkText(ctx, 'ESC cancels', UI_W / 2, 196, 9, '#c0c0d0', 'center', { lw: 2 });
    }
    inkText(ctx, '◀ ' + (this.page + 1) + ' / ' + HOWTO_PAGES.length + ' ▶', UI_W / 2, 326, 12, '#ffffff', 'center', { lw: 3 });
    UI.backButton(ctx, null);
    R.frame(null, null, time);
  }
}

/* =============================================================================
   07_stages.js : procedural low-poly urban stages. Gritty concrete, graffiti,
   animated crowds, flickering neon and per-stage vertex lighting rigs.
   Fight plane is z = 0; the camera sits at +z looking down -z.
   ========================================================================== */

const STAGE_W = 6.4;           // half width of the playable floor
const _texCache = new Map();
function cachedTex(key, w, h, paint, opt = { repeat: true, mip: false }) {
  let t = _texCache.get(key);
  if (!t) {
    const c = makeCanvas(w, h), x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    paint(x, w, h, RNG(hashStr(key)));
    t = canvasTex(c, opt);
    _texCache.set(key, t);
  }
  return t;
}

/* ---------------------------------------------------------- surface painters */
const Paint = {
  asphalt(x, w, h, r, o = {}) {
    x.fillStyle = o.base || '#34343c'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { x.fillStyle = rgba(r() < 0.5 ? '#000000' : '#ffffff', 0.04 + r() * 0.05); x.fillRect(r() * w, r() * h, 6 + r() * 30, 4 + r() * 16); }
    grit(x, 0, 0, w, h, r, 0.35, 'rgba(0,0,0,0.35)', 'rgba(255,255,255,0.12)');
    x.strokeStyle = 'rgba(10,8,12,0.8)'; x.lineWidth = 1;
    for (let i = 0; i < 7; i++) { x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 7; k++) { px += r.range(-10, 10); py += r.range(-10, 10); x.lineTo(px, py); } x.stroke(); }
    if (o.line) { x.fillStyle = o.line; for (let i = 0; i < w; i += 32) x.fillRect(i, h * 0.72, 18, 4); }
    if (o.puddle) for (let i = 0; i < 3; i++) { x.fillStyle = rgba(o.puddle, 0.16); x.beginPath(); x.ellipse(r() * w, r() * h, 10 + r() * 20, 4 + r() * 8, 0, 0, TAU); x.fill(); }
    for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(10,10,14,0.35)'; x.beginPath(); x.ellipse(r() * w, r() * h, 6 + r() * 12, 3 + r() * 6, r() * 3, 0, TAU); x.fill(); }
  },
  brick(x, w, h, r, o = {}) {
    const base = o.base || '#7a3a2c';
    x.fillStyle = o.mortar || '#2a2024'; x.fillRect(0, 0, w, h);
    const bh = 8, bw = 16;
    for (let row = 0; row < h / bh; row++) for (let col = -1; col < w / bw + 1; col++) {
      const ox = row % 2 ? bw / 2 : 0;
      x.fillStyle = shade(base, r.range(-0.25, 0.12));
      x.fillRect(col * bw + ox + 1, row * bh + 1, bw - 2, bh - 2);
      x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(col * bw + ox + 1, row * bh + 1, bw - 2, 1);
    }
    const g = x.createLinearGradient(0, h * 0.5, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,8,10,0.6)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    grit(x, 0, 0, w, h, r, 0.12);
  },
  concrete(x, w, h, r, o = {}) {
    x.fillStyle = o.base || '#6a6a70'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) { x.fillStyle = rgba('#000000', 0.03 + r() * 0.06); x.fillRect(r() * w, r() * h, 8 + r() * 40, 8 + r() * 30); }
    x.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 0; i < w; i += 64) x.fillRect(i, 0, 2, h);
    for (let i = 0; i < h; i += 64) x.fillRect(0, i, w, 2);
    for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(30,20,10,0.18)'; const sx = r() * w; x.fillRect(sx, r() * h * 0.3, 2 + r() * 4, 20 + r() * 60); }
    grit(x, 0, 0, w, h, r, 0.25);
  },
  tiles(x, w, h, r, o = {}) {
    x.fillStyle = '#2a2a2a'; x.fillRect(0, 0, w, h);
    const t = 16;
    for (let yy = 0; yy < h; yy += t / 2) for (let xx = 0; xx < w; xx += t) { x.fillStyle = shade(o.base || '#d8d4c4', r.range(-0.12, 0.05)); x.fillRect(xx + 1, yy + 1, t - 2, t / 2 - 2); }
    if (o.stripe) { x.fillStyle = o.stripe; x.fillRect(0, h * 0.42, w, 12); x.fillStyle = shade(o.stripe, -0.3); x.fillRect(0, h * 0.42 + 10, w, 2); }
    const g = x.createLinearGradient(0, h * 0.6, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,26,20,0.6)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    grit(x, 0, 0, w, h, r, 0.1);
  },
  corrugated(x, w, h, r, o = {}) {
    const base = o.base || '#2a6aa0';
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 6) { x.fillStyle = shade(base, -0.3); x.fillRect(i, 0, 2, h); x.fillStyle = shade(base, 0.15); x.fillRect(i + 3, 0, 1, h); }
    for (let i = 0; i < 6; i++) { x.fillStyle = rgba('#7a3a14', 0.5); x.beginPath(); x.ellipse(r() * w, r() * h, 4 + r() * 14, 2 + r() * 20, 0, 0, TAU); x.fill(); }
    if (o.text) { x.fillStyle = 'rgba(255,255,255,0.85)'; x.font = 'bold 18px Impact, sans-serif'; x.fillText(o.text, 12, h * 0.4); }
    x.strokeStyle = shade(base, -0.5); x.lineWidth = 3; x.strokeRect(1, 1, w - 2, h - 2);
    grit(x, 0, 0, w, h, r, 0.15);
  },
  wood(x, w, h, r, o = {}) {
    const base = o.base || '#6a4a2e';
    for (let i = 0; i < h; i += 12) { x.fillStyle = shade(base, r.range(-0.2, 0.1)); x.fillRect(0, i, w, 11); x.fillStyle = '#1a120c'; x.fillRect(0, i + 11, w, 1);
      for (let k = 0; k < 6; k++) { x.fillStyle = rgba('#000', 0.15); x.fillRect(r() * w, i + 2 + r() * 8, 10 + r() * 30, 1); } }
    grit(x, 0, 0, w, h, r, 0.15);
  },
  windows(x, w, h, r, o = {}) {
    x.fillStyle = o.base || '#3a3040'; x.fillRect(0, 0, w, h);
    grit(x, 0, 0, w, h, r, 0.2);
    const cols = o.cols || 4, rows = o.rows || 8, ww = w / cols, wh = h / rows;
    for (let yy = 0; yy < rows; yy++) for (let xx = 0; xx < cols; xx++) {
      const lit = r() < (o.lit != null ? o.lit : 0.35);
      x.fillStyle = '#120e16'; x.fillRect(xx * ww + 3, yy * wh + 4, ww - 6, wh - 8);
      x.fillStyle = lit ? (o.litCol || '#ffd27a') : '#1e2234'; x.fillRect(xx * ww + 4, yy * wh + 5, ww - 8, wh - 10);
      if (lit) { x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(xx * ww + 4, yy * wh + 5 + (wh - 10) * 0.5, ww - 8, 1); }
      x.fillStyle = shade(o.base || '#3a3040', 0.15); x.fillRect(xx * ww + 2, yy * wh + wh - 4, ww - 4, 2);
    }
  },
  skyline(x, w, h, r, o) {
    const g = x.createLinearGradient(0, 0, 0, h);
    o.sky.forEach((c, i) => g.addColorStop(i / (o.sky.length - 1), c));
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (o.stars) for (let i = 0; i < 80; i++) { x.fillStyle = rgba('#ffffff', 0.3 + r() * 0.7); x.fillRect(r() * w, r() * h * 0.5, 1, 1); }
    if (o.moon) { x.fillStyle = o.moon; x.beginPath(); x.arc(w * 0.72, h * 0.22, 18, 0, TAU); x.fill(); x.fillStyle = rgba('#000000', 0.12); x.beginPath(); x.arc(w * 0.72 + 5, h * 0.22 - 3, 6, 0, TAU); x.fill(); }
    if (o.sun) { const sg = x.createRadialGradient(w * 0.3, h * 0.62, 0, w * 0.3, h * 0.62, 60); sg.addColorStop(0, o.sun); sg.addColorStop(1, rgba(o.sun, 0)); x.fillStyle = sg; x.fillRect(0, 0, w, h); x.fillStyle = shade(o.sun, 0.3); x.beginPath(); x.arc(w * 0.3, h * 0.62, 22, 0, TAU); x.fill(); }
    for (let layer = 0; layer < 2; layer++) {
      const bc = layer ? o.bld : mixHex(o.bld, o.sky[o.sky.length - 1], 0.3);
      let px = 0;
      while (px < w) {
        const bw = 14 + r() * 34, bh = h * (0.18 + r() * (layer ? 0.3 : 0.42));
        x.fillStyle = bc; x.fillRect(px, h - bh, bw, bh);
        if (r() < 0.3) { x.fillRect(px + bw * 0.4, h - bh - 10, 2, 10); }
        for (let yy = h - bh + 4; yy < h - 4; yy += 6) for (let xx = px + 3; xx < px + bw - 3; xx += 5) if (r() < (layer ? 0.18 : 0.08)) { x.fillStyle = rgba(o.win || '#ffd27a', 0.6 + r() * 0.4); x.fillRect(xx, yy, 2, 2); }
        px += bw + (layer ? 0 : r() * 6);
      }
    }
  },
  chain(x, w, h, r) {
    x.clearRect(0, 0, w, h);
    x.strokeStyle = '#8a8a90'; x.lineWidth = 1;
    for (let i = -h; i < w + h; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); x.beginPath(); x.moveTo(i + h, 0); x.lineTo(i, h); x.stroke(); }
    x.fillStyle = '#5a5a60'; x.fillRect(0, 0, w, 3);
  },
  neon(x, w, h, r, o) {
    x.fillStyle = '#0c0a10'; x.fillRect(0, 0, w, h);
    x.strokeStyle = shade(o.col, -0.4); x.lineWidth = 2; x.strokeRect(2, 2, w - 4, h - 4);
    x.font = `bold ${o.size || 18}px "Arial Black", Impact, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = o.col; x.shadowBlur = 8; x.fillStyle = o.col; x.fillText(o.text, w / 2, h / 2 + 1);
    x.shadowBlur = 0; x.fillStyle = shade(o.col, 0.7); x.fillText(o.text, w / 2, h / 2 + 1);
  },
  billboard(x, w, h, r, o) {
    x.fillStyle = o.bg; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) { x.fillStyle = rgba('#ffffff', 0.08); x.beginPath(); x.arc(r() * w, r() * h, 10 + r() * 30, 0, TAU); x.fill(); }
    graffitiText(x, o.text, w * 0.5, h * 0.42, o.size || 30, { fill: o.fill || ['#ffffff', '#ffe04a'], drips: false, skew: -0.1 });
    x.fillStyle = '#fff'; x.font = 'bold 10px sans-serif'; x.textAlign = 'center'; x.fillText(o.sub || '', w * 0.5, h * 0.82);
    x.strokeStyle = '#111'; x.lineWidth = 4; x.strokeRect(2, 2, w - 4, h - 4);
    grit(x, 0, 0, w, h, r, 0.08);
  },
};
function graffitiWallTex(key, baseFn, baseOpt, pal) {
  return cachedTex('gw' + key, 256, 128, (x, w, h, r) => { Paint[baseFn](x, w, h, r, baseOpt); paintGraffiti(x, 0, 8, w, h - 30, r, pal); });
}

/* ---------------------------------------------------------- crowd sprites */
function crowdTexture(seed, palette) {
  return cachedTex('crowd' + seed + palette[0], 64, 64, (x, w, h, r) => {
    // two 32x64 frames side by side: idle | cheering (arms up). Inked silhouettes.
    const skin = r.pick(SKIN_TONES.slice(0, NATURAL_SKIN)), shirt = r.pick(palette), pants = r.pick(['#1a1a24', '#2a3a5a', '#4a3a2a', '#3a3a3a']);
    const hairC = r.pick(['#120e10', '#3a2216', '#d8c060', '#c02a6a', '#e8e8e8']), cap = r() < 0.3, wide = r() < 0.35 ? 1 : 0, fem = r() < 0.4;
    const ink = '#0b0710';
    for (let f = 0; f < 2; f++) {
      const ox = f * 32 + 16, sw = 6 + wide * 2;
      const blob = (fill, path) => { x.fillStyle = ink; x.beginPath(); path(1); x.fill(); x.fillStyle = fill; x.beginPath(); path(0); x.fill(); };
      // legs
      blob(pants, k => { x.moveTo(ox - 5 - k, 40); x.lineTo(ox + 5 + k, 40); x.lineTo(ox + 4 + k, 64); x.lineTo(ox + 0.5, 64); x.lineTo(ox, 48); x.lineTo(ox - 0.5, 64); x.lineTo(ox - 4 - k, 64); });
      // arms (behind torso when up)
      const arm = (side) => {
        const sx = ox + side * (sw - 1);
        blob(shirt, k => { if (f) { x.moveTo(sx - 2 - k, 26); x.lineTo(sx + side * 4 - 2 - k, 6); x.lineTo(sx + side * 4 + 2 + k, 6); x.lineTo(sx + 2 + k, 26); } else { x.moveTo(sx - 2 - k, 24); x.lineTo(sx + side * 2 - 2 - k, 42); x.lineTo(sx + side * 2 + 2 + k, 42); x.lineTo(sx + 2 + k, 24); } });
        x.fillStyle = skin; if (f) x.fillRect(sx + side * 4 - 2, 4, 4, 4); else x.fillRect(sx + side * 2 - 1.5, 40, 3, 4);
      };
      arm(-1); arm(1);
      // torso
      blob(shirt, k => { x.moveTo(ox - sw - k, 22 - k); x.quadraticCurveTo(ox, 19 - k, ox + sw + k, 22 - k); x.lineTo(ox + sw - 1 + k, 42 + k); x.lineTo(ox - sw + 1 - k, 42 + k); });
      x.fillStyle = shade(shirt, -0.35); x.fillRect(ox - sw + 1, 23, 3, 18);
      if (r() < 0.5 || f) { x.fillStyle = shade(shirt, 0.35); x.fillRect(ox - 2, 28, 5, 3); }
      // neck + head
      x.fillStyle = skin; x.fillRect(ox - 1.5, 17, 3, 4);
      blob(skin, k => { x.ellipse(ox, 13, 4.5 + k, 5.5 + k, 0, 0, TAU); });
      x.fillStyle = shade(skin, -0.25); x.fillRect(ox - 4, 13, 2, 4);
      x.fillStyle = hairC; x.beginPath(); x.ellipse(ox, 10, 5, 4, 0, Math.PI, TAU); x.fill(); x.fillRect(ox - 5, 9, 2, fem ? 12 : 5);
      if (fem) x.fillRect(ox + 3, 9, 2, 10);
      if (cap) { x.fillStyle = r.pick(palette); x.fillRect(ox - 5, 6, 10, 4); x.fillRect(ox + 2, 9, 6, 2); }
      x.fillStyle = ink; x.fillRect(ox + 1, 13, 1, 2); x.fillRect(ox - 2, 13, 1, 2);
      if (f) x.fillRect(ox - 1, 16, 3, 2);
    }
  }, { repeat: false });
}

/* ---------------------------------------------------------- stage builder */
class StageBuilder {
  constructor(def) {
    this.def = def; this.group = new THREE.Group(); this.updaters = []; this.people = []; this.rng = RNG(hashStr(def.id));
  }
  mat(tex, o = {}) { return psxMat(Object.assign({ map: tex, toon: 0.2 }, o)); }
  floor(tex, rep = [8, 3], o = {}) {
    const g = new THREE.PlaneGeometry(48, 16, 24, 8);
    const m = new THREE.Mesh(g, this.mat(tex, Object.assign({ rep }, o)));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0, -2);
    this.group.add(m); return m;
  }
  /** Textured box; uv repeat scaled to size when tex repeats */
  box(w, h, d, tex, x, y, z, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d, o.segs || 1, o.segs || 1, 1);
    if (o.uvScale) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * o.uvScale[0], uv.getY(i) * o.uvScale[1]); }
    const m = new THREE.Mesh(g, o.material || this.mat(tex, o));
    m.position.set(x, y, z); if (o.rotY) m.rotation.y = o.rotY; if (o.rotX) m.rotation.x = o.rotX;
    this.group.add(m); return m;
  }
  plane(w, h, tex, x, y, z, o = {}) {
    const g = new THREE.PlaneGeometry(w, h, o.segs || 4, o.segs || 2);
    const m = new THREE.Mesh(g, o.material || this.mat(tex, Object.assign({ side: o.double ? THREE.DoubleSide : THREE.FrontSide }, o)));
    m.position.set(x, y, z); if (o.rotY) m.rotation.y = o.rotY; if (o.rotX) m.rotation.x = o.rotX;
    this.group.add(m); return m;
  }
  cyl(rt, rb, h, tex, x, y, z, o = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, o.segs || 8, 1, !!o.open);
    const m = new THREE.Mesh(g, o.material || this.mat(tex, o));
    m.position.set(x, y, z); this.group.add(m); return m;
  }
  sky(o) {
    const t = cachedTex('sky' + this.def.id, 512, 256, (x, w, h, r) => Paint.skyline(x, w, h, r, o), { repeat: false });
    const m = this.plane(96, 40, t, 0, 15, -38, { unlit: true, fog: 0, segs: 1 });
    m.name = 'sky';
    return m;
  }
  /** Building facade wall made of several textured boxes */
  facade(x, z, w, h, tex, o = {}) { return this.box(w, h, o.d || 1, tex, x, h / 2, z, Object.assign({ uvScale: o.uvScale || [Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(h / 3))] }, o)); }
  glowSprite(color, x, y, z, s, o = {}) {
    const sp = makeStripSprite(FXTex.ball, 4, { color, additive: true, depthTest: true });
    sp.scale.set(s, s, 1); sp.position.set(x, y, z); sp.material.opacity = o.opacity || 0.8;
    this.group.add(sp);
    if (o.flicker) this.updaters.push(t => { sp.material.opacity = (o.opacity || 0.8) * (0.75 + 0.25 * Math.sin(t * 9 + x * 3) * (Math.random() < 0.97 ? 1 : 0)); });
    return sp;
  }
  fire(x, y, z, s = 0.6, color = 0xffa040) {
    const sp = makeStripSprite(FXTex.flame, 4, { color, additive: true, depthTest: true, rows: 1 });
    sp.scale.set(s * 0.7, s * 1.4, 1); sp.position.set(x, y + s * 0.6, z);
    this.group.add(sp);
    this.updaters.push(t => { sp.setFrame((t * 12 + x * 7) % 4); });
    this.glowSprite('#ff8a30', x, y + s * 0.5, z + 0.05, s * 2.2, { opacity: 0.35, flicker: true });
    return sp;
  }
  crowd(n, x0, x1, z0, z1, palette, o = {}) {
    for (let i = 0; i < n; i++) {
      const t = crowdTexture(hashStr(this.def.id) % 1000 + i, palette).clone();
      t.needsUpdate = true; t.repeat.set(0.5, 1);
      const m = new THREE.SpriteMaterial({ map: t, transparent: true, alphaTest: 0.5, color: o.tint || 0xb8b0c0 });
      const sp = new THREE.Sprite(m);
      const s = (o.scale || 1.75) * (0.88 + this.rng() * 0.2);
      sp.scale.set(s * 0.5, s, 1);
      sp.center.set(0.5, 0);
      sp.position.set(lerp(x0, x1, (i + this.rng() * 0.6) / n), o.y || 0, lerp(z0, z1, this.rng()));
      this.group.add(sp);
      this.people.push({ sp, t, phase: this.rng() * TAU, speed: 0.8 + this.rng() * 0.8, base: sp.position.y, excite: 0 });
    }
  }
  /** chain-link fence along x */
  fence(x0, x1, z, h) {
    const t = cachedTex('chain', 64, 64, Paint.chain, { repeat: true });
    const m = this.plane(x1 - x0, h, t, (x0 + x1) / 2, h / 2, z, { rep: [(x1 - x0) / 1.0, h / 1.0], alphaTest: 0.5, double: true });
    for (let px = x0; px <= x1; px += 3) this.cyl(0.04, 0.04, h + 0.1, null, px, h / 2, z, { tint: '#6a6a70', segs: 5 });
    return m;
  }
  lamp(x, z, h, col = '#ffe0a0') {
    this.cyl(0.05, 0.07, h, null, x, h / 2, z, { tint: '#2a2a30', segs: 6 });
    this.box(0.5, 0.06, 0.12, null, x + 0.22, h, z, { tint: '#2a2a30' });
    this.box(0.24, 0.08, 0.16, null, x + 0.42, h - 0.05, z, { tint: col, unlit: true });
    this.glowSprite(col, x + 0.42, h - 0.12, z + 0.1, 1.6, { opacity: 0.45, flicker: true });
  }
  update(t) {
    for (const u of this.updaters) u(t);
    for (const c of this.people) {
      c.excite = Math.max(0, c.excite - 0.01);
      const b = Math.abs(Math.sin(t * c.speed * 3 + c.phase)) * (0.03 + c.excite * 0.12);
      c.sp.position.y = c.base + b;
      const up = c.excite > 0.2 ? (Math.sin(t * 8 + c.phase) > -0.2) : (Math.sin(t * c.speed + c.phase) > 0.92);
      c.t.offset.x = up ? 0.5 : 0;
    }
  }
  hype(amount = 1) { for (const c of this.people) c.excite = Math.min(1, c.excite + amount * (0.5 + Math.random() * 0.5)); }
}

const CROWD_PAL = ['#d02a2a', '#2a5aff', '#ffd23a', '#3ad870', '#f0f0f0', '#ff3fa4', '#7a3aff', '#ff8a2a', '#1a1a1a', '#5affff'];

const STAGES = {
  alley: {
    id: 'alley', name: 'BACK ALLEY 9', sub: 'Osaka • 11:42 PM', music: 'hayato',
    light: { dir: [0.5, 0.8, 0.45], col: '#a8a0c8', amb: '#4a3a5a', rim: '#ff6a4a', fog: '#1a1426', near: 10, far: 48 },
    build(S) {
      S.sky({ sky: ['#0a0614', '#241838', '#4a2440'], bld: '#120c18', stars: true, moon: '#f0e8d0', win: '#ff9a5a' });
      S.floor(cachedTex('asphalt1', 128, 128, (x, w, h, r) => Paint.asphalt(x, w, h, r, { puddle: '#6a5a9a' })), [10, 4]);
      const brick = cachedTex('brick1', 128, 128, (x, w, h, r) => Paint.brick(x, w, h, r));
      const gw1 = graffitiWallTex('alley1', 'brick', {}, null), gw2 = graffitiWallTex('alley2', 'concrete', { base: '#5a5a66' }, null);
      S.facade(-9, -6, 8, 9, brick, { d: 1 });
      S.plane(8, 4, gw1, -9, 2, -5.48, { segs: 6 });
      S.facade(0, -7.5, 9, 11, cachedTex('win1', 128, 256, (x, w, h, r) => Paint.windows(x, w, h, r, { base: '#3a3048', lit: 0.4 })), { d: 1, uvScale: [2, 2] });
      S.plane(9, 3.5, gw2, 0, 1.75, -6.98, { segs: 6 });
      S.facade(9.5, -6, 9, 10, brick, { d: 1 });
      S.plane(8, 4, graffitiWallTex('alley3', 'brick', { base: '#5a3a5a' }, null), 9.2, 2, -5.48, { segs: 6 });
      // fire escape
      const metal = null;
      for (let lv = 0; lv < 3; lv++) { S.box(3, 0.06, 0.9, metal, 8, 3.2 + lv * 2.2, -5, { tint: '#2a2a32' }); S.box(3, 0.6, 0.04, metal, 8, 3.5 + lv * 2.2, -4.56, { tint: '#1a1a22' }); }
      // props
      S.box(1.6, 1.1, 0.9, cachedTex('dump', 64, 64, (x, w, h, r) => Paint.corrugated(x, w, h, r, { base: '#2a5a3a' })), -5.6, 0.55, -3.6);
      S.cyl(0.32, 0.3, 0.9, cachedTex('barrel', 64, 64, (x, w, h, r) => Paint.corrugated(x, w, h, r, { base: '#6a3a2a' })), 4.6, 0.45, -3.4);
      S.fire(4.6, 0.9, -3.4, 0.7);
      S.cyl(0.25, 0.22, 0.7, null, 6.0, 0.35, -3.2, { tint: '#5a5a62' });
      S.lamp(-2.5, -4.2, 4.2, '#ffb070');
      const neon = cachedTex('neonA', 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: 'RAMEN 24H', col: '#ff3f7a' }), { repeat: false });
      S.plane(2.4, 0.6, neon, -4, 4.2, -5.45, { unlit: true, fog: 0.3 });
      S.glowSprite('#ff3f7a', -4, 4.2, -5.3, 3, { opacity: 0.35, flicker: true });
      S.fence(-3, 3, -4.6, 2.2);
      S.crowd(10, -6, 6, -3.9, -4.4, CROWD_PAL);
    }
  },
  subway: {
    id: 'subway', name: 'LINE 3 TERMINAL', sub: 'Bronx • Last Train', music: 'volt',
    light: { dir: [0.1, 1, 0.3], col: '#c8e0d0', amb: '#3a4a48', rim: '#5affc0', fog: '#0e1416', near: 9, far: 40 },
    build(S) {
      S.floor(cachedTex('platform', 128, 128, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#5a5a5a' })), [10, 4]);
      const tiles = cachedTex('tiles1', 128, 128, (x, w, h, r) => Paint.tiles(x, w, h, r, { stripe: '#2a8a4a' }));
      S.facade(0, -9, 30, 7, tiles, { uvScale: [10, 2] });
      S.box(30, 0.5, 6, null, 0, 6.5, -4, { tint: '#2a2a30' });
      // tracks pit + train
      S.box(30, 0.4, 2.2, null, 0, -0.2, -5.2, { tint: '#141414' });
      const trainTex = cachedTex('train', 256, 128, (x, w, h, r) => { Paint.corrugated(x, w, h, r, { base: '#8a8a96' }); paintGraffiti(x, 0, 30, w, h - 30, r); x.fillStyle = '#1a1a24'; for (let i = 0; i < 4; i++) x.fillRect(16 + i * 60, 8, 40, 26); });
      const train = S.box(14, 2.6, 2, trainTex, -2, 1.3, -5.2, { uvScale: [2, 1] });
      S.updaters.push(t => { const cyc = (t * 0.6) % 40; train.position.x = cyc < 20 ? -40 + cyc * 4 : (cyc < 30 ? 2 : 2 + (cyc - 30) * 5); });
      // pillars
      for (const px of [-7, -3.5, 3.5, 7]) S.box(0.6, 6.5, 0.6, cachedTex('pillar', 64, 128, (x, w, h, r) => Paint.tiles(x, w, h, r, { base: '#c8b890', stripe: '#d0a020' })), px, 3.25, -3.6, { uvScale: [1, 3] });
      for (let i = -3; i <= 3; i++) { S.box(1.6, 0.06, 0.2, null, i * 4, 6.15, -2.5, { tint: '#f0fff8', unlit: true }); S.glowSprite('#d0fff0', i * 4, 6.05, -2.4, 2.5, { opacity: 0.25, flicker: i === 1 }); }
      const sign = cachedTex('signSub', 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: '3 • UPTOWN', col: '#5affc0', size: 16 }), { repeat: false });
      S.plane(3, 0.75, sign, 0, 4.6, -8.45, { unlit: true });
      S.box(1, 1.8, 0.7, cachedTex('vend', 64, 128, (x, w, h, r) => Paint.billboard(x, w, h, r, { bg: '#c02030', text: 'KAIJU', sub: 'COLA', size: 14 }), { repeat: false }), 5.4, 0.9, -7.9);
      S.crowd(9, -6, 6, -3.2, -3.8, CROWD_PAL);
    }
  },
  docks: {
    id: 'docks', name: 'PIER 41', sub: 'Murmansk Harbor • Dawn', music: 'grimm',
    light: { dir: [-0.5, 0.7, 0.5], col: '#d8c8b0', amb: '#4a5a6a', rim: '#ffb070', fog: '#7a8a98', near: 10, far: 55 },
    build(S) {
      S.sky({ sky: ['#5a7a9a', '#9ab0c0', '#e8c8a0'], bld: '#3a4a5a', sun: '#ffd8a0', win: '#ffe0b0' });
      S.floor(cachedTex('planks', 128, 128, (x, w, h, r) => Paint.wood(x, w, h, r)), [12, 4]);
      const water = cachedTex('water', 64, 64, (x, w, h, r) => { x.fillStyle = '#2a4a5a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.fillStyle = rgba('#a0d0e0', 0.3 + r() * 0.3); x.fillRect(r() * w, r() * h, 4 + r() * 8, 1); } });
      S.plane(90, 30, water, 0, -0.3, -24, { rotX: -Math.PI / 2, scroll: [0.02, 0.01], segs: 8, rep: [30, 10] });
      const cont = ['#a03a2a', '#2a6aa0', '#3a8a4a', '#c08a2a'];
      cont.forEach((c, i) => S.box(2.4, 2.6, 6, cachedTex('cont' + i, 128, 64, (x, w, h, r) => Paint.corrugated(x, w, h, r, { base: c, text: ['KRAKEN', 'NORD', 'HAYAI', 'BOLT'][i] })), -9 + i * 2.5 + (i > 1 ? 13 : 0), 1.3, -6.5, { rotY: Math.PI / 2 }));
      S.box(2.4, 2.6, 6, cachedTex('cont0', 128, 64, () => {}), -7.8, 3.9, -6.5, { rotY: Math.PI / 2 });
      // crane
      for (const px of [3, 6]) S.box(0.3, 9, 0.3, null, px, 4.5, -12, { tint: '#d08a2a' });
      S.box(10, 0.5, 0.5, null, 6, 9, -12, { tint: '#d08a2a' });
      S.box(0.1, 4, 0.1, null, 9, 7, -12, { tint: '#222' });
      // bollards & crates
      S.cyl(0.18, 0.22, 0.5, null, -3, 0.25, -3.4, { tint: '#2a2a2a' });
      S.box(1, 1, 1, cachedTex('crate', 64, 64, (x, w, h, r) => { Paint.wood(x, w, h, r, { base: '#8a6a3a' }); x.strokeStyle = '#2a1a0a'; x.lineWidth = 4; x.strokeRect(2, 2, w - 4, h - 4); x.beginPath(); x.moveTo(0, 0); x.lineTo(w, h); x.stroke(); }), 5.2, 0.5, -3.6, { rotY: 0.3 });
      S.box(0.8, 0.8, 0.8, cachedTex('crate', 64, 64, () => {}), 5.3, 1.4, -3.7, { rotY: -0.2 });
      S.plane(8, 4, graffitiWallTex('docks', 'corrugated', { base: '#4a4a52' }, null), -1, 2.0, -9, { segs: 6 });
      S.crowd(8, -6.5, 6.5, -3.8, -4.4, ['#3a4a5a', '#d08a2a', '#2a2a2a', '#f0f0f0', '#a03a2a', '#2a6aa0']);
    }
  },
  market: {
    id: 'market', name: 'YAOWARAT NIGHT MARKET', sub: 'Bangkok • Festival Night', music: 'pim',
    light: { dir: [0.3, 0.9, 0.4], col: '#ffc890', amb: '#5a3a4a', rim: '#ff5a8a', fog: '#2a1420', near: 10, far: 45 },
    build(S) {
      S.sky({ sky: ['#140818', '#3a1438', '#7a2a4a'], bld: '#1a0e1a', stars: false, win: '#ff9a5a' });
      S.floor(cachedTex('asphalt2', 128, 128, (x, w, h, r) => Paint.asphalt(x, w, h, r, { base: '#3a3036', puddle: '#ff6a8a' })), [10, 4]);
      const win = cachedTex('win2', 128, 256, (x, w, h, r) => Paint.windows(x, w, h, r, { base: '#4a3038', lit: 0.45, litCol: '#ffb06a', cols: 5, rows: 10 }));
      S.facade(-8, -8, 7, 10, win, { uvScale: [2, 3] }); S.facade(0, -9.5, 8, 13, win, { uvScale: [2, 3], tint: '#c0a0b0' }); S.facade(8, -8, 7, 10, win, { uvScale: [2, 3] });
      const signs = [['GOLD 99', '#ffd23a'], ['NOODLE', '#ff3f7a'], ['MASSAGE', '#5affff'], ['MUAY THAI', '#3ad870']];
      signs.forEach((s, i) => { const t = cachedTex('neonM' + i, 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: s[0], col: s[1], size: 16 }), { repeat: false }); S.plane(2.6, 0.65, t, -7 + i * 4.6, 4 + (i % 2) * 1.6, -7.4, { unlit: true, fog: 0.2 }); S.glowSprite(s[1], -7 + i * 4.6, 4 + (i % 2) * 1.6, -7.2, 2.6, { opacity: 0.3, flicker: i === 2 }); });
      // stalls with awnings
      for (const px of [-6, -2, 2.5, 6.5]) {
        const aw = cachedTex('awn' + px, 64, 32, (x, w, h, r) => { for (let i = 0; i < w; i += 8) { x.fillStyle = (i / 8) % 2 ? '#f0f0f0' : r.pick(['#d02a2a', '#2a6aff', '#3ad870']); x.fillRect(i, 0, 8, h); } });
        S.box(2.6, 0.08, 1.4, aw, px, 2.3, -4.4, { rotX: 0.2 });
        S.box(2.4, 0.9, 1.0, cachedTex('stall', 64, 32, (x, w, h, r) => Paint.wood(x, w, h, r, { base: '#7a4a2a' })), px, 0.45, -4.6);
        S.cyl(0.03, 0.03, 2.3, null, px - 1.2, 1.15, -3.8, { tint: '#3a3a3a', segs: 4 }); S.cyl(0.03, 0.03, 2.3, null, px + 1.2, 1.15, -3.8, { tint: '#3a3a3a', segs: 4 });
      }
      // lantern strings
      for (let i = 0; i < 14; i++) {
        const lx = -9 + i * 1.4, ly = 4.6 + Math.sin(i * 0.9) * 0.2;
        const l = S.cyl(0.14, 0.14, 0.26, null, lx, ly, -3.2, { tint: '#ff3a2a', unlit: true, segs: 6 });
        S.glowSprite('#ff5a3a', lx, ly, -3.1, 0.8, { opacity: 0.4 });
        S.updaters.push(t => { l.rotation.z = Math.sin(t * 1.5 + i) * 0.1; });
      }
      S.crowd(11, -6.5, 6.5, -3.5, -4.0, CROWD_PAL);
    }
  },
  underpass: {
    id: 'underpass', name: 'MOONLIT UNDERPASS', sub: 'Shrine District • 3:33 AM', music: 'shiki',
    light: { dir: [-0.3, 0.6, 0.7], col: '#8a9ad8', amb: '#2a2440', rim: '#b070ff', fog: '#0e0c1a', near: 8, far: 36 },
    build(S) {
      S.sky({ sky: ['#04040c', '#10102a', '#1a1a3a'], bld: '#08080e', stars: true, moon: '#e8e8ff' });
      S.floor(cachedTex('asphalt3', 128, 128, (x, w, h, r) => Paint.asphalt(x, w, h, r, { base: '#2a2a32', puddle: '#8a9ad8' })), [10, 4]);
      const conc = cachedTex('conc2', 128, 128, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#4a4a56' }));
      // overpass deck
      S.box(30, 1.2, 4, conc, 0, 6.2, -5, { uvScale: [8, 1] });
      for (const px of [-8, 8]) S.box(1.2, 6, 1.2, conc, px, 3, -5, { uvScale: [1, 2] });
      S.plane(11, 4, graffitiWallTex('under1', 'concrete', { base: '#3a3a46' }, ['#b04dff', '#5affff', '#ff3f7a', '#ffffff']), -2, 2, -7, { segs: 6 });
      S.facade(0, -7.6, 30, 6, conc, { uvScale: [8, 2] });
      // shrine gate remnants & candles
      S.box(0.3, 3.4, 0.3, null, 3, 1.7, -4.4, { tint: '#a02020' }); S.box(0.3, 3.4, 0.3, null, 5.6, 1.7, -4.4, { tint: '#a02020' });
      S.box(3.6, 0.3, 0.4, null, 4.3, 3.5, -4.4, { tint: '#a02020' }); S.box(3.0, 0.2, 0.3, null, 4.3, 3.0, -4.4, { tint: '#801818' });
      for (let i = 0; i < 6; i++) { S.cyl(0.04, 0.04, 0.2, null, -5 + i * 0.3, 0.1, -3.4 - (i % 2) * 0.2, { tint: '#f0e8d0', segs: 5 }); S.fire(-5 + i * 0.3, 0.2, -3.4 - (i % 2) * 0.2, 0.12, 0xffd080); }
      // rain streaks
      const rain = [];
      for (let i = 0; i < 40; i++) { const sp = makeStripSprite(FXTex.streak, 1, { color: '#8a9ad8', depthTest: true }); sp.material.rotation = Math.PI / 2 + 0.2; sp.scale.set(0.6, 0.04, 1); sp.position.set(-10 + Math.random() * 20, Math.random() * 7, -1.5 - Math.random() * 6); S.group.add(sp); rain.push(sp); }
      S.updaters.push(() => { for (const r of rain) { r.position.y -= 0.22; r.position.x -= 0.04; if (r.position.y < 0) { r.position.y = 7; r.position.x = -10 + Math.random() * 20; } } });
      S.lamp(6.5, -3.8, 4, '#b0c0ff');
      S.crowd(6, -6.5, 6.5, -3.9, -4.3, ['#2a2a3a', '#4a3a5a', '#6a6a8a', '#1a1a2a'], { tint: 0x9090c0 });
    }
  },
  rooftop: {
    id: 'rooftop', name: 'SKYLINE ROOFTOP', sub: 'Atlanta • Golden Hour', music: 'deuce',
    light: { dir: [-0.6, 0.6, 0.5], col: '#ffc890', amb: '#5a4a6a', rim: '#ffb060', fog: '#c08a7a', near: 14, far: 80 },
    build(S) {
      S.sky({ sky: ['#3a3a8a', '#c06a7a', '#ffb070', '#ffd8a0'], bld: '#3a2a4a', sun: '#fff0c0', win: '#ffe0a0' });
      S.floor(cachedTex('roof', 128, 128, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#7a6a6a' })), [10, 4]);
      // parapet
      S.box(30, 0.7, 0.4, cachedTex('parapet', 64, 64, (x, w, h, r) => Paint.brick(x, w, h, r, { base: '#8a5a4a' })), 0, 0.35, -5, { uvScale: [12, 1] });
      // water tower
      S.cyl(1.1, 1.1, 1.8, cachedTex('wood2', 64, 64, (x, w, h, r) => Paint.wood(x, w, h, r, { base: '#7a5a3a' })), -6.5, 4.0, -7.5, { segs: 10 });
      S.cyl(0.05, 1.25, 0.8, null, -6.5, 5.3, -7.5, { tint: '#4a3a3a', segs: 10 });
      for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) S.box(0.1, 3.1, 0.1, null, -6.5 + dx, 1.55, -7.5 + dz, { tint: '#3a2a2a' });
      // billboard
      const bb = cachedTex('bbRoof', 256, 128, (x, w, h, r) => Paint.billboard(x, w, h, r, { bg: '#2a2a6a', text: 'NEO-RAMEN', sub: 'TASTE THE IMPACT', size: 34, fill: ['#ffe04a', '#ff6a2a'] }), { repeat: false });
      S.plane(6, 3, bb, 4.5, 4.4, -8.4, { segs: 4 });
      S.box(0.15, 3, 0.15, null, 2.5, 1.5, -8.5, { tint: '#3a3a3a' }); S.box(0.15, 3, 0.15, null, 6.5, 1.5, -8.5, { tint: '#3a3a3a' });
      // AC units, vents, speakers (DJ setup)
      S.box(1.4, 0.9, 1, null, -3.5, 0.45, -3.8, { tint: '#9a9aa0' }); S.cyl(0.3, 0.3, 0.12, null, -3.5, 0.95, -3.8, { tint: '#3a3a40' });
      S.box(0.7, 1.2, 0.6, cachedTex('speaker', 32, 64, (x, w, h) => { x.fillStyle = '#1a1a1a'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a3a3a'; x.beginPath(); x.arc(16, 20, 11, 0, TAU); x.fill(); x.beginPath(); x.arc(16, 48, 8, 0, TAU); x.fill(); }, { repeat: false }), 3.6, 0.6, -3.7);
      S.box(1.2, 0.8, 0.6, null, 4.6, 0.4, -3.8, { tint: '#2a2a2a' });
      S.plane(6, 2.5, graffitiWallTex('roof1', 'brick', { base: '#6a4a3a' }, null), -1.5, 1.6, -8.9, { segs: 4 });
      S.facade(-1.5, -9.5, 8, 3, cachedTex('brick2', 128, 128, (x, w, h, r) => Paint.brick(x, w, h, r, { base: '#6a4a3a' })), { d: 1 });
      S.crowd(9, -6.5, 6.5, -3.4, -4.4, CROWD_PAL);
    }
  },
  court: {
    id: 'court', name: 'CAGE COURT', sub: 'South London • Floodlights On', music: 'nova',
    light: { dir: [0.2, 1, 0.5], col: '#e8f0ff', amb: '#3a3a5a', rim: '#5affff', fog: '#141628', near: 12, far: 50 },
    build(S) {
      S.sky({ sky: ['#06060e', '#141632', '#2a2a4a'], bld: '#0e0e18', stars: false, win: '#ffd27a' });
      // painted basketball court
      S.floor(cachedTex('court', 256, 128, (x, w, h, r) => {
        Paint.asphalt(x, w, h, r, { base: '#2a4a6a' });
        x.fillStyle = 'rgba(200,60,60,0.55)'; x.fillRect(0, h * 0.18, w, h * 0.64);
        x.strokeStyle = 'rgba(240,240,240,0.85)'; x.lineWidth = 3;
        x.strokeRect(4, h * 0.18, w - 8, h * 0.64);
        x.beginPath(); x.moveTo(w / 2, h * 0.18); x.lineTo(w / 2, h * 0.82); x.stroke();
        x.beginPath(); x.arc(w / 2, h / 2, 22, 0, TAU); x.stroke();
        for (const sx of [4, w - 4]) { x.beginPath(); x.arc(sx, h / 2, 56, sx < w / 2 ? -Math.PI / 2 : Math.PI / 2, sx < w / 2 ? Math.PI / 2 : Math.PI * 1.5); x.stroke(); x.strokeRect(sx < w / 2 ? 4 : w - 44, h / 2 - 14, 40, 28); }
        grit(x, 0, 0, w, h, r, 0.2);
      }), [3, 2]);
      // council estate towers
      const tower = cachedTex('tower', 128, 256, (x, w, h, r) => Paint.windows(x, w, h, r, { base: '#4a4a56', lit: 0.3, litCol: '#ffd890', cols: 6, rows: 14 }));
      S.facade(-9, -14, 7, 20, tower, { uvScale: [2, 4] }); S.facade(9, -15, 8, 24, tower, { uvScale: [2, 5], tint: '#b8b8c8' }); S.facade(0, -18, 10, 16, tower, { uvScale: [3, 3], tint: '#9a9ab0' });
      // chain-link cage + hoops
      S.fence(-12, 12, -5.2, 3.6);
      for (const side of [-1, 1]) {
        const hx = side * 8.2;
        S.cyl(0.08, 0.1, 3.2, null, hx + side * 0.6, 1.6, -4.6, { tint: '#3a3a44', segs: 6 });
        S.box(0.6, 0.08, 0.08, null, hx + side * 0.3, 3.1, -4.6, { tint: '#3a3a44' });
        S.box(1.4, 0.9, 0.06, cachedTex('board', 64, 48, (x, w, h) => { x.fillStyle = '#f0f0f0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#d02a2a'; x.lineWidth = 3; x.strokeRect(3, 3, w - 6, h - 6); x.strokeRect(w / 2 - 10, h / 2 - 2, 20, 16); }, { repeat: false }), hx, 3.3, -4.6, { rotY: -side * Math.PI / 2 * 0 });
        S.cyl(0.22, 0.22, 0.04, null, hx - side * 0.0, 2.95, -4.25, { tint: '#ff6a2a', segs: 10, open: true });
      }
      // floodlights
      for (const fx of [-11, 11]) {
        S.cyl(0.1, 0.14, 8, null, fx, 4, -6.5, { tint: '#2a2a30', segs: 6 });
        S.box(1.2, 0.5, 0.3, null, fx, 8, -6.3, { tint: '#f0f8ff', unlit: true });
        S.glowSprite('#e8f4ff', fx, 8, -6.0, 5, { opacity: 0.55, flicker: fx > 0 });
      }
      S.plane(10, 3.2, graffitiWallTex('court1', 'brick', { base: '#5a4a4a' }, ['#5affff', '#ff3fa4', '#ffd23a', '#ffffff']), 0, 1.6, -7.2, { segs: 6 });
      S.facade(0, -7.8, 12, 3.4, cachedTex('brick3', 128, 128, (x, w, h, r) => Paint.brick(x, w, h, r, { base: '#6a4a44' })), { d: 1 });
      // boombox + benches + ball
      S.box(0.8, 0.42, 0.3, cachedTex('boombox', 64, 32, (x, w, h) => { x.fillStyle = '#1a1a1a'; x.fillRect(0, 0, w, h); x.fillStyle = '#5a5a5a'; for (const cx of [14, 50]) { x.beginPath(); x.arc(cx, 18, 10, 0, TAU); x.fill(); } x.fillStyle = '#5affff'; x.fillRect(26, 6, 12, 4); }, { repeat: false }), 3.2, 0.21, -4.0);
      const box = S.group.children[S.group.children.length - 1];
      S.updaters.push(t => { box.scale.y = 1 + Math.abs(Math.sin(t * 7.2)) * 0.06; });
      S.box(2.4, 0.4, 0.5, null, -4.5, 0.2, -4.3, { tint: '#5a4a3a' });
      S.cyl(0.12, 0.12, 0.24, null, 5.2, 0.12, -3.6, { tint: '#ff7a2a', segs: 8 });
      S.crowd(11, -7, 7, -3.9, -4.6, CROWD_PAL);
    }
  },
  kowloon: {
    id: 'kowloon', name: 'KOWLOON ROOFTOPS', sub: 'Hong Kong • Typhoon Signal 3', music: 'bao',
    light: { dir: [-0.3, 0.8, 0.5], col: '#b0e0d0', amb: '#2a3a44', rim: '#3affa0', fog: '#0c1a1c', near: 10, far: 46 },
    build(S) {
      S.sky({ sky: ['#04080c', '#0c1c24', '#1a3438'], bld: '#0a1014', stars: false, win: '#9affd0' });
      S.floor(cachedTex('roofwet', 128, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#3a4446' }); for (let i = 0; i < 6; i++) { x.fillStyle = rgba(['#3affa0', '#ff3f7a', '#ffd23a'][i % 3], 0.12); x.beginPath(); x.ellipse(r() * w, r() * h, 12 + r() * 18, 4 + r() * 6, 0, 0, TAU); x.fill(); } }), [10, 4]);
      // dense towers
      const win = cachedTex('winK', 128, 256, (x, w, h, r) => Paint.windows(x, w, h, r, { base: '#2a3438', lit: 0.5, litCol: '#d8ffe8', cols: 7, rows: 16 }));
      for (const [px, pz, ww, hh] of [[-10, -12, 6, 18], [-4, -15, 5, 24], [3, -13, 6, 20], [10, -14, 7, 22]]) S.facade(px, pz, ww, hh, win, { uvScale: [2, 5] });
      // neon signs hanging over the street
      const signs = [['JADE TEA', '#3affa0'], ['NOODLE KING', '#ff3f7a'], ['MAHJONG', '#ffd23a'], ['KUNG FU', '#5affff'], ['PAWN 24H', '#ff8a2a']];
      signs.forEach((sg, i) => { const t = cachedTex('neonK' + i, 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: sg[0], col: sg[1], size: 15 }), { repeat: false });
        const px = -9 + i * 4.4, py = 3.6 + (i % 2) * 1.8;
        S.plane(2.8, 0.7, t, px, py, -8.2, { unlit: true, fog: 0.15 }); S.glowSprite(sg[1], px, py, -8.0, 2.8, { opacity: 0.32, flicker: i === 3 }); });
      // rooftop clutter: water tanks, antennas, laundry, parapet
      S.box(30, 0.6, 0.35, cachedTex('parapK', 64, 64, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#5a6464' })), 0, 0.3, -5.4, { uvScale: [12, 1] });
      for (const [tx, tz] of [[-6.5, -6.8], [6.8, -7.2]]) { S.cyl(0.9, 0.9, 1.6, cachedTex('tankK', 64, 64, (x, w, h, r) => Paint.corrugated(x, w, h, r, { base: '#6a8a8a' })), tx, 1.6, tz, { segs: 10 }); S.box(1.6, 0.8, 1.6, null, tx, 0.4, tz, { tint: '#2a2a2a' }); }
      for (const ax of [-2.5, 1.5, 4.2]) { S.cyl(0.02, 0.02, 2.6, null, ax, 1.9, -6.2, { tint: '#2a2a2a', segs: 4 }); S.box(0.9, 0.03, 0.03, null, ax, 2.8, -6.2, { tint: '#2a2a2a' }); S.box(0.6, 0.03, 0.03, null, ax, 2.5, -6.2, { tint: '#2a2a2a' }); }
      const cloth = ['#d02a2a', '#f0f0f0', '#2a5aff', '#ffd23a', '#3ad870'];
      for (let i = 0; i < 7; i++) { const c = S.plane(0.5, 0.7, null, -5 + i * 0.9, 2.0, -5.9, { tint: cloth[i % 5], double: true, segs: 1 }); S.updaters.push(t => { c.rotation.x = Math.sin(t * 2.2 + i) * 0.25; }); }
      S.box(7, 0.02, 0.02, null, -2.3, 2.35, -5.9, { tint: '#1a1a1a' });
      S.plane(8, 3.4, graffitiWallTex('kow1', 'concrete', { base: '#3a4a4a' }, ['#3affa0', '#ff3f7a', '#ffffff', '#ffd23a']), 0, 1.7, -9.3, { segs: 6 });
      S.facade(0, -9.9, 12, 4, cachedTex('concK', 128, 128, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#4a5454' })), { d: 1 });
      // rain
      const rain = [];
      for (let i = 0; i < 46; i++) { const sp = makeStripSprite(FXTex.streak, 1, { color: '#9affd0', depthTest: true }); sp.material.rotation = Math.PI / 2 + 0.15; sp.scale.set(0.55, 0.035, 1); sp.position.set(-10 + Math.random() * 20, Math.random() * 7, -1.2 - Math.random() * 7); S.group.add(sp); rain.push(sp); }
      S.updaters.push(() => { for (const r of rain) { r.position.y -= 0.24; r.position.x -= 0.03; if (r.position.y < 0) { r.position.y = 7; r.position.x = -10 + Math.random() * 20; } } });
      S.lamp(-8, -4.8, 3.6, '#9affd0');
      S.crowd(8, -6.5, 6.5, -4.0, -4.8, ['#2a3a3a', '#d02a2a', '#f0f0f0', '#1a1a1a', '#3a6a5a', '#ffd23a'], { tint: 0xa0c0b8 });
    }
  },
  arena: {
    id: 'arena', name: 'ARENA REYES', sub: 'Mexico City • Sold Out', music: 'rook',
    light: { dir: [0, 1, 0.35], col: '#fff0d8', amb: '#4a2a3a', rim: '#ff3fa4', fog: '#1a0a14', near: 11, far: 44 },
    build(S) {
      // ring canvas
      S.floor(cachedTex('canvas', 128, 128, (x, w, h, r) => { x.fillStyle = '#2a4a9a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 50; i++) { x.fillStyle = rgba('#000000', 0.05 + r() * 0.08); x.fillRect(r() * w, r() * h, 8 + r() * 26, 6 + r() * 18); } grit(x, 0, 0, w, h, r, 0.15); x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, h - 2); }), [4, 2]);
      const apron = cachedTex('apron', 256, 32, (x, w, h, r) => { x.fillStyle = '#c4202c'; x.fillRect(0, 0, w, h); graffitiText(x, 'LUCHA NOCHE', w * 0.5, h * 0.55, 20, { fill: ['#ffffff', '#ffd23a'], drips: false }); });
      S.box(24, 0.9, 0.2, apron, 0, -0.35, -4.3, { uvScale: [3, 1] });
      // ring posts + ropes behind the fighters
      for (const px of [-7.6, 7.6]) {
        S.cyl(0.13, 0.13, 2.0, null, px, 1.0, -3.9, { tint: '#d8d8e0', segs: 8 });
        for (const ry of [0.62, 1.12, 1.62]) S.box(0.36, 0.22, 0.3, null, px, ry, -3.85, { tint: '#ff3fa4' });
      }
      const ropeCols = ['#ff2a3a', '#f0f0f0', '#2a5aff'];
      ropeCols.forEach((c, i) => { const rp = S.cyl(0.035, 0.035, 15.2, null, 0, 0.62 + i * 0.5, -3.9, { tint: c, segs: 6 }); rp.rotation.z = Math.PI / 2; S.updaters.push(t => { rp.position.y = 0.62 + i * 0.5 + Math.sin(t * 3 + i) * 0.006; }); });
      // tiered stands
      for (let row = 0; row < 3; row++) S.box(30, 0.8, 1.4, null, 0, 0.4 + row * 0.8, -6.2 - row * 1.4, { tint: ['#2a1a2a', '#241624', '#1e121e'][row] });
      S.crowd(12, -8, 8, -5.6, -5.9, CROWD_PAL, { y: 0.8 });
      S.crowd(12, -8.5, 8.5, -7.0, -7.3, CROWD_PAL, { y: 1.6, tint: 0xa090a0 });
      S.crowd(12, -9, 9, -8.4, -8.7, CROWD_PAL, { y: 2.4, tint: 0x806878 });
      // banner + papel picado strings
      const bb = cachedTex('bbArena', 256, 96, (x, w, h, r) => Paint.billboard(x, w, h, r, { bg: '#1a1a3a', text: 'REYES', sub: 'TRES GENERACIONES • UNA CORONA', size: 40, fill: ['#ff3fa4', '#ffd23a'] }), { repeat: false });
      S.plane(8, 3, bb, 0, 6.6, -11.5, { segs: 4, unlit: true, fog: 0.2 });
      S.facade(0, -12.4, 30, 10, cachedTex('arenaWall', 64, 64, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#2a1a24' })), { uvScale: [8, 3] });
      const pic = ['#ff3fa4', '#ffd23a', '#3ad870', '#5affff', '#ff8a2a', '#b34dff'];
      for (let line = 0; line < 3; line++) for (let i = 0; i < 16; i++) {
        const fx = -10 + i * 1.3 + line * 0.4, fy = 4.6 + line * 0.7 - Math.sin(i / 15 * Math.PI) * 0.5, fz = -4.8 - line * 2.2;
        const f = S.plane(0.55, 0.5, null, fx, fy, fz, { tint: pic[(i + line) % pic.length], double: true, segs: 1 });
        S.updaters.push(t => { f.rotation.x = Math.sin(t * 2 + i * 0.7 + line) * 0.3; });
      }
      // sweeping spotlights
      const spots = [];
      for (const sx of [-5, 5]) { const sp = S.glowSprite(sx < 0 ? '#ff3fa4' : '#5affff', sx, 7.5, -6, 6, { opacity: 0.4 }); spots.push([sp, sx]); }
      S.updaters.push(t => { for (const [sp, sx] of spots) { sp.position.x = sx + Math.sin(t * 0.8 + sx) * 3; } });
      S.glowSprite('#fff0d8', 0, 9, -4, 9, { opacity: 0.25 });
    }
  },
  riverbank: {
    id: 'riverbank', name: 'SUNSET RIVERBANK', sub: 'Chiba • After School', music: 'tora',
    light: { dir: [-0.6, 0.6, 0.5], col: '#ffc890', amb: '#5a3a4a', rim: '#ff5a00', fog: '#3a1e2a', near: 12, far: 52 },
    build(S) {
      S.sky({ sky: ['#2a1440', '#a83a3a', '#ff8a3a', '#ffc860'], bld: '#2a1a24', stars: false, sun: '#ffd060', win: '#ffd27a' });
      // packed-dirt riverside path
      S.floor(cachedTex('rivpath', 128, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#8a7058' }); for (let i = 0; i < 60; i++) { x.fillStyle = rgba(r() < 0.5 ? '#5a4634' : '#b0967a', 0.5); x.fillRect(r() * w, r() * h, 2 + r() * 3, 2); } }), [10, 4]);
      // grassy embankment sloping down to the water
      const grass = cachedTex('rivgrass', 64, 64, (x, w, h, r) => { x.fillStyle = '#4a6a2a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 220; i++) { x.fillStyle = rgba(r() < 0.5 ? '#2a4a1a' : '#8aa040', 0.6); x.fillRect(r() * w, r() * h, 1, 2 + r() * 4); } });
      const bank = S.plane(44, 2.4, grass, 0, 0.3, -5.6, { rep: [12, 1] }); bank.rotation.x = -1.38;
      S.box(44, 0.16, 0.4, cachedTex('rivcurb', 64, 64, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#9a9490' })), 0, 0.55, -6.9, { uvScale: [16, 1] });
      // the river, catching the sunset
      const water = cachedTex('river', 128, 64, (x, w, h, r) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ff9a4a'); g.addColorStop(1, '#4a2a4a'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.fillStyle = rgba('#ffe0a0', 0.3 + r() * 0.4); x.fillRect(r() * w, r() * h, 6 + r() * 14, 1); } });
      const riv = S.plane(90, 26, water, 0, 0.3, -20, { unlit: true, fog: 0.3, rep: [6, 2] }); riv.rotation.x = -Math.PI / 2;
      // steel railway bridge with a commuter train rolling over it
      const steel = '#7a2a22';
      S.box(70, 0.6, 1.6, null, 0, 5.4, -13, { tint: steel });
      for (let px = -30; px <= 30; px += 7.5) S.box(0.7, 5.4, 1.0, cachedTex('pier', 64, 64, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#7a7472' })), px, 2.7, -13);
      for (let i = 0; i < 22; i++) { const b = S.box(0.14, 2.6, 0.14, null, -31.5 + i * 3, 6.9, -12.3, { tint: steel }); b.rotation.z = i % 2 ? 0.55 : -0.55; }
      S.box(70, 0.16, 0.16, null, 0, 8.1, -12.3, { tint: steel });
      const car = cachedTex('trainCar', 128, 32, (x, w, h) => { x.fillStyle = '#d8d8d0'; x.fillRect(0, 0, w, h); x.fillStyle = '#16a030'; x.fillRect(0, h * 0.66, w, 4); x.fillStyle = '#ff5a00'; x.fillRect(0, h * 0.8, w, 2); for (let i = 0; i < 6; i++) { x.fillStyle = '#ffe0a0'; x.fillRect(8 + i * 20, 6, 12, 10); } }, { repeat: false });
      const train = []; for (let i = 0; i < 4; i++) train.push(S.box(7.6, 1.5, 1.2, car, 0, 6.5, -13.2, { unlit: true, fog: 0.25 }));
      S.updaters.push(t => { const ph = (t * 7) % 160 - 80; train.forEach((c, i) => { c.position.x = ph - i * 7.8; }); });
      // graffiti on the pier, bags dumped on the grass, two scooters
      S.plane(5, 2.4, graffitiWallTex('rivg', 'concrete', { base: '#8a8480' }, ['#ff5a00', '#ffc400', '#a80c1e', '#ffffff']), -7.5, 1.5, -12.45, { segs: 6 });
      S.box(0.5, 0.36, 0.2, null, -4.8, 0.3, -4.3, { tint: '#2a2016' }); S.box(0.5, 0.36, 0.2, null, -4.1, 0.34, -4.6, { tint: '#14141c' });
      for (const [sx, col] of [[4.6, '#a80c1e'], [6.4, '#0047ab']]) {
        S.box(1.2, 0.34, 0.34, null, sx, 0.42, -3.9, { tint: col }); S.box(0.3, 0.7, 0.22, null, sx + 0.45, 0.8, -3.9, { tint: col }); S.box(0.62, 0.06, 0.06, null, sx + 0.45, 1.16, -3.9, { tint: '#1a1a1a' });
        for (const wx of [-0.45, 0.45]) { const wl = S.cyl(0.2, 0.2, 0.12, null, sx + wx, 0.2, -3.9, { tint: '#141414', segs: 10 }); wl.rotation.x = Math.PI / 2; }
      }
      S.lamp(9, -4.4, 3.8, '#ffd8a0');
      S.crowd(9, -8, 8, -4.3, -4.9, ['#14141c', '#14141c', '#a80c1e', '#f2efe6', '#2a3a62', '#ffc400', '#14141c'], { tint: 0xd8b8a8, y: 0.2 });
    }
  },
  ladeira: {
    id: 'ladeira', name: 'LADEIRA DO SOL', sub: 'Salvador • Roda at Dusk', music: 'iara',
    light: { dir: [0.4, 0.8, 0.5], col: '#ffd8b0', amb: '#4a3a5a', rim: '#00c8ff', fog: '#2a1a34', near: 12, far: 48 },
    build(S) {
      S.sky({ sky: ['#1a1450', '#6a2a8a', '#ff5a3a', '#ffb060'], bld: '#2a1a2a', stars: false, win: '#ffd27a' });
      // cobblestones
      S.floor(cachedTex('cobble', 128, 128, (x, w, h, r) => { x.fillStyle = '#3a3030'; x.fillRect(0, 0, w, h);
        for (let yy = 0; yy < h; yy += 10) for (let xx = (yy / 10 % 2) * 6 - 6; xx < w; xx += 12) { x.fillStyle = shade('#8a7a6a', r.range(-0.3, 0.12)); x.beginPath(); x.ellipse(xx + 5, yy + 5, 5, 4, 0, 0, TAU); x.fill(); x.fillStyle = rgba('#ffffff', 0.12); x.fillRect(xx + 3, yy + 2, 4, 1); }
        grit(x, 0, 0, w, h, r, 0.12); }), [12, 4]);
      // a terrace of bold colonial house fronts
      const cols = ['#e0a000', '#0047ab', '#c4202c', '#16a030', '#e0008a', '#ff5a00', '#007a7a', '#6a0ad0'];
      let fx = -17;
      cols.forEach((c, i) => {
        const ww = 3.8 + (i % 3) * 0.6, hh = 6.2 + (i % 2) * 1.4;
        const tex = cachedTex('casa' + i, 64, 128, (x, w, h, r) => {
          x.fillStyle = c; x.fillRect(0, 0, w, h); grit(x, 0, 0, w, h, r, 0.3);
          x.fillStyle = '#f2efe6'; x.fillRect(0, 0, w, 5); x.fillRect(0, h - 5, w, 5); x.fillRect(0, 0, 3, h); x.fillRect(w - 3, 0, 3, h);
          for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) {
            const wx = 9 + j * 28, wy = 16 + k * 54, door = k === 1 && j === (i % 2);
            x.fillStyle = '#f2efe6'; x.fillRect(wx - 3, wy - 3, 24, door ? 60 : 38);
            x.fillStyle = door ? '#4a2410' : '#141824'; x.fillRect(wx, wy, 18, door ? 57 : 32);
            if (!door) { x.fillStyle = '#0e6a3a'; x.fillRect(wx, wy, 5, 32); x.fillRect(wx + 13, wy, 5, 32); x.fillStyle = rgba('#000', 0.3); for (let l = 0; l < 32; l += 3) { x.fillRect(wx, wy + l, 5, 1); x.fillRect(wx + 13, wy + l, 5, 1); } }
            if (!door && r() < 0.5) { x.fillStyle = rgba('#ffd27a', 0.8); x.fillRect(wx + 6, wy + 4, 6, 24); }
          }
        }, { repeat: false });
        S.box(ww, hh, 1, tex, fx + ww / 2, hh / 2, -7.2 - (i % 2) * 0.35);
        fx += ww;
      });
      // church on the hill behind
      const church = cachedTex('igreja', 64, 64, (x, w, h, r) => { x.fillStyle = '#f0e8d8'; x.fillRect(0, 0, w, h); grit(x, 0, 0, w, h, r, 0.2); x.fillStyle = '#c8a040'; x.fillRect(0, 0, w, 4); x.fillStyle = '#2a1a10'; x.fillRect(w / 2 - 7, h - 26, 14, 26); x.fillStyle = '#ffd27a'; x.beginPath(); x.arc(w / 2, 20, 7, 0, TAU); x.fill(); }, { repeat: false });
      S.box(7, 7, 1, church, 0, 7.5, -22, { fog: 0.5 });
      for (const tx of [-3.9, 3.9]) { S.box(1.6, 11, 1.4, null, tx, 9.5, -22, { tint: '#e8e0d0' }); S.cyl(0, 0.9, 1.4, null, tx, 15.7, -22, { tint: '#2a6a8a', segs: 4 }); }
      // festival string lights over the street
      for (let i = 0; i < 16; i++) { const lx = -14 + i * 1.86, ly = 4.8 - Math.sin(i / 15 * Math.PI) * 0.7; S.glowSprite(['#ffc400', '#ff5a00', '#00c8ff', '#e0008a'][i % 4], lx, ly, -5.8, 0.7, { opacity: 0.85, flicker: i % 5 === 0 }); }
      // the roda: musicians with berimbaus and an atabaque, crowd clapping
      for (const bx of [-2.4, -1.6, 1.8]) { const b = S.cyl(0.016, 0.016, 1.7, null, bx, 1.25, -4.4, { tint: '#8a5a2a', segs: 4 }); b.rotation.z = 0.14; S.cyl(0.13, 0.09, 0.18, null, bx + 0.1, 0.62, -4.35, { tint: '#a07a4a', segs: 8 }); }
      S.cyl(0.24, 0.17, 0.95, null, 0.5, 0.48, -4.6, { tint: '#6a3a1a', segs: 10 }); S.cyl(0.25, 0.25, 0.04, null, 0.5, 0.97, -4.6, { tint: '#e8d8b0', segs: 10 });
      S.lamp(-10, -5.6, 4, '#ffd8a0');
      S.crowd(13, -8, 8, -4.1, -4.9, ['#f2efe6', '#f2efe6', '#ffc400', '#16a030', '#0047ab', '#c4202c', '#e0008a'], { tint: 0xe0c8b8 });
    }
  },
  railyard: {
    id: 'railyard', name: 'RAIL YARD 7', sub: 'Berlin • Before Dawn', music: 'moth',
    light: { dir: [0.3, 0.9, 0.4], col: '#c0d0ff', amb: '#2a2a4a', rim: '#9ae000', fog: '#10121e', near: 10, far: 44 },
    build(S) {
      S.sky({ sky: ['#04040c', '#141a34', '#2a3058'], bld: '#0a0c16', stars: true, win: '#c0d8ff' });
      S.floor(cachedTex('ballast', 128, 128, (x, w, h, r) => { x.fillStyle = '#3a3836'; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { x.fillStyle = shade('#6a6660', r.range(-0.45, 0.2)); x.fillRect(r() * w, r() * h, 2, 2); } }), [10, 4]);
      // a track right behind the fighters
      for (const rz of [-3.0, -3.7]) S.box(44, 0.08, 0.08, null, 0, 0.05, rz, { tint: '#9a9aa2' });
      for (let i = 0; i < 40; i++) S.box(0.24, 0.05, 1.2, null, -20 + i * 1.02, 0.025, -3.35, { tint: '#3a2a1e' });
      // painted freight cars on the next track
      const PAL = ['#9ae000', '#e0008a', '#00c8ff', '#ffc400', '#ffffff'];
      for (let i = 0; i < 4; i++) {
        const cx = -15 + i * 9.6;
        S.box(9, 2.6, 2.4, graffitiWallTex('car' + i, 'corrugated', { base: ['#6a6a72', '#7a3a2a', '#3a4a6a', '#5a5a3a'][i] }, PAL), cx, 1.75, -6.6);
        S.box(9.2, 0.14, 2.5, null, cx, 3.1, -6.6, { tint: '#2a2a2e' });
        for (const wx of [-3.2, 3.2]) S.box(1.6, 0.5, 2.0, null, cx + wx, 0.25, -6.6, { tint: '#141416' });
      }
      // catenary masts + wires
      for (let px = -16; px <= 16; px += 8) { S.cyl(0.08, 0.1, 6, null, px, 3, -8.6, { tint: '#4a4a52', segs: 6 }); S.box(0.08, 0.08, 4, null, px, 5.8, -6.8, { tint: '#4a4a52' }); }
      S.box(40, 0.02, 0.02, null, 0, 5.6, -6.2, { tint: '#1a1a1e' }); S.box(40, 0.02, 0.02, null, 0, 5.9, -7.6, { tint: '#1a1a1e' });
      // floodlight tower and a signal blinking red/green
      S.cyl(0.12, 0.16, 11, null, 11, 5.5, -10, { tint: '#2a2a30', segs: 6 }); S.box(1.6, 0.7, 0.3, null, 11, 11, -9.8, { tint: '#f0f8ff', unlit: true });
      S.glowSprite('#d8e8ff', 11, 10.8, -9.5, 7, { opacity: 0.5 });
      S.cyl(0.05, 0.05, 2.4, null, -6.5, 1.2, -4.4, { tint: '#2a2a30', segs: 5 }); S.box(0.24, 0.5, 0.16, null, -6.5, 2.5, -4.4, { tint: '#141416' });
      const sig = S.glowSprite('#ff2a2a', -6.5, 2.6, -4.25, 0.9, { opacity: 0.9 });
      S.updaters.push(t => { const g = (t * 0.25) % 2 < 1; sig.material.color.set(g ? '#ff2a2a' : '#5aff6a'); sig.position.y = g ? 2.62 : 2.4; });
      S.fence(-16, 16, -10.6, 3.2);
      // a crew watching from the car roofs and the ballast
      S.crowd(5, -9, -3, -4.6, -5.0, ['#14141c', '#3a0a8a', '#9ae000', '#2a2a3a', '#e0008a'], { tint: 0xa8b0d0 });
      S.crowd(5, 3, 9, -4.6, -5.0, ['#14141c', '#3a0a8a', '#9ae000', '#2a2a3a', '#00c8ff'], { tint: 0xa8b0d0 });
      S.crowd(6, -12, 12, -6.3, -6.6, ['#14141c', '#3a0a8a', '#9ae000', '#e0008a'], { y: 3.15, tint: 0x8088b0, scale: 1.6 });
    }
  },
  shrine: {
    id: 'shrine', name: 'MOONLIT SHRINE', sub: 'Kyoto Outskirts • Festival Night', music: 'matsuri',
    light: { dir: [-0.4, 0.8, 0.5], col: '#b8c8ff', amb: '#2e2444', rim: '#ff8a3a', fog: '#0e0c22', near: 11, far: 46 },
    build(S) {
      S.sky({ sky: ['#04051a', '#10164a', '#2a2a64', '#4a3a74'], bld: '#05070f', stars: true, win: '#ffb060' });
      // a big full moon with a soft halo
      const moon = cachedTex('fullmoon', 128, 128, (x, w, h, r) => {
        const g = x.createRadialGradient(64, 64, 18, 64, 64, 64); g.addColorStop(0, 'rgba(255,248,220,1)'); g.addColorStop(0.36, 'rgba(255,244,210,1)'); g.addColorStop(0.4, 'rgba(200,210,255,0.5)'); g.addColorStop(1, 'rgba(120,140,255,0)');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 7; i++) { x.fillStyle = 'rgba(170,160,140,0.35)'; x.beginPath(); x.arc(46 + r() * 34, 46 + r() * 34, 3 + r() * 6, 0, TAU); x.fill(); }
      }, { repeat: false });
      S.plane(13, 13, moon, -9, 13, -32, { unlit: true, fog: 0, transparent: true, alphaTest: 0.02 });
      // worn flagstones
      S.floor(cachedTex('flagstone', 128, 128, (x, w, h, r) => {
        x.fillStyle = '#1e1c22'; x.fillRect(0, 0, w, h);
        for (let yy = 0; yy < h; yy += 32) for (let xx = ((yy / 32) % 2) * 20 - 20; xx < w; xx += 40) {
          x.fillStyle = shade('#6a6670', r.range(-0.25, 0.08)); x.fillRect(xx + 1, yy + 1, 38, 30);
          x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(xx + 1, yy + 1, 38, 2);
          if (r() < 0.4) { x.fillStyle = 'rgba(60,90,40,0.35)'; x.fillRect(xx + 1, yy + 28, 10 + r() * 20, 3); }
          if (r() < 0.3) { x.strokeStyle = 'rgba(10,10,14,0.6)'; x.beginPath(); x.moveTo(xx + r() * 38, yy + 1); x.lineTo(xx + r() * 38, yy + 31); x.stroke(); }
        }
        grit(x, 0, 0, w, h, r, 0.2);
      }), [10, 4]);
      const RED = '#c8221a', INK = '#1a1012';
      const wood = cachedTex('shrinewood', 64, 64, (x, w, h, r) => Paint.wood(x, w, h, r, { base: '#4a2a18' }));
      const torii = (x, z, sc, y0 = 0) => {
        for (const px of [-2.4, 2.4]) { S.cyl(0.24 * sc, 0.28 * sc, 5.6 * sc, null, x + px * sc, y0 + 2.8 * sc, z, { tint: RED, segs: 8 }); S.cyl(0.34 * sc, 0.34 * sc, 0.5 * sc, null, x + px * sc, y0 + 0.25 * sc, z, { tint: INK, segs: 8 }); }
        S.box(6.4 * sc, 0.34 * sc, 0.4 * sc, null, x, y0 + 4.7 * sc, z, { tint: RED });                         // nuki
        S.box(7.6 * sc, 0.36 * sc, 0.62 * sc, null, x, y0 + 5.75 * sc, z, { tint: RED });                       // shimaki
        S.box(8.4 * sc, 0.3 * sc, 0.72 * sc, null, x, y0 + 6.08 * sc, z, { tint: INK });                         // kasagi
        for (const sd of [-1, 1]) S.box(0.9 * sc, 0.26 * sc, 0.72 * sc, null, x + sd * 4.35 * sc, y0 + 6.2 * sc, z, { tint: INK }).rotation.z = sd * 0.22;
        S.box(0.5 * sc, 0.9 * sc, 0.12 * sc, null, x, y0 + 5.2 * sc, z + 0.22 * sc, { tint: INK });            // gakuzuka plaque
        S.box(0.36 * sc, 0.7 * sc, 0.04, null, x, y0 + 5.2 * sc, z + 0.3 * sc, { tint: '#d8b060', unlit: true });
      };
      torii(0, -7.4, 1);
      // a corridor of smaller gates climbing the hill steps to the hall
      for (let i = 0; i < 4; i++) { const tz = -11.4 - i * 2.2; torii(0, tz, 0.68 - i * 0.04, 0.22 * Math.max(0, (-tz - 9.6) / 1.4 + 1)); }
      for (let i = 0; i < 8; i++) S.box(5.2, 0.22, 1.4, null, 0, 0.11 + i * 0.22, -9.6 - i * 1.4, { tint: shade('#5a5660', -i * 0.03) });
      // the hall
      const hy = 1.8, hz = -22;
      S.box(9, 0.8, 5, null, 0, hy - 0.4, hz, { tint: '#4a4650' });
      S.box(7.6, 2.8, 4, wood, 0, hy + 1.4, hz, { uvScale: [3, 1] });
      for (let i = -3; i <= 3; i++) S.box(0.22, 2.8, 0.22, null, i * 1.25, hy + 1.4, hz + 2.05, { tint: RED });
      for (let i = -2; i <= 2; i++) S.box(0.9, 1.6, 0.05, null, i * 1.25 + 0.62, hy + 1.2, hz + 2.04, { tint: '#ffd890', unlit: true });   // lit shoji
      for (const sd of [-1, 1]) { const roof = S.box(10.6, 0.3, 3.6, null, 0, hy + 3.5, hz + sd * 1.3, { tint: '#24302c' }); roof.rotation.x = sd * 0.5; }
      S.box(11, 0.22, 0.3, null, 0, hy + 4.35, hz, { tint: INK });
      S.glowSprite('#ffc070', 0, hy + 1.2, hz + 2.4, 6, { opacity: 0.35, flicker: true });
      // cedars framing everything
      const cedar = (x, z, h) => { S.cyl(0.14, 0.2, h * 0.3, null, x, h * 0.15, z, { tint: '#2a1a12', segs: 5 }); for (let k = 0; k < 3; k++) S.cyl(0, h * (0.2 - k * 0.04), h * 0.42, null, x, h * (0.38 + k * 0.2), z, { tint: shade('#14261c', k * 0.08), segs: 7 }); };
      for (const [cx, cz, ch] of [[-12, -10, 11], [-9, -14, 13], [-15, -16, 12], [-6.5, -18, 12], [11, -10, 11], [8.8, -14, 13], [14.5, -15, 12], [6.6, -18, 12], [-19, -9, 10], [18, -9, 10]]) cedar(cx, cz, ch);
      // stone lanterns (toro) flanking the path
      const toro = (x, z) => {
        S.box(0.7, 0.2, 0.7, null, x, 0.1, z, { tint: '#5a5862' }); S.cyl(0.12, 0.16, 0.9, null, x, 0.65, z, { tint: '#6a6870', segs: 6 });
        S.box(0.66, 0.14, 0.66, null, x, 1.15, z, { tint: '#5a5862' }); S.box(0.48, 0.46, 0.48, null, x, 1.45, z, { tint: '#6a6870' });
        S.box(0.3, 0.26, 0.5, null, x, 1.45, z + 0.01, { tint: '#ffb050', unlit: true });
        S.cyl(0, 0.6, 0.36, null, x, 1.86, z, { tint: '#4a4852', segs: 4 }); S.cyl(0.06, 0.08, 0.16, null, x, 2.1, z, { tint: '#4a4852', segs: 5 });
        S.glowSprite('#ffa040', x, 1.45, z + 0.3, 1.5, { opacity: 0.6, flicker: true });
      };
      for (const tx of [-4.2, 4.2, -9.4, 9.4]) toro(tx, -5.6);
      // festival stalls (yatai) with striped awnings
      const awn = (key, a, b) => cachedTex('awn' + key, 64, 32, (x, w, h) => { for (let i = 0; i < w; i += 8) { x.fillStyle = (i / 8) % 2 ? a : b; x.fillRect(i, 0, 8, h); } x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, h - 4, w, 4); }, { repeat: false });
      const signs = [['YAKISOBA', '#ffd23a'], ['TAKOYAKI', '#ff5a3a'], ['KINGYO', '#5ad8ff'], ['RAMUNE', '#9aff6a']];
      [[-12.5, 0], [-17, 1], [12.5, 2], [17, 3]].forEach(([sx, k]) => {
        S.box(3.6, 1.0, 1.4, wood, sx, 0.5, -6.4); S.box(3.8, 0.08, 1.6, null, sx, 1.04, -6.4, { tint: '#2a1a12' });
        for (const px of [-1.7, 1.7]) S.box(0.1, 2.6, 0.1, null, sx + px, 1.3, -6.9, { tint: '#2a1a12' });
        const a = S.box(4, 0.08, 1.9, awn(k, k % 2 ? '#e8e0d0' : '#c8221a', k % 2 ? '#1a3a8a' : '#f0e8d8'), sx, 2.55, -6.2); a.rotation.x = 0.28;
        S.plane(2.4, 0.5, cachedTex('yatai' + k, 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: signs[k][0], col: signs[k][1], size: 16 }), { repeat: false }), sx, 2.1, -5.62, { unlit: true });
        S.glowSprite('#ffc070', sx, 1.4, -5.8, 2.2, { opacity: 0.4 });
      });
      // red and white chochin lanterns strung between poles
      for (const px of [-8, 8]) S.cyl(0.06, 0.08, 4.1, null, px, 2.05, -5.0, { tint: '#2a1a12', segs: 5 });
      const lan = [];
      for (let i = 0; i < 15; i++) {
        const lx = -7.4 + i * 1.06, ly = 3.75 - Math.sin(i / 14 * Math.PI) * 0.5, col = i % 3 === 1 ? '#f0e8d8' : '#e03a20';
        const l = S.cyl(0.17, 0.17, 0.36, null, lx, ly, -5.0, { tint: col, unlit: true, segs: 8 });
        S.cyl(0.12, 0.12, 0.05, null, lx, ly + 0.2, -5.0, { tint: INK, segs: 6 }); S.cyl(0.12, 0.12, 0.05, null, lx, ly - 0.2, -5.0, { tint: INK, segs: 6 });
        S.glowSprite(i % 3 === 1 ? '#fff0c0' : '#ff6a3a', lx, ly, -4.85, 0.9, { opacity: 0.6, flicker: i % 4 === 0 });
        lan.push([l, i]);
      }
      S.box(15, 0.015, 0.015, null, 0, 3.95, -5.0, { tint: INK });
      S.updaters.push(t => { for (const [l, i] of lan) l.rotation.z = Math.sin(t * 1.3 + i) * 0.06; });
      // drifting petals in the lantern light
      const pet = [];
      for (let i = 0; i < 26; i++) { const sp = makeStripSprite(FXTex.ball, 4, { color: '#ffb0c8', additive: true, depthTest: true }); sp.scale.set(0.07, 0.05, 1); sp.position.set(-9 + Math.random() * 18, Math.random() * 6, -1.5 - Math.random() * 5); S.group.add(sp); pet.push([sp, Math.random() * 6]); }
      S.updaters.push(t => { for (const [s, p] of pet) { s.position.y -= 0.008; s.position.x += Math.sin(t * 1.5 + p) * 0.01 + 0.004; if (s.position.y < 0) { s.position.y = 6; s.position.x = -9 + Math.random() * 18; } } });
      // festival crowd in yukata
      S.crowd(14, -9, 9, -4.0, -4.6, ['#1a2a6a', '#f0e8d8', '#c8221a', '#e0408a', '#2a6a5a', '#ffb000', '#4a2a8a'], { tint: 0xc0b8d8 });
    }
  },
  garage: {
    id: 'garage', name: 'LEVEL B3', sub: 'Underground Car Meet • 2 AM', music: 'b3',
    light: { dir: [0.1, 1.0, 0.3], col: '#d8f4e8', amb: '#1c2430', rim: '#ff2ad0', fog: '#080c10', near: 10, far: 32 },
    build(S) {
      const con = cachedTex('b3con', 128, 128, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#5a5e62' }));
      // floor: stained concrete with painted bay lines
      S.floor(cachedTex('b3floor', 128, 128, (x, w, h, r) => {
        Paint.concrete(x, w, h, r, { base: '#4a4c50' });
        x.fillStyle = 'rgba(240,240,230,0.75)'; x.fillRect(0, 10, w, 3); for (let i = 0; i < w; i += 43) x.fillRect(i, 10, 3, 44);
        x.fillStyle = 'rgba(255,200,40,0.7)'; for (let i = 0; i < w; i += 24) x.fillRect(i, 92, 14, 3);
        for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(8,8,12,0.4)'; x.beginPath(); x.ellipse(r() * w, 20 + r() * 40, 8 + r() * 10, 4 + r() * 6, 0, 0, TAU); x.fill(); }
        grit(x, 0, 0, w, h, r, 0.15);
      }), [8, 3]);
      // back wall: level marker and hazard band
      const wall = cachedTex('b3wall', 256, 128, (x, w, h, r) => {
        Paint.concrete(x, w, h, r, { base: '#6a6e72' });
        x.fillStyle = '#e8c020'; x.fillRect(0, 34, w, 30);
        x.font = 'bold 30px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#141418';
        x.fillText('B3', 34, 50);
        x.font = 'bold 10px "Arial Black", Impact, sans-serif'; x.fillText('KEEP RIGHT  •  NO STREET EXIT', 160, 50);
        x.fillStyle = '#141418'; x.beginPath(); x.moveTo(236, 42); x.lineTo(248, 50); x.lineTo(236, 58); x.fill();
        for (let i = -h; i < w; i += 16) { x.fillStyle = '#141418'; x.beginPath(); x.moveTo(i, h); x.lineTo(i + 8, h); x.lineTo(i + 8 + 20, h - 20); x.lineTo(i + 20, h - 20); x.fill(); }
        x.fillStyle = '#e8c020'; for (let i = -h; i < w; i += 16) { x.beginPath(); x.moveTo(i + 8, h); x.lineTo(i + 16, h); x.lineTo(i + 36, h - 20); x.lineTo(i + 28, h - 20); x.fill(); }
        paintGraffiti(x, 70, 70, w - 140, 36, r, ['#ff2ad0', '#00e0ff', '#9aff2a', '#ffffff']);
        grit(x, 0, 0, w, h, r, 0.2);
      }, { repeat: true });
      S.box(48, 5.2, 0.6, wall, 0, 2.6, -10, { uvScale: [4, 1] });
      // low ceiling slab with beams, pipes and fluorescent tubes
      S.box(48, 0.4, 14, con, 0, 5.2, -3.2, { uvScale: [6, 2] });
      for (let bz = -9; bz <= 2; bz += 3.6) S.box(48, 0.5, 0.5, con, 0, 4.75, bz, { uvScale: [8, 1] });
      for (const [py, pz, pc] of [[4.6, -8.6, '#c03a2a'], [4.55, -8.0, '#4a5a6a'], [4.45, -7.4, '#4a5a6a']]) { const p = S.cyl(0.09, 0.09, 48, null, 0, py, pz, { tint: pc, segs: 6 }); p.rotation.z = Math.PI / 2; }
      const tubes = [];
      for (let i = 0; i < 6; i++) for (const tz of [-6.4, -2.8]) {
        const tx = -15 + i * 6;
        const tb = S.box(2.4, 0.08, 0.16, null, tx, 4.42, tz, { tint: '#f0fff8', unlit: true });
        const gl = S.glowSprite('#e0fff0', tx, 4.3, tz + 0.2, 3.2, { opacity: 0.35 });
        tubes.push([tb, gl, tubes.length]);
      }
      S.updaters.push(t => { for (const [tb, gl, k] of tubes) { const on = (k !== 3 && k !== 8) || (Math.sin(t * 23 + k) > -0.2 && Math.random() > 0.08); tb.visible = on; gl.material.opacity = on ? 0.35 : 0.04; } });
      // pillars with hazard-striped bases and bay numbers
      const pil = (n) => cachedTex('b3pil' + n, 32, 128, (x, w, h, r) => {
        Paint.concrete(x, w, h, r, { base: '#76797c' });
        for (let i = -w; i < 34; i += 8) { x.fillStyle = (i / 8) % 2 ? '#141418' : '#e8c020'; x.beginPath(); x.moveTo(i, h); x.lineTo(i + 8, h); x.lineTo(i + 8 + 12, h - 34); x.lineTo(i + 12, h - 34); x.fill(); }
        x.fillStyle = '#e8c020'; x.fillRect(0, 34, w, 18); x.fillStyle = '#141418'; x.font = 'bold 13px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('C' + n, w / 2, 44);
      }, { repeat: false });
      [-15, -8.5, 8.5, 15].forEach((px, i) => S.box(0.9, 5, 0.9, pil(i + 1), px, 2.5, -4.6));
      // parked cars with neon underglow
      const ugTex = cachedTex('underglow', 64, 32, (x, w, h) => { const g = x.createRadialGradient(32, 16, 2, 32, 16, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, { repeat: false });
      const car = (x, z, body, glow, k) => {
        const panel = cachedTex('carp' + k, 64, 32, (c, w, h, r) => { c.fillStyle = body; c.fillRect(0, 0, w, h); c.fillStyle = shade(body, 0.3); c.fillRect(0, 4, w, 2); c.fillStyle = shade(body, -0.3); c.fillRect(0, h - 6, w, 6); c.fillStyle = '#141418'; c.fillRect(w * 0.48, 7, 1, h - 13); if (k % 2) { c.fillStyle = '#f0f0f0'; c.fillRect(0, 12, w, 3); } grit(c, 0, 0, w, h, r, 0.1); }, { repeat: false });
        S.box(4.3, 0.62, 1.9, panel, x, 0.58, z);
        S.box(2.2, 0.5, 1.7, null, x - 0.3, 1.13, z, { tint: shade(body, -0.15) });
        S.box(2.0, 0.36, 1.72, null, x - 0.3, 1.14, z, { tint: '#0c1018' });                                     // glass
        S.box(0.3, 0.06, 1.8, null, x - 1.9, 1.08, z, { tint: shade(body, -0.4) });                               // spoiler
        for (const sd of [-1, 1]) S.box(0.06, 0.4, 0.06, null, x - 1.9, 0.98, z + sd * 0.7, { tint: '#141418' });
        for (const wx of [-1.4, 1.4]) for (const wz of [-0.92, 0.92]) { const wh = S.cyl(0.32, 0.32, 0.24, null, x + wx, 0.32, z + wz, { tint: '#141416', segs: 8 }); wh.rotation.x = Math.PI / 2; }
        S.box(0.08, 0.12, 0.4, null, x + 2.16, 0.68, z + 0.6, { tint: '#f0f8ff', unlit: true }); S.box(0.08, 0.12, 0.4, null, x + 2.16, 0.68, z - 0.6, { tint: '#f0f8ff', unlit: true });
        S.box(0.08, 0.1, 1.6, null, x - 2.16, 0.7, z, { tint: '#ff2a2a', unlit: true });
        const ug = S.plane(5.2, 2.8, ugTex, x, 0.03, z, { tint: glow, unlit: true, transparent: true, additive: true, opacity: 0.85, fog: 0.5, rotX: -Math.PI / 2 });
        const gs = S.glowSprite(glow, x, 0.25, z + 1.0, 3.6, { opacity: 0.4 });
        S.updaters.push(t => { const p = 0.85 + Math.sin(t * 2 + k) * 0.15; gs.material.opacity = 0.4 * p; });
        return ug;
      };
      car(-11.5, -7.2, '#e0e4ea', '#ff2ad0', 0);
      car(-4.2, -7.4, '#1a50d0', '#00e0ff', 1);
      car(4.6, -7.3, '#e8c020', '#9aff2a', 2);
      car(12, -7.2, '#c0182a', '#ff8a20', 3);
      // trunk speaker stack and a green exit sign
      const spk = cachedTex('spk', 32, 32, (x, w, h) => { x.fillStyle = '#141418'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a2a30'; x.beginPath(); x.arc(16, 16, 13, 0, TAU); x.fill(); x.fillStyle = '#0a0a0c'; x.beginPath(); x.arc(16, 16, 6, 0, TAU); x.fill(); x.strokeStyle = '#5a5a60'; x.strokeRect(1, 1, w - 2, h - 2); }, { repeat: false });
      for (const [sx, sy] of [[-0.3, 0.45], [0.55, 0.45], [0.12, 1.3]]) S.box(0.85, 0.85, 0.6, spk, sx, sy, -6.4);
      S.plane(1.6, 0.5, cachedTex('exitsign', 64, 20, (x, w, h, r) => Paint.neon(x, w, h, r, { text: 'EXIT', col: '#3aff6a', size: 14 }), { repeat: false }), 8.5, 3.9, -9.6, { unlit: true });
      S.glowSprite('#3aff6a', 8.5, 3.9, -9.4, 2.4, { opacity: 0.35 });
      S.box(1.6, 2.6, 0.1, null, 8.5, 1.3, -9.65, { tint: '#2a3a34' });
      // crowd leaning on the cars
      S.crowd(7, -14, -1.5, -4.4, -5.0, ['#141418', '#ff2ad0', '#e0e4ea', '#2a2a3a', '#00e0ff'], { tint: 0xb0c0c8 });
      S.crowd(7, 1.5, 14, -4.4, -5.0, ['#141418', '#9aff2a', '#e8c020', '#2a2a3a', '#c0182a'], { tint: 0xb0c0c8 });
    }
  },
  junkyard: {
    id: 'junkyard', name: 'SCRAP KINGDOM', sub: 'Salvage Yard • Overcast Dusk', music: 'scrap',
    light: { dir: [0.5, 0.7, 0.45], col: '#ffc890', amb: '#3a2c2a', rim: '#ff6a20', fog: '#2a1e1a', near: 12, far: 46 },
    build(S) {
      S.sky({ sky: ['#24242e', '#4a3e44', '#8a5a44', '#d07a3a'], bld: '#16100e', sun: '#ff8a3a', win: '#ffb060' });
      // mud, gravel and tyre tracks
      S.floor(cachedTex('junkmud', 128, 128, (x, w, h, r) => {
        x.fillStyle = '#4a3a2c'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 700; i++) { x.fillStyle = shade('#6a5a48', r.range(-0.4, 0.2)); x.fillRect(r() * w, r() * h, 2, 2); }
        for (const ty of [30, 44, 86, 100]) for (let i = 0; i < w; i += 4) { x.fillStyle = 'rgba(20,14,10,0.45)'; x.fillRect(i, ty + Math.sin(i * 0.05) * 2, 3, 6); }
        for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(10,10,20,0.5)'; x.beginPath(); x.ellipse(r() * w, r() * h, 8 + r() * 14, 3 + r() * 5, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(160,80,200,0.12)'; x.fillRect(r() * w, r() * h, 6, 1); }
        grit(x, 0, 0, w, h, r, 0.25);
      }), [10, 4]);
      // crushed car blocks stacked into walls
      const CAR = ['#8a2a1a', '#2a4a7a', '#c0a020', '#3a5a3a', '#7a7a80', '#a04a1a', '#4a2a5a', '#d0d0c8'];
      const cube = (k) => cachedTex('crush' + k, 64, 32, (x, w, h, r) => {
        const b = CAR[k % CAR.length]; x.fillStyle = b; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 9; i++) { x.fillStyle = shade(b, r.range(-0.45, 0.15)); x.fillRect(r() * w, r() * h, 6 + r() * 20, 1 + r() * 4); }
        x.fillStyle = '#10141a'; x.fillRect(4 + r() * 20, 6 + r() * 8, 14 + r() * 16, 3 + r() * 3);
        for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(120,50,20,0.55)'; x.beginPath(); x.ellipse(r() * w, r() * h, 3 + r() * 8, 2 + r() * 5, 0, 0, TAU); x.fill(); }
        x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = 1; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(0, r() * h); x.lineTo(w, r() * h); x.stroke(); }
        grit(x, 0, 0, w, h, r, 0.2);
      }, { repeat: false });
      let k = 0;
      for (const [sx, sz, n] of [[-15, -8, 6], [-12.4, -7.6, 4], [-9.8, -8.4, 7], [-6.8, -9.8, 5], [7, -9.6, 6], [10, -8.2, 5], [12.6, -7.6, 7], [15.4, -8, 4], [-5, -12, 6], [5.2, -12.4, 5]]) {
        for (let i = 0; i < n; i++) { const b = S.box(2.5, 0.62, 1.5, cube(k++), sx + Math.sin(k * 3.1) * 0.15, 0.31 + i * 0.62, sz); b.rotation.y = Math.sin(k * 7.3) * 0.12; }
      }
      // the crane with a car hanging off the magnet
      const steel = '#c08a20';
      S.box(1.4, 0.8, 2.4, null, -5.2, 0.4, -14.5, { tint: '#2a2a2e' });
      S.box(1.6, 1.4, 1.8, null, -5.2, 1.5, -14.5, { tint: steel });
      S.box(0.6, 0.6, 0.62, null, -4.8, 1.75, -13.62, { tint: '#0c1018' });
      const boom = S.box(0.38, 11, 0.38, null, -3.0, 6.6, -14.5, { tint: steel }); boom.rotation.z = -0.5;
      const lat = cachedTex('lattice', 16, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = '#c08a20'; x.lineWidth = 2; x.strokeRect(1, 0, w - 2, h); for (let i = 0; i < h; i += 12) { x.beginPath(); x.moveTo(1, i); x.lineTo(w - 1, i + 12); x.stroke(); } }, { repeat: false });
      const bl = S.plane(0.9, 11, lat, -3.0, 6.6, -14.3, { alphaTest: 0.5, double: true }); bl.rotation.z = -0.5;
      const tipX = -3.0 + Math.sin(0.5) * 5.5, tipY = 6.6 + Math.cos(0.5) * 5.5;
      const cab = new THREE.Group(); cab.position.set(tipX, tipY, -14.5); S.group.add(cab);
      const cable = S.box(0.04, 6.2, 0.04, null, 0, -3.1, 0, { tint: '#1a1a1e' }); cab.add(cable);
      const mag = S.cyl(0.9, 0.9, 0.3, null, 0, -6.3, 0, { tint: '#2a2a30', segs: 10 }); cab.add(mag);
      const hung = S.box(2.6, 0.7, 1.5, cube(3), 0, -6.85, 0); cab.add(hung);
      S.updaters.push(t => { cab.rotation.z = Math.sin(t * 0.7) * 0.05; cab.rotation.x = Math.sin(t * 0.5) * 0.03; });
      // tyre stacks, burning barrels and a scrap shack
      const tyres = (x, z, n) => { for (let i = 0; i < n; i++) { S.cyl(0.46, 0.46, 0.26, null, x + Math.sin(i * 2.3) * 0.05, 0.13 + i * 0.26, z, { tint: '#141416', segs: 10 }); S.cyl(0.2, 0.2, 0.27, null, x, 0.13 + i * 0.26, z, { tint: '#050506', segs: 8 }); } };
      tyres(-7.6, -5.4, 5); tyres(-6.8, -5.9, 3); tyres(8.4, -5.6, 4); tyres(16, -5, 6);
      for (const bx of [-10.6, -3.6, 4.4, 11.2]) { S.cyl(0.32, 0.3, 0.95, null, bx, 0.48, -4.9, { tint: '#6a3418', segs: 8 }); S.cyl(0.33, 0.33, 0.05, null, bx, 0.7, -4.9, { tint: '#3a1a0c', segs: 8 }); S.fire(bx, 0.95, -4.9, 0.55); }
      S.box(4.4, 3, 3, cachedTex('shack', 64, 64, (x, w, h, r) => Paint.corrugated(x, w, h, r, { base: '#6a6a5a', text: 'SALVAGE' })), 15.5, 1.5, -11.5);
      S.box(1.0, 1.9, 0.05, null, 14.6, 0.95, -9.98, { tint: '#2a1a10' });
      S.lamp(13.2, -10, 3.8, '#ffb050');
      S.plane(5.2, 2.2, cachedTex('scrapbb', 128, 64, (x, w, h, r) => Paint.billboard(x, w, h, r, { bg: '#7a1a10', text: 'SCRAP KINGDOM', sub: 'WE BUY ANYTHING THAT ROLLS', size: 22, fill: ['#ffd23a', '#ff8a20'] }), { repeat: false }), -13.5, 6.4, -12.6);
      for (const px of [-15.5, -11.5]) S.cyl(0.08, 0.1, 5.4, null, px, 2.7, -12.7, { tint: '#3a3a40', segs: 5 });
      S.fence(-20, 20, -16.5, 3);
      // ash drifting off the barrels
      const ash = [];
      for (let i = 0; i < 20; i++) { const sp = makeStripSprite(FXTex.ball, 4, { color: '#ff8a3a', additive: true, depthTest: true }); sp.scale.set(0.06, 0.06, 1); sp.position.set(-11 + Math.random() * 22, Math.random() * 5, -4 - Math.random() * 2); S.group.add(sp); ash.push(sp); }
      S.updaters.push(t => { for (const s of ash) { s.position.y += 0.01; s.position.x += Math.sin(t + s.position.z * 3) * 0.006; if (s.position.y > 5.5) s.position.y = 0.8; } });
      // a crew on the car stacks and in the yard
      S.crowd(10, -9, 9, -4.1, -4.6, ['#3a2a1a', '#7a3a1a', '#c0a020', '#2a3a4a', '#5a5a5a', '#d0d0c8'], { tint: 0xd0b8a8 });
      S.crowd(3, -16, -12, -7.6, -7.9, ['#3a2a1a', '#7a3a1a', '#c0a020'], { y: 2.48, tint: 0xb8a090, scale: 1.6 });
      S.crowd(3, 11, 15, -7.6, -7.9, ['#2a3a4a', '#5a5a5a', '#d0d0c8'], { y: 2.48, tint: 0xb8a090, scale: 1.6 });
    }
  },
  noraebang: {
    id: 'noraebang', name: 'NEON NORAEBANG', sub: 'Hongdae, Seoul • Saturday 1 AM', music: 'sora',
    light: { dir: [-0.2, 0.9, 0.5], col: '#ffd4f0', amb: '#2c1e40', rim: '#00e0ff', fog: '#160a24', near: 11, far: 40 },
    build(S) {
      S.sky({ sky: ['#06041a', '#1a0c3a', '#3a1450', '#6a2060'], bld: '#0a0614', stars: false, win: '#ff9ad8' });
      // rain-slick asphalt: neon smeared across the puddles, a zebra crossing up front
      S.floor(cachedTex('norfloor', 128, 128, (x, w, h, r) => {
        Paint.asphalt(x, w, h, r, { base: '#2a2832' });
        for (let i = 0; i < 9; i++) { const c = r.pick(['#ff3aa8', '#00e0ff', '#ffe04a', '#9a5aff']); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.5, rgba(c, 0.22)); g.addColorStop(1, rgba(c, 0)); x.fillStyle = g; x.fillRect(r() * w, 0, 3 + r() * 6, h); }
        grit(x, 0, 0, w, h, r, 0.15);
      }), [8, 3]);
      // vertical neon signboards stacked up the buildings
      const vsign = (k, text, col, bg) => cachedTex('vsign' + k, 32, 128, (x, w, h) => {
        x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = col; x.lineWidth = 2; x.strokeRect(2, 2, w - 4, h - 4);
        x.font = 'bold 17px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        const n = text.length;
        for (let i = 0; i < n; i++) { const y = 10 + (i + 0.5) * (h - 20) / n; x.shadowColor = col; x.shadowBlur = 6; x.fillStyle = col; x.fillText(text[i], w / 2, y); x.shadowBlur = 0; x.fillStyle = shade(col, 0.7); x.fillText(text[i], w / 2, y); }
      }, { repeat: false });
      const hsign = (k, text, col, size) => cachedTex('hsign' + k, 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text, col, size: size || 18 }), { repeat: false });
      const bld = [[-17, 7.6, 11, '#2a2234'], [-9.6, 7.0, 13, '#24202e'], [-2.6, 7.2, 10, '#2e2438'], [4.6, 7.4, 12.5, '#262030'], [11.8, 7.0, 11, '#2a2236'], [18.6, 6.6, 13, '#221e2c']];
      const signs = [];
      bld.forEach(([bx, bw, bh, bc], i) => {
        const win = cachedTex('norwin' + i, 128, 256, (x, w, h, r) => Paint.windows(x, w, h, r, { base: bc, cols: 4, rows: 9, lit: 0.45, litCol: r.pick(['#ffd8f0', '#d8f0ff', '#fff0c8']) }));
        S.box(bw, bh, 3, win, bx, bh / 2, -11.5, { uvScale: [1, 1] });
        // ground floor shopfront: a lit window full of shelves, posters and people
        const shop = cachedTex('norshop' + i, 128, 64, (x, w, h, r) => {
          const bgc = ['#fff4e0', '#e8f4ff', '#ffe0f0', '#fff0d0', '#e0fff0', '#f0e8ff'][i % 6];
          x.fillStyle = bgc; x.fillRect(0, 0, w, h);
          for (let sy = 14; sy < h - 6; sy += 13) { x.fillStyle = shade(bgc, -0.45); x.fillRect(0, sy, w, 2); for (let k = 0; k < 22; k++) { x.fillStyle = r.pick(['#e0303a', '#2a8ad8', '#ffd23a', '#3aa04a', '#ff6ab0', '#f2efe6']); x.fillRect(r() * w, sy - 6 - r() * 4, 3 + r() * 4, 6 + r() * 3); } }
          for (let k = 0; k < 3; k++) { const px = 10 + r() * (w - 20); x.fillStyle = 'rgba(30,20,40,0.75)'; x.beginPath(); x.ellipse(px, h - 30, 5, 6, 0, 0, TAU); x.fill(); x.fillRect(px - 7, h - 24, 14, 24); }
          for (let k = 0; k < 2; k++) { x.fillStyle = r.pick(['#ff3aa8', '#00b0e0', '#ffb000']); x.fillRect(4 + r() * (w - 30), 2, 22, 10); }
          x.fillStyle = 'rgba(255,255,255,0.25)'; x.beginPath(); x.moveTo(10, 0); x.lineTo(30, 0); x.lineTo(10, h); x.lineTo(-10, h); x.fill();
        }, { repeat: false });
        S.box(bw - 0.6, 2.4, 0.1, shop, bx, 1.2, -9.95, { unlit: true });
        for (let k = -2; k <= 2; k++) S.box(0.08, 2.4, 0.14, null, bx + k * (bw - 0.6) / 4.4, 1.2, -9.9, { tint: '#141018' });
        S.box(bw, 0.5, 0.4, null, bx, 2.65, -9.8, { tint: shade(bc, -0.3) });
      });
      const words = [['NORAE', '#ff3aa8', '#1a0614'], ['PC24H', '#00e0ff', '#06141a'], ['HOF', '#ffe04a', '#1a1406'], ['BBQ', '#ff6a2a', '#1a0a06'], ['CAFE', '#9a5aff', '#100620'], ['SING', '#3aff9a', '#061a10'], ['DANCE', '#ff3a5a', '#1a0608'], ['COIN', '#00e0ff', '#06141a']];
      bld.forEach(([bx, bw, bh], i) => {
        for (let j = 0; j < 2; j++) {
          const wd = words[(i * 2 + j) % words.length], sx = bx + (j ? 1 : -1) * (bw / 2 - 0.9), sh = 2.4 + (i + j) % 3 * 0.5, sy = 3.0 + sh / 2 + (j ? 0.3 : 0);
          const p = S.plane(0.8, sh, vsign(i * 2 + j, wd[0], wd[1], wd[2]), sx, sy, -9.6, { unlit: true });
          const g = S.glowSprite(wd[1], sx, sy, -9.3, 2.6, { opacity: 0.3 });
          signs.push([p, g, i * 2 + j]);
        }
      });
      // one sign on the fritz
      S.updaters.push(t => { for (const [p, g, k] of signs) { const on = k !== 5 || (Math.sin(t * 17) > -0.3 && Math.random() > 0.1); p.visible = on; g.material.opacity = on ? 0.3 + Math.sin(t * 3 + k) * 0.05 : 0.02; } });
      // big horizontal sign across the karaoke house
      S.plane(4.0, 0.9, hsign('norae', 'NORAEBANG 24H', '#ff3aa8', 16), -2.6, 3.4, -9.6, { unlit: true });
      S.glowSprite('#ff3aa8', -2.6, 3.4, -9.3, 5, { opacity: 0.3, flicker: true });
      S.plane(3.6, 0.8, hsign('star', 'STAR COIN', '#00e0ff', 18), 11.8, 3.35, -9.6, { unlit: true });
      S.glowSprite('#00e0ff', 11.8, 3.35, -9.3, 4, { opacity: 0.25 });
      S.plane(3.6, 0.8, hsign('bbq', 'BBQ & SOJU', '#ffb000', 16), -9.6, 3.35, -9.6, { unlit: true });
      S.plane(3.6, 0.8, hsign('pcb', 'PC BANG', '#3aff9a', 18), 4.6, 3.35, -9.6, { unlit: true });
      // power lines sagging overhead
      for (const [y, z] of [[5.6, -7], [5.3, -6.4], [5.0, -8.2]]) for (let i = -4; i < 4; i++) { const seg = S.cyl(0.015, 0.015, 6.2, null, i * 6 + 3, y - 0.25, z, { tint: '#0a0a10', segs: 3 }); seg.rotation.z = Math.PI / 2; }
      for (const px of [-15, -3, 9, 21]) { S.cyl(0.12, 0.14, 6, null, px, 3.0, -7.2, { tint: '#5a5660', segs: 6 }); S.box(1.6, 0.12, 0.12, null, px, 5.6, -7.2, { tint: '#3a3640' }); S.cyl(0.18, 0.18, 0.5, null, px + 0.5, 5.2, -7.2, { tint: '#4a4a52', segs: 6 }); }
      // a pojangmacha food tent glowing orange, plastic tables and stools out front
      const tent = cachedTex('pojang', 64, 64, (x, w, h, r) => { x.fillStyle = '#d84a1a'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 16) { x.fillStyle = 'rgba(255,180,90,0.35)'; x.fillRect(i, 0, 6, h); } grit(x, 0, 0, w, h, r, 0.1); });
      S.box(4.4, 2.4, 2.6, tent, -12.4, 1.2, -6.6, { tint: '#ffb070' });
      S.box(4.6, 0.12, 2.8, null, -12.4, 2.45, -6.6, { tint: '#a83a14' });
      S.box(3.6, 1.6, 0.05, null, -12.4, 1.2, -5.28, { tint: '#ffb060', unlit: true, transparent: true, opacity: 0.55 });
      S.glowSprite('#ffa040', -12.4, 1.4, -4.9, 5, { opacity: 0.4, flicker: true });
      for (const [tx, tz] of [[-9.2, -5.2], [9.8, -5.4], [13.2, -6.2]]) {
        S.cyl(0.42, 0.42, 0.05, null, tx, 0.72, tz, { tint: '#2aa04a', segs: 10 }); S.cyl(0.05, 0.08, 0.72, null, tx, 0.36, tz, { tint: '#2aa04a', segs: 5 });
        for (const a of [0.4, 2.4, 4.2]) S.cyl(0.18, 0.15, 0.42, null, tx + Math.cos(a) * 0.75, 0.21, tz + Math.sin(a) * 0.45, { tint: '#e0302a', segs: 6 });
        S.box(0.1, 0.24, 0.1, null, tx + 0.1, 0.86, tz, { tint: '#2a8a3a' });
      }
      // vending machines
      for (const [vx, vc] of [[6.6, '#e0302a'], [7.7, '#2a6ad8']]) { S.box(1.0, 1.9, 0.8, null, vx, 0.95, -8.8, { tint: vc }); S.box(0.8, 1.1, 0.05, null, vx, 1.2, -8.38, { tint: '#f0f8ff', unlit: true }); S.glowSprite('#e8f4ff', vx, 1.2, -8.2, 1.8, { opacity: 0.3 }); }
      S.lamp(-6, -7.4, 4.6, '#ffd8f0'); S.lamp(16, -7.4, 4.6, '#d8f0ff');
      S.crowd(8, -16, -2, -4.6, -5.6, ['#14141c', '#ff3aa8', '#f2efe6', '#2a8ad8', '#ffe04a'], { tint: 0xc8b8d8 });
      S.crowd(8, 2, 16, -4.6, -5.6, ['#14141c', '#00e0ff', '#f2efe6', '#9a5aff', '#e0303a'], { tint: 0xc8b8d8 });
    }
  },
  tracks: {
    id: 'tracks', name: 'UNDER THE TRACKS', sub: 'Sumida, Tokyo • After the Last Train', music: 'dozer',
    light: { dir: [0.3, 0.9, 0.4], col: '#ffcf98', amb: '#2c2024', rim: '#ff4a2a', fog: '#120c0e', near: 10, far: 38 },
    build(S) {
      S.sky({ sky: ['#06060e', '#10101e', '#1e1a2a', '#3a2a30'], bld: '#08080c', stars: true, win: '#ffc070' });
      // packed dirt, swept smooth for the ring
      const dirt = cachedTex('dohyodirt', 128, 128, (x, w, h, r) => {
        x.fillStyle = '#7a5a3a'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 260; i++) { x.fillStyle = rgba(r() < 0.5 ? '#3a2614' : '#b08a5a', 0.12 + r() * 0.2); x.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
        for (let i = 0; i < 6; i++) { x.strokeStyle = 'rgba(60,40,20,0.25)'; x.beginPath(); x.arc(r() * w, r() * h, 10 + r() * 30, 0, 2); x.stroke(); }
        grit(x, 0, 0, w, h, r, 0.15);
      });
      S.floor(cachedTex('trackground', 128, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#3e3a3a' }); for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(122,90,58,0.4)'; x.beginPath(); x.ellipse(r() * w, r() * h, 10 + r() * 20, 6 + r() * 10, 0, 0, TAU); x.fill(); } }), [8, 3]);
      // the dohyo: a low clay mound, the straw-bale ring set into it, white lines where they crouch
      const ring = S.cyl(7.2, 7.6, 0.03, dirt, 0, 0.012, -0.6, { segs: 24, rep: [4, 4] }); ring.scale.z = 0.5;
      const bale = cachedTex('tawara', 32, 16, (x, w, h, r) => { x.fillStyle = '#c8a860'; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.fillStyle = rgba(r() < 0.5 ? '#8a6a30' : '#f0d890', 0.6); x.fillRect(r() * w, r() * h, 4 + r() * 8, 1); } x.fillStyle = '#5a4a2a'; for (const u of [6, 16, 26]) x.fillRect(u, 0, 2, h); });
      for (let i = 0; i < 40; i++) {
        const a = i / 40 * TAU, bx = Math.cos(a) * 6.3, bz = -0.6 + Math.sin(a) * 3.15;
        if (Math.abs(Math.sin(a)) > 0.88 && i % 2) continue;   // gaps at front and back, like the real ring's openings
        const b = S.box(1.0, 0.13, 0.22, bale, bx, 0.07, bz); b.rotation.y = -Math.atan2(Math.cos(a) * 3.15, -Math.sin(a) * 6.3);
      }
      for (const sx of [-0.9, 0.9]) S.box(0.08, 0.012, 0.6, null, sx, 0.03, -0.6, { tint: '#f0f0e8', unlit: true });
      // the viaduct: steel girders across the top, brick arches below
      const brick = cachedTex('arches', 128, 128, (x, w, h, r) => Paint.brick(x, w, h, r, { base: '#6a3424', mortar: '#2a1c18' }));
      const steel = cachedTex('girder', 64, 32, (x, w, h, r) => { x.fillStyle = '#3a3e44'; x.fillRect(0, 0, w, h); for (let i = 4; i < w; i += 10) { x.fillStyle = '#22262a'; x.beginPath(); x.arc(i, 5, 1.5, 0, TAU); x.fill(); x.beginPath(); x.arc(i, h - 5, 1.5, 0, TAU); x.fill(); } x.fillStyle = 'rgba(120,60,30,0.35)'; for (let i = 0; i < 8; i++) x.fillRect(r() * w, r() * h, 6, 2 + r() * 8); });
      S.box(52, 1.1, 4, steel, 0, 5.75, -8.6, { uvScale: [10, 1] });
      S.box(52, 0.3, 4.4, null, 0, 6.4, -8.6, { tint: '#2a2c30' });
      for (let i = -6; i <= 6; i++) {
        const ax = i * 4.4;
        S.box(1.1, 5.2, 3, brick, ax, 2.6, -9.4, { uvScale: [1, 2] });
        // the shop inside each arch: an izakaya with a noren curtain, or a shuttered garage
        if (i % 3 === 0) { const sh = cachedTex('shutter', 32, 64, (x, w, h, r) => { Paint.corrugated(x, w, h, r, { base: '#5a5c60' }); paintGraffiti(x, 0, 20, w, 30, r, ['#ffb21a', '#f2efe6', '#c8281a']); }, { repeat: false }); S.box(3.3, 3.6, 0.2, sh, ax + 2.2, 1.8, -10.6); S.box(3.3, 1.0, 0.2, brick, ax + 2.2, 4.1, -10.6); }
        else {
          const glow = i % 2 ? '#ffb060' : '#ffd890';
          S.box(3.3, 2.4, 0.1, null, ax + 2.2, 1.2, -10.6, { tint: glow, unlit: true });
          for (let k = 0; k < 4; k++) S.box(0.74, 0.8, 0.04, null, ax + 1.08 + k * 0.76, 2.0, -10.45, { tint: k % 2 ? '#1e2a5a' : '#24306a' });
          S.box(3.3, 2.2, 0.2, brick, ax + 2.2, 3.5, -10.6, { uvScale: [1, 1] });
          S.glowSprite(glow, ax + 2.2, 1.2, -10.2, 3.2, { opacity: 0.3 });
        }
        S.box(3.3, 0.6, 3.4, brick, ax + 2.2, 4.9, -9.4, { uvScale: [2, 1] });
      }
      // red paper lanterns strung along the arches
      const lan = cachedTex('chochin', 32, 32, (x, w, h) => { x.fillStyle = '#d0281a'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,200,120,0.5)'; x.fillRect(10, 0, 12, h); x.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 3; i < h; i += 5) x.fillRect(0, i, w, 1); x.fillStyle = '#1a1010'; x.fillRect(0, 0, w, 3); x.fillRect(0, h - 3, w, 3); }, { repeat: false });
      const lanterns = [];
      for (let i = -11; i <= 11; i++) {
        const lx = i * 2.2 + 1.1, ly = 3.55 - Math.cos(i * 1.43) * 0.1;
        const c = S.cyl(0.22, 0.22, 0.5, lan, lx, ly, -7.6, { segs: 8, unlit: true });
        const g = S.glowSprite('#ff6a3a', lx, ly, -7.4, 1.4, { opacity: 0.4 });
        lanterns.push([c, g, i]);
      }
      { const w = S.cyl(0.01, 0.01, 50, null, 0, 3.82, -7.6, { tint: '#0a0a0a', segs: 3 }); w.rotation.z = Math.PI / 2; }
      // the train: every so often the last freight rolls over and everything shakes
      const train = new THREE.Group(); S.group.add(train);
      const car = cachedTex('freight', 64, 32, (x, w, h, r) => { x.fillStyle = '#4a5a4a'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a3a2a'; for (let i = 0; i < w; i += 8) x.fillRect(i, 0, 1, h); x.fillStyle = '#ffd890'; for (let i = 6; i < w; i += 14) x.fillRect(i, 8, 6, 5); grit(x, 0, 0, w, h, r, 0.2); });
      for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 2.6), S.mat(car, {})); m.position.set(k * 5.9, 7.25, -8.6); train.add(m); }
      train.position.x = -80;
      S.updaters.push(t => {
        const cyc = (t % 26) / 26;
        train.position.x = cyc < 0.5 ? lerp(-70, 50, cyc * 2) : -80;
        for (const [c, g, i] of lanterns) { const sw = Math.sin(t * 2 + i) * 0.06 + (cyc < 0.5 ? Math.sin(t * 15 + i) * 0.05 : 0); c.rotation.z = sw; g.material.opacity = 0.36 + Math.sin(t * 6 + i * 2) * 0.05; }
      });
      // nobori banners and a demolition excavator parked at the side
      for (const [bx, bc] of [[-10.4, '#e8e0c8'], [-9.2, '#c8281a'], [9.4, '#1e2a5a'], [10.6, '#e8e0c8']]) {
        S.cyl(0.04, 0.04, 4.6, null, bx, 2.3, -5.6, { tint: '#2a2a2a', segs: 4 });
        S.plane(0.7, 3.2, cachedTex('nobori' + bc, 16, 64, (x, w, h, r) => { x.fillStyle = bc; x.fillRect(0, 0, w, h); x.fillStyle = bc === '#e8e0c8' ? '#1a1418' : '#f2efe6'; for (let i = 0; i < 4; i++) x.fillRect(4, 8 + i * 13, 8, 8); x.fillStyle = shade(bc, -0.3); x.fillRect(0, 0, 2, h); }, { repeat: false }), bx + 0.38, 2.9, -5.6, { double: true });
      }
      const yel = '#e8a818';
      S.box(3.2, 1.2, 2.2, null, 15.6, 1.1, -6.4, { tint: yel }); S.box(1.6, 1.4, 1.8, null, 15.0, 2.4, -6.4, { tint: yel }); S.box(1.4, 1.0, 0.05, null, 15.0, 2.5, -5.48, { tint: '#203040' });
      S.box(3.6, 0.6, 2.6, null, 15.6, 0.3, -6.4, { tint: '#1a1a1a' });
      { const arm = S.box(0.4, 3.6, 0.4, null, 13.4, 3.4, -6.4, { tint: yel }); arm.rotation.z = 0.5; const arm2 = S.box(0.34, 2.4, 0.34, null, 11.9, 3.6, -6.4, { tint: yel }); arm2.rotation.z = -0.4; S.box(1.0, 0.8, 0.9, null, 11.5, 2.4, -6.4, { tint: '#3a3a3a' }); }
      S.lamp(-15, -6, 4.2, '#ffcf98');
      S.crowd(8, -16, -3, -4.8, -5.8, ['#2a2a34', '#e8e0c8', '#1e2a5a', '#5a4a3a', '#ff6a00'], { tint: 0xc8b8a8 });
      S.crowd(8, 3, 16, -4.8, -5.8, ['#2a2a34', '#c8281a', '#e8e0c8', '#4a5a4a', '#e8a818'], { tint: 0xc8b8a8 });
    }
  },
  soundclash: {
    id: 'soundclash', name: 'SOUNDCLASH LOT', sub: 'Jamestown, Accra • Block Party', music: 'echo',
    light: { dir: [-0.3, 0.8, 0.5], col: '#ffd8a8', amb: '#2e1e2e', rim: '#c04dff', fog: '#1a1022', near: 12, far: 44 },
    build(S) {
      S.sky({ sky: ['#0a0a2a', '#2a1a4a', '#7a2a4a', '#e0683a'], bld: '#0c0812', stars: true, win: '#ffc060' });
      // red laterite dirt with patches of broken concrete
      S.floor(cachedTex('lateritefl', 128, 128, (x, w, h, r) => {
        x.fillStyle = '#8a3e22'; x.fillRect(0, 0, w, h);
        for (let i = 0; i < 300; i++) { x.fillStyle = rgba(r() < 0.5 ? '#4a1a0a' : '#c8683a', 0.1 + r() * 0.2); x.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
        for (let i = 0; i < 3; i++) { x.fillStyle = 'rgba(110,104,100,0.6)'; const px = r() * w, py = r() * h; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) x.lineTo(px + r.range(-24, 24), py + r.range(-14, 14)); x.fill(); }
        grit(x, 0, 0, w, h, r, 0.18);
      }), [8, 3]);
      // back wall: kente stripes and a hand-painted soundclash sign
      const kente = cachedTex('kentewall', 256, 128, (x, w, h, r) => {
        Paint.concrete(x, w, h, r, { base: '#c8b8a0' });
        const cols = ['#e0a01a', '#16803a', '#c8281a', '#14141c', '#e0a01a', '#1a3a8a'];
        for (let i = 0; i < w; i += 32) { const c = cols[(i / 32) % cols.length]; x.fillStyle = c; x.fillRect(i, 70, 32, 40); for (let k = 0; k < 4; k++) { x.fillStyle = cols[(i / 32 + k + 2) % cols.length]; x.fillRect(i + 4 + k * 7, 76 + (k % 2) * 10, 5, 18); } }
        x.fillStyle = '#14141c'; x.fillRect(0, 66, w, 4); x.fillRect(0, 110, w, 4);
        paintGraffiti(x, 10, 8, w - 20, 54, r, ['#c04dff', '#ffd23a', '#16a030', '#ffffff']);
        grit(x, 0, 0, w, h, r, 0.2);
      }, { repeat: true });
      S.box(48, 4.4, 0.6, kente, 0, 2.2, -11, { uvScale: [4, 1] });
      // low houses and a water tank behind the wall
      for (const [hx, hw, hh, hc] of [[-16, 6, 6.4, '#6a5a8a'], [-9, 5, 5.6, '#2a8a8a'], [9, 5.5, 6.0, '#c87a3a'], [16, 6, 6.8, '#4a6a3a']]) {
        S.box(hw, hh, 3, cachedTex('accrah' + hx, 64, 64, (x, w, h, r) => Paint.windows(x, w, h, r, { base: hc, cols: 3, rows: 3, lit: 0.5, litCol: '#ffd890' })), hx, hh / 2, -13.5);
        S.box(hw + 0.4, 0.2, 3.4, null, hx, hh + 0.1, -13.5, { tint: '#5a5a5a' });
      }
      S.cyl(0.9, 0.9, 1.6, null, 10.4, 6.9, -13.5, { tint: '#2a3a8a', segs: 10 });
      // palm silhouettes
      const palm = (px, pz, h, lean) => {
        for (let k = 0; k < 6; k++) { const seg = S.cyl(0.13 - k * 0.01, 0.15 - k * 0.01, h / 6, null, px + lean * k * h / 6, (k + 0.5) * h / 6, pz, { tint: '#3a2a1e', segs: 5 }); seg.rotation.z = -lean; }
        const tx = px + lean * h, ty = h;
        for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; const f = S.box(2.6, 0.06, 0.5, null, tx + Math.cos(a) * 1.1, ty - 0.35, pz + Math.sin(a) * 1.1, { tint: '#1e3a1e' }); f.rotation.y = -a; f.rotation.z = -0.4 * (Math.cos(a) > 0 ? 1 : -1); }
      };
      palm(-19, -9, 8, 0.06); palm(-13.4, -12, 9, -0.04); palm(13.6, -12, 8.6, 0.05); palm(19.4, -8.6, 7.6, -0.07);
      // the DJ booth on a flatbed truck, flanked by towering speaker stacks
      const spk = cachedTex('spk2', 32, 32, (x, w, h) => { x.fillStyle = '#141418'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a2a30'; x.beginPath(); x.arc(16, 16, 13, 0, TAU); x.fill(); x.fillStyle = '#0a0a0c'; x.beginPath(); x.arc(16, 16, 6, 0, TAU); x.fill(); x.strokeStyle = '#3a3a44'; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, h - 2); }, { repeat: false });
      const cones = [];
      for (const side of [-1, 1]) for (let col = 0; col < 2; col++) for (let row = 0; row < 4; row++) {
        const sx = side * (4.4 + col * 1.25), sy = 0.62 + row * 1.22;
        S.box(1.2, 1.2, 1.0, null, sx, sy, -8.6, { tint: '#141418' });
        const c = S.plane(1.1, 1.1, spk, sx, sy, -8.08, {});
        cones.push([c, row + col]);
      }
      S.box(6.2, 0.8, 2.6, null, 0, 0.8, -8.8, { tint: '#3a3a44' });              // flatbed
      for (const wx of [-2.2, 2.2]) { const wh = S.cyl(0.45, 0.45, 0.3, null, wx, 0.45, -7.5, { tint: '#141416', segs: 8 }); wh.rotation.x = Math.PI / 2; }
      S.box(3.4, 1.0, 1.0, null, 0, 1.7, -8.4, { tint: '#1a1a22' });              // booth
      for (const dx of [-0.9, 0.9]) { S.cyl(0.36, 0.36, 0.04, null, dx, 2.24, -8.3, { tint: '#0a0a0c', segs: 12 }); }
      S.box(0.6, 0.06, 0.5, null, 0, 2.24, -8.3, { tint: '#2a2a34' });
      const hdr = cachedTex('clashsign', 256, 64, (x, w, h, r) => Paint.billboard(x, w, h, r, { bg: '#1a0a2a', text: 'SOUNDCLASH', sub: 'JAMESTOWN BLOCK PARTY • ALL NIGHT', fill: ['#ffd23a', '#c04dff'], size: 30 }), { repeat: false });
      S.box(6.0, 1.5, 0.2, hdr, 0, 3.9, -8.9);
      for (const sx of [-2.9, 2.9]) S.cyl(0.06, 0.06, 3.8, null, sx, 2.2, -8.9, { tint: '#3a3a44', segs: 4 });
      const booth = S.glowSprite('#c04dff', 0, 2.4, -8.0, 4.4, { opacity: 0.35 });
      // string lights zig-zagging over the lot
      const bulbs = [];
      const pal = ['#ffd23a', '#ff3a5a', '#3aff9a', '#3ab0ff', '#c04dff'];
      for (let i = 0; i < 44; i++) {
        const u = i / 43, bx = lerp(-18, 18, u), sag = Math.sin(u * Math.PI * 6) ** 2;
        const by = 4.75 - sag * 0.7, bz = -6.6 - (i % 2) * 0.3;
        const b = S.glowSprite(pal[i % pal.length], bx, by, bz, 0.7, { opacity: 0.8 });
        bulbs.push([b, i]);
      }
      // speaker cones pump, bulbs chase, the booth glows on the beat (about 104 bpm)
      S.updaters.push(t => {
        const beat = (t * 104 / 60) % 1, kick = Math.max(0, 1 - beat * 4);
        for (const [c, k] of cones) { const s = 1 + kick * 0.06 * (k % 2 ? 1 : 0.7); c.scale.set(s, s, 1); }
        for (const [b, i] of bulbs) b.material.opacity = 0.45 + 0.4 * ((Math.floor(t * 4) + i) % 5 === 0 ? 1 : 0.4);
        booth.material.opacity = 0.25 + kick * 0.3;
      });
      S.lamp(-12.4, -7.6, 4.4, '#ffd8a8');
      S.crowd(10, -17, -3, -4.8, -6.0, ['#e0a01a', '#16803a', '#c8281a', '#14141c', '#f2efe6', '#c04dff'], { tint: 0xd0b8b8 });
      S.crowd(10, 3, 17, -4.8, -6.0, ['#ffd23a', '#1a3a8a', '#e0303a', '#14141c', '#f2efe6', '#16a030'], { tint: 0xd0b8b8 });
    }
  },
  pit: {
    id: 'pit', name: 'THE IRON PIT', sub: 'Detroit • Warehouse Fight Night', music: 'braxton',
    light: { dir: [0.1, 1.0, 0.35], col: '#f2fff0', amb: '#1c2420', rim: '#3cff5a', fog: '#060808', near: 11, far: 34 },
    build(S) {
      const JADE = '#3cff5a';
      // canvas mat: a padded octagon line, a jade ring logo in the middle, scuffs and old blood
      S.floor(cachedTex('pitmat', 256, 128, (x, w, h, r) => {
        x.fillStyle = '#1c1e22'; x.fillRect(0, 0, w, h);
        const oct = []; for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; oct.push([w / 2 + Math.cos(a) * w * 0.47, h / 2 + Math.sin(a) * h * 0.47]); }
        x.fillStyle = '#4a4c52'; x.beginPath(); oct.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.closePath(); x.fill();
        for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)'; x.fillRect(r() * w, r() * h, 2, 1); }   // canvas weave
        x.strokeStyle = '#0c0c10'; x.lineWidth = 5; x.stroke(); x.strokeStyle = JADE; x.lineWidth = 1.5; x.stroke();
        x.strokeStyle = JADE; x.lineWidth = 4; x.beginPath(); x.arc(w / 2, h / 2, 24, 0, TAU); x.stroke();
        x.fillStyle = 'rgba(60,255,90,0.25)'; x.beginPath(); x.arc(w / 2, h / 2, 21, 0, TAU); x.fill();
        x.font = 'bold 11px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e8ffe8'; x.fillText('IRON PIT', w / 2, h / 2 + 1);
        for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(110,10,16,0.35)'; x.beginPath(); x.ellipse(w * 0.3 + r() * w * 0.4, h * 0.25 + r() * h * 0.5, 2 + r() * 4, 1 + r() * 2, r() * 3, 0, TAU); x.fill(); }
        grit(x, 0, 0, w, h, r, 0.12);
      }, { repeat: true }), [3, 1]);
      // warehouse shell: corrugated walls, roof beams, a jumbotron-style banner
      const corr = cachedTex('pitwall', 128, 128, (x, w, h, r) => Paint.corrugated(x, w, h, r, { base: '#3a4046' }), { repeat: true });
      S.box(48, 9, 0.6, corr, 0, 4.5, -13, { uvScale: [8, 2] });
      S.box(48, 0.4, 16, null, 0, 8.4, -5, { tint: '#121416' });
      const steel = '#2a2e32';
      for (let bx = -18; bx <= 18; bx += 6) S.box(0.3, 0.4, 16, null, bx, 8.0, -5, { tint: steel });
      S.plane(6.4, 1.3, cachedTex('pitsign', 128, 26, (x, w, h, r) => Paint.neon(x, w, h, r, { text: 'FIGHT NIGHT', col: JADE, size: 17 }), { repeat: false }), 0, 6.6, -12.6, { unlit: true });
      S.glowSprite(JADE, 0, 6.6, -12.3, 6, { opacity: 0.3, flicker: true });
      S.plane(10, 3.4, graffitiWallTex('pit1', 'brick', { base: '#3a3434' }, [JADE, '#ffffff', '#ff3a3a', '#ffd23a']), -13, 1.7, -12.6, { segs: 6 });
      S.plane(10, 3.4, graffitiWallTex('pit2', 'brick', { base: '#343a36' }, [JADE, '#5affff', '#ffffff', '#ff8a2a']), 13, 1.7, -12.6, { segs: 6 });
      // the cage: chain link with black padded posts and a padded top rail
      S.fence(-12, 12, -5.2, 3.2);
      S.box(24.4, 0.22, 0.28, null, 0, 3.22, -5.2, { tint: '#141416' });
      for (let px = -12; px <= 12; px += 4) { S.cyl(0.16, 0.16, 3.3, null, px, 1.65, -5.15, { tint: '#141416', segs: 8 }); S.box(0.34, 0.5, 0.34, null, px, 1.4, -5.0, { tint: JADE, unlit: true }); }
      // light rig over the cage: a truss with hard white cans pointing down
      S.box(20, 0.25, 0.25, null, 0, 6.2, -2.2, { tint: steel }); S.box(20, 0.25, 0.25, null, 0, 6.2, -3.4, { tint: steel });
      for (const cx of [-12, 12]) S.box(0.08, 2.2, 0.08, null, cx * 0.8, 7.2, -2.8, { tint: steel });
      const cans = [];
      for (let i = 0; i < 7; i++) {
        const cx = -9 + i * 3, cz = i % 2 ? -2.2 : -3.4;
        S.box(0.4, 0.45, 0.4, null, cx, 5.9, cz, { tint: '#1a1a1c' }); S.box(0.34, 0.06, 0.34, null, cx, 5.66, cz, { tint: '#f4fff4', unlit: true });
        cans.push(S.glowSprite('#f0fff0', cx, 5.5, cz + 0.2, 2.6, { opacity: 0.4 }));
      }
      S.updaters.push(t => { cans.forEach((g, i) => { g.material.opacity = 0.34 + Math.sin(t * 1.3 + i * 1.7) * 0.06; }); });
      // ringside: judges' table, a corner stool and a bucket, a stack of speakers
      S.box(3.2, 0.8, 0.8, null, -6.5, 0.4, -6.4, { tint: '#1a1c1e' }); S.box(3.2, 0.06, 0.9, null, -6.5, 0.82, -6.4, { tint: '#2a2e32' });
      S.cyl(0.24, 0.2, 0.6, null, 9.6, 0.3, -4.4, { tint: '#141416', segs: 8 }); S.cyl(0.18, 0.15, 0.3, null, 10.3, 0.15, -4.3, { tint: '#d02a2a', segs: 8 });
      const spk = cachedTex('pitspk', 32, 32, (x, w, h) => { x.fillStyle = '#141418'; x.fillRect(0, 0, w, h); x.fillStyle = '#2a2a30'; x.beginPath(); x.arc(16, 16, 12, 0, TAU); x.fill(); x.fillStyle = '#0a0a0c'; x.beginPath(); x.arc(16, 16, 5, 0, TAU); x.fill(); }, { repeat: false });
      for (const [sx, sy] of [[14.5, 0.5], [15.5, 0.5], [15, 1.5]]) S.box(0.95, 0.95, 0.7, spk, sx, sy, -7.4);
      // crowd packed against the cage, more up on the scaffold behind
      S.crowd(12, -11.5, 11.5, -5.8, -7.0, ['#141418', JADE, '#e0e4ea', '#2a2a3a', '#d02a2a', '#ffd23a'], { tint: 0xb8c4bc });
      S.box(24, 0.15, 1.6, null, 0, 1.6, -9.2, { tint: steel });
      S.crowd(10, -11, 11, -8.8, -9.4, ['#141418', JADE, '#2a2a3a', '#5a5a6a', '#ff8a2a'], { tint: 0x8a988e, y: 1.68 });
    }
  },
  chinatown: {
    id: 'chinatown', name: 'SPADINA NIGHT MARKET', sub: 'Toronto • Chinatown after close', music: 'lin',
    light: { dir: [0.25, 0.9, 0.45], col: '#ffd8c0', amb: '#3a2228', rim: '#ff3366', fog: '#140a10', near: 10, far: 40 },
    build(S) {
      const RED = '#ff3366', GOLD = '#ffcc33';
      S.sky({ sky: ['#06040a', '#1a0c18', '#3a1828'], bld: '#0e0a10', stars: false, win: '#ffb070' });
      // wet asphalt with streetcar rails and the glow of the shop signs pooled in the puddles
      S.floor(cachedTex('ctfloor', 128, 128, (x, w, h, r) => { Paint.asphalt(x, w, h, r, { base: '#2c2a2e' });
        x.fillStyle = '#7a7a84'; x.fillRect(0, h * 0.18, w, 2); x.fillRect(0, h * 0.3, w, 2);
        for (let i = 0; i < 7; i++) { x.fillStyle = rgba([RED, GOLD, '#5affff'][i % 3], 0.13); x.beginPath(); x.ellipse(r() * w, r() * h, 10 + r() * 20, 3 + r() * 5, 0, 0, TAU); x.fill(); } }), [10, 4]);
      // shopfronts: brick walls, lit upper windows, a kwoon door with its wooden dummy outside
      const brick = cachedTex('ctbrick', 128, 128, (x, w, h, r) => Paint.brick(x, w, h, r, { base: '#6a3a30' }));
      const win = cachedTex('ctwin', 128, 256, (x, w, h, r) => Paint.windows(x, w, h, r, { base: '#3a2a2a', lit: 0.45, litCol: '#ffd8a0', cols: 5, rows: 12 }));
      for (const [px, ww, hh] of [[-13, 7, 9], [-5.5, 7, 11], [2, 7, 8.5], [9.5, 7, 10.5]]) { S.facade(px, -10.5, ww, hh, win, { uvScale: [2, 4] }); S.box(ww, 3, 0.4, brick, px, 1.5, -9.9, { uvScale: [3, 1] }); }
      const signs = [['GOLDEN WOK', GOLD], ['HERBAL 24H', '#5aff9a'], ['DIM SUM', RED], ['KWOON', '#ff8a2a'], ['BUBBLE TEA', '#c8a0ff'], ['BBQ PORK', RED]];
      signs.forEach((sg, i) => { const t = cachedTex('ctneon' + i, 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: sg[0], col: sg[1], size: 15 }), { repeat: false });
        const px = -14 + i * 5.6, py = 3.6 + (i % 2) * 1.5;
        S.plane(3, 0.75, t, px, py, -9.6, { unlit: true, fog: 0.15 }); S.glowSprite(sg[1], px, py, -9.4, 3, { opacity: 0.3, flicker: i === 2 }); });
      S.plane(9, 3, graffitiWallTex('ct1', 'brick', { base: '#5a3430' }, [RED, GOLD, '#ffffff', '#5affff']), -8, 1.5, -9.6, { segs: 6 });
      // the wooden dummy: trunk, three arms and a leg, on a frame by the kwoon door
      const wood = cachedTex('ctwood', 64, 64, (x, w, h, r) => Paint.wood(x, w, h, r, { base: '#7a4a24' }));
      S.box(1.6, 0.12, 0.12, null, 6.5, 1.9, -8.2, { tint: '#3a2414' }); S.box(1.6, 0.12, 0.12, null, 6.5, 0.4, -8.2, { tint: '#3a2414' });
      S.cyl(0.2, 0.2, 1.9, wood, 6.5, 1.15, -8.2, { segs: 8 });
      for (const [ay, ax, rz] of [[1.55, -0.12, 0.5], [1.55, 0.12, -0.5], [1.25, 0, 0]]) { const a = S.cyl(0.035, 0.035, 0.5, wood, 6.5 + ax, ay, -7.95, { segs: 5 }); a.rotation.x = Math.PI / 2; a.rotation.z = rz; }
      const leg = S.cyl(0.04, 0.04, 0.6, wood, 6.5, 0.65, -7.95, { segs: 5 }); leg.rotation.x = 1.0;
      // red lanterns strung across the street, swaying
      for (const lz of [-7.2, -4.6]) {
        S.box(30, 0.02, 0.02, null, 0, 4.6, lz, { tint: '#1a1010' });
        for (let i = 0; i < 9; i++) { const lx = -13 + i * 3.25, c = S.cyl(0.26, 0.26, 0.42, null, lx, 4.25, lz, { tint: RED, unlit: true, segs: 8 });
          S.cyl(0.18, 0.18, 0.06, null, lx, 4.49, lz, { tint: GOLD, segs: 8 }); const gl = S.glowSprite('#ff5a4a', lx, 4.25, lz + 0.1, 1.3, { opacity: 0.35 });
          S.updaters.push(t => { const sw = Math.sin(t * 1.4 + i * 0.8 + lz) * 0.05; c.position.x = lx + sw; gl.position.x = lx + sw; }); }
      }
      // fruit stalls with awnings, crates, a closed newspaper box
      for (const [sx, col] of [[-11, RED], [11.5, '#2a8a4a']]) { S.box(2.6, 0.9, 1, wood, sx, 0.45, -7.2); S.plane(2.9, 0.8, null, sx, 1.75, -6.75, { tint: col, rotX: -0.6, double: true });
        for (let k = 0; k < 6; k++) S.box(0.3, 0.22, 0.3, null, sx - 1 + k * 0.4, 1.0, -7.1, { tint: ['#ff8a2a', '#ffd23a', '#d02a2a', '#7ad030'][k % 4] }); }
      S.box(0.6, 1.0, 0.5, null, -4, 0.5, -6.6, { tint: '#2a5aa0' });
      // first snow of the winter
      const snow = [];
      for (let i = 0; i < 40; i++) { const sp = makeStripSprite(FXTex.ball, 4, { color: '#ffffff', depthTest: true }); sp.scale.set(0.07, 0.07, 1); sp.position.set(-12 + Math.random() * 24, Math.random() * 7, -1 - Math.random() * 8); sp.material.opacity = 0.7; S.group.add(sp); snow.push(sp); }
      S.updaters.push(t => { snow.forEach((s, i) => { s.position.y -= 0.02; s.position.x += Math.sin(t + i) * 0.006; if (s.position.y < 0) s.position.y = 7; }); });
      S.lamp(-7.5, -5.6, 3.8, '#ffd8a0'); S.lamp(13, -5.6, 3.8, '#ffd8a0');
      S.crowd(10, -12, 12, -5.6, -6.6, ['#1a1a24', RED, '#f0f0f0', '#2a2a3a', GOLD, '#3a6a8a'], { tint: 0xc8b0b8 });
    }
  },
  toits: {
    id: 'toits', name: 'TOITS DE PARIS', sub: 'Paris • Zinc roofs, 2 a.m.', music: 'remy',
    light: { dir: [-0.4, 0.85, 0.4], col: '#c8d8ff', amb: '#2a2c44', rim: '#c8d2ff', fog: '#0c0e1c', near: 12, far: 50 },
    build(S) {
      const MOON = '#c8d2ff', WARM = '#ffd8a0';
      S.sky({ sky: ['#04050e', '#121630', '#2a2c50'], bld: '#0c0e1a', stars: true, moon: '#f0f0ff', win: WARM });
      // standing-seam zinc roof underfoot
      S.floor(cachedTex('zinc', 128, 128, (x, w, h, r) => { x.fillStyle = '#5a6270'; x.fillRect(0, 0, w, h);
        for (let xx = 0; xx < w; xx += 16) { x.fillStyle = '#8a94a4'; x.fillRect(xx, 0, 2, h); x.fillStyle = '#3a404c'; x.fillRect(xx + 2, 0, 1, h); }
        for (let i = 0; i < 400; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.1)' : 'rgba(200,210,255,0.06)'; x.fillRect(r() * w, r() * h, 3, 1); } grit(x, 0, 0, w, h, r, 0.1); }), [8, 3]);
      // a lattice iron tower far off, sparkling on the hour
      const tw = '#3a3a4e', TX = 9, TZ = -30;
      for (const s of [-1, 1]) { const l = S.box(0.25, 16, 0.25, null, TX + s * 1.6, 8, TZ, { tint: tw, fog: 0.4 }); l.rotation.z = s * 0.2; }
      S.box(1.5, 0.25, 0.25, null, TX, 6, TZ, { tint: tw }); S.box(0.9, 0.2, 0.2, null, TX, 11, TZ, { tint: tw }); S.box(0.1, 3, 0.1, null, TX, 17, TZ, { tint: tw });
      const spark = []; for (let i = 0; i < 18; i++) spark.push(S.glowSprite('#fff4d0', TX + (Math.random() - 0.5) * 3 * (1 - i / 18), 1 + i * 0.9, TZ + 0.3, 0.5, { opacity: 0 }));
      S.updaters.push(t => { const on = (t % 20) < 5; spark.forEach(s => { s.material.opacity = on && Math.random() < 0.5 ? 0.9 : 0; }); });
      S.glowSprite('#ffe8b0', TX, 17.6, TZ + 0.3, 1.2, { opacity: 0.6, flicker: true });
      // mansard roofs and chimney stacks with terracotta pots
      const slate = cachedTex('slate', 64, 64, (x, w, h, r) => { x.fillStyle = '#3a3e52'; x.fillRect(0, 0, w, h); for (let yy = 0; yy < h; yy += 8) for (let xx = (yy / 8 % 2) * 4; xx < w; xx += 8) { x.fillStyle = shade('#4a4e66', r.range(-0.15, 0.1)); x.fillRect(xx, yy, 7, 7); } });
      const cream = cachedTex('cream', 128, 128, (x, w, h, r) => Paint.windows(x, w, h, r, { base: '#b8ac94', lit: 0.4, litCol: WARM, cols: 6, rows: 8 }));
      for (const [px, pz, ww] of [[-12, -13, 8], [-3, -15, 7], [5, -12.5, 6], [13, -14, 8]]) { S.facade(px, pz, ww, 5, cream, { uvScale: [2, 1] }); const m = S.box(ww, 2.4, 1.4, slate, px, 6.1, pz, { uvScale: [3, 1] }); m.rotation.x = -0.25; }
      for (const [cx, cz, n] of [[-8, -8.5, 4], [-1, -9, 3], [7.5, -8.2, 5]]) {
        S.box(n * 0.5 + 0.3, 1.8, 0.7, cachedTex('chimB', 64, 64, (x, w, h, r) => Paint.brick(x, w, h, r, { base: '#8a5a46' })), cx, 0.9, cz);
        for (let k = 0; k < n; k++) S.cyl(0.13, 0.16, 0.5, null, cx - (n - 1) * 0.25 + k * 0.5, 2.05, cz, { tint: '#b85a32', segs: 6 });
      }
      // string lights and a cafe sign glowing up from the street below
      S.box(26, 0.02, 0.02, null, 0, 3.4, -6.2, { tint: '#1a1a1a' });
      for (let i = 0; i < 16; i++) S.glowSprite(WARM, -12.5 + i * 1.66, 3.3 - Math.sin(i / 15 * Math.PI) * 0.4, -6.1, 0.55, { opacity: 0.8, flicker: i % 5 === 0 });
      const cafe = cachedTex('cafeN', 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: 'CAFÉ LE CHAT', col: '#ff5a8a', size: 14 }), { repeat: false });
      S.plane(3.4, 0.85, cafe, -6, 1.1, -10.6, { unlit: true }); S.glowSprite('#ff5a8a', -6, 1.1, -10.4, 3.4, { opacity: 0.3, flicker: true });
      S.plane(8, 3, graffitiWallTex('toit1', 'concrete', { base: '#7a7464' }, [MOON, '#ff5a8a', '#ffffff', '#ffd23a']), 3, 1.5, -10.9, { segs: 6 });
      // an iron balcony rail along the gutter, pigeons that scatter now and then
      S.box(30, 0.05, 0.05, null, 0, 0.9, -5.3, { tint: '#16161c' });
      for (let px = -15; px <= 15; px += 0.5) S.box(0.03, 0.9, 0.03, null, px, 0.45, -5.3, { tint: '#16161c' });
      const birds = []; for (let i = 0; i < 6; i++) birds.push(S.box(0.18, 0.1, 0.1, null, -9 + i * 3.1, 0.98, -5.3, { tint: '#6a6a78' }));
      S.updaters.push(t => { const fly = (t % 14) > 11; birds.forEach((b, i) => { b.position.y = fly ? 0.98 + ((t % 14) - 11) * (1.4 + i * 0.2) : 0.98; b.position.x = -9 + i * 3.1 + (fly ? ((t % 14) - 11) * 1.5 : 0); }); });
      S.crowd(7, -12, 12, -9.6, -10.2, ['#16141a', '#ece6d6', '#3a2a24', '#1c2440', '#c8102e'], { tint: 0xa8b0d0, y: 0 });
    }
  },
  jeepney: {
    id: 'jeepney', name: 'TONDO TERMINAL', sub: 'Manila • Last trip to Divisoria', music: 'tala',
    light: { dir: [0.3, 0.9, 0.4], col: '#ffd8a0', amb: '#3a2a24', rim: '#40ffd0', fog: '#160e0a', near: 10, far: 40 },
    build(S) {
      const TEAL = '#40ffd0', SUN = '#ffd23a';
      S.sky({ sky: ['#08060c', '#1c1018', '#4a2420'], bld: '#100c0e', stars: false, win: '#ffc070' });
      // cracked concrete lot with painted court lines (the terminal doubles as a basketball court)
      S.floor(cachedTex('jpfloor', 256, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#5a524a' });
        x.strokeStyle = 'rgba(255,240,200,0.55)'; x.lineWidth = 2; x.strokeRect(w * 0.08, h * 0.12, w * 0.84, h * 0.76); x.beginPath(); x.moveTo(w / 2, h * 0.12); x.lineTo(w / 2, h * 0.88); x.stroke();
        x.beginPath(); x.arc(w / 2, h / 2, 16, 0, TAU); x.stroke();
        for (let i = 0; i < 10; i++) { x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 1; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (r() - 0.5) * 24; py += (r() - 0.5) * 12; x.lineTo(px, py); } x.stroke(); }
        grit(x, 0, 0, w, h, r, 0.14); }, { repeat: true }), [3, 1]);
      // shophouses: sari-sari store, karinderya, a pawnshop
      const conc = cachedTex('jpwall', 128, 128, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#8a7a64' }));
      const win = cachedTex('jpwin', 128, 256, (x, w, h, r) => Paint.windows(x, w, h, r, { base: '#4a3a30', lit: 0.5, litCol: '#ffd8a0', cols: 5, rows: 10 }));
      for (const [px, ww, hh] of [[-13, 7, 8], [-5.5, 8, 9.5], [3, 7, 7.5], [11, 8, 9]]) { S.facade(px, -11, ww, hh, win, { uvScale: [2, 3] }); S.box(ww, 2.8, 0.3, conc, px, 1.4, -10.5, { uvScale: [2, 1] }); }
      const signs = [['SARI-SARI', SUN], ['KARINDERYA', '#ff5a3a'], ['LECHON', '#ff8a2a'], ['PAWNSHOP', TEAL]];
      signs.forEach((sg, i) => { const t = cachedTex('jpsign' + i, 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: sg[0], col: sg[1], size: 14 }), { repeat: false });
        const px = -13 + i * 8; S.plane(3.2, 0.8, t, px, 3.2, -10.2, { unlit: true, fog: 0.15 }); S.glowSprite(sg[1], px, 3.2, -10.0, 3.2, { opacity: 0.28, flicker: i === 3 }); });
      S.plane(9, 2.8, graffitiWallTex('jp1', 'concrete', { base: '#7a6a5a' }, [TEAL, SUN, '#ff3a3a', '#ffffff']), 7, 1.4, -10.2, { segs: 6 });
      // two parked jeepneys: long chrome bodies, painted panels, a horse ornament on the hood
      const jeep = (jx, jz, col, route, flip) => {
        const panel = cachedTex('jpp' + route, 128, 32, (x, w, h, r) => { x.fillStyle = col; x.fillRect(0, 0, w, h); x.fillStyle = SUN; x.fillRect(0, 0, w, 4); x.fillStyle = '#c8102e'; x.fillRect(0, h - 5, w, 5);
          graffitiText(x, route, w / 2, h / 2, 14, { fill: ['#ffffff', SUN], drips: false, skew: -0.15 }); }, { repeat: false });
        const d = flip ? -1 : 1;
        S.box(4.4, 1.0, 1.8, null, jx, 1.0, jz, { tint: '#c8ccd4' });
        S.plane(4.4, 0.6, panel, jx, 1.15, jz + 0.91);
        S.box(4.2, 0.08, 1.9, null, jx, 2.1, jz, { tint: col }); for (let k = 0; k < 5; k++) S.box(0.06, 0.6, 0.06, null, jx - 1.8 + k * 0.9, 1.8, jz + 0.88, { tint: '#d8dce4' });
        S.box(1.3, 0.75, 1.5, null, jx + d * 2.75, 0.85, jz, { tint: '#d8dce4' }); S.box(0.1, 0.5, 1.2, null, jx + d * 3.42, 0.8, jz, { tint: '#3a3a40' });
        S.box(0.08, 0.3, 0.3, null, jx + d * 3.1, 1.38, jz, { tint: '#f0f0f8' }); S.glowSprite('#fff4c0', jx + d * 3.45, 0.9, jz + 0.6, 0.9, { opacity: 0.5 });
        for (const wx of [-1.4, 1.4, 2.7 * d]) { const w = S.cyl(0.34, 0.34, 0.25, null, jx + wx, 0.34, jz + 0.85, { tint: '#141416', segs: 10 }); w.rotation.x = Math.PI / 2; }
        S.box(0.5, 0.05, 0.05, null, jx + d * 2.2, 2.25, jz, { tint: '#ff3a3a', unlit: true }); S.box(0.5, 0.05, 0.05, null, jx + d * 2.2, 2.25, jz + 0.3, { tint: TEAL, unlit: true });
      };
      jeep(-8.5, -7.6, '#c8102e', 'DIVISORIA', false); jeep(8.5, -8.2, '#0038a8', 'BACLARAN', true);
      // street hoop on a pole, a waiting shed, tangled power lines
      S.cyl(0.08, 0.08, 3.5, null, 0.5, 1.75, -9.2, { tint: '#2a2a2e', segs: 6 }); S.box(1.2, 0.8, 0.06, null, 0.5, 3.3, -8.9, { tint: '#f0f0f0' });
      S.cyl(0.24, 0.24, 0.03, null, 0.5, 3.0, -8.6, { tint: '#ff5a1a', segs: 10, open: true });
      for (let i = 0; i < 5; i++) { const w = S.box(32, 0.02, 0.02, null, 0, 5.2 + i * 0.25, -9 + i * 0.4, { tint: '#141414' }); w.rotation.z = (i - 2) * 0.02; }
      // fiesta banderitas: rows of little triangle flags in every colour, fluttering
      const flagC = ['#c8102e', SUN, '#0038a8', '#f2efe6', TEAL, '#ff6ab0'];
      for (const [fy, fz] of [[4.4, -6.6], [4.0, -4.4]]) { S.box(30, 0.015, 0.015, null, 0, fy, fz, { tint: '#2a2a2a' });
        for (let i = 0; i < 30; i++) { const f = S.plane(0.38, 0.42, null, -14.5 + i, fy - 0.2, fz, { tint: flagC[i % 6], double: true, segs: 1 }); S.updaters.push(t => { f.rotation.x = Math.sin(t * 3 + i * 0.7 + fz) * 0.35; }); } }
      S.lamp(-3, -6.4, 3.8, '#ffb060'); S.lamp(14, -6.4, 3.8, '#ffb060');
      S.crowd(10, -12, 12, -5.8, -6.6, ['#1a1a24', '#c8102e', '#f2efe6', '#0038a8', SUN, TEAL], { tint: 0xd0b8a8 });
    }
  },
  eclipse: {
    id: 'eclipse', name: 'THE BLACK SUN', sub: 'Throne of the Underground', music: 'boss',
    light: { dir: [0.2, 0.7, 0.6], col: '#d07080', amb: '#2a0a1a', rim: '#ff2a4a', fog: '#1a040c', near: 9, far: 50 },
    build(S) {
      S.sky({ sky: ['#0a0004', '#3a0410', '#8a1420', '#ff5a2a'], bld: '#0a0206', win: '#ff3a2a' });
      // eclipse
      const ecl = cachedTex('eclipse', 128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, '#000'); g.addColorStop(0.42, '#000'); g.addColorStop(0.47, '#fff0d0'); g.addColorStop(0.55, 'rgba(255,90,40,0.8)'); g.addColorStop(1, 'rgba(255,40,40,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, { repeat: false });
      const e = S.plane(14, 14, ecl, 0, 11, -30, { unlit: true, fog: 0, transparent: true, alphaTest: 0.02 });
      S.updaters.push(t => { e.rotation.z = t * 0.05; e.scale.setScalar(1 + Math.sin(t * 1.5) * 0.02); });
      S.floor(cachedTex('obsid', 128, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#2a1a22' }); x.strokeStyle = '#ff3a2a'; x.lineWidth = 1; for (let i = 0; i < 6; i++) { x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += r.range(-12, 12); py += r.range(-12, 12); x.lineTo(px, py); } x.stroke(); } }), [10, 4]);
      // ruined pillars & floating rocks
      const stone = cachedTex('stone', 64, 64, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#3a2a30' }));
      for (const [px, ph] of [[-7, 5], [-4.5, 3], [5, 6], [7.5, 2.4]]) S.box(0.9, ph, 0.9, stone, px, ph / 2, -6, { uvScale: [1, 2] });
      const rocks = [];
      for (let i = 0; i < 9; i++) { const r = S.box(0.5 + Math.random(), 0.4 + Math.random() * 0.6, 0.6 + Math.random(), stone, -10 + i * 2.5, 4 + Math.random() * 4, -10 - Math.random() * 6); r.rotation.set(Math.random(), Math.random(), Math.random()); rocks.push([r, r.position.y, Math.random() * 6]); }
      S.updaters.push(t => { for (const [r, y, p] of rocks) { r.position.y = y + Math.sin(t + p) * 0.3; r.rotation.y += 0.004; } });
      // throne silhouette
      S.box(1.8, 2.2, 0.8, stone, 0, 1.5, -10, { tint: '#6a3040' }); S.box(3.6, 0.4, 2, stone, 0, 0.2, -10, { tint: '#6a3040' }); S.box(2.6, 0.4, 1.4, stone, 0, 0.6, -10, { tint: '#6a3040' });
      S.box(0.4, 3.0, 0.4, stone, -1.1, 1.9, -10, { tint: '#6a3040' }); S.box(0.4, 3.0, 0.4, stone, 1.1, 1.9, -10, { tint: '#6a3040' });
      S.glowSprite('#ff2a4a', 0, 2, -9.5, 4, { opacity: 0.35, flicker: true });
      for (let i = 0; i < 6; i++) S.fire(-8 + i * 3.2, 0, -5.5, 0.8, 0xff5030);
      // embers
      const emb = [];
      for (let i = 0; i < 30; i++) { const sp = makeStripSprite(FXTex.ball, 4, { color: '#ff6a2a', additive: true, depthTest: true }); sp.scale.set(0.08, 0.08, 1); sp.position.set(-9 + Math.random() * 18, Math.random() * 6, -2 - Math.random() * 6); S.group.add(sp); emb.push(sp); }
      S.updaters.push(t => { for (const s of emb) { s.position.y += 0.012; s.position.x += Math.sin(t * 2 + s.position.z) * 0.005; if (s.position.y > 7) s.position.y = 0; } });
      S.crowd(8, -7, 7, -4.2, -4.8, ['#2a0a1a', '#3a1a2a', '#1a0a10'], { tint: 0x804050 });
    }
  },
  abyss: {
    id: 'abyss', name: 'THE ABYSS', sub: 'Beneath Magna Tower • The Drowned Shrine', music: 'zoraku',
    light: { dir: [0.1, 0.9, 0.35], col: '#6a90ff', amb: '#080c20', rim: '#2a6aff', fog: '#02040c', near: 7, far: 34 },
    build(S) {
      const BLUE = '#2a6aff', ICE = '#8ad8ff';
      // the cavern wall: wet black rock split by veins of the same cold light he carries
      const rock = cachedTex('abyssRock', 256, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#0e1220' });
        for (let i = 0; i < 14; i++) { let px = r() * w, py = r() * h; x.strokeStyle = rgba(BLUE, 0.35 + r() * 0.4); x.lineWidth = 1 + (r() < 0.3 ? 1 : 0); x.beginPath(); x.moveTo(px, py);
          for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 22; py += r() * 14; x.lineTo(px, py); } x.stroke(); }
        const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.6, 'rgba(0,0,0,0.2)'); g.addColorStop(1, 'rgba(10,30,90,0.35)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, { repeat: false });
      S.plane(96, 40, rock, 0, 15, -36, { unlit: true, fog: 0.4, segs: 1 });
      for (const [px, pz, w, h] of [[-16, -16, 8, 18], [15, -15, 9, 16], [-7, -22, 10, 22], [7, -24, 12, 24]]) S.box(w, h, 3, rock, px, h / 2 - 2, pz, { tint: '#3a4460' });
      // shrine floor: old flagstones, cracked, slick with water
      S.floor(cachedTex('abyssFloor', 256, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#1c2030' });
        x.strokeStyle = 'rgba(0,0,0,0.55)'; x.lineWidth = 2; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, h); x.stroke(); } for (let j = 0; j <= 4; j++) { x.beginPath(); x.moveTo(0, j * 32); x.lineTo(w, j * 32); x.stroke(); }
        for (let i = 0; i < 9; i++) { x.fillStyle = rgba('#4a70c0', 0.18 + r() * 0.15); x.beginPath(); x.ellipse(r() * w, r() * h, 10 + r() * 22, 4 + r() * 8, 0, 0, TAU); x.fill(); }   // standing water
        for (let i = 0; i < 6; i++) { let px = r() * w, py = r() * h; x.strokeStyle = rgba(ICE, 0.5); x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 16; py += (r() - 0.5) * 16; x.lineTo(px, py); } x.stroke(); }
      }, { repeat: true }), [4, 1]);
      // black water behind the shrine floor, glinting where the blue light touches it
      const water = cachedTex('abyssWater', 64, 64, (x, w, h, r) => { x.fillStyle = '#04070f'; x.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { x.fillStyle = rgba(r() < 0.5 ? BLUE : ICE, 0.15 + r() * 0.3); x.fillRect(r() * w, r() * h, 3 + r() * 8, 1); } });
      S.plane(90, 30, water, 0, -0.25, -21, { rotX: -Math.PI / 2, scroll: [0.004, 0.012], segs: 8, rep: [24, 8] });
      S.box(40, 0.5, 0.6, null, 0, -0.05, -6.2, { tint: '#1a1e2a' });   // the shrine floor's broken lip
      // a torii gate half sunk in the black water, leaning, the vermilion long gone to the colour of dried blood
      const torii = new THREE.Group(), red = psxMat({ tint: '#4a1416', toon: 0.5 }), blk = psxMat({ tint: '#100c10', toon: 0.5 });
      for (const sx of [-1.6, 1.6]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 6, 8), red); post.position.set(sx, 2.2, 0); torii.add(post); }
      const kasagi = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.34, 0.4), blk); kasagi.position.y = 5.3; torii.add(kasagi);
      const nuki = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 0.26), red); nuki.position.y = 4.4; torii.add(nuki);
      for (const sx of [-2.6, 2.6]) { const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.4), blk); tip.position.set(sx, 5.42, 0); tip.rotation.z = sx < 0 ? -0.18 : 0.18; torii.add(tip); }
      torii.position.set(3.5, -1.4, -13); torii.rotation.set(0.05, -0.25, 0.12); S.group.add(torii);
      // Magna's foundation piles, driven straight down through the shrine roof into the water
      for (const [px, pz, w] of [[-9.5, -10, 1.3], [-2.5, -17, 1.6], [11, -12, 1.4]]) { const pl = concretePillar(w, 26); pl.position.set(px, -1.5, pz); S.group.add(pl); }
      // chains hanging out of the dark, some still swinging
      const iron = psxMat({ tint: '#3a3e4a', toon: 0.5 }), chains = [];
      for (const [cx, cz, n] of [[-6, -5.5, 14], [-3.2, -8, 18], [5.8, -6, 12], [8.4, -9, 20], [1.0, -11, 16]]) {
        const c = new THREE.Group(); c.position.set(cx, 8.6, cz); S.group.add(c);
        for (let i = 0; i < n; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 4, 8), iron); l.position.y = -i * 0.16; l.rotation.y = i % 2 ? Math.PI / 2 : 0; c.add(l); }
        chains.push(c);
      }
      S.updaters.push(t => chains.forEach((c, i) => { c.rotation.z = Math.sin(t * 0.7 + i * 1.3) * 0.05; c.rotation.x = Math.sin(t * 0.5 + i) * 0.03; }));
      // stone lanterns burning with cold blue fire at the edge of the floor
      const stone = cachedTex('abyssStone', 64, 64, (x, w, h, r) => Paint.concrete(x, w, h, r, { base: '#3a4050' }));
      for (const lx of [-7.5, 7.5]) {
        S.box(0.7, 0.25, 0.7, stone, lx, 0.12, -4.6); S.box(0.24, 1.1, 0.24, stone, lx, 0.8, -4.6); S.box(0.6, 0.5, 0.6, stone, lx, 1.55, -4.6);
        S.box(0.95, 0.16, 0.95, stone, lx, 1.88, -4.6); S.box(0.3, 0.22, 0.3, stone, lx, 2.06, -4.6);
        S.fire(lx, 1.42, -4.25, 0.42, 0x3a7aff); S.glowSprite(BLUE, lx, 1.55, -4.2, 2.2, { opacity: 0.4, flicker: true });
      }
      // the drowned stand in the water and watch
      S.crowd(9, -10, 10, -7.4, -8.6, ['#0a0c14', '#121624', '#0e1220'], { tint: 0x3a4a7a });
      // light falling from a crack far above, and cold sparks rising off the water
      S.glowSprite('#4a7aff', -1, 9, -14, 14, { opacity: 0.12 });
      S.glowSprite(ICE, 3.5, 3.4, -12.6, 3.2, { opacity: 0.3, flicker: true });
      const motes = [];
      for (let i = 0; i < 34; i++) { const sp = makeStripSprite(FXTex.ball, 4, { color: i % 3 ? BLUE : ICE, additive: true, depthTest: true }); sp.scale.set(0.07, 0.07, 1); sp.position.set(-10 + Math.random() * 20, Math.random() * 7, -2.5 - Math.random() * 9); S.group.add(sp); motes.push(sp); }
      S.updaters.push(t => { for (const m of motes) { m.position.y += 0.009; m.position.x += Math.sin(t * 1.3 + m.position.z * 3) * 0.004; m.material.opacity = 0.4 + 0.4 * Math.sin(t * 3 + m.position.x); if (m.position.y > 7.5) m.position.y = 0; } });
    }
  },
  kalibesar: {
    id: 'kalibesar', name: 'KALI BESAR', sub: 'Jakarta • Monsoon Night Market', music: 'kirana',
    light: { dir: [0.3, 0.9, 0.45], col: '#ffd8b0', amb: '#20263a', rim: '#ff9a1a', fog: '#0c0f18', near: 10, far: 44 },
    build(S) {
      const ORANGE = '#ff9a1a', RED = '#c8102e';
      S.sky({ sky: ['#05070c', '#0e121c', '#1e2232', '#2e2a36'], bld: '#0a0c12', stars: false, win: '#ffc880' });
      // wet stone setts of the old town square, orange and white lights smeared across the puddles
      S.floor(cachedTex('kbFloor', 256, 128, (x, w, h, r) => { x.fillStyle = '#2a2c34'; x.fillRect(0, 0, w, h);
        for (let j = 0; j < h; j += 8) for (let i = (j / 8) % 2 ? -6 : 0; i < w; i += 12) { x.fillStyle = shade('#3a3c46', (r() - 0.5) * 0.25); x.fillRect(i + 1, j + 1, 10, 6); }
        for (let i = 0; i < 12; i++) { const px = r() * w, py = r() * h, c = r() < 0.6 ? ORANGE : '#f0f0ff'; x.fillStyle = rgba(c, 0.12 + r() * 0.12); x.fillRect(px, py, 2 + r() * 4, 10 + r() * 20); }
        for (let i = 0; i < 8; i++) { x.fillStyle = rgba('#6a7a9a', 0.18); x.beginPath(); x.ellipse(r() * w, r() * h, 12 + r() * 20, 4 + r() * 5, 0, 0, TAU); x.fill(); }
      }, { repeat: true }), [4, 1]);
      // the canal: a stone embankment, a rail, and the slow brown water behind it
      const water = cachedTex('kbWater', 64, 64, (x, w, h, r) => { x.fillStyle = '#141a1e'; x.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { x.fillStyle = rgba(r() < 0.5 ? ORANGE : '#ffe0b0', 0.1 + r() * 0.25); x.fillRect(r() * w, r() * h, 6 + r() * 10, 1); } });
      S.plane(60, 7, water, 0, -0.7, -9.2, { rotX: -Math.PI / 2, scroll: [0.01, 0.004], segs: 6, rep: [16, 2] });
      S.box(60, 0.9, 0.5, null, 0, -0.25, -5.9, { tint: '#5a5650' }); S.box(60, 1.4, 0.5, null, 0, -0.1, -12.6, { tint: '#5a5650' });
      for (let i = -14; i <= 14; i += 2) S.box(0.08, 0.8, 0.08, null, i, 0.4, -5.7, { tint: '#1a1a1e' });
      S.box(30, 0.06, 0.06, null, 0, 0.8, -5.7, { tint: '#1a1a1e' });
      // across the water: Dutch-era warehouses and offices, whitewash gone grey, tall green shutters, red tile roofs
      const facade = cachedTex('kbFacade', 128, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#c8c0ac' }); x.fillStyle = 'rgba(40,40,30,0.25)'; x.fillRect(0, h * 0.85, w, h * 0.15);
        for (let row = 0; row < 2; row++) for (let c = 0; c < 4; c++) { const wx = 8 + c * 30, wy = 14 + row * 56; const lit = r() < 0.4;
          x.fillStyle = lit ? '#ffcf80' : '#1a1a20'; x.fillRect(wx + 5, wy, 12, 36); x.fillStyle = '#2a5a3a'; x.fillRect(wx, wy, 5, 36); x.fillRect(wx + 17, wy, 5, 36);
          x.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < 36; k += 3) { x.fillRect(wx, wy + k, 5, 1); x.fillRect(wx + 17, wy + k, 5, 1); }
          x.fillStyle = '#e8e0cc'; x.fillRect(wx - 1, wy - 4, 24, 3); }
        for (let i = 0; i < 20; i++) { x.fillStyle = rgba('#3a3a2a', 0.2); x.fillRect(r() * w, r() * h * 0.3, 1 + r() * 2, 10 + r() * 30); } }, { repeat: false });
      for (const [px, ww, hh] of [[-15, 8, 7.5], [-6.5, 9, 8.5], [2.5, 8, 7], [11, 9, 8]]) {
        S.box(ww, hh, 2, facade, px, hh / 2 - 0.5, -15, { tint: '#ffffff' });
        const roof = S.box(ww + 0.6, 0.4, 3.2, null, px, hh - 0.3, -15.2, { tint: '#8a3a26' }); roof.rotation.x = 0.35;
        S.box(ww + 0.4, 0.3, 0.3, null, px, hh * 0.5 - 0.2, -13.9, { tint: '#e8e0cc' });
      }
      // the old white drawbridge over the canal, its counterweight frames standing up into the rain
      for (const bx of [7.5, 10.5]) { S.box(0.25, 5.2, 0.25, null, bx, 2.0, -7.2, { tint: '#e8e4dc' }); S.box(0.25, 5.2, 0.25, null, bx, 2.0, -11.2, { tint: '#e8e4dc' }); S.box(0.2, 0.2, 4.2, null, bx, 4.5, -9.2, { tint: '#e8e4dc' }); S.box(0.2, 0.2, 4.2, null, bx, 3.2, -9.2, { tint: '#e8e4dc' }); }
      S.box(3.4, 0.25, 4.4, null, 9, 0.1, -9.2, { tint: '#9a8a70' });
      // night market carts along the bank: glass cases, gas lamps, painted signs
      const carts = [['NASI GORENG', '#ffd23a'], ['SATE AYAM', RED], ['ES TEH', '#40c8ff'], ['MARTABAK', ORANGE]];
      carts.forEach(([name, col], i) => {
        const cx = -11 + i * 6.2, cz = -5.1;
        S.box(1.9, 0.9, 0.8, null, cx, 0.75, cz, { tint: i % 2 ? '#2a6aa0' : '#c84a2a' });
        S.box(1.7, 0.6, 0.7, null, cx, 1.5, cz, { tint: '#b8d8e0', unlit: true, transparent: true, opacity: 0.35 });
        S.box(2.0, 0.06, 0.9, null, cx, 1.82, cz, { tint: '#d8d0c0' });
        for (const wx of [-0.6, 0.6]) { const wh = S.cyl(0.22, 0.22, 0.08, null, cx + wx, 0.24, cz + 0.42, { tint: '#141416', segs: 10 }); wh.rotation.x = Math.PI / 2; }
        const sign = cachedTex('kbSign' + i, 128, 32, (x, w, h, r) => Paint.neon(x, w, h, r, { text: name, col, size: 13 }), { repeat: false });
        S.plane(1.9, 0.48, sign, cx, 1.18, cz + 0.42, { unlit: true, fog: 0.15 });
        S.glowSprite('#ffd890', cx, 2.05, cz, 1.6, { opacity: 0.45, flicker: true });
        const tarp = S.plane(2.6, 1.6, null, cx, 2.45, cz - 0.1, { tint: i % 2 ? '#1a5aa0' : '#e05a1a', double: true, rotX: -Math.PI / 2 + 0.25, segs: 1 });
      });
      // a parked bajaj, orange, with its little cab
      { const bx = 9.2, bz = -4.3; S.box(1.7, 0.9, 1.1, null, bx, 0.75, bz, { tint: '#ff6a1a' }); S.box(1.1, 0.8, 1.05, null, bx + 0.25, 1.55, bz, { tint: '#ff6a1a' }); S.box(1.2, 0.08, 1.15, null, bx + 0.25, 1.98, bz, { tint: '#2a2a2e' });
        S.box(0.05, 0.6, 0.9, null, bx - 0.86, 1.4, bz, { tint: '#9ab8c8', unlit: true, transparent: true, opacity: 0.4 }); S.glowSprite('#fff4c0', bx - 0.9, 0.95, bz, 0.7, { opacity: 0.5 });
        for (const [wx, wz] of [[-0.65, 0], [0.6, 0.52], [0.6, -0.52]]) { const wh = S.cyl(0.24, 0.24, 0.14, null, bx + wx, 0.24, bz + wz, { tint: '#141416', segs: 10 }); wh.rotation.x = Math.PI / 2; } }
      // strings of bulbs from pole to pole over the square
      for (const [fy, fz] of [[4.6, -5.2], [4.2, -3.6]]) { S.box(30, 0.015, 0.015, null, 0, fy, fz, { tint: '#2a2a2a' }); for (let i = 0; i < 24; i++) S.glowSprite(i % 3 ? '#ffd890' : ORANGE, -14 + i * 1.22, fy - 0.12 - Math.sin(i * 0.8) * 0.04, fz, 0.45, { opacity: 0.75, flicker: i % 5 === 0 }); }
      for (const px of [-14.5, 14.5]) S.cyl(0.07, 0.07, 4.8, null, px, 2.4, -4.4, { tint: '#2a2a2e', segs: 6 });
      S.lamp(-3.5, -5.3, 3.6, '#ffc070'); S.lamp(5.5, -5.3, 3.6, '#ffc070');
      // the crowd sheltering under the tarps
      S.crowd(9, -12, 12, -4.1, -4.4, ['#1a1a24', RED, '#f2efe6', '#2a6aa0', '#ffd23a', '#16a030'], { tint: 0xc0b0a8 });
      // monsoon rain
      const rain = [];
      for (let i = 0; i < 52; i++) { const sp = makeStripSprite(FXTex.streak, 1, { color: '#a8b8d8', depthTest: true }); sp.material.rotation = Math.PI / 2 + 0.12; sp.scale.set(0.6, 0.035, 1); sp.position.set(-10 + Math.random() * 20, Math.random() * 7, -1 - Math.random() * 8); S.group.add(sp); rain.push(sp); }
      S.updaters.push(() => { for (const r of rain) { r.position.y -= 0.26; r.position.x -= 0.025; if (r.position.y < 0) { r.position.y = 7; r.position.x = -10 + Math.random() * 20; } } });
    }
  },
  kochi: {
    id: 'kochi', name: 'FORT KOCHI', sub: 'Kerala • Sunset at the Nets', music: 'tejas',
    light: { dir: [-0.6, 0.5, 0.45], col: '#ffb478', amb: '#3a2a3a', rim: '#ff7a1a', fog: '#5a3040', near: 14, far: 62 },
    build(S) {
      const SUN = '#ffb040', SAFF = '#ff7a1a';
      // a sunset sky over the Arabian Sea: no city, just a low sun, a ship on the line and palms along the shore
      const sky = cachedTex('kochiSky', 512, 256, (x, w, h, r) => {
        const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a1430'); g.addColorStop(0.35, '#6a2a4a'); g.addColorStop(0.62, '#e0603a'); g.addColorStop(0.8, '#ffb060'); g.addColorStop(1, '#ffd890'); x.fillStyle = g; x.fillRect(0, 0, w, h);
        const sg = x.createRadialGradient(w * 0.34, h * 0.8, 0, w * 0.34, h * 0.8, 90); sg.addColorStop(0, 'rgba(255,240,190,1)'); sg.addColorStop(0.2, 'rgba(255,200,120,0.9)'); sg.addColorStop(1, 'rgba(255,140,80,0)'); x.fillStyle = sg; x.fillRect(0, 0, w, h);
        x.fillStyle = '#fff0c0'; x.beginPath(); x.arc(w * 0.34, h * 0.82, 16, 0, TAU); x.fill();
        for (let i = 0; i < 9; i++) { x.fillStyle = rgba(i % 2 ? '#3a1a3a' : '#8a3a4a', 0.45); const cy = h * (0.25 + r() * 0.45); x.fillRect(r() * w - 40, cy, 80 + r() * 160, 2 + r() * 3); }
        x.fillStyle = '#2a1424'; x.fillRect(0, h * 0.9, w, h * 0.1);
        x.fillRect(w * 0.62, h * 0.86, 46, 7); x.fillRect(w * 0.64, h * 0.82, 12, 5); x.fillRect(w * 0.68, h * 0.8, 3, 6);   // a cargo ship on the horizon
        for (let i = 0; i < 14; i++) { const px = (i * 41 + r() * 20) % w, ph = 18 + r() * 22; x.strokeStyle = '#1a0c18'; x.lineWidth = 2; x.beginPath(); x.moveTo(px, h * 0.92); x.quadraticCurveTo(px + 4, h * 0.92 - ph * 0.6, px + 2, h * 0.92 - ph); x.stroke();
          x.fillStyle = '#1a0c18'; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; x.beginPath(); x.ellipse(px + 2 + Math.cos(a) * 6, h * 0.92 - ph + Math.sin(a) * 2, 7, 1.6, a, 0, TAU); x.fill(); } }
      }, { repeat: false });
      S.plane(96, 40, sky, 0, 15, -38, { unlit: true, fog: 0, segs: 1 });
      // the sea, burning orange under the sun
      const water = cachedTex('kochiWater', 64, 64, (x, w, h, r) => { x.fillStyle = '#4a2a40'; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.fillStyle = rgba(r() < 0.6 ? SUN : '#ffe0b0', 0.2 + r() * 0.4); x.fillRect(r() * w, r() * h, 4 + r() * 10, 1); } });
      S.plane(90, 30, water, 0, -0.3, -24, { rotX: -Math.PI / 2, scroll: [0.01, 0.006], segs: 8, rep: [26, 9] });
      // red laterite earth, packed hard: a kalari would be dug out of the same soil
      S.floor(cachedTex('kochiFloor', 256, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#8a4a30' }); for (let i = 0; i < 260; i++) { x.fillStyle = rgba(r() < 0.5 ? '#c87a4a' : '#4a2418', 0.3); x.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
        x.fillStyle = 'rgba(255,220,160,0.08)'; for (let i = 0; i < 6; i++) x.fillRect(0, r() * h, w, 2); }, { repeat: true }), [4, 1]);
      S.box(40, 0.6, 0.8, null, 0, -0.1, -7.4, { tint: '#6a4a3a' });   // the sea wall
      // the Chinese fishing nets: a teak cantilever on a platform, the net hung at the far end, stones on ropes for counterweight
      const net = cachedTex('kochiNet', 64, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = 'rgba(30,16,24,0.9)'; x.lineWidth = 1; for (let i = 0; i <= w; i += 6) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } }, { repeat: false });
      const teak = psxMat({ tint: '#3a2418', toon: 0.5 }), rope = psxMat({ tint: '#2a1a14', toon: 0.5 }), nets = [];
      const rod = (g, a, b, r0) => { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0 * 1.2, d.length(), 5), teak); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); return m; };
      for (const [nx, nz, s, flip] of [[-8.5, -10.5, 1, 1], [8, -13, 0.9, -1]]) {
        const g = new THREE.Group(); g.position.set(nx, 0, nz); g.scale.setScalar(s); S.group.add(g);
        const plat = new THREE.Mesh(new THREE.BoxGeometry(3, 0.3, 2), teak); plat.position.set(-flip * 2.6, 0.6, 0); g.add(plat);
        for (const [px, pz] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 5), teak); p.position.set(-flip * 2.6 + px, -0.1, pz); g.add(p); }
        const pivot = new THREE.Group(); pivot.position.set(-flip * 1.6, 1.0, 0); g.add(pivot); nets.push([pivot, flip]);
        const V = (x, y, z) => new THREE.Vector3(x * flip, y, z);
        rod(pivot, V(-1.8, -0.3, 0), V(6.8, 3.6, 0), 0.09);   // the main boom
        const tip = V(6.8, 3.6, 0); for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) rod(pivot, tip, V(6.8 + dx, 0.6, dz), 0.04);   // four spars splaying out to hold the net
        const nm = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2, 1, 1), psxMat({ map: net, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, tint: '#ffffff' })); nm.rotation.x = -Math.PI / 2; nm.position.copy(V(6.8, 0.55, 0)); pivot.add(nm);
        for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.26), psxMat({ tint: '#6a6058', toon: 0.5 })); const rl = 1.0 + k * 0.35; st.position.copy(V(-1.6 + k * 0.08, -0.3 - rl, (k - 1.5) * 0.25)); pivot.add(st);
          const rp = new THREE.Mesh(new THREE.BoxGeometry(0.02, rl, 0.02), rope); rp.position.copy(V(-1.6 + k * 0.08, -0.3 - rl / 2, (k - 1.5) * 0.25)); pivot.add(rp); }
      }
      S.updaters.push(t => nets.forEach(([p, f], i) => { p.rotation.z = f * (-0.18 + Math.sin(t * 0.25 + i * 2) * 0.16); }));   // the nets dip into the sea and come back up
      // coconut palms leaning out over the water
      const frond = cachedTex('frond', 64, 16, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#1e3a1a'; x.fillRect(0, h / 2 - 1, w, 2); for (let i = 2; i < w - 2; i += 3) { const l = 7 * Math.sin(i / w * Math.PI); x.fillRect(i, h / 2 - l, 1, l * 2); } }, { repeat: false });
      for (const [px, pz, lean, ht] of [[-13, -8.5, 0.25, 7], [12.5, -8, -0.3, 7.6], [15.5, -11, -0.15, 6.2], [-4.5, -16, 0.1, 6.8]]) {
        const g = new THREE.Group(); g.position.set(px, 0, pz); S.group.add(g); let x0 = 0, y0 = 0;
        for (let k = 0; k < 6; k++) { const a = lean * (k / 5) ** 1.5, len = ht / 6, m = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, len, 6), psxMat({ tint: '#5a4232', toon: 0.5 })); m.position.set(x0 + Math.sin(a) * len / 2, y0 + Math.cos(a) * len / 2, 0); m.rotation.z = -a; g.add(m); x0 += Math.sin(a) * len; y0 += Math.cos(a) * len; }
        const crown = new THREE.Group(); crown.position.set(x0, y0, 0); g.add(crown);
        for (let k = 0; k < 8; k++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), psxMat({ map: frond, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide })); f.geometry.translate(1.3, 0, 0); f.rotation.set(0, k / 8 * TAU, -0.35 - (k % 2) * 0.25); crown.add(f); }
        S.updaters.push(t => { crown.rotation.y = Math.sin(t * 0.6 + px) * 0.08; crown.rotation.z = Math.sin(t * 0.8 + px) * 0.04; });
      }
      // two fishing boats pulled up against the wall
      for (const [bx, bz, col] of [[-1.5, -9.4, '#2a6a8a'], [3.8, -10.6, '#a83a2a']]) { S.box(3.2, 0.5, 0.9, null, bx, -0.05, bz, { tint: col }); S.box(2.8, 0.12, 0.7, null, bx, 0.24, bz, { tint: '#3a2418' }); S.cyl(0.03, 0.03, 1.6, null, bx + 0.4, 0.9, bz, { tint: '#3a2418', segs: 4 }); }
      // brass nilavilakku lamps at the edge of the ground, five wicks burning on each
      for (const lx of [-6, 6]) {
        S.cyl(0.32, 0.4, 0.12, null, lx, 0.06, -4.4, { tint: '#c8961e', segs: 10 }); S.cyl(0.06, 0.09, 1.5, null, lx, 0.85, -4.4, { tint: '#d8a42a', segs: 8 });
        S.cyl(0.3, 0.12, 0.14, null, lx, 1.62, -4.4, { tint: '#d8a42a', segs: 10 }); S.cyl(0.03, 0.06, 0.3, null, lx, 1.84, -4.4, { tint: '#d8a42a', segs: 6 });
        for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; S.fire(lx + Math.cos(a) * 0.24, 1.7, -4.4 + Math.sin(a) * 0.16, 0.2, 0xffb040); }
        S.glowSprite(SUN, lx, 1.8, -4.2, 2.4, { opacity: 0.4, flicker: true });
      }
      // kites circling over the boats
      const birds = [];
      for (let i = 0; i < 5; i++) { const b = S.plane(0.5, 0.12, null, 0, 0, 0, { tint: '#1a0c14', double: true, segs: 1 }); birds.push(b); }
      S.updaters.push(t => birds.forEach((b, i) => { const a = t * 0.25 + i * 1.3; b.position.set(Math.cos(a) * (6 + i), 7 + i * 0.6 + Math.sin(t + i) * 0.3, -14 + Math.sin(a) * 3); b.rotation.z = Math.sin(t * 4 + i) * 0.3; }));
      // tourists and the net crews
      S.crowd(9, -12, 11, -5.4, -6.2, ['#f2efe6', '#a80c1e', '#2a6a8a', '#ffd23a', '#16141a', '#e8a0c0'], { tint: 0xe8b8a0 });
    }
  },
  tower: {
    id: 'tower', name: 'MAGNA TOWER', sub: 'Floor 88 • Topping-out Night', music: 'magna',
    light: { dir: [0.3, 0.8, 0.5], col: '#ffe6c0', amb: '#30304a', rim: '#ffc400', fog: '#141626', near: 14, far: 72 },
    build(S) {
      S.sky({ sky: ['#05060e', '#0e1430', '#2a2a5a', '#7a4a5a'], bld: '#0a0c18', win: '#ffd27a', stars: true });
      // poured slab with hazard tape round the edge of the pour
      S.floor(cachedTex('slab88', 128, 128, (x, w, h, r) => { Paint.concrete(x, w, h, r, { base: '#6e6c70' }); x.fillStyle = 'rgba(30,30,36,0.35)'; for (let i = 0; i < 4; i++) x.fillRect(0, i * 32, w, 1); for (let i = 0; i < 4; i++) x.fillRect(i * 32, 0, 1, h); }), [10, 4]);
      const tape = cachedTex('hazard', 64, 16, (x, w, h) => { x.fillStyle = '#ffc400'; x.fillRect(0, 0, w, h); x.fillStyle = '#16141a'; for (let i = -16; i < w; i += 16) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + 8, 0); x.lineTo(i + 16, 0); x.lineTo(i + 8, h); x.fill(); } }, { repeat: true });
      S.plane(30, 0.25, tape, 0, 0.012, -4.9, { rotX: -Math.PI / 2, rep: [30, 1], segs: 1 });
      // the steel frame of the floor above: rust-red columns and beams
      const steel = cachedTex('steel', 32, 64, (x, w, h, r) => { x.fillStyle = '#8a2a1a'; x.fillRect(0, 0, w, h); x.fillStyle = '#6a1a10'; x.fillRect(w / 2 - 2, 0, 4, h); for (let i = 0; i < 30; i++) { x.fillStyle = rgba('#3a1a10', 0.5); x.fillRect(r() * w, r() * h, 2, 3); } x.fillStyle = '#c8b890'; for (let y = 6; y < h; y += 14) { x.fillRect(4, y, 2, 2); x.fillRect(w - 6, y, 2, 2); } });
      for (const cx of [-9, -4.5, 4.5, 9]) { S.box(0.34, 6.2, 0.34, steel, cx, 3.1, -6, { uvScale: [1, 3] }); S.box(0.34, 6.2, 0.34, steel, cx, 3.1, -12, { uvScale: [1, 3] }); }
      S.box(19, 0.32, 0.3, steel, 0, 6.1, -6, { uvScale: [10, 1] }); S.box(19, 0.32, 0.3, steel, 0, 6.1, -12, { uvScale: [10, 1] });
      for (const cx of [-9, -4.5, 4.5, 9]) S.box(0.3, 0.32, 6, steel, cx, 6.1, -9, { uvScale: [3, 1] });
      S.box(9, 0.26, 0.26, steel, -6.75, 3.0, -12, { uvScale: [5, 1] });
      // a stack of girders waiting for the crane, and a pallet of rebar
      for (let i = 0; i < 4; i++) { const g = steelGirder(3.6); g.position.set(-6.6 + (i % 2) * 0.1, 0.15 + i * 0.3, -4.2 - (i % 2) * 0.35); g.rotation.y = 0.05 * (i % 2 ? 1 : -1); S.group.add(g); }
      S.box(1.6, 0.18, 1.0, null, 6.6, 0.09, -4.4, { tint: '#7a5a3a' });
      for (let i = 0; i < 7; i++) S.cyl(0.03, 0.03, 2.4, null, 6.0 + i * 0.18, 0.24 + (i % 2) * 0.06, -4.4, { tint: '#8a5a34', segs: 4 }).rotation.z = Math.PI / 2;
      // tower crane: mast behind the frame, jib across the sky, a wrecking ball swinging on the hook
      const lattice = cachedTex('lattice', 32, 32, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = '#ffc400'; x.lineWidth = 3; x.strokeRect(1, 1, w - 2, h - 2); x.beginPath(); x.moveTo(0, 0); x.lineTo(w, h); x.moveTo(w, 0); x.lineTo(0, h); x.stroke(); }, { repeat: true });
      S.box(1.0, 22, 1.0, lattice, 11, 11, -18, { uvScale: [1, 22], alphaTest: 0.5, double: true });
      S.box(30, 0.9, 0.9, lattice, 2, 21.5, -18, { uvScale: [30, 1], alphaTest: 0.5, double: true });
      S.box(1.6, 1.4, 1.4, null, 11, 20.6, -17.4, { tint: '#ffc400' });
      S.box(3.0, 1.2, 1.2, null, 15.2, 21.0, -18, { tint: '#3a3a40' });
      const pivot = new THREE.Group(); pivot.position.set(-4, 21.2, -18); S.group.add(pivot);
      const cable = new THREE.Mesh(new THREE.BoxGeometry(0.05, 12, 0.05), psxMat({ tint: '#2a2a30' })); cable.position.y = -6; pivot.add(cable);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), psxMat({ tint: '#2a2a30', toon: 0.5 })); ball.position.y = -12.6; pivot.add(ball);
      S.updaters.push(t => { pivot.rotation.z = Math.sin(t * 0.6) * 0.18; pivot.rotation.x = Math.sin(t * 0.43) * 0.05; });
      // aviation lights blinking on the crane and the frame
      const reds = [S.glowSprite('#ff2a2a', 11, 22.4, -17.4, 1.4), S.glowSprite('#ff2a2a', -12.5, 22, -17.4, 1.2), S.glowSprite('#ff2a2a', -9, 6.5, -5.8, 0.9), S.glowSprite('#ff2a2a', 9, 6.5, -5.8, 0.9)];
      S.updaters.push(t => { const on = (t * 1.2) % 1 < 0.5; reds.forEach((g, i) => { g.material.opacity = (on !== (i % 2 === 1)) ? 0.9 : 0.08; }); });
      // banner on the frame
      const bb = cachedTex('bbMagna', 256, 96, (x, w, h, r) => Paint.billboard(x, w, h, r, { bg: '#16141a', text: 'MAGNA DEVELOPMENTS', sub: 'BUILDING THE CITY YOU FIGHT IN', size: 22, fill: ['#ffffff', '#ffc400'] }), { repeat: false });
      S.plane(4.8, 1.8, bb, 0, 2.85, -6.2, { segs: 4 });
      // work lights and a safety rail at the edge of the slab
      S.lamp(-8, -5.2, 3.2, '#fff2d0'); S.lamp(7.5, -5.2, 3.2, '#fff2d0');
      S.fence(-10, 10, -5.4, 1.1);
      // the investors came to watch
      S.crowd(7, -6, 6, -4.6, -5.1, ['#16141a', '#2a2a32', '#e8e8e8', '#c89a0a', '#4a4a56'], { tint: 0x9a96a8 });
      // wind-blown dust drifting past the edge
      const dust = [];
      for (let i = 0; i < 24; i++) { const sp = makeStripSprite(FXTex.ball, 4, { color: '#c8b890', additive: true, depthTest: true }); sp.scale.set(0.05, 0.05, 1); sp.material.opacity = 0.35; sp.position.set(-10 + Math.random() * 20, Math.random() * 5, -2 - Math.random() * 6); S.group.add(sp); dust.push(sp); }
      S.updaters.push(t => { for (const d of dust) { d.position.x += 0.03; d.position.y += Math.sin(t * 3 + d.position.z) * 0.004; if (d.position.x > 10) d.position.x = -10; } });
    }
  },
};
const STAGE_LIST = ['alley', 'subway', 'docks', 'market', 'underpass', 'rooftop', 'court', 'kowloon', 'arena', 'riverbank', 'ladeira', 'railyard', 'shrine', 'garage', 'junkyard', 'noraebang', 'tracks', 'soundclash', 'pit', 'chinatown', 'toits', 'jeepney', 'kalibesar', 'kochi', 'eclipse', 'tower', 'abyss'];

function buildStage(id) {
  const def = STAGES[id] || STAGES.alley;
  const S = new StageBuilder(def);
  def.build(S);
  return S;
}
function applyStageLight(def) {
  const L = def.light;
  PSXU.uLightDir.value.set(...L.dir).normalize();
  PSXU.uLightCol.value.set(L.col);
  PSXU.uAmbient.value.set(L.amb);
  PSXU.uRimCol.value.set(L.rim).multiplyScalar(0.55);
  PSXU.uFogColor.value.set(L.fog);
  PSXU.uFogNear.value = L.near; PSXU.uFogFar.value = L.far;
}

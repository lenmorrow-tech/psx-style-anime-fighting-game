/* =============================================================================
   02_model.js : procedural low-poly fighter models.
   - Segmented, rigidly-skinned PS1-style meshes on a joint hierarchy
   - One 256x256 hand-painted atlas per fighter (cel blocks + ink creases)
   - Damage layers repainted into the atlas (dust/sweat -> bruises/cuts/tears)
   - Verlet "dangle" chains for hair, headband tails, belts, scarves, coats
   ========================================================================== */

const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'lArm', 'lFore', 'lHand', 'rArm', 'rFore', 'rHand',
  'lThigh', 'lShin', 'lFoot', 'rThigh', 'rShin', 'rFoot'];
const JI = {}; JOINTS.forEach((j, i) => (JI[j] = i));
const POSE_LEN = JOINTS.length * 3 + 3;

/* ---------- customization vocab (shared by roster + Create-a-Fighter) */
const PARTS = {
  build: ['slim', 'athletic', 'muscular', 'heavy', 'giant'],
  face: ['oval', 'sharp', 'round', 'square', 'long'],
  eyes: ['fierce', 'round', 'narrow', 'sleepy', 'glowing', 'cold'],
  brows: ['thick', 'thin', 'angry', 'none'],
  mouth: ['neutral', 'smirk', 'frown', 'fangs'],
  scar: ['none', 'eye', 'cheek', 'nose', 'cross', 'stitches'],
  facialHair: ['none', 'stubble', 'goatee', 'beard', 'mustache'],
  facePaint: ['none', 'warpaint', 'tiger', 'tears', 'kabuki', 'eyeblack', 'calavera'],
  hair: ['spiky', 'swept', 'ponytail', 'braid', 'twintails', 'mohawk', 'dreads', 'afro', 'bun', 'buzz', 'bald', 'long', 'slick', 'mane',
    'undercut', 'fauxhawk', 'pompadour', 'cornrows', 'topknot', 'spacebuns', 'bob', 'hime', 'wolf', 'curtains'],
  headwear: ['none', 'headband', 'bandana', 'capback', 'snapback', 'beanie', 'durag', 'hood', 'shades', 'goggles', 'mask', 'luchamask'],
  top: ['none', 'gi', 'torngi', 'rolledgi', 'tank', 'tshirt', 'crop', 'bandage', 'hoodie', 'sportsbra', 'jersey', 'turtleneck', 'buttonup', 'qipao', 'mesh', 'harness', 'kimono'],
  outer: ['none', 'jacket', 'vest', 'coat', 'track', 'bomber', 'leather', 'varsity', 'haori', 'puffer', 'cape'],
  bottom: ['gipants', 'hakama', 'cargo', 'shorts', 'tights', 'jeans', 'trunks', 'sweats', 'baggy', 'skirt', 'camo', 'ripped'],
  belt: ['none', 'blackbelt', 'sash', 'leather', 'champ', 'rope', 'utility', 'chainbelt'],
  hands: ['none', 'wraps', 'gloves', 'fingerless', 'bracers', 'mma', 'tape', 'claws', 'gauntlets'],
  feet: ['barefoot', 'tape', 'sneakers', 'boots', 'sandals', 'tabi', 'hightops', 'combat', 'wrestling', 'geta'],
  acc: ['none', 'scarf', 'necklace', 'beads', 'shoulderpad', 'armband', 'chain', 'headphones', 'dogtags', 'earrings', 'tattoo', 'spikecollar'],
};
const SKIN_TONES = ['#ffe8d6', '#ffe0c4', '#f6cfa8', '#f0c49a', '#eab98e', '#e0ad80', '#d9a173', '#cf9566', '#c68a5c', '#b07247', '#a06640', '#93593a', '#7a4730', '#6a3c28', '#5f3724', '#4a2a1c', '#3a2016',
  '#d8c0e8', '#9fb7c9', '#a8d8a8', '#e89a9a', '#8a8a96', '#c8e8f0'];
const NATURAL_SKIN = 17;

const DEFAULT_SPEC = {
  body: { height: 1, build: 'athletic', shoulders: 1, waist: 1, legs: 1, head: 1, arms: 1, bust: 0 },
  face: 'oval', eyes: 'fierce', brows: 'thick', mouth: 'neutral', scar: 'none', facialHair: 'none', facePaint: 'none',
  hair: 'spiky', headwear: 'none', top: 'gi', outer: 'none', bottom: 'gipants', belt: 'blackbelt', hands: 'wraps',
  feet: 'barefoot', acc1: 'none', acc2: 'none',
};
const DEFAULT_COLORS = {
  skin: '#d9a173', hair: '#1c1824', eye: '#3a2618', primary: '#ece6d6', secondary: '#ece6d6', accent: '#c4202c',
  outer: '#2c3a66', metal: '#c8c8d0', glow: '#ffcc33', wrap: '#f2efe6',
};
function normSpec(spec) {
  const s = Object.assign({}, DEFAULT_SPEC, spec || {});
  s.body = Object.assign({}, DEFAULT_SPEC.body, (spec && spec.body) || {});
  return s;
}

/* ---------------------------------------------------- atlas layout */
const ATLAS = 256, ATLAS_W = 256, ATLAS_H = 320;
const REG = {
  head: [0, 0, 128, 64], neck: [128, 0, 32, 16], metal: [128, 16, 32, 24], glow: [128, 40, 32, 24],
  hair: [160, 0, 64, 64], misc: [224, 0, 32, 64],
  torso: [0, 64, 96, 64], abdomen: [96, 64, 64, 32], pelvis: [96, 96, 64, 32],
  upper: [160, 64, 48, 32], fore: [208, 64, 48, 32], hand: [160, 96, 32, 32], foot: [192, 96, 32, 32], accent: [224, 96, 32, 32],
  thigh: [0, 128, 64, 48], calf: [64, 128, 64, 48], outer: [128, 128, 128, 48],
  skirt: [0, 176, 64, 40], sleeve: [64, 176, 64, 40], scarf: [128, 176, 64, 40], hood: [192, 176, 64, 40],
  hairS: [0, 216, 64, 40], outer2: [64, 216, 64, 40], wrapR: [128, 216, 64, 40], spare: [192, 216, 64, 40],
  // extension strip (y 256..320)
  shave: [0, 256, 64, 64], trim: [64, 256, 32, 32], sole: [96, 256, 32, 32], lens: [64, 288, 32, 32], strap: [96, 288, 32, 32],
  pleat: [128, 256, 64, 64], leather: [192, 256, 32, 32], fur: [224, 256, 32, 32], lining: [192, 288, 32, 32], studs: [224, 288, 32, 32],
};
function uvOf(reg, u, v) {
  const iu = 0.5 / reg[2], iv = 0.5 / reg[3];
  u = iu + clamp(u, 0, 1) * (1 - 2 * iu); v = iv + clamp(v, 0, 1) * (1 - 2 * iv);
  return [(reg[0] + u * reg[2]) / ATLAS_W, 1 - (reg[1] + (1 - v) * reg[3]) / ATLAS_H];
}

/* ---------------------------------------------------- geometry kit */
class GB {
  constructor() { this.p = []; this.t = []; this.i = []; }
  v(x, y, z, uv) { this.p.push(x, y, z); this.t.push(uv[0], uv[1]); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** append another builder transformed by a matrix */
  merge(o, m) {
    const base = this.p.length / 3, v = new THREE.Vector3();
    for (let k = 0; k < o.p.length; k += 3) {
      v.set(o.p[k], o.p[k + 1], o.p[k + 2]); if (m) v.applyMatrix4(m);
      this.p.push(v.x, v.y, v.z);
    }
    this.t.push(...o.t);
    for (const k of o.i) this.i.push(k + base);
    if (m && m.determinant() < 0) for (let k = this.i.length - o.i.length; k < this.i.length; k += 3) { const s = this.i[k]; this.i[k] = this.i[k + 1]; this.i[k + 1] = s; }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    g.setIndex(this.i);
    g.computeVertexNormals();
    addOutlineNormals(g);
    g.computeBoundingSphere();
    return g;
  }
}
/** smooth normals averaged by position: keeps the inverted-hull outline closed across UV seams */
function addOutlineNormals(g) {
  const pos = g.attributes.position, nrm = g.attributes.normal, n = pos.count;
  const map = new Map(), out = new Float32Array(n * 3);
  const key = i => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  for (let i = 0; i < n; i++) {
    const k = key(i); let e = map.get(k);
    if (!e) { e = [0, 0, 0]; map.set(k, e); }
    e[0] += nrm.getX(i); e[1] += nrm.getY(i); e[2] += nrm.getZ(i);
  }
  for (let i = 0; i < n; i++) {
    const e = map.get(key(i)); const l = Math.hypot(e[0], e[1], e[2]) || 1;
    out[i * 3] = e[0] / l; out[i * 3 + 1] = e[1] / l; out[i * 3 + 2] = e[2] / l;
  }
  g.setAttribute('onormal', new THREE.BufferAttribute(out, 3));
}

/**
 * Elliptical ring stack along local Y (lathe). rings: [{y, rx, rz, rzb, x, z, jag}]
 * u wraps around (front of body = u 0.5), v runs bottom->top.
 */
function ringStack(rings, segs, reg, opt = {}) {
  const g = opt.gb || new GB();
  const ys = rings.map(r => r.y), ymin = Math.min(...ys), ymax = Math.max(...ys);
  const asc = rings[rings.length - 1].y >= rings[0].y;
  const rng = RNG(opt.seed || 7);
  const idx = [];
  const u0 = opt.u0 || 0, u1 = opt.u1 != null ? opt.u1 : 1;
  for (const r of rings) {
    const row = [];
    for (let j = 0; j <= segs; j++) {
      const a = -Math.PI + j / segs * TAU + (opt.rot || 0);
      const s = Math.sin(a), c = Math.cos(a);
      const rz = c > 0 ? r.rz : (r.rzb != null ? r.rzb : r.rz);
      const jag = r.jag ? (j % segs === 0 ? 0 : (rng() - 0.3) * r.jag) : 0;
      const vy = (r.y - ymin) / ((ymax - ymin) || 1);
      row.push(g.v((r.x || 0) + s * r.rx, r.y - Math.abs(jag), (r.z || 0) + c * rz, uvOf(reg, lerp(u0, u1, j / segs), opt.vmap ? opt.vmap(vy) : vy)));
    }
    idx.push(row);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    const A = idx[i], Bv = idx[i + 1];
    for (let j = 0; j < segs; j++) {
      if (asc) g.quad(A[j], A[j + 1], Bv[j + 1], Bv[j]);
      else g.quad(A[j], Bv[j], Bv[j + 1], A[j + 1]);
    }
  }
  const capAt = (ri, top) => {
    const r = rings[ri], row = idx[ri];
    const vy = (r.y - ymin) / ((ymax - ymin) || 1);
    const c = g.v(r.x || 0, r.y + (top ? 1 : -1) * (r.capBulge || 0) * (asc ? 1 : -1), r.z || 0, uvOf(reg, 0.5, vy));
    const upward = (top === asc);
    for (let j = 0; j < segs; j++) { if (upward) g.tri(c, row[j], row[j + 1]); else g.tri(c, row[j + 1], row[j]); }
  };
  if (opt.capStart) capAt(0, false);
  if (opt.capEnd) capAt(rings.length - 1, true);
  return g;
}
/** Rectangular loft along +Z (used for feet). sections: [{z, x0,x1, y0,y1}] */
function boxLoft(secs, reg) {
  const g = new GB();
  const rows = secs.map((s, i) => {
    const v = i / (secs.length - 1);
    // perimeter: bottom-left, bottom-right, top-right, top-left, back to start (dup for seam)
    const pts = [[s.x0, s.y0], [s.x1, s.y0], [s.x1, s.y1], [s.x0, s.y1], [s.x0, s.y0]];
    return pts.map((p, k) => g.v(p[0], p[1], s.z, uvOf(reg, k / 4, v)));
  });
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 4; k++) g.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
  const cap = (row, flip) => { if (flip) { g.quad(row[0], row[1], row[2], row[3]); } else { g.quad(row[3], row[2], row[1], row[0]); } };
  cap(rows[0], false); cap(rows[rows.length - 1], true);
  return g;
}
/** n-sided pyramid spike from base point along dir */
function spikeGeo(g, base, dir, len, rad, reg, sides = 4, flat = 1) {
  const d = new THREE.Vector3(...dir).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  const ring = [];
  for (let k = 0; k <= sides; k++) {
    const a = k / sides * TAU;
    const v = new THREE.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad * flat).applyQuaternion(q).add(base);
    ring.push(g.v(v.x, v.y, v.z, uvOf(reg, k / sides, 0)));
  }
  const tip = d.clone().multiplyScalar(len).add(base);
  const t = g.v(tip.x, tip.y, tip.z, uvOf(reg, 0.5, 1));
  for (let k = 0; k < sides; k++) g.tri(ring[k + 1], ring[k], t);
  const c = g.v(base.x, base.y, base.z, uvOf(reg, 0.5, 0.05));
  for (let k = 0; k < sides; k++) g.tri(ring[k], ring[k + 1], c);
}
function sphereGeo(g, c, r, reg, segs = 8, rings = 5, sy = 1, sz = 1) {
  const R = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, phi = -Math.PI / 2 + t * Math.PI;
    R.push({ y: c.y + Math.sin(phi) * r * sy, rx: Math.cos(phi) * r + 1e-4, rz: Math.cos(phi) * r * sz + 1e-4, x: c.x, z: c.z });
  }
  ringStack(R, segs, reg, { gb: g });
}

/* ---------------------------------------------------- body dimensions */
function bodyDims(spec) {
  const b = spec.body;
  const build = { slim: [0.86, 0.94, 0.9, 0], athletic: [1, 1, 1, 0], muscular: [1.22, 1.1, 1.02, 0], heavy: [1.32, 1.16, 1.3, 0.05], giant: [1.42, 1.24, 1.15, 0.02] }[b.build] || [1, 1, 1, 0];
  const [m, sh, w, belly] = build;
  const lg = b.legs || 1, hd = b.head || 1, armsK = b.arms || 1;
  const D = {
    H: (b.height || 1) * (b.build === 'giant' ? 1.12 : 1),
    m, belly, bust: b.bust || 0,
    thigh: 0.43 * lg, shin: 0.42 * lg, ankle: 0.075,
    hipW: 0.088 * (w * 0.5 + 0.5) * (b.bust ? 1.06 : 1),
    abd: 0.2, chestH: 0.27, neckH: 0.075, hd,
    shW: 0.185 * sh * (b.shoulders || 1) * (b.bust ? 0.93 : 1),
    upperArm: 0.285, forearm: 0.25,
    rUp: 0.05 * m * armsK, rFore: 0.044 * m * armsK, rTh: 0.083 * (m * 0.6 + 0.4), rCalf: 0.056 * (m * 0.6 + 0.4),
    chestW: 0.16 * sh * (b.shoulders || 1) * (b.bust ? 0.92 : 1), chestD: 0.1 * (m * 0.5 + 0.5),
    waistW: 0.122 * w * (b.waist || 1), waistD: 0.09 * w * (b.waist || 1),
    neckR: 0.042 * (m * 0.5 + 0.5),
  };
  D.hipY = D.thigh + D.shin + D.ankle;
  D.height = D.hipY + 0.03 + D.abd + D.chestH + D.neckH + 0.27 * hd;
  return D;
}

/* ============================================================ ATLAS PAINTER */
function regPx(reg, u, v) { return [reg[0] + u * reg[2], reg[1] + (1 - v) * reg[3]]; }
function paintAtlas(ctx, spec, C, dmg, seed) {
  const rng = RNG(seed);
  const ink = '#140c14';
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
  const fill = (reg, col) => { ctx.fillStyle = col; ctx.fillRect(reg[0], reg[1], reg[2], reg[3]); };
  const rect = (reg, u0, v0, u1, v1, col) => { // u/v in 0..1 (v up)
    const [x0, y0] = regPx(reg, u0, v1), [x1, y1] = regPx(reg, u1, v0);
    ctx.fillStyle = col; ctx.fillRect(Math.floor(x0), Math.floor(y0), Math.ceil(x1 - x0), Math.ceil(y1 - y0));
  };
  const line = (reg, pts, col, w = 1) => {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
    pts.forEach((p, i) => { const [x, y] = regPx(reg, p[0], p[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.stroke();
  };
  const clipReg = reg => { ctx.save(); ctx.beginPath(); ctx.rect(reg[0], reg[1], reg[2], reg[3]); ctx.clip(); };
  /* cel back shadow: hard-edged darker block on back half + under-shadow */
  const cel = (reg, base, amt = 0.32, under = 0.18) => {
    const sh = celShadow(base, amt);
    rect(reg, 0, 0, 0.2, 1, sh); rect(reg, 0.8, 0, 1, 1, sh);
    rect(reg, 0, 0, 1, under, celShadow(base, amt * 0.7));
    rect(reg, 0.42, 0.55, 0.58, 1, shade(base, 0.1));   // front highlight strip
  };
  const skinCol = C.skin, skinSh = celShadow(skinCol, 0.3);
  /* cloth with folds */
  const cloth = (reg, base, folds = 4, o = {}) => {
    fill(reg, base); cel(reg, base, 0.34, o.under != null ? o.under : 0.15);
    const fr = RNG(seed + reg[0] * 7 + reg[1]);
    for (let i = 0; i < folds; i++) {
      const u = 0.1 + fr() * 0.8, v0 = fr() * 0.4, len = 0.25 + fr() * 0.5, dx = fr.range(-0.12, 0.12);
      line(reg, [[u, v0], [u + dx, v0 + len]], celShadow(base, 0.55), 1);
      line(reg, [[u + 0.03, v0], [u + dx + 0.03, v0 + len]], shade(base, 0.25), 1);
    }
    grit(ctx, reg[0], reg[1], reg[2], reg[3], fr, 0.05, rgba(celShadow(base, 0.6), 0.35), rgba('#ffffff', 0.12));
    if (o.hemTop) rect(reg, 0, 0.92, 1, 1, celShadow(base, 0.45));
    if (o.hemBot) { rect(reg, 0, 0, 1, 0.07, celShadow(base, 0.5)); for (let u = 0; u < 1; u += 0.08) rect(reg, u, 0.09, u + 0.04, 0.11, shade(base, 0.3)); }
  };
  const skin = (reg, o = {}) => {
    fill(reg, skinCol); cel(reg, skinCol, 0.28, 0.12);
    const fr = RNG(seed + reg[0] * 3 + reg[1] * 5);
    grit(ctx, reg[0], reg[1], reg[2], reg[3], fr, 0.03, rgba(skinSh, 0.35), rgba('#ffffff', 0.1));
  };
  const wraps = (reg, v0, v1, col) => { // bandage wraps band with diagonal turns
    rect(reg, 0, v0, 1, v1, col);
    const n = Math.max(3, Math.round((v1 - v0) * 12));
    for (let i = 0; i <= n; i++) {
      const v = v0 + (v1 - v0) * i / n;
      line(reg, [[0, v], [1, Math.min(v1, v + 0.06)]], celShadow(col, 0.4), 1);
    }
    rect(reg, 0, v0, 1, v0 + 0.03, celShadow(col, 0.5));
    rect(reg, 0.0, v0, 0.18, v1, rgba(celShadow(col, 0.3), 0.6)); rect(reg, 0.82, v0, 1, v1, rgba(celShadow(col, 0.3), 0.6));
  };

  const top = spec.top, outer = spec.outer, bottom = spec.bottom;
  const P = C.primary, S = C.secondary, A = C.accent, O = C.outer;
  const topCol = (top === 'gi' || top === 'torngi' || top === 'rolledgi') ? P : P;
  const has = a => spec.acc1 === a || spec.acc2 === a;

  /* ---------------- HEAD (face + scalp) */
  {
    const R = REG.head;
    fill(R, skinCol);
    // back-of-head shading & jaw shadow
    rect(R, 0, 0, 0.22, 1, skinSh); rect(R, 0.78, 0, 1, 1, skinSh);
    rect(R, 0.3, 0, 0.7, 0.12, skinSh);
    // ears
    for (const eu of [0.25, 0.75]) {
      const [ex, ey] = regPx(R, eu, 0.5);
      ctx.fillStyle = shade(skinCol, -0.12); ctx.fillRect(ex - 3, ey - 5, 6, 10);
      ctx.fillStyle = ink; ctx.fillRect(ex - 1, ey - 3, 2, 6);
    }
    // scalp / hairline (same profile as the 3D hair cap)
    paintScalp(ctx, R, spec, C, { rect });
    paintFace(ctx, R, spec, C, dmg, seed);
  }
  /* ---------------- NECK */
  skin(REG.neck); rect(REG.neck, 0.3, 0.7, 0.7, 1, skinSh);
  if (top === 'turtleneck') { fill(REG.neck, P); for (let u = 0; u < 1; u += 0.125) rect(REG.neck, u, 0, u + 0.05, 0.75, celShadow(P, 0.35)); }
  if (spec.acc1 === 'scarf' || spec.acc2 === 'scarf') { /* covered anyway */ }

  /* ---------------- TORSO */
  const mesh = (R, v0 = 0, v1 = 1, col = '#141018') => { // fishnet diamond grid
    clipReg(R); ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 1;
    const [x0, y0] = regPx(R, 0, v1), [x1, y1] = regPx(R, 1, v0);
    for (let k = -R[3]; k < R[2] + R[3]; k += 5) { ctx.beginPath(); ctx.moveTo(x0 + k, y0); ctx.lineTo(x0 + k + (y1 - y0), y1); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x0 + k, y1); ctx.lineTo(x0 + k + (y1 - y0), y0); ctx.stroke(); }
    ctx.restore();
  };
  const tattoo = (R, u0, v0, s = 1) => { // tribal flame strokes in ink
    ctx.fillStyle = '#1a1428';
    for (let i = 0; i < 4; i++) { const [x, y] = regPx(R, u0 + i * 0.09 * s, v0 + (i % 2) * 0.12); polyPath(ctx, [[x, y], [x + 4, y - 9], [x + 2, y - 2], [x + 7, y - 6], [x + 5, y + 3], [x + 1, y + 5]]); ctx.fill(); }
  };
  const camo = (R, base) => {
    const cr = RNG(seed + R[0] * 3 + R[1]), cols = [mixHex(base, '#4a5a2a', 0.45), celShadow(base, 0.45), mixHex(base, '#a09060', 0.35)];
    for (let i = 0; i < 22; i++) { const [x, y] = regPx(R, cr(), cr()); ctx.fillStyle = cols[i % 3]; ctx.beginPath(); ctx.ellipse(x, y, 3 + cr() * 5, 2 + cr() * 3, cr() * 3, 0, TAU); ctx.fill(); }
  };
  const OPEN = OPEN_OUTER.includes(outer), SLEEVED = SLEEVED_OUTER.includes(outer);
  {
    const R = REG.torso;
    const bare = ['none', 'rolledgi', 'bandage', 'sportsbra', 'harness', 'mesh'].includes(top);
    skin(R);
    if (bare || top === 'crop' || top === 'tank') { // muscle definition
      const mk = spec.body.bust ? 0.6 : 1;
      line(R, [[0.38, 0.75], [0.44, 0.62], [0.5, 0.6]], skinSh, 1);
      line(R, [[0.62, 0.75], [0.56, 0.62], [0.5, 0.6]], skinSh, 1);
      if (mk > 0.7) { line(R, [[0.36, 0.58], [0.46, 0.5], [0.5, 0.52]], ink, 1); line(R, [[0.64, 0.58], [0.54, 0.5], [0.5, 0.52]], ink, 1); }
      line(R, [[0.4, 0.88], [0.47, 0.85]], skinSh, 1); line(R, [[0.6, 0.88], [0.53, 0.85]], skinSh, 1); // collarbones
      line(R, [[0.5, 0.5], [0.5, 0.05]], skinSh, 1);
      line(R, [[0.08, 0.7], [0.08, 0.2]], ink, 1); line(R, [[0.92, 0.7], [0.92, 0.2]], ink, 1); // shoulder blades / lats
    }
    if (has('tattoo')) { tattoo(R, 0.62, 0.55); tattoo(R, 0.05, 0.5, 0.8); }
    if (top === 'sportsbra' || (bare && spec.body.bust && top !== 'mesh')) {
      rect(R, 0, 0.45, 1, 0.78, A); line(R, [[0, 0.45], [1, 0.45]], ink, 1);
      rect(R, 0.34, 0.78, 0.4, 1, A); rect(R, 0.6, 0.78, 0.66, 1, A);
    }
    if (top === 'mesh') { mesh(R, 0, 0.92); rect(R, 0, 0.9, 1, 1, P); line(R, [[0, 0.9], [1, 0.9]], ink, 1); if (spec.body.bust) { rect(R, 0.3, 0.5, 0.7, 0.75, P); } }
    if (top === 'harness') {
      const sc = '#2a1c1c';
      line(R, [[0.32, 1], [0.5, 0.6], [0.68, 1]], sc, 3); line(R, [[0.5, 0.6], [0.5, 0.3]], sc, 3);
      rect(R, 0, 0.28, 1, 0.36, sc); line(R, [[0, 0.28], [1, 0.28]], ink, 1); line(R, [[0, 0.36], [1, 0.36]], ink, 1);
      rect(R, 0.14, 0.4, 0.2, 1, sc); rect(R, 0.8, 0.4, 0.86, 1, sc);
      for (const u of [0.32, 0.68]) rect(R, u - 0.02, 0.3, u + 0.02, 0.34, C.metal);
    }
    if (top === 'bandage') {
      wraps(R, 0.35, 0.8, C.wrap);
      if (spec.body.bust) rect(R, 0.3, 0.5, 0.7, 0.72, C.wrap);
    }
    if (['gi', 'torngi', 'kimono'].includes(top)) {
      cloth(R, P, 6);
      if (top === 'kimono') { // repeating wave-crest motif
        clipReg(R); ctx.strokeStyle = rgba(A, 0.8); ctx.lineWidth = 1;
        for (let y = R[1] + 4; y < R[1] + R[3]; y += 8) for (let x = R[0] + ((y >> 3) % 2) * 4; x < R[0] + R[2]; x += 8) { ctx.beginPath(); ctx.arc(x, y, 3, Math.PI, TAU); ctx.stroke(); }
        ctx.restore();
      }
      ctx.fillStyle = skinCol;
      const [ax, ay] = regPx(R, 0.36, 1), [bx, by] = regPx(R, 0.64, 1), [cx, cy] = regPx(R, 0.52, spec.body.bust ? 0.55 : 0.35);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
      if (!spec.body.bust) line(R, [[0.45, 0.8], [0.5, 0.65], [0.55, 0.8]], skinSh, 1);
      else { rect(R, 0.42, 0.5, 0.6, 0.72, top === 'kimono' ? C.wrap : A); }
      line(R, [[0.36, 1], [0.52, spec.body.bust ? 0.55 : 0.35]], ink, 2); line(R, [[0.64, 1], [0.52, spec.body.bust ? 0.55 : 0.35]], ink, 1);
      line(R, [[0.33, 1], [0.5, 0.3], [0.5, 0]], celShadow(P, 0.5), 1);
      if (top === 'torngi') {
        for (let i = 0; i < 3; i++) {
          const u = 0.15 + rng() * 0.7, v = 0.15 + rng() * 0.4;
          const [x, y] = regPx(R, u, v); ctx.fillStyle = ink;
          polyPath(ctx, [[x - 4, y - 1], [x - 1, y - 4], [x + 4, y - 2], [x + 3, y + 3], [x - 2, y + 4]]); ctx.fill();
          ctx.fillStyle = skinCol; polyPath(ctx, [[x - 3, y - 1], [x - 1, y - 3], [x + 3, y - 2], [x + 2, y + 2], [x - 2, y + 3]]); ctx.fill();
        }
      }
    }
    if (top === 'tank' || top === 'crop' || top === 'jersey') {
      const v1 = 0.84, v0 = top === 'crop' ? 0.4 : 0;
      const tc = P, jer = top === 'jersey';
      clipReg(R);
      rect(R, jer ? 0.08 : 0.12, v0, jer ? 0.92 : 0.88, v1 + (jer ? 0.06 : 0), tc); rect(R, 0, v0, 0.12, jer ? 0.66 : 0.72, tc); rect(R, 0.88, v0, 1, jer ? 0.66 : 0.72, tc);
      rect(R, 0.16, v0, 0.3, v1, celShadow(tc, 0.3)); rect(R, 0.7, v0, 0.84, v1, celShadow(tc, 0.3));
      if (jer) { // V-neck, trim, number front + back
        ctx.fillStyle = skinCol; polyPath(ctx, [regPx(R, 0.42, 0.92), regPx(R, 0.58, 0.92), regPx(R, 0.5, 0.74)]); ctx.fill();
        line(R, [[0.4, 0.92], [0.5, 0.72], [0.6, 0.92]], A, 2); line(R, [[0.08, 0.66], [0.12, 0.9]], A, 2); line(R, [[0.92, 0.66], [0.88, 0.9]], A, 2);
        const num = String(((seed * 7) % 89) + 10);
        ctx.font = 'bold 13px Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const [u, sz] of [[0.5, 1], [0.0, 0.9], [1.0, 0.9]]) { const [x, y] = regPx(R, u, 0.45); ctx.fillStyle = ink; ctx.fillText(num, x + 1, y + 1); ctx.fillStyle = A; ctx.fillText(num, x, y); }
      } else {
        ctx.fillStyle = skinCol; const [sx, sy] = regPx(R, 0.5, 0.86); ctx.beginPath(); ctx.ellipse(sx, sy, 9, 6, 0, 0, TAU); ctx.fill();
        line(R, [[0.38, 0.84], [0.44, 0.76], [0.56, 0.76], [0.62, 0.84]], ink, 1);
      }
      if (top === 'crop') line(R, [[0, v0], [1, v0]], ink, 1);
      ctx.restore();
    }
    if (top === 'tshirt' || top === 'hoodie' || top === 'turtleneck' || top === 'qipao') {
      cloth(R, P, 5);
      if (top === 'tshirt' || top === 'hoodie') { const [sx, sy] = regPx(R, 0.5, 0.97); ctx.fillStyle = skinCol; ctx.beginPath(); ctx.ellipse(sx, sy, 7, 4, 0, 0, TAU); ctx.fill(); line(R, [[0.4, 0.95], [0.5, 0.88], [0.6, 0.95]], ink, 1); }
      if (top === 'tshirt') { // chest print
        ctx.save(); const [px, py] = regPx(R, 0.5, 0.62); ctx.translate(px, py);
        ctx.fillStyle = A; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill();
        ctx.fillStyle = ink; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('K', 0, 1);
        ctx.restore();
      } else if (top === 'hoodie') { line(R, [[0.46, 0.9], [0.46, 0.7]], C.wrap, 1); line(R, [[0.54, 0.9], [0.54, 0.7]], C.wrap, 1); }
      if (top === 'turtleneck') { for (let v = 0.06; v < 1; v += 0.12) line(R, [[0, v], [1, v]], rgba(celShadow(P, 0.35), 0.5), 1); rect(R, 0, 0.88, 1, 1, shade(P, -0.15)); }
      if (top === 'qipao') {
        clipReg(R); ctx.strokeStyle = rgba(A, 0.7); ctx.lineWidth = 1;
        for (let i = 0; i < 5; i++) { const [x, y] = regPx(R, 0.15 + (i % 3) * 0.33, 0.2 + Math.floor(i / 3) * 0.4); for (let r = 2; r < 7; r += 2) { ctx.beginPath(); ctx.arc(x, y, r, 0.2, Math.PI * 1.3); ctx.stroke(); } }
        ctx.restore();
        line(R, [[0.5, 1], [0.5, 0.86], [0.66, 0.74], [0.74, 0.6]], ink, 1);
        for (const [u, v] of [[0.56, 0.82], [0.64, 0.75], [0.71, 0.66]]) { rect(R, u - 0.03, v - 0.015, u + 0.03, v + 0.015, A); }
      }
    }
    if (top === 'buttonup') { // open shirt: panels at the sides, chest exposed
      clipReg(R); rect(R, 0, 0, 0.38, 1, P); rect(R, 0.62, 0, 1, 1, P);
      rect(R, 0, 0, 0.14, 1, celShadow(P, 0.35)); rect(R, 0.86, 0, 1, 1, celShadow(P, 0.35));
      for (let u = 0.02; u < 0.36; u += 0.09) line(R, [[u, 0], [u, 1]], rgba(A, 0.7), 1); // pinstripe / plaid hint
      for (let u = 0.64; u < 1; u += 0.09) line(R, [[u, 0], [u, 1]], rgba(A, 0.7), 1);
      for (let v = 0.1; v < 1; v += 0.18) { line(R, [[0, v], [0.38, v]], rgba(A, 0.45), 1); line(R, [[0.62, v], [1, v]], rgba(A, 0.45), 1); }
      line(R, [[0.38, 0], [0.38, 1]], ink, 1); line(R, [[0.62, 0], [0.62, 1]], ink, 1);
      for (let v = 0.1; v < 0.9; v += 0.2) rect(R, 0.6, v, 0.615, v + 0.03, '#f0f0f0');
      ctx.restore();
    }
    if (OPEN || outer === 'puffer') {
      const oc = O, sides = outer === 'vest' ? 0.42 : 0.4;
      clipReg(R);
      if (outer === 'puffer') { rect(R, 0, 0, 1, 1, oc); for (let v = 0.12; v < 1; v += 0.2) { rect(R, 0, v, 1, v + 0.035, celShadow(oc, 0.45)); rect(R, 0, v + 0.06, 1, v + 0.1, shade(oc, 0.22)); } line(R, [[0.5, 0], [0.5, 1]], ink, 1); rect(R, 0.495, 0.82, 0.505, 0.92, C.metal); }
      else {
        rect(R, 0, 0, sides, 1, oc); rect(R, 1 - sides, 0, 1, 1, oc);
        rect(R, 0, 0, 0.12, 1, celShadow(oc, 0.35)); rect(R, 0.88, 0, 1, 1, celShadow(oc, 0.35));
        rect(R, sides, 0, sides + 0.04, 1, celShadow(oc, 0.5)); rect(R, 1 - sides - 0.04, 0, 1 - sides, 1, celShadow(oc, 0.5));
        line(R, [[sides + 0.04, 0], [sides + 0.04, 1]], ink, 1); line(R, [[1 - sides - 0.04, 0], [1 - sides - 0.04, 1]], ink, 1);
        line(R, [[0.36, 1], [0.44, 0.6]], ink, 1); line(R, [[0.64, 1], [0.56, 0.6]], ink, 1);
        if (outer === 'track') { rect(R, 0.3, 0, 0.33, 1, C.wrap); rect(R, 0.67, 0, 0.7, 1, C.wrap); }
        if (outer === 'jacket') { const [bx, by] = regPx(R, 0.02, 0.55); ctx.fillStyle = A; ctx.fillRect(bx, by - 6, 6, 12); const [bx2] = regPx(R, 0.92, 0.55); ctx.fillRect(bx2, by - 6, 6, 12); }
        if (outer === 'leather') { line(R, [[0.3, 0.95], [0.22, 0.1]], C.metal, 1); rect(R, 0.2, 0.5, 0.26, 0.53, C.metal); rect(R, 0.25, 0.3, 0.33, 0.33, C.metal); line(R, [[0.25, 0.3], [0.33, 0.3]], ink, 1); }
        if (outer === 'varsity' || outer === 'bomber') { // chest patch / letter
          const [px, py] = regPx(R, 0.24, 0.62); ctx.fillStyle = outer === 'varsity' ? C.wrap : A; ctx.fillRect(px - 5, py - 6, 10, 12); ctx.fillStyle = outer === 'varsity' ? A : ink; ctx.font = 'bold 10px Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(outer === 'varsity' ? 'K' : '★', px, py + 1);
          if (outer === 'varsity') { const [qx, qy] = regPx(R, 0.0, 0.5); ctx.font = 'bold 12px Impact, sans-serif'; ctx.fillStyle = C.wrap; ctx.fillText('KINGS', qx, qy); const [qx2] = regPx(R, 1, 0.5); ctx.fillText('KINGS', qx2, qy); }
        }
        if (outer === 'haori') { clipReg(R); ctx.strokeStyle = rgba(shade(oc, 0.35), 0.8); for (let y = R[1]; y < R[1] + R[3]; y += 8) for (let x = R[0]; x < R[0] + R[2]; x += 8) { ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 4, y); ctx.lineTo(x + 8, y + 4); ctx.lineTo(x + 4, y + 8); ctx.closePath(); ctx.stroke(); } ctx.restore(); rect(R, sides, 0, sides + 0.05, 1, A); rect(R, 1 - sides - 0.05, 0, 1 - sides, 1, A); }
      }
      grit(ctx, R[0], R[1], R[2], R[3], rng, 0.04, rgba(celShadow(oc, 0.6), 0.4), rgba('#fff', 0.1));
      ctx.restore();
    }
    if (outer === 'cape') { rect(R, 0.3, 0.86, 0.7, 0.92, '#2a1c1c'); line(R, [[0.3, 0.86], [0.7, 0.86]], ink, 1); rect(R, 0, 0.3, 0.1, 1, O); rect(R, 0.9, 0.3, 1, 1, O); }
  }
  /* ---------------- ABDOMEN */
  {
    const R = REG.abdomen;
    const covered = ['gi', 'torngi', 'kimono', 'tank', 'tshirt', 'hoodie', 'jersey', 'turtleneck', 'qipao'].includes(top);
    skin(R);
    if (!covered) {
      const def = spec.body.build === 'heavy' ? 0 : 1;
      if (def) for (let r = 0; r < 3; r++) for (const s of [-1, 1]) {
        const u = 0.5 + s * 0.045, v = 0.2 + r * 0.25;
        const [x, y] = regPx(R, u, v + 0.18);
        ctx.strokeStyle = skinSh; ctx.lineWidth = 1; ctx.strokeRect(Math.round(x - 2.5), Math.round(y), 5, 5);
      }
      line(R, [[0.5, 1], [0.5, 0.1]], skinSh, 1);
      line(R, [[0.34, 0.9], [0.38, 0.1]], skinSh, 1); line(R, [[0.66, 0.9], [0.62, 0.1]], skinSh, 1);
      if (top === 'bandage') wraps(R, 0.4, 1, C.wrap);
      if (top === 'mesh') mesh(R);
      if (top === 'harness') { rect(R, 0, 0.6, 1, 0.68, '#2a1c1c'); line(R, [[0, 0.6], [1, 0.6]], ink, 1); }
      if (top === 'buttonup') { clipReg(R); rect(R, 0, 0, 0.36, 1, P); rect(R, 0.64, 0, 1, 1, P); rect(R, 0, 0, 0.12, 1, celShadow(P, 0.35)); rect(R, 0.88, 0, 1, 1, celShadow(P, 0.35)); line(R, [[0.36, 0], [0.36, 1]], ink, 1); line(R, [[0.64, 0], [0.64, 1]], ink, 1); ctx.restore(); }
      if (has('tattoo')) tattoo(R, 0.7, 0.3, 0.7);
    } else {
      cloth(R, P, 4);
      if (['gi', 'torngi', 'kimono'].includes(top)) line(R, [[0.5, 1], [0.56, 0]], ink, 1);
      if (top === 'hoodie') { rect(R, 0.36, 0.2, 0.64, 0.7, celShadow(P, 0.2)); line(R, [[0.36, 0.7], [0.64, 0.7]], ink, 1); }
      if (top === 'jersey') { rect(R, 0, 0.0, 1, 0.08, A); line(R, [[0.2, 1], [0.2, 0]], rgba(A, 0.6), 1); line(R, [[0.8, 1], [0.8, 0]], rgba(A, 0.6), 1); }
      if (top === 'qipao') { line(R, [[0.74, 1], [0.76, 0]], ink, 1); }
    }
    if (OPEN) {
      const sides = 0.4;
      rect(R, 0, 0, sides, 1, O); rect(R, 1 - sides, 0, 1, 1, O); line(R, [[sides, 0], [sides, 1]], ink, 1); line(R, [[1 - sides, 0], [1 - sides, 1]], ink, 1);
      rect(R, 0, 0, 0.12, 1, celShadow(O, 0.35)); rect(R, 0.88, 0, 1, 1, celShadow(O, 0.35));
      if (outer === 'haori') { rect(R, sides, 0, sides + 0.05, 1, A); rect(R, 1 - sides - 0.05, 0, 1 - sides, 1, A); }
      if (outer === 'jacket' || outer === 'leather') { rect(R, 0.12, 0.35, 0.3, 0.4, celShadow(O, 0.5)); rect(R, 0.7, 0.35, 0.88, 0.4, celShadow(O, 0.5)); }
    }
    if (outer === 'puffer') { fill(R, O); for (let v = 0.1; v < 1; v += 0.25) { rect(R, 0, v, 1, v + 0.05, celShadow(O, 0.45)); rect(R, 0, v + 0.09, 1, v + 0.14, shade(O, 0.22)); } line(R, [[0.5, 0], [0.5, 1]], ink, 1); }
  }
  /* ---------------- PELVIS (pants + belt) */
  {
    const R = REG.pelvis;
    if (bottom === 'trunks') { cloth(R, S, 2); rect(R, 0, 0.75, 1, 1, A); }
    else cloth(R, S, 3);
    if (bottom === 'camo') camo(R, S);
    if (bottom === 'sweats') { line(R, [[0.46, 0.92], [0.44, 0.7]], C.wrap, 1); line(R, [[0.54, 0.92], [0.56, 0.7]], C.wrap, 1); rect(R, 0, 0.86, 1, 1, shade(S, -0.15)); }
    if (bottom === 'ripped' || bottom === 'jeans') { line(R, [[0.3, 0.7], [0.36, 0.3]], shade(S, 0.35), 1); line(R, [[0.7, 0.7], [0.64, 0.3]], shade(S, 0.35), 1); }
    if (top === 'rolledgi') { rect(R, 0, 0.55, 1, 1, P); line(R, [[0, 0.55], [1, 0.55]], ink, 1); }
    if (spec.belt !== 'none') {
      const bc = spec.belt === 'blackbelt' ? '#151318' : ['leather', 'utility', 'chainbelt'].includes(spec.belt) ? '#4a2c18' : spec.belt === 'rope' ? C.wrap : A;
      rect(R, 0, 0.72, 1, 0.95, bc); line(R, [[0, 0.72], [1, 0.72]], ink, 1); line(R, [[0, 0.95], [1, 0.95]], ink, 1);
      if (spec.belt !== 'blackbelt' && spec.belt !== 'sash' && spec.belt !== 'rope') rect(R, 0.46, 0.7, 0.54, 0.97, C.metal);
    }
    line(R, [[0.5, 0.0], [0.5, 0.4]], celShadow(S, 0.5), 1);
  }
  /* ---------------- ARMS */
  // upper-sleeve coverage start (v) and colour per garment
  const upperV = SLEEVED ? 0 : { gi: 0.15, kimono: 0.1, tshirt: 0.5, hoodie: 0, turtleneck: 0, buttonup: 0.38, qipao: 0.75, mesh: 0 }[top];
  const sleeveCol = SLEEVED ? (outer === 'varsity' ? C.wrap : O) : P;
  const foreSleeve = SLEEVED || top === 'hoodie' || top === 'turtleneck' || top === 'mesh';
  {
    const R = REG.upper;
    skin(R);
    line(R, [[0.35, 0.95], [0.45, 0.55], [0.5, 0.45]], skinSh, 1);
    line(R, [[0.55, 0.5], [0.6, 0.2]], skinSh, 1);
    if (has('tattoo')) tattoo(R, 0.25, 0.35);
    if (upperV != null && top === 'mesh' && !SLEEVED) mesh(R);
    else if (upperV != null) {
      const v0 = upperV;
      clipReg(R); rect(R, 0, v0, 1, 1, sleeveCol); rect(R, 0, v0, 0.2, 1, celShadow(sleeveCol, 0.35)); rect(R, 0.8, v0, 1, 1, celShadow(sleeveCol, 0.35));
      for (let i = 0; i < 3; i++) line(R, [[0.2 + i * 0.25, v0 + 0.1], [0.3 + i * 0.25, 0.9]], celShadow(sleeveCol, 0.5), 1);
      if (v0 > 0) line(R, [[0, v0], [1, v0]], ink, 1);
      if (outer === 'track') rect(R, 0.66, 0, 0.72, 1, C.wrap);
      if (outer === 'varsity') rect(R, 0, 0.9, 1, 1, O);
      if (outer === 'puffer') for (let v = 0.15; v < 1; v += 0.33) rect(R, 0, v, 1, v + 0.06, celShadow(O, 0.45));
      if (top === 'kimono' && !SLEEVED) { ctx.strokeStyle = rgba(A, 0.8); for (let y = R[1] + 3; y < R[1] + R[3] * (1 - v0); y += 7) { ctx.beginPath(); ctx.arc(R[0] + 12, y, 3, Math.PI, TAU); ctx.arc(R[0] + 32, y + 3, 3, Math.PI, TAU); ctx.stroke(); } }
      ctx.restore();
    }
    if (top === 'torngi') for (let u = 0; u < 1; u += 0.125) rect(R, u, 0.86 - rng() * 0.12, u + 0.125, 1, P);
    if (has('armband')) { rect(R, 0, 0.62, 1, 0.74, A); line(R, [[0, 0.62], [1, 0.62]], ink, 1); }
  }
  {
    const R = REG.fore;
    skin(R);
    line(R, [[0.4, 0.9], [0.45, 0.4]], skinSh, 1);
    if (has('tattoo')) tattoo(R, 0.3, 0.55, 0.8);
    if (foreSleeve && top === 'mesh' && !SLEEVED) mesh(R, 0.12, 1);
    else if (foreSleeve) {
      rect(R, 0, 0.12, 1, 1, sleeveCol); rect(R, 0, 0.12, 0.2, 1, celShadow(sleeveCol, 0.35)); rect(R, 0.8, 0.12, 1, 1, celShadow(sleeveCol, 0.35));
      rect(R, 0, 0.12, 1, 0.22, celShadow(sleeveCol, 0.5)); line(R, [[0, 0.12], [1, 0.12]], ink, 1);
      if (outer === 'track') rect(R, 0.66, 0.12, 0.72, 1, C.wrap);
      if (outer === 'puffer') for (let v = 0.3; v < 1; v += 0.4) rect(R, 0, v, 1, v + 0.08, celShadow(O, 0.45));
    }
    const hd = spec.hands;
    if (hd === 'wraps') wraps(R, 0, 0.42, C.wrap);
    if (hd === 'tape') wraps(R, 0, 0.2, C.wrap);
    if (hd === 'fingerless' || hd === 'gloves' || hd === 'mma') { rect(R, 0, 0, 1, 0.22, hd === 'mma' ? '#1a1418' : A); line(R, [[0, 0.22], [1, 0.22]], ink, 1); }
    if (hd === 'bracers' || hd === 'gauntlets') { const v1 = hd === 'gauntlets' ? 0.9 : 0.55; rect(R, 0, 0, 1, v1, C.metal); rect(R, 0, 0.1, 1, 0.16, celShadow(C.metal, 0.5)); rect(R, 0, 0.38, 1, 0.44, celShadow(C.metal, 0.5)); if (hd === 'gauntlets') rect(R, 0, 0.66, 1, 0.72, celShadow(C.metal, 0.5)); line(R, [[0, v1], [1, v1]], ink, 1); }
    if (hd === 'claws') { rect(R, 0, 0, 1, 0.3, '#2a1c1c'); line(R, [[0, 0.3], [1, 0.3]], ink, 1); }
  }
  {
    const R = REG.hand;
    skin(R);
    for (let i = 1; i < 4; i++) line(R, [[0.35 + i * 0.07, 0.05], [0.35 + i * 0.07, 0.3]], skinSh, 1);
    const hd = spec.hands;
    if (hd === 'wraps') wraps(R, 0.1, 1, C.wrap);
    if (hd === 'tape') { wraps(R, 0.78, 1, C.wrap); rect(R, 0.3, 0.0, 0.7, 0.22, C.wrap); for (let i = 1; i < 4; i++) line(R, [[0.35 + i * 0.07, 0.0], [0.35 + i * 0.07, 0.22]], celShadow(C.wrap, 0.4), 1); }
    if (hd === 'gloves') { fill(R, A); cel(R, A, 0.35); line(R, [[0, 0.5], [1, 0.5]], celShadow(A, 0.5), 1); }
    if (hd === 'fingerless') { rect(R, 0, 0.25, 1, 1, A); rect(R, 0, 0.25, 0.2, 1, celShadow(A, 0.4)); }
    if (hd === 'mma') { rect(R, 0, 0.2, 1, 1, A); rect(R, 0, 0.2, 0.2, 1, celShadow(A, 0.4)); rect(R, 0, 0.72, 1, 0.86, '#1a1418'); }
    if (hd === 'gauntlets') { fill(R, C.metal); cel(R, C.metal, 0.4); for (let i = 1; i < 4; i++) line(R, [[0.35 + i * 0.07, 0.0], [0.35 + i * 0.07, 0.4]], ink, 1); }
    if (hd === 'claws') { rect(R, 0, 0.6, 1, 1, '#2a1c1c'); }
  }
  /* ---------------- LEGS */
  const pantsList = ['gipants', 'hakama', 'cargo', 'jeans', 'tights', 'sweats', 'baggy', 'camo', 'ripped'];
  {
    const R = REG.thigh;
    if (pantsList.includes(bottom)) {
      cloth(R, S, bottom === 'baggy' ? 8 : 5);
      if (bottom === 'cargo') { rect(R, 0.72, 0.35, 0.9, 0.6, celShadow(S, 0.2)); line(R, [[0.72, 0.6], [0.9, 0.6]], ink, 1); line(R, [[0.72, 0.35], [0.72, 0.6]], ink, 1); }
      if (bottom === 'jeans' || bottom === 'ripped') { line(R, [[0.25, 0], [0.25, 1]], shade(S, 0.35), 1); line(R, [[0.75, 0], [0.75, 1]], shade(S, 0.35), 1); grit(ctx, R[0], R[1], R[2], R[3], rng, 0.15, rgba(shade(S, 0.3), 0.3), rgba('#fff', 0.1)); }
      if (bottom === 'ripped') for (const u of [0.45, 0.62]) { const [x, y] = regPx(R, u, 0.12); ctx.fillStyle = '#f0ece0'; ctx.fillRect(x - 5, y - 4, 10, 7); ctx.fillStyle = skinCol; ctx.fillRect(x - 4, y - 2, 8, 3); for (let k = -4; k < 5; k += 2) { ctx.fillStyle = '#f0ece0'; ctx.fillRect(x + k, y - 3, 1, 5); } }
      if (bottom === 'tights') rect(R, 0.45, 0, 0.55, 1, A);
      if (bottom === 'sweats') { rect(R, 0.82, 0, 0.88, 1, C.wrap); }
      if (bottom === 'camo') camo(R, S);
    } else {
      skin(R); line(R, [[0.45, 0.9], [0.4, 0.3]], skinSh, 1); line(R, [[0.6, 0.85], [0.62, 0.35]], skinSh, 1);
      const v0 = bottom === 'trunks' ? 0.78 : bottom === 'skirt' ? 0.8 : 0.5;
      const sc = bottom === 'skirt' ? '#1a1418' : S;
      rect(R, 0, v0, 1, 1, sc); rect(R, 0, v0, 0.2, 1, celShadow(sc, 0.35)); rect(R, 0.8, v0, 1, 1, celShadow(sc, 0.35));
      line(R, [[0, v0], [1, v0]], ink, 1);
      if (bottom === 'shorts') rect(R, 0.7, v0, 0.76, 1, A);
      if (bottom === 'trunks') rect(R, 0, v0, 1, v0 + 0.05, A);
      if (has('tattoo')) tattoo(R, 0.3, 0.4, 0.9);
    }
  }
  {
    const R = REG.calf;
    const f = spec.feet;
    if (pantsList.includes(bottom)) {
      cloth(R, S, bottom === 'baggy' ? 7 : 4, { hemBot: bottom !== 'sweats' });
      if (bottom === 'tights') rect(R, 0.45, 0, 0.55, 1, A);
      if (bottom === 'sweats') rect(R, 0.82, 0, 0.88, 1, C.wrap);
      if (bottom === 'camo') camo(R, S);
      if (bottom === 'ripped') { for (let u = 0; u < 1; u += 0.1) rect(R, u, 0, u + 0.05, 0.04 + rng() * 0.05, '#f0ece0'); const [x, y] = regPx(R, 0.55, 0.85); ctx.fillStyle = '#f0ece0'; ctx.fillRect(x - 4, y - 3, 8, 6); ctx.fillStyle = skinCol; ctx.fillRect(x - 3, y - 1, 6, 2); }
    } else { skin(R); line(R, [[0.35, 0.85], [0.45, 0.45]], skinSh, 1); line(R, [[0.7, 0.8], [0.62, 0.4]], skinSh, 1); }
    if (f === 'tape') wraps(R, 0, 0.24, C.wrap);
    if (f === 'boots' || f === 'combat') { const bc = '#2a2024', top2 = f === 'combat' ? 0.5 : 0.42; rect(R, 0, 0, 1, top2, bc); rect(R, 0, top2 - 0.06, 1, top2, celShadow(bc, 0.5)); line(R, [[0, top2], [1, top2]], ink, 1); for (let v = 0.06; v < top2 - 0.06; v += 0.07) line(R, [[0.42, v], [0.58, v + 0.04]], '#bbb', 1); if (f === 'combat') { rect(R, 0.15, 0.12, 0.3, 0.16, C.metal); rect(R, 0.15, 0.3, 0.3, 0.34, C.metal); } }
    if (f === 'hightops') { rect(R, 0, 0, 1, 0.26, A); rect(R, 0, 0.2, 1, 0.26, '#f2f2f2'); line(R, [[0, 0.26], [1, 0.26]], ink, 1); for (let v = 0.04; v < 0.2; v += 0.06) line(R, [[0.42, v], [0.58, v + 0.03]], '#fff', 1); }
    if (f === 'wrestling') { rect(R, 0, 0, 1, 0.82, A); rect(R, 0, 0.74, 1, 0.82, '#f2f2f2'); line(R, [[0, 0.82], [1, 0.82]], ink, 1); rect(R, 0.2, 0, 0.26, 0.74, C.wrap); for (let v = 0.06; v < 0.7; v += 0.08) line(R, [[0.44, v], [0.56, v + 0.04]], '#fff', 1); }
    if (f === 'tabi') rect(R, 0, 0, 1, 0.12, C.wrap);
    if (bottom === 'hakama' || bottom === 'gipants') rect(R, 0, 0, 1, 0.05, celShadow(S, 0.55));
  }
  {
    const R = REG.foot;
    const f = spec.feet;
    if (f === 'barefoot' || f === 'tape' || f === 'sandals' || f === 'geta') {
      skin(R);
      for (let i = 0; i < 4; i++) line(R, [[0.3 + i * 0.1, 0.85], [0.3 + i * 0.1, 1]], skinSh, 1);
      if (f === 'tape') wraps(R, 0.2, 0.6, C.wrap);
      if (f === 'sandals') { rect(R, 0, 0, 1, 0.15, '#5a3a22'); rect(R, 0.35, 0.3, 0.65, 0.45, '#5a3a22'); }
      if (f === 'geta') { rect(R, 0.4, 0.5, 0.6, 0.9, A); line(R, [[0.5, 0.9], [0.5, 1]], A, 2); }
    } else {
      const sc = f === 'sneakers' || f === 'hightops' || f === 'wrestling' ? A : f === 'tabi' ? C.wrap : '#2a2024';
      fill(R, sc); cel(R, sc, 0.35, 0.2);
      rect(R, 0, 0, 1, 0.18, f === 'sneakers' || f === 'hightops' ? '#f2f2f2' : '#151015');
      line(R, [[0, 0.18], [1, 0.18]], ink, 1);
      if (f === 'sneakers' || f === 'hightops') { line(R, [[0.4, 0.5], [0.6, 0.6]], '#fff', 1); line(R, [[0.4, 0.62], [0.6, 0.72]], '#fff', 1); line(R, [[0.1, 0.3], [0.3, 0.55], [0.55, 0.3]], C.wrap, 2); }
      if (f === 'combat' || f === 'boots') { for (let v = 0.4; v < 0.9; v += 0.12) line(R, [[0.42, v], [0.58, v + 0.05]], '#bbb', 1); rect(R, 0, 0.82, 1, 1, celShadow(sc, 0.3)); }
      if (f === 'tabi') line(R, [[0.62, 0.7], [0.62, 1]], ink, 1);
    }
  }
  /* ---------------- HAIR strands / shaved / curls */
  paintHairTextures(ctx, spec, C, seed, { rect, line });
  /* ---------------- ACCENT cloth (belts, headbands, scarves) */
  cloth(REG.accent, A, 3); line(REG.accent, [[0, 0.1], [1, 0.1]], celShadow(A, 0.5), 1); line(REG.accent, [[0, 0.9], [1, 0.9]], celShadow(A, 0.5), 1);
  if (spec.belt === 'blackbelt') { /* belt tails use accent region too: dark */ }
  cloth(REG.scarf, A, 6, { hemBot: true });
  /* ---------------- OUTER / skirt / sleeves */
  cloth(REG.outer, O, 8, { hemBot: true }); cloth(REG.outer2, O, 5, { hemBot: true });
  if (outer === 'track') { rect(REG.outer, 0.3, 0, 0.33, 1, C.wrap); }
  if (outer === 'puffer') for (const R of [REG.outer, REG.outer2]) for (let v = 0.1; v < 1; v += 0.3) { rect(R, 0, v, 1, v + 0.06, celShadow(O, 0.45)); rect(R, 0, v + 0.1, 1, v + 0.15, shade(O, 0.22)); }
  if (outer === 'haori') { const R = REG.outer; ctx.save(); ctx.beginPath(); ctx.rect(R[0], R[1], R[2], R[3]); ctx.clip(); ctx.strokeStyle = rgba(shade(O, 0.35), 0.8); for (let y = R[1]; y < R[1] + R[3]; y += 8) for (let x = R[0]; x < R[0] + R[2]; x += 8) { ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 4, y); ctx.lineTo(x + 8, y + 4); ctx.lineTo(x + 4, y + 8); ctx.closePath(); ctx.stroke(); } ctx.restore(); }
  if (outer === 'cape') { rect(REG.outer, 0, 0, 1, 0.06, A); }
  cloth(REG.skirt, P, 5, { hemBot: true });
  cloth(REG.sleeve, P, 4, { hemBot: true });
  if (top === 'buttonup') for (let u = 0.04; u < 1; u += 0.12) line(REG.sleeve, [[u, 0], [u, 1]], rgba(A, 0.7), 1);
  cloth(REG.hood, outer === 'none' || outer === 'cape' ? P : O, 4);
  {
    const R = REG.wrapR; fill(R, C.wrap); wraps(R, 0, 1, C.wrap);
  }
  // belt tails (accent2 = black belt)
  {
    const R = REG.misc; const bc = spec.belt === 'blackbelt' ? '#151318' : A;
    fill(R, bc); cel(R, bc, 0.3); line(R, [[0.5, 0], [0.5, 1]], shade(bc, 0.2), 1);
  }
  /* metal + glow */
  {
    const R = REG.metal; fill(R, C.metal); rect(R, 0, 0, 1, 0.3, celShadow(C.metal, 0.4)); rect(R, 0.2, 0.6, 0.4, 0.9, '#ffffff');
    const G = REG.glow; fill(G, C.glow); rect(G, 0.3, 0.3, 0.7, 0.7, shade(C.glow, 0.6));
    fill(REG.spare, '#141018');
  }
  /* ---------------- extension regions: knit trim, soles, lenses, straps, prints, leather, fur, lining, studs */
  {
    const trimCol = spec.outer === 'varsity' || spec.outer === 'bomber' ? A : ['hoodie', 'jersey', 'turtleneck'].includes(top) ? shade(P, -0.15) : celShadow(O, 0.25);
    const R = REG.trim; fill(R, trimCol);
    for (let u = 0; u < 1; u += 0.125) rect(R, u, 0, u + 0.04, 1, celShadow(trimCol, 0.4));
    rect(R, 0, 0.45, 1, 0.55, spec.outer === 'varsity' ? C.wrap : shade(trimCol, 0.2));
    const So = REG.sole; const sc = ['sneakers', 'hightops'].includes(spec.feet) ? '#f2f0ea' : '#1a1418';
    fill(So, sc); rect(So, 0, 0, 1, 0.3, celShadow(sc, 0.4)); for (let u = 0; u < 1; u += 0.16) rect(So, u, 0.05, u + 0.06, 0.25, celShadow(sc, 0.6));
    rect(So, 0, 0.82, 1, 1, ['sneakers', 'hightops'].includes(spec.feet) ? A : '#3a2e2a');
    const L = REG.lens; fill(L, '#0e0c18'); rect(L, 0, 0.5, 1, 1, '#24204a'); rect(L, 0.15, 0.6, 0.45, 0.85, '#9ad8ff'); rect(L, 0.55, 0.65, 0.65, 0.8, '#ffffff');
    const St = REG.strap; fill(St, '#231a1c'); rect(St, 0, 0, 1, 0.15, '#120c0e'); rect(St, 0, 0.85, 1, 1, '#120c0e'); for (let u = 0.05; u < 1; u += 0.2) rect(St, u, 0.45, u + 0.05, 0.55, C.metal);
    const Le = REG.leather; const lc = spec.outer === 'leather' ? O : '#2a2024'; fill(Le, lc); cel(Le, lc, 0.4, 0.2); rect(Le, 0.4, 0.6, 0.5, 0.9, shade(lc, 0.35));
    const F = REG.fur; const fc = mixHex(O, '#e8dcc8', 0.6); fill(F, fc); const fr = RNG(seed + 3); for (let i = 0; i < 60; i++) { const [x, y] = regPx(F, fr(), fr()); ctx.fillStyle = i % 2 ? celShadow(fc, 0.3) : shade(fc, 0.3); ctx.fillRect(x | 0, y | 0, 1, 2); }
    const Li = REG.lining; fill(Li, A); cel(Li, A, 0.3);
    const Sd = REG.studs; fill(Sd, '#1a1418'); for (let u = 0.1; u < 1; u += 0.25) for (let v = 0.15; v < 1; v += 0.35) { rect(Sd, u, v, u + 0.12, v + 0.18, C.metal); rect(Sd, u, v + 0.1, u + 0.06, v + 0.18, '#ffffff'); }
    const Pl = REG.pleat; cloth(Pl, S, 2, { hemBot: true }); for (let u = 0.0625; u < 1; u += 0.125) { line(Pl, [[u, 0], [u, 1]], celShadow(S, 0.5), 1); line(Pl, [[u + 0.02, 0], [u + 0.02, 1]], shade(S, 0.25), 1); }
  }
  /* ---------------- BATTLE DAMAGE layers */
  if (dmg > 0) paintBodyDamage(ctx, spec, C, dmg, seed, { rect, line, regPx });
}

/** Face paint inside the head region (centered at u = 0.5). Shared language with the 2D portraits. */
function paintFace(ctx, R, spec, C, dmg, seed) {
  const ink = '#140c14';
  const cx = R[0] + R[2] / 2;
  const P = (u, v) => regPx(R, u, v);
  const skin = C.skin, sh = celShadow(skin, 0.3);
  const [, eyeY] = P(0, 0.55);
  const ey = Math.round(eyeY);
  const [, mY0] = P(0, 0.33);
  const lucha = spec.headwear === 'luchamask';
  if (lucha) paintLuchaMask(ctx, R, C, cx, ey, Math.round(mY0));
  // cheek cel shadow on the near-camera side + nose shadow
  ctx.fillStyle = lucha ? shade(C.accent, -0.3) : sh;
  if (!lucha) ctx.fillRect(cx - 18, ey + 6, 5, 8);
  ctx.fillRect(cx + 1, ey + 3, 2, 6);
  if (spec.facePaint === 'calavera' && !lucha) {
    const [, chinY] = P(0, 0.06), [, browY] = P(0, 0.78);
    ctx.fillStyle = '#ece8e0'; ctx.fillRect(cx - 23, Math.round(browY), 46, Math.round(chinY - browY));
    ctx.fillStyle = '#2a1a2a'; for (const s of [-1, 1]) ctx.fillRect(cx + s * 9 - 6, ey - 6, 12, 10);
  }
  ctx.fillStyle = ink; ctx.fillRect(cx, ey + 8, 3, 1);           // nose tip line
  // eyes
  const eyeStyle = spec.eyes;
  for (const s of [-1, 1]) {
    const ex = cx + s * 9;
    const w = eyeStyle === 'round' ? 7 : eyeStyle === 'narrow' ? 7 : 7, h = eyeStyle === 'round' ? 5 : eyeStyle === 'narrow' ? 2 : eyeStyle === 'sleepy' ? 3 : 4;
    ctx.fillStyle = '#f4f0ea'; ctx.fillRect(ex - 3, ey - h + 2, w - 1, h);
    const ic = eyeStyle === 'glowing' ? C.glow : C.eye;
    ctx.fillStyle = ic; ctx.fillRect(ex - 1 - (s > 0 ? 0 : 1) + (s > 0 ? -1 : 1), ey - h + 2, 3, h);
    ctx.fillStyle = eyeStyle === 'glowing' ? '#ffffff' : ink; ctx.fillRect(ex - (s > 0 ? 1 : 1), ey - h + 3, 1, Math.max(1, h - 2));
    // heavy anime upper lash line (angled outward)
    ctx.fillStyle = ink;
    ctx.fillRect(ex - 4, ey - h + 1, w + 1, 2);
    ctx.fillRect(s > 0 ? ex + w - 4 : ex - 5, ey - h + (eyeStyle === 'fierce' || eyeStyle === 'cold' ? 2 : 1), 2, 2);
    if (eyeStyle !== 'sleepy') ctx.fillRect(ex - 3, ey + 2, w - 2, 1);
    // brows
    if (spec.brows !== 'none' && !lucha) {
      const thick = spec.brows === 'thick' ? 2 : 1;
      const tilt = spec.brows === 'angry' || eyeStyle === 'fierce' ? 2 : 0;
      ctx.fillStyle = shade(C.hair, -0.25);
      for (let i = 0; i < 8; i++) {
        const bx = ex - 4 + i, by = ey - h - 3 + Math.round((s > 0 ? i : 7 - i) / 7 * tilt) - (s > 0 ? tilt : tilt);
        ctx.fillRect(s > 0 ? bx : bx, by + tilt, 1, thick);
      }
    }
  }
  // mouth
  const [, mY] = P(0, 0.33); const my = Math.round(mY);
  ctx.fillStyle = ink;
  if (spec.mouth === 'smirk') { ctx.fillRect(cx - 3, my, 6, 1); ctx.fillRect(cx + 3, my - 1, 2, 1); }
  else if (spec.mouth === 'frown') { ctx.fillRect(cx - 3, my, 6, 1); ctx.fillRect(cx - 4, my + 1, 1, 1); ctx.fillRect(cx + 3, my + 1, 1, 1); }
  else if (spec.mouth === 'fangs') { ctx.fillRect(cx - 4, my, 8, 2); ctx.fillStyle = '#fff'; ctx.fillRect(cx - 3, my, 1, 2); ctx.fillRect(cx + 2, my, 1, 2); }
  else ctx.fillRect(cx - 3, my, 6, 1);
  ctx.fillStyle = sh; ctx.fillRect(cx - 2, my + 3, 4, 1);
  if (lucha) return;
  // facial hair
  const hc = C.hair;
  if (spec.facialHair === 'stubble') { const r = RNG(seed + 5); for (let i = 0; i < 70; i++) { ctx.fillStyle = rgba(hc, 0.55); ctx.fillRect(cx - 12 + r() * 24, my - 4 + r() * 14, 1, 1); } }
  if (spec.facialHair === 'goatee') { ctx.fillStyle = hc; ctx.fillRect(cx - 3, my + 2, 6, 6); ctx.fillRect(cx - 5, my - 2, 10, 2); }
  if (spec.facialHair === 'beard') { ctx.fillStyle = hc; ctx.fillRect(cx - 14, my - 6, 4, 16); ctx.fillRect(cx + 10, my - 6, 4, 16); ctx.fillRect(cx - 12, my + 2, 24, 10); ctx.fillRect(cx - 6, my - 2, 12, 2); ctx.fillStyle = ink; ctx.fillRect(cx - 3, my, 6, 1); }
  if (spec.facialHair === 'mustache') { ctx.fillStyle = hc; ctx.fillRect(cx - 6, my - 3, 12, 2); ctx.fillRect(cx - 7, my - 1, 2, 3); ctx.fillRect(cx + 5, my - 1, 2, 3); }
  // scars
  ctx.fillStyle = '#c86a6a';
  if (spec.scar === 'eye') { for (let i = 0; i < 12; i++) ctx.fillRect(cx + 8 + (i % 2), ey - 8 + i, 1, 1); }
  if (spec.scar === 'cheek') { for (let i = 0; i < 8; i++) ctx.fillRect(cx - 14 + i, ey + 5 + (i >> 1), 1, 1); }
  if (spec.scar === 'nose') { ctx.fillStyle = '#efe8dc'; ctx.fillRect(cx - 4, ey + 4, 9, 2); }
  if (spec.scar === 'cross') { for (let i = 0; i < 7; i++) { ctx.fillRect(cx - 14 + i, ey + 3 + i, 1, 1); ctx.fillRect(cx - 8 - i, ey + 3 + i, 1, 1); } }
  if (spec.scar === 'stitches') { ctx.fillStyle = ink; ctx.fillRect(cx + 10, ey + 2, 1, 9); for (let i = 0; i < 4; i++) ctx.fillRect(cx + 9, ey + 3 + i * 2, 3, 1); }
  // face paint
  if (spec.facePaint === 'warpaint') { ctx.fillStyle = C.accent; ctx.fillRect(cx - 14, ey + 3, 7, 2); ctx.fillRect(cx + 7, ey + 3, 7, 2); ctx.fillRect(cx - 1, ey - 12, 2, 8); }
  if (spec.facePaint === 'tiger') { ctx.fillStyle = ink; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) ctx.fillRect(cx + s * (12 + i * 2) - (s < 0 ? 4 : 0), ey + 2 + i * 3, 4, 1); }
  if (spec.facePaint === 'tears') { ctx.fillStyle = C.accent; for (const s of [-1, 1]) ctx.fillRect(cx + s * 9, ey + 3, 1, 7); }
  if (spec.facePaint === 'kabuki') { ctx.fillStyle = C.accent; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) ctx.fillRect(cx + s * (12 + i) - (s < 0 ? 1 : 0), ey - 1 - i, 1, 2); ctx.fillRect(cx - 1, ey - 11, 2, 4); }
  if (spec.facePaint === 'eyeblack') { ctx.fillStyle = '#1a1418'; for (const s of [-1, 1]) ctx.fillRect(cx + s * 9 - 4, ey + 4, 8, 2); }
  if (spec.facePaint === 'calavera') {
    ctx.fillStyle = '#2a1a2a'; ctx.fillRect(cx - 1, ey + 5, 3, 3);
    const [, mY] = P(0, 0.33); ctx.fillStyle = ink; ctx.fillRect(cx - 6, Math.round(mY), 12, 1); for (let i = -3; i <= 3; i++) ctx.fillRect(cx + i * 2, Math.round(mY) - 2, 1, 5);
    ctx.fillStyle = C.accent; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) ctx.fillRect(cx + s * (5 + i * 3) - 1, ey - 9 - (i === 1 || i === 2 ? 1 : 0), 2, 2);
  }
}
/** Full lucha mask painted over the whole head: base = accent, trim = wrap, eye + mouth openings. */
function paintLuchaMask(ctx, R, C, cx, ey, my) {
  const ink = '#140c14', base = C.accent, trim = C.wrap, x0 = R[0], y0 = R[1], w = R[2], h = R[3];
  ctx.fillStyle = base; ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = shade(base, -0.22); ctx.fillRect(x0, y0, w * 0.2, h); ctx.fillRect(x0 + w * 0.8, y0, w * 0.2, h);
  ctx.fillStyle = shade(base, -0.35); ctx.fillRect(x0, y0 + h - 4, w, 4);
  // center crest stripe front + back, lacing at the back seam
  ctx.fillStyle = trim; ctx.fillRect(cx - 2, y0, 4, ey - 9 - y0); ctx.fillRect(x0, y0, 3, h - 6); ctx.fillRect(x0 + w - 3, y0, 3, h - 6);
  ctx.fillStyle = ink; for (let y = y0 + 20; y < y0 + h - 8; y += 5) { ctx.fillRect(x0, y, 4, 1); ctx.fillRect(x0 + w - 4, y, 4, 1); }
  // flame trim around the eyes
  for (const s of [-1, 1]) {
    const ex = cx + s * 9;
    ctx.fillStyle = ink; ctx.fillRect(ex - 7, ey - 7, 14, 12);
    ctx.fillStyle = trim; ctx.fillRect(ex - 6, ey - 6, 12, 10);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = ink; ctx.fillRect(ex + s * (6 + i * 2) - 1, ey - 9 - i * 2, 3, 5); ctx.fillStyle = trim; ctx.fillRect(ex + s * (6 + i * 2), ey - 8 - i * 2, 1, 3); }
    ctx.fillStyle = C.skin; ctx.fillRect(ex - 4, ey - 4, 8, 7);
  }
  // mouth opening
  ctx.fillStyle = ink; ctx.fillRect(cx - 7, my - 4, 14, 9);
  ctx.fillStyle = trim; ctx.fillRect(cx - 6, my - 3, 12, 7);
  ctx.fillStyle = C.skin; ctx.fillRect(cx - 5, my - 2, 10, 5);
}

/** Battle-damage overlay: dmg 1 = dust/sweat/scuffs, 2 = bruises/cuts/torn cloth, 3 = critical (more blood + shredded). */
function paintBodyDamage(ctx, spec, C, dmg, seed, H) {
  const rng = RNG(seed * 31 + 17);
  const blood = '#8a0f14', blood2 = '#b3121a', bruise = 'rgba(92,40,110,0.45)', bruise2 = 'rgba(60,30,90,0.4)';
  const dust = 'rgba(120,96,70,0.5)';
  const skinRegs = ['head', 'neck', 'torso', 'abdomen', 'upper', 'fore', 'hand', 'thigh', 'calf'];
  const clothRegs = ['torso', 'abdomen', 'pelvis', 'upper', 'thigh', 'calf', 'outer', 'skirt', 'sleeve', 'scarf', 'accent'];
  const spot = (reg, u, v, r, col) => { const [x, y] = H.regPx(REG[reg], u, v); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU); ctx.fill(); };
  // dust & sweat
  for (const rn of clothRegs) {
    const R = REG[rn];
    for (let i = 0; i < 18 * dmg; i++) { ctx.fillStyle = rng() < 0.7 ? dust : 'rgba(60,45,35,0.45)'; ctx.fillRect(R[0] + rng() * R[2], R[1] + R[3] * (0.3 + rng() * 0.7), 1 + (rng() * 2 | 0), 1); }
    for (let i = 0; i < 2 * dmg; i++) spot(rn, rng(), rng() * 0.5, 2 + rng() * 3, 'rgba(110,90,70,0.25)');
  }
  for (const rn of skinRegs) {
    const R = REG[rn];
    for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(R[0] + R[2] * (0.3 + rng() * 0.4), R[1] + rng() * R[3], 1, 1); }
  }
  // face: sweat drop
  { const [x, y] = H.regPx(REG.head, 0.44, 0.68); ctx.fillStyle = '#e8f6ff'; ctx.fillRect(x, y, 1, 3); ctx.fillRect(x - 1, y + 2, 3, 2); }
  if (dmg >= 2) {
    // bruises
    spot('head', 0.42, 0.53, 4, bruise); spot('head', 0.6, 0.42, 3, bruise2);
    spot('torso', 0.45, 0.4, 5, bruise); spot('abdomen', 0.56, 0.5, 4, bruise2);
    spot('upper', 0.5, 0.5, 3, bruise); spot('fore', 0.45, 0.6, 3, bruise2); spot('thigh', 0.4, 0.6, 4, bruise2);
    // cuts & scratches
    const cut = (reg, u, v, len, ang) => {
      const [x, y] = H.regPx(REG[reg], u, v);
      ctx.fillStyle = blood2;
      for (let i = 0; i < len; i++) ctx.fillRect(Math.round(x + Math.cos(ang) * i), Math.round(y + Math.sin(ang) * i), 1, 1);
    };
    cut('head', 0.56, 0.46, 6, 0.6); cut('head', 0.47, 0.7, 4, -0.4);
    cut('upper', 0.4, 0.6, 6, 1.1); cut('fore', 0.6, 0.7, 5, 0.9); cut('torso', 0.55, 0.62, 8, 0.5); cut('thigh', 0.5, 0.5, 6, 1.2);
    // blood streak from brow / nose corner
    const streak = (reg, u, v, len) => { const [x, y] = H.regPx(REG[reg], u, v); ctx.fillStyle = blood; ctx.fillRect(x, y, 2, len); ctx.fillStyle = blood2; ctx.fillRect(x, y, 1, len - 1); ctx.fillRect(x - 1, y + len - 1, 3, 2); };
    streak('head', 0.55, 0.72, 9);
    streak('head', 0.47, 0.4, 5);
    // torn fabric: jagged holes revealing skin
    const tear = (reg, u, v, s) => {
      const [x, y] = H.regPx(REG[reg], u, v);
      const pts = []; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; const r = s * (0.6 + rng() * 0.6); pts.push([x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r]); }
      ctx.fillStyle = '#140c14'; polyPath(ctx, pts); ctx.fill();
      ctx.save(); ctx.translate(x, y); ctx.scale(0.75, 0.75); ctx.translate(-x, -y); ctx.fillStyle = C.skin; polyPath(ctx, pts); ctx.fill(); ctx.restore();
    };
    const covered = r => !(r === 'torso' && ['none', 'rolledgi', 'bandage', 'sportsbra', 'harness', 'mesh'].includes(spec.top));
    if (covered('torso')) { tear('torso', 0.3, 0.4, 4); tear('torso', 0.7, 0.25, 3); }
    tear('thigh', 0.6, 0.45, 3); tear('calf', 0.4, 0.7, 3);
    if (spec.outer !== 'none') { tear('outer', 0.3, 0.4, 4); tear('outer', 0.75, 0.6, 3); }
    // scuffed wraps
    ctx.fillStyle = 'rgba(140,30,30,0.5)'; const [hx, hy] = H.regPx(REG.hand, 0.5, 0.2); ctx.fillRect(hx - 4, hy - 2, 8, 3);
  }
  if (dmg >= 3) {
    spot('head', 0.42, 0.53, 5, 'rgba(70,20,80,0.55)');
    for (let i = 0; i < 4; i++) { const [x, y] = H.regPx(REG.head, 0.4 + rng() * 0.2, 0.3 + rng() * 0.4); ctx.fillStyle = '#8a0f14'; ctx.fillRect(x, y, 1, 3 + rng() * 5); }
    for (const rn of ['torso', 'abdomen', 'upper', 'fore', 'thigh']) for (let i = 0; i < 3; i++) {
      const [x, y] = H.regPx(REG[rn], rng(), 0.2 + rng() * 0.7); ctx.fillStyle = i % 2 ? '#8a0f14' : '#b3121a'; ctx.fillRect(x, y, 1, 2 + rng() * 4);
    }
    // shredded hems
    for (const rn of ['torso', 'outer', 'skirt', 'calf']) {
      const R = REG[rn];
      for (let u = 0; u < R[2]; u += 3) { if (rng() < 0.5) { ctx.fillStyle = '#140c14'; ctx.fillRect(R[0] + u, R[1] + R[3] - 2 - (rng() * 6 | 0), 2, 8); } }
    }
  }
}

/* ============================================================ MODEL BUILD */
/**
 * Build a full fighter model.
 * returns { root, model, J, mat, omat, repaint(dmg), dangles[], dims, applyPose(arr), update(dt) }
 */
function buildFighterModel(specIn, colors, seed = 1, opts = {}) {
  const spec = normSpec(specIn);
  const C = Object.assign({}, DEFAULT_COLORS, colors || {});
  const D = bodyDims(spec);
  const canvas = makeCanvas(ATLAS_W, ATLAS_H), ctx = canvas.getContext('2d');
  paintAtlas(ctx, spec, C, 0, seed);
  const tex = canvasTex(canvas);
  const mat = psxMat({ map: tex, toon: 0.85, darken: 0 });
  const omat = outlineMat(opts.outline != null ? opts.outline : 0.016, '#0b0710');
  const root = new THREE.Group();
  const model = new THREE.Group();
  model.scale.setScalar(D.H);
  root.add(model);
  const J = {};
  const mk = (name, parent, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); o.rotation.order = 'YXZ'; parent.add(o); J[name] = o; return o; };
  mk('hips', model, 0, D.hipY, 0);
  mk('spine', J.hips, 0, 0.03, 0);
  mk('chest', J.spine, 0, D.abd, 0);
  mk('neck', J.chest, 0, D.chestH, -0.008);
  mk('head', J.neck, 0, D.neckH, 0.012);
  for (const s of [1, -1]) {
    const p = s > 0 ? 'l' : 'r';
    mk(p + 'Arm', J.chest, s * D.shW, D.chestH - 0.055, -0.01);
    mk(p + 'Fore', J[p + 'Arm'], 0, -D.upperArm, 0);
    mk(p + 'Hand', J[p + 'Fore'], 0, -D.forearm, 0);
    mk(p + 'Thigh', J.hips, s * D.hipW, -0.045, 0);
    mk(p + 'Shin', J[p + 'Thigh'], 0, -D.thigh, 0);
    mk(p + 'Foot', J[p + 'Shin'], 0, -D.shin, 0);
  }
  const meshes = [];
  const add = (parent, geo, o = {}) => {
    if (geo instanceof GB) geo = geo.build();
    const m = new THREE.Mesh(geo, mat);
    parent.add(m); meshes.push(m);
    if (o.pos) m.position.set(...o.pos);
    if (!o.noOutline) { const ol = new THREE.Mesh(geo, omat); m.add(ol); }
    return m;
  };
  const top = spec.top, outer = spec.outer, bottom = spec.bottom;
  const m = D.m;
  /* --- pelvis */
  const pantsK = { gipants: 1.25, hakama: 1.45, cargo: 1.18, jeans: 1.08, tights: 1.0, shorts: 1.12, trunks: 1.04, sweats: 1.16, baggy: 1.42, skirt: 1.04, camo: 1.18, ripped: 1.07 }[bottom] || 1;
  D.pantsK = pantsK;
  add(J.hips, ringStack([
    { y: -0.115, rx: 0.06, rz: 0.055 },
    { y: -0.07, rx: D.hipW + 0.075 * pantsK * 0.9, rz: 0.088 * pantsK * 0.95 },
    { y: -0.01, rx: D.waistW * 1.08 + 0.01, rz: D.waistD * 1.05 + D.belly * 0.5, rzb: D.waistD * 1.1 },
    { y: 0.06, rx: D.waistW * 1.02, rz: D.waistD + D.belly * 0.6, rzb: D.waistD },
  ], 8, REG.pelvis, { capStart: true }));
  /* --- abdomen */
  add(J.spine, ringStack([
    { y: -0.04, rx: D.waistW, rz: D.waistD + D.belly * 0.6, rzb: D.waistD },
    { y: D.abd * 0.5, rx: D.waistW * 1.0 + D.belly * 0.4, rz: D.waistD * 1.02 + D.belly * 1.5, rzb: D.waistD * 0.98 },
    { y: D.abd + 0.03, rx: D.chestW * 0.9, rz: D.chestD * 0.98 + D.belly * 0.6, rzb: D.chestD * 0.95 },
  ], 8, REG.abdomen));
  /* --- chest */
  add(J.chest, ringStack([
    { y: -0.035, rx: D.chestW * 0.88, rz: D.chestD * 0.95, rzb: D.chestD * 0.92 },
    { y: 0.07, rx: D.chestW * 0.98, rz: D.chestD * 1.05 + D.bust * 0.06, rzb: D.chestD * 1.0 },
    { y: 0.16, rx: D.chestW * 1.04, rz: D.chestD * 1.08 + D.bust * 0.05, rzb: D.chestD * 1.05 },
    { y: D.chestH - 0.03, rx: D.chestW * 1.02 + 0.01 * m, rz: D.chestD * 0.82, rzb: D.chestD * 0.9 },
    { y: D.chestH + 0.012, rx: D.neckR * 1.9 + 0.02 * (m - 1), rz: D.neckR * 1.4 },
  ], 8, REG.torso, { capEnd: true }));
  /* --- neck */
  add(J.neck, ringStack([
    { y: -0.02, rx: D.neckR * 1.15, rz: D.neckR * 1.1 },
    { y: D.neckH + 0.03, rx: D.neckR, rz: D.neckR * 0.95 },
  ], 6, REG.neck));
  /* --- head */
  const HD = headShape(spec, D);
  add(J.head, headGeo(HD, spec.headwear === 'luchamask'));
  /* --- arms */
  const sleeveK = { jacket: 1.18, coat: 1.18, track: 1.16, leather: 1.14, bomber: 1.24, varsity: 1.2, haori: 1.15, puffer: 1.1 }[outer] || { hoodie: 1.15, gi: 1.12, kimono: 1.12, turtleneck: 1.06, tshirt: 1.05, buttonup: 1.07 }[top] || 1;
  const foreSleeve = SLEEVED_OUTER.includes(outer) || top === 'hoodie' || top === 'turtleneck';
  for (const s of [1, -1]) {
    const p = s > 0 ? 'l' : 'r';
    const ru = D.rUp * sleeveK, rf = D.rFore * (foreSleeve ? (outer === 'bomber' ? 1.2 : 1.15) : 1);
    add(J[p + 'Arm'], ringStack([
      { y: 0.045, rx: ru * 0.55, rz: ru * 0.55 },
      { y: 0.0, rx: ru * 1.2, rz: ru * 1.12 },
      { y: -0.1, rx: ru * 1.05, rz: ru * 1.12, rzb: ru * 1.0 },
      { y: -D.upperArm, rx: D.rFore * 1.0, rz: D.rFore * 1.0 },
      { y: -D.upperArm - 0.03, rx: D.rFore * 0.6, rz: D.rFore * 0.6 },
    ], 7, REG.upper, { capStart: true, capEnd: true, vmap: v => clamp(v * 1.08 - 0.04, 0, 1) }));
    const wrapK = spec.hands === 'bracers' ? 1.25 : spec.hands === 'wraps' || spec.hands === 'tape' ? 1.06 : 1;
    add(J[p + 'Fore'], ringStack([
      { y: 0.028, rx: rf * 0.65, rz: rf * 0.65 },
      { y: 0.0, rx: rf * 1.02, rz: rf * 1.0 },
      { y: -0.08, rx: rf * 1.12, rz: rf * 1.08 },
      { y: -D.forearm + 0.02, rx: D.rFore * 0.74 * wrapK, rz: D.rFore * 0.8 * wrapK },
      { y: -D.forearm - 0.01, rx: D.rFore * 0.5, rz: D.rFore * 0.5 },
    ], 7, REG.fore, { capStart: true, capEnd: true }));
    // fist
    const hk = spec.hands === 'gloves' ? 1.15 : spec.hands === 'mma' || spec.hands === 'gauntlets' ? 1.08 : 1;
    add(J[p + 'Hand'], ringStack([
      { y: 0.012, rx: 0.026 * hk, rz: 0.034 * hk },
      { y: -0.03, rx: 0.036 * hk * m ** 0.3, rz: 0.048 * hk },
      { y: -0.075, rx: 0.038 * hk * m ** 0.3, rz: 0.046 * hk, z: 0.004 },
      { y: -0.1, rx: 0.03 * hk, rz: 0.036 * hk, z: 0.004 },
    ], 6, REG.hand, { capStart: true, capEnd: true, rot: Math.PI / 6 }));
    /* --- legs */
    const pk = pantsK;
    const shortLeg = bottom === 'shorts' || bottom === 'trunks' || bottom === 'skirt';
    add(J[p + 'Thigh'], ringStack([
      { y: 0.06, rx: D.rTh * 0.7 * pk, rz: D.rTh * 0.7 * pk },
      { y: 0.0, rx: D.rTh * 1.0 * pk, rz: D.rTh * 1.02 * pk },
      { y: -0.16, rx: D.rTh * 0.98 * pk * (shortLeg ? 1.1 : 1), rz: D.rTh * 1.04 * pk * (shortLeg ? 1.1 : 1) },
      { y: -D.thigh + 0.02, rx: D.rCalf * 1.05 * Math.max(1, pk * 0.98), rz: D.rCalf * 1.1 * Math.max(1, pk * 0.98) },
      { y: -D.thigh - 0.035, rx: D.rCalf * 0.7, rz: D.rCalf * 0.7 },
    ], 7, REG.thigh, { capStart: true, capEnd: true }));
    const flare = { gipants: 1.75, hakama: 2.1, cargo: 1.25, jeans: 1.15, baggy: 1.9, camo: 1.2, ripped: 1.12, sweats: 1.0 }[bottom] || 1;
    const bootK = { boots: 1.3, combat: 1.32, wrestling: 1.18, hightops: 1.22 }[spec.feet] || 1;
    add(J[p + 'Shin'], ringStack([
      { y: 0.03, rx: D.rCalf * 0.85 * Math.max(1, pk * 0.95), rz: D.rCalf * 0.85 * Math.max(1, pk * 0.95) },
      { y: -0.12, rx: D.rCalf * 1.05 * Math.max(1, pk * 1.05), rz: D.rCalf * 1.0 * Math.max(1, pk), rzb: D.rCalf * 1.25 * Math.max(1, pk) },
      { y: -D.shin + 0.08, rx: D.rCalf * 0.72 * Math.max(bootK, flare * 0.85), rz: D.rCalf * 0.72 * Math.max(bootK, flare * 0.85) },
      { y: -D.shin + 0.01, rx: D.rCalf * 0.62 * Math.max(bootK, flare), rz: D.rCalf * 0.65 * Math.max(bootK, flare) },
    ], 7, REG.calf, { capStart: true }));
    // foot (rectangular loft, forward along +Z)
    const fk = ['sneakers', 'boots', 'hightops', 'wrestling', 'combat'].includes(spec.feet) ? 1.15 : 1;
    add(J[p + 'Foot'], boxLoft([
      { z: -0.05, x0: -0.036 * fk, x1: 0.036 * fk, y0: -D.ankle, y1: -0.005 },
      { z: 0.03, x0: -0.045 * fk, x1: 0.045 * fk, y0: -D.ankle, y1: 0.005 },
      { z: 0.115, x0: -0.045 * fk, x1: 0.042 * fk, y0: -D.ankle, y1: -0.035 },
      { z: 0.17 * fk, x0: -0.035 * fk, x1: 0.03 * fk, y0: -D.ankle, y1: -0.055 },
    ], REG.foot));
  }

  /* ---------------- hair, headwear, clothing extras, accessories */
  const dangles = [];
  const extras = buildExtras(spec, C, D, HD, J, add, dangles, seed);

  /* ---------------- pose application */
  const hipBase = new THREE.Vector3(0, D.hipY, 0);
  const applyPose = (P) => {
    for (let j = 0; j < JOINTS.length; j++) {
      const o = J[JOINTS[j]];
      o.rotation.set(P[j * 3] * DEG, P[j * 3 + 1] * DEG, P[j * 3 + 2] * DEG);
    }
    const r = JOINTS.length * 3;
    J.hips.position.set(hipBase.x + P[r], hipBase.y + P[r + 1], hipBase.z + P[r + 2]);
  };
  let curDmg = 0;
  const repaint = (dmg) => { if (dmg === curDmg) return; curDmg = dmg; paintAtlas(ctx, spec, C, dmg, seed); tex.needsUpdate = true; };
  const setFlash = (r, g, b) => { mat.uniforms.uFlash.value.set(r, g, b); omat.uniforms.uFlash.value.set(r, g, b); };
  const setOpacity = (a) => { /* used for afterimages via clones */ };
  return { root, model, J, mat, omat, tex, canvas, dims: D, spec, colors: C, dangles, applyPose, repaint, setFlash, meshes, seed,
    get damage() { return curDmg; } };
}

/* ---------------------------------------------------------------- head */
function headShape(spec, D) {
  const hd = D.hd;
  const f = spec.face;
  const H = { cy: 0.125 * hd, ry: 0.128 * hd, rx: 0.098 * hd, rzF: 0.108 * hd, rzB: 0.118 * hd, z: 0.012, jaw: 0.74, chin: 0.012, nose: 0.012 };
  if (f === 'sharp') { H.jaw = 0.6; H.chin = 0.02; H.rx *= 0.96; }
  if (f === 'round') { H.jaw = 0.9; H.rx *= 1.06; H.chin = 0.004; }
  if (f === 'square') { H.jaw = 0.98; H.rx *= 1.04; H.chin = 0.008; }
  if (f === 'long') { H.ry *= 1.1; H.jaw = 0.7; H.chin = 0.016; }
  if (spec.body.build === 'heavy' || spec.body.build === 'giant') { H.jaw = Math.max(H.jaw, 0.88); }
  return H;
}
function headPoint(H, a, t, k = 1) {
  const phi = -Math.PI / 2 + t * Math.PI;
  let r = Math.cos(phi);
  const y = H.cy + Math.sin(phi) * H.ry;
  const jf = t < 0.5 ? lerp(H.jaw, 1, smooth(clamp(t / 0.5, 0, 1))) : 1;
  const s = Math.sin(a), c = Math.cos(a);
  let x = s * r * H.rx * jf * k;
  let z = c * r * (c > 0 ? H.rzF : H.rzB) * (t < 0.5 ? lerp(0.85, 1, t / 0.5) : 1) * k;
  if (c > 0 && t < 0.4) z += H.chin * Math.pow(1 - t / 0.4, 1.5) * c * c * k;
  if (Math.abs(a) < 0.3 && t > 0.33 && t < 0.52) z += H.nose * (1 - Math.abs(a) / 0.3) * Math.sin((t - 0.33) / 0.19 * Math.PI) * k;
  return new THREE.Vector3(x, H.cy + (y - H.cy) * k, z + H.z);
}
function headGeo(H, noEars) {
  const g = new GB();
  const segs = 12, rings = 9, rows = [];
  const tA = 0.06;
  for (let i = 0; i <= rings; i++) {
    const t = lerp(tA, 1, i / rings), row = [];
    for (let j = 0; j <= segs; j++) {
      const a = -Math.PI + j / segs * TAU;
      const p = i === rings ? new THREE.Vector3(0, H.cy + H.ry, H.z - 0.005) : headPoint(H, a, t);
      row.push(g.v(p.x, p.y, p.z, uvOf(REG.head, j / segs, t)));
    }
    rows.push(row);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) g.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
  const c = g.v(0, headPoint(H, 0, tA).y - 0.01, H.z, uvOf(REG.neck, 0.5, 0.5));
  for (let j = 0; j < segs; j++) g.tri(c, rows[0][j + 1], rows[0][j]);
  // ears (a full lucha hood covers them)
  if (!noEars) for (const s of [-1, 1]) {
    const p = headPoint(H, s * Math.PI / 2, 0.5);
    const e = ringStack([{ y: -0.025, rx: 0.008, rz: 0.014 }, { y: 0.0, rx: 0.012, rz: 0.02 }, { y: 0.025, rx: 0.008, rz: 0.014 }], 4, REG.neck, { capStart: true, capEnd: true });
    g.merge(e, new THREE.Matrix4().makeTranslation(p.x + s * 0.004, p.y, p.z - 0.008));
  }
  return g.build();
}

/* ---------------------------------------------------------------- extras */
function buildExtras(spec, C, D, HD, J, add, dangles, seed) {
  const rng = RNG(seed * 13 + 5);
  const style = spec.hair;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  /** dangling chain attached to joint; segments built along -Y */
  const chain = (parent, pos, restDir, n, len, w0, w1, reg, o = {}) => {
    const segs = [];
    let par = parent;
    const anchor = new THREE.Object3D(); anchor.position.set(...pos); parent.add(anchor);
    const q0 = new THREE.Quaternion().setFromUnitVectors(V3(0, -1, 0), V3(...restDir).normalize());
    anchor.quaternion.copy(q0);
    par = anchor;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Object3D(); if (i > 0) s.position.set(0, -len, 0); par.add(s);
      const wa = lerp(w0, w1, i / n), wb = lerp(w0, w1, (i + 1) / n);
      const shape = o.shape || 'tube';
      let geo;
      const vm = v => lerp(1 - (i + 1) / n, 1 - i / n, v);
      const last = i === n - 1;
      if (shape === 'flat') geo = ringStack([{ y: 0.004, rx: wa, rz: wa * 0.28 }, { y: -len - 0.004, rx: wb, rz: wb * 0.28 }], 4, reg, { capStart: true, capEnd: true, rot: Math.PI / 4, vmap: vm });
      else if (shape === 'braid') { // two interleaved, tilted lobes per segment = plait
        const g = new GB();
        for (const sd of [-1, 1]) { const lobe = new GB(); sphereGeo(lobe, V3(0, 0, 0), wa * 0.8, reg, 6, 4, len / wa * 0.42, 0.8); g.merge(lobe, new THREE.Matrix4().makeRotationZ(sd * 0.45).setPosition(sd * wa * 0.28, -len * (sd < 0 ? 0.3 : 0.72), 0)); }
        geo = g.build();
      } else if (shape === 'tail') { // clump of three tapered diamond locks
        const g = new GB(), tip = last ? 0.25 : 1;
        for (let c = 0; c < 3; c++) {
          const ang = c / 3 * TAU + i * 0.7, ox = Math.cos(ang) * wa * 0.42, oz = Math.sin(ang) * wa * 0.42, ox2 = Math.cos(ang) * wb * 0.42, oz2 = Math.sin(ang) * wb * 0.42;
          ringStack([{ y: 0.008, rx: wa * 0.62, rz: wa * 0.5, x: ox, z: oz }, { y: -len * 0.5, rx: (wa + wb) * 0.36, rz: (wa + wb) * 0.3, x: (ox + ox2) / 2, z: (oz + oz2) / 2 }, { y: -len - 0.008, rx: wb * 0.62 * tip, rz: wb * 0.5 * tip, x: ox2 * tip, z: oz2 * tip }], 4, reg, { gb: g, capStart: true, capEnd: true, rot: Math.PI / 4 + c, vmap: vm });
        }
        geo = g.build();
      } else if (shape === 'panel') { // thick cloth panel bowed outward (coats, capes, skirts, shirt tails)
        const g = new GB(), out = o.out || [0, 1], ol = Math.hypot(out[0], out[1]) || 1, ox = out[0] / ol, oz = out[1] / ol;
        const sx = oz, sz = -ox, bow = o.bow != null ? o.bow : 0.22;
        clothSlab(g, (u, v) => { const w = lerp(wa, wb, v), x = (u * 2 - 1) * w, b = (1 - (u * 2 - 1) ** 2) * w * bow; return V3(sx * x + ox * b, lerp(0.006, -len - 0.004, v), sz * x + oz * b); }, 4, 1, o.thick || 0.01, reg, () => V3(ox, 0, oz), { uvV: v => lerp(1 - i / n, 1 - (i + 1) / n, v) });
        geo = g.build();
      } else if (shape === 'curtain') { // wide panel of side-by-side flat locks, curved around the back
        const g = new GB(), k = 5, tipK = last && !o.blunt ? 0.2 : 1;
        for (let c = 0; c < k; c++) {
          const u = (c / (k - 1)) * 2 - 1, wx = wa / k * 1.25, wx2 = wb / k * 1.25 * tipK;
          const xa = u * wa * 0.8, xb = u * wb * 0.8, za = u * u * wa * 0.35, zb = u * u * wb * 0.35;
          ringStack([{ y: 0.006, rx: wx, rz: wx * 0.5, x: xa, z: za }, { y: -len * 0.55, rx: (wx + wx2) * 0.55, rz: (wx + wx2) * 0.28, x: (xa + xb) / 2, z: (za + zb) / 2 }, { y: -len - 0.006 - (last ? Math.abs(u) * -0.01 : 0), rx: wx2, rz: wx2 * 0.5, x: xb, z: zb }], 4, reg, { gb: g, capStart: true, capEnd: true, rot: Math.PI / 4, vmap: vm });
        }
        geo = g.build();
      }
      else geo = ringStack([{ y: 0.006, rx: wa, rz: wa * (o.flatZ || 1) }, { y: -len * 0.5, rx: (wa + wb) * 0.55, rz: (wa + wb) * 0.55 * (o.flatZ || 1) }, { y: -len - 0.006, rx: wb, rz: wb * (o.flatZ || 1) }], o.sides || 5, reg, { capStart: true, capEnd: true, vmap: vm });
      add(s, geo);
      segs.push(s); par = s;
    }
    dangles.push({ anchor, segs, len, n, stiff: o.stiff != null ? o.stiff : 0.12, damp: o.damp != null ? o.damp : 0.9, grav: o.grav != null ? o.grav : 0.0016, pts: null, prev: null, restDir: V3(...restDir).normalize(), collide: o.collide });
    return segs;
  };

  /* ---------- hair + headwear (02b_hair.js) */
  buildHair(spec, C, D, HD, J, add, chain, seed);

  /* ---------- clothing silhouette, belts, gear, accessories (02c_cloth.js) */
  buildClothes(spec, C, D, HD, J, add, chain, seed);
  return {};
}

/* ------------------------------------------------- dangle simulation */
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m3 = new THREE.Matrix3(), _m4 = new THREE.Matrix4(), _DOWN = new THREE.Vector3(0, -1, 0);
function resetDangles(fm) { for (const d of fm.dangles) d.pts = null; }
/** Simulate verlet chains in world space and orient each segment toward its successor. */
function updateDangles(fm, headCenterWorld) {
  const scale = fm.dims.H;
  for (const d of fm.dangles) {
    d.anchor.updateWorldMatrix(true, false);
    const aw = d.anchor.matrixWorld;
    const L = d.len * scale * Math.abs(fm.root.scale.y || 1);
    const p0 = new THREE.Vector3().setFromMatrixPosition(aw);
    // rest direction in world (anchor's -Y)
    const rest = _v1.set(0, -1, 0).transformDirection(aw);
    if (!d.pts) {
      d.pts = []; d.prev = [];
      for (let i = 0; i <= d.n; i++) { const p = p0.clone().addScaledVector(rest, L * i); d.pts.push(p); d.prev.push(p.clone()); }
    }
    d.pts[0].copy(p0); d.prev[0].copy(p0);
    for (let i = 1; i <= d.n; i++) {
      const p = d.pts[i], pr = d.prev[i];
      const vx = (p.x - pr.x) * d.damp, vy = (p.y - pr.y) * d.damp, vz = (p.z - pr.z) * d.damp;
      pr.copy(p);
      const target = _v2.copy(p0).addScaledVector(rest, L * i);
      p.x += vx + (target.x - p.x) * d.stiff;
      p.y += vy + (target.y - p.y) * d.stiff - d.grav * scale;
      p.z += vz + (target.z - p.z) * d.stiff;
      if (d.collide && headCenterWorld) { // keep long hair out of the skull/back
        const dx = p.x - headCenterWorld.x, dy = p.y - headCenterWorld.y, dz = p.z - headCenterWorld.z, r = 0.14 * scale;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < r && dist > 1e-5) { p.x = headCenterWorld.x + dx / dist * r; p.y = headCenterWorld.y + dy / dist * r; p.z = headCenterWorld.z + dz / dist * r; }
      }
      // length constraint
      const a = d.pts[i - 1];
      const ex = p.x - a.x, ey = p.y - a.y, ez = p.z - a.z, el = Math.hypot(ex, ey, ez) || 1;
      p.x = a.x + ex / el * L; p.y = a.y + ey / el * L; p.z = a.z + ez / el * L;
    }
    // orient segments
    for (let i = 0; i < d.n; i++) {
      const seg = d.segs[i];
      seg.parent.updateWorldMatrix(true, false);
      const dirW = _v1.copy(d.pts[i + 1]).sub(d.pts[i]);
      if (dirW.lengthSq() < 1e-10) continue;
      _m4.copy(seg.parent.matrixWorld).invert();
      _m3.setFromMatrix4(_m4);
      dirW.applyMatrix3(_m3).normalize();
      seg.quaternion.setFromUnitVectors(_DOWN, dirW);
      seg.updateMatrixWorld(true);
    }
  }
}

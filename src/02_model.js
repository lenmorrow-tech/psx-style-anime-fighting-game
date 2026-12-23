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
  build: ['slim', 'athletic', 'toned', 'muscular', 'heavy', 'giant'],
  face: ['oval', 'sharp', 'round', 'square', 'long', 'heart', 'diamond', 'vline', 'wide', 'chiseled', 'soft', 'gaunt', 'pear', 'boxy', 'warrior'],
  eyes: ['fierce', 'round', 'narrow', 'sleepy', 'glowing', 'cold', 'sharp', 'droopy', 'wide', 'hooded', 'cat', 'sparkle', 'beady', 'tired', 'stern', 'demon'],
  brows: ['thick', 'thin', 'angry', 'none', 'arched', 'bushy', 'slit', 'straight', 'worried', 'heavy'],
  mouth: ['neutral', 'smirk', 'frown', 'fangs', 'grin', 'gritted', 'pout', 'open', 'smile', 'snarl', 'tongue', 'stern', 'ragefangs'],
  scar: ['none', 'eye', 'cheek', 'nose', 'cross', 'stitches', 'slash'],
  facialHair: ['none', 'stubble', 'goatee', 'beard', 'mustache'],
  facePaint: ['none', 'warpaint', 'tiger', 'tears', 'kabuki', 'eyeblack', 'calavera', 'cracks'],
  hair: ['spiky', 'swept', 'ponytail', 'braid', 'twintails', 'mohawk', 'dreads', 'afro', 'bun', 'buzz', 'bald', 'long', 'slick', 'mane',
    'undercut', 'fauxhawk', 'pompadour', 'cornrows', 'topknot', 'spacebuns', 'bob', 'hime', 'wolf', 'curtains', 'messy', 'crop', 'shaggy', 'hightop',
    'sidepart', 'pixie', 'sidetail', 'twists', 'fringe', 'wild', 'tousled', 'demonmane', 'risingmane'],
  headwear: ['none', 'headband', 'bandana', 'capback', 'snapback', 'beanie', 'durag', 'hood', 'shades', 'goggles', 'mask', 'luchamask', 'bucket', 'flatcap', 'hardhat', 'horns'],
  weapon: ['none', 'sticks', 'cane'],
  top: ['none', 'gi', 'torngi', 'sleevelessgi', 'rolledgi', 'tank', 'tshirt', 'crop', 'bandage', 'hoodie', 'sportsbra', 'jersey', 'turtleneck', 'buttonup', 'qipao', 'mesh', 'harness', 'kimono', 'flannel', 'sweater'],
  outer: ['none', 'jacket', 'vest', 'coat', 'track', 'bomber', 'leather', 'varsity', 'haori', 'puffer', 'cape', 'denim', 'gakuran', 'parka', 'windbreaker'],
  bottom: ['gipants', 'kenpo', 'hakama', 'cargo', 'shorts', 'tights', 'jeans', 'trunks', 'tattered', 'fightshorts', 'sweats', 'baggy', 'skirt', 'camo', 'ripped', 'trackpants', 'leatherpants', 'plaidskirt'],
  belt: ['none', 'blackbelt', 'sash', 'leather', 'champ', 'rope', 'utility', 'chainbelt', 'mawashi'],
  hands: ['none', 'wraps', 'gloves', 'fingerless', 'bracers', 'mma', 'tape', 'claws', 'gauntlets', 'boxing', 'shackles'],
  feet: ['barefoot', 'tape', 'sneakers', 'boots', 'sandals', 'tabi', 'hightops', 'combat', 'wrestling', 'geta', 'zori', 'shinwraps', 'slides', 'skate'],
  acc: ['none', 'scarf', 'necklace', 'beads', 'shoulderpad', 'armband', 'chain', 'headphones', 'dogtags', 'earrings', 'tattoo', 'spikecollar', 'veins', 'kanji'],
};
const SKIN_TONES = [
  // natural, light -> dark
  '#ffe8d6', '#ffe0c4', '#f6cfa8', '#f0c49a', '#eab98e', '#e8a878', '#e0ad80', '#d9a173', '#d4935c', '#cf9566', '#c89a68', '#c68a5c', '#c97f4a', '#b5844f',
  '#b07247', '#b5653a', '#a06640', '#93593a', '#8f4f2a', '#7a4730', '#6e3a1f', '#6a3c28', '#5f3724', '#542a16', '#4a2a1c', '#3b1d10', '#3a2016', '#2a140c',
  // the 16 x 6 palette, row by row as given: deep earth, reds and golds, dusty and soft, pinks, lilacs and sky, rose, violet and blue, dusk shades
  '#320404', '#360e17', '#531717', '#682618', '#753915', '#77541e', '#7e6b30', '#7f7424', '#807e33', '#6f793d', '#556e2d', '#3a6025', '#24501f', '#1b3c21', '#18291f', '#091c18',
  '#651009', '#691f2e', '#a63030', '#ce4a33', '#e87330', '#eca740', '#f9d65e', '#fbe64d', '#fffb66', '#dbf079', '#a9da5d', '#75bd4d', '#4a9e40', '#397744', '#30513c', '#153a32',
  '#af8181', '#b38b96', '#cf9395', '#e4a294', '#f3b68a', '#f5d394', '#fceaaa', '#fcf38e', '#fffcab', '#edf7b8', '#d3eca8', '#b6de9f', '#99ce9a', '#97bba1', '#96a79d', '#869b96',
  '#f6c0ce', '#fadce4', '#f7ddf6', '#eec2f3', '#d9b5e3', '#c4a7d3', '#af9ac3', '#9c8eb2', '#9480b5', '#8da3c8', '#95b6d5', '#9cc8e5', '#bcd5eb', '#d6e8f6', '#c3edfd', '#7f85f7',
  '#ee869f', '#f5bdca', '#eebdec', '#df8ae8', '#b66dc7', '#8a53a7', '#623786', '#3a1e68', '#2e0470', '#254c91', '#376eae', '#4a92cd', '#7fabd8', '#abd5eb', '#8fdefc', '#0209f5',
  '#78424f', '#7b5e63', '#785e77', '#704475', '#5a3664', '#452854', '#301b44', '#1f0f34', '#150038', '#112548', '#1a3757', '#244966', '#3f556c', '#576977', '#476e7d', '#01067b',
  // bold fantasy
  '#1e4fd0', '#0f7a8a', '#1f9a4a', '#c0182a', '#6a1fb0', '#3a3a46', '#d4a017',
  '#d8c0e8', '#9fb7c9', '#a8d8a8', '#e89a9a', '#8a8a96', '#c8e8f0'];
const NATURAL_SKIN = 28;

const DEFAULT_SPEC = {
  body: { height: 1, build: 'athletic', shoulders: 1, waist: 1, legs: 1, head: 1, arms: 1, bust: 0, neck: 1, neckLen: 1, hand: 1 },
  face: 'oval', eyes: 'fierce', brows: 'thick', mouth: 'neutral', scar: 'none', facialHair: 'none', facePaint: 'none',
  hair: 'spiky', headwear: 'none', top: 'gi', outer: 'none', bottom: 'gipants', belt: 'blackbelt', hands: 'wraps',
  feet: 'barefoot', acc1: 'none', acc2: 'none', weapon: 'none',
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
const ATLAS = 256, ATLAS_W = 256, ATLAS_H = 352;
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
  // second extension strip (y 320..352): hand-held weapons
  weapon: [0, 320, 64, 32], weapon2: [64, 320, 32, 32],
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
      const rxs = opt.side && r.rxo != null && s * opt.side > 0 ? r.rxo : r.rx;   // outer-side x radius (deltoid, forearm bulge)
      const jag = r.jag ? (j % segs === 0 ? 0 : (rng() - 0.3) * r.jag) : 0;
      const vy = (r.y - ymin) / ((ymax - ymin) || 1);
      const pl = r.pl ? (j % 2 ? 1 - r.pl : 1 + r.pl * 0.25) : 1;   // knife pleats: alternate ridge / valley verts
      let px = (r.x || 0) + s * rxs * pl, py = r.y - Math.abs(jag), pz = (r.z || 0) + c * rz * pl;
      if (opt.sculpt) [px, py, pz] = opt.sculpt(px, py, pz);   // muscle relief etc.
      row.push(g.v(px, py, pz, uvOf(reg, lerp(u0, u1, j / segs), opt.vmap ? opt.vmap(vy) : vy)));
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
/** Foot loft: like boxLoft but each section is a chamfered octagon, so heel, instep and toes read round.
    Same UV layout as boxLoft (u: bottom, +x side, top, -x side; v: heel -> toe by z). Sections take c (top chamfer). */
function footLoft(secs, reg) {
  const g = new GB(), z0 = secs[0].z, z1 = secs[secs.length - 1].z;
  const U = [0, 0.22, 0.27, 0.46, 0.52, 0.73, 0.79, 0.97, 1];
  const rows = secs.map(s => {
    const v = (s.z - z0) / (z1 - z0), ct = s.c || 0.01, cb = Math.min(0.006, (s.y1 - s.y0) * 0.2);
    const pts = [[s.x0 + cb, s.y0], [s.x1 - cb, s.y0], [s.x1, s.y0 + cb], [s.x1, s.y1 - ct], [s.x1 - ct, s.y1], [s.x0 + ct, s.y1], [s.x0, s.y1 - ct], [s.x0, s.y0 + cb], [s.x0 + cb, s.y0]];
    return pts.map((p, k) => g.v(p[0], p[1], s.z, uvOf(reg, U[k], v)));
  });
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < 8; k++) g.quad(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]);
  const fan = (row, s, flip, v) => {
    const c = g.v((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z, uvOf(reg, 0.62, v));
    for (let k = 0; k < 8; k++) { if (flip) g.tri(row[k], row[k + 1], c); else g.tri(row[k + 1], row[k], c); }
  };
  fan(rows[0], secs[0], false, 0.02); fan(rows[rows.length - 1], secs[secs.length - 1], true, 0.98);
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
/** capped, tapered rod from a to b (a rattan stick, a cane) */
function rodGeo(g, a, b, r0, r1, reg, segs = 6) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length();
  const R = [{ y: 0, rx: 1e-4, rz: 1e-4 }, { y: 0.003, rx: r0, rz: r0 }, { y: len - 0.003, rx: r1, rz: r1 }, { y: len, rx: 1e-4, rz: 1e-4 }];
  const rod = ringStack(R, segs, reg, {});
  const m = new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
  g.merge(rod, m);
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
  const build = { slim: [0.86, 0.94, 0.9, 0], athletic: [1, 1, 1, 0], toned: [1.1, 1.05, 1.0, 0], muscular: [1.22, 1.1, 1.02, 0], heavy: [1.32, 1.16, 1.3, 0.05], giant: [1.42, 1.24, 1.15, 0.02] }[b.build] || [1, 1, 1, 0];
  const [m, sh, w, belly] = build;
  const lg = b.legs || 1, hd = b.head || 1, armsK = b.arms || 1, nk = b.neck || 1, nl = b.neckLen || 1;
  const D = {
    H: (b.height || 1) * (b.build === 'giant' ? 1.12 : 1),
    m, belly, bust: b.bust || 0,
    thigh: 0.43 * lg, shin: 0.42 * lg, ankle: 0.075,
    hipW: 0.088 * (w * 0.5 + 0.5) * (b.bust ? 1.06 : 1),
    abd: 0.2, chestH: 0.27, neckH: 0.075 * nl, hd, handK: clamp(b.hand || 1, 0.8, 1.5),
    shW: 0.185 * sh * (b.shoulders || 1) * (b.bust ? 0.93 : 1),
    upperArm: 0.285, forearm: 0.25,
    rUp: 0.05 * m * armsK, rFore: 0.044 * m * armsK, rTh: 0.083 * (m * 0.6 + 0.4), rCalf: 0.056 * (m * 0.6 + 0.4),
    chestW: 0.16 * sh * (b.shoulders || 1) * (b.bust ? 0.92 : 1), chestD: 0.1 * (m * 0.5 + 0.5),
    waistW: 0.122 * w * (b.waist || 1), waistD: 0.09 * w * (b.waist || 1),
    neckR: 0.042 * (m * 0.5 + 0.5) * nk,
  };
  D.hipY = D.thigh + D.shin + D.ankle;
  D.height = D.hipY + 0.03 + D.abd + D.chestH + D.neckH + 0.27 * hd;
  return D;
}

/** The chest ring profile (chest-joint space). Extra rings between the old five keep the same silhouette
 *  when nothing is sculpted; the trapezius ring rounds the slope from the neck to the shoulders. */
function chestRings(D) {
  const W = D.chestW, Dd = D.chestD, m = D.m, H = D.chestH, b = D.bust;
  const k = D.bust ? 0 : (D.torsoK || 0);
  const top = { y: H + 0.012, rx: D.neckR * 1.9 + 0.02 * (m - 1), rz: D.neckR * 1.4 };
  const R = [
    { y: -0.035, rx: W * 0.88, rz: Dd * 0.95, rzb: Dd * 0.92 },
    { y: 0.07, rx: W * 0.98, rz: Dd * 1.05 + b * 0.06, rzb: Dd * 1.0 },
    { y: 0.16, rx: W * 1.04, rz: Dd * 1.08 + b * 0.05, rzb: Dd * 1.05 },
    { y: H - 0.03, rx: W * 1.02 + 0.01 * m, rz: Dd * 0.82, rzb: Dd * 0.9 },
  ];
  const at = y => { // linear in y between the key rings
    for (let i = 1; i < R.length; i++) if (y <= R[i].y) { const a = R[i - 1], c = R[i], t = (y - a.y) / (c.y - a.y); return { y, rx: lerp(a.rx, c.rx, t), rz: lerp(a.rz, c.rz, t), rzb: lerp(a.rzb, c.rzb, t) }; }
    return Object.assign({}, R[R.length - 1], { y });
  };
  const L = R[R.length - 1];
  return [R[0], at(0.02), R[1], at(0.115), R[2], at(0.2), L,
    { y: lerp(L.y, top.y, 0.55) + 0.004 * k, rx: lerp(L.rx, top.rx, 0.5) + 0.01 * k, rz: lerp(L.rz, top.rz, 0.55), rzb: lerp(L.rzb, top.rz, 0.45) + 0.012 * k },   // trapezius
    top];
}
/** Muscle relief for the chest ring stack (chest-joint space): pecs with a sharp underside and a sternum groove,
 *  lats flaring under the armpits, shoulder blades and a spine groove at the back. k = 0 leaves it smooth. */
function chestSculpt(D, k) {
  if (!(k > 0)) return null;
  const W = D.chestW, H = D.chestH, pec = D.bust ? 0 : 1;
  return (x, y, z) => {
    const ax = Math.abs(x) / W, sx = x < 0 ? -1 : 1;
    let dx = 0, dz = 0;
    if (z > 0) {
      const shelf = 0.11 + 0.04 * ax * ax;                                      // under-pec line rises toward the armpit (painted to match)
      const up = clamp((y - shelf + 0.014) / 0.028, 0, 1);
      const fall = 1 - clamp((y - 0.17) / (H - 0.17), 0, 1);                    // flattens into the collarbone
      dz += 0.026 * k * pec * hB(ax, 0.42, 0.52) * up * (0.3 + 0.7 * fall);
      dz -= 0.007 * k * pec * hB(ax, 0, 0.14) * clamp((y - 0.03) / 0.05, 0, 1) * (1 - clamp((y - H + 0.06) / 0.05, 0, 1));   // sternum
    } else {
      dz -= 0.016 * k * hB(ax, 0.46, 0.42) * hB(y, 0.15, 0.11);                  // shoulder blades
      dz += 0.007 * k * hB(ax, 0, 0.16) * hB(y, 0.08, 0.2);                       // spine groove
    }
    dx += sx * W * 0.13 * k * hB(ax, 1.0, 0.45) * hB(y, 0.1, 0.13);              // lats
    return [x + dx, y, z + dz];
  };
}
/** Abdomen: the two columns of the six-pack stand slightly proud, obliques pulled in a touch at the waist. */
function absSculpt(D, k) {
  if (!(k > 0)) return null;
  const W = D.waistW;
  return (x, y, z) => {
    const ax = Math.abs(x) / W;
    let dz = 0, dx = 0;
    if (z > 0) dz += 0.008 * k * hB(ax, 0.22, 0.3) * hB(y, 0.09, 0.15) - 0.004 * k * hB(ax, 0, 0.12) * hB(y, 0.1, 0.16);
    dx -= (x < 0 ? -1 : 1) * W * 0.05 * k * hB(ax, 1, 0.5) * hB(y, 0.02, 0.08);   // a leaner waist above the hips
    return [x + dx, y, z + dz];
  };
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
    // limbs skip the dark band along their lower edge: on legs and arms it sat right on the knee, ankle, elbow and wrist and read as a seam
    const limb = reg === REG.thigh || reg === REG.calf || reg === REG.upper || reg === REG.fore || reg === REG.hand || reg === REG.foot;
    fill(reg, skinCol); cel(reg, skinCol, 0.28, o.under != null ? o.under : limb ? 0 : 0.12);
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
  const veins = (R, u0, v0, s = 1, n = 3) => { // glowing fissures in the skin, like cracks in cooling rock with light behind them
    const vr = RNG(seed + R[0] * 3 + R[1] * 7 + Math.round(u0 * 100)), g = C.glow || '#3a9aff', core = shade(g, 0.4);
    for (let k = 0; k < n; k++) {
      let u = u0 + vr.range(-0.1, 0.1) * s, v = v0 + vr.range(-0.12, 0.12);
      const pts = [[u, v]];
      for (let i = 0; i < 5; i++) { u = clamp(u + vr.range(-0.08, 0.08) * s, 0.02, 0.98); v = clamp(v + (k % 2 ? 1 : -1) * vr.range(0.05, 0.11) * s, 0.02, 0.98); pts.push([u, v]); }
      line(R, pts, rgba(g, 0.4), 3); line(R, pts, core, 1);
      const b = pts[2], e = [clamp(b[0] + vr.range(-0.14, 0.14) * s, 0, 1), clamp(b[1] + vr.range(-0.1, 0.1), 0, 1)];   // a short side branch
      line(R, [b, e], rgba(g, 0.35), 2); line(R, [b, e], core, 1);
    }
  };
  /* ---------------- fabric painters: every material gets its own surface cue */
  const celOver = (R, a = 0.3) => { // translucent cel pass that keeps a printed pattern visible
    rect(R, 0, 0, 0.2, 1, rgba('#1c0e34', a)); rect(R, 0.8, 0, 1, 1, rgba('#1c0e34', a));
    rect(R, 0.2, 0, 0.8, 0.15, rgba('#1c0e34', a * 0.6));
    rect(R, 0.42, 0.55, 0.58, 1, rgba('#ffffff', 0.07));
  };
  const foldsOver = (R, n = 4, a = 0.35) => { const fr = RNG(seed + R[0] * 7 + R[1] + 1); for (let i = 0; i < n; i++) { const u = 0.1 + fr() * 0.8, v0 = fr() * 0.4, len = 0.25 + fr() * 0.5, dx = fr.range(-0.12, 0.12); line(R, [[u, v0], [u + dx, v0 + len]], rgba('#140a24', a), 1); line(R, [[u + 0.03, v0], [u + dx + 0.03, v0 + len]], rgba('#ffffff', a * 0.4), 1); } };
  /** crisp pixel polyline in (u,v); gap 2 = running stitch, gap 1 = solid seam */
  const stitch = (R, pts, col, gap = 2) => {
    ctx.fillStyle = col;
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, y0] = regPx(R, pts[k][0], pts[k][1]), [x1, y1] = regPx(R, pts[k + 1][0], pts[k + 1][1]);
      const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i += gap) ctx.fillRect(clamp(Math.floor(lerp(x0, x1, i / n)), R[0], R[0] + R[2] - 1), clamp(Math.floor(lerp(y0, y1, i / n)), R[1], R[1] + R[3] - 1), 1, 1);
    }
  };
  const seamL = (R, pts, col) => stitch(R, pts, col, 1);
  const twill = (R, col, a = 0.4, step = 3, off = 0) => { ctx.fillStyle = rgba(col, a); for (let y = R[1]; y < R[1] + R[3]; y++) for (let x = R[0] + ((y + off) % step); x < R[0] + R[2]; x += step) ctx.fillRect(x, y, 1, 1); };
  const heather = (R, base, n = 0.16, k = 0.18) => { // marled knit / wool speckle
    const hr = RNG(seed + R[0] * 5 + R[1] * 3 + 11), lt = shade(base, k), dk = celShadow(base, k * 1.4), N = R[2] * R[3] * n;
    for (let i = 0; i < N; i++) { ctx.fillStyle = hr() < 0.5 ? lt : dk; ctx.fillRect(R[0] + Math.floor(hr() * R[2]), R[1] + Math.floor(hr() * R[3]), hr() < 0.3 ? 2 : 1, 1); }
  };
  const ribs = (R, base, v0 = 0, v1 = 1, step = 2, a = 0.6, u0 = 0, u1 = 1) => { // vertical knit ribs
    const [xa, ya] = regPx(R, u0, v1), [xb, yb] = regPx(R, u1, v0), y0 = Math.floor(ya), h = Math.max(1, Math.round(yb - ya));
    ctx.fillStyle = rgba(celShadow(base, 0.4), a); for (let x = Math.floor(xa); x < Math.ceil(xb); x += step) ctx.fillRect(x, y0, 1, h);
  };
  const sheen = (R, base, o = {}) => { // glossy leather / nylon / latex: hard highlight streaks + creases
    const sr = RNG(seed + R[0] * 17 + R[1] * 5), k = o.k || 0.5, hi = shade(base, k), mid = shade(base, k * 0.45);
    for (const u of (o.us || [0.36, 0.6])) {
      const v0 = (o.v0 != null ? o.v0 : 0.08) + sr() * 0.08, v1 = (o.v1 != null ? o.v1 : 0.92) - sr() * 0.08, wob = sr() * 0.03;
      stitch(R, [[u - 0.025, v0], [u - 0.035 + wob, (v0 + v1) / 2], [u - 0.025, v1]], mid, 1);
      stitch(R, [[u, v0 + 0.05], [u - 0.01 + wob, (v0 + v1) / 2], [u, v1 - 0.05]], hi, 1);
    }
    const c0 = o.cv0 != null ? o.cv0 : 0.1, c1 = o.cv1 != null ? o.cv1 : 0.9;
    for (let i = 0; i < (o.creases || 0); i++) { const u = 0.3 + sr() * 0.4, v = c0 + sr() * (c1 - c0), w = 0.08 + sr() * 0.08; stitch(R, [[u - w, v], [u, v + 0.035], [u + w, v]], celShadow(base, 0.6), 1); stitch(R, [[u - w * 0.7, v - 0.035], [u, v], [u + w * 0.7, v - 0.035]], mid, 1); }
  };
  const tartan = (R, base, dark, thin, sc = 1) => { // plaid: crossing translucent bands + hairline over-check
    fill(R, base);
    const Pd = Math.round(12 * sc), w = Math.round(4 * sc), o = seed % Pd;
    clipReg(R);
    ctx.fillStyle = rgba(dark, 0.5);
    for (let x = R[0] - o; x < R[0] + R[2]; x += Pd) ctx.fillRect(x, R[1], w, R[3]);
    for (let y = R[1] - o; y < R[1] + R[3]; y += Pd) ctx.fillRect(R[0], y, R[2], w);
    ctx.fillStyle = rgba(thin, 0.85);
    for (let x = R[0] - o + Math.round(8 * sc); x < R[0] + R[2]; x += Pd) ctx.fillRect(x, R[1], 1, R[3]);
    for (let y = R[1] - o + Math.round(8 * sc); y < R[1] + R[3]; y += Pd) ctx.fillRect(R[0], y, R[2], 1);
    ctx.restore();
    twill(R, dark, 0.12, 2);
  };
  const cables = (R, base, us, v0 = 0, v1 = 1) => { // aran cable columns between purl channels
    const lt = shade(base, 0.32), dk = celShadow(base, 0.5);
    for (const u of us) {
      const [xf, ya] = regPx(R, u, v1), [, yb] = regPx(R, u, v0), x = Math.floor(xf), y0 = Math.floor(ya), h = Math.ceil(yb - ya);
      ctx.fillStyle = dk; ctx.fillRect(x - 4, y0, 1, h); ctx.fillRect(x + 3, y0, 1, h);
      for (let y = y0; y < yb - 3; y += 5) for (let k = 0; k < 4; k++) { ctx.fillStyle = dk; ctx.fillRect(x - 2 + k, y + k, 1, 1); ctx.fillStyle = lt; ctx.fillRect(x + 1 - k, y + k, 1, 1); }
    }
  };
  const button = (R, u, v, col, sz = 2) => { const [bx, by] = regPx(R, u, v), x = Math.floor(bx), y = Math.floor(by); ctx.fillStyle = ink; ctx.fillRect(x - 1, y - 1, sz + 1, sz + 1); ctx.fillStyle = col; ctx.fillRect(x - 1, y - 1, sz, sz); if (sz > 1) { ctx.fillStyle = shade(col, 0.55); ctx.fillRect(x - 1, y - 1, 1, 1); } };
  const zipper = (R, u, v0, v1, col = C.metal) => { const [xf, ya] = regPx(R, u, v1), [, yb] = regPx(R, u, v0), x = Math.floor(xf); ctx.fillStyle = ink; ctx.fillRect(x, Math.floor(ya), 1, Math.ceil(yb - ya)); ctx.fillStyle = col; for (let y = Math.floor(ya); y < yb; y += 2) ctx.fillRect(x + ((y >> 1) % 2 ? 1 : -1), y, 1, 1); };
  /** patch pocket: stitched edge, optional (pointed) flap + button */
  const pocket = (R, u0, v0, u1, v1, col, o = {}) => {
    rect(R, u0, v0, u1, v1, o.fill || shade(col, 0.05));
    seamL(R, [[u0, v1], [u0, v0], [u1, v0], [u1, v1]], celShadow(col, 0.6));
    if (o.stitch) stitch(R, [[u0 + 0.02, v1], [u0 + 0.02, v0 + 0.03], [u1 - 0.02, v0 + 0.03], [u1 - 0.02, v1]], o.stitch, 2);
    if (o.flap) {
      const fv = v1 - (v1 - v0) * 0.34;
      rect(R, u0 - 0.01, fv, u1 + 0.01, v1 + 0.02, o.flapCol || col);
      seamL(R, [[u0, fv - 0.03], [u1, fv - 0.03]], celShadow(col, 0.45));
      seamL(R, o.point ? [[u0 - 0.01, fv + 0.03], [(u0 + u1) / 2, fv - 0.02], [u1 + 0.01, fv + 0.03]] : [[u0 - 0.01, fv], [u1 + 0.01, fv]], ink);
      if (o.stitch) stitch(R, [[u0 + 0.01, fv + 0.05], [u1 - 0.01, fv + 0.05]], o.stitch, 2);
      if (o.btn) button(R, (u0 + u1) / 2, fv + 0.03, o.btn);
    }
  };
  const STITCH = '#e0a040', BRASS = '#e2b44c';
  /** denim: two-tone twill, worn fades + whiskers on legs, contrast felled seams */
  const denim = (R, base, part = 'flat') => {
    fill(R, base);
    twill(R, shade(base, 0.3), 0.42, 3); twill(R, celShadow(base, 0.45), 0.3, 3, 1);
    const fr = RNG(seed + R[0] * 13 + R[1] + 7), fade = shade(base, 0.34);
    if (part === 'thigh' || part === 'calf') for (let y = R[1]; y < R[1] + R[3]; y++) {
      const v = 1 - (y - R[1]) / R[3], amt = part === 'thigh' ? Math.pow(Math.sin(clamp((v - 0.05) / 0.85, 0, 1) * Math.PI), 0.7) : clamp((v - 0.55) / 0.45, 0, 1);
      if (amt < 0.1) continue;
      const w = (0.06 + amt * 0.1 + fr() * 0.025) * R[2], cx = R[0] + R[2] * 0.5 + (fr() - 0.5) * 2;
      ctx.fillStyle = rgba(fade, 0.16 + 0.3 * amt); ctx.fillRect(Math.round(cx - w), y, Math.round(w * 2), 1);
    }
    celOver(R, 0.26);
    if (part === 'thigh') for (let i = 0; i < 3; i++) for (const s of [-1, 1]) stitch(R, [[0.5 + s * 0.08, 0.92 - i * 0.07], [0.5 + s * 0.21, 0.96 - i * 0.06]], rgba(shade(base, 0.55), 0.85), 1);
    if (part === 'thigh' || part === 'calf') for (const u of [0.25, 0.75]) { seamL(R, [[u, 0], [u, 1]], celShadow(base, 0.6)); stitch(R, [[u + 0.035, 0], [u + 0.035, 1]], STITCH, 2); }
  };
  const nylon = (R, base, o = {}) => { fill(R, base); celOver(R, 0.3); foldsOver(R, o.folds || 3, 0.3); sheen(R, base, { k: 0.34, us: o.us || [0.34, 0.6], creases: o.creases || 2 }); };
  const leatherSkin = (R, base, o = {}) => { fill(R, base); celOver(R, 0.32); sheen(R, base, Object.assign({ k: 0.55, creases: 3 }, o)); };
  const wool = (R, base, k = 0.1) => { fill(R, base); heather(R, base, 0.22, k); celOver(R, 0.3); foldsOver(R, 3, 0.25); };
  const camo = (R, base) => { // woodland: fixed field palette lightly tinted by the garment colour
    const cr = RNG(seed + R[0] * 3 + R[1]), t = (c, k = 0.18) => mixHex(c, base, k);
    fill(R, t('#6e6a42', 0.25));
    const cols = [t('#3e4a24'), t('#5a3c22'), t('#1a1a14', 0.08), t('#8a8456', 0.2)];
    for (let i = 0; i < 34; i++) { const [x, y] = regPx(R, cr(), cr()); ctx.fillStyle = cols[i % 4]; const rx = 3 + cr() * 5, ry = 2 + cr() * 3, rot = cr() * 3; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(x + rx * 0.7, y + ry * 0.6, rx * 0.6, ry * 0.8, rot + 1, 0, TAU); ctx.fill(); }
    twill(R, '#000000', 0.08, 3);
    celOver(R, 0.26);
  };
  const OPEN = OPEN_OUTER.includes(outer), SLEEVED = SLEEVED_OUTER.includes(outer), CLOSED = CLOSED_OUTER.includes(outer);
  const flannelDark = mixHex(P, '#0c0a14', 0.72);
  /** full-region material fill for the outer layer */
  const outerMat = (R) => {
    switch (outer) {
      case 'denim': denim(R, O); break;
      case 'leather': leatherSkin(R, O, { us: [0.28, 0.72], creases: 2 }); break;
      case 'bomber': case 'track': case 'windbreaker': nylon(R, O); break;
      case 'coat': case 'varsity': case 'gakuran': wool(R, O, outer === 'gakuran' ? 0.05 : 0.1); break;
      case 'jacket': case 'vest': case 'parka': fill(R, O); twill(R, shade(O, 0.2), 0.3, 3); celOver(R, 0.3); foldsOver(R, 4, 0.3); break;
      case 'puffer': fill(R, O); cel(R, O, 0.34, 0.15); break;
      default: cloth(R, O, 5);
    }
  };
  /** paint fn() only inside the band v0..v1 of a region */
  const clipV = (R, v0, v1, fn) => { const [x0, y0] = regPx(R, 0, v1), [x1, y1] = regPx(R, 1, v0); ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip(); fn(); ctx.restore(); };
  const knit = (R, base) => { fill(R, base); heather(R, base, 0.25, 0.12); ribs(R, base, 0, 1, 2, 0.22); };
  /** zipped / buttoned-shut jackets over the torso + abdomen */
  const closedOuter = (R, part) => {
    const T = part === 'torso';
    if (outer === 'puffer') {
      fill(R, O);
      if (T) { for (let v = 0.12; v < 1; v += 0.2) { rect(R, 0, v, 1, v + 0.035, celShadow(O, 0.45)); rect(R, 0, v + 0.06, 1, v + 0.1, shade(O, 0.22)); } line(R, [[0.5, 0], [0.5, 1]], ink, 1); rect(R, 0.495, 0.82, 0.505, 0.92, C.metal); }
      else { for (let v = 0.1; v < 1; v += 0.25) { rect(R, 0, v, 1, v + 0.05, celShadow(O, 0.45)); rect(R, 0, v + 0.09, 1, v + 0.14, shade(O, 0.22)); } line(R, [[0.5, 0], [0.5, 1]], ink, 1); }
      sheen(R, O, { k: 0.3, us: [0.3, 0.7] });
    }
    if (outer === 'gakuran') { // high-collar school jacket: black wool, centre seam, brass buttons
      wool(R, O, 0.05);
      seamL(R, [[0.5, 0], [0.5, T ? 0.94 : 1]], ink);
      const bs = T ? [0.14, 0.38, 0.62, 0.86] : [0.3, 0.8];
      for (const v of bs) button(R, 0.52, v, BRASS, 3);
      if (T) { seamL(R, [[0.6, 0.64], [0.74, 0.67]], ink); seamL(R, [[0.18, 0.9], [0.32, 0.98]], celShadow(O, 0.6)); seamL(R, [[0.82, 0.9], [0.68, 0.98]], celShadow(O, 0.6)); }
      else for (const s of [-1, 1]) seamL(R, [[0.5 + s * 0.14, 0.4], [0.5 + s * 0.26, 0.44]], ink);
    }
    if (outer === 'parka') { // field parka: storm flap with snaps, flap pockets, drawcord waist
      outerMat(R);
      rect(R, 0.46, 0, 0.54, 1, shade(O, 0.06)); seamL(R, [[0.46, 0], [0.46, 1]], ink); seamL(R, [[0.54, 0], [0.54, 1]], celShadow(O, 0.55));
      stitch(R, [[0.475, 0], [0.475, 1]], celShadow(O, 0.4), 2);
      for (let v = T ? 0.12 : 0.15; v < 1; v += T ? 0.22 : 0.4) button(R, 0.5, v, C.metal);
      if (T) for (const s of [-1, 1]) pocket(R, 0.5 + s * 0.2 - 0.07, 0.4, 0.5 + s * 0.2 + 0.07, 0.66, O, { flap: true, btn: C.metal, stitch: celShadow(O, 0.35) });
      else {
        for (const s of [-1, 1]) pocket(R, 0.5 + s * 0.23 - 0.1, 0.06, 0.5 + s * 0.23 + 0.1, 0.56, O, { flap: true, btn: C.metal, stitch: celShadow(O, 0.35) });
        seamL(R, [[0, 0.72], [1, 0.72]], celShadow(O, 0.55)); stitch(R, [[0, 0.78], [1, 0.78]], celShadow(O, 0.4), 2);
        for (const s of [-1, 1]) { seamL(R, [[0.5 + s * 0.06, 0.75], [0.5 + s * 0.09, 0.55]], C.wrap); rect(R, 0.5 + s * 0.09 - 0.012, 0.5, 0.5 + s * 0.09 + 0.012, 0.56, C.metal); }
      }
    }
    if (outer === 'windbreaker') { // colour-blocked nylon: accent yoke with a chevron, stripe, body colour, half zip
      fill(R, O);
      if (T) {
        for (let x = R[0]; x < R[0] + R[2]; x++) {
          const u = (x - R[0] + 0.5) / R[2], d = Math.abs(u - 0.5), vb = d <= 0.25 ? 0.5 + d * 0.8 : 0.7 - (d - 0.25) * 0.8;
          const yb = Math.round(R[1] + (1 - vb) * R[3]);
          ctx.fillStyle = A; ctx.fillRect(x, R[1], 1, yb - R[1]);
          ctx.fillStyle = C.wrap; ctx.fillRect(x, yb, 1, 4);
        }
      }
      celOver(R, 0.3); foldsOver(R, 3, 0.3); sheen(R, O, { k: 0.3, us: [0.34, 0.62], creases: 2 });
      if (T) { zipper(R, 0.5, 0.55, 1); rect(R, 0.49, 0.5, 0.51, 0.56, C.metal); }
      else { rect(R, 0, 0, 1, 0.16, shade(O, -0.12)); ribs(R, O, 0, 0.16, 2, 0.5); }
    }
  };
  /** Braxton's old knife wounds: one long slash from the left collarbone, across the sternum, down to the right
   *  of the abs, crossed by a shorter one below the right pec. Points are [u around the body, height above the
   *  spine joint]; each region paints the part of the cut that lies on it (chest y >= 0.165, abdomen below). */
  const bodySlash = (R, part) => {
    const cuts = [[[0.6, 0.45], [0.565, 0.385], [0.531, 0.32], [0.471, 0.2], [0.4, 0.12], [0.372, 0.055]],
      [[0.4, 0.34], [0.448, 0.285], [0.5, 0.228], [0.548, 0.17], [0.585, 0.125]]];
    const toV = ys => part === 'torso' ? (ys - 0.165) / 0.317 : (ys + 0.04) / 0.27;
    const du = 1.1 / R[2];   // ~1 texel across
    clipReg(R);
    for (const P of cuts) {   // a raised welt: dark edges, a pale ridge down the middle
      const L = P.map(([u, ys]) => [u, toV(ys)]);
      line(R, L, celShadow(skinCol, 0.62), 3);
      line(R, L.map(([u, v]) => [u + du * 0.2, v]), mixHex(skinCol, '#ffffff', 0.28), 1);
    }
    ctx.restore();
  };
  {
    const R = REG.torso;
    const bare = ['none', 'rolledgi', 'bandage', 'sportsbra', 'harness', 'mesh'].includes(top);
    skin(R);
    if (bare || top === 'crop' || top === 'tank') { // muscle definition
      if (spec.body.bust) {
        line(R, [[0.38, 0.75], [0.44, 0.62], [0.5, 0.6]], skinSh, 1);
        line(R, [[0.62, 0.75], [0.56, 0.62], [0.5, 0.6]], skinSh, 1);
        line(R, [[0.5, 0.5], [0.5, 0.05]], skinSh, 1);
      } else for (const sx of [-1, 1]) {   // pecs: drawn on the sculpted shelf (chestSculpt), shadow under, light on top
        const U = d => 0.5 + sx * d;
        line(R, [[U(0.17), 0.53], [U(0.12), 0.5], [U(0.05), 0.47], [U(0.012), 0.455]], rgba(celShadow(skinCol, 0.5), 0.9), 2);   // shade under the pec
        line(R, [[U(0.185), 0.575], [U(0.14), 0.545], [U(0.07), 0.5], [U(0.015), 0.48]], ink, 1);                                 // lower edge
        line(R, [[U(0.03), 0.62], [U(0.1), 0.66], [U(0.16), 0.7]], rgba(shade(skinCol, 0.16), 0.85), 2);                         // light across the top
        line(R, [[U(0.008), 0.5], [U(0.008), 0.8]], rgba(skinSh, 0.8), 1);                                                         // sternum
        line(R, [[U(0.2), 0.72], [U(0.19), 0.6]], rgba(skinSh, 0.8), 1);                                                           // where the pec meets the delt
        for (let i = 0; i < 3; i++) line(R, [[U(0.215 + i * 0.012), 0.42 - i * 0.07], [U(0.19 + i * 0.012), 0.37 - i * 0.07]], rgba(skinSh, 0.85), 1);   // serratus
      }
      line(R, [[0.4, 0.88], [0.47, 0.85]], skinSh, 1); line(R, [[0.6, 0.88], [0.53, 0.85]], skinSh, 1); // collarbones
      if (!spec.body.bust) line(R, [[0.5, 0.43], [0.5, 0.05]], skinSh, 1);
      line(R, [[0.08, 0.7], [0.08, 0.2]], ink, 1); line(R, [[0.92, 0.7], [0.92, 0.2]], ink, 1); // shoulder blades / lats
      if (!spec.body.bust) for (const u of [0.045, 0.955]) line(R, [[u, 0.78], [u + (u < 0.5 ? 0.03 : -0.03), 0.5]], rgba(skinSh, 0.7), 1);   // shoulder-blade edge
    }
    if (bare && spec.scar === 'slash' && !spec.body.bust) bodySlash(R, 'torso');
    if (has('tattoo')) { tattoo(R, 0.62, 0.55); tattoo(R, 0.05, 0.5, 0.8); }
    if (has('veins')) { veins(R, 0.32, 0.5, 1, 3); veins(R, 0.7, 0.45, 1, 3); veins(R, 0.5, 0.2, 0.8, 2); }
    if (has('kanji') && bare) { // 狂 burned across the whole back, glowing; drawn twice so it carries across the seam at the spine
      const gc = C.glow || '#3a9aff'; clipReg(R);
      for (const off of [0, 1]) drawKyo(ctx, (x, y) => regPx(R, off + (x - 0.5) * KYO_U, 0.9 - y * 0.78), 2.4, [{ col: rgba(gc, 0.3), w: 2.4 }, { col: gc, w: 1.3 }, { col: mixHex(gc, '#ffffff', 0.7), w: 0.55 }]);
      ctx.restore();
    }
    if (top === 'sportsbra' || (bare && spec.body.bust && top !== 'mesh')) {
      rect(R, 0, 0.45, 1, 0.78, A); line(R, [[0, 0.45], [1, 0.45]], ink, 1);
      rect(R, 0.34, 0.78, 0.4, 1, A); rect(R, 0.6, 0.78, 0.66, 1, A);
      ribs(R, A, 0.45, 0.52, 2, 0.5);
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
    if (['gi', 'torngi', 'kimono', 'sleevelessgi'].includes(top)) {
      cloth(R, P, 6);
      if (top !== 'kimono') { twill(R, shade(P, 0.3), 0.14, 2); twill(R, celShadow(P, 0.3), 0.12, 2, 1); } // heavy rice-grain weave
      if (top === 'kimono') { // repeating wave-crest motif
        clipReg(R); ctx.strokeStyle = rgba(A, 0.8); ctx.lineWidth = 1;
        for (let y = R[1] + 4; y < R[1] + R[3]; y += 8) for (let x = R[0] + ((y >> 3) % 2) * 4; x < R[0] + R[2]; x += 8) { ctx.beginPath(); ctx.arc(x, y, 3, Math.PI, TAU); ctx.stroke(); }
        ctx.restore();
      }
      const under = top === 'sleevelessgi';   // red undershirt showing in the V instead of skin
      ctx.fillStyle = under ? A : skinCol;
      const [ax, ay] = regPx(R, 0.36, 1), [bx, by] = regPx(R, 0.64, 1), [cx, cy] = regPx(R, 0.52, spec.body.bust ? 0.55 : 0.35);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill();
      if (under) { rect(R, 0.4, 0.93, 0.6, 1, skinCol); line(R, [[0.4, 0.93], [0.5, 0.9], [0.6, 0.93]], celShadow(A, 0.5), 1); line(R, [[0.44, 0.84], [0.5, 0.6], [0.56, 0.84]], celShadow(A, 0.35), 1); }
      else if (!spec.body.bust) line(R, [[0.45, 0.8], [0.5, 0.65], [0.55, 0.8]], skinSh, 1);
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
      if (top === 'tank') ribs(R, tc, v0, v1, 2, 0.35, 0.12, 0.88);   // ribbed A-shirt knit
      if (jer) { // athletic mesh, V-neck, trim, number front + back
        ctx.fillStyle = rgba(celShadow(tc, 0.5), 0.45);
        for (let y = R[1] + 1; y < R[1] + R[3]; y += 3) for (let x = R[0] + ((y / 3 | 0) % 2) + 1; x < R[0] + R[2]; x += 3) ctx.fillRect(x, y, 1, 1);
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
      cloth(R, P, top === 'turtleneck' ? 3 : 5);
      if (top === 'hoodie') heather(R, P, 0.2, 0.14);
      if (top === 'tshirt' || top === 'hoodie') {
        const [sx, sy] = regPx(R, 0.5, 0.97);
        ctx.fillStyle = shade(P, -0.18); ctx.beginPath(); ctx.ellipse(sx, sy, 9, 6, 0, 0, TAU); ctx.fill();   // ribbed collar band
        ctx.fillStyle = skinCol; ctx.beginPath(); ctx.ellipse(sx, sy, 7, 4, 0, 0, TAU); ctx.fill();
        line(R, [[0.4, 0.95], [0.5, 0.88], [0.6, 0.95]], ink, 1);
      }
      if (top === 'tshirt') { // side seams + chest print
        for (const u of [0.25, 0.75]) seamL(R, [[u, 0], [u, 0.76]], rgba(celShadow(P, 0.55), 0.8));
        ctx.save(); const [px, py] = regPx(R, 0.5, 0.62); ctx.translate(px, py);
        ctx.fillStyle = A; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill();
        ctx.fillStyle = ink; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('K', 0, 1);
        ctx.restore();
      } else if (top === 'hoodie') { line(R, [[0.46, 0.9], [0.46, 0.7]], C.wrap, 1); line(R, [[0.54, 0.9], [0.54, 0.7]], C.wrap, 1); rect(R, 0.455, 0.66, 0.47, 0.71, C.metal); rect(R, 0.53, 0.66, 0.545, 0.71, C.metal); }
      if (top === 'turtleneck') { ribs(R, P, 0, 1, 2, 0.4); rect(R, 0, 0.9, 1, 1, shade(P, -0.12)); ribs(R, shade(P, -0.12), 0.9, 1, 2, 0.6); }
      if (top === 'qipao') {
        clipReg(R); ctx.strokeStyle = rgba(A, 0.7); ctx.lineWidth = 1;
        for (let i = 0; i < 5; i++) { const [x, y] = regPx(R, 0.15 + (i % 3) * 0.33, 0.2 + Math.floor(i / 3) * 0.4); for (let r = 2; r < 7; r += 2) { ctx.beginPath(); ctx.arc(x, y, r, 0.2, Math.PI * 1.3); ctx.stroke(); } }
        ctx.restore();
        line(R, [[0.5, 1], [0.5, 0.86], [0.66, 0.74], [0.74, 0.6]], ink, 1);
        for (const [u, v] of [[0.56, 0.82], [0.64, 0.75], [0.71, 0.66]]) { rect(R, u - 0.03, v - 0.015, u + 0.03, v + 0.015, A); }
      }
    }
    if (top === 'flannel') { // closed plaid work shirt: placket, buttons, pointed collar, flap chest pockets
      tartan(R, P, flannelDark, A);
      celOver(R, 0.3); foldsOver(R, 4, 0.3);
      rect(R, 0.475, 0, 0.525, 0.88, rgba(shade(P, 0.2), 0.25));
      seamL(R, [[0.475, 0], [0.475, 0.88]], celShadow(P, 0.6)); seamL(R, [[0.525, 0], [0.525, 0.88]], rgba(celShadow(P, 0.6), 0.6));
      for (let v = 0.1; v < 0.82; v += 0.17) button(R, 0.5, v, '#efe8da');
      ctx.fillStyle = skinCol; polyPath(ctx, [regPx(R, 0.44, 1), regPx(R, 0.56, 1), regPx(R, 0.5, 0.86)]); ctx.fill();
      for (const s of [-1, 1]) {
        ctx.fillStyle = mixHex(P, flannelDark, 0.3); polyPath(ctx, [regPx(R, 0.5 + s * 0.05, 1), regPx(R, 0.5 + s * 0.16, 1), regPx(R, 0.5 + s * 0.11, 0.8), regPx(R, 0.5 + s * 0.012, 0.87)]); ctx.fill();
        seamL(R, [[0.5 + s * 0.05, 1], [0.5 + s * 0.012, 0.87], [0.5 + s * 0.11, 0.8], [0.5 + s * 0.16, 1]], ink);
        pocket(R, 0.5 + s * 0.17 - 0.065, 0.48, 0.5 + s * 0.17 + 0.065, 0.7, P, { flap: true, point: true, btn: '#efe8da', fill: 'rgba(0,0,0,0)', flapCol: rgba(flannelDark, 0.25) });
      }
    }
    if (top === 'sweater') { // aran cable knit with a ribbed crew neck
      knit(R, P);
      clipReg(R); cables(R, P, [0.5, 0.33, 0.67, 0.0, 1.0, 0.17, 0.83]); ctx.restore();
      celOver(R, 0.3);
      const [sx, sy] = regPx(R, 0.5, 0.98);
      ctx.fillStyle = shade(P, -0.16); ctx.beginPath(); ctx.ellipse(sx, sy, 11, 7, 0, 0, TAU); ctx.fill();
      ribs(R, shade(P, -0.16), 0.86, 1, 2, 0.6, 0.38, 0.62);
      ctx.fillStyle = skinCol; ctx.beginPath(); ctx.ellipse(sx, sy, 7, 3.5, 0, 0, TAU); ctx.fill();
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
    if (CLOSED) { clipReg(R); closedOuter(R, 'torso'); ctx.restore(); }
    else if (OPEN) {
      const oc = O, sides = outer === 'vest' ? 0.42 : 0.4;
      clipReg(R);
      { // material-filled side panels
        const [ax0, ay0] = regPx(R, 0, 1), [ax1, ay1] = regPx(R, sides, 0), [bx0] = regPx(R, 1 - sides, 1), [bx1] = regPx(R, 1, 0);
        ctx.save(); ctx.beginPath(); ctx.rect(ax0, ay0, ax1 - ax0, ay1 - ay0); ctx.rect(bx0, ay0, bx1 - bx0, ay1 - ay0); ctx.clip(); outerMat(R); ctx.restore();
      }
      const facing = outer === 'bomber' ? '#e8701a' : celShadow(oc, 0.5);   // MA-1 orange lining shows at the opening
      rect(R, sides, 0, sides + 0.04, 1, facing); rect(R, 1 - sides - 0.04, 0, 1 - sides, 1, facing);
      line(R, [[sides + 0.04, 0], [sides + 0.04, 1]], ink, 1); line(R, [[1 - sides - 0.04, 0], [1 - sides - 0.04, 1]], ink, 1);
      line(R, [[0.36, 1], [0.44, 0.6]], ink, 1); line(R, [[0.64, 1], [0.56, 0.6]], ink, 1);
      if (outer === 'track') { for (const u of [0.29, 0.315, 0.685, 0.71]) rect(R, u - 0.008, 0, u + 0.008, 1, C.wrap); zipper(R, sides - 0.012, 0, 1); zipper(R, 1 - sides + 0.012, 0, 1); }
      if (outer === 'jacket') { // chore / work jacket: flap chest pockets, buttons on the front edge, topstitching
        for (const s of [-1, 1]) pocket(R, 0.5 + s * 0.22 - 0.06, 0.48, 0.5 + s * 0.22 + 0.06, 0.68, oc, { flap: true, btn: A, stitch: shade(oc, 0.3) });
        for (let v = 0.12; v < 0.9; v += 0.2) { button(R, sides - 0.03, v, A); }
        stitch(R, [[sides - 0.012, 0], [sides - 0.012, 1]], shade(oc, 0.3), 2); stitch(R, [[1 - sides + 0.012, 0], [1 - sides + 0.012, 1]], shade(oc, 0.3), 2);
      }
      if (outer === 'leather') { // asymmetric zip, zip pocket, epaulettes with snaps
        line(R, [[0.3, 0.95], [0.22, 0.1]], C.metal, 1); rect(R, 0.2, 0.5, 0.26, 0.53, C.metal); rect(R, 0.25, 0.3, 0.33, 0.33, C.metal); line(R, [[0.25, 0.3], [0.33, 0.3]], ink, 1);
        for (const u of [0.24, 0.76]) { rect(R, u - 0.05, 0.9, u + 0.05, 0.97, shade(oc, 0.12)); seamL(R, [[u - 0.05, 0.9], [u + 0.05, 0.9]], ink); button(R, u + (u < 0.5 ? 0.035 : -0.035), 0.935, C.metal); }
      }
      if (outer === 'varsity' || outer === 'bomber') { // chest patch / letter
        const [px, py] = regPx(R, 0.24, 0.62); ctx.fillStyle = outer === 'varsity' ? C.wrap : A; ctx.fillRect(px - 5, py - 6, 10, 12); ctx.fillStyle = outer === 'varsity' ? A : ink; ctx.font = 'bold 10px Impact, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(outer === 'varsity' ? 'K' : '★', px, py + 1);
        if (outer === 'varsity') { const [qx, qy] = regPx(R, 0.0, 0.5); ctx.font = 'bold 12px Impact, sans-serif'; ctx.fillStyle = C.wrap; ctx.fillText('KINGS', qx, qy); const [qx2] = regPx(R, 1, 0.5); ctx.fillText('KINGS', qx2, qy); for (let v = 0.12; v < 0.9; v += 0.18) { button(R, sides - 0.025, v, C.metal); button(R, 1 - sides + 0.035, v, C.metal); } }
      }
      if (outer === 'coat') { for (const s of [-1, 1]) for (const v of [0.22, 0.48]) { button(R, 0.5 + s * 0.13, v, shade(oc, -0.4), 3); button(R, 0.5 + s * 0.24, v, shade(oc, -0.4), 3); } seamL(R, [[0.68, 0.66], [0.8, 0.68]], ink); }
      if (outer === 'vest') for (const s of [-1, 1]) pocket(R, 0.5 + s * 0.24 - 0.07, 0.42, 0.5 + s * 0.24 + 0.07, 0.66, oc, { flap: true, btn: C.metal, stitch: shade(oc, 0.25) });
      if (outer === 'denim') { // trucker jacket: yoke, pointed flap pockets, pleat seams, shank buttons
        for (const s of [-1, 1]) {
          const u = 0.5 + s * 0.23;
          seamL(R, [[0.5 + s * 0.12, 0.8], [0.5 + s * 0.36, 0.84]], celShadow(oc, 0.6)); stitch(R, [[0.5 + s * 0.12, 0.77], [0.5 + s * 0.36, 0.81]], STITCH, 2);
          pocket(R, u - 0.065, 0.5, u + 0.065, 0.72, oc, { flap: true, point: true, btn: BRASS, stitch: STITCH, fill: 'rgba(0,0,0,0)', flapCol: rgba(shade(oc, 0.15), 0.5) });
          for (const du of [-0.045, 0.045]) { seamL(R, [[u + du, 0], [u + du, 0.5]], celShadow(oc, 0.55)); stitch(R, [[u + du + 0.015, 0], [u + du + 0.015, 0.5]], STITCH, 2); }
        }
        for (let v = 0.14; v < 0.9; v += 0.2) button(R, sides - 0.025, v, BRASS);
        stitch(R, [[sides - 0.008, 0], [sides - 0.008, 1]], STITCH, 2); stitch(R, [[1 - sides + 0.008, 0], [1 - sides + 0.008, 1]], STITCH, 2);
      }
      if (outer === 'haori') { clipReg(R); ctx.strokeStyle = rgba(shade(oc, 0.35), 0.8); for (let y = R[1]; y < R[1] + R[3]; y += 8) for (let x = R[0]; x < R[0] + R[2]; x += 8) { ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 4, y); ctx.lineTo(x + 8, y + 4); ctx.lineTo(x + 4, y + 8); ctx.closePath(); ctx.stroke(); } ctx.restore(); rect(R, sides, 0, sides + 0.05, 1, A); rect(R, 1 - sides - 0.05, 0, 1 - sides, 1, A); }
      ctx.restore();
    }
    if (outer === 'cape') { rect(R, 0.3, 0.86, 0.7, 0.92, '#2a1c1c'); line(R, [[0.3, 0.86], [0.7, 0.86]], ink, 1); rect(R, 0, 0.3, 0.1, 1, O); rect(R, 0.9, 0.3, 1, 1, O); }
  }
  /* ---------------- ABDOMEN */
  {
    const R = REG.abdomen;
    const covered = ['gi', 'torngi', 'sleevelessgi', 'kimono', 'tank', 'tshirt', 'hoodie', 'jersey', 'turtleneck', 'qipao', 'flannel', 'sweater'].includes(top);
    skin(R);
    if (!covered) {
      const def = spec.body.build === 'heavy' ? 0 : 1;
      const navel = () => { const [x, y] = regPx(R, 0.5, 0.24); ctx.fillStyle = celShadow(skinCol, 0.5); ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 3); ctx.fillStyle = rgba(shade(skinCol, 0.25), 0.7); ctx.fillRect(Math.round(x) - 1, Math.round(y) + 2, 2, 1); };
      if (spec.body.bust) {
        // toned, not blocky: a soft centre line, curved side definition, gentle waist shading and a navel
        const soft = rgba(skinSh, 0.8), faint = rgba(skinSh, 0.5);
        clipReg(R);
        ctx.fillStyle = rgba(skinSh, 0.28); for (const [a, b] of [[0.22, 0.31], [0.69, 0.78]]) { const [x0, y0] = regPx(R, a, 1), [x1, y1] = regPx(R, b, 0); ctx.fillRect(x0, y0, x1 - x0, y1 - y0); }
        ctx.restore();
        if (def) {
          line(R, [[0.5, 0.98], [0.5, 0.36]], soft, 1);
          line(R, [[0.385, 0.95], [0.395, 0.6], [0.42, 0.3], [0.45, 0.12]], faint, 1); line(R, [[0.615, 0.95], [0.605, 0.6], [0.58, 0.3], [0.55, 0.12]], faint, 1);
          if (spec.body.build !== 'slim') for (const sx of [-1, 1]) line(R, [[0.5 + sx * 0.02, 0.7], [0.5 + sx * 0.07, 0.72]], faint, 1);   // just a hint of the upper abs
        }
        navel();
      } else {
        if (def) for (let r = 0; r < 3; r++) for (const s of [-1, 1]) {
          const u = 0.5 + s * 0.045, v = 0.2 + r * 0.25;
          const [x, y] = regPx(R, u, v + 0.18);
          ctx.strokeStyle = skinSh; ctx.lineWidth = 1; ctx.strokeRect(Math.round(x - 2.5), Math.round(y), 5, 5);
        }
        line(R, [[0.5, 1], [0.5, 0.1]], skinSh, 1);
        line(R, [[0.34, 0.9], [0.38, 0.1]], skinSh, 1); line(R, [[0.66, 0.9], [0.62, 0.1]], skinSh, 1);
      }
      if (spec.scar === 'slash' && !spec.body.bust && ['none', 'rolledgi', 'harness', 'mesh', 'crop'].includes(top) && !CLOSED_OUTER.includes(outer)) bodySlash(R, 'abdomen');
      if (top === 'bandage') wraps(R, 0.4, 1, C.wrap);
      if (top === 'mesh') mesh(R);
      if (top === 'harness') { rect(R, 0, 0.6, 1, 0.68, '#2a1c1c'); line(R, [[0, 0.6], [1, 0.6]], ink, 1); }
      if (top === 'buttonup') { clipReg(R); rect(R, 0, 0, 0.36, 1, P); rect(R, 0.64, 0, 1, 1, P); rect(R, 0, 0, 0.12, 1, celShadow(P, 0.35)); rect(R, 0.88, 0, 1, 1, celShadow(P, 0.35)); line(R, [[0.36, 0], [0.36, 1]], ink, 1); line(R, [[0.64, 0], [0.64, 1]], ink, 1); ctx.restore(); }
      if (has('tattoo')) tattoo(R, 0.7, 0.3, 0.7);
      if (has('veins')) veins(R, 0.5, 0.5, 0.8, 3);
    } else if (top === 'flannel') {
      tartan(R, P, flannelDark, A); celOver(R, 0.3); foldsOver(R, 3, 0.3);
      seamL(R, [[0.475, 0], [0.475, 1]], celShadow(P, 0.6)); for (let v = 0.2; v < 1; v += 0.3) button(R, 0.5, v, '#efe8da');
      seamL(R, [[0, 0.06], [0.25, 0.1], [0.5, 0.04], [0.75, 0.1], [1, 0.06]], celShadow(P, 0.6));   // curved shirt-tail hem
    } else if (top === 'sweater') {
      knit(R, P); clipReg(R); cables(R, P, [0.5, 0.25, 0.75, 0.0, 1.0], 0.2, 1); ctx.restore(); celOver(R, 0.3);
      rect(R, 0, 0, 1, 0.2, shade(P, -0.16)); ribs(R, shade(P, -0.16), 0, 0.2, 2, 0.6);
    } else {
      cloth(R, P, 4);
      if (['gi', 'torngi', 'kimono', 'sleevelessgi'].includes(top)) line(R, [[0.5, 1], [0.56, 0]], ink, 1);
      if (top === 'hoodie') { // fleece + kangaroo pocket with slanted hand openings + ribbed hem
        heather(R, P, 0.2, 0.14);
        rect(R, 0.34, 0.2, 0.66, 0.66, shade(P, 0.04)); seamL(R, [[0.38, 0.66], [0.62, 0.66]], celShadow(P, 0.55));
        seamL(R, [[0.38, 0.66], [0.32, 0.28]], ink); seamL(R, [[0.62, 0.66], [0.68, 0.28]], ink);
        seamL(R, [[0.385, 0.62], [0.335, 0.3]], celShadow(P, 0.35)); seamL(R, [[0.615, 0.62], [0.665, 0.3]], celShadow(P, 0.35));
        stitch(R, [[0.36, 0.22], [0.64, 0.22]], celShadow(P, 0.4), 2);
        rect(R, 0, 0, 1, 0.16, shade(P, -0.15)); ribs(R, shade(P, -0.15), 0, 0.16, 2, 0.55);
      }
      if (top === 'tshirt') { stitch(R, [[0, 0.06], [1, 0.06]], celShadow(P, 0.45), 2); for (const u of [0.25, 0.75]) seamL(R, [[u, 0], [u, 1]], rgba(celShadow(P, 0.55), 0.8)); }
      if (top === 'tank') ribs(R, P, 0, 1, 2, 0.35);
      if (top === 'turtleneck') ribs(R, P, 0, 1, 2, 0.4);
      if (top === 'jersey') { rect(R, 0, 0.0, 1, 0.08, A); line(R, [[0.2, 1], [0.2, 0]], rgba(A, 0.6), 1); line(R, [[0.8, 1], [0.8, 0]], rgba(A, 0.6), 1); }
      if (top === 'qipao') { line(R, [[0.74, 1], [0.76, 0]], ink, 1); }
    }
    if (CLOSED) { clipReg(R); closedOuter(R, 'abdomen'); ctx.restore(); }
    else if (OPEN) {
      const sides = 0.4;
      { const [ax0, ay0] = regPx(R, 0, 1), [ax1, ay1] = regPx(R, sides, 0), [bx0] = regPx(R, 1 - sides, 1), [bx1] = regPx(R, 1, 0); ctx.save(); ctx.beginPath(); ctx.rect(ax0, ay0, ax1 - ax0, ay1 - ay0); ctx.rect(bx0, ay0, bx1 - bx0, ay1 - ay0); ctx.clip(); outerMat(R); ctx.restore(); }
      line(R, [[sides, 0], [sides, 1]], ink, 1); line(R, [[1 - sides, 0], [1 - sides, 1]], ink, 1);
      if (outer === 'bomber') { rect(R, sides - 0.03, 0, sides, 1, '#e8701a'); rect(R, 1 - sides, 0, 1 - sides + 0.03, 1, '#e8701a'); }
      if (outer === 'haori') { rect(R, sides, 0, sides + 0.05, 1, A); rect(R, 1 - sides - 0.05, 0, 1 - sides, 1, A); }
      if (outer === 'jacket' || outer === 'leather') { rect(R, 0.12, 0.35, 0.3, 0.4, celShadow(O, 0.5)); rect(R, 0.7, 0.35, 0.88, 0.4, celShadow(O, 0.5)); }
      if (outer === 'jacket' || outer === 'coat') for (const s of [-1, 1]) pocket(R, 0.5 + s * 0.27 - 0.09, 0.12, 0.5 + s * 0.27 + 0.09, 0.55, O, { flap: true, stitch: outer === 'jacket' ? shade(O, 0.3) : null });
      if (outer === 'jacket') { button(R, sides - 0.04, 0.5, A); }
      if (outer === 'varsity') for (const s of [-1, 1]) { const u = 0.5 + s * 0.26; rect(R, u - 0.03, 0.2, u + 0.03, 0.62, C.wrap); seamL(R, [[u - 0.03, 0.2], [u - 0.03, 0.62]], ink); }
      if (outer === 'track') { zipper(R, sides - 0.015, 0, 1); zipper(R, 1 - sides + 0.015, 0, 1); for (const s of [-1, 1]) seamL(R, [[0.5 + s * 0.22, 0.2], [0.5 + s * 0.26, 0.55]], ink); }
      if (outer === 'denim') for (const s of [-1, 1]) { const u = 0.5 + s * 0.23; for (const du of [-0.06, 0.06]) { seamL(R, [[u + du, 0], [u + du, 1]], celShadow(O, 0.55)); stitch(R, [[u + du + 0.02, 0], [u + du + 0.02, 1]], STITCH, 2); } button(R, sides - 0.035, 0.45, BRASS); }
    }
  }
  /* ---------------- PELVIS (pants + belt) */
  const pantsList = ['gipants', 'kenpo', 'hakama', 'cargo', 'jeans', 'tights', 'sweats', 'baggy', 'camo', 'ripped', 'trackpants', 'leatherpants'];
  const DEN = DENIM_PANTS.includes(bottom), CARGO = bottom === 'cargo' || bottom === 'camo';
  /** base material for a pants region (part: pelvis | thigh | calf) */
  const pantsMat = (R, part) => {
    switch (bottom) {
      case 'jeans': case 'ripped': case 'baggy': denim(R, S, part); if (bottom === 'baggy') foldsOver(R, 6, 0.32); break;
      case 'cargo': fill(R, S); twill(R, shade(S, 0.22), 0.3, 3); celOver(R, 0.3); foldsOver(R, 5, 0.32); break;
      case 'camo': camo(R, S); foldsOver(R, 4, 0.3); break;
      case 'sweats': cloth(R, S, 3); heather(R, S, 0.24, 0.14); break;
      case 'trackpants': nylon(R, S, { us: [0.42, 0.58] }); break;
      case 'leatherpants': leatherSkin(R, S, { us: [0.4, 0.58], creases: part === 'calf' ? 3 : 2, cv0: part === 'calf' ? 0.65 : 0.1, cv1: 0.95 }); break;
      case 'tights': fill(R, S); celOver(R, 0.34); sheen(R, S, { k: 0.4, us: [0.45, 0.56] }); break;
      case 'gipants': cloth(R, S, 5); twill(R, shade(S, 0.3), 0.14, 2); break;
      case 'kenpo': cloth(R, S, 5); twill(R, shade(S, 0.3), 0.12, 2); foldsOver(R, part === 'calf' ? 7 : 5, 0.34); break;
      case 'hakama': cloth(R, S, 1); hakamaPleats(R, part === 'pelvis' ? 8 : 10, 0, part === 'pelvis' ? 0.6 : 1); break;
      default: cloth(R, S, part === 'pelvis' ? 3 : 5);
    }
  };
  /** knife pleats matching the pleated ring geometry: lit face, folded-under face, ink at each valley */
  function hakamaPleats(R, n, v0, v1) {
    const fold = celShadow(S, 0.3), crease = celShadow(S, 0.62), ridge = shade(S, 0.22);
    for (let i = 0; i < n; i++) {
      const ua = i / n, um = (i + 0.5) / n, ub = (i + 1) / n;
      rect(R, um, v0, ub, v1, fold);
      rect(R, um, v0, um + (ub - um) * 0.3, v1, celShadow(S, 0.42));
      seamL(R, [[um, v0], [um, v1]], crease);
      seamL(R, [[ua + 0.006, v0], [ua + 0.006, v1]], ridge);
    }
  }
  /** side opening (hiraki) of the hakama: shows the kimono/gi underneath */
  const hakUnder = ['gi', 'torngi', 'sleevelessgi', 'kimono', 'rolledgi'].includes(top) ? P : celShadow(S, 0.6);
  function hakamaSlit(R, u, vTop, vBot, w0, w1) {
    const [xa, ya] = regPx(R, u - w0, vTop), [xb] = regPx(R, u + w0, vTop), [xc, yc] = regPx(R, u - w1, vBot), [xd] = regPx(R, u + w1, vBot);
    ctx.fillStyle = hakUnder; ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, ya); ctx.lineTo(xd, yc); ctx.lineTo(xc, yc); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgba('#000000', 0.25); ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xa + (xb - xa) * 0.3, ya); ctx.lineTo(xc + (xd - xc) * 0.3, yc); ctx.lineTo(xc, yc); ctx.closePath(); ctx.fill();
    line(R, [[u - w0, vTop], [u - w1, vBot]], ink, 1); line(R, [[u + w0, vTop], [u + w1, vBot]], ink, 1);
  }
  const legSeams = (R, col) => { for (const u of [0.25, 0.75]) seamL(R, [[u, 0], [u, 1]], col); };
  {
    const R = REG.pelvis;
    if (pantsList.includes(bottom)) pantsMat(R, 'pelvis');
    else if (bottom === 'trunks') { cloth(R, S, 2); rect(R, 0, 0.75, 1, 1, A); }
    else if (bottom === 'fightshorts') { cloth(R, S, 3); sheen(R, S, { k: 0.25, us: [0.4, 0.6] }); rect(R, 0, 0.74, 1, 1, shade(S, 0.1)); line(R, [[0, 0.74], [1, 0.74]], celShadow(S, 0.5), 1); line(R, [[0, 0.8], [1, 0.8]], A, 1); }   // wide fight-shorts waistband
    else if (bottom === 'tattered') { cloth(R, S, 4); foldsOver(R, 4, 0.28); rect(R, 0, 0.84, 1, 1, shade(S, -0.12)); line(R, [[0, 0.84], [1, 0.84]], celShadow(S, 0.5), 1); for (const [u, v] of [[0.3, 0.45], [0.72, 0.3]]) { const [x, y] = regPx(R, u, v); ctx.fillStyle = rgba(shade(S, 0.35), 0.6); ctx.fillRect(x - 3, y - 2, 6, 3); } }
    else cloth(R, S, 3);
    if (DEN) { // five-pocket jean: waistband, scooped front pockets, coin pocket, J-fly, rivets, yoke + back pockets
      rect(R, 0, 0.8, 1, 1, shade(S, 0.06)); seamL(R, [[0, 0.8], [1, 0.8]], celShadow(S, 0.6)); stitch(R, [[0, 0.85], [1, 0.85]], STITCH, 2);
      for (const s of [-1, 1]) {
        const u = 0.5 + s * 0.16;
        seamL(R, [[u - s * 0.02, 0.8], [u + s * 0.04, 0.62], [u + s * 0.1, 0.5]], ink);
        stitch(R, [[u - s * 0.045, 0.8], [u + s * 0.02, 0.6], [u + s * 0.1, 0.45]], STITCH, 2);
        button(R, u + s * 0.1, 0.52, BRASS, 1);
      }
      seamL(R, [[0.68, 0.62], [0.68, 0.74], [0.75, 0.74]], celShadow(S, 0.55));
      seamL(R, [[0.5, 0.8], [0.5, 0.3]], celShadow(S, 0.65)); stitch(R, [[0.55, 0.8], [0.55, 0.42], [0.5, 0.34]], STITCH, 2);
      button(R, 0.5, 0.9, BRASS, 2);
      for (const [ua, ub] of [[0, 0.22], [1, 0.78]]) { seamL(R, [[ua, 0.62], [ub, 0.74]], celShadow(S, 0.6)); stitch(R, [[ua, 0.58], [ub, 0.7]], STITCH, 2); }
      for (const u of [0.1, 0.9]) { pocket(R, u - 0.07, 0.2, u + 0.07, 0.54, S, { stitch: STITCH, fill: rgba(shade(S, 0.14), 0.35) }); stitch(R, [[u - 0.045, 0.42], [u, 0.35], [u + 0.045, 0.42]], STITCH, 1); }
    }
    if (CARGO) { // slant front pockets, fly, flap back pockets
      rect(R, 0, 0.8, 1, 1, rgba(celShadow(S, 0.3), 0.4)); seamL(R, [[0, 0.8], [1, 0.8]], celShadow(S, 0.6));
      for (const s of [-1, 1]) seamL(R, [[0.5 + s * 0.12, 0.8], [0.5 + s * 0.22, 0.48]], ink);
      seamL(R, [[0.5, 0.8], [0.5, 0.3]], celShadow(S, 0.65)); stitch(R, [[0.545, 0.8], [0.545, 0.4], [0.5, 0.34]], celShadow(S, 0.4), 2);
      for (const u of [0.1, 0.9]) pocket(R, u - 0.07, 0.26, u + 0.07, 0.6, S, { flap: true, btn: '#2a2620', fill: 'rgba(0,0,0,0)', flapCol: rgba('#000000', 0.12) });
    }
    if (bottom === 'sweats' || bottom === 'trackpants') { // elastic waist, drawcord with aglets, pocket slits
      rect(R, 0, 0.8, 1, 1, shade(S, -0.12)); ribs(R, shade(S, -0.12), 0.8, 1, 2, 0.55);
      line(R, [[0.46, 0.92], [0.44, 0.66]], C.wrap, 1); line(R, [[0.54, 0.92], [0.56, 0.66]], C.wrap, 1);
      rect(R, 0.43, 0.62, 0.45, 0.68, C.metal); rect(R, 0.55, 0.62, 0.57, 0.68, C.metal);
      for (const s of [-1, 1]) seamL(R, [[0.5 + s * 0.2, 0.76], [0.5 + s * 0.25, 0.42]], ink);
      if (bottom === 'trackpants') for (const u of [0.25, 0.75]) for (const d of [-0.028, 0.028]) rect(R, u + d - 0.014, 0, u + d + 0.014, 0.8, C.wrap);
    }
    if (bottom === 'leatherpants') { rect(R, 0, 0.8, 1, 1, shade(S, 0.08)); seamL(R, [[0, 0.8], [1, 0.8]], ink); zipper(R, 0.5, 0.36, 0.8); for (const s of [-1, 1]) seamL(R, [[0.5 + s * 0.14, 0.8], [0.5 + s * 0.24, 0.52]], ink); button(R, 0.5, 0.9, C.metal); }
    if (bottom === 'tights') { rect(R, 0, 0.84, 1, 1, shade(S, -0.1)); for (const u of [0.25, 0.75]) rect(R, u - 0.03, 0, u + 0.03, 0.84, A); }
    if (bottom === 'hakama') { // smooth high front panel, waist ties (himo), side slits
      seamL(R, [[0, 0.6], [1, 0.6]], celShadow(S, 0.5));
      rect(R, 0, 0.66, 1, 0.8, shade(S, 0.06)); seamL(R, [[0, 0.66], [1, 0.66]], ink); seamL(R, [[0, 0.8], [1, 0.8]], ink);
      for (const u of [0.25, 0.75]) hakamaSlit(R, u, 0.64, 0, 0.075, 0.05);
    }
    if (bottom === 'gipants' || bottom === 'kenpo') { seamL(R, [[0.47, 0.95], [0.44, 0.7]], celShadow(S, 0.45)); seamL(R, [[0.53, 0.95], [0.56, 0.7]], celShadow(S, 0.45)); rect(R, 0, 0.86, 1, 1, celShadow(S, 0.18)); }
    if (top === 'rolledgi') { rect(R, 0, 0.55, 1, 1, P); line(R, [[0, 0.55], [1, 0.55]], ink, 1); }
    if (spec.belt !== 'none') {
      const bc = spec.belt === 'blackbelt' ? '#151318' : ['leather', 'utility', 'chainbelt'].includes(spec.belt) ? '#4a2c18' : spec.belt === 'rope' ? C.wrap : spec.belt === 'mawashi' ? S : A;
      if (spec.belt === 'mawashi') { // the thick wrapped sumo belt: folded layers + the strip that runs down the front and back
        rect(R, 0, 0.5, 1, 1, bc); for (const v of [0.62, 0.75, 0.88]) seamL(R, [[0, v], [1, v]], celShadow(bc, 0.55));
        rect(R, 0.42, 0, 0.58, 0.5, bc); rect(R, 0.42, 0, 0.46, 0.5, celShadow(bc, 0.4));
        rect(R, 0, 0, 0.08, 0.5, bc); rect(R, 0.92, 0, 1, 0.5, bc);
        line(R, [[0, 0.5], [1, 0.5]], ink, 1); line(R, [[0.42, 0], [0.42, 0.5]], ink, 1); line(R, [[0.58, 0], [0.58, 0.5]], ink, 1);
      } else {
      rect(R, 0, 0.72, 1, 0.95, bc); line(R, [[0, 0.72], [1, 0.72]], ink, 1); line(R, [[0, 0.95], [1, 0.95]], ink, 1); }
      if (spec.belt === 'leather' || spec.belt === 'utility') { stitch(R, [[0, 0.76], [1, 0.76]], shade(bc, 0.3), 2); stitch(R, [[0, 0.91], [1, 0.91]], shade(bc, 0.3), 2); }
      if (!['blackbelt', 'sash', 'rope', 'mawashi'].includes(spec.belt)) rect(R, 0.46, 0.7, 0.54, 0.97, C.metal);
      if (DEN || CARGO || bottom === 'leatherpants') for (const u of [0.14, 0.36, 0.64, 0.86, 0.02, 0.98]) { rect(R, u - 0.012, 0.69, u + 0.012, 0.98, shade(S, 0.08)); seamL(R, [[u + 0.012, 0.69], [u + 0.012, 0.98]], celShadow(S, 0.6)); }
    }
    line(R, [[0.5, 0.0], [0.5, 0.4]], celShadow(S, 0.5), 1);
  }
  /* ---------------- ARMS (outer side of both limbs maps to u = 0.75) */
  // upper-sleeve coverage start (v) and colour per garment
  const upperV = SLEEVED ? 0 : { gi: 0.15, kimono: 0.1, tshirt: 0.5, hoodie: 0, turtleneck: 0, buttonup: 0.38, qipao: 0.75, mesh: 0, flannel: 0, sweater: 0 }[top];
  const sleeveCol = SLEEVED ? (outer === 'varsity' ? C.wrap : O) : P;
  const foreSleeve = SLEEVED || top === 'hoodie' || top === 'turtleneck' || top === 'mesh' || top === 'sweater';
  /** sleeve material for whichever layer is outermost on the arm */
  const sleeveMat = (R) => {
    if (SLEEVED) {
      if (outer === 'varsity') leatherSkin(R, C.wrap, { us: [0.45, 0.62], creases: 2 });
      else if (outer === 'puffer') { fill(R, O); cel(R, O, 0.35); }
      else outerMat(R);
      return;
    }
    if (top === 'flannel') { tartan(R, P, flannelDark, A); celOver(R, 0.3); return; }
    if (top === 'sweater') { knit(R, P); clipReg(R); cables(R, P, [0.75]); ctx.restore(); celOver(R, 0.3); return; }
    if (top === 'hoodie') { cloth(R, P, 3); heather(R, P, 0.2, 0.14); return; }
    if (top === 'turtleneck') { cloth(R, P, 2); ribs(R, P, 0, 1, 2, 0.4); return; }
    fill(R, sleeveCol); rect(R, 0, 0, 0.2, 1, celShadow(sleeveCol, 0.35)); rect(R, 0.8, 0, 1, 1, celShadow(sleeveCol, 0.35));
  };
  {
    const R = REG.upper;
    skin(R);
    line(R, [[0.35, 0.95], [0.45, 0.55], [0.5, 0.45]], skinSh, 1);
    line(R, [[0.55, 0.5], [0.6, 0.2]], skinSh, 1);
    if (['muscular', 'giant', 'athletic', 'toned'].includes(spec.body.build) && !spec.body.bust) {
      line(R, [[0.56, 0.86], [0.64, 0.6], [0.75, 0.54], [0.86, 0.6], [0.94, 0.86]], skinSh, 1);    // deltoid cap
      line(R, [[0.62, 0.48], [0.66, 0.25], [0.7, 0.12]], rgba(skinSh, 0.7), 1);                     // biceps / triceps split
      line(R, [[0.2, 0.55], [0.24, 0.3]], rgba(skinSh, 0.6), 1);
    }
    if (has('tattoo')) tattoo(R, 0.25, 0.35);
    if (has('veins')) veins(R, 0.5, 0.5, 1, 3);
    if (upperV != null && top === 'mesh' && !SLEEVED) mesh(R);
    else if (upperV != null) {
      const v0 = upperV;
      clipReg(R); clipV(R, v0, 1, () => sleeveMat(R));
      for (let i = 0; i < 3; i++) line(R, [[0.2 + i * 0.25, v0 + 0.1], [0.3 + i * 0.25, 0.9]], rgba(celShadow(sleeveCol, 0.6), 0.6), 1);
      if (v0 > 0) { line(R, [[0, v0], [1, v0]], ink, 1); if (top === 'tshirt') stitch(R, [[0, v0 + 0.08], [1, v0 + 0.08]], celShadow(P, 0.45), 2); }
      if (outer === 'track') for (const u of [0.72, 0.78]) rect(R, u - 0.018, 0, u + 0.018, 1, C.wrap);
      if (outer === 'varsity') rect(R, 0, 0.9, 1, 1, O);
      if (outer === 'puffer') for (let v = 0.15; v < 1; v += 0.33) rect(R, 0, v, 1, v + 0.06, celShadow(O, 0.45));
      if (outer === 'bomber') { pocket(R, 0.66, 0.4, 0.84, 0.72, O, { stitch: shade(O, 0.25) }); zipper(R, 0.75, 0.44, 0.7); for (const u of [0.69, 0.72, 0.78, 0.81]) rect(R, u - 0.008, 0.72, u + 0.008, 0.78, shade(O, 0.2)); }
      if (outer === 'windbreaker') { rect(R, 0, 0.7, 1, 1, A); rect(R, 0, 0.62, 1, 0.7, C.wrap); line(R, [[0, 0.62], [1, 0.62]], ink, 1); sheen(R, A, { k: 0.3, us: [0.5], v0: 0.7 }); }
      if (outer === 'denim') { seamL(R, [[0.75, 0], [0.75, 1]], celShadow(O, 0.6)); stitch(R, [[0.78, 0], [0.78, 1]], STITCH, 2); }
      if (outer === 'parka') { pocket(R, 0.66, 0.42, 0.84, 0.74, O, { flap: true, btn: C.metal }); }
      if (top === 'kimono' && !SLEEVED) { ctx.strokeStyle = rgba(A, 0.8); for (let y = R[1] + 3; y < R[1] + R[3] * (1 - v0); y += 7) { ctx.beginPath(); ctx.arc(R[0] + 12, y, 3, Math.PI, TAU); ctx.arc(R[0] + 32, y + 3, 3, Math.PI, TAU); ctx.stroke(); } }
      ctx.restore();
    }
    if (top === 'torngi') for (let u = 0; u < 1; u += 0.125) rect(R, u, 0.86 - rng() * 0.12, u + 0.125, 1, P);
    if (top === 'sleevelessgi') { // red undershirt cap sleeve over the deltoid, the cut-off gi shoulder ragged above it
      rect(R, 0, 0.64, 1, 1, A); rect(R, 0, 0.64, 1, 0.68, celShadow(A, 0.4)); line(R, [[0, 0.64], [1, 0.64]], ink, 1);
      for (let u = 0; u < 1; u += 0.1) { line(R, [[u + 0.03, 0.7], [u + 0.06, 0.86]], rgba(celShadow(A, 0.45), 0.7), 1); }
      for (let u = 0; u < 1; u += 0.0625) { const v = 0.86 - rng() * 0.07; rect(R, u, v, u + 0.0625, 1, P); line(R, [[u, v], [u + 0.0625, v + 0.02]], ink, 1); }
    }
    if (has('armband')) { rect(R, 0, 0.62, 1, 0.74, A); line(R, [[0, 0.62], [1, 0.62]], ink, 1); }
  }
  {
    const R = REG.fore;
    skin(R);
    line(R, [[0.4, 0.9], [0.45, 0.4]], skinSh, 1);
    if (has('tattoo')) tattoo(R, 0.3, 0.55, 0.8);
    if (has('veins')) veins(R, 0.5, 0.5, 1, 2);
    if (foreSleeve && top === 'mesh' && !SLEEVED) mesh(R, 0.12, 1);
    else if (foreSleeve) {
      clipV(R, 0.12, 1, () => sleeveMat(R));
      rect(R, 0, 0.12, 1, 0.22, rgba(celShadow(sleeveCol, 0.5), 0.75)); line(R, [[0, 0.12], [1, 0.12]], ink, 1);
      if (!SLEEVED && (top === 'hoodie' || top === 'sweater')) { rect(R, 0, 0.12, 1, 0.26, shade(P, -0.15)); ribs(R, shade(P, -0.15), 0.12, 0.26, 2, 0.6); }
      if (outer === 'track') for (const u of [0.72, 0.78]) rect(R, u - 0.018, 0.12, u + 0.018, 1, C.wrap);
      if (outer === 'puffer') for (let v = 0.3; v < 1; v += 0.4) rect(R, 0, v, 1, v + 0.08, celShadow(O, 0.45));
      if (outer === 'gakuran') for (const v of [0.2, 0.3]) button(R, 0.78, v, BRASS, 2);
      if (outer === 'denim') { seamL(R, [[0.75, 0.12], [0.75, 1]], celShadow(O, 0.6)); stitch(R, [[0.78, 0.12], [0.78, 1]], STITCH, 2); }
    } else if (top === 'flannel') { // sleeves rolled to mid-forearm: plaid above, folded cuff band
      clipV(R, 0.55, 1, () => { tartan(R, P, flannelDark, A); celOver(R, 0.3); });
      rect(R, 0.0, 0.55, 1, 0.7, mixHex(P, '#ffffff', 0.2)); seamL(R, [[0, 0.55], [1, 0.55]], ink); seamL(R, [[0, 0.7], [1, 0.7]], celShadow(P, 0.5));
      for (let u = 0.06; u < 1; u += 0.18) rect(R, u, 0.55, u + 0.03, 0.7, rgba(flannelDark, 0.35));
    }
    const hd = spec.hands;
    if (hd === 'wraps') wraps(R, 0, 0.42, C.wrap);
    if (hd === 'tape') wraps(R, 0, 0.2, C.wrap);
    if (hd === 'fingerless' || hd === 'gloves' || hd === 'mma') { rect(R, 0, 0, 1, 0.22, hd === 'mma' ? '#1a1418' : A); line(R, [[0, 0.22], [1, 0.22]], ink, 1); }
    if (hd === 'bracers' || hd === 'gauntlets') { const v1 = hd === 'gauntlets' ? 0.9 : 0.55; rect(R, 0, 0, 1, v1, C.metal); rect(R, 0, 0.1, 1, 0.16, celShadow(C.metal, 0.5)); rect(R, 0, 0.38, 1, 0.44, celShadow(C.metal, 0.5)); if (hd === 'gauntlets') rect(R, 0, 0.66, 1, 0.72, celShadow(C.metal, 0.5)); line(R, [[0, v1], [1, v1]], ink, 1); }
    if (hd === 'claws') { rect(R, 0, 0, 1, 0.3, '#2a1c1c'); line(R, [[0, 0.3], [1, 0.3]], ink, 1); }
    if (hd === 'boxing') { // laced glove cuff
      rect(R, 0, 0, 1, 0.36, A); rect(R, 0, 0, 0.2, 0.36, celShadow(A, 0.35)); rect(R, 0.8, 0, 1, 0.36, celShadow(A, 0.35));
      rect(R, 0, 0.24, 1, 0.3, '#f2f0ea'); line(R, [[0, 0.36], [1, 0.36]], ink, 1);
      for (let v = 0.04; v < 0.22; v += 0.06) seamL(R, [[0.2, v], [0.3, v + 0.04]], '#f2f0ea');
    }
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
    if (hd === 'boxing') { fill(R, A); cel(R, A, 0.35, 0.2); sheen(R, A, { k: 0.6, us: [0.42, 0.6], v0: 0.15, v1: 0.85 }); rect(R, 0, 0.88, 1, 1, '#f2f0ea'); }
  }
  /* ---------------- LEGS (outer side of both legs maps to u = 0.75) */
  {
    const R = REG.thigh;
    if (pantsList.includes(bottom)) {
      pantsMat(R, 'thigh');
      if (CARGO) { // bellows cargo pocket on the outer thigh (the 3D patch samples this exact area)
        pocket(R, 0.64, 0.24, 0.86, 0.6, S, { flap: true, btn: bottom === 'camo' ? '#2a2a1a' : shade(S, -0.45), fill: 'rgba(0,0,0,0)', flapCol: rgba('#000000', 0.14), stitch: rgba(celShadow(S, 0.5), 0.7) });
        seamL(R, [[0.3, 0.05], [0.7, 0.05]], celShadow(S, 0.55)); stitch(R, [[0.3, 0.09], [0.7, 0.09]], celShadow(S, 0.4), 2);
        legSeams(R, celShadow(S, 0.55));
      }
      if (bottom === 'ripped') for (const u of [0.45, 0.62]) { const [x, y] = regPx(R, u, 0.12); ctx.fillStyle = '#f0ece0'; ctx.fillRect(x - 5, y - 4, 10, 7); ctx.fillStyle = skinCol; ctx.fillRect(x - 4, y - 2, 8, 3); for (let k = -4; k < 5; k += 2) { ctx.fillStyle = '#f0ece0'; ctx.fillRect(x + k, y - 3, 1, 5); } }
      if (bottom === 'tights') rect(R, 0.71, 0, 0.79, 1, A);
      if (bottom === 'trackpants') for (const d of [-0.028, 0.028]) rect(R, 0.75 + d - 0.014, 0, 0.75 + d + 0.014, 1, C.wrap);
      if (bottom === 'sweats') legSeams(R, rgba(celShadow(S, 0.55), 0.8));
      if (bottom === 'leatherpants') { legSeams(R, ink); for (let v = 0.2; v < 0.9; v += 0.14) { seamL(R, [[0.745, v], [0.755, v + 0.05]], C.metal); } }
      if (bottom === 'hakama') hakamaSlit(R, 0.75, 1, 0.55, 0.05, 0.002);
      if (bottom === 'gipants') { pocket(R, 0.36, 0.0, 0.64, 0.24, S, { stitch: celShadow(S, 0.3), fill: rgba(shade(S, 0.08), 0.6) }); }
      if (bottom === 'kenpo') for (const [u, d] of [[0.3, 0.06], [0.46, -0.04], [0.62, 0.05], [0.8, -0.05]]) { seamL(R, [[u, 0.92], [u + d, 0.5], [u + d * 0.4, 0.05]], celShadow(S, 0.55)); seamL(R, [[u + 0.025, 0.85], [u + d + 0.02, 0.45]], rgba(shade(S, 0.28), 0.8)); }
    } else {
      skin(R); line(R, [[0.45, 0.9], [0.4, 0.3]], skinSh, 1); line(R, [[0.6, 0.85], [0.62, 0.35]], skinSh, 1);
      const sk = SKIRTS.includes(bottom), v0 = bottom === 'trunks' ? 0.78 : sk ? 0.8 : bottom === 'tattered' ? 0.2 : bottom === 'fightshorts' ? 0 : 0.5;
      const sc = sk ? '#1a1418' : S;
      rect(R, 0, v0, 1, 1, sc); rect(R, 0, v0, 0.2, 1, celShadow(sc, 0.35)); rect(R, 0.8, v0, 1, 1, celShadow(sc, 0.35));
      line(R, [[0, v0], [1, v0]], ink, 1);
      if (bottom === 'shorts') { rect(R, 0.7, v0, 0.8, 1, A); stitch(R, [[0, v0 + 0.05], [1, v0 + 0.05]], celShadow(S, 0.45), 2); }
      if (bottom === 'trunks') rect(R, 0, v0, 1, v0 + 0.05, A);
      if (bottom === 'fightshorts') { // loose satin fight shorts to just above the knee, side slits, skin-tight leggings underneath to below the knee (the dragon is a decal on the left leg)
        const LG = mixHex(S, '#08080c', 0.45), th = 0.43 * (spec.body.legs || 1), vh = (0.085 + 0.042) / (0.102 + th);
        fill(R, LG); sheen(R, LG, { k: 0.35, us: [0.44, 0.56] }); rect(R, 0, 0, 0.14, vh, celShadow(LG, 0.3)); rect(R, 0.86, 0, 1, vh, celShadow(LG, 0.3));
        rect(R, 0, 0, 1, 0.04, shade(LG, 0.12)); line(R, [[0, 0.04], [1, 0.04]], ink, 1);   // legging hem band at the knee
        clipV(R, vh, 1, () => { cloth(R, S, 3); sheen(R, S, { k: 0.3, us: [0.42, 0.6] }); foldsOver(R, 4, 0.28); });
        rect(R, 0, vh, 0.16, 1, celShadow(S, 0.3)); rect(R, 0.86, vh, 1, 1, celShadow(S, 0.3));
        rect(R, 0, vh, 1, vh + 0.05, shade(S, 0.08)); line(R, [[0, vh], [1, vh]], ink, 1);
        for (const d of [-0.02, 0.02]) line(R, [[0.75 + d, vh], [0.75 + d * 2.5, vh + 0.13]], ink, 1);   // side slit
      }
      if (bottom === 'tattered') { // knee-length cut-offs: worn cloth over the whole thigh, a torn hem, rips and loose threads
        clipV(R, v0, 1, () => { cloth(R, S, 4); foldsOver(R, 5, 0.3); });
        rect(R, 0, v0, 0.16, 1, celShadow(S, 0.3)); rect(R, 0.86, v0, 1, 1, celShadow(S, 0.3));
        const tr = RNG(seed + 41), fray = shade(S, 0.4);
        for (let u = 0; u < 1; u += 0.05) { const d = 0.02 + tr() * 0.07; ctx.fillStyle = S; const [x0, y0] = regPx(R, u, v0 + 0.002), [x1] = regPx(R, u + 0.05, v0), [xm, ym] = regPx(R, u + 0.025 + tr.range(-0.01, 0.01), v0 - d); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(xm, ym); ctx.closePath(); ctx.fill(); line(R, [[u + 0.025, v0], [u + 0.025 + tr.range(-0.02, 0.02), v0 - d - 0.03]], fray, 1); }   // torn teeth + loose threads
        line(R, [[0, v0 + 0.05], [1, v0 + 0.05]], rgba(celShadow(S, 0.5), 0.8), 1);
        for (const [u, v, w, h] of [[0.42, 0.42, 8, 6], [0.62, 0.3, 6, 4], [0.3, 0.7, 7, 5], [0.84, 0.55, 5, 4]]) { const [x, y] = regPx(R, u, v); ctx.fillStyle = celShadow(S, 0.55); ctx.fillRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2); ctx.fillStyle = skinCol; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.fillStyle = fray; for (let k = -w / 2 + 1; k < w / 2; k += 2) ctx.fillRect(x + k, y - h / 2, 1, h); }   // rips with threads across
        const [px, py] = regPx(R, 0.7, 0.78); ctx.fillStyle = shade(S, -0.18); ctx.fillRect(px - 5, py - 4, 10, 8); stitch(R, [[0.66, 0.74], [0.74, 0.74], [0.74, 0.82], [0.66, 0.82], [0.66, 0.74]], fray, 2);   // stitched patch
      }
      if (has('tattoo') && bottom !== 'tattered') tattoo(R, 0.3, 0.4, 0.9);
      if (has('veins')) veins(R, 0.5, 0.45, 1, 2);
    }
  }
  {
    const R = REG.calf;
    const f = spec.feet;
    if (pantsList.includes(bottom)) {
      pantsMat(R, 'calf');
      if (DEN) { // turned-up cuff + stacking creases
        if (bottom === 'baggy') for (let i = 0; i < 3; i++) { const v = 0.16 + i * 0.09; seamL(R, [[0.25, v], [0.4, v + 0.03], [0.55, v - 0.01], [0.75, v + 0.02]], celShadow(S, 0.55)); seamL(R, [[0.28, v + 0.025], [0.42, v + 0.05], [0.56, v + 0.02]], shade(S, 0.3)); }
        rect(R, 0, 0, 1, 0.1, shade(S, 0.16)); seamL(R, [[0, 0.1], [1, 0.1]], celShadow(S, 0.6)); stitch(R, [[0, 0.05], [1, 0.05]], STITCH, 2);
      } else if (bottom === 'sweats' || bottom === 'trackpants') {
        rect(R, 0, 0, 1, 0.14, shade(S, -0.12)); ribs(R, shade(S, -0.12), 0, 0.14, 2, 0.6); line(R, [[0, 0.14], [1, 0.14]], ink, 1);
        if (bottom === 'trackpants') { for (const d of [-0.028, 0.028]) rect(R, 0.75 + d - 0.014, 0.14, 0.75 + d + 0.014, 1, C.wrap); zipper(R, 0.82, 0.14, 0.4); }
      } else if (bottom === 'kenpo') {
        for (let i = 0; i < 6; i++) { const u = 0.04 + i * 0.17; seamL(R, [[u, 0.15], [u + 0.04, 0.34], [u + 0.01, 0.5]], celShadow(S, 0.6)); seamL(R, [[u + 0.05, 0.16], [u + 0.08, 0.3]], rgba(shade(S, 0.3), 0.8)); }
        rect(R, 0, 0.14, 1, 0.19, celShadow(S, 0.45)); line(R, [[0, 0.14], [1, 0.14]], ink, 1);
        if (['zori', 'tape', 'barefoot', 'sandals', 'geta', 'tabi'].includes(f)) wraps(R, 0, 0.14, C.wrap);   // white wraps bind the pants at the ankle
        else { rect(R, 0, 0, 1, 0.14, shade(S, -0.14)); ribs(R, shade(S, -0.14), 0, 0.14, 2, 0.6); }
      } else if (bottom === 'hakama') {
        rect(R, 0, 0, 1, 0.06, celShadow(S, 0.5)); seamL(R, [[0, 0.06], [1, 0.06]], ink); stitch(R, [[0, 0.1], [1, 0.1]], rgba(shade(S, 0.35), 0.8), 2);
      } else if (bottom !== 'tights' && bottom !== 'leatherpants') {
        rect(R, 0, 0, 1, 0.07, celShadow(S, 0.5)); for (let u = 0; u < 1; u += 0.08) rect(R, u, 0.09, u + 0.04, 0.11, rgba(shade(S, 0.3), 0.7));
      }
      if (bottom === 'tights') rect(R, 0.71, 0, 0.79, 1, A);
      if (bottom === 'leatherpants') legSeams(R, ink);
      if (CARGO) { legSeams(R, celShadow(S, 0.55)); seamL(R, [[0.3, 0.92], [0.7, 0.92]], celShadow(S, 0.55)); }
      if (bottom === 'ripped') { for (let u = 0; u < 1; u += 0.1) rect(R, u, 0, u + 0.05, 0.04 + rng() * 0.05, '#f0ece0'); const [x, y] = regPx(R, 0.55, 0.85); ctx.fillStyle = '#f0ece0'; ctx.fillRect(x - 4, y - 3, 8, 6); ctx.fillStyle = skinCol; ctx.fillRect(x - 3, y - 1, 6, 2); }
    } else {
      skin(R); line(R, [[0.35, 0.85], [0.45, 0.45]], skinSh, 1); line(R, [[0.7, 0.8], [0.62, 0.4]], skinSh, 1);
      if (f === 'slides' || f === 'skate') { // crew socks with stripes
        const sv = f === 'slides' ? 0.34 : 0.22;
        rect(R, 0, 0, 1, sv, '#f2f0ea'); rect(R, 0, 0, 0.2, sv, '#d6d2cc'); rect(R, 0.8, 0, 1, sv, '#d6d2cc'); ribs(R, '#f2f0ea', sv - 0.1, sv, 2, 0.4);
        rect(R, 0, sv - 0.09, 1, sv - 0.065, A); rect(R, 0, sv - 0.05, 1, sv - 0.025, A); line(R, [[0, sv], [1, sv]], ink, 1);
      }
    }
    if (bottom === 'fightshorts') { const LG = mixHex(S, '#08080c', 0.45); rect(R, 0, 0.8, 1, 1, LG); rect(R, 0, 0.8, 0.14, 1, celShadow(LG, 0.3)); rect(R, 0.86, 0.8, 1, 1, celShadow(LG, 0.3)); rect(R, 0, 0.8, 1, 0.83, shade(LG, 0.12)); line(R, [[0, 0.8], [1, 0.8]], ink, 1); }   // leggings end below the knee
    if (bottom !== 'hakama' && bottom !== 'kenpo') {
    if (f === 'tape' || f === 'zori') wraps(R, 0, f === 'zori' ? 0.2 : 0.24, C.wrap);
    if (f === 'shinwraps') { wraps(R, 0, 0.56, C.wrap); line(R, [[0, 0.56], [1, 0.56]], celShadow(C.wrap, 0.5), 1); }   // wrapped from the ankle to mid-shin
    if (f === 'boots' || f === 'combat') {
      const bc = '#2a2024', top2 = f === 'combat' ? 0.5 : 0.42;
      clipV(R, 0, top2, () => leatherSkin(R, bc, { us: [0.3, 0.68], creases: 2, cv0: 0.05, cv1: top2 - 0.08 }));
      rect(R, 0, top2 - 0.06, 1, top2, celShadow(bc, 0.5)); line(R, [[0, top2], [1, top2]], ink, 1);
      for (let v = 0.06; v < top2 - 0.06; v += 0.07) line(R, [[0.42, v], [0.58, v + 0.04]], '#bbb', 1);
      if (f === 'combat') { rect(R, 0.68, 0.12, 0.84, 0.16, C.metal); rect(R, 0.68, 0.3, 0.84, 0.34, C.metal); }
    }
    if (f === 'hightops') { rect(R, 0, 0, 1, 0.26, A); rect(R, 0, 0.2, 1, 0.26, '#f2f2f2'); line(R, [[0, 0.26], [1, 0.26]], ink, 1); for (let v = 0.04; v < 0.2; v += 0.06) line(R, [[0.42, v], [0.58, v + 0.03]], '#fff', 1); }
    if (f === 'wrestling') { rect(R, 0, 0, 1, 0.82, A); rect(R, 0, 0.74, 1, 0.82, '#f2f2f2'); line(R, [[0, 0.82], [1, 0.82]], ink, 1); rect(R, 0.2, 0, 0.26, 0.74, C.wrap); for (let v = 0.06; v < 0.7; v += 0.08) line(R, [[0.44, v], [0.56, v + 0.04]], '#fff', 1); }
    if (f === 'tabi') rect(R, 0, 0, 1, 0.12, C.wrap);
    }
    if (bottom === 'gipants') rect(R, 0, 0, 1, 0.05, celShadow(S, 0.55));
  }
  {
    const R = REG.foot;
    const f = spec.feet;
    if (f === 'barefoot' || f === 'tape' || f === 'sandals' || f === 'geta' || f === 'zori' || f === 'shinwraps') {
      skin(R);
      rect(R, 0, 0, 0.22, 1, skinSh);                                                      // sole
      for (let i = 0; i < 4; i++) line(R, [[0.56 + i * 0.045, 0.84], [0.56 + i * 0.045, 1]], skinSh, 1);   // toe splits
      rect(R, 0.25, 0.22, 0.3, 0.34, skinSh); rect(R, 0.94, 0.22, 1, 0.34, skinSh);         // ankle bones
      if (f === 'tape') wraps(R, 0.2, 0.6, C.wrap);
      if (f === 'sandals') { rect(R, 0, 0, 0.29, 1, '#5a3a22'); rect(R, 0.95, 0, 1, 1, '#5a3a22'); rect(R, 0, 0, 1, 0.12, '#5a3a22'); rect(R, 0.27, 0.52, 0.97, 0.64, '#7a5032'); line(R, [[0.27, 0.64], [0.97, 0.64]], '#3a2414', 1); }   // sole, heel strap, strap over the forefoot
      if (f === 'shinwraps') { wraps(R, 0.1, 0.7, C.wrap); line(R, [[0.22, 0.7], [1, 0.7]], celShadow(C.wrap, 0.5), 1); rect(R, 0, 0, 0.22, 0.1, skinSh); }   // heel and instep wrapped, toes and ball of the foot bare
      if (f === 'zori') { // ankle + arch wrapped, toes bare, black thong from between the toes to both sides
        wraps(R, 0.14, 0.64, C.wrap); line(R, [[0.25, 0.64], [1, 0.64]], celShadow(C.wrap, 0.4), 1);
        for (const ue of [0.3, 0.93]) line(R, [[0.6, 0.86], [ue, 0.58]], '#141016', 3);
        line(R, [[0.6, 0.86], [0.6, 0.94]], '#141016', 2);
      }
      if (f === 'geta') { rect(R, 0.4, 0.5, 0.6, 0.9, A); line(R, [[0.5, 0.9], [0.5, 1]], A, 2); }
    } else if (f === 'slides') { // white sock + one wide padded strap
      fill(R, '#f2f0ea'); cel(R, '#f2f0ea', 0.22, 0.12);
      rect(R, 0.25, 0.3, 1, 0.66, A); rect(R, 0.25, 0.3, 0.5, 0.66, celShadow(A, 0.3)); rect(R, 0.75, 0.3, 1, 0.66, celShadow(A, 0.3));
      rect(R, 0.52, 0.44, 0.73, 0.52, C.wrap); seamL(R, [[0.25, 0.3], [1, 0.3]], ink); seamL(R, [[0.25, 0.66], [1, 0.66]], ink);
    } else if (f === 'skate') { // suede skate shoe: toe cap, side wave stripe, laces, padded collar
      const sc = '#24222a';
      fill(R, sc); heather(R, sc, 0.3, 0.12); cel(R, sc, 0.3, 0.15);
      rect(R, 0, 0, 1, 0.12, shade(sc, 0.15)); seamL(R, [[0, 0.12], [1, 0.12]], ink);
      rect(R, 0, 0.76, 1, 1, shade(sc, 0.08)); seamL(R, [[0, 0.76], [1, 0.76]], ink);
      for (const [u0, u1] of [[0.25, 0.5], [0.75, 1]]) { ctx.strokeStyle = '#f2f0ea'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i <= 8; i++) { const t = i / 8, [x, y] = regPx(R, lerp(u0, u1, 0.5) + Math.sin(t * Math.PI * 1.5) * (u1 - u0) * 0.25, lerp(0.18, 0.7, t)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
      for (let v = 0.36; v < 0.74; v += 0.08) { seamL(R, [[0.53, v], [0.72, v + 0.05]], '#f2f0ea'); seamL(R, [[0.53, v + 0.05], [0.72, v]], '#d6d2cc'); }
      rect(R, 0.58, 0, 0.67, 0.1, A);
    } else {
      const sc = f === 'sneakers' || f === 'hightops' || f === 'wrestling' ? A : f === 'tabi' ? C.wrap : '#2a2024';
      if (f === 'boots' || f === 'combat') leatherSkin(R, sc, { us: [0.62, 0.88], creases: 1, cv0: 0.5, cv1: 0.7 }); else { fill(R, sc); cel(R, sc, 0.35, 0.2); }
      rect(R, 0, 0, 1, 0.18, f === 'sneakers' || f === 'hightops' ? '#f2f2f2' : '#151015');
      line(R, [[0, 0.18], [1, 0.18]], ink, 1);
      if (f === 'sneakers' || f === 'hightops') { line(R, [[0.4, 0.5], [0.6, 0.6]], '#fff', 1); line(R, [[0.4, 0.62], [0.6, 0.72]], '#fff', 1); line(R, [[0.1, 0.3], [0.3, 0.55], [0.55, 0.3]], C.wrap, 2); rect(R, 0, 0.8, 1, 1, rgba('#ffffff', 0.18)); for (let u = 0.3; u < 0.5; u += 0.05) rect(R, u, 0.86, u + 0.02, 0.9, rgba('#000000', 0.35)); }
      if (f === 'combat' || f === 'boots') { for (let v = 0.4; v < 0.9; v += 0.12) line(R, [[0.42, v], [0.58, v + 0.05]], '#bbb', 1); rect(R, 0, 0.82, 1, 1, celShadow(sc, 0.3)); stitch(R, [[0, 0.24], [1, 0.24]], '#8a7a6a', 2); }
      if (f === 'tabi') line(R, [[0.62, 0.7], [0.62, 1]], ink, 1);
    }
    if (BIG_SHOES.includes(f) || f === 'slides' || f === 'tabi') {
      const midsole = f === 'sneakers' || f === 'hightops' || f === 'skate' || f === 'slides' ? '#f2f0ea' : f === 'tabi' ? '#3a3036' : '#151015';
      rect(R, 0, 0, 0.22, 1, '#2a2628');                                                   // outsole
      rect(R, 0.22, 0, 0.29, 1, midsole); rect(R, 0.95, 0, 1, 1, midsole);                  // midsole edge on both sides
      line(R, [[0.29, 0], [0.29, 1]], ink, 1); line(R, [[0.95, 0], [0.95, 1]], ink, 1);
    }
  }
  /* ---------------- HAIR strands / shaved / curls */
  paintHairTextures(ctx, spec, C, seed, { rect, line });
  /* ---------------- ACCENT cloth (belts, headbands, scarves) */
  cloth(REG.accent, A, 3); line(REG.accent, [[0, 0.1], [1, 0.1]], celShadow(A, 0.5), 1); line(REG.accent, [[0, 0.9], [1, 0.9]], celShadow(A, 0.5), 1);
  if (spec.headwear === 'bucket') for (let v = 0.06; v < 0.3; v += 0.06) stitch(REG.accent, [[0, v], [1, v]], celShadow(A, 0.45), 2);   // bucket-hat brim rows
  cloth(REG.scarf, A, 6, { hemBot: true });
  /* ---------------- OUTER / skirt / sleeves */
  for (const R of [REG.outer, REG.outer2]) { outerMat(R); rect(R, 0, 0, 1, 0.07, celShadow(O, 0.5)); }
  foldsOver(REG.outer, 5, 0.3);
  if (outer === 'track') { rect(REG.outer, 0.3, 0, 0.33, 1, C.wrap); }
  if (outer === 'denim') for (const R of [REG.outer, REG.outer2]) { stitch(R, [[0, 0.22], [1, 0.22]], STITCH, 2); stitch(R, [[0, 0.8], [1, 0.8]], STITCH, 2); for (let u = 0.1; u < 1; u += 0.5) button(R, u, 0.5, BRASS); }
  if (outer === 'gakuran') { const R = REG.outer2; rect(R, 0, 0.86, 1, 1, '#f2f0ea'); line(R, [[0, 0.86], [1, 0.86]], ink, 1); for (const u of [0.25, 0.75]) button(R, u, 0.45, BRASS, 2); }
  if (outer === 'leather') { const R = REG.outer2; for (const u of [0.25, 0.75]) { rect(R, u - 0.06, 0.25, u + 0.06, 0.75, C.metal); rect(R, u - 0.03, 0.38, u + 0.03, 0.62, O); } }
  if (outer === 'windbreaker' || outer === 'parka') { const R = REG.outer2; rect(R, 0, 0, 1, 0.2, shade(O, -0.12)); ribs(R, O, 0, 0.2, 2, 0.5); }
  if (outer === 'puffer') for (const R of [REG.outer, REG.outer2]) for (let v = 0.1; v < 1; v += 0.3) { rect(R, 0, v, 1, v + 0.06, celShadow(O, 0.45)); rect(R, 0, v + 0.1, 1, v + 0.15, shade(O, 0.22)); }
  if (outer === 'haori') { const R = REG.outer; ctx.save(); ctx.beginPath(); ctx.rect(R[0], R[1], R[2], R[3]); ctx.clip(); ctx.strokeStyle = rgba(shade(O, 0.35), 0.8); for (let y = R[1]; y < R[1] + R[3]; y += 8) for (let x = R[0]; x < R[0] + R[2]; x += 8) { ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 4, y); ctx.lineTo(x + 8, y + 4); ctx.lineTo(x + 4, y + 8); ctx.closePath(); ctx.stroke(); } ctx.restore(); }
  if (outer === 'cape') { rect(REG.outer, 0, 0, 1, 0.06, A); }
  cloth(REG.skirt, P, 5, { hemBot: true });
  if (['gi', 'torngi', 'kimono', 'sleevelessgi'].includes(top)) for (let v = 0.2; v < 1; v += 0.16) stitch(REG.skirt, [[0, v], [1, v]], celShadow(P, 0.3), 2);   // quilted lapel / skirt rows
  cloth(REG.sleeve, P, 4, { hemBot: true });
  if (top === 'buttonup') for (let u = 0.04; u < 1; u += 0.12) line(REG.sleeve, [[u, 0], [u, 1]], rgba(A, 0.7), 1);
  if (top === 'flannel') { const R = REG.sleeve; tartan(R, mixHex(P, '#ffffff', 0.18), mixHex(flannelDark, '#ffffff', 0.15), A); celOver(R, 0.25); seamL(R, [[0, 0.04], [1, 0.04]], ink); }
  {
    const hoodie = top === 'hoodie', hc = hoodie || outer === 'none' || outer === 'cape' ? P : O;
    cloth(REG.hood, hc, 4); if (hoodie) heather(REG.hood, hc, 0.2, 0.14);
    rect(REG.hood, 0, 0.9, 1, 1, shade(hc, -0.15));
  }
  {
    const R = REG.wrapR; fill(R, C.wrap); wraps(R, 0, 1, C.wrap);
  }
  // belt tails (accent2 = black belt)
  {
    const R = REG.misc; const bc = spec.belt === 'blackbelt' ? '#151318' : spec.belt === 'mawashi' ? S : A;
    fill(R, bc); cel(R, bc, 0.3); line(R, [[0.5, 0], [0.5, 1]], shade(bc, 0.2), 1);
  }
  /* metal + glow */
  {
    const R = REG.metal; fill(R, C.metal); rect(R, 0, 0, 1, 0.3, celShadow(C.metal, 0.4)); rect(R, 0.2, 0.6, 0.4, 0.9, '#ffffff');
    const G = REG.glow; fill(G, C.glow); rect(G, 0.3, 0.3, 0.7, 0.7, shade(C.glow, 0.6));
    fill(REG.spare, '#141018');
    if (bottom === 'fightshorts') paintDragonDecal(ctx, REG.spare, A);
    if (bottom === 'hakama') { // himo ties (left half) + koshiita back board (right half)
      const Sp = REG.spare; fill(Sp, S); cel(Sp, S, 0.22);
      line(Sp, [[0, 0.08], [0.5, 0.08]], ink, 1); line(Sp, [[0, 0.92], [0.5, 0.92]], ink, 1); stitch(Sp, [[0, 0.2], [0.5, 0.2]], rgba(shade(S, 0.3), 0.8), 2);
      rect(Sp, 0.5, 0, 1, 1, shade(S, 0.04)); line(Sp, [[0.5, 0], [0.5, 1]], ink, 1);
      for (const d of [0.08, 0.16]) { line(Sp, [[0.5 + d, d], [1 - d, d], [1 - d, 1 - d], [0.5 + d, 1 - d], [0.5 + d, d]], rgba(shade(S, 0.32), 0.9), 1); }
    }
  }
  /* ---------------- extension regions: knit trim, soles, lenses, straps, prints, leather, fur, lining, studs */
  {
    const trimCol = spec.outer === 'varsity' || spec.outer === 'bomber' ? A : ['hoodie', 'jersey', 'turtleneck', 'sweater'].includes(top) ? shade(P, -0.15) : spec.outer === 'windbreaker' ? shade(O, -0.12) : celShadow(O, 0.25);
    const R = REG.trim; fill(R, trimCol);
    for (let u = 0; u < 1; u += 0.125) rect(R, u, 0, u + 0.04, 1, celShadow(trimCol, 0.4));
    rect(R, 0, 0.45, 1, 0.55, spec.outer === 'varsity' ? C.wrap : shade(trimCol, 0.2));
    const whiteSole = ['sneakers', 'hightops', 'skate'].includes(spec.feet);
    const So = REG.sole; const sc = whiteSole ? '#f2f0ea' : spec.feet === 'slides' ? shade(A, -0.2) : spec.feet === 'zori' ? '#a8844e' : '#1a1418';
    fill(So, sc); rect(So, 0, 0, 1, 0.3, celShadow(sc, 0.4)); for (let u = 0; u < 1; u += 0.16) rect(So, u, 0.05, u + 0.06, 0.25, celShadow(sc, 0.6));
    rect(So, 0, 0.82, 1, 1, spec.feet === 'skate' ? '#1a1418' : whiteSole ? A : '#3a2e2a');
    if (spec.feet === 'zori') { rect(So, 0, 0.82, 1, 1, '#2a2024'); for (let v = 0.34; v < 0.8; v += 0.08) line(So, [[0, v], [1, v + 0.03]], celShadow(sc, 0.35), 1); }   // woven straw, black rim
    if (spec.feet === 'skate') { rect(So, 0, 0.5, 1, 0.58, '#1a1418'); stitch(So, [[0, 0.7], [1, 0.7]], '#9a968e', 2); }
    const L = REG.lens; fill(L, '#0e0c18'); rect(L, 0, 0.5, 1, 1, '#24204a'); rect(L, 0.15, 0.6, 0.45, 0.85, '#9ad8ff'); rect(L, 0.55, 0.65, 0.65, 0.8, '#ffffff');
    const St = REG.strap; fill(St, '#231a1c'); rect(St, 0, 0, 1, 0.15, '#120c0e'); rect(St, 0, 0.85, 1, 1, '#120c0e'); for (let u = 0.05; u < 1; u += 0.2) rect(St, u, 0.45, u + 0.05, 0.55, C.metal);
    const Le = REG.leather; const lc = spec.outer === 'leather' ? O : '#2a2024'; fill(Le, lc); cel(Le, lc, 0.4, 0.2); rect(Le, 0.4, 0.6, 0.5, 0.9, shade(lc, 0.35));
    const F = REG.fur; const fc = outer === 'parka' ? '#8a7258' : mixHex(O, '#e8dcc8', 0.6); fill(F, fc); const fr = RNG(seed + 3); for (let i = 0; i < 150; i++) { const [x, y] = regPx(F, fr(), fr()); ctx.fillStyle = i % 3 === 0 ? celShadow(fc, 0.45) : i % 3 === 1 ? shade(fc, 0.35) : mixHex(fc, '#2a2018', 0.35); ctx.fillRect(x | 0, y | 0, 1, 2 + (i % 2)); }
    const Li = REG.lining; fill(Li, A); cel(Li, A, 0.3);
    const Sd = REG.studs; fill(Sd, '#1a1418'); for (let u = 0.1; u < 1; u += 0.25) for (let v = 0.15; v < 1; v += 0.35) { rect(Sd, u, v, u + 0.12, v + 0.18, C.metal); rect(Sd, u, v + 0.1, u + 0.06, v + 0.18, '#ffffff'); }
    const Wp = REG.weapon;   // hand-held weapons: rattan (sticks) or lacquered wood (cane), v runs along the shaft
    if (spec.weapon === 'cane') { fill(Wp, '#2a1810'); rect(Wp, 0.62, 0, 0.74, 1, '#5a3424'); for (let v = 0.08; v < 1; v += 0.3) rect(Wp, 0, v, 1, v + 0.01, '#140a06'); }
    else { const rt = '#c69a52'; fill(Wp, rt); rect(Wp, 0.55, 0, 0.75, 1, '#e8c47c'); rect(Wp, 0, 0, 0.18, 1, celShadow(rt, 0.4));
      for (const v of [0.18, 0.4, 0.62, 0.84]) { rect(Wp, 0, v, 1, v + 0.035, '#4a2a14'); rect(Wp, 0, v + 0.035, 1, v + 0.05, '#f0d494'); }   // rattan nodes
      rect(Wp, 0, 0, 1, 0.12, A); for (let u = 0; u < 1; u += 0.2) line(Wp, [[u, 0], [u + 0.2, 0.12]], celShadow(A, 0.5), 1);   // taped grip at the pommel
    }
    const Pl = REG.pleat;
    if (bottom === 'plaidskirt') { tartan(Pl, S, mixHex(S, '#0c0a18', 0.7), mixHex(A, '#ffffff', 0.2), 1.3); celOver(Pl, 0.22); rect(Pl, 0, 0, 1, 0.05, celShadow(S, 0.5)); }
    else cloth(Pl, S, 2, { hemBot: true });
    for (let u = 0.0625; u < 1; u += 0.125) { line(Pl, [[u, 0], [u, 1]], celShadow(S, 0.5), 1); line(Pl, [[u + 0.02, 0], [u + 0.02, 1]], shade(S, 0.25), 1); }
  }
  /* ---------------- BATTLE DAMAGE layers */
  if (dmg > 0) paintBodyDamage(ctx, spec, C, dmg, seed, { rect, line, regPx });
}

/** 狂 (madness) as brush strokes: x/y in 0..1 with y down, each point [x, y, brush width] */
const KYO_STROKES = [
  [[0.37, 0.05, 1.05], [0.28, 0.14, 0.9], [0.13, 0.24, 0.5]],                                                         // 犭: the short falling stroke at the top
  [[0.08, 0.13, 1], [0.24, 0.24, 1.1], [0.34, 0.4, 1.15], [0.37, 0.6, 1.15], [0.33, 0.8, 1.05], [0.24, 0.93, 1], [0.15, 0.84, 0.6]],   // the long bowed hook
  [[0.38, 0.42, 1.15], [0.28, 0.58, 1], [0.15, 0.71, 0.7], [0.02, 0.8, 0.4]],                                         // the falling stroke across it
  [[0.5, 0.15, 0.9], [0.73, 0.14, 0.85], [0.95, 0.13, 0.95]],                                                         // 王: top
  [[0.73, 0.15, 1], [0.73, 0.5, 0.95], [0.73, 0.86, 1]],                                                              // the upright
  [[0.54, 0.49, 0.85], [0.73, 0.48, 0.8], [0.91, 0.47, 0.9]],                                                         // middle
  [[0.48, 0.87, 0.95], [0.73, 0.86, 0.9], [0.98, 0.85, 1]],                                                           // bottom
];
const KYO_U = 0.28;   // how much of the way round the chest the back kanji spans
/** draw 狂 with round brush strokes; toPx maps kanji space to canvas pixels, sz is the brush size in pixels, passes go wide/faint to thin/bright */
function drawKyo(ctx, toPx, sz, passes) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const ps of passes) {
    ctx.strokeStyle = ps.col; if (ps.blur) { ctx.shadowColor = ps.col; ctx.shadowBlur = ps.blur; } else ctx.shadowBlur = 0;
    for (const st of KYO_STROKES) for (let i = 0; i < st.length - 1; i++) {
      const [x0, y0, w0] = st[i], [x1, y1, w1] = st[i + 1], a = toPx(x0, y0), b = toPx(x1, y1);
      ctx.lineWidth = Math.max(0.6, sz * ps.w * (w0 + w1) / 2); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  ctx.restore();
}
const _kyoTex = {};
/** a soft glowing 狂 on a transparent canvas, for the additive glow laid over the back */
function kyoGlowTex(col) {
  if (_kyoTex[col]) return _kyoTex[col];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), M = 0.14, toPx = (u, v) => [(M + u * (1 - 2 * M)) * 128, (M + v * (1 - 2 * M)) * 128];
  drawKyo(x, toPx, 6, [{ col: rgba(col, 0.5), w: 2.6, blur: 14 }, { col, w: 1.3, blur: 8 }, { col: mixHex(col, '#ffffff', 0.75), w: 0.5 }]);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  return (_kyoTex[col] = t);
}
/** the glow over the back kanji: a curved sheet hugging the back of the chest (chest-joint space), laid out like the painted strokes */
function kyoGlowMesh(D, col) {
  const rings = chestRings(D), y0 = rings[0].y, y1 = rings[rings.length - 1].y, sc = D.chestSc, M = 0.14;
  const at = y => { for (let i = 1; i < rings.length; i++) if (y <= rings[i].y || i === rings.length - 1) { const a = rings[i - 1], b = rings[i], t = clamp((y - a.y) / ((b.y - a.y) || 1), 0, 1); return [lerp(a.rx, b.rx, t), lerp(a.rzb ?? a.rz, b.rzb ?? b.rz, t)]; } };
  const pos = [], uv = [], idx = [], NU = 10, NV = 10;
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const tu = i / NU, tv = j / NV, kx = (tu - M) / (1 - 2 * M), ky = (tv - M) / (1 - 2 * M);   // kanji space, with a margin for the glow
    const u = (kx - 0.5) * KYO_U, v = 0.9 - ky * 0.78, a = -Math.PI + u * TAU, y = y0 + v * (y1 - y0), [rx, rz] = at(y);
    let p = [Math.sin(a) * rx, y, Math.cos(a) * rz]; if (sc) p = sc(p[0], p[1], p[2]);
    pos.push(p[0] * 1.07, p[1], p[2] * 1.07); uv.push(tu, 1 - tv);
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c2 = a + NU + 1, d = c2 + 1; idx.push(a, c2, b, b, c2, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, k) => (k % 3 === 2 ? -1 : 0)), 3)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, psxMat({ map: kyoGlowTex(col), transparent: true, unlit: true, additive: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 3; m.name = 'kyoGlow';
  return m;
}
/** Face paint inside the head region (centered at u = 0.5). Shared language with the 2D portraits.
 *  Texels on the head are ~0.76x as wide as they are tall in world space, so shapes are drawn a little wide. */
function faceTones(skin) {
  const lum = luminance(skin);
  return {
    sh: mixHex(celShadow(skin, 0.26), '#9a3a2a', 0.18),        // warm cel shadow
    sh2: mixHex(celShadow(skin, 0.42), '#6a2030', 0.2),        // deep crease
    hi: shade(skin, 0.2),
    lip: mixHex(skin, '#b8384a', lum > 0.45 ? 0.3 : 0.22),
    blush: rgba('#ff4a5a', lum > 0.6 ? 0.28 : lum > 0.4 ? 0.2 : 0.12),
  };
}
const EYE_SHAPES = {
  //        white w,h  iris  inner-corner drop  lash weight  outer wing  lower lid
  fierce: { w: 9, h: 5, iw: 5, tilt: 1, lash: 2, wing: 2, lower: 1 },
  round: { w: 9, h: 7, iw: 6, tilt: 0, lash: 2, wing: 1, lower: 2 },
  narrow: { w: 10, h: 3, iw: 4, tilt: 0, lash: 2, wing: 2, lower: 1 },
  sleepy: { w: 9, h: 4, iw: 5, tilt: -1, lash: 3, wing: 1, lower: 1 },
  glowing: { w: 9, h: 5, iw: 5, tilt: 1, lash: 2, wing: 2, lower: 1 },
  cold: { w: 10, h: 5, iw: 4, tilt: 0, lash: 1, wing: 2, lower: 1 },
  sharp: { w: 10, h: 4, iw: 3, tilt: 2, lash: 2, wing: 3, lower: 1 },
  droopy: { w: 9, h: 5, iw: 5, tilt: 0, lash: 2, wing: 2, lower: 1, droop: 2 },
  wide: { w: 9, h: 8, iw: 6, tilt: 0, lash: 2, wing: 1, lower: 2, shine: 1 },
  hooded: { w: 10, h: 4, iw: 5, tilt: 0, lash: 3, wing: 1, lower: 1, lid: 1 },
  cat: { w: 10, h: 5, iw: 4, tilt: 2, lash: 2, wing: 3, lower: 1, slit: 1 },
  sparkle: { w: 9, h: 8, iw: 7, tilt: 0, lash: 2, wing: 1, lower: 2, shine: 1, sparkle: 1 },
  beady: { w: 9, h: 5, iw: 2, tilt: 0, lash: 1, wing: 1, lower: 1 },
  tired: { w: 10, h: 4, iw: 5, tilt: -1, lash: 2, wing: 1, lower: 1, lid: 1, bags: 1 },
  stern: { w: 10, h: 3, iw: 4, tilt: 1, lash: 2, wing: 1, lower: 1, stern: 1 },   // narrowed, the brow pressing down on it
  demon: { w: 10, h: 5, iw: 6, tilt: 3, lash: 2, wing: 3, lower: 1 },               // a burning wedge: the lid slams down toward the nose
};
/** one anime eye drawn texel by texel. s = -1 / +1 side, ex = eye center x, ey = eye bottom row */
function paintEye(ctx, ex, ey, s, style, C, T, o = {}) {
  const ink = '#140c14', E = EYE_SHAPES[style] || EYE_SHAPES.fierce;
  const w = E.w, h = E.h, half = Math.floor(w / 2);
  const px = (dx, y, c, ww = 1, hh = 1) => { ctx.fillStyle = c; ctx.fillRect(s > 0 ? ex + dx : ex - dx - ww, y, ww, hh); };
  if (style === 'demon') { // an angry wedge: the upper lid slopes hard down to the nose, dark whites, an iris burning white-hot in the middle
    const g = C.glow || C.eye, top = ey - h + 1;
    for (let dx = -half; dx <= half; dx++) {
      const t = (dx + half) / w, cut = Math.round((1 - t) * 3.2), y0 = top + cut, y1 = ey - (t > 0.85 ? 1 : 0);
      if (y1 < y0) continue;
      px(dx, y0, mixHex(g, '#04050a', 0.8), 1, y1 - y0 + 1);                                         // whites, smouldering dark
      if (dx >= -2 && dx <= 3) px(dx, y0, dx === 0 || dx === 1 ? '#ffffff' : shade(g, 0.25), 1, y1 - y0 + 1);   // the iris, white-hot at its core
      px(dx, y0 - 2, ink, 1, 2);                                                                     // heavy lid line along the slope
    }
    for (let k = 1; k <= 3; k++) px(half + k, top - 2 - k + 1, ink, 1, 2);                          // the outer corner flicks up and out
    px(-half - 1, top + 3, ink, 1, 2);                                                               // inner corner, pressed low
    px(-half + 1, ey + 1, ink, w - 1);                                                               // a hard lower lid
    px(-half + 2, ey + 2, rgba(T.sh2, 0.8), w - 3);                                                  // and the shadow under it
    px(-half + 3, top - 4, rgba(T.sh2, 0.9), w - 3);                                                 // the lid crease, pulled down too
    return;
  }
  // dx runs from the inner corner (-half) to the outer corner (+half); the inner corner sits lower when tilt > 0
  const top = ey - h + 1;
  // sclera: almond (corners trimmed)
  const sclera = style === 'glowing' ? mixHex(C.glow, '#1a1020', 0.75) : '#f6f2ec';
  for (let r = 0; r < h; r++) {
    const trimIn = (r === 0 && h > 2) ? 1 : 0, trimOut = (r === h - 1 && h > 2) ? 1 : 0;
    px(-half + trimIn, top + r, sclera, w - trimIn - trimOut);
  }
  // iris: dark top band (lash shadow), mid tone, light bottom, pupil, highlight
  const ic = style === 'glowing' ? C.glow : C.eye;
  const iw = E.iw, ix = -Math.floor(iw / 2) + (style === 'cold' ? 0 : 0);
  for (let r = 0; r < h; r++) {
    const c = r === 0 ? mixHex(ic, ink, 0.55) : r >= h - 1 && h > 2 ? shade(ic, 0.35) : ic;
    const inset = (h >= 5 && (r === 0 || r === h - 1)) ? 1 : 0;
    px(ix + inset, top + r, c, iw - inset * 2);
  }
  if (style === 'glowing') { px(ix + 1, top + 1, '#ffffff', Math.max(1, iw - 2), Math.max(1, h - 2)); }
  else {
    const pw = style === 'cold' || E.slit ? 1 : iw >= 5 ? 2 : 1;
    if (h > 2) px(ix + Math.floor((iw - pw) / 2), top + (E.slit ? 0 : 1), mixHex(ic, ink, 0.85), pw, Math.max(1, E.slit ? h : h - 2));
    px(ix + iw - 2, top + (h > 2 ? 1 : 0), '#ffffff');                                  // catch-light
    if (h >= 5) px(ix, top + h - 2, rgba('#ffffff', 0.55));
  }
  // heavy upper lash line: follows the almond, drops at the inner corner, flicks up at the outer corner
  for (let dx = -half - 1; dx <= half + 1; dx++) {
    const t = (dx + half + 1) / (w + 1);
    const lift = E.tilt > 0 ? Math.round((1 - t) * E.tilt) : E.tilt < 0 ? 0 : 0;
    const droop = E.droop ? Math.round(Math.max(0, t - 0.55) / 0.45 * E.droop) : 0;   // tareme: outer corner falls
    px(dx, top - E.lash + lift + droop, ink, 1, E.lash);
  }
  if (E.droop) for (let k = 1; k <= E.wing; k++) px(half + k, top - E.lash + E.droop + k, ink, 1, 2);   // wing flicks down
  else for (let k = 1; k <= E.wing; k++) px(half + k, top - E.lash + 1 - k, ink, 1, 2);          // outer wing
  if (E.shine) { px(ix + 1, top + h - 3, '#ffffff'); px(ix + iw - 2, top + 2, rgba('#ffffff', 0.8)); }   // extra sparkle on big eyes
  if (E.sparkle) { px(ix + iw - 3, top + 1, '#ffffff', 2, 2); px(ix + 2, top + h - 2, rgba('#ffffff', 0.9)); px(ix + iw - 2, top + h - 3, rgba('#ffffff', 0.7)); }
  if (E.bags) { px(-half + 2, ey + 2, T.sh, w - 3); px(0, ey + 3, rgba(T.sh, 0.6), half); }   // tired bags under the eye
  if (E.lid) { px(-half, top, mixHex(C.skin, ink, 0.45), w); px(-half + 1, top + 1, rgba(mixHex(C.skin, ink, 0.3), 0.7), w - 2); }   // heavy hooded lid
  px(-half - 1, top - E.lash + (E.tilt > 0 ? E.tilt + 1 : 1), ink, 1, 2);                  // inner corner
  if (style === 'sleepy') px(-half, top, mixHex(C.skin, ink, 0.4), w);                       // heavy lid
  // lid crease above the lash
  px(-half + 2, top - E.lash - 2 + (E.tilt > 0 ? 1 : 0), T.sh, w - 2);
  if (E.stern) px(-half + 1, ey + 2, rgba(T.sh, 0.6), w - 2);   // squint crease under the eye
  // lower lid: soft line on the outer half, ink tick at the corner
  px(0, ey + 1, T.sh, half + 1);
  px(half - 1 + (E.lower > 1 ? 0 : 1), ey + 1, ink, E.lower > 1 ? 2 : 1);
  if (E.lower > 1) { px(1, ey + 2, ink); px(3, ey + 2, ink); }                              // lower lashes
}
/** A rearing dragon for the front of the LEFT fight-shorts leg. Painted on its side into the spare strip
 *  (logical x = across the leg, 0..40; y = down the leg, 0..64); clear texels are dropped by the alpha test. */
function paintDragonDecal(ctx, R, col) {
  ctx.save();
  ctx.clearRect(R[0], R[1], R[2], R[3]);
  ctx.setTransform(0, 1, 1, 0, R[0], R[1]);
  const DK = celShadow(col, 0.5), HI = shade(col, 0.38), OL = '#06080a';
  const disc = (x, y, r, c) => { ctx.fillStyle = c; const n = Math.ceil(r); for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (dx * dx + dy * dy <= r * r + 0.35) ctx.fillRect(Math.round(x + dx), Math.round(y + dy), 1, 1); };
  const px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); };
  const stroke = (P, w, c) => { for (let i = 0; i < P.length - 1; i++) { const [x0, y0] = P[i], [x1, y1] = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5)); for (let k = 0; k <= n; k++) disc(lerp(x0, x1, k / n), lerp(y0, y1, k / n), w, c); } };
  const limb = (P, claws) => { stroke(P, 1.9, OL); for (const c of claws) stroke([P[P.length - 1], c], 1, OL); stroke(P, 1, col); for (const c of claws) stroke([P[P.length - 1], c], 0.2, HI); };
  // spine of the body: tail curl at the bottom, S-curve up to the neck (Catmull-Rom through control points)
  const K = [[8, 56], [13, 61], [22, 59], [26, 51], [21, 43], [14, 36], [14, 28], [20, 22], [24, 16], [24, 11]];
  const pts = [];
  for (let i = 0; i < K.length - 1; i++) {
    const p0 = K[Math.max(0, i - 1)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(K.length - 1, i + 2)];
    for (let k = 0; k < 6; k++) { const t = k / 6, cr = d => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t * t * t); pts.push([cr(0), cr(1)]); }
  }
  pts.push(K[K.length - 1]);
  const n = pts.length, rad = i => { const t = i / (n - 1); return 0.7 + 3.1 * (t < 0.5 ? Math.sin(Math.PI * t) : 1 - (t - 0.5) * 0.6); };
  const nrm = i => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [-ty / l, tx / l]; };
  // dorsal spines (outline first so the body covers their roots)
  for (let i = 5; i < n - 3; i += 3) { const [x, y] = pts[i], [nx, ny] = nrm(i), r = rad(i); stroke([[x - nx * r, y - ny * r], [x - nx * (r + 2.6) + 1, y - ny * (r + 2.6) - 0.5]], 0.9, OL); px(x - nx * (r + 1.4), y - ny * (r + 1.4), DK); }
  // legs: front arms reaching out from the chest, hind legs braced, three claws each
  limb([[23, 19], [29, 22], [32, 19]], [[34, 17], [35, 19], [34, 21]]);
  limb([[19, 21], [13, 19], [10, 15]], [[8, 13], [9, 12], [11, 12]]);
  limb([[23, 44], [29, 46], [31, 51]], [[33, 52], [31, 53], [29, 53]]);
  limb([[14, 37], [9, 40], [7, 45]], [[5, 47], [7, 47], [9, 47]]);
  // body: outline, fill, back shadow, belly scales
  for (let i = 0; i < n; i++) disc(pts[i][0], pts[i][1], rad(i) + 1, OL);
  for (let i = 0; i < n; i++) disc(pts[i][0], pts[i][1], rad(i), col);
  for (let i = 1; i < n; i++) { const [x, y] = pts[i], [nx, ny] = nrm(i), r = rad(i); if (r > 1.4) { px(x - nx * r * 0.7, y - ny * r * 0.7, DK); px(x + nx * r * 0.55, y + ny * r * 0.55, HI); } if (i % 2 === 0 && r > 1.8) px(x + nx * r * 0.2, y + ny * r * 0.2, DK); }
  // tail tuft
  for (const [x, y] of [[4, 53], [5, 57], [6, 51]]) { stroke([[8, 56], [x, y]], 0.9, OL); stroke([[8, 56], [x, y]], 0.2, DK); }
  // head: skull, open jaws pointing up-right, horns swept back, eye, whisker
  disc(24, 8, 4.2, OL); disc(24, 8, 3.2, col);
  stroke([[25, 5], [33, 3]], 1.8, OL); stroke([[26, 10], [33, 10]], 1.5, OL);
  stroke([[25, 5], [32, 3.5]], 0.9, col); stroke([[26, 10], [32, 10]], 0.6, col);
  for (let x = 27; x <= 31; x++) { px(x, 7, '#a0141e'); px(x, 6, OL); px(x, 8, '#a0141e'); }   // the mouth
  px(29, 5, '#f2efe6'); px(31, 5, '#f2efe6'); px(28, 9, '#f2efe6'); px(30, 9, '#f2efe6');     // fangs
  stroke([[21, 5], [16, 1]], 0.9, OL); stroke([[22, 4], [19, 0]], 0.9, OL); px(17, 2, HI); px(20, 1, HI);
  for (const [x, y] of [[20, 10], [19, 13], [20, 16]]) { stroke([[22, y - 1], [x - 3, y + 1]], 0.8, OL); }   // mane
  px(25, 6, '#f8f0a0'); px(26, 6, '#f8f0a0'); px(24, 6, OL);                                       // eye
  stroke([[33, 10], [35, 13], [34, 16]], 0.35, HI);                                                // whisker
  ctx.restore();
}
function paintFace(ctx, R, spec, C, dmg, seed) {
  const ink = '#140c14';
  const cx = R[0] + R[2] / 2;
  const P = (u, v) => regPx(R, u, v);
  const skin = C.skin, T = faceTones(skin), sh = T.sh;
  const [, eyeY] = P(0, 0.55);
  const ey = Math.round(eyeY);
  const [, mY0] = P(0, 0.33);
  const my = Math.round(mY0);
  const [, chinY] = P(0, 0.08);
  const lucha = spec.headwear === 'luchamask';
  const masked = lucha;
  if (lucha) paintLuchaMask(ctx, R, C, cx, ey, my);
  if (!masked) {
    // cel shading: crescent down the outer cheek and jaw on the far side, soft jaw line on the near side
    ctx.fillStyle = mixHex(skin, sh, 0.7);
    for (let y = ey; y < chinY; y++) {
      const t = (y - ey) / (chinY - ey);
      const x0 = Math.round(cx - 34 + t * t * 18), x1 = Math.round(cx - 20 + t * t * 13);
      if (x1 > x0) ctx.fillRect(x0, y, x1 - x0, 1);
    }
    ctx.fillStyle = sh;
    ctx.fillStyle = mixHex(skin, sh, 0.55);
    for (let y = my + 2; y < chinY; y++) { const t = (y - my - 2) / (chinY - my - 2); ctx.fillRect(Math.round(cx + 18 - t * 10), y, 3, 1); }
    ctx.fillStyle = sh;
    ctx.fillRect(cx - 5, Math.round(chinY) - 1, 10, 1);                                           // under-chin
    // cheek blush and cheekbone highlight (hard, serious faces skip the blush and get creases instead)
    const tough = spec.face === 'warrior' || spec.brows === 'heavy' || spec.eyes === 'stern';
    if (!tough) { ctx.fillStyle = T.blush; for (const s of [-1, 1]) { ctx.fillRect(cx + s * 12 - 3, ey + 4, 6, 1); ctx.fillRect(cx + s * 12 - 2, ey + 5, 4, 1); } }
    ctx.fillStyle = rgba(T.hi, 0.6); ctx.fillRect(cx + 12, ey + 3, 3, 1);
    if (tough) {
      ctx.fillStyle = rgba(T.sh, 0.85);
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) ctx.fillRect(cx + s * (5 + Math.round(k * 0.5)) - (s < 0 ? 1 : 0), ey + 8 + k, 1, 1);   // nasolabial folds, nose wing to mouth corner
      ctx.fillStyle = rgba(T.sh2, 0.8); ctx.fillRect(cx - 2, ey - 7, 1, 3); ctx.fillRect(cx + 1, ey - 7, 1, 3);                    // furrow between the brows
      ctx.fillStyle = rgba(T.sh, 0.55); for (const s of [-1, 1]) ctx.fillRect(s > 0 ? cx + 5 : cx - 16, ey - 6, 11, 1);           // brow ridge throws a shadow on the lid
    }
    if (spec.face === 'warrior') { ctx.fillStyle = rgba(T.sh, 0.35); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) ctx.fillRect(cx + s * (16 - k * 0.8) - (s < 0 ? 2 : 0), ey + 5 + k, 2, 1); }   // soft shadow under the sculpted cheekbones
    if (spec.face === 'gaunt') { ctx.fillStyle = rgba(T.sh, 0.75); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) ctx.fillRect(cx + s * (14 - k * 0.5) - (s < 0 ? 2 : 0), ey + 6 + k, 2, 1); }   // hollow cheeks
  }
  if (spec.facePaint === 'calavera' && !lucha) {
    const [, browY] = P(0, 0.78);
    ctx.fillStyle = '#ece8e0'; ctx.fillRect(cx - 23, Math.round(browY), 46, Math.round(chinY - browY) + 2);
    ctx.fillStyle = '#2a1a2a'; for (const s of [-1, 1]) ctx.fillRect(cx + s * 10 - 7, ey - 7, 14, 11);
  }
  // nose: shadow plane on one side of the bridge, bright bridge, tip shadow + nostril ticks
  ctx.fillStyle = lucha ? shade(C.accent, -0.3) : sh;
  ctx.fillRect(cx + 2, ey + 4, 1, 4); ctx.fillRect(cx + 1, ey + 8, 3, 1);
  if (!lucha) { ctx.fillStyle = rgba(T.hi, 0.8); ctx.fillRect(cx - 1, ey + 3, 1, 4); }
  ctx.fillStyle = T.sh2; ctx.fillRect(cx - 1, ey + 9, 1, 1); ctx.fillRect(cx + 3, ey + 9, 1, 1);
  ctx.fillStyle = ink; ctx.fillRect(cx, ey + 9, 3, 1);
  // eyes + brows
  const eyeStyle = spec.eyes;
  const E = EYE_SHAPES[eyeStyle] || EYE_SHAPES.fierce;
  for (const s of [-1, 1]) {
    const ex = cx + s * 11;
    paintEye(ctx, ex, ey, s, eyeStyle, C, T);
    if (spec.brows !== 'none' && !lucha) {
      const heavy = spec.brows === 'heavy';   // a thick, low bar pressing down on the eye, angled hard toward the nose
      const thick = spec.brows === 'thick' || spec.brows === 'straight' ? 2 : spec.brows === 'bushy' || heavy ? 3 : 1;
      const worried = spec.brows === 'worried';
      const angry = !worried && (heavy || spec.brows === 'angry' || eyeStyle === 'fierce' || eyeStyle === 'glowing' || eyeStyle === 'demon' || eyeStyle === 'sharp' || eyeStyle === 'cat' || eyeStyle === 'stern');
      const archK = spec.brows === 'arched' ? 3.4 : spec.brows === 'straight' ? 0.4 : heavy ? 0.7 : eyeStyle === 'droopy' ? 1 : 2;
      const by0 = ey - E.h - E.lash - (heavy ? 1 : 3), n = heavy ? 12 : 11;
      ctx.fillStyle = shade(C.hair, -0.25);
      let prev = null;
      for (let i = 0; i < n; i++) {               // i = 0 at the inner end, near the nose
        const t = i / (n - 1);
        const y = Math.round(by0 - Math.sin(t * Math.PI * 0.8) * archK + (angry ? (1 - t) * 3 - 1 : 0) + (worried ? -(1 - t) * 3 + 1 : 0) + (eyeStyle === 'droopy' ? t * 2 - 1 : 0));
        const th = (t < 0.25 ? thick + (thick > 1 ? 1 : 0) : t > 0.8 ? (spec.brows === 'bushy' ? 2 : 1) : thick);
        const x = s > 0 ? cx + (heavy ? 3 : 4) + i : cx - (heavy ? 4 : 5) - i;
        if (spec.brows === 'slit' && s > 0 && (i === 6 || i === 7)) { prev = null; continue; }   // shaved slit
        const y0 = prev == null ? y : Math.min(y, prev), y1 = prev == null ? y + th : Math.max(y + th, prev + 1);
        ctx.fillRect(x, y0, 1, y1 - y0);
        prev = y;
      }
    }
  }
  // mouth
  const lipLine = (x0, x1, y) => { ctx.fillStyle = ink; ctx.fillRect(x0, y, x1 - x0, 1); ctx.fillStyle = T.sh2; ctx.fillRect(x0 - 1, y, 1, 1); ctx.fillRect(x1, y, 1, 1); };
  if (spec.mouth === 'smirk') { lipLine(cx - 3, cx + 3, my); ctx.fillStyle = ink; ctx.fillRect(cx + 3, my - 1, 2, 1); ctx.fillStyle = T.sh2; ctx.fillRect(cx + 5, my - 2, 1, 1); }
  else if (spec.mouth === 'frown') { lipLine(cx - 3, cx + 3, my); ctx.fillStyle = ink; ctx.fillRect(cx - 5, my + 1, 2, 1); ctx.fillRect(cx + 3, my + 1, 2, 1); }
  else if (spec.mouth === 'stern') { // set jaw: a long flat line, corners pressed in, no lip colour
    lipLine(cx - 4, cx + 4, my); ctx.fillStyle = ink; ctx.fillRect(cx - 5, my + 1, 1, 1); ctx.fillRect(cx + 4, my + 1, 1, 1);
    ctx.fillStyle = T.sh2; ctx.fillRect(cx - 6, my + 1, 1, 1); ctx.fillRect(cx + 5, my + 1, 1, 1);
  }
  else if (spec.mouth === 'fangs') {
    ctx.fillStyle = ink; ctx.fillRect(cx - 5, my - 1, 10, 4);
    ctx.fillStyle = '#5a1420'; ctx.fillRect(cx - 4, my, 8, 2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 4, my, 1, 2); ctx.fillRect(cx + 3, my, 1, 2); ctx.fillRect(cx - 2, my, 4, 1);
  }
  else if (spec.mouth === 'grin') { // wide toothy grin, corners up
    ctx.fillStyle = ink; ctx.fillRect(cx - 6, my - 1, 12, 3); ctx.fillRect(cx - 7, my - 2, 1, 1); ctx.fillRect(cx + 6, my - 2, 1, 1);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 5, my - 1, 10, 1); ctx.fillStyle = '#e8e0e0'; ctx.fillRect(cx - 4, my + 1, 8, 1);
  }
  else if (spec.mouth === 'gritted') { // clenched teeth
    ctx.fillStyle = ink; ctx.fillRect(cx - 5, my - 1, 10, 4);
    ctx.fillStyle = '#f4f0ec'; ctx.fillRect(cx - 4, my, 8, 2);
    ctx.fillStyle = '#8a8088'; for (let x = cx - 3; x < cx + 4; x += 2) ctx.fillRect(x, my, 1, 2);
  }
  else if (spec.mouth === 'pout') { lipLine(cx - 2, cx + 2, my); ctx.fillStyle = T.sh2; ctx.fillRect(cx - 3, my + 1, 1, 1); ctx.fillRect(cx + 2, my + 1, 1, 1); }
  else if (spec.mouth === 'open') { // battle yell
    ctx.fillStyle = ink; ctx.fillRect(cx - 4, my - 1, 8, 5); ctx.fillStyle = '#5a1420'; ctx.fillRect(cx - 3, my, 6, 3);
    ctx.fillStyle = '#c83a4a'; ctx.fillRect(cx - 2, my + 2, 4, 1); ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 3, my, 6, 1);
  }
  else if (spec.mouth === 'smile') { // closed gentle smile, corners up
    lipLine(cx - 3, cx + 3, my); ctx.fillStyle = ink; ctx.fillRect(cx - 5, my - 1, 2, 1); ctx.fillRect(cx + 3, my - 1, 2, 1); ctx.fillStyle = T.sh2; ctx.fillRect(cx - 6, my - 2, 1, 1); ctx.fillRect(cx + 5, my - 2, 1, 1);
  }
  else if (spec.mouth === 'snarl') { // lip curled up on one side, canine showing
    ctx.fillStyle = ink; ctx.fillRect(cx - 4, my, 8, 1); ctx.fillRect(cx + 1, my - 2, 5, 3);
    ctx.fillStyle = '#f4f0ec'; ctx.fillRect(cx + 2, my - 1, 3, 1); ctx.fillRect(cx + 4, my, 1, 1);
    ctx.fillStyle = T.sh2; ctx.fillRect(cx + 3, my - 3, 3, 1);
  }
  else if (spec.mouth === 'ragefangs') { // a furious snarl: wide and low, corners dragged down, teeth bared top and bottom, long fangs crossing the gap
    const T0 = '#f2eee8', F = '#ffffff', IN = '#2a0610';
    ctx.fillStyle = ink; ctx.fillRect(cx - 6, my - 2, 12, 1); ctx.fillRect(cx - 7, my - 1, 1, 3); ctx.fillRect(cx + 6, my - 1, 1, 3);   // upper lip, the corners
    ctx.fillRect(cx - 8, my + 1, 1, 2); ctx.fillRect(cx + 7, my + 1, 1, 2); ctx.fillRect(cx - 6, my + 3, 12, 1);                   // corners dragged down, lower lip
    ctx.fillStyle = IN; ctx.fillRect(cx - 6, my - 1, 12, 4); ctx.fillRect(cx - 7, my + 1, 1, 2); ctx.fillRect(cx + 6, my + 1, 1, 2);
    ctx.fillStyle = T0; ctx.fillRect(cx - 5, my - 1, 10, 1); ctx.fillRect(cx - 4, my + 2, 8, 1);                                    // the rows of teeth
    ctx.fillStyle = F; ctx.fillRect(cx - 5, my, 1, 2); ctx.fillRect(cx + 4, my, 1, 2);                                              // upper fangs, hanging into the gap
    ctx.fillRect(cx - 2, my + 1, 1, 1); ctx.fillRect(cx + 1, my + 1, 1, 1);                                                         // lower fangs, pointing up
    ctx.fillStyle = T.sh2; for (const sd of [-1, 1]) { ctx.fillRect(cx + sd * 6 - (sd < 0 ? 1 : 0), my - 3, 1, 1); ctx.fillRect(cx + sd * 5 - (sd < 0 ? 1 : 0), my - 4, 1, 1); ctx.fillRect(cx + sd * 4 - (sd < 0 ? 1 : 0), my - 5, 1, 1); }   // the sneer creasing up to the nose
  }
  else if (spec.mouth === 'tongue') { // cheeky tongue out of the corner
    lipLine(cx - 3, cx + 3, my); ctx.fillStyle = '#c83a4a'; ctx.fillRect(cx + 1, my + 1, 3, 2); ctx.fillStyle = '#e0606a'; ctx.fillRect(cx + 2, my + 1, 1, 1); ctx.fillStyle = ink; ctx.fillRect(cx + 1, my + 3, 3, 1);
  }
  else lipLine(cx - 3, cx + 3, my);
  if (!lucha) {
    const lipDrop = spec.mouth === 'fangs' || spec.mouth === 'gritted' || spec.mouth === 'ragefangs' ? 2 : spec.mouth === 'grin' ? 1 : spec.mouth === 'open' ? 3 : spec.mouth === 'tongue' ? 2 : 0;
    ctx.fillStyle = spec.mouth === 'stern' ? rgba(T.sh, 0.7) : T.lip; ctx.fillRect(cx - 2, my + 1 + lipDrop, 4, spec.mouth === 'pout' ? 2 : 1);           // lower lip
    ctx.fillStyle = sh; ctx.fillRect(cx - 2, my + 3 + (lipDrop ? Math.min(2, lipDrop) - 1 : 0) + (spec.mouth === 'pout' ? 1 : 0), 4, 1);              // lip shadow
    ctx.fillStyle = rgba(T.hi, 0.7); ctx.fillRect(cx - 1, my - 2, 2, 1);                                    // philtrum light
  }
  if (lucha) return;
  // facial hair: shapes follow the jaw (rows from the cheeks down to the chin)
  const hc = C.hair, hcD = shade(hc, -0.3), hcL = shade(hc, 0.25);
  const jawRow = (y, cut) => { // horizontal span of the lower face at row y; cut = keep the mouth clear
    const t = clamp((y - (ey + 4)) / (chinY + 2 - (ey + 4)), 0, 1);
    const half = Math.round(17 - t * t * 9);
    return [cx - half, cx + half];
  };
  if (spec.facialHair === 'stubble') {
    const r = RNG(seed + 5);
    for (let y = my - 5; y < chinY + 2; y++) { const [x0, x1] = jawRow(y); for (let x = x0; x < x1; x++) if (r() < (y < my - 2 && Math.abs(x - cx) < 5 ? 0.15 : 0.5)) { ctx.fillStyle = rgba(hc, 0.4 + r() * 0.25); ctx.fillRect(x, y, 1, 1); } }
  }
  if (spec.facialHair === 'beard') {
    // sideburns down the cheeks, full below the mustache line; noise is drawn only where the beard is
    const br = RNG(seed + 9), y0 = ey + 5;
    const inBeard = (x, y) => { const [x0, x1] = jawRow(y); if (x < x0 || x >= x1) return false; if (y >= my - 3) return true; const inner = Math.round(14 - (y - y0) * 0.9); return Math.abs(x + 0.5 - cx) >= inner; };
    for (let y = y0; y < chinY + 3; y++) for (let x = cx - 18; x < cx + 18; x++) {
      if (!inBeard(x, y)) continue;
      const q = br(), edge = !inBeard(x, y - 1) || !inBeard(x - 1, y) || !inBeard(x + 1, y);
      ctx.fillStyle = edge ? (q < 0.5 ? hc : rgba(hc, 0.55)) : q < 0.14 ? hcD : q > 0.95 ? hcL : hc;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = hc; ctx.fillRect(cx - 6, my - 3, 12, 2);                                   // mustache joins the beard
    ctx.fillStyle = hcD; ctx.fillRect(cx - 4, my - 1, 8, 1);
    ctx.fillStyle = '#3a1a1e'; ctx.fillRect(cx - 3, my, 6, 2); ctx.fillStyle = T.lip; ctx.fillRect(cx - 2, my + 1, 4, 1); // mouth gap
    ctx.fillStyle = hcD; for (let i = 0; i < 7; i++) ctx.fillRect(cx - 9 + i * 3, Math.round(chinY) - 2 - (i % 2) * 2, 1, 3);   // strand clumps at the chin
  }
  if (spec.facialHair === 'goatee') {
    ctx.fillStyle = hc; ctx.fillRect(cx - 5, my - 3, 10, 2); ctx.fillRect(cx - 6, my - 2, 2, 4); ctx.fillRect(cx + 4, my - 2, 2, 4);
    for (let y = my + 2; y < chinY + 3; y++) { const hw = Math.max(2, 4 - Math.floor((y - my - 2) / 3)); ctx.fillStyle = (y % 3) ? hc : hcD; ctx.fillRect(cx - hw, y, hw * 2, 1); }
  }
  if (spec.facialHair === 'mustache') {
    ctx.fillStyle = hc; ctx.fillRect(cx - 6, my - 3, 12, 2); ctx.fillStyle = hcD; ctx.fillRect(cx - 1, my - 3, 2, 1);
    ctx.fillStyle = hc; ctx.fillRect(cx - 8, my - 2, 2, 2); ctx.fillRect(cx + 6, my - 2, 2, 2); ctx.fillRect(cx - 9, my, 1, 2); ctx.fillRect(cx + 8, my, 1, 2);
  }
  // scars
  ctx.fillStyle = '#c86a6a';
  if (spec.scar === 'eye') { for (let i = 0; i < 14; i++) ctx.fillRect(cx + 9 + (i % 2), ey - 10 + i, 1, 1); }
  if (spec.scar === 'cheek') { for (let i = 0; i < 8; i++) ctx.fillRect(cx - 14 + i, ey + 5 + (i >> 1), 1, 1); }
  if (spec.scar === 'nose') { ctx.fillStyle = '#efe8dc'; ctx.fillRect(cx - 4, ey + 4, 9, 2); }
  if (spec.scar === 'cross') { for (let i = 0; i < 7; i++) { ctx.fillRect(cx - 14 + i, ey + 3 + i, 1, 1); ctx.fillRect(cx - 8 - i, ey + 3 + i, 1, 1); } }
  if (spec.scar === 'slash') { // one long old cut over the right eye: forehead, split brow, lid, then slanting down the cheek to the jaw
    const sc = celShadow(skin, 0.62), sl = mixHex(skin, '#ffffff', 0.22), eTop = ey - E.h - (E.lash || 0) - 1;
    const K = [[-9, -18], [-11, -8], [-12, -2], [-12.5, 3], [-14.5, 9], [-17, 15], [-19.5, 21]];   // [dx, dy] from (cx, ey)
    for (let y = ey - 18; y <= ey + 21; y++) {
      const dy = y - ey; let i = 0; while (i < K.length - 2 && dy > K[i + 1][1]) i++;
      const f = (dy - K[i][1]) / (K[i + 1][1] - K[i][1]), x = Math.round(cx + lerp(K[i][0], K[i + 1][0], f));
      if (y >= eTop && y <= ey + 1) continue;   // the eye itself survived
      const w = dy < -15 || dy > 17 ? 1 : 2;
      ctx.fillStyle = sc; ctx.fillRect(x, y, w, 1); ctx.fillStyle = sl; ctx.fillRect(x + w, y, 1, 1);
      if (dy > 3 && dy < 17 && dy % 3 === 0) { ctx.fillStyle = sc; ctx.fillRect(x - 1, y, 1, 1); }   // where it slants, the edge steps
    }
  }
  if (spec.scar === 'stitches') { ctx.fillStyle = ink; ctx.fillRect(cx + 10, ey + 2, 1, 9); for (let i = 0; i < 4; i++) ctx.fillRect(cx + 9, ey + 3 + i * 2, 3, 1); }
  // face paint
  if (spec.facePaint === 'warpaint') { ctx.fillStyle = C.accent; ctx.fillRect(cx - 14, ey + 3, 7, 2); ctx.fillRect(cx + 7, ey + 3, 7, 2); ctx.fillRect(cx - 1, ey - 12, 2, 8); }
  if (spec.facePaint === 'tiger') { ctx.fillStyle = ink; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) ctx.fillRect(cx + s * (12 + i * 2) - (s < 0 ? 4 : 0), ey + 2 + i * 3, 4, 1); }
  if (spec.facePaint === 'tears') { ctx.fillStyle = C.accent; for (const s of [-1, 1]) { ctx.fillRect(cx + s * 10 - (s < 0 ? 1 : 0), ey + 3, 1, 7); ctx.fillRect(cx + s * 10 - (s < 0 ? 2 : 0), ey + 8, 2, 2); } }
  if (spec.facePaint === 'kabuki') { ctx.fillStyle = C.accent; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) ctx.fillRect(cx + s * (12 + i) - (s < 0 ? 1 : 0), ey - 1 - i, 1, 2); ctx.fillRect(cx - 1, ey - 11, 2, 4); }
  if (spec.facePaint === 'eyeblack') { ctx.fillStyle = '#1a1418'; for (const s of [-1, 1]) ctx.fillRect(cx + s * 10 - 4, ey + 4, 8, 2); }
  if (spec.facePaint === 'cracks') { // the face is splitting along old fault lines, and something bright is underneath
    const g = C.glow || '#3a9aff', core = shade(g, 0.45);
    const crack = (pts, w = 1) => {
      for (const [col, sz] of [[rgba(g, 0.4), w + 2], [core, w]]) {
        ctx.fillStyle = col;
        for (let k = 0; k < pts.length - 1; k++) {
          const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
          for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(lerp(x0, x1, i / n) - sz / 2 + 0.5), Math.round(lerp(y0, y1, i / n) - sz / 2 + 0.5), sz, sz);
        }
      }
    };
    crack([[cx - 9, ey + 3], [cx - 12, ey + 7], [cx - 11, ey + 11], [cx - 14, ey + 15]]); crack([[cx - 12, ey + 7], [cx - 16, ey + 9]]);
    crack([[cx + 9, ey + 3], [cx + 13, ey + 6], [cx + 12, ey + 11], [cx + 15, ey + 16]]); crack([[cx + 12, ey + 11], [cx + 9, ey + 14]]);
    crack([[cx + 2, ey - 24], [cx - 1, ey - 19], [cx + 1, ey - 15], [cx - 1, ey - 11]]); crack([[cx - 1, ey - 19], [cx - 5, ey - 22]]);
  }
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
    mk(p + 'Hand', J[p + 'Fore'], 0, -D.forearm, 0).scale.setScalar(D.handK);   // HAND SIZE: the fist and its gear scale together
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
  const pantsK = { gipants: 1.25, kenpo: 1.5, hakama: 1.7, cargo: 1.18, jeans: 1.08, tights: 1.0, shorts: 1.12, tattered: 1.14, fightshorts: 1.08, trunks: 1.04, sweats: 1.16, baggy: 1.42, skirt: 1.04, camo: 1.18, ripped: 1.07, trackpants: 1.12, leatherpants: 1.03, plaidskirt: 1.04 }[bottom] || 1;
  D.pantsK = pantsK;
  const HAK = bottom === 'hakama';
  if (HAK) add(J.hips, ringStack([   // hakama: pleated panels flare out from a high waist
    { y: -0.13, rx: 0.07, rz: 0.06 },
    { y: -0.085, rx: D.hipW + D.rTh * 1.4, rz: D.rTh * 1.75 + D.belly * 0.4, rzb: D.rTh * 1.7, pl: 0.06 },
    { y: -0.02, rx: D.waistW * 1.2 + 0.03, rz: D.waistD * 1.25 + D.belly * 0.55 + 0.02, rzb: D.waistD * 1.3 + 0.02, pl: 0.035 },
    { y: 0.06, rx: D.waistW * 1.04, rz: D.waistD + D.belly * 0.6 + 0.006, rzb: D.waistD + 0.004 },
  ], 16, REG.pelvis, { capStart: true }));
  else add(J.hips, ringStack([
    { y: -0.115, rx: 0.06, rz: 0.055 },
    { y: -0.07, rx: D.hipW + 0.075 * pantsK * 0.9, rz: 0.088 * pantsK * 0.95 },
    { y: -0.01, rx: D.waistW * 1.08 + 0.01, rz: D.waistD * 1.05 + D.belly * 0.5, rzb: D.waistD * 1.1 },
    { y: 0.06, rx: D.waistW * 1.02, rz: D.waistD + D.belly * 0.6, rzb: D.waistD },
  ], 8, REG.pelvis, { capStart: true }));
  /* --- torso muscle: how much of the sculpted chest / back shows (build, and what covers it) */
  {
    const bare = ['none', 'rolledgi', 'bandage', 'harness', 'mesh'].includes(top) ? 1 : ['tank', 'crop', 'sportsbra', 'jersey'].includes(top) ? 0.7 : 0.3;
    const cover = CLOSED_OUTER.includes(outer) ? 0.3 : OPEN_OUTER.includes(outer) ? 0.75 : 1;
    D.torsoK = ({ slim: 0.25, athletic: 0.6, toned: 0.78, muscular: 1, heavy: 0.5, giant: 1.05 }[spec.body.build] ?? 0.6) * bare * cover;
  }
  /* --- abdomen */
  add(J.spine, ringStack([
    { y: -0.04, rx: D.waistW, rz: D.waistD + D.belly * 0.6, rzb: D.waistD },
    { y: D.abd * 0.5, rx: D.waistW * 1.0 + D.belly * 0.4, rz: D.waistD * 1.02 + D.belly * 1.5, rzb: D.waistD * 0.98 },
    { y: D.abd + 0.03, rx: D.chestW * 0.9, rz: D.chestD * 0.98 + D.belly * 0.6, rzb: D.chestD * 0.95 },
  ], 16, REG.abdomen, { sculpt: absSculpt(D, D.bust ? 0 : D.torsoK) }));
  /* --- chest: pecs, lats, traps and shoulder blades are sculpted into the rings */
  D.chestSc = chestSculpt(D, D.torsoK);
  add(J.chest, ringStack(chestRings(D), 20, REG.torso, { capEnd: true, sculpt: D.chestSc }));
  if ((spec.acc1 === 'kanji' || spec.acc2 === 'kanji') && ['none', 'rolledgi', 'bandage', 'harness', 'mesh'].includes(spec.top) && !['jacket', 'coat', 'track', 'leather', 'bomber', 'varsity', 'haori', 'puffer', 'denim', 'gakuran', 'parka', 'windbreaker', 'hoodie', 'cape', 'vest'].includes(spec.outer || 'none'))
    J.chest.add(kyoGlowMesh(D, C.glow || '#3a9aff'));   // the back kanji glows for real, unless something covers the back
  /* --- neck */
  add(J.neck, ringStack([
    { y: -0.02, rx: D.neckR * 1.15, rz: D.neckR * 1.1 },
    { y: D.neckH + 0.03, rx: D.neckR, rz: D.neckR * 0.95 },
  ], 6, REG.neck));
  /* --- head */
  const HD = headShape(spec, D);
  add(J.head, headGeo(HD, spec.headwear === 'luchamask'));
  /* --- arms */
  const sleeveK = { jacket: 1.18, coat: 1.18, track: 1.16, leather: 1.14, bomber: 1.24, varsity: 1.2, haori: 1.15, puffer: 1.1, denim: 1.16, gakuran: 1.12, parka: 1.22, windbreaker: 1.2 }[outer] || { hoodie: 1.15, gi: 1.12, kimono: 1.12, turtleneck: 1.06, tshirt: 1.05, buttonup: 1.07, flannel: 1.08, sweater: 1.12 }[top] || 1;
  const foreSleeve = SLEEVED_OUTER.includes(outer) || top === 'hoodie' || top === 'turtleneck' || top === 'sweater';
  const musK = ({ slim: 0.35, athletic: 0.75, toned: 0.88, muscular: 1, heavy: 0.7, giant: 1 }[spec.body.build] ?? 0.75) * (D.bust ? 0.6 : 1) * (sleeveK > 1.1 ? 0.35 : sleeveK > 1 ? 0.7 : 1);
  D.musK = musK;
  for (const s of [1, -1]) {
    const p = s > 0 ? 'l' : 'r';
    const mir = s > 0 ? {} : { u0: 1, u1: 0 };   // mirror the right limbs so u = 0.75 is always the outer side
    const ru = D.rUp * sleeveK, rf = D.rFore * (foreSleeve ? (outer === 'bomber' ? 1.2 : 1.15) : 1);
    // muscle shaping: deltoid cap on the outside, biceps peak in front, triceps behind, taper into the elbow.
    // musK is how much of it shows: more for muscular builds, less for slim ones and under sleeves
    const mu = k => 1 + (k - 1) * musK, ua = D.upperArm;
    add(J[p + 'Arm'], ringStack([
      { y: 0.056, rx: ru * 0.42, rz: ru * 0.42 },
      { y: 0.043, rx: ru * 0.86, rxo: ru * mu(1.02), rz: ru * mu(0.9) },                // rounded top of the deltoid
      { y: 0.02, rx: ru * 1.08, rxo: ru * mu(1.36), rz: ru * mu(1.14) },
      { y: -0.03, rx: ru * 1.06, rxo: ru * mu(1.5), rz: ru * mu(1.24), rzb: ru * mu(1.16) },
      { y: -0.085, rx: ru * 0.98, rxo: ru * mu(1.16), rz: ru * mu(1.26), rzb: ru * mu(1.26) },
      { y: -0.14, rx: ru * 0.96, rxo: ru * 1.0, rz: ru * mu(1.46), rzb: ru * mu(1.3) },
      { y: -0.2, rx: ru * 0.9, rxo: ru * 0.92, rz: ru * mu(1.22), rzb: ru * mu(1.08) },
      { y: -ua + 0.03, rx: D.rFore * 1.02, rz: D.rFore * 0.98 },
      { y: -ua, rx: D.rFore * 1.0, rz: D.rFore * 1.0 },
      { y: -ua - 0.03, rx: D.rFore * 0.6, rz: D.rFore * 0.6 },
    ], 10, REG.upper, { capStart: true, capEnd: true, side: s, vmap: v => clamp(v * 1.08 - 0.04, 0, 1), ...mir }));
    const wrapK = spec.hands === 'bracers' ? 1.25 : spec.hands === 'wraps' || spec.hands === 'tape' ? 1.06 : 1;
    // forearm: thick near the elbow (brachioradialis on the outer side), tapering to a narrow wrist
    add(J[p + 'Fore'], ringStack([
      { y: 0.028, rx: rf * 0.65, rz: rf * 0.65 },
      { y: 0.0, rx: rf * 1.02, rz: rf * 1.0 },
      { y: -0.045, rx: rf * 1.1, rxo: rf * mu(1.36), rz: rf * mu(1.2), rzb: rf * 1.08 },
      { y: -0.1, rx: rf * 1.06, rxo: rf * mu(1.18), rz: rf * mu(1.1) },
      { y: -0.165, rx: rf * 0.9, rz: rf * 0.92 },
      { y: -D.forearm + 0.02, rx: D.rFore * 0.74 * wrapK, rz: D.rFore * 0.8 * wrapK },
      { y: -D.forearm - 0.01, rx: D.rFore * 0.5, rz: D.rFore * 0.5 },
    ], 8, REG.fore, { capStart: true, capEnd: true, side: s, ...mir }));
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
    const shortLeg = bottom === 'shorts' || bottom === 'trunks' || bottom === 'tattered' || bottom === 'fightshorts' || SKIRTS.includes(bottom);
    if (HAK) { // hakama: each leg is a very wide, knife-pleated tube that falls almost to the floor
      const t = D.rTh, pl = 0.075;
      add(J[p + 'Thigh'], ringStack([
        { y: 0.07, rx: t * 1.05, rz: t * 1.1 },
        { y: 0.0, rx: t * 1.34, rz: t * 1.52, pl },
        { y: -0.18, rx: t * 1.54, rz: t * 1.74, pl },
        { y: -D.thigh + 0.02, rx: t * 1.78, rz: t * 2.0, pl },
        { y: -D.thigh - 0.11, rx: t * 1.92, rz: t * 2.14, pl },   // overlaps the shin tube so the knee shows no step
      ], 20, REG.thigh, { capStart: true, ...mir }));
      add(J[p + 'Shin'], ringStack([
        { y: 0.1, rx: t * 1.58, rz: t * 1.78, pl },
        { y: -0.15, rx: t * 1.86, rz: t * 2.08, pl },
        { y: -D.shin + 0.06, rx: t * 2.04, rz: t * 2.28, pl },
        { y: -D.shin + 0.002, rx: t * 2.08, rz: t * 2.32, pl, jag: 0.008 },
      ], 20, REG.calf, { seed: seed + 5, ...mir }));
    } else {
    // knee: thigh and shin both end in a dome of the same radius around the knee joint, so a bent knee stays round
    const kR = D.rCalf * 1.0 * Math.max(1, pk * 0.98), kS = D.rCalf * Math.max(1, pk * 0.95);
    const kneeTop = [
      { y: 0.042, rx: kS * 0.42, rz: kS * 0.42 },
      { y: 0.022, rx: kS * 0.86, rz: kS * 0.88, z: 0.002 },
      { y: -0.012, rx: kS * 0.98, rz: kS * 1.0, z: 0.003 },
    ];
    add(J[p + 'Thigh'], ringStack([
      { y: 0.06, rx: D.rTh * 0.7 * pk, rz: D.rTh * 0.7 * pk },
      { y: 0.0, rx: D.rTh * 1.0 * pk, rz: D.rTh * 1.02 * pk },
      { y: -0.16, rx: D.rTh * 0.98 * pk * (shortLeg ? 1.1 : 1), rz: D.rTh * 1.04 * pk * (shortLeg ? 1.1 : 1) },
      { y: -D.thigh + 0.06, rx: kR * 1.1, rz: kR * 1.14 },
      { y: -D.thigh + 0.012, rx: kR, rz: kR * 1.04, z: 0.004 },          // knee cap sits slightly forward
      { y: -D.thigh - 0.022, rx: kR * 0.86, rz: kR * 0.88, z: 0.002 },
      { y: -D.thigh - 0.042, rx: kR * 0.42, rz: kR * 0.42 },
    ], 8, REG.thigh, { capStart: true, capEnd: true, ...mir }));
    const flare = { gipants: 1.75, hakama: 2.1, cargo: 1.25, jeans: 1.15, baggy: 1.9, camo: 1.2, ripped: 1.12, sweats: 1.0, leatherpants: 1.05 }[bottom] || 1;
    const bootK = { boots: 1.3, combat: 1.32, wrestling: 1.18, hightops: 1.22 }[spec.feet] || 1;
    const bareCalf = shortLeg && bootK === 1;
    if (bareCalf) { // calf muscle -> slim lower shin -> ankle with ankle bones -> rounded end hidden in the foot
      add(J[p + 'Shin'], ringStack([
        ...kneeTop,
        { y: -0.12, rx: D.rCalf * 1.05, rz: D.rCalf * 1.0, rzb: D.rCalf * 1.25 },
        { y: -0.24, rx: D.rCalf * 0.86, rz: D.rCalf * 0.82, rzb: D.rCalf * 0.98 },
        { y: -D.shin + 0.075, rx: D.rCalf * 0.64, rz: D.rCalf * 0.6 },
        { y: -D.shin + 0.02, rx: D.rCalf * 0.62, rz: D.rCalf * 0.56 },
        { y: -D.shin - 0.012, rx: D.rCalf * 0.54, rz: D.rCalf * 0.52 },
        { y: -D.shin - 0.032, rx: D.rCalf * 0.26, rz: D.rCalf * 0.26 },
      ], 8, REG.calf, { capStart: true, capEnd: true, ...mir }));
    } else if (bottom === 'kenpo') { // very baggy leg that balloons over the calf, blouses and is cinched tight at the ankle
      const rC = D.rCalf, cuffY = -D.shin + 0.06, endY = -D.shin - 0.014;
      const vc = (cuffY - endY) / (0.042 - endY);   // texture v 0..0.14 = the cinched ankle below the cuff
      add(J[p + 'Shin'], ringStack([
        ...kneeTop,
        { y: -0.1, rx: rC * 1.5, rz: rC * 1.46, rzb: rC * 1.62 },
        { y: -0.22, rx: rC * 1.64, rz: rC * 1.58, rzb: rC * 1.7 },
        { y: -D.shin + 0.13, rx: rC * 1.6, rz: rC * 1.56, rzb: rC * 1.62 },
        { y: -D.shin + 0.088, rx: rC * 1.34, rz: rC * 1.32, jag: 0.014 },
        { y: -D.shin + 0.07, rx: rC * 0.94, rz: rC * 0.96 },
        { y: cuffY, rx: rC * 0.74, rz: rC * 0.76 },
        { y: -D.shin + 0.02, rx: rC * 0.67, rz: rC * 0.66 },
        { y: endY, rx: rC * 0.56, rz: rC * 0.56 },
      ], 10, REG.calf, { seed: seed + 5, capStart: true, capEnd: true, vmap: vy => vy <= vc ? vy / vc * 0.14 : 0.14 + (vy - vc) / (1 - vc) * 0.86, ...mir }));
    } else
    add(J[p + 'Shin'], ringStack([
      ...kneeTop,
      { y: -0.12, rx: D.rCalf * 1.05 * Math.max(1, pk * 1.05), rz: D.rCalf * 1.0 * Math.max(1, pk), rzb: D.rCalf * 1.25 * Math.max(1, pk) },
      { y: -D.shin + 0.08, rx: D.rCalf * 0.72 * Math.max(bootK, flare * 0.85), rz: D.rCalf * 0.72 * Math.max(bootK, flare * 0.85) },
      { y: -D.shin + 0.01, rx: D.rCalf * 0.62 * Math.max(bootK, flare), rz: D.rCalf * 0.65 * Math.max(bootK, flare) },
    ], 7, REG.calf, { capStart: true, ...mir }));
    }
    // foot (rectangular loft, forward along +Z)
    const shoe = BIG_SHOES.includes(spec.feet), fk = shoe ? (spec.feet === 'skate' ? 1.2 : 1.15) : 1;
    const bootFoot = { boots: 1.3, combat: 1.32, wrestling: 1.18, hightops: 1.22 }[spec.feet] || 1;
    const ak = Math.max(D.rCalf * 0.62 * bootFoot + (shoe ? 0.006 : 0.002), 0.032), lift = shoe ? 0.008 : 0, sole = -D.ankle;
    const med = p === 'l' ? -1 : 1;   // big-toe side faces the other foot
    const sec = (z, half, inner, top, c, bot = sole) => { const a = -half * fk, b = half * fk, w = inner * fk; return med < 0 ? { z, x0: a - w, x1: b, y0: bot, y1: top, c } : { z, x0: a, x1: b + w, y0: bot, y1: top, c }; };
    add(J[p + 'Foot'], footLoft([
      sec(-0.066 * fk, 0.019, 0, -0.03 + lift, 0.008, sole + 0.006),   // back of the heel
      sec(-0.05 * fk, 0.03, 0, -0.004 + lift, 0.012),                   // heel
      sec(-0.018, ak, 0, 0.03 + lift, 0.014),                            // ankle: rises past the joint into the leg
      sec(0.02, ak + 0.002, 0.002, 0.014 + lift, 0.014),                // top of the instep
      sec(0.07 * fk, 0.041, 0.004, -0.02 + lift, 0.014),                // instep
      sec(0.115 * fk, 0.042, 0.006, -0.034 + lift, 0.012),              // ball of the foot
      sec(0.152 * fk, 0.039, 0.006, -0.044 + lift, 0.011),              // toes
      sec(0.174 * fk, 0.032, 0.004, -0.051 + lift * 0.6, 0.008, sole + 0.004),   // blunt toe tips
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
  const H = { cy: 0.125 * hd, ry: 0.128 * hd, rx: 0.098 * hd, rzF: 0.108 * hd, rzB: 0.118 * hd, z: 0.012, jaw: 0.74, chin: 0.012, nose: 0.012, hs: hd, brow: 1, cheek: 1, hollow: 0 };
  if (f === 'sharp') { H.jaw = 0.6; H.chin = 0.02; H.rx *= 0.96; }
  if (f === 'round') { H.jaw = 0.9; H.rx *= 1.06; H.chin = 0.004; }
  if (f === 'square') { H.jaw = 0.98; H.rx *= 1.04; H.chin = 0.008; }
  if (f === 'long') { H.ry *= 1.1; H.jaw = 0.7; H.chin = 0.016; }
  if (f === 'heart') { H.jaw = 0.56; H.chin = 0.02; H.rx *= 1.04; H.jp = 1.35; }                     // wide brow, tapering to a small chin
  if (f === 'diamond') { H.jaw = 0.62; H.chin = 0.016; H.rx *= 1.04; H.temple = 0.88; H.jp = 1.15; }  // narrow brow + jaw, wide cheekbones
  if (f === 'vline') { H.jaw = 0.5; H.chin = 0.026; H.rx *= 0.95; H.ry *= 1.03; H.jp = 1.3; }        // slim anime V jaw
  if (f === 'wide') { H.rx *= 1.12; H.ry *= 0.96; H.rzF *= 1.02; H.jaw = 0.92; H.chin = 0.006; H.jp = 0.8; }
  if (f === 'chiseled') { H.jaw = 0.95; H.chin = 0.016; H.rx *= 1.03; H.jp = 0.55; H.nose = 0.016; }  // holds width, then a hard jaw corner
  if (f === 'soft') { H.jaw = 0.84; H.chin = 0.006; H.rx *= 0.99; H.jp = 0.85; }                        // rounded, gentle jaw
  if (f === 'gaunt') { H.ry *= 1.08; H.rx *= 0.93; H.jaw = 0.7; H.chin = 0.018; H.jp = 0.9; }               // long, narrow, hollow cheeks (painted)
  if (f === 'pear') { H.temple = 0.86; H.jaw = 1.0; H.rx *= 1.03; H.chin = 0.006; H.jp = 0.55; }       // narrow brow, heavy wide jaw
  if (f === 'boxy') { H.ry *= 0.93; H.rx *= 1.1; H.rzF *= 1.03; H.jaw = 1.0; H.chin = 0.01; H.jp = 0.4; } // short, wide, square brawler head
  if (f === 'warrior') { H.ry *= 1.045; H.top = 1.15; H.rx *= 0.97; H.jaw = 0.8; H.chin = 0.012; H.nose = 0.018;
    // the whole outline is explicit [t, width, depth]: a flat-topped crown, straight sides from the temples to the cheekbones,
    // then one long straight taper from below the cheekbones to a narrow, flat chin
    H.outline = [[0.06, 0.275, 0.5], [0.111, 0.3, 0.58], [0.194, 0.45, 0.7], [0.253, 0.595, 0.78], [0.303, 0.72, 0.85], [0.348, 0.83, 0.9], [0.399, 0.91, 0.95],
      [0.489, 0.95, 1], [0.532, 0.98, 1], [0.713, 1, 0.96], [0.759, 0.96, 0.92], [0.788, 0.87, 0.87], [0.839, 0.71, 0.77], [0.886, 0.52, 0.62], [0.951, 0.35, 0.4], [1, 0.28, 0.3]]; }
  if (spec.body.build === 'heavy' || spec.body.build === 'giant') { H.jaw = Math.max(H.jaw, f === 'warrior' ? 0.84 : 0.88); }
  // sculpt strength per face: heavy brows and hard cheekbones on the rugged shapes, softer on the round and V-line ones
  const SC = { warrior: [1.6, 0.8, 0.35], chiseled: [1.4, 1.3, 0.5], boxy: [1.5, 1.1, 0], square: [1.25, 1.1, 0], gaunt: [1.2, 1.4, 1.3], diamond: [1, 1.5, 0.4], long: [1.1, 1.1, 0.4],
    sharp: [1, 1.2, 0.3], round: [0.6, 0.7, 0], soft: [0.6, 0.7, 0], heart: [0.7, 1, 0], vline: [0.65, 0.9, 0], wide: [1.1, 1, 0], pear: [1, 0.9, 0] }[f];
  if (SC) [H.brow, H.cheek, H.hollow] = SC;
  if (D.bust) { H.brow *= 0.55; H.hollow *= 0.5; }
  return H;
}
/** smooth bump: 1 at c, 0 beyond +-w */
function hB(x, c, w) { const q = (x - c) / w; return q * q < 1 ? (1 - q * q) * (1 - q * q) : 0; }
/** head cross-section at height t (0 chin .. 1 crown) as [x factor, z factor] of rx / rz. Shared by the head mesh and the hair. */
function headW(H, t) {
  const P = H.outline || (t < 0.5 && H.prof);
  if (P) { let i = 0; while (i < P.length - 2 && t > P[i + 1][0]) i++; const f = clamp((t - P[i][0]) / (P[i + 1][0] - P[i][0]), 0, 1); return [lerp(P[i][1], P[i + 1][1], f), lerp(P[i][2], P[i + 1][2], f)]; }
  const r = Math.sin(clamp(t, 0, 1) * Math.PI);
  return [r * headJF(H, t), r];
}
/** head width factor at height t (0 chin .. 1 crown): jaw taper below, optional temple taper above. Shared with the hair. */
function headJF(H, t) {
  if (t < 0.5) return lerp(H.jaw, 1, Math.pow(smooth(clamp(t / 0.5, 0, 1)), H.jp || 1));
  return H.temple && t > 0.6 ? lerp(1, H.temple, smooth(clamp((t - 0.6) / 0.4, 0, 1))) : 1;
}
function headPoint(H, a, t, k = 1) {
  const phi = -Math.PI / 2 + t * Math.PI, sp = Math.sin(phi);
  const y = H.cy + sp * H.ry * (sp > 0 ? H.top || 1 : 1);   // H.top: a taller cranium above the head's centre line
  const s = Math.sin(a), c = Math.cos(a);
  const [wx, wz] = headW(H, t);   // round ellipse with a jaw taper, or an explicit outline (H.prof below the eyes, H.outline everywhere)
  let x = s * wx * H.rx * k;
  let z = c * wz * (c > 0 ? H.rzF : H.rzB) * (t < 0.5 ? lerp(0.85, 1, t / 0.5) : 1) * k;
  if (c > 0) { // sculpted face: cheekbones and the hollows under them push the surface in and out radially
    const fa = Math.abs(a), sc = 1 + 0.05 * (H.cheek ?? 1) * hB(t, 0.47, 0.075) * hB(fa, 0.9, 0.42) - 0.04 * (H.hollow || 0) * hB(t, 0.34, 0.06) * hB(fa, 0.95, 0.36);
    x *= sc; z *= sc;
    const hs = H.hs || 1;
    z += 0.006 * hs * (H.brow ?? 1) * hB(t, 0.63, 0.055) * hB(fa, 0, 0.9) * k;      // brow ridge
    z -= 0.0045 * hs * hB(t, 0.55, 0.05) * hB(fa, 0.36, 0.2) * k;                   // eye sockets
    z += 0.003 * hs * hB(t, 0.3, 0.045) * hB(fa, 0, 0.42) * k;                      // lips
    z -= 0.0018 * hs * hB(t, 0.255, 0.02) * hB(fa, 0, 0.3) * k;                      // the dip under the lower lip
    // nose: a bridge rising from between the eyes to a tip, then tucking under; nostril wings either side
    const prof = t >= 0.41 ? Math.pow(clamp((0.585 - t) / 0.175, 0, 1), 1.25) : clamp((t - 0.355) / 0.055, 0, 1);
    z += H.nose * 1.2 * hB(fa, 0, 0.32) * prof * k;
    z += H.nose * 0.32 * hB(fa, 0.2, 0.09) * hB(t, 0.385, 0.03) * k;
  }
  if (c > 0 && t < 0.4) z += H.chin * Math.pow(1 - t / 0.4, 1.5) * c * c * k;
  return new THREE.Vector3(x, H.cy + (y - H.cy) * k, z + H.z);
}
function headGeo(H, noEars) {
  const g = new GB();
  // denser where the face is: rows bunch up around the nose, eyes and brow; 32 columns so the nose gets a real ridge
  const TS = [0.06, 0.1, 0.14, 0.18, 0.22, 0.26, 0.3, 0.33, 0.36, 0.385, 0.41, 0.44, 0.47, 0.5, 0.53, 0.56, 0.59, 0.62, 0.655, 0.7, 0.735, 0.77, 0.81, 0.85, 0.9, 0.95, 1];
  const segs = 32, rings = TS.length - 1, rows = [];
  const tA = TS[0];
  for (let i = 0; i <= rings; i++) {
    const t = TS[i], row = [];
    for (let j = 0; j <= segs; j++) {
      const a = -Math.PI + j / segs * TAU;
      const p = i === rings ? new THREE.Vector3(0, H.cy + H.ry * (H.top || 1), H.z - 0.005) : headPoint(H, a, t);
      row.push(g.v(p.x, p.y, p.z, uvOf(REG.head, j / segs, t)));
    }
    rows.push(row);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) g.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
  const c = g.v(0, headPoint(H, 0, tA).y - (H.outline ? 0.003 : 0.01), H.z, uvOf(REG.neck, 0.5, 0.5));   // an explicit outline ends in a flat chin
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

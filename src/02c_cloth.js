/* =============================================================================
   02c_cloth.js : clothing geometry kit.
   - clothSlab: thick, closed cloth sheet from a parametric surface (lapels,
     open jacket hems, collars, cape / coat / skirt panels, shirt tails)
   - buildClothes: silhouette pieces layered over the painted body —
     collars, lapels, cuffs, hems, pockets, soles, belts, hand gear, accessories
   The atlas painter (02_model.js) draws the matching cloth patterns.
   ========================================================================== */

const OPEN_OUTER = ['jacket', 'coat', 'track', 'vest', 'leather', 'haori', 'varsity', 'bomber', 'denim'];
/** zipped / buttoned shut: the outer layer paints over the whole torso */
const CLOSED_OUTER = ['puffer', 'gakuran', 'parka', 'windbreaker'];
const SLEEVED_OUTER = ['jacket', 'coat', 'track', 'leather', 'haori', 'varsity', 'bomber', 'puffer', 'denim', 'gakuran', 'parka', 'windbreaker'];
const SHOES = ['sneakers', 'boots', 'tabi', 'hightops', 'wrestling', 'combat', 'slides', 'skate'];
/** chunky footwear: wider last */
const BIG_SHOES = ['sneakers', 'boots', 'hightops', 'wrestling', 'combat', 'skate'];
const SKIRTS = ['skirt', 'plaidskirt'];
const DENIM_PANTS = ['jeans', 'ripped', 'baggy'];

/** orientation-correcting quad: flips winding so the face normal agrees with `dir` */
function quadToward(g, a, b, c, d, dir) {
  const P = g.p;
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
  const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
  const vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az;
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * dir.x + ny * dir.y + nz * dir.z >= 0) g.quad(a, b, c, d); else g.quad(a, d, c, b);
}
/**
 * Thick cloth sheet. P(u,v) -> Vector3 on the outer face (u across 0..1, v along 0..1).
 * hint(p) -> Vector3: which way "outside" faces (e.g. away from the body axis).
 */
function clothSlab(g, P, nu, nv, thick, reg, hint, o = {}) {
  const pts = [], nrm = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(P(i / nu, j / nv));
  const at = (i, j) => pts[j * (nu + 1) + i];
  const tmp = new THREE.Vector3(), du = new THREE.Vector3(), dv = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    du.copy(at(Math.min(nu, i + 1), j)).sub(at(Math.max(0, i - 1), j));
    dv.copy(at(i, Math.min(nv, j + 1))).sub(at(i, Math.max(0, j - 1)));
    const n = new THREE.Vector3().crossVectors(du, dv);
    if (n.lengthSq() < 1e-12) n.set(0, 0, 1);
    n.normalize();
    if (hint && n.dot(hint(at(i, j))) < 0) n.negate();
    nrm.push(n);
  }
  const uvU = o.uvU || (u => u), uvV = o.uvV || (v => v);
  const outer = [], inner = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = at(i, j), n = nrm[j * (nu + 1) + i], uv = uvOf(reg, uvU(i / nu), uvV(j / nv));
    outer.push(g.v(p.x, p.y, p.z, uv));
    tmp.copy(p).addScaledVector(n, -thick);
    inner.push(g.v(tmp.x, tmp.y, tmp.z, uv));
  }
  const id = (arr, i, j) => arr[j * (nu + 1) + i];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const n = nrm[j * (nu + 1) + i].clone().add(nrm[(j + 1) * (nu + 1) + i + 1]);
    quadToward(g, id(outer, i, j), id(outer, i + 1, j), id(outer, i + 1, j + 1), id(outer, i, j + 1), n);
    quadToward(g, id(inner, i, j), id(inner, i + 1, j), id(inner, i + 1, j + 1), id(inner, i, j + 1), n.clone().negate());
  }
  // rims: outward = away from the sheet's interior along the surface
  const rim = (list, inward) => { for (let k = 0; k < list.length - 1; k++) { const [i0, j0] = list[k], [i1, j1] = list[k + 1]; const dir = at(i0, j0).clone().sub(inward(i0, j0)); quadToward(g, id(outer, i0, j0), id(outer, i1, j1), id(inner, i1, j1), id(inner, i0, j0), dir); } };
  const range = n => Array.from({ length: n + 1 }, (_, k) => k);
  rim(range(nu).map(i => [i, 0]), (i, j) => at(i, Math.min(nv, 1)));
  rim(range(nu).map(i => [i, nv]), (i, j) => at(i, nv - 1));
  rim(range(nv).map(j => [0, j]), (i, j) => at(Math.min(nu, 1), j));
  rim(range(nv).map(j => [nu, j]), (i, j) => at(nu - 1, j));
}

/** Silhouette clothing pieces + belts + hand/foot gear + accessories. */
function buildClothes(spec, C, D, HD, J, add, chain, seed) {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const top = spec.top, outer = spec.outer, bottom = spec.bottom, feet = spec.feet, hands = spec.hands;
  const accs = [spec.acc1, spec.acc2];
  const has = a => accs.includes(a);
  const m = D.m;
  const radial = (cx = 0, cz = 0) => p => V3(p.x - cx, 0, p.z - cz);
  /* --- body surface helpers (match buildFighterModel ring stacks) */
  const chestRingsL = chestRings(D).map(r => [r.y, r.rx, r.rz, r.rzb != null ? r.rzb : r.rz]);
  const ringAt = (rings, y) => { // interpolated [rx, rz, rzb]
    if (y <= rings[0][0]) return rings[0].slice(1);
    for (let i = 1; i < rings.length; i++) if (y <= rings[i][0]) { const a = rings[i - 1], b = rings[i], t = (y - a[0]) / (b[0] - a[0]); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; }
    return rings[rings.length - 1].slice(1);
  };
  const chestFront = (x, y, off = 0) => { // a point on the front of the (sculpted) chest
    const [rx, rz] = ringAt(chestRingsL, y); const k = clamp(x / rx, -0.98, 0.98); let z = rz * Math.sqrt(1 - k * k);
    if (D.chestSc) z = D.chestSc(x, y, z)[2];
    return V3(x, y, z + off);
  };
  const S = 'slab';
  // hem radii around the hips (match the pelvis ring) for jackets / untucked knits
  const pk = D.pantsK || 1;
  const rb = [Math.max(D.hipW + 0.075 * pk * 0.9, D.waistW * 1.08) + 0.022, Math.max(0.088 * pk * 0.95, D.waistD * 1.05 + D.belly * 0.5) + 0.024, Math.max(0.088 * pk * 0.95, D.waistD * 1.1) + 0.02];
  const rt = [D.waistW * 1.1 + 0.014, D.waistD * 1.06 + D.belly * 0.6 + 0.014, D.waistD * 1.04 + 0.012];
  const SLV = SLEEVED_OUTER.includes(outer), CLS = CLOSED_OUTER.includes(outer);
  /** open (or closed) skirt / hem / collar band around a joint: arc between angles, ring bottom->top */
  const band = (parent, y0, y1, r0, r1, reg, o = {}) => {
    const gap = o.gap || 0, a0 = gap, a1 = TAU - gap, g = new GB();
    const P = (u, v) => { const a = lerp(a0, a1, u), y = lerp(y0, y1, v), [rx, rz, rzb] = [lerp(r0[0], r1[0], v), lerp(r0[1], r1[1], v), lerp(r0[2] != null ? r0[2] : r0[1], r1[2] != null ? r1[2] : r1[1], v)]; const c = Math.cos(a); return V3(Math.sin(a) * rx + (o.x || 0), y, c * (c > 0 ? rz : rzb) + (o.z || 0)); };
    clothSlab(g, P, o.segs || 14, o.rows || 1, o.thick || 0.01, reg, p => V3(p.x - (o.x || 0), 0, p.z - (o.z || 0)), { uvU: o.uvU, uvV: o.uvV });
    add(parent, g.build(), o.noOutline ? { noOutline: true } : {});
  };
  const ring = (parent, rings, reg, segs = 8, o = {}) => add(parent, ringStack(rings, segs, reg, o), o.noOutline ? { noOutline: true } : {});

  /* ================================================== TOPS */
  if (top === 'gi' || top === 'torngi' || top === 'kimono' || top === 'sleevelessgi') {
    if (bottom !== 'hakama') { // gi skirt hangs out (tucked into a hakama)
      chain(J.hips, [0, 0.0, D.waistD + 0.005], [0, -1, 0.35], 1, 0.17, 0.11, 0.12, REG.skirt, { shape: 'panel', out: [0, 1], stiff: 0.25 });
      chain(J.hips, [0, 0.0, -D.waistD - 0.005], [0, -1, -0.35], 1, 0.17, 0.12, 0.13, REG.skirt, { shape: 'panel', out: [0, -1], stiff: 0.25 });
    }
    if (top !== 'torngi' && top !== 'sleevelessgi') for (const p of ['l', 'r']) ring(J[p + 'Arm'], [{ y: -0.04, rx: D.rUp * 1.25, rz: D.rUp * 1.25 }, { y: -0.2, rx: D.rUp * 1.6, rz: D.rUp * 1.65, jag: 0.012 }], REG.sleeve, 8, { seed: seed + 1 });
    if (top === 'sleevelessgi') for (const [p, s] of [['l', 1], ['r', -1]]) { // the cut-off shoulder: a short ragged cuff over the deltoid
      const ru = D.rUp, mu = k => 1 + (k - 1) * (D.musK || 0.75);
      ring(J[p + 'Arm'], [{ y: 0.05, rx: ru * 0.9, rz: ru * 0.9 }, { y: 0.02, rx: ru * 1.16, rxo: ru * mu(1.42), rz: ru * mu(1.2), rzb: ru * 1.14 },
        { y: -0.025, rx: ru * 1.14, rxo: ru * mu(1.58), rz: ru * mu(1.32), rzb: ru * mu(1.24), jag: 0.014 }], REG.sleeve, 9, { seed: seed + 5, side: s, capStart: true });
    }
    // crossed lapel bands (left over right) + collar round the back of the neck
    for (const s of [1, -1]) {
      const g = new GB();
      const P = (u, v) => { const x0 = s * lerp(D.neckR * 1.55, -0.012, v), y = lerp(D.chestH + 0.0, -0.03, v), x = x0 + s * (u - 0.5) * 0.034; return chestFront(x, y, 0.006 + (s < 0 ? 0.004 : 0)); };
      clothSlab(g, P, 2, 5, 0.006, REG.skirt, p => V3(0, 0.25, 1));
      add(J.chest, g.build());
    }
    band(J.chest, D.chestH - 0.035, D.chestH + 0.025, [D.neckR * 1.95, D.neckR * 1.6], [D.neckR * 1.8, D.neckR * 1.45], REG.skirt, { gap: 0.55, segs: 10, thick: 0.008 });
  }
  if (top === 'rolledgi') {
    ring(J.hips, [{ y: -0.04, rx: D.waistW * 1.2, rz: D.waistD * 1.25 }, { y: 0.0, rx: D.waistW * 1.32, rz: D.waistD * 1.38 }, { y: 0.045, rx: D.waistW * 1.15, rz: D.waistD * 1.2 }], REG.sleeve, 9);
    for (const s of [-1, 1]) chain(J.hips, [s * D.waistW * 0.9, -0.01, -D.waistD * 0.6], [s * 0.3, -1, -0.4], 2, 0.13, 0.04, 0.05, REG.sleeve, { stiff: 0.06 });
  }
  if (top === 'tshirt' || top === 'jersey' || top === 'buttonup' || top === 'qipao' || top === 'hoodie' || top === 'turtleneck') {
    // sleeve hems / rolled cuffs
    const hemY = { tshirt: -0.13, buttonup: -0.17, qipao: -0.06 }[top];
    if (hemY != null && !SLEEVED_OUTER.includes(outer)) for (const p of ['l', 'r']) ring(J[p + 'Arm'], [{ y: hemY + 0.02, rx: D.rUp * 1.26, rz: D.rUp * 1.24 }, { y: hemY, rx: D.rUp * 1.32, rz: D.rUp * 1.3 }, { y: hemY - (top === 'buttonup' ? 0.035 : 0.012), rx: D.rUp * (top === 'buttonup' ? 1.34 : 1.28), rz: D.rUp * 1.3 }], top === 'buttonup' ? REG.trim : REG.sleeve, 8, { capStart: false });
  }
  if (top === 'hoodie' && spec.headwear !== 'hood') {
    ring(J.chest, [{ y: D.chestH - 0.07, rx: 0.08, rz: 0.04, z: -D.chestD * 0.92 }, { y: D.chestH + 0.03, rx: 0.11, rz: 0.06, z: -D.chestD * 0.88 }, { y: D.chestH + 0.07, rx: 0.07, rz: 0.035, z: -D.chestD * 0.8 }], REG.hood, 7, { capStart: true, capEnd: true });
  }
  if (top === 'hoodie') for (const s of [-1, 1]) chain(J.chest, [s * 0.022, D.chestH - 0.015, D.chestD * 0.86], [0, -1, 0.12], 2, 0.045, 0.0045, 0.004, REG.trim, { stiff: 0.08, sides: 4 });
  if ((top === 'hoodie' || top === 'sweater') && !CLS) { // ribbed waistband + cuffs
    band(J.hips, -0.03, 0.045, [rb[0] * 0.9, rb[1] * 0.9, rb[2] * 0.9], [rt[0] * 0.98, rt[1] * 0.98, rt[2] * 0.98], REG.trim, { segs: 14, thick: 0.01 });
    if (!SLV) for (const p of ['l', 'r']) ring(J[p + 'Fore'], [{ y: -D.forearm + 0.075, rx: D.rFore * 1.2, rz: D.rFore * 1.2 }, { y: -D.forearm + 0.02, rx: D.rFore * 0.98, rz: D.rFore * 0.98 }], REG.trim, 7);
  }
  if (top === 'sweater' && !CLS) ring(J.neck, [{ y: -0.035, rx: D.neckR * 1.55, rz: D.neckR * 1.5 }, { y: -0.004, rx: D.neckR * 1.36, rz: D.neckR * 1.3 }, { y: 0.0, rx: D.neckR * 1.12, rz: D.neckR * 1.06 }], REG.trim, 8);
  if (top === 'flannel') {
    if (!CLS) band(J.chest, D.chestH - 0.03, D.chestH + 0.035, [D.neckR * 1.95, D.neckR * 1.6], [D.neckR * 2.0, D.neckR * 1.65], REG.sleeve, { gap: 0.35, segs: 10, thick: 0.007 });
    if (!SLV) for (const p of ['l', 'r']) ring(J[p + 'Fore'], [{ y: -0.055, rx: D.rFore * 1.2, rz: D.rFore * 1.18 }, { y: -0.077, rx: D.rFore * 1.27, rz: D.rFore * 1.25 }, { y: -0.1, rx: D.rFore * 1.14, rz: D.rFore * 1.12 }], REG.sleeve, 7, { vmap: v => 0.1 + v * 0.85 });
  }
  if (top === 'turtleneck') ring(J.neck, [{ y: -0.03, rx: D.neckR * 1.5, rz: D.neckR * 1.45 }, { y: 0.015, rx: D.neckR * 1.32, rz: D.neckR * 1.28 }, { y: 0.05, rx: D.neckR * 1.25, rz: D.neckR * 1.2 }, { y: 0.058, rx: D.neckR * 1.05, rz: D.neckR * 1.0 }], REG.trim, 8);
  if (top === 'qipao') ring(J.neck, [{ y: -0.02, rx: D.neckR * 1.32, rz: D.neckR * 1.28 }, { y: 0.032, rx: D.neckR * 1.22, rz: D.neckR * 1.18 }, { y: 0.036, rx: D.neckR * 1.05, rz: D.neckR * 1.0 }], REG.lining, 8);
  if (top === 'buttonup') { // open shirt tails flapping below the chest
    for (const s of [-1, 1]) chain(J.spine, [s * D.waistW * 0.62, D.abd * 0.2, D.waistD + D.belly * 0.9 + 0.012], [s * 0.25, -1, 0.2], 2, 0.06, 0.036, 0.04, REG.sleeve, { shape: 'panel', out: [s * 0.6, 1], stiff: 0.12 });
    band(J.chest, D.chestH - 0.03, D.chestH + 0.03, [D.neckR * 2.05, D.neckR * 1.7], [D.neckR * 2.25, D.neckR * 1.9], REG.sleeve, { gap: 0.6, segs: 10, thick: 0.007 });
  }
  if (top === 'harness') { // strap ring on sternum
    const g = new GB(); sphereGeo(g, chestFront(0, 0.11, 0.012), 0.014, REG.metal, 6, 3, 1, 0.5); add(J.chest, g.build(), { noOutline: true });
  }

  /* ================================================== OUTERWEAR */
  if (OPEN_OUTER.includes(outer) || CLS) {
    const tall = outer === 'leather' || outer === 'varsity' || outer === 'bomber';
    // popped collar (open at the front); bombers/varsity get a ribbed knit collar
    const colReg = outer === 'varsity' || outer === 'bomber' ? REG.trim : REG.outer2;
    if (OPEN_OUTER.includes(outer) && outer !== 'vest') band(J.chest, D.chestH - 0.04, D.chestH + (tall ? 0.03 : 0.055), [D.neckR * 2.25, D.neckR * 2.0, D.neckR * 2.1], [D.neckR * (tall ? 2.1 : 2.25), D.neckR * 1.9, D.neckR * 2.0], colReg, { gap: outer === 'track' ? 0.25 : 0.5, segs: 12, thick: 0.009 });
    if (outer === 'vest') band(J.chest, D.chestH - 0.04, D.chestH + 0.01, [D.neckR * 2.3, D.neckR * 2.1], [D.neckR * 2.2, D.neckR * 2.0], REG.outer2, { gap: 0.6, segs: 10, thick: 0.008 });
    // lapels (jacket / coat / leather) folded back on the chest
    if (['jacket', 'coat', 'leather'].includes(outer)) for (const s of [-1, 1]) {
      const big = outer === 'leather' && s > 0 ? 1.35 : 1;
      const g = new GB();
      const P = (u, v) => { const y = lerp(D.chestH - 0.015, 0.035, v); const xi = s * lerp(0.03, 0.045, v), xo = s * lerp(0.03 + 0.06 * big, 0.05, Math.pow(v, 0.8)); return chestFront(lerp(xi, xo, u), y, 0.012); };
      clothSlab(g, P, 2, 4, 0.007, REG.outer2, p => V3(0, 0.2, 1));
      add(J.chest, g.build());
    }
    // hem around the hips: ribbed + gathered for bombers / puffers / windbreakers, long + closed for gakuran / parka
    if (outer === 'bomber' || outer === 'puffer' || outer === 'windbreaker') band(J.hips, -0.02, 0.05, [rb[0] * 0.92, rb[1] * 0.92, rb[2] * 0.92], rt, outer === 'puffer' ? REG.outer2 : REG.trim, { gap: outer === 'bomber' ? 0.2 : 0, segs: 14, thick: 0.012 });
    else if (outer === 'gakuran' || outer === 'parka') band(J.hips, outer === 'parka' ? -0.12 : -0.06, 0.06, outer === 'parka' ? [rb[0] * 1.06, rb[1] * 1.06, rb[2] * 1.06] : rb, rt, REG.outer, { segs: 14, thick: 0.012 });
    else if (outer === 'denim') band(J.hips, -0.025, 0.05, [rb[0] * 0.95, rb[1] * 0.95, rb[2] * 0.95], rt, REG.outer2, { gap: 0.32, segs: 14, thick: 0.01 });
    else band(J.hips, outer === 'varsity' ? -0.03 : -0.085, 0.06, rb, rt, outer === 'varsity' ? REG.trim : REG.outer2, { gap: outer === 'vest' ? 0.5 : 0.38, segs: 14, thick: 0.01 });
    // long tails: coat panels / haori
    if (outer === 'coat' || outer === 'haori') {
      const L = outer === 'coat' ? 3 : 2;
      for (const [s, f] of [[-1, 1], [1, 1], [-1, -1], [1, -1], [-1, 0], [1, 0]]) {
        const ang = f === 1 ? s * 0.55 : f === -1 ? Math.PI - s * 0.55 : s * Math.PI / 2;
        const ox = Math.sin(ang), oz = Math.cos(ang);
        chain(J.hips, [ox * rb[0] * 0.98, -0.07, oz * (oz > 0 ? rb[1] : rb[2]) * 0.98], [ox * 0.18, -1, oz * 0.22], L, 0.15, f === 0 ? 0.045 : 0.06, f === 0 ? 0.055 : 0.075, REG.outer, { shape: 'panel', out: [ox, oz], stiff: 0.07, damp: 0.92 });
      }
    }
    // cuffs
    if (SLEEVED_OUTER.includes(outer) && outer !== 'haori') for (const p of ['l', 'r']) ring(J[p + 'Fore'], [{ y: -D.forearm + 0.08, rx: D.rFore * 1.24, rz: D.rFore * 1.24 }, { y: -D.forearm + 0.035, rx: D.rFore * 1.22, rz: D.rFore * 1.22 }, { y: -D.forearm + 0.02, rx: D.rFore * 1.08, rz: D.rFore * 1.08 }], ['varsity', 'bomber', 'track', 'windbreaker'].includes(outer) ? REG.trim : outer === 'gakuran' ? REG.outer : REG.outer2, 7);
    // gakuran: tall standing collar; windbreaker: zip-neck collar
    if (outer === 'gakuran' || outer === 'windbreaker') {
      const hi = outer === 'gakuran' ? 0.032 : 0.022;
      ring(J.neck, [{ y: -0.035, rx: D.neckR * 1.55, rz: D.neckR * 1.5 }, { y: hi, rx: D.neckR * 1.38, rz: D.neckR * 1.32 }, { y: hi + 0.004, rx: D.neckR * 1.12, rz: D.neckR * 1.06 }], REG.outer2, 8);
      if (outer === 'windbreaker') { const g = boxLoft([{ z: 0, x0: -0.007, x1: 0.007, y0: -0.03, y1: 0 }, { z: 0.006, x0: -0.006, x1: 0.006, y0: -0.028, y1: -0.002 }], REG.metal); add(J.neck, g.build(), { pos: [0, 0.0, D.neckR * 1.34], noOutline: true }); }
    }
    // parka: fur-trimmed hood ruff open at the front, hood folded behind the neck
    if (outer === 'parka') {
      ring(J.chest, [{ y: D.chestH - 0.08, rx: 0.085, rz: 0.04, z: -D.chestD * 0.95 }, { y: D.chestH + 0.02, rx: 0.12, rz: 0.065, z: -D.chestD * 0.92 }, { y: D.chestH + 0.07, rx: 0.08, rz: 0.04, z: -D.chestD * 0.82 }], REG.outer, 7, { capStart: true, capEnd: true });
      band(J.chest, D.chestH - 0.035, D.chestH + 0.06, [D.neckR * 2.45, D.neckR * 2.05, D.neckR * 2.6], [D.neckR * 2.15, D.neckR * 1.75, D.neckR * 2.35], REG.fur, { gap: 0.32, segs: 12, thick: 0.03 });
    }
    // haori: wide hanging sleeves + chest cord
    if (outer === 'haori') {
      for (const p of ['l', 'r']) ring(J[p + 'Arm'], [{ y: 0.03, rx: D.rUp * 1.35, rz: D.rUp * 1.35 }, { y: -0.08, rx: D.rUp * 1.75, rz: D.rUp * 1.9 }, { y: -0.28, rx: D.rUp * 1.95, rz: D.rUp * 2.6, jag: 0.008 }], REG.outer, 8, { seed: seed + 3 });
      for (const s of [-1, 1]) { const g = new GB(); sphereGeo(g, chestFront(s * 0.055, 0.1, 0.012), 0.011, REG.lining, 5, 3, 1, 0.6); add(J.chest, g.build()); }
    }
    // leather: studded shoulders + zip pull
    if (outer === 'leather') for (const p of ['l', 'r']) { const g = new GB(); for (let i = 0; i < 4; i++) spikeGeo(g, V3((i - 1.5) * 0.022, 0.035 + D.rUp * 0.9, (i % 2) * 0.012 - 0.006), [0, 1, 0], 0.022, 0.008, REG.metal, 4, 1); add(J[p + 'Arm'], g.build(), { noOutline: true }); }
    // puffer: quilted puff rings on chest / arms + high collar
    if (outer === 'puffer') {
      for (let i = 0; i < 3; i++) { const y = -0.02 + i * 0.085, [rx, rz, rzb] = ringAt(chestRingsL, y + 0.04); ring(J.chest, [{ y, rx: rx * 1.08 + 0.01, rz: rz * 1.1 + 0.01, rzb: rzb * 1.1 + 0.01 }, { y: y + 0.042, rx: rx * 1.16 + 0.02, rz: rz * 1.2 + 0.022, rzb: rzb * 1.2 + 0.02 }, { y: y + 0.085, rx: rx * 1.08 + 0.01, rz: rz * 1.1 + 0.01, rzb: rzb * 1.1 + 0.01 }], REG.outer, 10); }
      for (const p of ['l', 'r']) {
        for (let i = 0; i < 3; i++) { const y = 0.02 - i * 0.095; ring(J[p + 'Arm'], [{ y, rx: D.rUp * 1.3, rz: D.rUp * 1.3 }, { y: y - 0.047, rx: D.rUp * 1.55, rz: D.rUp * 1.55 }, { y: y - 0.095, rx: D.rUp * 1.3, rz: D.rUp * 1.3 }], REG.outer, 8); }
        for (let i = 0; i < 2; i++) { const y = 0.0 - i * 0.09; ring(J[p + 'Fore'], [{ y, rx: D.rFore * 1.3, rz: D.rFore * 1.3 }, { y: y - 0.045, rx: D.rFore * 1.5, rz: D.rFore * 1.5 }, { y: y - 0.09, rx: D.rFore * 1.25, rz: D.rFore * 1.25 }], REG.outer, 8); }
      }
      ring(J.neck, [{ y: -0.04, rx: D.neckR * 2.2, rz: D.neckR * 2.1 }, { y: 0.03, rx: D.neckR * 1.9, rz: D.neckR * 1.8 }, { y: 0.06, rx: D.neckR * 1.65, rz: D.neckR * 1.55 }], REG.outer2, 9);
    }
  }
  if (outer === 'cape') {
    band(J.chest, D.chestH - 0.05, D.chestH + 0.08, [D.neckR * 2.4, D.neckR * 2.0, D.neckR * 2.3], [D.neckR * 2.6, D.neckR * 2.1, D.neckR * 2.6], REG.lining, { gap: 0.7, segs: 12, thick: 0.01 });
    for (let i = 0; i < 4; i++) {
      const u = (i - 1.5) / 1.5, x = u * D.chestW * 0.95;
      chain(J.chest, [x, D.chestH - 0.03, -D.chestD * 0.98 - 0.01], [u * 0.22, -1, -0.28], 5, 0.14, 0.05, 0.065, REG.outer, { shape: 'panel', out: [u * 0.5, -1], stiff: 0.05, damp: 0.93, grav: 0.0014 });
    }
    const g = new GB(); sphereGeo(g, chestFront(0, D.chestH - 0.04, 0.015), 0.016, REG.metal, 6, 3, 1, 0.5); add(J.chest, g.build());
  }

  /* ================================================== BOTTOMS */
  if (SKIRTS.includes(bottom)) {
    const n = 8, rx = D.waistW * 1.2 + 0.02, rz = D.waistD * 1.2 + D.belly * 0.6 + 0.02;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * TAU, ox = Math.sin(a), oz = Math.cos(a);
      chain(J.hips, [ox * rx, 0.02, oz * rz], [ox * 0.32, -1, oz * 0.32], 1, 0.16, 0.052, 0.07, REG.pleat, { shape: 'panel', out: [ox, oz], stiff: 0.22, thick: 0.008 });
    }
    ring(J.hips, [{ y: 0.0, rx: rx + 0.004, rz: rz + 0.004 }, { y: 0.05, rx: D.waistW * 1.08 + 0.012, rz: D.waistD * 1.05 + D.belly * 0.6 + 0.012 }], REG.pleat, 10);
  }
  if (bottom === 'hakama') {
    // himo: the long ties wrapped twice round the waist over the obi, crossed + knotted below the navel
    const hu = v => 0.1 + v * 0.3;   // left half of the spare strip = tie fabric
    const hr = [D.waistW * 1.13 + 0.016, D.waistD * 1.16 + D.belly * 0.6 + 0.012, D.waistD * 1.12 + 0.012];
    ring(J.hips, [{ y: -0.012, rx: hr[0] + 0.004, rz: hr[1] + 0.004, rzb: hr[2] + 0.004 }, { y: 0.016, rx: hr[0], rz: hr[1], rzb: hr[2] }], REG.spare, 14, { u0: 0, u1: 0.5, vmap: hu });
    ring(J.hips, [{ y: 0.012, rx: hr[0] - 0.002, rz: hr[1] - 0.002, rzb: hr[2] }, { y: 0.036, rx: hr[0] - 0.006, rz: hr[1] - 0.006, rzb: hr[2] - 0.004 }], REG.spare, 14, { u0: 0, u1: 0.5, vmap: hu });
    // front cross knot (jumonji) and its two short hanging ends
    const kz = hr[1] + 0.006;
    { const g = boxLoft([{ z: 0, x0: -0.032, x1: 0.032, y0: -0.018, y1: 0.03 }, { z: 0.016, x0: -0.026, x1: 0.026, y0: -0.012, y1: 0.024 }], REG.spare); add(J.hips, g.build(), { pos: [0, 0, kz] }); }
    { const g = boxLoft([{ z: 0, x0: -0.012, x1: 0.012, y0: -0.034, y1: 0.044 }, { z: 0.022, x0: -0.01, x1: 0.01, y0: -0.03, y1: 0.04 }], REG.spare); add(J.hips, g.build(), { pos: [0, 0, kz + 0.006] }); }
    for (const s of [-1, 1]) chain(J.hips, [s * 0.026, -0.006, kz + 0.012], [s * 0.45, -1, 0.15], 2, 0.05, 0.02, 0.016, REG.spare, { shape: 'flat', stiff: 0.12 });
    // koshiita: the stiff trapezoid board riding on the lower back, above the ties
    const bz = -(D.waistD * 1.12 + 0.03);
    { const g = new GB(); clothSlab(g, (u, v) => { const w = lerp(0.1, 0.07, v), y = lerp(-0.02, 0.085, v); return V3((u - 0.5) * 2 * w, y, bz - 0.012 - v * 0.012 - Math.sin(u * Math.PI) * 0.008); }, 3, 2, 0.012, REG.spare, p => V3(0, 0, -1), { uvU: u => 0.52 + u * 0.46 }); add(J.hips, g.build()); }
  }
  if (bottom === 'shorts' || bottom === 'trunks') for (const p of ['l', 'r']) {
    const y = bottom === 'shorts' ? -0.2 : -0.1, pk = D.pantsK || 1;
    ring(J[p + 'Thigh'], [{ y: y + 0.03, rx: D.rTh * 1.08 * pk, rz: D.rTh * 1.12 * pk }, { y, rx: D.rTh * 1.16 * pk, rz: D.rTh * 1.2 * pk }, { y: y - 0.01, rx: D.rTh * 1.06 * pk, rz: D.rTh * 1.1 * pk }], REG.pelvis, 8, { vmap: v => 0.05 + v * 0.3 });
  }
  if (bottom === 'fightshorts') for (const p of ['l', 'r']) { // fight-shorts leg cut to the thigh: a little room, roomier on the outside, ending above the knee
    const pk = D.pantsK || 1, side = p === 'l' ? 1 : -1, kR = D.rCalf * Math.max(1, pk * 0.98);
    // the thigh's own ring radii (buildFighterModel), piecewise linear in y: [y, rx, rz]
    const TH = [[0, D.rTh * pk, D.rTh * 1.02 * pk], [-0.16, D.rTh * 0.98 * pk * 1.1, D.rTh * 1.04 * pk * 1.1], [-D.thigh + 0.06, kR * 1.1, kR * 1.14]];
    const thAt = y => { let i = 0; while (i < TH.length - 2 && y < TH[i + 1][0]) i++; const a = TH[i], b = TH[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
    const tv = y => (y + D.thigh + 0.042) / (0.102 + D.thigh);   // joint-space y -> thigh-texture v
    const y1 = -0.07, yM = -0.16, y2 = -D.thigh + 0.12, y3 = -D.thigh + 0.1;
    const shell = (y, ease) => { const [rx, rz] = thAt(y); return { y, rx: rx * 1.05 + 0.008 + ease, rxo: rx * 1.05 + 0.016 + ease * 1.4, rz: rz * 1.05 + 0.01 + ease }; };
    const RS = [shell(y1, 0), shell(yM, 0.002), shell(y2, 0.008)];
    ring(J[p + 'Thigh'], [...RS, Object.assign(shell(y3, 0.004), { y: y3 })],   // the hem band turns back in a touch
      REG.thigh, 12, { side, vmap: v => tv(lerp(y3, y1, v)), ...(p === 'r' ? { u0: 1, u1: 0 } : {}) });
    if (p === 'l') { // the dragon: a decal laid on the front facets of the left leg only (painted sideways in REG.spare)
      const SEG = 12, aA = -0.32, aB = 0.98, yHi = y1 - 0.004, yLo = y2 + 0.008;
      const vert = (j, rr) => { const a = -Math.PI + j / SEG * TAU, sn = Math.sin(a); return [sn * (sn * side > 0 ? rr.rxo : rr.rx), Math.cos(a) * rr.rz]; };
      const onShell = (a, y) => {   // a point on the faceted 12-gon shell, pushed just off its facet
        let i = 0; while (i < RS.length - 2 && y < RS[i + 1].y) i++;
        const RA = RS[i], RB = RS[i + 1], f = clamp((y - RA.y) / (RB.y - RA.y), 0, 1), q = (a + Math.PI) / TAU * SEG, j = Math.floor(q), w = q - j;
        const at = rr => { const v0 = vert(j, rr), v1 = vert(j + 1, rr); return [lerp(v0[0], v1[0], w), lerp(v0[1], v1[1], w), v1[0] - v0[0], v1[1] - v0[1]]; };
        const A0 = at(RA), B0 = at(RB), x = lerp(A0[0], B0[0], f), z = lerp(A0[1], B0[1], f), ex = lerp(A0[2], B0[2], f), ez = lerp(A0[3], B0[3], f);
        let nx = ez, nz = -ex; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * x + nz * z < 0) { nx = -nx; nz = -nz; }
        return V3(x + nx * 0.0035, y, z + nz * 0.0035);
      };
      const cols = [aA]; for (let j = 0; j <= SEG; j++) { const a = -Math.PI + j / SEG * TAU; if (a > aA + 1e-3 && a < aB - 1e-3) cols.push(a); } cols.push(aB);   // a column on every facet edge keeps the decal flat on the facets
      const rows = [yHi, yM, lerp(yM, yLo, 0.5), yLo], g = new GB(), idx = [];   // a row at the middle ring keeps it on the bend
      for (const y of rows) idx.push(cols.map(a => g.v(...onShell(a, y).toArray(), uvOf(REG.spare, (yHi - y) / (yHi - yLo), 1 - (a - aA) / (aB - aA)))));
      for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < cols.length - 1; c++) g.quad(idx[r][c], idx[r + 1][c], idx[r + 1][c + 1], idx[r][c + 1]);
      add(J.lThigh, g.build(), { noOutline: true });
    }
  }
  if (['shorts', 'trunks', 'tattered', 'fightshorts', 'skirt', 'plaidskirt'].includes(bottom) && (feet === 'shinwraps')) for (const p of ['l', 'r']) { // the bulk of the shin wraps over a bare calf
    const rc = D.rCalf, yA = -D.shin * 0.55, yB = -D.shin + 0.01, tv = y => (y + D.shin + 0.032) / (D.shin + 0.074);
    ring(J[p + 'Shin'], [{ y: yA, rx: rc * 0.93, rz: rc * 0.9, rzb: rc * 1.06 }, { y: -D.shin + 0.075, rx: rc * 0.7, rz: rc * 0.67 }, { y: yB, rx: rc * 0.68, rz: rc * 0.63 }],
      REG.calf, 8, { vmap: v => tv(lerp(yB, yA, v)), ...(p === 'r' ? { u0: 1, u1: 0 } : {}) });
  }
  if (bottom === 'tattered') for (const p of ['l', 'r']) { // loose cut-off leg ending just above the knee in a torn, uneven edge
    const pk = D.pantsK || 1, yT = -0.16, rT = D.rTh * 0.98 * pk * 1.1, yK = -D.thigh + 0.06, rK = D.rCalf * 1.1 * Math.max(1, pk * 0.98) * 1.1;
    const legR = y => lerp(rT, rK, clamp((y - yT) / (yK - yT), 0, 1));
    const y1 = -D.thigh + 0.15, y2 = -D.thigh + 0.09, y3 = -D.thigh + 0.055;
    ring(J[p + 'Thigh'], [{ y: y1, rx: legR(y1) + 0.001, rz: legR(y1) * 1.04 + 0.001 }, { y: y2, rx: legR(y2) + 0.012, rz: legR(y2) * 1.04 + 0.014 }, { y: y3, rx: legR(y2) + 0.017, rz: legR(y2) * 1.04 + 0.019, jag: 0.034 }],
      REG.thigh, 12, { seed: seed + 13 + (p === 'r' ? 7 : 0), vmap: v => 0.2 + v * 0.14, ...(p === 'r' ? { u0: 1, u1: 0 } : {}) });
  }
  if (bottom === 'sweats' || bottom === 'trackpants') for (const p of ['l', 'r']) ring(J[p + 'Shin'], [{ y: -D.shin + 0.1, rx: D.rCalf * 1.08, rz: D.rCalf * 1.08 }, { y: -D.shin + 0.075, rx: D.rCalf * 0.98, rz: D.rCalf * 1.0 }, { y: -D.shin + 0.035, rx: D.rCalf * 0.84, rz: D.rCalf * 0.86 }], REG.calf, 7, { vmap: v => v * 0.13, ...(p === 'r' ? { u0: 1, u1: 0 } : {}) });
  if (bottom === 'baggy') for (const p of ['l', 'r']) ring(J[p + 'Shin'], [{ y: -D.shin + 0.12, rx: D.rCalf * 1.45, rz: D.rCalf * 1.45 }, { y: -D.shin + 0.06, rx: D.rCalf * 1.6, rz: D.rCalf * 1.65, jag: 0.01 }, { y: -D.shin + 0.0, rx: D.rCalf * 1.5, rz: D.rCalf * 1.55, jag: 0.012 }], REG.calf, 8, { seed: seed + 9, vmap: v => v * 0.3 });
  if (bottom === 'cargo' || bottom === 'camo') for (const s of [-1, 1]) { // bellows pockets on the outer thighs, textured from the painted pocket
    const T = REG.thigh, sub = [T[0] + 0.64 * T[2], T[1] + (1 - 0.6) * T[3], 0.22 * T[2], 0.36 * T[3]];
    const vy = v => v * (D.thigh + 0.095) - D.thigh - 0.035;   // thigh-texture v -> joint-space y
    const rAt = y => lerp(D.rTh * pk, D.rCalf * 1.05 * Math.max(1, pk * 0.98), clamp(-y / (D.thigh - 0.02), 0, 1));
    const g = new GB();
    clothSlab(g, (u, v) => { const y = lerp(vy(0.24), vy(0.6), v), a = s * (Math.PI / 2 + (u - 0.5) * 0.9), r = rAt(y) + 0.004 + 0.014 * Math.sin(Math.PI * u) * Math.sin(Math.PI * clamp(v * 1.15, 0, 1)); return V3(Math.sin(a) * r, y, Math.cos(a) * r); }, 3, 2, 0.012, sub, p => V3(p.x, 0, p.z));
    add(J[(s > 0 ? 'l' : 'r') + 'Thigh'], g.build());
  }

  /* ================================================== BELTS */
  const beltR = [D.waistW * 1.1 + 0.012, D.waistD * 1.12 + D.belly * 0.6 + 0.004];
  if (spec.belt === 'blackbelt' || spec.belt === 'sash') {
    ring(J.hips, [{ y: 0.018, rx: D.waistW * 1.12 + 0.012, rz: D.waistD * 1.14 + D.belly * 0.6 }, { y: 0.058, rx: D.waistW * 1.08 + 0.012, rz: D.waistD * 1.1 + D.belly * 0.6 }], REG.misc, 9);
    const z = D.waistD * 1.15 + D.belly * 0.6;
    if (bottom !== 'hakama') { const g = new GB(); sphereGeo(g, V3(0, 0.038, z + 0.006), spec.belt === 'sash' ? 0.024 : 0.02, spec.belt === 'sash' ? REG.accent : REG.misc, 5, 3, 0.9, 0.6); add(J.hips, g.build()); }
    const pf = Math.max(0, (D.pantsK || 1) - 1);   // wide pants: the tails hang out over the front of them instead of inside
    if (bottom !== 'hakama') for (const s of [-1, 1]) chain(J.hips, [s * 0.012, 0.03, z + 0.008 + pf * 0.03], [s * 0.3, -1, 0.25 + pf * 0.7], spec.belt === 'sash' ? 4 : 2, spec.belt === 'sash' ? 0.088 : 0.08, spec.belt === 'sash' ? 0.024 : 0.018, spec.belt === 'sash' ? 0.02 : 0.016, spec.belt === 'sash' ? REG.accent : REG.misc, { shape: 'flat', stiff: 0.08 });
  }
  if (['leather', 'champ', 'utility', 'chainbelt'].includes(spec.belt)) {
    ring(J.hips, [{ y: 0.02, rx: beltR[0], rz: beltR[1] }, { y: 0.055, rx: beltR[0], rz: beltR[1] }], REG.misc, 10);
    if (spec.belt !== 'champ') { const g = boxLoft([{ z: 0, x0: -0.02, x1: 0.02, y0: 0.016, y1: 0.06 }, { z: 0.008, x0: -0.017, x1: 0.017, y0: 0.019, y1: 0.057 }], REG.metal); add(J.hips, g.build(), { pos: [0, 0, beltR[1]], noOutline: true }); }
  }
  if (spec.belt === 'champ') { const g = boxLoft([{ z: 0, x0: -0.06, x1: 0.06, y0: -0.035, y1: 0.035 }, { z: 0.02, x0: -0.055, x1: 0.055, y0: -0.03, y1: 0.03 }], REG.metal); add(J.hips, g.build(), { pos: [0, 0.035, D.waistD * 1.1 + D.belly * 0.6] }); }
  if (spec.belt === 'utility') for (const a of [-1.15, -0.55, 0.55, 1.15, Math.PI]) {
    const g = boxLoft([{ z: 0, x0: -0.022, x1: 0.022, y0: -0.035, y1: 0.025 }, { z: 0.026, x0: -0.02, x1: 0.02, y0: -0.032, y1: 0.02 }], REG.leather);
    const mesh = add(J.hips, g.build(), { pos: [Math.sin(a) * beltR[0], 0.035, Math.cos(a) * beltR[1]] }); mesh.rotation.y = a;
  }
  if (spec.belt === 'chainbelt') chain(J.hips, [beltR[0] * 0.85, 0.02, beltR[1] * 0.6], [0.3, -1, -0.5], 5, 0.035, 0.009, 0.009, REG.metal, { shape: 'braid', stiff: 0.03, grav: 0.0018 });
  if (spec.belt === 'rope') {
    const g = new GB(), n = 22;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, x = Math.sin(a) * (beltR[0] + 0.006), z = Math.cos(a) * (beltR[1] + 0.006); const lobe = new GB(); sphereGeo(lobe, V3(0, 0, 0), 0.02, REG.wrapR, 5, 3, 1.5, 0.9); g.merge(lobe, new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationZ((i % 2 ? 1 : -1) * 0.7)).setPosition(x, 0.038, z)); }
    for (let k = 0; k < 3; k++) { const knot = new GB(); sphereGeo(knot, V3((k - 1) * 0.02, 0.04 + (k === 1 ? 0.008 : 0), -beltR[1] - 0.02), 0.024, REG.wrapR, 6, 4); g.merge(knot); }
    add(J.hips, g.build());
    for (const s of [-1, 1]) chain(J.hips, [s * 0.018, 0.03, -beltR[1] - 0.025], [s * 0.2, -1, -0.3], 3, 0.06, 0.014, 0.012, REG.wrapR, { shape: 'braid', stiff: 0.05 });
  }

  if (spec.belt === 'mawashi') {
    // a tall, stiff wrapped band, the knot riding high on the back, and the sagari fringe hanging in front
    const rx = D.waistW * 1.12 + 0.014, rz = D.waistD * 1.14 + D.belly * 0.62 + 0.006;
    ring(J.hips, [{ y: -0.05, rx: rx * 0.98, rz: rz * 0.97 }, { y: 0.0, rx: rx * 1.03, rz: rz * 1.03 }, { y: 0.05, rx: rx * 1.02, rz: rz * 1.02 }, { y: 0.075, rx: rx * 0.97, rz: rz * 0.97 }], REG.misc, 12);
    { const g = boxLoft([{ z: 0, x0: -0.05, x1: 0.05, y0: -0.03, y1: 0.06 }, { z: 0.03, x0: -0.04, x1: 0.04, y0: -0.02, y1: 0.05 }], REG.misc); const mesh = add(J.hips, g.build(), { pos: [0, 0.01, -rz + 0.004] }); mesh.rotation.y = Math.PI; }
    { const g = boxLoft([{ z: 0, x0: -0.022, x1: 0.022, y0: -0.13, y1: -0.02 }, { z: 0.012, x0: -0.018, x1: 0.018, y0: -0.12, y1: -0.025 }], REG.misc); const mesh = add(J.hips, g.build(), { pos: [0, -0.02, -rz * 0.78] }); mesh.rotation.y = Math.PI; }
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, a = u * 0.62; chain(J.hips, [Math.sin(a) * rx * 1.02, -0.045, Math.cos(a) * rz * 1.02], [u * 0.08, -1, 0.06], 2, 0.065, 0.007, 0.006, REG.misc, { shape: 'braid', stiff: 0.2 }); }
  }

  /* ================================================== HANDS */
  for (const p of ['l', 'r']) {
    if (hands === 'mma' || hands === 'gauntlets') { // knuckle pad / plate over the fist
      const g = boxLoft([{ z: 0, x0: -0.03, x1: 0.03, y0: -0.1, y1: -0.045 }, { z: 0.022, x0: -0.027, x1: 0.027, y0: -0.098, y1: -0.05 }], hands === 'mma' ? REG.accent : REG.metal);
      add(J[p + 'Hand'], g.build(), { pos: [0, 0, 0.03] });
    }
    if (hands === 'boxing') { // padded mitt over the fist + laced cuff
      const g = new GB(); sphereGeo(g, V3(0, -0.056, 0.01), 0.056, REG.hand, 9, 6, 1.2, 1.1); add(J[p + 'Hand'], g.build());
      ring(J[p + 'Fore'], [{ y: -D.forearm + 0.1, rx: D.rFore * 1.3, rz: D.rFore * 1.3 }, { y: -D.forearm + 0.01, rx: D.rFore * 1.36, rz: D.rFore * 1.36 }, { y: -D.forearm - 0.012, rx: D.rFore * 1.12, rz: D.rFore * 1.12 }], REG.fore, 7, { vmap: v => v * 0.36 });
    }
    if (hands === 'mma') ring(J[p + 'Hand'], [{ y: 0.012, rx: 0.034, rz: 0.04 }, { y: -0.02, rx: 0.038, rz: 0.048 }], REG.strap, 6);
    if (hands === 'gauntlets') ring(J[p + 'Fore'], [{ y: -0.03, rx: D.rFore * 1.28, rz: D.rFore * 1.3 }, { y: -D.forearm * 0.55, rx: D.rFore * 1.32, rz: D.rFore * 1.35 }, { y: -D.forearm + 0.01, rx: D.rFore * 1.18, rz: D.rFore * 1.2 }], REG.metal, 7);
    if (hands === 'shackles') { // a thick iron cuff at each wrist with the chain snapped off a few links down
      ring(J[p + 'Fore'], [{ y: -D.forearm + 0.085, rx: D.rFore * 1.42, rz: D.rFore * 1.46 }, { y: -D.forearm + 0.07, rx: D.rFore * 1.55, rz: D.rFore * 1.6 }, { y: -D.forearm + 0.02, rx: D.rFore * 1.55, rz: D.rFore * 1.6 }, { y: -D.forearm + 0.005, rx: D.rFore * 1.4, rz: D.rFore * 1.44 }], REG.metal, 8);
      chain(J[p + 'Fore'], [0, -D.forearm + 0.04, -D.rFore * 1.6], [0, -1, -0.35], p === 'l' ? 4 : 3, 0.055, 0.013, 0.012, REG.metal, { shape: 'braid', stiff: 0.25, grav: 1 });
    }
    if (hands === 'claws') {
      const g = new GB(); for (let i = 0; i < 3; i++) spikeGeo(g, V3((i - 1) * 0.02, -0.085, 0.034), [0, -1, 0.18], 0.11, 0.007, REG.metal, 4, 0.35);
      add(J[p + 'Hand'], g.build(), { noOutline: true });
      ring(J[p + 'Fore'], [{ y: -D.forearm + 0.07, rx: D.rFore * 1.18, rz: D.rFore * 1.18 }, { y: -D.forearm + 0.0, rx: D.rFore * 1.12, rz: D.rFore * 1.12 }], REG.strap, 7);
    }
  }

  /* ================================================== WEAPONS: held through the fist */
  if (spec.weapon === 'sticks' || spec.weapon === 'cane') {
    // hand +z is the thumb side of the fist: the shaft leaves past the thumb, angled a little toward the fingers like a hammer grip
    const d = [0, -0.22, 1];
    for (const p of spec.weapon === 'cane' ? ['r'] : ['l', 'r']) {
      const c = [0, -0.052, 0.004], n = Math.hypot(...d), u = d.map(v => v / n);
      const at = k => c.map((v, i) => v + u[i] * k);
      const g = new GB();
      if (spec.weapon === 'sticks') {
        rodGeo(g, at(-0.11), at(0.6), 0.0135, 0.012, REG.weapon, 6);
      } else { // walking cane: dark shaft with a curled metal-capped crook at the pommel end
        rodGeo(g, at(-0.06), at(0.78), 0.012, 0.0105, REG.weapon, 6);
        sphereGeo(g, V3(...at(-0.075)), 0.022, REG.metal, 7, 4);
        sphereGeo(g, V3(...at(0.79)), 0.013, REG.metal, 6, 3);
      }
      add(J[p + 'Hand'], g.build());
    }
  }

  /* ================================================== FEET: soles & extras */
  for (const p of ['l', 'r']) {
    const fk = BIG_SHOES.includes(feet) ? (feet === 'skate' ? 1.2 : 1.15) : 1;
    if (SHOES.includes(feet) || feet === 'geta' || feet === 'zori') {
      const thick = feet === 'geta' ? 0.026 : feet === 'zori' ? 0.011 : feet === 'tabi' ? 0.008 : feet === 'slides' ? 0.026 : ['sneakers', 'hightops', 'skate'].includes(feet) ? 0.023 : 0.018;
      const pad = feet === 'geta' ? 0.012 : feet === 'zori' ? 0.009 : 0.006;
      const y0 = -D.ankle, y1 = -D.ankle + thick;
      add(J[p + 'Foot'], boxLoft([
        { z: -0.055 * fk - pad, x0: -0.038 * fk - pad, x1: 0.038 * fk + pad, y0, y1 },
        { z: 0.03, x0: -0.047 * fk - pad, x1: 0.047 * fk + pad, y0, y1 },
        { z: 0.115, x0: -0.047 * fk - pad, x1: 0.044 * fk + pad, y0, y1 },
        { z: 0.172 * fk + pad, x0: -0.036 * fk - pad * 0.5, x1: 0.031 * fk + pad * 0.5, y0, y1 },
      ], feet === 'geta' ? REG.leather : REG.sole));
    }
    if (feet === 'slides') add(J[p + 'Foot'], boxLoft([{ z: 0.02, x0: -0.053, x1: 0.053, y0: -D.ankle + 0.022, y1: 0.013 }, { z: 0.095, x0: -0.053, x1: 0.05, y0: -D.ankle + 0.022, y1: -0.021 }], REG.accent));
    if (feet === 'geta') ring(J[p + 'Foot'], [{ y: -D.ankle + 0.035, rx: 0.044, rz: 0.012, z: 0.08 }, { y: -D.ankle + 0.05, rx: 0.042, rz: 0.012, z: 0.08 }], REG.strap, 6);
  }

  /* ================================================== ACCESSORIES */
  for (const acc of accs) {
    if (acc === 'scarf') {
      ring(J.neck, [{ y: -0.01, rx: D.neckR * 1.9, rz: D.neckR * 1.8 }, { y: 0.035, rx: D.neckR * 1.95, rz: D.neckR * 1.85 }, { y: 0.07, rx: D.neckR * 1.55, rz: D.neckR * 1.45 }], REG.scarf, 8);
      chain(J.neck, [0.02, 0.02, -D.neckR * 1.6], [0.3, -0.35, -1], 4, 0.11, 0.035, 0.03, REG.scarf, { shape: 'panel', out: [0, -1], stiff: 0.025, grav: 0.0009, damp: 0.94 });
    }
    if (acc === 'necklace' || acc === 'chain' || acc === 'dogtags') ring(J.chest, [{ y: D.chestH - 0.03, rx: D.neckR * 1.9, rz: D.neckR * 2.1 }, { y: D.chestH - 0.015, rx: D.neckR * 1.85, rz: D.neckR * 2.05 }], REG.metal, 8, { noOutline: true });
    if (acc === 'necklace') { const g = boxLoft([{ z: 0, x0: -0.012, x1: 0.012, y0: -0.03, y1: 0 }, { z: 0.01, x0: -0.01, x1: 0.01, y0: -0.028, y1: -0.002 }], REG.glow); add(J.chest, g.build(), { pos: [0, D.chestH - 0.03, D.chestD + 0.02] }); }
    if (acc === 'chain') { const g = new GB(); for (let i = 0; i < 10; i++) { const a = (i / 9 - 0.5) * 1.6; sphereGeo(g, V3(Math.sin(a) * D.neckR * 2.6, D.chestH - 0.05 - Math.cos(a) * 0.03, Math.cos(a) * D.chestD * 0.95 + 0.012), 0.011, REG.metal, 4, 2, 1, 0.6); } add(J.chest, g.build(), { noOutline: true }); }
    if (acc === 'dogtags') for (const [dx, dy] of [[-0.008, 0], [0.01, -0.012]]) { const g = boxLoft([{ z: 0, x0: -0.011, x1: 0.011, y0: -0.032, y1: 0 }, { z: 0.004, x0: -0.011, x1: 0.011, y0: -0.032, y1: 0 }], REG.metal); add(J.chest, g.build(), { pos: [dx, D.chestH - 0.07 + dy, chestFront(dx, D.chestH - 0.08).z + 0.01], noOutline: true }); }
    if (acc === 'beads') { const g = new GB(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; sphereGeo(g, V3(Math.sin(a) * D.neckR * 2.0, D.chestH - 0.02 - (Math.cos(a) > 0 ? Math.cos(a) * 0.05 : 0), Math.cos(a) * D.neckR * 2.1), 0.014, REG.metal, 4, 2); } add(J.chest, g.build()); }
    if (acc === 'shoulderpad') { const g = new GB(); sphereGeo(g, V3(0, 0.01, 0), 0.075 * D.m, REG.metal, 6, 3, 0.6); for (let i = 0; i < 3; i++) spikeGeo(g, V3((i - 1) * 0.03, 0.04 * D.m, 0), [(i - 1) * 0.3, 1, 0], 0.035, 0.01, REG.metal, 4, 1); add(J.lArm, g.build()); }
    if (acc === 'spikecollar') {
      ring(J.neck, [{ y: -0.005, rx: D.neckR * 1.22, rz: D.neckR * 1.2 }, { y: 0.032, rx: D.neckR * 1.22, rz: D.neckR * 1.2 }], REG.strap, 10);
      const g = new GB(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; spikeGeo(g, V3(Math.sin(a) * D.neckR * 1.2, 0.014, Math.cos(a) * D.neckR * 1.18), [Math.sin(a), 0, Math.cos(a)], 0.022, 0.007, REG.metal, 4, 1); } add(J.neck, g.build(), { noOutline: true });
    }
    if (acc === 'headphones') {
      band(J.neck, -0.02, 0.0, [D.neckR * 1.75, D.neckR * 1.7], [D.neckR * 1.75, D.neckR * 1.7], REG.strap, { gap: 1.2, segs: 8, thick: 0.01 });
      for (const s of [-1, 1]) { const g = ringStack([{ y: -0.016, rx: 0.03, rz: 0.03 }, { y: 0.016, rx: 0.03, rz: 0.03 }], 8, REG.accent, { capStart: true, capEnd: true }); const mesh = add(J.neck, g.build(), { pos: [s * D.neckR * 1.85, -0.012, D.neckR * 0.6] }); mesh.rotation.z = Math.PI / 2; mesh.rotation.y = s * 0.5; }
    }
    if (acc === 'earrings') for (const s of [-1, 1]) {
      const p = headPoint(HD, s * Math.PI / 2, 0.42, 1.0);
      const g = ringStack([{ y: -0.006, rx: 0.013, rz: 0.013 }, { y: 0.006, rx: 0.013, rz: 0.013 }], 8, REG.metal, {});
      const mesh = add(J.head, g.build(), { pos: [p.x + s * 0.008, p.y - 0.018, p.z - 0.008], noOutline: true }); mesh.rotation.z = Math.PI / 2;
    }
  }
}

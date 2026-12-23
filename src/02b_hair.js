/* =============================================================================
   02b_hair.js : hair + headwear kit.
   - Hairline profiles shared by the 3D hair cap and the painted scalp
   - Sweep-built anime locks: tapered diamond / ridge clumps that either grow
     out of the scalp on a curve, or hug the skull along a path (slick-backs,
     pompadours, cornrows, bobs)
   - Lumpy "cloud" volumes for afros / buns, verlet chains for tails & braids
   - 32 hair styles + 12 headwear pieces
   Directions are unit vectors on a sphere mapped onto the head ellipsoid,
   so every lock lands exactly on the same surface the head mesh uses.
   ========================================================================== */

/* hairline: [front, temple, sideburn, over-ear, nape] (t = 0 chin .. 1 crown) */
const HAIRLINES = {
  std: [0.75, 0.74, 0.5, 0.63, 0.24],
  crop: [0.77, 0.755, 0.48, 0.64, 0.26],
  high: [0.78, 0.765, 0.54, 0.66, 0.3],
  cover: [0.74, 0.72, 0.46, 0.38, 0.2],
  low: [0.72, 0.7, 0.44, 0.5, 0.2],
  mop: [0.71, 0.705, 0.5, 0.62, 0.3],   // messy mop: the mass comes down to the brows in front, over the temples, round the nape
};
/** style -> { line: hairline key, tex: cap texture ('strand' | 'shave' | 'curl'), sideShave: paint scalp as stubble } */
const HAIR_INFO = {
  spiky: { line: 'crop' }, swept: { line: 'std' }, ponytail: { line: 'std' }, braid: { line: 'std' }, twintails: { line: 'std' },
  mohawk: { line: 'high', tex: 'shave', shave: true }, dreads: { line: 'std' }, afro: { line: 'std', tex: 'curl' },
  bun: { line: 'std' }, buzz: { line: 'crop', tex: 'shave', shave: true }, bald: { line: null }, long: { line: 'cover' },
  slick: { line: 'std' }, mane: { line: 'low' }, undercut: { line: 'high', tex: 'shave', shave: true },
  fauxhawk: { line: 'crop', tex: 'shave', shave: true }, pompadour: { line: 'std' }, cornrows: { line: 'crop', tex: 'rows' },
  topknot: { line: 'crop' }, spacebuns: { line: 'std' }, bob: { line: 'cover' }, hime: { line: 'cover' }, wolf: { line: 'low' },
  curtains: { line: 'std' }, messy: { line: 'crop' }, crop: { line: 'crop' },
  shaggy: { line: 'crop', gloss: 'zig' }, fringe: { line: 'crop', gloss: 'zig' }, wild: { line: 'crop', gloss: 'zig' }, tousled: { line: 'mop', gloss: 'soft' }, hightop: { line: 'high', tex: 'shave', shave: true, coil: true }, sidepart: { line: 'std' },
  pixie: { line: 'std' }, sidetail: { line: 'std' }, twists: { line: 'crop', tex: 'curl' },
  demonmane: { line: 'cover', gloss: 'abyss' }, risingmane: { line: 'high', gloss: 'blaze' },
};
const HAT_WEAR = ['capback', 'beanie', 'snapback', 'durag', 'bucket', 'flatcap', 'hardhat'];
function hairInfo(style) { return HAIR_INFO[style] || { line: 'std' }; }
/** hairline height (head t) at head angle a (0 = front, +-PI = back) */
function hairlineFn(key) {
  const h = HAIRLINES[key] || HAIRLINES.std;
  const [F, Tm, S, E, B] = h;
  const keys = [[0, F], [0.15, Tm], [0.28, lerp(Tm, S, 0.45)], [0.38, S], [0.44, lerp(S, E, 0.35)], [0.52, E], [0.7, lerp(E, B, 0.55)], [1, B]];
  return a => {
    const af = Math.min(1, Math.abs(a) / Math.PI);
    for (let i = 1; i < keys.length; i++) {
      if (af <= keys[i][0]) { const [a0, t0] = keys[i - 1], [a1, t1] = keys[i]; const u = (af - a0) / (a1 - a0); return lerp(t0, t1, (1 - Math.cos(u * Math.PI)) / 2); }
    }
    return B;
  };
}

/* ---------------------------------------------------------- sweep core */
const _HV = (x, y, z) => new THREE.Vector3(x, y, z);
/**
 * Sweep a cross-section along a path. pts: Vector3[], ups: Vector3[] (surface normal hint),
 * widths: number[] (0 at the end = pointed tip). o: { sides, flat, reg, v0, v1, across, rot }
 */
function sweepLock(g, pts, ups, widths, o = {}) {
  const N = pts.length, sides = o.sides || 4, flat = o.flat != null ? o.flat : 0.55, reg = o.reg || REG.hair;
  const v0 = o.v0 != null ? o.v0 : 0.94, v1 = o.v1 != null ? o.v1 : 0.1;
  const rings = [], axes = [];
  const T = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), tmp = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)];
    T.copy(b).sub(a).normalize();
    if (o.across) { X.copy(o.across).addScaledVector(T, -T.dot(o.across)); }
    else X.crossVectors(T, ups[i]);
    if (X.lengthSq() < 1e-6) X.crossVectors(T, Math.abs(T.y) < 0.9 ? _HV(0, 1, 0) : _HV(1, 0, 0));
    X.normalize();
    Y.crossVectors(X, T).normalize();
    if (Y.dot(ups[i]) < 0 && !o.across) { Y.negate(); }
    const w = widths[i], v = lerp(v0, v1, i / (N - 1));
    if (w <= 1e-5 && i === N - 1) { rings.push([g.v(pts[i].x, pts[i].y, pts[i].z, uvOf(reg, 0.5, v))]); axes.push(pts[i]); continue; }
    const row = [];
    for (let k = 0; k <= sides; k++) {
      const th = (k % sides) / sides * TAU + (o.rot != null ? o.rot : (sides === 3 ? Math.PI / 2 : 0));
      tmp.copy(pts[i]).addScaledVector(X, Math.cos(th) * w).addScaledVector(Y, Math.sin(th) * w * flat);
      row.push(g.v(tmp.x, tmp.y, tmp.z, uvOf(reg, k / sides, v)));
    }
    rings.push(row); axes.push(pts[i]);
  }
  const P = g.p;
  const pos = i => _HV(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  const triOut = (a, b, c, center) => { // orient so the face points away from the sweep axis
    const A = pos(a), Bv = pos(b), Cv = pos(c);
    const n = Bv.clone().sub(A).cross(Cv.clone().sub(A));
    const m = A.add(Bv).add(Cv).multiplyScalar(1 / 3).sub(center);
    if (n.dot(m) >= 0) g.tri(a, b, c); else g.tri(a, c, b);
  };
  for (let i = 0; i < N - 1; i++) {
    const A = rings[i], Bv = rings[i + 1];
    const cen = axes[i].clone().add(axes[i + 1]).multiplyScalar(0.5);
    if (Bv.length === 1) { for (let k = 0; k < sides; k++) triOut(A[k], A[k + 1], Bv[0], cen); continue; }
    for (let k = 0; k < sides; k++) { triOut(A[k], A[k + 1], Bv[k + 1], cen); triOut(A[k], Bv[k + 1], Bv[k], cen); }
  }
  // root cap + blunt end cap
  const capRow = (row, at, dirSign) => {
    const c = g.v(at.x, at.y, at.z, uvOf(reg, 0.5, dirSign > 0 ? v0 : v1));
    const nb = pts[dirSign > 0 ? 1 : N - 2];
    for (let k = 0; k < sides; k++) triOut(row[k], row[k + 1], c, nb);
  };
  capRow(rings[0], pts[0], 1);
  if (rings[N - 1].length > 1) capRow(rings[N - 1], pts[N - 1], -1);
}
/** lumpy closed blob (afros, buns): ellipsoid with smooth angular noise, seam-safe */
function blobGeo(g, c, rx, ry, rz, reg, o = {}) {
  const segs = o.segs || 12, rings = o.rings || 8, amp = o.amp != null ? o.amp : 0.1, f1 = o.f1 || 5, f2 = o.f2 || 4, ph = o.ph || 0;
  const rows = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, phi = -Math.PI / 2 + t * Math.PI, row = [];
    for (let j = 0; j <= segs; j++) {
      const a = -Math.PI + j / segs * TAU;
      const n = i === 0 || i === rings ? 0 : amp * (0.6 * Math.sin(a * f1 + ph) * Math.sin(phi * f2 + ph * 0.7) + 0.4 * Math.cos(a * (f1 + 2) - phi * 3 + ph));
      const r = 1 + n;
      const rzz = Math.cos(a) > 0 && o.rzF ? o.rzF : rz;
      row.push(g.v(c.x + Math.sin(a) * Math.cos(phi) * rx * r, c.y + Math.sin(phi) * ry * r, c.z + Math.cos(a) * Math.cos(phi) * rzz * r, uvOf(reg, j / segs, o.vmap ? o.vmap(t) : t)));
    }
    rows.push(row);
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) g.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
}

/* ---------------------------------------------------------- hair builder */
/**
 * Build hair + headwear onto J.head. `chain` is buildExtras' dangle-chain factory.
 * Returns nothing; adds meshes through `add`.
 */
/** a curved, tapering horn: rings swept along pts with a growth ridge every other ring, closing to a point */
function hornGeo(g, pts, r0, reg, sides = 6) {
  const n = pts.length, Y = new THREE.Vector3(0, 1, 0);
  let prev = null;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (i === n - 1) { const tp = g.v(p.x, p.y, p.z, uvOf(reg, 0.5, 1)); for (let k = 0; k < sides; k++) g.tri(prev[k + 1], prev[k], tp); break; }
    const d = pts[i + 1].clone().sub(p).normalize(), q = new THREE.Quaternion().setFromUnitVectors(Y, d);
    const r = r0 * Math.pow(1 - i / (n - 1), 0.8) * (i % 2 ? 0.93 : 1.05), ring = [];
    for (let k = 0; k <= sides; k++) { const a = k / sides * TAU, v = new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.85).applyQuaternion(q).add(p); ring.push(g.v(v.x, v.y, v.z, uvOf(reg, k / sides, i / (n - 1)))); }
    if (prev) for (let k = 0; k < sides; k++) g.quad(prev[k + 1], prev[k], ring[k], ring[k + 1]);
    else { const c = g.v(p.x, p.y, p.z, uvOf(reg, 0.5, 0)); for (let k = 0; k < sides; k++) g.tri(ring[k], ring[k + 1], c); }
    prev = ring;
  }
}
function buildHair(spec, C, D, HD, J, add, chain, seed) {
  const rng = RNG(seed * 17 + 3);
  const g = new GB();            // hair locks & cap (single mesh, outlined)
  const hw = spec.headwear;
  const style = spec.hair;
  const info = hairInfo(style);
  const hat = HAT_WEAR.includes(hw), hood = hw === 'hood', lucha = hw === 'luchamask';
  const c0 = _HV(0, HD.cy, HD.z);
  /* direction helpers */
  const dAT = (a, t) => { const ph = -Math.PI / 2 + t * Math.PI; return _HV(Math.sin(a) * Math.cos(ph), Math.sin(ph), Math.cos(a) * Math.cos(ph)); };
  const dQT = (q, th) => { const r = Math.sqrt(Math.max(0, 1 - q * q)); return _HV(q, r * Math.sin(th), r * Math.cos(th)); }; // q: lateral, th: 0 front -> PI/2 top -> PI back
  const S = (d, k = 1) => { // unit dir -> point on the head surface (identical param to headPoint, follows any explicit outline)
    const t = Math.asin(clamp(d.y, -1, 1)) / Math.PI + 0.5, h = Math.hypot(d.x, d.z) || 1e-6;
    const [wx, wz] = headW(HD, t);
    const zf = t < 0.5 ? lerp(0.85, 1, t / 0.5) : 1;
    const rz = d.z > 0 ? HD.rzF : HD.rzB;
    return _HV(d.x / h * wx * HD.rx * k, HD.cy + d.y * HD.ry * k * (d.y > 0 ? HD.top || 1 : 1), d.z / h * wz * rz * zf * k + HD.z);
  };
  const N = d => _HV(d.x / HD.rx, d.y / (HD.ry * (d.y > 0 ? HD.top || 1 : 1)), d.z / (d.z > 0 ? HD.rzF : HD.rzB)).normalize();
  const V = a => Array.isArray(a) ? _HV(a[0], a[1], a[2]) : a;
  const hatCut = hood ? 0.0 : 0.66;
  const hidden = (d) => lucha || (hat || hood) && (d.y > Math.sin((-0.5 + hatCut) * Math.PI) - (hood ? 0 : 0.02)) && !(d.z > 0.55 && d.y < 0.75);
  const prof = (s, o) => (1 + (o.bulge != null ? o.bulge : 0.22) * Math.sin(Math.PI * Math.min(1, s * 1.5))) * (o.blunt ? lerp(1, o.blunt, s) : Math.pow(1 - s, o.taper || 0.85));

  /** lock grown out of the scalp: root dir d, growth dir, length, width, bend (curvature, in len units) */
  const grow = (d, o) => {
    d = d.clone().normalize();
    if (lucha || (hidden(d) && !o.keep)) return;
    const n = o.n || 4, len = o.len, w = o.w;
    const root = S(d, o.k0 != null ? o.k0 : 1.0), up = N(d);
    const dir = V(o.dir).normalize().multiplyScalar(1 - (o.lift != null ? o.lift : 0.3)).addScaledVector(up, o.lift != null ? o.lift : 0.3).normalize();
    const bend = o.bend ? V(o.bend) : _HV(0, 0, 0);
    const pts = [], ups = [], ws = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      pts.push(root.clone().addScaledVector(dir, len * s).addScaledVector(bend, len * s * s));
      ups.push(up); ws.push(i === n && !o.blunt ? 0 : w * prof(s, o));
    }
    sweepLock(g, pts, ups, ws, { sides: o.sides || 4, flat: o.flat, across: o.across ? V(o.across) : null, reg: o.reg, v0: o.v0, v1: o.v1 });
  };
  /** lock hugging the skull: fn(s) -> [dir, k]; extra tip flick vector */
  const lay = (fn, o) => {
    const n = o.n || 7, pts = [], ups = [], ws = [];
    const d0 = fn(0)[0];
    if (lucha || (hidden(d0) && !o.keep)) return;
    for (let i = 0; i <= n; i++) {
      const s = i / n, [d, k] = fn(s);
      pts.push(S(d.clone().normalize(), k)); ups.push(N(d.clone().normalize()));
      ws.push(i === n && !o.blunt ? 0 : o.w * prof(s, o));
    }
    if (o.flick) { const f = V(o.flick), last = pts[n]; pts[n] = last.clone().add(f); pts[n - 1].addScaledVector(f, 0.35); }
    sweepLock(g, pts, ups, ws, { sides: o.sides || 4, flat: o.flat != null ? o.flat : 0.35, reg: o.reg, v0: o.v0, v1: o.v1 });
  };
  /** slerp-ish path through unit directions (great-circle segments, arc-length spaced) */
  const pathDirs = (dirs) => {
    const ds = dirs.map(d => d.clone().normalize()), seg = [];
    let tot = 0; for (let i = 0; i < ds.length - 1; i++) { const a = Math.acos(clamp(ds[i].dot(ds[i + 1]), -1, 1)); seg.push(a); tot += a; }
    return s => {
      let x = s * tot;
      for (let i = 0; i < seg.length; i++) {
        if (x <= seg[i] || i === seg.length - 1) {
          const u = seg[i] > 1e-6 ? clamp(x / seg[i], 0, 1) : 0, A = ds[i], B = ds[i + 1], om = seg[i];
          if (om < 1e-4) return A.clone();
          return A.clone().multiplyScalar(Math.sin((1 - u) * om) / Math.sin(om)).addScaledVector(B, Math.sin(u * om) / Math.sin(om));
        }
        x -= seg[i];
      }
      return ds[ds.length - 1].clone();
    };
  };
  /* hair cap: shell over the skull with a profiled hairline. o: { k, line, reg, vol(d)->extra k, jag } */
  const cap = (o = {}) => {
    if (lucha) return;
    const k = o.k || 1.05, line = hairlineFn(o.line || info.line || 'std');
    const segs = 18, rings = 6, rows = [], reg = o.reg || (info.tex === 'shave' ? REG.shave : REG.hair);
    for (let i = 0; i < rings; i++) {
      const row = [];
      for (let j = 0; j <= segs; j++) {
        const a = -Math.PI + j / segs * TAU;
        const hl = line(a), t = lerp(hl, 0.985, Math.pow(i / rings, 0.9));
        const d = dAT(a, t);
        let kk = i === 0 ? lerp(1.004, k, 0.25) : k;
        if (o.vol) kk += o.vol(d) * (i === 0 ? 0.3 : 1);
        const p = S(d, kk);
        if (i === 0 && o.jag && j % segs) p.y -= (j % 2) * o.jag;
        row.push(g.v(p.x, p.y, p.z, uvOf(reg, j / segs, lerp(0.02, 0.96, i / rings))));
      }
      rows.push(row);
    }
    const top = S(_HV(0, 1, 0), k + (o.vol ? o.vol(_HV(0, 1, 0)) : 0)), tv = g.v(top.x, top.y, top.z, uvOf(reg, 0.5, 1));
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) g.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    for (let j = 0; j < segs; j++) g.tri(rows[rings - 1][j], rows[rings - 1][j + 1], tv);
  };
  const tie = (d, r, k = 1.0) => { // hair tie ring around a tail root
    const p = S(d, k), n = N(d);
    const rs = ringStack([{ y: -0.012, rx: r, rz: r }, { y: 0.012, rx: r, rz: r }], 6, REG.accent);
    const q = new THREE.Quaternion().setFromUnitVectors(_HV(0, 1, 0), n);
    g.merge(rs, new THREE.Matrix4().compose(p, q, _HV(1, 1, 1)));
  };
  /* reusable fringes */
  /** flat lock laid from (a0,t0) to (a1,t1) over the skull, lifting from k0 to k1, optional tip drop */
  const fringe = (a0, t0, a1, t1, o = {}) => lay(s => [dAT(lerp(a0, a1, s), lerp(t0, t1, s)), lerp(o.k0 || 1.05, o.k1 || 1.11, Math.pow(s, o.kp || 1.4))],
    { w: o.w || 0.034, flat: o.flat || 0.36, n: o.n || 5, taper: o.taper || 0.8, bulge: o.bulge != null ? o.bulge : 0.25, keep: true, blunt: o.blunt, flick: o.drop ? [o.dx || 0, -o.drop, o.drop * 0.25] : null });
  const bangs = (o = {}) => { // o: n, spread, len (t drop), w, part (-1..1), curl
    const n = o.n || 5, sp = o.spread || 0.6, part = o.part || 0;
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0 : i / (n - 1) * 2 - 1, a = u * sp;
      const side = u + part * 0.6 >= 0 ? 1 : -1;
      const curl = (o.curl != null ? o.curl : 0.2) * side + (o.sweep || 0);
      const tEnd = 0.665 - (o.len || 0.085) * 0.4 * (1 - Math.abs(u) * 0.3) - rng() * 0.02 + Math.abs(u) * 0.03;
      fringe(a + part * 0.15, o.t || 0.95, a + curl + part * 0.1, tEnd, { w: (o.w || 0.032) * (1 - Math.abs(u) * 0.15), drop: (o.drop != null ? o.drop : 0.012), k1: 1.1 + (o.lift || 0), blunt: o.blunt });
    }
  };
  const sideLocks = (o = {}) => { for (const s of [-1, 1]) fringe(s * (o.a || 1.05), 0.82, s * ((o.a || 1.05) + 0.2), o.t || 0.46, { w: o.w || 0.03, drop: o.len ? o.len * 0.3 : 0.02, k1: 1.09 }); };
  const napeLocks = (n, len, w = 0.03) => { for (let i = 0; i < n; i++) { const a = Math.PI + (i - (n - 1) / 2) * 0.42; grow(dAT(a, 0.3 + (i % 2) * 0.06), { dir: [Math.sin(a) * 0.25, -1, Math.cos(a) * 0.35], lift: 0.15, len: len * (0.85 + rng() * 0.3), w, flat: 0.5, bend: [Math.sin(a) * 0.1, 0.05, -0.1], k0: 1.02 }); } };
  const tailRoot = (d, k = 1.03) => S(d.clone().normalize(), k).toArray();
  /** head units -> head space, and a plain feather swept from R through C to a point at T (flat side outward) */
  const HP2 = (x, y, z) => _HV(x * HD.rx, HD.cy + y * HD.ry, HD.z + z * (z > 0 ? HD.rzF : HD.rzB));
  const qlockS = (R, C, T, w, stand) => {
    const n = 8, pts = [], ups = [], ws = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, a0 = (1 - u) * (1 - u), b0 = 2 * u * (1 - u), c0 = u * u;
      const p = _HV(R.x * a0 + C.x * b0 + T.x * c0, R.y * a0 + C.y * b0 + T.y * c0, R.z * a0 + C.z * b0 + T.z * c0);
      pts.push(p); ups.push(_HV(p.x / HD.rx, (p.y - HD.cy) / HD.ry, (p.z - HD.z) / HD.rzB).normalize()); ws.push(i === n ? 0 : w * prof(u, { bulge: 0.3, taper: 0.85 }));
    }
    sweepLock(g, pts, ups, ws, { sides: 4, flat: 0.32, across: stand ? _HV(0, 1, 0) : null });
  };

  /** a big mass (a superellipsoid round MC with per-direction semi-axes ax3(d)) to build a mane over: its surface, its normals, a shell over it, feathers laid on it */
  const massKit = (MC, NX, ax3) => {
    const surfK = d => { const [a, b, c] = ax3(d); return 1 / Math.pow(Math.pow(Math.abs(d.x) / a, NX) + Math.pow(Math.abs(d.y) / b, NX) + Math.pow(Math.abs(d.z) / c, NX), 1 / NX); };
    const MS = (d, k = 1) => MC.clone().addScaledVector(d, surfK(d) * k);
    const MN = d => { const p = d.clone().multiplyScalar(surfK(d)), [a, b, c] = ax3(d); return _HV(Math.sign(p.x) * Math.pow(Math.abs(p.x), NX - 1) / Math.pow(a, NX), Math.sign(p.y) * Math.pow(Math.abs(p.y), NX - 1) / Math.pow(b, NX), Math.sign(p.z) * Math.pow(Math.abs(p.z), NX - 1) / Math.pow(c, NX)).normalize(); };
    const DIR = (x, y, z) => HP2(x, y, z).sub(MC).normalize();                     // direction from the mass's centre through a point given in head units
    /** the mass's own surface as rows of elevations, skipping any quad whose middle skip(p) says is over the face */
    const shell = (ELS, segs, skip, wob = 0.03) => {
      const rows = [];
      for (let i = 0; i < ELS.length; i++) {
        const row = [];
        for (let j = 0; j <= segs; j++) {
          const az = -Math.PI + j / segs * TAU, el = ELS[i] - (i === 0 && j % 2 ? 0.12 : 0);
          const d = _HV(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
          const p = MS(d, 1 + wob * Math.sin(az * 9 + el * 6 + seed) * Math.cos(el));
          row.push({ i: g.v(p.x, p.y, p.z, uvOf(REG.hairS, j / segs, lerp(0.04, 0.96, i / (ELS.length - 1)))), p });
        }
        rows.push(row);
      }
      const top = MS(_HV(0, 1, 0)), tv = g.v(top.x, top.y, top.z, uvOf(REG.hairS, 0.5, 1));
      for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < segs; j++) {
        const q = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]];
        if (skip(q[0].p.clone().add(q[1].p).add(q[2].p).add(q[3].p).multiplyScalar(0.25))) continue;
        g.quad(q[0].i, q[1].i, q[2].i, q[3].i);
      }
      for (let j = 0; j < segs; j++) g.tri(rows[rows.length - 1][j].i, rows[rows.length - 1][j + 1].i, tv);
    };
    /** a feather laid over the mass through points given in head units; it lifts off the mass in the middle and flares out past it into a point.
        o.face turns its flat side toward the front (or the back, behind the head) so side feathers still read broad from the front */
    const mlock = (P, o) => {
      const pd = pathDirs(P.map(q => DIR(q[0], q[1], q[2]))), n = o.n || 10, f0 = o.from != null ? o.from : 0.55, pts = [], ups = [], ws = [];
      for (let i = 0; i <= n; i++) {
        const u = i / n, d = pd(u), k = 1.025 + (o.lift || 0.04) * Math.sin(Math.PI * u) + (o.flare || 0) * Math.pow(Math.max(0, (u - f0) / (1 - f0)), 1.4);
        const pt = MS(d, k); if (o.drop) pt.y -= o.drop * Math.pow(u, 2.5);
        if (o.out) { const e = Math.pow(Math.max(0, (u - f0) / (1 - f0)), 1.3); pt.x += o.out[0] * e; pt.y += o.out[1] * e; pt.z += (o.out[2] || 0) * e; }   // tips pushed out (sideways, up) past the mass
        const nn = MN(d); if (o.face) nn.add(_HV(0, 0, (P[0][2] >= 0 ? 1 : -1) * o.face)).normalize();
        pts.push(pt); ups.push(nn); ws.push(i === n ? 0 : o.w * prof(u, o) * (o.root != null ? lerp(o.root, 1, Math.min(1, u / 0.3)) : 1));   // o.root: a narrower root
      }
      sweepLock(g, pts, ups, ws, { sides: 4, flat: o.flat || 0.28 });
    };
    return { surfK, MS, MN, DIR, shell, mlock };
  };
  /** the knot at the back: hair gathered and tied off in a thick knot with a metal ring, a spiky tuft bursting out of it */
  const backKnot = (kc, kn, sc = 1) => {
    blobGeo(g, kc, 0.06 * sc, 0.054 * sc, 0.058 * sc, REG.hair, { segs: 9, rings: 6, amp: 0.14, f1: 3, f2: 3, ph: seed });
    { const rs = ringStack([{ y: -0.018, rx: 0.046 * sc, rz: 0.046 * sc }, { y: 0.018, rx: 0.046 * sc, rz: 0.046 * sc }], 8, REG.metal), q = new THREE.Quaternion().setFromUnitVectors(_HV(0, 1, 0), kn);
      g.merge(rs, new THREE.Matrix4().compose(kc.clone().addScaledVector(kn, 0.044 * sc), q, _HV(1, 1, 1))); }
    const kt = kc.clone().addScaledVector(kn, 0.072 * sc);
    for (const [dx, dy, len] of [[0, 0.75, 0.13], [0.75, 0.3, 0.12], [-0.75, 0.3, 0.12], [0.5, -0.55, 0.14], [-0.5, -0.55, 0.14], [0, -0.95, 0.16], [0.3, 0.2, 0.15], [-0.3, 0.2, 0.15]]) {
      const d = kn.clone().multiplyScalar(0.9).add(_HV(dx, dy, 0)).normalize(), T = kt.clone().addScaledVector(d, len * sc);
      qlockS(kt, kt.clone().addScaledVector(d, len * 0.5 * sc).add(_HV(0, -0.014, 0)), T, 0.048 * sc, true);
    }
  };

  /* ======================================================= styles */
  switch (style) {
    case 'spiky': {
      cap({ k: 1.055, jag: 0.006 });
      const crown = [[Math.PI, 0.6, 0.16, 0.05], [Math.PI - 0.6, 0.66, 0.15, 0.048], [Math.PI + 0.6, 0.66, 0.15, 0.048], [Math.PI - 1.15, 0.64, 0.13, 0.044], [Math.PI + 1.15, 0.64, 0.13, 0.044],
        [Math.PI - 0.3, 0.84, 0.15, 0.05], [Math.PI + 0.3, 0.84, 0.15, 0.05], [Math.PI, 0.42, 0.12, 0.042], [Math.PI - 0.8, 0.44, 0.11, 0.04], [Math.PI + 0.8, 0.44, 0.11, 0.04]];
      for (const [a, t, len, w] of crown) grow(dAT(a + rng.range(-0.06, 0.06), t), { dir: [Math.sin(a) * 0.22, 0.6 + (t - 0.5), Math.cos(a) * 0.6 - 0.25], lift: 0.45, len: len * 0.72 * (0.9 + rng() * 0.2), w, bend: [0, 0.28, 0], flat: 0.62 });
      for (const a of [-0.55, 0, 0.55]) grow(dAT(a, 0.95), { dir: [Math.sin(a) * 0.5, 1, -0.35], lift: 0.4, len: 0.13, w: 0.05, bend: [0, 0, -0.25], flat: 0.6 });
      for (const s of [-1, 1]) { grow(dAT(s * 1.55, 0.74), { dir: [s * 0.5, 0.15, -0.7], lift: 0.35, len: 0.07, w: 0.042, bend: [0, -0.15, 0], flat: 0.55 }); grow(dAT(s * 1.05, 0.86), { dir: [s * 0.45, 0.9, 0.05], lift: 0.4, len: 0.075, w: 0.042, bend: [0, -0.15, -0.1] }); }
      bangs({ n: 5, t: 0.88, len: 0.095, w: 0.033, curl: 0.25 });
      sideLocks({ len: 0.075 });
      break;
    }
    case 'swept': {
      cap({ k: 1.06 });
      for (let i = 0; i < 5; i++) fringe(0.7 - i * 0.12, 0.97, -0.45 - i * 0.17, 0.6 + i * 0.012, { w: 0.045 - i * 0.002, k0: 1.06, k1: 1.13, drop: 0.02, dx: -0.01, n: 6 });
      for (let i = 0; i < 4; i++) { const a = Math.PI + (i - 1.5) * 0.5; grow(dAT(a, 0.88), { dir: [Math.sin(a) * 0.3, 0.2, -1], lift: 0.25, len: 0.13, w: 0.05, bend: [0, -0.4, 0], flat: 0.45 }); }
      for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.38; grow(dAT(a, 0.58 + (i % 2) * 0.1), { dir: [Math.sin(a) * 0.15, -1, Math.cos(a) * 0.3], lift: 0.1, len: 0.11, w: 0.045, bend: [Math.sin(a) * 0.06, 0.08, Math.cos(a) * 0.12] }); }
      sideLocks({ w: 0.036, t: 0.44 });
      break;
    }
    case 'slick': {
      cap({ k: 1.035 });
      for (let i = 0; i < (hat ? 0 : 7); i++) {   // under a hat the swept-back strands would cut through the crown
        const q = (i - 3) * 0.2, th0 = 0.72 - Math.abs(q) * 0.25;
        lay(s => [dQT(q * (1 + s * 0.15), lerp(th0, 3.55, s)), 1.04 + 0.035 * Math.sin(Math.PI * Math.min(1, s * 1.3)) + s * s * 0.06], { w: 0.05, flat: 0.32, n: 8, taper: 1.3, bulge: 0.1, flick: [0, 0.006, -0.012] });
      }
      for (const s of [-1, 1]) lay(u => [dQT(s * 0.86, lerp(0.75, 3.3, u)), 1.035 + u * 0.03], { w: 0.04, flat: 0.3, n: 6, taper: 1.2 });
      fringe(0.25, 0.86, 0.42, 0.66, { w: 0.013, k0: 1.06, k1: 1.08, drop: 0.012, flat: 0.7 });
      break;
    }
    case 'buzz': {
      cap({ k: 1.016 });
      break;
    }
    case 'mohawk': {
      cap({ k: 1.012 });
      for (let i = 0; i < 9; i++) {
        const th = 0.62 + i * 0.27, d = dQT(0, th);
        const len = 0.1 + Math.sin(i / 8 * Math.PI) * 0.07;
        grow(d, { dir: [0, Math.sin(th) * 0.6 + 0.4, Math.cos(th) - 0.45], lift: 0.75, len, w: 0.055, flat: 0.28, across: [0, -Math.cos(th), Math.sin(th)], bend: [0, 0, -0.18], k0: 1.0, keep: true });
      }
      for (let i = 0; i < 8; i++) { const th = 0.7 + i * 0.3; lay(s => [dQT(lerp(-0.12, 0.12, s), th), 1.03], { w: 0.04, flat: 0.5, n: 3, blunt: 1, bulge: 0 }); }
      break;
    }
    case 'dreads': {
      cap({ k: 1.065 });
      for (let i = 0; i < 14; i++) {
        const a = Math.PI + (i - 6.5) * 0.3; const p = tailRoot(dAT(a, 0.52 + (i % 3) * 0.1), 1.05);
        chain(J.head, p, [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.35 - 0.2], 3, 0.072 + (i % 2) * 0.01, 0.017, 0.014, REG.hairS, { stiff: 0.1, sides: 5, shape: 'loc' });
      }
      for (let i = 0; i < 4; i++) { const a = -0.55 + i * 0.37; lay(s => [dAT(a + s * a * 0.3, lerp(0.95, 0.66, s)), lerp(1.07, 1.12, s)], { w: 0.02, flat: 0.95, sides: 5, n: 5, keep: true, bulge: 0.05, taper: 0.4, flick: [0, -0.03, 0.01] }); }
      break;
    }
    case 'afro': {
      cap({ k: 1.05 });
      if (!lucha) blobGeo(g, _HV(0, HD.cy + 0.08 * D.hd, HD.z - 0.03 * D.hd), 0.172 * D.hd, 0.14 * D.hd, 0.17 * D.hd, REG.hair, { segs: 14, rings: 9, amp: 0.07, f1: 6, f2: 5, ph: seed, rzF: 0.112 * D.hd });
      break;
    }
    case 'bun': {
      cap({ k: 1.045 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI; lay(s => [pathDirs([dAT(a, 0.72 + (Math.abs(a) < 0.6 ? 0.04 : 0)), _HV(0, 0.92, -0.38)])(s * 0.95), 1.045 + s * 0.01], { w: 0.05, flat: 0.3, n: 5, bulge: 0.15, taper: 1.4 }); }
      blobGeo(g, S(_HV(0, 0.9, -0.42).normalize(), 1.32), 0.058, 0.05, 0.055, REG.hair, { segs: 9, rings: 6, amp: 0.12, f1: 3, f2: 3 });
      tie(_HV(0, 0.9, -0.42), 0.034, 1.12);
      bangs({ n: 3, spread: 0.45, len: 0.07 });
      sideLocks({ len: 0.11, w: 0.02 });
      break;
    }
    case 'bald': break;
    case 'long': {
      cap({ k: 1.06 });
      bangs({ n: 5, len: 0.1, w: 0.032, part: 0.6 });
      for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.4; lay(s => [dAT(a, lerp(0.95, 0.18, s)), 1.06 + s * 0.08], { w: 0.055, flat: 0.32, n: 6, blunt: 0.55, bulge: 0.15 }); }
      { const p = tailRoot(dAT(Math.PI, 0.35), 1.1); chain(J.head, p, [0, -1, -0.12], 4, 0.09, 0.085, 0.06, REG.hairS, { shape: 'curtain', stiff: 0.06, collide: true }); }
      for (const s of [-1, 1]) { const p = tailRoot(dAT(s * 1.22, 0.5), 1.07); chain(J.head, p, [s * 0.05, -1, 0.1], 3, 0.075, 0.022, 0.012, REG.hairS, { shape: 'tail', stiff: 0.12 }); }
      break;
    }
    case 'ponytail': {
      cap({ k: 1.05 });
      const tp = _HV(0, 0.62, -0.78);
      for (let i = 0; i < 9; i++) { const a = -Math.PI + (i + 0.5) / 9 * TAU; if (Math.abs(a) > 2.6) continue; lay(s => [pathDirs([dAT(a, hairlineFn('std')(a) + 0.03), tp])(s * 0.92), 1.05 + s * 0.012], { w: 0.05, flat: 0.28, n: 6, taper: 1.6, bulge: 0.1 }); }
      tie(tp, 0.03, 1.1);
      { const p = tailRoot(tp, 1.12); chain(J.head, p, [0, -1, -0.6], 5, 0.075, 0.038, 0.012, REG.hairS, { shape: 'tail', stiff: 0.08, collide: true }); }
      bangs({ n: 4, spread: 0.5, len: 0.075, part: -0.5 });
      sideLocks({ len: 0.1, w: 0.018 });
      break;
    }
    case 'braid': {
      cap({ k: 1.05 });
      const tp = _HV(0, -0.1, -1);
      for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.55; lay(s => [pathDirs([dAT(a, 0.9), tp])(s * 0.9), 1.05], { w: 0.05, flat: 0.28, n: 5, taper: 1.5 }); }
      { const p = tailRoot(tp, 1.06); chain(J.head, p, [0, -1, -0.2], 7, 0.068, 0.03, 0.018, REG.hairS, { shape: 'braid', stiff: 0.05, collide: true }); }
      bangs({ n: 5, len: 0.08, part: 0.4 });
      sideLocks({ len: 0.09, w: 0.02 });
      break;
    }
    case 'twintails': {
      cap({ k: 1.05 });
      bangs({ n: 5, len: 0.085, w: 0.03 });
      for (const s of [-1, 1]) {
        const tp = _HV(s * 0.82, 0.5, -0.28);
        for (let i = 0; i < 4; i++) { const a = s * (0.5 + i * 0.6); lay(u => [pathDirs([dAT(a, 0.9 - i * 0.08), tp])(u * 0.9), 1.05], { w: 0.045, flat: 0.28, n: 4, taper: 1.5 }); }
        tie(tp, 0.028, 1.09);
        const p = tailRoot(tp, 1.1); chain(J.head, p, [s * 0.45, -1, -0.25], 5, 0.068, 0.036, 0.012, REG.hairS, { shape: 'tail', stiff: 0.07, collide: true });
      }
      sideLocks({ len: 0.1, w: 0.02 });
      break;
    }
    case 'mane': {
      cap({ k: 1.08, jag: 0.01 });
      for (let i = 0; i < 18; i++) { const a = Math.PI + (i - 8.5) * 0.3; const t = 0.3 + rng() * 0.6; grow(dAT(a, t), { dir: [Math.sin(a) * 0.45, -0.7 + rng() * 0.5, Math.cos(a) * 0.5 - 0.35], lift: 0.3, len: 0.12 + rng() * 0.07, w: 0.05 + rng() * 0.012, bend: [Math.sin(a) * 0.1, 0.1 + rng() * 0.15, -0.05], flat: 0.6 }); }
      for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4; grow(dAT(a, 0.9), { dir: [a * 0.6, 0.8, -0.2], lift: 0.4, len: 0.1, w: 0.045, bend: [0, -0.25, -0.2], keep: true }); }
      for (const s of [-1, 1]) fringe(s * 1.05, 0.85, s * 1.3, 0.3, { w: 0.045, k1: 1.14, drop: 0.04, dx: s * 0.02 });
      bangs({ n: 4, spread: 0.5, len: 0.1, w: 0.036, curl: 0.3 });
      break;
    }
    case 'undercut': {
      cap({ k: 1.012 });
      // long top combed back in separate locks: a raised front, volume over the crown, the outer locks overhanging the shaved sides
      for (let i = 0; i < 11; i++) {
        const q = (i - 5) * 0.085, out = Math.abs(i - 5) / 5, lift = 0.07 - out * 0.025 + rng.range(-0.008, 0.008);
        lay(s => [dQT(q * (1 + s * 0.35) + s * 0.04 * Math.sign(q), lerp(0.66, 2.45 - out * 0.25, s)), 1.06 + lift * Math.sin(Math.PI * Math.min(1, s * 1.15)) - s * 0.025],
          { w: 0.04 + (1 - out) * 0.008, flat: 0.36, n: 8, taper: 1.05, bulge: 0.14, flick: [Math.sign(q) * 0.008, 0.012, -0.012] });
      }
      for (const s of [-1, 1]) lay(u => [dQT(s * (0.5 + u * 0.04), lerp(0.85, 2.3, u)), 1.08 - u * 0.02], { w: 0.036, flat: 0.4, n: 7, taper: 1.0, bulge: 0.1, flick: [s * 0.012, -0.008, -0.01] });   // overhang at the edge of the shave
      for (const q of [-0.12, 0.06]) grow(dQT(q, 0.72), { dir: [q, 0.9, 0.5], lift: 0.3, len: 0.04, w: 0.03, bend: [0, -0.02, -0.05], flat: 0.5, keep: true });   // a couple of front pieces standing up
      fringe(-0.15, 0.92, -0.55, 0.58, { w: 0.038, k0: 1.1, k1: 1.13, drop: 0.03, dx: -0.01 });
      fringe(0.0, 0.93, -0.32, 0.64, { w: 0.03, k0: 1.1, k1: 1.13, drop: 0.015 });
      break;
    }
    case 'fauxhawk': {
      cap({ k: 1.018 });
      for (let i = 0; i < 6; i++) {
        const th = 0.75 + i * 0.32;
        for (const s of [-1, 1]) grow(dQT(s * 0.2, th), { dir: [-s * 0.45, 1, -0.2 - i * 0.05], lift: 0.45, len: 0.085 + Math.sin(i / 5 * Math.PI) * 0.03, w: 0.04, flat: 0.5, bend: [-s * 0.15, 0, -0.1], k0: 1.0 });
      }
      grow(dQT(0, 0.65), { dir: [0, 1, 0.6], lift: 0.4, len: 0.1, w: 0.042, flat: 0.5, bend: [0, 0, -0.2], keep: true });
      break;
    }
    case 'pompadour': {
      cap({ k: 1.035 });
      for (let i = 0; i < 7; i++) {
        const q = (i - 3) * 0.16;
        lay(s => [dQT(q * (1 - s * 0.2), lerp(0.55, 2.9, s)), 1.04 + 0.34 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 2.0)), 0.7) * (1 - Math.abs(q) * 0.9) + s * s * 0.03], { w: 0.065, flat: 0.45, n: 10, taper: 1.2, bulge: 0.15 });
      }
      for (const s of [-1, 1]) for (const q of [0.72, 0.9]) lay(u => [dQT(s * q, lerp(0.8, 3.2, u)), 1.035 + u * 0.03], { w: 0.04, flat: 0.3, n: 6, taper: 1.2 });
      grow(dQT(0.05, 0.62), { dir: [0.1, 0.1, 1], lift: 0.1, len: 0.08, w: 0.04, flat: 0.45, bend: [0, -0.7, -0.25], keep: true, k0: 1.3 });
      break;
    }
    case 'cornrows': {
      cap({ k: 1.012, reg: REG.shave });
      for (let i = 0; i < 7; i++) {
        const q = (i - 3) * 0.24;
        lay(s => [dQT(q * (1 - s * 0.25), lerp(0.74 - Math.abs(q) * 0.2, 3.65, s)), 1.03], { w: 0.022, flat: 1.0, n: 10, taper: 0.3, bulge: 0, reg: REG.hairS, sides: 5, v0: 1, v1: 0 });
      }
      for (let i = 0; i < 3; i++) { const p = tailRoot(dQT((i - 1) * 0.3, 3.65), 1.03); chain(J.head, p, [(i - 1) * 0.3, -1, -0.3], 3, 0.06, 0.016, 0.01, REG.hairS, { shape: 'braid', stiff: 0.08 }); }
      break;
    }
    case 'topknot': {
      cap({ k: 1.03 });
      const kp = _HV(0, 0.96, -0.28);
      for (let i = 0; i < 12; i++) { const a = -Math.PI + (i + 0.5) / 12 * TAU; lay(s => [pathDirs([dAT(a, hairlineFn('crop')(a) + 0.02), kp])(s * 0.95), 1.035 + s * 0.008], { w: 0.04, flat: 0.25, n: 5, taper: 1.6, bulge: 0.05 }); }
      blobGeo(g, S(kp.clone().normalize(), 1.28), 0.04, 0.032, 0.05, REG.hair, { segs: 8, rings: 5, amp: 0.1, f1: 3, f2: 2 });
      tie(kp, 0.026, 1.1);
      grow(kp, { dir: [0, 0.4, -1], lift: 0.2, len: 0.12, w: 0.034, bend: [0, -0.5, 0], keep: true, k0: 1.3 });
      break;
    }
    case 'spacebuns': {
      cap({ k: 1.045 });
      bangs({ n: 5, len: 0.08 });
      for (const s of [-1, 1]) {
        const bp = _HV(s * 0.62, 0.74, -0.24);
        for (let i = 0; i < 3; i++) lay(u => [pathDirs([dAT(s * (0.35 + i * 0.7), 0.86 - i * 0.12), bp])(u * 0.9), 1.045], { w: 0.045, flat: 0.28, n: 4, taper: 1.5 });
        blobGeo(g, S(bp.clone().normalize(), 1.3), 0.052, 0.05, 0.05, REG.hair, { segs: 9, rings: 6, amp: 0.13, f1: 4, f2: 3, ph: s });
        const p = tailRoot(_HV(s * 0.8, 0.45, -0.3), 1.08); chain(J.head, p, [s * 0.15, -1, -0.2], 3, 0.065, 0.014, 0.008, REG.hairS, { shape: 'tail', stiff: 0.1 });
      }
      sideLocks({ len: 0.1, w: 0.018 });
      break;
    }
    case 'bob': {
      cap({ k: 1.07 });
      for (let i = 0; i < 14; i++) {
        const a = Math.PI + (i - 6.5) * 0.36; if (Math.abs(Math.abs(a) - Math.PI) > 2.45) continue;
        lay(s => [dAT(a, lerp(0.97, 0.3, s)), 1.07 + Math.pow(s, 1.5) * 0.1], { w: 0.055, flat: 0.32, n: 6, blunt: 0.75, bulge: 0.1, flick: [-Math.sin(a) * 0.012, 0.005, -Math.cos(a) * 0.012] });
      }
      for (let i = 0; i < 6; i++) { const a = (i / 5 - 0.5) * 1.3; lay(s => [dAT(a, lerp(0.99, 0.665, s)), 1.07 + s * 0.04], { w: 0.04, flat: 0.32, n: 4, blunt: 0.85, bulge: 0.05, keep: true }); }
      break;
    }
    case 'hime': {
      cap({ k: 1.065 });
      for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 1.35; lay(s => [dAT(a, lerp(0.99, 0.65, s)), 1.065 + s * 0.04], { w: 0.04, flat: 0.32, n: 4, blunt: 0.9, bulge: 0.05, keep: true }); }
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const a = s * (1.0 + i * 0.32); lay(u => [dAT(a, lerp(0.92, 0.12, u)), 1.07 + u * 0.06], { w: 0.04, flat: 0.32, n: 6, blunt: 0.9, bulge: 0.04, keep: true }); }
      for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.36; lay(s => [dAT(a, lerp(0.97, 0.22, s)), 1.07 + s * 0.06], { w: 0.055, flat: 0.32, n: 6, blunt: 0.9, bulge: 0.08 }); }
      { const p = tailRoot(dAT(Math.PI, 0.3), 1.12); chain(J.head, p, [0, -1, -0.1], 5, 0.09, 0.095, 0.09, REG.hairS, { shape: 'curtain', stiff: 0.05, collide: true, blunt: true }); }
      break;
    }
    case 'wolf': {
      cap({ k: 1.06, jag: 0.01 });
      for (let i = 0; i < 6; i++) { const a = Math.PI + (i - 2.5) * 0.48; grow(dAT(a, 0.86), { dir: [Math.sin(a) * 0.5, 0.45, Math.cos(a) * 0.5 - 0.3], lift: 0.4, len: 0.1, w: 0.046, bend: [0, -0.15, -0.1] }); }
      for (let i = 0; i < 10; i++) { const a = Math.PI + (i - 4.5) * 0.4; grow(dAT(a, 0.55 + (i % 2) * 0.1), { dir: [Math.sin(a) * 0.2, -1, Math.cos(a) * 0.3], lift: 0.15, len: 0.11 + (Math.abs(i - 4.5) < 2 ? 0.05 : 0), w: 0.042, bend: [Math.sin(a) * 0.14, 0.1, Math.cos(a) * 0.14] }); }
      for (let i = 0; i < 5; i++) { const a = Math.PI + (i - 2) * 0.32; grow(dAT(a, 0.28), { dir: [Math.sin(a) * 0.2, -1, -0.25], lift: 0.12, len: 0.13, w: 0.034, bend: [Math.sin(a) * 0.2, 0.1, -0.1], k0: 1.03 }); }
      for (const s of [-1, 1]) { fringe(s * 0.1, 0.97, s * 0.62, 0.6, { w: 0.04, drop: 0.025, dx: s * 0.012 }); fringe(s * 0.35, 0.95, s * 0.95, 0.58, { w: 0.036, drop: 0.02 }); }
      bangs({ n: 2, spread: 0.12, len: 0.1, w: 0.03 });
      for (const s of [-1, 1]) fringe(s * 1.1, 0.82, s * 1.35, 0.38, { w: 0.04, k1: 1.12, drop: 0.03, dx: s * 0.02 });
      break;
    }
    case 'curtains': {
      cap({ k: 1.06 });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) fringe(s * (0.06 + i * 0.12), 0.98, s * (0.75 + i * 0.22), 0.58 - i * 0.04, { w: 0.044 - i * 0.003, k0: 1.06, k1: 1.12, drop: 0.022, dx: s * 0.006, n: 6 });
        fringe(s * 1.15, 0.85, s * 1.35, 0.4, { w: 0.04, k1: 1.1, drop: 0.02 });
      }
      for (let i = 0; i < 8; i++) { const a = Math.PI + (i - 3.5) * 0.42; lay(s => [dAT(a, lerp(0.95, 0.3, s)), 1.06 + s * 0.05], { w: 0.05, flat: 0.32, n: 5, taper: 0.9, bulge: 0.12 }); }
      break;
    }
    case 'messy': { // short bed-head crop: lots of stubby chunks shooting every which way, choppy fringe
      cap({ k: 1.05, jag: 0.009 });
      for (let i = 0; i < 30; i++) {
        const a = i * 2.39996 + rng.range(-0.2, 0.2), t = 0.6 + ((i * 0.618) % 1) * 0.38;   // golden-angle scatter over the skull
        const d = dAT(a, t);
        if (d.z > 0.45 && d.y < 0.88) continue;                 // forehead belongs to the fringe
        const n = N(d), j = () => rng.range(-0.4, 0.4);
        grow(d, { dir: [n.x * 0.3 + j() * 0.7, n.y + 0.6 + rng() * 0.3, n.z + j() - 0.15], lift: 0.5, len: 0.055 + rng() * 0.045, w: 0.034 + rng() * 0.01, bend: [j() * 0.15, -0.06, j() * 0.15], flat: 0.55 + rng() * 0.15 });
      }
      for (let i = 0; i < 6; i++) { // choppy fringe: uneven lengths, crossing directions
        const u = i / 5 * 2 - 1, a0 = u * 0.62, a1 = a0 + rng.range(-0.28, 0.28) + u * 0.1;
        fringe(a0, 0.94, a1, 0.655 + rng() * 0.05 - (Math.abs(u) < 0.5 ? 0.025 : 0), { w: 0.029 + rng() * 0.009, drop: 0.01 + rng() * 0.014, dx: rng.range(-0.01, 0.01), k1: 1.1 + rng() * 0.025 });
      }
      for (const a of [-0.45, 0.1, 0.55]) grow(dAT(a, 0.9), { dir: [Math.sin(a) * 0.5, 1, 0.45], lift: 0.35, len: 0.06 + rng() * 0.02, w: 0.034, bend: [0, -0.15, 0.12], flat: 0.6, keep: true });
      for (const s of [-1, 1]) {
        grow(dAT(s * 1.4, 0.72), { dir: [s * 0.45, -0.3, -0.6], lift: 0.3, len: 0.05, w: 0.034, bend: [0, -0.14, 0], flat: 0.55 });
        grow(dAT(s * 1.18, 0.6), { dir: [s * 0.5, -1, 0.15], lift: 0.2, len: 0.055, w: 0.028, bend: [s * 0.05, 0.05, 0], flat: 0.5, k0: 1.02 });
      }
      for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.42; grow(dAT(a + rng.range(-0.1, 0.1), 0.46 + (i % 2) * 0.07), { dir: [Math.sin(a) * 0.25, -0.35 + rng() * 0.4, Math.cos(a) * 0.8], lift: 0.4, len: 0.055 + rng() * 0.03, w: 0.036, bend: [0, -0.08, 0], flat: 0.55 }); }
      napeLocks(5, 0.06, 0.03);
      break;
    }
    case 'crop': { // shonen crop: spiky volume on top, spikes flaring out over the ears, pointed fringe to the brows, short tapered nape
      cap({ k: 1.06, jag: 0.008, vol: d => Math.max(0, d.y - 0.3) * 0.05 });
      // crown + top: stout spikes radiating up and out
      for (let i = 0; i < 22; i++) {
        const a = i * 2.39996 + rng.range(-0.15, 0.15), t = 0.62 + ((i * 0.618) % 1) * 0.36;
        const d = dAT(a, t);
        if (d.z > 0.5 && d.y < 0.9) continue;                        // forehead belongs to the fringe
        const n = N(d);
        grow(d, { dir: [n.x * 0.6 + rng.range(-0.15, 0.15), n.y + 0.5, n.z * 0.8 - 0.15 + rng.range(-0.2, 0.2)], lift: 0.55, len: 0.055 + rng() * 0.03, w: 0.04 + rng() * 0.008, bend: [n.x * 0.04, -0.05, n.z * 0.05], flat: 0.6 });
      }
      // sides: short tufts above the ears that lie back along the head instead of flaring out
      for (const s of [-1, 1]) for (const [a, t, len] of [[1.25, 0.8, 0.055], [1.55, 0.74, 0.055], [1.85, 0.72, 0.05], [2.2, 0.7, 0.05]]) {
        grow(dAT(s * (a + rng.range(-0.06, 0.06)), t), { dir: [s * 0.35, -0.05 + rng() * 0.15, -0.9], lift: 0.25, len: len * (0.9 + rng() * 0.2), w: 0.04, bend: [0, -0.06, 0], flat: 0.55, k0: 1.03 });
      }
      // fringe: pointed clumps falling to the brows, parted a touch off-centre, outer ones sweeping out
      for (let i = 0; i < 7; i++) {
        const u = i / 6 * 2 - 1, a0 = u * 0.66 + 0.04, side = u >= 0.08 ? 1 : -1;
        const a1 = a0 + side * (0.08 + Math.abs(u) * 0.2) + rng.range(-0.05, 0.05);
        const tEnd = 0.64 + Math.abs(u) * 0.04 + (i % 2) * 0.022 + rng() * 0.012;
        fringe(a0, 0.95, a1, tEnd, { w: 0.036 + (1 - Math.abs(u)) * 0.006, drop: 0.016 + rng() * 0.01, dx: side * 0.006, k1: 1.11, taper: 0.95 });
      }
      // short pointed sideburns in front of the ears
      for (const s of [-1, 1]) fringe(s * 1.12, 0.74, s * 1.22, 0.5, { w: 0.03, drop: 0.012, k1: 1.07 });
      // back: spikes pointing back, then a short tapered nape tucked to the neck
      for (let i = 0; i < 5; i++) { const a = Math.PI + (i - 2) * 0.5; grow(dAT(a + rng.range(-0.08, 0.08), 0.62 + (i % 2) * 0.08), { dir: [Math.sin(a) * 0.5, 0.05 + rng() * 0.2, Math.cos(a) * 0.9], lift: 0.45, len: 0.07 + rng() * 0.02, w: 0.042, bend: [0, -0.12, 0], flat: 0.58 }); }
      for (let i = 0; i < 4; i++) { const a = Math.PI + (i - 1.5) * 0.4; grow(dAT(a, 0.4 + (i % 2) * 0.04), { dir: [Math.sin(a) * 0.2, -1, Math.cos(a) * 0.25], lift: 0.12, len: 0.075 + (i === 1 || i === 2 ? 0.02 : 0), w: 0.034, bend: [0, 0.03, Math.cos(a) * 0.04], flat: 0.5, k0: 1.0 }); }
      break;
    }
    case 'shaggy': { // tall messy spiky dome, top corners flaring up and out, a long jagged fringe over the whole forehead,
      // sideburns in front of the ears, pointed locks behind the ears to the jaw and down the nape
      cap({ k: 1.065, jag: 0.01, vol: d => Math.max(0, d.y - 0.2) * 0.05 + Math.max(0, -d.z) * 0.02 });
      // crown: dense jagged clumps radiating up and out so the dome reads big and choppy
      for (let i = 0; i < 34; i++) {
        const a = i * 2.39996 + rng.range(-0.18, 0.18), t = 0.7 + ((i * 0.618) % 1) * 0.28;
        const d = dAT(a, t);
        if (d.z > 0.4 && d.y < 0.9) continue;                         // forehead belongs to the fringe
        const n = N(d), j = () => rng.range(-0.3, 0.3);
        grow(d, { dir: [n.x * 0.55 + j() * 0.7, n.y + 0.55 + rng() * 0.25, n.z * 0.8 - 0.2 + j()], lift: 0.5, len: 0.055 + rng() * 0.03, w: 0.042 + rng() * 0.01, bend: [n.x * 0.03 + j() * 0.12, -0.07, n.z * 0.05 + j() * 0.15], flat: 0.6, k0: 1.03 });
      }
      // side + back layer: shaggy clumps that hang down and flick out at the tips
      for (let i = 0; i < 12; i++) {
        const s = i % 2 ? 1 : -1, a = s * (1.75 + (i >> 1) * 0.24 + rng.range(-0.05, 0.05)), d = dAT(a, 0.66 + rng() * 0.06), n = N(d);
        grow(d, { dir: [n.x * 0.35, -0.85, n.z * 0.6], lift: 0.25, len: 0.065 + rng() * 0.025, w: 0.044, bend: [n.x * 0.05, 0.05, n.z * 0.08], flat: 0.55 });
      }
      // top corners: spikes that kick up, only a little out, so the head keeps a compact outline
      for (const s of [-1, 1]) for (const [a, t, len, up] of [[0.6, 0.91, 0.085, 1.4], [0.88, 0.87, 0.09, 1.1], [1.16, 0.83, 0.08, 0.8], [1.45, 0.8, 0.065, 0.5]]) {
        grow(dAT(s * (a + rng.range(-0.05, 0.05)), t), { dir: [s * 0.45, up + rng() * 0.15, -0.1 - (a - 0.62) * 0.3], lift: 0.38, len: len * (0.9 + rng() * 0.2), w: 0.046, bend: [0, -0.08, 0], flat: 0.6 });
      }
      // tall spikes over the crown
      for (const a of [-0.4, 0.12, 0.55, Math.PI - 0.45, Math.PI + 0.35]) grow(dAT(a, 0.93), { dir: [Math.sin(a) * 0.35, 1, Math.cos(a) * 0.45], lift: 0.4, len: 0.075 + rng() * 0.025, w: 0.045, bend: [Math.sin(a) * 0.04, -0.1, Math.cos(a) * 0.08], flat: 0.62, keep: true });
      // long jagged fringe: nine pointed locks to the brows, uneven lengths, a long one between the eyes
      for (const [a0, a1, t1, w] of [[-0.8, -1.0, 0.6, 0.034], [-0.6, -0.74, 0.632, 0.038], [-0.42, -0.5, 0.612, 0.04], [-0.24, -0.27, 0.646, 0.04],
        [-0.05, -0.01, 0.592, 0.042], [0.13, 0.21, 0.63, 0.04], [0.31, 0.43, 0.607, 0.04], [0.5, 0.67, 0.64, 0.038], [0.72, 0.94, 0.6, 0.034]]) {
        fringe(a0, 0.95, a1 + rng.range(-0.03, 0.03), t1 + rng() * 0.01, { w, drop: 0.016 + rng() * 0.01, k1: 1.12, taper: 0.95, bulge: 0.3 });
      }
      for (let i = 0; i < 8; i++) { const u = (i + 0.5) / 8 * 2 - 1; fringe(u * 0.72, 0.93, u * 0.8 + rng.range(-0.04, 0.04), 0.665 + rng() * 0.02, { w: 0.03, drop: 0.01, k1: 1.135, taper: 0.9 }); } // shorter top layer: choppy edge
      for (const s of [-1, 1]) {
        fringe(s * 0.94, 0.88, s * 1.1, 0.55, { w: 0.037, drop: 0.014, k1: 1.1, taper: 0.95 });                 // temples covered
        fringe(s * 1.18, 0.76, s * 1.26, 0.41, { w: 0.028, drop: 0.012, k1: 1.06, taper: 0.9 });                 // sideburn in front of the ear
        for (const [a, len, w] of [[2.0, 0.125, 0.036], [2.26, 0.15, 0.04], [2.55, 0.135, 0.04]])                 // behind the ear: pointed locks to the jaw
          grow(dAT(s * a, 0.6), { dir: [s * 0.15, -1, -0.2], lift: 0.15, len: len * (0.9 + rng() * 0.2), w, flat: 0.5, bend: [s * 0.06, 0.02, -0.04], k0: 1.04 });
      }
      // back: layered clumps pointing back and down, then pointed nape locks down the neck
      for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.36; grow(dAT(a + rng.range(-0.06, 0.06), 0.66 + (i % 2) * 0.08), { dir: [Math.sin(a) * 0.55, -0.1 + rng() * 0.25, Math.cos(a) * 0.9], lift: 0.4, len: 0.085 + rng() * 0.03, w: 0.045, bend: [0, -0.1, 0], flat: 0.58 }); }
      for (let i = 0; i < 6; i++) { const a = Math.PI + (i - 2.5) * 0.38; grow(dAT(a, 0.46 + (i % 2) * 0.05), { dir: [Math.sin(a) * 0.25, -1, Math.cos(a) * 0.3], lift: 0.12, len: 0.1 + (i === 2 || i === 3 ? 0.03 : 0) + rng() * 0.02, w: 0.036, bend: [0, 0.02, Math.cos(a) * 0.05], flat: 0.5 }); }
      break;
    }
    case 'fringe': { // short messy crop with a cropped fringe: compact spiky top that hugs the skull, uneven pointed bangs to
      // mid-forehead, close-cut sides with the ears showing, short spikes at the back. Nothing flares past the head.
      const hb = hw === 'headband' || hw === 'bandana';                  // a band sits over the hairline: the fringe hangs out from under it
      cap({ k: 1.055, jag: 0.008, vol: d => Math.max(0, d.y - 0.45) * 0.03 });
      // top: narrow pointed clumps standing up and leaning back; the ones on the sides lie flatter so nothing sticks out like ears
      for (let i = 0; i < 40; i++) {
        const a = i * 2.39996 + rng.range(-0.18, 0.18), t = (hb ? 0.8 : 0.7) + ((i * 0.618) % 1) * (hb ? 0.18 : 0.28);
        const d = dAT(a, t);
        if (d.z > 0.42 && d.y < 0.9) continue;                         // forehead belongs to the fringe
        const n = N(d), j = () => rng.range(-0.2, 0.2), sx = Math.abs(n.x);
        grow(d, { dir: [n.x * 0.12 + j() * 0.5, (n.y + 0.55 + rng() * 0.2) * (1 - sx * 0.5), n.z * 0.6 - 0.35 - sx * 0.3 + j()], lift: 0.42, len: (0.042 + rng() * 0.026) * (1 - sx * 0.35), w: 0.027 + rng() * 0.008, bend: [j() * 0.1, -0.05, -0.04], flat: 0.56, k0: 1.03 });
      }
      for (const a of [-0.35, 0.05, 0.42]) grow(dAT(a, 0.92), { dir: [Math.sin(a) * 0.3, 1, 0.45], lift: 0.4, len: 0.046 + rng() * 0.012, w: 0.034, bend: [0, -0.08, 0.06], flat: 0.58, keep: true });   // front tufts over the fringe
      // cropped fringe: short pointed locks to mid-forehead, uneven, crossing a little
      for (const [a0, a1, t1, w] of [[-0.72, -0.86, 0.69, 0.032], [-0.5, -0.6, 0.675, 0.036], [-0.3, -0.33, 0.69, 0.038], [-0.1, -0.06, 0.668, 0.04],
        [0.1, 0.17, 0.685, 0.04], [0.3, 0.38, 0.672, 0.038], [0.52, 0.64, 0.69, 0.035], [0.74, 0.88, 0.7, 0.032]]) {
        fringe(a0, hb ? 0.78 : 0.95, a1 + rng.range(-0.04, 0.04), t1 + rng() * 0.012 - (hb ? 0.03 : 0), { w, drop: 0.011 + rng() * 0.008, k0: hb ? 1.0 : 1.05, k1: 1.09, taper: 0.95, bulge: 0.28 });   // under a band they start beneath it
      }
      if (hb) for (const a of [-0.42, 0.12, 0.5]) fringe(a, 0.86, a + 0.08 + rng.range(-0.04, 0.04), 0.645 + rng() * 0.015, { w: 0.022, drop: 0.012, k0: 1.1, k1: 1.14, kp: 1, taper: 0.95 });   // a few strands falling over the band
      else for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6 * 2 - 1; fringe(u * 0.66, 0.93, u * 0.72 + rng.range(-0.05, 0.05), 0.71 + rng() * 0.02, { w: 0.03, drop: 0.008, k1: 1.105, taper: 0.9 }); } // choppy top layer
      for (const s of [-1, 1]) {
        fringe(s * 0.95, hb ? 0.77 : 0.86, s * 1.06, 0.6, { w: 0.032, drop: 0.01, k0: hb ? 1.0 : 1.05, k1: 1.07, taper: 0.95 });                  // temple tuft
        fringe(s * 1.2, 0.72, s * 1.26, 0.52, { w: 0.026, drop: 0.006, k1: 1.04, taper: 0.9 });                  // short sideburn
        for (const [a, t] of [[1.5, 0.74], [1.8, 0.7], [2.1, 0.68]])                                               // close sides: laid flat, pointing back
          fringe(s * a, t + 0.08, s * (a + 0.3), t - 0.06, { w: 0.036, drop: 0.006, k0: 1.03, k1: 1.06, taper: 0.9 });
      }
      // back: short spikes pointing back, then a short tapered nape
      for (let i = 0; i < 6; i++) { const a = Math.PI + (i - 2.5) * 0.42; grow(dAT(a + rng.range(-0.06, 0.06), 0.62 + (i % 2) * 0.08), { dir: [Math.sin(a) * 0.35, 0.05 + rng() * 0.2, Math.cos(a) * 0.9], lift: 0.4, len: 0.05 + rng() * 0.02, w: 0.042, bend: [0, -0.08, 0], flat: 0.58 }); }
      for (let i = 0; i < 4; i++) { const a = Math.PI + (i - 1.5) * 0.4; grow(dAT(a, 0.42 + (i % 2) * 0.04), { dir: [Math.sin(a) * 0.2, -1, Math.cos(a) * 0.25], lift: 0.12, len: 0.05 + (i === 1 || i === 2 ? 0.012 : 0), w: 0.034, bend: [0, 0.03, Math.cos(a) * 0.04], flat: 0.5, k0: 1.0 }); }
      break;
    }
    case 'wild': { // big untamed mop: thick jagged clumps bristling out in every direction, spiky bangs to the brows,
      // spiky tufts over the temples with the ears showing, ragged spikes flaring out and down at the back
      cap({ k: 1.075, jag: 0.012, vol: d => Math.max(0, d.y - 0.2) * 0.04 + Math.max(0, -d.z) * 0.03 + Math.abs(d.x) * Math.max(0, d.y) * 0.03 });
      // crown, sides and back: a dense layer of clumps radiating OUT from the skull, tips flicking every which way
      for (let i = 0; i < 56; i++) {
        const a = i * 2.39996 + rng.range(-0.2, 0.2), t = 0.5 + ((i * 0.618) % 1) * 0.48;
        const d = dAT(a, t);
        if (d.z > 0.34 && d.y < 0.9) continue;                         // forehead belongs to the bangs
        if (Math.abs(d.x) > 0.78 && d.y < 0.42 && d.z > -0.3) continue; // keep the ears clear
        const n = N(d), j = () => rng.range(-0.35, 0.35);
        grow(d, { dir: [n.x * 1.15 + j() * 0.5, n.y * 0.5 + 0.08 + rng() * 0.18, n.z * 0.95 - 0.06 + j() * 0.5], lift: 0.5, len: 0.075 + rng() * 0.045, w: 0.042 + rng() * 0.012,
          bend: [j() * 0.16, -0.08 + j() * 0.1, j() * 0.16], flat: 0.55, k0: 1.04 });
      }
      // a second, shorter layer so the mop reads thick and choppy rather than a ring of spikes
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996 + 1.1, t = 0.62 + ((i * 0.618) % 1) * 0.34, d = dAT(a, t);
        if (d.z > 0.3 && d.y < 0.92) continue;
        const n = N(d), j = () => rng.range(-0.3, 0.3);
        grow(d, { dir: [n.x * 0.9 + j() * 0.6, n.y * 0.6 + 0.12, n.z * 0.8 + j() * 0.6], lift: 0.5, len: 0.05 + rng() * 0.025, w: 0.038, bend: [j() * 0.12, -0.05, j() * 0.12], flat: 0.58, k0: 1.05 });
      }
      // tall spikes standing up out of the crown
      for (const a of [-0.5, 0.3, Math.PI - 0.5, Math.PI + 0.45]) grow(dAT(a + rng.range(-0.08, 0.08), 0.88 + rng() * 0.05), { dir: [Math.sin(a) * 0.7, 0.8, Math.cos(a) * 0.5], lift: 0.4, len: 0.06 + rng() * 0.02, w: 0.046, bend: [Math.sin(a) * 0.06, -0.1, Math.cos(a) * 0.06], flat: 0.6, keep: true });
      // spiky bangs: pointed locks over the whole forehead to the brows, a longer one dipping between the eyes, tips kicking out
      for (const [a0, a1, t1, w] of [[-0.82, -1.04, 0.66, 0.036], [-0.62, -0.78, 0.69, 0.04], [-0.42, -0.5, 0.665, 0.042], [-0.22, -0.26, 0.695, 0.042],
        [-0.04, 0.02, 0.645, 0.044], [0.15, 0.24, 0.69, 0.042], [0.34, 0.46, 0.665, 0.042], [0.54, 0.7, 0.695, 0.04], [0.76, 0.98, 0.66, 0.036]]) {
        fringe(a0, 0.95, a1 + rng.range(-0.03, 0.03), t1 + rng() * 0.012, { w, drop: 0.014 + rng() * 0.01, dx: Math.sign(a1) * 0.006, k1: 1.13, taper: 0.95, bulge: 0.32 });
      }
      for (let i = 0; i < 8; i++) { const u = (i + 0.5) / 8 * 2 - 1; fringe(u * 0.74, 0.93, u * 0.84 + rng.range(-0.05, 0.05), 0.72 + rng() * 0.025, { w: 0.032, drop: 0.012, k1: 1.15, taper: 0.9 }); } // choppy top layer
      for (const s of [-1, 1]) {
        fringe(s * 0.96, 0.88, s * 1.12, 0.63, { w: 0.04, drop: 0.016, dx: s * 0.014, k1: 1.12, taper: 0.95 });          // temple spikes flaring out
        fringe(s * 1.14, 0.78, s * 1.2, 0.55, { w: 0.026, drop: 0.01, dx: s * 0.006, k1: 1.07, taper: 0.9 });            // short sideburn in front of the ear, ear left showing
        for (const [a, t, len] of [[1.15, 0.74, 0.07], [1.55, 0.72, 0.075], [1.95, 0.66, 0.08]])                         // side spikes over the ear, pointing out and back
          grow(dAT(s * a, t), { dir: [s * 0.9, 0.15 + rng() * 0.2, -0.35 - (a - 1.15) * 0.4], lift: 0.45, len: len * (0.9 + rng() * 0.25), w: 0.044, bend: [0, -0.07, 0], flat: 0.56 });
      }
      // back and nape: ragged spikes flaring out and down
      for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.36; grow(dAT(a + rng.range(-0.06, 0.06), 0.4 + (i % 3) * 0.08), { dir: [Math.sin(a) * 0.6, -0.35 + rng() * 0.3, Math.cos(a) * 0.9], lift: 0.4, len: 0.07 + rng() * 0.03, w: 0.044, bend: [Math.sin(a) * 0.04, -0.06, 0], flat: 0.56 }); }
      for (let i = 0; i < 5; i++) { const a = Math.PI + (i - 2) * 0.42; grow(dAT(a, 0.32 + (i % 2) * 0.04), { dir: [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.4], lift: 0.15, len: 0.055 + rng() * 0.02, w: 0.036, bend: [Math.sin(a) * 0.05, 0.03, Math.cos(a) * 0.05], flat: 0.5, k0: 1.0 }); }
      break;
    }
    case 'tousled': { // messy mop (Braxton's sprite): a full rounded dome of chunky clumps with ragged tips all round, choppy bangs to the
      // brows with a couple of points dipping lower, clumps hanging over the temples and flicking out, the back rounding down over the nape.
      // Chunky pieces and no tall spikes: the outline reads as one puffy, ragged shape.
      const hb = hw === 'headband' || hw === 'bandana';
      cap({ k: 1.075, jag: 0.016, vol: d => Math.max(0, d.y - 0.15) * 0.05 + Math.max(0, -d.z) * Math.max(0, d.y + 0.3) * 0.025 + Math.abs(d.x) * Math.max(0, d.y - 0.2) * 0.04 });
      // dome: chunky clumps leaning out more than up, so the top stays round instead of spiking
      for (let i = 0; i < 44; i++) {
        const a = i * 2.39996 + rng.range(-0.16, 0.16), t = (hb ? 0.8 : 0.64) + ((i * 0.618034) % 1) * (hb ? 0.18 : 0.34);
        const d = dAT(a, t);
        if (d.z > 0.42 && d.y < 0.9) continue;                         // the forehead belongs to the bangs
        const n = N(d), j = () => rng.range(-0.28, 0.28), sx = Math.abs(n.x);
        grow(d, { dir: [n.x * 1.05 + j() * 0.6, n.y * 0.42 + 0.1 - sx * 0.15, n.z * 0.95 - 0.12 + j() * 0.7], lift: 0.5, len: 0.04 + rng() * 0.02, w: 0.044 + rng() * 0.01,
          bend: [n.x * 0.03 + j() * 0.1, -0.08, n.z * 0.03 + j() * 0.1], flat: 0.6, k0: 1.03 });
      }
      // two small cowlicks poking up out of the crown
      for (const [a, t] of [[-0.35, 0.97], [0.45, 0.95]]) grow(dAT(a, t), { dir: [Math.sin(a) * 0.3, 1, -0.25], lift: 0.35, len: 0.036, w: 0.03, bend: [0, -0.05, -0.04], flat: 0.58, keep: true });
      // strands on top falling forward toward the face behind the bangs
      for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6 * 2 - 1; fringe(u * 0.7, 0.97, u * 0.8 + rng.range(-0.08, 0.08), 0.75 + rng() * 0.03, { w: 0.034, drop: 0.01, k0: 1.06, k1: 1.12, taper: 0.9, bulge: 0.3 }); }
      // choppy bangs over the whole forehead to the brows; two longer points dip over the eyes
      for (const [a0, a1, t1, w] of [[-0.88, -1.0, 0.685, 0.034], [-0.66, -0.74, 0.67, 0.04], [-0.44, -0.48, 0.645, 0.042], [-0.22, -0.22, 0.68, 0.042],
        [0.0, 0.03, 0.665, 0.044], [0.22, 0.28, 0.68, 0.042], [0.44, 0.52, 0.65, 0.04], [0.66, 0.76, 0.675, 0.038], [0.88, 1.0, 0.69, 0.032]]) {
        fringe(a0, hb ? 0.78 : 0.95, a1 + rng.range(-0.04, 0.04), t1 + rng() * 0.01 - (hb ? 0.015 : 0), { w, drop: 0.01 + rng() * 0.008, dx: (rng() - 0.5) * 0.01, k0: hb ? 1.0 : 1.06, k1: 1.12, taper: 0.95, bulge: 0.36 });
      }
      for (const a of [-0.78, -0.55, -0.33, -0.11, 0.11, 0.33, 0.55, 0.78])                                              // under-layer so no forehead shows between the points
        fringe(a, hb ? 0.76 : 0.88, a + rng.range(-0.04, 0.04), 0.695 + rng() * 0.012, { w: 0.05, drop: 0.004, k0: hb ? 0.99 : 1.03, k1: 1.07, taper: 0.8, bulge: 0.3 });
      for (const s of [-1, 1]) {
        // sides: clumps hanging over the temples to the top of the ear, the front ones flicking out
        for (const [a, t, len, out] of [[1.0, 0.76, 0.046, 0.45], [1.25, 0.74, 0.05, 0.38], [1.52, 0.72, 0.05, 0.32], [1.82, 0.7, 0.05, 0.3], [2.12, 0.68, 0.05, 0.3]]) {
          const d = dAT(s * (a + rng.range(-0.05, 0.05)), t), n = N(d);
          grow(d, { dir: [n.x * out + s * 0.15, -0.8, n.z * 0.45 - 0.1], lift: 0.28, len: len * (0.9 + rng() * 0.2), w: 0.044, bend: [n.x * 0.06, 0.06, n.z * 0.04], flat: 0.56, k0: 1.03 });
        }
        fringe(s * 1.12, 0.8, s * 1.2, 0.57, { w: 0.028, drop: 0.008, k0: 1.04, k1: 1.06, taper: 0.9 });               // sideburn in front of the ear
      }
      // back: clumps hanging down and flicking out, then the nape
      for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.38, d = dAT(a + rng.range(-0.05, 0.05), 0.62 + (i % 2) * 0.05), n = N(d); grow(d, { dir: [n.x * 0.4, -0.85, n.z * 0.55], lift: 0.25, len: 0.06 + rng() * 0.02, w: 0.046, bend: [n.x * 0.05, 0.05, n.z * 0.07], flat: 0.55, k0: 1.03 }); }
      for (let i = 0; i < 6; i++) { const a = Math.PI + (i - 2.5) * 0.4; grow(dAT(a, 0.4 + (i % 2) * 0.05), { dir: [Math.sin(a) * 0.3, -1, Math.cos(a) * 0.35], lift: 0.18, len: 0.045 + rng() * 0.012, w: 0.04, bend: [Math.sin(a) * 0.03, 0.03, Math.cos(a) * 0.05], flat: 0.5, k0: 1.02 }); }
      break;
    }
    case 'hightop': { // hi-top fade: faded sides, a tall flat-topped block of tight coils standing straight up
      cap({ k: 1.02 });
      if (!lucha && !hat && !hood) {
        const rx = HD.rx, rzF = HD.rzF, rzB = HD.rzB, ry = HD.ry;
        const rs = ringStack([
          { y: 0, rx: rx * 0.86, rz: rzF * 0.84, rzb: rzB * 0.86 },
          { y: ry * 0.22, rx: rx * 0.98, rz: rzF * 0.98, rzb: rzB * 0.96 },
          { y: ry * 0.7, rx: rx * 1.0, rz: rzF * 1.0, rzb: rzB * 0.97 },
          { y: ry * 1.1, rx: rx * 1.01, rz: rzF * 1.01, rzb: rzB * 0.97 },
          { y: ry * 1.22, rx: rx * 0.98, rz: rzF * 0.97, rzb: rzB * 0.93 },
          { y: ry * 1.27, rx: rx * 0.8, rz: rzF * 0.78, rzb: rzB * 0.75 },
        ], 14, REG.hair, { capEnd: true });
        g.merge(rs, new THREE.Matrix4().makeTranslation(0, HD.cy + ry * 0.5, HD.z - 0.004));
      }
      break;
    }
    case 'sidepart': { // neat short side part: hair combed from a part over one eye across the crown, short tapered sides
      cap({ k: 1.04 });
      const pa = 0.55;                                              // part line, over the left eye
      for (let i = 0; i < 10; i++) {                                // top: combed across from the part to the far side, in separate locks
        const f = i / 9, t0 = lerp(0.8, 0.99, f), a1 = -1.05 - f * 1.7 + rng.range(-0.06, 0.06), t1 = 0.7 - f * 0.07, lift = 0.04 * (1 - f * 0.55) + rng.range(-0.006, 0.006);
        lay(s => [pathDirs([dAT(pa, t0), dAT(-0.3 - f * 1.25, 0.93 - f * 0.06), dAT(a1, t1)])(s), 1.045 + lift * Math.sin(Math.PI * Math.min(1, s * 1.4))], { w: 0.04, flat: 0.32, n: 8, taper: 1.15, bulge: 0.14, keep: i === 0, flick: [-0.006, 0.004, -0.004] });
      }
      fringe(pa - 0.08, 0.84, -0.55, 0.74, { w: 0.05, k0: 1.06, k1: 1.13, drop: 0.012, dx: -0.01, n: 6 });       // swoop over the forehead
      fringe(pa - 0.2, 0.82, -0.2, 0.7, { w: 0.032, k0: 1.06, k1: 1.11, drop: 0.016, dx: -0.006 });               // stray lock
      for (let i = 0; i < 3; i++) lay(s => [dAT(lerp(pa + 0.12 + i * 0.2, 1.35 + i * 0.25, s), lerp(0.86, 0.66, s)), 1.04 + s * 0.006], { w: 0.042, flat: 0.3, n: 5, taper: 1.1, bulge: 0.08 }); // short side under the part
      for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.36; lay(s => [dAT(a, lerp(0.95, 0.3, s)), 1.04 + s * 0.012 - s * s * 0.02], { w: 0.05, flat: 0.3, n: 5, taper: 1.0, bulge: 0.08 }); } // tapered back
      break;
    }
    case 'pixie': { // pixie cut: long side-swept bangs over one brow, wispy locks in front of the ears, short layered back
      cap({ k: 1.05 });
      for (let i = 0; i < 6; i++) fringe(0.75 - i * 0.16, 0.98, -0.35 - i * 0.16, 0.62 + i * 0.008, { w: 0.044 - i * 0.002, k0: 1.05, k1: 1.11, drop: 0.016, dx: -0.012, n: 6 });
      fringe(-0.2, 0.9, -0.85, 0.57, { w: 0.036, k1: 1.1, drop: 0.022, dx: -0.01 });            // long wisp over the far brow
      for (const s of [-1, 1]) { fringe(s * 1.08, 0.82, s * 1.2, 0.5, { w: 0.03, k1: 1.07, drop: 0.016, dx: s * 0.006 }); fringe(s * 1.3, 0.76, s * 1.45, 0.52, { w: 0.026, k1: 1.06, drop: 0.012 }); }
      for (let i = 0; i < 6; i++) { const a = Math.PI + (i - 2.5) * 0.48; grow(dAT(a, 0.82), { dir: [Math.sin(a) * 0.5, 0.2, Math.cos(a) * 0.8], lift: 0.35, len: 0.07, w: 0.046, bend: [0, -0.12, 0], flat: 0.5 }); }
      for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.38; lay(s => [dAT(a, lerp(0.72, 0.34 + (i % 2) * 0.04, s)), 1.05 + s * 0.02], { w: 0.04, flat: 0.32, n: 4, taper: 0.9, bulge: 0.14, flick: [0, 0.004, -Math.cos(a) * -0.006] }); }
      break;
    }
    case 'sidetail': { // side ponytail: everything gathered to a high tie over one ear, the tail hangs over the shoulder
      cap({ k: 1.05 });
      const tp = _HV(0.8, 0.45, -0.38);
      for (let i = 0; i < 9; i++) { const a = -Math.PI + (i + 0.5) / 9 * TAU; if (a > 0.9 && a < 2.3) continue; lay(s => [pathDirs([dAT(a, hairlineFn('std')(a) + 0.03), tp])(s * 0.92), 1.05 + s * 0.012], { w: 0.05, flat: 0.28, n: 6, taper: 1.6, bulge: 0.1 }); }
      tie(tp, 0.03, 1.1);
      { const p = tailRoot(tp, 1.12); chain(J.head, p, [0.45, -1, -0.15], 5, 0.07, 0.04, 0.012, REG.hairS, { shape: 'tail', stiff: 0.08, collide: true }); }
      bangs({ n: 5, spread: 0.55, len: 0.08, part: 0.4, sweep: -0.12 });
      fringe(-1.08, 0.82, -1.22, 0.42, { w: 0.022, k1: 1.08, drop: 0.03, dx: -0.006 });          // loose strand on the far side
      break;
    }
    case 'twists': { // short sponge twists: rounded coils standing up and out all over the head
      cap({ k: 1.04 });
      for (let i = 0; i < 96; i++) {
        const a = (i * 2.39996) % TAU - Math.PI, hl = hairlineFn('crop')(a) + 0.03, t = hl + (1 - Math.pow((i + 0.5) / 96, 1.3)) * (0.985 - hl); // fibonacci spread
        const d = dAT(a, t), n = N(d);
        grow(d, { dir: [n.x * 0.9 + rng.range(-0.2, 0.2), n.y + 0.3, n.z * 0.9 + rng.range(-0.2, 0.2)], lift: 0.6, len: 0.032 + rng() * 0.016, w: 0.0125 + rng() * 0.003, sides: 5, flat: 1, n: 3, blunt: 0.8, bulge: 0.2, bend: [0, -0.015, 0], k0: 1.03 });
      }
      break;
    }
    case 'demonmane': { // Zoraku's mane, laid out off the sprite: a wide, flat-topped mass parted down the middle. Every feather fans up and out
      // from the part, so the front reads as nested V's with their points on the part; at the sides they turn level and stack in rows past the
      // ears, the top corners kick up and out, a wing sticks out level with the eyes, and below it a hook curls down past each cheek to the mouth.
      // Pointed bangs fan out from the bottom of the part over the brows, with a peak of forehead between the middle two; a knot is tied at the back.
      cap({ k: 1.06, jag: 0.008 });
      if (lucha) break;
      // the sprite's own grid: W = half the face's width at the eyes, x across from the middle, y up from the eye line (down to the chin is 1.6 W)
      const wx = x => x * 1.06, wy = y => 0.15 + y * (y > 0 ? 0.7 : 0.63), W3 = (x, y, z) => [wx(x), wy(y), z], WP = (x, y, z) => HP2(wx(x), wy(y), z);
      const MC = HP2(0, 0.86, -0.3), NX = 2.9;
      const AX = 1.47 * HD.rx, AYT = 0.64 * HD.ry, AYB = 0.98 * HD.ry, AZF = 1.0 * HD.rzF + 0.3 * HD.rzB, AZB = 1.42 * HD.rzB;
      const { MS, MN, DIR, shell, mlock } = massKit(MC, NX, d => [AX, d.y > 0 ? AYT : AYB, d.z > 0 ? AZF * (1 - 0.22 * Math.max(0, d.y)) : AZB]);
      const inFace = p => { const hx = Math.abs(p.x) / HD.rx, hy = (p.y - HD.cy) / HD.ry, hz = (p.z - HD.z) / HD.rzF; return hz > 0.1 && hy < 0.42 && hx < 1.06; };
      shell([-1.25, -1.0, -0.78, -0.56, -0.36, -0.16, 0.04, 0.26, 0.5, 0.76, 1.02, 1.26, 1.45], 32, inFace);
      const jit = () => rng.range(-0.025, 0.025), FE = { flare: 0.3, from: 0.6, lift: 0.035, bulge: 0.25, taper: 0.7, n: 12 };
      const feather = (P, o) => mlock(P, Object.assign({}, FE, o));
      /** a broad blade swept from R through C to a point at T, its flat side to the front (tilted out to side s) so it reads wide from the front */
      const gB = new GB();   // the bangs: their own mesh with a fine outline, so the thick one doesn't swallow thin points over the face
      const blade = (R, C, T, w, sd, tilt = 0.25, radial = 0, G = g) => {
        const n = 10, pts = [], ups = [], ws = [];
        for (let i = 0; i <= n; i++) {
          const u = i / n, a0 = (1 - u) * (1 - u), b0 = 2 * u * (1 - u), c0 = u * u;
          pts.push(_HV(R.x * a0 + C.x * b0 + T.x * c0, R.y * a0 + C.y * b0 + T.y * c0, R.z * a0 + C.z * b0 + T.z * c0));
          const p = pts[i], rd = _HV(p.x / HD.rx, (p.y - HD.cy) / HD.ry, (p.z - HD.z) / HD.rzF).normalize();   // radial: lies along the head
          ups.push(_HV(sd * tilt, 0.1, 1).normalize().lerp(rd, radial).normalize()); ws.push(i === n ? 0 : w * prof(u, { bulge: 0.45, taper: 1.0 }));
        }
        sweepLock(G, pts, ups, ws, { sides: 4, flat: 0.3 });
      };
      for (const s of [-1, 1]) {
        // the back rows first, so the front lies over them: level rows stacked down the side of the mass behind the ear, and tufts along the top
        for (const [y, w] of [[1.95, 0.036], [1.62, 0.04], [1.3, 0.04], [0.98, 0.04], [0.66, 0.038]]) {
          feather([W3(s * 0.9, y - 0.12, -0.8), W3(s * 1.45, y - 0.04, -0.75), W3(s * 1.9, y + jit(), -0.6)], { w, from: 0.45 });
          feather([W3(s * 0.95, y - 0.2, -0.3), W3(s * 1.5, y - 0.1, -0.32), W3(s * 1.95, y - 0.06 + jit(), -0.3)], { w, from: 0.45 });
          feather([W3(s * 0.7, y - 0.05, -1.5), W3(s * 1.2, y, -1.45), W3(s * 1.7, y + 0.04 + jit(), -1.3)], { w, from: 0.45, flare: 0.26 });
        }
        for (const x of [0.06, 0.25, 0.65, 1.05, 1.42]) feather([W3(s * x * 0.8, 1.9, -0.6), W3(s * x, 2.2 + jit(), -0.45)], { w: 0.032, flare: 0.24, from: 0.3, n: 7 });
        feather([W3(s * 0.03, 1.96, 1.0), W3(s * 0.06, 2.12, 0.6), W3(s * 0.1, 2.24 + jit(), 0.2)], { w: 0.026, flare: 0.3, from: 0.4, n: 8 });   // the part's top end
        // the sides: rows of feathers pointing straight out past the ears, their roots tucked under the V's
        for (const [y, w, up] of [[1.5, 0.042, 0.012], [1.22, 0.044, 0.006], [0.94, 0.044, 0], [0.68, 0.042, -0.004]])
          feather([W3(s * 0.95, y - 0.16, 0.65), W3(s * 1.5, y - 0.04, 0.2), W3(s * 1.95, y + jit(), -0.1)], { w, from: 0.5, out: [s * 0.006, up] });
        // the wing: one big feather sticking out level with the brow, and the edge tucked back in under it
        feather([W3(s * 1.0, 0.3, 0.6), W3(s * 1.55, 0.4, 0.25), W3(s * 2.05, 0.46, -0.05)], { w: 0.048, from: 0.5, flare: 0.34, out: [s * 0.01, 0.006] });
        feather([W3(s * 1.0, 0.1, 0.55), W3(s * 1.4, 0.04, 0.3), W3(s * 1.72, -0.04 + jit(), 0.1)], { w: 0.04, from: 0.45, flare: 0.22 });
        // the front: feathers fanning up and out from the part, low on the part reaching the side, high on it reaching the top
        const outerLeaves = [], innerLeaves = [];
        for (const [ry0, tx, ty, tz, w] of [[0.6, 1.98, 1.1, 0.0, 0.03], [0.64, 1.97, 1.32, 0.05, 0.03], [0.7, 1.94, 1.56, 0.08, 0.031], [0.78, 1.86, 1.78, 0.1, 0.031],
          [0.88, 1.7, 1.96, 0.12, 0.031], [1.0, 1.5, 2.08, 0.12, 0.031], [1.14, 1.28, 2.16, 0.1, 0.03], [1.3, 1.04, 2.2, 0.1, 0.03], [1.48, 0.78, 2.22, 0.08, 0.029],
          [1.66, 0.52, 2.22, 0.06, 0.028], [1.86, 0.26, 2.22, 0.03, 0.026]]) {
          // each ray is two leaves laid like shingles: the outer one out to the edge first, then the inner one from the part over its root
          const A = [0.035, ry0, 1.3], Tt = [tx, ty + jit(), tz], Mm = [tx * 0.42, ry0 + (ty - ry0) * 0.58, 1.1], Cc = Mm.map((m, k) => 2 * m - (A[k] + Tt[k]) / 2);
          const B = t => A.map((a0, k) => (1 - t) * (1 - t) * a0 + 2 * t * (1 - t) * Cc[k] + t * t * Tt[k]), at = t => { const b = B(t); return W3(s * b[0], b[1], b[2]); };
          outerLeaves.push(() => feather([at(0.4), at(0.7), at(1)], { w, lift: 0.04, from: 0.5 }));
          innerLeaves.push(() => feather([at(0), at(0.3), at(0.62)], { w: w * 1.1, lift: 0.1, flare: 0, root: 0.45, taper: 0.8 }));
        }
        for (const f of outerLeaves) f();
        for (const f of innerLeaves.reverse()) f();   // the low ones (nearest the bangs) on top
        // the hooks: broad curved blades from beside the cheek, under the wing, sweeping down into a point at mouth level; a second one behind it
        blade(WP(s * 1.3, -0.08, -0.2), WP(s * 1.62, -0.4, -0.25), WP(s * 1.62, -0.95, -0.35), 0.03, s);
        blade(WP(s * 1.14, -0.16, 0.34), WP(s * 1.26, -0.62, 0.3), WP(s * 1.45, -1.15, 0.22), 0.036, s);
        qlockS(WP(s * 0.93, 0.06, 0.6), WP(s * 1.0, -0.38, 0.64), WP(s * 0.9, -0.66, 0.5), 0.026);          // a lock down the side of the face to the jaw
        // the bangs, fanning out from the bottom of the part: long points over the eyes, shorter ones out to the temples, forehead peaking between
        const fz = (x, y, k) => k * Math.sqrt(Math.max(0.05, 1 - x * x - y * y));
        // (a window is left over each eye so his eyes still burn through)
        for (const [rx0, ry0, cx, cy, tx, ty, w] of [[0.84, 0.44, 0.98, 0.34, 1.04, 0.19, 0.012], [0.66, 0.5, 0.84, 0.28, 0.9, 0.05, 0.014], [0.48, 0.55, 0.66, 0.2, 0.72, -0.13, 0.014],
          [0.3, 0.58, 0.42, 0.34, 0.47, 0.13, 0.012], [0.08, 0.62, 0.25, 0.14, 0.24, -0.38, 0.0125]]) {   // inner ones last, on top
          const X = wx(tx + jit() * 0.3), Y = wy(ty), mx = wx(cx), my = wy(cy), out = clamp((tx - 0.4) / 0.6, 0, 1);
          blade(MS(DIR(s * wx(rx0), wy(ry0), 1.3), 1.02), HP2(s * mx, my, fz(mx, my, 1.22 + out * 0.1)), HP2(s * X, Y, fz(X, Y, 1.12 + out * 0.14)), w, s, 0.35 + out * 0.2, out * 0.25, gB);
        }
      }
      // the back: feathers from the crown falling down the back of the mass and flaring out below it
      for (let j = 0; j < 9; j++) { const x = (j - 4) / 4; feather([[x * 0.3, 1.5, -1.2], [x * 0.95, 0.7, -2.0], [x * 1.2, -0.45, -1.6]], { w: 0.04, flare: 0.3, from: 0.6, lift: 0.04, drop: 0.03, n: 10 }); }
      napeLocks(6, 0.075, 0.042);
      { const kd = DIR(0, 0.7, -2); backKnot(MS(kd, 1.05), MN(kd)); }
      if (gB.i.length) { const mb = add(J.head, gB.build(), { noOutline: true }); mb.add(new THREE.Mesh(mb.geometry, fineOutlineMat())); }
      break;
    }
    case 'risingmane': { // a towering mane of thick spikes that rise off the hairline like a blue flame: straight up over the forehead, fanning
      // out wider as they climb, the outer ones licking up and out at the sides, rows of them flaring out past the ears, the lowest sweeping
      // back and down behind the jaw. The forehead stays bare; the back of it is gathered into a knot at the nape.
      cap({ k: 1.06, jag: 0.006 });
      if (lucha) break;
      // the mass under the spikes: an egg standing on the skull, leaning back a little, wider at the top than where it sits on the head
      const MC = HP2(0, 1.15, -0.3), NX = 2.4;
      const { MS, MN, DIR, shell, mlock } = massKit(MC, NX, d => [HD.rx * 1.3 * (1 + 0.14 * d.y), (d.y > 0 ? 1.0 : 0.86) * HD.ry, d.z > 0 ? HD.rzF * 1.12 * (1 - 0.3 * Math.max(0, d.y)) : HD.rzB * 1.3]);
      const inFace = p => { const hx = Math.abs(p.x) / HD.rx, hy = (p.y - HD.cy) / HD.ry, hz = (p.z - HD.z) / HD.rzF; return hz > 0.1 && hy < 0.72 && hx < 1.08; };
      shell([-1.2, -0.95, -0.72, -0.5, -0.28, -0.06, 0.16, 0.4, 0.66, 0.92, 1.2, 1.42], 30, inFace, 0.04);
      const jit = () => rng.range(-0.025, 0.025), SP = { flat: 0.4, bulge: 0.1, taper: 1.0, lift: 0.04, n: 10 };
      const spike = (P, o) => mlock(P, Object.assign({}, SP, o));
      /** a free flame spike swept from R through C to a point at T (head units), its broad side turned to the front */
      const flame = (R, C, T, w, zf = 0) => {
        const r = HP2(...R), c = HP2(...C), t = HP2(...T), D = t.clone().sub(r).normalize(), A = _HV(-D.y, D.x, zf).normalize(), n = 9, pts = [], ups = [], ws = [];
        for (let i = 0; i <= n; i++) {
          const u = i / n, a0 = (1 - u) * (1 - u), b0 = 2 * u * (1 - u), c0 = u * u;
          pts.push(_HV(r.x * a0 + c.x * b0 + t.x * c0, r.y * a0 + c.y * b0 + t.y * c0, r.z * a0 + c.z * b0 + t.z * c0)); ups.push(_HV(0, 0, 1)); ws.push(i === n ? 0 : w * prof(u, { bulge: 0.12, taper: 1.15 }));
        }
        sweepLock(g, pts, ups, ws, { sides: 4, flat: 0.42, across: A });
      };
      // the back: a row of broad spikes up the back of the mass and over the top, leaning back (laid first, the front rows lie over them)
      for (let j = 0; j < 7; j++) { const x = (j - 3) / 3; spike([[x * 0.85, 0.6, -1.4], [x * 1.05, 1.45, -1.2], [x * 1.3, 2.1 + jit(), -0.75]], { w: 0.07, flare: 0.44, from: 0.5, out: [x * 0.08, 0.12, -0.04], face: 0.4 }); }
      // the crown: spikes standing straight up out of the top
      for (const x of [-1, 0, 1]) spike([[x * 0.5, 1.85, 0.1], [x * 0.7, 2.15, -0.35]], { w: 0.066, flare: 0.4, from: 0.3, n: 8, out: [x * 0.03, 0.15] });
      for (const s of [-1, 1]) {
        // the sides: a ring of big flames round the face, from behind the ears, the upper ones licking up and out, the middle straight out past
        // the ears (the widest part of the whole mane), the lower ones out and down to the jaw
        flame([s * 0.95, 1.15, -0.2], [s * 1.5, 1.65, -0.35], [s * 1.9, 2.25 + jit(), -0.4], 0.07);
        flame([s * 1.0, 0.9, -0.15], [s * 1.75, 1.25, -0.25], [s * 2.35, 1.6 + jit(), -0.3], 0.074);
        flame([s * 1.0, 0.62, -0.15], [s * 1.85, 0.82, -0.25], [s * 2.65, 0.92 + jit(), -0.3], 0.076);
        flame([s * 1.0, 0.35, -0.25], [s * 1.9, 0.4, -0.35], [s * 2.75, 0.26 + jit(), -0.4], 0.074);
        flame([s * 0.98, 0.1, -0.35], [s * 1.8, 0.0, -0.45], [s * 2.55, -0.38 + jit(), -0.5], 0.07);
        flame([s * 0.92, -0.08, -0.5], [s * 1.55, -0.32, -0.6], [s * 2.1, -0.88 + jit(), -0.65], 0.064);
        flame([s * 0.8, -0.15, -0.8], [s * 1.2, -0.5, -0.95], [s * 1.5, -1.05, -1.0], 0.056);
        // the front, second row (under the first): shorter spikes filling between the big ones
        spike([[s * 0.32, 0.92, 1.3], [s * 0.42, 1.4, 1.05], [s * 0.52, 1.92, 0.6]], { w: 0.06, root: 0.5, flare: 0.32, from: 0.5, out: [s * 0.02, 0.08], face: 0.4 });
        spike([[s * 0.78, 0.82, 1.05], [s * 1.02, 1.25, 0.75], [s * 1.3, 1.75, 0.35]], { w: 0.058, root: 0.5, flare: 0.38, from: 0.45, out: [s * 0.07, 0.06], face: 0.6 });
        // the front: from the hairline straight up in a tall bundle, the middle pair the tallest, the outer ones leaning out
        spike([[s * 0.12, 0.92, 1.3], [s * 0.15, 1.62, 0.9], [s * 0.18, 2.3, 0.2]], { w: 0.07, root: 0.42, flare: 0.4, from: 0.55, out: [s * 0.005, 0.16, -0.02], face: 0.4 });
        spike([[s * 0.5, 0.92, 1.18], [s * 0.62, 1.58, 0.78], [s * (0.75 + jit()), 2.15, 0.1]], { w: 0.068, root: 0.45, flare: 0.44, from: 0.5, out: [s * 0.03, 0.13], face: 0.5 });
        spike([[s * 0.88, 0.76, 0.9], [s * 1.15, 1.25, 0.5], [s * 1.45, 1.85 + jit(), 0.0]], { w: 0.064, root: 0.5, flare: 0.46, from: 0.45, out: [s * 0.1, 0.1], face: 0.65 });
        // the hairline sweeps down from the temples into a peak in the middle of the forehead
        lay(t => [dAT(s * lerp(0.6, 0.07, t), lerp(0.84, 0.75, t)), 1.05], { w: 0.03, flat: 0.25, n: 5, taper: 0.9, bulge: 0.2, keep: true });
      }
      lay(t => [dAT(0, lerp(0.86, 0.715, t)), 1.055 - 0.01 * t], { w: 0.04, flat: 0.25, n: 5, taper: 0.9, bulge: 0.25, keep: true });   // the widow's peak
      napeLocks(6, 0.06, 0.04);
      // the knot at the nape, under the spikes
      { const kd = DIR(0, 0.3, -2); backKnot(MS(kd, 1.04), MN(kd), 0.9); }
      break;
    }
    default: cap({ k: 1.05 }); break;
  }

  /* ======================================================= headwear */
  const band = (t0, t1, k, reg, segs = 16, a0 = -Math.PI, a1 = Math.PI) => { // band around the head between two heights
    const rows = [];
    for (const t of [t0, t1]) { const row = []; for (let j = 0; j <= segs; j++) { const a = lerp(a0, a1, j / segs); const p = S(dAT(a, t), k); row.push(g.v(p.x, p.y, p.z, uvOf(reg, j / segs, t === t0 ? 0 : 1))); } rows.push(row); }
    for (let j = 0; j < segs; j++) g.quad(rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[1][j]);
  };
  const dome = (t0, k, topK, reg, o = {}) => { // closed hat dome from height t0 up
    const segs = 16, rings = 5, rows = [];
    for (let i = 0; i < rings; i++) {
      const row = [];
      for (let j = 0; j <= segs; j++) {
        const a = -Math.PI + j / segs * TAU, t = lerp(o.tf ? o.tf(a) : t0, 0.97, i / rings);
        const p = S(dAT(a, t), lerp(k, topK, Math.pow(i / rings, 2)) + (o.bump ? o.bump(a, i / rings) : 0));
        row.push(g.v(p.x, p.y, p.z, uvOf(reg, j / segs, i / rings)));
      }
      rows.push(row);
    }
    const top = S(_HV(0, 1, 0), topK + (o.peak || 0)), tv = g.v(top.x, top.y, top.z, uvOf(reg, 0.5, 1));
    for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) g.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    for (let j = 0; j < segs; j++) g.tri(rows[rings - 1][j], rows[rings - 1][j + 1], tv);
  };
  const brim = (a0, t, len, wid, k, reg, droop = 0.25) => { // flat cap brim pointing along angle a0
    const base = S(dAT(a0, t), k), fwd = _HV(Math.sin(a0), -droop, Math.cos(a0)).normalize(), side = _HV(Math.cos(a0), 0, -Math.sin(a0));
    const b = new GB(), rows = [];
    for (let i = 0; i <= 2; i++) { const row = []; const f = i / 2; for (let j = 0; j <= 6; j++) { const u = j / 6 * 2 - 1; const curl = (1 - u * u); const p = base.clone().addScaledVector(side, u * wid * (1 - f * 0.25)).addScaledVector(fwd, len * f * (0.55 + 0.45 * curl)).addScaledVector(_HV(0, 1, 0), -Math.abs(u) * 0.01); row.push(b.v(p.x, p.y, p.z, uvOf(reg, j / 6, f))); } rows.push(row); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) b.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    // thickness: duplicate offset below with reversed winding
    const bb = new GB(); bb.merge(b); for (let k2 = 1; k2 < bb.p.length; k2 += 3) bb.p[k2] -= 0.007; for (let k2 = 0; k2 < bb.i.length; k2 += 3) { const s = bb.i[k2]; bb.i[k2] = bb.i[k2 + 1]; bb.i[k2 + 1] = s; }
    g.merge(b); g.merge(bb);
  };
  if (hw === 'headband' || hw === 'bandana') {
    const shortSpiky = ['fringe', 'crop', 'shaggy', 'messy', 'spiky', 'wild', 'tousled'].includes(style);   // band sits a touch further out so lock roots don't poke through
    band(shortSpiky ? 0.668 : 0.68, shortSpiky ? 0.786 : 0.78, shortSpiky ? 1.115 : 1.1, REG.accent);
    if (hw === 'bandana') dome(0.77, 1.1, 1.14, REG.accent);
    const p = S(dAT(Math.PI, 0.73), 1.12);
    for (const s of [-1, 1]) chain(J.head, [p.x + s * 0.012, p.y, p.z], [s * 0.25, -0.5, -1], hw === 'headband' ? 5 : 3, hw === 'headband' ? 0.082 : 0.075, hw === 'headband' ? 0.02 : 0.017, 0.012, REG.accent, { shape: 'flat', stiff: 0.03, grav: 0.0012, damp: 0.93 });   // long trailing tails
    const kn = new GB(); sphereGeo(kn, p, 0.018, REG.accent, 5, 3); g.merge(kn);
  }
  if (hw === 'capback' || hw === 'snapback') {
    const fwd = hw === 'snapback';
    dome(0.66, 1.13, 1.2, REG.accent, { tf: a => 0.66 + (Math.abs(a) > 2.4 ? 0.04 : 0) });
    band(0.645, 0.69, 1.14, REG.trim);
    brim(fwd ? 0 : Math.PI, 0.67, 0.12, 0.085, 1.14, REG.trim, fwd ? 0.18 : -0.05);
    const bt = S(_HV(0, 1, 0), 1.21); const kn = new GB(); sphereGeo(kn, bt, 0.012, REG.trim, 5, 2); g.merge(kn);
  }
  if (hw === 'flatcap') { // newsboy / ivy cap: low flat crown that slopes forward over a short stiff brim
    dome(0.66, 1.14, 1.17, REG.accent, { peak: -0.08, tf: a => 0.66 + (Math.cos(a) > 0.3 ? -0.01 : 0.02), bump: (a, f) => f * 0.1 * Math.max(0, Math.cos(a)) ** 1.5 });
    band(0.645, 0.685, 1.14, REG.accent);
    brim(0, 0.668, 0.075, 0.08, 1.15, REG.accent, 0.42);
  }
  if (hw === 'horns') { // two thick horns out of the temples: out, up, then swept back, ridged like old bone
    const hg = new GB();
    for (const sd of [-1, 1]) {
      const base = S(dAT(sd * 0.95, 0.73), 0.96);
      const offs = [[0, 0, 0], [0.034, 0.028, 0.004], [0.064, 0.066, -0.006], [0.08, 0.112, -0.028], [0.082, 0.152, -0.058], [0.072, 0.184, -0.094], [0.054, 0.2, -0.13]];
      const [sx, sy, sz] = style === 'risingmane' ? [1.75, 1.25, 0.25] : [1.3, 1.4, 1.3];   // a towering mane: the horns curve out through the side flames instead of back into the hair
      hornGeo(hg, offs.map(([x, y, z]) => _HV(base.x + sd * x * sx, base.y + y * sy, base.z + z * sz)), 0.038, REG.metal, 7);
    }
    g.merge(hg);
  }
  if (hw === 'beanie') {
    dome(0.64, 1.13, 1.28, REG.accent, { peak: 0.04 });
    band(0.62, 0.72, 1.15, REG.trim);
  }
  if (hw === 'bucket') { // soft crown + all-round downturned brim with stitched rows
    dome(0.7, 1.13, 1.17, REG.accent, { peak: -0.03 });
    band(0.66, 0.71, 1.135, REG.accent);
    const segs = 18, b = new GB(), rows = [];
    for (let i = 0; i <= 2; i++) {
      const row = [], f = i / 2;
      for (let j = 0; j <= segs; j++) {
        const a = -Math.PI + j / segs * TAU, p = S(dAT(a, 0.665), 1.135);
        p.add(_HV(Math.sin(a) * 0.058 * f, -0.034 * f * (0.6 + 0.4 * f), Math.cos(a) * 0.058 * f));
        row.push(b.v(p.x, p.y, p.z, uvOf(REG.accent, j / segs, 0.3 - f * 0.25)));
      }
      rows.push(row);
    }
    for (let i = 0; i < 2; i++) for (let j = 0; j < segs; j++) b.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    const bb = new GB(); bb.merge(b); for (let k2 = 1; k2 < bb.p.length; k2 += 3) bb.p[k2] -= 0.006; for (let k2 = 0; k2 < bb.i.length; k2 += 3) { const t = bb.i[k2]; bb.i[k2] = bb.i[k2 + 1]; bb.i[k2 + 1] = t; }
    g.merge(b); g.merge(bb);
  }
  if (hw === 'hardhat') { // construction hard hat: a tall rounded shell with a ridge from front to back, a short rim all round and a deeper peak at the front
    dome(0.68, 1.15, 1.25, REG.accent, { peak: 0.02, bump: (a, f) => f * 0.05 * Math.max(0, 1 - Math.abs(Math.sin(a)) * 6) });
    band(0.655, 0.7, 1.16, REG.accent);
    const segs = 18, b = new GB(), rows = [];
    for (let i = 0; i <= 1; i++) {
      const row = [];
      for (let j = 0; j <= segs; j++) {
        const a = -Math.PI + j / segs * TAU, p = S(dAT(a, 0.665), 1.16), out = (0.03 + 0.055 * Math.max(0, Math.cos(a)) ** 2) * i;
        p.add(_HV(Math.sin(a) * out, -0.008 * i, Math.cos(a) * out));
        row.push(b.v(p.x, p.y, p.z, uvOf(REG.accent, j / segs, 0.1)));
      }
      rows.push(row);
    }
    for (let j = 0; j < segs; j++) b.quad(rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[1][j]);
    const bb = new GB(); bb.merge(b); for (let k2 = 1; k2 < bb.p.length; k2 += 3) bb.p[k2] -= 0.008; for (let k2 = 0; k2 < bb.i.length; k2 += 3) { const t = bb.i[k2]; bb.i[k2] = bb.i[k2 + 1]; bb.i[k2 + 1] = t; }
    g.merge(b); g.merge(bb);
  }
  if (hw === 'durag') {
    dome(0.66, 1.07, 1.1, REG.accent);
    band(0.66, 0.72, 1.08, REG.accent);
    const p = S(dAT(Math.PI, 0.55), 1.1);
    chain(J.head, p.toArray(), [0, -1, -0.5], 3, 0.09, 0.03, 0.026, REG.accent, { shape: 'flat', stiff: 0.03, grav: 0.0012, damp: 0.94 });
  }
  if (hood) {
    const rows = [];
    for (let i = 0; i <= 5; i++) {
      const row = [];
      for (let j = 0; j <= 14; j++) {
        const a = -Math.PI + j / 14 * TAU, af = Math.abs(a) / Math.PI; const t = lerp(af < 0.3 ? 0.84 : af < 0.4 ? 0.4 : 0.05, 1, i / 5);
        const p = i === 5 ? S(_HV(0, 1, -0.1).normalize(), 1.24) : S(dAT(a, t), 1.24 + (af < 0.32 ? 0.02 : 0));
        row.push(g.v(p.x, p.y, p.z - 0.01, uvOf(REG.hood, j / 14, i / 5)));
      }
      rows.push(row);
    }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 14; j++) g.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
  }
  if (hw === 'shades' || hw === 'goggles') {
    const gog = hw === 'goggles';
    const t = gog ? 0.8 : 0.57, k = gog ? 1.12 : 1.1;
    for (const s of [-1, 1]) {
      const c = S(dAT(s * 0.36, t), k);
      const lens = new GB(); sphereGeo(lens, c, gog ? 0.026 : 0.024, REG.lens, 7, 3, gog ? 0.8 : 0.55, 0.45);
      g.merge(lens);
    }
    if (gog) band(t - 0.03, t + 0.03, 1.1, REG.strap);
    else { band(t + 0.005, t + 0.03, 1.075, REG.lens, 8, -1.75, 1.75); for (const s2 of [-1, 1]) band(t - 0.005, t + 0.03, 1.07, REG.lens, 3, s2 * 1.6, s2 * 2.2); }
  }
  if (hw === 'mask') {
    const rows = [];
    for (let i = 0; i <= 3; i++) { const row = []; const t = lerp(0.2, 0.5, i / 3); for (let j = 0; j <= 10; j++) { const a = lerp(-1.75, 1.75, j / 10); const p = S(dAT(a, t), 1.06 + (Math.abs(a) < 0.4 && i === 2 ? 0.04 : 0)); row.push(g.v(p.x, p.y, p.z, uvOf(REG.accent, j / 10, i / 3))); } rows.push(row); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 10; j++) g.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
    band(0.44, 0.5, 1.05, REG.accent);
  }
  if (g.i.length) add(J.head, g.build());
}

/* ---------------------------------------------------------- hair textures */
/** Paint strand / shave / curl hair textures into their atlas regions. */
function paintHairTextures(ctx, spec, C, seed, H) {
  const hc = C.hair, rect = H.rect, line = H.line;
  const strands = (R, o = {}) => {
    ctx.fillStyle = hc; ctx.fillRect(R[0], R[1], R[2], R[3]);
    const hr = RNG(seed + 99 + R[0]);
    rect(R, 0, 0, 1, 0.14, celShadow(hc, 0.42));
    rect(R, 0, 0.14, 1, 0.24, celShadow(hc, 0.22));
    rect(R, 0, 0.92, 1, 1, celShadow(hc, 0.3));
    for (let i = 0; i < 34; i++) {
      const u = hr(), v = hr() * 0.85, l = 0.15 + hr() * 0.35;
      line(R, [[u, v], [u + hr.range(-0.04, 0.04), v + l]], i % 3 ? celShadow(hc, 0.45) : shade(hc, 0.3), 1);
    }
    const g0 = o.gloss != null ? o.gloss : 0.62;
    const gl = hairInfo(spec.hair).gloss;
    if (gl === 'blaze') { // like the sprite: near-black navy spikes, a mid-blue lit side, and thin bright cyan-blue highlight lines running up each one
      const [Hue, S0, L0] = hslOf(hc), tone = (dh, ds, l) => hsl(Hue + dh, clamp(S0 + ds, 0, 100), clamp(l, 0, 100));
      const dark = tone(0, 0, L0 * 0.36), mid = tone(0, 5, L0 * 0.78), hiC = tone(-16, 20, Math.min(92, L0 + 26)), hiS = tone(-10, 12, Math.min(80, L0 + 10));
      const mass = R === REG.hairS;   // the body of the mane underneath the spikes
      ctx.fillStyle = mass ? tone(0, 0, L0 * 0.28) : dark; ctx.fillRect(R[0], R[1], R[2], R[3]);
      if (mass) {
        for (let i = 0; i < 22; i++) { const u = hr(), v = 0.05 + hr() * 0.7; line(R, [[u, v], [u + hr.range(-0.02, 0.02), Math.min(0.97, v + 0.15 + hr() * 0.3)]], i % 4 ? tone(0, 0, L0 * 0.5) : hiS, 1); }
      } else for (let k = 0; k < 2; k++) { // each face of a spike: the lit facet mid blue with a bright line up its edge and its ridge, the other facet dark with a dim streak
        const u0 = k * 0.5;
        rect(R, u0 + 0.03, 0.08, u0 + 0.245, 0.9, mid);
        rect(R, u0 + 0.05, 0.22, u0 + 0.085, 0.82, hiS);
        rect(R, u0 + 0.19, 0.12, u0 + 0.24, 0.86, hiC);
        rect(R, u0 + 0.3, 0.2, u0 + 0.33, 0.78, tone(0, 0, L0 * 0.6));
        rect(R, u0 + 0.4, 0.34, u0 + 0.42, 0.7, tone(0, 0, L0 * 0.55));
        rect(R, u0, 0, u0 + 0.02, 1, tone(0, 0, L0 * 0.15)); rect(R, u0 + 0.48, 0, u0 + 0.5, 1, tone(0, 0, L0 * 0.15));
      }
      if (!mass) for (let i = 0; i < 12; i++) { const u = hr(), v = 0.15 + hr() * 0.5; line(R, [[u, v], [u + hr.range(-0.015, 0.015), v + 0.1 + hr() * 0.2]], i % 3 ? mid : hiC, 1); }
      rect(R, 0, 0.9, 1, 1, tone(0, 0, L0 * 0.18));
      return;
    }
    if (gl === 'abyss') { // like the sprite: blue feathers with brighter streaks running down them over a mass of near-black navy
      const mass = R === REG.hairS;   // the mane's body underneath the feathers
      ctx.fillStyle = shade(hc, mass ? -0.78 : -0.45); ctx.fillRect(R[0], R[1], R[2], R[3]);
      if (!mass) for (let k = 0; k < 2; k++) { // each face of a feather: near-black at its edges, mid blue, a bright ridge down the middle
        const u0 = k * 0.5; rect(R, u0 + 0.06, 0, u0 + 0.44, 1, shade(hc, -0.55)); rect(R, u0 + 0.17, 0, u0 + 0.33, 1, hueTone(hc, -4, 0, 0.7, 0)); rect(R, u0 + 0.22, 0.06, u0 + 0.28, 0.62, hueTone(hc, -8, 10, 1, 16));
        rect(R, u0, 0, u0 + 0.075, 1, shade(hc, -0.9)); rect(R, u0 + 0.425, 0, u0 + 0.5, 1, shade(hc, -0.9));
      }
      for (let i = 0; i < (mass ? 14 : 18); i++) { const u = hr(), v = 0.08 + hr() * 0.55; line(R, [[u, v], [u + hr.range(-0.03, 0.03), Math.min(0.97, v + 0.22 + hr() * 0.4)]], mass ? shade(hc, -0.6) : i % 3 ? shade(hc, -0.6) : shade(hc, -0.1), 1); }
      if (!mass) for (let i = 0; i < 10; i++) { const u = hr(), v = 0.14 + hr() * 0.4; line(R, [[u, v], [u + hr.range(-0.02, 0.02), v + 0.08 + hr() * 0.12]], hueTone(hc, -8, 12, 1, 22), 1); }
      if (mass) for (let i = 0; i < 8; i++) { const u = hr(), v = 0.1 + hr() * 0.6; line(R, [[u, v], [u + hr.range(-0.02, 0.02), v + 0.06 + hr() * 0.1]], hueTone(hc, -6, 8, 1, 6), 1); }
      rect(R, 0, 0.94, 1, 1, shade(hc, -0.8));
      return;
    }
    if (gl === 'soft') { // matte messy hair: clumps split by dark gaps, a dull sheen on the tops of the clumps, no sparkle
      for (let i = 0; i < 22; i++) { const u = hr(), v = 0.25 + hr() * 0.6; line(R, [[u, v], [u + hr.range(-0.05, 0.05), v - 0.12 - hr() * 0.18]], celShadow(hc, 0.6), 1); }
      for (let i = 0; i < 16; i++) { const u = hr(), v = g0 - 0.1 + hr() * 0.22; line(R, [[u, v], [u + hr.range(-0.03, 0.03), v + 0.06 + hr() * 0.08]], shade(hc, 0.16 + hr() * 0.08), 1); }
      return;
    }
    if (gl === 'zig') { // grey zig-zag shine streaks (two rows), no solid band
      for (const [v0, amp, col, wd] of [[g0, 0.07, shade(hc, 0.3), 2], [g0 - 0.3, 0.05, shade(hc, 0.2), 1]]) {
        const pts = []; for (let u = 0, k = 0; u <= 1.0001; u += 0.0625, k++) pts.push([u, v0 + (k % 2 ? amp : -amp) * (0.7 + hr() * 0.5)]);
        line(R, pts, col, wd);
      }
      for (let u = 0.03; u < 1; u += 0.125) rect(R, u, g0 - 0.02, u + 0.02, g0 + 0.03, shade(hc, 0.5));
      return;
    }
    // anime "angel ring" gloss band with jagged teeth
    rect(R, 0, g0, 1, g0 + 0.09, shade(hc, 0.24));
    for (let u = 0; u < 1; u += 0.0625) {
      const tooth = hr() * 0.08;
      rect(R, u, g0 - tooth, u + 0.03, g0 + 0.09 + tooth * 0.6, shade(hc, 0.42));
    }
    for (let u = 0.03; u < 1; u += 0.125) rect(R, u, g0 + 0.02, u + 0.02, g0 + 0.07, shade(hc, 0.7));
  };
  strands(REG.hair, {}); strands(REG.hairS, { gloss: 0.58 });
  if (hairInfo(spec.hair).tex === 'curl' || hairInfo(spec.hair).coil) { // coily texture for afros, twists, hi-tops
    const R = REG.hair, hr = RNG(seed + 7);
    ctx.fillStyle = hc; ctx.fillRect(R[0], R[1], R[2], R[3]);
    for (let i = 0; i < 260; i++) { const x = R[0] + hr() * R[2], y = R[1] + hr() * R[3]; ctx.fillStyle = i % 3 ? celShadow(hc, 0.4) : shade(hc, 0.28); ctx.fillRect(x | 0, y | 0, 2, 1); ctx.fillRect((x | 0) + 1, (y | 0) + 1, 1, 1); }
    rect(R, 0, 0, 1, 0.2, rgba(celShadow(hc, 0.5), 0.6));
    for (let i = 0; i < 40; i++) { const u = hr(), v = 0.55 + hr() * 0.25; rect(R, u, v, u + 0.03, v + 0.02, shade(hc, 0.45)); }
  }
  { // shaved / faded scalp: dense stubble that fades to skin at the bottom
    const R = REG.shave, hr = RNG(seed + 31);
    const buzz = spec.hair === 'buzz' || spec.hair === 'cornrows' || spec.hair === 'hightop';
    const base = mixHex(hc, C.skin, buzz ? 0.3 : 0.5);
    ctx.fillStyle = base; ctx.fillRect(R[0], R[1], R[2], R[3]);
    for (let y = 0; y < R[3]; y++) {
      const v = 1 - y / R[3], dens = buzz ? clamp(0.75 + v * 0.4, 0, 1) : clamp(0.25 + v * 1.1, 0, 1);
      for (let x = 0; x < R[2]; x++) if (hr() < dens * 0.7) { ctx.fillStyle = hr() < 0.7 ? hc : celShadow(hc, 0.3); ctx.fillRect(R[0] + x, R[1] + y, 1, 1); }
    }
    if (!buzz) rect(R, 0, 0, 1, 0.12, rgba(C.skin, 0.55));
    rect(R, 0, 0.7, 1, 0.78, rgba(shade(hc, 0.4), buzz ? 0.35 : 0.5));
  }
}
/** scalp colouring inside the head region (below where the cap sits) */
function paintScalp(ctx, R, spec, C, H) {
  const info = hairInfo(spec.hair);
  if (!info.line) { H.rect(R, 0.4, 0.85, 0.55, 0.95, shade(C.skin, 0.3)); return; }
  const line = hairlineFn(info.line), hc = C.hair;
  const shave = info.shave || info.tex === 'rows';
  const stub = mixHex(hc, C.skin, 0.45), rng = RNG(7);
  for (let x = 0; x < R[2]; x++) {
    const u = (x + 0.5) / R[2], a = (u - 0.5) * TAU;
    const hl = line(a) - 0.015;
    const [, yy] = regPx(R, 0, hl);
    const h = Math.floor(yy - R[1]);
    ctx.fillStyle = shave ? stub : hc;
    ctx.fillRect(R[0] + x, R[1], 1, h);
    if (shave) for (let y = 0; y < h; y++) if (rng() < 0.45) { ctx.fillStyle = hc; ctx.fillRect(R[0] + x, R[1] + y, 1, 1); }
    ctx.fillStyle = shade(hc, -0.3); ctx.fillRect(R[0] + x, R[1] + h - 1, 1, 1);
  }
}

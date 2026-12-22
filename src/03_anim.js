/* =============================================================================
   03_anim.js : pose arrays, leg IK, fighting stances, idle personalities,
   reaction poses and the attack pose library used to build move clips.
   Conventions (degrees, Euler 'YXZ', model faces +Z, L = lead/far side = +X):
     arms   X- = swing forward   Z = raise sideways (L +, R -)   Y = yaw
     fore   X- = bend elbow      thigh X- = lift leg forward      shin X+ = bend knee
     spine/chest/hips X+ = bend forward, Y- = turn lead shoulder toward opponent
   ========================================================================== */

const P_ROOT = JOINTS.length * 3;      // 51: root offset xyz
const P_IKL = P_ROOT + 3, P_IKR = P_ROOT + 6, P_IKW = P_ROOT + 9;
const POSE_N = P_ROOT + 11;

const Pose = {
  make() { return new Float32Array(POSE_N); },
  copy(out, a) { out.set(a); return out; },
  lerp(out, a, b, t) { for (let i = 0; i < POSE_N; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; },
  /** Build pose from authoring object over an optional base */
  from(obj, base) {
    const P = base ? Float32Array.from(base) : Pose.make();
    for (const k in obj) {
      const v = obj[k];
      if (k in JI) { const i = JI[k] * 3; P[i] = v[0]; P[i + 1] = v[1]; P[i + 2] = v[2]; }
      else if (k === 'root') { P[P_ROOT] = v[0]; P[P_ROOT + 1] = v[1]; P[P_ROOT + 2] = v[2]; }
      else if (k === 'ikL') { P[P_IKL] = v[0]; P[P_IKL + 1] = v[1]; P[P_IKL + 2] = v[2]; P[P_IKW] = 1; }
      else if (k === 'ikR') { P[P_IKR] = v[0]; P[P_IKR + 1] = v[1]; P[P_IKR + 2] = v[2]; P[P_IKW + 1] = 1; }
    }
    if (obj.fk) { if (obj.fk.includes('l')) P[P_IKW] = 0; if (obj.fk.includes('r')) P[P_IKW + 1] = 0; }
    return P;
  },
  add(P, joint, x, y, z) { const i = JI[joint] * 3; P[i] += x; P[i + 1] += y; P[i + 2] += z; },
  set(P, joint, x, y, z) { const i = JI[joint] * 3; P[i] = x; P[i + 1] = y; P[i + 2] = z; },
  root(P, x, y, z) { P[P_ROOT] += x; P[P_ROOT + 1] += y; P[P_ROOT + 2] += z; },
};
const over = (base, partial) => Pose.from(partial, base);

/* ------------------------------------------------------------- leg IK */
const _eul = new THREE.Euler(0, 0, 0, 'YXZ'), _mat = new THREE.Matrix4(), _hv = new THREE.Vector3(), _tv = new THREE.Vector3();
function solveLegIK(P, D) {
  const wl = P[P_IKW], wr = P[P_IKW + 1];
  if (wl <= 0 && wr <= 0) return;
  const hi = JI.hips * 3;
  _eul.set(P[hi] * DEG, P[hi + 1] * DEG, P[hi + 2] * DEG, 'YXZ');
  _mat.makeRotationFromEuler(_eul);
  const ls = D.thigh / 0.43;
  const a = D.thigh, b = D.shin;
  for (const side of [0, 1]) {
    const w = side ? wr : wl;
    if (w <= 0) continue;
    const s = side ? -1 : 1, ik = side ? P_IKR : P_IKL;
    // hip joint in model space
    _hv.set(s * D.hipW, -0.045, 0).applyMatrix4(_mat);
    _hv.x += P[P_ROOT]; _hv.y += D.hipY + P[P_ROOT + 1]; _hv.z += P[P_ROOT + 2];
    // target ankle in model space -> hips local
    _tv.set(P[ik] * ls, P[ik + 1] + D.ankle, P[ik + 2] * ls).sub(_hv);
    _tv.applyMatrix4(_mat.clone().transpose());
    let d = _tv.length();
    d = clamp(d, 0.12, a + b - 0.002);
    const zA = Math.asin(clamp(_tv.x / d, -1, 1));
    const phi = Math.atan2(_tv.z, -_tv.y);
    const knee = Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
    const alpha = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const thX = -(phi + alpha) / DEG, shX = knee / DEG, thZ = zA / DEG;
    const ti = JI[side ? 'rThigh' : 'lThigh'] * 3, si = JI[side ? 'rShin' : 'lShin'] * 3, fi = JI[side ? 'rFoot' : 'lFoot'] * 3;
    P[ti] = lerp(P[ti], thX, w); P[ti + 2] = lerp(P[ti + 2], thZ, w);
    P[si] = lerp(P[si], shX, w);
    const footFlat = -(thX + shX) - P[hi];
    P[fi] = lerp(P[fi], footFlat + P[fi], w);
  }
}

/* ------------------------------------------------------------- styles */
/* Each style: stance (authoring obj), idle(P,t) personality, walk params, extras. */
const STYLES = {
  shoto: {
    // loose street stance: bladed and upright, chin tucked, lead hand low and loose, rear fist up at the cheek
    stance: { root: [0, -0.05, 0], hips: [2, -34, 0], spine: [6, 0, 0], chest: [8, -10, 0], neck: [2, 8, 0], head: [-10, 28, 0],
      lArm: [-34, 26, 26], lFore: [-74, 0, 0], lHand: [14, 0, 0], rArm: [-36, 18, -30], rFore: [-136, 0, 0], rHand: [6, 0, 0],
      ikL: [0.08, 0, 0.19], ikR: [-0.11, 0.01, -0.2], lFoot: [0, 22, 0], rFoot: [0, 48, 0] },
    idle(P, t) { const ph = t * TAU / 48, b = Math.sin(ph), k = Math.abs(Math.sin(ph)); Pose.root(P, b * 0.006, k * 0.014, 0); Pose.add(P, 'chest', 0, b * 3, 0); Pose.add(P, 'head', 0, -b * 3, 0); Pose.add(P, 'lArm', b * 5, 0, b * 3); Pose.add(P, 'rArm', -k * 2, 0, 0); },
    walk: { period: 30, stride: 0.09, lift: 0.04 }, crouchK: 1, jumpFlip: false,
  },
  brawler: {
    stance: { root: [0, -0.085, 0], hips: [8, -24, 0], spine: [6, 0, 0], chest: [8, -6, 0], neck: [4, 6, 0], head: [-14, 22, 0],
      lArm: [-62, 30, 24], lFore: [-104, 0, 0], rArm: [-42, 22, -24], rFore: [-128, 0, 0],
      ikL: [0.08, 0, 0.2], ikR: [-0.1, 0.02, -0.2], lFoot: [0, 20, 0], rFoot: [0, 40, 0] },
    idle(P, t) { const ph = t * TAU / 36, b = Math.abs(Math.sin(ph)); Pose.root(P, Math.sin(ph) * 0.012, b * 0.022, 0); Pose.add(P, 'hips', 0, 0, Math.sin(ph) * 3); Pose.add(P, 'head', 0, Math.sin(ph) * 4, 0); Pose.add(P, 'lArm', Math.sin(ph * 2) * 3, 0, 0); },
    walk: { period: 22, stride: 0.08, lift: 0.05 }, jumpFlip: true,
  },
  grappler: {
    stance: { root: [0, -0.1, 0], hips: [10, -18, 0], spine: [10, 0, 0], chest: [8, -6, 0], neck: [6, 4, 0], head: [-20, 16, 0],
      lArm: [-42, 20, 34], lFore: [-62, 0, 0], lHand: [0, 0, 0], rArm: [-30, 10, -34], rFore: [-70, 0, 0],
      ikL: [0.19, 0, 0.18], ikR: [-0.19, 0, -0.19], lFoot: [0, 25, 0], rFoot: [0, 30, 0] },
    idle(P, t) { const b = Math.sin(t * TAU / 70); Pose.add(P, 'chest', b * 3.5, 0, 0); Pose.add(P, 'lArm', 0, 0, b * 4); Pose.add(P, 'rArm', 0, 0, -b * 4); Pose.root(P, 0, b * 0.012, 0); Pose.add(P, 'head', -b * 2, 0, 0); },
    walk: { period: 40, stride: 0.1, lift: 0.03 }, jumpFlip: false,
  },
  kickbox: {
    stance: { root: [0, -0.045, 0], hips: [0, -20, 0], spine: [0, 0, 0], chest: [0, -12, 0], neck: [0, 8, 0], head: [-6, 26, 0],
      lArm: [-72, 30, 14], lFore: [-112, 0, 0], rArm: [-58, 26, -14], rFore: [-132, 0, 0],
      ikL: [0.08, 0.03, 0.2], ikR: [-0.1, 0, -0.22], lFoot: [18, 15, 0], rFoot: [0, 45, 0] },
    idle(P, t) { const ph = t * TAU / 26, b = Math.abs(Math.sin(ph)); Pose.root(P, 0, b * 0.03, 0); P[P_IKL + 1] += b * 0.03; P[P_IKR + 1] += b * 0.025; Pose.add(P, 'lArm', Math.sin(ph) * 3, 0, 0); Pose.add(P, 'rArm', -Math.sin(ph) * 3, 0, 0); },
    walk: { period: 24, stride: 0.08, lift: 0.06 }, jumpFlip: true,
  },
  mystic: {
    stance: { root: [0, -0.01, 0], hips: [0, -34, 0], spine: [-2, 0, 0], chest: [-4, -6, 0], neck: [0, 10, 0], head: [2, 28, 0],
      lArm: [-72, 30, 10], lFore: [-34, 0, 0], lHand: [-50, 0, 0], rArm: [18, 10, -24], rFore: [-78, 0, 0], rHand: [0, 0, 0],
      ikL: [0.07, 0.03, 0.16], ikR: [-0.06, 0.0, -0.12], lFoot: [20, 20, 0], rFoot: [0, 40, 0] },
    idle(P, t) { const b = Math.sin(t * TAU / 80); Pose.root(P, 0, 0.035 + b * 0.02, 0); P[P_IKL + 1] += 0.035 + b * 0.02; P[P_IKR + 1] += 0.035 + b * 0.02; Pose.add(P, 'lArm', b * 4, 0, 0); Pose.add(P, 'lHand', b * 8, 0, 0); Pose.add(P, 'head', 0, b * 3, 0); },
    walk: { period: 36, stride: 0.07, lift: 0.02 }, jumpFlip: false, float: true,
  },
  boxer: {
    stance: { root: [0, -0.07, 0], hips: [6, -24, 0], spine: [6, 0, 0], chest: [10, -6, 0], neck: [4, 6, 0], head: [-12, 20, 0],
      lArm: [-56, 40, 18], lFore: [-118, 0, 0], rArm: [-46, 32, -14], rFore: [-134, 0, 0],
      ikL: [0.1, 0, 0.17], ikR: [-0.09, 0.02, -0.21], lFoot: [0, 15, 0], rFoot: [6, 40, 0] },
    idle(P, t) { const ph = t * TAU / 22, b = Math.abs(Math.sin(ph)); Pose.root(P, 0, b * 0.026, 0); Pose.add(P, 'hips', 0, Math.sin(ph * 0.5) * 6, 0); Pose.add(P, 'head', Math.sin(ph * 0.5) * 3, 0, Math.sin(ph * 0.5) * 5); P[P_IKL + 1] += b * 0.02; P[P_IKR + 1] += b * 0.02; },
    walk: { period: 20, stride: 0.07, lift: 0.05 }, jumpFlip: false,
  },
  breaker: {
    stance: { root: [0, -0.11, 0], hips: [10, -30, 0], spine: [8, 0, 0], chest: [6, -10, 0], neck: [2, 6, 0], head: [-10, 28, 0],
      lArm: [-36, 30, 34], lFore: [-84, 0, 0], lHand: [0, 0, 0], rArm: [-18, 16, -34], rFore: [-100, 0, 0], rHand: [0, 0, 0],
      ikL: [0.15, 0, 0.19], ikR: [-0.15, 0, -0.2], lFoot: [0, 25, 0], rFoot: [0, 45, 0] },
    idle(P, t) { const ph = t * TAU / 40, s = Math.sin(ph), b = Math.abs(Math.cos(ph)); Pose.root(P, s * 0.03, b * 0.03, 0); P[P_IKL + 2] += Math.max(0, s) * 0.08; P[P_IKL + 1] += Math.max(0, s) * 0.05; P[P_IKR + 2] -= Math.max(0, -s) * 0.06; P[P_IKR + 1] += Math.max(0, -s) * 0.04; Pose.add(P, 'chest', 0, s * 10, 0); Pose.add(P, 'lArm', s * 12, 0, 0); Pose.add(P, 'rArm', -s * 12, 0, 0); Pose.add(P, 'head', b * 4, 0, 0); },
    walk: { period: 20, stride: 0.09, lift: 0.06 }, jumpFlip: true,
  },
  kungfu: {
    stance: { root: [0, -0.12, 0], hips: [4, -40, 0], spine: [2, 0, 0], chest: [0, -10, 0], neck: [0, 8, 0], head: [-4, 36, 0],
      lArm: [-74, 44, 6], lFore: [-26, 0, 0], lHand: [-64, 0, 0], rArm: [-40, 6, -16], rFore: [-128, 0, 0], rHand: [-50, 0, 0],
      ikL: [0.17, 0, 0.27], ikR: [-0.17, 0, -0.24], lFoot: [0, 15, 0], rFoot: [0, 50, 0] },
    idle(P, t) { const b = Math.sin(t * TAU / 110), c = Math.cos(t * TAU / 110); Pose.add(P, 'chest', b * 2, 0, 0); Pose.root(P, 0, b * 0.01, 0); Pose.add(P, 'lArm', c * 5, b * 5, 0); Pose.add(P, 'lHand', b * 10, 0, 0); Pose.add(P, 'rArm', -c * 4, 0, 0); },
    walk: { period: 34, stride: 0.08, lift: 0.03 }, jumpFlip: false,
  },
  lucha: {
    stance: { root: [0, -0.08, 0], hips: [10, -18, 0], spine: [8, 0, 0], chest: [8, -6, 0], neck: [4, 4, 0], head: [-16, 18, 0],
      lArm: [-44, 14, 44], lFore: [-74, 0, 0], lHand: [-10, 0, 0], rArm: [-34, 0, -44], rFore: [-78, 0, 0], rHand: [-10, 0, 0],
      ikL: [0.16, 0, 0.16], ikR: [-0.16, 0, -0.16], lFoot: [0, 20, 0], rFoot: [0, 30, 0] },
    idle(P, t) { const ph = t * TAU / 28, b = Math.abs(Math.sin(ph)); Pose.root(P, Math.sin(ph * 0.5) * 0.02, b * 0.04, 0); P[P_IKL + 1] += b * 0.035; P[P_IKR + 1] += b * 0.035; Pose.add(P, 'lArm', 0, 0, Math.sin(ph) * 5); Pose.add(P, 'rArm', 0, 0, -Math.sin(ph) * 5); Pose.add(P, 'head', 0, Math.sin(ph * 0.5) * 6, 0); },
    walk: { period: 24, stride: 0.09, lift: 0.05 }, jumpFlip: true,
  },
  bancho: {
    stance: { root: [0, -0.05, 0], hips: [0, -22, 0], spine: [2, 0, 0], chest: [4, -8, 0], neck: [4, 6, 0], head: [-4, 20, 4],
      lArm: [-30, 30, 8], lFore: [-80, 0, 0], lHand: [0, 0, 0], rArm: [-6, 14, -12], rFore: [-50, 0, 0], rHand: [0, 0, 0],
      ikL: [0.15, 0, 0.13], ikR: [-0.15, 0, -0.17], lFoot: [0, 25, 0], rFoot: [0, 42, 0] },
    idle(P, t) { const ph = t * TAU / 46, b = Math.sin(ph); Pose.root(P, 0, Math.abs(b) * 0.012, 0); Pose.add(P, 'chest', 0, b * 4, 0); Pose.add(P, 'head', b * 2, -b * 6, 0); Pose.add(P, 'rArm', b * 4, 0, 0); Pose.add(P, 'lArm', -b * 3, 0, 0); },
    walk: { period: 30, stride: 0.09, lift: 0.04 }, jumpFlip: false,
  },
  capoeira: {
    stance: { root: [0, -0.16, 0], hips: [14, -30, 0], spine: [10, 0, 0], chest: [8, -6, 0], neck: [0, 6, 0], head: [-16, 24, 0],
      lArm: [-70, 40, 30], lFore: [-90, 0, 0], lHand: [-20, 0, 0], rArm: [16, 0, -40], rFore: [-40, 0, 0], rHand: [-20, 0, 0],
      ikL: [0.2, 0, 0.18], ikR: [-0.2, 0, -0.24], lFoot: [0, 20, 0], rFoot: [0, 40, 0] },
    // the ginga: rock the back foot forward and back, arms trading guard
    idle(P, t) { const ph = t * TAU / 56, s = Math.sin(ph); P[P_IKR + 2] += s * 0.15; P[P_IKR] += Math.abs(s) * 0.03; Pose.root(P, s * 0.03, -Math.abs(s) * 0.03, s * 0.04);
      Pose.add(P, 'hips', 0, s * 14, 0); Pose.add(P, 'chest', 0, s * 8, 0); Pose.add(P, 'lArm', s * 18, 0, 0); Pose.add(P, 'rArm', -Math.max(0, s) * 60, 0, Math.max(0, s) * 10); Pose.add(P, 'rFore', -Math.max(0, s) * 50, 0, 0); },
    walk: { period: 30, stride: 0.1, lift: 0.04 }, jumpFlip: true,
  },
  tagger: {
    stance: { root: [0, -0.14, 0], hips: [16, -34, 0], spine: [10, 0, 0], chest: [10, -8, 0], neck: [4, 6, 0], head: [-18, 28, 0],
      lArm: [-60, 40, 26], lFore: [-70, 0, 0], lHand: [-30, 0, 0], rArm: [-10, 20, -30], rFore: [-110, 0, 0], rHand: [0, 0, 0],
      ikL: [0.16, 0, 0.22], ikR: [-0.16, 0, -0.2], lFoot: [0, 20, 0], rFoot: [0, 45, 0] },
    idle(P, t) { const ph = t * TAU / 20, b = Math.abs(Math.sin(ph)); Pose.root(P, 0, b * 0.02, 0); P[P_IKL + 1] += b * 0.02; P[P_IKR + 1] += b * 0.02; Pose.add(P, 'head', 0, Math.sin(ph * 0.25) * 10, 0); Pose.add(P, 'rFore', Math.sin(ph * 0.5) * 14, 0, 0); },
    walk: { period: 18, stride: 0.08, lift: 0.05 }, jumpFlip: true,
  },
  taekwondo: {
    // upright, side-on and light: lead hand low and long, rear fist at the chin, weight on the balls of the feet
    stance: { root: [0, -0.035, 0], hips: [0, -42, 0], spine: [0, 0, 0], chest: [0, -12, 0], neck: [0, 10, 0], head: [-4, 36, 0],
      lArm: [-46, 30, 22], lFore: [-92, 0, 0], rArm: [-28, 18, -26], rFore: [-118, 0, 0],
      ikL: [0.06, 0.02, 0.2], ikR: [-0.08, 0, -0.2], lFoot: [12, 22, 0], rFoot: [0, 62, 0] },
    idle(P, t) { const ph = t * TAU / 24, b = Math.abs(Math.sin(ph)); Pose.root(P, Math.sin(ph * 0.5) * 0.01, b * 0.032, 0); P[P_IKL + 1] += b * 0.034; P[P_IKR + 1] += b * 0.02; Pose.add(P, 'lArm', Math.sin(ph) * 4, 0, 0); Pose.add(P, 'lFore', Math.sin(ph) * 6, 0, 0); Pose.add(P, 'head', 0, Math.sin(ph * 0.5) * 3, 0); },
    walk: { period: 20, stride: 0.1, lift: 0.06 }, jumpFlip: true,
  },
  sumo: {
    // deep, wide and planted: palms open and forward, ready to slap or to grab the belt
    stance: { root: [0, -0.15, -0.01], hips: [16, -48, 0], spine: [8, 0, 0], chest: [10, 16, 0], neck: [6, 8, 0], head: [-18, 22, 0],
      lArm: [-56, 18, 30], lFore: [-56, 0, 0], lHand: [-26, 0, 0], rArm: [-50, 14, -36], rFore: [-64, 0, 0], rHand: [-26, 0, 0],
      ikL: [0.21, 0, 0.21], ikR: [-0.21, 0, -0.17], lFoot: [0, -10, 0], rFoot: [0, -40, 0] },
    idle(P, t) { const b = Math.sin(t * TAU / 64); Pose.add(P, 'chest', b * 3, 0, 0); Pose.root(P, 0, b * 0.012, 0); Pose.add(P, 'lArm', b * 3, 0, b * 3); Pose.add(P, 'rArm', b * 3, 0, -b * 3); Pose.add(P, 'lHand', b * 6, 0, 0); Pose.add(P, 'rHand', b * 6, 0, 0); Pose.add(P, 'head', -b * 2, 0, 0); },
    walk: { period: 44, stride: 0.09, lift: 0.025 }, jumpFlip: false,
  },
  dj: {
    // a loose, bouncing guard: lead hand low, rear hand up by the headphones, nodding to a beat only he can hear
    stance: { root: [0, -0.04, 0], hips: [0, -24, 0], spine: [-2, 0, 0], chest: [-2, -8, 0], neck: [2, 6, 0], head: [-4, 20, 0],
      lArm: [-58, 30, 18], lFore: [-98, 0, 0], rArm: [-96, 8, -46], rFore: [-128, 0, 0],
      ikL: [0.09, 0, 0.18], ikR: [-0.1, 0, -0.18], lFoot: [0, 20, 0], rFoot: [0, 40, 0] },
    idle(P, t) { const ph = t * TAU / 39, b = Math.abs(Math.sin(ph)), n = Math.max(0, Math.sin(ph * 2)); Pose.root(P, Math.sin(ph) * 0.008, b * 0.02, 0); Pose.add(P, 'head', n * 9 - 3, 0, 0); Pose.add(P, 'neck', n * 4, 0, 0); Pose.add(P, 'chest', 0, Math.sin(ph) * 4, 0); Pose.add(P, 'lArm', Math.sin(ph) * 5, 0, 0); P[P_IKL + 1] += Math.max(0, Math.sin(ph)) * 0.02; P[P_IKR + 1] += Math.max(0, -Math.sin(ph)) * 0.02; },
    walk: { period: 26, stride: 0.085, lift: 0.045 }, jumpFlip: true,
  },
  mma: {
    // MMA guard: lead fist up at the chin, rear fist low at the chest to cover the body and shoot a takedown, weight centred to strike or check kicks
    stance: { root: [0, -0.06, 0], hips: [6, -26, 0], spine: [6, 0, 0], chest: [8, -8, 0], neck: [6, 6, 0], head: [-14, 22, 0],
      lArm: [-70, 30, 20], lFore: [-130, 0, 0], rArm: [-30, 24, -14], rFore: [-114, 0, 0],
      ikL: [0.1, 0, 0.19], ikR: [-0.11, 0.01, -0.21], lFoot: [10, 15, 0], rFoot: [4, 40, 0] },
    idle(P, t) { const ph = t * TAU / 30, b = Math.abs(Math.sin(ph)); Pose.root(P, 0, b * 0.022, 0); Pose.add(P, 'hips', 0, Math.sin(ph * 0.5) * 4, 0); Pose.add(P, 'head', 0, 0, Math.sin(ph * 0.5) * 3); P[P_IKL + 1] += b * 0.018; P[P_IKR + 1] += b * 0.018; Pose.add(P, 'lArm', Math.sin(ph) * 3, 0, 0); Pose.add(P, 'rArm', -Math.sin(ph) * 2, 0, 0); },
    walk: { period: 26, stride: 0.08, lift: 0.045 }, jumpFlip: false,
  },
  wingchun: {
    // Yee Gee Kim Yeung Ma: square to the opponent, knees pinched in, lead hand (man sau) out on the centreline, rear hand (wu sau) guarding the lead elbow
    stance: { root: [0, -0.075, 0], hips: [4, -16, 0], spine: [2, 0, 0], chest: [2, -6, 0], neck: [2, 4, 0], head: [-6, 18, 0],
      lArm: [-72, 26, 8], lFore: [-56, 0, 0], lHand: [-26, 0, 0], rArm: [-46, 30, -10], rFore: [-118, 0, 0], rHand: [-46, 0, 0],
      ikL: [0.12, 0, 0.09], ikR: [-0.12, 0, -0.08], lFoot: [0, 4, 0], rFoot: [0, 26, 0] },
    // still and centred: only the lead hand breathes in and out along the centreline
    idle(P, t) { const ph = t * TAU / 70, b = Math.sin(ph); Pose.root(P, 0, Math.abs(b) * 0.006, 0); Pose.add(P, 'lArm', b * 3, 0, 0); Pose.add(P, 'lFore', -b * 6, 0, 0); Pose.add(P, 'lHand', b * 6, 0, 0); Pose.add(P, 'rArm', -b * 2, 0, 0); Pose.add(P, 'chest', 0, b * 2, 0); },
    walk: { period: 24, stride: 0.06, lift: 0.02 }, jumpFlip: false,
  },
  savate: {
    // tall and side-on like a fencer: lead fist high and loose, rear fist at the jaw, weight on the back leg so the front foot can fire
    stance: { root: [0, -0.04, 0], hips: [-2, -42, 0], spine: [-2, 0, 0], chest: [-2, -8, 0], neck: [2, 8, 0], head: [-6, 32, 0],
      lArm: [-62, 34, 20], lFore: [-104, 0, 0], rArm: [-40, 30, -18], rFore: [-128, 0, 0],
      ikL: [0.06, 0.01, 0.21], ikR: [-0.08, 0, -0.2], lFoot: [10, 20, 0], rFoot: [0, 58, 0] },
    idle(P, t) { const ph = t * TAU / 26, b = Math.abs(Math.sin(ph)); Pose.root(P, 0, b * 0.028, 0); P[P_IKL + 1] += b * 0.03; P[P_IKR + 1] += b * 0.02; Pose.add(P, 'lArm', Math.sin(ph * 0.5) * 5, 0, 0); Pose.add(P, 'lFore', Math.sin(ph * 0.5) * 6, 0, 0); Pose.add(P, 'head', 0, Math.sin(ph * 0.5) * 3, 0); },
    walk: { period: 22, stride: 0.1, lift: 0.05 }, jumpFlip: true,
  },
  escrima: {
    // Kali guard: low, wide and mobile; lead stick raised in front of the face, rear stick cocked by the ear ready to strike
    stance: { root: [0, -0.11, 0], hips: [8, -30, 0], spine: [6, 0, 0], chest: [6, -8, 0], neck: [2, 6, 0], head: [-10, 24, 0],
      lArm: [-66, 34, 24], lFore: [-92, 0, 0], lHand: [10, 0, 0], rArm: [-24, 34, -48], rFore: [-128, 0, 0], rHand: [10, 0, 0],
      ikL: [0.16, 0, 0.2], ikR: [-0.16, 0, -0.2], lFoot: [0, 20, 0], rFoot: [0, 45, 0] },
    // the sticks never stop: a slow figure-eight with the lead, the rear one ticking by the ear
    idle(P, t) { const ph = t * TAU / 48, s = Math.sin(ph), c = Math.cos(ph); Pose.root(P, s * 0.01, Math.abs(c) * 0.018, 0); P[P_IKL + 1] += Math.abs(c) * 0.015; Pose.add(P, 'lArm', s * 8, c * 6, 0); Pose.add(P, 'lFore', c * 10, 0, 0); Pose.add(P, 'lHand', s * 14, 0, 0); Pose.add(P, 'rFore', s * 8, 0, 0); Pose.add(P, 'rHand', -c * 16, 0, 0); Pose.add(P, 'hips', 0, s * 4, 0); },
    walk: { period: 22, stride: 0.09, lift: 0.04 }, jumpFlip: true,
  },
  boss: {
    stance: { root: [0, -0.03, 0], hips: [0, -18, 0], spine: [4, 0, 0], chest: [6, -4, 0], neck: [4, 6, 0], head: [-10, 18, 0],
      lArm: [-22, 14, 26], lFore: [-44, 0, 0], rArm: [-12, 4, -26], rFore: [-34, 0, 0],
      ikL: [0.15, 0, 0.2], ikR: [-0.15, 0, -0.18], lFoot: [0, 20, 0], rFoot: [0, 30, 0] },
    idle(P, t) { const b = Math.sin(t * TAU / 100); Pose.add(P, 'chest', b * 3, 0, 0); Pose.add(P, 'lArm', 0, 0, b * 3); Pose.add(P, 'rArm', 0, 0, -b * 3); Pose.add(P, 'lFore', b * 6, 0, 0); Pose.root(P, 0, b * 0.01, 0); },
    walk: { period: 44, stride: 0.09, lift: 0.02 }, jumpFlip: false, float: false,
  },
  architect: {
    // Iron Blueprint: tall and unhurried, the lead hand open at chest height as if measuring you for demolition, the rear fist parked at the hip
    stance: { root: [0, -0.03, 0], hips: [0, -26, 0], spine: [0, 0, 0], chest: [-4, -6, 0], neck: [2, 6, 0], head: [-10, 24, 0],
      lArm: [-56, 22, 12], lFore: [-58, 0, 0], lHand: [-6, 0, 0], rArm: [-6, 10, -26], rFore: [-96, 0, 0], rHand: [0, 0, 0],
      ikL: [0.08, 0, 0.17], ikR: [-0.1, 0, -0.15], lFoot: [0, 12, 0], rFoot: [0, 36, 0] },
    // barely moves: the open hand drifts like a level settling, the head tilts as she sizes you up
    idle(P, t) { const ph = t * TAU / 90, b = Math.sin(ph); Pose.root(P, 0, Math.abs(b) * 0.008, 0); Pose.add(P, 'chest', b * 2, 0, 0); Pose.add(P, 'lFore', b * 5, 0, 0); Pose.add(P, 'lHand', -b * 8, 0, 0); Pose.add(P, 'head', 0, Math.sin(ph * 0.5) * 4, Math.sin(ph * 0.5) * 3); },
    walk: { period: 36, stride: 0.1, lift: 0.025 }, jumpFlip: false,
  },
  silat: {
    // Harimau silat: almost sitting on the floor, the weight sunk into the back leg, both hands clawed and weaving in front like a tiger's paws
    stance: { root: [0, -0.24, 0], hips: [18, -30, 0], spine: [10, 0, 0], chest: [8, -10, 0], neck: [-6, 6, 0], head: [-22, 22, 0],
      lArm: [-48, 30, 26], lFore: [-74, 0, 0], lHand: [40, 0, 0], rArm: [-22, 26, -36], rFore: [-112, 0, 0], rHand: [40, 0, 0],
      ikL: [0.24, 0, 0.26], ikR: [-0.2, 0, -0.22], lFoot: [0, 22, 0], rFoot: [0, 52, 0] },
    // bunga: the hands never stop flowing, and the body sways low from side to side
    idle(P, t) { const ph = t * TAU / 56, s = Math.sin(ph), c = Math.cos(ph); Pose.root(P, s * 0.03, Math.abs(c) * 0.012, 0); P[P_IKL + 1] += Math.abs(c) * 0.01; Pose.add(P, 'hips', 0, s * 6, 0);
      Pose.add(P, 'lArm', s * 10, c * 8, 0); Pose.add(P, 'lFore', c * 12, 0, 0); Pose.add(P, 'lHand', s * 18, 0, c * 10); Pose.add(P, 'rArm', -c * 8, s * 6, 0); Pose.add(P, 'rHand', -s * 16, 0, 0); Pose.add(P, 'head', 0, -s * 5, 0); },
    walk: { period: 24, stride: 0.1, lift: 0.03 }, jumpFlip: true,
  },
  kalari: {
    // Simha vadivu, the lion: a long forward lunge, torso upright, lead palm open at chest height, rear hand cocked at the hip
    stance: { root: [0, -0.15, 0], hips: [4, -34, 0], spine: [0, 0, 0], chest: [-2, -10, 0], neck: [2, 8, 0], head: [-8, 30, 0],
      lArm: [-70, 30, 12], lFore: [-34, 0, 0], lHand: [44, 0, 0], rArm: [-12, 24, -30], rFore: [-96, 0, 0], rHand: [36, 0, 0],
      ikL: [0.08, 0, 0.32], ikR: [-0.1, 0, -0.26], lFoot: [0, 10, 0], rFoot: [0, 60, 0] },
    // the breath of a kalari pit: slow and deep, the lead hand drawing a small circle as the weight rocks forward and back
    idle(P, t) { const ph = t * TAU / 64, s = Math.sin(ph), c = Math.cos(ph); Pose.root(P, 0, Math.abs(s) * 0.01, s * 0.02); Pose.add(P, 'chest', s * 3, 0, 0); Pose.add(P, 'lArm', s * 6, c * 6, 0); Pose.add(P, 'lHand', c * 12, 0, 0); Pose.add(P, 'rFore', s * 6, 0, 0); },
    walk: { period: 26, stride: 0.11, lift: 0.04 }, jumpFlip: true,
  },
  abyss: {
    // Drowned Fist: hunched and heavy, the lead claw hanging low and open, the other arm dead at his side; he watches you from under his brow
    stance: { root: [0, -0.1, 0], hips: [10, -24, 0], spine: [10, 0, 0], chest: [14, -10, 0], neck: [-4, 8, 0], head: [-18, 16, 0],
      lArm: [-42, 22, 30], lFore: [-46, 0, 0], lHand: [36, 0, 0], rArm: [8, 4, -22], rFore: [-24, 0, 0], rHand: [20, 0, 0],
      ikL: [0.16, 0, 0.2], ikR: [-0.16, 0, -0.18], lFoot: [0, 18, 0], rFoot: [0, 36, 0] },
    // slow heavy breathing; every few seconds the head jerks sideways, as if something moved inside him
    idle(P, t) { const ph = t * TAU / 84, b = Math.sin(ph); Pose.root(P, 0, Math.abs(b) * 0.012, 0); Pose.add(P, 'chest', b * 4, 0, 0); Pose.add(P, 'lArm', 0, 0, b * 4); Pose.add(P, 'rArm', 0, 0, -b * 3); Pose.add(P, 'lHand', b * 10, 0, 0);
      const tw = ((t % 170) + 170) % 170; if (tw < 8) Pose.add(P, 'head', 0, Math.sin(tw * 1.9) * 12, Math.sin(tw * 2.3) * 9); },
    walk: { period: 46, stride: 0.08, lift: 0.015 }, jumpFlip: false,
  },
};
const STYLE_LIST = ['shoto', 'brawler', 'grappler', 'kickbox', 'mystic', 'boxer', 'breaker', 'kungfu', 'lucha', 'bancho', 'capoeira', 'tagger', 'taekwondo', 'sumo', 'dj', 'mma', 'wingchun', 'savate', 'escrima', 'silat', 'kalari', 'boss', 'architect', 'abyss'];
const STYLE_NAMES = { shoto: 'Street Kenpo', brawler: 'Street Brawler', grappler: 'Wrestler', kickbox: 'Muay Thai', mystic: 'Shadow Arts', boxer: 'Street Boxer', breaker: 'B-Girl Breaking', kungfu: 'Iron Crane Kung Fu', lucha: 'Lucha Libre', bancho: 'Bancho Kenka', capoeira: 'Capoeira', tagger: 'Night Tagger', taekwondo: 'Street Taekwondo', sumo: 'Street Sumo', dj: 'Soundclash', mma: 'Mixed Martial Arts', wingchun: 'Wing Chun', savate: 'Savate', escrima: 'Kali Escrima', silat: 'Harimau Silat', kalari: 'Kalaripayattu', boss: 'Black Sun', architect: 'Iron Blueprint', abyss: 'Drowned Fist' };

const _stanceCache = new Map();
function stanceBase(style) {
  let P = _stanceCache.get(style);
  if (!P) { P = Pose.from(STYLES[style].stance); _stanceCache.set(style, P); }
  return P;
}

/* ---------------------------------------------------- generic state poses */
const GEN = {
  crouch: s => over(stanceBase(s), { root: [0, -0.34, 0.0], hips: [18, -28, 0], spine: [12, 0, 0], chest: [8, -4, 0], head: [-22, 24, 0],
    lArm: [-58, 30, 22], lFore: [-110, 0, 0], rArm: [-36, 24, -22], rFore: [-128, 0, 0], ikL: [0.13, 0, 0.2], ikR: [-0.13, 0, -0.22] }),
  prejump: s => over(stanceBase(s), { root: [0, -0.16, 0], hips: [12, -20, 0], chest: [10, 0, 0], ikL: [0.1, 0, 0.12], ikR: [-0.1, 0, -0.12] }),
  jumpUp: s => over(stanceBase(s), { root: [0, 0.02, 0], hips: [-4, -20, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [-6, 20, 0],
    lThigh: [-70, 0, 8], lShin: [95, 0, 0], lFoot: [30, 0, 0], rThigh: [-35, 0, -8], rShin: [110, 0, 0], rFoot: [40, 0, 0], fk: 'lr',
    lArm: [-70, 30, 30], lFore: [-90, 0, 0], rArm: [-50, 20, -30], rFore: [-110, 0, 0] }),
  jumpTuck: s => over(stanceBase(s), { root: [0, 0.12, 0], hips: [10, -20, 0], chest: [14, 0, 0], head: [-10, 20, 0],
    lThigh: [-105, 0, 10], lShin: [130, 0, 0], lFoot: [30, 0, 0], rThigh: [-95, 0, -10], rShin: [135, 0, 0], rFoot: [30, 0, 0], fk: 'lr',
    lArm: [-60, 20, 30], lFore: [-110, 0, 0], rArm: [-50, 20, -30], rFore: [-110, 0, 0] }),
  jumpFall: s => over(stanceBase(s), { root: [0, -0.02, 0], hips: [0, -22, 0], chest: [4, 0, 0], head: [-6, 22, 0],
    lThigh: [-40, 0, 8], lShin: [50, 0, 0], lFoot: [20, 0, 0], rThigh: [-10, 0, -8], rShin: [55, 0, 0], rFoot: [25, 0, 0], fk: 'lr',
    lArm: [-50, 30, 35], lFore: [-80, 0, 0], rArm: [-30, 20, -35], rFore: [-90, 0, 0] }),
  land: s => over(stanceBase(s), { root: [0, -0.18, 0], hips: [14, -24, 0], chest: [10, 0, 0] }),
  dashF: s => over(stanceBase(s), { root: [0, -0.1, 0.05], hips: [22, -20, 0], chest: [12, 0, 0], head: [-26, 20, 0],
    lArm: [-20, 20, 30], lFore: [-90, 0, 0], rArm: [30, 10, -20], rFore: [-90, 0, 0], ikL: [0.08, 0.04, 0.3], ikR: [-0.1, 0.06, -0.32] }),
  dashB: s => over(stanceBase(s), { root: [0, -0.02, -0.05], hips: [-14, -24, 0], chest: [-10, 0, 0], head: [6, 24, 0],
    lArm: [-70, 30, 30], lFore: [-100, 0, 0], rArm: [-50, 20, -30], rFore: [-110, 0, 0],
    lThigh: [-50, 0, 6], lShin: [70, 0, 0], rThigh: [-10, 0, -6], rShin: [60, 0, 0], fk: 'lr' }),
  block: s => over(stanceBase(s), { root: [0, -0.1, -0.03], hips: [6, -20, 0], chest: [10, -10, 0], neck: [10, 0, 0], head: [6, 24, 0],
    lArm: [-80, 44, 30], lFore: [-128, 0, 0], lHand: [0, 0, 0], rArm: [-70, 20, -20], rFore: [-134, 0, 0] }),
  blockLow: s => over(GEN.crouch(s), { chest: [14, -10, 0], head: [-4, 24, 0], lArm: [-76, 44, 30], lFore: [-128, 0, 0], rArm: [-64, 20, -20], rFore: [-134, 0, 0] }),
  hitHigh: s => over(stanceBase(s), { root: [0, -0.06, -0.06], hips: [-8, -22, 0], spine: [-12, 0, 0], chest: [-14, 6, 0], neck: [-12, 0, 0], head: [-24, 30, 10],
    lArm: [-10, 20, 40], lFore: [-40, 0, 0], rArm: [10, 0, -36], rFore: [-50, 0, 0] }),
  hitMid: s => over(stanceBase(s), { root: [0, -0.1, -0.05], hips: [14, -18, 0], spine: [18, 0, 0], chest: [20, 4, 0], neck: [14, 0, 0], head: [6, 20, 0],
    lArm: [-36, 30, 8], lFore: [-70, 0, 0], rArm: [-30, -10, -8], rFore: [-74, 0, 0] }),
  hitCrouch: s => over(GEN.crouch(s), { chest: [-16, 8, 0], head: [-26, 30, 0], lArm: [-20, 20, 40], lFore: [-40, 0, 0], rArm: [0, 0, -40], rFore: [-50, 0, 0] }),
  airHit: s => over(stanceBase(s), { root: [0, 0, 0], hips: [-26, -22, 0], spine: [-14, 0, 0], chest: [-14, 0, 0], neck: [-10, 0, 0], head: [-20, 20, 0],
    lArm: [20, 10, 60], lFore: [-30, 0, 0], rArm: [30, 0, -60], rFore: [-40, 0, 0],
    lThigh: [-40, 0, 10], lShin: [60, 0, 0], rThigh: [-10, 0, -10], rShin: [40, 0, 0], lFoot: [30, 0, 0], rFoot: [30, 0, 0], fk: 'lr' }),
  lie: (s, D) => Pose.from({ root: [0, -(D.hipY - 0.1), -0.1], hips: [-90, 0, 0], spine: [-4, 0, 0], chest: [0, 0, 0], neck: [6, 0, 0], head: [8, 30, 0],
    lArm: [10, 0, 70], lFore: [-20, 0, 0], rArm: [20, 0, -64], rFore: [-30, 0, 0], lThigh: [-8, 0, 10], lShin: [12, 0, 0], lFoot: [30, 0, 0],
    rThigh: [-2, 0, -8], rShin: [24, 0, 0], rFoot: [20, 0, 0] }),
  sit: (s, D) => Pose.from({ root: [0, -(D.hipY - 0.13), -0.05], hips: [-20, -10, 0], spine: [20, 0, 0], chest: [10, 0, 0], head: [-10, 20, 0],
    lArm: [20, 10, 20], lFore: [-20, 0, 0], rArm: [30, 0, -20], rFore: [-20, 0, 0], lThigh: [-60, 0, 10], lShin: [100, 0, 0], lFoot: [-20, 0, 0],
    rThigh: [-80, 0, -10], rShin: [60, 0, 0], rFoot: [0, 0, 0] }),
  parryHigh: s => over(stanceBase(s), { root: [0, -0.06, 0.04], hips: [0, -40, 0], chest: [-4, -10, 0], head: [-6, 34, 0],
    lArm: [-104, 46, 4], lFore: [-52, 0, 0], lHand: [-50, 0, 0], rArm: [-30, 20, -24], rFore: [-124, 0, 0] }),
  parryLow: s => over(GEN.crouch(s), { lArm: [-38, 40, 18], lFore: [-12, 0, 0], lHand: [-40, 0, 0], ikL: [0.1, 0.06, 0.25] }),
  parryAir: s => over(GEN.jumpFall(s), { lArm: [-104, 46, 4], lFore: [-52, 0, 0], lHand: [-50, 0, 0] }),
  thrown: s => over(stanceBase(s), { root: [0, 0, 0], hips: [-30, 0, 0], chest: [-20, 0, 0], head: [-20, 0, 0],
    lArm: [-150, 0, 40], lFore: [-20, 0, 0], rArm: [-150, 0, -40], rFore: [-20, 0, 0],
    lThigh: [-30, 0, 10], lShin: [50, 0, 0], rThigh: [-50, 0, -10], rShin: [40, 0, 0], fk: 'lr' }),
  grabbed: s => over(stanceBase(s), { root: [0, -0.05, -0.02], hips: [-6, -10, 0], chest: [-14, 0, 0], head: [-14, 10, 0],
    lArm: [-40, 20, 30], lFore: [-80, 0, 0], rArm: [-40, -10, -30], rFore: [-80, 0, 0] }),
  dizzy: s => over(stanceBase(s), { root: [0, -0.12, 0], hips: [10, -10, 0], chest: [14, 0, 6], head: [16, 0, 14], lArm: [10, 0, 14], lFore: [-20, 0, 0], rArm: [10, 0, -14], rFore: [-20, 0, 0] }),
  taunt: s => over(stanceBase(s), { root: [0, -0.02, 0], hips: [0, -10, 0], chest: [-6, 10, 0], head: [-14, 10, 0], lArm: [-100, 40, 40], lFore: [-60, 0, 0], lHand: [-60, 0, 0], rArm: [0, 0, -15], rFore: [-20, 0, 0] }),
};
const _genCache = new Map();
function genPose(name, style, D) {
  const k = name + style + (D ? D.hipY.toFixed(3) : '');
  let P = _genCache.get(k);
  if (!P) { P = GEN[name](style, D); _genCache.set(k, P); }
  return P;
}

/* ------------------------------------------------------- win / intro */
const WIN_POSES = {
  shoto: [{ root: [0, -0.01, 0], hips: [0, -16, 0], chest: [-6, 10, 0], head: [-10, 16, -6], lArm: [8, 0, 12], lFore: [-36, 0, 0], rArm: [-88, -6, -8], rFore: [-6, 0, 0], rHand: [0, 0, 0], ikL: [0.09, 0, 0.06], ikR: [-0.1, 0, -0.08] }], // hand in pocket, points the opponent down
  brawler: [{ root: [0, 0, 0], hips: [0, -10, 0], chest: [-6, 10, 0], head: [-14, 10, 0], lArm: [-160, 10, 20], lFore: [-30, 0, 0], rArm: [0, 0, -20], rFore: [-60, 0, 0], ikL: [0.08, 0, 0.08], ikR: [-0.12, 0, -0.1] }],
  grappler: [{ root: [0, -0.02, 0], hips: [0, 0, 0], chest: [-8, 0, 0], head: [-16, 0, 0], lArm: [0, 0, 85], lFore: [-110, 0, 0], rArm: [0, 0, -85], rFore: [-110, 0, 0], ikL: [0.18, 0, 0.02], ikR: [-0.18, 0, -0.02] }],
  kickbox: [{ root: [0, 0, 0], hips: [0, -50, 0], chest: [-8, 0, 0], head: [-8, 40, 0], lArm: [-80, 30, 20], lFore: [-120, 0, 0], rArm: [-60, 20, -20], rFore: [-130, 0, 0], lThigh: [0, 0, 95], lShin: [0, 0, 0], lFoot: [30, 0, 0], ikR: [-0.04, 0, -0.04], fk: 'l' }],
  mystic: [{ root: [0, 0.12, 0], hips: [0, 0, 0], chest: [-4, 0, 0], head: [-6, 0, 0], lArm: [-70, -70, 20], lFore: [-120, 0, 0], rArm: [-70, 70, -20], rFore: [-120, 0, 0], ikL: [0.04, 0.1, 0.04], ikR: [-0.04, 0.12, -0.04], lFoot: [40, 0, 0], rFoot: [40, 0, 0] }],
  boxer: [{ root: [0, 0, 0], hips: [0, -10, 0], chest: [-10, 0, 0], head: [-20, 0, 0], lArm: [-170, 0, 30], lFore: [-20, 0, 0], rArm: [-170, 0, -30], rFore: [-20, 0, 0], ikL: [0.1, 0, 0.06], ikR: [-0.1, 0, -0.06] }],
  breaker: [{ root: [0, -0.6, 0], hips: [-30, -20, 20], spine: [10, 0, 0], chest: [20, 0, -10], head: [-30, 20, 0], lArm: [40, 0, 30], lFore: [-4, 0, 0], lHand: [-60, 0, 0], rArm: [-60, -20, -60], rFore: [-90, 0, 0], lThigh: [-120, 0, 30], lShin: [130, 0, 0], rThigh: [-80, 0, -40], rShin: [20, 0, 0], fk: 'lr' }],
  kungfu: [{ root: [0, -0.02, 0], hips: [0, -6, 0], chest: [8, 0, 0], head: [6, 6, 0], lArm: [-64, -44, 10], lFore: [-96, 0, 0], lHand: [-10, 0, 0], rArm: [-62, 40, -12], rFore: [-100, 0, 0], ikL: [0.08, 0, 0.04], ikR: [-0.08, 0, -0.02] }],
  lucha: [{ root: [0, 0, 0], hips: [0, -14, 0], chest: [-10, 10, 0], head: [-20, 0, 0], lArm: [-176, 0, 14], lFore: [-12, 0, 0], rArm: [10, 30, -30], rFore: [-100, 0, 0], rHand: [0, 0, 0], ikL: [0.14, 0, 0.06], ikR: [-0.14, 0, -0.04] }],
  bancho: [{ root: [0, 0, 0], hips: [-6, -10, 0], chest: [-12, 0, 0], head: [-16, 10, 0], lArm: [-6, 10, 14], lFore: [-30, 0, 0], rArm: [-150, -10, -20], rFore: [-40, 0, 0], ikL: [0.12, 0, 0.06], ikR: [-0.12, 0, -0.06] }], // finger to the sky
  capoeira: [{ root: [0, -0.04, 0], hips: [0, -14, 0], chest: [-6, 10, 0], head: [-10, 10, 0], lArm: [-30, 0, 120], lFore: [-30, 0, 0], rArm: [-30, 0, -120], rFore: [-30, 0, 0], ikL: [0.12, 0, 0.02], ikR: [-0.1, 0.06, -0.08] }],
  tagger: [{ root: [0, -0.02, 0], hips: [0, -30, 0], chest: [-6, 10, 0], head: [-10, 20, 0], lArm: [-20, 0, 20], lFore: [-110, 0, 0], rArm: [-130, -10, -10], rFore: [-20, 0, 0], rHand: [-30, 0, 0], ikL: [0.1, 0, 0.06], ikR: [-0.1, 0, -0.08] }], // can raised
  taekwondo: [{ root: [0, 0, 0], hips: [0, -20, 0], chest: [-6, 12, 0], head: [-8, 14, -8], lArm: [10, 0, 16], lFore: [-30, 0, 0], rArm: [-150, 10, -26], rFore: [-36, 0, 0], rHand: [0, 0, 0], ikL: [0.08, 0, 0.05], ikR: [-0.06, 0, -0.06], rFoot: [0, 20, 0] }], // hop and a peace sign
  sumo: [{ root: [0, -0.17, 0], hips: [8, -60, 0], chest: [-6, 12, 0], head: [-16, 34, 0], lArm: [-20, 0, 96], lFore: [-12, 0, 0], lHand: [-20, 0, 0], rArm: [-20, 0, -96], rFore: [-12, 0, 0], rHand: [-20, 0, 0], ikL: [0.25, 0, 0.21], ikR: [-0.25, 0, -0.18], lFoot: [0, -20, 0], rFoot: [0, -50, 0] }], // shiko, arms spread
  mma: [{ root: [0, 0, 0], hips: [0, -12, 0], chest: [-12, 6, 0], head: [-24, 8, 0], lArm: [-24, 10, 26], lFore: [-96, 0, 0], rArm: [-168, 0, -16], rFore: [-12, 0, 0], ikL: [0.12, 0, 0.06], ikR: [-0.12, 0, -0.06] }], // fist to the sky, chest out
  dj: [{ root: [0, 0, 0], hips: [0, -14, 0], chest: [-8, 8, 0], head: [-12, 10, 6], lArm: [-150, 0, 28], lFore: [-28, 0, 0], rArm: [-120, 20, -60], rFore: [-150, 0, 0], ikL: [0.1, 0, 0.06], ikR: [-0.1, 0, -0.06] }], // one hand on the cans, one hand up
  wingchun: [{ root: [0, -0.02, 0], hips: [0, -6, 0], chest: [-2, 0, 0], head: [-4, 4, 0], lArm: [-60, 40, 0], lFore: [-80, 0, 0], lHand: [-80, 0, 0], rArm: [-56, 30, 0], rFore: [-96, 0, 0], ikL: [0.08, 0, 0.02], ikR: [-0.08, 0, -0.02] }], // fist in palm salute
  savate: [{ root: [0, 0, 0], hips: [0, -20, 0], chest: [-6, 10, 0], head: [-10, 12, -6], lArm: [6, 0, 14], lFore: [-20, 0, 0], rArm: [-150, -20, -20], rFore: [-90, 0, 0], rHand: [-20, 0, 0], ikL: [0.08, 0, 0.05], ikR: [-0.06, 0, -0.08], rFoot: [0, 30, 0] }], // tips the cap
  escrima: [{ root: [0, 0, 0], hips: [0, -12, 0], chest: [-8, 8, 0], head: [-12, 8, 0], lArm: [-40, 0, 70], lFore: [-30, 0, 0], lHand: [-30, 0, 0], rArm: [-150, 10, -20], rFore: [-30, 0, 0], rHand: [-50, 0, 0], ikL: [0.12, 0, 0.05], ikR: [-0.12, 0, -0.06] }], // one stick high, one out wide
  boss: [{ root: [0, 0.04, 0], hips: [0, 0, 0], chest: [-14, 0, 0], head: [-26, 0, 0], lArm: [-30, 0, 70], lFore: [-30, 0, 0], rArm: [-30, 0, -70], rFore: [-30, 0, 0], ikL: [0.16, 0, 0.06], ikR: [-0.16, 0, -0.06] }],
  silat: [{ root: [0, -0.32, 0], hips: [26, -20, 0], chest: [16, -6, 0], head: [-30, 16, 0], lArm: [-60, 30, 30], lFore: [-60, 0, 0], lHand: [50, 0, 0], rArm: [10, 20, -40], rFore: [-90, 0, 0], rHand: [40, 0, 0], ikL: [0.26, 0, 0.3], ikR: [-0.24, 0, -0.18] }], // down low like a tiger over its kill
  kalari: [{ root: [0, 0.02, 0], chest: [-6, 0, 0], head: [-10, 0, 0], lArm: [-90, 40, 20], lFore: [-60, 0, 0], lHand: [40, 0, 0], rArm: [-150, -10, -20], rFore: [-40, 0, 0], rHand: [60, 0, 0], ikL: [0.04, 0.34, 0.16], ikR: [-0.06, 0, -0.04] }], // one leg drawn up, one hand raised: the peacock
  abyss: [{ root: [0, 0, 0], hips: [6, -10, 0], chest: [10, -6, 0], head: [8, 14, 0], lArm: [-96, -16, 8], lFore: [-14, 0, 0], lHand: [46, 0, 0], rArm: [10, 0, -18], rFore: [-16, 0, 0], rHand: [20, 0, 0], ikL: [0.14, 0, 0.12], ikR: [-0.14, 0, -0.1] }], // a claw held out at head height, as if there is still a skull in it
  architect: [{ root: [0, 0, 0], hips: [0, -16, 0], chest: [-8, 10, 0], head: [-16, 14, -6], lArm: [-16, -62, 8], lFore: [-94, 0, 0], rArm: [-22, 62, -8], rFore: [-92, 0, 0], ikL: [0.08, 0, 0.06], ikR: [-0.1, 0, -0.06] }], // arms folded, chin up: already bored
};
const INTRO_POSES = {
  shoto: [{ root: [0, 0, 0], hips: [0, -12, 0], chest: [-4, 8, 0], head: [-6, -14, 8], lArm: [8, 0, 12], lFore: [-36, 0, 0], rArm: [-96, 30, -10], rFore: [-70, 0, 0], rHand: [0, 0, 20], ikL: [0.09, 0, 0.04], ikR: [-0.09, 0, -0.06] }],    // hand in pocket, cracks his knuckles, head tilt
  brawler: [{ root: [0, 0, 0], hips: [0, 0, 0], chest: [0, 20, 0], head: [-10, 0, 0], lArm: [-90, -40, 10], lFore: [-90, 0, 0], rArm: [-90, 40, -10], rFore: [-90, 0, 0], ikL: [0.1, 0, 0.05], ikR: [-0.1, 0, -0.05] }], // knuckle crack
  grappler: [{ root: [0, 0, 0], hips: [0, 0, 0], chest: [-10, 0, 0], head: [-20, 0, 0], lArm: [-90, 0, 80], lFore: [-90, 0, 0], rArm: [-90, 0, -80], rFore: [-90, 0, 0], ikL: [0.18, 0, 0], ikR: [-0.18, 0, 0] }],
  kickbox: [{ root: [0, -0.1, 0], hips: [20, 0, 0], chest: [30, 0, 0], head: [20, 0, 0], lArm: [-90, -10, 0], lFore: [-120, 0, 0], rArm: [-90, 10, 0], rFore: [-120, 0, 0], ikL: [0.1, 0, 0.1], ikR: [-0.1, 0, -0.1] }], // wai kru bow
  mystic: [{ root: [0, 0.18, 0], hips: [0, 0, 0], chest: [0, 0, 0], head: [10, 0, 0], lArm: [-90, -60, 0], lFore: [-90, 0, 0], rArm: [-90, 60, 0], rFore: [-90, 0, 0], ikL: [0.03, 0.15, 0.02], ikR: [-0.03, 0.17, -0.02] }],
  boxer: [{ root: [0, 0, 0], hips: [0, 0, 0], chest: [0, 0, 0], head: [-6, 0, 0], lArm: [-80, -30, 10], lFore: [-110, 0, 0], rArm: [-80, 30, -10], rFore: [-110, 0, 0], ikL: [0.1, 0, 0.05], ikR: [-0.1, 0, -0.05] }], // glove tap
  breaker: [{ root: [0, -0.02, 0], hips: [0, -20, 0], chest: [-6, 14, 0], head: [-6, -10, 10], lArm: [-80, -54, 10], lFore: [-112, 0, 0], rArm: [-76, 52, -10], rFore: [-110, 0, 0], ikL: [0.16, 0, 0.06], ikR: [-0.16, 0, -0.06] }], // arms crossed
  kungfu: [{ root: [0, -0.02, 0], hips: [0, -20, 0], chest: [-4, 0, 0], head: [-6, 20, 0], lArm: [-30, 0, 100], lFore: [-20, 0, 0], lHand: [60, 0, 0], rArm: [-30, 0, -100], rFore: [-20, 0, 0], rHand: [60, 0, 0], lThigh: [-90, 0, 4], lShin: [100, 0, 0], lFoot: [30, 0, 0], ikR: [-0.04, 0, -0.04], fk: 'l' }], // crane
  lucha: [{ root: [0, 0, 0], hips: [0, 0, 0], chest: [-14, 0, 0], head: [-22, 0, 0], lArm: [-40, 0, 110], lFore: [-20, 0, 0], rArm: [-40, 0, -110], rFore: [-20, 0, 0], ikL: [0.16, 0, 0.02], ikR: [-0.16, 0, -0.02] }], // crowd pop
  bancho: [{ root: [0, -0.3, 0], hips: [30, -10, 0], spine: [10, 0, 0], chest: [6, 0, 0], head: [-24, 10, 0], lArm: [-20, 20, 30], lFore: [-60, 0, 0], rArm: [-30, -10, -30], rFore: [-60, 0, 0], ikL: [0.2, 0, 0.1], ikR: [-0.2, 0, -0.04] }], // yankee squat
  capoeira: [{ root: [0, -0.08, 0], hips: [6, -20, 0], chest: [0, 10, 0], head: [-8, 6, 0], lArm: [-80, -30, 20], lFore: [-70, 0, 0], rArm: [-60, 40, -30], rFore: [-110, 0, 0], ikL: [0.14, 0, 0.12], ikR: [-0.14, 0, -0.1] }],
  tagger: [{ root: [0, 0, 0], hips: [0, -10, 0], chest: [0, 0, 0], head: [-6, 10, 0], lArm: [-20, 10, 14], lFore: [-30, 0, 0], rArm: [-100, -10, -10], rFore: [-80, 0, 0], rHand: [-20, 0, 0], ikL: [0.1, 0, 0.04], ikR: [-0.1, 0, -0.04] }], // shaking the can
  taekwondo: [{ root: [0, -0.02, 0], hips: [20, 0, 0], chest: [26, 0, 0], head: [18, 0, 0], lArm: [-10, 0, 12], lFore: [-20, 0, 0], rArm: [-10, 0, -12], rFore: [-20, 0, 0], ikL: [0.06, 0, 0.02], ikR: [-0.06, 0, -0.02] }], // a crisp bow
  sumo: [{ root: [0, -0.17, 0], hips: [16, -50, 0], chest: [8, 14, 0], head: [-14, 26, 0], lArm: [-80, -40, 10], lFore: [-50, 0, 0], lHand: [-10, 0, 0], rArm: [-80, 40, -10], rFore: [-50, 0, 0], rHand: [-10, 0, 0], ikL: [0.23, 0, 0.21], ikR: [-0.23, 0, -0.18], lFoot: [0, -14, 0], rFoot: [0, -44, 0] }], // clap before the charge
  mma: [{ root: [0, -0.02, 0], hips: [0, -16, 0], chest: [4, 0, 0], head: [-6, 0, 0], lArm: [-70, -20, 16], lFore: [-120, 0, 0], rArm: [-70, 20, -16], rFore: [-120, 0, 0], ikL: [0.12, 0, 0.06], ikR: [-0.12, 0, -0.06] }], // knocks his wrapped fists together
  dj: [{ root: [0, 0, 0], hips: [0, -10, 0], chest: [-4, 0, 0], head: [10, 0, 0], lArm: [-106, -10, 70], lFore: [-142, 0, 0], lHand: [0, 0, 20], rArm: [-106, 10, -70], rFore: [-142, 0, 0], rHand: [0, 0, -20], ikL: [0.1, 0, 0.04], ikR: [-0.1, 0, -0.04] }], // both hands on the headphones
  wingchun: [{ root: [0, -0.06, 0], hips: [0, 0, 0], chest: [6, 0, 0], head: [6, 0, 0], lArm: [-60, 40, 0], lFore: [-80, 0, 0], lHand: [-80, 0, 0], rArm: [-56, 30, 0], rFore: [-96, 0, 0], ikL: [0.1, 0, 0.02], ikR: [-0.1, 0, -0.02] }], // bows over the fist-in-palm salute
  savate: [{ root: [0, 0, 0], hips: [0, -10, 0], chest: [-4, 6, 0], head: [-4, 4, 0], lArm: [-20, 20, 20], lFore: [-120, 0, 0], rArm: [-110, -10, -30], rFore: [-120, 0, 0], ikL: [0.08, 0, 0.05], ikR: [-0.08, 0, -0.05] }], // straightens his cuffs
  escrima: [{ root: [0, -0.04, 0], hips: [0, -20, 0], chest: [0, 10, 0], head: [-6, 10, 0], lArm: [-100, 40, 40], lFore: [-90, 0, 0], lHand: [-20, 0, 0], rArm: [-100, 30, -40], rFore: [-90, 0, 0], rHand: [-20, 0, 0], ikL: [0.14, 0, 0.1], ikR: [-0.14, 0, -0.1] }], // sticks crossed in salute
  boss: [{ root: [0, 0.02, 0], hips: [0, 0, 0], chest: [-10, 0, 0], head: [-20, 0, 0], lArm: [-60, 0, 60], lFore: [-90, 0, 0], rArm: [-60, 0, -60], rFore: [-90, 0, 0], ikL: [0.15, 0, 0.05], ikR: [-0.15, 0, -0.05] }],
  silat: [{ hips: [0, -10, 0], chest: [-4, 0, 0], head: [6, 0, 0], lArm: [-40, -30, 10], lFore: [-100, 0, 0], rArm: [-40, 30, -10], rFore: [-100, 0, 0], ikL: [0.06, 0, 0.04], ikR: [-0.06, 0, -0.02] }], // sembah: palms together at the chest
  kalari: [{ root: [0, -0.3, 0], hips: [40, -10, 0], chest: [30, 0, 0], head: [10, 0, 0], rArm: [-50, 0, -10], rFore: [-6, 0, 0], rHand: [50, 0, 0], lArm: [-20, 20, 20], lFore: [-90, 0, 0], ikL: [0.1, 0, 0.26], ikR: [-0.12, 0, -0.2] }], // vandanam: a hand to the floor of the pit before the fight
  abyss: [{ root: [0, -0.18, 0], hips: [30, 0, 0], spine: [16, 0, 0], chest: [26, 0, 0], neck: [20, 0, 0], head: [30, 0, 0], lArm: [30, 0, 12], lFore: [-10, 0, 0], rArm: [30, 0, -12], rFore: [-10, 0, 0], ikL: [0.14, 0, 0.06], ikR: [-0.14, 0, -0.04] }], // hunched over, head hanging, until it lifts
  architect: [{ root: [0, 0, 0], hips: [0, -20, 0], chest: [-10, 6, 0], head: [-22, 20, 0], lArm: [-64, 12, 10], lFore: [-6, 0, 0], lHand: [50, 0, 0], rArm: [16, 20, -20], rFore: [-100, 0, 0], ikL: [0.08, 0, 0.1], ikR: [-0.1, 0, -0.08] }], // palm down at the floor: kneel
};

/* ---------------------------------------------- per-frame pose functions */
/* ------------------------------------------------------------- taunts
   Fourteen taunts, each two key poses over the style's stance: a loop between
   them (or a one-way switch at `once`), eased in from and out to the stance.
   Every style has a set of four, picked by the direction held while taunting:
   neutral, forward, back, down. */
const TAUNT_SETS = {
  shoto: ['beckon', 'crack', 'brush', 'squat'], brawler: ['flex', 'crack', 'laugh', 'squat'], grappler: ['flex', 'clap', 'laugh', 'bow'],
  kickbox: ['beckon', 'bow', 'crack', 'bounce'], mystic: ['beckon', 'wave', 'bow', 'squat'], boxer: ['bounce', 'brush', 'shrug', 'crack'],
  breaker: ['bounce', 'dance', 'wave', 'squat'], kungfu: ['beckon', 'bow', 'brush', 'squat'], lucha: ['point', 'flex', 'clap', 'dance'],
  bancho: ['point', 'squat', 'crack', 'brush'], capoeira: ['bounce', 'dance', 'clap', 'wave'], tagger: ['shrug', 'wave', 'dance', 'squat'],
  taekwondo: ['bounce', 'bow', 'beckon', 'crack'], sumo: ['flex', 'clap', 'squat', 'laugh'], dj: ['shrug', 'dance', 'clap', 'wave'],
  mma: ['point', 'crack', 'shrug', 'brush'], wingchun: ['beckon', 'bow', 'brush', 'check'], savate: ['shrug', 'bow', 'wave', 'brush'],
  escrima: ['point', 'bow', 'clap', 'dance'], boss: ['laugh', 'beckon', 'crack', 'bow'], silat: ['beckon', 'bow', 'brush', 'squat'], kalari: ['bow', 'flex', 'beckon', 'squat'], abyss: ['beckon', 'laugh', 'crack', 'squat'], architect: ['check', 'clap', 'brush', 'bow'],
};
const TAUNT_DIRS = ['NEUTRAL', 'FORWARD', 'BACK', 'DOWN'];
const TAUNT_NAMES = { beckon: 'Come on', flex: 'Flex', shrug: 'Shrug', bounce: 'Bounce', point: 'Call out', laugh: 'Laugh', brush: 'Brush off', clap: 'Slow clap',
  crack: 'Neck crack', wave: 'Bye-bye', squat: 'Squat stare', dance: 'Two-step', check: 'Check watch', bow: 'Mock bow' };
const TAUNT_KEYS = {
  // lead hand out, palm up, fingers curling "come on"; rear hand on the hip
  beckon: { len: 70, rate: 0.36,
    a: { hips: [0, -14, 0], chest: [-6, 8, 0], head: [-10, 14, -6], lArm: [-82, 18, 8], lFore: [-18, 0, 0], lHand: [14, 0, 0], rArm: [6, 0, -20], rFore: [-74, 0, 0], rHand: [-20, 0, 0] },
    b: { hips: [0, -14, 0], chest: [-6, 8, 0], head: [-12, 14, -4], lArm: [-76, 18, 8], lFore: [-64, 0, 0], lHand: [-76, 0, 0], rArm: [6, 0, -20], rFore: [-74, 0, 0], rHand: [-20, 0, 0] } },
  // double biceps, then a crunched "most muscular"
  flex: { len: 80, rate: 0.13,
    a: { root: [0, -0.03, 0], hips: [0, -6, 0], chest: [-10, 0, 0], head: [-16, 4, 0], lArm: [0, 0, 82], lFore: [-122, 0, 0], rArm: [0, 0, -82], rFore: [-122, 0, 0] },
    b: { root: [0, -0.08, 0], hips: [10, -6, 0], spine: [6, 0, 0], chest: [14, 0, 0], head: [2, 4, 0], lArm: [-34, -34, 36], lFore: [-96, 0, 0], rArm: [-34, 34, -36], rFore: [-96, 0, 0] } },
  // palms up, shoulders up, head tilting side to side: "that's it?"
  shrug: { len: 64, rate: 0.2,
    a: { hips: [0, -4, 0], chest: [-6, 22, 0], head: [-6, 10, 12], lArm: [-6, 56, 18], lFore: [-92, 0, 0], lHand: [0, 0, 50], rArm: [-6, -56, -18], rFore: [-92, 0, 0], rHand: [0, 0, -50] },
    b: { root: [0, 0.025, 0], hips: [0, -4, 0], chest: [-10, 22, 0], head: [-8, 10, -12], lArm: [-10, 64, 30], lFore: [-86, 0, 0], lHand: [0, 0, 50], rArm: [-10, -64, -30], rFore: [-86, 0, 0], rHand: [0, 0, -50] } },
  // hands down, chin out, bouncing on the toes with a foot shuffle
  bounce: { len: 72, rate: 0.5, hop: 0.045, shuffle: 0.07,
    a: { hips: [0, -16, 0], chest: [-8, 8, 0], head: [-16, 16, 8], lArm: [12, 0, 12], lFore: [-30, 0, 0], rArm: [12, 0, -12], rFore: [-30, 0, 0] },
    b: { hips: [0, -16, 0], chest: [-8, 8, 0], head: [-16, 16, -8], lArm: [4, 0, 18], lFore: [-40, 0, 0], rArm: [4, 0, -18], rFore: [-40, 0, 0] } },
  // points at the opponent, then thumbs at their own chest
  point: { len: 70, once: 0.45,
    a: { hips: [0, -26, 0], chest: [-6, -8, 0], head: [-10, 22, 0], lArm: [-90, -4, 4], lFore: [-4, 0, 0], lHand: [0, 0, 0], rArm: [8, 0, -16], rFore: [-60, 0, 0] },
    b: { hips: [0, -10, 0], chest: [-12, 12, 0], head: [-18, 10, 0], lArm: [-36, -52, 22], lFore: [-124, 0, 0], lHand: [-20, 0, 0], rArm: [8, 0, -16], rFore: [-60, 0, 0] } },
  // arms wide, head thrown back, shaking with laughter
  laugh: { len: 80, rate: 0.9,
    a: { root: [0, 0.02, 0], hips: [0, -6, 0], spine: [-8, 0, 0], chest: [-16, 0, 0], neck: [-10, 0, 0], head: [-26, 6, 0], lArm: [-30, 0, 70], lFore: [-30, 0, 0], rArm: [-30, 0, -70], rFore: [-30, 0, 0] },
    b: { root: [0, 0.035, 0], hips: [0, -6, 0], spine: [-6, 0, 0], chest: [-12, 0, 0], neck: [-8, 0, 0], head: [-20, 6, 0], lArm: [-34, 0, 74], lFore: [-36, 0, 0], rArm: [-34, 0, -74], rFore: [-36, 0, 0] } },
  // rear hand flicks dust off the lead shoulder, twice, head turned away: "you missed a spot"
  brush: { len: 66, rate: 0.42,
    a: { hips: [0, -20, 0], chest: [-4, 4, 0], head: [-8, -10, 14], lArm: [6, 0, 14], lFore: [-30, 0, 0], rArm: [-74, 58, -8], rFore: [-112, 0, 0], rHand: [0, 0, -30] },
    b: { hips: [0, -20, 0], chest: [-4, 6, 0], head: [-8, -12, 14], lArm: [6, 0, 14], lFore: [-30, 0, 0], rArm: [-62, 40, -16], rFore: [-84, 0, 0], rHand: [-50, 0, -30] } },
  // a slow, sarcastic clap at chest height
  clap: { len: 84, rate: 0.2, snap: true,
    a: { hips: [0, -12, 0], chest: [-6, 6, 0], head: [-14, 12, 8], lArm: [-30, -13, 10], lFore: [-78, 0, 0], lHand: [0, 0, -20], rArm: [-30, 13, -10], rFore: [-78, 0, 0], rHand: [0, 0, 20] },
    b: { hips: [0, -12, 0], chest: [-6, 6, 0], head: [-14, 12, 4], lArm: [-30, 2, 22], lFore: [-84, 0, 0], lHand: [0, 0, -20], rArm: [-30, -2, -22], rFore: [-84, 0, 0], rHand: [0, 0, 20] } },
  // hands on hips, the head snapping one way then the other
  crack: { len: 62, rate: 0.16, snap: true,
    a: { hips: [0, -16, 0], chest: [-6, 6, 0], neck: [0, 0, 12], head: [-6, 18, 26], lArm: [14, -30, 38], lFore: [-100, 0, 0], lHand: [0, 0, -30], rArm: [14, 30, -38], rFore: [-100, 0, 0], rHand: [0, 0, 30] },
    b: { hips: [0, -16, 0], chest: [-6, 6, 0], neck: [0, 0, -12], head: [-6, 18, -26], lArm: [14, -30, 38], lFore: [-100, 0, 0], lHand: [0, 0, -30], rArm: [14, 30, -38], rFore: [-100, 0, 0], rHand: [0, 0, 30] } },
  // lead hand up, waving bye-bye
  wave: { len: 64, rate: 0.55,
    a: { hips: [0, -14, 0], chest: [-6, 6, 0], head: [-10, 14, 10], lArm: [-150, 10, 22], lFore: [-30, 0, 0], lHand: [-10, 0, 30], rArm: [8, 0, -16], rFore: [-50, 0, 0] },
    b: { hips: [0, -14, 0], chest: [-6, 6, 0], head: [-10, 14, 4], lArm: [-150, 10, 2], lFore: [-30, 0, 0], lHand: [-10, 0, -30], rArm: [8, 0, -16], rFore: [-50, 0, 0] } },
  // drops into a deep squat, elbows on knees, and stares; a slow nod
  squat: { len: 90, rate: 0.12,
    a: { root: [0, -0.4, 0.02], hips: [14, -16, 0], spine: [10, 0, 0], chest: [14, 0, 0], neck: [-10, 0, 0], head: [-26, 14, 0], lArm: [-36, 16, 18], lFore: [-50, 0, 0], lHand: [0, 0, 0], rArm: [-36, -16, -18], rFore: [-50, 0, 0], ikL: [0.18, 0, 0.16], ikR: [-0.18, 0, -0.14] },
    b: { root: [0, -0.4, 0.02], hips: [14, -16, 0], spine: [10, 0, 0], chest: [16, 0, 0], neck: [-4, 0, 0], head: [-16, 14, 0], lArm: [-36, 16, 18], lFore: [-50, 0, 0], lHand: [0, 0, 0], rArm: [-36, -16, -18], rFore: [-50, 0, 0], ikL: [0.18, 0, 0.16], ikR: [-0.18, 0, -0.14] } },
  // a loose two-step: hips swing, elbows pump, little hops
  dance: { len: 80, rate: 0.4, hop: 0.03, shuffle: 0.06,
    a: { hips: [0, -34, 6], chest: [-4, 22, -8], head: [-10, 0, 10], lArm: [-40, 0, 30], lFore: [-100, 0, 0], rArm: [-20, 0, -40], rFore: [-110, 0, 0] },
    b: { hips: [0, -4, -6], chest: [-4, -8, 8], head: [-10, 24, -10], lArm: [-20, 0, 40], lFore: [-110, 0, 0], rArm: [-40, 0, -30], rFore: [-100, 0, 0] } },
  // lead wrist up, a look at the watch, then a bored look back at you
  check: { len: 84, once: 0.62,
    a: { hips: [0, -18, 0], chest: [4, 8, 0], neck: [12, 0, 0], head: [18, 20, 0], lArm: [-50, -70, 0], lFore: [-80, 0, 0], lHand: [0, 0, 60], rArm: [4, 0, -18], rFore: [-60, 0, 0] },
    b: { hips: [0, -18, 0], chest: [-6, 8, 0], neck: [0, 0, 0], head: [-14, 22, 6], lArm: [-50, -70, 0], lFore: [-80, 0, 0], lHand: [0, 0, 60], rArm: [4, 0, -18], rFore: [-60, 0, 0] } },
  // a flourish of the lead hand, then a deep, mocking bow
  bow: { len: 84, once: 0.3,
    a: { hips: [0, -10, 0], chest: [-8, 8, 0], head: [-14, 10, 0], lArm: [-110, 0, 40], lFore: [-20, 0, 0], lHand: [-30, 0, 0], rArm: [-30, 40, -16], rFore: [-100, 0, 0] },
    b: { root: [0, -0.04, -0.04], hips: [34, -8, 0], spine: [12, 0, 0], chest: [16, 4, 0], head: [-18, 6, 0], lArm: [-10, 0, 62], lFore: [-14, 0, 0], lHand: [-20, 0, 0], rArm: [-44, 44, -10], rFore: [-104, 0, 0] } },
};
const _tauntCache = new Map();
function tauntType(style, v = 0) { const set = TAUNT_SETS[style] || TAUNT_SETS.shoto; return set[clamp(v | 0, 0, 3)] || set[0]; }
function tauntDef(style, v = 0) { return TAUNT_KEYS[tauntType(style, v)] || TAUNT_KEYS.beckon; }
function tauntLen(style, v = 0) { return tauntDef(style, v).len; }
/** the taunt pose at frame f of a taunt that lasts len frames; v = which of the style's four taunts */
function poseTaunt(out, style, f, len, v = 0) {
  const type = tauntType(style, v), T = TAUNT_KEYS[type] || TAUNT_KEYS.beckon, base = stanceBase(style), key = style + ':' + type;
  let c = _tauntCache.get(key);
  if (!c) { c = [Pose.from(T.a, base), Pose.from(T.b, base)]; _tauntCache.set(key, c); }
  let k = T.once ? smooth(clamp((f / len - T.once) * 6, 0, 1)) : 0.5 - 0.5 * Math.cos(f * T.rate);
  if (T.snap) { k = k * k * (3 - 2 * k); k = k * k * (3 - 2 * k); }   // claps and neck cracks land with a snap
  Pose.lerp(out, c[0], c[1], k);
  if (T.hop) {
    Pose.root(out, 0, Math.abs(Math.sin(f * T.rate * 0.5)) * T.hop, 0);
    const sh = Math.sin(f * T.rate * 0.5) * T.shuffle;
    out[P_IKL + 2] += sh; out[P_IKR + 2] -= sh;
  }
  const e = clamp(Math.min(f / 8, (len - f) / 10), 0, 1);   // ease in from / out to the stance
  if (e < 1) Pose.lerp(out, base, out, smooth(e));
  return out;
}

function poseIdle(out, style, t) {
  Pose.copy(out, stanceBase(style));
  STYLES[style].idle(out, t);
  return out;
}
function poseWalk(out, style, t, dir) {
  Pose.copy(out, stanceBase(style));
  const w = STYLES[style].walk;
  const ph = t * TAU / w.period * (dir >= 0 ? 1 : -1);
  const sL = Math.sin(ph), sR = Math.sin(ph + Math.PI);
  out[P_IKL + 2] += sL * w.stride; out[P_IKL + 1] += Math.max(0, Math.cos(ph)) * w.lift;
  out[P_IKR + 2] += sR * w.stride; out[P_IKR + 1] += Math.max(0, Math.cos(ph + Math.PI)) * w.lift;
  Pose.root(out, 0, Math.abs(Math.sin(ph)) * 0.015 - 0.005, dir * 0.02);
  Pose.add(out, 'chest', dir * 3, Math.sin(ph) * 3, 0);
  Pose.add(out, 'hips', 0, Math.sin(ph) * 4, 0);
  if (STYLES[style].float) Pose.root(out, 0, 0.04, 0);
  return out;
}

/* ============================================================ ATTACK LIBRARY
   Each entry: base ('stand'|'crouch'|'air'), w = windup partial, s = strike partial,
   optional keys = [[timeToken, partial], ...] for multi-phase moves,
   optional proc(P, f, move) for procedural spin/oscillation.
   Time tokens: 'w' windup, 's' startup, 'a' active end, 'e' end, or number (frame).
   ------------------------------------------------------------------------ */
const ATK = {
  /* ---- standing punches */
  jab: { w: { lArm: [-58, 34, 22], lFore: [-118, 0, 0] },
    s: { root: [0, -0.07, 0.04], hips: [0, -40, 0], chest: [0, -10, 0], head: [-4, 34, 0], lArm: [-90, 48, 2], lFore: [-4, 0, 0], lHand: [0, 0, 0], rArm: [-30, 26, -22], rFore: [-126, 0, 0] } },
  straight: { w: { hips: [0, -40, 0], chest: [0, -10, 0], rArm: [-20, 26, -26], rFore: [-130, 0, 0] },
    s: { root: [0, -0.09, 0.09], hips: [6, 8, 0], spine: [6, 6, 0], chest: [6, 6, 0], head: [-8, 2, 0], rArm: [-90, -22, -2], rFore: [-3, 0, 0], lArm: [-40, 30, 26], lFore: [-124, 0, 0], ikL: [0.1, 0, 0.27], ikR: [-0.1, 0.03, -0.24] } },
  hook: { w: { hips: [0, -46, 0], chest: [0, -12, 0], rArm: [-30, 40, -70], rFore: [-100, 0, 0] },
    s: { root: [0, -0.09, 0.06], hips: [4, 22, 0], spine: [6, 10, 0], chest: [6, 14, 0], head: [-6, -6, 0], rArm: [-20, -44, -84], rFore: [-96, 0, 0], lArm: [-46, 30, 26], lFore: [-120, 0, 0] } },
  uppercut: { w: { root: [0, -0.18, 0.02], hips: [16, -30, 0], chest: [14, -10, 0], rArm: [20, 10, -26], rFore: [-104, 0, 0] },
    s: { root: [0, -0.02, 0.06], hips: [-6, 14, 0], spine: [-6, 10, 0], chest: [-10, 6, 0], head: [-16, 6, 0], rArm: [-158, -16, -10], rFore: [-46, 0, 0], lArm: [-40, 30, 26], lFore: [-120, 0, 0], ikR: [-0.1, 0.06, -0.2] } },
  elbow: { w: { hips: [0, -44, 0], rArm: [-40, 30, -40], rFore: [-150, 0, 0] },
    s: { root: [0, -0.09, 0.08], hips: [6, 26, 0], chest: [8, 14, 0], head: [-10, -4, 0], rArm: [-84, -30, -64], rFore: [-152, 0, 0], lArm: [-40, 30, 26], lFore: [-120, 0, 0] } },
  palm: { w: { hips: [0, -40, 0], rArm: [-10, 20, -24], rFore: [-120, 0, 0], rHand: [-50, 0, 0] },
    s: { root: [0, -0.1, 0.1], hips: [4, 10, 0], chest: [4, 8, 0], head: [-4, 2, 0], rArm: [-88, -20, -4], rFore: [-6, 0, 0], rHand: [-80, 0, 0], lArm: [-20, 20, 30], lFore: [-90, 0, 0], ikL: [0.1, 0, 0.29] } },
  backfist: { w: { lArm: [-70, -10, 60], lFore: [-140, 0, 0], chest: [0, 6, 0] },
    s: { root: [0, -0.07, 0.05], hips: [0, -48, 0], chest: [0, -14, 0], head: [-4, 36, 0], lArm: [-88, 70, 6], lFore: [-8, 0, 0], lHand: [0, 0, 30], rArm: [-30, 26, -22], rFore: [-126, 0, 0] } },
  hammer: { w: { root: [0, -0.04, 0], chest: [-12, 10, 0], rArm: [-176, 10, -12], rFore: [-50, 0, 0], lArm: [-60, 20, 30], lFore: [-90, 0, 0] },
    s: { root: [0, -0.14, 0.08], hips: [16, 10, 0], spine: [10, 4, 0], chest: [16, 8, 0], head: [-4, 4, 0], rArm: [-58, -20, -8], rFore: [-14, 0, 0], lArm: [-20, 20, 30], lFore: [-90, 0, 0] } },
  bodyblow: { w: { root: [0, -0.14, 0], hips: [10, -40, 0], lArm: [-40, 30, 26], lFore: [-110, 0, 0] },
    s: { root: [0, -0.16, 0.08], hips: [16, -44, 0], spine: [8, 0, 0], chest: [10, -10, 0], head: [-14, 34, 0], lArm: [-70, 44, 4], lFore: [-20, 0, 0], rArm: [-40, 26, -22], rFore: [-128, 0, 0] } },
  headbutt: { w: { chest: [-14, 0, 0], neck: [-14, 0, 0], head: [-14, 10, 0], lArm: [-70, 30, 30], lFore: [-60, 0, 0], rArm: [-70, -20, -30], rFore: [-60, 0, 0] },
    s: { root: [0, -0.1, 0.1], hips: [18, -10, 0], spine: [12, 0, 0], chest: [20, 0, 0], neck: [16, 0, 0], head: [10, 10, 0], lArm: [-80, 30, 20], lFore: [-40, 0, 0], rArm: [-80, -20, -20], rFore: [-40, 0, 0] } },
  chop: { w: { root: [0, -0.04, 0], chest: [-8, 10, 0], rArm: [-160, 30, -30], rFore: [-70, 0, 0], rHand: [0, 0, 0] },
    s: { root: [0, -0.12, 0.07], hips: [12, 14, 0], chest: [14, 10, 0], rArm: [-74, -26, -10], rFore: [-10, 0, 0], rHand: [0, 0, -20], lArm: [-30, 20, 30], lFore: [-100, 0, 0] } },
  lariatArm: { w: { hips: [0, -50, 0], rArm: [-40, 40, -60], rFore: [-30, 0, 0] },
    s: { root: [0, -0.06, 0.12], hips: [6, 30, 0], chest: [4, 20, 0], head: [-6, -10, 0], rArm: [-30, -60, -82], rFore: [-6, 0, 0], lArm: [-30, 20, 40], lFore: [-90, 0, 0], ikL: [0.1, 0, 0.32] } },
  /* ---- standing kicks */
  frontKick: { w: { root: [0, -0.04, -0.02], chest: [-6, 0, 0], lThigh: [-86, 26, 6], lShin: [118, 0, 0], lFoot: [30, 0, 0], fk: 'l' },
    s: { root: [0, -0.02, 0.02], hips: [-6, -22, 0], chest: [-12, -4, 0], head: [-2, 24, 0], lThigh: [-86, 26, 2], lShin: [6, 0, 0], lFoot: [-20, 0, 0], fk: 'l', ikR: [-0.08, 0, -0.16],
      lArm: [-40, 30, 30], lFore: [-110, 0, 0], rArm: [-10, 20, -30], rFore: [-110, 0, 0] } },
  pushKick: { w: { root: [0, -0.04, -0.03], chest: [-8, 0, 0], lThigh: [-96, 26, 6], lShin: [130, 0, 0], lFoot: [-10, 0, 0], fk: 'l' },
    s: { root: [0, 0, 0.04], hips: [-12, -22, 0], chest: [-16, -4, 0], head: [2, 24, 0], lThigh: [-92, 26, 0], lShin: [2, 0, 0], lFoot: [-50, 0, 0], fk: 'l', ikR: [-0.08, 0, -0.16],
      lArm: [-50, 30, 30], lFore: [-110, 0, 0], rArm: [-20, 20, -30], rFore: [-110, 0, 0] } },
  lowKick: { w: { hips: [0, -40, 0], rThigh: [-20, 30, -20], rShin: [60, 0, 0], fk: 'r' },
    s: { root: [0, -0.06, 0.04], hips: [-2, 44, -6], chest: [-4, -40, 0], head: [-6, -10, 0], rThigh: [-50, -30, -10], rShin: [6, 0, 0], rFoot: [20, 0, 0], fk: 'r', ikL: [0.06, 0, 0.12],
      lArm: [-60, 30, 30], lFore: [-110, 0, 0], rArm: [10, 10, -30], rFore: [-80, 0, 0] } },
  roundhouse: { w: { hips: [0, -40, 0], rThigh: [-60, 30, -40], rShin: [110, 0, 0], fk: 'r' },
    s: { root: [0, -0.03, 0.04], hips: [-6, 60, -14], spine: [-4, 0, 10], chest: [-10, -46, 10], head: [-6, -16, 0], rThigh: [-84, -36, -30], rShin: [8, 0, 0], rFoot: [30, 0, 0], fk: 'r', ikL: [0.04, 0.03, 0.08],
      lArm: [-60, 30, 30], lFore: [-110, 0, 0], rArm: [30, 0, -40], rFore: [-50, 0, 0] } },
  highKick: { w: { hips: [0, -40, 0], rThigh: [-90, 30, -40], rShin: [120, 0, 0], fk: 'r' },
    s: { root: [0, 0, 0.03], hips: [-12, 66, -22], spine: [-8, 0, 14], chest: [-14, -48, 14], head: [-6, -18, 0], rThigh: [-118, -38, -30], rShin: [6, 0, 0], rFoot: [30, 0, 0], fk: 'r', ikL: [0.04, 0.04, 0.06],
      lArm: [-60, 30, 40], lFore: [-110, 0, 0], rArm: [40, 0, -50], rFore: [-40, 0, 0] } },
  flyingKick: { w: { root: [0, -0.16, -0.02], hips: [0, -60, 0], chest: [10, 0, 0], lThigh: [-60, 0, 30], lShin: [110, 0, 0], fk: 'l', lArm: [-60, 20, 30], lFore: [-100, 0, 0] },   // tobi yoko geri
    s: { root: [0, 0.34, 0.1], hips: [0, -84, 0], spine: [0, 0, -12], chest: [0, 10, -14], head: [0, 70, 12], lThigh: [4, 0, 90], lShin: [2, 0, 0], lFoot: [0, 0, 0],
      rThigh: [-80, 0, -20], rShin: [130, 0, 0], fk: 'lr', lArm: [-30, 30, 40], lFore: [-100, 0, 0], rArm: [-10, -10, -50], rFore: [-70, 0, 0] } },
  leapElbow: { w: { root: [0, -0.18, 0], hips: [10, -30, 0], chest: [14, 0, 0], rArm: [-170, -10, -20], rFore: [-150, 0, 0], lArm: [-40, 20, 30], lFore: [-100, 0, 0] },   // sok glap: elbow chopping down
    s: { root: [0, 0.2, 0.12], hips: [14, 20, 0], spine: [10, 0, 0], chest: [24, 10, 0], head: [-14, -6, 0], rArm: [-120, -30, -50], rFore: [-150, 0, 0], lArm: [-30, 20, 40], lFore: [-110, 0, 0],
      rThigh: [-90, 0, -6], rShin: [110, 0, 0], lThigh: [-20, 0, 8], lShin: [40, 0, 0], fk: 'lr' } },
  sideKick: { w: { hips: [0, -70, 0], chest: [0, 0, -10], lThigh: [-20, 0, 60], lShin: [120, 0, 0], fk: 'l' },
    s: { root: [0, -0.02, 0.0], hips: [0, -84, 0], spine: [0, 0, -14], chest: [0, 10, -16], head: [0, 70, 14], lThigh: [6, 0, 88], lShin: [4, 0, 0], lFoot: [0, 0, 0], fk: 'l', ikR: [-0.18, 0, -0.06],
      lArm: [-40, 30, 30], lFore: [-110, 0, 0], rArm: [-20, -10, -40], rFore: [-80, 0, 0] } },
  knee: { w: { hips: [0, -30, 0], rThigh: [-30, 0, -6], rShin: [90, 0, 0], fk: 'r', lArm: [-90, 30, 20], lFore: [-60, 0, 0], rArm: [-90, -10, -20], rFore: [-60, 0, 0] },
    s: { root: [0, 0.02, 0.06], hips: [-10, 12, 0], chest: [-6, 0, 0], head: [-6, 10, 0], rThigh: [-108, -10, -4], rShin: [130, 0, 0], rFoot: [40, 0, 0], fk: 'r', ikL: [0.05, 0.04, 0.02],
      lArm: [-96, 20, 10], lFore: [-80, 0, 0], rArm: [-96, -10, -10], rFore: [-80, 0, 0] } },
  axeKick: { w: { root: [0, 0, 0], hips: [-10, -26, 0], chest: [-14, 0, 0], lThigh: [-150, 20, 14], lShin: [10, 0, 0], lFoot: [-10, 0, 0], fk: 'l', ikR: [-0.06, 0.04, -0.1] },
    s: { root: [0, -0.05, 0.06], hips: [6, -26, 0], chest: [6, 0, 0], head: [-10, 24, 0], lThigh: [-62, 20, 4], lShin: [4, 0, 0], lFoot: [10, 0, 0], fk: 'l', ikR: [-0.08, 0, -0.14],
      lArm: [-30, 30, 30], lFore: [-110, 0, 0], rArm: [-20, 20, -30], rFore: [-110, 0, 0] } },
  spinKick: {
    keys: [['w', { hips: [0, 40, 0], chest: [0, 30, 0], head: [0, -10, 0], rThigh: [-20, 0, -10], rShin: [60, 0, 0], fk: 'r' }],
      ['s', { root: [0, -0.02, 0.05], hips: [0, 150, -10], chest: [-6, 30, 0], head: [0, -40, 0], rThigh: [-10, 0, -84], rShin: [4, 0, 0], rFoot: [0, 0, 0], fk: 'r', ikL: [0.02, 0.04, 0.04], lArm: [-40, 30, 40], lFore: [-100, 0, 0], rArm: [-20, 0, -40], rFore: [-90, 0, 0] }]] },
  /* ---- crouching */
  cJab: { base: 'crouch', w: { lArm: [-58, 30, 22], lFore: [-120, 0, 0] },
    s: { hips: [16, -40, 0], chest: [8, -10, 0], head: [-18, 34, 0], lArm: [-88, 46, 4], lFore: [-4, 0, 0] } },
  cPunch: { base: 'crouch', w: { rArm: [-20, 26, -26], rFore: [-128, 0, 0] },
    s: { hips: [16, 6, 0], spine: [8, 8, 0], chest: [6, 6, 0], head: [-18, 4, 0], rArm: [-88, -22, -2], rFore: [-4, 0, 0], lArm: [-40, 30, 26], lFore: [-124, 0, 0], root: [0, -0.32, 0.05] } },
  cUpper: { base: 'crouch', w: { root: [0, -0.38, 0], rArm: [20, 10, -26], rFore: [-104, 0, 0] },
    s: { root: [0, -0.12, 0.05], hips: [0, 14, 0], spine: [-6, 10, 0], chest: [-10, 6, 0], head: [-20, 6, 0], rArm: [-164, -14, -8], rFore: [-30, 0, 0], lArm: [-40, 30, 26], lFore: [-120, 0, 0] } },
  cShort: { base: 'crouch', w: { lThigh: [-60, 20, 10], lShin: [100, 0, 0], fk: 'l' },
    s: { root: [0, -0.33, -0.02], hips: [8, -28, 0], chest: [4, -4, 0], lThigh: [-70, 26, 4], lShin: [10, 0, 0], lFoot: [10, 0, 0], fk: 'l', ikR: [-0.12, 0, -0.18] } },
  cForward: { base: 'crouch', w: { hips: [10, -40, 0], rThigh: [-30, 20, -10], rShin: [90, 0, 0], fk: 'r' },
    s: { root: [0, -0.36, 0.04], hips: [6, 30, 0], chest: [10, -30, 0], head: [-20, -6, 0], rThigh: [-78, -20, -6], rShin: [6, 0, 0], rFoot: [0, 0, 0], fk: 'r', ikL: [0.06, 0, 0.1], lArm: [-40, 20, 30], lFore: [-30, 0, 0] } },
  sweep: { base: 'crouch',
    keys: [['w', { root: [0, -0.42, 0], hips: [20, 40, 0], chest: [20, 0, 0], lArm: [-40, 20, 20], lFore: [-20, 0, 0], rThigh: [-50, 0, -20], rShin: [60, 0, 0], fk: 'r' }],
      ['s', { root: [0, -0.46, 0.0], hips: [24, 160, 0], spine: [6, 0, 0], chest: [10, 20, 0], head: [-30, -60, 0], lArm: [-60, 20, 30], lFore: [-10, 0, 0], rArm: [-50, 0, -30], rFore: [-10, 0, 0],
        rThigh: [-70, 0, -20], rShin: [4, 0, 0], rFoot: [20, 0, 0], fk: 'r', ikL: [0.04, 0, 0.04] }]] },
  /* ---- air */
  jJab: { base: 'air', w: { lArm: [-60, 30, 22], lFore: [-120, 0, 0] }, s: { chest: [10, -10, 0], lArm: [-110, 46, 4], lFore: [-6, 0, 0], head: [-6, 30, 0] } },
  jPunch: { base: 'air', w: { rArm: [-30, 26, -26], rFore: [-130, 0, 0], chest: [0, -20, 0] },
    s: { hips: [10, 10, 0], chest: [16, 10, 0], head: [-6, 0, 0], rArm: [-120, -20, -4], rFore: [-6, 0, 0], lArm: [-30, 20, 30], lFore: [-120, 0, 0] } },
  jHammer: { base: 'air', w: { chest: [-16, 0, 0], lArm: [-170, 0, 12], lFore: [-40, 0, 0], rArm: [-170, 0, -12], rFore: [-40, 0, 0] },
    s: { chest: [24, 0, 0], hips: [16, -10, 0], head: [6, 14, 0], lArm: [-80, 20, 6], lFore: [-20, 0, 0], rArm: [-80, -20, -6], rFore: [-20, 0, 0] } },
  jKnee: { base: 'air', w: { rThigh: [-40, 0, -6], rShin: [100, 0, 0] }, s: { hips: [-10, 0, 0], rThigh: [-110, 0, -4], rShin: [140, 0, 0], lThigh: [-20, 0, 10], lShin: [60, 0, 0], chest: [6, 0, 0] } },
  jKick: { base: 'air', w: { lThigh: [-90, 20, 10], lShin: [120, 0, 0] },
    s: { hips: [-14, -30, 0], chest: [-6, 0, 0], lThigh: [-62, 24, 6], lShin: [4, 0, 0], lFoot: [0, 0, 0], rThigh: [-80, 0, -10], rShin: [130, 0, 0] } },
  jRound: { base: 'air', w: { hips: [0, -40, 0], rThigh: [-60, 30, -40], rShin: [110, 0, 0] },
    s: { hips: [-10, 50, -10], chest: [-6, -30, 0], rThigh: [-90, -36, -30], rShin: [6, 0, 0], rFoot: [30, 0, 0], lThigh: [-70, 0, 10], lShin: [120, 0, 0] } },
  jDive: { base: 'air', w: { lThigh: [-100, 20, 10], lShin: [130, 0, 0] },
    s: { hips: [-26, -26, 0], chest: [-10, 0, 0], head: [10, 26, 0], lThigh: [-26, 20, 6], lShin: [4, 0, 0], lFoot: [30, 0, 0], rThigh: [-90, 0, -10], rShin: [130, 0, 0], lArm: [-30, 20, 50], rArm: [-30, 0, -50] } },
  /* ---- specials */
  blast: { w: { root: [0, -0.1, -0.04], hips: [6, 10, 0], chest: [4, 26, 0], head: [-6, 10, 0], lArm: [10, -10, 26], lFore: [-120, 0, 0], lHand: [-40, 0, 0], rArm: [20, 0, -30], rFore: [-110, 0, 0], rHand: [-40, 0, 0], ikL: [0.12, 0, 0.27], ikR: [-0.12, 0, -0.27] },
    s: { root: [0, -0.12, 0.1], hips: [8, -26, 0], spine: [4, 0, 0], chest: [6, -4, 0], head: [-4, 28, 0], lArm: [-86, 40, 4], lFore: [-6, 0, 0], lHand: [-76, 0, 0], rArm: [-84, 4, -4], rFore: [-8, 0, 0], rHand: [-76, 0, 0], ikL: [0.12, 0, 0.33], ikR: [-0.12, 0, -0.27] } },
  orb: { w: { root: [0, -0.04, -0.02], chest: [0, 30, 0], rArm: [30, 20, -40], rFore: [-90, 0, 0], rHand: [-40, 0, 0] },
    s: { root: [0, -0.07, 0.07], hips: [0, 0, 0], chest: [0, 6, 0], head: [0, 10, 0], rArm: [-92, -14, -4], rFore: [-6, 0, 0], rHand: [-80, 0, 0], lArm: [10, 20, 30], lFore: [-80, 0, 0] } },
  risingUpper: { w: { root: [0, -0.22, 0.02], hips: [16, -30, 0], chest: [16, -10, 0], rArm: [26, 10, -26], rFore: [-110, 0, 0] },
    s: { root: [0, 0.02, 0.05], hips: [-10, 20, 0], spine: [-6, 10, 0], chest: [-14, 10, 0], head: [-20, 0, 0], rArm: [-172, -10, -6], rFore: [-14, 0, 0], lArm: [-30, 20, 30], lFore: [-110, 0, 0],
      lThigh: [-90, 10, 10], lShin: [100, 0, 0], rThigh: [-10, 0, -10], rShin: [60, 0, 0], rFoot: [40, 0, 0], fk: 'lr' } },
  spinAir: { s: { root: [0, 0.05, 0], hips: [0, 0, 0], chest: [-4, 0, 0], head: [0, 0, 0], lArm: [-60, 0, 70], lFore: [-60, 0, 0], rArm: [-60, 0, -70], rFore: [-60, 0, 0],
      lThigh: [-8, 0, 88], lShin: [4, 0, 0], lFoot: [0, 0, 0], rThigh: [-80, 0, -10], rShin: [120, 0, 0], fk: 'lr' },
    proc(P, f) { Pose.add(P, 'hips', 0, -f * 28, 0); } },
  rush: { w: { root: [0, -0.12, -0.04], hips: [10, -40, 0], chest: [8, -10, 0], rArm: [-10, 26, -26], rFore: [-130, 0, 0] },
    s: { root: [0, -0.14, 0.12], hips: [20, 10, 0], spine: [10, 6, 0], chest: [10, 6, 0], head: [-20, 2, 0], rArm: [-96, -20, -2], rFore: [-3, 0, 0], lArm: [-10, 30, 30], lFore: [-100, 0, 0], ikL: [0.1, 0, 0.36], ikR: [-0.1, 0.05, -0.3] } },
  grab: { w: { root: [0, -0.08, -0.03], chest: [6, 0, 0], lArm: [-50, 10, 50], lFore: [-30, 0, 0], rArm: [-50, -10, -50], rFore: [-30, 0, 0] },
    s: { root: [0, -0.1, 0.1], hips: [14, -10, 0], chest: [10, 0, 0], head: [-14, 10, 0], lArm: [-84, 46, 10], lFore: [-34, 0, 0], rArm: [-84, -30, -10], rFore: [-34, 0, 0], ikL: [0.12, 0, 0.3] } },
  lariat: { s: { root: [0, -0.02, 0.0], hips: [0, 0, 0], chest: [0, 0, 0], head: [-10, 0, 0], lArm: [-10, 0, 88], lFore: [-4, 0, 0], rArm: [-10, 0, -88], rFore: [-4, 0, 0] },
    proc(P, f) { Pose.add(P, 'hips', 0, -f * 24, 0); } },
  flipKick: { w: { root: [0, -0.2, 0], hips: [16, -20, 0], chest: [10, 0, 0] },
    s: { root: [0, 0.1, 0], hips: [-40, -20, 0], chest: [-10, 0, 0], head: [-20, 20, 0], lThigh: [-150, 10, 6], lShin: [4, 0, 0], lFoot: [10, 0, 0], rThigh: [-10, 0, -6], rShin: [80, 0, 0], fk: 'lr', lArm: [20, 0, 50], rArm: [20, 0, -50] },
    proc(P, f, m) { if (f > m.startup) Pose.add(P, 'hips', -Math.min(360, (f - m.startup) * 22), 0, 0); } },
  slide: { w: { root: [0, -0.2, 0], hips: [-10, -30, 0], chest: [10, 0, 0] },
    s: { root: [0, -0.66, 0.1], hips: [-62, -20, 0], spine: [20, 0, 0], chest: [24, 0, 0], head: [20, 20, 0], lThigh: [-30, 20, 6], lShin: [4, 0, 0], lFoot: [10, 0, 0], rThigh: [-10, 0, -8], rShin: [100, 0, 0], fk: 'lr',
      lArm: [-10, 20, 50], lFore: [-20, 0, 0], rArm: [40, 0, -30], rFore: [-20, 0, 0] } },
  dive: { base: 'air', w: { lThigh: [-110, 20, 10], lShin: [130, 0, 0] },
    s: { hips: [-30, -26, 0], chest: [-12, 0, 0], head: [10, 26, 0], lThigh: [-22, 20, 6], lShin: [2, 0, 0], lFoot: [36, 0, 0], rThigh: [-100, 0, -10], rShin: [130, 0, 0], lArm: [-30, 20, 60], rArm: [-30, 0, -60] } },
  counter: { s: { root: [0, -0.1, -0.02], hips: [0, -50, 0], chest: [0, -20, 0], head: [0, 40, 0], lArm: [-96, 50, 0], lFore: [-30, 0, 0], lHand: [-70, 0, 0], rArm: [-20, 20, -30], rFore: [-110, 0, 0], rHand: [-50, 0, 0] } },
  bash: { w: { root: [0, -0.12, -0.04], hips: [10, -60, 0], chest: [6, -20, 0], lArm: [-20, 20, 10], lFore: [-110, 0, 0] },
    s: { root: [0, -0.14, 0.14], hips: [18, -84, 0], spine: [10, 0, 0], chest: [10, -10, 0], head: [-20, 80, 0], lArm: [-40, 20, 20], lFore: [-120, 0, 0], rArm: [-30, 10, -20], rFore: [-110, 0, 0], ikL: [0.14, 0, 0.32], ikR: [-0.12, 0.04, -0.3] } },
  rapid: { w: { lThigh: [-80, 26, 6], lShin: [100, 0, 0], fk: 'l' },
    s: { root: [0, -0.02, 0.02], hips: [-8, -26, 0], chest: [-12, -4, 0], lThigh: [-96, 26, 2], lShin: [8, 0, 0], lFoot: [-10, 0, 0], fk: 'l', ikR: [-0.08, 0, -0.16], lArm: [-40, 30, 30], lFore: [-110, 0, 0], rArm: [-10, 20, -30], rFore: [-110, 0, 0] },
    proc(P, f, m) { if (f >= m.startup) { const k = Math.abs(Math.sin((f - m.startup) * 0.9)); Pose.add(P, 'lThigh', (1 - k) * 30 - 14, 0, 0); Pose.add(P, 'lShin', (1 - k) * 90, 0, 0); } } },
  hammerDrop: { w: { root: [0, -0.14, 0], chest: [10, 0, 0], lArm: [-170, 0, 12], lFore: [-40, 0, 0], rArm: [-170, 0, -12], rFore: [-40, 0, 0] },
    s: { root: [0, -0.1, 0.08], hips: [14, -20, 0], chest: [26, 0, 0], head: [0, 16, 0], lArm: [-70, 20, 6], lFore: [-10, 0, 0], rArm: [-70, -20, -6], rFore: [-10, 0, 0] } },
  /* ---- breaking / kung fu / lucha */
  windmill: { w: { root: [0, -0.4, 0], hips: [24, -30, 0], chest: [24, 0, 0], head: [-20, 10, 0], lArm: [-40, 20, 30], lFore: [-30, 0, 0], rArm: [-30, -10, -30], rFore: [-30, 0, 0], ikL: [0.2, 0, 0.18], ikR: [-0.2, 0, -0.18] },
    s: { root: [0, -0.62, 0], hips: [-78, 0, 0], spine: [-6, 0, 0], chest: [-6, 0, 0], neck: [10, 0, 0], head: [16, 0, 0], lArm: [-10, 0, 60], lFore: [-20, 0, 0], rArm: [-10, 0, -60], rFore: [-20, 0, 0],
      lThigh: [-36, 0, 44], lShin: [6, 0, 0], lFoot: [30, 0, 0], rThigh: [-36, 0, -44], rShin: [6, 0, 0], rFoot: [30, 0, 0], fk: 'lr' },
    proc(P, f, m) { if (f >= m.startup) { const k = f - m.startup; Pose.add(P, 'hips', Math.sin(k * 0.55) * 10, -k * 34, 0); Pose.add(P, 'lThigh', 0, 0, Math.sin(k * 0.55) * 14); Pose.add(P, 'rThigh', 0, 0, -Math.sin(k * 0.55) * 14); } } },
  flare: { w: { root: [0, -0.3, 0], hips: [20, -20, 0], chest: [20, 0, 0], head: [-20, 10, 0], lArm: [-20, 0, 30], lFore: [-20, 0, 0], rArm: [-20, 0, -30], rFore: [-20, 0, 0] },
    s: { root: [0, 0.08, 0], hips: [-40, 0, 0], spine: [-6, 0, 0], chest: [-4, 0, 0], head: [-10, 0, 0], lArm: [30, 0, 70], lFore: [-10, 0, 0], rArm: [30, 0, -70], rFore: [-10, 0, 0],
      lThigh: [-150, 0, 30], lShin: [4, 0, 0], lFoot: [20, 0, 0], rThigh: [-110, 0, -40], rShin: [8, 0, 0], rFoot: [20, 0, 0], fk: 'lr' },
    proc(P, f, m) { if (f > m.startup) Pose.add(P, 'hips', 0, -(f - m.startup) * 30, 0); } },
  freeze: { s: { root: [0, -0.5, 0.02], hips: [40, -30, 30], spine: [14, 0, 0], chest: [24, 0, 10], neck: [-10, 0, 0], head: [-40, 30, 0], lArm: [4, 10, 24], lFore: [-12, 0, 0], lHand: [-80, 0, 0], rArm: [-50, 0, -50], rFore: [-110, 0, 0],
      lThigh: [-120, 0, 20], lShin: [140, 0, 0], lFoot: [30, 0, 0], rThigh: [-100, 0, -30], rShin: [120, 0, 0], rFoot: [30, 0, 0], fk: 'lr' } },
  handKick: { keys: [['w', { root: [0, -0.34, 0.04], hips: [40, -20, 0], spine: [20, 0, 0], chest: [30, 0, 0], head: [-50, 0, 0], lArm: [-80, 0, 20], lFore: [-10, 0, 0], rArm: [-80, 0, -20], rFore: [-10, 0, 0], ikL: [0.1, 0.04, 0.0], ikR: [-0.1, 0.04, -0.1] }],
      ['s', { root: [0, -0.2, 0.1], hips: [150, 0, 0], spine: [16, 0, 0], chest: [10, 0, 0], neck: [-20, 0, 0], head: [-50, 0, 0], lArm: [-170, 0, 18], lFore: [-4, 0, 0], lHand: [-80, 0, 0], rArm: [-170, 0, -18], rFore: [-4, 0, 0], rHand: [-80, 0, 0],
        lThigh: [-70, 0, 10], lShin: [8, 0, 0], lFoot: [20, 0, 0], rThigh: [10, 0, -16], rShin: [30, 0, 0], rFoot: [20, 0, 0], fk: 'lr' }]] },
  twinPalm: { w: { root: [0, -0.14, -0.04], hips: [0, -10, 0], chest: [-6, 0, 0], lArm: [30, 10, 20], lFore: [-120, 0, 0], lHand: [-30, 0, 0], rArm: [30, -10, -20], rFore: [-120, 0, 0], rHand: [-30, 0, 0], ikL: [0.2, 0, 0.18], ikR: [-0.2, 0, -0.2] },
    s: { root: [0, -0.2, 0.1], hips: [6, -6, 0], spine: [4, 0, 0], chest: [6, 0, 0], head: [-6, 6, 0], lArm: [-84, -10, 10], lFore: [-6, 0, 0], lHand: [-84, 0, 0], rArm: [-84, 10, -10], rFore: [-6, 0, 0], rHand: [-84, 0, 0], ikL: [0.22, 0, 0.3], ikR: [-0.2, 0, -0.22] } },
  claw: { w: { root: [0, -0.12, -0.02], hips: [6, -30, 0], chest: [10, -10, 0], lArm: [-110, 30, 30], lFore: [-90, 0, 0], lHand: [40, 0, 0], rArm: [-40, 10, -30], rFore: [-110, 0, 0], rHand: [40, 0, 0] },
    s: { root: [0, -0.16, 0.1], hips: [14, 0, 0], spine: [6, 0, 0], chest: [10, 0, 0], head: [-14, 0, 0], lArm: [-100, 20, 10], lFore: [-20, 0, 0], lHand: [50, 0, 0], rArm: [-60, -10, -10], rFore: [-30, 0, 0], rHand: [50, 0, 0], ikL: [0.12, 0, 0.3], ikR: [-0.12, 0.04, -0.26] },
    proc(P, f, m) { if (f >= m.startup) { const k = Math.sin((f - m.startup) * 0.8); Pose.add(P, 'lArm', k * 26, 0, 0); Pose.add(P, 'rArm', -k * 26, 0, 0); Pose.add(P, 'hips', 0, k * 14, 0); } } },
  craneKick: { w: { root: [0, 0.02, 0], hips: [-4, -20, 0], chest: [-8, 0, 0], head: [-6, 20, 0], lArm: [-20, 0, 110], lFore: [-20, 0, 0], lHand: [60, 0, 0], rArm: [-20, 0, -110], rFore: [-20, 0, 0], rHand: [60, 0, 0], lThigh: [-100, 0, 6], lShin: [110, 0, 0], lFoot: [40, 0, 0], fk: 'l', ikR: [-0.04, 0, -0.04] },
    s: { root: [0, 0.04, 0.04], hips: [-14, -20, 0], chest: [-6, 0, 0], head: [-4, 20, 0], lArm: [30, 0, 70], lFore: [-20, 0, 0], lHand: [60, 0, 0], rArm: [30, 0, -70], rFore: [-20, 0, 0], rHand: [60, 0, 0], lThigh: [-64, 10, 4], lShin: [6, 0, 0], lFoot: [-30, 0, 0], rThigh: [-50, 0, -6], rShin: [110, 0, 0], rFoot: [20, 0, 0], fk: 'lr' } },
  beak: { w: { hips: [0, -40, 0], rArm: [-130, 20, -20], rFore: [-90, 0, 0], rHand: [60, 0, 0] },
    s: { root: [0, -0.1, 0.08], hips: [6, 10, 0], chest: [10, 6, 0], head: [-6, 4, 0], rArm: [-110, -10, -4], rFore: [-20, 0, 0], rHand: [80, 0, 0], lArm: [-20, 20, 40], lFore: [-60, 0, 0], lHand: [60, 0, 0], ikL: [0.12, 0, 0.28] } },
  tope: { w: { root: [0, -0.2, -0.04], hips: [24, -10, 0], chest: [20, 0, 0], head: [-30, 0, 0], lArm: [40, 0, 30], lFore: [-30, 0, 0], rArm: [40, 0, -30], rFore: [-30, 0, 0] },
    s: { root: [0, 0.22, 0.14], hips: [78, 0, 0], spine: [6, 0, 0], chest: [6, 0, 0], neck: [-30, 0, 0], head: [-40, 0, 0], lArm: [-168, 0, 26], lFore: [-6, 0, 0], rArm: [-168, 0, -26], rFore: [-6, 0, 0],
      lThigh: [16, 0, 10], lShin: [20, 0, 0], lFoot: [40, 0, 0], rThigh: [10, 0, -10], rShin: [30, 0, 0], rFoot: [40, 0, 0], fk: 'lr' } },
  moonsault: { w: { root: [0, -0.24, 0], hips: [20, -10, 0], chest: [16, 0, 0], head: [-20, 0, 0], lArm: [20, 0, 40], lFore: [-30, 0, 0], rArm: [20, 0, -40], rFore: [-30, 0, 0] },
    s: { root: [0, 0.1, 0], hips: [-10, 0, 0], chest: [-6, 0, 0], head: [-20, 0, 0], lArm: [-90, 0, 90], lFore: [-10, 0, 0], rArm: [-90, 0, -90], rFore: [-10, 0, 0], lThigh: [-40, 0, 16], lShin: [60, 0, 0], rThigh: [-30, 0, -16], rShin: [50, 0, 0], fk: 'lr' },
    proc(P, f, m) { const f0 = m.startup - 18; if (f > f0) Pose.add(P, 'hips', -Math.min(450, (f - f0) * 24), 0, 0); } },
  dropkick: { w: { root: [0, -0.2, 0], hips: [16, -20, 0], chest: [10, 0, 0], lArm: [20, 0, 40], lFore: [-40, 0, 0], rArm: [20, 0, -40], rFore: [-40, 0, 0] },
    s: { root: [0, 0.4, -0.02], hips: [-70, -10, 0], spine: [-6, 0, 0], chest: [-6, 0, 0], head: [20, 10, 0], lArm: [40, 0, 60], lFore: [-30, 0, 0], rArm: [40, 0, -60], rFore: [-30, 0, 0],
      lThigh: [-30, 0, 8], lShin: [6, 0, 0], lFoot: [-30, 0, 0], rThigh: [-26, 0, -8], rShin: [8, 0, 0], rFoot: [-30, 0, 0], fk: 'lr' } },
  /* ---- bancho / capoeira / tagger */
  haymaker: { w: { hips: [0, -62, 0], chest: [-6, -22, 0], head: [-6, 44, 0], rArm: [14, 60, -76], rFore: [-80, 0, 0], lArm: [-60, 30, 30], lFore: [-100, 0, 0] },
    s: { root: [0, -0.1, 0.12], hips: [8, 34, 0], spine: [8, 12, 0], chest: [10, 22, 0], head: [-8, -14, 0], rArm: [-40, -62, -84], rFore: [-46, 0, 0], lArm: [-20, 20, 30], lFore: [-80, 0, 0], ikL: [0.12, 0, 0.3] } },
  stompDrop: { w: { root: [0, -0.2, 0], hips: [16, -20, 0], chest: [14, 0, 0], head: [-20, 20, 0], lArm: [20, 0, 30], lFore: [-40, 0, 0], rArm: [20, 0, -30], rFore: [-40, 0, 0] },
    s: { root: [0, 0.04, 0.05], hips: [-12, -20, 0], chest: [-8, 0, 0], head: [-10, 20, 0], lThigh: [-36, 10, 6], lShin: [8, 0, 0], lFoot: [-24, 0, 0], rThigh: [-96, 0, -8], rShin: [120, 0, 0], rFoot: [30, 0, 0], fk: 'lr',
      lArm: [-30, 0, 70], lFore: [-30, 0, 0], rArm: [-30, 0, -70], rFore: [-30, 0, 0] } },
  meiaLua: { keys: [['w', { root: [0, -0.22, 0], hips: [44, -60, 0], spine: [20, 0, 0], chest: [20, 0, 0], head: [-44, 40, 0], lArm: [-60, 0, 20], lFore: [-10, 0, 0], lHand: [-60, 0, 0], rArm: [-70, 0, -20], rFore: [-10, 0, 0], ikL: [0.12, 0, 0.22], ikR: [-0.16, 0, -0.22] }],
      ['s', { root: [0, -0.2, 0.03], hips: [48, 130, 0], spine: [20, 0, 0], chest: [16, 0, 0], head: [-50, -70, 0], lArm: [-96, 0, 10], lFore: [-4, 0, 0], lHand: [-70, 0, 0], rArm: [-80, 0, -30], rFore: [-10, 0, 0],
        rThigh: [-50, -10, -96], rShin: [6, 0, 0], rFoot: [20, 0, 0], fk: 'r', ikL: [0.06, 0, 0.08] }]] },
  au: { w: { root: [0, -0.2, 0], hips: [10, -80, 0], chest: [6, 0, 0], head: [-10, 70, 0], lArm: [-150, 0, 20], lFore: [-10, 0, 0], rArm: [-150, 0, -20], rFore: [-10, 0, 0], ikL: [0.24, 0, 0.1], ikR: [-0.24, 0, -0.1] },
    s: { root: [0, 0.02, 0.04], hips: [0, -90, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [-6, 0, 0], lArm: [-6, 0, 168], lFore: [-4, 0, 0], lHand: [0, 0, 0], rArm: [-6, 0, -168], rFore: [-4, 0, 0], rHand: [0, 0, 0],
      lThigh: [0, 0, 60], lShin: [4, 0, 0], lFoot: [20, 0, 0], rThigh: [0, 0, -60], rShin: [4, 0, 0], rFoot: [20, 0, 0], fk: 'lr' },
    proc(P, f, m) { const f0 = m.startup - 8; if (f > f0) { const a = Math.min(360, (f - f0) * 360 / (m.active + 8)); Pose.add(P, 'hips', 0, 0, a); P[P_ROOT + 1] += Math.sin(a * DEG * 0.5) * 0.12; } } },
  ginga: { s: { root: [0, -0.4, -0.08], hips: [34, -44, 0], spine: [20, 0, 0], chest: [10, 0, 18], head: [-30, 30, 0], lArm: [-104, 40, 30], lFore: [-110, 0, 0], rArm: [10, 0, -50], rFore: [-20, 0, 0], rHand: [-70, 0, 0], ikL: [0.2, 0, 0.26], ikR: [-0.26, 0, -0.3] } },
  spray: { w: { root: [0, -0.06, -0.02], chest: [0, -12, 0], rArm: [-30, 20, -30], rFore: [-110, 0, 0], rHand: [0, 0, 0] },
    s: { root: [0, -0.1, 0.06], hips: [6, 10, 0], chest: [4, 16, 0], head: [-6, 0, 0], rArm: [-98, -10, -6], rFore: [-6, 0, 0], rHand: [-20, 0, 0], lArm: [-30, 30, 30], lFore: [-100, 0, 0], ikL: [0.14, 0, 0.26] },
    proc(P, f, m) { if (f >= m.startup - 2) Pose.add(P, 'rHand', Math.sin(f * 2.4) * 8, 0, 0); } },
  vault: { w: { root: [0, -0.3, 0], hips: [24, -30, 0], chest: [18, 0, 0], head: [-24, 20, 0], lArm: [30, 0, 30], lFore: [-30, 0, 0], rArm: [30, 0, -30], rFore: [-30, 0, 0] },
    s: { root: [0, 0.1, 0.02], hips: [-30, -30, 0], chest: [-10, 0, 0], head: [-16, 30, 0], lThigh: [-136, 10, 10], lShin: [8, 0, 0], lFoot: [10, 0, 0], rThigh: [24, 0, -10], rShin: [50, 0, 0], rFoot: [30, 0, 0], fk: 'lr',
      lArm: [30, 0, 60], lFore: [-20, 0, 0], rArm: [-160, 0, -24], rFore: [-20, 0, 0] } },
  taunt: { s: GEN.taunt ? null : null },
  cast: { w: { root: [0, 0.02, 0], chest: [-10, 0, 0], head: [-10, 0, 0], lArm: [-160, 20, 20], lFore: [-20, 0, 0], rArm: [-160, -20, -20], rFore: [-20, 0, 0] },
    s: { root: [0, -0.04, 0], chest: [10, 0, 0], head: [0, 10, 0], lArm: [-110, 40, 30], lFore: [-10, 0, 0], lHand: [-60, 0, 0], rArm: [-110, -10, -30], rFore: [-10, 0, 0], rHand: [-60, 0, 0] } },
  vanish: { s: { root: [0, -0.04, 0], hips: [0, 0, 0], chest: [6, 0, 0], head: [10, 0, 0], lArm: [-80, -50, 10], lFore: [-110, 0, 0], rArm: [-80, 50, -10], rFore: [-110, 0, 0] } },
  superPose: { s: { root: [0, -0.12, 0], hips: [6, -10, 0], chest: [-10, 0, 0], head: [-20, 10, 0], lArm: [-30, 0, 60], lFore: [-100, 0, 0], rArm: [-30, 0, -60], rFore: [-100, 0, 0], ikL: [0.16, 0, 0.16], ikR: [-0.16, 0, -0.18] } },
  /* ---- sumo / soundclash */
  harite: { w: { root: [0, -0.14, -0.02], hips: [6, -20, 0], chest: [6, -6, 0], lArm: [-60, 20, 30], lFore: [-90, 0, 0], lHand: [-40, 0, 0], rArm: [-50, 10, -30], rFore: [-100, 0, 0], rHand: [-40, 0, 0] },
    s: { root: [0, -0.16, 0.08], hips: [12, 0, 0], spine: [6, 0, 0], chest: [10, 0, 0], head: [-14, 0, 0], lArm: [-88, 10, 14], lFore: [-14, 0, 0], lHand: [-80, 0, 0], rArm: [-62, -10, -20], rFore: [-80, 0, 0], rHand: [-60, 0, 0], ikL: [0.24, 0, 0.16], ikR: [-0.24, 0, -0.1] },
    proc(P, f, m) { if (f >= m.startup) { const k = Math.sin((f - m.startup) * 1.15); Pose.add(P, 'lArm', k * 26, 0, 0); Pose.add(P, 'lFore', -Math.max(0, k) * 60, 0, 0); Pose.add(P, 'rArm', -k * 26 - 14, 0, 0); Pose.add(P, 'rFore', Math.max(0, k) * 70, 0, 0); Pose.add(P, 'chest', 0, k * 12, 0); } } },
  scratch: { w: { hips: [0, -30, 0], chest: [-6, -10, 0], head: [6, 10, 0], rArm: [-100, 10, -46], rFore: [-140, 0, 0], lArm: [-40, 40, 20], lFore: [-70, 0, 0], lHand: [-30, 0, 0] },
    s: { root: [0, -0.08, 0.04], hips: [4, 0, 0], chest: [4, 6, 0], head: [12, 0, 0], lArm: [-84, 10, 10], lFore: [-10, 0, 0], lHand: [-80, 0, 0], rArm: [-100, 10, -46], rFore: [-140, 0, 0], ikL: [0.1, 0, 0.26] },
    proc(P, f, m) { if (f >= m.startup - 6 && f < m.startup) Pose.add(P, 'lArm', 0, Math.sin(f * 1.7) * 14, 0); } },
  /* ---- wing chun: everything travels down the centreline */
  vfist: { w: { lArm: [-66, 22, 8], lFore: [-96, 0, 0], lHand: [0, 0, 0] },
    s: { root: [0, -0.075, 0.05], hips: [4, -10, 0], chest: [2, -2, 0], head: [-6, 12, 0], lArm: [-86, 18, 2], lFore: [-4, 0, 0], lHand: [0, 0, 0], rArm: [-50, 28, -8], rFore: [-116, 0, 0], rHand: [-46, 0, 0] } },
  chainPunch: { w: { root: [0, -0.08, 0], hips: [4, -12, 0], lArm: [-66, 20, 6], lFore: [-104, 0, 0], lHand: [0, 0, 0], rArm: [-66, 20, -6], rFore: [-104, 0, 0], rHand: [0, 0, 0] },
    s: { root: [0, -0.08, 0.05], hips: [4, -8, 0], chest: [4, -2, 0], head: [-8, 8, 0], lArm: [-84, 16, 4], lFore: [-10, 0, 0], lHand: [0, 0, 0], rArm: [-66, 18, -4], rFore: [-100, 0, 0], rHand: [0, 0, 0] },
    // fists roll over each other: as one lands the other is already chambered behind it
    proc(P, f, m) { if (f >= m.startup - 1 && f <= m.startup + m.active + 2) { const e = (Math.sin((f - m.startup) * 1.05 + 1.57) + 1) / 2;
      Pose.set(P, 'lArm', -62 - 26 * e, 18, 6 - 2 * e); Pose.set(P, 'lFore', -108 + 100 * e, 0, 0); Pose.set(P, 'rArm', -88 + 26 * e, 18, -4 - 2 * e); Pose.set(P, 'rFore', -8 - 100 * e, 0, 0); Pose.add(P, 'chest', 0, (e - 0.5) * 8, 0); } } },
  tanDa: { w: { root: [0, -0.1, 0], hips: [4, -14, 0], lArm: [-90, 30, 20], lFore: [-60, 0, 0], lHand: [20, 0, 0] },
    s: { root: [0, -0.16, 0.06], hips: [10, 10, 0], chest: [8, 6, 0], head: [-10, 0, 0], lArm: [-118, 40, 30], lFore: [-50, 0, 0], lHand: [30, 0, 0], rArm: [-80, -10, -4], rFore: [-6, 0, 0], rHand: [0, 0, 0], ikL: [0.12, 0, 0.14] } },
  bongSau: { s: { root: [0, -0.09, -0.02], hips: [4, -20, 0], chest: [0, -8, 0], head: [-6, 20, 0], lArm: [-76, 70, 64], lFore: [-58, 0, 0], lHand: [-10, 0, 0], rArm: [-58, 30, -10], rFore: [-112, 0, 0], rHand: [-50, 0, 0] } },
  biuElbow: { w: { root: [0, -0.18, 0], hips: [12, -20, 0], chest: [12, -6, 0], rArm: [-50, 30, -30], rFore: [-140, 0, 0] },
    s: { root: [0, 0.02, 0.06], hips: [-4, 20, 0], spine: [-4, 6, 0], chest: [-8, 14, 0], head: [-16, 0, 0], rArm: [-160, -20, -40], rFore: [-150, 0, 0], lArm: [-60, 30, 20], lFore: [-100, 0, 0], lHand: [-30, 0, 0], ikR: [-0.1, 0.05, -0.16] } },
  lowFront: { w: { root: [0, -0.06, -0.02], lThigh: [-50, 20, 4], lShin: [90, 0, 0], lFoot: [10, 0, 0], fk: 'l' },
    s: { root: [0, -0.07, 0.03], hips: [-2, -16, 0], chest: [-4, -4, 0], head: [-4, 16, 0], lThigh: [-46, 20, 2], lShin: [8, 0, 0], lFoot: [-50, 0, 0], fk: 'l', ikR: [-0.12, 0, -0.12] } },
  /* ---- savate: kicks land with the toe and the heel of the shoe */
  chasseBas: { w: { hips: [0, -70, 0], chest: [0, 0, -6], lThigh: [-24, 0, 40], lShin: [110, 0, 0], fk: 'l' },
    s: { root: [0, -0.06, -0.02], hips: [0, -84, 0], spine: [0, 0, -8], chest: [0, 10, -10], head: [0, 66, 8], lThigh: [-6, 0, 46], lShin: [6, 0, 0], lFoot: [0, 0, 0], fk: 'l', ikR: [-0.16, 0, -0.08],
      lArm: [-60, 30, 30], lFore: [-110, 0, 0], rArm: [-30, 30, -20], rFore: [-124, 0, 0] } },
  fouette: { w: { hips: [0, -40, 0], rThigh: [-70, 30, -46], rShin: [120, 0, 0], rFoot: [40, 0, 0], fk: 'r' },
    s: { root: [0, 0, 0.03], hips: [-8, 66, -16], spine: [-6, 0, 12], chest: [-16, -48, 12], head: [-4, -20, 0], rThigh: [-90, -38, -32], rShin: [4, 0, 0], rFoot: [60, 0, 0], fk: 'r', ikL: [0.04, 0.05, 0.08],
      lArm: [-70, 30, 30], lFore: [-110, 0, 0], rArm: [30, 0, -46], rFore: [-50, 0, 0] } },
  fouetteHigh: { w: { hips: [0, -40, 0], rThigh: [-100, 30, -46], rShin: [124, 0, 0], rFoot: [40, 0, 0], fk: 'r' },
    s: { root: [0, 0.02, 0.03], hips: [-14, 70, -24], spine: [-10, 0, 16], chest: [-20, -50, 16], head: [-2, -22, 0], rThigh: [-126, -40, -30], rShin: [4, 0, 0], rFoot: [60, 0, 0], fk: 'r', ikL: [0.04, 0.06, 0.06],
      lArm: [-70, 30, 40], lFore: [-110, 0, 0], rArm: [40, 0, -54], rFore: [-40, 0, 0] } },
  rafale: { w: { hips: [0, -40, 0], rThigh: [-70, 30, -46], rShin: [120, 0, 0], rFoot: [40, 0, 0], fk: 'r' },
    s: { root: [0, 0, 0.03], hips: [-8, 66, -16], spine: [-6, 0, 12], chest: [-16, -48, 12], head: [-4, -20, 0], rThigh: [-90, -38, -32], rShin: [4, 0, 0], rFoot: [60, 0, 0], fk: 'r', ikL: [0.04, 0.05, 0.08],
      lArm: [-70, 30, 30], lFore: [-110, 0, 0], rArm: [30, 0, -46], rFore: [-50, 0, 0] },
    // a burst of fouettés off the same leg: shin, ribs, head, each one snapped back before the next
    proc(P, f, m) { if (f >= m.startup && f <= m.startup + m.active) { const i = Math.floor((f - m.startup) / 3.6), q = ((f - m.startup) % 3.6) / 3.6, h = [-50, -88, -124][i % 3], snap = q < 0.5 ? 1 : 1 - (q - 0.5) * 1.6;
      Pose.set(P, 'rThigh', h * snap - 20 * (1 - snap), -38, -32); Pose.set(P, 'rShin', 4 + (1 - snap) * 100, 0, 0); } } },
  /* ---- kali escrima: the rattan does the work, wrists snap at the end of every strike */
  stickFlick: { w: { lArm: [-96, 40, 34], lFore: [-110, 0, 0], lHand: [-40, 0, 0] },
    s: { root: [0, -0.1, 0.05], hips: [6, -40, 0], chest: [4, -10, 0], head: [-10, 30, 0], lArm: [-84, 46, 6], lFore: [-12, 0, 0], lHand: [50, 0, 0], rArm: [-24, 34, -48], rFore: [-128, 0, 0] } },
  stickSlash: { w: { root: [0, -0.1, 0], hips: [6, -44, 0], chest: [4, -12, 0], rArm: [-160, 20, -40], rFore: [-80, 0, 0], rHand: [-30, 0, 0] },
    s: { root: [0, -0.13, 0.08], hips: [8, 22, 0], spine: [6, 8, 0], chest: [10, 16, 0], head: [-10, -4, 0], rArm: [-66, -30, -20], rFore: [-16, 0, 0], rHand: [50, 0, 0], lArm: [-50, 34, 30], lFore: [-110, 0, 0], ikL: [0.14, 0, 0.26] } },
  stickCross: { w: { root: [0, -0.06, -0.02], chest: [-12, 0, 0], head: [-14, 10, 0], lArm: [-166, -10, 26], lFore: [-60, 0, 0], lHand: [-30, 0, 0], rArm: [-166, 10, -26], rFore: [-60, 0, 0], rHand: [-30, 0, 0] },
    s: { root: [0, -0.16, 0.09], hips: [14, -10, 0], spine: [8, 0, 0], chest: [16, 0, 0], head: [-6, 8, 0], lArm: [-66, 36, 4], lFore: [-14, 0, 0], lHand: [60, 0, 0], rArm: [-66, 36, -4], rFore: [-14, 0, 0], rHand: [60, 0, 0], ikL: [0.15, 0, 0.26] } },
  stickOH: { w: { root: [0, -0.02, -0.02], chest: [-14, 6, 0], head: [-14, 10, 0], rArm: [-176, 0, -16], rFore: [-60, 0, 0], rHand: [-40, 0, 0] },
    s: { root: [0, -0.14, 0.08], hips: [14, 12, 0], chest: [18, 10, 0], head: [-6, 6, 0], rArm: [-74, -20, -8], rFore: [-12, 0, 0], rHand: [60, 0, 0], lArm: [-40, 30, 30], lFore: [-100, 0, 0] } },
  sinawali: { w: { root: [0, -0.1, 0], hips: [6, -24, 0], lArm: [-150, 20, 30], lFore: [-70, 0, 0], rArm: [-80, 20, -30], rFore: [-60, 0, 0] },
    s: { root: [0, -0.12, 0.06], hips: [8, -16, 0], chest: [8, -4, 0], head: [-10, 16, 0], lArm: [-100, 30, 20], lFore: [-40, 0, 0], rArm: [-100, 30, -20], rFore: [-40, 0, 0] },
    // the weave: the sticks trade high and low strikes in a figure-eight, one rising as the other falls
    proc(P, f, m) { if (f >= m.startup - 2 && f <= m.startup + m.active + 2) { const k = Math.sin((f - m.startup) * 0.8);
      Pose.set(P, 'lArm', -110 - 55 * k, 30, 20 + 10 * k); Pose.set(P, 'lFore', -50 + 30 * k, 0, 0); Pose.set(P, 'lHand', -30 * k, 0, 0);
      Pose.set(P, 'rArm', -110 + 55 * k, 30, -20 + 10 * k); Pose.set(P, 'rFore', -50 - 30 * k, 0, 0); Pose.set(P, 'rHand', 30 * k, 0, 0); Pose.add(P, 'chest', 0, k * 10, 0); } } },
  redonda: { w: { root: [0, -0.12, 0], hips: [6, -60, 0], chest: [4, -20, 0], lArm: [-90, 0, 60], lFore: [-30, 0, 0], rArm: [-90, 0, -60], rFore: [-30, 0, 0] },
    s: { root: [0, -0.12, 0.04], hips: [6, 40, 0], chest: [6, 20, 0], head: [-10, -20, 0], lArm: [-90, -10, 70], lFore: [-20, 0, 0], lHand: [75, 0, 0], rArm: [-90, 10, -70], rFore: [-20, 0, 0], rHand: [75, 0, 0] },
    // a full turn with both sticks out like rotor blades
    proc(P, f, m) { if (f >= m.startup - 3 && f <= m.startup + m.active) { const a = (f - m.startup + 3) / (m.active + 3); Pose.add(P, 'hips', 0, -a * 360, 0); } } },
  abaniko: { w: { root: [0, -0.2, 0], hips: [14, -30, 0], chest: [12, -8, 0], rArm: [-10, 40, -40], rFore: [-100, 0, 0], rHand: [-30, 0, 0] },
    s: { root: [0, 0.02, 0.06], hips: [-6, 16, 0], spine: [-6, 8, 0], chest: [-10, 10, 0], head: [-20, 4, 0], rArm: [-172, -14, -16], rFore: [-30, 0, 0], rHand: [60, 0, 0], lArm: [-60, 30, 30], lFore: [-100, 0, 0], ikR: [-0.1, 0.06, -0.2] } },
  tapi: { s: { root: [0, -0.12, -0.03], hips: [6, -30, 0], chest: [0, -10, 0], head: [-4, 20, 0], lArm: [-112, 44, 34], lFore: [-76, 0, 0], lHand: [-10, 0, 0], rArm: [-108, 30, -40], rFore: [-80, 0, 0], rHand: [-10, 0, 0] } },
  stickDive: { base: 'air', w: { chest: [-16, 0, 0], lArm: [-170, 0, 16], lFore: [-50, 0, 0], rArm: [-170, 0, -16], rFore: [-50, 0, 0] },
    s: { hips: [20, -10, 0], chest: [26, 0, 0], head: [10, 10, 0], lArm: [-60, 20, 10], lFore: [-10, 0, 0], lHand: [50, 0, 0], rArm: [-60, -10, -10], rFore: [-10, 0, 0], rHand: [50, 0, 0], lThigh: [-70, 0, 10], lShin: [110, 0, 0], rThigh: [-40, 0, -10], rShin: [90, 0, 0], fk: 'lr' } },
  /* ---- MAGNA: Iron Blueprint */
  girder: { w: { root: [0, -0.06, -0.02], hips: [0, -10, 0], chest: [0, 24, 0], head: [-6, 10, 0], lArm: [-80, -30, 50], lFore: [-120, 0, 0], rArm: [-10, 10, -30], rFore: [-90, 0, 0] },   // the lead arm swung out straight like a girder on a crane
    s: { root: [0, -0.1, 0.08], hips: [4, -56, 0], chest: [2, -22, 0], head: [-6, 40, 0], lArm: [-92, 72, 4], lFore: [-2, 0, 0], lHand: [0, 0, 40], rArm: [-10, 10, -30], rFore: [-90, 0, 0] } },
  gavel: { w: { root: [0, 0.02, -0.02], chest: [-16, 0, 0], head: [-16, 0, 0], lArm: [-172, 14, 8], lFore: [-40, 0, 0], rArm: [-172, -14, -8], rFore: [-40, 0, 0] },   // both fists locked overhead, brought down like a judge's gavel
    s: { root: [0, -0.18, 0.1], hips: [22, 0, 0], spine: [12, 0, 0], chest: [20, 0, 0], head: [-6, 0, 0], lArm: [-62, 20, 6], lFore: [-20, 0, 0], rArm: [-62, -20, -6], rFore: [-20, 0, 0] } },
  lance: { w: { root: [0, -0.04, -0.06], hips: [0, -62, 0], chest: [-10, -20, 0], head: [-6, 42, 0], rArm: [30, 0, -70], rFore: [-20, 0, 0], rHand: [0, 0, 0], lArm: [-84, 20, 10], lFore: [-8, 0, 0] },   // a steel rod thrown like a javelin, lead hand sighting the target
    s: { root: [0, -0.1, 0.1], hips: [6, 10, 0], chest: [8, 8, 0], head: [-6, 4, 0], rArm: [-96, -16, -4], rFore: [-4, 0, 0], rHand: [-30, 0, 0], lArm: [-10, 20, 30], lFore: [-90, 0, 0], ikL: [0.1, 0, 0.3] } },
  raise: { w: { root: [0, -0.2, 0], hips: [16, -20, 0], chest: [20, 0, 0], head: [-10, 20, 0], lArm: [-30, 10, 20], lFore: [-20, 0, 0], lHand: [60, 0, 0], rArm: [10, 0, -20], rFore: [-90, 0, 0] },   // palm down to the floor, then up: the pillar follows the hand
    s: { root: [0, 0.02, 0.04], hips: [-6, -24, 0], chest: [-12, -4, 0], head: [-24, 22, 0], lArm: [-150, 10, 10], lFore: [-20, 0, 0], lHand: [-60, 0, 0], rArm: [4, 0, -24], rFore: [-90, 0, 0] } },
  wrecking: { s: { root: [0, -0.06, 0], hips: [4, 0, 0], chest: [6, 0, 0], head: [-8, 0, 0], lArm: [-20, 0, 70], lFore: [-100, 0, 0], rArm: [-6, 0, -86], rFore: [-2, 0, 0] },   // one arm out stiff like the chain of a wrecking ball
    proc(P, f) { Pose.add(P, 'hips', 0, -f * 22, 0); } },
  /* ---- ZORAKU: Drowned Fist */
  clawRake: { w: { root: [0, -0.06, -0.02], hips: [6, -40, 0], chest: [6, -24, 0], head: [-10, 30, 0], lArm: [-160, 30, 40], lFore: [-40, 0, 0], lHand: [40, 0, 0] },   // the claw raised high, then raked down across the body
    s: { root: [0, -0.14, 0.08], hips: [16, -6, 0], chest: [20, -2, 0], head: [-12, 6, 0], lArm: [-56, -30, 10], lFore: [-14, 0, 0], lHand: [50, 0, 0], rArm: [10, 10, -30], rFore: [-40, 0, 0] } },
  skullHold: { s: { root: [0, -0.04, 0.06], hips: [4, -16, 0], chest: [-8, -10, 0], head: [-14, 12, 0], lArm: [-132, -6, 10], lFore: [-12, 0, 0], lHand: [56, 0, 0], rArm: [12, 0, -20], rFore: [-20, 0, 0], rHand: [24, 0, 0] } },   // one arm up and out, a head in the hand
  abyssSlam: { w: { root: [0, 0.04, -0.02], chest: [-18, 0, 0], head: [-20, 0, 0], lArm: [-170, 10, 20], lFore: [-30, 0, 0], rArm: [-170, -10, -20], rFore: [-30, 0, 0] },   // both claws overhead, then down into the floor
    s: { root: [0, -0.36, 0.1], hips: [38, 0, 0], spine: [16, 0, 0], chest: [30, 0, 0], head: [0, 0, 0], lArm: [-40, 20, 20], lFore: [-10, 0, 0], lHand: [60, 0, 0], rArm: [-40, -20, -20], rFore: [-10, 0, 0], rHand: [60, 0, 0], ikL: [0.2, 0, 0.24], ikR: [-0.2, 0, -0.2] } },
  graveRise: { w: { root: [0, -0.3, 0], hips: [30, -20, 0], chest: [30, -10, 0], head: [-20, 10, 0], lArm: [10, 10, 30], lFore: [-20, 0, 0], lHand: [50, 0, 0], rArm: [20, 0, -20], rFore: [-30, 0, 0] },   // a claw dragged up the front of their body, from the floor to the sky
    s: { root: [0, 0.06, 0.06], hips: [-10, 20, 0], chest: [-16, 16, 0], head: [-30, -6, 0], lArm: [-176, -10, 16], lFore: [-24, 0, 0], lHand: [-40, 0, 0], rArm: [-10, 10, -40], rFore: [-60, 0, 0] } },
  lantern: { w: { root: [0, -0.1, -0.04], hips: [6, -50, 0], chest: [6, -20, 0], head: [-10, 40, 0], rArm: [40, 10, -30], rFore: [-50, 0, 0], rHand: [-40, 0, 0], lArm: [-50, 20, 30], lFore: [-60, 0, 0] },   // ghost-fire carried low at the hip, then pushed out on an open palm
    s: { root: [0, -0.12, 0.1], hips: [8, 10, 0], chest: [10, 10, 0], head: [-10, 0, 0], rArm: [-82, -20, -6], rFore: [-8, 0, 0], rHand: [-60, 0, 0], lArm: [-10, 20, 30], lFore: [-80, 0, 0] } },
  /* ---- KIRANA: Harimau Silat */
  harimauClaw: { w: { root: [0, -0.2, -0.02], hips: [18, -40, 0], chest: [10, -20, 0], lArm: [-100, 40, 40], lFore: [-90, 0, 0], lHand: [50, 0, 0] },   // a low raking paw strike straight out of the crouch
    s: { root: [0, -0.24, 0.1], hips: [20, 6, 0], chest: [16, 10, 0], head: [-24, 0, 0], lArm: [-80, -10, 20], lFore: [-20, 0, 0], lHand: [60, 0, 0], rArm: [-30, 30, -40], rFore: [-100, 0, 0], rHand: [40, 0, 0] } },
  pounce: { w: { root: [0, -0.3, 0], hips: [30, -10, 0], chest: [24, 0, 0], head: [-30, 0, 0], lArm: [-10, 10, 20], lFore: [-60, 0, 0], rArm: [-10, -10, -20], rFore: [-60, 0, 0] },   // both paws out in front, the whole body behind them
    s: { root: [0, 0, 0.1], hips: [40, 0, 0], chest: [30, 0, 0], head: [-40, 0, 0], lArm: [-150, 16, 16], lFore: [-30, 0, 0], lHand: [60, 0, 0], rArm: [-150, -16, -16], rFore: [-30, 0, 0], rHand: [60, 0, 0] } },
  risingClaw: { w: { root: [0, -0.3, 0], hips: [24, -30, 0], chest: [20, -10, 0], rArm: [10, 20, -30], rFore: [-90, 0, 0], rHand: [40, 0, 0] },
    s: { root: [0, 0.04, 0.04], hips: [-6, 24, 0], chest: [-14, 20, 0], head: [-30, -10, 0], rArm: [-178, -16, -10], rFore: [-20, 0, 0], rHand: [50, 0, 0], lArm: [-30, 30, 40], lFore: [-90, 0, 0] } },
  /* ---- TEJAS: Kalaripayattu */
  spearHand: { w: { hips: [0, -50, 0], chest: [0, -20, 0], rArm: [-30, 20, -30], rFore: [-120, 0, 0] },   // fingers straight like a cobra's head, shot at the throat
    s: { root: [0, -0.12, 0.12], hips: [8, 14, 0], chest: [8, 10, 0], head: [-6, -4, 0], rArm: [-94, -14, -2], rFore: [-2, 0, 0], rHand: [-10, 0, 0], lArm: [-50, 30, 30], lFore: [-110, 0, 0] } },
  throwGrab: { s: { root: [0, -0.08, 0.06], hips: [8, -10, 0], chest: [8, 0, 0], head: [-10, 10, 0], lArm: [-80, 30, 20], lFore: [-50, 0, 0], rArm: [-80, -20, -20], rFore: [-50, 0, 0] } },
  throwToss: { s: { root: [0, -0.1, 0.06], hips: [4, 70, 0], chest: [-10, 30, 0], head: [-10, -20, 0], lArm: [-150, -10, 30], lFore: [-20, 0, 0], rArm: [-150, 10, -30], rFore: [-20, 0, 0] } },
  throwSlam: { s: { root: [0, -0.24, 0.1], hips: [30, 0, 0], chest: [30, 0, 0], head: [10, 0, 0], lArm: [-60, 20, 20], lFore: [-20, 0, 0], rArm: [-60, -20, -20], rFore: [-20, 0, 0] } },
};

/* time token -> frame */
function atkTime(tok, m) {
  if (typeof tok === 'number') return tok;
  const su = m.startup, ae = m.startup + m.active;
  if (tok === 'w') return Math.max(1, Math.round(su * 0.55));
  if (tok === 's') return su;
  if (tok === 'a') return ae;
  if (tok === 'e') return m.total;
  return 0;
}

/** Build keyframe clip for a move given the fighter's style. */
function buildAttackClip(animId, style, m, D) {
  const A = ATK[animId] || ATK.jab;
  const baseName = m.posture === 'crouch' ? 'crouch' : m.posture === 'air' ? 'air' : (A.base || 'stand');
  const base = baseName === 'crouch' ? genPose('crouch', style, D) : baseName === 'air' ? genPose('jumpFall', style, D) : stanceBase(style);
  const keys = [{ f: 0, P: base }];
  if (A.keys) {
    for (const [tok, part] of A.keys) keys.push({ f: atkTime(tok, m), P: over(base, part), e: 'out' });
    const last = keys[keys.length - 1];
    keys.push({ f: Math.max(last.f + 1, m.startup + m.active), P: last.P });
  } else {
    if (A.w) keys.push({ f: atkTime('w', m), P: over(base, A.w), e: 'inout' });
    const S = over(base, A.s || {});
    keys.push({ f: Math.max(atkTime('w', m) + 1, m.startup), P: S, e: 'out' });
    keys.push({ f: m.startup + m.active, P: S });
  }
  const endPose = m.endPose === 'crouch' ? genPose('crouch', style, D) : base;
  keys.push({ f: Math.max(keys[keys.length - 1].f + 1, m.total), P: endPose, e: 'inout' });
  keys.sort((a, b) => a.f - b.f);
  return { keys, proc: A.proc || null };
}
const EASE = { out: easeOut, in: easeIn, inout: easeInOut, linear: t => t };
function evalClip(clip, f, out) {
  const k = clip.keys;
  if (f <= k[0].f) return Pose.copy(out, k[0].P);
  for (let i = 0; i < k.length - 1; i++) {
    if (f < k[i + 1].f) {
      const t = (f - k[i].f) / Math.max(1e-6, k[i + 1].f - k[i].f);
      return Pose.lerp(out, k[i].P, k[i + 1].P, (EASE[k[i + 1].e] || easeInOut)(t));
    }
  }
  return Pose.copy(out, k[k.length - 1].P);
}

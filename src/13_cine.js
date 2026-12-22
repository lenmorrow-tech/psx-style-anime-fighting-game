/* =============================================================================
   13_cine.js : cinematic Ultimates. When an Ultimate's first hit connects the
   match hands control to a scripted sequence: letterbox, stage darkening,
   orbiting camera angles, multi-hit choreography and a big finisher.
   ========================================================================== */

const CINE_DMG = { abyss: 520, harimau: 480, kalari: 480, flurry: 470, titan: 520, wheel: 460, eclipse: 500, knockout: 480, riot: 470, cypher: 470, crane: 480, lucha: 520, bancho: 510, roda: 480, tag: 480, skyline: 480, dohyo: 520, mixtape: 480, octagon: 490, dummy: 480, paris: 490, rattan: 490, demolition: 500 };
/** DOZER's overhead press: both arms locked straight up, wide base */
const SUMO_LIFT = { root: [0, -0.1, 0], hips: [6, -40, 0], chest: [-12, 14, 0], head: [-26, 20, 0], lArm: [-172, 0, 22], lFore: [-26, 0, 0], lHand: [-30, 0, 0], rArm: [-172, 0, -22], rFore: [-26, 0, 0], rHand: [-30, 0, 0], ikL: [0.23, 0, 0.2], ikR: [-0.23, 0, -0.18] };
const _atkPoseCache = new Map();
/** Fighter pose for attack anim `id` at progress k (0 windup .. 1 full strike). */
function atkPose(f, id, k, out) {
  const key = f.style + id + f.D.hipY.toFixed(3);
  let clip = _atkPoseCache.get(key);
  if (!clip) { clip = buildAttackClip(id, f.style, { startup: 6, active: 4, recovery: 10, total: 20, posture: ATK[id] && ATK[id].base === 'crouch' ? 'crouch' : 'stand' }, f.D); _atkPoseCache.set(key, clip); }
  evalClip(clip, clamp(k, 0, 1) * 8, out);
  if (clip.proc) clip.proc(out, clamp(k, 0, 1) * 8, { startup: 6, active: 4 });
  return out;
}

class Cine {
  constructor(B, att, vic, m) {
    this.B = B; this.att = att; this.vic = vic; this.move = m; this.type = m.cine || 'flurry';
    this.t = 0; this.hitCount = 0; this.done = false;
    this.total = CINE_DMG[this.type] || 450;
    this.dealt = 0;
    this.cam = { pos: B.camPos.clone(), look: B.camLook.clone(), fov: 30, k: 0.2 };
    for (const f of [att, vic]) { f.setState('cine'); f.cine = true; f.cinePose = Pose.make(); f.cineRot = 0; f.move = null; f.fm.mat.uniforms.uDarkenMul.value = 0; f.hitstop = 0; }
    vic.cineVictim = true;
    this.x0 = att.x; this.dir = att.facing;
    this.gap = (0.6 + 0.26 * (att.D.m + vic.D.m) / 2) * Math.max(att.S, vic.S);
    // make room toward the center of the stage
    const room = this.dir > 0 ? STAGE_HALF - 2.4 : -STAGE_HALF + 2.4;
    if ((this.dir > 0 && att.x > room) || (this.dir < 0 && att.x < room)) this.x0 = room;
    for (const p of B.projectiles) B.removeProj(p); B.projectiles.length = 0;
    this.len = { abyss: 280, harimau: 245, kalari: 245, flurry: 250, titan: 230, wheel: 230, eclipse: 260, knockout: 240, riot: 230, cypher: 235, crane: 240, lucha: 225, bancho: 235, roda: 240, tag: 245, skyline: 240, dohyo: 232, mixtape: 240, octagon: 245, dummy: 240, paris: 240, rattan: 240, demolition: 250 }[this.type] || 240;
    SFX.play('ultimate');
    B.stage.hype(1.5);
  }
  hit(n, o = {}) {
    // n = expected hit count for even damage distribution
    const B = this.B, a = this.att, v = this.vic;
    this.hitCount++;
    let dmg = Math.round(this.total / n * a.stats.pw / v.stats.def);
    if (o.final) dmg = Math.max(dmg, Math.round(this.total * a.stats.pw / v.stats.def) - this.dealt);
    this.dealt += dmg;
    v.hp -= dmg; v.comboDmg += dmg; v.combo++;
    if (v.hp <= 0 && !o.final) v.hp = 1;
    const cy = v.y + 1.15 * v.S + (o.dy || 0);
    B.fx.spark(o.spark || (o.final ? 'hitS' : (this.hitCount % 2 ? 'hitH' : 'hitL')), v.x + (o.dx || 0), cy, o.final ? 1.8 : 0.9 + Math.random() * 0.4, { streaks: o.final ? 12 : 4, streakCol: o.col || '#ffe04a' });
    SFX.play('hit', { lvl: o.final ? 2 : (this.hitCount % 3 === 0 ? 2 : 1) });
    if (o.final) { SFX.play('ko'); B.shake(16); R.flashWhite = 0.7; B.fx.burst(v.x, cy, o.col || '#ffd23a', 20, 0.08); }
    else B.shake(o.shake || 3);
    v.flash = 4; v.flashCol = [1, 0.9, 0.7];
    if (Math.random() < 0.25 && !o.final) B.fx.pop(COMIC_WORDS[(Math.random() * COMIC_WORDS.length) | 0], v.x, cy + 0.5, { len: 22 });
  }
  setCam(px, py, pz, lx, ly, lz, fov = 30, k = 0.2) {
    this.cam.pos.set(px, py, pz); this.cam.look.set(lx, ly, lz); this.cam.fov = fov; this.cam.k = k;
  }
  update() {
    this.t++;
    const t = this.t, a = this.att, v = this.vic, d = this.dir, S = a.S;
    // fighters don't tick during a cinematic: advance their state frame so the blend into cine poses completes
    a.sf++; v.sf++;
    PSXU.uDarken.value = Math.min(0.62, t * 0.05);
    const fn = this['run_' + this.type] || this.run_flurry;
    fn.call(this, t, a, v, d, S);
    if (t >= this.len) { this.finish(); return true; }
    return false;
  }
  /* --------------------------------------------------------- scripts */
  run_flurry(t, a, v, d, S) {
    const x0 = this.x0;
    if (t < 20) { const k = easeOut(t / 20); a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap; atkPose(a, 'rush', 0.3 + k * 0.7, a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D)); this.setCam(a.x - d * 1.5, 1.3, 3.6, (a.x + v.x) / 2, 1.2, 0, 34); }
    else if (t < 150) {
      const i = Math.floor((t - 20) / 6), k = ((t - 20) % 6) / 6;
      const seq = ['jab', 'straight', 'hook', 'bodyblow', 'elbow', 'uppercut', 'roundhouse', 'knee'];
      atkPose(a, seq[i % seq.length], k < 0.5 ? k * 2 : 1 - (k - 0.5), a.cinePose);
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'chest', Math.sin(t) * 8, 0, 0);
      v.x = a.x + d * (this.gap + Math.sin(t * 0.7) * 0.03);
      if ((t - 20) % 6 === 3) this.hit(23, { dx: -d * 0.25 });
      const ang = (t - 20) * 0.03 * d;
      this.setCam(a.x + d * 0.4 + Math.sin(ang) * 2.8, 1.25 + Math.sin(t * 0.05) * 0.2, Math.cos(ang) * 2.8 + 0.6, (a.x + v.x) / 2, 1.15, 0, 36, 0.12);
    } else if (t < 175) { a.cinePose.set(genPose('crouch', a.style, a.D)); Pose.add(a.cinePose, 'rArm', 30, 0, -20); v.cinePose.set(genPose('dizzy', v.style, v.D)); this.setCam(a.x - d * 0.3, 0.6, 2.6, a.x + d * 0.4, 1.0, 0, 40); a.auraT = 30; }
    else {
      const k = (t - 175) / 30;
      atkPose(a, 'risingUpper', clamp(k * 2, 0, 1), a.cinePose);
      a.y = Math.min(2.2, Math.max(0, (t - 175) * 0.09)) * (t < 215 ? 1 : Math.max(0, 1 - (t - 215) / 15));
      if (t === 178) this.hit(23, { final: true, col: '#ff7a1a', spark: 'hitS', dy: 0.3 });
      if (t >= 178) { v.y = Math.min(4, (t - 178) * 0.14); v.x += d * 0.01; v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 178) * 14; }
      if (t % 3 === 0) this.B.fx.burst(a.x + d * 0.3, a.y + 1.4, '#ff8a2a', 2, 0.03);
      this.setCam(a.x - d * 1.2, 0.5, 4.2, a.x + d * 0.3, 1.5 + a.y * 0.6, 0, 40, 0.15);
    }
  }
  run_titan(t, a, v, d, S) {
    const x0 = this.x0;
    if (t < 30) { a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * 0.55 * S; atkPose(a, 'grab', 1, a.cinePose); v.cinePose.set(genPose('grabbed', v.style, v.D)); this.setCam(a.x + d * 1.4, 1.2, 3.2, a.x + d * 0.3, 1.2, 0, 34); if (t === 10) this.hit(4, { dy: 0.1 }); }
    else if (t < 110) {
      const k = (t - 30) / 80;
      a.y = Math.sin(k * Math.PI * 0.5) * 7; v.y = a.y + 0.9;
      v.x = a.x + d * 0.1; atkPose(a, 'throwToss', 1, a.cinePose); v.cinePose.set(genPose('thrown', v.style, v.D)); v.cineRot = 180;
      a.cineRot = -k * 720 * 0.5;
      this.setCam(a.x + d * 3, 1 + a.y * 0.4, 5, a.x, a.y + 1, 0, 40, 0.12);
      if (t === 60) this.hit(4, { dy: 0.5 });
    } else if (t < 135) {
      const k = (t - 110) / 25;
      a.y = 7 * (1 - easeIn(k)); v.y = Math.max(0, a.y - 0.6); a.cineRot = 0; v.cineRot = 180;
      atkPose(a, 'throwSlam', 1, a.cinePose);
      this.setCam(a.x + d * 2.5, 0.4, 4, a.x, Math.max(1, a.y), 0, 44, 0.3);
    } else {
      if (t === 135) { this.hit(4, { final: true, col: '#ff3a2a', dy: -0.9 }); this.B.fx.dust(v.x - 0.6, 0, -1, 2.4); this.B.fx.dust(v.x + 0.6, 0, 1, 2.4); this.B.fx.ring(v.x, 0.3, '#ffa040', 4); }
      a.y = 0; v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D)); atkPose(a, 'throwSlam', 1, a.cinePose);
      this.setCam(a.x - d * 1.5, 2.6, 4.5, v.x, 0.5, 0, 36, 0.08);
    }
  }
  run_wheel(t, a, v, d, S) {
    const x0 = this.x0;
    if (t < 160) {
      a.x = lerp(a.x, x0, 0.1); v.x = a.x + d * this.gap;
      a.y = Math.min(2.2, t * 0.02); v.y = a.y + Math.min(0.6, t * 0.01);
      atkPose(a, 'spinAir', 1, a.cinePose); Pose.add(a.cinePose, 'hips', 0, -t * 26, 0);
      v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = Math.sin(t * 0.2) * 20;
      if (t % 9 === 4) this.hit(18, { dy: (t % 2) * 0.3 });
      const ang = t * 0.025;
      this.setCam(a.x + Math.sin(ang) * 4, 1 + a.y * 0.6, Math.cos(ang) * 4, a.x + d * 0.3, a.y + 1.2, 0, 34, 0.12);
    } else if (t < 190) {
      atkPose(a, 'axeKick', (t - 160) / 20, a.cinePose); a.y = 2.6; v.y = 2.2;
      this.setCam(a.x - d * 2, 3.6, 3.5, a.x, 2.2, 0, 40, 0.2);
    } else {
      if (t === 190) this.hit(18, { final: true, col: '#5affff' });
      a.y = Math.max(0, a.y - 0.12); v.y = Math.max(0, v.y - 0.25); v.cinePose.set(genPose(v.y > 0 ? 'airHit' : 'lie', v.style, v.D)); v.cineRot = v.y > 0 ? 90 : 0;
      atkPose(a, 'axeKick', 1, a.cinePose);
      if (v.y <= 0 && !this.slammed) { this.slammed = true; this.B.fx.dust(v.x, 0, 0, 2.5); this.B.shake(10); }
      this.setCam(a.x - d * 1.6, 1.5, 5, (a.x + v.x) / 2, 0.8, 0, 34, 0.1);
    }
  }
  run_eclipse(t, a, v, d, S) {
    const x0 = this.x0;
    PSXU.uDarken.value = Math.min(0.85, t * 0.04);
    v.x = lerp(v.x, x0 + d * 0.8, 0.2);
    if (t < 170) {
      // blink around the victim, slashing from different angles
      const i = Math.floor(t / 14), k = (t % 14) / 14;
      const ang = i * 2.1;
      a.x = v.x + Math.cos(ang) * 0.9 * (i % 2 ? 1 : -1); a.y = (i % 3 === 2) ? 0.9 : 0;
      a.facing = v.x >= a.x ? 1 : -1;
      atkPose(a, i % 2 ? 'palm' : 'backfist', k * 2, a.cinePose);
      a.visible = k > 0.15;
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); v.y = Math.min(0.8, t * 0.006);
      if (t % 14 === 7) { this.hit(13, { col: '#ff2a4a', spark: 'hitS' }); this.B.fx.burst(a.x, 1.2, a.auraCol, 6, 0.04); }
      const ca = t * 0.02;
      this.setCam(v.x + Math.sin(ca) * 3.5, 1.4, Math.cos(ca) * 3.5, v.x, 1.3, 0, 38, 0.1);
    } else {
      a.visible = true; a.facing = this.dir; a.x = v.x - d * 0.75; a.y = 0;
      atkPose(a, 'palm', clamp((t - 170) / 10, 0, 1), a.cinePose);
      if (t === 180) { this.hit(13, { final: true, col: '#ff2a4a' }); this.B.fx.ring(v.x, 1.2, '#ff2a4a', 6); this.B.fx.burst(v.x, 1.2, '#000000', 20, 0.1); }
      if (t > 180) { v.x += d * 0.06; v.y = Math.min(2, (t - 180) * 0.05); v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 180) * 10; }
      this.setCam(a.x - d * 0.6, 1.0, 3, a.x + d * 1.2, 1.3, 0, 42, 0.2);
    }
  }
  run_knockout(t, a, v, d, S) {
    const x0 = this.x0;
    a.x = lerp(a.x, x0, 0.15); if (t < 185) v.x = a.x + d * this.gap;
    if (t < 160) {
      const i = Math.floor(t / 7), k = (t % 7) / 7;
      atkPose(a, ['bodyblow', 'hook', 'bodyblow', 'straight', 'hook', 'jab'][i % 6], k < 0.5 ? k * 2 : 1 - (k - 0.5), a.cinePose);
      Pose.add(a.cinePose, 'hips', 0, Math.sin(t * 0.3) * 10, 0);
      v.cinePose.set(genPose(i % 3 ? 'hitMid' : 'hitHigh', v.style, v.D));
      if (t % 7 === 3) this.hit(23, { dy: i % 2 ? 0 : -0.3 });
      this.setCam(a.x + d * 0.4, 0.55, 2.8 + Math.sin(t * 0.04) * 0.4, (a.x + v.x) / 2, 1.3, 0, 40, 0.12);
    } else if (t < 185) { a.cinePose.set(genPose('crouch', a.style, a.D)); Pose.add(a.cinePose, 'rArm', 40, 0, -30); v.cinePose.set(genPose('dizzy', v.style, v.D)); this.setCam(a.x - d * 0.8, 0.4, 2.5, a.x + d * 0.3, 1.1, 0, 44, 0.2); a.auraT = 20; }
    else {
      atkPose(a, 'uppercut', clamp((t - 185) / 6, 0, 1), a.cinePose);
      if (t === 188) this.hit(23, { final: true, col: '#ffd23a', dy: 0.3 });
      if (t > 188) { v.y = Math.min(3.5, (t - 188) * 0.13); v.x += d * 0.02; v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 188) * 12; }
      this.setCam(a.x - d * 1.4, 0.3, 4.4, a.x + d * 0.4, 1.4 + v.y * 0.5, 0, 42, 0.15);
    }
  }
  run_riot(t, a, v, d, S) {
    const x0 = this.x0;
    a.x = lerp(a.x, x0, 0.15); if (t < 170) v.x = a.x + d * this.gap;
    if (t < 150) {
      const i = Math.floor(t / 8), k = (t % 8) / 8;
      atkPose(a, ['elbow', 'knee', 'hook', 'lowKick', 'headbutt', 'spinKick'][i % 6], k < 0.5 ? k * 2 : 1 - (k - 0.5), a.cinePose);
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D));
      if (t % 8 === 4) this.hit(19, {});
      const ang = t * 0.04 * d;
      this.setCam(a.x + Math.sin(ang) * 3, 1.1, Math.cos(ang) * 3, (a.x + v.x) / 2, 1.2, 0, 36, 0.12);
    } else {
      atkPose(a, 'spinKick', clamp((t - 150) / 12, 0, 1), a.cinePose); Pose.add(a.cinePose, 'hips', 0, -(t - 150) * 30, 0);
      if (t === 162) this.hit(19, { final: true, col: '#ffe04a' });
      if (t > 162) { v.x += d * 0.09; v.y = Math.max(0, Math.sin((t - 162) / 40 * Math.PI) * 1.6); v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 162) * 9; }
      this.setCam(a.x - d * 1.5, 1.2, 4.6, (a.x + v.x) / 2, 1.2, 0, 34, 0.12);
    }
  }
  run_cypher(t, a, v, d, S) {
    const x0 = this.x0;
    a.x = lerp(a.x, x0, 0.15);
    if (t < 20) { v.x = a.x + d * this.gap; atkPose(a, 'windmill', t / 20, a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D)); this.setCam(a.x - d * 1.2, 0.5, 3.4, (a.x + v.x) / 2, 0.8, 0, 36); }
    else if (t < 140) {
      // ground windmill under the victim's legs, popping them up again and again
      atkPose(a, 'windmill', 1, a.cinePose); Pose.add(a.cinePose, 'hips', Math.sin(t * 0.5) * 10, -t * 36, 0);
      v.x = a.x + d * (this.gap * 0.8); v.y = Math.abs(Math.sin((t - 20) * 0.39)) * 0.35;
      v.cinePose.set(genPose(v.y > 0.15 ? 'airHit' : 'hitMid', v.style, v.D)); v.cineRot = Math.sin(t * 0.2) * 15;
      if ((t - 20) % 8 === 4) { this.hit(17, { dy: -0.6, col: '#5affff' }); this.B.fx.dust(a.x, 0, d, 0.8); }
      const ang = t * 0.035 * d;
      this.setCam(a.x + Math.sin(ang) * 2.6, 0.45 + Math.sin(t * 0.03) * 0.15, Math.cos(ang) * 2.6 + 0.4, (a.x + v.x) / 2, 0.6, 0, 40, 0.12);
    } else if (t < 175) {
      const k = (t - 140) / 35;
      atkPose(a, 'flare', 1, a.cinePose); Pose.add(a.cinePose, 'hips', 0, -(t - 140) * 30, 0);
      a.y = Math.sin(k * Math.PI) * 1.4;
      if (t === 146) this.hit(17, { final: true, col: '#5affff', dy: 0.2 });
      if (t >= 146) { v.y = Math.min(3.4, (t - 146) * 0.13); v.x += d * 0.015; v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 146) * 12; }
      if (t % 3 === 0) this.B.fx.burst(a.x, a.y + 0.9, '#5affff', 2, 0.03);
      this.setCam(a.x - d * 1.4, 0.6, 4.2, a.x + d * 0.3, 1.2 + a.y * 0.6, 0, 40, 0.15);
    } else {
      // land in a freeze while the victim drops behind
      a.y = 0; a.cinePose.set(Pose.from(WIN_POSES.breaker[0], stanceBase(a.style)));
      v.y = Math.max(0, v.y - 0.16); v.cinePose.set(genPose(v.y > 0 ? 'airHit' : 'lie', v.style, v.D)); v.cineRot = v.y > 0 ? 90 : 0;
      if (v.y <= 0 && !this.slammed) { this.slammed = true; this.B.fx.dust(v.x, 0, 0, 2.2); this.B.shake(8); }
      this.setCam(a.x - d * 0.4, 0.35, 2.4, a.x + d * 0.5, 0.6, 0, 44, 0.08);
    }
  }
  run_crane(t, a, v, d, S) {
    const x0 = this.x0;
    a.x = lerp(a.x, x0, 0.15); if (t < 178) v.x = a.x + d * this.gap;
    if (t < 20) { atkPose(a, 'twinPalm', t / 20, a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D)); this.setCam(a.x - d * 1.5, 1.3, 3.6, (a.x + v.x) / 2, 1.2, 0, 34); }
    else if (t < 150) {
      const i = Math.floor((t - 20) / 7), k = ((t - 20) % 7) / 7;
      const seq = ['palm', 'beak', 'claw', 'backfist', 'twinPalm', 'craneKick', 'palm', 'elbow'];
      atkPose(a, seq[i % seq.length], k < 0.5 ? k * 2 : 1 - (k - 0.5), a.cinePose);
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'chest', Math.sin(t) * 6, 0, 0);
      if ((t - 20) % 7 === 3) { this.hit(20, { dx: -d * 0.2, col: '#3affa0' }); if (i % 3 === 2) this.B.fx.ring(v.x, 1.2, '#3affa0', 1.4); }
      const ang = (t - 20) * 0.028 * d;
      this.setCam(a.x + d * 0.5 + Math.sin(ang) * 2.9, 1.3 + Math.sin(t * 0.05) * 0.2, Math.cos(ang) * 2.9 + 0.5, (a.x + v.x) / 2, 1.15, 0, 36, 0.12);
    } else if (t < 175) {
      // crane stance: gather the jade dragon
      a.cinePose.set(Pose.from(INTRO_POSES.kungfu[0], stanceBase(a.style))); a.auraT = 30;
      v.cinePose.set(genPose('dizzy', v.style, v.D));
      if (t % 4 === 0) this.B.fx.ring(a.x, 1.2, '#3affa0', 0.6 + (t - 150) * 0.05);
      this.setCam(a.x - d * 0.6, 0.9, 3.0, a.x, 1.4, 0, 38, 0.15);
    } else {
      atkPose(a, 'twinPalm', clamp((t - 175) / 6, 0, 1), a.cinePose);
      if (t === 178) { this.hit(20, { final: true, col: '#3affa0' }); this.B.fx.ring(v.x, 1.2, '#3affa0', 6); this.B.fx.burst(v.x, 1.2, '#e8fff0', 24, 0.1); }
      if (t > 178) {
        v.x += d * Math.max(0.03, 0.16 - (t - 178) * 0.003); v.y = Math.max(0, Math.sin(Math.min(1, (t - 178) / 50) * Math.PI) * 1.4);
        v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 178) * 8;
        if (t % 2 === 0) this.B.fx.burst(v.x - d * 0.4, v.y + 1.0, '#3affa0', 2, 0.02);
      }
      this.setCam(a.x - d * 1.6, 1.1, 4.6, a.x + d * 1.6, 1.2, 0, 38, 0.12);
    }
  }
  run_lucha(t, a, v, d, S) {
    const x0 = this.x0;
    if (t < 30) { a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * 0.55 * S; atkPose(a, 'grab', 1, a.cinePose); v.cinePose.set(genPose('grabbed', v.style, v.D)); this.setCam(a.x + d * 1.4, 1.2, 3.2, a.x + d * 0.3, 1.2, 0, 34); if (t === 12) this.hit(5, { dy: 0.1, col: '#ffd23a' }); }
    else if (t < 70) {
      // hoist and launch straight up
      const k = (t - 30) / 40;
      atkPose(a, 'throwToss', 1, a.cinePose);
      v.x = a.x + d * 0.15; v.y = 0.9 + easeIn(k) * 3.4; v.cinePose.set(genPose('thrown', v.style, v.D)); v.cineRot = 180 + k * 180;
      if (t === 52) this.hit(5, { dy: 0.6, col: '#ffd23a' });
      this.setCam(a.x + d * 2.6, 1.2 + v.y * 0.3, 5, a.x, 1 + v.y * 0.5, 0, 40, 0.12);
    } else if (t < 125) {
      // springboard moonsault to meet them in the sky
      const k = (t - 70) / 55;
      v.y = 4.3 + Math.sin(k * Math.PI) * 0.4; v.cineRot = 360 + k * 90; v.cinePose.set(genPose('airHit', v.style, v.D));
      a.y = Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.5) * 5.0; a.x = lerp(a.x, v.x - d * 0.2, 0.06);
      atkPose(a, 'moonsault', 1, a.cinePose); a.cineRot = -k * 540;
      if (t === 108) this.hit(5, { dy: 0.3, col: '#ff3fa4' });
      if (t % 3 === 0) this.B.fx.burst(a.x, a.y + 1, '#ff3fa4', 2, 0.02);
      this.setCam(a.x - d * 3.2, 2.4 + a.y * 0.5, 5.5, a.x, a.y + 0.8, 0, 42, 0.14);
    } else if (t < 145) {
      // royal splash: both come crashing down
      const k = (t - 125) / 20;
      a.cineRot = 0; atkPose(a, 'tope', 1, a.cinePose);
      v.y = 4.3 * (1 - easeIn(k)); a.y = v.y + 0.55; a.x = v.x - d * 0.1;
      v.cineRot = 270; v.cinePose.set(genPose('airHit', v.style, v.D));
      this.setCam(a.x + d * 2.5, 0.5, 4.2, a.x, Math.max(0.8, a.y * 0.8), 0, 46, 0.3);
    } else {
      if (t === 145) { this.hit(5, { final: true, col: '#ff3fa4', dy: -0.9 }); this.B.fx.dust(v.x - 0.6, 0, -1, 2.4); this.B.fx.dust(v.x + 0.6, 0, 1, 2.4); this.B.fx.ring(v.x, 0.3, '#ffd23a', 4.5); }
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      if (t < 175) { a.y = 0.32; atkPose(a, 'tope', 1, a.cinePose); }
      else { a.y = 0; a.x = lerp(a.x, v.x - d * 0.7, 0.2); a.cinePose.set(Pose.from(WIN_POSES.lucha[0], stanceBase(a.style))); }
      this.setCam(a.x - d * 1.5, 2.4, 4.6, v.x, 0.5, 0, 36, 0.08);
    }
  }
  /* TORA: collar grab, three headbutts, body shots, then the haymaker that ends the school year */
  run_bancho(t, a, v, d, S) {
    const x0 = this.x0;
    if (t < 24) { a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * 0.52 * S; atkPose(a, 'grab', 1, a.cinePose); v.cinePose.set(genPose('grabbed', v.style, v.D)); this.setCam(a.x + d * 1.3, 1.35, 3.0, a.x + d * 0.3, 1.35, 0, 34); }
    else if (t < 84) {
      const k = ((t - 24) % 20) / 20;
      atkPose(a, 'headbutt', k < 0.6 ? k / 0.6 : 1 - (k - 0.6) / 0.4, a.cinePose);
      v.x = a.x + d * 0.5 * S; v.cinePose.set(genPose(k > 0.55 && k < 0.85 ? 'hitHigh' : 'grabbed', v.style, v.D));
      if ((t - 24) % 20 === 12) { this.hit(10, { dy: 0.4, col: '#ff5a00', shake: 6 }); this.B.fx.ring(v.x, 1.5 * v.S, '#ff5a00', 1.2); }
      const ang = (t - 24) * 0.02 * d;
      this.setCam(a.x + d * 0.3 + Math.sin(ang) * 2.2, 1.5, Math.cos(ang) * 2.2 + 0.4, (a.x + v.x) / 2, 1.4, 0, 34, 0.15);
    } else if (t < 140) {
      const i = Math.floor((t - 84) / 9), k = ((t - 84) % 9) / 9;
      const seq = ['bodyblow', 'haymaker', 'bodyblow', 'elbow', 'haymaker', 'knee'];
      atkPose(a, seq[i % seq.length], k < 0.5 ? k * 2 : 1 - (k - 0.5), a.cinePose);
      v.x = a.x + d * (this.gap * 0.9 + Math.sin(t * 0.7) * 0.03);
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'chest', Math.sin(t) * 8, 0, 0);
      if ((t - 84) % 9 === 4 && i < 6) this.hit(10, { dx: -d * 0.2, col: '#ffc400' });
      const ang = (t - 84) * 0.03 * d;
      this.setCam(a.x - d * 0.4 + Math.sin(ang) * 2.8, 1.2 + Math.sin(t * 0.06) * 0.2, Math.cos(ang) * 2.8 + 0.6, (a.x + v.x) / 2, 1.15, 0, 36, 0.12);
    } else if (t < 168) {
      // wind up: gakuran snaps in the wind
      atkPose(a, 'haymaker', 0.45 * (t - 140) / 28, a.cinePose); a.auraT = 30;
      v.cinePose.set(genPose('dizzy', v.style, v.D));
      if (t % 5 === 0) this.B.fx.ring(a.x, 1.2, '#ff5a00', 0.6 + (t - 140) * 0.05);
      if (t % 3 === 0) this.B.fx.dust(a.x, 0, -d, 0.5);
      this.setCam(a.x - d * 0.8, 0.7, 2.6, a.x + d * 0.2, 1.4, 0, 40, 0.15);
    } else {
      atkPose(a, 'haymaker', clamp((t - 168) / 5, 0.45, 1), a.cinePose);
      if (t === 172) { this.hit(10, { final: true, col: '#ff5a00' }); this.B.fx.ring(v.x, 1.3, '#ffc400', 5); this.B.fx.burst(v.x, 1.3, '#ff5a00', 24, 0.1); this.B.fx.pop('SCHOOL\'S OUT!', v.x, 2.4, { color: '#ffc400', len: 60 }); }
      if (t > 172) {
        v.x += d * Math.max(0.035, 0.2 - (t - 172) * 0.004); v.y = Math.max(0, Math.sin(Math.min(1, (t - 172) / 48) * Math.PI) * 1.8);
        v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 172) * 10;
      }
      if (t > 205) a.cinePose.set(Pose.from(WIN_POSES.bancho[0], stanceBase(a.style)));
      this.setCam(a.x - d * 1.8, 1.2, 4.8, a.x + d * 1.6, 1.3, 0, 38, 0.12);
    }
  }
  /* IARA: a roda of kicks, a cartwheel, and a meia lua that sends them over the wall */
  run_roda(t, a, v, d, S) {
    const x0 = this.x0;
    a.x = lerp(a.x, x0, 0.15); if (t < 178) v.x = a.x + d * this.gap * 1.05;
    if (t < 20) { atkPose(a, 'meiaLua', t / 20 * 0.5, a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D)); this.setCam(a.x - d * 1.5, 1.2, 3.6, (a.x + v.x) / 2, 1.1, 0, 34); }
    else if (t < 140) {
      const i = Math.floor((t - 20) / 8), k = ((t - 20) % 8) / 8;
      const seq = ['highKick', 'meiaLua', 'spinKick', 'roundhouse', 'pushKick', 'meiaLua', 'highKick', 'spinKick'];
      atkPose(a, seq[i % seq.length], k < 0.55 ? k / 0.55 : 1 - (k - 0.55), a.cinePose);
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'chest', Math.sin(t) * 6, 0, 0);
      if ((t - 20) % 8 === 4) { this.hit(17, { dx: -d * 0.2, col: '#00c8ff' }); if (i % 3 === 2) this.B.fx.ring(v.x, 1.1, '#00c8ff', 1.6); }
      const ang = (t - 20) * 0.032 * d;
      this.setCam(a.x + d * 0.5 + Math.sin(ang) * 2.8, 0.8 + Math.sin(t * 0.05) * 0.25, Math.cos(ang) * 2.8 + 0.5, (a.x + v.x) / 2, 1.0, 0, 38, 0.12);
    } else if (t < 175) {
      // cartwheel to gather momentum
      const k = (t - 140) / 35;
      atkPose(a, 'au', k, a.cinePose); a.y = Math.sin(k * Math.PI) * 0.25;
      v.cinePose.set(genPose('dizzy', v.style, v.D));
      if (t === 156) this.hit(17, { dy: 0.3, col: '#00e8d0' });
      if (t % 4 === 0) this.B.fx.burst(a.x, 0.4, '#00e8d0', 3, 0.03);
      this.setCam(a.x - d * 0.6, 0.6, 3.2, a.x + d * 0.3, 1.1, 0, 40, 0.15);
    } else {
      a.y = 0;
      atkPose(a, 'meiaLua', clamp(0.5 + (t - 175) / 10, 0, 1), a.cinePose);
      if (t === 180) { this.hit(17, { final: true, col: '#00c8ff' }); this.B.fx.ring(v.x, 1.2, '#00c8ff', 6); this.B.fx.burst(v.x, 1.2, '#e8ffff', 24, 0.1); }
      if (t > 180) {
        v.x += d * Math.max(0.03, 0.17 - (t - 180) * 0.003); v.y = Math.max(0, Math.sin(Math.min(1, (t - 180) / 50) * Math.PI) * 1.6);
        v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 180) * 9;
        if (t % 2 === 0) this.B.fx.burst(v.x - d * 0.4, v.y + 1.0, '#00e8d0', 2, 0.02);
      }
      if (t > 205) a.cinePose.set(Pose.from(WIN_POSES.capoeira[0], stanceBase(a.style)));
      this.setCam(a.x - d * 1.6, 1.0, 4.6, a.x + d * 1.5, 1.2, 0, 38, 0.12);
    }
  }
  /* MOTH: vanish-strikes from every side, spray a full piece over them, then tag the finish */
  run_tag(t, a, v, d, S) {
    const x0 = this.x0;
    if (t < 20) { a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap; atkPose(a, 'spray', t / 20, a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D));
      if (t % 3 === 0) this.B.fx.burst(a.x + d * 0.6, 1.3, PAINT_COLS[t % 4], 3, 0.03); this.setCam(a.x - d * 1.5, 1.3, 3.6, (a.x + v.x) / 2, 1.2, 0, 34); }
    else if (t < 128) {
      const i = Math.floor((t - 20) / 12), k = ((t - 20) % 12) / 12, side = i % 2 ? -1 : 1;
      a.facing = d * side; a.x = v.x - d * side * this.gap;
      a.visible = k > 0.12;
      if (k < 0.1 && (t - 20) % 12 === 0) { SFX.play('teleport'); this.B.fx.burst(a.x, 1.1, PAINT_COLS[i % 4], 10, 0.05); }
      const seq = ['backfist', 'highKick', 'hook', 'uppercut', 'spinKick', 'jab', 'sideKick', 'straight', 'roundhouse'];
      atkPose(a, seq[i % seq.length], k < 0.6 ? k / 0.6 : 1, a.cinePose);
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'chest', Math.sin(t) * 8, 0, 0);
      if ((t - 20) % 12 === 7) { this.hit(12, { dx: d * side * -0.2, col: PAINT_COLS[i % 4] }); this.B.fx.burst(v.x, 1.2, PAINT_COLS[(i + 1) % 4], 6, 0.05); }
      const ang = (t - 20) * 0.03 * d;
      this.setCam(v.x + Math.sin(ang) * 2.9, 1.3 + Math.sin(t * 0.05) * 0.2, Math.cos(ang) * 2.9 + 0.5, v.x, 1.15, 0, 38, 0.14);
    } else if (t < 170) {
      // step back and throw up a full piece around them
      a.visible = true; a.facing = d; a.x = lerp(a.x, v.x - d * 1.7, 0.2);
      atkPose(a, 'spray', 1, a.cinePose); a.auraT = 30;
      v.cinePose.set(genPose('dizzy', v.style, v.D));
      const ang = (t - 128) / 42 * TAU;
      this.B.fx.burst(v.x + Math.cos(ang) * 0.75, 1.2 + Math.sin(ang) * 0.75, PAINT_COLS[t % 4], 3, 0.012);
      if (t === 150) this.hit(12, { dy: 0.2, col: '#e0008a' });
      this.setCam(a.x - d * 0.4, 1.2, 4.0, (a.x + v.x) / 2, 1.2, 0, 40, 0.12);
    } else {
      atkPose(a, 'vault', clamp((t - 170) / 6, 0, 1), a.cinePose);
      if (t < 182) a.x = lerp(a.x, v.x - d * this.gap, 0.3);
      a.y = t < 200 ? Math.sin(clamp((t - 170) / 30, 0, 1) * Math.PI) * 0.9 : 0;
      if (t === 176) { this.hit(12, { final: true, col: '#9ae000' }); for (const c of PAINT_COLS) this.B.fx.burst(v.x, 1.3, c, 10, 0.1); this.B.fx.ring(v.x, 1.3, '#e0008a', 5); this.B.fx.pop('KINGED!', v.x, 2.4, { color: '#9ae000', len: 60 }); }
      if (t > 176) {
        v.x += d * Math.max(0.03, 0.15 - (t - 176) * 0.003); v.y = Math.max(0, Math.sin(Math.min(1, (t - 176) / 50) * Math.PI) * 1.7);
        v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 176) * 9;
      }
      if (t > 205) a.cinePose.set(Pose.from(WIN_POSES.tagger[0], stanceBase(a.style)));
      this.setCam(a.x - d * 1.6, 1.1, 4.6, a.x + d * 1.5, 1.2, 0, 38, 0.12);
    }
  }
  /* SORA: a storm of kicks, a launcher, a ring of air kicks, then an axe kick from the sky */
  run_skyline(t, a, v, d, S) {
    const x0 = this.x0, SKY = '#6ad8ff', PET = '#ff8ab0';
    if (t < 18) { a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap; atkPose(a, 'flyingKick', 1, a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D)); if (t === 8) this.hit(19, { col: SKY }); this.setCam(a.x - d * 1.5, 1.2, 3.6, (a.x + v.x) / 2, 1.2, 0, 34); }
    else if (t < 106) {
      a.x = lerp(a.x, x0, 0.15); v.x = a.x + d * this.gap * 1.05;
      const i = Math.floor((t - 18) / 8), k = ((t - 18) % 8) / 8;
      const seq = ['highKick', 'sideKick', 'roundhouse', 'spinKick', 'lowKick', 'highKick', 'sideKick', 'spinKick', 'roundhouse', 'highKick', 'sideKick'];
      atkPose(a, seq[i % seq.length], k < 0.55 ? k / 0.55 : 1 - (k - 0.55), a.cinePose);
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'chest', Math.sin(t) * 6, 0, 0);
      if ((t - 18) % 8 === 4 && i < 11) { this.hit(19, { dx: -d * 0.2, dy: i % 2 ? 0.3 : -0.1, col: i % 2 ? PET : SKY }); if (i % 3 === 2) this.B.fx.burst(v.x, 1.2, PET, 6, 0.05); }
      const ang = (t - 18) * 0.034 * d;
      this.setCam(a.x + d * 0.5 + Math.sin(ang) * 2.8, 0.9 + Math.sin(t * 0.05) * 0.25, Math.cos(ang) * 2.8 + 0.5, (a.x + v.x) / 2, 1.1, 0, 38, 0.12);
    } else if (t < 132) {
      // the launcher: a flipping crescent that sends them up
      const k = (t - 106) / 26;
      atkPose(a, 'flipKick', Math.min(1, k * 1.6), a.cinePose); a.y = Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.7;
      v.y = easeOut(k) * 3.0; v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = k * 200;
      if (t === 112) { this.hit(19, { dy: 0.4, col: SKY }); this.B.fx.ring(v.x, 1.4, SKY, 2.4); }
      this.setCam(a.x + d * 2.4, 0.6 + v.y * 0.3, 5.0, a.x + d * 0.4, 1 + v.y * 0.5, 0, 42, 0.14);
    } else if (t < 186) {
      // up after them: kicks from every side, high over the street
      const k = (t - 132) / 54, i = Math.floor((t - 132) / 11), kk = ((t - 132) % 11) / 11, side = i % 2 ? -1 : 1;
      v.y = 3.0 + Math.sin(k * Math.PI) * 0.4; v.cineRot = 200 + k * 160; v.cinePose.set(genPose('airHit', v.style, v.D));
      a.y = v.y - 0.25; a.facing = d * side; a.x = lerp(a.x, v.x - d * side * this.gap * 0.9, 0.35);
      atkPose(a, i % 2 ? 'spinKick' : 'roundhouse', kk < 0.6 ? kk / 0.6 : 1, a.cinePose); a.cineRot = 0;
      if ((t - 132) % 11 === 6 && i < 5) { this.hit(19, { dx: d * side * -0.2, dy: 0.2, col: i % 2 ? PET : SKY }); this.B.fx.burst(v.x, v.y + 1.1, '#ffffff', 6, 0.05); }
      if (t % 3 === 0) this.B.fx.burst(a.x, a.y + 0.6, PET, 2, 0.02);
      const ang = (t - 132) * 0.05 * d;
      this.setCam(v.x + Math.sin(ang) * 3.4, v.y + 1.2, Math.cos(ang) * 3.4 + 0.4, v.x, v.y + 0.9, 0, 42, 0.14);
    } else if (t < 202) {
      // falling star: the axe kick drives them into the concrete
      const k = (t - 186) / 16;
      a.facing = d; a.x = lerp(a.x, v.x - d * 0.35, 0.3);
      v.y = 3.2 * (1 - easeIn(k)); a.y = v.y + 0.7; v.cineRot = 270; v.cinePose.set(genPose('airHit', v.style, v.D));
      atkPose(a, 'axeKick', Math.min(1, 0.3 + k), a.cinePose);
      if (t % 2 === 0) this.B.fx.burst(a.x, a.y + 0.4, SKY, 3, 0.02);
      this.setCam(a.x + d * 2.4, 0.5, 4.4, a.x, Math.max(0.8, a.y * 0.7), 0, 46, 0.3);
    } else {
      if (t === 202) { this.hit(19, { final: true, col: SKY, dy: -0.9 }); this.B.fx.dust(v.x - 0.6, 0, -1, 2.4); this.B.fx.dust(v.x + 0.6, 0, 1, 2.4); this.B.fx.ring(v.x, 0.3, SKY, 5); for (let i = 0; i < 3; i++) this.B.fx.burst(v.x, 0.6, i ? PET : '#ffffff', 10, 0.1); this.B.fx.pop('SKYLINE!', v.x, 2.2, { color: SKY, len: 60 }); }
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      a.y = t < 210 ? 0.3 * (1 - (t - 202) / 8) : 0;
      if (t < 214) atkPose(a, 'axeKick', 1, a.cinePose); else { a.x = lerp(a.x, v.x - d * 1.2, 0.15); a.cinePose.set(Pose.from(WIN_POSES.taekwondo[0], stanceBase(a.style))); }
      this.setCam(a.x - d * 1.6, 1.8, 4.6, (a.x + v.x) / 2, 0.7, 0, 36, 0.08);
    }
  }
  /* DOZER: grabs the belt, slaps them across the ring, hoists them overhead and buries them */
  run_dohyo(t, a, v, d, S) {
    const x0 = this.x0, GOLD = '#ffb21a';
    if (t < 24) { a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * 0.55 * S; atkPose(a, 'grab', 1, a.cinePose); v.cinePose.set(genPose('grabbed', v.style, v.D)); if (t === 12) this.hit(13, { dy: 0.1, col: GOLD }); this.setCam(a.x + d * 1.4, 1.3, 3.3, a.x + d * 0.3, 1.25, 0, 34); }
    else if (t < 82) {
      // hundred-hand harite, driving them back step by step
      const k = (t - 24) / 58;
      a.x = lerp(x0, x0 + d * 1.6, k); v.x = a.x + d * (this.gap * 0.95 + Math.sin(t * 0.9) * 0.04);
      atkPose(a, 'harite', 1, a.cinePose); const w = Math.sin(t * 1.05);
      Pose.add(a.cinePose, 'lArm', w * 26, 0, 0); Pose.add(a.cinePose, 'lFore', -Math.max(0, w) * 60, 0, 0); Pose.add(a.cinePose, 'rArm', -w * 26 - 14, 0, 0); Pose.add(a.cinePose, 'rFore', Math.max(0, w) * 70, 0, 0); Pose.add(a.cinePose, 'chest', 0, w * 12, 0);
      v.cinePose.set(genPose((t >> 2) % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'head', 0, Math.sin(t * 1.05) * 20, 0);
      if ((t - 24) % 6 === 3 && t < 78) { this.hit(13, { dx: -d * 0.2, dy: 0.3, col: GOLD }); if ((t - 24) % 18 === 3) this.B.fx.dust(a.x, 0, -d, 0.8); }
      const ang = (t - 24) * 0.02 * d;
      this.setCam(a.x + d * 0.6 + Math.sin(ang) * 3.0, 1.1, Math.cos(ang) * 3.0 + 0.6, (a.x + v.x) / 2, 1.15, 0, 38, 0.12);
    } else if (t < 104) {
      // grip the belt and lift
      const k = (t - 82) / 22;
      v.x = lerp(v.x, a.x + d * 0.5 * S, 0.3); atkPose(a, 'grab', 1, a.cinePose); Pose.add(a.cinePose, 'chest', -k * 14, 0, 0);
      v.y = easeOut(k) * 0.4; v.cinePose.set(genPose('grabbed', v.style, v.D));
      if (t === 98) this.hit(13, { dy: 0.4, col: GOLD });
      this.setCam(a.x - d * 0.6, 0.6, 2.8, a.x + d * 0.3, 1.4, 0, 40, 0.14);
    } else if (t < 150) {
      // overhead: the whole crowd goes quiet
      const k = (t - 104) / 46;
      a.cinePose.set(Pose.from(SUMO_LIFT, stanceBase(a.style))); a.auraT = 30;
      v.x = lerp(v.x, a.x - d * 0.05, 0.2); v.y = lerp(v.y, 1.18 * S, 0.15); v.cinePose.set(genPose('thrown', v.style, v.D)); v.cineRot = Math.min(90, k * 300) + Math.sin(t * 0.3) * 4;
      if (t === 130) { this.hit(13, { dy: 0.9, col: GOLD }); this.B.stage.hype(1); }
      if (t % 5 === 0) this.B.fx.ring(a.x, 0.2, GOLD, 0.6 + k * 2);
      const ang = (t - 104) * 0.03 * d;
      this.setCam(a.x + Math.sin(ang) * 2.6, 0.35, Math.cos(ang) * 2.6 + 0.3, a.x, 1.9, 0, 48, 0.12);
    } else if (t < 164) {
      // and down
      const k = (t - 150) / 14;
      atkPose(a, 'throwSlam', Math.min(1, k * 1.4), a.cinePose);
      v.x = lerp(v.x, a.x + d * 0.85 * S, 0.35); v.y = 1.18 * S * (1 - easeIn(k)); v.cineRot = 90 + k * 90; v.cinePose.set(genPose('thrown', v.style, v.D));
      this.setCam(a.x + d * 2.4, 0.5, 4.2, a.x + d * 0.5, 0.9, 0, 46, 0.3);
    } else {
      if (t === 164) { this.hit(13, { final: true, col: GOLD, dy: -0.9 }); this.B.fx.dust(v.x - 0.7, 0, -1, 2.8); this.B.fx.dust(v.x + 0.7, 0, 1, 2.8); this.B.fx.ring(v.x, 0.2, GOLD, 6); this.B.fx.burst(v.x, 0.4, '#ffffff', 22, 0.1); this.B.fx.pop('YOKOZUNA!', v.x, 2.3, { color: GOLD, len: 64 }); }
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      if (t < 186) atkPose(a, 'throwSlam', 1, a.cinePose);
      else { a.x = lerp(a.x, v.x - d * 1.3, 0.12); a.cinePose.set(Pose.from(WIN_POSES.sumo[0], stanceBase(a.style))); if (t === 206) { this.B.shake(10); this.B.fx.dust(a.x, 0, d, 1.4); this.B.fx.dust(a.x, 0, -d, 1.4); } }
      this.setCam(a.x - d * 1.4, 1.5, 4.8, (a.x + v.x) / 2, 0.8, 0, 38, 0.08);
    }
  }
  /* ECHO: every hit lands on the beat, the camera cuts like a music video, then the drop */
  run_mixtape(t, a, v, d, S) {
    const x0 = this.x0, PUR = '#c04dff', YEL = '#ffd23a';
    a.x = lerp(a.x, x0, 0.15); if (t < 176) v.x = a.x + d * this.gap * 1.05;
    if (t < 20) { atkPose(a, 'scratch', t / 20, a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D)); if (t === 10) { this.hit(14, { col: PUR }); this.B.fx.ring(v.x, 1.2, PUR, 1.6); } this.setCam(a.x - d * 1.5, 1.2, 3.6, (a.x + v.x) / 2, 1.2, 0, 34); }
    else if (t < 120) {
      const i = Math.floor((t - 20) / 10), k = ((t - 20) % 10) / 10;
      const seq = ['jab', 'elbow', 'palm', 'spinKick', 'hook', 'uppercut', 'pushKick', 'straight', 'spinKick', 'elbow'];
      atkPose(a, seq[i % seq.length], k < 0.5 ? k * 2 : 1 - (k - 0.5) * 0.8, a.cinePose);
      v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'chest', Math.sin(t) * 7, 0, 0);
      if ((t - 20) % 10 === 5) { this.hit(14, { dx: -d * 0.2, col: i % 2 ? YEL : PUR }); this.B.fx.ring(v.x, 1.2, i % 2 ? YEL : PUR, 1.4 + (i % 3) * 0.4); }
      // hard cuts on every bar, like a music video
      const cut = Math.floor((t - 20) / 20) % 4, mx = (a.x + v.x) / 2;
      const C = [[mx - d * 0.2, 1.0, 3.4, 30], [a.x - d * 1.4, 0.5, 1.9, 44], [v.x + d * 1.6, 1.6, 2.4, 40], [mx, 2.6, 4.2, 36]][cut];
      this.setCam(C[0] + Math.sin(t * 0.05) * 0.2, C[1], C[2], mx, 1.15, 0, C[3], (t - 20) % 20 === 0 ? 1 : 0.1);
    } else if (t < 172) {
      // the breakdown: they hang in the air on the bassline while he works the decks
      const k = (t - 120) / 52;
      atkPose(a, 'scratch', 1, a.cinePose); Pose.add(a.cinePose, 'lArm', 0, Math.sin(t * 1.6) * 16, 0); Pose.add(a.cinePose, 'head', Math.max(0, Math.sin(t * 0.32)) * 14, 0, 0); a.auraT = 30;
      v.y = Math.sin(Math.min(1, k * 2) * Math.PI * 0.5) * 0.6 + Math.sin(t * 0.32) * 0.06; v.cinePose.set(genPose('dizzy', v.style, v.D));
      if (t % 10 === 0) this.B.fx.ring(a.x + d * 0.6, 1.2, t % 20 ? PUR : YEL, 0.8 + (t % 30) * 0.05);
      if (t === 136 || t === 152) { this.hit(14, { dy: 0.4 + v.y, col: PUR }); this.B.fx.ring(v.x, 1.2 + v.y, PUR, 2.2); }
      this.setCam(a.x - d * 0.6, 0.9, 3.0, (a.x + v.x) / 2, 1.3, 0, 40, 0.1);
    } else {
      // the drop
      const k = clamp((t - 172) / 10, 0, 1);
      atkPose(a, 'hammerDrop', 0.3 + k * 0.7, a.cinePose); a.y = t < 182 ? Math.sin(k * Math.PI) * 0.8 : 0;
      if (t < 182) { v.y = Math.max(0, v.y - 0.02); v.cinePose.set(genPose('dizzy', v.style, v.D)); }
      if (t === 182) { this.hit(14, { final: true, col: PUR }); for (let r = 0; r < 3; r++) this.B.fx.ring(a.x + d * 0.8, 0.3 + r * 0.5, r % 2 ? YEL : PUR, 3 + r * 2); this.B.fx.dust(a.x, 0, d, 2.6); this.B.fx.burst(v.x, 1.2, PUR, 24, 0.1); this.B.fx.pop('DROP!', v.x, 2.4, { color: YEL, len: 60 }); }
      if (t > 182) {
        v.x += d * Math.max(0.03, 0.17 - (t - 182) * 0.003); v.y = Math.max(0, Math.sin(Math.min(1, (t - 182) / 50) * Math.PI) * 1.7);
        v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = (t - 182) * 9;
        if (t % 4 === 0) this.B.fx.ring(v.x - d * 0.3, v.y + 1.0, PUR, 0.8);
      }
      if (t > 208) a.cinePose.set(Pose.from(WIN_POSES.dj[0], stanceBase(a.style)));
      this.setCam(a.x - d * 1.6, 1.0, 4.6, a.x + d * 1.5, 1.2, 0, 38, 0.12);
    }
  }
  /* BRAXTON: superman punch, Thai clinch knees, a double-leg slam, ground and pound, then the finish */
  run_octagon(t, a, v, d, S) {
    const x0 = this.x0, JADE = '#3cff5a', N = 20;
    if (t < 22) { // the superman punch that started it
      a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap;
      atkPose(a, 'straight', clamp(t / 10, 0, 1), a.cinePose); a.y = t < 12 ? Math.sin(t / 12 * Math.PI) * 0.25 : 0;
      v.cinePose.set(genPose('hitHigh', v.style, v.D));
      if (t === 10) { this.hit(N, { col: JADE }); this.B.fx.ring(v.x, 1.3, JADE, 1.4); }
      this.setCam(a.x - d * 1.4, 1.2, 3.4, (a.x + v.x) / 2, 1.25, 0, 34);
    } else if (t < 96) { // plum clinch: both hands behind the head, knees driven up into the body
      a.y = 0; v.x = lerp(v.x, a.x + d * this.gap * 0.72, 0.3);
      const i = Math.floor((t - 22) / 9), k = ((t - 22) % 9) / 9;
      atkPose(a, 'knee', k < 0.5 ? k * 2 : 1 - (k - 0.5) * 1.4, a.cinePose);
      Pose.add(a.cinePose, 'lArm', -40, 0, -24); Pose.add(a.cinePose, 'rArm', -40, 0, 24); Pose.add(a.cinePose, 'lFore', -30, 0, 0); Pose.add(a.cinePose, 'rFore', -30, 0, 0);   // hands locked behind the neck
      v.cinePose.set(genPose('hitMid', v.style, v.D)); Pose.add(v.cinePose, 'chest', 18 + Math.sin(t * 0.7) * 6, 0, 0); Pose.add(v.cinePose, 'head', 12, 0, 0);
      if ((t - 22) % 9 === 4) { this.hit(N, { dy: -0.25, col: i % 2 ? JADE : '#ffe04a' }); if (i % 3 === 2) this.B.shake(5); }
      const ang = (t - 22) * 0.028 * d;
      this.setCam(a.x + d * 0.4 + Math.sin(ang) * 2.7, 1.0, Math.cos(ang) * 2.7 + 0.4, (a.x + v.x) / 2, 1.1, 0, 38, 0.12);
    } else if (t < 122) { // shoot the double leg, lift, and drive them through the canvas
      const k = (t - 96) / 26;
      if (k < 0.3) { a.cinePose.set(genPose('crouch', a.style, a.D)); Pose.add(a.cinePose, 'chest', 24, 0, 0); Pose.add(a.cinePose, 'lArm', -50, 0, 0); Pose.add(a.cinePose, 'rArm', -50, 0, 0); a.x = lerp(a.x, v.x - d * 0.45 * S, 0.3); v.cinePose.set(genPose('grabbed', v.style, v.D)); }
      else { atkPose(a, k < 0.7 ? 'throwGrab' : 'throwSlam', 1, a.cinePose); const q = (k - 0.3) / 0.7; v.x = lerp(v.x, a.x + d * 0.8 * S, 0.3); v.y = Math.sin(q * Math.PI) * 0.7 * S; v.cinePose.set(genPose('thrown', v.style, v.D)); v.cineRot = q * 90; }
      if (t === 96) this.B.fx.dust(a.x, 0, d, 1.2);
      this.setCam(a.x + d * 2.2, 0.45, 3.9, (a.x + v.x) / 2, 0.9, 0, 44, 0.25);
    } else if (t < 200) { // mounted ground and pound
      if (t === 122) { this.hit(N, { dy: -0.9, col: JADE }); this.B.fx.dust(v.x - 0.6, 0, -1, 2.4); this.B.fx.dust(v.x + 0.6, 0, 1, 2.4); this.B.shake(12); this.B.fx.pop('TAKEDOWN!', v.x, 2.2, { color: JADE, len: 50 }); }
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      a.x = lerp(a.x, v.x - d * 0.2 * S, 0.25);
      a.cinePose.set(genPose('crouch', a.style, a.D)); Pose.add(a.cinePose, 'chest', 22, 0, 0); Pose.add(a.cinePose, 'head', 10, 0, 0);
      const ph = (t - 122) % 7 / 7, side = Math.floor((t - 122) / 7) % 2, w = ph < 0.45 ? ph / 0.45 : 1 - (ph - 0.45) / 0.55;
      Pose.add(a.cinePose, side ? 'rArm' : 'lArm', -150 + w * 110, 0, 0); Pose.add(a.cinePose, side ? 'rFore' : 'lFore', -120 + w * 110, 0, 0);
      Pose.add(a.cinePose, side ? 'lArm' : 'rArm', -60, 0, 0); Pose.add(a.cinePose, side ? 'lFore' : 'rFore', -110, 0, 0);
      Pose.add(v.cinePose, 'head', 0, Math.sin(t * 0.9) * 22, 0);
      if (t >= 130 && (t - 122) % 7 === 3 && t < 196) { this.hit(N, { dy: -0.95, dx: d * 0.1, col: side ? JADE : '#ffe04a' }); this.B.fx.burst(v.x, 0.3, JADE, 3, 0.03); }
      const ang = (t - 122) * 0.02 * d;
      this.setCam(a.x + d * 0.6 + Math.sin(ang) * 2.2, 2.3, Math.cos(ang) * 2.2 + 0.8, v.x, 0.35, 0, 42, 0.12);
      a.auraT = 20;
    } else { // one last hammer fist from full height, then he stands and walks off
      const k = clamp((t - 200) / 8, 0, 1);
      if (t < 216) { a.cinePose.set(genPose('crouch', a.style, a.D)); Pose.add(a.cinePose, 'chest', 10 + k * 20, 0, 0); Pose.add(a.cinePose, 'rArm', -170 + k * 130, 0, 0); Pose.add(a.cinePose, 'rFore', -40 + k * 30, 0, 0); }
      if (t === 207) { this.hit(N, { final: true, col: JADE, dy: -0.95 }); this.B.fx.ring(v.x, 0.2, JADE, 6); this.B.fx.burst(v.x, 0.4, '#ffffff', 22, 0.1); this.B.fx.dust(v.x, 0, d, 2.6); this.B.fx.pop('TKO!', v.x, 2.4, { color: JADE, len: 64 }); }
      v.y = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      if (t >= 216) { a.x = lerp(a.x, v.x - d * 1.2, 0.1); a.cinePose.set(Pose.from(WIN_POSES.mma[0], stanceBase(a.style))); }
      this.setCam(a.x - d * 1.5, 1.3, 4.6, (a.x + v.x) / 2, 0.8, 0, 38, 0.1);
    }
  }
  run_dummy(t, a, v, d, S) { // LIN: Wooden Dummy Requiem: chain punches up the centreline, the dummy drills, a one-inch finish
    const x0 = this.x0, RED = '#ff3366', GOLD = '#ffcc33', N = 32;
    if (t < 20) { // close the distance with a straight vertical fist
      a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap;
      atkPose(a, 'vfist', clamp(t / 9, 0, 1), a.cinePose); v.cinePose.set(genPose('hitHigh', v.style, v.D));
      if (t === 9) { this.hit(N, { col: RED }); this.B.fx.ring(v.x, 1.25, RED, 1.2); }
      this.setCam(a.x - d * 1.2, 1.25, 3.2, (a.x + v.x) / 2, 1.2, 0, 34);
    } else if (t < 118) { // the chain: a punch every four frames, walking them backwards down the street
      const k = (t - 20) / 98, step = (t - 20) % 4;
      a.x = lerp(a.x, x0 + d * k * 2.2 * S, 0.2); v.x = lerp(v.x, a.x + d * this.gap * 0.82, 0.35);
      atkPose(a, 'chainPunch', 0.42 + ((t * 0.12) % 0.5), a.cinePose);
      v.cinePose.set(genPose('hitMid', v.style, v.D)); Pose.add(v.cinePose, 'head', 8 + Math.sin(t * 1.3) * 10, Math.sin(t * 0.9) * 14, 0); Pose.add(v.cinePose, 'chest', -10, 0, 0);
      if (step === 2 && t > 24) { this.hit(N, { dy: 0.05 + Math.sin(t) * 0.12, col: (t >> 2) % 2 ? RED : GOLD, shake: 2 }); if (Math.random() < 0.35) this.B.fx.burst(v.x, 1.25 * S, GOLD, 3, 0.04); }
      if (t === 60) this.B.fx.pop('YAT CHI!', v.x, 2.3 * S, { color: RED, len: 46 });
      const ang = (t - 20) * 0.012 * d;
      this.setCam(a.x - d * 0.3 + Math.sin(ang) * 2.6, 1.3, Math.cos(ang) * 2.6 + 0.4, (a.x + v.x) / 2, 1.2, 0, 36, 0.12);
      a.auraT = 10;
    } else if (t < 178) { // dummy drills: tan sau, bong sau, lap and strike, each a beat apart
      const seq = ['tanDa', 'bongSau', 'biuElbow', 'tanDa', 'vfist', 'biuElbow'], i = Math.min(5, Math.floor((t - 118) / 10)), k = ((t - 118) % 10) / 10;
      atkPose(a, seq[i], k < 0.6 ? k / 0.6 : 1, a.cinePose);
      v.x = lerp(v.x, a.x + d * this.gap * 0.8, 0.3); v.cinePose.set(genPose(i % 2 ? 'hitHigh' : 'hitMid', v.style, v.D));
      if ((t - 118) % 10 === 5) { this.hit(N, { col: i % 2 ? GOLD : RED, dy: i === 2 || i === 5 ? 0.25 : 0 }); this.B.shake(4); }
      if (t === 120) this.B.fx.pop('MOOK JONG!', a.x, 2.4 * S, { color: GOLD, len: 50 });
      this.setCam(a.x + d * 1.2, 0.9, 2.8, (a.x + v.x) / 2, 1.25, 0, 40, 0.2);
    } else if (t < 214) { // the one-inch punch: fist on the sternum, a breath, and everything at once
      const k = clamp((t - 178) / 16, 0, 1);
      atkPose(a, 'vfist', t < 196 ? 0.35 : 1, a.cinePose); Pose.add(a.cinePose, 'root', 0, -0.04 * k, 0);
      if (t < 198) { v.x = lerp(v.x, a.x + d * this.gap * 0.72, 0.3); v.cinePose.set(genPose('hitMid', v.style, v.D)); }
      if (t === 196) { this.hit(N, { final: true, col: RED, dy: 0.05 }); this.B.fx.ring(v.x, 1.2 * S, RED, 5); this.B.fx.ring(v.x, 1.2 * S, GOLD, 3); this.B.fx.pop('ONE INCH.', v.x, 2.4 * S, { color: '#ffffff', len: 60 }); }
      if (t >= 196) { const q = (t - 196) / 18; v.x += d * 0.22 * (1 - q); v.y = Math.sin(q * Math.PI) * 0.6; v.cinePose.set(genPose('thrown', v.style, v.D)); v.cineRot = q * 80; }
      this.setCam(a.x - d * 0.2, 1.15, 2.2 + (t > 196 ? (t - 196) * 0.08 : 0), a.x + d * 0.5, 1.2, 0, t < 196 ? 30 : 40, 0.2);
    } else { // she settles back into her stance; the opponent stays down
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      a.cinePose.set(Pose.from(WIN_POSES.wingchun[0], stanceBase(a.style)));
      this.setCam(a.x - d * 1.6, 1.3, 4.4, (a.x + v.x) / 2, 0.9, 0, 38, 0.1);
    }
  }
  run_paris(t, a, v, d, S) { // REMY: Grand Finale Parisien: chasse, a rafale of fouettes, the cap, the spinning heel and a dive
    const x0 = this.x0, BLUE = '#c8d2ff', ROSE = '#ff5a8a', N = 20;
    if (t < 20) {
      a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap * 1.15;
      atkPose(a, 'sideKick', clamp(t / 10, 0, 1), a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D));
      if (t === 10) { this.hit(N, { col: BLUE, dy: -0.2 }); this.B.fx.ring(v.x, 1.0, BLUE, 1.3); }
      this.setCam(a.x - d * 1.3, 1.1, 3.6, (a.x + v.x) / 2, 1.1, 0, 36);
    } else if (t < 100) { // low, middle, high, low, middle, high: the shoe tip always finds a gap
      const seq = ['chasseBas', 'fouette', 'fouetteHigh'], i = Math.floor((t - 20) / 8), k = ((t - 20) % 8) / 8;
      atkPose(a, seq[i % 3], k < 0.55 ? k / 0.55 : 1 - (k - 0.55) * 0.8, a.cinePose);
      v.x = lerp(v.x, a.x + d * this.gap * 1.05, 0.3);
      v.cinePose.set(genPose(i % 3 === 2 ? 'hitHigh' : 'hitMid', v.style, v.D));
      if ((t - 20) % 8 === 4) this.hit(N, { col: i % 2 ? BLUE : ROSE, dy: [-0.75, -0.2, 0.35][i % 3] });
      if (t === 44) this.B.fx.pop('RAFALE!', v.x, 2.3 * S, { color: BLUE, len: 46 });
      const ang = (t - 20) * -0.014 * d;
      this.setCam(a.x + d * 0.5 + Math.sin(ang) * 3.0, 0.9, Math.cos(ang) * 3.0 + 0.3, (a.x + v.x) / 2, 1.0, 0, 38, 0.12);
    } else if (t < 140) { // tip the cap into their eyes, then the spinning back heel
      const k = (t - 100) / 40;
      if (k < 0.4) { atkPose(a, 'backfist', k / 0.4, a.cinePose); if (t === 106) { this.B.fx.pop('CHAPEAU!', a.x + d * 0.6, 2.2 * S, { color: ROSE, len: 44 }); this.B.fx.burst(v.x, 1.6 * S, ROSE, 8, 0.05); this.hit(N, { col: ROSE, dy: 0.4 }); } }
      else { atkPose(a, 'spinKick', clamp((k - 0.4) / 0.35, 0, 1), a.cinePose); if (k < 0.75) Pose.add(a.cinePose, 'hips', 0, (k - 0.4) / 0.35 * -360, 0); if (t === 128) { this.hit(N, { col: BLUE, dy: 0.35 }); this.B.fx.ring(v.x, 1.5 * S, BLUE, 2.2); this.B.shake(8); } }
      v.cinePose.set(genPose(t > 128 ? 'airHit' : 'hitHigh', v.style, v.D)); if (t > 128) { v.y = lerp(v.y, 1.1 * S, 0.18); v.x = lerp(v.x, a.x + d * this.gap * 1.25, 0.2); }
      this.setCam(a.x + d * 1.4, 1.2, 3.2, (a.x + v.x) / 2, 1.3, 0, 40, 0.2);
    } else if (t < 192) { // up after them, and the pique dive brings everyone back down
      a.cineRot = 0;
      const k = (t - 140) / 52;
      if (k < 0.45) { a.y = Math.sin(k / 0.45 * Math.PI / 2) * 2.0 * S; a.x = lerp(a.x, v.x - d * 0.6 * S, 0.08); a.cinePose.set(genPose('jumpTuck', a.style, a.D)); }
      else { atkPose(a, 'dive', 1, a.cinePose); a.y = Math.max(0, a.y - 0.14 * S); a.x += d * 0.05; if (t % 5 === 0 && a.y > 0.4) this.hit(N, { col: t % 10 ? BLUE : ROSE, dy: 0.1 }); }
      v.y = Math.max(0, lerp(v.y, k < 0.5 ? 1.6 * S : 0, 0.12)); v.cinePose.set(genPose('airHit', v.style, v.D));
      this.setCam(a.x + d * 2.4, 1.6 + a.y * 0.4, 4.4, (a.x + v.x) / 2, 0.8 + a.y * 0.5, 0, 44, 0.15);
    } else if (t < 214) { // the finale: a full chasse frontal through the chest
      a.y = 0; a.cineRot = 0; v.y = 0;
      atkPose(a, 'sideKick', clamp((t - 192) / 8, 0, 1), a.cinePose);
      if (t < 200) { v.x = lerp(v.x, a.x + d * this.gap * 1.1, 0.3); v.cinePose.set(genPose('dizzy', v.style, v.D)); }
      if (t === 200) { this.hit(N, { final: true, col: BLUE, dy: -0.15 }); this.B.fx.ring(v.x, 1.0, BLUE, 5); this.B.fx.burst(v.x, 1.0, ROSE, 18, 0.08); this.B.fx.pop('FIN.', v.x, 2.4 * S, { color: '#ffffff', len: 60 }); }
      if (t >= 200) { const q = (t - 200) / 14; v.x += d * 0.2 * (1 - q); v.y = Math.sin(q * Math.PI) * 0.5; v.cinePose.set(genPose('thrown', v.style, v.D)); v.cineRot = q * 90; }
      this.setCam(a.x - d * 0.8, 0.8, 3.0, (a.x + v.x) / 2, 1.0, 0, 34, 0.25);
    } else { // he tips the cap
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      a.cinePose.set(Pose.from(WIN_POSES.savate[0], stanceBase(a.style)));
      this.setCam(a.x - d * 1.6, 1.4, 4.4, (a.x + v.x) / 2, 1.0, 0, 38, 0.1);
    }
  }
  run_rattan(t, a, v, d, S) { // TALA: Thousand Rattan Monsoon: the weave, the cyclone, the lightning drop and one last overhead
    const x0 = this.x0, TEAL = '#40ffd0', SUN = '#ffd23a', N = 34;
    if (t < 18) {
      a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap * 1.1;
      atkPose(a, 'stickFlick', clamp(t / 8, 0, 1), a.cinePose); v.cinePose.set(genPose('hitHigh', v.style, v.D));
      if (t === 8) { this.hit(N, { col: TEAL, dy: 0.3 }); this.B.fx.ring(v.x, 1.5, TEAL, 1.2); }
      this.setCam(a.x - d * 1.2, 1.3, 3.4, (a.x + v.x) / 2, 1.25, 0, 34);
    } else if (t < 112) { // sinawali: two sticks, one rhythm, no gaps
      a.x = lerp(a.x, x0 + d * (t - 18) / 94 * 1.4 * S, 0.2); v.x = lerp(v.x, a.x + d * this.gap * 1.05, 0.3);
      atkPose(a, 'sinawali', 0.5 + ((t % 8) / 8) * 0.5, a.cinePose);
      v.cinePose.set(genPose(t % 8 < 4 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'head', 0, Math.sin(t * 1.1) * 16, 0);
      if (t % 4 === 1 && t > 20) { this.hit(N, { col: t % 8 < 4 ? TEAL : SUN, dy: t % 8 < 4 ? 0.3 : -0.1, shake: 2 }); if (t % 12 === 1) this.B.fx.burst(v.x, 1.3 * S, TEAL, 4, 0.05); }
      if (t === 50) this.B.fx.pop('SINAWALI!', v.x, 2.3 * S, { color: TEAL, len: 48 });
      const ang = (t - 18) * 0.02 * d;
      this.setCam(a.x + d * 0.4 + Math.sin(ang) * 2.8, 1.2, Math.cos(ang) * 2.8 + 0.4, (a.x + v.x) / 2, 1.2, 0, 38, 0.12);
      a.auraT = 10;
    } else if (t < 148) { // redonda cyclone: both sticks out like rotor blades
      const k = (t - 112) / 36;
      atkPose(a, 'redonda', 1, a.cinePose); Pose.add(a.cinePose, 'hips', 0, -k * 720, 0);
      v.x = lerp(v.x, a.x + d * this.gap * 0.95, 0.25); v.cinePose.set(genPose('hitMid', v.style, v.D)); v.y = lerp(v.y, 0.5 * S * k, 0.2);
      if ((t - 112) % 6 === 3) { this.hit(N, { col: SUN, dy: 0.1 }); this.B.fx.ring(a.x, 1.2 * S, TEAL, 1.6); }
      this.setCam(a.x + d * 1.8, 0.7, 3.6, a.x + d * 0.4, 1.1, 0, 42, 0.2);
    } else if (t < 194) { // up with them, then the lightning drop
      a.cineRot = 0;
      const k = (t - 148) / 46;
      if (k < 0.4) { a.y = Math.sin(k / 0.4 * Math.PI / 2) * 2.2 * S; a.cinePose.set(genPose('jumpTuck', a.style, a.D)); v.y = lerp(v.y, 2.0 * S, 0.15); v.cinePose.set(genPose('airHit', v.style, v.D)); if (t === 160) this.hit(N, { col: TEAL, dy: 0.2 }); }
      else { atkPose(a, 'stickDive', 1, a.cinePose); a.y = Math.max(0, a.y - 0.16 * S); v.y = Math.max(0, v.y - 0.16 * S); v.cinePose.set(genPose('airHit', v.style, v.D)); if (t % 4 === 0 && v.y > 0.3) this.hit(N, { col: t % 8 ? TEAL : SUN, dy: 0.2 }); }
      v.x = lerp(v.x, a.x + d * this.gap * 0.8, 0.2);
      if (t === 186) { this.B.fx.dust(v.x, 0, d, 2.4); this.B.shake(10); this.B.fx.ring(v.x, 0.2, TEAL, 4); }
      this.setCam(a.x + d * 2.6, 1.8 + a.y * 0.4, 4.6, (a.x + v.x) / 2, 0.9 + a.y * 0.5, 0, 46, 0.15);
    } else if (t < 218) { // one last overhead from full extension
      a.y = 0; v.y = 0;
      atkPose(a, 'stickOH', clamp((t - 194) / 8, 0, 1), a.cinePose);
      v.cinePose.set(genPose(t < 202 ? 'sit' : 'lie', v.style, v.D));
      if (t === 202) { this.hit(N, { final: true, col: TEAL, dy: -0.6 }); this.B.fx.ring(v.x, 0.4, TEAL, 6); this.B.fx.burst(v.x, 0.6, SUN, 20, 0.09); this.B.fx.pop('BAGYO!', v.x, 2.4 * S, { color: TEAL, len: 60 }); }
      this.setCam(a.x - d * 0.6, 0.6, 2.8, (a.x + v.x) / 2, 0.8, 0, 36, 0.25);
    } else { // sticks crossed, a bow to lola
      v.cinePose.set(genPose('lie', v.style, v.D));
      a.cinePose.set(Pose.from(WIN_POSES.escrima[0], stanceBase(a.style)));
      this.setCam(a.x - d * 1.6, 1.3, 4.4, (a.x + v.x) / 2, 0.9, 0, 38, 0.1);
    }
  }
  /** a scenery piece that only lives for this cinematic */
  /* ZORAKU: The Abyss Calls. He takes your face in his hand, the lights die, and the floor opens. Hands come up out of the dark and pull you under;
     the abyss spits you back out on a column of blue fire, and he is waiting in the air when you come up */
  run_abyss(t, a, v, d, S) {
    const x0 = this.x0, BLUE = '#2a6aff', ICE = '#9ae0ff', N = 26, B = this.B;
    a.auraT = 10;
    if (!this.abyssProps) { // built once: the hole in the floor, its cold rim, six ghost hands and the geyser
      const P = this.abyssProps = {};
      const hole = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 20), psxMat({ tint: '#000000', unlit: true, toon: 0 })); disc.rotation.x = -Math.PI / 2; hole.add(disc);
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.18, 20), psxMat({ tint: BLUE, unlit: true, transparent: true, additive: true, opacity: 0.9, depthWrite: false })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.004; hole.add(rim);
      hole.scale.setScalar(0.001); hole.position.y = 0.02; P.hole = this.prop(hole);
      const ghost = psxMat({ tint: '#3a7aff', unlit: true, transparent: true, additive: true, opacity: 0.75, depthWrite: false });
      P.hands = [];
      for (let i = 0; i < 6; i++) { // a palm and four long fingers, crooked like they are still reaching
        const h = new THREE.Group(), m = ghost.clone();
        const palm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.05), m); h.add(palm);
        for (let f = 0; f < 4; f++) { const fg = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), m); fg.position.set(-0.06 + f * 0.04, 0.18, 0); fg.rotation.x = -0.4 - f * 0.08; h.add(fg); }
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.9, 5), m); arm.position.y = -0.52; h.add(arm);
        h.visible = false; P.hands.push(this.prop(h));
      }
      const gz = new THREE.Group();
      for (let i = 0; i < 12; i++) { const sp = makeStripSprite(FXTex.flame, 4, { color: i % 3 === 2 ? ICE : i % 2 ? '#1a3aff' : BLUE, additive: true, depthTest: true }); sp.renderOrder = 9; gz.add(sp); }
      gz.visible = false; P.geyser = this.prop(gz);
    }
    const P = this.abyssProps;
    const hx = a.x + d * 0.95 * S; // where the floor opens
    if (t < 20) { // the claw lands
      a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap;
      atkPose(a, 'clawRake', clamp(t / 9, 0, 1), a.cinePose); v.cinePose.set(genPose('hitHigh', v.style, v.D));
      if (t === 9) { this.hit(N, { col: BLUE }); B.fx.ring(v.x, 1.3, BLUE, 1.4); }
      this.setCam(a.x - d * 1.4, 1.4, 3.4, (a.x + v.x) / 2, 1.3, 0, 32);
    } else if (t < 84) { // the grip: lifted by the face, kicking, while the lights die and the hands come up
      const k = easeOut(clamp((t - 20) / 16, 0, 1));
      atkPose(a, 'skullHold', 1, a.cinePose);
      v.x = lerp(v.x, a.x + d * 0.62 * S, 0.3); v.y = k * 0.8 * S;
      v.cinePose.set(genPose('grabbed', v.style, v.D)); Pose.add(v.cinePose, 'lThigh', Math.sin(t * 0.7) * 22, 0, 0); Pose.add(v.cinePose, 'rThigh', -Math.sin(t * 0.7) * 22, 0, 0);
      PSXU.uDarken.value = Math.min(0.9, 0.62 + (t - 20) * 0.01);
      if (t === 24) B.fx.pop('THE ABYSS CALLS', a.x, 2.6 * S, { color: ICE, len: 60, big: true });
      if (t % 10 === 4) { this.hit(N, { col: BLUE, dy: 0.35, shake: 2 }); B.fx.burst(v.x, v.y + 1.4 * S, BLUE, 4, 0.03); }
      const ho = clamp((t - 40) / 24, 0, 1); P.hole.position.x = hx; P.hole.scale.setScalar(Math.max(0.001, easeOut(ho) * 0.9 * S));
      P.hands.forEach((h, i) => { // hands climb out of the hole and reach for the dangling legs
        const st = 50 + i * 4, kk = clamp((t - st) / 14, 0, 1); h.visible = kk > 0;
        const ang = i / 6 * TAU, r = 0.45 * S;
        h.position.set(hx + Math.cos(ang) * r, -0.5 + kk * (0.9 + (i % 3) * 0.2) * S, Math.sin(ang) * r * 0.6);
        h.rotation.set(Math.sin(t * 0.3 + i) * 0.3, 0, -Math.cos(ang) * 0.4 + Math.sin(t * 0.4 + i) * 0.2); h.scale.setScalar(S * 1.1);
      });
      const ang = (t - 20) * 0.012 * d;
      this.setCam(a.x + d * 1.1 + Math.sin(ang) * 1.5, 0.45, 3.3 + Math.cos(ang) * 0.4, (a.x + v.x) / 2, 1.55 * S, 0, 40, 0.1);
    } else if (t < 140) { // dragged under: he lets go, and the hands do the rest
      const k = clamp((t - 84) / 50, 0, 1);
      atkPose(a, 'skullHold', 1 - clamp((t - 84) / 10, 0, 1), a.cinePose);
      if (t > 94) a.cinePose.set(Pose.from(WIN_POSES.abyss[0], stanceBase('abyss')));
      v.x = lerp(v.x, hx, 0.15); v.y = 0.8 * S * (1 - clamp(k * 3, 0, 1)) - easeIn(k) * 2.1 * S;
      v.cinePose.set(genPose(k < 0.35 ? 'airHit' : 'hitHigh', v.style, v.D)); Pose.add(v.cinePose, 'lArm', -120 * k, 0, 20); Pose.add(v.cinePose, 'rArm', -120 * k, 0, -20);
      PSXU.uDarken.value = 0.9;
      if (t % 9 === 0) this.hit(N, { col: BLUE, dy: -0.3, shake: 3 });
      P.hands.forEach((h, i) => { const ang = i / 6 * TAU + t * 0.02, r = 0.3 * S; h.position.set(v.x + Math.cos(ang) * r, v.y + (0.6 + (i % 3) * 0.25) * S, Math.sin(ang) * r * 0.6); h.rotation.set(0.2, 0, Math.PI * (0.85 + (i % 2) * 0.3)); });
      if (t === 132) P.hands.forEach(h => { h.visible = false; });
      this.setCam(hx + d * 0.4, 2.4, 3.6, hx, 0.2, 0, 42, 0.08);
    } else if (t < 196) { // the abyss gives them back: a column of blue fire, with them in it
      const k = clamp((t - 140) / 16, 0, 1);
      a.cinePose.set(Pose.from(WIN_POSES.abyss[0], stanceBase('abyss')));
      if (t === 146) { this.hit(N, { col: ICE, dy: 0.6, shake: 12 }); B.fx.ring(hx, 0.2, BLUE, 3.2); B.fx.burst(hx, 0.4, ICE, 16, 0.1); R.flashWhite = 0.35; }
      const up = t < 146 ? -2.1 * S : -2.1 * S + easeOut(clamp((t - 146) / 28, 0, 1)) * 6.2 * S;
      v.x = hx; v.y = up; v.cinePose.set(genPose('thrown', v.style, v.D)); v.cineRot = t < 146 ? 0 : (t - 146) * 14;
      if (t > 150 && t % 7 === 0) this.hit(N, { col: BLUE, shake: 2 });
      const g = P.geyser, gh = (t < 146 ? 0.3 * k : 4.8 * (1 - Math.max(0, (t - 182) / 14))) * S;
      g.visible = true; g.position.set(hx, 0, 0.2);
      g.children.forEach((sp, i) => { const kk = i / 11; sp.position.set(Math.sin(t * 0.8 + i) * 0.08, gh * (0.06 + kk * 0.9), (i % 2) * 0.03); sp.scale.set(S * (1.6 - kk * 0.8) * (1 + 0.15 * Math.sin(t * 2.3 + i)), Math.max(0.05, gh * 0.36), 1); sp.setFrame((t + i) % 4); sp.material.opacity = 0.9; });
      P.hole.scale.setScalar(Math.max(0.001, 0.9 * S * (1 - clamp((t - 176) / 18, 0, 1))));
      PSXU.uDarken.value = 0.86;
      this.setCam(hx + d * 3.2, 1.0, 5.6, hx, Math.max(1.4, v.y * 0.7 + 1), 0, 48, 0.12);
    } else if (t < 232) { // waiting at the top: one overhead claw, straight back down
      P.geyser.visible = false;
      const k = clamp((t - 196) / 16, 0, 1);
      a.x = lerp(a.x, hx - d * 0.5 * S, 0.2); a.y = Math.sin(Math.min(1, (t - 196) / 24) * Math.PI * 0.5) * 3.6 * S * (t < 214 ? 1 : 1 - easeIn(clamp((t - 214) / 14, 0, 1)));
      atkPose(a, 'abyssSlam', t < 210 ? 0.15 : clamp((t - 210) / 5, 0.15, 1), a.cinePose);
      if (t < 212) { v.y = lerp(v.y, 4.2 * S, 0.2); v.cineRot += 8; v.cinePose.set(genPose('thrown', v.style, v.D)); }
      else { v.y = Math.max(0, v.y - 0.32 * S); v.cineRot = 180 + 90; v.cinePose.set(genPose('airHit', v.style, v.D)); }
      if (t === 212) { this.hit(N, { final: true, col: BLUE }); B.fx.pop('DROWNED.', v.x, v.y + 0.6, { color: ICE, len: 70, big: true }); }
      if (t === 226 || (v.y <= 0 && !this.landed)) { if (!this.landed) { this.landed = true; B.fx.dust(v.x, 0, -1, 2.6); B.fx.dust(v.x, 0, 1, 2.6); B.fx.ring(v.x, 0.2, BLUE, 3.6); B.shake(10); } }
      PSXU.uDarken.value = 0.8 - k * 0.1;
      this.setCam(hx - d * 2.6, 1.6 + a.y * 0.4, 5.4, (a.x + v.x) / 2, 1.2 + a.y * 0.6, 0, 46, 0.14);
    } else { // he lands; they don't get up
      a.y = Math.max(0, a.y - 0.25); v.y = 0; v.cineRot = 0;
      v.cinePose.set(genPose('lie', v.style, v.D));
      a.cinePose.set(Pose.from(WIN_POSES.abyss[0], stanceBase('abyss')));
      PSXU.uDarken.value = 0.7;
      this.setCam(a.x - d * 1.0, 1.6, 3.8, a.x + d * 0.7, 0.8, 0, 38, 0.06);
    }
  }
  /* KIRANA: Raja Rimba. The tiger plays with its kill: claws from every side, the pounce, and one last strike from on top */
  run_harimau(t, a, v, d, S) {
    const x0 = this.x0, ORANGE = '#ff9a1a', GOLD = '#ffd040', N = 24, B = this.B;
    if (t < 18) {
      a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap;
      atkPose(a, 'pounce', clamp(t / 8, 0, 1), a.cinePose); v.cinePose.set(genPose('hitMid', v.style, v.D));
      if (t === 8) { this.hit(N, { col: ORANGE }); B.fx.ring(v.x, 1.0, ORANGE, 1.3); }
      this.setCam(a.x - d * 1.4, 0.9, 3.2, (a.x + v.x) / 2, 1.0, 0, 34);
    } else if (t < 110) { // circling: she cuts across them again and again, a claw on every pass
      const ph = (t - 18) % 18, side = Math.floor((t - 18) / 18) % 2 ? -1 : 1, k = ph / 18;
      v.x = lerp(v.x, x0 + d * this.gap, 0.2);
      a.x = lerp(a.x, v.x - d * side * this.gap * 0.95, 0.35); a.facing = d * side;
      atkPose(a, ph < 9 ? 'harimauClaw' : 'claw', clamp((ph % 9) / 6, 0.3, 1), a.cinePose);
      v.cinePose.set(genPose(ph < 9 ? 'hitMid' : 'hitHigh', v.style, v.D)); Pose.add(v.cinePose, 'chest', 0, Math.sin(t * 0.4) * 10, 0);
      if (ph === 5 || ph === 14) { this.hit(N, { col: ph < 9 ? ORANGE : GOLD, dy: ph < 9 ? -0.2 : 0.15, shake: 3 }); B.fx.burst(v.x, 1.1 * S, ORANGE, 3, 0.03); }
      if (t === 30) B.fx.pop('RAJA RIMBA!', v.x, 2.3 * S, { color: GOLD, len: 54, big: true });
      const ang = (t - 18) * 0.03 * d;
      this.setCam(v.x + Math.sin(ang) * 2.6, 0.7, Math.cos(ang) * 2.6 + 0.6, v.x, 0.95, 0, 40, 0.14);
    } else if (t < 160) { // the pounce: up and onto them, both of them going down
      a.facing = d;
      const k = clamp((t - 110) / 26, 0, 1);
      a.x = lerp(x0, v.x - d * 0.2 * S, easeOut(k)); a.y = Math.sin(k * Math.PI) * 1.4 * S;
      atkPose(a, 'pounce', k < 0.5 ? 0.2 : 1, a.cinePose);
      if (t === 132) { this.hit(N, { col: ORANGE, shake: 8 }); }
      if (t >= 132) { const kk = clamp((t - 132) / 12, 0, 1); v.x = lerp(v.x, a.x + d * 0.7 * S, 0.2); v.y = Math.sin(kk * Math.PI) * 0.4; v.cineRot = kk * 90; v.cinePose.set(genPose(kk < 1 ? 'airHit' : 'lie', v.style, v.D)); if (t === 144) { B.fx.dust(v.x, 0, d, 2.2); v.cineRot = 0; } }
      else v.cinePose.set(genPose('hitHigh', v.style, v.D));
      if (t > 136) { a.y = 0; a.x = lerp(a.x, v.x - d * 0.15 * S, 0.2); a.cinePose.set(Pose.from(WIN_POSES.silat[0], stanceBase('silat'))); }
      this.setCam(a.x - d * 2.4, 1.0, 4.2, (a.x + v.x) / 2, 0.8, 0, 42, 0.12);
    } else if (t < 205) { // on top of them: the claw goes up, and comes down
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      if (t < 182) atkPose(a, 'risingClaw', clamp((t - 160) / 14, 0, 1) * 0.6, a.cinePose);
      else atkPose(a, 'harimauClaw', clamp((t - 182) / 5, 0, 1), a.cinePose);
      a.y = 0;
      if (t === 186) { this.hit(N, { final: true, col: ORANGE, dy: -0.8 }); B.fx.ring(v.x, 0.2, ORANGE, 3.2); B.fx.dust(v.x, 0, 1, 2.2); B.fx.dust(v.x, 0, -1, 2.2); }
      this.setCam(a.x + d * 0.8, 0.4, 2.6, a.x + d * 0.4, 0.8, 0, 36, 0.12);
    } else { // she stays low over them like a tiger that's finished
      v.cinePose.set(genPose('lie', v.style, v.D));
      a.cinePose.set(Pose.from(WIN_POSES.silat[0], stanceBase('silat')));
      this.setCam(a.x - d * 1.7, 0.6, 3.0, a.x + d * 0.4, 0.7, 0, 34, 0.06);
    }
  }
  /* TEJAS: Ankathattu. Seven marma points struck in order, each one left glowing; the peacock kick sends them up, and the eighth strike puts them down */
  run_kalari(t, a, v, d, S) {
    const x0 = this.x0, GOLD = '#ffc24a', SAFF = '#ff7a1a', N = 14, B = this.B;
    const pts = this.marma || (this.marma = [1.62, 1.35, 1.18, 0.95, 1.5, 0.7, 1.25]);
    if (t < 18) {
      a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap;
      atkPose(a, 'spearHand', clamp(t / 8, 0, 1), a.cinePose); v.cinePose.set(genPose('hitHigh', v.style, v.D));
      if (t === 8) { this.hit(N, { col: GOLD }); B.fx.ring(v.x, 1.35, GOLD, 1.2); }
      this.setCam(a.x - d * 1.3, 1.4, 3.2, (a.x + v.x) / 2, 1.3, 0, 32);
    } else if (t < 102) { // the marma points: one exact strike every twelve frames, each spot lights up and stays lit
      const i = Math.floor((t - 18) / 12), ph = (t - 18) % 12;
      v.x = lerp(v.x, a.x + d * this.gap, 0.3);
      atkPose(a, i % 3 === 2 ? 'palm' : i % 3 === 1 ? 'elbow' : 'spearHand', clamp(ph / 5, 0.3, 1), a.cinePose);
      v.cinePose.set(genPose(i % 2 ? 'hitMid' : 'hitHigh', v.style, v.D));
      if (ph === 4 && i < 7) { this.hit(N, { col: GOLD, dy: (pts[i] - 1.15) * S, shake: 2 }); B.fx.pop(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i], v.x, (pts[i] + 0.5) * S, { color: GOLD, len: 30 }); }
      for (let j = 0; j < Math.min(7, i + (ph >= 4 ? 1 : 0)); j++) if (t % 6 === j % 6) B.fx.burst(v.x - d * 0.12, v.y + pts[j] * S, GOLD, 1, 0.005);
      if (t === 26) B.fx.pop('ANKATHATTU', a.x, 2.5 * S, { color: SAFF, len: 54, big: true });
      this.setCam(a.x + d * 0.6, 1.3, 2.9, (a.x + v.x) / 2, 1.2, 0, 34, 0.12);
    } else if (t < 150) { // the peacock: a rising kick that takes them up off the floor
      const k = clamp((t - 102) / 14, 0, 1);
      atkPose(a, 'flipKick', k, a.cinePose); a.y = Math.sin(clamp((t - 102) / 30, 0, 1) * Math.PI) * 0.9 * S; a.cineRot = 0;
      if (t === 110) { this.hit(N, { col: SAFF, dy: 0.2, shake: 6 }); }
      if (t >= 110) { const kk = clamp((t - 110) / 30, 0, 1); v.y = Math.sin(kk * Math.PI * 0.5) * 2.4 * S; v.x = lerp(v.x, a.x + d * 0.8 * S, 0.1); v.cinePose.set(genPose('airHit', v.style, v.D)); v.cineRot = kk * 200; }
      else v.cinePose.set(genPose('hitHigh', v.style, v.D));
      this.setCam(a.x + d * 2.6, 0.6, 4.6, (a.x + v.x) / 2, 1.4 + v.y * 0.4, 0, 44, 0.12);
    } else if (t < 196) { // they come down onto their feet, dazed, every point still burning; the last strike goes to the heart
      a.y = Math.max(0, a.y - 0.1); a.cineRot = 0;
      const k = clamp((t - 150) / 16, 0, 1);
      v.y = 2.4 * S * (1 - easeIn(k)); v.cineRot = 200 + k * 160;
      if (k >= 1) { v.cineRot = 0; v.cinePose.set(genPose('dizzy', v.style, v.D)); } else v.cinePose.set(genPose('airHit', v.style, v.D));
      v.x = lerp(v.x, a.x + d * this.gap, 0.15);
      if (t === 166) B.fx.dust(v.x, 0, 0, 1.6);
      if (t > 166 && t % 4 === 0) for (const y of pts) B.fx.burst(v.x - d * 0.1, y * S, GOLD, 1, 0.01);
      atkPose(a, 'spearHand', t < 182 ? 0.25 : clamp((t - 182) / 4, 0, 1), a.cinePose);
      if (t === 184) { this.hit(N, { final: true, col: GOLD, dy: 0.2 }); for (const y of pts) B.fx.ring(v.x, y * S, GOLD, 1.1); B.fx.burst(v.x, 1.3 * S, SAFF, 18, 0.07); }
      this.setCam(a.x - d * 0.4, 1.3, 2.7, (a.x + v.x) / 2, 1.25, 0, 32, 0.12);
    } else { // they fold up; he gives the pit its bow
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose(t < 210 ? 'hitMid' : 'lie', v.style, v.D));
      a.cinePose.set(Pose.from(INTRO_POSES.kalari ? INTRO_POSES.kalari[0] : WIN_POSES.kalari[0], stanceBase('kalari')));
      this.setCam(a.x - d * 1.8, 0.8, 3.2, (a.x + v.x) / 2, 0.9, 0, 36, 0.06);
    }
  }
  prop(obj) { (this.props || (this.props = [])).push(obj); this.B.scene.add(obj); return obj; }
  run_demolition(t, a, v, d, S) { // MAGNA: Demolition Order. The inspection, the hoist, the foundation, the girders
    const x0 = this.x0, GOLD = '#ffc400', RUST = '#ff6a2a', N = 30;
    if (t < 20) {
      a.x = lerp(a.x, x0, 0.2); v.x = a.x + d * this.gap;
      atkPose(a, 'palm', clamp(t / 8, 0, 1), a.cinePose); v.cinePose.set(genPose('hitHigh', v.style, v.D));
      if (t === 8) { this.hit(N, { col: GOLD }); this.B.fx.ring(v.x, 1.3, GOLD, 1.4); }
      this.setCam(a.x - d * 1.4, 1.5, 3.4, (a.x + v.x) / 2, 1.3, 0, 32);
    } else if (t < 96) { // the inspection: girder swings and palm strikes, one every six frames
      const ph = (t - 20) % 12, k = (ph % 6) / 6;
      a.x = lerp(a.x, x0 + d * (t - 20) / 76 * 1.1 * S, 0.2); v.x = lerp(v.x, a.x + d * this.gap * 1.05, 0.3);
      atkPose(a, ph < 6 ? 'girder' : 'palm', 0.45 + k * 0.55, a.cinePose);
      v.cinePose.set(genPose(ph < 6 ? 'hitHigh' : 'hitMid', v.style, v.D)); Pose.add(v.cinePose, 'head', 0, Math.sin(t * 0.45) * 9, 0);
      if (ph % 6 === 3) this.hit(N, { col: ph < 6 ? GOLD : RUST, dy: ph < 6 ? 0.25 : 0, shake: 3 });
      if (t === 34) this.B.fx.pop('DEMOLITION ORDER!', v.x, 2.4 * S, { color: GOLD, len: 54, big: true });
      const ang = (t - 20) * 0.022 * d;
      this.setCam(a.x + d * 0.5 + Math.sin(ang) * 3, 1.25, Math.cos(ang) * 3 + 0.4, (a.x + v.x) / 2, 1.2, 0, 38, 0.12);
      a.auraT = 10;
    } else if (t < 132) { // the hoist: up over her head like a beam on a crane hook
      const k = easeInOut(clamp((t - 96) / 22, 0, 1));
      atkPose(a, 'raise', 1, a.cinePose);
      v.x = lerp(v.x, a.x + d * 0.2 * S, 0.25); v.y = 2.0 * S * k;
      v.cinePose.set(genPose('thrown', v.style, v.D)); v.cineRot = k * 180;
      if (t === 104) this.hit(N, { col: GOLD, dy: 0.5 });
      this.setCam(a.x + d * 2.4, 0.55, 4.4, a.x + d * 0.3, 1.7, 0, 44, 0.15);
    } else if (t < 186) { // the foundation: slammed down, and the floor comes up to meet them
      if (t < 142) { const k = (t - 132) / 10; atkPose(a, 'gavel', k, a.cinePose); v.x = lerp(v.x, a.x + d * 1.0 * S, 0.3); v.y = 2.0 * S * (1 - k * k); v.cineRot = 180 + k * 90; v.cinePose.set(genPose('airHit', v.style, v.D)); }
      if (t === 142) { this.hit(N, { col: RUST, dy: -0.6, shake: 10 }); this.B.fx.dust(v.x, 0, d, 2.6); v.y = 0; }
      if (t >= 142) atkPose(a, 'raise', clamp((t - 142) / 10, 0, 1), a.cinePose);
      // four columns punch up out of the floor one after another, the last one under the victim
      for (let i = 0; i < 4; i++) {
        const t0 = 146 + i * 8, px = a.x + d * (0.7 + i * 0.45) * S;
        if (t === t0) { const g = this.prop(concretePillar(0.5 * S, 2.4 * S)); g.position.set(px, -2.4 * S, i === 3 ? 0 : -0.55 - (i % 2) * 0.35); g.rotation.y = 0.3 * i; this.B.fx.dust(px, 0, 0, 1.6); this.B.shake(6); this.hit(N, { col: GOLD, dy: 0.2 }); }
        const g = this.props && this.props[i]; if (g && t >= t0) g.position.y = -2.4 * S * (1 - easeOut(clamp((t - t0) / 6, 0, 1))) + (i === 3 ? 0 : -0.6 * S);
      }
      if (t >= 170) { const k = clamp((t - 170) / 14, 0, 1); v.x = lerp(v.x, a.x + d * 2.05 * S, 0.2); v.y = Math.sin(k * Math.PI / 2) * 2.6 * S; v.cineRot = 270 + k * 200; v.cinePose.set(genPose('airHit', v.style, v.D)); }
      else if (t >= 142) { v.cinePose.set(genPose('lie', v.style, v.D)); v.cineRot = 0; v.y = 0; v.x = lerp(v.x, a.x + d * 1.6 * S, 0.1); }
      this.setCam(a.x + d * 1.4, 0.9, 5.4, a.x + d * 1.3 * S, 1.1, 0, 46, 0.12);
    } else if (t < 226) { // the girders: three beams dropped off the top floor onto them; they drive the column back into the ground
      a.cinePose.set(Pose.from(INTRO_POSES.architect[0], stanceBase(a.style)));
      const vx = a.x + d * 2.05 * S, fall = 0.16 * S;
      v.x = vx; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      v.y = t < 196 ? 2.6 * S : Math.max(0, 2.6 * S - (t - 196) * fall);
      const col = this.props && this.props[3]; if (col) col.position.y = t < 196 ? 0 : Math.max(-2.6 * S, -(t - 196) * fall);
      if (!this.beams) this.beams = [0, 1, 2].map(i => { const g = this.prop(steelGirder(2.4 * S)); g.position.set(vx, 9, (i - 1) * 0.12); g.rotation.set(0, 0.4 - i * 0.4, 0.1 * (i - 1)); return g; });
      this.beams.forEach((g, i) => {
        const t0 = 188 + i * 9, k = clamp((t - t0) / 10, 0, 1), rest = v.y + 0.3 * S + i * 0.27 * S;   // stacked on the victim
        g.position.y = lerp(9, rest, easeIn(k));
        if (t === t0 + 10) { if (i < 2) { this.hit(N, { col: RUST, dy: 0.3 }); this.B.fx.burst(vx, v.y + 0.5 * S, RUST, 8, 0.05); } this.B.shake(i === 2 ? 16 : 7); SFX.play('fall'); }
      });
      if (t === 196) this.B.fx.dust(vx, 0, d, 2.4);
      if (t === 216) { this.hit(N, { final: true, col: GOLD, dy: -0.7 }); this.B.fx.ring(vx, 0.3, GOLD, 6); this.B.fx.dust(vx, 0, d, 3); this.B.fx.pop('CONDEMNED!', vx, 2.4 * S, { color: GOLD, len: 60, big: true }); }
      this.setCam(a.x - d * 0.6, 1.0, 5.2, (a.x + vx) / 2, 1.4, 0, 42, 0.12);
    } else { // arms folded, the victim pinned under the last beam
      v.y = 0; v.cineRot = 0; v.cinePose.set(genPose('lie', v.style, v.D));
      a.cinePose.set(Pose.from(WIN_POSES.architect[0], stanceBase(a.style)));
      this.setCam(a.x - d * 1.8, 1.4, 4.4, a.x + d * 0.9, 1.1, 0, 38, 0.1);
    }
  }
  finish() {
    const B = this.B, a = this.att, v = this.vic;
    if (this.props) for (const o of this.props) { B.scene.remove(o); o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } else if (m.isSprite) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); } }); }
    this.props = null;
    for (const f of [a, v]) { f.cine = false; f.visible = true; f.cineRot = 0; f.fm.mat.uniforms.uDarkenMul.value = 1; }
    v.cineVictim = false;
    a.faceOpp();
    a.y = 0; a.setState('idle'); a.move = null;
    v.x = clamp(v.x, -STAGE_HALF, STAGE_HALF);
    if (v.hp <= 0) { v.hp = 0; v.ko = true; v.setState('air'); v.knock = { hard: true, spin: 6 }; v.vx = this.dir * 0.05; v.vy = 0.08; v.y = Math.max(v.y, 0.05); B.koTriggered(v); }
    else if (v.y > 0.05) { v.setState('air'); v.knock = { hard: true }; v.vx = this.dir * 0.03; v.vy = 0.02; }
    else { v.setState('down'); v.knock = { hard: true }; v.y = 0; }
    B.comboEnd(v);
    PSXU.uDarken.value = 0;
  }
}
Object.assign(Battle.prototype, {
  startCine(att, vic, m) { this.cine = new Cine(this, att, vic, m); this.freeze = 0; this.superFx = null; },
});

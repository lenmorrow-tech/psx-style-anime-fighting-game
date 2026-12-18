/* =============================================================================
   13_cine.js : cinematic Ultimates. When an Ultimate's first hit connects the
   match hands control to a scripted sequence: letterbox, stage darkening,
   orbiting camera angles, multi-hit choreography and a big finisher.
   ========================================================================== */

const CINE_DMG = { flurry: 470, titan: 520, wheel: 460, eclipse: 500, knockout: 480, riot: 470, cypher: 470, crane: 480, lucha: 520, bancho: 510, roda: 480, tag: 480 };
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
    this.len = { flurry: 250, titan: 230, wheel: 230, eclipse: 260, knockout: 240, riot: 230, cypher: 235, crane: 240, lucha: 225, bancho: 235, roda: 240, tag: 245 }[this.type] || 240;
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
  finish() {
    const B = this.B, a = this.att, v = this.vic;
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

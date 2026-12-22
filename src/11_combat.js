/* =============================================================================
   11_combat.js : combat resolution mixed into Battle: pushboxes, hit/hurtbox
   checks, blocking, 3rd-strike style parries (incl. red parry), armor,
   counter hits, damage scaling, stun, juggles, projectiles, throws + techs.
   ========================================================================== */
const PAINT_COLS = ['#9ae000', '#e0008a', '#00c8ff', '#ffc400'];

const COMIC_WORDS = ['WHAM!', 'POW!', 'KRAK!', 'BAM!', 'THUD!', 'SMAK!', 'KA-POW!', 'CRUNCH!'];

/** a rough concrete column with rebar sticking out of the top; its base sits at y = 0 */
function concretePillar(w, h) {
  const g = new THREE.Group(), rebar = psxMat({ tint: '#7a4a2a', toon: 0.4 });
  const col = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h, w * 0.9, 1, 3, 1), psxMat({ tint: '#a89c88', toon: 0.35 })); col.position.y = h / 2; g.add(col);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 0.1, w * 1.05), psxMat({ tint: '#c8bca8', toon: 0.35 })); cap.position.y = h; g.add(cap);
  const foot = new THREE.Mesh(new THREE.BoxGeometry(w * 1.3, 0.12, w * 1.3), psxMat({ tint: '#6a6050', toon: 0.35 })); foot.position.y = 0.04; g.add(foot);
  for (const [dx, dz] of [[-0.18, -0.18], [0.18, 0.18], [0.18, -0.18]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.3, 4), rebar); r.position.set(dx * w, h + 0.15, dz * w); g.add(r); }
  return g;
}
/** a rust-red steel I-beam lying along x, centred on the origin */
function steelGirder(len, col = '#8a2a1a') {
  const g = new THREE.Group(), m = psxMat({ tint: col, toon: 0.45 }), d = psxMat({ tint: shade(col, -0.35), toon: 0.45 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.22), m); top.position.y = 0.13; g.add(top);
  const bot = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.22), m); bot.position.y = -0.13; g.add(bot);
  const web = new THREE.Mesh(new THREE.BoxGeometry(len, 0.24, 0.04), d); g.add(web);
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), psxMat({ tint: '#c8b890' })); b.position.set(-len / 2 + 0.1 + i * 0.05, 0.16, (i % 2 ? 1 : -1) * 0.07); g.add(b); }   // rivets near one end
  return g;
}
Object.assign(Battle.prototype, {
  /* ------------------------------------------------------------ pushboxes */
  resolvePush() {
    const [a, b] = this.fighters;
    if (a.state === 'throw' || b.state === 'throw' || a.state === 'thrown' || b.state === 'thrown' || a.cine || b.cine) return;
    const pa = a.pushbox(), pb = b.pushbox();
    const dy = Math.abs(pa[1] - pb[1]), overlapY = dy * 2 < pa[3] + pb[3] - 0.5;
    const dx = b.x - a.x, need = (pa[2] + pb[2]) / 2;
    if (overlapY && Math.abs(dx) < need && a.state !== 'down' && b.state !== 'down') {
      const over = need - Math.abs(dx), dir = dx >= 0 ? 1 : -1;
      let ma = 0.5, mb = 0.5;
      if (Math.abs(a.x) >= STAGE_HALF - 0.01 && Math.sign(a.x) === -dir) { ma = 0; mb = 1; }
      if (Math.abs(b.x) >= STAGE_HALF - 0.01 && Math.sign(b.x) === dir) { ma = 1; mb = 0; }
      a.x -= dir * over * ma; b.x += dir * over * mb;
      if (Math.abs(dx) < 0.01 && a.airborne !== b.airborne) { const air = a.airborne ? a : b; air.x += (air.x < 0 ? 1 : -1) * 0.05; }
    }
    // keep both fighters on screen
    const sep = b.x - a.x;
    if (Math.abs(sep) > MAX_SEP) {
      const ex = Math.abs(sep) - MAX_SEP, d = Math.sign(sep);
      const aAway = -a.vx * d > 0, bAway = b.vx * d > 0;
      if (aAway && !bAway) a.x += d * ex; else if (bAway && !aAway) b.x -= d * ex; else { a.x += d * ex / 2; b.x -= d * ex / 2; }
    }
    a.x = clamp(a.x, -STAGE_HALF, STAGE_HALF); b.x = clamp(b.x, -STAGE_HALF, STAGE_HALF);
  },

  /* ------------------------------------------------------------ strikes */
  resolveHits() {
    const pending = [];
    for (const att of this.fighters) {
      const hits = att.activeHits(); if (!hits || !hits.length) continue;
      const d = att.opp, m = att.move;
      if (d.state === 'down' || d.state === 'getup' || d.state === 'thrown' || d.ko && d.state !== 'air') continue;
      const hurts = d.hurtboxes(); if (!hurts.length) continue;
      for (const [idx, h] of hits) {
        if (d.isInvuln(h)) continue;
        if (d.state === 'air' && d.juggle >= 4 && m.kind !== 'super' && m.kind !== 'ultimate') continue;
        const hb = att.boxWorld(h.box, m);
        let contact = null;
        for (const hu of hurts) if (boxHit(hb, hu)) { contact = [(Math.max(hb[0] - hb[2] / 2, hu[0] - hu[2] / 2) + Math.min(hb[0] + hb[2] / 2, hu[0] + hu[2] / 2)) / 2, (Math.max(hb[1] - hb[3] / 2, hu[1] - hu[3] / 2) + Math.min(hb[1] + hb[3] / 2, hu[1] + hu[3] / 2)) / 2]; break; }
        if (contact) { pending.push([att, d, h, m, idx, contact]); break; }
      }
    }
    for (const p of pending) this.applyHit(p[0], p[1], p[2], p[3], p[4], null, p[5]);
  },
  canParry(d, lvl) {
    if (d.ko) return false;
    if (d.parryAir > 0 && d.state === 'jump') return true;
    if (d.airborne) return false;
    const okState = STATES_ACTIONABLE[d.state] || d.state === 'block' || d.state === 'parry' || (d.state === 'attack' && d.mf < 2) || d.state === 'land' || d.state === 'taunt';
    if (!okState) return false;
    if (lvl === 'low') return d.parryLo > 0;
    return d.parryHi > 0;
  },
  canBlock(d, lvl, srcX) {
    if (d.ko || !d.grounded) return false;
    if (!STATES_BLOCKABLE[d.state]) return false;
    const away = d.x >= srcX ? 1 : -1;
    if (!d.inp || d.inp.x !== away) return false;
    const crouch = d.inp.y === -1;
    if (lvl === 'low' && !crouch) return false;
    if ((lvl === 'overhead' || lvl === 'air') && crouch) return false;
    return true;
  },
  applyHit(att, d, h, m, idx, proj, contact) {
    if (!proj && idx >= 0) att.hitUsed |= (1 << idx);
    const srcX = proj ? proj.x : att.x;
    const cx = contact ? contact[0] : (att.x + d.x) / 2, cy = contact ? contact[1] : d.y + 1.1 * d.S;
    const dirAway = d.x >= srcX ? 1 : -1;
    const lvl = h.lvl || 'mid';
    const heavyKind = m.kind === 'super' || m.kind === 'ultimate';
    // ---- mirage counter
    if (!proj && d.state === 'attack' && d.counterReady && d.move && d.move.counter) { this.counterAttack(d, att); return 'counter'; }
    // ---- PARRY
    if (this.canParry(d, lvl)) {
      const red = d.state === 'block' || d.redWin > 0;
      const low = lvl === 'low';
      d.setState('parry'); d.parryLow = low && !d.airborne; d.parryHi = d.parryLo = d.parryAir = 0; d.parryLock = 0; d.redWin = 0;
      d.hitstop = 13; if (!proj) att.hitstop = 16;
      d.vx = 0;
      d.flash = 10; d.flashCol = red ? [1.0, 0.25, 0.2] : [0.25, 0.55, 1.0];
      d.meter = Math.min(METER_MAX, d.meter + 8);
      if (proj) proj.hitsLeft--;
      this.fx.ring(cx, cy, red ? '#ff5a3a' : '#7ad8ff', 1.6);
      this.fx.burst(cx, cy, red ? '#ffd23a' : '#9ff0ff', 8, 0.035);
      SFX.play('parry', { red });
      this.stats.parries[d.slot]++;
      this.fx.pop(red ? 'RED PARRY!' : 'PARRY!', cx, cy + 0.4, { color: red ? '#ff4a3a' : '#5ad8ff', big: true, len: 36 });
      if (!this._parryVoiceT || this.frame - this._parryVoiceT > 240) { this._parryVoiceT = this.frame; Announcer.say('Parry!', { hit: false, interrupt: false, pitch: 0.7 }); }
      this.stage.hype(0.4);
      if (this.training) this.frameInfo = { name: 'PARRY', startup: '-', active: '-', recovery: '-', adv: '+' + (16 - 13 + (m.recovery || 0)), kind: 'parry' };
      return 'parry';
    }
    // ---- ARMOR
    const dm = d.state === 'attack' && d.move;
    if (dm && dm.armor && d.mf >= dm.armor[0] && d.mf <= dm.armor[1] && d.armorUsed < dm.armor[2] && !heavyKind && m.kind !== 'throw') {
      d.armorUsed++;
      const dmg = Math.round(h.dmg * 0.5 * att.stats.pw / d.stats.def);
      d.hp = Math.max(1, d.hp - dmg);
      d.hitstop = 10; if (!proj) att.hitstop = 10;
      d.flash = 8; d.flashCol = [1, 0.6, 0.1];
      this.fx.spark('block', cx, cy, 0.9, { color: '#ffa040' }); SFX.play('block'); SFX.play('hit', { lvl: 1 });
      this.fx.pop('ARMOR', cx, cy + 0.3, { color: '#ffa040', len: 28 });
      if (proj) proj.hitsLeft--;
      return 'armor';
    }
    // ---- BLOCK
    if (this.canBlock(d, lvl, srcX)) {
      const crouch = d.inp.y === -1;
      d.setState('block'); d.blockLow = crouch;
      d.stunT = h.blockstun || 12;
      const atWall = Math.abs(d.x) >= STAGE_HALF - 0.05 && Math.sign(d.x) === dirAway;
      const pushV = (h.push || 0.2) * 0.45;   // ~0.45-0.8 m of blockback
      if (atWall && !proj) { att.push = -dirAway * pushV; d.push = 0; } else d.push = dirAway * pushV;
      if (!proj && att.state === 'attack' && att.move && att.move.kind === 'normal') att.vx = 0;
      let chip = 0;
      if (m.kind !== 'normal') chip = Math.round(h.dmg * 0.22 * att.stats.pw / d.stats.def);
      if (chip) { d.hp -= chip; if (d.hp <= 0) { if (heavyKind) { d.hp = 0; } else d.hp = 1; } }
      const hs = Math.max(6, (h.hs || 9) - 2);
      d.hitstop = hs; if (!proj) att.hitstop = hs;
      att.hitConfirm = 1;
      att.meter = Math.min(METER_MAX, att.meter + 2); d.meter = Math.min(METER_MAX, d.meter + 3);
      this.fx.spark('block', cx, cy, 0.7);
      SFX.play('block');
      if (proj) proj.hitsLeft--;
      if (d.hp <= 0) { this.knockout(att, d, h, m, dirAway, cx, cy); return 'ko'; }
      this.trackAdvantage(att, m, 'block');
      return 'block';
    }
    // ---- HIT
    // hitting someone mid-taunt always counts as a counter hit
    const counter = (d.state === 'attack' && d.move && d.mf <= d.move.startup + d.move.active && d.move.kind !== 'throw') || d.state === 'taunt';
    const inCombo = d.state === 'hit' || d.state === 'air' || d.state === 'dizzy';
    if (inCombo) d.combo++; else { d.combo = 1; d.comboDmg = 0; d.juggle = 0; }
    this.logCombo(att, inCombo, proj);
    const n = d.combo;
    let sc = n <= 2 ? 1 : Math.max(0.3, 1 - 0.12 * (n - 2));
    if (heavyKind) sc = Math.max(sc, 0.5);
    let dmg = Math.round(h.dmg * sc * att.stats.pw * (att.dmgMul || 1) / d.stats.def * (counter ? 1.2 : 1));
    dmg = Math.max(1, dmg);
    d.hp -= dmg; d.comboDmg += dmg;
    d.stun += dmg * (counter ? 0.9 : 0.7); d.stunCool = 100;
    att.meter = Math.min(METER_MAX, att.meter + (h.meter || Math.max(4, dmg * 0.07)));
    d.meter = Math.min(METER_MAX, d.meter + dmg * 0.035);
    att.hitConfirm = 1; att.whiffed = false;
    this.stats.hits[att.slot]++;
    if (n > this.stats.maxCombo[att.slot]) this.stats.maxCombo[att.slot] = n;
    // ---- effects
    const str = m.str || (heavyKind ? 'H' : m.kind === 'special' ? 'H' : 'M');
    const lvlN = str === 'L' ? 0 : str === 'M' ? 1 : 2;
    const spark = heavyKind ? 'hitS' : (h.spark || (lvlN === 2 ? 'hitH' : 'hitL'));
    this.fx.spark(spark, cx, cy, [0.6, 0.8, 1.05][lvlN] * (heavyKind ? 1.3 : 1), { streaks: lvlN === 2 || heavyKind ? 6 : 0, streakCol: heavyKind ? '#ff9cff' : '#fff6a0' });
    if (h.fx === 'jade') { this.fx.ring(cx, cy, '#3affa0', 2.2); this.fx.burst(cx, cy, '#9affd0', 12, 0.05); }
    else if (h.fx === 'void') { this.fx.ring(cx, cy, '#b34dff', 2.0); this.fx.burst(cx, cy, '#3a0a4a', 12, 0.05); }
    else if (h.fx === 'rumble') { this.fx.ring(cx, cy, '#ff5a00', 1.8); this.fx.burst(cx, cy, '#ffc400', 10, 0.06); this.fx.dust(d.x, 0, att.facing, 0.9); }
    else if (h.fx === 'tide') { this.fx.ring(cx, cy, '#00c8ff', 2.1); this.fx.burst(cx, cy, '#00e8d0', 12, 0.05); }
    else if (h.fx === 'sky') { this.fx.ring(cx, cy, '#6ad8ff', 2.0); this.fx.burst(cx, cy, '#ffffff', 10, 0.06); this.fx.burst(cx, cy, '#ff8ab0', 5, 0.04); }
    else if (h.fx === 'sound') { this.fx.ring(cx, cy, '#c04dff', 1.4); this.fx.ring(cx, cy, '#ffd23a', 2.4); this.fx.burst(cx, cy, '#e0a0ff', 8, 0.05); }
    else if (h.fx === 'salt') { this.fx.burst(cx, cy, '#ffffff', 14, 0.07); this.fx.ring(cx, cy, '#fff4c8', 1.3); }
    else if (h.fx === 'shock') { this.fx.ring(cx, cy, '#ffe600', 1.6); this.fx.burst(cx, cy, '#a0f0ff', 10, 0.06); }
    else if (h.fx === 'paint') { for (const c of PAINT_COLS) this.fx.burst(cx, cy, c, 4, 0.06); this.fx.ring(cx, cy, '#9ae000', 1.6); }
    SFX.play('hit', { lvl: lvlN, counter });
    d.flash = 5; d.flashCol = heavyKind ? [0.9, 0.4, 1] : [1, 0.95, 0.8];
    if (lvlN === 2 || heavyKind) { this.shake(heavyKind ? 7 : 4); this.stage.hype(0.25); }
    if (counter) { this.fx.pop('COUNTER', cx, cy + 0.45, { color: '#ffd23a', len: 34 }); }
    else if (lvlN === 2 && Math.random() < 0.35) this.fx.pop(COMIC_WORDS[(Math.random() * COMIC_WORDS.length) | 0], cx + (Math.random() - 0.5) * 0.4, cy + 0.35, { color: '#ffffff', len: 26, comic: true });
    const hs = (h.hs || 9) + (counter ? 3 : 0);
    d.hitstop = hs; if (!proj) att.hitstop = hs;
    if (proj) proj.hitsLeft--;
    // ---- reaction
    if (d.hp <= 0) { this.knockout(att, d, h, m, dirAway, cx, cy); return 'ko'; }
    const wasCrouch = d.state === 'crouch' || (d.state === 'attack' && d.move && d.move.posture === 'crouch') || (d.state === 'block' && d.blockLow) || (d.state === 'hit' && d.hitCrouch);
    const kd = h.kd || m.kd;
    const launch = h.launch;
    if (d.airborne || d.state === 'air' || launch || (kd && kd !== 'none' && (m.kind !== 'special' || h === m.hits[m.hits.length - 1] || !m.hits.length))) {
      const wasAir = d.airborne || d.state === 'air';
      d.setState('air'); d.move = null; d.floating = false;
      d.knock = { hard: kd === 'hard' || heavyKind && !!launch, reset: wasAir && !launch && !kd && m.kind === 'normal', spin: heavyKind && launch ? 9 : 0 };
      if (kd === 'trip') { d.vx = dirAway * 0.02; d.vy = 0.05; d.knock.trip = true; }
      else if (launch) { d.vx = dirAway * launch[0]; d.vy = launch[1]; }
      else if (kd && kd !== 'none') { d.vx = dirAway * 0.05; d.vy = 0.11; }
      else { d.vx = dirAway * 0.035; d.vy = wasAir ? 0.07 : 0.09; }
      d.y = Math.max(d.y, 0.01);
      if (wasAir) d.juggle++;
    } else {
      d.setState('hit'); d.move = null;
      d.hitCrouch = wasCrouch;
      d.hitLvl = (h.box && h.box[1] > 1.25) ? 'high' : 'mid';
      d.stunT = (h.hitstun || 16) + (counter ? 4 : 0);
      const atWall = Math.abs(d.x) >= STAGE_HALF - 0.05 && Math.sign(d.x) === dirAway;
      const pushH = (h.push || 0.2) * 0.4;     // ~0.4-0.7 m of hit pushback (decays x0.82/frame)
      if (atWall && !proj) { att.push = -dirAway * pushH * 0.9; d.push = 0; } else d.push = dirAway * pushH;
      if (!proj && att.state === 'attack' && att.move && att.move.kind === 'normal') att.vx = 0;
    }
    this.trackAdvantage(att, m, 'hit');
    // ultimate connects -> cinematic
    if (m.kind === 'ultimate' && m.cine && !att.cineStarted && !proj) { att.cineStarted = true; this.startCine(att, d, m); }
    return 'hit';
  },
  knockout(att, d, h, m, dirAway, cx, cy) {
    d.hp = 0; d.ko = true;
    d.setState('air'); d.move = null;
    d.knock = { hard: true, spin: 6 };
    d.vx = dirAway * 0.07; d.vy = 0.14; d.y = Math.max(d.y, 0.01);
    this.fx.spark('hitS', cx, cy, 1.6, { streaks: 10, streakCol: '#ffffff' });
    this.fx.burst(cx, cy, '#ffd23a', 16, 0.06);
    att.hitstop = 24; d.hitstop = 24;
    this.koTriggered(d);
  },
  counterAttack(d, att) {
    const m = d.move, c = m.counter;
    att.hitstop = 18;
    this.fx.burst(d.x, 1.1, c.col || '#c04dff', 14, 0.05);
    if (!c.stay) d.x = clamp(att.x - att.facing * 0.85, -STAGE_HALF, STAGE_HALF);
    d.faceOpp();
    d.counterReady = false; d.mf = c.window[1] + 1;
    SFX.play('teleport');
    const h = { dmg: c.dmg, lvl: 'mid', hitstun: 30, blockstun: 20, hs: 14, push: 0.3, spark: 'hitS', launch: [0.05, 0.15], kd: 'hard', box: [0.5, 1.2, 0.5, 0.5] };
    att.state = 'idle'; // strip their attack so the counter can't be blocked
    this.applyHit(d, att, h, Object.assign({}, m, { kind: 'special', str: 'H' }), -1, null, [att.x, 1.2]);
    this.fx.pop(c.text || 'MIRAGE!', att.x, 1.9, { color: c.col || '#c04dff', len: 34 });
  },
  proximityGuard() {
    for (const d of this.fighters) {
      if (!d.grounded || !(STATES_ACTIONABLE[d.state] || d.state === 'block') || !d.inp) continue;
      const o = d.opp;
      const away = d.x >= o.x ? 1 : -1;
      if (d.inp.x !== away) continue;
      let threat = o.state === 'attack' && o.move && o.mf <= o.move.startup + o.move.active && Math.abs(o.x - d.x) < 2.4;
      if (!threat) for (const p of this.projectiles) if (p.owner === o && Math.abs(p.x - d.x) < 2.2) threat = true;
      if (threat) {
        if (d.state !== 'block') { d.setState('block'); d.stunT = 3; d.push = 0; }
        d.blockLow = d.inp.y === -1; d.stunT = Math.max(d.stunT, d.sf + 3);
      }
    }
  },

  /* ------------------------------------------------------------ projectiles */
  spawnProjectile(f, P, m) {
    const S = f.S;
    const p = { owner: f, x: f.x + f.facing * (P.dx || 0.8) * S, y: f.y + P.y * S, vx: P.speed * f.facing, vy: 0, hitsLeft: P.hits || 1, dmg: P.dmg,
      w: P.size[0] * S, h: P.size[1] * S, life: P.life || 120, type: P.type, color: P.color === 'glow' ? f.auraCol : P.color === 'accent' ? (f.look && f.look.colors.accent) || '#c8d2ff' : P.color || '#4ad8ff', interval: P.interval || 0, cool: 0,
      hitstun: P.hitstun || 18, blockstun: P.blockstun || 14, lvl: P.lvl || 'mid', move: m, t: 0, token: moveToken(f), serial: f.moveSerial, beam: !!P.beam, wobble: !!P.wobble, fx: P.fx || null, y0: f.y + P.y * S, sprites: [], launch: P.launch || null };
    if (p.beam) { p.x = f.x + f.facing * (0.6 + P.size[0] / 2) * S; p.vx = 0; }
    const n = p.beam ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const sp = makeStripSprite(p.beam ? FXTex.streak : FXTex.ball, p.beam ? 1 : 4, { color: p.color, additive: true, depthTest: false });
      sp.renderOrder = 9; this.scene.add(sp); p.sprites.push(sp);
    }
    const core = makeStripSprite(FXTex.ball, 4, { color: '#ffffff', additive: true, depthTest: false }); core.renderOrder = 10; this.scene.add(core); p.core = core;
    if (p.type === 'pillar') { // a concrete column punched up out of the floor: grows from the ground, hitbox with it
      p.x = clamp(p.x, -STAGE_HALF + 0.2, STAGE_HALF - 0.2); p.y = 0; p.y0 = 0; p.fullH = p.h; p.h = 0.01;
      const g = concretePillar(p.w, p.fullH);
      this.scene.add(g); p.mesh = g; p.pillar = true;
      this.fx.dust(p.x, 0, 0, 2.2); this.shake(5);
    }
    if (p.type === 'geyser') { // ZORAKU: blue-black fire bursting up out of the floor, a column of flame tongues that grows with its hitbox
      p.x = clamp(p.x, -STAGE_HALF + 0.2, STAGE_HALF - 0.2); p.y = 0; p.y0 = 0; p.fullH = p.h; p.h = 0.01;
      const g = new THREE.Group();
      for (let i = 0; i < 9; i++) { const sp = makeStripSprite(FXTex.flame, 4, { color: i % 3 === 2 ? '#9ae0ff' : i % 2 ? '#1a3aff' : p.color, additive: true, depthTest: true }); sp.renderOrder = 9; g.add(sp); }
      const dark = makeStripSprite(FXTex.flame, 4, { color: '#02040a', depthTest: true }); dark.renderOrder = 8; g.add(dark);
      this.scene.add(g); p.mesh = g; p.pillar = true; p.geyser = true;
      this.fx.ring(p.x, 0.1, p.color, 1.6); this.fx.dust(p.x, 0, 0, 1.6); this.shake(5);
    }
    if (p.type === 'soul') { // a lantern of ghost-fire: a cold core with blue flame licking up off it
      for (let i = 0; i < 3; i++) { const sp = makeStripSprite(FXTex.flame, 4, { color: i ? '#2a5aff' : '#8ad8ff', additive: true, depthTest: false }); sp.renderOrder = 9; this.scene.add(sp); p.sprites.push(sp); }
      p.soul = true;
    }
    if (p.type === 'rebar') { // a length of rebar, thrown point first and spinning on its long axis
      const g = new THREE.Group(), m = psxMat({ tint: '#8a5a34', toon: 0.4 });
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5), m); rod.rotation.z = Math.PI / 2; g.add(rod);
      for (let i = -4; i <= 4; i++) { const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 5), m); rib.rotation.z = Math.PI / 2; rib.position.x = i * 0.12; g.add(rib); }
      g.scale.setScalar(S); this.scene.add(g); p.mesh = g; p.rod = true;
    }
    if (p.type === 'wreck') { // a wrecking ball on a stub of chain, rolling through the air
      const g = new THREE.Group(), iron = psxMat({ tint: '#2a2a30', toon: 0.5 });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), iron); g.add(ball);
      const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.14, 6), iron); lug.position.y = 0.45; g.add(lug);
      for (let i = 0; i < 3; i++) { const link = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.022, 4, 8), psxMat({ tint: '#6a6a72', toon: 0.5 })); link.position.y = 0.58 + i * 0.12; link.rotation.y = i % 2 ? Math.PI / 2 : 0; g.add(link); }
      g.scale.setScalar(S); this.scene.add(g); p.mesh = g; p.ball = true;
    }
    if (p.type === 'cap') { // a real flat cap spinning like a frisbee, in the thrower's hat colour
      const col = p.color, m = psxMat({ tint: col, toon: 0.4 }), g = new THREE.Group();
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.07, 9), m); crown.position.y = 0.035; g.add(crown);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.11), psxMat({ tint: shade(col, -0.3), toon: 0.4 })); brim.position.set(0, 0.008, 0.17); g.add(brim);
      g.scale.setScalar(1.5 * S); this.scene.add(g); p.mesh = g;
    }
    this.projectiles.push(p);
    SFX.play(p.pillar && !p.geyser ? 'fall' : 'fireball', { dark: p.type === 'orb' || p.type === 'wreck' || p.type === 'soul' || p.type === 'geyser' });
    return p;
  },
  spawnRain(f, P, m) {
    const o = f.opp;
    const p = this.spawnProjectile(f, Object.assign({}, P, { y: 0, speed: 0, life: 90 }), m);
    p.x = o.x + (this.rng() - 0.5) * 1.2; p.y = 4.2; p.vy = -0.085; p.vx = 0; p.rain = true;
  },
  removeProj(p) {
    for (const s of p.sprites) { this.scene.remove(s); s.material.map.dispose(); s.material.dispose(); }
    if (p.core) { this.scene.remove(p.core); p.core.material.map.dispose(); p.core.material.dispose(); }
    if (p.mesh) { this.scene.remove(p.mesh); p.mesh.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } else if (o.isSprite) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
  },
  updateProjectiles() {
    const ps = this.projectiles;
    for (const p of ps) {
      if (p.owner.hitstop > 0 && p.beam) continue;
      p.t++; p.life--;
      if (p.cool > 0) p.cool--;
      if (p.beam) { const f = p.owner; p.x = f.x + f.facing * (0.6 * f.S + p.w / 2); }
      else if (p.pillar) { const k = Math.min(1, p.t / 5); p.h = p.fullH * k; p.y = p.h / 2; if (p.life < 6) { p.h = p.fullH * p.life / 6; p.y = p.h / 2; p.hitsLeft = Math.min(p.hitsLeft, p.life > 3 ? p.hitsLeft : 0); } }
      else { p.x += p.vx; p.y += p.vy; if (p.wobble) p.y = p.y0 + Math.sin(p.t * 0.2) * 0.12; }
      if (p.rain && p.y < 0.2) { p.life = 0; this.fx.dust(p.x, 0, 0, 1); }
      if (p.type === 'wave' && p.t % 5 === 0) this.fx.dust(p.x - Math.sign(p.vx) * 0.2, 0, -Math.sign(p.vx), 0.6);
      if (p.type === 'paint' && p.t % 4 === 0) this.fx.burst(p.x - Math.sign(p.vx || 1) * 0.15, p.y - 0.1, PAINT_COLS[(p.t >> 2) % PAINT_COLS.length], 2, 0.015);
    }
    // projectile vs projectile
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      if (a.owner === b.owner || a.hitsLeft <= 0 || b.hitsLeft <= 0) continue;
      if (boxHit([a.x, a.y, a.w, a.h], [b.x, b.y, b.w, b.h])) {
        const n = Math.min(a.hitsLeft, b.hitsLeft);
        a.hitsLeft -= n; b.hitsLeft -= n;
        this.fx.spark('hitH', (a.x + b.x) / 2, (a.y + b.y) / 2, 0.9); SFX.play('projHit');
      }
    }
    // projectile vs fighters
    for (const p of ps) {
      if (p.hitsLeft <= 0 || p.cool > 0) continue;
      const d = p.owner.opp;
      if (d.state === 'down' || d.state === 'getup' || d.state === 'thrown') continue;
      if (d.isInvuln({ lvl: 'mid' })) continue;
      const dm = d.state === 'attack' && d.move;
      if (dm && dm.projInv && d.mf >= dm.projInv[0] && d.mf <= dm.projInv[1]) continue;
      const box = [p.x, p.y, p.w, p.h];
      for (const hu of d.hurtboxes()) if (boxHit(box, hu)) {
        const last = p.hitsLeft === 1;
        const h = { dmg: p.dmg, lvl: p.lvl, hitstun: p.hitstun, blockstun: p.blockstun, hs: last ? 11 : 6, push: last ? 0.22 : 0.04, spark: 'hitH', box: [0, p.y], fx: p.fx,
          launch: last && (p.move.kind === 'super' || p.move.kind === 'ultimate') ? [0.05, 0.13] : last && p.launch ? p.launch : null, kd: last && (p.move.kind !== 'special' || p.launch) ? 'hard' : null };
        const res = this.applyHit(p.owner, d, h, p.move, -1, p, [p.x - Math.sign(p.vx || p.owner.facing) * p.w * 0.3, p.y]);
        if (res === 'hit' || res === 'block') { if (p.interval) p.cool = p.interval; else p.hitsLeft = 0; if (res === 'hit') SFX.play('projHit'); }
        break;
      }
    }
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      if (p.hitsLeft <= 0 || p.life <= 0 || Math.abs(p.x) > STAGE_HALF + 2) {
        if (p.hitsLeft <= 0 && !p.beam) this.fx.burst(p.x, p.y, p.color, 8, 0.04);
        this.removeProj(p); ps.splice(i, 1);
      }
    }
  },
  renderProjectiles() {
    const t = this.t;
    for (const p of this.projectiles) {
      const big = p.type === 'mega' ? 1.4 : 1, flat = p.type === 'wave' ? 0.55 : 1;
      if (p.beam) {
        const s = p.sprites[0];
        s.position.set(p.x, p.y, 0.55); s.scale.set(p.w, p.h * (1 + Math.sin(t * 40) * 0.15), 1); s.material.rotation = p.owner.facing > 0 ? 0 : Math.PI;
        p.core.position.set(p.owner.x + p.owner.facing * 0.7 * p.owner.S, p.y, 0.56); p.core.scale.setScalar(p.h * 1.8); p.core.setFrame(t * 20 % 4);
        continue;
      }
      p.sprites.forEach((s, i) => {
        const back = i * 0.16 * Math.sign(p.vx || 1) * (p.rain ? 0 : 1), up = p.rain ? i * 0.18 : 0;
        s.position.set(p.x - back, p.y + up, 0.55 - i * 0.01);
        const k = (p.w * 1.3) * big * (1 - i * 0.25) * (1 + Math.sin(t * 30 + i) * 0.08);
        s.scale.set(k * (flat < 1 ? 1.5 : 1), k * (p.h / p.w) * flat, 1); s.setFrame((t * 18 + i) % 4); s.material.opacity = 0.85 - i * 0.3;
      });
      p.core.position.set(p.x, p.y, 0.56); p.core.scale.setScalar(p.w * 0.6 * big); p.core.setFrame((t * 24) % 4);
      if (p.geyser) { // flame tongues stacked up the column, each flickering on its own beat; a smear of black smoke inside
        for (const s of p.sprites) s.visible = false; p.core.visible = false;
        const n = p.mesh.children.length - 1;
        p.mesh.position.set(p.x, 0, 0.45);
        p.mesh.children.forEach((s, i) => {
          const dark = i === n, k = dark ? 0.55 : i / (n - 1);
          const w = p.w * (dark ? 1.2 : 1.6 - k * 0.7) * (1 + Math.sin(t * 25 + i * 1.7) * 0.12);
          s.position.set(Math.sin(t * 9 + i) * 0.06, p.h * (0.1 + k * 0.85), (i % 2) * 0.02);
          s.scale.set(w, Math.max(0.05, p.h * (dark ? 0.7 : 0.42)), 1); s.setFrame((t * 16 + i) % 4);
          s.material.opacity = dark ? 0.45 : 0.9 * (p.life < 8 ? p.life / 8 : 1);
        });
        continue;
      }
      if (p.soul) { // the lantern: flames above the core sway with its wobble
        p.sprites.forEach((s, i) => {
          if (i < 3) { s.scale.multiplyScalar(0.8); return; }
          const j = i - 3;
          s.position.set(p.x - Math.sign(p.vx || 1) * (0.05 + j * 0.12), p.y + 0.12 + j * 0.06, 0.56);
          const k = p.w * (1.25 - j * 0.2) * (1 + Math.sin(t * 28 + j * 2) * 0.15);
          s.scale.set(k * 0.8, k * 1.5, 1); s.setFrame((t * 15 + j) % 4); s.material.opacity = 0.9 - j * 0.15;
          s.material.rotation = -Math.sign(p.vx || 1) * (0.5 + j * 0.15);
        });
        p.core.scale.setScalar(p.w * 0.45);
        continue;
      }
      if (p.pillar) { // the column rises out of the floor, no glow
        p.mesh.position.set(p.x, p.h - p.fullH, 0); p.mesh.rotation.y = 0.35;
        for (const s of p.sprites) s.visible = false; p.core.visible = false;
        continue;
      }
      if (p.rod) { // rebar: a faint orange streak behind a spinning rod
        p.mesh.position.set(p.x, p.y, 0.5); p.mesh.rotation.set(t * 18, 0, 0); p.mesh.scale.x = Math.sign(p.vx || 1) * p.owner.S;
        p.sprites.forEach(s => { s.scale.set(s.scale.x * 0.8, s.scale.y * 0.35, 1); s.material.opacity *= 0.5; }); p.core.scale.setScalar(p.w * 0.15);
        continue;
      }
      if (p.ball) { // wrecking ball: rolls the way it travels, with a dull ember glow
        p.mesh.position.set(p.x, p.y, 0.5); p.mesh.rotation.set(0, 0, -t * 6 * Math.sign(p.vx || 1));
        p.sprites.forEach(s => { s.material.opacity *= 0.45; }); p.core.scale.setScalar(p.w * 0.2);
        continue;
      }
      if (p.mesh) { // cap: trail stays faint, the hat itself spins and wobbles
        p.mesh.position.set(p.x, p.y, 0.5); p.mesh.rotation.set(0.35 * Math.sin(t * 0.3), t * 0.55, 0.25 * Math.sign(p.vx || 1));
        p.sprites.forEach((s, i) => { s.scale.multiplyScalar(0.55); s.material.opacity *= 0.6; }); p.core.scale.setScalar(p.w * 0.25);
      }
    }
  },

  /* ------------------------------------------------------------ throws */
  throwable(o) {
    return o.grounded && !o.ko && !o.invuln && o.throwInv <= 0 && !(o.state in { hit: 1, block: 1, down: 1, getup: 1, thrown: 1, throw: 1, air: 1, jump: 1, parry: 1 }) && !(o.state === 'attack' && o.move && o.move.inv && o.mf <= o.move.inv[1]);
  },
  tryThrow(att, back) {
    const o = att.opp;
    if (Math.abs(o.x - att.x) > 0.95 * Math.max(att.S, 1)) return;
    // throw clash: both throwing -> tech
    if (o.state === 'attack' && o.move && o.move.id === 'throw' && o.mf >= o.move.startup) { this.throwTech(att, o); return; }
    if (!this.throwable(o)) return;
    const style = att.style;
    const fwdScript = style === 'grappler' ? 'suplex' : style === 'boss' ? 'toss' : 'forward';
    this.startThrow(att, o, back ? 'back' : fwdScript, null, { techable: true });
  },
  tryCmdGrab(att, m) {
    const o = att.opp;
    if (Math.abs(o.x - att.x) > m.grab.range * att.S) return;
    if (!(this.throwable(o) || (o.state === 'block' && o.grounded))) return;   // command grabs beat blocking
    if (m.cine) { att.cineStarted = true; o.setState('grabbed'); o.move = null; this.startCine(att, o, m); return; }
    this.startThrow(att, o, m.grab.script, m.grab.dmg, { techable: false, move: m });
  },
  startThrow(att, vic, scriptName, dmg, o = {}) {
    const script = THROW_SCRIPTS[scriptName] || THROW_SCRIPTS.forward;
    att.move = null; att.setState('throw');
    att.throwData = { script, f: 0, vic, dmg: dmg != null ? dmg : script.dmg, techable: !!o.techable, x0: att.x, dir: att.facing, move: o.move };
    vic.setState('thrown'); vic.move = null; vic.grabbedBy = att; vic.throwPose = 'grabbed'; vic.throwRot = 0; vic.facing = -att.facing; vic.throwData = null;
    vic.combo = 0;
    SFX.play('throw');
  },
  throwTech(a, b) {
    for (const f of [a, b]) { f.move = null; f.setState('block'); f.stunT = 14; f.push = (f.x < f.opp.x ? -1 : 1) * 0.18; f.blockLow = false; }
    this.fx.spark('block', (a.x + b.x) / 2, 1.2, 1); SFX.play('tech');
    this.fx.pop('TECH!', (a.x + b.x) / 2, 1.7, { color: '#5ad8ff', len: 30 });
  },
  updateThrows() {
    for (const att of this.fighters) {
      if (att.state !== 'throw' || !att.throwData) continue;
      const td = att.throwData, vic = td.vic, sc = td.script;
      if (att.hitstop > 0) continue;
      td.f++;
      // tech window
      if (td.techable && td.f <= 10 && vic.inp && vic.pressedSet) {
        const r = vic.pressedSet();
        if (r.LP && r.LK) { att.throwData = null; vic.grabbedBy = null; this.throwTech(att, vic); continue; }
      }
      // interpolate script keys
      const k = sc.keys; let a = k[0], b = k[k.length - 1];
      for (let i = 0; i < k.length - 1; i++) if (td.f >= k[i][0] && td.f <= k[i + 1][0]) { a = k[i]; b = k[i + 1]; break; }
      const t = b[0] > a[0] ? clamp((td.f - a[0]) / (b[0] - a[0]), 0, 1) : 1, e = easeInOut(t);
      const S = att.S;
      vic.x = clamp(att.x + td.dir * lerp(a[1], b[1], e) * S, -STAGE_HALF - 0.4, STAGE_HALF + 0.4);
      vic.y = lerp(a[2], b[2], e) * S;
      vic.throwRot = lerp(a[3], b[3], e);
      vic.throwPose = td.f < sc.hit * 0.3 ? 'grabbed' : 'thrown';
      if (sc.jump) att.y = Math.max(0, vic.y - 0.6 * S);
      if (td.f === sc.hit && td.dmg > 0) {
        const dmg = Math.round(td.dmg * att.stats.pw / vic.stats.def);
        vic.hp -= dmg; vic.comboDmg = dmg; vic.combo = 1;
        att.meter = Math.min(METER_MAX, att.meter + 10);
        vic.stun += dmg * 0.5;
        this.shake(sc.shake || 6); SFX.play('hit', { lvl: 2 }); SFX.play('fall');
        this.fx.spark('hitH', vic.x, Math.max(0.4, vic.y + 0.6), 1.2, { streaks: 6 });
        this.fx.dust(vic.x, 0, 0, 1.5);
        this.stage.hype(0.5);
        att.hitstop = 8; vic.hitstop = 8;
        if (vic.hp <= 0) { vic.hp = 0; vic.ko = true; this.koTriggered(vic); }
      }
      if (td.f >= sc.len) {
        att.throwData = null; att.y = 0;
        vic.grabbedBy = null; vic.throwRot = 0;
        vic.x = clamp(vic.x, -STAGE_HALF, STAGE_HALF); vic.y = 0;
        vic.knock = { hard: true }; vic.setState('down'); vic.vx = 0;
        if (vic.ko) this.onKODown(vic);
        att.setState('idle'); att.faceOpp(); vic.faceOpp();
        if (att.cine) att.cine = false;
      }
    }
  },
});

/* =============================================================================
   09_fighter.js : one fighter: input history + motion parser, state machine,
   physics, hit/hurt/push boxes and pose evaluation. Combat resolution
   between fighters lives in 10_combat.js.
   ========================================================================== */

const YAW = Math.PI / 2 - 0.32;     // 3/4 view: fighters turned slightly toward camera
const STAGE_HALF = STAGE_W;          // wall distance
const MAX_SEP = 4.3;                 // max horizontal distance kept on screen
const PARRY_WIN = 10, PARRY_LOCK = 22, RED_PARRY_WIN = 3, AIR_PARRY_WIN = 8;
const METER_MAX = 300;

const STATES_ACTIONABLE = { idle: 1, walkF: 1, walkB: 1, crouch: 1 };
const STATES_BLOCKABLE = { idle: 1, walkF: 1, walkB: 1, crouch: 1, block: 1, parry: 1 };

class Fighter {
  constructor(battle, slot, def, look, opts = {}) {
    this.B = battle; this.slot = slot; this.def = def; this.look = look;
    this.kit = fighterKit(def); this.style = this.kit.style; this.stats = this.kit.stats;
    this.fm = buildFighterModel(look.spec, look.colors, opts.seed || (slot + 3), { outline: 0.016 });
    this.D = this.fm.dims; this.S = this.D.H;
    this.holder = new THREE.Group(); this.holder.add(this.fm.root); this.fm.root.rotation.y = YAW;
    this.controller = null; this.isCPU = false;
    this.P = Pose.make(); this.Pfrom = Pose.make(); this.Pt = Pose.make();
    this.clipCache = new Map();
    this.hist = [];              // input history: {d, f}
    this.presses = [];           // recent button presses {b, f}
    this.modern = opts.modern || false;
    this.maxHp = Math.round(this.stats.hp * (opts.hpMul || 1));
    this.dmgBase = 0;            // damage level carried across rounds
    this.dmgLevel = -1;
    this.roundsWon = 0;
    this.meter = 0;
    this.reset(0, 1);
    // blob shadow
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.5), psxMat({ map: FXTex.shadow, transparent: true, unlit: true, tint: '#000000', opacity: 0.55, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.renderOrder = 1; this.shadow = sh;
    // aura sprites (boss / super glow)
    this.aura = [];
    const auraCol = def.aura || look.colors.glow || '#58d8ff';
    for (let i = 0; i < 5; i++) {
      const sp = makeStripSprite(FXTex.flame, 4, { color: auraCol, additive: true, depthTest: true });
      sp.material.opacity = 0; this.aura.push(sp);
    }
    this.auraAlways = !!def.aura;
    this.auraCol = auraCol;
    // ZORAKU: an abyss aura that never goes out. Blue fire climbing the whole body, black smoke that rises off it like steam off cold water,
    // two pin-points of light where the eyes are, and a cold glow pooled on the floor at his feet
    this.auraKind = def.auraKind || null; this.auraExtra = [];
    if (this.auraKind === 'abyss') {
      for (let i = 0; i < 7; i++) { const sp = makeStripSprite(FXTex.flame, 4, { color: i % 3 === 0 ? '#7ac8ff' : i % 3 === 1 ? '#2a5aff' : '#1a2ad0', additive: true, depthTest: true }); sp.material.opacity = 0; this.aura.push(sp); }
      this.smoke = [];
      for (let i = 0; i < 6; i++) { const sp = makeStripSprite(FXTex.flame, 4, { color: '#02040a', additive: false, depthTest: true }); sp.material.opacity = 0; this.smoke.push(sp); this.auraExtra.push(sp); }
      this.eyeGlow = [0, 1].map(() => { const sp = makeStripSprite(FXTex.ball, 4, { color: '#9ae0ff', additive: true, depthTest: false }); sp.renderOrder = 8; this.auraExtra.push(sp); return sp; });
      const gg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), psxMat({ map: FXTex.shadow, transparent: true, unlit: true, additive: true, tint: '#1a48ff', opacity: 0.8, depthWrite: false }));
      gg.rotation.x = -Math.PI / 2; gg.renderOrder = 1; this.groundGlow = gg; this.auraExtra.push(gg);
    }
  }
  reset(x, facing) {
    this.x = x; this.y = 0; this.vx = 0; this.vy = 0; this.push = 0;
    this.facing = facing; this.hp = this.maxHp; this.redHp = this.maxHp;
    this.stun = 0; this.stunCool = 0;
    this.state = 'idle'; this.sf = 0; this.blendN = 0; this.Pfrom.set(stanceBase(this.style));
    this.move = null; this.mf = 0; this.hitUsed = 0; this.hitConfirm = 0; this.whiffed = false;
    this.hitstop = 0; this.stunT = 0; this.hitLvl = 'mid';
    this.juggle = 0; this.airAttacked = false; this.jumpDir = 0;
    this.parryHi = 0; this.parryLo = 0; this.parryAir = 0; this.parryLock = 0; this.redWin = 0;
    this.prevFx = 0; this.prevY = 0;
    this.buffer = null; this.combo = 0; this.comboDmg = 0;
    this.invuln = 0; this.throwInv = 0; this.armorUsed = 0;
    this.throwData = null; this.grabbedBy = null; this.cine = false;
    this.dashTap = { f: -99, d: 0 }; this.lastNeutral = 0;
    this.flash = 0; this.flashCol = [1, 1, 1];
    this.visible = true; this.counterReady = false; this.ko = false;
    this.lastChain = null; this.modernAssist = 0;
    this.superFreeze = 0; this.yRot = 0; this.zRot = 0; this.spinX = 0;
    this.hist.length = 0; this.presses.length = 0;
    this.landLag = 0; this.knock = null; this.meterFlash = 0;
    this.stats_parries = 0;
    this.taunts = 0; this.tauntLen = 0; this.tauntV = 0;
  }
  get opp() { return this.B.fighters[1 - this.slot]; }
  get grounded() { return this.y <= 0.0001 && this.vy <= 0; }
  get airborne() { return !this.grounded || this.state === 'jump' || this.state === 'air'; }

  /* ------------------------------------------------------------ input */
  dirOf(inp) { const fx = inp.x * this.facing; return 5 + fx + 3 * inp.y; }
  readInput(inp, frame) {
    const d = this.dirOf(inp);
    const last = this.hist[this.hist.length - 1];
    if (!last || last.d !== d) { this.hist.push({ d, f: frame }); if (this.hist.length > 48) this.hist.shift(); }
    for (const b of BUTTONS) if (inp.press[b]) this.presses.push({ b, f: frame });
    while (this.presses.length && frame - this.presses[0].f > 6) this.presses.shift();
    this.inp = inp; this.frame = frame;
    // forward / down taps open parry windows (3rd-strike style)
    const fx = inp.x * this.facing;
    if (this.parryLock > 0) this.parryLock--;
    const tapF = fx === 1 && this.prevFx !== 1 && inp.y >= 0, tapD = inp.y === -1 && this.prevY !== -1 && fx >= 0;
    if (this.parryLock === 0) {
      const inBlock = this.state === 'block';
      if (tapF) { if (this.airborne && this.state === 'jump') this.parryAir = AIR_PARRY_WIN; else if (STATES_ACTIONABLE[this.state] || (this.state === 'attack' && this.mf < 2)) this.parryHi = PARRY_WIN; else if (inBlock) { this.parryHi = RED_PARRY_WIN; this.redWin = RED_PARRY_WIN; } }
      if (tapD && !this.airborne) { if (STATES_ACTIONABLE[this.state]) this.parryLo = PARRY_WIN; else if (inBlock) { this.parryLo = RED_PARRY_WIN; this.redWin = RED_PARRY_WIN; } }
    }
    // dash detection: 6,5,6 or 4,5,4 within 12 frames
    if (fx !== 0 && this.prevFx === 0 && inp.y === 0) {
      if (this.dashTap.d === fx && frame - this.dashTap.f < 12) { this.dashReq = fx; this.dashTap.f = -99; }
      else this.dashTap = { f: frame, d: fx };
    }
    this.prevFx = fx; this.prevY = inp.y;
  }
  tickParry() {
    const hadWin = this.parryHi > 0 || this.parryLo > 0 || this.parryAir > 0;
    if (this.parryHi > 0) this.parryHi--; if (this.parryLo > 0) this.parryLo--; if (this.parryAir > 0) this.parryAir--; if (this.redWin > 0) this.redWin--;
    if (hadWin && !this.parryHi && !this.parryLo && !this.parryAir) this.parryLock = PARRY_LOCK - PARRY_WIN;
  }
  /** motion match: seq steps backward through history within window; last dir must be recent */
  motion(code) {
    const M = MOTIONS[code]; if (!M) return false;
    const seq = M.seq, h = this.hist, now = this.frame;
    let idx = seq.length - 1, lastF = -1;
    for (let i = h.length - 1; i >= 0; i--) {
      const e = h[i];
      const endF = i === h.length - 1 ? now : h[i + 1].f;   // when this direction was let go
      if (now - endF > M.win + 4) break;
      const lenient = idx === 0 && seq.length === 3 && seq[0][0] === 2 && (e.d === 1 || e.d === 3);
      if (seq[idx].includes(e.d) || lenient) {
        if (lastF < 0) lastF = i === h.length - 1 ? now : h[i + 1].f;   // frame the final direction was released (or now)
        idx--;
        if (idx < 0) return now - lastF <= 10;
      } else if (idx === seq.length - 1 && i < h.length - 3) return false;
    }
    return false;
  }
  pressedSet() { const s = {}; for (const p of this.presses) if (this.frame - p.f <= 2) s[p.b] = true; return s; }
  pressedNow() { const s = {}; let any = false; for (const b of BUTTONS) if (this.inp.press[b]) { s[b] = true; any = true; } return any ? s : null; }

  /** Decide a command from inputs this frame. Returns {type, ...} or null. */
  parseCommand() {
    const now = this.pressedNow();
    if (this.inp.cmd) { const c = this.inp.cmd; this.inp.cmd = null; return c; }   // AI direct command
    if (!now) return null;
    const recent = this.pressedSet(), kit = this.kit;
    const P = ['LP', 'MP', 'HP'].filter(b => recent[b]), K = ['LK', 'MK', 'HK'].filter(b => recent[b]);
    const nowP = ['LP', 'MP', 'HP'].filter(b => now[b]), nowK = ['LK', 'MK', 'HK'].filter(b => now[b]);
    const strOf = b => b[0];
    const fx = this.inp.x * this.facing, d = this.dirOf(this.inp);
    // ---- SP button (modern shortcut, works in both schemes)
    if (now.SP || (recent.SP && (nowP.length || nowK.length))) {
      if (recent.HP && recent.HK && kit.ultimate && this.meter >= 300) return { type: 'ult' };
      if ((recent.HP || recent.HK) && recent.SP && P.length + K.length === 1) {
        if (recent.HK && kit.ultimate && this.meter >= 300) return { type: 'ult' };
        if (kit.super && this.meter >= 100) return { type: 'super' };
      }
      const key = d === 6 ? 'F' : d === 4 ? 'B' : (d === 1 || d === 2 || d === 3) ? 'D' : 'N';
      let sp = kit.specials.find(s => s.modern === key) || kit.specials.find(s => s.modern === 'N') || kit.specials[0];
      if (this.airborne) sp = kit.specials.find(s => SPECIALS[s.id] && SPECIALS[s.id].airOnly) || null;
      if (!sp) return null;
      let str = 'M';
      if (P.length + K.length >= 2 && this.meter >= 50) str = 'EX';
      else if (recent.LP || recent.LK) str = 'L'; else if (recent.HP || recent.HK) str = 'H';
      return { type: 'special', id: sp.id, str, assisted: true };
    }
    // ---- classic motions
    if ((nowP.length || nowK.length) && this.motion('236236')) {
      if (nowK.length && kit.ultimate && this.meter >= 300) return { type: 'ult' };
      if (nowP.length && kit.super && this.meter >= 100) return { type: 'super' };
      if (nowK.length && kit.super && this.meter >= 100 && this.meter < 300) return { type: 'super' };
    }
    if ((nowP.length || nowK.length) && this.motion('214214') && kit.ultimate && this.meter >= 300) return { type: 'ult' };
    const order = ['63214', '41236', '623', '421', '236', '214'];
    for (const mo of order) {
      for (const s of kit.specials) {
        const mm = /^(\d+)([PK])$/.exec(s.input || ''); if (!mm || mm[1] !== mo) continue;
        const btns = mm[2] === 'P' ? nowP : nowK, all = mm[2] === 'P' ? P : K;
        if (!btns.length) continue;
        const def = SPECIALS[s.id]; if (!def) continue;
        if (!!def.airOnly !== !!this.airborne) continue;
        if (!this.motion(mo)) continue;
        const str = all.length >= 2 && this.meter >= 50 ? 'EX' : strOf(btns[btns.length - 1]);
        return { type: 'special', id: s.id, str };
      }
    }
    // ---- taunt (HP+HK together, or the taunt key / pad SELECT which presses both)
    if (!this.airborne && recent.HP && recent.HK && (now.HP || now.HK) && !recent.SP) return { type: 'taunt', v: d === 6 || d === 9 ? 1 : d === 4 || d === 7 ? 2 : d <= 3 ? 3 : 0 };
    // ---- throw (LP+LK)
    if (!this.airborne && recent.LP && recent.LK && (now.LP || now.LK)) return { type: 'throw', back: fx === -1 };
    // ---- command normals
    if (!this.airborne) for (const c of kit.cmd) {
      const mm = /^(\d)(\w\w)$/.exec(c.input || ''); if (!mm) continue;
      if (+mm[1] === d && now[mm[2]]) return { type: 'normal', id: c.id, btn: mm[2], cmd: true };
    }
    // ---- normals (heaviest button pressed wins)
    const order2 = ['HK', 'HP', 'MK', 'MP', 'LK', 'LP'];
    for (const b of order2) if (now[b]) {
      const pre = this.airborne ? 'j' : (this.inp.y === -1 ? 'c' : '');
      return { type: 'normal', id: kit.normals[pre + b], btn: b, posture: pre };
    }
    return null;
  }

  /* ------------------------------------------------------------ state helpers */
  setState(s, keepBlend = false) {
    if (!keepBlend) { this.Pfrom.set(this.P); this.blendN = s === 'attack' ? 2 : (s === 'hit' || s === 'block' ? 1 : 5); }
    this.state = s; this.sf = 0;
  }
  moveClip(m) {
    const k = m.id + ':' + (m.strength || '') + ':' + m.anim + m.posture;
    let c = this.clipCache.get(k);
    if (!c) { c = buildAttackClip(m.anim, this.style, m, this.D); this.clipCache.set(k, c); }
    return c;
  }
  startMove(m, info = {}) {
    this.moveSerial = (this.moveSerial || 0) + 1;
    this.move = m; this.mf = 0; this.hitUsed = 0; this.hitConfirm = 0; this.whiffed = true; this.armorUsed = 0;
    this.moveInfo = info; this.projSpawned = 0; this.counterReady = false; this.cineStarted = false;
    this.setState('attack');
    this.clip = this.moveClip(m);
    if (m.kind === 'normal' && m.posture !== 'air') { this.vx = 0; }
    if (m.kind === 'special' || m.kind === 'super' || m.kind === 'ultimate') { SFX.play('whoosh', { lvl: 1 }); }
    else SFX.play('whoosh', { lvl: m.str === 'H' ? 2 : m.str === 'M' ? 1 : 0 });
    if (m.posture === 'air') this.airAttacked = true;
    if (m.kind !== 'normal') this.meter = Math.min(METER_MAX, this.meter + 3);
    if (info.assisted) this.dmgMul = 0.85; else this.dmgMul = 1;
  }
  doCommand(c) {
    const kit = this.kit;
    if (c.type === 'normal') {
      let m = NORMALS[c.id]; if (!m) return false;
      if (m.posture === 'air' && (!this.airborne || this.airAttacked)) return false;
      if (m.posture !== 'air' && this.airborne) return false;
      this.lastChain = c.btn;
      this.startMove(m, { btn: c.btn });
      return true;
    }
    if (c.type === 'special') {
      const base = SPECIALS[c.id]; if (!base) return false;
      if (!!base.airOnly !== this.airborne) return false;
      if (c.str === 'EX') { if (this.meter < 50) c.str = 'H'; else { this.meter -= 50; this.B.onMeterSpend(this, 50); } }
      const m = resolveMove(SPECIALS, c.id, c.str);
      this.startMove(m, { assisted: c.assisted, ex: c.str === 'EX' });
      if (c.str === 'EX') { this.flash = 6; this.flashCol = [0.9, 0.8, 0.2]; SFX.play('gauge'); }
      return true;
    }
    if (c.type === 'super') {
      if (!kit.super || this.meter < 100 || this.airborne) return false;
      const m = resolveMove(SUPERS, kit.super, 'S'); this.meter -= 100; this.B.onMeterSpend(this, 100);
      this.startMove(m, {}); this.B.superFlash(this, m, false);
      return true;
    }
    if (c.type === 'ult') {
      if (!kit.ultimate || this.meter < 300 || this.airborne) return false;
      const m = resolveMove(ULTIMATES, kit.ultimate, 'U'); this.meter -= 300; this.B.onMeterSpend(this, 300);
      this.startMove(m, {}); this.B.superFlash(this, m, true);
      return true;
    }
    if (c.type === 'throw') {
      this.startMove(THROW_MOVE, { back: c.back }); return true;
    }
    if (c.type === 'taunt') {
      if (this.airborne) return false;
      this.startTaunt(c.v | 0); return true;
    }
    return false;
  }
  /** can the current attack be canceled into command c? */
  canCancelInto(c) {
    const m = this.move; if (!m || !this.hitConfirm) return false;
    const late = this.mf > m.startup + m.active + 10;
    if (late) return false;
    if (m.kind === 'normal') {
      if (c.type === 'super' || c.type === 'ult') return this.kit.superCancel !== false;
      if (c.type === 'special') return !!this.kit.sc[this.lastChain];
      if (c.type === 'normal') {
        const ch = this.kit.chains[this.lastChain] || [];
        if (!ch.includes(c.btn)) return false;
        const n = NORMALS[c.id]; if (!n || n.posture === 'air') return false;
        if (c.btn === this.lastChain && !m.rapid) return false;
        return true;
      }
      return false;
    }
    if (m.kind === 'special') return (c.type === 'super' || c.type === 'ult') && this.kit.superCancel !== false;
    if (m.kind === 'super') return c.type === 'ult';
    return false;
  }

  /* ------------------------------------------------------------ per-frame update */
  update(inp) {
    if (this.superFreeze > 0) { this.superFreeze--; return; }
    if (this.hitstop > 0) { this.hitstop--; this.tickParry(); this.bufferCommand(); return; }
    if (this.cine) { return; }
    this.sf++;
    this.tickParry();
    if (this.invuln > 0) this.invuln--;
    if (this.throwInv > 0) this.throwInv--;
    if (this.stunCool > 0) this.stunCool--; else this.stun = Math.max(0, this.stun - 2);
    if (this.flash > 0) this.flash--;
    if (this.B.inputLocked || this.ko) this.inp = new InputFrame();
    inp = this.inp;
    // command parse + buffering
    const cmd = this.B.inputLocked ? null : this.parseCommand();
    if (cmd) this.buffer = { c: cmd, age: 0 };
    if (this.buffer) {
      if (this.tryCommand(this.buffer.c)) this.buffer = null;
      else if (++this.buffer.age > 7) this.buffer = null;
    }
    const st = this.state;
    const fn = this['st_' + st];
    if (fn) fn.call(this, inp);
    this.physics();
  }
  bufferCommand() { if (this.B.inputLocked) return; const c = this.parseCommand(); if (c) this.buffer = { c, age: 0 }; }
  tryCommand(c) {
    const st = this.state;
    if (STATES_ACTIONABLE[st] || (st === 'land' && this.sf > 2 && this.landLag <= 0) || (st === 'dashF' && this.sf > 10) || (st === 'getup' && this.sf >= this.getupLen)) {
      if (c.type === 'normal' && this.airborne) return false;
      if ((c.type === 'throw' || c.type === 'taunt') && !this.grounded) return false;
      this.faceOpp();
      return this.doCommand(c);
    }
    if (st === 'jump' && this.sf > 3) {
      if (c.type === 'normal' && !this.airAttacked) { const n = NORMALS[c.id]; if (n && n.posture === 'air') return this.doCommand(c); }
      if (c.type === 'special' && SPECIALS[c.id] && SPECIALS[c.id].airOnly && !this.airAttacked) { this.airAttacked = true; return this.doCommand(c); }
      return false;
    }
    // 2-frame leniency: plinked buttons upgrade a just-started move into a throw / EX / special
    if (st === 'attack' && this.mf <= 2 && this.move && !this.hitConfirm && ((c.type === 'throw' || c.type === 'taunt') && this.move.kind === 'normal' || c.type === 'special' && (this.move.kind === 'normal' || (c.str === 'EX' && this.move.id === c.id && this.move.strength !== 'EX')))) {
      return this.doCommand(c);
    }
    if (st === 'attack' && this.canCancelInto(c)) {
      if (c.type === 'normal' && c.posture === 'j') return false;
      this.B.onCancel(this);
      return this.doCommand(c);
    }
    return false;
  }
  faceOpp() {
    const o = this.opp; if (!o) return;
    const f = o.x >= this.x ? 1 : -1;
    if (Math.abs(o.x - this.x) > 0.02 && f !== this.facing) { this.facing = f; this.hist.length = 0; }
  }

  /* ------------------------------------------------------------ states */
  st_idle(inp) { this.neutral(inp); }
  st_walkF(inp) { this.neutral(inp); }
  st_walkB(inp) { this.neutral(inp); }
  st_crouch(inp) { this.neutral(inp); }
  neutral(inp) {
    this.faceOpp();
    this.vx = 0;
    if (this.dashReq) {
      const d = this.dashReq; this.dashReq = 0;
      this.setState(d > 0 ? 'dashF' : 'dashB'); SFX.play('dash'); this.B.fx.dust(this.x, 0, -d * this.facing, 1);
      return;
    }
    if (inp.y === 1) { this.jumpDir = inp.x * this.facing; this.setState('prejump'); return; }
    const fx = inp.x * this.facing;
    if (inp.y === -1) { if (this.state !== 'crouch') this.setState('crouch'); return; }
    if (fx === 1) { if (this.state !== 'walkF') this.setState('walkF', true); this.vx = this.stats.walkF * this.facing; }
    else if (fx === -1) { if (this.state !== 'walkB') this.setState('walkB', true); this.vx = -this.stats.walkB * this.facing; }
    else if (this.state !== 'idle') this.setState('idle');
    if (this.state === 'walkF' || this.state === 'walkB') { this.walkT = (this.walkT || 0) + 1; if (this.walkT % 18 === 0) SFX.play('step'); }
  }
  st_prejump(inp) {
    if (this.sf === 1) { this.jumpDir = inp.x * this.facing || this.jumpDir; }
    if (this.sf >= 4) {
      this.vy = this.stats.jvy; this.vx = this.jumpDir * this.stats.jvx * this.facing; this.y = 0.001;
      this.airAttacked = false; this.flipDir = this.jumpDir;
      this.setState('jump'); SFX.play('jump'); this.B.fx.dust(this.x, 0, 0, 0.7);
      this.throwInv = 0;
    }
  }
  st_jump() { /* physics handles; land in physics() */ }
  st_land() { if (this.sf >= 4 + (this.landLag || 0)) { this.landLag = 0; this.setState('idle'); } }
  st_dashF() {
    const n = this.stats.dashF, t = this.sf / n;
    this.vx = this.stats.dashFv * this.facing * (t < 0.7 ? 1 : (1 - t) / 0.3);
    if (this.sf >= n) { this.vx = 0; this.setState('idle'); }
  }
  st_dashB() {
    const n = this.stats.dashB, t = this.sf / n;
    this.vx = -this.stats.dashBv * this.facing * (t < 0.7 ? 1 : (1 - t) / 0.3);
    if (this.sf < 8) this.invuln = Math.max(this.invuln, 0); // backdash: throw invulnerable early
    if (this.sf < 6) this.throwInv = 2;
    if (this.sf >= n) { this.vx = 0; this.setState('idle'); }
  }
  st_block() {
    this.vx = this.push; this.push *= 0.82;
    if (this.sf >= this.stunT) { this.setState(this.blockLow ? 'crouch' : 'idle'); }
  }
  st_hit() {
    this.vx = this.push; this.push *= 0.82;
    if (this.sf >= this.stunT) {
      this.B.comboEnd(this);
      if (this.stun >= this.maxHp * 0.4 && !this.ko) { this.setState('dizzy'); this.dizzyT = 150; this.B.fx.pop('STUNNED!', this.x, 2.1, { color: '#ffd23a', len: 50, big: true }); SFX.play('bell'); return; }
      this.setState(this.hitCrouch ? 'crouch' : 'idle');
    }
  }
  st_parry() {
    this.vx = 0;
    if (this.sf >= 2) { this.setState(this.airborne ? 'jump' : (this.parryLow ? 'crouch' : 'idle')); }
  }
  st_air() { /* juggle/launch: physics handles landing */ this.spinX += this.knock && this.knock.spin ? this.knock.spin : 0; }
  st_down() {
    this.vx *= 0.8;
    const len = this.knock && this.knock.hard ? 44 : 30;
    if (this.ko) return;
    const quick = this.inp && BUTTONS.some(b => this.inp.press[b]) && this.sf > 8 && this.knock && !this.knock.hard;
    if (this.sf >= len || quick) { this.setState('getup'); this.getupLen = 22; this.invuln = 24; this.throwInv = 30; }
  }
  st_getup() { this.vx = 0; if (this.sf >= this.getupLen) { this.setState('idle'); this.invuln = 0; this.combo = 0; this.juggle = 0; } }
  st_dizzy(inp) {
    this.vx = 0;
    // mash to recover faster
    if (inp && (BUTTONS.some(b => inp.press[b]) || inp.x !== this.prevMashX)) this.dizzyT -= 3;
    this.prevMashX = inp ? inp.x : 0;
    if (--this.dizzyT <= 0) { this.setState('idle'); this.stun = 0; }
    if (this.sf % 20 === 0) this.B.fx.burst(this.x, this.y + 2.0 * this.S, '#ffd23a', 3, 0.01);
  }
  st_throw() { /* driven by combat throw resolver */ }
  st_thrown() { }
  st_win() { this.vx = 0; }
  st_lose() { this.vx = 0; }
  st_intro() { this.vx = 0; }
  /** Taunt: a style-specific animation and a line in a speech bubble. You can be hit out of it
   *  (as a counter hit); finishing it builds a little meter, less for each taunt in the round. */
  startTaunt(v = 0) {
    this.move = null; this.vx = 0; this.taunts++;
    this.tauntV = clamp(v | 0, 0, 3);   // neutral, forward, back or down: which of the style's four taunts
    this.tauntLen = tauntLen(this.style, this.tauntV);
    this.tauntIdx = (this.B.frame + this.slot * 7 + this.taunts * 3 + this.tauntV * 5) | 0;   // deterministic: lockstep peers agree
    this.setState('taunt');
    SFX.play('whoosh', { lvl: 0 });
  }
  st_taunt() {
    this.vx = 0;
    const len = this.tauntLen || 60;
    if (this.sf === 10) {
      const lines = tauntLines(this.def), line = lines[this.tauntIdx % lines.length];
      if (this.B.speech) this.B.speech(this, line, len + 30);
      SFX.play('cheer', { v: 0.45 });
    }
    if (this.sf === Math.round(len * 0.75)) {
      const gain = [24, 12, 6][this.taunts - 1] || 0;
      if (gain) { this.meter = Math.min(METER_MAX, this.meter + gain); this.meterFlash = 10; }
    }
    if (this.sf >= len) this.setState('idle');
  }
  st_attack(inp) {
    const m = this.move;
    this.mf++;
    const f = this.mf;
    // movement behaviors
    switch (m.beh) {
      case 'rising':
        if (f === m.startup) { this.vy = m.rise.vy; this.vx = m.rise.vx * this.facing; this.y = 0.001; }
        break;
      case 'spin':
        if (f >= m.startup && f < m.startup + m.active) { this.vx = m.spin.vx * this.facing; if (m.spin.y) { this.y = approach(this.y, m.spin.y, 0.06); this.vy = 0; this.floating = true; } }
        else { this.vx *= 0.7; this.floating = false; }
        break;
      case 'rush': {
        const r = m.rush, to = m.rushTo || r.to;
        if (f >= r.from && f <= to && !(r.stopOnHit && this.hitConfirm)) this.vx = r.vx * this.facing;
        else this.vx *= 0.6;
        if (this.hitConfirm && r.stopOnHit) this.vx = 0;
        break;
      }
      case 'dive':
        if (f === m.startup) { this.vx = m.dive.vx * this.facing; this.vy = m.dive.vy; this.diving = true; }
        break;
      case 'leap':
        if (f === m.startup - 18) { this.vy = m.leap.vy; this.vx = m.leap.vx * this.facing; this.y = 0.001; }
        break;
      case 'teleport':
        if (f === m.startup) { this.B.teleport(this, m.tele.where); }
        break;
      case 'counter':
        this.counterReady = f >= m.counter.window[0] && f <= m.counter.window[1];
        break;
      default:
        if (m.mv) for (const [fr, vx] of m.mv) if (f === fr) this.vx = vx * this.facing;
        if (m.kind === 'normal' && m.posture !== 'air' && !m.mv) this.vx = this.push, this.push *= 0.8;
    }
    if ((m.beh === 'projectile' || m.beh === 'pillar') && f === m.proj.f) this.B.spawnProjectile(this, m.proj, m);
    if (m.beh === 'rain' && f >= m.startup && f < m.startup + m.active && (f - m.startup) % Math.floor(m.active / m.proj.count) === 0) this.B.spawnRain(this, m.proj, m);
    if (m.beh === 'cmdgrab' && f >= m.startup && f < m.startup + m.active) this.B.tryCmdGrab(this, m);
    if (m.id === 'throw' && f >= m.startup && f < m.startup + m.active) this.B.tryThrow(this, this.moveInfo.back);
    // end of move
    const airMove = m.posture === 'air' || m.beh === 'rising' || m.beh === 'dive' || m.beh === 'leap' || (m.beh === 'spin' && m.spin.y > 0);
    if (m.beh === 'dive' || m.beh === 'leap' || m.beh === 'rising') {
      if (f > m.startup + 2 && this.grounded) { this.landFromMove(); return; }
      if (m.beh === 'dive' && f > m.total + 40) { this.landFromMove(); return; }
      if (m.beh !== 'dive' && f >= m.total && this.airborne) { /* keep falling in recovery pose */ this.mf = m.total - 1; }
      return;
    }
    if (f >= m.total) {
      this.floating = false;
      if (m.posture === 'air') { if (this.airborne) { this.setState('jump', true); this.sf = 20; this.move = null; return; } }
      if (this.airborne && m.beh === 'spin') { this.setState('jump', true); this.sf = 20; this.move = null; return; }
      this.move = null;
      this.setState(m.posture === 'crouch' && inp.y === -1 ? 'crouch' : 'idle');
    }
  }
  landFromMove() {
    const m = this.move;
    if (m && m.beh === 'leap') { this.B.leapLand(this, m); }
    this.diving = false; this.move = null; this.vx = 0; this.vy = 0; this.y = 0;
    this.landLag = m && m.beh === 'rising' ? m.recovery : (m && m.recovery) || 4;
    this.setState('land'); SFX.play('land'); this.B.fx.dust(this.x, 0, 0, 0.8);
  }

  /* ------------------------------------------------------------ physics */
  physics() {
    const st = this.state;
    const g = this.stats.grav * (st === 'air' ? 1.05 : 1);
    const air = st === 'jump' || st === 'air' || (st === 'attack' && (this.y > 0 || this.vy > 0) && !this.floating) || (st === 'parry' && this.y > 0) || (st === 'thrown' && false);
    if (st === 'throw' || st === 'thrown' || st === 'cine') return;
    if (air) {
      this.vy -= g; this.y += this.vy; this.x += this.vx;
      if (this.y <= 0 && this.vy < 0) {
        this.y = 0; this.vy = 0;
        if (st === 'jump' || st === 'parry') { this.vx = 0; this.setState('land'); this.landLag = 0; SFX.play('land'); this.B.fx.dust(this.x, 0, 0, 0.6); }
        else if (st === 'air') this.airLand();
        else if (st === 'attack') { if (this.move && this.move.posture === 'air') { this.move = null; this.landLag = 3; this.setState('land'); } else this.landFromMove(); }
      }
    } else {
      this.x += this.vx;
      if (st !== 'attack' || !this.floating) this.y = Math.max(0, this.y - 0.05);
    }
    this.x = clamp(this.x, -STAGE_HALF, STAGE_HALF);
  }
  airLand() {
    const k = this.knock || {};
    this.spinX = 0;
    if (k.reset && !this.ko) { this.setState('land'); this.landLag = 2; this.vx = 0; SFX.play('land'); this.B.fx.dust(this.x, 0, 0, 0.7); this.combo = 0; this.B.comboEnd(this); this.juggle = 0; return; }
    if (!k.bounced && (k.hard || this.ko) && Math.abs(this.vx) > 0.01) { k.bounced = true; this.vy = 0.06; this.y = 0.001; this.vx *= 0.5; SFX.play('fall'); this.B.fx.dust(this.x, 0, 0, 1.4); this.B.shake(4); return; }
    this.vx *= 0.3; this.setState('down'); SFX.play('fall'); this.B.fx.dust(this.x, 0, 0, 1.2); this.B.comboEnd(this);
    this.juggle = 0;
    if (this.ko) this.B.onKODown(this);
  }

  /* ------------------------------------------------------------ boxes (world space) */
  hurtboxes() {
    const S = this.S, x = this.x, y = this.y, st = this.state, out = [];
    if (st === 'down' || st === 'thrown' || (st === 'getup') || this.ko && st !== 'air') return out;
    const m = this.move;
    if (st === 'crouch' || (st === 'attack' && m && m.posture === 'crouch') || (st === 'hit' && this.hitCrouch) || (st === 'block' && this.blockLow) || (st === 'parry' && this.parryLow)) {
      out.push([x - this.facing * 0.04 * S, y + 0.55 * S, 0.62 * S, 1.1 * S]);
    } else if (this.airborne || st === 'air') {
      out.push([x, y + 0.95 * S, 0.5 * S, 1.2 * S]);
    } else if (m && m.lowProfile && this.mf >= m.startup - 2) {
      out.push([x, y + 0.35 * S, 0.9 * S, 0.6 * S]);
    } else {
      out.push([x - this.facing * 0.03 * S, y + 0.72 * S, 0.5 * S, 1.44 * S]);
      out.push([x + this.facing * 0.05 * S, y + 1.58 * S, 0.3 * S, 0.34 * S]);
    }
    // extended limb hurtbox while attacking (whiff punish)
    if (st === 'attack' && m && m.hits && m.kind === 'normal') {
      const h = m.hits[0];
      if (this.mf >= m.startup - 1 && this.mf <= m.startup + m.active + Math.floor(m.recovery * 0.5)) out.push(this.boxWorld(h.box, m, 0.85));
    }
    return out;
  }
  boxWorld(box, m, k = 1) {
    const S = this.S;
    const airRel = m && (m.posture === 'air' || m.beh === 'dive');
    const cy = airRel ? this.y + this.D.hipY * S + box[1] * S : this.y + box[1] * S;
    return [this.x + this.facing * box[0] * S, cy, box[2] * S * k, box[3] * S * k];
  }
  activeHits() {
    if (this.state !== 'attack' || !this.move || !this.move.hits) return null;
    const m = this.move, f = this.mf, out = [];
    for (let i = 0; i < m.hits.length; i++) {
      const h = m.hits[i];
      if (h.onLand) continue;
      if (this.hitUsed & (1 << i)) continue;
      if (f >= h.s && f <= h.e) out.push([i, h]);
    }
    return out;
  }
  pushbox() { const S = this.S; return [this.x, this.y + 0.7 * S, (this.state === 'down' ? 0.7 : 0.42) * S * (this.D.m * 0.2 + 0.8), 1.4 * S]; }
  isInvuln(h) {
    if (this.invuln > 0) return true;
    const m = this.state === 'attack' && this.move;
    if (m && m.inv && this.mf >= m.inv[0] && this.mf <= m.inv[1]) { if (m.inv[2] === 'upper') return h && h.lvl !== 'low'; return true; }
    if (this.state === 'dashB' && this.sf < 5) return false;
    if (this.state === 'down' || this.state === 'getup' || this.state === 'thrown' || this.state === 'intro') return true;
    if (this.state === 'attack' && m && m.beh === 'teleport' && this.mf >= m.startup - 3 && this.mf <= m.startup + 4) return true;
    return false;
  }

  /* ------------------------------------------------------------ pose */
  computePose(t) {
    const P = this.Pt, st = this.state, S = this.style, D = this.D;
    let yRot = 0, xRot = 0;
    switch (st) {
      case 'idle': poseIdle(P, S, t * 60); break;
      case 'walkF': poseWalk(P, S, this.walkT || this.sf, 1); break;
      case 'walkB': poseWalk(P, S, this.walkT || this.sf, -1); break;
      case 'crouch': P.set(genPose('crouch', S, D)); { const b = Math.sin(t * 3) * 1.5; Pose.add(P, 'chest', b, 0, 0); } break;
      case 'prejump': P.set(genPose('prejump', S, D)); break;
      case 'jump': {
        const vy = this.vy;
        if (vy > 0.07) P.set(genPose('jumpUp', S, D));
        else if (vy > -0.06) P.set(genPose('jumpTuck', S, D));
        else Pose.lerp(P, genPose('jumpTuck', S, D), genPose('jumpFall', S, D), clamp((-vy - 0.06) / 0.06, 0, 1));
        if (STYLES[S].jumpFlip && this.flipDir) { const air = 2 * this.stats.jvy / this.stats.grav; xRot = -clamp(this.sf / air, 0, 1) * 360 * this.flipDir; }
        break;
      }
      case 'land': P.set(genPose('land', S, D)); break;
      case 'dashF': P.set(genPose('dashF', S, D)); break;
      case 'dashB': P.set(genPose('dashB', S, D)); break;
      case 'block': P.set(genPose(this.blockLow ? 'blockLow' : 'block', S, D)); break;
      case 'parry': P.set(genPose(this.airborne ? 'parryAir' : this.parryLow ? 'parryLow' : 'parryHigh', S, D)); break;
      case 'hit': {
        const name = this.hitCrouch ? 'hitCrouch' : this.hitLvl === 'high' ? 'hitHigh' : 'hitMid';
        const k = this.sf < 3 ? 1 : clamp(1 - (this.sf - this.stunT * 0.6) / (this.stunT * 0.4), 0, 1);
        Pose.lerp(P, this.hitCrouch ? genPose('crouch', S, D) : stanceBase(S), genPose(name, S, D), k);
        break;
      }
      case 'air': P.set(genPose('airHit', S, D)); xRot = this.spinX; break;
      case 'down': P.set(genPose('lie', S, D)); break;
      case 'getup': { const k = this.sf / this.getupLen; if (k < 0.5) Pose.lerp(P, genPose('lie', S, D), genPose('sit', S, D), k * 2); else Pose.lerp(P, genPose('sit', S, D), stanceBase(S), (k - 0.5) * 2); break; }
      case 'dizzy': P.set(genPose('dizzy', S, D)); Pose.add(P, 'chest', 0, Math.sin(t * 3) * 10, Math.sin(t * 2) * 6); Pose.root(P, Math.sin(t * 2) * 0.04, 0, 0); break;
      case 'thrown': case 'grabbed': P.set(genPose(this.throwPose || 'thrown', S, D)); xRot = this.throwRot || 0; break;
      case 'throw': {
        const td = this.throwData; const anims = td ? td.script.atk : ['throwGrab', 'throwGrab'];
        const f = td ? td.f : 0, hitF = td ? td.script.hit : 10;
        const id = f < hitF * 0.5 ? anims[0] : anims[1];
        const m = { startup: 4, active: 30, total: 60, posture: 'stand' };
        evalClip(this.moveClip(Object.assign({ id: '_t' + id, anim: id, strength: '' }, m)), Math.min(8, f + 4), P);
        if (td && td.script.jump) Pose.root(P, 0, 0, 0);
        break;
      }
      case 'attack': {
        const m = this.move;
        if (m) {
          evalClip(this.clip, this.mf, P);
          if (this.clip.proc) this.clip.proc(P, this.mf, m);
          if (m.posture === 'air' || m.beh === 'dive') Pose.root(P, 0, 0.12, 0);
          if (m.beh === 'rising' && m.anim === 'flipKick') { /* proc handles flip */ }
        } else P.set(stanceBase(S));
        break;
      }
      case 'win': P.set(Pose.from(WIN_POSES[S][0], stanceBase(S))); { const b = Math.sin(t * 2); Pose.add(P, 'chest', b * 2, 0, 0); } break;
      case 'lose': P.set(genPose('lie', S, D)); break;
      case 'intro': P.set(Pose.from(INTRO_POSES[S][0], stanceBase(S))); break;
      case 'taunt': poseTaunt(P, S, this.sf, this.tauntLen || 60, this.tauntV || 0); break;
      case 'cine': if (this.cinePose) P.set(this.cinePose); else P.set(stanceBase(S)); xRot = this.cineRot || 0; break;
      default: P.set(stanceBase(S));
    }
    // blend from previous state's pose
    if (this.blendN > 0 && this.sf < this.blendN) Pose.lerp(this.P, this.Pfrom, P, (this.sf + 1) / (this.blendN + 1));
    else this.P.set(P);
    this.xRot = xRot;
  }
  render(t) {
    this.computePose(t);
    const P = this.P;
    solveLegIK(P, this.D);
    this.fm.applyPose(P);
    const h = this.holder;
    h.position.set(this.x, this.y, this.slot === 0 ? 0.02 : -0.02);
    h.scale.x = this.facing;
    // whole-body tumble (flips, juggle spins, throws)
    const r = this.fm.root;
    if (this.xRot) {
      // rotate around body centre: pivot by offsetting the inner root
      const c = this.D.hipY * this.S * 0.9;
      r.rotation.set(0, YAW, 0); r.position.set(0, 0, 0);
      h.rotation.z = -this.xRot * DEG * this.facing; h.position.y += c; r.position.y = -c;
      if (this.state === 'air' || this.state === 'thrown' || this.state === 'cine') { r.rotation.y = Math.PI / 2; }
    } else { h.rotation.z = 0; r.position.set(0, 0, 0); r.rotation.set(0, YAW, 0); }
    h.visible = this.visible;
    // hit flash
    let fl = 0;
    if (this.flash > 0) fl = this.flash / 8;
    const fc = this.flashCol;
    this.fm.setFlash(fc[0] * fl, fc[1] * fl, fc[2] * fl);
    // dmg repaint
    h.updateMatrixWorld(true);
    const headW = this._hw || (this._hw = new THREE.Vector3());
    this.fm.J.head.getWorldPosition(headW);
    updateDangles(this.fm, headW);
    // shadow
    const sh = this.shadow;
    sh.position.set(this.x, 0.012, 0.05);
    const sk = clamp(1 - this.y / 3, 0.35, 1) * this.S * (this.state === 'down' ? 1.6 : 1);
    sh.scale.set(sk, sk, 1); sh.material.uniforms.uOpacity.value = 0.5 * clamp(1 - this.y / 3, 0.3, 1);
    // aura
    const auraOn = this.auraAlways || this.auraT > 0 || this.meter >= 300;
    if (this.auraT > 0) this.auraT--;
    const chest = this._cw || (this._cw = new THREE.Vector3());
    this.fm.J.chest.getWorldPosition(chest);
    if (this.auraKind === 'abyss') { this.updateAbyssAura(t, chest); return; }
    for (let i = 0; i < this.aura.length; i++) {
      const s = this.aura[i];
      const a = auraOn ? (this.auraAlways ? 0.5 : (this.auraT > 0 ? 0.75 : 0.3)) : 0;
      s.material.opacity = a * (0.6 + 0.4 * Math.sin(t * 7 + i * 2));
      s.visible = a > 0 && this.visible;
      const ang = t * 2 + i * TAU / this.aura.length;
      s.position.set(chest.x + Math.cos(ang) * 0.32 * this.S, chest.y - 0.5 * this.S + ((t * 1.3 + i * 0.37) % 1) * 1.1 * this.S, chest.z + Math.sin(ang) * 0.2);
      const sc = (0.55 + 0.25 * Math.sin(t * 5 + i)) * this.S;
      s.scale.set(sc * 0.6, sc * 1.3, 1);
      s.setFrame((t * 14 + i) % 4);
    }
  }
  updateAbyssAura(t, chest) {
    const S = this.S, vis = this.visible, hot = this.auraT > 0 || this.meter >= 300 ? 1.35 : 1;
    // flames: each one is born at the feet, climbs the body and dies above the head, leaning back like it's caught in a current
    for (let i = 0; i < this.aura.length; i++) {
      const s = this.aura[i], n = this.aura.length;
      const p = (t * 0.55 + i / n + Math.sin(i * 7.3) * 0.13) % 1;
      const ang = t * 1.4 + i * TAU / n;
      const r = (0.36 - p * 0.14) * S;
      s.position.set(chest.x + Math.cos(ang) * r - this.facing * p * 0.18 * S, this.y + (0.05 + p * 2.05) * S, chest.z + Math.sin(ang) * r * 0.7);
      const life = Math.sin(p * Math.PI);
      s.material.opacity = Math.min(1, 0.62 * life * hot * (0.75 + 0.25 * Math.sin(t * 11 + i * 3)));
      const sc = (0.26 + life * 0.3) * S * (i < 3 ? 1.15 : 0.85) * hot;
      s.scale.set(sc * 0.65, sc * 1.5, 1); s.setFrame((t * 13 + i) % 4); s.visible = vis;
    }
    for (let i = 0; i < this.smoke.length; i++) { // black smoke: slower, wider, drifting up and back off the shoulders
      const s = this.smoke[i], p = (t * 0.22 + i / this.smoke.length) % 1, ang = i * 2.1 + t * 0.5;
      s.position.set(chest.x + Math.cos(ang) * 0.3 * S - this.facing * p * 0.5 * S, this.y + (0.9 + p * 1.9) * S, chest.z - 0.12 + Math.sin(ang) * 0.15);
      s.material.opacity = 0.5 * Math.sin(p * Math.PI); s.material.rotation = Math.sin(t + i) * 0.4;
      const sc = (0.4 + p * 0.6) * S; s.scale.set(sc * 0.9, sc * 1.2, 1); s.setFrame((t * 6 + i) % 4); s.visible = vis;
    }
    // eyes: two small cold lights that blink on a slow pulse, set just in front of the face
    const hd = this._hw || (this._hw = new THREE.Vector3()); this.fm.J.head.getWorldPosition(hd);
    const ry = this.fm.root.rotation.y, fx = Math.sin(ry) * this.facing, fz = Math.cos(ry);
    const pulse = 0.75 + 0.25 * Math.sin(t * 3.1);
    this.eyeGlow.forEach((s, i) => {
      const side = i ? 1 : -1;
      s.position.set(hd.x + fx * 0.11 * S + fz * side * 0.035 * S, hd.y + 0.035 * S, hd.z + fz * 0.11 * S - fx * side * 0.035 * S + 0.02);
      s.scale.setScalar(0.11 * S * pulse); s.material.opacity = 0.9; s.setFrame((t * 20 + i) % 4); s.visible = vis && this.state !== 'down';
    });
    if (this._kg === undefined) this._kg = this.fm.root.getObjectByName('kyoGlow') || null;   // the 狂 on his back breathes with the aura
    if (this._kg) this._kg.material.uniforms.uOpacity.value = (0.62 + 0.22 * Math.sin(t * 2.4)) * hot;
    const g = this.groundGlow; g.position.set(this.x, 0.016, 0.05); g.scale.set(S * (1 + 0.08 * Math.sin(t * 2.2)), S, 1); g.visible = vis;
    g.material.uniforms.uOpacity.value = 0.55 * hot * clamp(1 - this.y / 2.5, 0.2, 1);
  }
  updateDamageLevel() {
    const r = this.hp / this.maxHp;
    let lvl = this.dmgBase;
    if (r < 0.65) lvl = Math.max(lvl, 1);
    if (r < 0.3) lvl = Math.max(lvl, this.dmgBase >= 2 ? 3 : 2);
    if (this.hp <= 0) lvl = Math.max(lvl, 2);
    if (lvl !== this.dmgLevel) { this.dmgLevel = lvl; this.fm.repaint(lvl); }
  }
  addToScene(scene) { scene.add(this.holder); scene.add(this.shadow); for (const s of this.aura) scene.add(s); for (const s of this.auraExtra) scene.add(s); }
  removeFromScene(scene) { scene.remove(this.holder); scene.remove(this.shadow); for (const s of this.aura) scene.remove(s); for (const s of this.auraExtra) scene.remove(s); }
  dispose() {
    this.fm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.fm.tex.dispose(); this.fm.mat.dispose(); this.fm.omat.dispose();
    this.shadow.geometry.dispose(); this.shadow.material.dispose();
    for (const s of this.aura) { s.material.map.dispose(); s.material.dispose(); }
    for (const s of this.auraExtra) { if (s.material.map) s.material.map.dispose(); s.material.dispose(); if (s.geometry && !s.isSprite) s.geometry.dispose(); }
  }
}

/* universal throw as a pseudo-move */
const THROW_MOVE = finalizeMove({ id: 'throw', name: 'Throw', kind: 'throw', anim: 'throwGrab', startup: 5, active: 2, recovery: 20, posture: 'stand' });

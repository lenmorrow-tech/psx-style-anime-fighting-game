/* =============================================================================
   14_ai.js : CPU opponents. The AI reads the match through a perception
   delay (reaction time), then produces ordinary InputFrames: holds for
   movement / guard, button presses, parry taps, and direct special/super
   commands (equivalent to a clean motion input). Eight difficulty levels plus
   an aggressive boss personality.
   ========================================================================== */

const AI_LEVELS = [
  // react, block, parry, antiAir, confirm, aggro, poke, mistake
  [32, 0.12, 0.00, 0.05, 0.00, 0.30, 0.25, 0.35],
  [26, 0.25, 0.00, 0.15, 0.15, 0.35, 0.30, 0.25],
  [21, 0.40, 0.02, 0.28, 0.30, 0.40, 0.35, 0.18],
  [17, 0.55, 0.05, 0.42, 0.50, 0.45, 0.40, 0.12],
  [14, 0.68, 0.08, 0.55, 0.65, 0.50, 0.45, 0.08],
  [11, 0.78, 0.13, 0.68, 0.80, 0.55, 0.50, 0.05],
  [8, 0.87, 0.20, 0.80, 0.92, 0.60, 0.55, 0.03],
  [6, 0.94, 0.28, 0.90, 1.00, 0.65, 0.60, 0.01],
];

class AIController {
  constructor(f, battle, level = 4, o = {}) {
    this.f = f; this.B = battle; this.boss = !!o.boss; this.enabled = true;
    this.setLevel(level);
    this.mem = [];         // perceived snapshots of the opponent
    this.plan = 'idle'; this.planT = 0; this.cool = 0;
    this.hx = 0; this.hy = 0;
    this.rng = RNG(hashStr(f.def.id) + level * 31);
    this.route = null; this.routeI = 0;
    this.parryTap = 0;
    this.kitInfo = this.analyzeKit();
  }
  setLevel(l) {
    this.level = clamp(l | 0, 1, 8);
    const L = AI_LEVELS[(this.boss ? Math.max(this.level, 7) : this.level) - 1];
    this.p = { react: L[0], block: L[1], parry: L[2], aa: L[3], confirm: L[4], aggro: this.boss ? 0.85 : L[5], poke: L[6], mistake: L[7] };
  }
  analyzeKit() {
    const k = this.f.kit, info = { proj: null, aa: null, rush: null, grab: null, air: null, tele: null, other: [], rushes: [], projs: [] };
    for (const s of k.specials) {
      const d = SPECIALS[s.id]; if (!d) continue;
      // every fireball and every ground rush/spin/multi/leap goes in a pool, so extra specials get used too
      if (d.beh === 'projectile') info.projs.push(s.id);
      else if ((d.beh === 'rush' || d.beh === 'spin' || d.beh === 'multi' || d.beh === 'leap') && !d.airOnly && !d.antiAir) info.rushes.push(s.id);
      if (d.beh === 'projectile' && !info.proj) info.proj = s.id;
      else if (d.antiAir && !info.aa) info.aa = s.id;
      else if (d.beh === 'cmdgrab' && !info.grab) info.grab = s.id;
      else if (d.airOnly && !info.air) info.air = s.id;
      else if (d.beh === 'teleport' && !info.tele) info.tele = s.id;
      else if ((d.beh === 'rush' || d.beh === 'spin' || d.beh === 'multi' || d.beh === 'leap') && !info.rush) info.rush = s.id;
      else info.other.push(s.id);
    }
    info.ender = info.rush || info.aa || info.other[0] || info.proj;
    return info;
  }
  pickFrom(list, fallback) { return list && list.length ? list[(this.rng() * list.length) | 0] : fallback; }
  snapshot(o) {
    return { x: o.x, y: o.y, vx: o.vx, vy: o.vy, state: o.state, move: o.move, mf: o.mf, airborne: o.airborne, facing: o.facing, hitConfirm: o.hitConfirm };
  }
  sample() {
    const inp = new InputFrame();
    const f = this.f, o = f.opp, B = this.B;
    this.mem.push(this.snapshot(o)); if (this.mem.length > 60) this.mem.shift();
    if (!this.enabled || B.inputLocked || !o) return inp;
    const per = this.mem[Math.max(0, this.mem.length - 1 - this.p.react)];
    const fwd = o.x >= f.x ? 1 : -1, dist = Math.abs(o.x - f.x);
    const r = this.rng;
    if (this.cool > 0) this.cool--;
    inp.x = this.hx; inp.y = this.hy;
    const press = b => { inp.press[b] = true; inp.held[b] = true; };
    const cmd = c => { inp.cmd = c; };
    const myState = f.state;
    // ---------------------------------------------------- combos / confirms (own attack)
    if (myState === 'attack' && f.move) {
      const m = f.move;
      if (f.hitConfirm && this.route && this.routeI < this.route.length && f.mf >= m.startup + 1) {
        if (r() < this.p.confirm + 0.1) {
          const step = this.route[this.routeI++];
          this.doStep(step, inp, fwd);
        } else this.route = null;
      }
      if (f.hitConfirm && m.kind === 'special' && f.meter >= 100 && f.kit.super && r() < this.p.confirm * (this.boss ? 0.6 : 0.25) && f.mf > m.startup) cmd({ type: 'super' });
      return inp;
    }
    if (myState === 'down' || myState === 'getup') {
      // wake-up reversal
      if (myState === 'getup' && f.sf >= f.getupLen - 2 && this.kitInfo.aa && dist < 1.6 && r() < this.p.aa * 0.35) cmd({ type: 'special', id: this.kitInfo.aa, str: f.meter >= 50 && r() < 0.5 ? 'EX' : 'H' });
      this.hx = -fwd; this.hy = r() < 0.5 ? -1 : 0; inp.x = this.hx; inp.y = this.hy;
      return inp;
    }
    if (myState === 'dizzy') { inp.x = (B.frame >> 2) % 2 ? 1 : -1; if (B.frame % 4 === 0) press('LP'); return inp; }
    // ---------------------------------------------------- taunt a knocked-down opponent from a safe distance
    if (o.state !== 'down' && o.state !== 'getup') this.tauntRoll = null;
    else if (this.tauntRoll == null && STATES_ACTIONABLE[myState] && dist > 1.9 && !o.ko) {
      this.tauntRoll = r();
      if (this.tauntRoll < (this.boss ? 0.45 : 0.12 + this.p.aggro * 0.18) && f.taunts < 3) { cmd({ type: 'taunt', v: (r() * 4) | 0 }); this.hx = 0; this.hy = 0; return inp; }
    }
    // ---------------------------------------------------- defense
    const threat = per.state === 'attack' && per.move && per.mf <= per.move.startup + per.move.active + 2 && dist < 2.8;
    const projNear = B.projectiles.find(p => p.owner === o && (p.rain ? Math.abs(p.x - f.x) < 1 : (Math.sign(f.x - p.x) === Math.sign(p.vx || o.facing) && Math.abs(p.x - f.x) < 2.6)));
    const canAct = STATES_ACTIONABLE[myState] || myState === 'block' || myState === 'land';
    if (canAct && (threat || projNear)) {
      const m = per.move;
      const lvl = (m && ((m.hits && m.hits[0] && m.hits[0].lvl) || m.lvl)) || 'mid';
      // parry attempt timed off perceived startup
      if (threat && m && r() < this.p.parry * 0.25 && !this.parryTap) {
        const hs = m.hits && m.hits[0] ? m.hits[0].s : m.startup;   // first active frame
        // the read happens on (delayed) perception, the tap is timed on the real move (a 'guess')
        if (hs && o.move === m && o.mf >= hs - 4 && o.mf <= hs - 1) {
          this.parryTap = 1;
          if (lvl === 'low') { inp.x = 0; inp.y = -1; f.prevY = 0; } else { inp.x = fwd; inp.y = 0; f.prevFx = 0; }
          this.hx = 0; this.hy = 0; return inp;
        }
      }
      if (projNear && !threat && this.kitInfo.proj && dist > 2.5 && r() < 0.04 + this.p.aggro * 0.04) { cmd({ type: 'special', id: this.pickFrom(this.kitInfo.projs, this.kitInfo.proj), str: 'M' }); return inp; }
      if (projNear && !threat && r() < 0.025 * this.level) { this.hx = fwd; this.hy = 1; this.planT = 30; this.plan = 'jumpIn'; inp.x = fwd; inp.y = 1; return inp; }
      if (!this.wasThreat) { this.blockRoll = r(); this.wasThreat = true; }
      if (this.blockRoll < this.p.block) {
        this.hx = -fwd;
        this.hy = lvl === 'low' ? -1 : (lvl === 'overhead' || lvl === 'air' || (m && m.posture === 'air')) ? 0 : (r() < 0.5 ? -1 : this.hy);
        if (this.level <= 2 && r() < 0.3) this.hy = r() < 0.5 ? -1 : 0;
        inp.x = this.hx; inp.y = this.hy; return inp;
      }
    } else { this.parryTap = 0; this.wasThreat = false; }
    if (!STATES_ACTIONABLE[myState] && myState !== 'land' && myState !== 'jump') { return inp; }
    // ---------------------------------------------------- jump-in air attack
    if (myState === 'jump') {
      if (!f.airAttacked && f.vy < 0.02 && dist < 1.6 && o.grounded) press(r() < 0.5 ? 'HK' : 'HP');
      else if (!f.airAttacked && this.kitInfo.air && f.vy < 0 && dist < 2.4 && r() < 0.06) cmd({ type: 'special', id: this.kitInfo.air, str: 'M' });
      return inp;
    }
    // ---------------------------------------------------- anti-air
    if (per.state === 'jump' && per.y > 0.35 && ((dist < 2.6 && Math.sign(per.vx) === -fwd) || dist < 1.7)) {
      if (!this.aaRolled) { this.aaRolled = true; this.aaRoll = r(); }
      if (this.aaRoll < this.p.aa && per.y < 1.9) {
        if (this.kitInfo.aa && dist < 1.8) { cmd({ type: 'special', id: this.kitInfo.aa, str: f.meter >= 150 && r() < 0.3 ? 'EX' : 'H' }); this.route = null; return inp; }
        inp.y = -1; press('HP'); return inp;
      }
      if (this.aaRoll < this.p.aa + 0.2) { this.hx = -fwd; this.hy = 0; inp.x = this.hx; inp.y = 0; return inp; }
    } else this.aaRolled = false;
    // ---------------------------------------------------- punish whiffs / recovery
    const recovering = per.state === 'attack' && per.move && per.mf > per.move.startup + per.move.active && !per.hitConfirm;
    if ((recovering || per.state === 'land') && dist < 1.5 && r() < this.p.confirm * 0.6 + 0.1) { this.startCombo(inp, fwd, 'punish'); return inp; }
    // ---------------------------------------------------- meter usage
    if (f.meter >= 300 && f.kit.ultimate && dist < 1.4 && r() < (this.boss ? 0.05 : 0.015) * this.level / 4) { cmd({ type: 'ult' }); return inp; }
    if (f.meter >= 100 && f.kit.super && dist < 1.3 && r() < (this.boss ? 0.03 : 0.008) * this.level / 4) { cmd({ type: 'super' }); return inp; }
    // ---------------------------------------------------- neutral planning
    if (--this.planT <= 0 || this.cool === 0 && r() < 0.02) this.choosePlan(dist, fwd);
    this.hy = 0;
    switch (this.plan) {
      case 'walkF': this.hx = fwd; break;
      case 'walkB': this.hx = -fwd; break;
      case 'crouch': this.hx = 0; this.hy = -1; break;
      case 'crouchBlock': this.hx = -fwd; this.hy = -1; break;
      case 'idle': this.hx = 0; break;
      case 'dashF': inp.x = fwd; this.hx = 0; if (this.planT % 6 === 5) f.dashReq = 1; break;
      case 'jumpIn': this.hx = fwd; this.hy = 1; break;
      case 'jumpBack': this.hx = -fwd; this.hy = 1; break;
      case 'attack':
        if (this.cool <= 0 && dist < 1.25) { this.startCombo(inp, fwd, 'pressure'); this.planT = 0; }
        else this.hx = fwd;
        break;
      case 'poke':
        if (this.cool <= 0 && dist < 2.0 && dist > 0.9) { const c = r() < 0.5; if (c) inp.y = -1; press(c ? 'MK' : (r() < 0.5 ? 'MP' : 'HK')); this.cool = 30; this.planT = 0; }
        else this.hx = dist > 1.6 ? fwd : -fwd;
        break;
      case 'fireball':
        if (this.kitInfo.proj && this.cool <= 0) { cmd({ type: 'special', id: this.pickFrom(this.kitInfo.projs, this.kitInfo.proj), str: r() < 0.3 ? 'L' : r() < 0.7 ? 'M' : 'H' }); this.cool = 45; }
        this.planT = 0; break;
      case 'throw':
        if (dist < 0.85 && this.cool <= 0) { if (this.kitInfo.grab && r() < 0.6) cmd({ type: 'special', id: this.kitInfo.grab, str: f.meter >= 50 && r() < 0.3 ? 'EX' : 'M' }); else cmd({ type: 'throw', back: r() < 0.3 }); this.cool = 40; this.planT = 0; }
        else this.hx = fwd;
        break;
      case 'special':
        if (this.cool <= 0) { const id = this.pickFrom(this.kitInfo.rushes, null) || this.kitInfo.tele || this.kitInfo.ender; if (id && SPECIALS[id] && !SPECIALS[id].airOnly) cmd({ type: 'special', id, str: f.meter >= 100 && r() < 0.3 ? 'EX' : ['L', 'M', 'H'][(r() * 3) | 0] }); this.cool = 60; }
        this.planT = 0; break;
      case 'taunt': this.hx = 0; break;
    }
    if (this.plan !== 'dashF') inp.x = this.hx;
    inp.y = this.hy;
    // random mistakes on low levels
    if (r() < this.p.mistake * 0.02) { press(pick(['LP', 'MK', 'HP'])); }
    return inp;
  }
  choosePlan(dist, fwd) {
    const r = this.rng, f = this.f, p = this.p, info = this.kitInfo;
    const opts = [];
    const add = (name, w, t) => opts.push([name, w, t]);
    const grappler = f.style === 'grappler';
    if (dist > 3.0) {
      add('walkF', 2 + p.aggro * 3, 30); add('dashF', p.aggro * 2, 18);
      if (info.proj) add('fireball', 2.5 - p.aggro, 10);
      add('jumpIn', 0.4 + p.aggro * 0.5, 40); add('idle', 1 - p.aggro * 0.5, 20);
      if (info.tele && this.boss) add('special', 0.8, 10);
    } else if (dist > 1.3) {
      add('walkF', 1 + p.aggro * 2 + (grappler ? 1.5 : 0), 24); add('walkB', 1.2 - p.aggro, 20); add('poke', 1.5 + p.poke * 2, 20);
      if (info.proj) add('fireball', 1.2 - p.aggro * 0.5, 10);
      add('jumpIn', 0.5 + p.aggro * 0.6, 40); add('dashF', p.aggro * 1.2, 18); add('crouchBlock', 0.8, 25);
      if (info.rush) add('special', 0.3 + p.aggro * 0.5, 10);
    } else {
      add('attack', 1.5 + p.aggro * 3, 20); add('throw', 0.6 + (grappler ? 2.2 : 0) + p.aggro * 0.4, 16);
      add('crouchBlock', 1.2 - p.aggro * 0.5, 20); add('walkB', 0.5, 15); add('jumpBack', 0.15, 40);
      if (info.rush) add('special', 0.3, 10);
    }
    if (this.f.hp < this.f.maxHp * 0.2 && !this.boss) add('crouchBlock', 1, 30);
    let tot = 0; for (const o of opts) tot += o[1];
    let x = r() * tot;
    for (const o of opts) { x -= o[1]; if (x <= 0) { this.plan = o[0]; this.planT = Math.round(o[2] * (0.6 + r() * 0.8)); return; } }
    this.plan = 'idle'; this.planT = 20;
  }
  /** Begin a combo route; subsequent steps are fed on hit-confirm. */
  startCombo(inp, fwd, why) {
    const r = this.rng, f = this.f, info = this.kitInfo;
    // enders: the main one, or any fast rush/spin/multi special in the kit, so newer moves show up in combos too
    const quick = info.rushes.filter(id => SPECIALS[id].beh !== 'leap' && SPECIALS[id].startup <= 14);
    const endId = quick.length && r() < 0.5 ? quick[(r() * quick.length) | 0] : info.ender;
    const ender = endId ? { sp: endId } : null;
    const superEnd = f.meter >= 100 && f.kit.super && r() < (this.boss ? 0.6 : 0.25) ? { sup: true } : null;
    const routes = [
      [{ b: 'LK', c: true }, { b: 'LK', c: true }, { b: 'MK', c: true }, ender],
      [{ b: 'LP' }, { b: 'MP' }, { b: 'HP' }],
      [{ b: 'MP' }, ender],
      [{ b: 'MK', c: true }, ender],
      [{ b: 'LP', c: true }, { b: 'LP', c: true }, ender],
      [{ b: 'HP' }, ender],
    ];
    let route = why === 'punish' ? (r() < 0.5 ? routes[2] : routes[5]) : routes[(r() * routes.length) | 0];
    route = route.filter(Boolean);
    if (superEnd && route.length && route[route.length - 1].sp) route = route.concat([superEnd]);
    this.route = route; this.routeI = 1;
    this.doStep(route[0], inp, fwd);
    this.cool = 24;
  }
  doStep(step, inp, fwd) {
    if (!step) return;
    if (step.sup) { inp.cmd = { type: 'super' }; return; }
    if (step.sp) {
      const d = SPECIALS[step.sp];
      if (d && !d.airOnly) inp.cmd = { type: 'special', id: step.sp, str: this.f.meter >= 100 && this.rng() < 0.25 ? 'EX' : (this.rng() < 0.5 ? 'M' : 'H') };
      return;
    }
    if (step.c) { inp.y = -1; this.hy = -1; } else { inp.y = 0; this.hy = 0; }
    inp.x = 0; this.hx = 0;
    inp.press[step.b] = true; inp.held[step.b] = true;
  }
}

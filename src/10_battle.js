/* =============================================================================
   10_battle.js : a match. Owns the scene, stage, both fighters, projectiles,
   effects, camera, round flow (intro / round call / fight / KO / time),
   super-flash freezes and the training-mode harness.
   Combat resolution is mixed in from 11_combat.js, HUD from 12_hud.js and the
   cinematic ultimates from 13_cine.js.
   ========================================================================== */

/* ---------------------------------------------------------------- effects */
class FX {
  constructor(scene) { this.scene = scene; this.list = []; this.pops = []; }
  sprite(tex, frames, o) {
    const s = makeStripSprite(tex, frames, o);
    this.scene.add(s); return s;
  }
  spark(type, x, y, scale = 1, o = {}) {
    const tex = FXTex[type] || FXTex.hitL;
    const s = this.sprite(tex, 4, { depthTest: false, additive: false, color: o.color });
    s.position.set(x, y, 0.6); s.scale.set(scale, scale, 1); s.material.rotation = o.rot != null ? o.rot : Math.random() * TAU; s.renderOrder = 10;
    this.list.push({ s, f: 0, len: o.len || 10, frames: 4, kind: 'spark' });
    // radiating impact streaks for heavy hits
    if (o.streaks) for (let i = 0; i < o.streaks; i++) {
      const st = this.sprite(FXTex.streak, 1, { depthTest: false, color: o.streakCol || '#ffffff' });
      const a = (i / o.streaks) * TAU + Math.random() * 0.4;
      st.position.set(x, y, 0.62); st.material.rotation = a; st.scale.set(0.9 * scale, 0.06 * scale, 1); st.renderOrder = 11;
      this.list.push({ s: st, f: 0, len: 8, frames: 1, kind: 'streak', a, x, y, d: 0.25 * scale });
    }
  }
  dust(x, y, dir = 0, scale = 1) {
    for (let i = 0; i < 2; i++) {
      const s = this.sprite(FXTex.dust, 4, { depthTest: true });
      const k = (0.5 + Math.random() * 0.3) * scale;
      s.position.set(x + (i ? 0.15 : -0.15) * scale, y + 0.12 * scale, 0.3); s.scale.set(k, k, 1);
      this.list.push({ s, f: 0, len: 18, frames: 4, kind: 'dust', vx: (dir || (i ? 1 : -1)) * 0.012 * (0.5 + Math.random()), vy: 0.004 });
    }
  }
  ring(x, y, color, scale = 1.4) {
    const s = this.sprite(FXTex.parry, 4, { depthTest: false, color, additive: false });
    s.position.set(x, y, 0.65); s.scale.set(scale, scale, 1); s.renderOrder = 12;
    this.list.push({ s, f: 0, len: 14, frames: 4, kind: 'spark' });
  }
  burst(x, y, color, n = 10, speed = 0.05) {
    for (let i = 0; i < n; i++) {
      const s = this.sprite(FXTex.ball, 4, { depthTest: false, additive: true, color });
      const a = Math.random() * TAU, v = speed * (0.4 + Math.random());
      s.position.set(x, y, 0.5); const k = 0.08 + Math.random() * 0.1; s.scale.set(k, k, 1);
      this.list.push({ s, f: 0, len: 20 + Math.random() * 14, frames: 4, kind: 'part', vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.002 });
    }
  }
  /** comic onomatopoeia rendered on the HUD layer */
  pop(text, x, y, o = {}) { this.pops.push(Object.assign({ text, x, y, f: 0, len: 40 }, o)); }
  update() {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]; e.f++;
      const t = e.f / e.len;
      if (e.frames > 1) e.s.setFrame(t * e.frames);
      if (e.kind === 'dust' || e.kind === 'part') { e.s.position.x += e.vx; e.s.position.y += e.vy; if (e.g) e.vy -= e.g; e.s.material.opacity = 1 - t; }
      if (e.kind === 'streak') { const d = e.d * (0.4 + t * 1.6); e.s.position.set(e.x + Math.cos(e.a) * d, e.y + Math.sin(e.a) * d, 0.62); e.s.material.opacity = 1 - t; }
      if (e.f >= e.len) { this.scene.remove(e.s); e.s.material.map.dispose(); e.s.material.dispose(); this.list.splice(i, 1); }
    }
    for (let i = this.pops.length - 1; i >= 0; i--) { if (++this.pops[i].f >= this.pops[i].len) this.pops.splice(i, 1); }
  }
  clear() { for (const e of this.list) { this.scene.remove(e.s); e.s.material.map.dispose(); e.s.material.dispose(); } this.list.length = 0; this.pops.length = 0; }
}

/* ---------------------------------------------------------------- battle */
class Battle {
  constructor(cfg) {
    this.cfg = cfg;
    this.mode = cfg.mode || 'versus';
    this.training = this.mode === 'training';
    this.scene = new THREE.Scene();
    this.stageId = cfg.stage || 'alley';
    this.stage = buildStage(this.stageId);
    this.scene.add(this.stage.group);
    applyStageLight(STAGES[this.stageId]);
    this.cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 150);
    this.camPos = new THREE.Vector3(0, 1.6, 7); this.camLook = new THREE.Vector3(0, 1.1, 0);
    this.fx = new FX(this.scene);
    this.projectiles = [];
    this.frame = 0; this.t = 0;
    this.bubbles = [null, null];   // taunt speech bubbles, one per fighter
    this.fighters = [];
    for (let i = 0; i < 2; i++) {
      const pc = cfg['p' + (i + 1)];
      const look = fighterLook(pc.def, pc.costume || 0, pc.palette || 0);
      const f = new Fighter(this, i, pc.def, look, { modern: pc.modern, seed: 3 + i * 7 + (pc.palette || 0), hpMul: pc.hpMul || 1 });
      f.look = look; f.cfg = pc; f.isCPU = !!pc.cpu;
      f.portraitKey = pc.def.id + ':' + (pc.costume || 0) + ':' + (pc.palette || 0);
      f.addToScene(this.scene);
      this.fighters.push(f);
    }
    const [a, b] = this.fighters;
    for (const f of this.fighters) {
      if (f.cfg.cpu) f.controller = new AIController(f, this, f.cfg.level || Options.difficulty, { boss: !!f.def.boss || f.cfg.bossAI, training: this.training });
      else f.controller = new HumanController(f.slot, !a.cfg.cpu !== !b.cfg.cpu ? true : false);
    }
    if (this.training) this.trainingInit();
    this.roundsToWin = cfg.rounds || Options.roundsToWin;
    this.timerMax = cfg.timer != null ? cfg.timer : Options.timer;
    this.round = 0;
    this.shakeAmt = 0; this.freeze = 0; this.slow = 0; this.superFx = null; this.cine = null; this.cutin = null;
    this.announce = null; this.announceQueue = [];
    this.inputLocked = true;
    this.paused = false;
    this.result = null;
    this.hud = new HUD(this);
    this.stats = { hits: [0, 0], parries: [0, 0], maxCombo: [0, 0], supers: [0, 0] };
    // everything the simulation rolls comes from one seeded stream, so two machines fed the same inputs stay in step (online)
    this.rng = RNG(cfg.seed != null ? cfg.seed >>> 0 : (Math.random() * 4294967296) >>> 0);
    this.frame0q = (this.rng() * 3) | 0;
    Music.play(cfg.music || STAGES[this.stageId].music || 'hayato');
    this.startMatch();
  }
  dispose() {
    this.fx.clear();
    for (const p of this.projectiles) this.removeProj(p);
    for (const f of this.fighters) { f.removeFromScene(this.scene); f.dispose(); }
    this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
    PSXU.uDarken.value = 0;
  }

  /* -------------------------------------------------------------- flow */
  startMatch() {
    this.phase = 'intro'; this.pf = 0;
    this.placeFighters();
    for (const f of this.fighters) { const pc = f.slot ? this.cfg.p2 : this.cfg.p1; f.setState('intro'); f.roundsWon = 0; f.dmgBase = 0; f.meter = this.training ? 300 : pc.startMeter || 0; f.updateDamageLevel(); }
    this.fightFrames = 0;
    if (this.training) { this.phase = 'fight'; this.inputLocked = false; this.timer = 99; this.fighters.forEach(f => f.setState('idle')); }
  }
  placeFighters() {
    const [a, b] = this.fighters;
    a.reset(-1.45, 1); b.reset(1.45, -1);
    for (const f of this.fighters) resetDangles(f.fm);
    this.timer = this.timerMax; this.timerSub = 0;
    this.projectiles.forEach(p => this.removeProj(p)); this.projectiles.length = 0;
    this.camPos.set(0, 1.6, 7.2);
    // run modes (survival, team) carry health from the last fight into the first round of this one
    if (this.round <= 1) for (const f of this.fighters) { const pc = f.slot ? this.cfg.p2 : this.cfg.p1; if (pc.startHp != null) f.hp = clamp(Math.round(pc.startHp), 1, f.maxHp); }
  }
  nextRound() {
    this.round++;
    this.placeFighters();
    for (const f of this.fighters) { f.setState('idle'); f.updateDamageLevel(); }
    this.bubbles = [null, null];
    this.phase = 'call'; this.pf = 0; this.inputLocked = true;
  }
  /** a fighter's speech bubble (taunt lines); cosmetic only */
  speech(f, text, len = 90) { this.bubbles[f.slot] = { text, f: 0, len }; }
  tickBubbles() {
    for (let i = 0; i < 2; i++) {
      const b = this.bubbles[i], fi = this.fighters[i]; if (!b) continue;
      if (fi && (fi.state === 'hit' || fi.state === 'air' || fi.state === 'down' || fi.state === 'thrown' || fi.ko) && b.f < b.len - 8) b.f = b.len - 8;   // a hit cuts them off
      if (++b.f >= b.len) this.bubbles[i] = null;
    }
  }
  say(text, big = true, o = {}) {
    this.announce = Object.assign({ text, f: 0, len: o.len || 70, big, color: o.color }, o);
    if (o.voice !== false) Announcer.say(o.voiceText || text.replace(/[^\w\s!.']/g, ' '), { pitch: o.pitch });
  }
  updateFlow() {
    this.pf++;
    const [a, b] = this.fighters;
    switch (this.phase) {
      case 'intro':
        if (this.pf === 1) { SFX.play('cheer', { v: 0.6 }); this.stage.hype(0.5); }
        if (this.pf === 150 || (!this.cfg.online && this.pf > 30 && MenuInput.ev && MenuInput.ev.any.confirm)) { this.round = 0; this.nextRound(); }
        break;
      case 'call': {
        const n = this.round, final = a.roundsWon === this.roundsToWin - 1 && b.roundsWon === this.roundsToWin - 1;
        if (this.pf === 10) this.say(final ? 'FINAL ROUND' : 'ROUND ' + n, true, { len: 60 });
        if (this.pf === 75) { this.say('FIGHT!', true, { len: 40, color: '#ffd23a' }); SFX.play('bell'); this.stage.hype(1); }
        if (this.pf === 90) { this.phase = 'fight'; this.inputLocked = false; this.pf = 0; }
        break;
      }
      case 'fight':
        this.fightFrames++;
        if (!this.training && this.timerMax > 0 && !this.freeze && !this.cine) {
          if (++this.timerSub >= 60) { this.timerSub = 0; this.timer--; if (this.timer <= 10 && this.timer > 0) SFX.play('tick'); }
          if (this.timer <= 0) { this.timeUp(); }
        }
        break;
      case 'ko':
        if (this.pf > 200 || (this.pf > 90 && this.koDown)) this.roundEnd();
        break;
      case 'timeup':
        if (this.pf > 90) this.roundEnd();
        break;
      case 'roundEnd':
        if (this.pf === 100) {
          const w = this.roundWinner;
          if (w >= 0 && this.fighters[w].roundsWon >= this.roundsToWin) { this.phase = 'matchEnd'; this.pf = 0; }
          else if (w < 0 && a.roundsWon >= this.roundsToWin && b.roundsWon >= this.roundsToWin) { this.phase = 'matchEnd'; this.pf = 0; }
        }
        if (this.pf === 150) this.nextRound();
        break;
      case 'matchEnd':
        if (this.pf === 1) {
          const w = a.roundsWon > b.roundsWon ? 0 : b.roundsWon > a.roundsWon ? 1 : -1;
          this.matchWinner = w;
          if (w >= 0) { const wf = this.fighters[w]; this.say(this.winnerText(w), true, { len: 999, voiceText: this.winnerVoice(w), color: wf.def.color }); wf.setState('win'); }
          else this.say('DRAW GAME', true, { len: 999 });
          Music.stop(1.2);
          setTimeout(() => { if (this.phase === 'matchEnd') SFX.play('cheer', { v: 1 }); }, 300);
        }
        if (this.pf > 90 && MenuInput.ev && (MenuInput.ev.any.confirm || MenuInput.ev.any.start || MenuInput.ev.mouse.click) || this.pf > 420) this.finish();
        break;
    }
  }
  winnerText(w) {
    const f = this.fighters[w];
    if (this.cfg.p1.cpu !== this.cfg.p2.cpu) return f.isCPU ? 'YOU LOSE' : 'YOU WIN';
    return f.def.name + ' WINS';
  }
  winnerVoice(w) { const t = this.winnerText(w); return t === 'YOU WIN' ? 'You win!' : t === 'YOU LOSE' ? 'You lose' : this.fighters[w].def.name + ' wins!'; }
  finish() {
    if (this.result) return;
    const [a, b] = this.fighters;
    this.result = { winner: this.matchWinner, stats: this.stats, perfect: this.perfect, hp: [a.hp, b.hp], maxHp: [a.maxHp, b.maxHp], meter: [a.meter, b.meter], fightFrames: this.fightFrames };
    if (this.cfg.onEnd) this.cfg.onEnd(this.result);
  }
  koTriggered(loser) {
    if (this.phase !== 'fight') return;
    this.phase = 'ko'; this.pf = 0; this.koDown = false; this.inputLocked = true;
    this.slow = 70; R.flashWhite = 0.9;
    this.say('K.O.', true, { len: 110, color: '#ff3a3a', pitch: 0.4 });
    SFX.play('ko'); this.shake(14); this.stage.hype(1.5); SFX.play('cheer', { v: 1.2 });
    this.loser = loser;
  }
  onKODown(f) { this.koDown = true; }
  timeUp() {
    this.phase = 'timeup'; this.pf = 0; this.inputLocked = true;
    this.say('TIME', true, { len: 80 });
  }
  roundEnd() {
    const [a, b] = this.fighters;
    let w;
    if (this.phase === 'ko') w = 1 - this.loser.slot;
    else w = a.hp > b.hp ? 0 : b.hp > a.hp ? 1 : -1;
    if (this.phase === 'ko' && a.hp <= 0 && b.hp <= 0) w = -1;
    this.roundWinner = w;
    this.phase = 'roundEnd'; this.pf = 0;
    if (w >= 0) {
      const wf = this.fighters[w], lf = this.fighters[1 - w];
      wf.roundsWon++;
      this.perfect = wf.hp >= wf.maxHp;
      if (wf.state !== 'down') wf.setState('win');
      if (this.perfect) this.say('PERFECT', true, { len: 90, color: '#5affff' });
      // battle damage carries over: loser drops into critical wear, winner keeps light wear
      lf.dmgBase = Math.max(lf.dmgBase, lf.dmgBase >= 2 ? 3 : 2);
      wf.dmgBase = Math.max(wf.dmgBase, wf.hp < wf.maxHp * 0.65 ? 1 : 0, wf.dmgLevel >= 2 ? 1 : 0);
    } else {
      a.roundsWon++; b.roundsWon++;
      this.say('DOUBLE K.O.', true, { len: 90 });
      for (const f of this.fighters) f.dmgBase = Math.max(f.dmgBase, 2);
    }
    for (const f of this.fighters) f.updateDamageLevel();
  }

  /* -------------------------------------------------------------- per frame */
  update() {
    this.frame++;
    if (this.paused) { this.pauseUpdate(); return; }
    if (!this.cfg.online && MenuInput.ev && MenuInput.ev.any.start && !this.result && this.phase !== 'matchEnd') { this.openPause(); return; }
    if (this.slow > 0) { this.slow--; if (this.slow % 3 !== 0) { this.fx.update(); this.updateCamera(); this.stage.update(this.t); return; } }
    this.t += 1 / 60;
    this.updateFlow();
    // inputs
    for (const f of this.fighters) {
      const inp = f.controller ? f.controller.sample() : new InputFrame();
      if (this.training && f.slot === 1) this.trainingDummy(f, inp);
      f.readInput(inp, this.frame);
    }
    if (this.cine) {
      if (this.cine.update()) { this.cine = null; PSXU.uDarken.value = 0; }
    } else if (this.freeze > 0) {
      this.freeze--;
      if (this.superFx) { this.superFx.f++; PSXU.uDarken.value = Math.min(0.7, this.superFx.f * 0.08); }
      if (this.freeze === 0) { this.superFx = null; PSXU.uDarken.value = 0; for (const f of this.fighters) f.fm.mat.uniforms.uDarkenMul.value = 1; }
    } else {
      for (const f of this.fighters) f.update(f.inp);
      this.resolvePush();
      this.updateProjectiles();
      this.resolveHits();
      this.updateThrows();
      this.proximityGuard();
      for (const f of this.fighters) f.updateDamageLevel();
      if (this.training) this.trainingTick();
    }
    if (this.cutin) { if (++this.cutin.f > this.cutin.len) this.cutin = null; }
    if (this.announce && ++this.announce.f > this.announce.len) this.announce = null;
    this.fx.update();
    this.tickBubbles();
    this.stage.update(this.t);
    this.updateCamera();
    if (this.shakeAmt > 0) this.shakeAmt *= 0.86;
    if (R.flashWhite > 0) R.flashWhite = Math.max(0, R.flashWhite - 0.06);
  }
  render(time) {
    for (const f of this.fighters) f.render(this.t);
    this.renderProjectiles();
    this.hud.draw();
    R.frame(this.scene, this.cam, time);
  }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a * 0.012); }
  /** a fingerprint of the simulation, compared between the two machines of an online match */
  stateHash() {
    let h = 2166136261 >>> 0;
    const mix = v => { h = Math.imul(h ^ (v | 0), 16777619) >>> 0; };
    for (const f of this.fighters) { mix(Math.round(f.x * 1000)); mix(Math.round(f.y * 1000)); mix(Math.round(f.hp * 10)); mix(Math.round(f.meter)); mix(f.roundsWon); mix(hashStr(f.state || '')); }
    mix(this.timer || 0); mix(this.round || 0); mix(this.projectiles.length); mix(hashStr(this.phase || ''));
    return h;
  }

  /* -------------------------------------------------------------- camera */
  updateCamera() {
    const [a, b] = this.fighters;
    if (this.cine && this.cine.cam) { const c = this.cine.cam; this.camPos.lerp(c.pos, c.k || 0.25); this.camLook.lerp(c.look, c.k || 0.25); this.cam.fov = lerp(this.cam.fov, c.fov || 30, 0.2); }
    else if (this.superFx) {
      const f = this.superFx.fighter, k = this.superFx.ult ? 1 : 0.7;
      const tp = new THREE.Vector3(f.x + f.facing * 0.9 * k, 1.35 * f.S + f.y, 3.6 + (1 - k) * 1.5), tl = new THREE.Vector3(f.x, 1.25 * f.S + f.y, 0);
      this.camPos.lerp(tp, 0.25); this.camLook.lerp(tl, 0.25); this.cam.fov = lerp(this.cam.fov, 30, 0.2);
    } else if (this.phase === 'intro') {
      const t = this.pf / 150, side = t < 0.5 ? a : b, k = (t % 0.5) * 2;
      const tp = new THREE.Vector3(side.x + side.facing * (1.6 - k * 0.5), 1.4 + k * 0.2, 3.4 + k * 0.6), tl = new THREE.Vector3(side.x, 1.3 * side.S, 0);
      this.camPos.lerp(tp, 0.12); this.camLook.lerp(tl, 0.12); this.cam.fov = 30;
    } else if (this.phase === 'matchEnd' && this.matchWinner >= 0) {
      const w = this.fighters[this.matchWinner];
      const tp = new THREE.Vector3(w.x + w.facing * 1.2, 1.5 * w.S, 3.4), tl = new THREE.Vector3(w.x, 1.3 * w.S, 0);
      this.camPos.lerp(tp, 0.05); this.camLook.lerp(tl, 0.05); this.cam.fov = 30;
    } else {
      const mid = (a.x + b.x) / 2, sep = Math.abs(a.x - b.x);
      const dist = clamp(6.1 + sep * 0.28, 6.2, 7.6);
      const halfW = dist * 0.268 * 16 / 9;
      const lim = Math.max(0, STAGE_HALF + 0.7 - halfW);
      const cx = clamp(mid, -lim, lim);
      const hy = Math.max(a.y, b.y);
      const tp = new THREE.Vector3(cx, 1.62 + hy * 0.35, dist), tl = new THREE.Vector3(cx, 1.12 + hy * 0.4, 0);
      this.camPos.lerp(tp, 0.12); this.camLook.lerp(tl, 0.12); this.cam.fov = lerp(this.cam.fov, 30, 0.1);
    }
    const sx = (Math.random() - 0.5) * this.shakeAmt, sy = (Math.random() - 0.5) * this.shakeAmt;
    this.cam.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.cam.lookAt(this.camLook.x + sx * 0.5, this.camLook.y + sy * 0.5, this.camLook.z);
    this.cam.updateProjectionMatrix();
  }
  /** world -> 640x360 HUD coords */
  toScreen(x, y, z = 0) {
    const v = this._sv || (this._sv = new THREE.Vector3());
    v.set(x, y, z).project(this.cam);
    return [(v.x * 0.5 + 0.5) * UI_W, (-v.y * 0.5 + 0.5) * UI_H];
  }

  /* -------------------------------------------------------------- hooks used by fighters */
  onMeterSpend(f, n) { }
  onCancel(f) { f.flash = 3; f.flashCol = [0.5, 0.5, 0.6]; }
  comboEnd(victim) {
    const att = this.fighters[1 - victim.slot];
    if (victim.combo >= 2) { this.lastCombo = { slot: att.slot, hits: victim.combo, dmg: victim.comboDmg, f: 0 }; }
    victim.combo = 0; victim.comboDmg = 0;
  }
  superFlash(f, m, ult) {
    this.freeze = ult ? 62 : 38;
    this.superFx = { fighter: f, f: 0, ult, move: m };
    this.cutin = { fighter: f, f: 0, len: ult ? 70 : 44, ult, name: m.name };
    f.auraT = ult ? 140 : 70;
    f.fm.mat.uniforms.uDarkenMul.value = 0; f.fm.omat.uniforms.uDarkenMul && (f.fm.omat.uniforms.uDarkenMul.value = 0);
    this.fighters[1 - f.slot].fm.mat.uniforms.uDarkenMul.value = 0.4;
    SFX.play(ult ? 'ultimate' : 'superFlash');
    this.stage.hype(1);
    if (ult) Announcer.say(m.name + '!', { pitch: 0.45, hit: false });
    this.stats.supers[f.slot]++;
  }
  teleport(f, where) {
    const o = f.opp;
    let nx;
    if (where === 'behind') nx = o.x + (o.x >= f.x ? 0.9 : -0.9);
    else if (where === 'back') nx = f.x - f.facing * 2.2;
    else nx = o.x - f.facing * 0.9;
    nx = clamp(nx, -STAGE_HALF, STAGE_HALF);
    this.fx.burst(f.x, 1.1, f.auraCol, 12, 0.04);
    f.x = nx; f.y = 0; SFX.play('teleport');
    this.fx.burst(f.x, 1.1, f.auraCol, 12, 0.04);
    f.faceOpp();
  }
  leapLand(f, m) {
    const h = m.hits.find(x => x.onLand); if (!h) return;
    this.shake(8); this.fx.dust(f.x + f.facing * 0.5, 0, 0, 1.6);
    const box = f.boxWorld(h.box, m);
    const o = f.opp;
    for (const hb of o.hurtboxes()) if (boxHit(box, hb)) { this.applyHit(f, o, h, m, 0); break; }
  }

  /* -------------------------------------------------------------- pause */
  openPause() {
    this.paused = true; this.pauseSel = 0; this.pauseView = 'main'; SFX.play('confirm');
    this.pauseItems = this.training ? ['RESUME', 'DUMMY', 'TRAINING OPTIONS', 'MOVE LIST', 'RESET POSITION', 'QUIT'] : ['RESUME', 'MOVE LIST', 'QUIT'];
  }
  pauseUpdate() {
    const ev = MenuInput.ev; if (!ev) return;
    if (this.pauseView === 'main') {
      const items = this.pauseItems;
      if (ev.any.up) { this.pauseSel = (this.pauseSel + items.length - 1) % items.length; SFX.play('move'); }
      if (ev.any.down) { this.pauseSel = (this.pauseSel + 1) % items.length; SFX.play('move'); }
      const clickIdx = this.hud.pauseHit(ev.mouse);
      if (clickIdx >= 0 && ev.mouse.moved) this.pauseSel = clickIdx;
      if (ev.any.cancel || ev.any.start) { this.paused = false; return; }
      if (ev.any.confirm || (ev.mouse.click && clickIdx >= 0)) {
        const it = items[this.pauseSel]; SFX.play('confirm');
        if (it === 'RESUME') this.paused = false;
        else if (it === 'MOVE LIST') { this.pauseView = 'moves'; this.moveSlot = 0; }
        else if (it === 'DUMMY') { this.pauseView = 'dummy'; this.optSel = 0; }
        else if (it === 'TRAINING OPTIONS') { this.pauseView = 'topts'; this.optSel = 0; }
        else if (it === 'RESET POSITION') { this.trainingReset(); this.paused = false; }
        else if (it === 'QUIT') { this.paused = false; this.result = { quit: true }; if (this.cfg.onEnd) this.cfg.onEnd(this.result); }
      }
    } else if (this.pauseView === 'moves') {
      if (ev.any.left || ev.any.right) { this.moveSlot = 1 - this.moveSlot; SFX.play('move'); }
      if (ev.any.cancel || ev.any.confirm || ev.any.start || ev.mouse.click) { this.pauseView = 'main'; SFX.play('cancel'); }
    } else {
      const list = this.pauseView === 'dummy' ? TRAIN_DUMMY_OPTS : TRAIN_OPTS;
      if (ev.any.up) { this.optSel = (this.optSel + list.length - 1) % list.length; SFX.play('move'); }
      if (ev.any.down) { this.optSel = (this.optSel + 1) % list.length; SFX.play('move'); }
      const o = list[this.optSel];
      const T = this.trainCfg;
      if (ev.any.left || ev.any.right || ev.any.confirm) {
        const d = ev.any.left ? -1 : 1, i = o.vals.indexOf(T[o.key]);
        T[o.key] = o.vals[(i + d + o.vals.length) % o.vals.length]; SFX.play('move');
        if (o.key === 'cpuLevel' && this.fighters[1].controller instanceof AIController) this.fighters[1].controller.setLevel(T.cpuLevel);
        if (o.key === 'dummy') this.trainingDummyChanged();
      }
      if (ev.any.cancel || ev.any.start) { this.pauseView = 'main'; SFX.play('cancel'); }
    }
  }

  /* -------------------------------------------------------------- training */
  trainingInit() {
    this.trainCfg = { dummy: 'stand', block: 'none', parry: 'off', refill: 'on', meter: 'infinite', hitboxes: 'off', frameData: 'on', inputs: 'on', cpuLevel: 4, techThrow: 'off' };
    this.frameInfo = null; this.inputLog = [];
    const p2 = this.fighters[1];
    if (!(p2.controller instanceof AIController)) { /* 2P training: second human controls dummy */ }
    else p2.controller.enabled = false;
  }
  trainingDummyChanged() {
    const p2 = this.fighters[1];
    if (p2.controller instanceof AIController) p2.controller.enabled = this.trainCfg.dummy === 'cpu';
  }
  trainingReset() {
    this.placeFighters();
    for (const f of this.fighters) { f.setState('idle'); f.meter = 300; }
  }
  trainingDummy(f, inp) {
    const T = this.trainCfg, o = f.opp;
    if (T.dummy === 'cpu' || !f.isCPU) return;
    inp.x = 0; inp.y = 0; for (const b of BUTTONS) { inp.press[b] = false; inp.held[b] = false; }
    if (T.dummy === 'crouch') inp.y = -1;
    if (T.dummy === 'jump') inp.y = 1;
    // blocking
    const threat = (o.state === 'attack') || this.projectiles.some(p => p.owner === o);
    const away = (o.x >= f.x ? -1 : 1);
    const comboing = f.state === 'hit' || f.state === 'air';
    if (T.block === 'all' && threat) { inp.x = away; if (o.move && o.move.lvl === 'low' || (o.move && o.move.hits && o.move.hits[0] && o.move.hits[0].lvl === 'low')) inp.y = -1; else if (o.move && (o.move.lvl === 'overhead' || o.move.posture === 'air')) inp.y = 0; }
    if (T.block === 'after first' && threat && (this.trainBlockArm > 0)) { inp.x = away; if (o.move && o.move.hits && o.move.hits[0] && o.move.hits[0].lvl === 'low') inp.y = -1; }
    if (comboing) this.trainBlockArm = 40; else if (this.trainBlockArm > 0) this.trainBlockArm--;
    if (T.parry === 'on' && threat && o.move && o.state === 'attack') {
      const h = o.move.hits && o.move.hits[0];
      if (h && o.mf === h.s - 3) { f.prevFx = 0; inp.x = (o.x >= f.x ? 1 : -1); if (h.lvl === 'low') { inp.x = 0; inp.y = -1; f.prevY = 0; } }
    }
    if (T.techThrow === 'on' && f.state === 'thrown' && f.throwData == null) { inp.press.LP = true; inp.press.LK = true; }
  }
  trainingTick() {
    const T = this.trainCfg;
    this.trialTick();
    for (const f of this.fighters) {
      if (T.meter === 'infinite') f.meter = 300;
      if (T.refill === 'on' && !this.fighters.some(x => x.state === 'hit' || x.state === 'air' || x.state === 'down' || x.state === 'thrown' || x.state === 'throw')) {
        if (++f.refillT > 50) { f.hp = Math.min(f.maxHp, f.hp + 40); f.redHp = f.hp; f.stun = 0; }
      } else f.refillT = 0;
      if (f.hp <= 0) { f.hp = 1; f.ko = false; }
    }
    // frame advantage measurement
    const [a, b] = this.fighters;
    const busy = f => !(STATES_ACTIONABLE[f.state] || (f.state === 'jump'));
    if (this.advTrack) {
      const tr = this.advTrack;
      if (!busy(a) && tr.aFree < 0) tr.aFree = this.frame;
      if (!busy(b) && tr.bFree < 0) tr.bFree = this.frame;
      if (tr.aFree >= 0 && tr.bFree >= 0) { this.frameInfo = Object.assign({}, tr.info, { adv: tr.bFree - tr.aFree }); this.advTrack = null; }
      else if (this.frame - tr.start > 240) this.advTrack = null;
    }
  }
  trackAdvantage(att, m, kind) {
    if (!this.training || att.slot !== 0) return;
    this.advTrack = { start: this.frame, aFree: -1, bFree: -1, info: { name: m.name, startup: m.startup, active: m.active, recovery: m.recovery, kind } };
  }
}
const TRAIN_DUMMY_OPTS = [
  { key: 'dummy', label: 'DUMMY ACTION', vals: ['stand', 'crouch', 'jump', 'cpu'] },
  { key: 'block', label: 'GUARD', vals: ['none', 'all', 'after first'] },
  { key: 'parry', label: 'AUTO PARRY', vals: ['off', 'on'] },
  { key: 'techThrow', label: 'THROW TECH', vals: ['off', 'on'] },
  { key: 'cpuLevel', label: 'CPU LEVEL', vals: [1, 2, 3, 4, 5, 6, 7, 8] },
];
const TRAIN_OPTS = [
  { key: 'hitboxes', label: 'HITBOX DISPLAY', vals: ['off', 'on'] },
  { key: 'frameData', label: 'FRAME DATA', vals: ['on', 'off'] },
  { key: 'inputs', label: 'INPUT DISPLAY', vals: ['on', 'off'] },
  { key: 'refill', label: 'HEALTH REFILL', vals: ['on', 'off'] },
  { key: 'meter', label: 'SUPER GAUGE', vals: ['infinite', 'normal'] },
];
function boxHit(a, b) { return Math.abs(a[0] - b[0]) * 2 < a[2] + b[2] && Math.abs(a[1] - b[1]) * 2 < a[3] + b[3]; }

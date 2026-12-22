/* =============================================================================
   12_hud.js : the in-fight HUD painted on the 640x360 foreground canvas.
   Slanted ink-outlined life bars, reacting portraits (expression + battle
   damage), timer, 3-bar super gauge, combo counter, graffiti announcements,
   super cut-ins, comic pops, pause / move list and training overlays.
   ========================================================================== */

const _txtCache = new Map();
/** Cache a graffiti text render to a canvas (keyed). */
function graffitiCached(text, size, o = {}) {
  const k = text + '|' + size + '|' + JSON.stringify(o);
  let c = _txtCache.get(k);
  if (!c) {
    const m = makeCanvas(8, 8).getContext('2d');
    m.font = `italic 900 ${size}px Impact, "Arial Black", sans-serif`;
    const w = Math.ceil(m.measureText(text).width + size * 1.4), h = Math.ceil(size * 2.1);
    c = makeCanvas(w, h);
    graffitiText(c.getContext('2d'), text, w / 2, h * 0.42, size, o);
    _txtCache.set(k, c);
    if (_txtCache.size > 300) _txtCache.delete(_txtCache.keys().next().value);
  }
  return c;
}
function drawGraffiti(ctx, text, x, y, size, o = {}, scale = 1, alpha = 1) {
  const c = graffitiCached(text, size, o);
  ctx.save(); ctx.globalAlpha *= alpha;
  ctx.translate(x, y); ctx.scale(scale, scale);
  const ax = o.align === 'left' ? 0 : o.align === 'right' ? -c.width : -c.width / 2;
  ctx.drawImage(c, ax, -c.height * 0.42);
  ctx.restore();
}
function inkText(ctx, text, x, y, size, col = '#fff', align = 'left', o = {}) {
  ctx.save();
  ctx.font = `${o.italic === false ? '' : 'italic '}${o.weight || 900} ${size}px ${o.family || 'Impact, "Arial Black", sans-serif'}`;
  ctx.textAlign = align; ctx.textBaseline = o.base || 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = o.stroke || '#0b0710'; ctx.lineWidth = o.lw != null ? o.lw : Math.max(2, size * 0.22);
  if (ctx.lineWidth > 0) ctx.strokeText(text, x, y);
  ctx.fillStyle = col; ctx.fillText(text, x, y);
  ctx.restore();
}
function parallelogram(ctx, x, y, w, h, slant) {
  ctx.beginPath(); ctx.moveTo(x + slant, y); ctx.lineTo(x + w + slant, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath();
}

class HUD {
  constructor(battle) { this.B = battle; this.hpShown = [1, 1]; this.shakeP = [0, 0]; this.lastHp = [null, null]; this.comboShow = null; }
  portraitExpr(f) {
    const B = this.B;
    if (f.ko || f.state === 'lose') return 'ko';
    if (f.state === 'taunt') return 'win';
    if (f.state === 'win' || (B.phase === 'matchEnd' && B.matchWinner === f.slot)) return 'win';
    if (B.cutin && B.cutin.fighter === f) return 'shout';
    if (f.state === 'attack' && f.move && (f.move.kind === 'super' || f.move.kind === 'ultimate')) return 'shout';
    if (f.state === 'hit' || f.state === 'air' || f.state === 'down' || f.state === 'thrown' || f.state === 'dizzy' || f.state === 'grabbed' || (f.state === 'cine' && f.cineVictim)) return 'hurt';
    if (f.state === 'attack' && f.move && f.move.kind === 'special') return 'shout';
    return 'neutral';
  }
  draw() {
    const B = this.B, ctx = R.fgCtx;
    ctx.clearRect(0, 0, UI_W, UI_H);
    if (B.training && B.trainCfg.hitboxes === 'on') this.drawBoxes(ctx);
    this.drawPops(ctx);
    if (!B.cine) this.drawBubbles(ctx);
    const showBars = B.phase !== 'intro' || B.training;
    if (showBars && !B.cine) { this.drawBars(ctx); this.drawGauges(ctx); if (B.cfg.hudExtra) B.cfg.hudExtra(ctx, B); }
    if (B.cine) this.drawCineBars(ctx);
    this.drawCombo(ctx);
    if (B.cutin) this.drawCutin(ctx);
    if (B.announce) this.drawAnnounce(ctx);
    if (B.phase === 'intro') this.drawIntro(ctx);
    if (B.phase === 'matchEnd' && B.pf > 40) this.drawWinQuote(ctx);
    if (B.training) { this.drawTraining(ctx); this.drawTrials(ctx); }
    if (B.paused) this.drawPause(ctx);
  }
  /* ------------------------------------------------------------ life bars */
  drawBars(ctx) {
    const B = this.B;
    for (const f of B.fighters) {
      const s = f.slot, L = s === 0;
      const hpR = clamp(f.hp / f.maxHp, 0, 1);
      if (this.lastHp[s] != null && f.hp < this.lastHp[s]) this.shakeP[s] = 8;
      this.lastHp[s] = f.hp;
      // damage trail drains after the combo ends
      if (f.state !== 'hit' && f.state !== 'air' && f.state !== 'thrown') this.hpShown[s] = Math.max(hpR, this.hpShown[s] - 0.006); else this.hpShown[s] = Math.max(this.hpShown[s], hpR);
      if (this.hpShown[s] < hpR) this.hpShown[s] = hpR;
      const sh = this.shakeP[s] > 0 ? (Math.random() - 0.5) * this.shakeP[s] * 0.5 : 0; if (this.shakeP[s] > 0) this.shakeP[s]--;
      // portrait
      const px = L ? 6 : UI_W - 6 - 54, py = 4;
      const expr = this.portraitExpr(f);
      const por = getPortrait(f.portraitKey, f.look, 54, expr, Math.max(0, f.dmgLevel), f.def.color);
      ctx.save();
      ctx.translate(px + sh + (L ? 0 : 54), py);
      if (!L) ctx.scale(-1, 1);
      ctx.fillStyle = '#0b0710'; ctx.fillRect(-3, -1, 60, 58);
      ctx.drawImage(por, 0, 1);
      if (f.flash > 0 && (f.state === 'hit' || f.state === 'air')) { ctx.fillStyle = 'rgba(255,40,40,0.35)'; ctx.fillRect(0, 1, 54, 54); }
      ctx.restore();
      // bar
      const bw = 236, bh = 15, by = 10, bx = L ? 66 : UI_W - 66 - bw, slant = L ? 8 : -8;
      ctx.save(); ctx.translate(sh, 0);
      parallelogram(ctx, bx - 3, by - 3, bw + 6, bh + 6, slant); ctx.fillStyle = '#0b0710'; ctx.fill();
      parallelogram(ctx, bx, by, bw, bh, slant); ctx.fillStyle = '#3a1418'; ctx.fill();
      ctx.save(); parallelogram(ctx, bx, by, bw, bh, slant); ctx.clip();
      const trailW = bw * this.hpShown[s], fillW = bw * hpR;
      // trail (red)
      ctx.fillStyle = '#ff3a2a';
      if (L) ctx.fillRect(bx - 10, by, trailW + 10, bh); else ctx.fillRect(bx + bw - trailW, by, trailW + 10, bh);
      // fill
      const low = hpR < 0.3, blink = low && (B.frame >> 3) % 2;
      const g = ctx.createLinearGradient(0, by, 0, by + bh);
      if (blink) { g.addColorStop(0, '#ffb0a0'); g.addColorStop(1, '#ff4a2a'); } else { g.addColorStop(0, '#fff6a0'); g.addColorStop(0.45, '#ffd23a'); g.addColorStop(1, '#ff9a1a'); }
      ctx.fillStyle = g;
      if (L) ctx.fillRect(bx - 10, by, fillW + 10, bh); else ctx.fillRect(bx + bw - fillW, by, fillW + 10, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(bx - 10, by + 2, bw + 20, 2);
      // halftone dots
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < bw; i += 4) ctx.fillRect(bx + i, by + bh - 4, 2, 2);
      ctx.restore();
      // stun bar
      const sr = clamp(f.stun / (f.maxHp * 0.4), 0, 1);
      const sy = by + bh + 5, sw = 150, sx = L ? bx + bw - sw - 4 : bx + 4;
      parallelogram(ctx, sx - 2, sy - 2, sw + 4, 7, slant * 0.5); ctx.fillStyle = '#0b0710'; ctx.fill();
      ctx.fillStyle = f.state === 'dizzy' ? ((B.frame >> 2) % 2 ? '#ff5a5a' : '#fff') : '#c06aff';
      if (L) ctx.fillRect(sx, sy, sw * sr, 3); else ctx.fillRect(sx + sw * (1 - sr), sy, sw * sr, 3);
      ctx.restore();
      // name + rounds
      const nx = L ? bx + 4 : bx + bw - 4;
      inkText(ctx, f.def.name, nx, by + bh + 16, 13, '#ffffff', L ? 'left' : 'right');
      if (f.isCPU && !B.training) {
        ctx.save(); ctx.font = 'italic 900 13px Impact, "Arial Black", sans-serif'; const nw = ctx.measureText(f.def.name).width; ctx.restore();
        inkText(ctx, 'CPU', L ? nx + nw + 8 : nx - nw - 8, by + bh + 16, 9, '#ff9a9a', L ? 'left' : 'right');
      }
      for (let i = 0; i < B.roundsToWin; i++) {
        const rx = L ? bx + bw - 10 - i * 16 : bx + 10 + i * 16, ry = by + bh + 17;
        ctx.save(); ctx.translate(rx, ry); ctx.rotate(B.t * 0.5);
        ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU, r = k % 2 ? 3 : 7; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath();
        ctx.fillStyle = '#0b0710'; ctx.lineWidth = 3; ctx.strokeStyle = '#0b0710'; ctx.stroke();
        ctx.fillStyle = i < f.roundsWon ? '#ffd23a' : '#3a3440'; ctx.fill();
        ctx.restore();
      }
    }
    // timer
    const tx = UI_W / 2, ty = 26;
    ctx.save(); ctx.translate(tx, ty);
    ctx.fillStyle = '#0b0710'; ctx.beginPath(); ctx.moveTo(-24, -20); ctx.lineTo(28, -20); ctx.lineTo(24, 22); ctx.lineTo(-28, 22); ctx.closePath(); ctx.fill();
    ctx.restore();
    const tv = B.training || B.timerMax <= 0 ? '∞' : String(Math.max(0, B.timer)).padStart(2, '0');
    const urgent = !B.training && B.timer <= 10 && B.timerMax > 0;
    inkText(ctx, tv, tx, ty + 1, 30, urgent ? ((B.frame >> 4) % 2 ? '#ff4a3a' : '#ffffff') : '#ffffff', 'center', { lw: 4 });
  }
  /* ------------------------------------------------------------ super gauges */
  drawGauges(ctx) {
    const B = this.B;
    for (const f of B.fighters) {
      const L = f.slot === 0;
      const segW = 52, gap = 4, gx = L ? 70 : UI_W - 70 - (segW * 3 + gap * 2), gy = UI_H - 22;
      const lvl = Math.floor(f.meter / 100);
      // level badge
      const bx = L ? gx - 34 : gx + segW * 3 + gap * 2 + 6;
      ctx.fillStyle = '#0b0710'; ctx.fillRect(bx - 2, gy - 10, 30, 22);
      inkText(ctx, lvl >= 3 ? 'MAX' : String(lvl), bx + 13, gy + 1, lvl >= 3 ? 12 : 18, lvl >= 3 ? ((B.frame >> 3) % 2 ? '#ffd23a' : '#ff3fa4') : lvl > 0 ? '#5affff' : '#8a8a9a', 'center', { lw: 3 });
      for (let i = 0; i < 3; i++) {
        const x = gx + i * (segW + gap), fill = clamp((f.meter - i * 100) / 100, 0, 1);
        parallelogram(ctx, x - 2, gy - 2, segW + 4, 12, 5); ctx.fillStyle = '#0b0710'; ctx.fill();
        parallelogram(ctx, x, gy, segW, 8, 5); ctx.fillStyle = '#1a1a2a'; ctx.fill();
        if (fill > 0) {
          ctx.save(); parallelogram(ctx, x, gy, segW, 8, 5); ctx.clip();
          const full = fill >= 1;
          const g = ctx.createLinearGradient(0, gy, 0, gy + 8);
          if (full) { const p = (Math.sin(B.t * 8 + i) + 1) / 2; g.addColorStop(0, mixHex('#9ff0ff', '#ffffff', p)); g.addColorStop(1, '#2a8cff'); }
          else { g.addColorStop(0, '#6a8aff'); g.addColorStop(1, '#2a3a9a'); }
          ctx.fillStyle = g;
          if (L) ctx.fillRect(x, gy, segW * fill + 6, 8); else ctx.fillRect(x + segW * (1 - fill), gy, segW * fill + 6, 8);
          ctx.restore();
        }
      }
      const label = (f.kit.ultimate && f.meter >= 300) ? 'ULTIMATE READY' : f.meter >= 100 ? 'SUPER ART' : f.meter >= 50 ? 'EX' : '';
      if (label) inkText(ctx, label, L ? gx : gx + segW * 3 + gap * 2, gy - 9, 9, f.meter >= 300 ? '#ff7aff' : '#9ff0ff', L ? 'left' : 'right', { lw: 3 });
      if (f.modern) inkText(ctx, 'MODERN', L ? 8 : UI_W - 8, UI_H - 8, 8, '#a0a0b0', L ? 'left' : 'right', { lw: 2 });
    }
  }
  /* ------------------------------------------------------------ combo counter */
  drawCombo(ctx) {
    const B = this.B;
    for (const d of B.fighters) {
      if (d.combo >= 2) this.comboShow = { slot: 1 - d.slot, hits: d.combo, dmg: d.comboDmg, f: 0, live: true };
    }
    if (B.lastCombo) { this.comboShow = Object.assign({}, B.lastCombo, { f: 0, live: false }); B.lastCombo = null; }
    const c = this.comboShow; if (!c) return;
    if (!c.live) c.f++;
    if (c.f > 70) { this.comboShow = null; return; }
    if (c.live && !(B.fighters[1 - c.slot].combo >= 2)) c.live = false;
    const L = c.slot === 0, x = L ? 70 : UI_W - 70, y = 118;
    const a = c.live ? 1 : clamp(1 - (c.f - 40) / 30, 0, 1);
    const pulse = c.live ? 1 + Math.max(0, 0.25 - (B.frame % 12) * 0.03) : 1;
    drawGraffiti(ctx, String(c.hits), x + (L ? 22 : -22), y, 40, { fill: ['#ffffff', '#ffe04a', '#ff7a1a'], drips: false, align: 'center' }, pulse, a);
    drawGraffiti(ctx, 'HITS', x + (L ? 66 : -66), y + 4, 18, { fill: ['#ffffff', '#5affff'], drips: false }, 1, a);
    if (!c.live || c.hits >= 2) inkText(ctx, c.dmg + ' DMG', x + (L ? 4 : -4), y + 28, 11, '#ffd0d0', L ? 'left' : 'right', { lw: 3 });
  }
  /* ------------------------------------------------------------ announcements */
  drawAnnounce(ctx) {
    const a = this.B.announce, t = a.f;
    const k = t < 8 ? 1.8 - t * 0.1 : 1, alpha = a.len > 200 ? 1 : clamp((a.len - t) / 12, 0, 1);
    const big = a.text.length > 9 ? 52 : 70;
    const fill = a.color ? ['#ffffff', a.color, shade(a.color, -0.3)] : ['#ffffff', '#ffe14a', '#ff7a1a'];
    // ink splash plate behind
    ctx.save(); ctx.globalAlpha = alpha * 0.85; ctx.translate(UI_W / 2, 160); ctx.rotate(-0.05);
    ctx.fillStyle = '#0b0710'; ctx.beginPath();
    const r = RNG(hashStr(a.text));
    for (let i = 0; i < 24; i++) { const ang = i / 24 * TAU, rr = (i % 2 ? 0.7 : 1) * (1 + r() * 0.3); ctx.lineTo(Math.cos(ang) * 220 * rr * Math.min(1, t / 6), Math.sin(ang) * 46 * rr * Math.min(1, t / 6)); }
    ctx.closePath(); ctx.fill(); ctx.restore();
    drawGraffiti(ctx, a.text, UI_W / 2, 158, big, { fill, glow: a.color || '#ff3fa4', drips: true }, k, alpha);
  }
  drawPops(ctx) {
    const B = this.B;
    for (const p of B.fx.pops) {
      const [sx, sy] = B.toScreen(p.x, p.y);
      const t = p.f / p.len, k = p.f < 5 ? 1.6 - p.f * 0.12 : 1, a = clamp((1 - t) * 2, 0, 1);
      drawGraffiti(ctx, p.text, sx, sy - t * 14, p.big ? 20 : 15, { fill: ['#ffffff', p.color || '#ffe14a'], drips: false, skew: -0.3 }, k, a);
    }
  }
  /** taunt speech bubbles: a comic balloon over the fighter's head, tail pointing down at them */
  drawBubbles(ctx) {
    const B = this.B;
    for (let i = 0; i < 2; i++) {
      const b = B.bubbles && B.bubbles[i], f = B.fighters[i]; if (!b || !f) continue;
      const [hx, hy] = B.toScreen(f.x, f.y + f.S * 2.08);   // just above the head
      const pop = b.f < 6 ? 0.6 + b.f * 0.07 : 1, a = clamp((b.len - b.f) / 8, 0, 1);
      ctx.save(); ctx.globalAlpha = a;
      ctx.font = 'italic 900 13px Impact, "Arial Black", sans-serif';
      // wrap to at most ~150px per line
      const words = b.text.split(' '), lines = []; let line = '';
      for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > 150 && line) { lines.push(line); line = w; } else line = t; }
      if (line) lines.push(line);
      const tw = Math.max(...lines.map(l => ctx.measureText(l).width)), lh = 15;
      const w = tw + 20, h = lines.length * lh + 12;
      // keep the balloon on screen; the tail still points at the fighter
      const bx = clamp(hx + (i === 0 ? -w * 0.3 : -w * 0.7), 6, UI_W - w - 6), by = clamp(hy - h - 26, 34, UI_H - h - 40);
      ctx.translate(bx + w / 2, by + h); ctx.scale(pop, pop); ctx.translate(-(bx + w / 2), -(by + h));
      const tx = clamp(hx, bx + 12, bx + w - 12);
      const shape = () => {
        const r = 8; ctx.beginPath();
        ctx.moveTo(bx + r, by); ctx.lineTo(bx + w - r, by); ctx.quadraticCurveTo(bx + w, by, bx + w, by + r);
        ctx.lineTo(bx + w, by + h - r); ctx.quadraticCurveTo(bx + w, by + h, bx + w - r, by + h);
        ctx.lineTo(tx + 7, by + h); ctx.lineTo(clamp(hx, bx - 10, bx + w + 10), Math.min(hy - 4, by + h + 22)); ctx.lineTo(tx - 7, by + h);
        ctx.lineTo(bx + r, by + h); ctx.quadraticCurveTo(bx, by + h, bx, by + h - r);
        ctx.lineTo(bx, by + r); ctx.quadraticCurveTo(bx, by, bx + r, by); ctx.closePath();
      };
      ctx.lineJoin = 'round';
      shape(); ctx.lineWidth = 5; ctx.strokeStyle = '#0b0710'; ctx.stroke();
      ctx.fillStyle = '#fffaf0'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = f.def.color || '#ff3fa4'; ctx.stroke();
      ctx.fillStyle = '#0b0710'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      lines.forEach((l, k) => ctx.fillText(l, bx + w / 2, by + 6 + lh / 2 + k * lh));
      ctx.restore();
    }
  }
  drawCutin(ctx) {
    const c = this.B.cutin, f = c.fighter, t = c.f, L = f.slot === 0;
    const inK = easeOut(clamp(t / 8, 0, 1)), outK = clamp((c.len - t) / 8, 0, 1);
    const a = Math.min(inK, outK);
    if (c.ult) {
      // full-width diagonal splash
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = '#0b0710'; ctx.beginPath(); ctx.moveTo(0, 70); ctx.lineTo(UI_W, 40); ctx.lineTo(UI_W, 250); ctx.lineTo(0, 280); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.moveTo(0, 78); ctx.lineTo(UI_W, 48); ctx.lineTo(UI_W, 242); ctx.lineTo(0, 272); ctx.closePath(); ctx.clip();
      const g = ctx.createLinearGradient(0, 0, UI_W, 0); g.addColorStop(0, shade(f.def.color, -0.5)); g.addColorStop(1, f.def.color); ctx.fillStyle = g; ctx.fillRect(0, 0, UI_W, UI_H);
      for (let i = 0; i < 16; i++) { ctx.fillStyle = 'rgba(255,255,255,0.15)'; const y = ((i * 37 + t * 14) % 260) + 40; ctx.fillRect(0, y, UI_W, 2); }
      const por = getPortrait(f.portraitKey, f.look, 200, 'shout', Math.max(0, f.dmgLevel), null);
      const px = L ? -60 + (1 - inK) * -200 : UI_W - 140 + (1 - inK) * 200;
      ctx.save(); ctx.translate(px + (L ? 0 : 200), 60); if (!L) ctx.scale(-1, 1); ctx.drawImage(por, 0, 0, 220, 220); ctx.restore();
      ctx.restore();
      drawGraffiti(ctx, c.name.toUpperCase(), L ? 400 : 240, 150, 34, { fill: ['#ffffff', '#ffe04a', '#ff3fa4'], glow: '#ffffff', drips: true }, 1 + (1 - inK) * 0.5, 1);
      inkText(ctx, 'ULTIMATE', L ? 400 : 240, 104, 16, '#ffffff', 'center', { lw: 4 });
      ctx.restore();
    } else {
      ctx.save(); ctx.globalAlpha = a;
      const y = 90;
      ctx.fillStyle = '#0b0710'; ctx.fillRect(0, y - 4, UI_W, 98);
      const g = ctx.createLinearGradient(0, 0, UI_W, 0); g.addColorStop(L ? 0 : 1, f.def.color); g.addColorStop(L ? 1 : 0, shade(f.def.color, -0.6));
      ctx.fillStyle = g; ctx.fillRect(0, y, UI_W, 90);
      for (let i = 0; i < 10; i++) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(((i * 71 + t * (L ? 22 : -22)) % (UI_W + 80)) - 40, y, 3, 90); }
      const por = getPortrait(f.portraitKey, f.look, 128, 'shout', Math.max(0, f.dmgLevel), null);
      ctx.save(); ctx.beginPath(); ctx.rect(0, y, UI_W, 90); ctx.clip();
      const px = L ? 20 - (1 - inK) * 120 : UI_W - 148 + (1 - inK) * 120;
      ctx.translate(px + (L ? 0 : 128), y - 22); if (!L) ctx.scale(-1, 1); ctx.drawImage(por, 0, 0); ctx.restore();
      drawGraffiti(ctx, c.name.toUpperCase(), L ? 380 : 260, y + 45, 26, { fill: ['#ffffff', '#ffe04a'], drips: false }, 1, 1);
      inkText(ctx, 'SUPER ART', L ? 380 : 260, y + 16, 11, '#ffffff', 'center', { lw: 3 });
      ctx.restore();
    }
  }
  drawCineBars(ctx) {
    const h = 34;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, UI_W, h); ctx.fillRect(0, UI_H - h, UI_W, h);
    const c = this.B.cine; if (!c) return;
    inkText(ctx, c.move.name.toUpperCase(), 20, UI_H - 17, 14, '#ffffff', 'left', { lw: 3 });
    if (c.hitCount) { inkText(ctx, c.hitCount + ' HITS', UI_W - 20, UI_H - 17, 16, '#ffd23a', 'right', { lw: 3 }); }
  }
  drawIntro(ctx) {
    const B = this.B, t = B.pf;
    const f = t < 75 ? B.fighters[0] : B.fighters[1], k = (t % 75) / 75;
    const L = f.slot === 0;
    const a = clamp(k * 6, 0, 1) * clamp((1 - k) * 6, 0, 1);
    drawGraffiti(ctx, f.def.name, L ? 160 : 480, 270, 46, { fill: ['#ffffff', f.def.color], drips: true, glow: f.def.color }, 1, a);
    inkText(ctx, f.def.title || '', L ? 160 : 480, 306, 12, '#ffffff', 'center', { lw: 3 });
    ctx.globalAlpha = a; inkText(ctx, '"' + (f.def.quotes ? f.def.quotes[0] : '') + '"', L ? 160 : 480, 324, 9, '#d0d0e0', 'center', { lw: 2, italic: true, weight: 700, family: 'Georgia, serif' }); ctx.globalAlpha = 1;
    inkText(ctx, 'STAGE: ' + STAGES[B.stageId].name + '  -  ' + STAGES[B.stageId].sub, UI_W / 2, 16, 9, '#ffffff', 'center', { lw: 2 });
  }
  drawWinQuote(ctx) {
    const B = this.B; if (B.matchWinner == null || B.matchWinner < 0) return;
    const f = B.fighters[B.matchWinner], a = clamp((B.pf - 40) / 15, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(11,7,16,0.85)'; ctx.fillRect(0, 250, UI_W, 86);
    const por = getPortrait(f.portraitKey, f.look, 96, 'win', Math.max(0, f.dmgLevel), f.def.color);
    ctx.fillStyle = '#0b0710'; ctx.fillRect(14, 236, 104, 104); ctx.drawImage(por, 18, 240);
    const q = f.def.quotes ? f.def.quotes[(B.round + B.frame0q) % f.def.quotes.length || 0] : '';
    inkText(ctx, f.def.name, 134, 266, 18, f.def.color, 'left', { lw: 4 });
    ctx.fillStyle = '#fff'; ctx.font = 'italic 700 13px Georgia, serif'; ctx.textBaseline = 'middle';
    wrapText(ctx, '"' + (q || '...') + '"', 134, 292, 480, 16);
    if (B.pf > 90 && (B.frame >> 4) % 2) inkText(ctx, 'PRESS CONFIRM', UI_W - 16, 326, 10, '#ffd23a', 'right', { lw: 3 });
    ctx.restore();
  }
  /* ------------------------------------------------------------ training */
  drawBoxes(ctx) {
    const B = this.B;
    const rect = (b, col, fill) => {
      const [x0, y0] = B.toScreen(b[0] - b[2] / 2, b[1] + b[3] / 2), [x1, y1] = B.toScreen(b[0] + b[2] / 2, b[1] - b[3] / 2);
      ctx.fillStyle = fill; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
    };
    for (const f of B.fighters) {
      rect(f.pushbox(), '#ffffff', 'rgba(255,255,255,0.06)');
      for (const h of f.hurtboxes()) rect(h, '#3a8cff', 'rgba(58,140,255,0.22)');
      const hs = f.activeHits(); if (hs) for (const [, h] of hs) rect(f.boxWorld(h.box, f.move), '#ff2a2a', 'rgba(255,42,42,0.35)');
      if (f.state === 'attack' && f.move && f.move.id === 'throw') rect([f.x + f.facing * 0.5, 1, 0.9, 1.2], '#3aff6a', 'rgba(58,255,106,0.2)');
    }
    for (const p of B.projectiles) rect([p.x, p.y, p.w, p.h], '#ff2a2a', 'rgba(255,42,42,0.35)');
  }
  drawTraining(ctx) {
    const B = this.B, T = B.trainCfg;
    inkText(ctx, 'TRAINING', UI_W / 2, 50, 11, '#5affff', 'center', { lw: 3 });
    if (T.frameData === 'on' && B.frameInfo) {
      const fi = B.frameInfo;
      ctx.fillStyle = 'rgba(11,7,16,0.75)'; ctx.fillRect(8, 74, 150, 62);
      inkText(ctx, fi.name, 14, 84, 10, '#ffd23a', 'left', { lw: 2 });
      inkText(ctx, `STARTUP ${fi.startup}  ACTIVE ${fi.active}`, 14, 100, 9, '#ffffff', 'left', { lw: 2, italic: false, weight: 700, family: 'monospace' });
      inkText(ctx, `RECOVERY ${fi.recovery}`, 14, 112, 9, '#ffffff', 'left', { lw: 2, italic: false, weight: 700, family: 'monospace' });
      const adv = typeof fi.adv === 'number' ? (fi.adv > 0 ? '+' + fi.adv : String(fi.adv)) : fi.adv;
      inkText(ctx, `ON ${String(fi.kind).toUpperCase()}: ${adv}`, 14, 125, 9, typeof fi.adv === 'number' && fi.adv < 0 ? '#ff8a8a' : '#8aff9a', 'left', { lw: 2, italic: false, weight: 700, family: 'monospace' });
    }
    if (T.inputs === 'on') this.drawInputLog(ctx);
    inkText(ctx, 'START / ESC: training menu', UI_W / 2, 62, 7, '#c0c0d0', 'center', { lw: 2, italic: false });
  }
  drawInputLog(ctx) {
    const B = this.B, f = B.fighters[0];
    const log = B.inputLog;
    const inp = f.inp; if (!inp) return;
    const d = f.dirOf(inp), btns = BUTTONS.filter(b => inp.press[b]).join('+');
    const last = log[log.length - 1];
    if (!last || last.d !== d || btns) { log.push({ d, b: btns, n: 1 }); if (log.length > 14) log.shift(); } else last.n++;
    const ARROWS = { 1: '↙', 2: '↓', 3: '↘', 4: '←', 5: '•', 6: '→', 7: '↖', 8: '↑', 9: '↗' };
    for (let i = 0; i < log.length; i++) {
      const e = log[log.length - 1 - i], y = 150 + i * 13;
      ctx.fillStyle = 'rgba(11,7,16,0.6)'; ctx.fillRect(8, y - 6, 92, 12);
      inkText(ctx, String(Math.min(99, e.n)).padStart(2, ' '), 12, y, 8, '#8a8a9a', 'left', { lw: 0, italic: false, weight: 700, family: 'monospace' });
      inkText(ctx, ARROWS[e.d], 34, y, 10, '#ffffff', 'left', { lw: 0, italic: false });
      if (e.b) inkText(ctx, e.b, 50, y, 8, '#ffd23a', 'left', { lw: 0, italic: false, weight: 700, family: 'monospace' });
    }
  }
  /* ------------------------------------------------------------ pause */
  pauseHit(m) {
    const B = this.B; if (B.pauseView !== 'main' || !m) return -1;
    for (let i = 0; i < B.pauseItems.length; i++) { const y = 120 + i * 26; if (m.x > 220 && m.x < 420 && m.y > y - 12 && m.y < y + 12) return i; }
    return -1;
  }
  drawPause(ctx) {
    const B = this.B;
    ctx.fillStyle = 'rgba(8,5,12,0.78)'; ctx.fillRect(0, 0, UI_W, UI_H);
    if (B.pauseView === 'main') {
      drawGraffiti(ctx, 'PAUSE', UI_W / 2, 72, 40, { fill: ['#ffffff', '#5affff'], drips: true });
      B.pauseItems.forEach((it, i) => {
        const y = 120 + i * 26, sel = i === B.pauseSel;
        if (sel) { parallelogram(ctx, 220, y - 11, 200, 22, 8); ctx.fillStyle = '#ff3fa4'; ctx.fill(); }
        inkText(ctx, it, UI_W / 2, y, 15, sel ? '#ffffff' : '#c0c0d0', 'center', { lw: 3 });
      });
    } else if (B.pauseView === 'moves') {
      this.drawMoveList(ctx, B.fighters[B.moveSlot]);
    } else {
      const list = B.pauseView === 'dummy' ? TRAIN_DUMMY_OPTS : TRAIN_OPTS;
      drawGraffiti(ctx, B.pauseView === 'dummy' ? 'DUMMY' : 'OPTIONS', UI_W / 2, 64, 34, { fill: ['#ffffff', '#ffd23a'], drips: false });
      list.forEach((o, i) => {
        const y = 112 + i * 26, sel = i === B.optSel;
        if (sel) { parallelogram(ctx, 140, y - 11, 360, 22, 8); ctx.fillStyle = '#2a5aff'; ctx.fill(); }
        inkText(ctx, o.label, 160, y, 13, '#ffffff', 'left', { lw: 3 });
        inkText(ctx, '< ' + String(B.trainCfg[o.key]).toUpperCase() + ' >', 480, y, 13, sel ? '#ffd23a' : '#c0c0d0', 'right', { lw: 3 });
      });
      inkText(ctx, 'LEFT/RIGHT change   CANCEL back', UI_W / 2, 320, 9, '#a0a0b0', 'center', { lw: 2 });
    }
  }
  drawMoveList(ctx, f) {
    drawGraffiti(ctx, f.def.name, UI_W / 2, 36, 30, { fill: ['#ffffff', f.def.color], drips: false });
    inkText(ctx, '◀ ▶ switch fighter', UI_W / 2, 62, 8, '#a0a0b0', 'center', { lw: 2 });
    const rows = moveListRows(f.def);
    let y = 82;
    for (const r of rows) {
      if (r.head) { inkText(ctx, r.head, 60, y, 11, '#ffd23a', 'left', { lw: 3 }); y += 15; continue; }
      inkText(ctx, r.name, 70, y, 10, '#ffffff', 'left', { lw: 2 });
      inkText(ctx, r.input, 400, y, 10, '#9ff0ff', 'left', { lw: 2, italic: false });
      if (r.modern) inkText(ctx, r.modern, 580, y, 9, '#ff9adf', 'right', { lw: 2, italic: false });
      y += 13;
    }
  }
}
function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); y += lh; line = w; } else line = t;
  }
  if (line) ctx.fillText(line, x, y);
}
const MODERN_LABEL = { N: 'SP', F: '→+SP', B: '←+SP', D: '↓+SP' };
function inputLabel(input) {
  const m = /^(\d+)(\w+)$/.exec(input || ''); if (!m) return input || '';
  const mo = MOTIONS[m[1]];
  const ar = mo ? mo.label : m[1].split('').map(c => ({ 1: '↙', 2: '↓', 3: '↘', 4: '←', 6: '→', 7: '↖', 8: '↑', 9: '↗' })[c] || '').join('');
  return ar + ' + ' + m[2];
}
function moveListRows(def) {
  const kit = fighterKit(def), rows = [];
  rows.push({ head: 'UNIVERSAL' });
  rows.push({ name: 'Parry (high / mid / air)', input: 'tap → as the hit lands' });
  rows.push({ name: 'Parry (low)', input: 'tap ↓ as the hit lands' });
  rows.push({ name: 'Throw / Back throw', input: 'LP+LK  /  ← + LP+LK' });
  rows.push({ name: 'Dash / Backdash', input: '→→  /  ←←' });
  rows.push({ name: 'EX special (½ bar)', input: 'two P or two K' });
  if (kit.cmd.length) { rows.push({ head: 'COMMAND NORMALS' }); for (const c of kit.cmd) rows.push({ name: (NORMALS[c.id] || {}).name || c.id, input: inputLabel(c.input) }); }
  rows.push({ head: 'SPECIAL MOVES' });
  for (const s of kit.specials) { const d = SPECIALS[s.id]; if (d) rows.push({ name: d.name + (d.airOnly ? ' (air)' : ''), input: inputLabel(s.input), modern: MODERN_LABEL[s.modern] || '' }); }
  rows.push({ head: 'SUPER ART & ULTIMATE' });
  if (kit.super && SUPERS[kit.super]) rows.push({ name: SUPERS[kit.super].name + '  (1 bar)', input: '↓↘→↓↘→ + P', modern: 'SP+HP' });
  if (kit.ultimate && ULTIMATES[kit.ultimate]) rows.push({ name: ULTIMATES[kit.ultimate].name + '  (3 bars)', input: '↓↘→↓↘→ + K', modern: 'SP+HK' });
  return rows;
}

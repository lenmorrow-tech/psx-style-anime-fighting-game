/* =============================================================================
   16b_touch.js : on-screen controls for phones and tablets.
   A stick on the left and the six attack buttons (plus SP, taunt and pause) on
   the right, drawn over the game as plain DOM. They press player 1's keys, so
   menus, fights, training and online play all take them with no other changes.
   Several fingers at once are fine, and a finger can slide from one button
   to the next (or onto two at once, for a chord such as LP+LK).
   ========================================================================== */

const TOUCH_BTNS = [   // [action, label, row (0 = punches, 1 = kicks), column]
  ['LP', 'LP', 0, 0], ['MP', 'MP', 0, 1], ['HP', 'HP', 0, 2],
  ['LK', 'LK', 1, 0], ['MK', 'MK', 1, 1], ['HK', 'HK', 1, 2],
];
const Touch = {
  el: null, on: false, coarse: false, used: false,
  stick: null, knob: null, sc: null,   // stick base element, knob element, stick centre/radius in px
  btns: [],                            // { act, el, x, y, r, n (fingers on it) }
  touches: new Map(),                  // touch id -> { kind: 'stick' } | { kind: 'btn', b: [...] }
  dirs: new Set(),                     // directions the stick is holding
  held: new Map(),                     // key code -> how many touch controls hold it
  init() {
    const mm = q => !!(window.matchMedia && matchMedia(q).matches);
    this.coarse = mm('(pointer: coarse)') || ((navigator.maxTouchPoints || 0) > 0 && !mm('(pointer: fine)'));
    const css = document.createElement('style');
    css.textContent = `
      #touchpad{position:fixed;inset:0;pointer-events:none;z-index:5;display:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
      #touchpad .tp{position:absolute;box-sizing:border-box;border-radius:50%;display:flex;align-items:center;justify-content:center;
        font:900 15px Impact,"Arial Black",sans-serif;letter-spacing:1px;color:#fff;text-shadow:0 2px 0 #000;background:rgba(10,8,18,0.42);
        border:3px solid rgba(255,255,255,0.55);box-shadow:0 3px 0 rgba(0,0,0,0.5)}
      #touchpad .tp.p{border-color:rgba(255,190,60,0.85)} #touchpad .tp.k{border-color:rgba(90,170,255,0.85)}
      #touchpad .tp.s{border-color:rgba(255,80,160,0.85)} #touchpad .tp.m{border-color:rgba(200,200,220,0.6);font-size:11px;border-radius:12px}
      #touchpad .tp.on{background:rgba(255,255,255,0.55);color:#0b0710;text-shadow:none;transform:scale(0.93)}
      #touchpad .stick{border:3px solid rgba(255,255,255,0.4);background:radial-gradient(circle,rgba(255,255,255,0.08),rgba(10,8,18,0.4) 70%)}
      #touchpad .knob{position:absolute;border-radius:50%;background:rgba(255,255,255,0.5);border:3px solid rgba(255,255,255,0.8);box-shadow:0 3px 0 rgba(0,0,0,0.45)}`;
    document.head.appendChild(css);
    const el = this.el = document.createElement('div'); el.id = 'touchpad';
    this.stick = document.createElement('div'); this.stick.className = 'stick tp'; el.appendChild(this.stick);
    this.knob = document.createElement('div'); this.knob.className = 'knob'; el.appendChild(this.knob);
    const mk = (act, label, cls) => { const d = document.createElement('div'); d.className = 'tp ' + cls; d.textContent = label; el.appendChild(d); const b = { act, el: d, x: 0, y: 0, r: 0, n: 0 }; this.btns.push(b); return b; };
    for (const [act, label, row] of TOUCH_BTNS) mk(act, label, row ? 'k' : 'p');
    mk('SP', 'SP', 's'); mk('TAUNT', 'TAUNT', 'm'); mk('START', '❚❚', 'm');
    document.body.appendChild(el);
    const opt = { passive: false };
    addEventListener('touchstart', e => this.onTouch(e, 0), opt);
    addEventListener('touchmove', e => this.onTouch(e, 1), opt);
    addEventListener('touchend', e => this.onTouch(e, 2), opt);
    addEventListener('touchcancel', e => this.onTouch(e, 2), opt);
    addEventListener('resize', () => { if (this.on) this.layout(); });
    addEventListener('blur', () => this.releaseAll());
    this.update();
  },
  /** Options.touch: 'auto' shows them on touch screens (or once the screen has been touched), 'on' always, 'off' never */
  shouldShow() { const m = Options.touch || 'auto'; return m === 'on' || (m === 'auto' && (this.coarse || this.used)); },
  update() {
    const s = this.shouldShow();
    if (s === this.on) return;
    this.on = s; this.el.style.display = s ? 'block' : 'none';
    document.body.style.touchAction = s ? 'none' : '';   // no pinch, scroll or double-tap zoom while playing
    if (s) this.layout(); else this.releaseAll();
    if (typeof R !== 'undefined' && R.canvas) R.resize();
  },
  layout() {
    const vw = innerWidth, vh = innerHeight, u = Math.min(vw, vh);
    const B = clamp(u * 0.15, 46, 88), S = clamp(u * 0.17, 54, 112), m = clamp(u * 0.045, 10, 30);
    const place = (e, x, y, w, h) => { e.style.left = (x - w / 2) + 'px'; e.style.top = (y - h / 2) + 'px'; e.style.width = w + 'px'; e.style.height = h + 'px'; };
    this.sc = { x: m + S, y: vh - m - S, r: S };
    place(this.stick, this.sc.x, this.sc.y, S * 2, S * 2);
    this.setKnob(0, 0);
    const gap = B * 1.14, rowK = vh - m - B / 2, rowP = rowK - B * 1.12;
    const narrow = vw - m * 2 - B - 3 * gap < this.sc.x + S * 1.4;   // the SP column would crowd the stick
    for (const b of this.btns) {
      let x, y, d = B;
      const i = TOUCH_BTNS.findIndex(t => t[0] === b.act);
      if (i >= 0) { const [, , row, col] = TOUCH_BTNS[i]; x = vw - m - B / 2 - (2 - col) * gap; y = (row ? rowK : rowP) + (col === 1 ? -B * 0.16 : 0); }   // a gentle arcade arc
      else if (narrow && b.act === 'SP') { x = vw - m - B / 2; y = rowP - B * 1.1; }          // no room beside the grid (phone upright): above it
      else if (narrow && b.act === 'TAUNT') { d = B * 0.72; x = vw - m - B / 2 - 2 * gap; y = rowP - B * 1.05; }
      else if (b.act === 'SP') { x = vw - m - B / 2 - 3 * gap; y = rowK + B * 0.05; }
      else if (b.act === 'TAUNT') { d = B * 0.72; x = vw - m - B / 2 - 3 * gap; y = rowP + B * 0.1; }
      else { d = B * 0.7; x = vw - m - d / 2; y = m + d / 2; }   // pause, top right
      b.x = x; b.y = y; b.r = d * 0.62; place(b.el, x, y, d, d);
      b.el.style.fontSize = Math.round(d * (b.act === 'TAUNT' ? 0.2 : 0.3)) + 'px';
    }
  },
  /** is this screen point on (or right beside) one of the controls? */
  covers(x, y) { return this.on && (Math.hypot(x - this.sc.x, y - this.sc.y) < this.sc.r * 1.4 || this.btns.some(b => Math.hypot(x - b.x, y - b.y) < b.r)); },
  setKnob(dx, dy) { const s = this.sc, k = s.r * 0.9; this.knob.style.left = (s.x + dx - k / 2) + 'px'; this.knob.style.top = (s.y + dy - k / 2) + 'px'; this.knob.style.width = k + 'px'; this.knob.style.height = k + 'px'; },
  code(act) { const k = Options.keys.p1; return act === 'TAUNT' ? k.TAUNT : k[act]; },
  press(code) { if (!code) return; const n = this.held.get(code) || 0; this.held.set(code, n + 1); if (!n) { Keys.down.add(code); Keys.hit.add(code); } },
  release(code) { if (!code) return; const n = (this.held.get(code) || 0) - 1; if (n <= 0) { this.held.delete(code); Keys.down.delete(code); } else this.held.set(code, n); },
  /** the buttons under a point: normally one, two if the finger sits on the seam between two (so a chord can be pressed with one thumb) */
  btnsAt(x, y) {
    const hit = this.btns.map(b => [b, Math.hypot(x - b.x, y - b.y) / b.r]).filter(([, d]) => d < 1).sort((a, b) => a[1] - b[1]);
    if (!hit.length) return [];
    return hit.length > 1 && hit[1][1] < 1.0 && hit[0][1] > 0.55 && TOUCH_BTNS.some(t => t[0] === hit[1][0].act) ? [hit[0][0], hit[1][0]] : [hit[0][0]];
  },
  setBtns(t, list) {
    for (const b of t.b) if (!list.includes(b)) { b.n--; this.release(this.code(b.act)); if (b.n <= 0) b.el.classList.remove('on'); }
    for (const b of list) if (!t.b.includes(b)) { b.n++; this.press(this.code(b.act)); b.el.classList.add('on'); }
    t.b = list;
  },
  setStick(x, y) {
    const s = this.sc; let dx = x - s.x, dy = y - s.y; const d = Math.hypot(dx, dy);
    if (d > s.r) { dx *= s.r / d; dy *= s.r / d; }
    this.setKnob(dx, dy);
    const want = new Set();
    if (d > s.r * 0.28) {   // eight ways, 45 degrees each
      const a = Math.atan2(-dy, dx), oct = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
      if (oct === 7 || oct === 0 || oct === 1) want.add('right');
      if (oct >= 3 && oct <= 5) want.add('left');
      if (oct >= 1 && oct <= 3) want.add('up');
      if (oct >= 5 && oct <= 7) want.add('down');
    }
    const k = Options.keys.p1;
    for (const dname of this.dirs) if (!want.has(dname)) this.release(k[dname]);
    for (const dname of want) if (!this.dirs.has(dname)) this.press(k[dname]);
    this.dirs = want;
  },
  onTouch(e, phase) {
    if (!this.used && phase === 0) { this.used = true; if (!this.on) this.update(); }
    if (!this.on) return;
    let mine = false;
    for (const tc of e.changedTouches) {
      const x = tc.clientX, y = tc.clientY, id = tc.identifier;
      let t = this.touches.get(id);
      if (phase === 0) {
        if (Math.hypot(x - this.sc.x, y - this.sc.y) < this.sc.r * 1.4 && !this.btnsAt(x, y).length) { t = { kind: 'stick' }; this.touches.set(id, t); this.setStick(x, y); mine = true; }
        else { const list = this.btnsAt(x, y); if (list.length) { t = { kind: 'btn', b: [] }; this.touches.set(id, t); this.setBtns(t, list); mine = true; } }
        if (mine && typeof AudioSys !== 'undefined') AudioSys.unlock();
      } else if (t) {
        mine = true;
        if (phase === 1) { if (t.kind === 'stick') this.setStick(x, y); else this.setBtns(t, this.btnsAt(x, y)); }
        else { if (t.kind === 'stick') this.setStick(this.sc.x, this.sc.y); else this.setBtns(t, []); this.touches.delete(id); }
      }
    }
    if (mine && e.cancelable) e.preventDefault();   // our fingers: no scrolling, no zoom, no emulated mouse clicks on the menus underneath
  },
  releaseAll() {
    for (const [, t] of this.touches) if (t.kind === 'btn') this.setBtns(t, []);
    this.touches.clear();
    if (this.sc) this.setStick(this.sc.x, this.sc.y);
    for (const [code] of this.held) Keys.down.delete(code);
    this.held.clear();
  },
};

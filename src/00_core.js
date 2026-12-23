'use strict';
/* =============================================================================
   CONCRETE KINGS — PSX street-art anime fighter
   00_core.js : math helpers, seeded RNG, colors, persistence, options, input
   ========================================================================== */

THREE.ColorManagement.enabled = false;          // raw "gamma space" colors like the PS1 did

const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
const smooth = t => t * t * (3 - 2 * t);
const easeOut = t => 1 - (1 - t) * (1 - t);
const easeIn = t => t * t;
const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const approach = (v, t, s) => (v < t ? Math.min(v + s, t) : Math.max(v - s, t));
const pick = arr => arr[(Math.random() * arr.length) | 0];

/** mulberry32 seeded RNG with helpers */
function RNG(seed) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(a + (b - a + 1) * r());
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  return r;
}
function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* ---------------------------------------------------------------- colors */
function hexToRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  const c = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
/** f > 0 lightens toward white, f < 0 darkens toward black */
function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  if (f >= 0) return rgbToHex(r + (255 - r) * f, g + (255 - g) * f, b + (255 - b) * f);
  return rgbToHex(r * (1 + f), g * (1 + f), b * (1 + f));
}
/** cel-shadow tone: darker and pushed toward a cool purple like 3rd Strike sprites */
function celShadow(hex, f = 0.38) {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r * (1 - f) * 0.92 + 12 * f, g * (1 - f) * 0.88 + 6 * f, b * (1 - f) + 40 * f);
}
function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
}
function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }
function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}
/** hex -> [hue 0..360, saturation 0..100, lightness 0..100] */
function hslOf(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 1e-6) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return [(h + 360) % 360, s * 100, l * 100];
}
/** a tone of a colour: hue nudged by dh, saturation by ds, lightness scaled by lm and raised by la */
function hueTone(hex, dh, ds, lm, la = 0) { const [h, s, l] = hslOf(hex); return hsl(h + dh, clamp(s + ds, 0, 100), clamp(l * lm + la, 0, 100)); }
function luminance(hex) { const [r, g, b] = hexToRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }

/* ---------------------------------------------------------- persistence */
const Store = {
  mem: {},              // in-memory copy, used when localStorage is blocked
  get(k, d) {
    try { const v = localStorage.getItem('ck3_' + k); if (v != null) return JSON.parse(v); } catch (e) { /* storage blocked */ }
    return k in this.mem ? JSON.parse(this.mem[k]) : d;
  },
  set(k, v) { const s = JSON.stringify(v); this.mem[k] = s; try { localStorage.setItem('ck3_' + k, s); } catch (e) { /* storage blocked */ } }
};

/* -------------------------------------------------------------- options */
const DEFAULT_KEYS = {
  p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', LP: 'KeyU', MP: 'KeyI', HP: 'KeyO',
        LK: 'KeyJ', MK: 'KeyK', HK: 'KeyL', SP: 'Space', START: 'Enter', TAUNT: 'KeyT' },
  p2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', LP: 'Numpad7', MP: 'Numpad8',
        HP: 'Numpad9', LK: 'Numpad4', MK: 'Numpad5', HK: 'Numpad6', SP: 'Numpad0', START: 'NumpadEnter', TAUNT: 'NumpadDecimal' }
};
/* laptop-friendly secondary bindings for player 2 (always active) */
const ALT_KEYS_P2 = { LP: 'Insert', MP: 'Home', HP: 'PageUp', LK: 'Delete', MK: 'End', HK: 'PageDown', SP: 'ShiftRight', TAUNT: 'Backslash' };

const Options = Object.assign({
  difficulty: 4,          // 1..8
  roundsToWin: 2,
  timer: 99,
  musicVol: 0.55,
  sfxVol: 0.8,
  voice: true,
  crt: true,
  dither: true,
  jitter: 1,              // 0 off, 1 normal, 2 heavy
  affine: true,
  res: 1,                 // 0 = 320x180, 1 = 480x270, 2 = 640x360
  control: ['classic', 'classic'],
  keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)),
  showInputs: false,
  touch: 'auto',          // on-screen controls: 'auto' (touch screens), 'on', 'off'
}, Store.get('options', {}));
if (!Options.keys || !Options.keys.p1) Options.keys = JSON.parse(JSON.stringify(DEFAULT_KEYS));
// bindings added in later versions (e.g. TAUNT) fill in for players with older saved keys
for (const p of ['p1', 'p2']) { Options.keys[p] = Options.keys[p] || {}; for (const k in DEFAULT_KEYS[p]) if (!Options.keys[p][k]) Options.keys[p][k] = DEFAULT_KEYS[p][k]; }
function saveOptions() { Store.set('options', Options); }

/* ================================================================ INPUT */
const BUTTONS = ['LP', 'MP', 'HP', 'LK', 'MK', 'HK', 'SP'];
const GAME_KEYS = new Set();
function refreshGameKeys() {
  GAME_KEYS.clear();
  for (const p of ['p1', 'p2']) for (const k in Options.keys[p]) GAME_KEYS.add(Options.keys[p][k]);
  for (const k in ALT_KEYS_P2) GAME_KEYS.add(ALT_KEYS_P2[k]);
  ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Escape', 'Backspace', 'Tab'].forEach(k => GAME_KEYS.add(k));
}
refreshGameKeys();

const Keys = {
  down: new Set(),        // currently held
  hit: new Set(),         // pressed since last frame (so taps shorter than a frame still register)
  typed: [],              // characters typed (for name entry)
  lastCode: null,         // for key rebinding
  init() {
    addEventListener('keydown', e => {
      if (GAME_KEYS.has(e.code) || e.code.startsWith('Numpad')) e.preventDefault();
      if (!e.repeat) { this.down.add(e.code); this.hit.add(e.code); this.lastCode = e.code; }
      if (e.key.length === 1 || e.key === 'Backspace') this.typed.push(e.key);
      if (typeof AudioSys !== 'undefined') AudioSys.unlock();
    }, { passive: false });
    addEventListener('keyup', e => { this.down.delete(e.code); });
    addEventListener('blur', () => this.down.clear());
  },
  held(code) { return this.down.has(code) || this.hit.has(code); },
  endFrame() { this.hit.clear(); this.typed.length = 0; this.lastCode = null; }
};

/* Gamepads: standard mapping. Face/shoulder layout mirrors a 6-button arcade stick. */
const PAD_MAP = { LP: 2, MP: 3, HP: 5, LK: 0, MK: 1, HK: 7, SP: 4, START: 9, SELECT: 8 };   // SELECT / View = taunt
const Pads = {
  state: [],
  poll() {
    const list = (navigator.getGamepads && navigator.getGamepads()) || [];
    const out = [];
    for (const gp of list) { if (gp && gp.connected) out.push(gp); }
    this.state = out;
  },
  get(i) { return this.state[i] || null; },
  btn(gp, i) { const b = gp.buttons[i]; return !!(b && (b.pressed || b.value > 0.5)); }
};

/** Raw device sample for one player slot -> {x:-1..1, y:-1..1 (up=+1), btn:{...}} */
function sampleDevice(slot, opts = {}) {
  const km = Options.keys[slot === 0 ? 'p1' : 'p2'];
  let l = Keys.held(km.left), r = Keys.held(km.right), u = Keys.held(km.up), d = Keys.held(km.down);
  const btn = {};
  for (const b of BUTTONS) btn[b] = Keys.held(km[b]);
  btn.START = Keys.held(km.START);
  let taunt = Keys.held(km.TAUNT);
  if (slot === 1) { for (const b of BUTTONS) if (Keys.held(ALT_KEYS_P2[b])) btn[b] = true; taunt = taunt || Keys.held(ALT_KEYS_P2.TAUNT); }
  if (opts.merged) { // single human: let arrows also drive player 1
    const k2 = Options.keys.p2;
    l = l || Keys.held(k2.left); r = r || Keys.held(k2.right); u = u || Keys.held(k2.up); d = d || Keys.held(k2.down);
  }
  const gp = Pads.get(slot);
  if (gp) {
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    l = l || ax < -0.45 || Pads.btn(gp, 14); r = r || ax > 0.45 || Pads.btn(gp, 15);
    u = u || ay < -0.5 || Pads.btn(gp, 12); d = d || ay > 0.5 || Pads.btn(gp, 13);
    for (const b of BUTTONS) btn[b] = btn[b] || Pads.btn(gp, PAD_MAP[b]);
    btn.START = btn.START || Pads.btn(gp, PAD_MAP.START);
    taunt = taunt || Pads.btn(gp, PAD_MAP.SELECT);
  }
  // the taunt key is a shortcut for the HP+HK chord, so online inputs keep their 7-button encoding
  if (taunt) { btn.HP = true; btn.HK = true; }
  const x = (r ? 1 : 0) - (l ? 1 : 0);
  const y = (u ? 1 : 0) - (d ? 1 : 0);
  return { x, y, btn };
}

/** Per-frame input frame used by fighters: holds + edge presses. Human or AI produce these. */
class InputFrame {
  constructor() { this.x = 0; this.y = 0; this.held = {}; this.press = {}; this.release = {}; }
}

class HumanController {
  constructor(slot, merged) { this.slot = slot; this.merged = merged; this.prev = {}; }
  sample() {
    const s = sampleDevice(this.slot, { merged: this.merged });
    const f = new InputFrame();
    f.x = s.x; f.y = s.y;
    for (const b of BUTTONS) {
      f.held[b] = s.btn[b];
      f.press[b] = s.btn[b] && !this.prev[b];
      f.release[b] = !s.btn[b] && this.prev[b];
    }
    this.prev = s.btn;
    return f;
  }
}

/* ---------------------------------------------------------- menu input */
const MenuInput = {
  repeat: {},           // per action hold counters
  ev: null,
  mouse: { x: 0, y: 0, down: false, click: false, moved: false, wheel: 0 },
  prevPad: [{}, {}],
  /** Poll once per frame; produces edge events (with auto-repeat) for 'any', 'p1' and 'p2'. */
  poll() {
    const ev = { any: {}, p1: {}, p2: {} };
    const k1 = Options.keys.p1, k2 = Options.keys.p2;
    const src = {
      p1: {
        up: [k1.up], down: [k1.down], left: [k1.left], right: [k1.right],
        confirm: [k1.LP, k1.LK, 'Enter', 'Space'], cancel: [k1.MP, k1.MK, 'Escape', 'Backspace'],
        start: [k1.START, 'Escape'], tabL: ['KeyQ'], tabR: ['KeyE'], alt: [k1.HP], alt2: [k1.HK],
        zoomIn: ['Equal', 'NumpadAdd'], zoomOut: ['Minus', 'NumpadSubtract']
      },
      p2: {
        up: [k2.up], down: [k2.down], left: [k2.left], right: [k2.right],
        confirm: [k2.LP, k2.LK, 'NumpadEnter', ALT_KEYS_P2.LP, ALT_KEYS_P2.LK], cancel: [k2.MP, k2.MK, ALT_KEYS_P2.MP, ALT_KEYS_P2.MK],
        start: [k2.START], tabL: [], tabR: [], alt: [k2.HP, ALT_KEYS_P2.HP], alt2: [k2.HK, ALT_KEYS_P2.HK], zoomIn: [], zoomOut: []
      }
    };
    for (const p of ['p1', 'p2']) {
      const slot = p === 'p1' ? 0 : 1;
      const gp = Pads.get(slot);
      const prevPad = this.prevPad[slot];
      const curPad = {};
      for (const a in src[p]) {
        let held = src[p][a].some(c => Keys.down.has(c));
        let hit = src[p][a].some(c => Keys.hit.has(c));
        if (gp) {
          const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
          const g = {
            up: Pads.btn(gp, 12) || ay < -0.5, down: Pads.btn(gp, 13) || ay > 0.5,
            left: Pads.btn(gp, 14) || ax < -0.5, right: Pads.btn(gp, 15) || ax > 0.5,
            confirm: Pads.btn(gp, 0), cancel: Pads.btn(gp, 1), start: Pads.btn(gp, 9),
            tabL: Pads.btn(gp, 4), tabR: Pads.btn(gp, 5), alt: Pads.btn(gp, 2), alt2: Pads.btn(gp, 3),
            zoomIn: Pads.btn(gp, 7), zoomOut: Pads.btn(gp, 6)
          }[a];
          curPad[a] = g;
          held = held || g;
          hit = hit || (g && !prevPad[a]);
        }
        const key = p + a;
        if (held || hit) {
          const n = (this.repeat[key] || 0) + 1;
          this.repeat[key] = n;
          const dirAct = a === 'up' || a === 'down' || a === 'left' || a === 'right';
          if (hit && n === 1 || (dirAct && n > 16 && n % 4 === 0)) { ev[p][a] = true; ev.any[a] = true; }
          else if (hit) { ev[p][a] = true; ev.any[a] = true; }
        } else this.repeat[key] = 0;
      }
      this.prevPad[slot] = curPad;
    }
    // arrows always drive "any" (single player convenience)
    const m = this.mouse;
    ev.mouse = { x: m.x, y: m.y, click: m.click, moved: m.moved, wheel: m.wheel, down: m.down };
    m.click = false; m.moved = false; m.wheel = 0;
    this.ev = ev;
    return ev;
  }
};

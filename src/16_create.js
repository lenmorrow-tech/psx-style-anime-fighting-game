/* =============================================================================
   16_create.js : Create-a-Fighter. Slot browser + tabbed editor with a live
   3D turntable preview (rebuilt on change), live anime portrait, moveset
   picker with animation preview, combo-route builder that writes chain /
   cancel rules, and save -> test in Training or Versus. Also: combo trial
   tracking for custom routes inside Training.
   ========================================================================== */

const MAX_CUSTOMS = 8;
const SWATCHES = ['#ffffff', '#f2efe6', '#e8e8e8', '#c4c4cc', '#a0a0aa', '#606070', '#4a4a56', '#2c3038', '#2a2a3a', '#222226', '#1a1a22', '#16141a', '#0b0710',
  '#ffb0b0', '#ff6a6a', '#ff3a3a', '#e01a1a', '#c4202c', '#a80c1e', '#7a1a1a', '#6a0a2a', '#4a0a12', '#8a2a4a',
  '#ff5a00', '#e05a2a', '#c4440a', '#8a3010', '#ff8a2a', '#ffa060', '#ffa800', '#ffd0a0', '#ffe8a0', '#ffe600', '#ffd23a', '#ffc400', '#f0c040', '#c89a0a', '#c8a040',
  '#e8e0a0', '#c8b890', '#a8743a', '#a07a4a', '#6a4a2a', '#4a2410', '#3a2a1a', '#8a7a6a', '#8a7a3a', '#5a5a3a', '#4a5410', '#3a4a2a',
  '#d8ff4a', '#9ae000', '#7cff4a', '#3ad870', '#16a030', '#008a4a', '#1e5a3a', '#0e4a22', '#00b8a0', '#007a7a', '#004a52', '#a0ffd8',
  '#5affff', '#00c8ff', '#9ac8ff', '#30a0e0', '#0047ab', '#4a6a9a', '#2a5aff', '#1a3acc', '#2a3a4a', '#14284a', '#1a2a6a', '#0a1640', '#2a1aa0',
  '#6a4aff', '#7a3aff', '#6a0ad0', '#3a0a8a', '#3a1a6a', '#7a1aa0', '#4a0a4a', '#b34dff', '#c05aff', '#e0008a', '#c0007a', '#ff1a6a', '#ff3fa4', '#f06ab0', '#ffb0d0'];
const EYE_COLS = ['#3a2618', '#5a3a1a', '#1a1010', '#a07a4a', '#6a8a3a', '#3ad870', '#3a8a8a', '#2a5aff', '#8ab0d0', '#7a7a8a', '#ff3a3a', '#ff7a2a', '#ffd23a', '#c0a040', '#b34dff', '#ff3fa4', '#5affff', '#ffffff',
  '#c00a1a', '#e08a00', '#d8a400', '#7a5a1a', '#008a4a', '#00807a', '#0047ab', '#6a0ad0', '#e0008a'];
const HAIR_COLS = ['#0e0e14', '#1c1824', '#3a2416', '#4a3020', '#6a3a1a', '#8a4a2a', '#a0602a', '#c86a2a', '#e8c070', '#f0d8a0', '#f0f0f0', '#d8d8d0', '#9a9aa6',
  '#ff3a3a', '#6a1a2a', '#ff7a2a', '#ff3fa4', '#ffb0d0', '#b0a0ff', '#7a3aff', '#2a5aff', '#1a2a5a', '#a0e8ff', '#5affe0', '#3ad870', '#2a8a5a', '#ffd23a',
  '#0a0e24', '#6a160a', '#b8400e', '#c00a1a', '#4a0618', '#ff5a00', '#d89a1a', '#ffb800', '#0a46ff', '#10184a', '#008080', '#0a7a3a', '#5ad000', '#5a0ab0', '#d0007a'];
/* one-tap colorways for the COLORS tab: primary, secondary, accent, outer, wrap/trim, metal, aura */
const COLOR_PRESETS = {
  'Street Classic': ['#f2efe6', '#2a2a3a', '#c4202c', '#2a3a4a', '#f2efe6', '#c8c8d0', '#58d8ff'],
  'Neon Night': ['#1a1a22', '#2a1a4a', '#ff3fa4', '#5affff', '#5affff', '#d8d8e0', '#ff3fa4'],
  'Sunset Riot': ['#ff8a2a', '#3a1a2a', '#ffd23a', '#c4202c', '#ffe8a0', '#f0c040', '#ff8a2a'],
  'Urban Camo': ['#5a5a3a', '#3a4a2a', '#c8b890', '#3a2a1a', '#c8b890', '#8a7a6a', '#d8ff4a'],
  'Royal Gold': ['#3a1a6a', '#1a1a22', '#f0c040', '#7a3aff', '#f0c040', '#f0c040', '#ffd23a'],
  'Ice Cold': ['#e8e8e8', '#9ac8ff', '#2a5aff', '#14284a', '#ffffff', '#c4c4cc', '#9ac8ff'],
  'Blood Moon': ['#1a1a22', '#7a1a1a', '#ff3a3a', '#0b0710', '#c4202c', '#a0a0aa', '#ff3a3a'],
  'Toxic': ['#1a1a22', '#1e5a3a', '#7cff4a', '#2a2a3a', '#d8ff4a', '#a0a0aa', '#7cff4a'],
  'Monochrome': ['#e8e8e8', '#1a1a22', '#ffffff', '#0b0710', '#a0a0aa', '#c4c4cc', '#ffffff'],
  'Candy Pop': ['#ffb0d0', '#9ac8ff', '#ff3fa4', '#a0ffd8', '#ffffff', '#ffe8a0', '#f06ab0'],
  'Jade Temple': ['#1a1a24', '#1e5a3a', '#3affa0', '#c4202c', '#f0e8d8', '#c8a040', '#3affa0'],
  'Ring Royalty': ['#ff3fa4', '#1a1a2a', '#ff3fa4', '#1a1a2a', '#ffd23a', '#ffd23a', '#ff3fa4'],
  'Desert Storm': ['#e8e0a0', '#a07a4a', '#e05a2a', '#6a4a2a', '#ffd0a0', '#c8a040', '#ffa060'],
  'Deep Sea': ['#14284a', '#00b8a0', '#5affff', '#1a2a6a', '#a0ffd8', '#9ac8ff', '#00b8a0'],
  'Crimson Fury': ['#a80c1e', '#16141a', '#ffc400', '#4a0a12', '#16141a', '#c8c8d0', '#ff3a1a'],
  'Cobalt Strike': ['#0047ab', '#0a1640', '#ff5a00', '#1a3acc', '#f2efe6', '#c4c4cc', '#00c8ff'],
  'Emerald Gang': ['#008a4a', '#16141a', '#ffc400', '#0e4a22', '#16141a', '#d8a400', '#3aff7a'],
  'Ultraviolet': ['#3a0a8a', '#16141a', '#e0008a', '#6a0ad0', '#e0008a', '#c8c8d0', '#c040ff'],
  'Hazard': ['#ffc400', '#16141a', '#16141a', '#ff5a00', '#16141a', '#a0a0aa', '#ffe600'],
  'Burnt Brick': ['#c4440a', '#2a1a10', '#ffa800', '#8a3010', '#4a2410', '#c8a040', '#ff6a00'],
  'Magenta Rush': ['#e0008a', '#0a1640', '#00c8ff', '#16141a', '#00c8ff', '#d8d8e0', '#ff1a6a'],
  'Forest Ops': ['#4a5410', '#0e4a22', '#ff5a00', '#2a2410', '#8a7a3a', '#6a6a5a', '#9ae000'],
  'Oxblood': ['#4a0a12', '#16141a', '#d8a400', '#6a0a2a', '#d8a400', '#d8a400', '#ff1a3a'],
  'Teal Wave': ['#007a7a', '#0a1640', '#ffa800', '#004a52', '#f2efe6', '#c4c4cc', '#00e8d0'],
  'Racing Red': ['#e01a1a', '#f2efe6', '#16141a', '#e01a1a', '#16141a', '#c8c8d0', '#ff3a1a'],
};
const COLOR_KEYS = ['primary', 'secondary', 'accent', 'outer', 'wrap', 'metal', 'glow'];
const CAF_TABS = ['BODY', 'FACE', 'HAIR', 'OUTFIT', 'COLORS', 'MOVES', 'COMBOS', 'SAVE'];
const SPECIAL_INPUTS = ['236P', '236K', '214P', '214K', '623P', '623K', '421P', '421K', '41236P', '41236K', '63214P', '63214K'];
const CMD_INPUTS = ['6MP', '6HP', '6LK', '6MK', '6HK', '4MP', '4HP', '4MK', '4HK'];
const MODERN_SLOTS = ['N', 'F', 'D', 'B'];
const ROUTE_TOKENS = ['—', 'LP', 'MP', 'HP', 'LK', 'MK', 'HK', 'cLP', 'cMP', 'cHP', 'cLK', 'cMK', 'cHK', 'jMP', 'jHP', 'jMK', 'jHK', 'CMD', 'SP1', 'SP2', 'SP3', 'SP4', 'SUPER', 'ULT'];
const THEME_IDS = ['custom', 'hayato', 'volt', 'grimm', 'pim', 'shiki', 'deuce', 'nova', 'bao', 'rook', 'tora', 'iara', 'moth', 'sora', 'dozer', 'echo', 'braxton', 'lin', 'remy', 'tala', 'kirana', 'tejas', 'boss', 'magna', 'zoraku'];
const PART_NAMES = { gi: 'Karate gi', torngi: 'Torn gi', sleevelessgi: 'Sleeveless gi', rolledgi: 'Rolled gi', tshirt: 'T-shirt', sportsbra: 'Sports bra', gipants: 'Gi pants', kenpo: 'Baggy gi pants', tattered: 'Tattered shorts', fightshorts: 'Dragon fight shorts', shinwraps: 'Shin wraps', wild: 'Wild spikes', tousled: 'Tousled crop', demonmane: 'Demon mane', risingmane: 'Rising mane', warrior: 'Warrior', slash: 'Long slash', zori: 'Wrapped zori', capback: 'Backwards cap', blackbelt: 'Black belt', champ: 'Champion belt',
  snapback: 'Snapback cap', durag: 'Durag', luchamask: 'Lucha mask', buttonup: 'Open shirt', qipao: 'Tang jacket', mesh: 'Mesh top', jersey: 'Jersey', turtleneck: 'Turtleneck', kimono: 'Kimono',
  bomber: 'Bomber jacket', leather: 'Leather jacket', varsity: 'Varsity jacket', haori: 'Haori', puffer: 'Puffer jacket', track: 'Track jacket', baggy: 'Baggy jeans', camo: 'Camo pants', ripped: 'Ripped jeans',
  chainbelt: 'Chain belt', mawashi: 'Mawashi', utility: 'Utility belt', mma: 'MMA gloves', hightops: 'High-tops', combat: 'Combat boots', wrestling: 'Wrestling boots', geta: 'Geta sandals', tabi: 'Tabi',
  headphones: 'Headphones', dogtags: 'Dog tags', spikecollar: 'Spike collar', shoulderpad: 'Shoulder pad', eyeblack: 'Eye black', calavera: 'Calavera', kabuki: 'Kabuki lines', warpaint: 'War paint',
  flannel: 'Flannel shirt', sweater: 'Cable sweater', denim: 'Denim jacket', gakuran: 'Gakuran', parka: 'Fur parka', windbreaker: 'Windbreaker',
  trackpants: 'Track pants', leatherpants: 'Leather pants', plaidskirt: 'Plaid skirt', slides: 'Slides + socks', skate: 'Skate shoes', bucket: 'Bucket hat', flatcap: 'Flat cap', hardhat: 'Hard hat', horns: 'Demon horns', shackles: 'Broken shackles', veins: 'Glowing veins', cracks: 'Glowing cracks', sticks: 'Rattan sticks', cane: 'Walking cane', boxing: 'Boxing gloves', messy: 'Messy spikes', crop: 'Spiky crop', shaggy: 'Shaggy spikes', hightop: 'Hi-top fade', sidepart: 'Side part', sidetail: 'Side ponytail', twists: 'Sponge twists', fringe: 'Cropped fringe',
  facialHair: 'Facial hair', spacebuns: 'Space buns', topknot: 'Topknot', fauxhawk: 'Faux-hawk', pompadour: 'Pompadour', cornrows: 'Cornrows', undercut: 'Undercut', hime: 'Hime cut', wolf: 'Wolf cut', curtains: 'Curtain bangs', bob: 'Bob',
  vline: 'V-line', droopy: 'Droopy (tareme)', hooded: 'Hooded', gritted: 'Gritted teeth', grin: 'Big grin', open: 'Battle yell', slit: 'Slit brow', bushy: 'Bushy' };
/** picking a garment in the editor dresses it in its natural colour (still editable on the COLORS tab) */
const GARMENT_COLORS = {
  bottom: { jeans: { secondary: '#3a5a9a' }, ripped: { secondary: '#5a7ab0' }, baggy: { secondary: '#2a3a62' }, cargo: { secondary: '#7a6a44' }, camo: { secondary: '#5a5e3a' },
    sweats: { secondary: '#6a6a72' }, trackpants: { secondary: '#14246a' }, leatherpants: { secondary: '#16141a' }, tights: { secondary: '#16141a' }, hakama: { secondary: '#1c2440' },
    gipants: { secondary: '#f0ece0' }, kenpo: { secondary: '#17161c' }, plaidskirt: { secondary: '#7a1424' } },
  top: { flannel: { primary: '#b41e24' }, sweater: { primary: '#d8ccb0' }, hoodie: { primary: '#5a5a64' }, gi: { primary: '#f0ece0' }, turtleneck: { primary: '#16141c' } },
  outer: { denim: { outer: '#4a6ea8' }, leather: { outer: '#18161c' }, bomber: { outer: '#3e4a2a' }, gakuran: { outer: '#14141c' }, parka: { outer: '#4a5230' },
    windbreaker: { outer: '#1a2a6a' }, puffer: { outer: '#c02030' }, varsity: { outer: '#7a1020' }, coat: { outer: '#3a3a44' }, jacket: { outer: '#8a5a2a' }, track: { outer: '#1a3a9a' } },
};
/** labels for part ids that mean different things in different slots */
const PART_NAMES_BY_KEY = { belt: { leather: 'Leather belt' }, feet: { tape: 'Taped feet' }, hands: { tape: 'Taped fists' }, face: { long: 'Long', round: 'Round', soft: 'Soft', pear: 'Pear', boxy: 'Boxy', gaunt: 'Gaunt' }, eyes: { round: 'Round', cat: 'Cat eyes', sparkle: 'Sparkle', beady: 'Beady', tired: 'Tired', demon: 'Demon' }, brows: { straight: 'Straight', worried: 'Worried' }, mouth: { smile: 'Smile', snarl: 'Snarl', tongue: 'Tongue out', ragefangs: 'Angry fangs' }, acc1: { kanji: 'Back kanji' }, acc2: { kanji: 'Back kanji' } };
const nice = v => typeof v === 'string' ? (PART_NAMES[v] || v.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())) : String(v);
const RANDOM_NAMES = ['NOVA', 'RAZOR', 'KITE', 'BRICK', 'MONA', 'JINX', 'TORA', 'DRIFT', 'OBI', 'SABLE', 'ROOK', 'ZEKE', 'MAKO', 'VEX', 'ONYX', 'KAI', 'LUMA', 'BLAZE', 'SKETCH', 'TANK'];

/* ---------------------------------------------------- route helpers */
function routeTokenInfo(tok) {
  if (!tok || tok === '—') return null;
  if (tok === 'SUPER' || tok === 'ULT') return { kind: tok === 'SUPER' ? 'super' : 'ult' };
  if (tok === 'CMD') return { kind: 'cmd' };
  if (tok.startsWith('SP')) return { kind: 'special', slot: +tok[2] - 1 };
  const post = tok[0] === 'c' ? 'crouch' : tok[0] === 'j' ? 'air' : 'stand';
  const btn = post === 'stand' ? tok : tok.slice(1);
  return { kind: 'normal', btn, post, str: btn[0] };
}
const STR_RANK = { L: 0, M: 1, H: 2 };
/** classify the link between two route steps: 'chain' | 'link' | 'cancel' | 'super' | 'custom' | 'bad' */
function routeLink(a, b, build) {
  const A = routeTokenInfo(a), Bn = routeTokenInfo(b);
  if (!A || !Bn) return 'bad';
  if (Bn.kind === 'super' || Bn.kind === 'ult') return A.kind === 'super' || A.kind === 'ult' ? 'bad' : 'super';
  if (A.kind === 'super' || A.kind === 'ult') return 'bad';
  if (A.kind === 'special') return 'bad';
  if (A.kind === 'normal' && A.post === 'air') return Bn.kind === 'normal' && Bn.post === 'air' ? 'bad' : (Bn.kind === 'special' && !(SPECIALS[(build.specials[Bn.slot] || {}).id] || {}).airOnly ? 'link' : Bn.kind === 'special' ? 'bad' : 'link');
  if (Bn.kind === 'normal' && Bn.post === 'air') return 'bad';
  if (Bn.kind === 'special') {
    const sp = build.specials[Bn.slot]; if (!sp || !SPECIALS[sp.id] || SPECIALS[sp.id].airOnly) return 'bad';
    if (A.kind === 'cmd') return 'bad';
    return DEFAULT_SC[A.btn] ? 'cancel' : 'custom';
  }
  if (A.kind === 'cmd' || Bn.kind === 'cmd') return Bn.kind === 'cmd' && A.kind === 'normal' && A.str === 'L' ? 'link' : 'bad';
  // normal -> normal
  if (A.btn === Bn.btn) return 'bad';
  if (STR_RANK[Bn.str] < STR_RANK[A.str]) return 'bad';
  if ((DEFAULT_CHAINS[A.btn] || []).includes(Bn.btn)) return 'chain';
  if (A.str === 'H' && Bn.str === 'H') return 'bad';
  return 'custom';
}
/** derive chain + cancel tables from the combo routes */
function deriveCombos(build) {
  const chains = JSON.parse(JSON.stringify(DEFAULT_CHAINS)), sc = Object.assign({}, DEFAULT_SC);
  for (const r of build.routes || []) {
    for (let i = 0; i + 1 < r.length; i++) {
      const kind = routeLink(r[i], r[i + 1], build), A = routeTokenInfo(r[i]), Bn = routeTokenInfo(r[i + 1]);
      if (kind === 'custom' && Bn.kind === 'normal') { if (!chains[A.btn].includes(Bn.btn)) chains[A.btn].push(Bn.btn); }
      if (kind === 'custom' && Bn.kind === 'special') sc[A.btn] = true;
    }
  }
  return { chains, sc };
}
function routeLabel(tok, build) {
  const i = routeTokenInfo(tok); if (!i) return '';
  if (i.kind === 'special') { const s = build.specials[i.slot]; return s && SPECIALS[s.id] ? SPECIALS[s.id].name : 'SP' + (i.slot + 1); }
  if (i.kind === 'super') return SUPERS[build.super] ? SUPERS[build.super].name : 'Super';
  if (i.kind === 'ult') return ULTIMATES[build.ultimate] ? ULTIMATES[build.ultimate].name : 'Ultimate';
  if (i.kind === 'cmd') { const c = build.cmd[0]; return c && NORMALS[c.id] ? NORMALS[c.id].name : 'Command'; }
  return (i.post === 'crouch' ? '↓' : i.post === 'air' ? 'Jump ' : '') + i.btn;
}

/* ---------------------------------------------------- combo trial tracking (training) */
/** token describing the move a fighter is performing (matches ROUTE_TOKENS) */
function moveToken(f) {
  const m = f.move; if (!m) return null;
  if (m.kind === 'normal') {
    if (m.cmd) return 'CMD';
    const b = (f.moveInfo && f.moveInfo.btn) || f.lastChain || '';
    return (m.posture === 'air' ? 'j' : m.posture === 'crouch' ? 'c' : '') + b;
  }
  if (m.kind === 'special') { const i = f.kit.specials.findIndex(s => s.id === m.id); return 'SP' + (i + 1); }
  if (m.kind === 'super') return 'SUPER';
  if (m.kind === 'ultimate') return 'ULT';
  return null;
}
Battle.prototype.logCombo = function (att, inCombo, proj) {
  if (!inCombo || !att.comboLog) { att.comboLog = []; att.comboSerial = -1; }
  const serial = proj ? proj.serial : att.moveSerial;
  if (att.comboSerial === serial) return;
  att.comboSerial = serial;
  const t = proj ? proj.token : moveToken(att); if (t) att.comboLog.push(t);
  if (!this.training || att.slot !== 0 || !att.def.routes) return;
  // check trials
  const tr = this.trials || (this.trials = { idx: 0, best: 0, cleared: {} });
  const route = att.def.routes[tr.idx]; if (!route) return;
  const log = att.comboLog;
  let k = 0;
  // longest prefix of the route matched by the end of the log (jump-ins may start a combo late)
  for (let start = 0; start < log.length; start++) {
    let n = 0; while (n < route.length && start + n < log.length && log[start + n] === route[n]) n++;
    if (start + n === log.length) k = Math.max(k, n);
  }
  tr.best = k;
  if (k >= route.length && !tr.cleared[tr.idx]) {
    tr.cleared[tr.idx] = true; tr.flash = 90;
    this.fx.pop('TRIAL CLEAR!', att.x, 2.4, { color: '#7cff4a', big: true, len: 80 });
    SFX.play('bell'); Announcer.say('Excellent!', { pitch: 0.6 });
  }
};
/** per logic tick (training): trial selection with Q / E, progress reset after the combo drops */
Battle.prototype.trialTick = function () {
  const f = this.fighters[0], routes = f.def.routes;
  if (!routes || !routes.length || this.paused) return;
  const tr = this.trials || (this.trials = { idx: 0, best: 0, cleared: {} });
  const ev = MenuInput.ev && MenuInput.ev.p1;
  if (ev && ev.tabR) { tr.idx = (tr.idx + 1) % routes.length; tr.best = 0; SFX.play('move'); }
  if (ev && ev.tabL) { tr.idx = (tr.idx + routes.length - 1) % routes.length; tr.best = 0; SFX.play('move'); }
  if (f.state !== 'attack' && this.fighters[1].combo === 0 && tr.best && !tr.hold) tr.hold = 60;
  if (tr.hold && --tr.hold <= 0) { tr.best = 0; tr.hold = 0; }
  if (tr.flash) tr.flash--;
};
HUD.prototype.drawTrials = function (ctx) {
  const B = this.B, f = B.fighters[0], routes = f.def.routes;
  if (!B.training || !routes || !routes.length) return;
  const tr = B.trials || (B.trials = { idx: 0, best: 0, cleared: {} });
  const r = routes[tr.idx], x = UI_W - 170, y = 74;
  ctx.fillStyle = 'rgba(11,7,16,0.78)'; ctx.fillRect(x - 6, y - 10, 168, 22 + r.length * 13);
  inkText(ctx, `COMBO TRIAL ${tr.idx + 1}/${routes.length}  (Q/E)`, x, y, 9, tr.cleared[tr.idx] ? '#7cff4a' : '#ffd23a', 'left', { lw: 2 });
  r.forEach((t, i) => {
    const done = i < tr.best, col = done ? '#7cff4a' : '#ffffff';
    inkText(ctx, (done ? '✔ ' : '  ') + routeLabel(t, f.def), x + 4, y + 14 + i * 13, 9, col, 'left', { lw: 2, italic: false, weight: 700, family: 'Verdana, sans-serif' });
  });
  if (tr.flash) { drawGraffiti(ctx, 'CLEAR!', x + 80, y + 20 + r.length * 13, 22, { fill: ['#ffffff', '#7cff4a'], drips: false }, 1, Math.min(1, tr.flash / 20)); }
};

/* ---------------------------------------------------- editor rows */
function cafRows(scene) {
  const b = scene.build, S = b.spec, C = b.colors, body = S.body;
  const choice = (label, arr, get, set, o = {}) => Object.assign({ label, kind: 'choice', vals: arr, get, set }, o);
  const part = (label, key) => choice(label, PARTS[key === 'acc1' || key === 'acc2' ? 'acc' : key], () => S[key], v => { S[key] = v; const gc = GARMENT_COLORS[key] && GARMENT_COLORS[key][v]; if (gc) Object.assign(C, gc); }, PART_NAMES_BY_KEY[key] ? { fmt: v => PART_NAMES_BY_KEY[key][v] || nice(v) } : {});
  const num = (label, key, min, max, step) => ({ label, kind: 'num', min, max, step, get: () => body[key] ?? DEFAULT_SPEC.body[key] ?? 1, set: v => { body[key] = +v.toFixed(2); } });
  const col = (label, key, list = SWATCHES) => ({ label, kind: 'color', vals: list, get: () => C[key], set: v => { C[key] = v; } });
  switch (CAF_TABS[scene.tab]) {
    case 'BODY': return [
      choice('BUILD', PARTS.build, () => body.build, v => { body.build = v; }),
      num('HEIGHT', 'height', 0.86, 1.14, 0.02), num('SHOULDERS', 'shoulders', 0.8, 1.25, 0.03), num('WAIST', 'waist', 0.8, 1.25, 0.03),
      num('ARMS', 'arms', 0.85, 1.2, 0.03), num('LEGS', 'legs', 0.88, 1.14, 0.02), num('HEAD SIZE', 'head', 0.88, 1.18, 0.02),
      num('NECK', 'neck', 0.8, 1.35, 0.05), num('NECK LENGTH', 'neckLen', 0.8, 1.3, 0.05), num('HAND SIZE', 'hand', 0.85, 1.4, 0.05), num('CHEST', 'bust', 0, 1, 0.25),
      col('SKIN TONE', 'skin', SKIN_TONES),
    ];
    case 'FACE': return [
      part('FACE SHAPE', 'face'), part('EYES', 'eyes'), col('EYE COLOR', 'eye', EYE_COLS), part('BROWS', 'brows'), part('MOUTH', 'mouth'),
      part('SCAR', 'scar'), part('FACIAL HAIR', 'facialHair'), part('FACE PAINT', 'facePaint'),
      choice('PREVIEW DAMAGE', [0, 1, 2, 3], () => scene.dmgPreview, v => { scene.dmgPreview = v; scene.applyDamagePreview(); }, { fmt: v => ['CLEAN', 'LIGHT', 'HEAVY', 'CRITICAL'][v], noRebuild: true }),
      choice('EXPRESSION', ['neutral', 'shout', 'hurt', 'win', 'ko'], () => scene.expr, v => { scene.expr = v; }, { noRebuild: true }),
    ];
    case 'HAIR': return [part('HAIR STYLE', 'hair'), col('HAIR COLOR', 'hair', HAIR_COLS), part('HEADWEAR', 'headwear')];
    case 'OUTFIT': return [part('TOP', 'top'), part('OUTER LAYER', 'outer'), part('BOTTOM', 'bottom'), part('BELT', 'belt'), part('HANDS', 'hands'),
      part('FEET', 'feet'), part('ACCESSORY 1', 'acc1'), part('ACCESSORY 2', 'acc2'), part('WEAPON', 'weapon')];
    case 'COLORS': return [choice('QUICK COLORWAY', ['—'].concat(Object.keys(COLOR_PRESETS)), () => (Object.keys(COLOR_PRESETS).find(k => COLOR_PRESETS[k].every((c, i) => C[COLOR_KEYS[i]] === c)) || '—'),
        v => { if (COLOR_PRESETS[v]) COLOR_PRESETS[v].forEach((c, i) => { C[COLOR_KEYS[i]] = c; }); }, { fmt: v => v === '—' ? '— custom —' : v }),
      col('PRIMARY', 'primary'), col('SECONDARY', 'secondary'), col('ACCENT', 'accent'), col('OUTER LAYER', 'outer'),
      col('WRAPS / TRIM', 'wrap'), col('METAL', 'metal'), col('KI / AURA', 'glow')];
    case 'MOVES': {
      const rows = [
        choice('FIGHTING STYLE', STYLE_LIST.filter(s => !BOSS_STYLES.includes(s)), () => b.style, v => { b.style = v; }, { fmt: v => STYLE_NAMES[v] || v, anim: 'idle' }),
        choice('COMMAND NORMAL', ['none'].concat(CMD_NORMALS), () => (b.cmd[0] || {}).id || 'none', v => { if (v === 'none') b.cmd = []; else b.cmd = [{ input: (b.cmd[0] || {}).input || '6MP', id: v }]; }, { fmt: v => v === 'none' ? '—' : NORMALS[v].name, noRebuild: true, anim: () => b.cmd[0] && { table: 'n', id: b.cmd[0].id } }),
        choice('  CMD INPUT', CMD_INPUTS, () => (b.cmd[0] || {}).input || '6MP', v => { if (b.cmd[0]) b.cmd[0].input = v; }, { fmt: v => inputLabel(v), noRebuild: true }),
      ];
      for (let i = 0; i < 4; i++) {
        rows.push(choice('SPECIAL ' + (i + 1), ['none'].concat(SPECIAL_LIST), () => (b.specials[i] || {}).id || 'none', v => scene.setSpecial(i, v),
          { fmt: v => v === 'none' ? '—' : SPECIALS[v].name + (SPECIALS[v].airOnly ? ' (air)' : ''), noRebuild: true, anim: () => b.specials[i] && { table: 's', id: b.specials[i].id } }));
        rows.push(choice('  INPUT', SPECIAL_INPUTS, () => (b.specials[i] || {}).input || '236P', v => { if (b.specials[i]) b.specials[i].input = v; }, { fmt: v => inputLabel(v) + '   [SP' + (MODERN_SLOTS[i] === 'N' ? '' : '+' + MODERN_LABEL[MODERN_SLOTS[i]]) + ']', noRebuild: true, warn: () => scene.inputConflict(i) }));
      }
      rows.push(choice('SUPER ART', SUPER_LIST, () => b.super, v => { b.super = v; }, { fmt: v => SUPERS[v].name, noRebuild: true, anim: () => ({ table: 'S', id: b.super }) }));
      rows.push(choice('ULTIMATE', ULT_LIST, () => b.ultimate, v => { b.ultimate = v; }, { fmt: v => ULTIMATES[v].name + (ULTIMATES[v].cine ? ' ✦' : ''), noRebuild: true, anim: () => ({ table: 'U', id: b.ultimate }) }));
      return rows;
    }
    case 'COMBOS': {
      const R0 = b.routes[scene.route] || (b.routes[scene.route] = []);
      const rows = [choice('ROUTE', [0, 1, 2], () => scene.route, v => { scene.route = v; scene.animPlay = null; }, { fmt: v => 'COMBO ' + (v + 1) + ' / 3', noRebuild: true })];
      for (let i = 0; i < 6; i++) {
        rows.push(choice('STEP ' + (i + 1), ROUTE_TOKENS, () => R0[i] || '—', v => scene.setStep(i, v), {
          fmt: v => v === '—' ? '— end —' : v + '   ' + (routeLabel(v, b).length > 2 ? routeLabel(v, b) : ''), noRebuild: true,
          tag: () => i > 0 && R0[i] ? routeLink(R0[i - 1], R0[i], b) : null, hidden: i > R0.length,
        }));
      }
      rows.push({ label: 'PLAY ROUTE', kind: 'action', act: () => scene.playRoute() });
      rows.push({ label: 'CLEAR ROUTE', kind: 'action', act: () => { b.routes[scene.route] = []; SFX.play('cancel'); } });
      return rows.filter(r => !r.hidden);
    }
    case 'SAVE': return [
      { label: 'NAME', kind: 'text', get: () => b.name },
      { label: 'RANDOM NAME', kind: 'action', act: () => { b.name = pick(RANDOM_NAMES); scene.portraitDirty = true; } },
      { label: 'RANDOMIZE LOOK', kind: 'action', act: () => scene.randomize() },
      choice('THEME MUSIC', THEME_IDS, () => b.theme, v => { b.theme = v; Music.play(v); }, { fmt: v => v === 'custom' ? 'LAB BEAT' : v === 'boss' ? 'BLACK SUN' : v.toUpperCase() + ' THEME', noRebuild: true }),
      choice('HOME STAGE', STAGE_LIST, () => b.stage, v => { b.stage = v; }, { fmt: v => STAGES[v].name, noRebuild: true }),
      { label: 'SAVE', kind: 'action', act: () => scene.save() },
      { label: 'SAVE & TEST IN TRAINING', kind: 'action', act: () => scene.save('training') },
      { label: 'SAVE & FIGHT CPU', kind: 'action', act: () => scene.save('versus') },
      { label: scene.slot >= 0 ? 'DELETE FIGHTER' : 'DISCARD', kind: 'action', act: () => scene.remove(), danger: true },
      { label: 'EXIT', kind: 'action', act: () => scene.exitEditor() },
    ];
  }
  return [];
}

/* ---------------------------------------------------- scene */
class CreateScene {
  constructor(o = {}) {
    this.t = 0; this.view = o.edit != null ? 'edit' : 'slots'; this.sel = 0;
    this.customs = loadCustoms();
    if (o.edit != null) this.openEditor(o.edit);
  }
  enter() { Music.play(this.view === 'edit' && this.build ? this.build.theme : 'custom'); }
  exit() { this.disposeModel(); }
  /* ---------------- slots */
  updateSlots(ev) {
    const n = this.customs.length, items = n + (n < MAX_CUSTOMS ? 1 : 0) + 1;
    const r = UI.list(ev, items, this.sel, i => this.slotRect(i));
    this.sel = r.sel;
    if (r.back || UI.backButton(R.fgCtx, ev)) { SFX.play('cancel'); Game.go(new MainMenuScene(4)); return; }
    if (r.act) {
      SFX.play('confirm');
      if (this.sel < n) this.openEditor(this.sel);
      else if (this.sel === n && n < MAX_CUSTOMS) this.openEditor(-1);
      else Game.go(new MainMenuScene(4));
    }
  }
  slotRect(i) { return [30 + (i % 3) * 196, 70 + Math.floor(i / 3) * 84, 180, 72]; }
  renderSlots(ctx) {
    drawWallBG(R.bgCtx, this.t, 'rgba(10,6,16,0.55)');
    drawGraffiti(ctx, 'CREATE-A-FIGHTER', UI_W / 2, 30, 28, { fill: ['#ffffff', '#5affff', '#2a6aff'], drips: true });
    inkText(ctx, `${this.customs.length} / ${MAX_CUSTOMS} SLOTS USED`, UI_W / 2, 54, 9, '#ffd23a', 'center', { lw: 2 });
    const n = this.customs.length, items = n + (n < MAX_CUSTOMS ? 1 : 0) + 1;
    for (let i = 0; i < items; i++) {
      const [x, y, w, h] = this.slotRect(i), sel = i === this.sel;
      UI.plate(ctx, x, y, w, h, sel ? '#ff3fa4' : 'rgba(30,24,44,0.92)', { slant: 8 });
      if (i < n) {
        const c = this.customs[i], d = customToDef(c, i), look = fighterLook(d, 0, 0);
        ctx.drawImage(getPortrait(d.id + ':0:0', look, 64, sel ? 'shout' : 'neutral', 0, d.color), x + 10, y + 4);
        inkText(ctx, d.name, x + 82, y + 22, 15, '#ffffff', 'left', { lw: 3 });
        inkText(ctx, STYLE_NAMES[d.style] || d.style, x + 82, y + 42, 8, '#ffd23a', 'left', { lw: 2 });
        inkText(ctx, 'EDIT ▶', x + 82, y + 58, 8, '#c8c8d8', 'left', { lw: 2 });
      } else if (i === n && n < MAX_CUSTOMS) {
        drawGraffiti(ctx, '+ NEW', x + w / 2, y + h / 2 - 4, 26, { fill: ['#ffffff', '#7cff4a'], drips: false });
        inkText(ctx, 'BUILD A FIGHTER FROM SCRATCH', x + w / 2, y + h - 12, 7, '#ffffff', 'center', { lw: 2 });
      } else inkText(ctx, 'BACK', x + w / 2, y + h / 2, 16, '#ffffff', 'center', { lw: 3 });
    }
    UI.backButton(ctx, null);
  }
  /* ---------------- editor */
  openEditor(i) {
    this.slot = i;
    const src = i >= 0 ? this.customs[i] : newCustomBuild();
    this.build = JSON.parse(JSON.stringify(src));
    const b = this.build;
    b.spec = normSpec(b.spec); b.colors = Object.assign({}, DEFAULT_COLORS, b.colors);
    if (!b.routes) b.routes = [['cLK', 'cMK', 'SP1'], ['MP', 'HP', 'SP2'], ['jHK', 'HP', 'SP3', 'SUPER']];
    if (!b.theme) b.theme = 'custom'; if (!b.stage) b.stage = 'alley';
    this.view = 'edit'; this.tab = 0; this.row = 0; this.scroll = 0; this.route = 0;
    this.dmgPreview = 0; this.expr = 'neutral'; this.typing = false;
    this.rot = 0; this.drag = null; this.animPlay = null; this.msg = null;
    this.zoomT = 0; this.zoomZ = 0; this.zHover = null; this.camUp = null; this.camFace = null; this.rotGoal = null;
    this.setupPreview(); this.rebuild();
    Music.play(b.theme);
  }
  setupPreview() {
    if (this.scene3) return;
    this.scene3 = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 60);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 0.16, 10), psxMat({ map: cachedTex('cafPed', 64, 64, (x, w, h, r) => Paint.concrete(x, w, h, r)), rep: [3, 0.4] }));
    ped.position.y = -0.08; this.scene3.add(ped);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 20), psxMat({ unlit: true, tint: '#5affff', transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.005; this.scene3.add(ring); this.ring = ring;
    this.holder = new THREE.Group(); this.scene3.add(this.holder);
    this.P = Pose.make();
  }
  disposeModel() {
    if (!this.fm) return;
    this.holder.remove(this.fm.root);
    this.fm.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    if (this.fm.tex) this.fm.tex.dispose();
    this.fm = null;
  }
  rebuild() {
    this.disposeModel();
    const b = this.build;
    this.fm = buildFighterModel(b.spec, b.colors, 7);
    this.fm.root.rotation.y = YAW;
    this.holder.add(this.fm.root);
    if (this.dmgPreview) this.fm.repaint(this.dmgPreview);
    resetDangles(this.fm);
    this.rebuildAt = 0; this.portraitDirty = true; this.clipCache = new Map();
  }
  applyDamagePreview() { if (this.fm) this.fm.repaint(this.dmgPreview); this.portraitDirty = true; }
  markDirty(rebuild = true) { if (rebuild) this.rebuildAt = 10; this.portraitDirty = true; }
  setSpecial(i, v) {
    const b = this.build;
    if (v === 'none') { b.specials.splice(i, 1); return; }
    while (b.specials.length < i) b.specials.push({ id: SPECIAL_LIST[b.specials.length], input: SPECIAL_INPUTS[b.specials.length * 2], modern: MODERN_SLOTS[b.specials.length] });
    if (!b.specials[i]) b.specials[i] = { id: v, input: this.freeInput(i, SPECIALS[v].airOnly ? 'K' : 'P'), modern: MODERN_SLOTS[i] };
    else b.specials[i].id = v;
    b.specials.forEach((s, k) => { s.modern = MODERN_SLOTS[k]; if (SPECIALS[s.id].airOnly) s.air = true; else delete s.air; });
  }
  freeInput(i, pref) { const used = new Set(this.build.specials.map(s => s && s.input)); return SPECIAL_INPUTS.find(x => !used.has(x) && x.endsWith(pref)) || SPECIAL_INPUTS.find(x => !used.has(x)) || '236P'; }
  inputConflict(i) {
    const s = this.build.specials[i]; if (!s) return null;
    const dup = this.build.specials.some((o, k) => k !== i && o.input === s.input && !!SPECIALS[o.id].airOnly === !!SPECIALS[s.id].airOnly);
    return dup ? 'same input as another special' : null;
  }
  setStep(i, v) {
    const r = this.build.routes[this.route];
    if (v === '—') r.length = Math.min(r.length, i);
    else r[i] = v;
    this.animPlay = null;
  }
  randomize() {
    const b = this.build, S = b.spec, r = Math.random;
    const pk = a => a[(r() * a.length) | 0];
    S.body = { height: +(0.88 + r() * 0.24).toFixed(2), build: pk(PARTS.build), shoulders: +(0.85 + r() * 0.35).toFixed(2), waist: +(0.85 + r() * 0.3).toFixed(2), legs: +(0.92 + r() * 0.18).toFixed(2), head: +(0.92 + r() * 0.2).toFixed(2), arms: +(0.9 + r() * 0.25).toFixed(2), neck: +(0.85 + r() * 0.35).toFixed(2), neckLen: +(0.9 + r() * 0.2).toFixed(2), hand: +(0.95 + r() * 0.25).toFixed(2), bust: pk([0, 0, 0.5, 1]) };
    for (const k of ['face', 'eyes', 'brows', 'mouth', 'scar', 'facialHair', 'facePaint', 'hair', 'headwear', 'top', 'outer', 'bottom', 'belt', 'hands', 'feet']) S[k] = pk(PARTS[k]);
    S.acc1 = pk(PARTS.acc); S.acc2 = r() < 0.5 ? 'none' : pk(PARTS.acc);
    S.weapon = b.style === 'escrima' && r() < 0.7 ? 'sticks' : r() < 0.88 ? 'none' : pk(PARTS.weapon);
    if (r() < 0.7) S.facialHair = 'none'; if (r() < 0.6) S.facePaint = 'none';
    Object.assign(b.colors, { skin: r() < 0.88 ? pk(SKIN_TONES.slice(0, NATURAL_SKIN)) : pk(SKIN_TONES), hair: pk(HAIR_COLS), eye: pk(EYE_COLS), primary: pk(SWATCHES), secondary: pk(SWATCHES), accent: pk(SWATCHES), outer: pk(SWATCHES), wrap: pk(['#f2efe6', '#e8e8e8', '#1a1a22', '#ff3a3a']), glow: pk(['#58d8ff', '#ffcc33', '#ff3fa4', '#7cff4a', '#b34dff', '#ff3a3a']) });
    if (r() < 0.35) { const pr = COLOR_PRESETS[pk(Object.keys(COLOR_PRESETS))]; pr.forEach((c, i) => { b.colors[COLOR_KEYS[i]] = c; }); }
    SFX.play('spray'); this.markDirty();
  }
  playRoute() {
    const r = this.build.routes[this.route].filter(t => t && t !== '—');
    if (!r.length) return;
    this.animPlay = { seq: r.map(t => this.tokenMove(t)).filter(Boolean), i: 0, f: 0, route: true };
    SFX.play('confirm');
  }
  tokenMove(tok) {
    const b = this.build, info = routeTokenInfo(tok); if (!info) return null;
    if (info.kind === 'normal') { const set = NORMAL_SETS[b.style]; const id = set[(info.post === 'crouch' ? 'c' : info.post === 'air' ? 'j' : '') + info.btn]; return NORMALS[id] ? Object.assign({ strength: '' }, NORMALS[id], { id }) : null; }
    if (info.kind === 'cmd') return b.cmd[0] ? Object.assign({ strength: '' }, NORMALS[b.cmd[0].id], { id: b.cmd[0].id }) : null;
    if (info.kind === 'special') { const s = b.specials[info.slot]; return s ? resolveMove(SPECIALS, s.id, 'M') : null; }
    if (info.kind === 'super') return resolveMove(SUPERS, b.super, 'S');
    if (info.kind === 'ult') return resolveMove(ULTIMATES, b.ultimate, 'U');
    return null;
  }
  rowAnim(row) {
    if (!row || !row.anim) return null;
    if (row.anim === 'idle') return null;
    const a = row.anim(); if (!a) return null;
    if (a.table === 'n') return Object.assign({ strength: '' }, NORMALS[a.id], { id: a.id });
    if (a.table === 's') return resolveMove(SPECIALS, a.id, 'M');
    if (a.table === 'S') return resolveMove(SUPERS, a.id, 'S');
    if (a.table === 'U') return resolveMove(ULTIMATES, a.id, 'U');
    return null;
  }
  clipFor(m) {
    const k = m.id + ':' + (m.strength || '') + ':' + this.build.style;
    let c = this.clipCache.get(k);
    if (!c) { c = buildAttackClip(m.anim, this.build.style, m, this.fm.dims); this.clipCache.set(k, c); }
    return c;
  }
  persist() {
    const b = this.build, d = deriveCombos(b);
    b.chains = d.chains; b.sc = d.sc;
    b.routes = b.routes.map(r => r.filter(t => t && t !== '—')).filter((r, i) => r.length || i < 3);
    b.name = (b.name || 'ROOKIE').toUpperCase().slice(0, 12) || 'ROOKIE';
    const list = loadCustoms();
    if (this.slot >= 0 && this.slot < list.length) list[this.slot] = b; else { list.push(b); this.slot = list.length - 1; }
    saveCustoms(list); this.customs = list;
    for (const k of [..._portraitCache.keys()]) if (k.startsWith('custom')) _portraitCache.delete(k);
    return customToDef(b, this.slot);
  }
  save(test) {
    if (loadCustoms().length >= MAX_CUSTOMS && this.slot < 0) { this.msg = { text: 'ALL 8 SLOTS FULL - DELETE ONE FIRST', t: 120, col: '#ff6a6a' }; SFX.play('cancel'); return; }
    const def = this.persist(); def.routes = this.build.routes.filter(r => r.length);
    SFX.play('confirm'); this.msg = { text: 'SAVED ' + def.name, t: 90, col: '#7cff4a' };
    Announcer.say(def.name, { pitch: 0.55 });
    const slot = this.slot;
    const back = () => Game.go(new CreateScene({ edit: slot }));
    if (test === 'training') {
      const cfg = { mode: 'training', stage: def.stage, p1: { def, costume: 0, palette: 0, modern: Options.control[0] === 'modern' }, p2: { def: ROSTER_BY_ID.hayato, costume: 0, palette: 1, cpu: true, level: Options.difficulty }, music: def.theme };
      Game.go(new BattleScene(cfg, back));
    } else if (test === 'versus') {
      const pool = ROSTER.filter(r => !r.boss), opp = pool[(Math.random() * pool.length) | 0];
      const cfg = { mode: 'versus', stage: def.stage, p1: { def, costume: 0, palette: 0, modern: Options.control[0] === 'modern' }, p2: { def: opp, costume: 0, palette: 0, cpu: true, level: Options.difficulty }, music: def.theme };
      Game.go(new VSScene(cfg, { label: 'TEST FIGHT', next: () => new BattleScene(cfg, back) }));
    }
  }
  remove() {
    if (this.slot >= 0) {
      if (!this.confirmDel) { this.confirmDel = 120; this.msg = { text: 'PRESS AGAIN TO DELETE', t: 120, col: '#ff6a6a' }; SFX.play('cancel'); return; }
      const list = loadCustoms(); list.splice(this.slot, 1); saveCustoms(list);
      for (const k of [..._portraitCache.keys()]) if (k.startsWith('custom')) _portraitCache.delete(k);
      SFX.play('ko');
    }
    this.exitEditor();
  }
  exitEditor() { SFX.play('cancel'); this.disposeModel(); this.customs = loadCustoms(); this.view = 'slots'; this.sel = Math.max(0, Math.min(this.sel, this.customs.length)); Music.play('custom'); }
  /* layout */
  tabRect(i) { return [8 + i * 39, 30, 37, 16]; }
  rowRect(i) { return [8, 56 + i * 19, 300, 17]; }
  visRows() { return 14; }
  updateEdit(ev) {
    const rows = cafRows(this), n = rows.length, e = ev.any, m = ev.mouse;
    if (this.msg && --this.msg.t <= 0) this.msg = null;
    if (this.confirmDel) this.confirmDel--;
    if (this.rebuildAt > 0 && --this.rebuildAt === 0) this.rebuild();
    // name typing mode
    if (this.typing) {
      for (const ch of Keys.typed) {
        if (ch === 'Backspace') this.build.name = this.build.name.slice(0, -1);
        else if (/^[a-zA-Z0-9 \-.!]$/.test(ch) && this.build.name.length < 12) this.build.name += ch.toUpperCase();
        this.portraitDirty = true;
      }
      if (Keys.hit.has('Enter') || Keys.hit.has('Escape') || Keys.hit.has('NumpadEnter') || m.click) { this.typing = false; SFX.play('confirm'); if (!this.build.name.trim()) this.build.name = 'ROOKIE'; }
      return;
    }
    // tabs
    const setTab = t => { this.tab = (t + CAF_TABS.length) % CAF_TABS.length; this.row = 0; this.scroll = 0; this.animPlay = null; SFX.play('move'); };
    if (e.tabL) setTab(this.tab - 1);
    if (e.tabR) setTab(this.tab + 1);
    for (let i = 0; i < CAF_TABS.length; i++) if (m.click && UI.hit(m, ...this.tabRect(i))) setTab(i);
    // rows: row -1 = tab bar
    if (e.up) { this.row = this.row <= -1 ? n - 1 : this.row - 1; SFX.play('move'); this.animPlay = null; }
    if (e.down) { this.row = this.row >= n - 1 ? -1 : this.row + 1; SFX.play('move'); this.animPlay = null; }
    if (m.wheel && m.x < 320) this.scroll = clamp(this.scroll + m.wheel, 0, Math.max(0, n - this.visRows()));
    if (this.row >= 0) { if (this.row < this.scroll) this.scroll = this.row; if (this.row >= this.scroll + this.visRows()) this.scroll = this.row - this.visRows() + 1; }
    let delta = 0, act = false;
    if (this.row === -1) { if (e.left) setTab(this.tab - 1); if (e.right) setTab(this.tab + 1); if (e.confirm) { this.row = 0; SFX.play('move'); } }
    else { if (e.left) delta = -1; if (e.right) delta = 1; if (e.confirm) act = true; }
    // mouse on rows
    for (let vi = 0; vi < Math.min(n - this.scroll, this.visRows()); vi++) {
      const i = vi + this.scroll, r = this.rowRect(vi);
      if (UI.hit(m, ...r)) {
        if (m.moved && this.row !== i) { this.row = i; this.animPlay = null; }
        if (m.click) { this.row = i; if (rows[i].kind === 'action' || rows[i].kind === 'text') act = true; else delta = m.x > r[0] + 150 + 75 ? 1 : m.x > r[0] + 150 ? -1 : 1; }
      }
    }
    // zoom: + / - buttons, level pips, mouse wheel over the preview, +/- keys, RT / LT
    const zr = this.zoomRects();
    this.zHover = UI.hit(m, ...zr.in) ? 'in' : UI.hit(m, ...zr.out) ? 'out' : null;
    const pipHit = zr.pips.findIndex(r => UI.hit(m, ...r));
    if (m.click && this.zHover === 'in') this.zoomStep(1);
    if (m.click && this.zHover === 'out') this.zoomStep(-1);
    if (m.click && pipHit >= 0 && pipHit !== this.zoomT) { this.zoomT = pipHit; SFX.play('move'); if (pipHit === 2) this.faceTurn(); }
    if (e.zoomIn) this.zoomStep(1);
    if (e.zoomOut) this.zoomStep(-1);
    if (m.wheel && m.x > 330) { const was = this.zoomT; this.zoomT = clamp(this.zoomT - m.wheel * 0.25, 0, 2); if (was < 1.5 && this.zoomT >= 1.5) this.faceTurn(); }
    // rotate preview by dragging (not when the press started on a zoom control)
    const onZoomUI = this.zHover || pipHit >= 0;
    if (m.down && m.x > 330 && (this.drag != null || !onZoomUI)) { if (this.drag != null) this.rot += (m.x - this.drag) * 0.03; this.drag = m.x; } else this.drag = null;
    if (e.alt) this.rot -= 0.4; if (e.alt2) this.rot += 0.4;
    // auto-turn toward the camera (face zoom); any manual rotation takes over
    if (this.rotGoal != null) {
      if (this.drag != null || e.alt || e.alt2) this.rotGoal = null;
      else { this.rot += (this.rotGoal - this.rot) * 0.14; if (Math.abs(this.rotGoal - this.rot) < 0.01) { this.rot = this.rotGoal; this.rotGoal = null; } }
    }
    if (e.cancel) { if (this.row >= 0) { this.row = -1; SFX.play('cancel'); } else this.exitEditor(); return; }
    if (UI.backButton(R.fgCtx, ev)) { this.exitEditor(); return; }
    const row = rows[this.row];
    if (!row) return;
    if (delta && (row.kind === 'choice' || row.kind === 'color')) {
      const vals = row.vals, cur = row.get();
      let i = vals.indexOf(cur); if (i < 0) i = 0; else i = (i + delta + vals.length) % vals.length;
      row.set(vals[i]); SFX.play(row.kind === 'color' ? 'spray' : 'move');
      this.markDirty(!row.noRebuild); this.animPlay = null;
    } else if (delta && row.kind === 'num') {
      row.set(clamp(row.get() + delta * row.step, row.min, row.max)); SFX.play('move'); this.markDirty();
    } else if (act && row.kind === 'action') { row.act(); }
    else if (act && row.kind === 'text') { this.typing = true; SFX.play('select'); }
    else if (act && (row.kind === 'choice' || row.kind === 'color')) { const mv = this.rowAnim(row); if (mv) { this.animPlay = { seq: [mv], i: 0, f: 0 }; } }
  }
  update(ev) {
    this.t += 1 / 60;
    if (this.view === 'slots') this.updateSlots(ev); else this.updateEdit(ev);
  }
  /* ---------------- render */
  /** zoom controls on the right edge of the preview: magnifier +, three level pips (top = closest), magnifier - */
  zoomRects() {
    const x = UI_W - 38;
    return { in: [x, 162, 30, 24], out: [x, 236, 30, 24], pips: [0, 1, 2].map(i => [x + 8, 223 - i * 12 - 6, 14, 12]) };
  }
  zoomStep(d) {
    const cur = this.zoomT, nt = d > 0 ? Math.min(2, Math.floor(cur + 1e-3) + 1) : Math.max(0, Math.ceil(cur - 1e-3) - 1);
    if (nt === cur) return;
    this.zoomT = nt; SFX.play('move');
    if (nt === 2) this.faceTurn();
  }
  /** turn the fighter to a 3/4 front view for the face close-up, unless the face is already showing */
  faceTurn() {
    const want = 0.5 - YAW;
    let d = want - this.rot; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > 0.3) this.rotGoal = this.rot + d;
  }
  renderZoom(ctx) {
    const zr = this.zoomRects(), lv = Math.round(this.zoomT), names = ['FULL BODY', 'UPPER BODY', 'FACE'];
    inkText(ctx, 'ZOOM', zr.in[0] + zr.in[2] / 2 + 1, zr.in[1] - 9, 7, '#ffffff', 'center', { lw: 2, italic: false });
    const btn = (r, sign, on, hov) => {
      UI.plate(ctx, r[0], r[1], r[2], r[3], !on ? '#17121f' : hov ? '#ff3fa4' : '#2a2238', { slant: 4 });
      const cx = r[0] + r[2] / 2 - 1, cy = r[1] + r[3] / 2 - 2, col = on ? '#ffffff' : '#5a5468';
      ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round';
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx + 4.5, cy + 4.5); ctx.lineTo(cx + 8, cy + 8); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillRect(cx - 3, cy - 1, 6, 2); if (sign > 0) ctx.fillRect(cx - 1, cy - 3, 2, 6);
      ctx.restore();
    };
    btn(zr.in, 1, this.zoomT < 2, this.zHover === 'in');
    btn(zr.out, -1, this.zoomT > 0, this.zHover === 'out');
    const px = zr.pips[0][0] + 7;
    ctx.fillStyle = '#0b0710'; ctx.fillRect(px - 1, zr.pips[2][1] + 6, 2, 24);
    zr.pips.forEach((r, i) => {
      const y = r[1] + 6, on = i === lv;
      ctx.fillStyle = '#0b0710'; ctx.fillRect(px - 4, y - 4, 8, 8);
      ctx.fillStyle = on ? '#ffd23a' : '#3a3050'; ctx.fillRect(px - 3, y - 3, 6, 6);
    });
    inkText(ctx, names[lv], zr.in[0] - 4, zr.pips[lv][1] + 7, 7, '#ffd23a', 'right', { lw: 2, italic: false });
  }
  posePreview() {
    const fm = this.fm, b = this.build, P = this.P;
    const row = cafRows(this)[this.row];
    // auto-preview the hovered move (looping) when nothing explicit is playing
    if (!this.animPlay && row && row.anim && row.anim !== 'idle') { const mv = this.rowAnim(row); if (mv) this.animPlay = { seq: [mv], i: 0, f: -30, auto: true }; }
    const A = this.animPlay;
    let root = 0;
    if (A && A.seq.length) {
      const m = A.seq[A.i];
      const len = m.startup + m.active + Math.min(m.recovery, A.route ? 8 : 40);
      if (A.f < 0) poseIdle(P, b.style, this.t * 60);
      else { evalClip(this.clipFor(m), A.f, P); root = 1; }
      if (++A.f > len) { A.f = A.route ? 0 : -30; A.i++; if (A.i >= A.seq.length) { A.i = 0; A.f = -40; } }
    } else poseIdle(P, b.style, this.t * 60);
    if (root) P[P_ROOT] = clamp(P[P_ROOT], -0.6, 0.6);
    solveLegIK(P, fm.dims); fm.applyPose(P);
  }
  renderEdit(ctx, time) {
    const b = this.build;
    drawWallBG(R.bgCtx, this.t * 0.5, 'rgba(10,6,16,0.6)');
    // right side: spotlight
    const g = R.bgCtx.createRadialGradient(470, 200, 10, 470, 200, 200); g.addColorStop(0, 'rgba(90,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    R.bgCtx.fillStyle = g; R.bgCtx.fillRect(320, 0, 320, UI_H);
    // header + tabs
    drawGraffiti(ctx, 'CREATE-A-FIGHTER', 104, 13, 15, { fill: ['#ffffff', '#5affff'], drips: false });
    CAF_TABS.forEach((t, i) => {
      const [x, y, w, h] = this.tabRect(i), sel = i === this.tab;
      ctx.fillStyle = '#0b0710'; ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = sel ? (this.row === -1 ? '#ffd23a' : '#ff3fa4') : '#2a2238'; ctx.fillRect(x, y, w, h);
      inkText(ctx, t, x + w / 2, y + h / 2 + 1, 7, sel && this.row === -1 ? '#0b0710' : '#ffffff', 'center', { lw: sel && this.row === -1 ? 0 : 2, italic: false });
    });
    inkText(ctx, 'Q / E', 318, 38, 7, '#9a9ab0', 'left', { lw: 2, italic: false });
    // rows
    const rows = cafRows(this);
    ctx.fillStyle = 'rgba(11,7,16,0.82)'; ctx.fillRect(4, 52, 312, this.visRows() * 19 + 6);
    for (let vi = 0; vi < Math.min(rows.length - this.scroll, this.visRows()); vi++) {
      const i = vi + this.scroll, r = rows[i], [x, y, w, h] = this.rowRect(vi), sel = i === this.row;
      if (sel) { ctx.fillStyle = r.danger ? '#a01a2a' : '#ff3fa4'; ctx.fillRect(x, y, w, h); }
      const lab = r.label;
      if (r.kind === 'action') { inkText(ctx, lab, x + 8, y + h / 2 + 1, 10, sel ? '#ffffff' : r.danger ? '#ff8a8a' : '#ffd23a', 'left', { lw: 2 }); continue; }
      inkText(ctx, lab, x + 6, y + h / 2 + 1, 9, sel ? '#ffffff' : '#c8c8d8', 'left', { lw: 2, italic: false });
      const vx = x + 116;
      if (r.kind === 'text') {
        const caret = this.typing && (this.t * 3 | 0) % 2 ? '_' : '';
        inkText(ctx, (r.get() || '') + caret, vx + 4, y + h / 2 + 1, 12, this.typing ? '#ffd23a' : '#ffffff', 'left', { lw: 2 });
        if (sel && !this.typing) inkText(ctx, 'CONFIRM to type', x + w - 4, y + h / 2 + 1, 7, '#ffffff', 'right', { lw: 2, italic: false });
        continue;
      }
      if (r.kind === 'num') {
        const k = (r.get() - r.min) / (r.max - r.min);
        ctx.fillStyle = '#0b0710'; ctx.fillRect(vx + 10, y + 6, 150, 5);
        ctx.fillStyle = sel ? '#ffd23a' : '#5affff'; ctx.fillRect(vx + 10, y + 6, 150 * k, 5);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(vx + 8 + 150 * k, y + 3, 4, 11);
        inkText(ctx, r.get().toFixed(2), x + w - 4, y + h / 2 + 1, 8, '#ffffff', 'right', { lw: 2, italic: false });
        continue;
      }
      const v = r.get();
      if (r.kind === 'color') {
        ctx.fillStyle = '#0b0710'; ctx.fillRect(vx + 14, y + 2, 60, 13); ctx.fillStyle = v; ctx.fillRect(vx + 15, y + 3, 58, 11);
        inkText(ctx, '◀', vx + 4, y + h / 2 + 1, 9, '#fff', 'left', { lw: 2 }); inkText(ctx, '▶', vx + 80, y + h / 2 + 1, 9, '#fff', 'left', { lw: 2 });
        // swatch strip
        if (sel) { const vals = r.vals, idx = vals.indexOf(v); for (let k = -3; k <= 3; k++) { const c = vals[(idx + k + vals.length * 2) % vals.length]; ctx.fillStyle = c; ctx.fillRect(vx + 98 + (k + 3) * 11, y + 4, 9, 9); } }
        continue;
      }
      const txt = r.fmt ? r.fmt(v) : nice(v);
      inkText(ctx, '◀ ' + txt + ' ▶', vx + 4, y + h / 2 + 1, 9, sel ? '#ffffff' : '#ffe9a0', 'left', { lw: 2, italic: false });
      const tag = r.tag && r.tag(), warn = r.warn && r.warn();
      if (tag) { const T = { chain: ['CHAIN', '#7cff4a'], link: ['LINK', '#5affff'], cancel: ['CANCEL', '#ffd23a'], super: ['SUPER CXL', '#ff9adf'], custom: ['CUSTOM ★', '#ff8a2a'], bad: ['✗ INVALID', '#ff4a4a'] }[tag]; inkText(ctx, T[0], x + w - 4, y + h / 2 + 1, 7, T[1], 'right', { lw: 2, italic: false }); }
      if (warn) inkText(ctx, '! ' + warn, x + w - 4, y + h / 2 + 1, 7, '#ff6a6a', 'right', { lw: 2, italic: false });
    }
    if (rows.length > this.visRows()) {
      const th = this.visRows() * 19, k = this.visRows() / rows.length;
      ctx.fillStyle = '#2a2238'; ctx.fillRect(310, 56, 4, th); ctx.fillStyle = '#ffd23a'; ctx.fillRect(310, 56 + th * this.scroll / rows.length, 4, th * k);
    }
    // tab help
    const help = {
      BODY: 'Proportions feed straight into the rig, hitboxes and reach.', FACE: 'Faces drive the HUD portrait. Preview how damage marks you between rounds.',
      HAIR: 'Hair and cloth get secondary motion in fights.', OUTFIT: 'Layer tops, jackets, belts and gear. Clothes tear when critical.',
      COLORS: 'Pick your main palette. 7 alternate palettes are generated for select.', MOVES: 'Pick a style, specials, Super Art & Ultimate. Hover a move to preview it.',
      COMBOS: 'Build routes. CUSTOM ★ links are added to your chain rules. Practice them as Training trials.', SAVE: 'Save, then test right away in Training or against the CPU.',
    }[CAF_TABS[this.tab]];
    ctx.fillStyle = 'rgba(11,7,16,0.85)'; ctx.fillRect(4, UI_H - 54, 312, 24);
    ctx.font = '700 8px Verdana, sans-serif'; ctx.fillStyle = '#d0d0e0'; ctx.textBaseline = 'middle'; wrapText(ctx, help, 10, UI_H - 47, 300, 10);
    UI.backButton(ctx, null);
    inkText(ctx, 'drag / HP HK: rotate   wheel / + -: zoom', 632, UI_H - 10, 7, '#9a9ab0', 'right', { lw: 2, italic: false });
    this.renderZoom(ctx);
    // name + style
    ctx.save(); ctx.globalAlpha = 1 - 0.45 * Math.min(1, this.zoomZ || 0);   // let the zoomed-in fighter show through
    drawGraffiti(ctx, b.name || 'ROOKIE', 476, 300, 28, { fill: ['#ffffff', b.colors.accent, shade(b.colors.accent, -0.35)], glow: b.colors.accent, drips: true });
    inkText(ctx, STYLE_NAMES[b.style] || b.style, 476, 326, 9, '#ffd23a', 'center', { lw: 2 });
    ctx.restore();
    // portrait
    if (this.portraitDirty || !this.por) {
      const look = { spec: b.spec, colors: b.colors };
      this.por = makeCanvas(84, 84);
      drawPortrait(this.por.getContext('2d'), 0, 0, 84, look, { expr: this.expr, dmg: this.dmgPreview, bg: b.colors.accent, seed: hashStr(b.name || 'x') });
      this.portraitDirty = false; this.porExpr = this.expr;
    }
    if (this.porExpr !== this.expr) this.portraitDirty = true;
    ctx.fillStyle = '#0b0710'; ctx.fillRect(UI_W - 92, 6, 88, 88); ctx.drawImage(this.por, UI_W - 90, 8);
    // stats peek
    const st = STYLE_STATS[b.style], bHp = { slim: -60, athletic: 0, toned: 20, muscular: 40, heavy: 120, giant: 160 }[b.spec.body.build] || 0, bSp = { slim: 1.08, athletic: 1, toned: 0.985, muscular: 0.97, heavy: 0.86, giant: 0.82 }[b.spec.body.build] || 1;
    const bars = [['VITALITY', (st.hp + bHp - 850) / 500], ['SPEED', (st.walkF * bSp - 0.022) / 0.032], ['POWER', (st.pw - 0.9) / 0.25], ['DEFENSE', (1.1 - st.def) / 0.25 + 0.3]];
    bars.forEach(([l, v], i) => { const y = 104 + i * 12; inkText(ctx, l, UI_W - 96, y, 7, '#ffffff', 'left', { lw: 2, italic: false }); ctx.fillStyle = '#0b0710'; ctx.fillRect(UI_W - 50, y - 3, 44, 6); ctx.fillStyle = '#ffd23a'; ctx.fillRect(UI_W - 50, y - 3, 44 * clamp(v, 0.08, 1), 6); });
    if (this.msg) { UI.plate(ctx, 340, 20, 200, 20, 'rgba(11,7,16,0.9)', { slant: 6 }); inkText(ctx, this.msg.text, 440, 30, 10, this.msg.col, 'center', { lw: 2 }); }
    if (this.typing) inkText(ctx, 'TYPE A NAME • ENTER TO FINISH', 476, 280, 9, '#ffd23a', 'center', { lw: 2 });
    // 3D preview
    if (this.fm) {
      this.posePreview();
      const D = this.fm.dims, S = (D.H || 1) * (this.fm.root.scale.y || 1), Hw = D.height * S, hd = D.hd || 1;
      this.holder.rotation.y = this.rot + Math.sin(this.t * 0.6) * 0.25;
      this.holder.updateMatrixWorld(true); updateDangles(this.fm, null);
      // zoom framing: 0 = full body, 1 = waist up, 2 = face. The framed point keeps the same spot on screen,
      // so the camera's sideways offset and tilt shrink with distance.
      const J = this.fm.J, hp = J.head.getWorldPosition(new THREE.Vector3()), sp = J.spine.getWorldPosition(new THREE.Vector3());
      const top = hp.y + 0.27 * hd * S;
      const upNow = new THREE.Vector3((hp.x + sp.x) / 2, (sp.y + top) / 2 + 0.04 * S, (hp.z + sp.z) / 2);
      const faceNow = new THREE.Vector3(hp.x, hp.y + 0.11 * hd * S, hp.z);
      if (!this.camUp) { this.camUp = upNow; this.camFace = faceNow; }
      // follow the stance and breathing softly; hold still while a move preview is swinging
      if (!this.animPlay || this.animPlay.f < 0) { this.camUp.lerp(upNow, 0.1); this.camFace.lerp(faceNow, 0.1); }
      this.zoomZ += (this.zoomT - this.zoomZ) * 0.16;
      if (Math.abs(this.zoomT - this.zoomZ) < 1e-3) this.zoomZ = this.zoomT;
      const d0 = Math.max(5.7, Hw * 3.1), d1 = (D.abd + D.chestH + D.neckH + 0.3 * hd + 0.05) * S * 2.75, d2 = 0.27 * hd * S * 6.4;
      const T0 = new THREE.Vector3(0, Hw * 0.5, 0), z = this.zoomZ, ez = (k) => k * k * (3 - 2 * k);
      let T, dist;
      if (z <= 1) { const k = ez(z); T = T0.lerp(this.camUp, k); dist = d0 * Math.pow(d1 / d0, k); }
      else { const k = ez(z - 1); T = this.camUp.clone().lerp(this.camFace, k); dist = d1 * Math.pow(d2 / d1, k); }
      const s = dist / d0;
      this.cam.position.set(T.x - 1.2 * s, T.y + 0.25 * s, T.z + dist); this.cam.lookAt(T.x - 1.2 * s, T.y, T.z);
      this.ring.material.uniforms && (this.ring.rotation.z = this.t);
    }
    PSXU.uDarken.value = 0;
    PSXU.uLightDir.value.set(0.5, 0.75, 0.6).normalize(); PSXU.uLightCol.value.set('#e0d8d0'); PSXU.uAmbient.value.set('#504868'); PSXU.uRimCol.value.set('#5affff').multiplyScalar(0.45);
    PSXU.uFogNear.value = 50; PSXU.uFogFar.value = 100;
    R.frame(this.scene3, this.cam, time);
  }
  render(time) {
    const ctx = R.fgCtx; ctx.clearRect(0, 0, UI_W, UI_H);
    if (this.view === 'slots') { this.renderSlots(ctx); R.frame(null, null, time); }
    else this.renderEdit(ctx, time);
  }
}

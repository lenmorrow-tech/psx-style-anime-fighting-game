/* =============================================================================
   06_portrait.js : procedural hand-inked anime busts drawn from the same
   appearance spec as the 3D model. Expressions: neutral, hurt, win, ko, shout.
   Damage levels 0-3 mirror the 3D battle-damage layers.
   Designed in a 100x100 space, 3/4 view facing right.
   ========================================================================== */

const INK = '#120a12';
const _portraitCache = new Map();

/** Cached portrait canvas. look = {spec, colors}; key should identify the look. */
function getPortrait(key, look, size, expr = 'neutral', dmg = 0, bg = null) {
  const k = `${key}|${size}|${expr}|${dmg}|${bg || ''}`;
  let c = _portraitCache.get(k);
  if (!c) {
    c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    drawPortrait(ctx, 0, 0, size, look, { expr, dmg, bg, seed: hashStr(key) });
    _portraitCache.set(k, c);
    if (_portraitCache.size > 400) _portraitCache.delete(_portraitCache.keys().next().value);
  }
  return c;
}

function drawPortrait(ctx, x, y, size, look, o = {}) {
  const spec = normSpec(look.spec), C = Object.assign({}, DEFAULT_COLORS, look.colors);
  const expr = o.expr || 'neutral', dmg = o.dmg || 0;
  const rng = RNG(o.seed || 1);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (o.bg) { splashBg(ctx, o.bg, o.seed || 1); }
  // whole-head tilt per expression
  const tilt = expr === 'hurt' ? -0.12 : expr === 'ko' ? 0.22 : expr === 'win' ? 0.05 : 0;
  const skin = C.skin, skinSh = celShadow(skin, 0.32), skinHi = shade(skin, 0.18);
  const hair = spec.hair === 'demonmane' || spec.hair === 'risingmane' ? shade(C.hair, -0.3) : C.hair, hairSh = celShadow(hair, 0.45), hairHi = shade(hair, 0.45);   // the demon mane is a darker navy, like its sprite
  const face = faceOutline(spec.face, spec.body.build);
  const lw = 2.2;

  const fillStroke = (pts, fill, w = lw, closed = true) => {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (closed) ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (w) { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.stroke(); }
  };
  const curve = (pts, fill, w = lw) => { // smooth closed shape through points (quadratic midpoints)
    ctx.beginPath();
    const n = pts.length;
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let m = mid(pts[n - 1], pts[0]); ctx.moveTo(m[0], m[1]);
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], mm = mid(p, q); ctx.quadraticCurveTo(p[0], p[1], mm[0], mm[1]); }
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (w) { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.stroke(); }
  };
  const tone = (pts, col) => { // manga halftone dots clipped to a shape
    ctx.save(); ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.clip();
    ctx.fillStyle = col;
    for (let yy = 0; yy < 100; yy += 3) for (let xx = (yy / 3) % 2 ? 1.5 : 0; xx < 100; xx += 3) { ctx.beginPath(); ctx.arc(xx, yy, 0.7, 0, TAU); ctx.fill(); }
    ctx.restore();
  };

  /* ------------------------------------------------ shoulders & clothing */
  const top = spec.top, outer = spec.outer;
  const afterNeck = [];   // high collars drawn over the neck
  const bulk = { slim: -3, athletic: 0, toned: 2, muscular: 4, heavy: 7, giant: 9 }[spec.body.build] || 0;
  const shoulder = [[2 - bulk, 101], [6 - bulk, 88], [22, 80 - bulk * 0.2], [40, 76], [62, 76], [80, 80 - bulk * 0.2], [95 + bulk, 88], [99 + bulk, 101]];
  const bareTop = ['none', 'rolledgi', 'bandage', 'sportsbra', 'harness', 'mesh'].includes(top);
  const has = a => spec.acc1 === a || spec.acc2 === a;
  fillStroke(shoulder, bareTop ? skin : C.primary);
  if (bareTop) {
    fillStroke([[22, 86], [40, 82], [42, 88], [26, 92]], null, 1.2, false);       // collarbone / trap lines
    fillStroke([[78, 86], [60, 82], [58, 88], [74, 92]], null, 1.2, false);
    ctx.fillStyle = skinSh; ctx.fillRect(2, 93, 20, 8);
    if (spec.scar === 'slash' && !spec.body.bust) { // the long chest slash starts at his left collarbone and runs down across the sternum
      for (const [w, col, d] of [[2.2, celShadow(skin, 0.62), 0], [0.8, rgba(mixHex(skin, '#ffffff', 0.25), 0.85), 1]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(64 + d, 79); ctx.quadraticCurveTo(54 + d, 88, 41 + d, 102); ctx.stroke(); }
    }
    if (has('tattoo')) { ctx.fillStyle = '#1a1428'; for (let i = 0; i < 4; i++) { const x = 6 + i * 4, y = 92 - i * 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y - 7); ctx.lineTo(x + 2, y - 1); ctx.lineTo(x + 6, y - 4); ctx.lineTo(x + 4, y + 3); ctx.fill(); } }
    if (has('veins')) { const g = C.glow || '#3a9aff'; for (const [w, col] of [[2.4, rgba(g, 0.42)], [0.8, shade(g, 0.4)]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(30, 101); ctx.lineTo(34, 95); ctx.lineTo(31, 90); ctx.lineTo(36, 85); ctx.moveTo(31, 90); ctx.lineTo(25, 87); ctx.moveTo(71, 101); ctx.lineTo(67, 94); ctx.lineTo(71, 89); ctx.lineTo(66, 83); ctx.moveTo(13, 97); ctx.lineTo(17, 91); ctx.lineTo(14, 86); ctx.stroke(); } }
    if (top === 'sportsbra') { fillStroke([[30, 101], [34, 92], [66, 92], [70, 101]], C.accent, 1.6); fillStroke([[34, 92], [32, 80], [36, 80], [38, 92]], C.accent, 1.2); fillStroke([[66, 92], [68, 80], [64, 80], [62, 92]], C.accent, 1.2); }
    if (top === 'bandage') for (let i = 0; i < 3; i++) fillStroke([[18, 92 + i * 3], [82, 90 + i * 3], [82, 92 + i * 3], [18, 94 + i * 3]], C.wrap, 0.8);
    if (top === 'harness') { ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(30, 80); ctx.lineTo(50, 96); ctx.lineTo(70, 80); ctx.moveTo(50, 96); ctx.lineTo(50, 101); ctx.stroke(); ctx.strokeStyle = '#3a2626'; ctx.lineWidth = 2.4; ctx.stroke(); curve([[47, 93], [53, 93], [53, 99], [47, 99]], C.metal, 1); }
    if (top === 'mesh') { ctx.save(); polyPath(ctx, shoulder); ctx.clip(); ctx.strokeStyle = rgba(INK, 0.7); ctx.lineWidth = 0.6; for (let k = -40; k < 140; k += 3.2) { ctx.beginPath(); ctx.moveTo(k, 70); ctx.lineTo(k + 32, 102); ctx.stroke(); ctx.beginPath(); ctx.moveTo(k, 102); ctx.lineTo(k + 32, 70); ctx.stroke(); } ctx.restore(); fillStroke([[40, 77], [62, 77], [60, 80], [42, 80]], C.primary, 1.2); }
  } else {
    // cel shadow on near side + folds
    fillStroke([[2 - bulk, 101], [6 - bulk, 88], [22, 80], [26, 101]], celShadow(C.primary, 0.35), 0);
    if (top === 'gi' || top === 'torngi' || top === 'kimono' || top === 'sleevelessgi') {
      if (top === 'kimono') { ctx.save(); polyPath(ctx, shoulder); ctx.clip(); ctx.strokeStyle = rgba(C.accent, 0.8); ctx.lineWidth = 0.9; for (let y = 82; y < 104; y += 5) for (let x = (y % 2) * 2.5; x < 104; x += 5) { ctx.beginPath(); ctx.arc(x, y, 2, Math.PI, TAU); ctx.stroke(); } ctx.restore(); }
      fillStroke([[40, 76], [62, 76], [56, 101], [46, 101]], top === 'sleevelessgi' ? C.accent : skin, 1.6);   // V opening (red undershirt under the sleeveless gi)
      if (top === 'sleevelessgi') fillStroke([[44, 76], [58, 76], [51, 81]], skin, 1);
      fillStroke([[36, 76], [42, 76], [52, 101], [46, 101]], top === 'kimono' ? C.wrap : C.primary, 1.6); fillStroke([[66, 76], [60, 76], [53, 98]], null, 2.2, false);
      if (top === 'torngi') { fillStroke([[8, 90], [12, 84], [16, 92], [20, 86], [22, 94]], null, 1.2, false); }
    } else if (top === 'tank' || top === 'crop' || top === 'jersey') {
      const jer = top === 'jersey';
      fillStroke(jer ? [[38, 78], [44, 76], [58, 76], [64, 78], [51, 92]] : [[34, 78], [40, 76], [62, 76], [68, 78], [62, 90], [40, 90]], skin, 1.6);
      fillStroke([[8 - bulk * 0.5, 101], [12, 86], [24, 81], [jer ? 22 : 26, 101]], skin, 1.4);
      fillStroke([[92 + bulk * 0.5, 101], [88, 86], [76, 81], [jer ? 78 : 74, 101]], skin, 1.4);
      if (jer) { ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(38, 78); ctx.lineTo(51, 93); ctx.lineTo(64, 78); ctx.stroke(); ctx.font = 'bold 11px Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.fillText(String(((hashStr(JSON.stringify(spec)) % 89) + 10)), 37, 101); ctx.fillStyle = C.accent; ctx.fillText(String(((hashStr(JSON.stringify(spec)) % 89) + 10)), 36, 100); }
    } else if (top === 'tshirt' || top === 'hoodie') {
      curve([[40, 75], [62, 75], [58, 81], [44, 81]], skin, 1.6);
      if (top === 'hoodie') { fillStroke([[30, 80], [50, 86], [70, 80], [68, 76], [32, 76]], celShadow(C.primary, 0.2), 1.6); fillStroke([[46, 84], [45, 98]], null, 1.2, false); fillStroke([[54, 84], [55, 98]], null, 1.2, false); }
    } else if (top === 'turtleneck') {
      afterNeck.push(() => { fillStroke([[37, 62], [63, 60], [64, 80], [36, 81]], C.primary, 1.8); ctx.strokeStyle = celShadow(C.primary, 0.35); ctx.lineWidth = 1; for (let x = 40; x < 62; x += 3) { ctx.beginPath(); ctx.moveTo(x, 63); ctx.lineTo(x, 79); ctx.stroke(); } });
    } else if (top === 'flannel') { // plaid over-check, pointed collar, placket
      const dk = mixHex(C.primary, '#0c0a14', 0.72);
      ctx.save(); polyPath(ctx, shoulder); ctx.clip();
      ctx.fillStyle = rgba(dk, 0.5); for (let x = -4; x < 104; x += 10) ctx.fillRect(x, 70, 3.5, 34); for (let y = 78; y < 104; y += 10) ctx.fillRect(0, y, 104, 3.5);
      ctx.fillStyle = rgba(C.accent, 0.85); for (let x = 3; x < 104; x += 10) ctx.fillRect(x, 70, 0.8, 34); for (let y = 85; y < 104; y += 10) ctx.fillRect(0, y, 104, 0.8);
      ctx.restore();
      fillStroke([[40, 76], [62, 76], [51, 90]], skin, 1.4);
      fillStroke([[35, 74], [42, 75], [50, 90], [39, 88]], mixHex(C.primary, dk, 0.25), 1.4); fillStroke([[67, 74], [60, 75], [52, 90], [63, 88]], mixHex(C.primary, dk, 0.25), 1.4);
      fillStroke([[51, 90], [51, 101]], null, 1.2, false);
      ctx.fillStyle = '#efe8da'; for (const y of [94, 99]) { ctx.beginPath(); ctx.arc(53.5, y, 1.1, 0, TAU); ctx.fill(); }
      fillStroke([[22, 90], [33, 90], [33, 98], [22, 98]], null, 1, true); fillStroke([[22, 90], [27.5, 93], [33, 90]], null, 0.9, false);
    } else if (top === 'sweater') { // cable columns + ribbed crew neck
      ctx.strokeStyle = rgba(celShadow(C.primary, 0.45), 0.85); ctx.lineWidth = 0.8;
      for (const x0 of [30, 70, 12, 88]) { ctx.beginPath(); ctx.moveTo(x0 - 3, 84); ctx.lineTo(x0 - 3, 102); ctx.moveTo(x0 + 3, 84); ctx.lineTo(x0 + 3, 102); ctx.stroke(); for (let y = 84; y < 101; y += 3.4) { ctx.beginPath(); ctx.moveTo(x0 - 2, y); ctx.lineTo(x0 + 2, y + 3); ctx.stroke(); } }
      curve([[37, 77], [50, 74], [65, 77], [63, 84], [50, 86], [39, 84]], shade(C.primary, -0.16), 1.4);
      ctx.strokeStyle = rgba(celShadow(C.primary, 0.5), 0.7); for (let x = 40; x < 63; x += 2) { ctx.beginPath(); ctx.moveTo(x, 80); ctx.lineTo(x, 85); ctx.stroke(); }
    } else if (top === 'buttonup') {
      fillStroke([[40, 76], [62, 76], [60, 101], [42, 101]], skin, 1.6);
      fillStroke([[36, 74], [44, 86], [40, 76]], C.primary, 1.4); fillStroke([[66, 74], [58, 86], [62, 76]], C.primary, 1.4);
      ctx.strokeStyle = rgba(C.accent, 0.75); ctx.lineWidth = 0.9; for (let x = 6; x < 40; x += 5) { ctx.beginPath(); ctx.moveTo(x, 84); ctx.lineTo(x, 101); ctx.stroke(); } for (let x = 64; x < 98; x += 5) { ctx.beginPath(); ctx.moveTo(x, 84); ctx.lineTo(x, 101); ctx.stroke(); }
    } else if (top === 'qipao') {
      fillStroke([[39, 70], [61, 69], [62, 78], [38, 79]], C.accent, 1.6);
      fillStroke([[50, 79], [58, 86], [70, 90]], null, 1.4, false);
      for (const [x, y] of [[55, 84], [62, 88]]) { ctx.fillStyle = C.accent; ctx.fillRect(x - 3, y - 1, 6, 2.4); }
      ctx.strokeStyle = rgba(C.accent, 0.6); ctx.lineWidth = 0.8; for (const [x, y] of [[20, 92], [80, 94]]) for (let r = 2; r < 7; r += 2) { ctx.beginPath(); ctx.arc(x, y, r, 0.2, Math.PI * 1.3); ctx.stroke(); }
    }
  }
  if (['jacket', 'coat', 'track', 'vest', 'bomber', 'leather', 'varsity', 'haori', 'denim'].includes(outer)) {
    const sleeve = outer === 'varsity' ? C.wrap : C.outer;
    fillStroke([[2 - bulk, 101], [6 - bulk, 88], [24, 79], [36, 74], [44, 101]], C.outer);
    fillStroke([[99 + bulk, 101], [95 + bulk, 88], [78, 79], [66, 74], [58, 101]], C.outer);
    if (outer !== 'vest') { fillStroke([[2 - bulk, 101], [6 - bulk, 88], [16, 83], [12, 101]], sleeve, 1.4); fillStroke([[99 + bulk, 101], [95 + bulk, 88], [86, 83], [90, 101]], sleeve, 1.4); }
    fillStroke([[2 - bulk, 101], [6 - bulk, 88], [16, 83], [18, 101]], rgba(celShadow(C.outer, 0.35), 0.6), 0);
    if (outer === 'bomber' || outer === 'varsity') { fillStroke([[34, 76], [50, 80], [66, 76], [64, 72], [50, 76], [36, 72]], C.accent, 1.4); }
    else fillStroke([[36, 74], [30, 70], [38, 84]], C.outer, 1.6), fillStroke([[66, 74], [72, 70], [64, 84]], C.outer, 1.6);   // collar points
    if (outer === 'leather') { fillStroke([[36, 74], [26, 76], [40, 92]], shade(C.outer, 0.15), 1.4); ctx.fillStyle = C.metal; for (const [x, y] of [[12, 86], [17, 84], [84, 84], [89, 86]]) { ctx.beginPath(); ctx.arc(x, y, 1.3, 0, TAU); ctx.fill(); } ctx.strokeStyle = C.metal; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(30, 82); ctx.lineTo(26, 101); ctx.stroke(); }
    if (outer === 'haori') { fillStroke([[44, 101], [36, 74], [40, 74], [48, 101]], C.accent, 1.2); fillStroke([[58, 101], [66, 74], [62, 74], [54, 101]], C.accent, 1.2); ctx.strokeStyle = rgba(shade(C.outer, 0.4), 0.8); ctx.lineWidth = 0.7; for (let y = 84; y < 101; y += 5) for (let x = 4; x < 34; x += 5) { ctx.beginPath(); ctx.moveTo(x, y + 2.5); ctx.lineTo(x + 2.5, y); ctx.lineTo(x + 5, y + 2.5); ctx.lineTo(x + 2.5, y + 5); ctx.closePath(); ctx.stroke(); } }
    if (outer === 'varsity') { ctx.font = 'bold 9px Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = C.wrap; ctx.fillText('K', 28, 96); }
    if (outer === 'track') { ctx.strokeStyle = C.wrap; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(14, 84); ctx.lineTo(18, 101); ctx.stroke(); }
    if (outer === 'denim') { // contrast topstitching + pointed flap pocket + shank buttons
      ctx.save(); ctx.setLineDash([1.4, 1.4]); ctx.strokeStyle = '#e0a040'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(38, 79); ctx.lineTo(42.5, 101); ctx.moveTo(64, 79); ctx.lineTo(59.5, 101); ctx.moveTo(18, 86); ctx.lineTo(36, 84); ctx.stroke(); ctx.restore();
      fillStroke([[22, 89], [34, 88], [34, 92], [28, 95], [22, 93]], shade(C.outer, 0.12), 1);
      ctx.fillStyle = '#e2b44c'; for (const [x, y] of [[28, 93], [41, 92], [42, 99]]) { ctx.beginPath(); ctx.arc(x, y, 1.1, 0, TAU); ctx.fill(); }
    }
    if (outer === 'bomber') { fillStroke([[44, 101], [37, 76], [40, 76], [47, 101]], '#e8701a', 0.8); fillStroke([[58, 101], [65, 76], [62, 76], [55, 101]], '#e8701a', 0.8); }
  }
  if (['gakuran', 'parka', 'windbreaker'].includes(outer)) { // shut jackets: wider shell, details per type, collar over the neck
    const sh2 = [[-2 - bulk, 101], [2 - bulk, 86], [22, 76], [40, 72], [62, 72], [80, 76], [99 + bulk, 86], [102 + bulk, 101]];
    if (outer === 'parka') { // fur ruff behind the neck
      const fur = '#8a7258', pts = []; for (let i = 0; i <= 16; i++) { const a = Math.PI * (1.05 + i / 16 * 0.9), r = 27 + (i % 2) * 3; pts.push([50 + Math.cos(a) * r, 82 + Math.sin(a) * r * 0.75]); }
      fillStroke([[20, 86]].concat(pts, [[80, 86], [66, 82], [58, 70], [42, 70], [34, 82]]), fur, 1.6);
      ctx.fillStyle = rgba('#2a2018', 0.4); for (let i = 0; i < 40; i++) ctx.fillRect(22 + rng() * 56, 62 + rng() * 22, 0.7, 2);
    }
    curve(sh2, C.outer);
    fillStroke([[2 - bulk, 101], [2 - bulk, 86], [22, 76], [26, 101]], rgba(celShadow(C.outer, 0.35), 0.7), 0);
    if (outer === 'gakuran') { ctx.fillStyle = '#e2b44c'; for (const y of [89, 98]) { ctx.beginPath(); ctx.arc(51, y, 1.6, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.6; ctx.stroke(); } fillStroke([[50, 82], [50, 101]], null, 1, false); }
    if (outer === 'parka') { fillStroke([[47, 82], [54, 82], [54, 102], [47, 102]], shade(C.outer, 0.08), 1.2); ctx.fillStyle = C.metal; for (const y of [88, 96]) ctx.fillRect(49.6, y, 1.8, 1.8); fillStroke([[22, 88], [36, 88], [36, 100], [22, 100]], null, 1, false); fillStroke([[21, 88], [37, 88], [37, 92], [21, 92]], C.outer, 1); }
    if (outer === 'windbreaker') {
      ctx.save(); polyPath(ctx, sh2); ctx.clip();
      fillStroke([[-6, 70], [106, 70], [106, 86], [50, 93], [-6, 86]], C.accent, 0); fillStroke([[-6, 86], [50, 93], [106, 86], [106, 89], [50, 96], [-6, 89]], C.wrap, 0);
      ctx.restore(); curve(sh2, null, 1.8);
      ctx.strokeStyle = rgba('#ffffff', 0.35); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(10, 90); ctx.lineTo(18, 84); ctx.stroke();
      fillStroke([[51, 80], [51, 94]], null, 1, false);
    }
    afterNeck.push(() => {
      if (outer === 'gakuran') { fillStroke([[37, 69], [63, 67], [65, 81], [50, 85], [35, 82]], C.outer, 1.6); ctx.strokeStyle = '#f2f0ea'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(38.5, 70); ctx.lineTo(61.5, 68); ctx.stroke(); fillStroke([[50, 76], [50, 85]], null, 1, false); }
      if (outer === 'windbreaker') { fillStroke([[37, 72], [63, 70], [64, 81], [50, 84], [36, 82]], C.accent, 1.6); fillStroke([[50, 74], [50, 84]], null, 1, false); ctx.fillStyle = C.metal; ctx.fillRect(49, 80, 3, 4); }
    });
  }
  if (outer === 'puffer') {
    const sh2 = [[-2 - bulk, 101], [2 - bulk, 86], [22, 76], [40, 72], [62, 72], [80, 76], [99 + bulk, 86], [102 + bulk, 101]];
    curve(sh2, C.outer); ctx.strokeStyle = celShadow(C.outer, 0.4); ctx.lineWidth = 1.4; for (const y of [84, 92]) { ctx.beginPath(); ctx.moveTo(2, y); ctx.quadraticCurveTo(50, y - 6, 98, y); ctx.stroke(); }
    afterNeck.push(() => { fillStroke([[34, 62], [66, 60], [70, 78], [50, 82], [30, 78]], C.outer, 1.8); fillStroke([[50, 64], [50, 82]], null, 1, false); });
  }
  if (outer === 'cape') {
    fillStroke([[-4 - bulk, 101], [4 - bulk, 84], [22, 74], [30, 64], [36, 72], [26, 101]], C.outer, 1.8);
    fillStroke([[104 + bulk, 101], [96 + bulk, 84], [78, 74], [70, 64], [64, 72], [74, 101]], C.outer, 1.8);
    fillStroke([[30, 64], [36, 72], [40, 74], [34, 66]], C.accent, 1.2); fillStroke([[70, 64], [64, 72], [60, 74], [66, 66]], C.accent, 1.2);
    curve([[47, 80], [53, 80], [53, 85], [47, 85]], C.metal, 1);
  }
  /* ------------------------------------------------ neck */
  const neckW = (9 + bulk * 0.6) * clamp(spec.body.neck || 1, 0.75, 1.4);
  fillStroke([[50 - neckW, 66], [50 + neckW, 64], [52 + neckW, 80], [48 - neckW, 81]], skin);
  fillStroke([[50 - neckW, 66], [50 + neckW, 64], [52 + neckW, 72], [48 - neckW, 74]], skinSh, 0);
  for (const f of afterNeck) f();
  for (const acc of [spec.acc1, spec.acc2]) {
    if (acc === 'scarf') { curve([[24, 72], [50, 78], [78, 70], [80, 82], [50, 88], [22, 84]], C.accent); fillStroke([[26, 80], [14, 98], [24, 100], [34, 84]], C.accent); fillStroke([[30, 76], [50, 82], [72, 74]], null, 1, false); }
    if (acc === 'necklace' || acc === 'chain') { ctx.strokeStyle = C.metal; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(40, 76); ctx.quadraticCurveTo(50, 92, 62, 76); ctx.stroke(); if (acc === 'necklace') curve([[48, 86], [53, 86], [52, 92], [49, 92]], C.glow, 1); }
    if (acc === 'headphones') { ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(34, 76); ctx.quadraticCurveTo(50, 84, 66, 74); ctx.stroke(); ctx.strokeStyle = '#2a2026'; ctx.lineWidth = 2.4; ctx.stroke(); curve([[26, 70], [36, 68], [38, 80], [28, 82]], C.accent, 1.6); curve([[64, 68], [74, 66], [76, 78], [66, 80]], C.accent, 1.6); }
    if (acc === 'dogtags') { ctx.strokeStyle = C.metal; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(40, 76); ctx.quadraticCurveTo(50, 94, 62, 76); ctx.stroke(); fillStroke([[46, 88], [52, 88], [52, 96], [46, 96]], C.metal, 1); fillStroke([[51, 90], [57, 90], [57, 98], [51, 98]], shade(C.metal, -0.15), 1); }
    if (acc === 'spikecollar') { fillStroke([[39, 75], [61, 73], [62, 79], [38, 81]], '#2a2026', 1.6); ctx.fillStyle = C.metal; for (let i = 0; i < 5; i++) { const x = 41 + i * 5; ctx.beginPath(); ctx.moveTo(x - 1.6, 80 - i * 0.4); ctx.lineTo(x, 85 - i * 0.4); ctx.lineTo(x + 1.6, 80 - i * 0.4); ctx.fill(); } }
    if (acc === 'beads') for (let i = 0; i < 9; i++) { const t = i / 8, bx = lerp(38, 64, t), by = 76 + Math.sin(t * Math.PI) * 13; ctx.fillStyle = C.metal; ctx.beginPath(); ctx.arc(bx, by, 2.2, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.stroke(); }
  }

  ctx.save();
  ctx.translate(50, 55); ctx.rotate(tilt); ctx.translate(-50, -55);
  if (expr === 'ko') ctx.translate(0, 4);

  /* ------------------------------------------------ back hair & hood */
  if (spec.headwear === 'hood') curve([[18, 80], [14, 40], [30, 10], [62, 8], [84, 26], [86, 60], [80, 82]], C.outer === '#2c3a66' ? C.primary : C.outer);
  const lucha = spec.headwear === 'luchamask';
  const hatOn = HAT_WEAR.includes(spec.headwear);   // hats squash the hair: nothing pokes out above the crown
  const hatClip = () => { ctx.save(); ctx.beginPath(); ctx.rect(-20, spec.headwear === 'bucket' ? 30 : 24, 140, 140); ctx.clip(); };
  if (hatOn) hatClip();
  if (!lucha || ['ponytail', 'braid', 'twintails', 'long', 'hime', 'wolf', 'mane'].includes(spec.hair)) drawHairBack(ctx, spec.hair, hair, hairSh, hairHi, curve, fillStroke, rng);
  if (hatOn) ctx.restore();

  /* ------------------------------------------------ head */
  curve(face, skin);
  // ear
  curve([[26, 46], [22, 50], [23, 58], [28, 61], [30, 54]], skin, 1.8);
  fillStroke([[25, 51], [26, 56]], null, 1, false);
  if (spec.acc1 === 'earrings' || spec.acc2 === 'earrings') { ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(25, 64, 3, 0, TAU); ctx.stroke(); ctx.strokeStyle = C.metal; ctx.lineWidth = 1.4; ctx.stroke(); }
  // cel shadow: near cheek & under hair
  const shPoly = [[face[0][0] + 1, face[0][1]], [29, 46], [31, 58], [36, 66], [44, 72], [40, 62], [36, 50], [36, 36]];
  fillStroke(shPoly, skinSh, 0);
  if (spec.face === 'warrior') { ctx.strokeStyle = rgba(skinSh, 0.95); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(38, 55); ctx.lineTo(43, 66); ctx.lineTo(47, 71); ctx.stroke(); ctx.beginPath(); ctx.moveTo(66, 54); ctx.lineTo(62, 65); ctx.stroke(); }   // hard cheek planes
  if (spec.face === 'gaunt') { ctx.strokeStyle = rgba(skinSh, 0.95); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(40, 58); ctx.quadraticCurveTo(43, 64, 44, 69); ctx.stroke(); ctx.beginPath(); ctx.moveTo(64, 57); ctx.quadraticCurveTo(62, 63, 61, 68); ctx.stroke(); }   // hollow cheeks
  tone(shPoly, rgba(celShadow(skin, 0.6), 0.35));
  fillStroke([[56, 74], [64, 66], [68, 58], [64, 66], [58, 72]], skinSh, 0);
  // highlight on far cheek
  ctx.fillStyle = rgba(skinHi, 0.6); ctx.beginPath(); ctx.ellipse(63, 56, 4, 2, -0.4, 0, TAU); ctx.fill();
  // stubble / beard
  if (spec.facialHair === 'stubble') { ctx.fillStyle = rgba(hair, 0.45); for (let i = 0; i < 90; i++) { const px = 36 + rng() * 30, py = 58 + rng() * 18; if (py > 58 + (px - 36) * 0.1) ctx.fillRect(px, py, 0.8, 0.8); } }
  if (spec.facialHair === 'beard') { curve([[32, 56], [38, 74], [52, 84], [64, 76], [69, 60], [64, 68], [52, 74], [40, 68], [36, 58]], hair); fillStroke([[44, 76], [52, 80], [58, 76]], null, 1, false); }
  if (spec.facialHair === 'goatee') curve([[47, 72], [56, 72], [55, 80], [50, 82], [47, 78]], hair, 1.4);

  /* ------------------------------------------------ eyes */
  const angry = expr === 'shout' || spec.brows === 'angry' || spec.eyes === 'fierce';
  drawEyes(ctx, spec, C, expr, fillStroke, curve);
  /* brows */
  if (spec.brows !== 'none' && expr !== 'ko') {
    const B = spec.brows;
    const th = B === 'thick' || B === 'straight' ? 3.2 : B === 'bushy' ? 4.4 : B === 'heavy' ? 4.2 : B === 'thin' ? 1.5 : B === 'arched' ? 1.9 : 2.4;
    const raise = (expr === 'hurt' ? -2 : expr === 'win' ? -1 : 0) + (B === 'heavy' ? 1.2 : 0) - (['round', 'wide', 'sparkle'].includes(spec.eyes) ? 4.5 : ['narrow', 'sleepy', 'sharp', 'hooded', 'tired', 'cat', 'stern'].includes(spec.eyes) ? 1.5 : 3);
    const inner = expr === 'hurt' || B === 'worried' ? -3 : B === 'heavy' ? 4 : (angry || spec.eyes === 'sharp' || spec.eyes === 'cat' || spec.eyes === 'stern' ? 3 : spec.eyes === 'droopy' ? -1.5 : 0);
    const arch = B === 'arched' ? 4 : B === 'straight' ? -2.4 : B === 'heavy' ? -1.2 : 0;
    ctx.strokeStyle = shade(hair, -0.3); ctx.lineWidth = th;
    ctx.beginPath(); ctx.moveTo(32, 40 + raise); ctx.quadraticCurveTo(38, 37 + raise - arch, 46, 40 + raise + inner); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(56, 40 + raise + inner); ctx.quadraticCurveTo(62, 37 + raise - arch, 67, 39 + raise); ctx.stroke();
    if (B === 'heavy' && expr !== 'hurt') { ctx.strokeStyle = rgba(shade(skin, -0.45), 0.8); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(49.5, 36 + raise); ctx.lineTo(50, 40 + raise); ctx.moveTo(52.5, 36 + raise); ctx.lineTo(52, 40 + raise); ctx.stroke(); }   // furrow between the brows
    if (B === 'bushy') { ctx.lineWidth = 1; for (let i = 0; i < 6; i++) { const x = 33 + i * 2.2; ctx.beginPath(); ctx.moveTo(x, 39 + raise); ctx.lineTo(x + 1.2, 36.4 + raise - (i % 2)); ctx.stroke(); } }
    if (B === 'slit') { ctx.strokeStyle = skin; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(36.5, 41 + raise); ctx.lineTo(38.5, 35 + raise); ctx.stroke(); ctx.beginPath(); ctx.moveTo(38.6, 41 + raise); ctx.lineTo(40.6, 35.4 + raise); ctx.stroke(); }
  }
  /* nose */
  fillStroke([[56.5, 51], [60, 59.5], [56, 61.2], [57.5, 58]], skinSh, 0);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(59.6, 57.4); ctx.quadraticCurveTo(60.6, 60, 58.6, 60.8); ctx.lineTo(55.6, 61.1); ctx.stroke();
  ctx.fillStyle = rgba(skinHi, 0.85); ctx.beginPath(); ctx.ellipse(54.6, 54.5, 0.9, 2.6, -0.15, 0, TAU); ctx.fill();
  /* mouth */
  drawMouth(ctx, spec, expr, fillStroke, curve, skinSh);
  /* scars & paint */
  ctx.strokeStyle = '#b8586a'; ctx.lineWidth = 1.4;
  if (spec.scar === 'eye') { ctx.beginPath(); ctx.moveTo(64, 38); ctx.lineTo(60, 58); ctx.stroke(); }
  if (spec.scar === 'cheek') { ctx.beginPath(); ctx.moveTo(34, 58); ctx.lineTo(42, 62); ctx.stroke(); }
  if (spec.scar === 'nose') { ctx.fillStyle = '#f4ece0'; ctx.fillRect(48, 54, 14, 4); ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.strokeRect(48, 54, 14, 4); }
  if (spec.scar === 'cross') { ctx.beginPath(); ctx.moveTo(32, 54); ctx.lineTo(42, 64); ctx.moveTo(42, 54); ctx.lineTo(32, 64); ctx.stroke(); }
  if (spec.scar === 'slash') {   // straight down through the near (right) eye: forehead, split brow, then the cheek
    const seg = (w, col, dx) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(38.6 + dx, 30); ctx.lineTo(39.4 + dx, 41.5); ctx.moveTo(40 + dx, 53.5); ctx.quadraticCurveTo(39.8 + dx, 62, 35.4 + dx, 73); ctx.stroke(); };
    seg(1.6, celShadow(skin, 0.62), 0); seg(0.6, rgba(mixHex(skin, '#ffffff', 0.25), 0.8), 1.2);
    ctx.strokeStyle = '#b8586a'; ctx.lineWidth = 1.4;
  }
  if (spec.scar === 'stitches') { ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(66, 44); ctx.lineTo(64, 62); ctx.stroke(); for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(63, 46 + i * 4); ctx.lineTo(68, 47 + i * 4); ctx.stroke(); } }
  if (spec.facePaint === 'warpaint') { ctx.fillStyle = C.accent; fillStroke([[32, 56], [44, 56], [43, 59], [32, 60]], C.accent, 0); fillStroke([[56, 56], [66, 55], [66, 58], [57, 59]], C.accent, 0); }
  if (spec.facePaint === 'tiger') { ctx.strokeStyle = INK; ctx.lineWidth = 1.6; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(30, 52 + i * 5); ctx.lineTo(38, 54 + i * 5); ctx.stroke(); ctx.beginPath(); ctx.moveTo(70, 50 + i * 5); ctx.lineTo(64, 52 + i * 5); ctx.stroke(); } }
  if (spec.facePaint === 'tears') { ctx.strokeStyle = C.accent; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(40, 54); ctx.lineTo(39, 66); ctx.moveTo(61, 54); ctx.lineTo(62, 64); ctx.stroke(); }
  if (spec.facePaint === 'kabuki') { ctx.strokeStyle = C.accent; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(35, 52); ctx.quadraticCurveTo(29, 46, 28, 36); ctx.moveTo(67, 51); ctx.quadraticCurveTo(70, 45, 69, 37); ctx.stroke(); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(51, 32); ctx.lineTo(52, 40); ctx.stroke(); }
  if (spec.facePaint === 'eyeblack') { ctx.fillStyle = '#1a1418'; ctx.beginPath(); ctx.ellipse(41, 56.5, 5.5, 1.8, 0.05, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(62, 55.5, 4, 1.5, -0.1, 0, TAU); ctx.fill(); }
  if (spec.facePaint === 'cracks') { // glowing fissures under each eye and down the middle of the forehead
    const g = C.glow || '#3a9aff';
    for (const [w, col] of [[2.8, rgba(g, 0.45)], [0.9, shade(g, 0.45)]]) {
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
      ctx.moveTo(38, 55); ctx.lineTo(35, 60); ctx.lineTo(37, 65); ctx.lineTo(33, 71); ctx.moveTo(35, 60); ctx.lineTo(30, 62);
      ctx.moveTo(63, 54); ctx.lineTo(67, 59); ctx.lineTo(65, 64); ctx.lineTo(69, 70); ctx.moveTo(65, 64); ctx.lineTo(61, 68);
      ctx.moveTo(53, 26); ctx.lineTo(50, 33); ctx.lineTo(52, 38); ctx.lineTo(50, 43); ctx.moveTo(50, 33); ctx.lineTo(45, 29);
      ctx.stroke();
    }
  }
  if (spec.facePaint === 'calavera') {
    ctx.save();
    ctx.beginPath(); { const n = face.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let m = mid(face[n - 1], face[0]); ctx.moveTo(m[0], m[1]); for (let i = 0; i < n; i++) { const p = face[i], q = face[(i + 1) % n], mm = mid(p, q); ctx.quadraticCurveTo(p[0], p[1], mm[0], mm[1]); } ctx.closePath(); }
    ctx.moveTo(48, 49); ctx.ellipse(41, 49, 7, 5, 0, 0, TAU); ctx.moveTo(66, 48.5); ctx.ellipse(61, 48.5, 5, 4.6, 0, 0, TAU);
    ctx.fillStyle = rgba('#f2eee6', 0.9); ctx.fill('evenodd'); ctx.clip('evenodd');
    ctx.strokeStyle = '#2a1a2a'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.ellipse(41, 49, 8.6, 6.6, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.ellipse(61, 48.5, 6.4, 6, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = C.accent; for (const [px, py] of [[33, 44], [36, 40], [40, 38.5], [44, 39], [47, 42]]) { ctx.beginPath(); ctx.arc(px, py, 1.4, 0, TAU); ctx.fill(); }
    ctx.beginPath(); ctx.arc(52, 30, 2.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(52, 30, 1, 0, TAU); ctx.fill();
    ctx.restore();
    fillStroke([[55, 56], [60, 61], [54, 61]], '#2a1a2a', 0);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(45, 67.5); ctx.lineTo(59, 66.8); ctx.stroke();
    ctx.lineWidth = 0.9; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(52 + i * 2.6, 64.8); ctx.lineTo(52 + i * 2.6, 70); ctx.stroke(); }
  }
  if (lucha) drawLuchaMask(ctx, face, C, expr, fillStroke);

  /* ------------------------------------------------ damage overlay */
  if (dmg > 0 || expr === 'ko') drawFaceDamage(ctx, Math.max(dmg, expr === 'ko' ? 2 : 0), rng, skin);

  /* ------------------------------------------------ front hair + headwear */
  if (hatOn) hatClip();
  if (!lucha) drawHairFront(ctx, spec.hair, hair, hairSh, hairHi, curve, fillStroke, rng, spec);
  if (hatOn) ctx.restore();
  drawHeadwear(ctx, spec, C, curve, fillStroke);

  /* sweat / effects */
  if (expr === 'hurt' || dmg >= 1) { curve([[72, 30], [74, 35], [72, 38], [70, 35]], '#d8f2ff', 1.2); }
  if (expr === 'hurt') { curve([[24, 34], [26, 39], [24, 42], [22, 39]], '#d8f2ff', 1.2); }
  if (expr === 'win') { ctx.fillStyle = '#fff'; for (const [sx, sy] of [[80, 20], [86, 30]]) { ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, r = k % 2 ? 1.2 : 4; ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); } ctx.fill(); } }
  ctx.restore();
  if (expr === 'shout') { // speed lines
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
    for (let i = 0; i < 14; i++) { const a = rng() * TAU, r0 = 44 + rng() * 6; ctx.beginPath(); ctx.moveTo(50 + Math.cos(a) * r0, 50 + Math.sin(a) * r0); ctx.lineTo(50 + Math.cos(a) * 75, 50 + Math.sin(a) * 75); ctx.stroke(); }
  }
  ctx.restore();
}

/** Full-head lucha mask (accent base, wrap trim) with eye and mouth openings. */
function drawLuchaMask(ctx, face, C, expr, fillStroke) {
  const base = C.accent, trim = C.wrap;
  const pts = [[27, 67], [21, 53], [20, 38], [25, 25], [36, 15], [50, 13], [62, 16], [69, 25], face[9], face[8], face[7], face[6], face[5], face[4]];
  const shape = () => {
    const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let m = mid(pts[n - 1], pts[0]); ctx.moveTo(m[0], m[1]);
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], mm = mid(p, q); ctx.quadraticCurveTo(p[0], p[1], mm[0], mm[1]); }
    ctx.closePath();
  };
  const mouthRy = expr === 'shout' ? 7 : 4.6;
  const holes = () => { ctx.moveTo(48.5, 49); ctx.ellipse(41, 49, 7.5, 5.8, 0, 0, TAU); ctx.moveTo(66.5, 48.5); ctx.ellipse(61, 48.5, 5.5, 5.2, 0, 0, TAU); ctx.moveTo(59, 68); ctx.ellipse(52, 68, 7, mouthRy, 0, 0, TAU); };
  // eye flame trims first (under the base so the holes cut through cleanly)
  ctx.save();
  ctx.beginPath(); shape(); holes(); ctx.fillStyle = base; ctx.fill('evenodd');
  ctx.clip('evenodd');
  ctx.fillStyle = shade(base, -0.25); ctx.beginPath(); ctx.moveTo(20, 30); ctx.lineTo(34, 30); ctx.lineTo(36, 70); ctx.lineTo(20, 70); ctx.fill();
  ctx.fillStyle = trim; ctx.strokeStyle = '#120a12'; ctx.lineWidth = 1.2;
  for (const [ex, ey, rx, ry, s] of [[41, 49, 7.5, 5.8, -1], [61, 48.5, 5.5, 5.2, 1]]) {
    // almond trim that sweeps out into two flame tips toward the temple
    const P = [[ex - s * (rx + 2.5), ey + 1], [ex - s * rx * 0.3, ey + ry + 3.2], [ex + s * (rx + 2), ey + ry * 0.6], [ex + s * (rx + 9), ey - 4], [ex + s * (rx + 4), ey - ry - 1],
      [ex + s * (rx + 7), ey - ry - 9], [ex + s * (rx * 0.2), ey - ry - 3.5], [ex - s * (rx * 0.6), ey - ry - 2.5]];
    ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
    for (let i = 1; i <= P.length; i++) { const p = P[i % P.length], q = P[i - 1]; ctx.quadraticCurveTo(q[0] + (p[0] - q[0]) * 0.5 + (i % 2 ? 0.8 : -0.8), q[1] + (p[1] - q[1]) * 0.5, p[0], p[1]); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(52, 68, 9.5, mouthRy + 2.6, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 4; ctx.strokeStyle = trim; ctx.beginPath(); ctx.moveTo(47, 10); ctx.quadraticCurveTo(53, 28, 52, 41); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = '#120a12'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(22, 40 + i * 6); ctx.lineTo(27, 43 + i * 6); ctx.moveTo(27, 40 + i * 6); ctx.lineTo(22, 43 + i * 6); ctx.stroke(); }
  ctx.restore();
  ctx.beginPath(); shape(); holes(); ctx.strokeStyle = '#120a12'; ctx.lineWidth = 2.2; ctx.stroke();
  fillStroke([[57, 52], [60, 60], [56, 61]], null, 1.4, false);
}

function faceOutline(shape, build) {
  const heavy = build === 'heavy' || build === 'giant';
  const F = {
    oval: [[34, 28], [29, 40], [30, 54], [35, 65], [44, 74], [53, 77], [62, 71], [68, 60], [70, 46], [68, 32], [58, 22], [44, 21]],
    sharp: [[34, 28], [29, 40], [31, 54], [37, 65], [47, 75], [56, 80], [62, 70], [68, 58], [70, 45], [68, 32], [58, 22], [44, 21]],
    round: [[33, 28], [28, 40], [29, 54], [33, 66], [42, 74], [53, 76], [63, 71], [70, 60], [71, 46], [69, 32], [58, 22], [44, 21]],
    square: [[33, 28], [28, 40], [29, 56], [32, 68], [42, 75], [56, 76], [64, 72], [70, 62], [71, 46], [69, 32], [58, 22], [44, 21]],
    long: [[34, 26], [29, 38], [30, 54], [35, 68], [44, 78], [54, 82], [62, 74], [68, 62], [70, 46], [68, 30], [58, 20], [44, 19]],
    heart: [[33, 27], [28, 39], [29, 52], [35, 63], [45, 74], [53, 80], [61, 72], [67, 60], [71, 46], [70, 31], [58, 20], [43, 20]],
    diamond: [[36, 27], [30, 38], [27, 50], [33, 63], [44, 74], [53, 79], [62, 71], [70, 58], [73, 46], [69, 33], [59, 23], [46, 22]],
    vline: [[34, 28], [30, 40], [31, 53], [37, 64], [47, 76], [54, 83], [61, 72], [67, 59], [69, 45], [67, 32], [58, 22], [44, 21]],
    wide: [[32, 29], [26, 40], [27, 54], [31, 65], [41, 73], [53, 75], [65, 71], [72, 60], [74, 46], [71, 32], [59, 22], [44, 21]],
    chiseled: [[33, 28], [28, 40], [31, 55], [34, 66], [46, 77], [56, 78], [64, 70], [69, 57], [71, 45], [69, 32], [58, 22], [44, 21]],
    soft: [[34, 28], [29, 40], [29, 54], [33, 65], [42, 73], [52, 76], [62, 71], [68, 61], [70, 46], [68, 32], [58, 22], [44, 21]],
    gaunt: [[35, 26], [30, 38], [32, 53], [35, 66], [44, 77], [53, 81], [61, 73], [66, 61], [68, 46], [67, 30], [58, 20], [44, 19]],
    pear: [[36, 28], [31, 40], [29, 55], [30, 67], [40, 76], [54, 77], [65, 73], [71, 62], [71, 47], [67, 32], [58, 23], [45, 22]],
    boxy: [[32, 29], [27, 40], [27, 55], [29, 67], [40, 74], [56, 75], [66, 71], [72, 61], [73, 46], [71, 32], [59, 23], [44, 22]],
    warrior: [[33, 27], [28, 39], [30, 53], [35, 65], [45, 78], [57, 80], [64, 71], [69, 58], [71, 44], [69, 30], [58, 20], [44, 19]],
  }[shape] || null;
  const f = (F || [[34, 28], [29, 40], [30, 54], [35, 65], [44, 74], [53, 77], [62, 71], [68, 60], [70, 46], [68, 32], [58, 22], [44, 21]]).map(p => p.slice());
  if (heavy) f.forEach(p => { if (p[1] > 50) p[0] += (p[0] < 50 ? -2 : 2); });
  return f;
}

function drawEyes(ctx, spec, C, expr, fillStroke, curve) {
  const style = spec.eyes;
  const eyes = [{ x: 41, y: 49, w: 8.5, far: false }, { x: 61, y: 48.5, w: 6.5, far: true }];
  for (const e of eyes) {
    const { x, y, w } = e;
    if (expr === 'hurt') { // squeezed shut ><
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x - w * 0.8, y - 3); ctx.lineTo(x + (e.far ? -1 : 1) * w * 0.4, y); ctx.lineTo(x - w * 0.8, y + 2.5); ctx.stroke();
      continue;
    }
    if (expr === 'ko') { // swirl/X eyes
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 3.5, y - 3.5); ctx.lineTo(x + 3.5, y + 3.5); ctx.moveTo(x + 3.5, y - 3.5); ctx.lineTo(x - 3.5, y + 3.5); ctx.stroke();
      continue;
    }
    const sz = e.far ? 0.82 : 1;
    const h = ({ round: 9, narrow: 4.6, cold: 6, sleepy: 5.4, sharp: 4.4, droopy: 6.6, wide: 10, hooded: 5, cat: 5.2, sparkle: 10, beady: 6.4, tired: 5, stern: 4.2, demon: 6.4 }[style] || 7) * sz;
    const lid = expr === 'win' ? 2 : 0, side = e.far ? 1 : -1;        // side: which way the outer corner points
    const tilt = style === 'demon' ? 3.6 : style === 'sharp' || style === 'cat' ? 2.8 : (style === 'fierce' || style === 'glowing' || style === 'cold' || style === 'stern' || expr === 'shout') ? 1.8 : style === 'droopy' ? -1.8 : style === 'sleepy' || style === 'tired' ? -0.6 : 0;
    // eye socket shading + lid crease
    // sclera (almond: inner corner lower when the eye is tilted)
    const pIn = [x - side * w, y + tilt * 0.4], pOut = [x + side * w, y - tilt * 0.3];
    const demon = style === 'demon', hot = demon || style === 'glowing';
    const scl = demon // an angry wedge: the upper lid slopes hard down toward the nose
      ? [pIn, [x - side * w * 0.3, y - h * 0.32], [x + side * w * 0.6, y - h * 0.95], pOut, [x + side * w * 0.4, y + h * 0.3], [x - side * w * 0.45, y + h * 0.25]]
      : [pIn, [x - side * w * 0.35, y - h * 0.8 + lid + tilt * 0.3], [x + side * w * 0.55, y - h * 0.85 + lid - tilt * 0.3], pOut, [x + side * w * 0.4, y + h * 0.35], [x - side * w * 0.45, y + h * 0.38]];
    ctx.save();
    ctx.beginPath(); { const n = scl.length, mid = (a2, b2) => [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2]; let m = mid(scl[n - 1], scl[0]); ctx.moveTo(m[0], m[1]); for (let i = 0; i < n; i++) { const pp = scl[i], qq = scl[(i + 1) % n], mm = mid(pp, qq); ctx.quadraticCurveTo(pp[0], pp[1], mm[0], mm[1]); } ctx.closePath(); }
    ctx.fillStyle = demon ? mixHex(C.glow, '#04050a', 0.82) : style === 'glowing' ? mixHex(C.glow, '#1a1020', 0.7) : '#f8f4ee'; ctx.fill(); ctx.clip();
    ctx.fillStyle = rgba('#8a7a90', 0.35); ctx.fillRect(x - w - 2, y - h - 2, w * 2 + 4, h * 0.45 + 2);       // lash shadow on the white
    // iris: dark rim, top shadow, bright lower crescent, pupil, catch-lights
    const ic = hot ? C.glow : C.eye;
    const big = style === 'round' || style === 'wide' || style === 'sparkle';
    const irx = (demon ? 0.42 : style === 'cold' || style === 'sharp' || style === 'stern' ? 0.36 : style === 'beady' ? 0.24 : big ? 0.58 : style === 'cat' ? 0.44 : 0.5) * w, iry = h * (big ? 0.62 : style === 'beady' ? 0.42 : style === 'stern' ? 0.95 : 0.78);
    const ix = x + side * 0.6, iy = y - h * 0.18;
    ctx.fillStyle = shade(ic, -0.45); ctx.beginPath(); ctx.ellipse(ix, iy, irx, iry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = ic; ctx.beginPath(); ctx.ellipse(ix, iy + 0.4, irx - 0.8, iry - 0.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade(ic, 0.45); ctx.beginPath(); ctx.ellipse(ix, iy + iry * 0.45, irx * 0.75, iry * 0.4, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = rgba(shade(ic, -0.6), 0.8); ctx.beginPath(); ctx.ellipse(ix, iy - iry * 0.45, irx, iry * 0.5, 0, Math.PI, TAU); ctx.fill();
    if (demon) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(ix, iy + iry * 0.1, irx * 0.6, iry * 0.6, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#071030'; ctx.beginPath(); ctx.ellipse(ix, iy + iry * 0.05, irx * 0.11, iry * 0.8, 0, 0, TAU); ctx.fill(); }   // white-hot, split by a slit pupil
    else { ctx.fillStyle = style === 'glowing' ? '#ffffff' : '#0c0810'; ctx.beginPath(); ctx.ellipse(ix, iy, irx * (style === 'cat' ? 0.13 : style === 'cold' || style === 'sharp' ? 0.25 : 0.38), iry * (style === 'cat' ? 0.95 : 0.5), 0, 0, TAU); ctx.fill(); }
    if (style === 'sparkle') { ctx.fillStyle = '#ffffff'; const sx = ix - side * irx * 0.25, sy = iy + iry * 0.1, r = 2.2 * sz; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, rr = k % 2 ? r * 0.35 : r; ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
    if (style === 'wide' || style === 'sparkle') { ctx.fillStyle = rgba('#ffffff', 0.85); ctx.beginPath(); ctx.arc(ix - side * irx * 0.2, iy - iry * 0.05, 0.9 * sz, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(ix + side * irx * 0.45, iy + iry * 0.15, 0.6 * sz, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ix + side * irx * 0.35, iy - iry * 0.4, (style === 'stern' ? 0.9 : 1.5) * sz, (style === 'stern' ? 1 : 1.9) * sz, 0, 0, TAU); ctx.fill();
    if (style !== 'stern') { ctx.beginPath(); ctx.arc(ix - side * irx * 0.4, iy + iry * 0.42, 0.8 * sz, 0, TAU); ctx.fill(); }
    if (hot) { ctx.fillStyle = rgba(C.glow, 0.5); ctx.beginPath(); ctx.arc(ix, iy, irx * 1.4, 0, TAU); ctx.fill(); }
    ctx.restore();
    if (hot) { ctx.fillStyle = rgba(C.glow, demon ? 0.32 : 0.25); ctx.beginPath(); ctx.ellipse(x, y - 1, w * (demon ? 1.8 : 1.5), h * (demon ? 1.2 : 1), 0, 0, TAU); ctx.fill(); }
    // upper lash: a filled wedge thickening toward the outer corner, plus a wing flick
    const L0 = [pIn[0] - side * 0.6, pIn[1] + 0.3], L1 = demon ? [x + side * w * 0.15, y - h * 0.62] : [x - side * w * 0.2, y - h * 0.95 + lid], L2 = [pOut[0] + side * 0.8, pOut[1] - 0.8];
    ctx.fillStyle = INK; ctx.beginPath();
    ctx.moveTo(L0[0], L0[1]); ctx.quadraticCurveTo(L1[0], L1[1] - 2.6, L2[0], L2[1] - 1.6);
    const wingY = style === 'droopy' ? 2.6 : demon ? -5 : style === 'sharp' || style === 'cat' ? -4.2 : -3.2;   // tareme wing flicks down, sharp eyes flick hard up
    ctx.lineTo(L2[0] + side * 3 * sz, L2[1] + wingY * sz); ctx.lineTo(L2[0] + side * 0.6, L2[1] + 1.4);
    ctx.quadraticCurveTo(L1[0], L1[1] + 0.6, L0[0] + side * 0.6, L0[1] + 0.8); ctx.closePath(); ctx.fill();
    if (style === 'round') { ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.beginPath(); ctx.moveTo(L2[0] - side * 1.5, L2[1]); ctx.lineTo(L2[0] + side * 1.6, L2[1] - 3.2); ctx.stroke(); }
    // lid crease
    ctx.strokeStyle = rgba(shade(C.skin, -0.4), 0.7); ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(x - side * w * 0.2, y - h - 1.2 + lid); ctx.quadraticCurveTo(x + side * w * 0.4, y - h - 1.8 + lid, x + side * w * 0.95, y - h * 0.55 - 1.2); ctx.stroke();
    if (style === 'tired') { ctx.strokeStyle = rgba(shade(C.skin, -0.35), 0.85); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - side * w * 0.6, y + h * 0.75); ctx.quadraticCurveTo(x, y + h + 1.4, x + side * w * 0.7, y + h * 0.55); ctx.stroke(); }
    if (style === 'sleepy' || style === 'hooded' || style === 'tired' || expr === 'win') { ctx.fillStyle = shade(C.skin, -0.18); ctx.beginPath(); ctx.ellipse(x, y - h * 0.62 + lid, w * 1.02, h * 0.32, 0, Math.PI, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(x, y - h * 0.62 + lid, w * 1.02, h * 0.32, 0, 0.05, Math.PI - 0.05); ctx.stroke(); }
    // lower lid: soft line, ink at the outer corner, lashes on round eyes
    ctx.strokeStyle = rgba(shade(C.skin, -0.4), 0.9); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - side * w * 0.45, y + h * 0.42); ctx.quadraticCurveTo(x + side * w * 0.3, y + h * 0.5, pOut[0], pOut[1] + 0.5); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x + side * w * 0.45, y + h * 0.38); ctx.lineTo(pOut[0] + side * 0.4, pOut[1] + 0.3); ctx.stroke();
  }
}

function drawMouth(ctx, spec, expr, fillStroke, curve, skinSh) {
  const mx = 52, my = 67;
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
  if (spec.mouth === 'ragefangs' && expr !== 'hurt' && expr !== 'ko') { // a furious snarl: wide, corners dragged down, clenched teeth and long fangs
    const op = expr === 'shout' ? 3.4 : expr === 'win' ? 1.2 : 0;
    const M = [[mx - 9, my + 2.4], [mx - 5, my - 1.6], [mx, my - 2.4], [mx + 5, my - 1.8], [mx + 9, my + 2], [mx + 6, my + 4.6 + op], [mx, my + 5.4 + op], [mx - 6, my + 4.8 + op]];
    fillStroke(M, '#3a0810', 1.6);
    ctx.save(); ctx.beginPath(); M.forEach(([x2, y2], i) => (i ? ctx.lineTo(x2, y2) : ctx.moveTo(x2, y2))); ctx.closePath(); ctx.clip();
    ctx.fillStyle = '#f2eee8'; ctx.fillRect(mx - 8, my - 3, 16, 2.4); ctx.fillRect(mx - 7, my + 3.4 + op, 14, 2.4);                 // rows of teeth
    ctx.strokeStyle = rgba(INK, 0.55); ctx.lineWidth = 0.5; ctx.beginPath(); for (let i = -3; i <= 3; i++) { ctx.moveTo(mx + i * 2, my - 3); ctx.lineTo(mx + i * 2, my - 0.8); } ctx.stroke();
    ctx.restore();
    for (const sd of [-1, 1]) {
      fillStroke([[mx + sd * 5.6, my - 1.4], [mx + sd * 4.7, my + 4.4 + op * 0.6], [mx + sd * 3.6, my - 1.8]], '#ffffff', 0.8);       // upper fangs, past the lower teeth
      fillStroke([[mx + sd * 2.8, my + 4.6 + op], [mx + sd * 2.2, my + 1.4 + op * 0.4], [mx + sd * 1.4, my + 4.8 + op]], '#ffffff', 0.7);   // lower fangs, pointing up
      ctx.strokeStyle = rgba(INK, 0.8); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx + sd * 9.6, my + 3.4); ctx.quadraticCurveTo(mx + sd * 10.4, my - 2, mx + sd * 7, my - 6.4); ctx.stroke();   // the sneer, up to the nose
    }
    return;
  }
  if (expr === 'hurt') {
    curve([[mx - 6, my - 1], [mx + 5, my - 2], [mx + 6, my + 3], [mx - 5, my + 4]], '#4a1018', 1.6);
    ctx.fillStyle = '#fff'; ctx.fillRect(mx - 5, my - 1, 10, 2); ctx.fillRect(mx - 4, my + 2, 8, 1.4);
    return;
  }
  if (expr === 'shout') { curve([[mx - 6, my - 3], [mx + 6, my - 3], [mx + 5, my + 7], [mx - 4, my + 7]], '#4a1018', 1.8); ctx.fillStyle = '#fff'; ctx.fillRect(mx - 5, my - 2.5, 10, 2); ctx.fillStyle = '#c83a4a'; ctx.beginPath(); ctx.ellipse(mx, my + 5, 3.5, 1.6, 0, 0, TAU); ctx.fill(); return; }
  if (expr === 'ko') { curve([[mx - 4, my], [mx + 4, my - 1], [mx + 3, my + 4], [mx - 3, my + 4]], '#4a1018', 1.6); return; }
  if (expr === 'win' || spec.mouth === 'smirk') {
    ctx.beginPath(); ctx.moveTo(mx - 6, my + 1); ctx.quadraticCurveTo(mx, my + 3, mx + 6, my - 2); ctx.stroke();
    if (expr === 'win') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(mx - 4, my + 1); ctx.quadraticCurveTo(mx, my + 2.6, mx + 4, my - 0.6); ctx.lineTo(mx + 3, my + 0.6); ctx.lineTo(mx - 3, my + 1.4); ctx.fill(); }
    return;
  }
  if (spec.mouth === 'grin') {
    curve([[mx - 7, my - 2], [mx + 7, my - 4], [mx + 5, my + 3], [mx - 5, my + 3.4]], '#ffffff', 1.6);
    ctx.strokeStyle = rgba('#8a8090', 0.8); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(mx - 6, my + 0.2); ctx.lineTo(mx + 6, my - 1.2); ctx.stroke();
    return;
  }
  if (spec.mouth === 'gritted') {
    fillStroke([[mx - 6, my - 1.6], [mx + 6, my - 2.4], [mx + 5.5, my + 2.4], [mx - 5.5, my + 2.8]], '#f4f0ec', 1.5);
    ctx.strokeStyle = rgba(INK, 0.7); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(mx - 5.5, my + 0.4); ctx.lineTo(mx + 5.5, my - 0.2);
    for (let i = -2; i <= 2; i++) { ctx.moveTo(mx + i * 2.2, my - 2); ctx.lineTo(mx + i * 2.2, my + 2.4); } ctx.stroke();
    return;
  }
  if (spec.mouth === 'smile') {
    ctx.beginPath(); ctx.moveTo(mx - 6, my - 1.6); ctx.quadraticCurveTo(mx, my + 3.2, mx + 6, my - 2.4); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx - 7, my - 2.4); ctx.lineTo(mx - 5.6, my - 0.8); ctx.stroke();
    return;
  }
  if (spec.mouth === 'snarl') {
    fillStroke([[mx - 5, my + 0.6], [mx + 1, my], [mx + 4, my - 3], [mx + 6.5, my - 2], [mx + 5, my + 1.6], [mx - 4, my + 1.8]], '#4a1018', 1.5);
    ctx.fillStyle = '#f4f0ec'; ctx.fillRect(mx + 1, my - 1.4, 4.6, 1.3); fillStroke([[mx + 3.6, my - 0.4], [mx + 4.4, my + 1.6], [mx + 5.2, my - 0.4]], '#f4f0ec', 0.7);
    return;
  }
  if (spec.mouth === 'tongue') {
    ctx.beginPath(); ctx.moveTo(mx - 5, my); ctx.quadraticCurveTo(mx, my + 1.2, mx + 5, my - 0.8); ctx.stroke();
    curve([[mx + 0.5, my + 0.4], [mx + 4.5, my - 0.2], [mx + 4.4, my + 4.4], [mx + 1.6, my + 4.6]], '#d84a58', 1.3);
    ctx.strokeStyle = rgba('#8a1a28', 0.8); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(mx + 2.6, my + 1); ctx.lineTo(mx + 2.9, my + 3.4); ctx.stroke();
    return;
  }
  if (spec.mouth === 'pout') {
    ctx.beginPath(); ctx.moveTo(mx - 3, my); ctx.quadraticCurveTo(mx, my - 1, mx + 3, my); ctx.stroke();
    ctx.fillStyle = rgba(mixHex(skinSh, '#c04050', 0.45), 0.9); ctx.beginPath(); ctx.ellipse(mx, my + 2.2, 2.8, 1.5, 0, 0, TAU); ctx.fill();
    return;
  }
  if (spec.mouth === 'open') {
    curve([[mx - 5, my - 2], [mx + 5, my - 2.6], [mx + 4, my + 5], [mx - 3.5, my + 5.4]], '#4a1018', 1.7);
    ctx.fillStyle = '#fff'; ctx.fillRect(mx - 4, my - 2, 8, 1.6); ctx.fillStyle = '#c83a4a'; ctx.beginPath(); ctx.ellipse(mx, my + 3.8, 2.8, 1.2, 0, 0, TAU); ctx.fill();
    return;
  }
  if (spec.mouth === 'frown') { ctx.beginPath(); ctx.moveTo(mx - 5, my + 2); ctx.quadraticCurveTo(mx, my - 1, mx + 5, my + 1.5); ctx.stroke(); return; }
  if (spec.mouth === 'stern') { // a set, flat line with the corners pressed in, a shadow under the lower lip
    ctx.beginPath(); ctx.moveTo(mx - 6, my + 0.6); ctx.lineTo(mx + 6, my - 0.2); ctx.stroke();
    ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(mx - 6.4, my - 0.6); ctx.lineTo(mx - 6, my + 1.8); ctx.moveTo(mx + 6.4, my - 1.2); ctx.lineTo(mx + 6, my + 1.2); ctx.stroke();
    ctx.fillStyle = rgba(skinSh, 0.85); ctx.beginPath(); ctx.ellipse(mx, my + 3.4, 3.6, 0.9, 0, 0, TAU); ctx.fill();
    return;
  }
  if (spec.mouth === 'fangs') { ctx.beginPath(); ctx.moveTo(mx - 6, my); ctx.lineTo(mx + 6, my - 1); ctx.stroke(); ctx.fillStyle = '#fff'; fillStroke([[mx - 4, my], [mx - 2.5, my + 3.5], [mx - 1, my]], '#fff', 0.8); fillStroke([[mx + 2, my - 0.4], [mx + 3.5, my + 3], [mx + 5, my - 0.6]], '#fff', 0.8); return; }
  ctx.beginPath(); ctx.moveTo(mx - 5, my); ctx.quadraticCurveTo(mx, my + 0.6, mx + 5, my - 0.6); ctx.stroke();
  ctx.fillStyle = rgba(mixHex(skinSh, '#c04050', 0.35), 0.8); ctx.beginPath(); ctx.ellipse(mx, my + 3, 3.4, 1.1, 0, 0, TAU); ctx.fill();
}

function drawFaceDamage(ctx, dmg, rng, skin) {
  // dirt smudges
  ctx.fillStyle = 'rgba(110,86,60,0.35)';
  for (let i = 0; i < 6 * dmg; i++) { ctx.beginPath(); ctx.arc(32 + rng() * 36, 30 + rng() * 44, 0.6 + rng() * 1.2, 0, TAU); ctx.fill(); }
  if (dmg >= 2) {
    // bruise under near eye
    const g = ctx.createRadialGradient(40, 55, 0, 40, 55, 9);
    g.addColorStop(0, 'rgba(110,40,130,0.55)'); g.addColorStop(1, 'rgba(110,40,130,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(40, 55, 9, 0, TAU); ctx.fill();
    // cheek cut
    ctx.strokeStyle = '#a01020'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(62, 58); ctx.lineTo(67, 62); ctx.stroke();
    // blood trickle from brow
    ctx.fillStyle = '#8a0c14';
    ctx.beginPath(); ctx.moveTo(56, 30); ctx.lineTo(58, 30); ctx.lineTo(58.5, 44); ctx.quadraticCurveTo(57, 47, 55.8, 44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8202a'; ctx.fillRect(56.4, 31, 0.8, 11);
    // nose blood
    ctx.fillStyle = '#8a0c14'; ctx.fillRect(57.5, 61, 1.6, 4);
    // bandaid
    ctx.fillStyle = '#f0d0a0'; ctx.save(); ctx.translate(66, 36); ctx.rotate(0.5); ctx.fillRect(-4, -1.5, 8, 3); ctx.strokeStyle = INK; ctx.lineWidth = 0.6; ctx.strokeRect(-4, -1.5, 8, 3); ctx.restore();
  }
  if (dmg >= 3) {
    // swollen far eye, more blood, mouth corner blood
    ctx.fillStyle = 'rgba(90,30,110,0.45)'; ctx.beginPath(); ctx.ellipse(62, 48, 7, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a0c14'; ctx.beginPath(); ctx.moveTo(57, 68); ctx.lineTo(58.6, 68); ctx.lineTo(58.4, 76); ctx.lineTo(57.2, 76); ctx.fill();
    ctx.strokeStyle = '#a01020'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(34, 42); ctx.lineTo(38, 48); ctx.moveTo(36, 42); ctx.lineTo(39, 46); ctx.stroke();
  }
}

/* ---------------------------------------------------------------- hair */
/** the demon mane's sprite grid in portrait units: x in face half-widths from the middle, y in face half-widths up from the eye line */
const DM_P = (x, y) => [51 + x * 23, 47 - y * 22];
/** a pointed feather from a root to a tip, widest a third of the way, bent sideways by bend; an optional bright streak down its middle */
function dmLeaf(ctx, r, t, w, fill, o = {}) {
  const [x0, y0] = r, [x1, y1] = t, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, b = o.bend || 0;
  const mx = x0 + dx * 0.38 + nx * b, my = y0 + dy * 0.38 + ny * b, rw = o.root != null ? o.root : 0.45;
  ctx.beginPath(); ctx.moveTo(x0 + nx * w * rw, y0 + ny * w * rw);
  ctx.quadraticCurveTo(mx + nx * w * 1.3, my + ny * w * 1.3, x1, y1);
  ctx.quadraticCurveTo(mx - nx * w * 1.3, my - ny * w * 1.3, x0 - nx * w * rw, y0 - ny * w * rw);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (o.lw !== 0) { ctx.strokeStyle = INK; ctx.lineWidth = o.lw || 1.1; ctx.stroke(); }
  if (o.hi) { ctx.strokeStyle = o.hi; ctx.lineWidth = o.hw || 0.9; ctx.beginPath(); ctx.moveTo(x0 + dx * 0.18 + nx * w * 0.2, y0 + dy * 0.18 + ny * w * 0.2); ctx.quadraticCurveTo(mx + nx * w * 0.35, my + ny * w * 0.35, x0 + dx * 0.78, y0 + dy * 0.78); ctx.stroke(); }
}
/** the demon mane's colours, like the sprite: near-black navy under mid-blue feathers with saturated bright-blue streaks */
const dmCols = hair => ({ dark: shade(hair, -0.5), mid: hueTone(hair, -3, 0, 1.05, 0), alt: shade(hair, -0.22), hi: hueTone(hair, -8, 12, 1.2, 26) });

function drawHairBack(ctx, style, hair, sh, hi, curve, fillStroke, rng) {
  const stubble = (x0, y0, x1, y1, n = 220, a = 0.6) => { ctx.fillStyle = rgba(hair, a); for (let i = 0; i < n; i++) ctx.fillRect(x0 + rng() * (x1 - x0), y0 + rng() * (y1 - y0), 0.9, 0.9); };
  switch (style) {
    case 'spiky': { const sc = ([x, y]) => [50 + (x - 50) * 0.8, 32 + (y - 32) * 0.92]; fillStroke([[22, 60], [10, 50], [20, 44], [8, 30], [24, 28], [16, 12], [34, 18], [36, 2], [50, 14], [60, 2], [66, 16], [82, 8], [78, 24], [92, 26], [80, 36], [86, 46], [74, 46]].map(sc), hair); fillStroke([[20, 44], [8, 30], [24, 28], [28, 40]].map(sc), sh, 0); break; }
    case 'messy': { const pts = []; for (let i = 0; i <= 22; i++) { const a = Math.PI * (0.95 + i / 22 * 1.1), r = i % 2 ? 32 + rng() * 4 : 26 + rng() * 2, j = i % 2 ? rng.range(-0.06, 0.06) : 0; pts.push([50 + Math.cos(a + j) * r * 1.02, 38 + Math.sin(a + j) * r * 0.95]); } fillStroke([[25, 58]].concat(pts, [[75, 52]]), hair); fillStroke(pts.slice(0, 7).concat([[30, 40]]), sh, 0); break; }
    case 'crop': { // rounded spiky dome, spikes flaring out over the ears, short tapered nape
      const pts = [[29, 64], [23, 56], [25, 52], [12, 49], [20, 43], [5, 35], [18, 31], [9, 19], [25, 19], [23, 6], [37, 13], [44, 0], [52, 10], [62, 2], [66, 14], [80, 7], [78, 20], [93, 21], [83, 30], [91, 38], [77, 40], [74, 47]];
      const sc = ([x, y]) => [50 + (x - 50) * 0.78, 32 + (y - 32) * 0.9];   // keep it hugging the head
      fillStroke(pts.map(([x, y], i) => sc(i % 2 ? [x + rng.range(-1, 1), y + rng.range(-1, 1)] : [x, y])), hair);
      fillStroke([[12, 49], [20, 43], [26, 46], [25, 52]].map(sc), sh, 0); fillStroke([[5, 35], [18, 31], [22, 38]].map(sc), sh, 0); break;
    }
    case 'shaggy': { // big messy dome: top corners flaring up and out, pointed locks behind the ear hanging to the jaw, temple covered on the far side
      const pts = [[27, 46], [22, 60], [25, 72], [18, 64], [15, 81], [12, 63], [5, 69], [8, 53], [-1, 47], [8, 40], [-3, 26], [10, 25], [1, 6], [17, 11], [19, -4], [31, 6], [37, -8], [47, 2],
        [55, -8], [62, 3], [71, -6], [74, 6], [88, -3], [85, 12], [101, 9], [89, 22], [99, 31], [85, 32], [91, 43], [79, 43], [80, 58], [74, 48]];
      const sc = ([x, y]) => [50 + (x - 50) * 0.74, 34 + (y - 34) * 0.84];
      fillStroke(pts.map(([x, y], i) => sc(i % 2 ? [x + rng.range(-1, 1), y + rng.range(-1, 1)] : [x, y])), hair);
      for (const q of [[[18, 64], [15, 81], [12, 63], [17, 58]], [[8, 53], [-1, 47], [8, 40], [14, 46]], [[1, 6], [17, 11], [14, 20], [10, 25]]]) fillStroke(q.map(sc), sh, 0); break;
    }
    case 'wild': { // huge spiky mop: spikes flaring up and out on every side, chunky locks behind the ears, ears left clear
      const pts = [[28, 50], [23, 62], [25, 71], [16, 63], [11, 73], [9, 57], [0, 55], [7, 45], [-5, 35], [9, 30], [-1, 16], [15, 17], [8, 1], [24, 8], [26, -8], [38, 2], [44, -11], [52, -1], [60, -11], [65, 1], [76, -7], [76, 8], [92, 1], [86, 16], [102, 16], [90, 28], [101, 38], [87, 39], [93, 51], [80, 49], [81, 63], [74, 51]];
      const sc = ([x, y]) => [50 + (x - 50) * 0.8, 34 + (y - 34) * 0.86];
      fillStroke(pts.map(([x, y], i) => sc(i % 2 ? [x + rng.range(-1.2, 1.2), y + rng.range(-1.2, 1.2)] : [x, y])), hair);
      for (const q of [[[16, 63], [11, 73], [9, 57], [17, 56]], [[7, 45], [-5, 35], [9, 30], [13, 40]], [[-1, 16], [15, 17], [13, 25]], [[8, 1], [24, 8], [20, 14]]]) fillStroke(q.map(sc), sh, 0); break;
    }
    case 'demonmane': { // Zoraku's mane, off the sprite: a wide flat-topped mass, rows of feathers pointing straight out at the sides, a wing out
      // level with the brow, and a hook curling down past each cheek to a point at mouth level. (The front of it, the V's and the bangs, is drawn over the face.)
      let n = 0; const P = DM_P, { dark, mid, alt, hi: hc } = dmCols(hair), L = (r, t, w, o = {}) => { n++; dmLeaf(ctx, P(...r), P(...t), w * 0.72, o.fill || (n % 2 ? mid : alt), Object.assign({ hi: n % 2 ? hc : rgba(hc, 0.45), hw: 0.7 }, o)); };
      curve([P(-1.72, 2.1), P(0, 2.2), P(1.72, 2.1), P(1.86, 1.2), P(1.8, 0.3), P(1.5, -0.25), P(1.05, -0.5), P(-1.05, -0.5), P(-1.5, -0.25), P(-1.8, 0.3), P(-1.86, 1.2)], dark, 2);
      for (const x of [-1.5, -1.1, -0.7, -0.3, 0.1, 0.5, 0.9, 1.3]) L([x, 1.85], [x * 1.04 + 0.08, 2.3 + rng.range(-0.04, 0.04)], 3.2, { root: 0.6 });   // tufts along the top
      for (const s2 of [-1, 1]) {
        L([s2 * 1.2, 1.75], [s2 * 1.96, 2.02], 3.6);                                          // the top corner kicks up and out
        for (const y of [1.78, 1.5, 1.22, 0.94]) L([s2 * 1.05, y - 0.12], [s2 * 1.97, y + rng.range(-0.04, 0.04)], 3.8, { bend: -s2 * 0.8 });   // the rows out the side
        L([s2 * 1.0, 0.36], [s2 * 2.08, 0.5], 4.6, { bend: -s2 * 0.9 });                       // the wing
        L([s2 * 1.0, 0.02], [s2 * 1.76, -0.06], 3.8, { bend: s2 * 0.5 });                      // and the edge tucked back in under it
        L([s2 * 1.28, -0.16], [s2 * 1.64, -0.95], 4.4, { bend: s2 * 1.2, fill: dark });         // a hook behind,
        L([s2 * 1.08, -0.22], [s2 * 1.46, -1.16], 6.4, { bend: s2 * 1.8 });                     // and the hook, down to mouth level
      }
      break;
    }
    case 'risingmane': { // a towering flame of spikes: straight up off the head and off the top of the frame, fanning out at the sides past the ears,
      // the lowest flames licking out and down beside the jaw; near-black navy with a bright cyan-blue line up each spike, like the 3D mane
      const sc = ([x, y]) => [50 + (x - 50) * 0.92, 40 + (y - 40) * 0.95];
      const pts = [[33, 70], [10, 86], [24, 64], [-3, 64], [18, 53], [-7, 43], [16, 41], [-5, 26], [17, 30], [1, 8], [23, 18], [12, -10], [32, 9], [28, -20], [42, 3], [44, -26],
        [52, 1], [58, -26], [64, 3], [73, -20], [73, 9], [89, -10], [82, 18], [101, 6], [87, 30], [107, 25], [89, 42], [109, 44], [89, 54], [105, 65], [85, 66], [93, 84], [73, 72]];
      fillStroke(pts.map(([x, y], i) => sc(i % 2 ? [x + rng.range(-0.8, 0.8), y + rng.range(-0.8, 0.8)] : [x, y])), hair);
      const cyan = hueTone(hair, -16, 20, 1, 36), mid = hueTone(hair, 0, 5, 1.12, 2);
      for (let i = 1; i < pts.length - 1; i += 2) { // each spike: a lit stripe of mid blue, a bright line up it, a dark gap on its shadow side
        const tip = sc(pts[i]), a = sc(pts[i - 1]), b = sc(pts[i + 1]), base = [(a[0] + b[0]) / 2 * 0.6 + 50 * 0.4, (a[1] + b[1]) / 2 * 0.6 + 40 * 0.4];
        fillStroke([a, tip, [base[0] * 0.5 + a[0] * 0.5, base[1] * 0.5 + a[1] * 0.5]], mid, 0);
        ctx.strokeStyle = cyan; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(base[0] * 0.4 + a[0] * 0.6, base[1] * 0.4 + a[1] * 0.6); ctx.lineTo(tip[0] * 0.9 + base[0] * 0.1, tip[1] * 0.9 + base[1] * 0.1); ctx.stroke();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] * 0.55 + base[0] * 0.45, b[1] * 0.55 + base[1] * 0.45); ctx.stroke();
      }
      // the knot at the nape, tucked behind the head
      fillStroke([[22, 58], [13, 60], [17, 64], [11, 70], [19, 70], [18, 77], [25, 68]].map(sc), hair, 1.4);
      fillStroke([[20, 60], [24, 59], [26, 68], [22, 69]].map(sc), '#7a7e8a', 1.1);
      break;
    }
    case 'tousled': { // messy mop: one full, rounded mass with a ragged edge of small clumps, flicking out on the far side, down over the nape
      const pts = [], n = 34;
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (0.86 + i / n * 1.25), jag = i % 2 ? 1 : 0.87 + rng() * 0.04;
        const flick = i > n * 0.82 && i % 2 ? 1.08 : 1;                 // far side: tufts kicking out over the temple
        pts.push([51 + Math.cos(a) * 31 * jag * flick, 32 + Math.sin(a) * 29 * jag]);
      }
      fillStroke([[30, 60]].concat(pts, [[74, 50]]), hair);
      for (const q of [[[18, 40], [13, 35], [20, 31], [24, 38]], [[22, 18], [19, 11], [28, 12], [29, 19]], [[64, 9], [70, 5], [74, 13], [67, 15]], [[79, 28], [86, 26], [82, 34]]]) fillStroke(q, sh, 0);
      break;
    }
    case 'fringe': { // compact messy dome: short spikes on top, close sides, ears showing
      const pts = [[28, 58], [25, 47], [21, 42], [23, 32], [17, 25], [26, 20], [24, 10], [34, 13], [38, 3], [46, 9], [52, 1], [58, 8], [66, 3], [68, 13], [78, 11], [75, 21], [83, 25], [77, 33], [79, 42], [75, 46], [72, 56]];
      fillStroke(pts.map(([x, y], i) => i % 2 ? [x + rng.range(-0.8, 0.8), y + rng.range(-0.8, 0.8)] : [x, y]), hair);
      fillStroke([[17, 25], [26, 20], [28, 28], [23, 32]], sh, 0); break;
    }
    case 'mane': fillStroke([[14, 92], [4, 70], [12, 64], [0, 46], [14, 40], [4, 22], [22, 22], [20, 4], [38, 12], [46, -2], [58, 10], [72, -2], [76, 16], [94, 12], [86, 30], [100, 38], [86, 48], [96, 64], [84, 66], [90, 86], [74, 72]], hair); break;
    case 'long': fillStroke([[22, 30], [16, 60], [12, 96], [34, 100], [30, 70], [70, 70], [72, 100], [90, 98], [84, 60], [80, 28], [52, 12]], hair); fillStroke([[16, 60], [12, 96], [22, 98], [22, 66]], sh, 0); break;
    case 'ponytail': fillStroke([[26, 32], [14, 46], [8, 70], [14, 90], [20, 74], [24, 54], [34, 40]], hair); fillStroke([[14, 46], [8, 70], [12, 80], [16, 60]], sh, 0); break;
    case 'braid': for (let i = 0; i < 6; i++) curve([[22 - i * 1.5, 44 + i * 9], [27 - i * 1.5, 48 + i * 9], [22 - i * 1.5, 54 + i * 9], [17 - i * 1.5, 49 + i * 9]], i % 2 ? hair : sh, 1.6); break;
    case 'twintails': fillStroke([[22, 32], [6, 40], [2, 72], [10, 86], [14, 60], [24, 42]], hair); fillStroke([[76, 30], [92, 38], [98, 66], [90, 82], [86, 56], [74, 42]], hair); break;
    case 'dreads': for (let i = 0; i < 9; i++) { const x0 = 22 + i * 7; ctx.strokeStyle = INK; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.moveTo(x0, 26); ctx.quadraticCurveTo(x0 - 12 + i, 60, x0 - 14 + i * 1.5, 84 + (i % 3) * 4); ctx.stroke(); ctx.strokeStyle = i % 2 ? hair : shade(hair, 0.15); ctx.lineWidth = 3.4; ctx.stroke(); } break;
    case 'afro': { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = 40 + (i % 2) * 3.5; pts.push([48 + Math.cos(a) * r, 32 + Math.sin(a) * r * 0.82]); } curve(pts, hair); ctx.fillStyle = rgba(sh, 0.6); for (let i = 0; i < 90; i++) { const a = rng() * TAU, r = rng() * 36; ctx.beginPath(); ctx.arc(48 + Math.cos(a) * r, 32 + Math.sin(a) * r * 0.8, 1.4, 0, TAU); ctx.fill(); } break; }
    case 'bun': curve([[40, 2], [56, 0], [62, 10], [50, 18], [38, 12]], hair); break;
    case 'topknot': curve([[36, 6], [44, -2], [56, 0], [58, 10], [46, 14]], hair); fillStroke([[38, 6], [22, 2], [12, 8], [24, 10], [36, 12]], hair, 1.8); break;
    case 'spacebuns': curve([[20, 14], [26, 2], [38, 4], [40, 16], [30, 22]], hair); curve([[58, 6], [66, -2], [78, 2], [80, 14], [68, 18]], hair); fillStroke([[22, 22], [16, 50], [14, 76], [20, 74], [24, 44]], hair, 1.8); break;
    case 'bob': curve([[30, 18], [16, 34], [14, 58], [20, 74], [34, 76], [30, 60], [70, 60], [74, 76], [84, 70], [84, 44], [76, 20], [52, 10]], hair); fillStroke([[16, 40], [14, 58], [20, 74], [28, 74], [24, 50]], sh, 0); break;
    case 'hime': fillStroke([[22, 30], [16, 60], [12, 98], [36, 100], [32, 72], [70, 72], [72, 100], [92, 98], [86, 60], [80, 28], [52, 12]], hair); fillStroke([[16, 60], [12, 98], [22, 98], [22, 66]], sh, 0); break;
    case 'wolf': fillStroke([[24, 30], [12, 40], [18, 46], [8, 58], [18, 60], [12, 74], [22, 70], [20, 84], [30, 70], [34, 76], [36, 60], [70, 60], [80, 64], [78, 48], [88, 46], [80, 34], [84, 22], [68, 14], [50, 8], [32, 14]], hair); fillStroke([[18, 46], [8, 58], [18, 60], [12, 74], [22, 70], [26, 56]], sh, 0); break;
    case 'curtains': curve([[28, 18], [16, 36], [16, 60], [22, 70], [32, 66], [36, 56], [70, 56], [80, 62], [84, 40], [76, 18], [52, 8]], hair); break;
    case 'cornrows': for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) curve([[20 + i * 5 - j, 56 + j * 7], [24 + i * 5 - j, 59 + j * 7], [20 + i * 5 - j, 63 + j * 7], [16 + i * 5 - j, 60 + j * 7]], j % 2 ? hair : sh, 1.2); break;
    case 'sidetail': fillStroke([[24, 26], [12, 34], [6, 58], [10, 86], [16, 92], [18, 70], [22, 48], [30, 34]], hair); fillStroke([[12, 40], [8, 60], [12, 84], [16, 66]], sh, 0); curve([[18, 26], [26, 22], [30, 30], [22, 34]], hi); break;
    case 'pixie': fillStroke([[26, 44], [20, 54], [22, 66], [26, 58], [28, 64], [32, 52]], hair); break;
    case 'twists': for (let i = 0; i <= 16; i++) { const a = Math.PI * (0.9 + i / 16 * 1.2), r = 31 + (i % 2) * 2; const x = 50 + Math.cos(a) * r * 1.02, y = 36 + Math.sin(a) * r * 0.92; ctx.beginPath(); ctx.ellipse(x, y, 4.2, 4.6, a, 0, TAU); ctx.fillStyle = i % 3 ? hair : sh; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.stroke(); } break;
    case 'undercut': case 'fauxhawk': case 'mohawk': case 'buzz': break;
  }
}
function drawHairFront(ctx, style, hair, sh, hi, curve, fillStroke, rng, spec) {
  const gloss = (x0, y0, x1, y1, w = 2) => { ctx.strokeStyle = hi; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2, Math.min(y0, y1) - 3, x1, y1); ctx.stroke(); };
  const strands = (lines, col = sh, w = 1) => { ctx.strokeStyle = col; ctx.lineWidth = w; for (const L of lines) { ctx.beginPath(); ctx.moveTo(L[0], L[1]); ctx.quadraticCurveTo(L[2], L[3], L[4], L[5]); ctx.stroke(); } };
  /* clipped stubble over the skull (shaved / faded areas) */
  const stubble = (dens, x0 = 24, x1 = 74, yTop = 18, yBot = 46, fade = true) => {
    const clip = [[27, 48], [28, 38], [33, 27], [44, 20.5], [58, 21.5], [68, 31], [70, 37], [64, 33], [50, 29], [38, 33], [33, 40], [32, 50]];
    ctx.save(); ctx.beginPath(); clip.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.clip();
    ctx.fillStyle = rgba(hair, fade ? 0.28 : 0.55); ctx.fill();
    for (let i = 0; i < dens; i++) { const px = x0 + rng() * (x1 - x0), py = yTop + rng() * (yBot - yTop); const f = fade ? 1 - (py - yTop) / (yBot - yTop) * 0.6 : 1; ctx.fillStyle = rgba(rng() < 0.7 ? hair : sh, 0.85 * f); ctx.fillRect(px, py, 1, 1); }
    ctx.restore();
    ctx.strokeStyle = rgba(INK, 0.7); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(32, 50); ctx.lineTo(33, 40); ctx.quadraticCurveTo(48, 26, 70, 37); ctx.stroke();
  };
  switch (style) {
    case 'spiky':
      fillStroke([[28, 46], [26, 30], [34, 18], [50, 14], [66, 18], [72, 30], [70, 42], [66, 34], [62, 44], [56, 32], [50, 44], [44, 32], [38, 42], [34, 32], [32, 46]], hair);
      fillStroke([[34, 22], [50, 18], [64, 22], [58, 26], [40, 26]], sh, 0); gloss(38, 22, 58, 20);
      strands([[44, 22, 46, 30, 44, 34], [56, 22, 58, 30, 56, 34]]); break;
    case 'messy': {
      const tips = [[68, 36], [65, 44], [61, 35], [57, 42], [53, 34], [49, 45], [45, 35], [41, 41], [37, 33], [34, 46]];
      fillStroke([[28, 47], [26, 30], [33, 19], [50, 14], [67, 19], [73, 30], [72, 43]].concat(tips.map(([x, y]) => [x + rng.range(-1, 1), y + rng.range(-1.5, 1.5)])), hair);
      for (const [x, y, dx, dy] of [[38, 18, -4, -8], [47, 15, 1, -9], [57, 16, 5, -8], [66, 21, 8, -5]]) fillStroke([[x - 3, y + 2], [x + dx, y + dy], [x + 3, y + 1]], hair, 1.4);
      fillStroke([[34, 22], [50, 17], [64, 22], [58, 27], [40, 27]], sh, 0); gloss(38, 23, 58, 21, 1.6);
      strands([[42, 24, 44, 30, 41, 36], [52, 22, 54, 30, 51, 38], [61, 24, 62, 30, 64, 36]]); break;
    }
    case 'crop': { // pointed fringe hanging to the brows + jagged anime highlights
      const tips = [[72, 44], [68, 35], [65, 46], [61, 34], [57, 45], [53, 33], [49, 48], [46, 34], [42, 46], [39, 33], [35, 44], [33, 37], [31, 52]];
      fillStroke([[28, 48], [26, 30], [33, 18], [50, 13], [67, 18], [73, 29], [73, 40]].concat(tips.map(([x, y], i) => [x + (i % 2 ? 0 : rng.range(-0.8, 0.8)), y + (i % 2 ? 0 : rng.range(-1, 1))])), hair);
      for (const [x, y, dx, dy] of [[36, 19, -5, -9], [45, 15, -1, -10], [55, 15, 4, -10], [65, 19, 9, -7]]) fillStroke([[x - 3, y + 2], [x + dx, y + dy], [x + 3, y + 1]], hair, 1.4);
      fillStroke([[34, 23], [50, 18], [66, 23], [60, 28], [40, 28]], sh, 0);
      ctx.strokeStyle = hi; ctx.lineWidth = 1.5; ctx.beginPath(); // zig-zag shine across the crown
      [[36, 27], [39, 23], [41, 26], [44, 21.5], [46, 25], [50, 20.5], [52, 24], [56, 20.5], [58, 24], [61, 21.5]].forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      strands([[43, 30, 44, 36, 42, 42], [51, 29, 52, 37, 50, 44], [59, 29, 60, 35, 58, 41], [66, 30, 67, 36, 66, 40]]); break;
    }
    case 'fringe': { // cropped messy fringe: short uneven points to mid-forehead, zig-zag shine
      const tips = [[73, 40], [69, 32], [66, 38], [62, 30], [58, 37], [55, 29], [51, 38], [47, 30], [43, 37], [39, 30], [36, 37], [32, 33], [30, 45]];
      fillStroke([[28, 48], [26, 30], [33, 18], [50, 13], [67, 18], [73, 29], [74, 38]].concat(tips.map(([x, y], i) => [x + (i % 2 ? 0 : rng.range(-0.8, 0.8)), y + (i % 2 ? 0 : rng.range(-1, 1))])), hair);
      for (const [x, y, dx, dy] of [[37, 18, -3, -7], [46, 15, 0, -8], [55, 15, 3, -8], [64, 19, 6, -5]]) fillStroke([[x - 3, y + 2], [x + dx, y + dy], [x + 3, y + 1]], hair, 1.4);
      fillStroke([[34, 22], [50, 18], [66, 22], [60, 26], [40, 26]], sh, 0);
      ctx.strokeStyle = hi; ctx.lineWidth = 1.4; ctx.beginPath();
      [[36, 25], [39, 21.5], [41, 24.5], [44, 20.5], [46, 24], [50, 20], [52, 23], [56, 20], [58, 23], [61, 21]].forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      strands([[44, 28, 45, 32, 43, 35], [52, 27, 53, 32, 51, 35], [60, 27, 61, 31, 59, 34]]); break;
    }
    case 'wild': { // spiky bangs hanging to the brows in thick points, big spikes bursting off the crown, double zig-zag shine
      const tips = [[76, 49], [72, 36], [69, 46], [65, 34], [62, 44], [58, 32], [55, 45], [51, 32], [48, 49], [45, 33], [42, 44], [38, 33], [35, 44], [32, 36], [30, 52]];
      fillStroke([[28, 48], [25, 29], [32, 15], [50, 9], [68, 15], [76, 28], [77, 40]].concat(tips.map(([x, y], i) => [x + (i % 2 ? 0 : rng.range(-0.8, 0.8)), y + (i % 2 ? 0 : rng.range(-1, 1))])), hair);
      for (const [x, y, dx, dy] of [[31, 21, -12, -9], [37, 16, -8, -13], [45, 12, -3, -15], [54, 11, 3, -15], [62, 13, 8, -13], [69, 19, 13, -9]]) fillStroke([[x - 3.5, y + 2.5], [x + dx, y + dy], [x + 3.5, y + 1.5]], hair, 1.4);
      fillStroke([[34, 22], [50, 16], [67, 22], [60, 28], [40, 28]], sh, 0);
      for (const [pts, w, col] of [[[[34, 27], [37, 22], [40, 26], [43, 20.5], [46, 25], [50, 19], [53, 24], [57, 19], [60, 24], [63, 20], [66, 24]], 1.6, hi],
        [[[39, 37], [42, 33], [45, 37], [48, 32.5], [51, 37], [54, 32.5], [57, 36], [60, 32]], 1, rgba(hi, 0.55)]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      }
      strands([[42, 30, 43, 38, 41, 45], [50, 29, 51, 40, 49, 50], [58, 29, 59, 37, 57, 44], [66, 30, 68, 39, 69, 47]]); break;
    }
    case 'demonmane': { // the front of the demon mane: every feather fans up and out from the part, so they read as nested V's pointing down at it,
      // and pointed bangs fan down from the bottom of the part over the brows, a peak of forehead between the middle two and a gap over each eye
      let n = 0; const P = DM_P, { mid, alt, hi: hc } = dmCols(hair), L = (r, t, w, o = {}) => { n++; dmLeaf(ctx, P(...r), P(...t), w * 0.68, o.fill || (n % 3 ? mid : alt), Object.assign({ hi: n % 3 === 1 ? hc : n % 3 ? rgba(hc, 0.4) : null, hw: 0.7, lw: 0.9 }, o)); };
      const rays = [[0.6, 1.98, 1.1], [0.7, 1.94, 1.56], [0.88, 1.7, 1.96], [1.14, 1.28, 2.16], [1.48, 0.78, 2.22], [1.86, 0.26, 2.24]];
      const B = (r, t, s2) => { const [ry0, tx, ty] = r, A = [0.04, ry0], T = [tx, ty], M = [tx * 0.42, ry0 + (ty - ry0) * 0.58], C2 = [2 * M[0] - (A[0] + T[0]) / 2, 2 * M[1] - (A[1] + T[1]) / 2];
        return [s2 * ((1 - t) * (1 - t) * A[0] + 2 * t * (1 - t) * C2[0] + t * t * T[0]), (1 - t) * (1 - t) * A[1] + 2 * t * (1 - t) * C2[1] + t * t * T[1]]; };
      for (const s2 of [-1, 1]) for (const r of rays) L(B(r, 0.42, s2), B(r, 1, s2), 3.6, { root: 0.7 });                 // the outer leaves out to the edge
      for (const s2 of [-1, 1]) for (const r of rays.slice().reverse()) L(B(r, 0, s2), B(r, 0.62, s2), 4.0, { root: 0.3 });   // then the inner ones from the part over their roots
      ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(...P(0, 0.6)); ctx.lineTo(...P(0, 2.3)); ctx.stroke();   // the part
      for (const s2 of [-1, 1]) for (const [r, t, w] of [[[0.84, 0.46], [1.12, 0.36], 3.0], [[0.66, 0.52], [1.06, 0.2], 3.4], [[0.48, 0.56], [0.92, 0.04], 3.8],
        [[0.3, 0.6], [0.47, 0.13], 3.2], [[0.08, 0.64], [0.24, -0.38], 3.9]]) L([s2 * r[0], r[1]], [s2 * t[0], t[1]], w, { bend: s2 * 0.6, root: 0.5 });   // the bangs, inner ones on top
      break;
    }
    case 'risingmane': { // the hair rises straight up off a hairline that sweeps down into a peak in the middle of the forehead
      const cyan = hueTone(hair, -16, 20, 1, 36), mid = hueTone(hair, 0, 5, 1.12, 2);
      const pts = [[27, 36], [31, 27], [38, 24], [45, 27], [52, 34], [58, 26], [66, 23], [74, 26], [79, 33],
        [84, 20], [88, 4], [78, 12], [80, -8], [70, 6], [66, -16], [60, 4], [53, -18], [48, 4], [40, -14], [37, 7], [27, -6], [29, 14], [20, 8], [25, 24]];
      fillStroke(pts.map(([x, y], i) => [x + (i > 9 && i % 2 ? rng.range(-0.6, 0.6) : 0), y]), hair);
      for (const [x0, y0, tx, ty] of [[33, 25, 27, -6], [40, 24, 40, -14], [48, 28, 53, -18], [57, 25, 66, -16], [65, 23, 80, -8], [73, 25, 88, 4]]) {   // up each spike
        fillStroke([[x0 - 3, y0 + 1], [tx, ty], [x0 + 1, y0 - 1]], mid, 0);
        ctx.strokeStyle = cyan; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x0 - 1, y0 - 2); ctx.quadraticCurveTo((x0 + tx) / 2 - 1.5, (y0 + ty) / 2, tx * 0.85 + x0 * 0.15, ty * 0.85 + y0 * 0.15); ctx.stroke();
      }
      for (const [x0, y0, tx, ty] of [[37, 25, 37, 7], [45, 27, 48, 4], [53, 30, 60, 4], [61, 24, 70, 6], [69, 23, 78, 12]]) {   // the dark gaps between them
        ctx.strokeStyle = INK; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(tx, ty); ctx.stroke();
      }
      break;
    }
    case 'tousled': { // messy mop over the skull, choppy bangs to the brows with a couple of points dipping lower, dull dark sheen
      const tips = [[76, 40], [72, 34], [69, 42], [66, 35], [62.5, 44], [59, 36], [55.5, 42], [52, 35], [48.5, 45], [45, 36], [41.5, 42], [38, 35], [35, 44], [32, 37], [29, 46]];
      fillStroke([[28, 50], [24, 30], [31, 15], [50, 8], [69, 14], [77, 27], [77, 38]].concat(tips.map(([x, y], i) => [x + (i % 2 ? 0 : rng.range(-0.7, 0.7)), y + (i % 2 ? 0 : rng.range(-0.8, 0.8))])), hair);
      for (const q of [[[33, 20], [40, 15], [42, 24], [36, 27]], [[48, 13], [56, 12], [55, 21], [49, 22]], [[61, 16], [68, 19], [64, 26]], [[38, 30], [44, 28], [42, 35]], [[56, 28], [62, 29], [59, 35]]]) fillStroke(q, sh, 0);   // clumps
      strands([[35, 24, 36, 30, 34, 36], [44, 22, 45, 29, 44, 35], [53, 21, 53, 28, 52, 34], [62, 23, 64, 29, 65, 35], [70, 26, 72, 31, 72, 36]], rgba(hi, 0.55), 1);
      break;
    }
    case 'shaggy': { // long jagged fringe over the whole forehead to the brows, a long lock between the eyes, grey zig-zag shine
      const tips = [[77, 58], [72, 40], [70, 52], [66, 37], [63, 50], [59, 35], [56, 49], [52, 36], [50, 57], [47, 36], [44, 50], [41, 35], [38, 48], [35, 37], [32, 52]];
      fillStroke([[28, 48], [26, 30], [33, 17], [50, 11], [67, 17], [75, 29], [77, 42]].concat(tips.map(([x, y], i) => [x + (i % 2 ? 0 : rng.range(-0.8, 0.8)), y + (i % 2 ? 0 : rng.range(-1, 1))])), hair);
      for (const [x, y, dx, dy] of [[35, 19, -7, -10], [44, 14, -2, -11], [55, 14, 4, -11], [66, 18, 10, -8]]) fillStroke([[x - 3, y + 2], [x + dx, y + dy], [x + 3, y + 1]], hair, 1.4);
      fillStroke([[34, 23], [50, 17], [67, 23], [60, 29], [40, 29]], sh, 0);
      for (const [pts, w, col] of [[[[34, 28], [37, 23], [40, 27], [43, 21.5], [46, 26], [50, 20], [53, 25], [57, 20], [60, 25], [63, 21], [66, 25]], 1.6, hi],
        [[[38, 38], [41, 34], [44, 38], [47, 33.5], [50, 38], [53, 33.5], [56, 37], [60, 33]], 1, rgba(hi, 0.6)]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
      }
      strands([[43, 31, 44, 38, 41, 46], [50, 30, 51, 40, 50, 52], [58, 30, 59, 37, 57, 44], [67, 31, 69, 40, 70, 48]]); break;
    }
    case 'mane':
      fillStroke([[26, 52], [24, 30], [34, 16], [52, 12], [68, 16], [76, 32], [72, 46], [66, 36], [60, 46], [54, 34], [46, 46], [40, 34], [32, 48]], hair); gloss(36, 22, 60, 18); break;
    case 'swept':
      fillStroke([[26, 50], [24, 30], [36, 16], [56, 14], [72, 24], [74, 40], [66, 30], [56, 36], [46, 56], [40, 48], [36, 58], [32, 46]], hair);
      fillStroke([[56, 36], [46, 56], [44, 46], [52, 32]], sh, 0); gloss(38, 22, 64, 20);
      strands([[64, 26, 54, 34, 46, 50], [58, 22, 48, 32, 40, 46]]); break;
    case 'long': case 'ponytail': case 'braid': case 'twintails': case 'bun': case 'spacebuns':
      fillStroke([[28, 52], [26, 30], [36, 18], [52, 15], [68, 20], [73, 34], [72, 46], [66, 36], [60, 42], [54, 34], [50, 42], [44, 34], [38, 42], [34, 36], [32, 52]], hair);
      gloss(36, 24, 62, 22); strands([[48, 20, 50, 28, 50, 40], [60, 22, 62, 30, 60, 38]]); break;
    case 'mohawk':
      stubble(260);
      fillStroke([[36, 22], [40, 0], [48, 14], [52, -2], [58, 14], [66, 4], [64, 22], [52, 20]], hair); gloss(44, 10, 58, 8); break;
    case 'dreads':
      fillStroke([[28, 40], [28, 28], [38, 18], [56, 16], [70, 24], [72, 36], [64, 30], [50, 28], [36, 32]], hair);
      for (let i = 0; i < 4; i++) { const x0 = 40 + i * 8; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x0, 26); ctx.lineTo(x0 - 2, 40); ctx.stroke(); ctx.strokeStyle = hair; ctx.lineWidth = 3; ctx.stroke(); }
      break;
    case 'afro': fillStroke([[28, 40], [30, 26], [50, 20], [70, 26], [72, 40], [62, 32], [50, 30], [38, 32]], hair); break;
    case 'buzz': stubble(420, 24, 74, 16, 46, false); break;
    case 'bald': ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(46, 26, 8, 3, -0.2, 0, TAU); ctx.fill(); break;
    case 'slick':
      fillStroke([[28, 42], [27, 28], [36, 17], [56, 14], [70, 20], [72, 32], [64, 27], [50, 25], [38, 30], [32, 40]], hair);
      strands([[66, 24, 48, 16, 30, 26], [64, 28, 46, 20, 30, 32], [60, 21, 46, 13, 32, 20]], sh); gloss(38, 22, 64, 19); break;
    case 'hightop': { // hi-top fade: faded sides, a tall flat-topped block of coils
      stubble(300);
      fillStroke([[30, 31], [29, 3], [34, 0.5], [70, 0], [74, 3], [74, 29], [68, 25], [50, 24], [36, 27]], hair);
      ctx.fillStyle = rgba(sh, 0.9); for (let i = 0; i < 110; i++) { const x = 30 + rng() * 43, y = 2 + rng() * 23; ctx.fillRect(x, y, 1.6, 1); }
      ctx.fillStyle = rgba(hi, 0.55); for (let i = 0; i < 40; i++) { const x = 31 + rng() * 40, y = 2 + rng() * 8; ctx.fillRect(x, y, 1.4, 0.8); }
      fillStroke([[30, 31], [29, 6], [33, 5], [34, 27]], sh, 0); break;
    }
    case 'sidepart': { // neat side part over the far eye, combed across with a swoop over the forehead
      fillStroke([[28, 48], [26, 30], [33, 18], [50, 12], [64, 14], [72, 22], [74, 34], [70, 30], [64, 24], [62, 30], [54, 34], [44, 38], [36, 42], [32, 50]], hair);
      ctx.strokeStyle = rgba(INK, 0.8); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(63, 14); ctx.quadraticCurveTo(64, 19, 63.5, 25); ctx.stroke();
      fillStroke([[36, 22], [52, 17], [60, 20], [48, 26], [38, 30]], sh, 0); gloss(36, 26, 58, 19, 1.6);
      strands([[60, 22, 50, 26, 38, 36], [62, 26, 54, 30, 44, 36], [56, 16, 44, 18, 32, 28]]); break;
    }
    case 'pixie': { // long side-swept bangs over one brow, wisps in front of the ear
      fillStroke([[28, 52], [26, 30], [34, 17], [52, 12], [68, 17], [74, 30], [73, 42], [69, 34], [64, 41], [58, 36], [50, 45], [42, 47], [36, 52], [31, 58]], hair);
      fillStroke([[29, 46], [26, 64], [31, 58], [32, 50]], hair, 1.6);
      fillStroke([[36, 24], [54, 18], [66, 23], [56, 28], [40, 30]], sh, 0); gloss(38, 24, 60, 20, 1.6);
      strands([[64, 22, 56, 32, 46, 42], [56, 20, 48, 30, 40, 44]]); break;
    }
    case 'sidetail':
      fillStroke([[28, 50], [26, 30], [36, 18], [52, 14], [68, 19], [73, 33], [72, 46], [67, 36], [61, 43], [56, 34], [51, 42], [46, 33], [40, 41], [36, 34], [32, 50]], hair);
      gloss(36, 24, 62, 21); strands([[46, 20, 36, 24, 26, 30], [58, 20, 46, 22, 30, 28]]); break;
    case 'twists': { // short sponge twists over the forehead and crown
      fillStroke([[29, 44], [28, 28], [36, 17], [52, 13], [67, 18], [73, 30], [72, 38], [50, 30]], hair, 0);
      for (let row = 3; row >= 0; row--) for (let k = 0, n = [8, 10, 11, 11][row]; k < n; k++) {
        const x = 31 + (k + (row % 2) * 0.5) / (n - 0.5) * 41 + rng.range(-0.6, 0.6), y = [15, 22, 29, 36][row] - Math.sin((x - 30) / 44 * Math.PI) * [4, 5, 6, 6][row] + (k % 2) * 1.2;
        ctx.beginPath(); ctx.ellipse(x, y, 3.3, 3.8, 0.3, 0, TAU); ctx.fillStyle = (row * 3 + k) % 4 ? hair : sh; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.1; ctx.stroke();
        ctx.fillStyle = rgba(hi, 0.7); ctx.fillRect(x - 1.2, y - 2, 1.6, 0.9);
      }
      break;
    }
    case 'undercut':
      stubble(300);
      fillStroke([[30, 34], [30, 20], [42, 10], [60, 8], [76, 14], [78, 24], [70, 26], [66, 42], [60, 48], [60, 36], [52, 28], [40, 28]], hair);
      strands([[74, 16, 56, 10, 36, 20], [70, 22, 52, 16, 34, 28]], sh); fillStroke([[66, 30], [66, 42], [60, 48], [60, 36]], sh, 0); gloss(40, 16, 66, 12); break;
    case 'fauxhawk':
      stubble(300);
      fillStroke([[34, 28], [38, 6], [44, 18], [48, 0], [54, 16], [60, 2], [62, 18], [70, 10], [66, 26], [50, 24]], hair); gloss(42, 14, 60, 10); break;
    case 'pompadour':
      fillStroke([[28, 42], [26, 26], [34, 12], [52, 4], [72, 4], [84, 12], [82, 22], [72, 22], [62, 24], [48, 28], [36, 34]], hair);
      fillStroke([[72, 22], [84, 12], [86, 20], [76, 26]], sh, 1.4);
      strands([[80, 10, 60, 4, 36, 16], [78, 16, 58, 10, 34, 24]], sh); gloss(42, 10, 74, 8, 2.4); break;
    case 'cornrows':
      ctx.save(); ctx.beginPath(); ctx.moveTo(27, 44); ctx.quadraticCurveTo(24, 14, 50, 14); ctx.quadraticCurveTo(72, 14, 72, 32); ctx.lineTo(28, 46); ctx.closePath(); ctx.fillStyle = shade(hair, -0.1); ctx.fill(); ctx.clip();
      for (let i = 0; i < 6; i++) { const y = 16 + i * 5; ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(72, y + 6); ctx.quadraticCurveTo(50, y - 4, 24, y + 14); ctx.stroke(); ctx.strokeStyle = i % 2 ? hair : hi; ctx.lineWidth = 2.2; ctx.setLineDash([2, 1.5]); ctx.stroke(); ctx.setLineDash([]); }
      ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(27, 44); ctx.quadraticCurveTo(24, 14, 50, 14); ctx.quadraticCurveTo(72, 14, 72, 32); ctx.stroke(); break;
    case 'topknot':
      fillStroke([[28, 44], [27, 26], [36, 15], [54, 12], [70, 18], [72, 30], [64, 26], [48, 24], [36, 30], [32, 42]], hair);
      strands([[68, 24, 52, 14, 40, 10], [62, 28, 48, 20, 40, 12], [30, 38, 32, 20, 42, 12]], sh); ctx.fillStyle = spec ? '#c4202c' : sh; ctx.fillRect(40, 9, 8, 3); break;
    case 'bob':
      fillStroke([[26, 60], [24, 30], [36, 16], [54, 13], [70, 20], [75, 34], [74, 60], [68, 64], [68, 40], [36, 40], [34, 66], [28, 68]], hair);
      fillStroke([[36, 40], [68, 40], [68, 44], [36, 44]], sh, 0); strands([[44, 18, 44, 30, 44, 40], [54, 16, 54, 30, 54, 40], [62, 18, 63, 30, 62, 40]]); gloss(36, 24, 64, 21); break;
    case 'hime':
      fillStroke([[26, 62], [24, 30], [36, 16], [54, 13], [70, 20], [75, 34], [76, 72], [68, 74], [68, 40], [36, 40], [34, 78], [28, 78]], hair);
      fillStroke([[36, 40], [68, 40], [68, 44], [36, 44]], sh, 0); strands([[44, 18, 44, 30, 44, 40], [54, 16, 54, 30, 54, 40], [62, 18, 63, 30, 62, 40]]); gloss(36, 24, 64, 21); break;
    case 'wolf':
      fillStroke([[26, 54], [24, 30], [34, 14], [52, 10], [70, 16], [78, 30], [76, 50], [70, 40], [66, 50], [62, 34], [54, 44], [50, 30], [44, 46], [40, 30], [34, 50], [30, 40]], hair);
      fillStroke([[62, 34], [54, 44], [50, 30]], sh, 0); gloss(36, 22, 64, 18); break;
    case 'curtains':
      fillStroke([[26, 56], [24, 30], [34, 16], [52, 12], [70, 18], [76, 34], [76, 54], [70, 40], [62, 30], [54, 24], [50, 30], [44, 26], [36, 36], [32, 56]], hair);
      strands([[52, 16, 40, 24, 32, 48], [54, 16, 66, 22, 72, 40]], sh); gloss(34, 26, 50, 18); gloss(56, 18, 70, 26); break;
  }
}
function drawHeadwear(ctx, spec, C, curve, fillStroke) {
  const hw = spec.headwear;
  if (hw === 'headband') {
    fillStroke([[27, 36], [50, 30], [73, 32], [73, 38], [50, 36], [27, 42]], C.accent);
    fillStroke([[27, 38], [12, 46], [4, 58], [16, 52], [26, 44]], C.accent, 1.8);
    fillStroke([[27, 40], [8, 36], [2, 44], [14, 44], [26, 42]], C.accent, 1.8);
  }
  if (hw === 'bandana') { fillStroke([[26, 40], [28, 24], [40, 14], [58, 12], [72, 22], [74, 38], [50, 32]], C.accent); fillStroke([[27, 38], [12, 50], [20, 52], [28, 42]], C.accent, 1.6); }
  if (hw === 'capback') { curve([[26, 38], [28, 20], [50, 10], [72, 20], [74, 36], [50, 30]], C.accent); fillStroke([[26, 34], [8, 38], [10, 44], [28, 40]], shade(C.accent, -0.3)); }
  if (hw === 'snapback') { curve([[26, 38], [28, 18], [50, 8], [72, 18], [75, 34], [50, 30]], C.accent); fillStroke([[56, 31], [74, 31], [96, 36], [92, 42], [70, 38], [54, 36]], shade(C.accent, -0.3)); fillStroke([[44, 14], [60, 14], [62, 24], [46, 26]], C.wrap, 1); }
  if (hw === 'bucket') {
    curve([[29, 34], [31, 16], [50, 9], [69, 16], [71, 32], [50, 29]], C.accent);
    fillStroke([[12, 44], [24, 31], [50, 27], [76, 31], [88, 42], [76, 45], [50, 40], [24, 46]], shade(C.accent, -0.1), 1.8);
    ctx.save(); ctx.setLineDash([1.2, 1.2]); ctx.strokeStyle = celShadow(C.accent, 0.5); ctx.lineWidth = 0.7;
    for (const k of [0.4, 0.75]) { ctx.beginPath(); ctx.moveTo(lerp(24, 14, k), lerp(32, 44, k)); ctx.quadraticCurveTo(50, lerp(29, 40, k) - 4, lerp(76, 86, k), lerp(32, 42, k)); ctx.stroke(); }
    ctx.restore();
  }
  if (hw === 'horns') { // out of the temples, up, and swept back; ridged, with a pale edge where the light catches
    const col = C.metal || '#4a4e5a';
    for (const m of [x => x, x => 101 - x]) {
      fillStroke([[29, 31], [23, 25], [18, 17], [16, 8], [19, 0], [21, 8], [25, 16], [31, 21], [36, 24]].map(([x, y]) => [m(x), y]), col, 1.4);
      ctx.save(); ctx.strokeStyle = celShadow(col, 0.5); ctx.lineWidth = 0.8; ctx.beginPath();
      for (const [x, y, x2, y2] of [[24, 24, 30, 20], [20, 17, 25, 14], [18, 10, 21, 8]]) { ctx.moveTo(m(x), y); ctx.lineTo(m(x2), y2); }
      ctx.stroke(); ctx.strokeStyle = shade(col, 0.45); ctx.beginPath(); ctx.moveTo(m(20), 3); ctx.quadraticCurveTo(m(18), 14, m(24), 21); ctx.stroke(); ctx.restore();
    }
  }
  if (hw === 'hardhat') {
    curve([[27, 36], [28, 15], [50, 5], [72, 15], [73, 34], [50, 30]], C.accent);
    fillStroke([[16, 39], [27, 33], [50, 30], [73, 33], [84, 39], [74, 42], [50, 38], [26, 42]], shade(C.accent, -0.15), 1.8);   // the rim
    ctx.save(); ctx.strokeStyle = shade(C.accent, -0.35); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(50, 6); ctx.quadraticCurveTo(52, 18, 50, 30); ctx.stroke();   // centre ridge
    ctx.fillStyle = shade(C.accent, 0.35); ctx.fillRect(36, 14, 6, 2); ctx.restore();   // shine
  }
  if (hw === 'flatcap') {
    curve([[26, 38], [27, 25], [42, 16], [62, 16], [79, 26], [82, 33], [50, 31]], C.accent);
    fillStroke([[64, 32], [80, 30], [92, 35], [88, 40], [74, 38], [62, 36]], shade(C.accent, -0.32));
    ctx.save(); ctx.strokeStyle = celShadow(C.accent, 0.45); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(34, 24); ctx.quadraticCurveTo(58, 18, 79, 28); ctx.stroke();   // front panel seam
    ctx.fillStyle = shade(C.accent, 0.22); for (let i = 0; i < 14; i++) ctx.fillRect(30 + (i * 37) % 46, 22 + (i * 11) % 10, 1.2, 0.8);   // tweed fleck
    ctx.restore();
  }
  if (hw === 'beanie') { curve([[25, 40], [26, 18], [50, 4], [74, 18], [75, 38], [50, 34]], C.accent); fillStroke([[25, 34], [50, 30], [75, 32], [75, 40], [50, 36], [25, 42]], shade(C.accent, -0.25)); }
  if (hw === 'durag') { curve([[26, 40], [27, 20], [50, 10], [72, 18], [74, 36], [50, 32]], C.accent); fillStroke([[28, 38], [14, 60], [10, 84], [20, 82], [24, 58], [32, 40]], C.accent, 1.6); ctx.strokeStyle = shade(C.accent, 0.3); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(34, 18); ctx.quadraticCurveTo(52, 12, 70, 22); ctx.stroke(); }
  if (hw === 'hood') fillStroke([[22, 60], [24, 28], [40, 14], [62, 14], [78, 28], [80, 46], [74, 28], [60, 22], [40, 22], [30, 34], [28, 60]], C.outer === '#2c3a66' ? C.primary : C.outer);
  if (hw === 'shades') {
    fillStroke([[30, 44], [70, 42]], null, 2.2, false);
    for (const [x, w] of [[35, 12], [56, 12]]) { fillStroke([[x, 42], [x + w, 42], [x + w - 1, 50], [x + 1, 50]], '#1a1626', 1.8); ctx.fillStyle = 'rgba(160,220,255,0.7)'; ctx.fillRect(x + 2, 43.5, 4, 1.5); }
  }
  if (hw === 'goggles') {
    fillStroke([[26, 30], [74, 26], [74, 30], [26, 34]], '#231a1c', 1.4);
    for (const x of [38, 58]) { curve([[x - 8, 26], [x + 8, 24], [x + 9, 32], [x - 7, 34]], '#5a6a7a', 1.8); ctx.fillStyle = 'rgba(200,240,255,0.8)'; ctx.fillRect(x - 4, 26, 4, 2); }
  }
  if (hw === 'mask') { curve([[30, 56], [44, 54], [58, 52], [69, 54], [66, 68], [52, 80], [38, 72]], C.accent); fillStroke([[30, 56], [24, 52]], null, 1.6, false); ctx.strokeStyle = shade(C.accent, -0.3); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(40, 64); ctx.lineTo(62, 62); ctx.stroke(); }
}

/** SF6-style paint splash backdrop in a 100x100 space */
function splashBg(ctx, col, seed) {
  const rng = RNG(seed * 7 + 3);
  ctx.save();
  ctx.fillStyle = shade(col, -0.65); ctx.fillRect(0, 0, 100, 100);
  for (let i = 0; i < 7; i++) {
    const cx = rng() * 100, cy = rng() * 100, r = 18 + rng() * 26;
    ctx.fillStyle = i % 3 === 0 ? shade(col, 0.2) : i % 3 === 1 ? col : shade(col, -0.3);
    ctx.beginPath();
    for (let k = 0; k < 18; k++) { const a = k / 18 * TAU, rr = r * (0.7 + rng() * 0.5); ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 26; i++) { ctx.fillStyle = rng() < 0.5 ? '#fff' : col; ctx.beginPath(); ctx.arc(rng() * 100, rng() * 100, 0.6 + rng() * 2.2, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 0.25; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.5;
  for (let i = 0; i < 10; i++) { ctx.beginPath(); ctx.moveTo(rng() * 100, 0); ctx.lineTo(rng() * 100, 100); ctx.stroke(); }
  ctx.restore();
}

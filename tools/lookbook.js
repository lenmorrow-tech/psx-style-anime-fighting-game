/* debug harness: grid of fighter models varying one spec key, close-up
   ?key=hair&vals=spiky,swept&base={...spec}&cols={...}&view=3q|front|back|side&shot=head|body|upper&style=shoto&pose=stance */
window.CK_HARNESS = true;
window.addEventListener('load', () => {
  document.getElementById('boot').remove();
  R.init(); buildFxTextures();
  const q = new URLSearchParams(location.search);
  const key = q.get('key') || 'hair';
  const vals = (q.get('vals') || PARTS[key === 'acc1' ? 'acc' : key] || ['spiky']).toString().split(',');
  const base = JSON.parse(q.get('base') || '{}');
  const cols = JSON.parse(q.get('cols') || '{}');
  const colsList = JSON.parse(q.get('colsList') || '[]');   // optional per-item colour overrides
  const shot = q.get('shot') || 'head', view = q.get('view') || '3q';
  const style = q.get('style') || 'shoto';
  if (q.get('mode') === 'portrait') { // 2D portrait grid
    const ctx = R.fgCtx; ctx.fillStyle = '#3a3a4a'; ctx.fillRect(0, 0, 640, 360);
    const per = +(q.get('per') || 8), sz = Math.min(640 / per, 360 / Math.ceil(vals.length / per)) - 6;
    vals.forEach((v, i) => {
      const spec = JSON.parse(JSON.stringify(base)); spec[key] = v;
      const c = makeCanvas(sz, sz); drawPortrait(c.getContext('2d'), 0, 0, sz, { spec, colors: cols }, { expr: q.get('expr') || 'neutral', dmg: +(q.get('dmg') || 0), bg: '#6a5aa0', seed: i + 1 });
      ctx.drawImage(c, (i % per) * (sz + 6) + 3, Math.floor(i / per) * (sz + 6) + 3);
      ctx.font = 'bold 8px monospace'; ctx.fillStyle = '#fff'; ctx.fillText(v, (i % per) * (sz + 6) + 5, Math.floor(i / per) * (sz + 6) + 12);
    });
    Options.crt = false; Options.dither = false; R.frame(null, null, 0); window.DONE = true; return;
  }
  if (q.get('mode') === 'atlas') { // texture regions of the first fighter, nearest-neighbour enlarged
    const spec = JSON.parse(JSON.stringify(base)); spec[key] = vals[0];
    const fm = buildFighterModel(spec, cols, 3), ctx = R.fgCtx, regs = (q.get('regs') || 'head').split(',');
    ctx.fillStyle = '#3a3a4a'; ctx.fillRect(0, 0, 640, 360); ctx.imageSmoothingEnabled = false;
    let x = 4;
    for (const r of regs) { const g = REG[r], k = Math.min(352 / g[3], (636 - x) / g[2] / (regs.length > 1 ? 1.4 : 1)); ctx.drawImage(fm.canvas, g[0], g[1], g[2], g[3], x, 4, g[2] * k, g[3] * k); x += g[2] * k + 6; }
    Options.crt = false; Options.dither = false; R.frame(null, null, 0); window.DONE = true; return;
  }
  const scene = new THREE.Scene();
  const n = vals.length, perRow = +(q.get('per') || Math.min(n, shot === 'head' ? 6 : 6)), rows = Math.ceil(n / perRow);
  const gap = shot === 'head' ? 0.4 : shot === 'upper' ? 0.8 : 1.0, rowH = shot === 'head' ? 0.42 : shot === 'upper' ? 1.6 : 2.0;
  const yaw = { '3q': 0.55, front: 0, back: Math.PI, side: Math.PI / 2, '3qb': Math.PI - 0.6 }[view];
  const labels = [];
  vals.forEach((v, i) => {
    const spec = JSON.parse(JSON.stringify(base));
    if (key === 'atk') { /* pose only */ } else if (key.startsWith('body.')) { spec.body = spec.body || {}; spec.body[key.slice(5)] = isNaN(+v) ? v : +v; } else spec[key] = v;
    const fm = buildFighterModel(spec, Object.assign({}, cols, colsList[i] || {}), 3);
    const c = i % perRow, r = Math.floor(i / perRow);
    const headY = fm.dims.H * (fm.dims.hipY + 0.03 + fm.dims.abd + fm.dims.chestH + fm.dims.neckH + 0.12);
    const focusY = (shot === 'head' ? headY : shot === 'upper' ? headY - 0.35 : 0.95) + (+q.get('fy') || 0);
    fm.root.position.set((c - (perRow - 1) / 2) * gap, -(r * rowH) - focusY + 1, 0);
    fm.root.rotation.y = yaw;
    scene.add(fm.root);
    const P = Float32Array.from(q.get('pose') === 'tpose' ? Pose.make() : stanceBase(style));
    if (q.get('pose') === 'apose') { P.set(Pose.make()); Pose.set(P, 'lArm', 0, 0, 24); Pose.set(P, 'rArm', 0, 0, -24); Pose.set(P, 'lFore', -14, 0, 0); Pose.set(P, 'rFore', -14, 0, 0); }
    const atkId = key === 'atk' ? v : q.get('atk'); if (atkId) atkPose({ style, D: fm.dims }, atkId, +(q.get('k') || 1), P);
    if (shot === 'head') { Pose.set(P, 'head', 0, 0, 0); Pose.set(P, 'neck', 0, 0, 0); Pose.set(P, 'chest', 0, 0, 0); Pose.set(P, 'spine', 0, 0, 0); Pose.set(P, 'hips', 0, 0, 0); }
    solveLegIK(P, fm.dims); fm.applyPose(P);
    fm.root.updateMatrixWorld(true);
    for (let k = 0; k < 80; k++) updateDangles(fm, null);
    if (shot === 'head' && q.get('body') !== '1') fm.root.traverse(o => { if (!o.isMesh) return; let p = o, keep = false; while (p) { if (p === fm.J.head || p === fm.J.neck) keep = true; p = p.parent; } if (!keep && !o.parent.isMesh) o.visible = false; });
    labels.push([v, c, r]);
  });
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 100);
  const totalW = perRow * gap, totalH = rows * rowH;
  const dist = Math.max(totalW / 2 / Math.tan(15 * DEG) / (16 / 9), totalH / 2 / Math.tan(15 * DEG)) * 1.05;
  cam.position.set(0, 1 - (rows - 1) * rowH / 2, dist); cam.lookAt(0, 1 - (rows - 1) * rowH / 2, 0);
  PSXU.uFogNear.value = 50; PSXU.uFogFar.value = 100;
  PSXU.uLightDir.value.set(0.5, 0.75, 0.6).normalize(); PSXU.uLightCol.value.set('#e0d8d0'); PSXU.uAmbient.value.set('#504868'); PSXU.uRimCol.value.set('#5affff').multiplyScalar(0.3);
  R.bgCtx.fillStyle = q.get('bg') || '#3a3a4a'; R.bgCtx.fillRect(0, 0, 640, 360);
  R.fgCtx.font = 'bold 9px monospace'; R.fgCtx.fillStyle = '#fff';
  for (const [v, c, r] of labels) R.fgCtx.fillText(v, 640 * (c + 0.15) / perRow, 360 * (r + 0.97) / rows);
  Options.crt = false; Options.dither = q.get('dither') === '1';
  if (q.get('res')) { Options.res = +q.get('res'); R.setRes(Options.res); }
  R.frame(scene, cam, 1);
  window.DONE = true;
});

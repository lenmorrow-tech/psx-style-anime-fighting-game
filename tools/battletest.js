/* debug harness: CPU vs CPU battle, step N frames then render */
window.CK_HARNESS = true;
window.addEventListener('load', () => {
  document.getElementById('boot').remove();
  R.init(); buildFxTextures();
  const q = new URLSearchParams(location.search);
  const n = +(q.get('frames') || 600);
  const a = ROSTER_BY_ID[q.get('a') || 'hayato'], b = ROSTER_BY_ID[q.get('b') || 'grimm'];
  Options.crt = q.get('crt') === '1'; Options.dither = true;
  const B = new Battle({ mode: q.get('mode') || 'versus', stage: q.get('stage') || a.stage, p1: { def: a, cpu: true, level: 8 }, p2: { def: b, cpu: true, level: 8, palette: +(q.get('pal') || 0) }, rounds: 2 });
  window.B = B; if (q.get('dummy')) B.fighters[1].controller.enabled = false;
  const log = [];
  const t0 = performance.now();
  for (let i = 0; i < n; i++) {
    MenuInput.ev = { any: {}, p1: {}, p2: {}, mouse: {} };
    B.update();
    if (i % 60 === 0) log.push(`${i} ${B.phase} A:${B.fighters[0].state}/${B.fighters[0].hp} B:${B.fighters[1].state}/${B.fighters[1].hp} m:${B.fighters[0].meter|0}/${B.fighters[1].meter|0}`);
    if (q.get('super') && i === +q.get('super')) { B.fighters[0].meter = 300; B.fighters[0].x = B.fighters[1].x - 1.0; for (const f of B.fighters) { f.setState('idle'); f.y = 0; f.vy = 0; f.vx = 0; f.move = null; } B.fighters[0].facing = 1; B.fighters[1].facing = -1; console.log('LOG cmd ' + B.fighters[0].doCommand({ type: q.get('superType') || 'ult' })); }
    if (i % 4 === 0 || i > n - 3) for (const f of B.fighters) f.render(B.t);
  }
  const dt = performance.now() - t0;
  B.render(1);
  console.log('LOG\n' + log.join('\n') + '\nms/frame ' + (dt / n).toFixed(2) + ' stats ' + JSON.stringify(B.stats));
  window.DONE = true;
});

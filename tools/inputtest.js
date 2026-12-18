/* debug harness: scripted P1 inputs against a training dummy; logs results */
window.CK_HARNESS = true;
window.addEventListener('load', () => {
  document.getElementById('boot').remove();
  R.init(); buildFxTextures();
  const q = new URLSearchParams(location.search);
  const test = q.get('test') || 'combo';
  const build = newCustomBuild(); build.routes = [['cLK', 'c' + (q.get('b2') || 'LP'), 'SP1']];
  const def = customToDef(build, 0); def.routes = build.routes;
  const p1def = q.get('a') ? ROSTER_BY_ID[q.get('a')] : def;
  const B = new Battle({ mode: 'training', stage: 'alley', p1: { def: p1def, cpu: false }, p2: { def: ROSTER_BY_ID[q.get('b') || 'hayato'], cpu: true, level: 4 } });
  window.B = B;
  const [A, D] = B.fighters;
  // script: [frames, x, y, buttons...]  (x is relative: +1 = toward opponent)
  const scripts = {
    combo: [[60, 1, 0], [6, 0, 0], [3, 0, -1, 'LK'], [7, 0, -1], [3, 0, -1, q.get('b2') || 'LP'], [4, 0, -1], [2, 1, -1], [2, 1, 0, 'LP'], [80, 0, 0]],
    fireball: [[10, 0, 0], [2, 0, -1], [2, 1, -1], [2, 1, 0, 'HP'], [90, 0, 0]],
    throw: [[70, 1, 0], [2, 0, 0, 'LP', 'LK'], [80, 0, 0]],
    parry: [[+(q.get('pt') || 21), 0, 0], [3, 1, 0], [60, 0, 0]],
    dash: [[3, 1, 0], [3, 0, 0], [3, 1, 0], [30, 0, 0]],
    modern: [[10, 0, 0], [2, 0, 0, 'SP'], [90, 0, 0]],
    ult: [[20, 1, 0], [3, 0, -1], [3, 1, -1], [3, 1, 0], [3, 0, -1], [3, 1, -1], [2, 1, 0, 'LK'], [400, 0, 0]],
  };
  const sc = scripts[test];
  const frames = [];
  for (const seg of sc) {
    const [n, x, y, ...btn] = seg;
    for (let i = 0; i < n; i++) frames.push({ x, y, press: i === 0 ? btn : [], held: btn });
  }
  let fi = 0, prevHeld = {};
  A.controller = { sample() {
    const s = frames[Math.min(fi, frames.length - 1)];
    const inp = new InputFrame();
    inp.x = s.x * A.facing; inp.y = s.y;
    for (const b of s.held) inp.held[b] = true;
    for (const b of s.press) inp.press[b] = true;
    return inp;
  } };
  B.phase = 'fight'; B.pf = 0;
  if (test === 'parry') { A.x = -0.6; D.x = 0.4; }
  if (test === 'ult') { A.meter = 300; }
  const log = [];
  let parryAt = -1;
  for (let i = 0; i < frames.length + 20; i++) {
    MenuInput.ev = { any: {}, p1: {}, p2: {}, mouse: {} };
    if (test === 'parry' && i === 22) { D.controller.enabled = false; D.doCommand({ type: 'normal', id: 'straight', btn: 'MP' }); }
    B.update(); fi++;
    if (A.state === 'parry' && parryAt < 0) parryAt = i;
    if (i % (+(q.get('every')) || 4) === 0) log.push(`${i} A:${A.state}${A.move ? '(' + A.move.id + ')' : ''} x${A.x.toFixed(2)} D:${D.state} dx${D.x.toFixed(2)} px${B.projectiles && B.projectiles[0] ? B.projectiles[0].x.toFixed(2) : "-"} hp${D.hp} combo${D.combo} hs${D.hitstop}/${A.hitstop} mf${A.mf} sf${D.sf} p${B.projectiles ? B.projectiles.length : 0}`);
  }
  for (const f of B.fighters) f.render(B.t);
  B.render(1);
  console.log('LOG ' + test + '\n' + log.filter((l, i) => q.get('every') || i % 2 === 0 || /attack|hit|parry|throw/.test(l)).slice(+(q.get('from') || 0), +(q.get('from') || 0) + 70).join('\n') +
    '\ncomboLog ' + JSON.stringify(A.comboLog) + ' trials ' + JSON.stringify(B.trials) + ' parryAt ' + parryAt + ' stats ' + JSON.stringify(B.stats) + ' projs ' + (B.projectiles ? B.projectiles.length : '?'));
  window.DONE = true;
});

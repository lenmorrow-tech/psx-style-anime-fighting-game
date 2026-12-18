/* debug harness: render a row of fighters in given poses */
window.CK_HARNESS = true;
window.addEventListener('load', () => {
  document.getElementById('boot').remove();
  R.init(); buildFxTextures();
  const scene = new THREE.Scene();
  const q = new URLSearchParams(location.search);
  const poses = (q.get('poses') || 'stance,crouch,jab,straight,frontKick,roundhouse').split(',');
  const style = q.get('style') || 'shoto';
  const view = q.get('view') || 'game';
  const spec = JSON.parse(q.get('spec') || '{}');
  const cols = JSON.parse(q.get('cols') || '{}');
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 10, 20, 5), psxMat({ tint: '#556' }));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);
  const cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100);
  const n = poses.length, gap = 1.5;
  poses.forEach((p, i) => {
    const fm = buildFighterModel(Object.assign({}, spec), cols, 3);
    scene.add(fm.root);
    fm.root.position.x = (i - (n - 1) / 2) * gap;
    fm.root.rotation.y = view === 'front' ? 0 : view === 'side' ? Math.PI / 2 : Math.PI / 2 - 0.3;
    let P;
    const D = fm.dims;
    if (p === 'stance') P = Float32Array.from(stanceBase(style));
    else if (GEN[p]) P = Float32Array.from(genPose(p, style, D));
    else if (p.startsWith('win')) P = Pose.from(WIN_POSES[style][0]);
    else if (p.startsWith('intro')) P = Pose.from(INTRO_POSES[style][0]);
    else if (p.startsWith('walk')) { P = Pose.make(); poseWalk(P, style, 8, 1); }
    else { const m = { startup: 6, active: 3, total: 20, posture: ATK[p] && ATK[p].base === 'crouch' ? 'crouch' : ATK[p] && ATK[p].base === 'air' ? 'air' : 'stand' }; const clip = buildAttackClip(p, style, m, D); P = Pose.make(); evalClip(clip, 6, P); if (clip.proc) clip.proc(P, 6, m); if (m.posture === 'air') P[P_ROOT + 1] += 0.8; }
    solveLegIK(P, D);
    fm.applyPose(P);
    fm.root.updateMatrixWorld(true);
    for (let k = 0; k < 60; k++) updateDangles(fm, null);
  });
  const zoom = parseFloat(q.get('zoom') || '1');
  cam.position.set(0, 1.1, (n * gap * 0.9 + 2) / zoom); cam.lookAt(0, 0.95, 0);
  R.fgCtx.fillStyle = '#fff'; R.fgCtx.font = '10px monospace';
  poses.forEach((p, i) => { R.fgCtx.fillText(p, 20 + i * (600 / n), 350); });
  R.bgCtx.fillStyle = '#2a2a38'; R.bgCtx.fillRect(0, 0, 640, 360);
  Options.crt = false; Options.dither = q.get('dither') === '1';
  R.frame(scene, cam, 0);
  window.DONE = true;
});

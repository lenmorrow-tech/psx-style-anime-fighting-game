/* debug harness: render a stage with two fighters */
window.CK_HARNESS = true;
window.addEventListener('load', () => {
  document.getElementById('boot').remove();
  R.init(); buildFxTextures();
  const q = new URLSearchParams(location.search);
  const id = q.get('stage') || 'alley';
  const scene = new THREE.Scene();
  const S = buildStage(id); scene.add(S.group); applyStageLight(STAGES[id]);
  const cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 120);
  cam.position.set(0, 1.7, 6.8); cam.lookAt(0, 1.2, 0);
  [ROSTER[0], ROSTER[1]].forEach((d, i) => {
    const look = fighterLook(d, 0, 0);
    const fm = buildFighterModel(look.spec, look.colors, 5 + i);
    scene.add(fm.root); fm.root.position.x = i ? 1.4 : -1.4;
    fm.root.rotation.y = Math.PI / 2 - 0.3; if (i) fm.root.scale.x = -1;
    const P = Float32Array.from(stanceBase(d.style)); solveLegIK(P, fm.dims); fm.applyPose(P);
  });
  Options.crt = q.get('crt') === '1'; Options.dither = q.get('dither') !== '0';
  for (let t = 0; t < 3; t++) S.update(t * 0.5);
  R.frame(scene, cam, 1);
  window.DONE = true;
});

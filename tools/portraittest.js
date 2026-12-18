window.CK_HARNESS = true;
window.addEventListener('load', () => {
  document.getElementById('boot').remove();
  R.init();
  const ctx = R.fgCtx;
  ctx.fillStyle = '#333'; ctx.fillRect(0, 0, 640, 360);
  const exprs = ['neutral', 'hurt', 'win', 'ko', 'shout'];
  const from = +(new URLSearchParams(location.search).get('from') || 0);
  ROSTER.slice(from, from + 8).forEach((d, i) => {
    exprs.forEach((e, j) => {
      const look = fighterLook(d, 0, 0);
      const c = getPortrait(d.id, look, 64, e, j === 1 ? 2 : j === 3 ? 3 : 0, j === 0 ? d.color : null);
      ctx.drawImage(c, 10 + j * 68 + (i >= 4 ? 340 : 0), 10 + (i % 4) * 86);
    });
  });
  // costume 2 look for each
  Options.crt = false; Options.dither = false;
  R.frame(null, null, 0);
  window.DONE = true;
});

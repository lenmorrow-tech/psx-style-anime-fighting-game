/* =============================================================================
   17_main.js : boot + fixed-timestep main loop.
   Logic (input, AI, physics, menus) runs at a fixed 60 Hz with an
   accumulator; rendering happens once per animation frame.
   ========================================================================== */

const STEP = 1 / 60;
const Main = {
  acc: 0, last: 0, errors: 0, lastErr: null,
  start() {
    const boot = document.getElementById('boot');
    try { R.init(); }
    catch (e) { if (boot) boot.textContent = 'This game needs WebGL - please enable hardware acceleration.'; throw e; }
    buildFxTextures();
    Keys.init(); refreshGameKeys(); Touch.init();
    if (boot) boot.remove();
    R.canvas.focus();
    Game.go(new IntroGate());
    this.last = performance.now();
    const loop = now => { requestAnimationFrame(loop); this.frame(now); };
    requestAnimationFrame(loop);
    // stop stuck keys / runaway audio when the tab is hidden
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { Keys.down.clear(); if (AudioSys.ctx) AudioSys.ctx.suspend(); }
      else if (AudioSys.ctx) AudioSys.ctx.resume();
    });
  },
  step() {
    Pads.poll(); Touch.update();
    const ev = MenuInput.poll();
    Game.scene.update(ev);
    Game.t += STEP;
    Keys.endFrame();
  },
  frame(now) {
    let dt = (now - this.last) / 1000; this.last = now;
    if (dt > 0.25) dt = 0.25;
    this.acc += dt;
    let n = 0;
    try {
      while (this.acc >= STEP && n < 5) { this.step(); this.acc -= STEP; n++; }
      if (n === 5) this.acc = 0;
      Game.scene.render(now / 1000);
    } catch (e) {
      this.acc = 0; Keys.endFrame();
      if (this.errors++ < 5) console.error(e);
      this.lastErr = String(e && e.message || e);
      const ctx = R.fgCtx; ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(0, UI_H - 20, UI_W, 20);
      ctx.fillStyle = '#ff6a6a'; ctx.font = '10px monospace'; ctx.fillText('ERROR: ' + this.lastErr.slice(0, 100), 6, UI_H - 8);
      try { R.frame(null, null, now / 1000); } catch (e2) { /* ignore */ }
    }
  },
};

/* expose for debugging / automated tests */
window.CK = { P2P, P2PRoom, Net, NetMatch, OnlineScene, OnlineBattleScene, OnlineResultScene, ArcadeMapScene, Game, Main, R, Options, ROSTER, STAGES, Battle, SelectScene, CreateScene, MainMenuScene, TitleScene, IntroGate, IntroScene, OptionsScene, HowToScene, BattleScene, VSScene, ArcadeRun, WarningScene, ContinueScene, EndingScene, ResultScene, GameOverScene, SurvivalRun, TimeAttackRun, TeamRun, RunBreakScene, RunResultScene, MenuInput, Keys, AudioSys, Music };

/* survive a page reload on republish: custom fighters + options ride along in the host's hot snapshot */
function bootGame(d) {
  try {
    if (d && Array.isArray(d.customs) && !loadCustoms().length) saveCustoms(d.customs);
    if (d && d.options && Store.get('options', null) == null) { Object.assign(Options, d.options); saveOptions(); }
  } catch (e) { /* ignore bad snapshot */ }
  Main.start();
}
addEventListener('load', () => {
  if (window.CK_HARNESS) return;
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ customs: loadCustoms(), options: Options }));
  if (hot && hot.ready) hot.ready(bootGame); else bootGame(hot && hot.data || {});
});

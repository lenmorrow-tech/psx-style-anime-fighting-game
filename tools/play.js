// Drive the real game with a script of actions and take screenshots.
// usage: node play.js <url> <outDir> "<actions>"
//   actions separated by ';' :  w:ms  (wait)   k:Code[:holdMs] (tap key)   d:Code / u:Code (hold/release)
//   s:name (screenshot)   e:js (evaluate in page, result printed)   c:x,y (click in 640x360 logical coords)
const { chromium } = require('playwright');
(async () => {
  const [url, outDir, script] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.text().startsWith('LOG')) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 6).join('\n')));
  await page.goto(url);
  await page.waitForFunction(() => window.CK && CK.Game.scene, null, { timeout: 30000 });
  for (const a of script.split(';').map(s => s.trim()).filter(Boolean)) {
    const [op, ...rest] = a.split(':'); const arg = rest.join(':');
    if (op === 'w') await page.waitForTimeout(+arg);
    else if (op === 'k') { const [code, hold] = arg.split(':'); await page.keyboard.down(code); await page.waitForTimeout(+(hold || 60)); await page.keyboard.up(code); await page.waitForTimeout(40); }
    else if (op === 'd') await page.keyboard.down(arg);
    else if (op === 'u') await page.keyboard.up(arg);
    else if (op === 's') await page.screenshot({ path: `${outDir}/${arg}.png` });
    else if (op === 'e') { const r = await page.evaluate(arg); console.log('EVAL', JSON.stringify(r)); }
    else if (op === 'c') { const [x, y] = arg.split(',').map(Number); await page.mouse.click(x * 2, y * 2); await page.waitForTimeout(60); }
  }
  console.log(logs.slice(0, 30).join('\n'));
  await browser.close();
})();

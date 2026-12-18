// usage: node shot.js <url> <out.png> [w h] [waitMs]
const { chromium } = require('playwright');
(async () => {
  const [url, out, w = 1280, h = 720, wait = 500] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  const errs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning' || m.text().startsWith('LOG')) errs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message + '\n' + (e.stack||'').split('\n').slice(0,6).join('\n')));
  await page.goto(url);
  try { await page.waitForFunction(() => window.DONE === true, null, { timeout: 20000 }); } catch (e) { errs.push('timeout waiting DONE'); }
  await page.waitForTimeout(+wait);
  await page.screenshot({ path: out });
  if (errs.length) console.log(errs.slice(0, 20).join('\n'));
  await browser.close();
})();

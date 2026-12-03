// Page heights and tiled crops of the long pages, for reading them in pieces.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5820/';
(async () => {
  const b = await chromium.launch();
  for (const [tag, w, h] of [['d', 1280, 800], ['p', 430, 932]]) {
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    for (const v of ['tx', 'models']) {
      await pg.goto(BASE + '#/' + v); await pg.waitForTimeout(700);
      const H = await pg.evaluate(() => document.documentElement.scrollHeight);
      const wide = await pg.evaluate(() => [...document.querySelectorAll('table.claims')].filter((t) => t.scrollWidth > t.parentElement.clientWidth + 1).length);
      console.log(v + '-' + tag, 'height', H, 'px, tables wider than their box:', wide, 'figures', await pg.evaluate(() => document.querySelectorAll('svg').length));
      const step = tag === 'd' ? 2400 : 3200;
      for (let y = 0, k = 0; y < H; y += step, k++) await pg.screenshot({ path: `qa/out/long-${v}-${tag}-${k}.png`, fullPage: true, clip: { x: 0, y, width: w, height: Math.min(step, H - y) } });
    }
    await pg.close();
  }
  await b.close();
})();

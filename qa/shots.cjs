// Headless screenshots of every view at desktop and phone size.
//   NODE_PATH=<folder holding playwright> node qa/shots.cjs [views]
// Writes qa/out/<view>-<d|p>.png and fails on console errors or sideways overflow.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5820/';
const VIEWS = (process.argv[2] || 'home,tx,models,limits,verify').split(',');
const SIZES = [['d', 1280, 800], ['p', 430, 932]];
(async () => {
  const browser = await chromium.launch({ headless: true });
  let bad = 0;
  for (const [tag, w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: tag === 'p' ? 2 : 1, isMobile: tag === 'p', hasTouch: tag === 'p' });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
    for (const v of VIEWS) {
      await page.goto(`${BASE}#/${v === 'home' ? '' : v}`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.screenshot({ path: `qa/out/${v}-${tag}.png`, fullPage: false });
      if (process.env.FULL) await page.screenshot({ path: `qa/out/${v}-${tag}-full.png`, fullPage: true });
      console.log(`${v}-${tag}: overflow ${over}px, errors ${errs.length}`);
      if (over > 1) bad++;
    }
    if (errs.length) { bad++; console.log('ERRORS', tag, [...new Set(errs)].slice(0, 8)); }
    await ctx.close();
  }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();

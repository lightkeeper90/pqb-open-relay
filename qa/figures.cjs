// Export the page's figures and a few page captures as images for the README.
//   NODE_PATH=<folder holding playwright> node qa/figures.cjs
// Needs the page served (python -m http.server 5820 --directory site). Writes docs/img/*.png.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5820/';
const NAMES = ['fig1-owner-vs-redirector', 'fig2-relay-reach', 'fig3-reserved-slots', 'fig4-script-bytes', 'fig5-opcodes', 'fig6-unlock-items'];
(async () => {
  const browser = await chromium.launch({ headless: true });
  const ready = async (page, hash) => { await page.goto(BASE + '#/' + hash, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400); };

  // desktop: banner, figure plate, single figures, checker card, lower sections
  let ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  let page = await ctx.newPage();
  await ready(page, '');
  const plate = await page.locator('.plate').boundingBox();
  await page.screenshot({ path: 'docs/img/banner.png', clip: { x: 0, y: 0, width: 1280, height: Math.round(plate.y + plate.height + 14) } });
  await page.locator('.labcard').screenshot({ path: 'docs/img/checker.png' });
  await page.locator('.tiles').screenshot({ path: 'docs/img/tiles.png' });
  await page.locator('.ladder').screenshot({ path: 'docs/img/where-it-stands.png' });
  await ctx.close();

  // single figures, large: one figure per row so each is drawn wide
  ctx = await browser.newContext({ viewport: { width: 640, height: 900 }, deviceScaleFactor: 3 });
  page = await ctx.newPage();
  await ready(page, '');
  await page.addStyleTag({ content: '.home .figs{grid-template-columns:minmax(0,1fr)!important}.fig{padding:10px 8px 4px;background:#fff}' });
  const figs = page.locator('.plate .fig');
  for (let i = 0; i < NAMES.length; i++) await figs.nth(i).screenshot({ path: `docs/img/${NAMES[i]}.png` });
  await ctx.close();

  // phone
  ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page = await ctx.newPage();
  await ready(page, '');
  await page.screenshot({ path: 'docs/img/phone-home.png' });
  await ready(page, 'tx');
  await page.screenshot({ path: 'docs/img/phone-transactions.png' });
  await ctx.close();

  // inner pages, desktop
  ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 });
  page = await ctx.newPage();
  await ready(page, 'tx');
  await page.screenshot({ path: 'docs/img/page-transactions.png' });
  await ready(page, 'models');
  await page.screenshot({ path: 'docs/img/page-models.png' });
  await ctx.close();
  await browser.close();
  console.log('wrote docs/img');
})();

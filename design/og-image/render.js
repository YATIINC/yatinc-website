// Renders og-image.html to ../../og-image.png at exactly 1200x630.
// Run from the repository root:   node design/og-image/render.js
// Needs Playwright (`npm i -D playwright` once, then `npx playwright install chromium`).
// Afterwards shrink the file (see design/README.md); the goal is under 300 KB.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.resolve(__dirname, 'og-image.html'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.resolve(__dirname, '../../og-image.png') });
  await browser.close();
  console.log('Wrote og-image.png (1200x630)');
})();

// Looks at the page in a real browser: node tools/shots.mjs <url> <folder>
import { chromium } from '@playwright/test'
const [url, dir] = process.argv.slice(2)
const b = await chromium.launch()
for (const [name, w, h, dpr, touch] of [['desktop', 1440, 900, 1], ['laptop', 1280, 680, 1], ['wide', 1920, 1080, 1], ['phone', 390, 844, 3, 1], ['small', 360, 640, 2, 1], ['tablet', 820, 1100, 2, 1]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: !!touch, isMobile: !!touch }), p = await c.newPage()
  p.on('console', (m) => m.type() === 'error' && console.log(name, m.text())); p.on('pageerror', (e) => console.log(name, e.message))
  await p.goto(url); await p.waitForSelector('body.ready'); await p.waitForTimeout(2500)
  await p.screenshot({ path: `${dir}/${name}.png` })
  await p.locator('#facts').click(); await p.locator('.others button').nth(1).click(); await p.waitForTimeout(200); await p.screenshot({ path: `${dir}/${name}-panel.png` })
  console.log(name, await p.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, doc: document.documentElement.scrollHeight, cars: document.getElementById('r-cars').textContent })))
  await c.close()
}
await b.close()

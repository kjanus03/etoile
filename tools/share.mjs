// Draws the preview picture and the tab icon from the running page: node tools/share.mjs <url>
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } })
await p.goto(process.argv[2] + '#debug'); await p.waitForSelector('body.ready')
await p.addStyleTag({ content: `.controls, .markers, .links, .credit { display: none !important } .title { width: 400px !important; left: 28px !important; top: 28px !important; padding: 22px 26px 24px !important } h1 { font-size: 42px !important } .title p { font-size: 21px !important }` })
await p.evaluate(() => { window.ask({ level: [8, 1.6], skip: 1800 }); window.view.resize(630) })
await p.waitForTimeout(12000); await p.screenshot({ path: 'public/share.png' })
const art = readFileSync('art/layers/arch.png').toString('base64')
writeFileSync('public/icon.png', Buffer.from(await p.evaluate(async (d) => {
  const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode()
  const t = document.createElement('canvas'); t.width = i.width; t.height = i.height; const g = t.getContext('2d'); g.drawImage(i, 0, 0)
  const a = g.getImageData(0, 0, i.width, i.height).data; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0
  for (let k = 0; k < a.length; k += 4) if (a[k + 3]) { const x = (k / 4) % i.width, y = Math.floor(k / 4 / i.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, c = document.createElement('canvas'); c.width = c.height = 160; const o = c.getContext('2d')
  o.fillStyle = '#1d3f7c'; o.beginPath(); o.roundRect(0, 0, 160, 160, 22); o.fill(); o.imageSmoothingEnabled = false
  const s = Math.min(150 / w, 150 / h); o.drawImage(i, x0, y0, w, h, (160 - w * s) / 2, (160 - h * s) / 2, w * s, h * s)
  return c.toDataURL('image/png').split(',')[1]
}, art), 'base64'))
await b.close()

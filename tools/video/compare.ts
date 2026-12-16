// Step 4. The same measurement on the model, in the part of the ring that the clip shows (119° to 199°, the Grande Armée side).
// Writes src/data/video.json. Run: node tools/video/compare.ts
import { writeFileSync } from 'node:fs'
import { Sim } from '../../src/sim/sim.ts'
import { level } from '../../src/sim/demand.ts'

const bands = () => [[], [], []] as number[][]
const all = bands(), armee = bands()
for (const seed of [1, 2, 3]) {
  const s = new Sim(seed, level(8), 'etoile')
  for (let i = 0; i < 12000; i++) {
    s.step(); if (i < 3000 || i % 5) continue
    for (const c of s.cars) {
      const r = Math.hypot(c.x, c.y), at = ((Math.atan2(c.y, c.x) * 180) / Math.PI + 360) % 360
      if (r < 57 || r > 82 || c.v < 1.7 || at < 119 || at > 199) continue
      const inward = (-Math.atan2(c.vx * c.x + c.vy * c.y, c.vy * c.x - c.vx * c.y) * 180) / Math.PI, b = r < 66 ? 0 : r < 75 ? 1 : 2
      all[b].push(inward); if (c.origin === 5) armee[b].push(inward)
    }
  }
}
const median = (a: number[]) => Math.round(a.sort((x, y) => x - y)[a.length >> 1])
const out = { bands: ['57 to 66 m', '66 to 75 m', '75 to 82 m'], clip: [24, 37, 43], model: all.map(median), modelArmee: armee.map(median) } // clip: from track.py
writeFileSync('src/data/video.json', JSON.stringify(out, null, 1) + '\n'); console.log(out)

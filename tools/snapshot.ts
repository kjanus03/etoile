// Saves the state of the ring after six minutes at the busiest hour, so the page opens with traffic already moving.
import { writeFileSync } from 'node:fs'
import { Sim } from '../src/sim/sim.ts'
import { level } from '../src/sim/demand.ts'
const s = new Sim(2, level(8), 'etoile')
for (let i = 0; i < 3600; i++) s.step()
writeFileSync('src/data/start.json', JSON.stringify(s.save(), (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)))
console.log(s.stats())

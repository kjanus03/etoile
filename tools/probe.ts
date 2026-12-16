// Quick look at both rules across traffic levels: node tools/probe.ts [minutes]
import { Sim, overlaps, type Rule } from '../src/sim/sim.ts'
import { level } from '../src/sim/demand.ts'
// tune constants from the command line: node tools/probe.ts 10 1 drift=0.1,prepare=30
import { P } from '../src/sim/sim.ts'
for (const kv of (process.argv[4] ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); (P as Record<string, number>)[k] = Number(v) }
const minutes = Number(process.argv[2] ?? 15)
for (const scale of (process.argv[3] ?? '1,1.5,2,2.5').split(',').map(Number)) for (const rule of ['etoile', 'normal'] as Rule[]) {
  const s = new Sim(7, level(8, scale), rule)
  const t0 = performance.now()
  let ov = 0, n = 0, line = ''
  for (let m = 0; m < minutes; m++) {
    for (let i = 0; i < 600; i++) s.step()
    for (let i = 0; i < s.cars.length; i++) for (let j = 0; j < i; j++) if (Math.abs(s.cars[i].x - s.cars[j].x) < 12 && overlaps(s.cars[i], s.cars[j], 0.3)) ov++
    n += s.cars.length
    const st = s.stats(); if (m % 2 === minutes % 2 || minutes < 8) line += ` ${st.onRing}/${st.speed.toFixed(0)}/${st.out}`
  }
  console.log(`x${scale} ${rule.padEnd(6)} in/min ${Math.round(s.level.perHour / 60)} |${line} | missed ${s.missed} wait ${s.stats().queued} overlap ${(100 * ov / n).toFixed(1)}% ${(performance.now() - t0).toFixed(0)}ms`)
}

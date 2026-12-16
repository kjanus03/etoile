// Runs the traffic away from the page's own thread, so a heavy jam never makes the picture stutter.
import { AVENUES } from './sim/geometry.ts'
import { Sim, type Rule } from './sim/sim.ts'
import { FIELDS, type Frame } from './frame.ts'
import { level } from './sim/demand.ts'
import start from './data/start.json' with { type: 'json' }

export type Ask = { level?: [hour: number, times: number]; rule?: Rule; trim?: number; steps?: number; skip?: number }
const LIGHT = { red: 1, amber: 2, green: 3 }

const sim = new Sim(1 + Math.floor(Math.random() * 1e6), level(8), 'etoile')
sim.restore(start)

function send() {
  const cars = new Float32Array(sim.cars.length * FIELDS), lights = new Uint8Array(AVENUES.length * 2)
  sim.cars.forEach((c, i) => cars.set([c.px, c.py, c.ph, c.x, c.y, c.h, c.type, c.tint, c.a < -0.9 || c.v < 0.3 ? 1 : 0], i * FIELDS))
  AVENUES.forEach((a, k) => { if (a.nIn) lights[k * 2] = LIGHT[sim.light(k, 'in')]; if (a.nOut) lights[k * 2 + 1] = LIGHT[sim.light(k, 'out')] })
  const f: Frame = { cars, lights, stats: sim.stats(), time: sim.time }
  postMessage(f, { transfer: [cars.buffer] })
}

onmessage = ({ data }: MessageEvent<Ask>) => {
  if (data.level) sim.level = level(...data.level)
  if (data.rule) sim.setRule(data.rule)
  if (data.trim !== undefined) sim.trimQueues(data.trim)
  for (let i = 0; i < (data.skip ?? 0); i++) { sim.step(); sim.trimQueues(10) }
  for (let i = 0; i < (data.steps ?? 0); i++) { sim.step(); sim.trimQueues(10); send() }
}

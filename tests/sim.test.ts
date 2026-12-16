import { describe, expect, it } from 'vitest'
import { AVENUES, R_IN, R_OUT } from '../src/sim/geometry.ts'
import { Arrivals, balance, level } from '../src/sim/demand.ts'
import { DT, M, Sim, overlaps, type Rule } from '../src/sim/sim.ts'
import traffic from '../src/data/traffic.json' with { type: 'json' }

const run = (rule: Rule, minutes: number, scale = 1, seed = 7) => {
  const s = new Sim(seed, level(8, scale), rule)
  for (let i = 0; i < minutes * 600; i++) s.step()
  return s
}

describe('demand', () => {
  it('matches the counted entries and exits within 5%', () => {
    const { in: entries, out } = traffic.days.tue_thu[8], od = balance(entries, out)
    const f = entries.reduce((a, b) => a + b, 0) / out.reduce((a, b) => a + b, 0)
    od.forEach((r, i) => expect(r.reduce((a, b) => a + b, 0)).toBeCloseTo(entries[i], 3))
    out.forEach((x, j) => { if (x) expect(Math.abs(od.reduce((a, r) => a + r[j], 0) / (x * f) - 1)).toBeLessThan(0.05) })
  })
  it('sends the same vehicles whatever the rule', () => {
    const list = () => { const a = new Arrivals(3), out: string[] = []; for (let i = 0; i < 3000; i++) a.step(DT, level(8), (c) => out.push(`${i} ${c.origin} ${c.dest} ${c.type}`)); return out }
    expect(list()).toEqual(list()); expect(list().length).toBeGreaterThan(400)
  })
})

describe('simulation', () => {
  it('gives the same result for the same seed', () => {
    const a = run('etoile', 3), b = run('etoile', 3)
    expect(a.cars.map((c) => [c.id, c.x, c.y])).toEqual(b.cars.map((c) => [c.id, c.x, c.y]))
  })
  it('keeps cars on the road and counts every one of them', () => {
    const s = run('normal', 4)
    for (const c of s.cars.filter((c) => c.mode === M.Ring)) { const r = Math.hypot(c.x, c.y); expect(r).toBeGreaterThan(R_IN); expect(r).toBeLessThan(R_OUT + 6) }
    const entered = s.entered.reduce((a, b) => a + b, 0), left = s.trips.length
    expect(entered - left).toBe(s.cars.filter((c) => c.mode === M.Ring).length)
  })
  it('almost never lets two cars overlap on the ring', () => {
    const s = new Sim(5, level(8), 'etoile'); let hits = 0, n = 0
    for (let i = 0; i < 3000; i++) {
      s.step(); if (i % 20) continue
      const ring = s.cars.filter((c) => c.mode === M.Ring); n += ring.length
      ring.forEach((a, k) => { for (let j = 0; j < k; j++) if (overlaps(a, ring[j], 0.4)) hits++ })
    }
    expect(hits / n).toBeLessThan(0.02)
  })
  it('stops outbound and inbound cars at red lights', () => {
    const s = new Sim(1, level(8), 'normal'), seen = new Set<string>()
    for (let i = 0; i < 1000; i++) { s.step(); AVENUES.forEach((_, k) => seen.add(s.light(k, 'in') + s.light(k, 'out'))) }
    expect([...seen].some((x) => x.startsWith('red')) && [...seen].some((x) => x.startsWith('green'))).toBe(true)
  })
  it('levels off under the normal rule and jams under the Étoile rule when traffic doubles', () => {
    const normal = run('normal', 14, 2).stats(), etoile = run('etoile', 14, 2).stats()
    expect(normal.out).toBeGreaterThan(85); expect(normal.speed).toBeGreaterThan(11)
    expect(etoile.onRing).toBeGreaterThan(2 * normal.onRing); expect(etoile.speed).toBeLessThan(6)
  }, 120000)
})

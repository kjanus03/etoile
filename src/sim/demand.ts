import traffic from '../data/traffic.json' with { type: 'json' }
import { AVENUES } from './geometry.ts'
import { rng, type Rng } from './rng.ts'

export type DayGroup = keyof typeof traffic.days
export interface Level { perHour: number; entries: number[]; od: number[][]; hour: number; scale: number }

const N = AVENUES.length
const UTURN = 0.1 // few drivers leave by the avenue they came from; my assumption
const NEXT = 0.4 // or by the very next one, which the outer ring street serves better; my assumption

/** Destination shares: start from exit totals, then rescale rows and columns until both sides match the counts. */
export function balance(entries: number[], exits: number[]): number[][] {
  const m = entries.map((e, i) => exits.map((x, j) => {
    const step = (j - i + N) % N
    return e * x * (step === 0 ? UTURN : step === 1 ? NEXT : 1)
  }))
  const inSum = entries.reduce((a, b) => a + b, 0), outSum = exits.reduce((a, b) => a + b, 0)
  for (let it = 0; it < 60; it++) {
    for (let j = 0; j < N; j++) {
      const s = m.reduce((a, r) => a + r[j], 0)
      if (s) for (const r of m) r[j] *= (exits[j] * inSum) / outSum / s
    }
    m.forEach((r, i) => { const s = r.reduce((a, b) => a + b, 0); if (s) for (let j = 0; j < N; j++) r[j] *= entries[i] / s })
  }
  return m
}

const cache = new Map<string, Level>()
/** Traffic at a (possibly fractional) hour, times a factor. Factor 1 is what the sensors measured. */
export function level(hour: number, scale = 1, days: DayGroup = 'tue_thu'): Level {
  const key = `${days}|${hour.toFixed(2)}|${scale.toFixed(2)}`
  const hit = cache.get(key); if (hit) return hit
  const h0 = Math.floor(hour) % 24, h1 = (h0 + 1) % 24, f = hour - Math.floor(hour)
  const mix = (d: 'in' | 'out') => traffic.days[days][h0][d].map((v, i) => v * (1 - f) + traffic.days[days][h1][d][i] * f)
  const entries = mix('in').map((v) => v * scale)
  const od = balance(entries, mix('out')).map((r) => { const s = r.reduce((a, b) => a + b, 0) || 1; return r.map((v) => v / s) })
  const out = { perHour: entries.reduce((a, b) => a + b, 0), entries, od, hour, scale }
  cache.set(key, out)
  return out
}

export const TYPES = [
  // City camera counts at Pont de l'Alma, 1.2 km away: 76% cars, 11% motorbikes, 8% vans, 3% buses, 2% trucks (drawn as vans).
  { name: 'car', share: 0.76, len: 4.2, wid: 1.7, acc: 1.8 },
  { name: 'motorbike', share: 0.11, len: 2.1, wid: 0.8, acc: 2.6 },
  { name: 'van', share: 0.10, len: 5.5, wid: 2.0, acc: 1.5 },
  { name: 'bus', share: 0.03, len: 12, wid: 2.5, acc: 1.1 },
] as const

export interface Arrival { origin: number; dest: number; type: number; speed: number; bias: number; bold: number; tint: number }

/** One random stream per avenue, so the rule on the ring can never change who arrives next. */
export class Arrivals {
  private streams: Rng[]; private clock: number[]
  constructor(seed: number) {
    this.streams = AVENUES.map((_, i) => rng(seed * 7919 + i * 104729))
    this.clock = this.streams.map((r) => -Math.log(1 - r()))
  }
  step(dt: number, lv: Level, emit: (a: Arrival) => void) {
    for (let i = 0; i < N; i++) {
      this.clock[i] -= (lv.entries[i] / 3600) * dt
      while (this.clock[i] <= 0) {
        const r = this.streams[i]
        this.clock[i] += -Math.log(1 - r())
        emit({ origin: i, dest: pick(lv.od[i], r()), type: pick(TYPES.map((t) => t.share), r()), speed: r(), bias: r(), bold: r(), tint: r() })
      }
    }
  }
}

function pick(w: readonly number[], u: number) {
  for (let i = 0; i < w.length; i++) { u -= w[i]; if (u < 0) return i }
  return w.indexOf(Math.max(...w))
}

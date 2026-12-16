// The calibration tests, with pass marks fixed before the model was tuned (method page: "What I tested"). Writes src/data/validation.json, shown on the method page.
// Run: npm run validate   (about an hour on one core)
import { readFileSync, writeFileSync } from 'node:fs'
import { Sim, type Rule } from '../src/sim/sim.ts'
import { level, type DayGroup } from '../src/sim/demand.ts'
import { AVENUES, R_OUT, STOP_OUT } from '../src/sim/geometry.ts'
import traffic from '../src/data/traffic.json' with { type: 'json' }

const SEEDS = [1, 2, 3, 4], WARM = 5, MIN = 30
interface Run { exits: number[]; density: number[]; cars: number; speed: number; perMin: number; enteredPerMin: number; half: number; missed: number }

function run(rule: Rule, hour: number, scale: number, days: DayGroup, seeds = SEEDS, minutes = MIN): Run {
  const exits = AVENUES.map(() => 0), dens = AVENUES.map(() => 0), halves: number[] = []
  let n = 0, v = 0, k = 0, missed = 0, entered = 0
  for (const seed of seeds) {
    const s = new Sim(seed, level(hour, scale, days), rule)
    for (let i = 0; i < WARM * 600; i++) s.step()
    s.resetCounters()
    for (let i = 0; i < minutes * 600; i++) {
      s.step()
      if (i % 10) continue
      const t = s.stats(); n += t.onRing; v += t.speed; k++
    }
    s.exits.forEach((x, i) => (exits[i] += (x * 60) / minutes / seeds.length))
    s.onOut.forEach((x, i) => (dens[i] += AVENUES[i].nOut ? x / (minutes * 60) / (((STOP_OUT + 20 - R_OUT) / 1000) * AVENUES[i].nOut) / seeds.length : 0))
    entered += s.entered.reduce((a, b) => a + b, 0) / minutes / seeds.length
    missed += s.missed / minutes / seeds.length
    halves.push(...s.trips.map((x) => x.half))
  }
  const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1] ?? 0
  return { exits, density: dens, cars: n / k, speed: v / k, perMin: exits.reduce((a, b) => a + b, 0) / 60, enteredPerMin: entered, missed, half: med(halves) }
}

const round = (x: number, d = 0) => Math.round(x * 10 ** d) / 10 ** d
const measured = traffic.avenues.map((a, i) => (a.statusOut === 'measured' ? i : -1)).filter((i) => i >= 0)
function compare(days: DayGroup, hours: number[]) {
  const rows = hours.flatMap((h) => {
    const r = run('etoile', h, 1, days)
    console.log(days, h, 'cars', round(r.cars), 'km/h', round(r.speed), 'out/min', round(r.perMin))
    return measured.map((i) => ({ hour: h, avenue: AVENUES[i].name, real: traffic.days[days][h].out[i], model: round(r.exits[i]) }))
  })
  const off = rows.map((r) => (100 * Math.abs(r.model - r.real)) / Math.max(1, r.real))
  return { rows, worst: round(Math.max(...off)), within: off.filter((x) => x <= 15).length, of: off.length }
}

const HOURS = [8, 13, 18]
const tuned = compare('tue_wed', HOURS), thu = compare('thu', HOURS), sun = compare('sun', HOURS)

const peak = { etoile: run('etoile', 8, 1, 'tue_thu'), normal: run('normal', 8, 1, 'tue_thu') }
const occReal = new Map<string, number>()
for (const l of readFileSync('data/hourly_counts.csv', 'utf8').split('\n')) {
  const [, avenue, dir, days, h, , , occ] = l.split(',')
  if (dir === 'out' && days === 'tue_thu' && h === '8' && occ) occReal.set(avenue, +occ)
}
const occupancy = AVENUES.map((a, i) => ({ avenue: a.name, real: occReal.get(a.key) ?? null, model: round(peak.etoile.density[i], 1) })).filter((r) => r.real !== null).sort((a, b) => b.real! - a.real!)
const of = (name: string) => occupancy.find((r) => r.avenue === name)!
const top = [...occupancy].sort((a, b) => b.model - a.model).slice(0, 2).map((r) => r.avenue).sort()

const SCALES = [0.6, 0.8, 1, 1.2, 1.4, 1.7, 2, 2.5]
const curve = SCALES.map((scale) => {
  const one = (rule: Rule) => { const r = run(rule, 8, scale, 'tue_thu', [1, 2, 3], 20); return { out: round(r.perMin, 1), cars: round(r.cars), speed: round(r.speed, 1) } }
  const row = { scale, asked: round(level(8, scale).perHour / 60), etoile: one('etoile'), normal: one('normal') }
  console.log(JSON.stringify(row)); return row
})
const best = (r: Rule) => Math.max(...curve.map((c) => c[r].out)), last = curve[curve.length - 1]

const result = {
  seeds: SEEDS.length, minutes: MIN,
  tests: [
    { id: 'exits', name: 'Cars leaving by each avenue within 15% of the counts', pass: tuned.within === tuned.of, detail: `${tuned.within} of ${tuned.of}, worst ${tuned.worst}% off. Tuesday and Wednesday at 8 am, 1 pm and 6 pm` },
    { id: 'thu', name: 'Same for Thursday, kept out of the tuning', pass: thu.within === thu.of, detail: `${thu.within} of ${thu.of}, worst ${thu.worst}% off` },
    { id: 'sun', name: 'Same for Sunday, kept out of the tuning', pass: sun.within === sun.of, detail: `${sun.within} of ${sun.of}, worst ${sun.worst}% off` },
    { id: 'occupancy', name: 'Friedland and Marceau are the fullest exits at 8 am', pass: top.join() === 'Friedland,Marceau', detail: `Model: ${top.join(' and ')}. Friedland is too empty, ${of('Friedland').model}% occupied against ${of('Friedland').real}%` },
    { id: 'collapse', name: 'Heavy traffic chokes the Étoile rule but not the normal one', pass: last.normal.out >= 0.9 * best('normal') && last.etoile.out <= 0.6 * best('etoile'), detail: `At ${last.scale} times the peak, ${last.etoile.out} cars out a minute (best ${best('etoile')}) against ${last.normal.out} (best ${best('normal')})` },
    { id: 'half', name: 'Time to go half way round within 20%', pass: null, detail: `I found no published figure. Model: ${round(peak.etoile.half)} seconds at 8 am` },
    { id: 'onring', name: 'Cars on the ring within 20%', pass: null, detail: `I found no published figure. Model: ${round(peak.etoile.cars)} cars at 8 am` },
  ],
  peak: Object.fromEntries(Object.entries(peak).map(([k, r]) => [k, { cars: round(r.cars), speed: round(r.speed, 1), out: round(r.perMin), half: round(r.half), missedPct: round((100 * r.missed) / r.perMin, 1) }])),
  occupancy, curve, exits: tuned.rows,
}
writeFileSync('src/data/validation.json', JSON.stringify(result, null, 1) + '\n')
for (const t of result.tests) console.log(t.pass === null ? 'NO DATA' : t.pass ? 'PASS' : 'FAIL', t.name, '|', t.detail)
console.log(JSON.stringify(result.peak), JSON.stringify(occupancy))

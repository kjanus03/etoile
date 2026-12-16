// Turns data/geometry.json + data/hourly_counts.csv into src/data/traffic.json, the only numbers the simulation reads.
// Each avenue total is tagged "measured", "provisional" or "estimate".
import { readFileSync, writeFileSync } from 'node:fs'

const DAILY_TOTAL = 110_000 // vehicles a day on the ring, cited by the contractor (Fayolle)
const geo = JSON.parse(readFileSync('data/geometry.json', 'utf8'))
const rows = readFileSync('data/hourly_counts.csv', 'utf8').trim().split('\n').slice(1).map((l) => l.split(','))
const q = {}, k = {}
for (const [, avenue, dir, g, h, v, , occ] of rows) {
  if (v) ((q[g] ??= {})[`${avenue}|${dir}`] ??= [])[+h] = +v
  if (occ) ((k[g] ??= {})[`${avenue}|${dir}`] ??= [])[+h] = +occ
}

// Lanes cars may use. Bus lanes are left out. The two big avenues are only tagged "8 lanes in total".
const LANES = {
  'Mac-Mahon': [2, 0], Marceau: [0, 2], 'Grande Armee': [3, 3], 'Champs-Elysees': [4, 4],
}
// Direction of each avenue 115 m out, measured between the city's kerb lines (art/geo.py). The avenues do not all aim exactly at the arch.
const AXIS = {
  Friedland: 6.7, Hoche: 32.3, Wagram: 64.5, 'Mac-Mahon': 96.3, Carnot: 122, 'Grande Armee': 154.4, Foch: 186.5,
  'Victor Hugo': 213, Kleber: 244.6, Iena: 276.1, Marceau: 301.9, 'Champs-Elysees': 334.1,
}
const LABEL = { 'Grande Armee': 'Grande Armée', Kleber: 'Kléber', Iena: 'Iéna', 'Champs-Elysees': 'Champs-Élysées' }
const STATUS_IN = { Wagram: 'provisional', Foch: 'provisional', 'Mac-Mahon': 'provisional', 'Champs-Elysees': 'provisional' }
const STATUS_OUT = { 'Grande Armee': 'provisional', 'Champs-Elysees': 'provisional' }
const MISSING = ['Hoche', 'Kleber', 'Iena', 'Carnot']

const avenues = geo.avenues.map((a) => {
  const [lanesIn, lanesOut] = LANES[a.name] ?? [a.lanes_in, a.lanes_out]
  const est = MISSING.includes(a.name)
  return {
    key: a.name, name: LABEL[a.name] ?? a.name, angle: AXIS[a.name], lanesIn, lanesOut,
    statusIn: !lanesIn ? 'none' : est ? 'estimate' : STATUS_IN[a.name] ?? 'measured',
    statusOut: !lanesOut ? 'none' : est ? 'estimate' : STATUS_OUT[a.name] ?? 'measured',
  }
})

// Share of the missing traffic per avenue: lanes x occupancy where a sensor records occupancy, lanes alone elsewhere.
const day = (o) => o.reduce((s, x) => s + x, 0)
const avg = (a) => day(a) / a.length
const occ = k.tue_thu
const ref = avg([avg(occ['Hoche|in']), avg(occ['Kleber|in'])])
const shareIn = { Hoche: 2 * avg(occ['Hoche|in']) / ref, Kleber: 2 * avg(occ['Kleber|in']) / ref, Iena: 2, Carnot: 1 }
const shareOut = { Hoche: 2 * avg(occ['Hoche|out']) / ref, Kleber: 2, Iena: 2, Carnot: 1 }
const sum = (o) => Object.values(o).reduce((s, x) => s + x, 0)

const total = (g, dir, h) => avenues.reduce((s, a) => s + (q[g][`${a.key}|${dir}`]?.[h] ?? 0), 0)
const countedDay = [...Array(24).keys()].reduce((s, h) => s + total('tue_thu', 'in', h), 0)
const scaleMissing = (DAILY_TOTAL - countedDay) / countedDay

const days = {}, imbalance = []
for (const g of Object.keys(q)) {
  days[g] = [...Array(24).keys()].map((h) => {
    const cin = total(g, 'in', h), cout = total(g, 'out', h)
    const missIn = cin * scaleMissing
    const inTotal = cin + missIn
    const missOut = Math.max(inTotal - cout, inTotal * 0.1) // whatever the counted exits leave over
    const f = inTotal / (cout + missOut) // 1 when the books balance by themselves
    if (g === 'tue_thu') imbalance.push(Math.abs(1 - f))
    const pick = (a, dir, miss, share, scale) => {
      if (!a[dir === 'in' ? 'lanesIn' : 'lanesOut']) return 0
      const v = MISSING.includes(a.key) ? miss * share[a.key] / sum(share) : q[g][`${a.key}|${dir}`][h]
      return Math.round(v * scale)
    }
    return { in: avenues.map((a) => pick(a, 'in', missIn, shareIn, 1)), out: avenues.map((a) => pick(a, 'out', missOut, shareOut, f)) }
  })
}

writeFileSync('src/data/traffic.json', JSON.stringify({
  licence: 'ODbL 1.0', credit: ['Ville de Paris', 'OpenStreetMap contributors'],
  dailyTotal: DAILY_TOTAL, countedDay: Math.round(countedDay),
  radius: { inner: geo.radius_m.bollard_ring_since_2024, outer: geo.radius_m.outer_kerb, old: geo.radius_m.old_inner_kerb },
  lights: { inbound: 121.5, outbound: 114 }, avenues, days,
}, null, 1).replace(/\[\s+([\d,\s.]+?)\s+\]/g, (_, s) => `[${s.replace(/\s+/g, ' ')}]`) + '\n')

const peak = days.tue_thu.map((d) => day(d.in))
console.log('entries per hour', peak.join(' '))
console.log('counted a day', countedDay, '| worst in/out mismatch', (100 * Math.max(...imbalance)).toFixed(1) + '%')
console.table(avenues.map((a, i) => ({ avenue: a.name, in8: days.tue_thu[8].in[i], out8: days.tue_thu[8].out[i], in: a.statusIn, out: a.statusOut })))

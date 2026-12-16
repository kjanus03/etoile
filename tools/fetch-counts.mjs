// Downloads 13 months of hourly counts for the sensors around the Étoile and writes medians by day group.
// Source: Ville de Paris, "Comptage routier – Données trafic issues des capteurs permanents" (ODbL).
// Usage: npm run data:fetch   (pass a path to reuse a CSV you already downloaded)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const SENSORS = {
  4402: ['Champs-Elysees', 'in'], 4403: ['Champs-Elysees', 'out'],
  4405: ['Grande Armee', 'in'], 4368: ['Grande Armee', 'out'],
  4409: ['Friedland', 'in'], 4410: ['Friedland', 'out'],
  4419: ['Wagram', 'in'], 4420: ['Wagram', 'out'],
  4421: ['Mac-Mahon', 'in'],
  4433: ['Foch', 'out'], 4435: ['Foch', 'in'],
  4438: ['Victor Hugo', 'out'], 4439: ['Victor Hugo', 'in'],
  4455: ['Marceau', 'out'],
  4413: ['Hoche', 'in'], 4415: ['Hoche', 'out'], 4445: ['Kleber', 'in'],
}
const GROUPS = { tue_wed: [2, 3], thu: [4], tue_thu: [2, 3, 4], sun: [0] }

const url = new URL('https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/comptages-routiers-permanents/exports/csv')
url.searchParams.set('select', 'iu_ac,t_1h,q,k,etat_barre')
url.searchParams.set('where', `iu_ac in (${Object.keys(SENSORS).map((s) => `"${s}"`).join(',')})`)
url.searchParams.set('delimiter', ',')

const text = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : await fetch(url).then((r) => {
  if (!r.ok) throw new Error(`Paris Data answered ${r.status}`)
  return r.text()
})
if (!process.argv[2]) { mkdirSync('data/raw', { recursive: true }); writeFileSync('data/raw/counts.csv', text) }

const paris = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', hourCycle: 'h23' })
const DAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
const cells = new Map()
let newest = '', oldest = '9'
for (const line of text.replace(/^﻿/, '').trim().split(/\r?\n/).slice(1)) {
  const [id, stamp, q, k, state] = line.split(',')
  if (state !== 'Ouvert' || !SENSORS[id]) continue // only hours when the road is marked open
  if (stamp > newest) newest = stamp
  if (stamp < oldest) oldest = stamp
  const parts = Object.fromEntries(paris.formatToParts(new Date(Date.parse(stamp) - 3600e3)).map((p) => [p.type, p.value])) // stamp = end of the hour
  const day = DAY[parts.weekday], hour = Number(parts.hour)
  for (const [g, days] of Object.entries(GROUPS)) {
    if (!days.includes(day)) continue
    const key = `${id}|${g}|${hour}`
    if (!cells.has(key)) cells.set(key, { q: [], k: [] })
    if (q) cells.get(key).q.push(Number(q))
    if (k) cells.get(key).k.push(Number(k))
  }
}
const median = (a) => { if (!a.length) return null; a.sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 }
const rows = ['sensor,avenue,direction,days,hour_start_paris,median_vehicles_per_hour,hours_used,median_occupancy_pct']
for (const [id, [avenue, dir]] of Object.entries(SENSORS)) for (const g of Object.keys(GROUPS)) for (let h = 0; h < 24; h++) {
  const c = cells.get(`${id}|${g}|${h}`) ?? { q: [], k: [] }
  const q = median(c.q), k = median(c.k)
  rows.push([id, avenue, dir, g, h, q === null ? '' : Math.round(q), c.q.length, k === null ? '' : k.toFixed(1)].join(','))
}
writeFileSync('data/hourly_counts.csv', rows.join('\n') + '\n')
console.log(`data/hourly_counts.csv: ${rows.length - 1} rows, ${oldest} to ${newest}`)

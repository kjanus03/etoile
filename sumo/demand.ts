// Prints the same demand the page uses, for run.py.
import { AVENUES } from '../src/sim/geometry.ts'
import { level } from '../src/sim/demand.ts'
const l = level(8)
console.log(JSON.stringify({ avenues: AVENUES.map(({ name, phi, nIn, nOut }) => ({ name, phi, nIn, nOut })), entries: l.entries, od: l.od }))

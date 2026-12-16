import { AVENUES, R_IN, R_OUT, SPAWN_R, STOP_IN, STOP_OUT, diff, laneIn, laneOut, wrap, type Pose } from './geometry.ts'
import { Arrivals, TYPES, type Arrival, type Level } from './demand.ts'

export const DT = 0.1
/** "etoile": cars on the ring yield to cars entering. "normal": entering cars yield. Nothing else differs. */
export type Rule = 'etoile' | 'normal'

// There are no lanes on the ring, so there are none here. Every driver knows their exit, aims for it by the shortest
// way round the island, looks at a few headings on either side, and takes the one that gets them along best.
export const P = {
  ringSpeed: 30 / 3.6, avenueSpeed: 30 / 3.6, // speed limit
  headway: 1.2, gap: 2, brake: 2.5, maxBrake: 7, // car following (IDM)
  ease: 1.6, // m/s², lifting off or braking lightly
  lateral: 2.2, // m/s², sideways acceleration that limits speed in a turn
  side: 0.25, // m, clear space kept beside another car
  hug: 16, // m, how much drivers differ in how close they pass the island
  open: 2, // weight of "where is it moving?" against "where am I going?"
  look: 2.2, // s, how far ahead a driver judges free space
  stray: 0.9, // cost of pointing away from the goal (1 - cos)
  urgent: 4, // how much more the goal matters when the exit is close
  steady: 0.12, // cost of changing one's mind, per radian
  horizon: 3, // s, conflicts further away than this are ignored
  slip: 0.8, // s, spare time a careful driver wants when passing in front of someone with priority
  criticalGap: 4.2, // s, multilane entry, NCHRP 572 via FHWA
  impatience: 0.08, minGap: 2.4, // accepted gap shrinks by this much per second waited
  patience: 2.5, // s at a standstill before a driver stops giving way and takes a turn
  merge: 16, // m after the kerb for which an entering car still counts as entering
  cycle: 80, greenIn: 40, greenOut: 62, amber: 3, // s, no public timings: estimates
}

export const M = { In: 0, Ring: 1, Out: 2 } as const
export type Mode = (typeof M)[keyof typeof M]

export interface Car extends Pose {
  id: number; type: number; len: number; wid: number; acc: number; origin: number; dest: number; tint: number
  mode: Mode; lane: number
  v: number; a: number; vmax: number; bias: number; bold: number
  px: number; py: number; ph: number // pose one step ago, for smooth drawing
  aim: number; want: number // heading chosen now; heading straight to the goal
  fresh: boolean // still merging after the entry
  travelled: number; ringTime: number; swept: number; over: boolean // too late for my exit: go round again
  wait: number; go: boolean
  lead: Car | null; held: Car | null; dead: boolean // the car that limits my speed, now and one step ago
  pass: Car | null; passUntil: number // deadlock: the car I may squeeze past, and until when
  pa: number; pr: number // polar position, cached once per step
  ch: number; sh: number // cosine and sine of h, cached too
  vx: number; vy: number // where others expect this car to go
}

type Plain = Omit<Car, 'lead' | 'held' | 'pass' | 'mode'> & { mode: number }
export interface Saved { time: number; outTimes: number[]; cars: Plain[] }
export interface Stats { onRing: number; speed: number; out: number; queued: number; held: number; perHour: number }

const GRID = 40, CELL = 12 // metres; covers 240 m each way from the centre
const cellOf = (v: number) => Math.max(0, Math.min(GRID - 1, Math.floor(v / CELL) + GRID / 2))
const FAN = [0, 0.14, -0.14, 0.3, -0.3, 0.5, -0.5, 0.75, -0.75] // headings a driver considers, in radians off the goal
const TURN_R = TYPES.map((t) => t.len > 8 ? 11 : t.len > 5 ? 6.5 : t.len > 3 ? 5.2 : 2.5) // m, tightest turn

/** Seconds to cover d metres from speed v, accelerating at a up to top speed. */
const timeFor = (d: number, v: number, a: number, top: number) => {
  if (d <= 0) return 0
  if (v >= top) return d / v
  const run = (top * top - v * v) / (2 * a)
  return d < run ? (Math.sqrt(v * v + 2 * a * d) - v) / a : (top - v) / a + (d - run) / top
}

export class Sim {
  rule: Rule; time = 0; tick = 0; cars: Car[] = []; level: Level
  readonly exits = AVENUES.map(() => 0) // cars out per avenue since the last resetCounters()
  readonly entered = AVENUES.map(() => 0)
  readonly blockedOut = AVENUES.map(() => 0) // car-seconds standing on each exit
  readonly onOut = AVENUES.map(() => 0) // car-seconds on each exit, between the ring and 20 m past the lights
  trips: { half: number; time: number; angle: number }[] = []
  missed = 0
  private arrivals: Arrivals
  private queue: Arrival[][] = AVENUES.map(() => [])
  private outTimes: number[] = []
  private nextId = 1
  private near: Car[] = []
  private street: Car[][] = Array.from({ length: AVENUES.length * 2 }, () => []) // cars on each avenue, inbound then outbound
  private grid: Car[][] = Array.from({ length: GRID * GRID }, () => [])
  private hit = { gap: 0, v: 0, o: null as Car | null, soft: 0, a: 9, pace: 99, by: null as Car | null }

  constructor(seed: number, lv: Level, rule: Rule) {
    this.arrivals = new Arrivals(seed); this.level = lv; this.rule = rule
  }

  resetCounters() { this.exits.fill(0); this.entered.fill(0); this.blockedOut.fill(0); this.onOut.fill(0); this.trips = []; this.missed = 0 }

  /** Change who goes first while the traffic keeps moving. */
  setRule(rule: Rule) { this.rule = rule; for (const c of this.cars) { if (rule === 'normal') c.fresh = false; c.wait = 0 } }

  /** Forget the cars that wait out of sight beyond n per avenue. The page uses it, so that turning traffic down works at once. */
  trimQueues(n: number) { for (const q of this.queue) if (q.length > n) q.length = n }

  /** Start from saved traffic, so the ring is busy from the first frame. */
  save(): Saved { return { time: this.time, outTimes: this.outTimes, cars: this.cars.map(({ lead, held, pass, ...c }) => c) } }
  restore(s: Saved) {
    this.time = s.time; this.outTimes = [...s.outTimes]
    this.cars = s.cars.map((c) => ({ ...c, lead: null, held: null, pass: null }) as Car); this.nextId = 1 + Math.max(0, ...this.cars.map((c) => c.id))
  }

  /** Signals: inbound and outbound phases of one avenue, offset from its neighbours. */
  light(k: number, side: 'in' | 'out'): 'green' | 'amber' | 'red' {
    const t = (this.time + k * 29 + (side === 'out' ? 34 : 0)) % P.cycle
    const g = side === 'in' ? P.greenIn : P.greenOut
    return t < g ? 'green' : t < g + P.amber ? 'amber' : 'red'
  }

  step() {
    this.time += DT; this.tick++
    this.arrivals.step(DT, this.level, (a) => this.queue[a.origin].push(a))
    this.spawn()
    this.index()
    this.untangle()
    for (const c of this.cars) this.plan(c)
    for (const c of this.cars) this.move(c)
    if (this.cars.some((c) => c.dead)) this.cars = this.cars.filter((c) => !c.dead)
    while (this.outTimes.length && this.outTimes[0] < this.time - 60) this.outTimes.shift()
  }

  stats(): Stats {
    let onRing = 0, v = 0, held = 0
    for (const c of this.cars) if (c.mode === M.Ring) { onRing++; v += c.v } else if (c.mode === M.In) held++
    return { onRing, speed: onRing ? (v / onRing) * 3.6 : 0, out: this.outTimes.length, held, queued: this.queue.reduce((s, q) => s + q.length, 0), perHour: this.level.perHour }
  }

  // ---------------------------------------------------------------- arrivals

  private spawn() {
    for (let k = 0; k < AVENUES.length; k++) {
      const q = this.queue[k]; if (!q.length) continue
      const av = AVENUES[k], type = TYPES[q[0].type]
      let best = -1, room = type.len / 2 + 3
      for (let lane = 0; lane < av.nIn; lane++) {
        let free = 60
        for (const c of this.cars) if (c.mode === M.In && c.origin === k && c.lane === lane) free = Math.min(free, SPAWN_R - (c.x * av.cos + c.y * av.sin) - c.len / 2)
        if (free > room + 0.5) { room = free; best = lane }
      }
      if (best < 0) continue
      const a = q.shift()!, w = laneIn(av, best), h = diff(av.phi + Math.PI)
      const x = SPAWN_R * av.cos - w * av.sin, y = SPAWN_R * av.sin + w * av.cos
      this.cars.push({
        id: this.nextId++, type: a.type, len: type.len, wid: type.wid, acc: type.acc, origin: k, dest: a.dest, tint: a.tint,
        mode: M.In, lane: best, v: Math.min(P.avenueSpeed, Math.max(0, (room - type.len / 2) / 2)), a: 0, vmax: 0.88 + 0.24 * a.speed, bias: a.bias, bold: a.bold,
        x, y, h, px: x, py: y, ph: h, aim: h, want: h, fresh: false, travelled: 0, ringTime: 0, swept: 0, over: false, wait: 0, go: true,
        lead: null, held: null, dead: false, pass: null, passUntil: 0, pa: 0, pr: 0, ch: 1, sh: 0, vx: 0, vy: 0,
      })
    }
  }

  // ---------------------------------------------------------------- neighbours

  private index() {
    for (const l of this.grid) l.length = 0
    for (const l of this.street) l.length = 0
    for (const c of this.cars) {
      c.px = c.x; c.py = c.y; c.ph = c.h; c.held = c.lead; if (this.time > c.passUntil) c.pass = null
      c.pa = Math.atan2(c.y, c.x); c.pr = Math.sqrt(c.x * c.x + c.y * c.y); c.ch = Math.cos(c.h); c.sh = Math.sin(c.h)
      const dir = c.mode === M.In ? this.entryHeading(c) : c.aim
      c.vx = c.v * Math.cos(dir); c.vy = c.v * Math.sin(dir)
      if (c.pr < R_OUT + 45) this.grid[cellOf(c.x) * GRID + cellOf(c.y)].push(c)
      if (c.mode === M.In) this.street[c.origin].push(c); else if (c.mode === M.Out) this.street[AVENUES.length + c.dest].push(c)
    }
  }

  private around(c: Car): Car[] {
    const out = this.near; out.length = 0
    const reach = 12 + c.len / 2 + c.v * 2.4, r2 = reach * reach
    const x0 = cellOf(c.x - reach), x1 = cellOf(c.x + reach), y0 = cellOf(c.y - reach), y1 = cellOf(c.y + reach)
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) for (const o of this.grid[i * GRID + j]) {
      if (o !== c && o !== c.pass && (o.x - c.x) ** 2 + (o.y - c.y) ** 2 < r2) out.push(o)
    }
    return out
  }

  /** The next car in my lane of the avenue. */
  private ahead(c: Car, k: number, inbound: boolean, w: number): Car[] {
    const av = AVENUES[k], near = this.near; near.length = 0
    let best: Car | null = null, top = 60
    for (const o of this.street[inbound ? k : AVENUES.length + k]) {
      const gap = (o.pr - c.pr) * (inbound ? -1 : 1)
      if (o !== c && gap > 0 && gap < top && Math.abs(-o.x * av.sin + o.y * av.cos - w) < (c.wid + o.wid) / 2 + 0.2) { top = gap; best = o }
    }
    if (best) near.push(best)
    return near
  }

  // ---------------------------------------------------------------- who goes first

  private entering(c: Car) { return c.mode === M.In || c.fresh }

  /** True if c may go before o where their ways cross. tc and to are the seconds each needs to get there. */
  private first(c: Car, o: Car, tc: number, to: number): boolean {
    if (c.mode === M.Out || o.mode === M.Out) return c.mode === o.mode ? c.id < o.id : c.mode === M.Out // already leaving: clear the ring first
    const ci = this.entering(c), oi = this.entering(o)
    if (ci !== oi) {
      const mine = (this.rule === 'etoile') === ci, loser = mine ? o : c, winner = mine ? c : o
      // In a jam drivers alternate: whoever has stood long enough goes next, unless the other has waited as long.
      if (loser.wait > P.patience && loser.wait > winner.wait + 1 && winner.v < 2) return !mine
      return mine
    }
    if (Math.abs(tc - to) > 0.4) return tc < to // on the ring itself: whoever is there first
    return c.id < o.id
  }

  /** Cars that wait for each other in a circle would wait forever. One of them squeezes past. */
  private untangle() {
    for (const c of this.cars) {
      if (c.v > 0.1 || c.wait < 1 || !c.held) continue
      if (c.mode === M.Ring && c.held.mode === M.In && !c.held.go) { c.pass = c.held; c.passUntil = this.time + 2.5; continue } // it is waiting for me
      let best = c, o: Car | null = c.held, n = 0
      while (o && o !== c && n++ < 12 && o.v <= 0.1) { if (o.wait > best.wait || (o.wait === best.wait && o.id < best.id)) best = o; o = o.held }
      if (o === c && best === c) { c.pass = c.held; c.passUntil = this.time + 2.5 }
    }
  }

  // ---------------------------------------------------------------- looking ahead

  /** What limits me if I head this way: the nearest car in my path, or one that will cross it first. */
  private scan(c: Car, near: Car[], dir: number, bend: number, top: number) {
    const co = Math.cos(dir), si = Math.sin(dir), hit = this.hit, tight = c.wait > 6 ? 0.05 : Math.min(P.side, 0.1 + c.v * 0.06)
    hit.gap = 60; hit.v = top; hit.o = null; hit.soft = 0; hit.a = 9; hit.pace = 99; hit.by = null
    for (const o of near) {
      if (c.mode === M.Ring && o.mode === M.In && !o.go && o.v < 0.5 && o.origin === c.dest) continue // waiting at the kerb beside my exit
      if (c.mode !== M.Ring && o.mode !== M.Ring && c.mode !== o.mode) continue // the other side of the avenue
      const dx = o.x - c.x, dy = o.y - c.y, s = dx * co + dy * si
      let l = -dx * si + dy * co
      if (s > 0) l -= (s * s * bend) / 2
      const cr = Math.abs(o.ch * co + o.sh * si), sr = Math.abs(o.sh * co - o.ch * si)
      const along = (cr * o.len + sr * o.wid + c.len) / 2, across = (sr * o.len + cr * o.wid + c.wid) / 2 + tight
      const us = o.vx * co + o.vy * si, ul = -o.vx * si + o.vy * co
      const gap = s - along
      if (Math.abs(l) < across) {
        if (s <= 0) { // behind me, in the path I would move into
          const back = -s - along
          if (Math.abs(l) > c.wid * 0.6 && back < 0.3 + Math.max(0, us - c.v) * 1.1) hit.soft = Math.max(hit.soft, 1)
          continue
        }
        if (gap < -0.3 && Math.abs(l) > (c.wid + o.wid) / 2 - 0.1) { hit.soft = Math.max(hit.soft, 1); if (gap < -along) continue }
        const leaves = Math.abs(ul) > 0.8 ? (across - Math.sign(ul) * l) / Math.abs(ul) : 99
        if (gap > 0.5 && timeFor(gap, c.v, c.acc, top) > leaves + 0.3) continue // crossing, and gone before I get there
        if (gap < hit.gap) { hit.gap = gap; hit.v = Math.max(0, us); hit.o = o }
        continue
      }
      // Not in my way yet. Will it be?
      const close = l > 0 ? -ul : ul
      if (close < 0.3) continue
      const t1 = (Math.abs(l) - across) / close, t2 = (Math.abs(l) + across) / close
      if (t1 > P.horizon) continue
      const at = s + us * t1, dist = at - along // how far I go before meeting it
      if (at + along < 0) continue
      const tIn = timeFor(dist, c.v, c.acc, top), tOut = timeFor(at + along, c.v, c.acc, top)
      if (tIn > t2 + 0.5) continue // gone by then
      const mine = this.first(c, o, tIn, t1)
      const spare = mine ? 0 : P.slip * (1.2 - c.bold)
      if (tOut + spare < t1) continue // I am past before it comes
      if (mine && !(t1 < 0.6 && dist > 0.5)) continue
      // Let it pass: slow down just enough to get there when it has gone, rather than stop and wait.
      const room = Math.max(0, dist - 0.5), pace = room / t2, a = Math.max(-4, (2 * (room - c.v * t2)) / (t2 * t2))
      if (a < hit.a) { hit.a = a; hit.by = o }
      if (pace < hit.pace) hit.pace = pace
    }
    return hit
  }

  private idm(c: Car, v0: number, gap: number, vLead: number) {
    if (gap < 0.4) return c.v > vLead - 0.5 ? -P.maxBrake : -1
    const want = P.gap + Math.max(0, c.v * P.headway + (c.v * (c.v - vLead)) / (2 * Math.sqrt(c.acc * P.brake)))
    const free = c.v <= v0 ? c.acc * (1 - (c.v / v0) ** 4) : -Math.min(P.ease, (c.v - v0) * 1.5) // above the wanted speed: ease off, no emergency stop
    // Plain IDM brakes in panic when someone slips in ahead, even if they are pulling away. Cap it near what is really needed.
    const closing = Math.max(0, c.v - vLead)
    const need = 1.2 + (1.6 * closing * closing) / (2 * Math.max(0.3, gap - 0.9))
    return Math.max(-need, free - c.acc * (want / gap) ** 2)
  }

  // ---------------------------------------------------------------- where to go

  /** The shortest way to a point without driving over the island: straight at it, or along a circle around the island. */
  private route(c: Car, gx: number, gy: number): { dir: number; bend: number } {
    const keep = R_IN + c.wid / 2 + 0.8 + c.bias * P.hug
    const ahead = wrap(Math.atan2(gy, gx) - c.pa), gr = Math.hypot(gx, gy)
    if (c.pr <= keep + 0.3) {
      if (ahead < Math.acos(Math.min(1, keep / gr))) return { dir: Math.atan2(gy - c.y, gx - c.x), bend: 0 }
      return { dir: c.pa + Math.PI / 2 - Math.min(0.5, (keep - c.pr) * 0.12), bend: 1 / Math.max(keep, c.pr) }
    }
    const a1 = Math.acos(keep / c.pr), a2 = Math.acos(Math.min(1, keep / gr))
    if (ahead <= a1 + a2) return { dir: Math.atan2(gy - c.y, gx - c.x), bend: 0 }
    return { dir: c.pa + Math.PI / 2 + a1, bend: 0 } // the tangent that just touches that circle
  }

  /** The mouth of my exit: the lane with the fewest cars in it, nearest lanes first. */
  private mouth(c: Car, lane = c.lane): { x: number; y: number } {
    const av = AVENUES[c.dest], r = R_OUT + 1
    const w = laneOut(av, lane)
    return { x: r * av.cos - w * av.sin, y: r * av.sin + w * av.cos }
  }

  private entryHeading(c: Car): number {
    const av = AVENUES[c.origin], u = c.x * av.cos + c.y * av.sin
    return u > R_OUT + 16 ? c.h : c.want
  }

  private plan(c: Car) {
    c.lead = null
    if (c.mode === M.Ring) this.planRing(c); else this.planAvenue(c)
  }

  private planAvenue(c: Car) {
    const inbound = c.mode === M.In, k = inbound ? c.origin : c.dest, av = AVENUES[k]
    const u = c.x * av.cos + c.y * av.sin, w = -c.x * av.sin + c.y * av.cos
    const far = u > R_OUT + 24 // out here it is an ordinary street: follow the car in front
    const near = far ? this.ahead(c, k, inbound, w) : this.around(c)
    let v0 = (inbound ? P.avenueSpeed : P.ringSpeed) * c.vmax
    const line = inbound ? laneIn(av, c.lane) : laneOut(av, c.lane)
    const ahead = 5 + c.len * 0.4
    c.aim = inbound ? av.phi + Math.PI + Math.atan2(w - line, ahead) : av.phi + Math.atan2(line - w, ahead)
    if (inbound) { const m = this.mouth(c); c.want = this.route(c, m.x, m.y).dir }
    this.limitTurn(c)
    const bendSpeed = Math.sqrt(P.lateral * Math.max(TURN_R[c.type], Math.min(60, 4 / Math.max(0.05, Math.abs(diff(c.aim - c.h))))))
    v0 = Math.min(v0, bendSpeed)
    if (inbound && u < R_OUT + 22) v0 = Math.min(v0, 5.5 + Math.max(0, u - R_OUT) * 0.15)
    const hit = this.scan(c, near, Math.abs(diff(c.aim - c.h)) > 0.3 ? c.h + diff(c.aim - c.h) * 0.5 : c.aim, 0, v0)
    let a = this.idm(c, v0, hit.gap, hit.v)
    c.lead = hit.a < a ? hit.by : hit.o; a = Math.min(a, hit.a)
    const stop = inbound ? u - STOP_IN : STOP_OUT - u, toStop = stop - c.len / 2
    if (toStop > -0.5 && this.light(k, inbound ? 'in' : 'out') !== 'green' && toStop > (c.v * c.v) / (2 * 3.5) - 0.5) a = Math.min(a, this.idm(c, v0, Math.max(0.45, toStop + 1.2), 0))
    c.go = true
    if (inbound) {
      const toLine = u - R_OUT - 2 - c.len / 2 // the kerb, where a yielding car waits
      if (this.rule === 'normal' && toLine > -0.5 && toLine < 22) {
        c.go = this.gapOpen(c, toLine)
        if (!c.go) a = Math.min(a, this.idm(c, v0, Math.max(0.45, toLine + 1.6), 0))
      }
    } else {
      if (u < STOP_OUT + 20) this.onOut[k] += DT
      if (c.v < 0.5) this.blockedOut[k] += DT
    }
    c.a = a
  }

  /** Normal rule: may this car enter in front of the cars already on the ring? */
  private gapOpen(c: Car, dist: number): boolean {
    const need = Math.max(P.minGap, P.criticalGap * (1.15 - 0.3 * c.bold) - P.impatience * c.wait) + (dist > 12 ? 0.8 : 0)
    const av = AVENUES[c.origin], at = av.phi + laneIn(av, c.lane) / R_OUT
    for (const o of this.cars) {
      if (o.mode !== M.Ring || o.pr < R_OUT - 8) continue
      const back = diff(at - o.pa) * o.pr - o.len / 2
      if (back < -o.len - 3 || back > 45) continue
      if (back > 6 && wrap(AVENUES[o.dest].phi - o.pa) < wrap(at - o.pa)) continue // turning off before it reaches me
      if (back < 5 || back / Math.max(o.v, 3.5) < need) return false
    }
    return true
  }

  private planRing(c: Car) {
    const near = this.around(c), av = AVENUES[c.dest]
    const toGo = wrap(av.phi - c.pa)
    const pause = c.v < 0.1 ? 9 : 3 // drivers look round three times a second, less when stuck
    if (this.tick % pause === c.id % pause || c.travelled < 1) this.choose(c, near, toGo)
    this.limitTurn(c)
    let v0 = P.ringSpeed * c.vmax
    if (toGo < 0.5) v0 = Math.min(v0, 5.5 + Math.max(0, R_OUT - c.pr) * 0.2)
    v0 = Math.min(v0, Math.sqrt(P.lateral * Math.max(TURN_R[c.type], Math.min(60, 5 / Math.max(0.05, Math.abs(diff(c.aim - c.h)))))))
    const half = c.h + diff(c.aim - c.h) * 0.6
    const hit = this.scan(c, near, half, this.bendOf(c, half), v0)
    c.a = this.idm(c, v0, hit.gap, hit.v)
    c.lead = hit.a < c.a ? hit.by : hit.o; c.a = Math.min(c.a, hit.a)
  }

  private bendOf(c: Car, dir: number) { const t = Math.cos(dir - c.pa - Math.PI / 2); return t > 0.9 && c.pr < R_IN + 14 ? 1 / c.pr : 0 }

  private choose(c: Car, near: Car[], toGo: number) {
    const av = AVENUES[c.dest]
    if (toGo < 1.2 && av.nOut > 1) { // pick the exit lane that is emptiest, and on my side
      let top = Infinity, pick = c.lane
      for (let lane = 0; lane < av.nOut; lane++) {
        const w = laneOut(av, lane); let cost = lane === c.lane ? -0.6 : 0
        cost += Math.abs(lane - (av.nOut - 1) * Math.min(1, Math.max(0, (R_OUT - c.pr) / 14))) * 0.5 // those further in take the inner lanes
        for (const o of near) if (o.mode === M.Out && o.dest === c.dest && Math.abs(-o.x * av.sin + o.y * av.cos - w) < 1.6) cost += o.v < 2 ? 1 : 0.4
        const m = this.mouth(c, lane)
        cost += 5 * Math.max(0, diff(c.pa + Math.PI / 2 - Math.atan2(m.y - c.y, m.x - c.x)) - 0.8) // too sharp a turn from here
        if (cost < top) { top = cost; pick = lane }
      }
      c.lane = pick
    }
    const m = this.mouth(c); let way = this.route(c, m.x, m.y)
    // An exit that needs too sharp a turn is gone. Nobody reverses here: drive on and come round again.
    if (toGo > 3) c.over = false
    else if (!c.over && toGo < 0.5 && diff(c.pa + Math.PI / 2 - way.dir) > (c.len > 8 ? 1.15 : 1.4)) { c.over = true; this.missed++ }
    if (c.over) way = { dir: c.pa + Math.PI / 2 + Math.min(0.6, Math.max(0, (c.pr - R_IN - 12) * 0.03)), bend: 1 / c.pr }
    c.want = way.dir
    let best = -Infinity, aim = way.dir
    const v0 = P.ringSpeed * c.vmax, stray = P.stray * 4 * (1 + P.urgent * Math.max(0, 1 - toGo / 0.6))
    for (const d of FAN) {
      const dir = way.dir + d
      // Stay on the road: off the island, and inside the kerb except at my own exit.
      const step = 6 + c.v, rx = c.x + Math.cos(dir) * step, ry = c.y + Math.sin(dir) * step, rr = Math.hypot(rx, ry)
      if (d && (rr < R_IN + c.wid / 2 + 0.4 || (rr > R_OUT - c.wid / 2 - 0.4 && Math.abs(diff(Math.atan2(ry, rx) - av.phi)) > 0.11))) continue
      const hit = this.scan(c, near, dir, this.bendOf(c, dir), v0)
      const speed = Math.min(v0, Math.max(0, hit.gap - 1) / P.look + hit.v * 0.8, hit.pace) / v0
      const u = P.open * speed - stray * (1 - Math.cos(d)) - P.steady * Math.abs(diff(dir - c.aim)) - hit.soft * 0.8
      if (u > best) { best = u; aim = dir }
    }
    c.aim = diff(aim)
  }

  private limitTurn(c: Car) { c.aim = diff(c.aim); c.want = diff(c.want) }

  // ---------------------------------------------------------------- movement

  private move(c: Car) {
    c.v = Math.max(0, Math.min(14, c.v + Math.max(-P.maxBrake, c.a) * DT))
    if (c.v < 0.05 && c.a <= 0) c.v = 0
    if (c.v < 0.5) c.wait += DT; else if (c.v > 2) c.wait = Math.max(0, c.wait - DT * 4)
    const d = c.v * DT, limit = Math.min(d / TURN_R[c.type], 1.2 * DT), turn = diff(c.aim - c.h)
    c.h = diff(c.h + Math.max(-limit, Math.min(limit, turn * Math.min(1, 0.25 + d * 0.3))))
    c.x += d * Math.cos(c.h); c.y += d * Math.sin(c.h)
    const r = Math.hypot(c.x, c.y)
    if (c.mode === M.Ring) {
      const a = Math.atan2(c.y, c.x), before = wrap(AVENUES[c.dest].phi - c.pa), dth = diff(a - c.pa)
      c.travelled += d; c.ringTime += DT; c.swept += dth
      if (c.fresh && c.travelled > P.merge) c.fresh = false
      const low = R_IN + c.wid / 2 + 0.1
      if (r < low) { c.x *= low / r; c.y *= low / r }
      const av = AVENUES[c.dest], w = -c.x * av.sin + c.y * av.cos, inMouth = c.x * av.cos + c.y * av.sin > 0 && Math.abs(w - laneOut(av, c.lane)) < 4.5
      if (r > R_OUT - 1 && inMouth && !c.over) {
        c.mode = M.Out; c.fresh = false
        this.trips.push({ half: (c.ringTime * Math.PI) / Math.max(0.3, c.swept), time: c.ringTime, angle: c.swept })
        if (this.trips.length > 4000) this.trips.shift()
      } else {
        const high = R_OUT - c.wid / 2 + 0.2
        if (r > high && !c.fresh && !inMouth) { c.x *= high / r; c.y *= high / r }
        if (before < 0.3 && wrap(av.phi - Math.atan2(c.y, c.x)) > 5 && !c.over) this.missed++
      }
      return
    }
    const av = AVENUES[c.mode === M.In ? c.origin : c.dest], u = c.x * av.cos + c.y * av.sin
    if (c.mode === M.In) {
      if (u < R_OUT - 1) {
        c.mode = M.Ring; c.fresh = this.rule === 'etoile'; c.travelled = 0; c.ringTime = 0; c.swept = 0; c.wait = 0; c.lane = 0
        this.entered[c.origin]++
      }
    } else {
      const was = c.px * av.cos + c.py * av.sin
      if (was < R_OUT + 8 && u >= R_OUT + 8) { this.exits[c.dest]++; this.outTimes.push(this.time) }
      if (u >= SPAWN_R) c.dead = true
    }
  }
}

/** Overlap of two cars' rectangles; used by the tests. */
export function overlaps(a: Car, b: Car, shrink = 0): boolean {
  const dx = b.x - a.x, dy = b.y - a.y
  for (const h of [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2]) {
    const ax = Math.cos(h), ay = Math.sin(h)
    const half = (c: Car) => (Math.abs(Math.cos(c.h - h)) * (c.len - shrink) + Math.abs(Math.sin(c.h - h)) * (c.wid - shrink)) / 2
    if (Math.abs(dx * ax + dy * ay) > half(a) + half(b)) return false
  }
  return true
}
